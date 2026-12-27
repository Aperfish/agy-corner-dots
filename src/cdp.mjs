import { readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';

export function resolvePortFileCandidates(platform = process.platform, env = process.env) {
  const candidates = [];
  if (env.AGY_CDP_PORT_FILE) candidates.push(env.AGY_CDP_PORT_FILE);

  if (platform === 'win32') {
    const appData = env.APPDATA || join(homedir(), 'AppData', 'Roaming');
    const localAppData = env.LOCALAPPDATA || join(homedir(), 'AppData', 'Local');
    candidates.push(join(appData, 'Antigravity', 'DevToolsActivePort'));
    candidates.push(join(localAppData, 'Antigravity', 'DevToolsActivePort'));
  } else if (platform === 'darwin') {
    candidates.push(join(homedir(), 'Library', 'Application Support', 'Antigravity', 'DevToolsActivePort'));
  } else {
    const xdg = env.XDG_CONFIG_HOME || join(homedir(), '.config');
    candidates.push(join(xdg, 'Antigravity', 'DevToolsActivePort'));
  }
  return candidates;
}

export function isEligibleWorkbenchTarget(target) {
  if (!target || target.type !== 'page' || !target.webSocketDebuggerUrl) return false;
  const url = String(target.url || '').trim();
  const title = String(target.title || '').trim();
  if (!url) return false;

  const lowUrl = url.toLowerCase();
  if (/^(?:devtools:\/\/|(?:data|about|chrome(?:-extension)?|edge|blob|plugin|agy-(?:mcp-app|browser-stream|favicon)):)/.test(lowUrl)) {
    return false;
  }
  if (/^(?:untitled|launchpad)$/i.test(title) || /\/launchpad(?:\.html)?(?:[?#]|$)/i.test(lowUrl)) {
    return false;
  }
  if (lowUrl.startsWith('vscode-file://') || lowUrl.startsWith('app://')) {
    return true;
  }
  if (lowUrl.startsWith('file://')) {
    return /workbench|antigravity/i.test(lowUrl) || /\bantigravity\b/i.test(title);
  }

  const m = /^(https?):\/\/(127\.0\.0\.1|localhost|\[::1\])(?::\d+)?(\/[^?#]*)?(?:[?#]|$)/i.exec(url);
  if (!m) return false;
  const pathname = (m[3] || '/').toLowerCase();
  if (/^\/(?:viewer(?:\/|$)|sandbox(?:\/|$)|stream(?:\/|$)|api(?:\/|$))/.test(pathname)) {
    return false;
  }
  if (/\bantigravity\b/i.test(title)) return true;
  if (m[1].toLowerCase() === 'https' && (!title || /^127\.0\.0\.1(?::\d+)?/.test(title))) {
    return true;
  }
  return false;
}

export async function discoverCdpPort(env = process.env) {
  const explicit = Number(env.AG_CDP_PORT || env.AGY_CDP_PORT || 0);
  if (Number.isInteger(explicit) && explicit > 0 && explicit <= 65535) {
    return explicit;
  }

  for (const file of resolvePortFileCandidates(process.platform, env)) {
    try {
      const text = await readFile(file, 'utf8');
      const firstLine = text.split(/\r?\n/, 1)[0].trim();
      const port = Number(firstLine);
      if (Number.isInteger(port) && port > 0 && port <= 65535) {
        return port;
      }
    } catch {
      // Try next candidate
    }
  }
  return null;
}

export async function listWorkbenchTargets(port) {
  if (!port) return [];
  const host = `127.0.0.1:${port}`;
  try {
    const res = await fetch(`http://${host}/json/list`, {
      redirect: 'error',
      signal: AbortSignal.timeout(2000),
    });
    if (!res.ok) return [];
    const pages = await res.json();
    if (!Array.isArray(pages)) return [];
    return pages
      .filter(isEligibleWorkbenchTarget)
      .map((page) => ({
        id: String(page.id || ''),
        title: String(page.title || 'Antigravity'),
        wsUrl: page.webSocketDebuggerUrl || `ws://${host}/devtools/page/${page.id}`,
      }));
  } catch {
    return [];
  }
}

export function evaluateInTarget(wsUrl, expression, timeoutMs = 2800) {
  return new Promise((resolve) => {
    let ws;
    try {
      ws = new WebSocket(wsUrl);
    } catch {
      resolve({ ok: false, value: null, error: 'ws-init-failed' });
      return;
    }

    let settled = false;
    const finish = (result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try { ws.close(); } catch {}
      resolve(result);
    };

    const timer = setTimeout(() => finish({ ok: false, value: null, error: 'timeout' }), timeoutMs);

    ws.addEventListener(
      'open',
      () => {
        try {
          ws.send(
            JSON.stringify({
              id: 1,
              method: 'Runtime.evaluate',
              params: {
                expression,
                returnByValue: true,
                awaitPromise: false,
              },
            })
          );
        } catch {
          finish({ ok: false, value: null, error: 'send-failed' });
        }
      },
      { once: true }
    );

    ws.addEventListener('message', (event) => {
      try {
        const msg = JSON.parse(String(event.data));
        if (msg.id !== 1) return;
        if (msg.error) {
          finish({ ok: false, value: null, error: msg.error.message || 'cdp-error' });
          return;
        }
        if (msg.result?.exceptionDetails) {
          finish({
            ok: false,
            value: null,
            error: msg.result.exceptionDetails.text || 'js-exception',
          });
          return;
        }
        finish({ ok: true, value: msg.result?.result?.value ?? null, error: null });
      } catch {
        finish({ ok: false, value: null, error: 'parse-error' });
      }
    });

    ws.addEventListener('error', () => finish({ ok: false, value: null, error: 'ws-error' }), { once: true });
    ws.addEventListener('close', () => finish({ ok: false, value: null, error: 'ws-closed' }), { once: true });
  });
}
