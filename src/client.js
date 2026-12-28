(function mountAgyCornerDots(cssText, version, initialConfig) {
  'use strict';

  const GLOBAL_KEY = '__agyCornerDots';
  const STYLE_ID = 'agy-corner-dots-style';
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const MAX_EXTRA_SLOTS = 6;
  const TURN_END_DEBOUNCE_MS = 420;
  const MAX_SEAM_WAIT_SEC = 0.9;
  const TRANSITION_SCALE = 0.78;
  const RECONCILE_THROTTLE_MS = 90;
  const CYCLE_INTERVAL_MS = 3200;
  const REPLY_STREAM_HOLD_MS = 1400;
  const BLOCKED_COLOR = '#F0AC55';
  const CLAUDE_COLOR = '#D97757';
  const CYCLE_ORDER = ['default', 'search', 'write', 'read', 'code', 'think'];

  const core = globalThis.__agyCornerDotsCore;
  if (!core) return false;

  if (window[GLOBAL_KEY] && typeof window[GLOBAL_KEY].destroy === 'function') {
    try {
      window[GLOBAL_KEY].destroy();
    } catch {}
  }

  const SCOPE_SEL = [
    '[data-testid="conversation-view"]',
    '[data-testid="side-question-tab-conversation"]',
    '[data-testid="subagent-tab-conversation"]',
    '[data-testid="side-question-tab-content"]',
    '[data-testid="subagent-tab-content"]',
    '[data-testid="side-panel-v2"]',
  ].join(', ');

  const HIDDEN_ANCESTOR_SEL =
    '[hidden], [inert], [aria-hidden="true"], [data-visible="false"], .hidden';

  const FORBIDDEN_BASE_SEL = [
    '[data-testid="conversations-sidebar"]',
    '[data-testid="conversation-row-sidebar"]',
    '[data-testid="agent-input-box"]',
    '.surface-composer-card',
    '.planner-response-text',
    '.prose',
    '.markdown-body',
    'pre',
    'code',
    '[contenteditable="true"]',
  ].join(', ');

  const CANCEL_BTN_SEL = [
    '[data-testid="input-cancel-button"]',
    '[data-testid="stop-button"]',
    '[data-testid="cancel-button"]',
  ].join(', ');

  const BLOCKED_PROMPT_SEL = [
    '[data-testid="interaction-takeover-card"]',
    '[data-testid="permission-prompt"]',
    '[data-testid="ask-question-card"]',
    'button[data-testid*="approve"]',
    'button[data-testid*="allow-once"]',
  ].join(', ');

  const SHIMMER_SEL = '.animate-shimmer-text, .shimmer-text-content, .shimmer-text-track';
  const SPINNER_SEL = '[data-testid="status-loading-spinner"], .animate-spin';

  let config = {
    enabled: true,
    scope: 'status-rows',
    animationMode: 'auto',
    colorMode: 'theme',
    customColor: CLAUDE_COLOR,
    size: 20,
    speed: 1.0,
    transitionMode: 'hub',
    respectReducedMotion: true,
    pauseWhenUnfocused: false,
    ...(initialConfig && typeof initialConfig === 'object' ? initialConfig : {}),
  };

  let styleEl = null;
  let observer = null;
  let rafId = null;
  let scanTimer = null;
  let reconcileTimer = null;
  let lastReconcileAt = 0;
  let lastFrameTs = 0;
  let destroyed = false;
  let docHidden = document.hidden;
  let winFocused = typeof document.hasFocus === 'function' ? document.hasFocus() : true;
  let reducedMotion = false;
  let motionQuery = null;

  // Turn-persistent primary slot per conversation scope (never cut between commands!)
  const scopeSlots = new Map();
  // Extra spinner slots used only in `all-spinners` mode
  const extraSlots = new Map();

  function nowMs() {
    return typeof performance !== 'undefined' && typeof performance.now === 'function'
      ? performance.now()
      : Date.now();
  }

  function isOwnNode(node) {
    if (!node || node.nodeType !== 1) return false;
    return node.hasAttribute('data-agy-cd-own') || Boolean(node.closest?.('[data-agy-cd-own="1"]'));
  }

  function isHiddenNode(el) {
    if (!el || !el.isConnected) return true;
    if (el.closest?.(HIDDEN_ANCESTOR_SEL)) return true;
    try {
      const style = window.getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
        return true;
      }
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) return true;
    } catch {
      return false;
    }
    return false;
  }

  function isForbidden(el, allowStepPlan = false) {
    if (!el || el.nodeType !== 1) return true;
    if (isOwnNode(el)) return true;
    if (el.closest?.(FORBIDDEN_BASE_SEL)) return true;
    if (!allowStepPlan && el.closest?.('[data-testid="step-plan"]')) return true;
    return false;
  }

  function resolveScope(el) {
    if (!el || typeof el.closest !== 'function') return null;
    if (el.closest('[data-testid="conversations-sidebar"], [data-testid="conversation-row-sidebar"]')) {
      return null;
    }
    return el.closest(SCOPE_SEL) || null;
  }

  function parseRgb(colorStr) {
    if (!colorStr || typeof colorStr !== 'string') return null;
    const s = colorStr.trim();
    const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(s);
    if (hex) {
      let h = hex[1];
      if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
      return [
        parseInt(h.slice(0, 2), 16),
        parseInt(h.slice(2, 4), 16),
        parseInt(h.slice(4, 6), 16),
      ];
    }
    const rgb = /rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/i.exec(s);
    if (rgb) {
      return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])];
    }
    return null;
  }

  function computeLuminance(rgb) {
    if (!rgb) return 0;
    return (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / 255;
  }

  function sampleThemeSnapshot() {
    const rootEl = document.documentElement;
    const bodyEl = document.body;
    const csRoot = window.getComputedStyle(rootEl);
    const csBody = bodyEl ? window.getComputedStyle(bodyEl) : csRoot;

    const pick = (...names) => {
      for (const n of names) {
        const v1 = csRoot.getPropertyValue(n)?.trim();
        if (v1) return v1;
        const v2 = csBody.getPropertyValue(n)?.trim();
        if (v2) return v2;
      }
      return '';
    };

    const background = pick('--background', '--vscode-editor-background') || csBody.backgroundColor || '#13151a';
    const card = pick('--card', '--ag-cs-panel-bg', '--vscode-editorWidget-background') || background;
    const foreground = pick('--foreground', '--vscode-foreground') || csBody.color || '#eceef4';
    const mutedForeground = pick('--muted-foreground', '--vscode-descriptionForeground') || '#9499a8';
    const border = pick('--border', '--ag-cs-border-1', '--card-border') || 'rgba(255,255,255,0.12)';
    const primary = pick('--ag-cs-accent', '--primary', '--vscode-focusBorder') || '#669DF6';
    const primaryForeground = pick('--primary-foreground') || '#ffffff';

    const bgRgb = parseRgb(background) || parseRgb(csBody.backgroundColor);
    const isDark = bgRgb ? computeLuminance(bgRgb) < 0.52 : !rootEl.classList.contains('light');

    const prismDetected = rootEl.hasAttribute('data-ag-cs-style');
    const prismPalette = rootEl.getAttribute('data-ag-cs-palette') || '';
    const prismMotion = rootEl.getAttribute('data-ag-cs-motion') || '';

    return {
      background,
      card,
      foreground,
      mutedForeground,
      border,
      primary,
      primaryForeground,
      isDark,
      prismDetected,
      prismPalette,
      prismMotion,
    };
  }

  function resolveSlotColor(host, theme, blocked = false) {
    if (blocked) return BLOCKED_COLOR;
    const mode = config.colorMode || 'theme';
    if (mode === 'text') return 'currentColor';
    if (mode === 'claude') return CLAUDE_COLOR;
    if (mode === 'custom') return config.customColor || CLAUDE_COLOR;
    if (mode === 'camp') {
      try {
        const campEl = host?.closest?.('[data-ag-cs-pane-camp]') || host || document.documentElement;
        const campColor = window.getComputedStyle(campEl).getPropertyValue('--ag-prism-pc')?.trim();
        if (campColor) return campColor;
      } catch {}
    }
    return theme.primary || 'currentColor';
  }

  function applySlotStyle(slot, theme) {
    const color = resolveSlotColor(slot.host, theme, Boolean(slot.isBlocked));
    const sz = `${config.size || 20}px`;
    slot.mount.style.setProperty('width', sz, 'important');
    slot.mount.style.setProperty('height', sz, 'important');
    slot.mount.style.setProperty('min-width', sz, 'important');
    slot.mount.style.setProperty('min-height', sz, 'important');
    slot.mount.style.setProperty('color', color, 'important');
    slot.svg.style.setProperty('color', color, 'important');
    for (let i = 0; i < slot.dotEls.length; i += 1) {
      slot.dotEls[i].style.setProperty('fill', color === 'currentColor' ? 'currentColor' : color, 'important');
    }
  }

  function applyRootAttributes(theme) {
    const rootEl = document.documentElement;
    rootEl.setAttribute('data-agy-cd-color-mode', config.colorMode || 'theme');
    rootEl.setAttribute('data-agy-cd-theme-tone', theme.isDark ? 'dark' : 'light');
    rootEl.style.setProperty('--agy-cd-size', `${config.size || 20}px`);
    rootEl.style.setProperty('--agy-cd-custom-color', config.customColor || CLAUDE_COLOR);
  }

  function ensureStyle() {
    if (styleEl && styleEl.isConnected) return;
    styleEl = document.getElementById(STYLE_ID);
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = STYLE_ID;
      styleEl.setAttribute('data-agy-cd-own', '1');
      (document.head || document.documentElement).appendChild(styleEl);
    }
    styleEl.textContent = cssText;
  }

  function isScopeTurnRunning(scope) {
    if (!scope || !scope.isConnected) return false;
    const cancelBtns = scope.querySelectorAll(CANCEL_BTN_SEL);
    for (let i = 0; i < cancelBtns.length; i += 1) {
      if (!isHiddenNode(cancelBtns[i])) return true;
    }
    const loaders = scope.querySelectorAll('[data-testid="agent-loading"]');
    for (let i = 0; i < loaders.length; i += 1) {
      if (!isHiddenNode(loaders[i])) return true;
    }
    return false;
  }

  function isScopeWaitingApproval(scope) {
    if (!scope || !scope.isConnected) return false;
    const prompts = scope.querySelectorAll(BLOCKED_PROMPT_SEL);
    for (let i = 0; i < prompts.length; i += 1) {
      if (!isHiddenNode(prompts[i]) && !isOwnNode(prompts[i])) return true;
    }
    return false;
  }

  function isThinkingTriggerActive(trigger, scopeRunning) {
    if (isHiddenNode(trigger) || isForbidden(trigger)) return false;
    if (
      trigger.getAttribute('data-op-thought-state') === 'streaming' ||
      trigger.getAttribute('data-ag-cs-spark-streaming') === '1'
    ) {
      return true;
    }
    const ind = trigger.querySelector?.(`${SHIMMER_SEL}, ${SPINNER_SEL}`);
    if (ind && !isHiddenNode(ind)) return true;

    if (scopeRunning) {
      const txt = (trigger.textContent || '').trim();
      const finished =
        /\bthought\b/i.test(txt) ||
        /\bfor\s+\d+/i.test(txt) ||
        /已思考|思考了|\d+\s*(?:秒|毫秒|分钟|ms|s|m)\b/i.test(txt);
      const activeWord = /\bthinking\b|思考中|正在思考/i.test(txt);
      if (activeWord && !finished) return true;
    }
    return false;
  }

  function findRowHostForIndicator(indicator, scope) {
    const explicit = indicator.closest?.(
      'button[data-testid="thinking-collapsible-trigger"], button[data-testid="tool-group-collapsible"], button[data-testid="worked-for-collapsible"], [data-testid="agent-loading"]'
    );
    if (explicit && !isForbidden(explicit) && !isHiddenNode(explicit)) {
      return explicit;
    }

    let cur = indicator.parentElement;
    let best = indicator.parentElement;
    let depth = 0;
    while (cur && cur !== scope && cur !== document.body && depth < 5) {
      if (isForbidden(cur)) break;
      const tag = cur.tagName;
      if (tag === 'BUTTON' || cur.getAttribute('role') === 'button') {
        best = cur;
        break;
      }
      try {
        const cs = window.getComputedStyle(cur);
        const rect = cur.getBoundingClientRect();
        if ((cs.display === 'flex' || cs.display === 'inline-flex') && rect.height > 0 && rect.height <= 56) {
          best = cur;
          if (cur.textContent && cur.textContent.trim().length > 0) break;
        }
      } catch {
        break;
      }
      cur = cur.parentElement;
      depth += 1;
    }
    return best && !isForbidden(best) ? best : null;
  }

  function extractActivityContext(host) {
    const testId = host.getAttribute('data-testid') || '';
    const text = (host.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 180);
    let detail = '';
    if (!text || text.length < 4) {
      const next = host.nextElementSibling;
      if (next && !isOwnNode(next)) {
        detail = (next.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 140);
      }
    }
    return { testId, text, detail };
  }

  function findNativeIconToHide(host) {
    if (!host) return null;
    const spinner = host.querySelector?.('[data-testid="status-loading-spinner"]');
    if (spinner && !isOwnNode(spinner)) return spinner;

    const prismSpark = host.querySelector?.(':scope > .ag-cs-thinking-spark');
    if (prismSpark && !isOwnNode(prismSpark)) return prismSpark;

    const children = host.children || [];
    for (let i = 0; i < Math.min(children.length, 3); i += 1) {
      const child = children[i];
      if (!child || isOwnNode(child)) continue;
      const tag = child.tagName;
      const cls = typeof child.className === 'string' ? child.className : '';
      if (tag === 'SVG') {
        if (/chevron|caret|arrow-down|arrow-right/i.test(cls)) continue;
        return child;
      }
      if (
        child.getAttribute('data-testid') === 'status-loading-spinner' ||
        /\banimate-spin\b|\bspinner\b|\bloader\b/i.test(cls)
      ) {
        return child;
      }
      const nestedSvg = child.querySelector?.('svg');
      if (nestedSvg && !isOwnNode(nestedSvg) && (child.textContent || '').trim() === '') {
        const nCls = typeof nestedSvg.className === 'string' ? nestedSvg.className : '';
        if (!/chevron|caret/i.test(nCls)) return child;
      }
    }
    return null;
  }

  // Pick the single primary live status row for a given conversation scope.
  // Specific shimmer/tool rows outrank generic `[data-testid="agent-loading"]` so
  // a persistent "Working…" loader never masks a specific Searching/Reading/Editing step.
  function findPrimaryTargetInScope(scope, scopeRunning) {
    if (!config.enabled || !scope || !scope.isConnected) return null;

    // 1. Live Thinking trigger
    const thinkingTriggers = scope.querySelectorAll('button[data-testid="thinking-collapsible-trigger"]');
    for (let i = thinkingTriggers.length - 1; i >= 0; i -= 1) {
      const trig = thinkingTriggers[i];
      if (resolveScope(trig) !== scope) continue;
      if (isThinkingTriggerActive(trig, scopeRunning)) {
        return {
          host: trig,
          state: 'think',
          hideTarget: findNativeIconToHide(trig),
        };
      }
    }

    if (config.scope === 'thinking-only') {
      return null;
    }

    // 2. Active shimmer status rows (most specific real-time tool/step description)
    const shimmers = scope.querySelectorAll(SHIMMER_SEL);
    for (let i = shimmers.length - 1; i >= 0; i -= 1) {
      const sh = shimmers[i];
      if (resolveScope(sh) !== scope || isHiddenNode(sh) || isForbidden(sh)) continue;
      const host = findRowHostForIndicator(sh, scope);
      if (!host) continue;
      return {
        host,
        state: core.classifyActivity(extractActivityContext(host)),
        hideTarget: findNativeIconToHide(host),
      };
    }

    // 3. Active tool-group / worked-for collapsible with spinner
    const groupBtns = scope.querySelectorAll(
      'button[data-testid="tool-group-collapsible"], button[data-testid="worked-for-collapsible"]'
    );
    for (let i = groupBtns.length - 1; i >= 0; i -= 1) {
      const btn = groupBtns[i];
      if (resolveScope(btn) !== scope || isHiddenNode(btn) || isForbidden(btn)) continue;
      const ind = btn.querySelector(SPINNER_SEL);
      if (ind && !isHiddenNode(ind)) {
        return {
          host: btn,
          state: core.classifyActivity(extractActivityContext(btn)),
          hideTarget: findNativeIconToHide(btn),
        };
      }
    }

    // 4. Generic [data-testid="agent-loading"]
    const agentLoaders = scope.querySelectorAll('[data-testid="agent-loading"]');
    for (let i = agentLoaders.length - 1; i >= 0; i -= 1) {
      const el = agentLoaders[i];
      if (resolveScope(el) !== scope || isHiddenNode(el) || isForbidden(el)) continue;
      return {
        host: el,
        state: core.classifyActivity(extractActivityContext(el)),
        hideTarget: findNativeIconToHide(el),
      };
    }

    // 5. Fallback: latest live status-loading-spinner inside conversation rows
    const spinners = scope.querySelectorAll('[data-testid="status-loading-spinner"]');
    for (let i = spinners.length - 1; i >= 0; i -= 1) {
      const sp = spinners[i];
      if (resolveScope(sp) !== scope || isHiddenNode(sp) || isForbidden(sp)) continue;
      const host = findRowHostForIndicator(sp, scope);
      if (!host) continue;
      return {
        host,
        state: core.classifyActivity(extractActivityContext(host)),
        hideTarget: sp,
      };
    }

    return null;
  }

  function findGapFallbackHost(scope) {
    const candidates = scope.querySelectorAll(
      'button[data-testid="tool-group-collapsible"], button[data-testid="thinking-collapsible-trigger"], button[data-testid="worked-for-collapsible"]'
    );
    for (let i = candidates.length - 1; i >= 0; i -= 1) {
      const el = candidates[i];
      if (resolveScope(el) === scope && !isHiddenNode(el) && !isForbidden(el)) {
        return { host: el, hideTarget: findNativeIconToHide(el) };
      }
    }
    return null;
  }

  // Lightweight fallback hold-bar for pure-text replies with zero tool/thinking headers yet
  function ensureHoldBar(scope, slot) {
    if (slot.holdBar && slot.holdBar.isConnected) return slot.holdBar;
    const viewport =
      scope.querySelector('[data-testid="autoscroll-viewport"] > div') ||
      scope.querySelector('[data-testid="autoscroll-viewport"]') ||
      null;
    if (!viewport || isHiddenNode(viewport)) return null;

    const bar = document.createElement('div');
    bar.className = 'agy-cd-hold-bar';
    bar.setAttribute('data-agy-cd-own', '1');
    viewport.appendChild(bar);
    slot.holdBar = bar;
    return bar;
  }

  function removeHoldBar(slot) {
    if (slot.holdBar) {
      try {
        if (slot.holdBar.parentNode) slot.holdBar.parentNode.removeChild(slot.holdBar);
      } catch {}
      slot.holdBar = null;
    }
  }

  function createSlotSvg() {
    const mount = document.createElement('span');
    mount.className = 'agy-cd-mount';
    mount.setAttribute('data-agy-cd-own', '1');
    mount.setAttribute('aria-hidden', 'true');

    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('class', 'agy-cd-svg');
    svg.setAttribute('data-agy-cd-own', '1');
    svg.setAttribute('viewBox', '0 0 48 48');
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', 'Loading');

    const dotEls = [];
    for (let i = 0; i < 4; i += 1) {
      const el = document.createElementNS(SVG_NS, 'ellipse');
      el.setAttribute('cx', '24');
      el.setAttribute('cy', '24');
      el.setAttribute('rx', '0');
      el.setAttribute('ry', '0');
      el.setAttribute('opacity', '0');
      svg.appendChild(el);
      dotEls.push(el);
    }

    mount.appendChild(svg);
    return { mount, svg, dotEls };
  }

  function renderSlot(slot) {
    const pose = slot.engine.currentPose();
    const phase = slot.engine.getTransitionPhase();
    const sizePx = Math.max(12, Number(config.size || 20));
    // Protect tiny sub-pixel dots (e.g. read center pass) at <20px during steady loop only
    const minLoopR = phase === 'loop' && sizePx < 20 ? 0.45 * (48 / sizePx) : 0;

    const unused = slot.dotEls.length - pose.length;
    for (let i = 0; i < slot.dotEls.length; i += 1) {
      const el = slot.dotEls[i];
      if (i < unused) {
        el.setAttribute('cx', '24');
        el.setAttribute('cy', '24');
        el.setAttribute('rx', '0');
        el.setAttribute('ry', '0');
        el.setAttribute('opacity', '0');
      } else {
        const s = pose[i - unused];
        const rx = minLoopR > 0 ? Math.max(minLoopR, s.rx) : Math.max(0, s.rx);
        const ry = minLoopR > 0 ? Math.max(minLoopR, s.ry) : Math.max(0, s.ry);
        el.setAttribute('cx', s.cx.toFixed(2));
        el.setAttribute('cy', s.cy.toFixed(2));
        el.setAttribute('rx', rx.toFixed(2));
        el.setAttribute('ry', ry.toFixed(2));
        el.setAttribute('opacity', s.opacity.toFixed(3));
      }
    }
    const state = slot.engine.getState();
    slot.svg.setAttribute('aria-label', `Loading: ${state}`);
    slot.mount.setAttribute('data-agy-cd-state', state);
    slot.mount.setAttribute('data-agy-cd-phase', phase);
  }

  function detachHostBinding(slot) {
    try {
      if (slot.hiddenEl && slot.hiddenEl.isConnected) {
        slot.hiddenEl.removeAttribute('data-agy-cd-hidden');
      }
      if (slot.host && slot.host.isConnected) {
        slot.host.removeAttribute('data-agy-cd-host');
      }
    } catch {}
    slot.hiddenEl = null;
    slot.host = null;
  }

  function attachMountToHost(slot, host, hideTarget, inlineMode = false) {
    if (host !== slot.holdBar) {
      removeHoldBar(slot);
    }

    if (slot.host === host && slot.mount.isConnected && slot.mount.parentElement === host) {
      if (host !== slot.holdBar && host.getAttribute('data-agy-cd-host') !== '1') {
        host.setAttribute('data-agy-cd-host', '1');
      }
      if (hideTarget && hideTarget !== slot.hiddenEl) {
        if (slot.hiddenEl && slot.hiddenEl.isConnected) {
          slot.hiddenEl.removeAttribute('data-agy-cd-hidden');
        }
        slot.hiddenEl = hideTarget;
        hideTarget.setAttribute('data-agy-cd-hidden', '1');
      } else if (slot.hiddenEl && slot.hiddenEl.isConnected && slot.hiddenEl.getAttribute('data-agy-cd-hidden') !== '1') {
        slot.hiddenEl.setAttribute('data-agy-cd-hidden', '1');
      }
      return;
    }

    // Re-parent the EXACT SAME mount node & live engine to the new host (zero phase reset!)
    detachHostBinding(slot);

    if (inlineMode) slot.mount.setAttribute('data-agy-cd-inline', '1');
    else slot.mount.removeAttribute('data-agy-cd-inline');

    if (hideTarget && hideTarget.isConnected && hideTarget.parentElement === host) {
      hideTarget.setAttribute('data-agy-cd-hidden', '1');
      host.insertBefore(slot.mount, hideTarget);
    } else {
      if (hideTarget && hideTarget.isConnected) {
        hideTarget.setAttribute('data-agy-cd-hidden', '1');
      }
      host.insertBefore(slot.mount, host.firstChild);
    }
    if (host !== slot.holdBar) {
      host.setAttribute('data-agy-cd-host', '1');
    }
    slot.host = host;
    slot.hiddenEl = hideTarget || null;
  }

  function destroyScopeSlot(scope) {
    const slot = scopeSlots.get(scope);
    if (!slot) return;
    detachHostBinding(slot);
    removeHoldBar(slot);
    try {
      if (slot.mount && slot.mount.parentNode) {
        slot.mount.parentNode.removeChild(slot.mount);
      }
    } catch {}
    scopeSlots.delete(scope);
  }

  function destroyExtraSlot(host) {
    const slot = extraSlots.get(host);
    if (!slot) return;
    detachHostBinding(slot);
    try {
      if (slot.mount && slot.mount.parentNode) {
        slot.mount.parentNode.removeChild(slot.mount);
      }
    } catch {}
    extraSlots.delete(host);
  }

  function measureReplyTextLength(scope) {
    if (!scope || !scope.isConnected) return 0;
    const blocks = scope.querySelectorAll('.planner-response-text, .markdown-body, .prose');
    if (blocks.length === 0) return 0;
    const last = blocks[blocks.length - 1];
    if (!last || isHiddenNode(last)) return 0;
    return (last.textContent || '').length;
  }

  function resolveDesiredState(detectedState, slot, now) {
    const mode = config.animationMode || 'auto';
    if (mode === 'cycle') {
      if (!slot) return CYCLE_ORDER[0];
      if (!slot.cycleStartAt) slot.cycleStartAt = now;
      const idx = Math.floor((now - slot.cycleStartAt) / CYCLE_INTERVAL_MS) % CYCLE_ORDER.length;
      return CYCLE_ORDER[idx];
    }
    if (mode !== 'auto' && core.STATE_CONFIGS && core.STATE_CONFIGS[mode]) {
      return mode;
    }
    return detectedState || 'default';
  }

  function createTurnEngine(initialState) {
    const reduced = config.respectReducedMotion && reducedMotion;
    const engine = core.createEngine({
      state: initialState,
      speed: config.speed,
      transitionMode: config.transitionMode,
      transitionScale: TRANSITION_SCALE,
      maxSeamWait: MAX_SEAM_WAIT_SEC,
      startGrow: !reduced,
    });
    if (reduced) engine.showStatic(initialState);
    return engine;
  }

  function reconcileScope(scope, theme, now) {
    const running = isScopeTurnRunning(scope);
    const blocked = running && isScopeWaitingApproval(scope);
    const liveTarget = findPrimaryTargetInScope(scope, running);
    let slot = scopeSlots.get(scope);

    // Track assistant streaming reply growth -> optional "write" animation during text streaming
    const replyLen = running ? measureReplyTextLength(scope) : 0;
    let isStreamingReply = false;
    if (slot && running) {
      if (typeof slot.lastReplyLen === 'number' && replyLen > slot.lastReplyLen) {
        slot.lastReplyGrowthAt = now;
      }
      slot.lastReplyLen = replyLen;
      if (slot.lastReplyGrowthAt && now - slot.lastReplyGrowthAt < REPLY_STREAM_HOLD_MS) {
        isStreamingReply = true;
      }
    }

    // Case 1: Live active status row right now
    if (liveTarget) {
      // Fix 3a: if generic agent-loading says "default" while assistant reply is actively streaming, show "write"
      const detected = blocked
        ? 'default'
        : liveTarget.state === 'default' && isStreamingReply
          ? 'write'
          : liveTarget.state;
      const desiredState = resolveDesiredState(detected, slot, now);

      if (!slot) {
        const { mount, svg, dotEls } = createSlotSvg();
        const engine = createTurnEngine(desiredState);
        slot = {
          scope,
          host: null,
          hiddenEl: null,
          holdBar: null,
          mount,
          svg,
          dotEls,
          engine,
          targetState: desiredState,
          isBlocked: blocked,
          lastActiveAt: now,
          cycleStartAt: now,
          lastReplyLen: replyLen,
          lastReplyGrowthAt: 0,
        };
        scopeSlots.set(scope, slot);
      } else {
        slot.lastActiveAt = now;
        slot.isBlocked = blocked;
        slot.engine.setSpeed(config.speed);
        slot.engine.setTransitionMode(config.transitionMode);
        if (slot.targetState !== desiredState || slot.engine.getTransitionPhase() === 'exit') {
          slot.targetState = desiredState;
          if (config.respectReducedMotion && reducedMotion) {
            slot.engine.showStatic(desiredState);
          } else {
            // Immediate transition when entering blocked approval state; seam-aware otherwise
            slot.engine.setState(desiredState, blocked);
          }
        }
      }

      attachMountToHost(slot, liveTarget.host, liveTarget.hideTarget, false);
      applySlotStyle(slot, theme);
      renderSlot(slot);
      return;
    }

    // Case 2: Inter-command gap or pure-text streaming reply while turn is still running
    if (running && config.enabled && config.scope !== 'thinking-only') {
      if (slot) {
        slot.lastActiveAt = now;
        slot.isBlocked = blocked;
        slot.engine.setSpeed(config.speed);
        slot.engine.setTransitionMode(config.transitionMode);

        const nextDetected = blocked ? 'default' : isStreamingReply ? 'write' : slot.targetState;
        const desiredState = resolveDesiredState(nextDetected, slot, now);
        if (slot.targetState !== desiredState || slot.engine.getTransitionPhase() === 'exit') {
          slot.targetState = desiredState;
          if (config.respectReducedMotion && reducedMotion) {
            slot.engine.showStatic(desiredState);
          } else {
            slot.engine.setState(desiredState, blocked);
          }
        }

        if (!slot.host || !slot.host.isConnected || isHiddenNode(slot.host)) {
          const fb = findGapFallbackHost(scope);
          if (fb) {
            attachMountToHost(slot, fb.host, fb.hideTarget, false);
          } else {
            const bar = ensureHoldBar(scope, slot);
            if (bar) attachMountToHost(slot, bar, null, true);
          }
        } else if (!slot.mount.isConnected) {
          attachMountToHost(slot, slot.host, slot.hiddenEl, slot.host === slot.holdBar);
        }

        applySlotStyle(slot, theme);
        renderSlot(slot);
        return;
      }

      // Brand-new turn (cancel button visible) before any tool row exists (e.g. pure text reply)
      const fb = findGapFallbackHost(scope);
      const initState = resolveDesiredState(blocked ? 'default' : 'default', null, now);
      const { mount, svg, dotEls } = createSlotSvg();
      const engine = createTurnEngine(initState);
      slot = {
        scope,
        host: null,
        hiddenEl: null,
        holdBar: null,
        mount,
        svg,
        dotEls,
        engine,
        targetState: initState,
        isBlocked: blocked,
        lastActiveAt: now,
        cycleStartAt: now,
        lastReplyLen: replyLen,
        lastReplyGrowthAt: 0,
      };
      if (fb) {
        scopeSlots.set(scope, slot);
        attachMountToHost(slot, fb.host, fb.hideTarget, false);
        applySlotStyle(slot, theme);
        renderSlot(slot);
      } else {
        const bar = ensureHoldBar(scope, slot);
        if (bar) {
          scopeSlots.set(scope, slot);
          attachMountToHost(slot, bar, null, true);
          applySlotStyle(slot, theme);
          renderSlot(slot);
        }
      }
      return;
    }

    // Case 3: Turn ended — hold brief debounce, then move to fallback if needed & gracefully collapseOut
    if (slot) {
      slot.isBlocked = false;
      const idleMs = now - slot.lastActiveAt;
      if (config.enabled && idleMs < TURN_END_DEBOUNCE_MS) {
        if (slot.host && slot.host.isConnected && !slot.mount.isConnected) {
          attachMountToHost(slot, slot.host, slot.hiddenEl, slot.host === slot.holdBar);
        }
        applySlotStyle(slot, theme);
        return;
      }

      if (!config.enabled || (config.respectReducedMotion && reducedMotion) || config.transitionMode === 'cut') {
        destroyScopeSlot(scope);
        return;
      }

      // Fix 3c: if React already removed the active host before exit played, park on fallback host to animate exit
      if (!slot.host || !slot.host.isConnected || !slot.mount.isConnected) {
        const fb = findGapFallbackHost(scope);
        if (fb) {
          attachMountToHost(slot, fb.host, fb.hideTarget, false);
        } else {
          destroyScopeSlot(scope);
          return;
        }
      }

      if (slot.engine.getTransitionPhase() !== 'exit') {
        slot.engine.collapseOut();
      }
      if (slot.engine.isExitComplete()) {
        destroyScopeSlot(scope);
      }
    }
  }

  function reconcileExtraSpinners(theme) {
    if (!config.enabled || config.scope !== 'all-spinners') {
      for (const host of [...extraSlots.keys()]) {
        destroyExtraSlot(host);
      }
      return;
    }

    const claimedHosts = new Set();
    for (const s of scopeSlots.values()) {
      if (s.host) claimedHosts.add(s.host);
    }

    const found = new Map();
    const spinners = document.querySelectorAll('[data-testid="status-loading-spinner"]');
    for (let i = 0; i < spinners.length && found.size < MAX_EXTRA_SLOTS; i += 1) {
      const sp = spinners[i];
      if (isHiddenNode(sp) || isForbidden(sp, true)) continue;
      if (!resolveScope(sp)) continue;
      const host = sp.parentElement;
      if (!host || isForbidden(host, true) || claimedHosts.has(host) || found.has(host)) continue;
      found.set(host, {
        host,
        spinner: sp,
        state: core.classifyActivity(extractActivityContext(host)),
      });
    }

    for (const host of [...extraSlots.keys()]) {
      if (!found.has(host)) destroyExtraSlot(host);
    }

    for (const { host, spinner, state } of found.values()) {
      let slot = extraSlots.get(host);
      if (!slot) {
        const { mount, svg, dotEls } = createSlotSvg();
        const engine = core.createEngine({
          state,
          speed: config.speed,
          transitionMode: config.transitionMode,
          transitionScale: TRANSITION_SCALE,
          maxSeamWait: MAX_SEAM_WAIT_SEC,
          startIn: !(config.respectReducedMotion && reducedMotion),
        });
        if (config.respectReducedMotion && reducedMotion) engine.showStatic(state);
        slot = {
          host: null,
          hiddenEl: null,
          holdBar: null,
          mount,
          svg,
          dotEls,
          engine,
          targetState: state,
          isBlocked: false,
        };
        extraSlots.set(host, slot);
      } else {
        slot.engine.setSpeed(config.speed);
        slot.engine.setTransitionMode(config.transitionMode);
        if (slot.targetState !== state) {
          slot.targetState = state;
          if (config.respectReducedMotion && reducedMotion) slot.engine.showStatic(state);
          else slot.engine.setState(state, false);
        }
      }
      attachMountToHost(slot, host, spinner, true);
      applySlotStyle(slot, theme);
      renderSlot(slot);
    }
  }

  function hasAnySlots() {
    return scopeSlots.size > 0 || extraSlots.size > 0;
  }

  function shouldAnimate() {
    if (destroyed || !config.enabled || !hasAnySlots()) return false;
    if (docHidden) return false;
    if (config.pauseWhenUnfocused && !winFocused) return false;
    if (config.respectReducedMotion && reducedMotion) return false;
    return true;
  }

  function stopLoop() {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    lastFrameTs = 0;
  }

  function tickFrame(ts) {
    rafId = null;
    if (!shouldAnimate()) {
      lastFrameTs = 0;
      return;
    }
    const dt = lastFrameTs > 0 ? Math.min(0.1, Math.max(0, (ts - lastFrameTs) / 1000)) : 0;
    lastFrameTs = ts;

    for (const [scope, slot] of [...scopeSlots.entries()]) {
      if (!scope.isConnected) {
        destroyScopeSlot(scope);
        continue;
      }
      slot.engine.step(dt);
      renderSlot(slot);
      if (slot.engine.isExitComplete()) {
        destroyScopeSlot(scope);
      }
    }

    for (const [host, slot] of [...extraSlots.entries()]) {
      if (!host.isConnected || !slot.mount.isConnected) {
        destroyExtraSlot(host);
        continue;
      }
      slot.engine.step(dt);
      renderSlot(slot);
    }

    if (shouldAnimate()) {
      rafId = requestAnimationFrame(tickFrame);
    }
  }

  function ensureLoop() {
    if (shouldAnimate()) {
      if (rafId === null) {
        lastFrameTs = nowMs();
        rafId = requestAnimationFrame(tickFrame);
      }
    } else {
      stopLoop();
      for (const slot of scopeSlots.values()) renderSlot(slot);
      for (const slot of extraSlots.values()) renderSlot(slot);
    }
  }

  function reconcile() {
    if (destroyed) return;
    lastReconcileAt = nowMs();
    ensureStyle();
    const theme = sampleThemeSnapshot();
    applyRootAttributes(theme);

    const now = lastReconcileAt;
    const visibleScopes = new Set();
    const scopeEls = document.querySelectorAll(SCOPE_SEL);
    for (let i = 0; i < scopeEls.length; i += 1) {
      const sc = scopeEls[i];
      if (!isHiddenNode(sc)) {
        visibleScopes.add(sc);
      }
    }

    for (const sc of [...scopeSlots.keys()]) {
      if (!visibleScopes.has(sc) || !sc.isConnected) {
        destroyScopeSlot(sc);
      }
    }

    for (const sc of visibleScopes) {
      reconcileScope(sc, theme, now);
    }

    reconcileExtraSpinners(theme);
    ensureLoop();
  }

  // Fix 3i: coalesce bursty DOM mutations (e.g. token streaming) to at most once per ~90ms
  function scheduleReconcile() {
    if (destroyed || reconcileTimer !== null) return;
    const elapsed = nowMs() - lastReconcileAt;
    const wait = elapsed >= RECONCILE_THROTTLE_MS ? 16 : RECONCILE_THROTTLE_MS - elapsed;
    reconcileTimer = setTimeout(() => {
      reconcileTimer = null;
      reconcile();
    }, wait);
  }

  function onVisibilityChange() {
    docHidden = document.hidden;
    ensureLoop();
  }

  function onWindowFocus() {
    winFocused = true;
    ensureLoop();
  }

  function onWindowBlur() {
    winFocused = false;
    ensureLoop();
  }

  function onMotionChange(evt) {
    reducedMotion = Boolean(evt?.matches);
    reconcile();
  }

  ensureStyle();
  if (typeof window.matchMedia === 'function') {
    motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    reducedMotion = Boolean(motionQuery?.matches);
    motionQuery?.addEventListener?.('change', onMotionChange);
  }

  document.addEventListener('visibilitychange', onVisibilityChange);
  window.addEventListener('focus', onWindowFocus);
  window.addEventListener('blur', onWindowBlur);

  observer = new MutationObserver((records) => {
    for (let i = 0; i < records.length; i += 1) {
      const rec = records[i];
      if (isOwnNode(rec.target)) continue;
      if (
        rec.type === 'attributes' &&
        (rec.attributeName === 'data-agy-cd-host' ||
          rec.attributeName === 'data-agy-cd-hidden' ||
          rec.attributeName === 'data-agy-cd-color-mode' ||
          rec.attributeName === 'data-agy-cd-theme-tone')
      ) {
        continue;
      }
      scheduleReconcile();
      return;
    }
  });

  if (document.body) {
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: [
        'class',
        'data-op-thought-state',
        'data-ag-cs-spark-streaming',
        'data-testid',
        'aria-expanded',
        'hidden',
      ],
    });
  }

  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['class', 'style', 'data-ag-cs-style', 'data-ag-cs-palette', 'data-ag-cs-accent', 'data-theme'],
  });

  scanTimer = setInterval(reconcile, 350);
  reconcile();

  function updateConfig(nextConfig) {
    if (destroyed || !nextConfig || typeof nextConfig !== 'object') return false;
    config = { ...config, ...nextConfig };
    reconcile();
    return true;
  }

  function getSnapshot() {
    const activeStates = [];
    for (const slot of scopeSlots.values()) {
      activeStates.push(slot.engine.getState());
    }
    for (const slot of extraSlots.values()) {
      activeStates.push(slot.engine.getState());
    }
    return {
      version,
      enabled: Boolean(config.enabled),
      activeCount: scopeSlots.size + extraSlots.size,
      activeStates,
      theme: sampleThemeSnapshot(),
    };
  }

  function destroy() {
    if (destroyed) return true;
    destroyed = true;
    stopLoop();
    if (scanTimer !== null) {
      clearInterval(scanTimer);
      scanTimer = null;
    }
    if (reconcileTimer !== null) {
      clearTimeout(reconcileTimer);
      reconcileTimer = null;
    }
    try { observer?.disconnect(); } catch {}
    observer = null;

    document.removeEventListener('visibilitychange', onVisibilityChange);
    window.removeEventListener('focus', onWindowFocus);
    window.removeEventListener('blur', onWindowBlur);
    motionQuery?.removeEventListener?.('change', onMotionChange);

    for (const scope of [...scopeSlots.keys()]) destroyScopeSlot(scope);
    for (const host of [...extraSlots.keys()]) destroyExtraSlot(host);

    document.querySelectorAll('[data-agy-cd-own="1"]').forEach((el) => el.remove());
    document.querySelectorAll('[data-agy-cd-hidden="1"]').forEach((el) => el.removeAttribute('data-agy-cd-hidden'));
    document.querySelectorAll('[data-agy-cd-host="1"]').forEach((el) => el.removeAttribute('data-agy-cd-host'));

    const rootEl = document.documentElement;
    rootEl.removeAttribute('data-agy-cd-color-mode');
    rootEl.removeAttribute('data-agy-cd-theme-tone');
    rootEl.style.removeProperty('--agy-cd-size');
    rootEl.style.removeProperty('--agy-cd-custom-color');

    if (window[GLOBAL_KEY]?.version === version) {
      delete window[GLOBAL_KEY];
    }
    return true;
  }

  window[GLOBAL_KEY] = {
    version,
    updateConfig,
    refresh: () => {
      reconcile();
      return getSnapshot();
    },
    getSnapshot,
    destroy,
  };

  return getSnapshot();
})
