#!/usr/bin/env node
import { createServer } from 'node:http';
import { access, readFile } from 'node:fs/promises';
import { timingSafeEqual } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import {
  DEFAULT_CONFIG,
  PLUGIN_ID,
  loadConfig,
  resolveConfigPath,
  saveConfig,
} from '../../src/config.mjs';
import {
  discoverCdpPort,
  evaluateInTarget,
  listWorkbenchTargets,
} from '../../src/cdp.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, '..', '..');
const HOST_CONFIG_FILE = join(homedir(), '.gemini', 'config', 'config.json');

const pluginMeta = JSON.parse(await readFile(join(REPO_ROOT, 'plugin.json'), 'utf8'));
const PLUGIN_VERSION = String(pluginMeta.version || '1.0.0');
const CORE_SOURCE = await readFile(join(REPO_ROOT, 'src', 'corner-dots-core.js'), 'utf8');
const CLIENT_CSS = await readFile(join(REPO_ROOT, 'src', 'client.css'), 'utf8');
const CLIENT_SOURCE = await readFile(join(REPO_ROOT, 'src', 'client.js'), 'utf8');
const PANEL_HTML_RAW = await readFile(join(__dirname, 'index.html'), 'utf8');
const PANEL_CSS = await readFile(join(__dirname, 'panel.css'), 'utf8');
const PANEL_JS = await readFile(join(__dirname, 'panel.js'), 'utf8');

const SIDECAR_TOKEN = (
  process.env.ANTIGRAVITY_SIDECAR_UI_TOKEN ||
  process.env.ANTIGRAVITY_SIDECAR_AUTH_TOKEN ||
  process.env.ANTIGRAVITY_SIDECAR_WEB_TOKEN ||
  ''
).trim();

const LISTEN_PORT = Number(
  process.env.ANTIGRAVITY_SIDECAR_WEB_PORT ||
    process.env.ANTIGRAVITY_SIDECAR_PORT ||
    process.env.PORT ||
    17921
);

const runtimeState = {
  pluginVersion: PLUGIN_VERSION,
  configPath: resolveConfigPath(),
  config: await loadConfig(),
  cdpPort: null,
  windows: [],
  activeCount: 0,
  activeStates: [],
  theme: null,
  lastSyncAt: 0,
  lastError: null,
};

async function isPluginEnabledByHost() {
  try {
    await access(join(REPO_ROOT, 'plugin.json'));
    const raw = await readFile(HOST_CONFIG_FILE, 'utf8').catch((err) => {
      if (err && err.code === 'ENOENT') return '{}';
      throw err;
    });
    const parsed = JSON.parse(raw.replace(/^\uFEFF/, '') || '{}');
    return parsed?.plugins?.[PLUGIN_ID]?.enabled !== false;
  } catch {
    return true;
  }
}

function buildMountExpression(cfg) {
  return `(() => {
    try {
      if (!document || !document.body) return null;
      ${CORE_SOURCE}
      const mountFn = ${CLIENT_SOURCE.trim()};
      return mountFn(${JSON.stringify(CLIENT_CSS)}, ${JSON.stringify(PLUGIN_VERSION)}, ${JSON.stringify(cfg)});
    } catch (err) {
      return { __error: String(err && err.message || err) };
    }
  })()`;
}

function buildUpdateExpression(cfg) {
  return `(() => {
    const api = window.__agyCornerDots;
    if (!api || api.version !== ${JSON.stringify(PLUGIN_VERSION)}) return null;
    api.updateConfig(${JSON.stringify(cfg)});
    return api.getSnapshot();
  })()`;
}

function buildUnmountExpression() {
  return `(() => {
    const api = window.__agyCornerDots;
    if (api && typeof api.destroy === 'function') {
      return Boolean(api.destroy());
    }
    return false;
  })()`;
}

let syncInFlight = null;

