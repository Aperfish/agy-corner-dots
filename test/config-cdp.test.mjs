import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DEFAULT_CONFIG, loadConfig, sanitizeConfig, saveConfig } from '../src/config.mjs';
import { isEligibleWorkbenchTarget } from '../src/cdp.mjs';

test('sanitizeConfig clamps numeric values and ignores invalid fields', () => {
  const cfg = sanitizeConfig({
    enabled: false,
    scope: 'invalid-scope',
    animationMode: 'cycle',
    colorMode: 'claude',
    customColor: 'not-a-hex',
    size: 99,
    speed: 0.01,
    transitionMode: 'cut',
  });

  assert.equal(cfg.enabled, false);
  assert.equal(cfg.scope, DEFAULT_CONFIG.scope);
  assert.equal(cfg.animationMode, 'cycle');
  assert.equal(cfg.colorMode, 'claude');
  assert.equal(cfg.customColor, DEFAULT_CONFIG.customColor);
  assert.equal(cfg.size, 28);
  assert.equal(cfg.speed, 0.4);
  assert.equal(cfg.transitionMode, 'cut');
});

test('saveConfig and loadConfig persist atomically', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'agy-cd-test-'));
  const file = join(dir, 'config.json');
  try {
    const saved = await saveConfig({ size: 20, colorMode: 'custom', customColor: '#12ab34' }, file);
    assert.equal(saved.size, 20);
    assert.equal(saved.colorMode, 'custom');
    assert.equal(saved.customColor, '#12AB34');

    const reloaded = await loadConfig(file);
    assert.deepEqual(reloaded, saved);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('isEligibleWorkbenchTarget accepts Antigravity workbench pages and rejects sidecars/devtools', () => {
  assert.equal(
    isEligibleWorkbenchTarget({
      type: 'page',
      title: 'Antigravity',
      url: 'https://127.0.0.1:54321/',
      webSocketDebuggerUrl: 'ws://127.0.0.1:9333/devtools/page/1',
    }),
    true
  );
  assert.equal(
    isEligibleWorkbenchTarget({
      type: 'page',
      title: 'DevTools',
      url: 'devtools://devtools/bundled/inspector.html',
      webSocketDebuggerUrl: 'ws://127.0.0.1:9333/devtools/page/2',
    }),
    false
  );
  assert.equal(
    isEligibleWorkbenchTarget({
      type: 'page',
      title: 'Corner Dots',
      url: 'plugin://agy-corner-dots/',
      webSocketDebuggerUrl: 'ws://127.0.0.1:9333/devtools/page/3',
    }),
    false
  );
  assert.equal(
    isEligibleWorkbenchTarget({
      type: 'page',
      title: 'Launchpad',
      url: 'app://antigravity/launchpad.html',
      webSocketDebuggerUrl: 'ws://127.0.0.1:9333/devtools/page/4',
    }),
    false
  );
});
