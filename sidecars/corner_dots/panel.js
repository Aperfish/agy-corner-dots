(function () {
  'use strict';

  const core = window.__agyCornerDotsCore;
  const tokenMeta = document.querySelector('meta[name="agy-sidecar-token"]');
  const SIDECAR_TOKEN = tokenMeta ? tokenMeta.getAttribute('content') || '' : '';

  const I18N = {
    'zh-CN': {
      title: 'Corner Dots',
      resyncTitle: '重新同步到 Antigravity 窗口',
      previewTitle: '六态动效实时预览',
      autoCycle: '自动轮播',
      autoCycleOn: '轮播中…',
      enableLabel: '启用 Corner Dots 动效',
      enableHint: '关闭后无损恢复原生与主题图标',
      animModeLabel: '动效触发模式',
      animModeAuto: '六态自动语义切换（思考/搜索/读/写/代码/默认）',
      animModeCycle: '六态自动轮播（完整展示全部 6 种动效）',
      animModeDefault: '固定：default（景深呼吸）',
      animModeSearch: '固定：search（旋转木马）',
      animModeWrite: '固定：write（键帽双跳）',
      animModeRead: '固定：read（六角星摆动）',
      animModeCode: '固定：code（四角弧线交换）',
      animModeThink: '固定：think（3D 陀螺环）',
      scopeLabel: '挂载范围',
      scopeStatusRows: '对话实时状态行（推荐，零冲突）',
      scopeThinkingOnly: '仅思考中（Thinking）',
      scopeAllSpinners: '全部对话与步骤加载指示器',
      colorLabel: '配色策略',
      colorTheme: '自动跟随当前主题主色（推荐）',
      colorCamp: '跟随模型阵营色（Obsidian Prism 联动）',
      colorClaude: 'Claude 经典陶土橙（#D97757）',
      colorText: '跟随状态行文字色（currentColor）',
      colorCustom: '自定义颜色',
      sizeLabel: '图标尺寸',
      speedLabel: '播放速度',
      transitionLabel: '状态切换方式',
      transHub: '中心汇聚平滑变形（Hub）',
      transCut: '直接切换（Cut）',
      reducedMotionLabel: '尊重系统减少动效',
      reducedMotionHint: '不受 Obsidian Prism 轻柔模式冻结',
      pauseBlurLabel: '窗口失焦时暂停动画',
      pauseBlurHint: '副屏挂机时建议保持关闭，仅隐藏窗口暂停',
      resetBtn: '恢复默认',
      connected: (n, port) => `已挂载 ${n} 个窗口 · CDP :${port}`,
      disabled: '已暂停（原界面已无损还原）',
      disconnected: '未检测到 Antigravity CDP 端口',
      prismCompat: (pal) => `Obsidian Prism 兼容${pal ? ` · ${pal}` : ''}`,
      marketCompat: (tone) => `主题自适应 · ${tone === 'light' ? '浅色' : '深色'}`,
      activeDetail: (states) =>
        states.length > 0 ? `当前活跃状态：${states.join(', ')}` : '等待对话思考或工具调用…',
      stateMock: {
        default: '处理中…',
        think: '正在思考…',
        search: '正在搜索代码与网页…',
        read: '正在读取文件…',
        write: '正在编辑文件…',
        code: '正在执行命令…',
      },
    },
    en: {
      title: 'Corner Dots',
      resyncTitle: 'Resync to Antigravity windows',
      previewTitle: 'Six-State Live Playground',
      autoCycle: 'Auto Cycle',
      autoCycleOn: 'Cycling…',
      enableLabel: 'Enable Corner Dots',
      enableHint: 'Disabling cleanly restores native & theme icons',
      animModeLabel: 'Animation Mode',
      animModeAuto: 'Auto 6-state semantic (think/search/read/write/code/default)',
      animModeCycle: 'Auto-cycle all 6 animations',
      animModeDefault: 'Fixed: default (Depth breath)',
      animModeSearch: 'Fixed: search (Carousel)',
      animModeWrite: 'Fixed: write (Keycaps)',
      animModeRead: 'Fixed: read (Star)',
      animModeCode: 'Fixed: code (Square)',
      animModeThink: 'Fixed: think (Gyroscope)',
      scopeLabel: 'Mount Scope',
      scopeStatusRows: 'Live conversation status rows (Recommended)',
      scopeThinkingOnly: 'Thinking header only',
      scopeAllSpinners: 'All conversation & step spinners',
      colorLabel: 'Color Adaptation',
      colorTheme: 'Follow active theme accent (Recommended)',
      colorCamp: 'Follow model camp color (Obsidian Prism)',
      colorClaude: 'Claude Terracotta (#D97757)',
      colorText: 'Follow row text (currentColor)',
      colorCustom: 'Custom color',
      sizeLabel: 'Icon Size',
      speedLabel: 'Playback Speed',
      transitionLabel: 'State Transition',
      transHub: 'Moving-loop Hub morph (Smooth)',
      transCut: 'Direct cut',
      reducedMotionLabel: 'Respect Reduced Motion',
      reducedMotionHint: 'Independent from Obsidian Prism subtle mode',
      pauseBlurLabel: 'Pause When Unfocused',
      pauseBlurHint: 'Leave off for secondary monitors; hidden tabs still pause',
      resetBtn: 'Reset Defaults',
      connected: (n, port) => `Mounted on ${n} window(s) · CDP :${port}`,
      disabled: 'Paused (host UI cleanly restored)',
      disconnected: 'Antigravity CDP port not detected',
      prismCompat: (pal) => `Obsidian Prism Ready${pal ? ` · ${pal}` : ''}`,
      marketCompat: (tone) => `Theme Synced · ${tone === 'light' ? 'Light' : 'Dark'}`,
      activeDetail: (states) =>
        states.length > 0 ? `Live states: ${states.join(', ')}` : 'Waiting for active thinking or tool row…',
      stateMock: {
        default: 'Working…',
        think: 'Thinking…',
        search: 'Searching codebase…',
        read: 'Reading files…',
        write: 'Editing files…',
        code: 'Running command…',
      },
    },
  };

  let currentLang = navigator.language && navigator.language.toLowerCase().startsWith('zh') ? 'zh-CN' : 'en';
  let currentConfig = null;
  let currentTheme = null;
  let previewState = 'think';
  let autoCycle = false;
  let cycleTimer = null;

  const els = {
    brandDot: document.getElementById('brand-status-dot'),
    versionPill: document.getElementById('version-pill'),
    langBtn: document.getElementById('lang-btn'),
    resyncBtn: document.getElementById('resync-btn'),
    statusSummary: document.getElementById('status-summary'),
    statusDetail: document.getElementById('status-detail'),
    compatChip: document.getElementById('compat-chip'),
    previewSvg: document.getElementById('preview-svg'),
    mockInlineSvg: document.getElementById('mock-inline-svg'),
    mockStateLabel: document.getElementById('mock-state-label'),
    stateGrid: document.getElementById('state-grid'),
    cycleBtn: document.getElementById('cycle-btn'),
    optEnabled: document.getElementById('opt-enabled'),
    optAnimMode: document.getElementById('opt-anim-mode'),
    optScope: document.getElementById('opt-scope'),
    optColorMode: document.getElementById('opt-color-mode'),
    customColorRow: document.getElementById('custom-color-row'),
    optCustomColor: document.getElementById('opt-custom-color'),
    optCustomHex: document.getElementById('opt-custom-hex'),
    optSize: document.getElementById('opt-size'),
    valSize: document.getElementById('val-size'),
    optSpeed: document.getElementById('opt-speed'),
    valSpeed: document.getElementById('val-speed'),
    optTransition: document.getElementById('opt-transition'),
    optReducedMotion: document.getElementById('opt-reduced-motion'),
    optPauseBlur: document.getElementById('opt-pause-blur'),
    resetBtn: document.getElementById('reset-btn'),
  };

  const previewEllipses = Array.from(els.previewSvg.querySelectorAll('ellipse'));
  const inlineEllipses = Array.from(els.mockInlineSvg.querySelectorAll('ellipse'));

  const tileRunners = Array.from(document.querySelectorAll('.tile-svg[data-tile-state]')).map((svg) => {
    const st = svg.getAttribute('data-tile-state');
    return {
      state: st,
      ellipses: Array.from(svg.querySelectorAll('ellipse')),
      engine: core.createEngine({ state: st, speed: 1, transitionMode: 'hub' }),
    };
  });

  const previewEngine = core.createEngine({
    state: previewState,
    speed: 1,
    transitionMode: 'hub',
    transitionScale: 0.85,
    maxSeamWait: 0.9,
  });

  function dict() {
    return I18N[currentLang] || I18N['zh-CN'];
  }

  function applyI18n() {
    const t = dict();
    document.querySelectorAll('[data-i18n]').forEach((node) => {
      const key = node.getAttribute('data-i18n');
      if (key && typeof t[key] === 'string') {
        node.textContent = t[key];
      }
    });
    document.querySelectorAll('[data-i18n-title]').forEach((node) => {
      const key = node.getAttribute('data-i18n-title');
      if (key && typeof t[key] === 'string') {
        node.setAttribute('title', t[key]);
      }
    });
    els.cycleBtn.textContent = autoCycle ? t.autoCycleOn : t.autoCycle;
    els.mockStateLabel.textContent = t.stateMock[previewState] || 'Working…';
  }

  function resolvePreviewDotColor(cfg, theme) {
    const mode = cfg?.colorMode || 'theme';
    const isDark = theme ? theme.isDark !== false : true;
    if (mode === 'claude') return '#D97757';
    if (mode === 'text') return theme?.foreground || (isDark ? '#eef0f6' : '#1f2328');
    if (mode === 'custom') return cfg?.customColor || '#D97757';
    return theme?.primary || '#669DF6';
  }

  function applyHostTheme(theme, cfg) {
    const root = document.documentElement;
    if (theme && typeof theme === 'object') {
      if (theme.background) root.style.setProperty('--cd-bg', theme.background);
      if (theme.card) root.style.setProperty('--cd-card', theme.card);
      if (theme.foreground) root.style.setProperty('--cd-fg', theme.foreground);
      if (theme.mutedForeground) root.style.setProperty('--cd-muted', theme.mutedForeground);
      if (theme.border) root.style.setProperty('--cd-border', theme.border);
      if (theme.primary) root.style.setProperty('--cd-primary', theme.primary);
      if (theme.primaryForeground) root.style.setProperty('--cd-primary-fg', theme.primaryForeground);
      root.style.colorScheme = theme.isDark === false ? 'light' : 'dark';
    }
    const dotColor = resolvePreviewDotColor(cfg || currentConfig, theme || currentTheme);
    root.style.setProperty('--cd-dot-color', dotColor);
  }

  function renderEllipses(ellipses, pose) {
    const unused = ellipses.length - pose.length;
    for (let i = 0; i < ellipses.length; i += 1) {
      const el = ellipses[i];
      if (i < unused) {
        el.setAttribute('cx', '24');
        el.setAttribute('cy', '24');
        el.setAttribute('rx', '0');
        el.setAttribute('ry', '0');
        el.setAttribute('opacity', '0');
      } else {
        const s = pose[i - unused];
        el.setAttribute('cx', s.cx.toFixed(2));
        el.setAttribute('cy', s.cy.toFixed(2));
        el.setAttribute('rx', Math.max(0, s.rx).toFixed(2));
        el.setAttribute('ry', Math.max(0, s.ry).toFixed(2));
        el.setAttribute('opacity', s.opacity.toFixed(3));
      }
    }
  }

  let lastTs = performance.now();
  function animatePreview(ts) {
    const dt = Math.min(0.1, Math.max(0, (ts - lastTs) / 1000));
    lastTs = ts;
    previewEngine.step(dt);
    const pose = previewEngine.currentPose();
    renderEllipses(previewEllipses, pose);
    renderEllipses(inlineEllipses, pose);
    for (let i = 0; i < tileRunners.length; i += 1) {
      tileRunners[i].engine.step(dt);
      renderEllipses(tileRunners[i].ellipses, tileRunners[i].engine.currentPose());
    }
    requestAnimationFrame(animatePreview);
  }
  requestAnimationFrame(animatePreview);

  function setPreviewState(next) {
    previewState = next;
    previewEngine.setState(next, false);
    els.stateGrid.querySelectorAll('.state-btn').forEach((btn) => {
      btn.classList.toggle('is-active', btn.getAttribute('data-state') === next);
    });
    els.mockStateLabel.textContent = dict().stateMock[next] || next;
  }

  function toggleAutoCycle() {
    autoCycle = !autoCycle;
    els.cycleBtn.classList.toggle('is-active', autoCycle);
    applyI18n();
    if (cycleTimer) {
      clearInterval(cycleTimer);
      cycleTimer = null;
    }
    if (autoCycle) {
      const order = core.STATE_ORDER;
      cycleTimer = setInterval(() => {
        const idx = order.indexOf(previewState);
        setPreviewState(order[(idx + 1) % order.length]);
      }, 2400);
    }
  }

  function applyConfigToUi(cfg) {
    currentConfig = cfg;
    if (cfg.language === 'zh-CN' || cfg.language === 'en') {
      currentLang = cfg.language;
    }
    els.optEnabled.checked = cfg.enabled !== false;
    els.optAnimMode.value = cfg.animationMode || 'auto';
    els.optScope.value = cfg.scope || 'status-rows';
    els.optColorMode.value = cfg.colorMode || 'theme';
    els.customColorRow.hidden = cfg.colorMode !== 'custom';
    els.optCustomColor.value = cfg.customColor || '#D97757';
    els.optCustomHex.value = cfg.customColor || '#D97757';

    const size = Number(cfg.size || 20);
    els.optSize.value = String(size);
    els.valSize.textContent = `${size} px`;
    els.mockInlineSvg.setAttribute('width', String(size));
    els.mockInlineSvg.setAttribute('height', String(size));

    const speed = Number(cfg.speed || 1);
    els.optSpeed.value = String(speed);
    els.valSpeed.textContent = `${speed.toFixed(2)}×`;
    previewEngine.setSpeed(speed);
    for (let i = 0; i < tileRunners.length; i += 1) tileRunners[i].engine.setSpeed(speed);

    els.optTransition.value = cfg.transitionMode || 'hub';
    previewEngine.setTransitionMode(cfg.transitionMode || 'hub');

    els.optReducedMotion.checked = cfg.respectReducedMotion !== false;
    els.optPauseBlur.checked = cfg.pauseWhenUnfocused === true;

    applyHostTheme(currentTheme, cfg);
    applyI18n();
  }

  function renderStatus(data) {
    const t = dict();
    if (data.pluginVersion) {
      els.versionPill.textContent = `v${data.pluginVersion}`;
    }
    if (data.theme) {
      currentTheme = data.theme;
      applyHostTheme(currentTheme, data.config || currentConfig);
    }
    if (data.config) {
      applyConfigToUi(data.config);
    }

    const mountedCount = Array.isArray(data.windows) ? data.windows.filter((w) => w.mounted).length : 0;
    const enabled = data.config?.enabled !== false;

    els.brandDot.classList.remove('is-ok', 'is-warn');
    if (!enabled) {
      els.statusSummary.textContent = t.disabled;
      els.statusDetail.textContent = '';
    } else if (data.cdpPort && mountedCount > 0) {
      els.brandDot.classList.add('is-ok');
      els.statusSummary.textContent = t.connected(mountedCount, data.cdpPort);
      els.statusDetail.textContent = t.activeDetail(data.activeStates || []);
    } else {
      els.brandDot.classList.add('is-warn');
      els.statusSummary.textContent = t.disconnected;
      els.statusDetail.textContent = data.lastError || '';
    }

    if (currentTheme) {
      els.compatChip.hidden = false;
      els.compatChip.textContent = currentTheme.prismDetected
        ? t.prismCompat(currentTheme.prismPalette)
        : t.marketCompat(currentTheme.isDark ? 'dark' : 'light');
    } else {
      els.compatChip.hidden = true;
    }
  }

  async function apiHeaders() {
    const h = { 'Content-Type': 'application/json' };
    if (SIDECAR_TOKEN) h['X-Sidecar-Token'] = SIDECAR_TOKEN;
    return h;
  }

  async function fetchStatus() {
    try {
      const res = await fetch('/api/status', { cache: 'no-store' });
      if (!res.ok) return;
      renderStatus(await res.json());
    } catch {}
  }

  async function pushPatch(patch) {
    try {
      const res = await fetch('/api/config', {
        method: 'POST',
        headers: await apiHeaders(),
        body: JSON.stringify(patch),
      });
      if (!res.ok) return;
      renderStatus(await res.json());
    } catch {}
  }

  // Event bindings
  els.stateGrid.addEventListener('click', (evt) => {
    const btn = evt.target.closest('.state-btn');
    if (!btn) return;
    if (autoCycle) toggleAutoCycle();
    setPreviewState(btn.getAttribute('data-state'));
  });

  els.cycleBtn.addEventListener('click', toggleAutoCycle);

  els.langBtn.addEventListener('click', () => {
    currentLang = currentLang === 'zh-CN' ? 'en' : 'zh-CN';
    applyI18n();
    pushPatch({ language: currentLang });
  });

  els.resyncBtn.addEventListener('click', async () => {
    try {
      const res = await fetch('/api/reinject', { method: 'POST', headers: await apiHeaders() });
      if (res.ok) renderStatus(await res.json());
    } catch {}
  });

  els.resetBtn.addEventListener('click', async () => {
    try {
      const res = await fetch('/api/reset', { method: 'POST', headers: await apiHeaders() });
      if (res.ok) renderStatus(await res.json());
    } catch {}
  });

  els.optEnabled.addEventListener('change', () => pushPatch({ enabled: els.optEnabled.checked }));
  els.optAnimMode.addEventListener('change', () => pushPatch({ animationMode: els.optAnimMode.value }));
  els.optScope.addEventListener('change', () => pushPatch({ scope: els.optScope.value }));
  els.optColorMode.addEventListener('change', () => {
    const mode = els.optColorMode.value;
    els.customColorRow.hidden = mode !== 'custom';
    applyHostTheme(currentTheme, { ...(currentConfig || {}), colorMode: mode });
    pushPatch({ colorMode: mode });
  });
  els.optCustomColor.addEventListener('input', () => {
    const hex = els.optCustomColor.value.toUpperCase();
    els.optCustomHex.value = hex;
    applyHostTheme(currentTheme, { ...(currentConfig || {}), colorMode: 'custom', customColor: hex });
  });
  els.optCustomColor.addEventListener('change', () => {
    pushPatch({ customColor: els.optCustomColor.value.toUpperCase() });
  });
  els.optCustomHex.addEventListener('change', () => {
    const raw = els.optCustomHex.value.trim();
    if (/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(raw)) {
      const hex = raw.toUpperCase();
      els.optCustomColor.value = hex.length === 4
        ? `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}`
        : hex;
      pushPatch({ customColor: hex });
    }
  });

  els.optSize.addEventListener('input', () => {
    const sz = Number(els.optSize.value);
    els.valSize.textContent = `${sz} px`;
    els.mockInlineSvg.setAttribute('width', String(sz));
    els.mockInlineSvg.setAttribute('height', String(sz));
  });
  els.optSize.addEventListener('change', () => pushPatch({ size: Number(els.optSize.value) }));

  els.optSpeed.addEventListener('input', () => {
    const sp = Number(els.optSpeed.value);
    els.valSpeed.textContent = `${sp.toFixed(2)}×`;
    previewEngine.setSpeed(sp);
    for (let i = 0; i < tileRunners.length; i += 1) tileRunners[i].engine.setSpeed(sp);
  });
  els.optSpeed.addEventListener('change', () => pushPatch({ speed: Number(els.optSpeed.value) }));

  els.optTransition.addEventListener('change', () => {
    previewEngine.setTransitionMode(els.optTransition.value);
    pushPatch({ transitionMode: els.optTransition.value });
  });
  els.optReducedMotion.addEventListener('change', () =>
    pushPatch({ respectReducedMotion: els.optReducedMotion.checked })
  );
  els.optPauseBlur.addEventListener('change', () =>
    pushPatch({ pauseWhenUnfocused: els.optPauseBlur.checked })
  );

  applyI18n();
  fetchStatus();
  setInterval(fetchStatus, 3500);
})();