async function syncOnce({ forceRemount = false, forceUnmount = false } = {}) {
  if (syncInFlight) return syncInFlight;
  syncInFlight = (async () => {
    try {
      runtimeState.config = await loadConfig(runtimeState.configPath);
      const port = await discoverCdpPort();
      runtimeState.cdpPort = port;
      if (!port) {
        runtimeState.windows = [];
        runtimeState.activeCount = 0;
        runtimeState.activeStates = [];
        runtimeState.lastError = 'DevToolsActivePort not found (CDP debugging port inactive)';
        runtimeState.lastSyncAt = Date.now();
        return runtimeState;
      }

      const targets = await listWorkbenchTargets(port);
      if (targets.length === 0) {
        runtimeState.windows = [];
        runtimeState.activeCount = 0;
        runtimeState.activeStates = [];
        runtimeState.lastError = null;
        runtimeState.lastSyncAt = Date.now();
        return runtimeState;
      }

      const hostEnabled = await isPluginEnabledByHost();
      const shouldMount = !forceUnmount && hostEnabled && runtimeState.config.enabled !== false;

      if (!shouldMount) {
        const expr = buildUnmountExpression();
        await Promise.all(targets.map((t) => evaluateInTarget(t.wsUrl, expr)));
        runtimeState.windows = targets.map((t) => ({ id: t.id, title: t.title, mounted: false }));
        runtimeState.activeCount = 0;
        runtimeState.activeStates = [];
        runtimeState.lastError = null;
        runtimeState.lastSyncAt = Date.now();
        return runtimeState;
      }

      const updateExpr = buildUpdateExpression(runtimeState.config);
      const mountExpr = buildMountExpression(runtimeState.config);

      let totalActive = 0;
      const allStates = [];
      let latestTheme = runtimeState.theme;
      let firstError = null;
      const winResults = [];

      for (const target of targets) {
        let res = forceRemount ? { ok: false, value: null } : await evaluateInTarget(target.wsUrl, updateExpr);
        if (!res.ok || !res.value) {
          res = await evaluateInTarget(target.wsUrl, mountExpr);
        }
        const snap = res.ok && res.value && typeof res.value === 'object' ? res.value : null;
        if (snap && !snap.__error) {
          winResults.push({ id: target.id, title: target.title, mounted: true });
          totalActive += Number(snap.activeCount || 0);
          if (Array.isArray(snap.activeStates)) allStates.push(...snap.activeStates);
          if (snap.theme) latestTheme = snap.theme;
        } else {
          winResults.push({ id: target.id, title: target.title, mounted: false });
          if (!firstError) firstError = snap?.__error || res.error || 'mount-failed';
        }
      }

      runtimeState.windows = winResults;
      runtimeState.activeCount = totalActive;
      runtimeState.activeStates = allStates;
      runtimeState.theme = latestTheme;
      runtimeState.lastError = firstError;
      runtimeState.lastSyncAt = Date.now();
      return runtimeState;
    } catch (err) {
      runtimeState.lastError = String(err && err.message ? err.message : err);
      runtimeState.lastSyncAt = Date.now();
      return runtimeState;
    } finally {
      syncInFlight = null;
    }
  })();
  return syncInFlight;
}

function tokenMatches(provided, expected) {
  if (!expected) return true;
  if (!provided || provided.length !== expected.length) return false;
  try {
    return timingSafeEqual(Buffer.from(provided, 'utf8'), Buffer.from(expected, 'utf8'));
  } catch {
    return false;
  }
}

function isLoopbackHost(hostHeader) {
  return /^(?:127\.0\.0\.1|localhost|\[::1\])(?::\d+)?$/i.test(String(hostHeader || '').trim());
}

function readJsonBody(req, maxBytes = 16384) {
  return new Promise((resolvePromise, rejectPromise) => {
    let raw = '';
    req.setEncoding('utf8');
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > maxBytes) {
        rejectPromise(new Error('Payload too large'));
        req.destroy();
      }
    });
    req.on('end', () => {
      try {
        resolvePromise(raw ? JSON.parse(raw) : {});
      } catch {
        rejectPromise(new Error('Invalid JSON body'));
      }
    });
    req.on('error', rejectPromise);
  });
}

function renderPanelHtml() {
  const tokenMeta = SIDECAR_TOKEN
    ? `<meta name="agy-sidecar-token" content="${SIDECAR_TOKEN.replace(/"/g, '&quot;')}">`
    : '';
  return PANEL_HTML_RAW.replace('<!--__SIDECAR_TOKEN_META__-->', tokenMeta);
}

