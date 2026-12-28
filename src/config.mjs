import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { homedir } from 'node:os';

export const PLUGIN_ID = 'agy-corner-dots';

export const COLOR_MODES = Object.freeze(['theme', 'camp', 'claude', 'text', 'custom']);
export const SCOPES = Object.freeze(['status-rows', 'thinking-only', 'all-spinners']);
export const TRANSITION_MODES = Object.freeze(['hub', 'cut']);
export const ANIMATION_MODES = Object.freeze([
  'auto',
  'cycle',
  'default',
  'search',
  'write',
  'read',
  'code',
  'think',
]);

export const DEFAULT_CONFIG = Object.freeze({
  enabled: true,
  scope: 'status-rows',
  animationMode: 'auto',
  colorMode: 'theme',
  customColor: '#D97757',
  size: 20,
  speed: 1.0,
  transitionMode: 'hub',
  respectReducedMotion: true,
  pauseWhenUnfocused: false,
  language: 'auto',
});

const HEX_COLOR_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

export function resolveConfigPath(env = process.env) {
  if (env.AGY_CORNER_DOTS_CONFIG) return env.AGY_CORNER_DOTS_CONFIG;
  const base = join(homedir(), '.gemini', 'antigravity', 'plugin_data', PLUGIN_ID);
  return join(base, 'config.json');
}

export function sanitizeConfig(raw, fallback = DEFAULT_CONFIG) {
  const base = { ...DEFAULT_CONFIG, ...(fallback && typeof fallback === 'object' ? fallback : {}) };
  if (!raw || typeof raw !== 'object') return base;

  const next = { ...base };
  if (typeof raw.enabled === 'boolean') next.enabled = raw.enabled;
  if (typeof raw.scope === 'string' && SCOPES.includes(raw.scope)) next.scope = raw.scope;
  if (typeof raw.animationMode === 'string' && ANIMATION_MODES.includes(raw.animationMode)) {
    next.animationMode = raw.animationMode;
  }
  if (typeof raw.colorMode === 'string' && COLOR_MODES.includes(raw.colorMode)) {
    next.colorMode = raw.colorMode;
  }
  if (typeof raw.customColor === 'string' && HEX_COLOR_RE.test(raw.customColor.trim())) {
    next.customColor = raw.customColor.trim().toUpperCase();
  }
  if (Number.isFinite(Number(raw.size))) {
    next.size = Math.round(Math.min(28, Math.max(12, Number(raw.size))));
  }
  if (Number.isFinite(Number(raw.speed))) {
    next.speed = Math.round(Math.min(2.5, Math.max(0.4, Number(raw.speed))) * 100) / 100;
  }
  if (typeof raw.transitionMode === 'string' && TRANSITION_MODES.includes(raw.transitionMode)) {
    next.transitionMode = raw.transitionMode;
  }
  if (typeof raw.respectReducedMotion === 'boolean') {
    next.respectReducedMotion = raw.respectReducedMotion;
  }
  if (typeof raw.pauseWhenUnfocused === 'boolean') {
    next.pauseWhenUnfocused = raw.pauseWhenUnfocused;
  }
  if (raw.language === 'auto' || raw.language === 'zh-CN' || raw.language === 'en') {
    next.language = raw.language;
  }
  return next;
}

export async function loadConfig(configPath = resolveConfigPath()) {
  try {
    const raw = await readFile(configPath, 'utf8');
    return sanitizeConfig(JSON.parse(raw));
  } catch (err) {
    if (err && err.code === 'ENOENT') return { ...DEFAULT_CONFIG };
    return { ...DEFAULT_CONFIG };
  }
}

export async function saveConfig(patch, configPath = resolveConfigPath()) {
  const current = await loadConfig(configPath);
  const merged = sanitizeConfig(patch, current);
  await mkdir(dirname(configPath), { recursive: true });
  const tmpPath = `${configPath}.${process.pid}.${Date.now()}.tmp`;
  await writeFile(tmpPath, `${JSON.stringify(merged, null, 2)}\n`, 'utf8');
  await rename(tmpPath, configPath);
  return merged;
}