function startHttpServer() {
  const server = createServer(async (req, res) => {
    if (!isLoopbackHost(req.headers.host)) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Forbidden');
      return;
    }

    const url = new URL(req.url || '/', `http://${req.headers.host}`);
    const pathname = url.pathname;

    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');

    if (req.method === 'GET' && pathname === '/healthz') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: true, version: PLUGIN_VERSION }));
      return;
    }

    if (req.method === 'GET' && pathname === '/') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(renderPanelHtml());
      return;
    }

    if (req.method === 'GET' && pathname === '/panel.css') {
      res.writeHead(200, { 'Content-Type': 'text/css; charset=utf-8' });
      res.end(PANEL_CSS);
      return;
    }

    if (req.method === 'GET' && pathname === '/panel.js') {
      res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8' });
      res.end(PANEL_JS);
      return;
    }

    if (req.method === 'GET' && pathname === '/corner-dots-core.js') {
      res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8' });
      res.end(CORE_SOURCE);
      return;
    }

    if (req.method === 'GET' && pathname === '/api/status') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(runtimeState));
      return;
    }

    if (req.method === 'POST' && (pathname === '/api/config' || pathname === '/api/reinject' || pathname === '/api/reset')) {
      const origin = String(req.headers.origin || '').trim();
      if (origin && !/^https?:\/\/(?:127\.0\.0\.1|localhost|\[::1\])(?::\d+)?$/i.test(origin)) {
        res.writeHead(403, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: 'Cross-origin request denied' }));
        return;
      }
      const reqToken = String(req.headers['x-sidecar-token'] || '').trim();
      if (SIDECAR_TOKEN && !tokenMatches(reqToken, SIDECAR_TOKEN)) {
        res.writeHead(403, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: 'Invalid sidecar token' }));
        return;
      }

      try {
        if (pathname === '/api/config') {
          const patch = await readJsonBody(req);
          runtimeState.config = await saveConfig(patch, runtimeState.configPath);
          await syncOnce({ forceRemount: false });
        } else if (pathname === '/api/reset') {
          runtimeState.config = await saveConfig({ ...DEFAULT_CONFIG }, runtimeState.configPath);
          await syncOnce({ forceRemount: true });
        } else {
          await syncOnce({ forceRemount: true });
        }
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify(runtimeState));
      } catch (err) {
        res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: String(err && err.message ? err.message : err) }));
      }
      return;
    }

    res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: 'Not found' }));
  });

  return new Promise((resolvePromise, rejectPromise) => {
    server.once('error', rejectPromise);
    server.listen(LISTEN_PORT, '127.0.0.1', () => {
      server.removeListener('error', rejectPromise);
      resolvePromise(server);
    });
  });
}

// CLI one-shot modes
if (process.argv.includes('--once')) {
  const st = await syncOnce({ forceRemount: true });
  const mounted = st.windows.filter((w) => w.mounted).length;
  console.log(
    `[agy-corner-dots] Mounted ${mounted}/${st.windows.length} window(s) on CDP port ${st.cdpPort ?? 'none'}` +
      (st.theme?.prismDetected ? ` (Obsidian Prism detected: palette=${st.theme.prismPalette || 'default'})` : '') +
      (st.lastError ? ` | error: ${st.lastError}` : '')
  );
  process.exitCode = mounted > 0 ? 0 : 1;
} else if (process.argv.includes('--unmount')) {
  const st = await syncOnce({ forceUnmount: true });
  console.log(`[agy-corner-dots] Unmounted from ${st.windows.length} window(s).`);
  process.exitCode = 0;
} else {
  const stop = new AbortController();
  const server = await startHttpServer();
  console.log(`[agy-corner-dots] v${PLUGIN_VERSION} listening on http://127.0.0.1:${LISTEN_PORT}`);

  const shutdown = async () => {
    if (stop.signal.aborted) return;
    stop.abort();
    try {
      server.close();
    } catch {}
    await syncOnce({ forceUnmount: true }).catch(() => {});
    process.exit(0);
  };

  process.once('SIGINT', () => void shutdown());
  process.once('SIGTERM', () => void shutdown());

  while (!stop.signal.aborted) {
    await syncOnce();
    try {
      await delay(3500, undefined, { signal: stop.signal });
    } catch {
      break;
    }
  }
}
