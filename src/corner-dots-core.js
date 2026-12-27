/**
 * AGY Corner Dots — Core Math Engine, Seam-Aware Hub State Machine,
 * and Antigravity Bilingual Semantic Activity Classifier.
 *
 * Analytical parametric equations and `seam -> out -> hub -> in -> loop`
 * hub transition engine adapted from sentacraft/corner-dots
 * (https://github.com/sentacraft/corner-dots), MIT License.
 * Copyright (c) 2026 SentaCraft.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.__agyCornerDotsCore = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  const TAU = 2 * Math.PI;

  const STATE_ORDER = Object.freeze([
    'default',
    'think',
    'search',
    'read',
    'write',
    'code',
  ]);

  const STATE_CONFIGS = Object.freeze({
    default: Object.freeze({ period: 1.3333, seams: Object.freeze([0, 0.5]), dots: 3 }),
    search: Object.freeze({ period: 0.6667, seams: Object.freeze([0, 0.5]), dots: 3 }),
    write: Object.freeze({ period: 2.0, seams: Object.freeze([0, 0.333, 0.667]), dots: 3 }),
    read: Object.freeze({ period: 2.0, seams: Object.freeze([0, 0.5]), dots: 3 }),
    code: Object.freeze({ period: 2.5, seams: Object.freeze([0, 0.25, 0.5, 0.75]), dots: 4 }),
    think: Object.freeze({ period: 3.6667, seams: Object.freeze([0, 0.5]), dots: 3 }),
  });

  const HUB = Object.freeze({
    cx: 24,
    cy: 24,
    rx: 4.1,
    ry: 4.1,
    opacity: 1,
  });

  const HUB_VANISH = Object.freeze({
    cx: 24,
    cy: 24,
    rx: 0.5,
    ry: 0.5,
    opacity: 0,
  });

  function normalizeState(state) {
    if (state === 'idle' || state == null || state === '') return 'default';
    const key = String(state).trim().toLowerCase();
    if (key === 'idle') return 'default';
    if (!Object.prototype.hasOwnProperty.call(STATE_CONFIGS, key)) {
      throw new RangeError(`Unknown CornerDots state: "${String(state)}"`);
    }
    return key;
  }

  function lerp(a, b, t) {
    return (1 - t) * a + t * b;
  }

  function dot(cx, cy, rx, ry) {
    return { cx, cy, rx, ry: ry === undefined ? rx : ry, opacity: 1 };
  }

  // Analytical parametric equations in canonical 48x48 viewBox centered at (24, 24)
  const MODELS = {
    // Depth breath: outer dots glide inward and shrink while center dot grows
    default(u) {
      let w = 0.5 - 0.5 * Math.cos(TAU * u);
      w = w * w * (3 - 2 * w);
      const spread = lerp(16.2, 11.2, w);
      const r = lerp(4.2, 2.85, w);
      return [
        dot(24 - spread, 24, r),
        dot(24, 24, lerp(2.85, 4.15, w)),
        dot(24 + spread, 24, r),
      ];
    },

    // Carousel: one large dot sweeps right in front while two small ones return behind
    search(u) {
      return [0, 2 / 3, 1 / 3].map((offset) => {
        const a = TAU * (u / 3 + offset);
        const orbit =
          a +
          (Math.PI / 6) * (1 - Math.cos(a)) +
          (Math.PI / (6 * Math.sqrt(3))) * Math.sin(a);
        const back = (1 - Math.sin(orbit)) / 2;
        return dot(24 - 15.8 * Math.cos(orbit), 24, 4.15 - 2 * back * back * back);
      });
    },

    // Keycaps: tight left-to-right double-hop ripple with mid-air stretch and landing squash
    write(u) {
      const r0 = 4.34;
      const floor = 28.65;
      const t1 = 0.345;
      const t2 = 0.686;
      return [0, 1, 2].map((k) => {
        const x = 6.95 + 17.05 * k;
        const t = (u + 0.026 - k / 12 + 1) % 1;
        if (t < t1) {
          const q = t / t1;
          const s = Math.sin(Math.PI * q);
          const sq = Math.max(0, (q - 0.72) / 0.28);
          return dot(x, floor - 15.48 * Math.pow(s, 1.35), r0, r0 + 1.29 * s - 1.09 * sq * sq);
        }
        if (t < t2) {
          const q = (t - t1) / (t2 - t1);
          const s = Math.sin(Math.PI * q);
          const sq = Math.max(0, (0.22 - q) / 0.22);
          return dot(x, floor - 13.5 * Math.pow(s, 1.35), r0, r0 + 1.24 * s - 1.09 * sq * sq);
        }
        return dot(x, floor, r0, r0);
      });
    },

    // Star: three dots swing along axes 60 degrees apart, shrinking sharply through center
    read(u) {
      return [30, 90, -30].map((degrees, k) => {
        const th = TAU * (u + 0.67 - k / 6);
        const swing = Math.sin(th);
        const axis = (degrees * Math.PI) / 180;
        const rad = 0.7 + 4.18 * Math.abs(Math.sin(th + 0.134));
        return dot(24 + 15.24 * swing * Math.cos(axis), 24 + 15.24 * swing * Math.sin(axis), rad);
      });
    },

    // Square: four beats, each swapping one diagonal pair along bowed arcs while the other rests
    code(u) {
      const beat = Math.floor(u * 4);
      const t = Math.min(1, Math.max(0, u * 4 - beat));
      const eased = t * t * t * (t * (6 * t - 15) + 10);
      const corners = [
        [-11.73, -11.9],
        [11.73, -11.9],
        [11.73, 11.9],
        [-11.73, 11.9],
      ];
      return corners.map(([x, y], k) => {
        const pair = k % 2;
        const done = Math.floor((beat + 1 - pair) / 2);
        const sign = done % 2 === 1 ? -1 : 1;
        const sx = x * sign;
        const sy = y * sign;
        const theta = beat % 2 === pair ? Math.PI * eased : 0;
        const rot = pair === 0 ? -1 : 1;
        const ca = Math.cos(theta);
        const sa = Math.sin(theta);
        return dot(
          24 + sx * ca - rot * 0.1 * sy * sa,
          24 + sy * ca + rot * 0.81 * sx * sa,
          4.4 + 0.34 * sa * sa
        );
      });
    },

    // Gyroscope ring: three dots 120 degrees apart on one 3D ring, spinning two eased turns
    // while pitching forward on turn 1 and backward on turn 2 under perspective projection
    think(u) {
      const R = 16.26;
      const d = 64.27;
      const r0 = 3.62;
      const half = u < 0.5 ? 0 : 1;
      const s = (u * 2) % 1;
      const spin = 2.475 - TAU * (half + s - (0.383 * Math.sin(TAU * s)) / TAU);
      const bell =
        Math.pow(Math.sin(Math.PI * s), 2) *
        Math.exp(-0.5 * Math.pow((s - 0.365) / 0.182, 2));
      const alpha = ((half === 0 ? -37.37 : 32.05) * Math.PI * bell) / 180;
      const sa = Math.sin(alpha);
      const ca = Math.cos(alpha);
      return [0, 1, 2].map((k) => {
        const ph = spin + (k * TAU) / 3;
        const X = R * Math.cos(ph);
        const Zp = R * Math.sin(ph);
        const Y = -Zp * sa;
        const Z = Zp * ca;
        const sc = d / (d - Z);
        return dot(24 + X * sc, 24 + Y * sc, r0 * sc);
      });
    },
  };

  function identityLoops(state) {
    return state === 'search' ? 3 : 1;
  }

  function easeInOutCubic(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  function easeOutCubic(t) {
    return 1 - Math.pow(1 - t, 3);
  }

  function lerpSample(a, b, t) {
    return {
      cx: lerp(a.cx, b.cx, t),
      cy: lerp(a.cy, b.cy, t),
      rx: lerp(a.rx, b.rx, t),
      ry: lerp(a.ry, b.ry, t),
      opacity: lerp(a.opacity, b.opacity, t),
    };
  }

  function evaluateState(state, u) {
    const name = normalizeState(state);
    const loops = identityLoops(name);
    return MODELS[name](u - Math.floor(u / loops) * loops);
  }

  function evaluateHubTransition(state, direction, progress, seamPhase = 0) {
    const t = Math.min(1, Math.max(0, progress));
    if (direction === 'out') {
      const e = easeInOutCubic(t);
      return evaluateState(state, seamPhase).map((pose) => lerpSample(pose, HUB, e));
    }
    if (direction === 'exit') {
      const e = easeInOutCubic(t);
      return evaluateState(state, seamPhase).map((pose) => lerpSample(pose, HUB_VANISH, e));
    }
    const e = easeOutCubic(t);
    return evaluateState(state, 0).map((pose) => lerpSample(HUB, pose, e));
  }

  function nextSeamAfter(phase, seams) {
    let best = Infinity;
    for (let i = 0; i < seams.length; i += 1) {
      const seam = seams[i];
      const candidate = Math.floor(phase - seam + 1e-9) + 1 + seam;
      if (candidate < best) best = candidate;
    }
    return best;
  }

  function createEngine(options = {}) {
    let currentState = normalizeState(options.state ?? 'default');
    let queuedState = null;
    let queuedImmediate = false;
    let speed = Number.isFinite(options.speed) ? Math.max(0.05, options.speed) : 1;
    let transitionMode = options.transitionMode === 'cut' ? 'cut' : 'hub';
    const outDuration = Math.max(0, Number.isFinite(options.outDuration) ? options.outDuration : 0.22);
    const inDuration = Math.max(0, Number.isFinite(options.inDuration) ? options.inDuration : 0.26);
    const exitDuration = Math.max(0, Number.isFinite(options.exitDuration) ? options.exitDuration : 0.18);
    // Cap how long we wait for a geometric seam so long-period loops (think: 3.67s, code: 2.5s)
    // still play visible hub morph transitions during fast agent steps.
    const maxSeamWait =
      options.maxSeamWait === Infinity
        ? Infinity
        : Number.isFinite(options.maxSeamWait)
          ? Math.max(0, options.maxSeamWait)
          : Infinity;
    const onStateChange = typeof options.onStateChange === 'function' ? options.onStateChange : null;
    const onPhaseChange = typeof options.onPhaseChange === 'function' ? options.onPhaseChange : null;

    let phase = 0;
    let transitionPhase = options.startIn && transitionMode === 'hub' ? 'in' : 'loop';
    let elapsed = 0;
    let exitComplete = false;

    function beginTransition() {
      const next = queuedState;
      if (next === null) return;
      queuedImmediate = false;
      exitComplete = false;
      if (transitionMode === 'cut') {
        queuedState = null;
        currentState = next;
        phase = 0;
        transitionPhase = 'loop';
        onStateChange?.(currentState);
        return;
      }
      elapsed = 0;
      transitionPhase = 'out';
      onPhaseChange?.('out');
    }

    function enterIn() {
      const next = queuedState ?? currentState;
      const changed = next !== currentState;
      currentState = next;
      queuedState = null;
      queuedImmediate = false;
      phase = 0;
      elapsed = 0;
      exitComplete = false;
      transitionPhase = 'in';
      if (changed) onStateChange?.(currentState);
      onPhaseChange?.('in');
    }

    function enterLoop() {
      phase = 0;
      elapsed = 0;
      exitComplete = false;
      transitionPhase = 'loop';
      onPhaseChange?.('loop');
    }

    return {
      setState(next, immediate = false) {
        const state = normalizeState(next);

        // Revive cleanly if we were in the middle of collapsing out
        if (transitionPhase === 'exit') {
          exitComplete = false;
          currentState = state;
          queuedState = null;
          queuedImmediate = false;
          phase = 0;
          elapsed = 0;
          transitionPhase = transitionMode === 'hub' ? 'in' : 'loop';
          onStateChange?.(currentState);
          onPhaseChange?.(transitionPhase);
          return;
        }

        if (state === currentState && transitionPhase === 'loop') {
          queuedState = null;
          queuedImmediate = false;
          return;
        }
        queuedState = state === currentState ? null : state;
        queuedImmediate = Boolean(immediate) && queuedState !== null;

        if (queuedState !== null && transitionPhase === 'loop') {
          if (queuedImmediate) {
            beginTransition();
          } else if (Number.isFinite(maxSeamWait)) {
            const cfg = STATE_CONFIGS[currentState];
            const waitSec = (nextSeamAfter(phase, cfg.seams) - phase) * cfg.period;
            if (waitSec > maxSeamWait) {
              queuedImmediate = true;
              beginTransition();
            }
          }
        }
      },

      collapseOut() {
        if (transitionPhase === 'exit') return;
        queuedState = null;
        queuedImmediate = false;
        exitComplete = false;
        if (transitionMode === 'cut' || exitDuration <= 0) {
          exitComplete = true;
          transitionPhase = 'exit';
          elapsed = exitDuration;
          onPhaseChange?.('exit');
          return;
        }
        elapsed = 0;
        transitionPhase = 'exit';
        onPhaseChange?.('exit');
      },

      isExitComplete() {
        return transitionPhase === 'exit' && exitComplete;
      },

      showStatic(state) {
        const next = normalizeState(state);
        const changed = next !== currentState;
        const wasTransitioning = transitionPhase !== 'loop';
        currentState = next;
        queuedState = null;
        queuedImmediate = false;
        phase = 0;
        elapsed = 0;
        exitComplete = false;
        transitionPhase = 'loop';
        if (changed) onStateChange?.(currentState);
        if (wasTransitioning) onPhaseChange?.('loop');
      },

      setSpeed(nextSpeed) {
        if (Number.isFinite(nextSpeed)) {
          speed = Math.min(3, Math.max(0.1, nextSpeed));
        }
      },

      setTransitionMode(mode) {
        transitionMode = mode === 'cut' ? 'cut' : 'hub';
      },

      getState() {
        return currentState;
      },

      getQueuedState() {
        return queuedState;
      },

      getPhase() {
        return phase - Math.floor(phase);
      },

      getTransitionPhase() {
        return transitionPhase;
      },

      step(dt) {
        let remaining = Number.isFinite(dt) ? Math.max(0, Math.min(0.25, dt)) * speed : 0;
        for (;;) {
          if (transitionPhase === 'loop') {
            const cfg = STATE_CONFIGS[currentState];
            const end = phase + remaining / cfg.period;
            if (queuedState === null) {
              phase = end;
              break;
            }
            const nextSeam = nextSeamAfter(phase, cfg.seams);
            const waitSec = (nextSeam - phase) * cfg.period;
            const start =
              queuedImmediate || (Number.isFinite(maxSeamWait) && waitSec > maxSeamWait)
                ? phase
                : nextSeam;
            if (start > end + 1e-9) {
              phase = end;
              break;
            }
            remaining = Math.max(0, remaining - (start - phase) * cfg.period);
            phase = start;
            const cut = transitionMode === 'cut';
            beginTransition();
            if (cut) break;
          } else if (transitionPhase === 'exit') {
            const left = exitDuration - elapsed;
            if (remaining < left) {
              elapsed += remaining;
              break;
            }
            elapsed = exitDuration;
            exitComplete = true;
            break;
          } else {
            const duration = transitionPhase === 'out' ? outDuration : inDuration;
            const left = duration - elapsed;
            if (remaining < left) {
              elapsed += remaining;
              break;
            }
            remaining -= left;
            if (transitionPhase === 'out') enterIn();
            else enterLoop();
          }
        }
      },

      currentPose() {
        let pose;
        if (transitionPhase === 'loop') {
          pose = evaluateState(currentState, phase);
        } else if (transitionPhase === 'exit') {
          const progress = exitDuration > 0 ? elapsed / exitDuration : 1;
          pose = evaluateHubTransition(currentState, 'exit', progress, phase);
        } else {
          const duration = transitionPhase === 'out' ? outDuration : inDuration;
          const progress = duration > 0 ? elapsed / duration : 1;
          pose = evaluateHubTransition(currentState, transitionPhase, progress, phase);
        }
        return pose.slice().sort((a, b) => a.rx - b.rx);
      },
    };
  }

  // Pass 1: Leading action verb at the start of the status row (highest priority so e.g.
  // "运行中inspect ..." resolves to "code", not "read", and "编辑中search.js" resolves to "write").
  const PREFIX_PATTERNS = [
    {
      state: 'think',
      re: /^(?:thinking|reasoning|planning|pondering|reflecting|deliberating|strategizing|思考中?|正在思考|深度思考|推理中?|正在推理|规划中?|构思中?)/i,
    },
    {
      state: 'search',
      re: /^(?:searching|search\b|finding|find\b|grep(?:ping)?|listing|list\b|locating|exploring|browsing|querying|scanning|looking\s+up|搜索中?|正在搜索|查找中?|正在查找|检索中?|正在检索|探索中?|正在探索|浏览中?|正在浏览|列出|查询中?|扫描中?)/i,
    },
    {
      state: 'write',
      re: /^(?:writing|write\b|editing|edit\b|creating|create\b|updating|modifying|patching|saving|replacing|deleting|drafting|applying|refactoring|generating|typing|replying|写入中?|正在写入|编辑中?|正在编辑|创建中?|正在创建|修改中?|正在修改|更新中?|正在更新|保存中?|替换中?|删除中?|编写中?|生成中?|回复中?|回答中?|输出中?|应用中?)/i,
    },
    {
      state: 'read',
      re: /^(?:reading|read\b|viewing|view\b|inspecting|checking|opening|fetching|analyzing|analysing|读取中?|正在读取|查看中?|正在查看|阅读中?|正在阅读|检查中?|打开中?|获取中?|分析中?)/i,
    },
    {
      state: 'code',
      re: /^(?:running|run\b|executing|building|compiling|testing|debugging|installing|calling|invoking|launching|linting|bundling|deploying|运行中?|正在运行|执行中?|正在执行|构建中?|编译中?|测试中?|调试中?|安装中?|调用中?|启动中?)/i,
    },
    {
      state: 'default',
      re: /^(?:working|loading|waiting|processing|preparing|connecting|initializing|处理中?|正在处理|加载中?|正在加载|等待中?|正在等待|准备中?|正在准备|连接中?|初始化中?)/i,
    },
  ];

  // Pass 2: Full-text fallback when no leading verb matched (e.g. tool identifiers or summaries)
  const KEYWORD_PATTERNS = [
    {
      state: 'think',
      re: /\b(?:thinking|reasoning|planning|evaluating|pondering|reflecting|deliberating|strategizing)\b|思考|推理|深度思考|规划中|构思/i,
    },
    {
      state: 'search',
      re: /\b(?:searching|grep|find_by_name|finding|locating|exploring|browsing|querying|scanning|looking\s+up|search_web|search_marketplace|list_dir|listing|web\s+search|codebase)\b|搜索|查找|检索|查询|扫描|浏览网页|列出目录/i,
    },
    {
      state: 'write',
      re: /\b(?:writing|editing|creating|updating|modifying|patching|saving|replacing|deleting|drafting|applying\s+edit|refactoring|write_file|edit_file|apply_edits|multi_replace)\b|写入|编辑|修改|创建|更新|保存|替换|删除|重构|编写|应用更改/i,
    },
    {
      state: 'read',
      re: /\b(?:reading|viewing|inspecting|checking|opening|fetching|read_file|read_slices|read_resource|view_file|view_code|outline)\b|读取|查看|阅读|检查|获取|打开文件|解析/i,
    },
    {
      state: 'code',
      re: /\b(?:running|executing|building|compiling|testing|debugging|installing|command|terminal|shell|powershell|bash|workflow|subagent|mcp|calling|linting|bundling|deploying|run_command|run_checks|run_workflow|invoke_subagent)\b|运行|执行|构建|编译|测试|调试|安装|命令|终端|子代理|工作流|调用工具/i,
    },
  ];

  function classifyActivity(info = {}) {
    if (!info || typeof info !== 'object') return 'default';
    if (info.isStreamingReply) return 'write';

    const testId = String(info.testId || '').toLowerCase();
    const text = String(info.text || '').trim();
    const detail = String(info.detail || '').trim();

    if (testId === 'thinking-collapsible-trigger') {
      return 'think';
    }

    if (text) {
      for (let i = 0; i < PREFIX_PATTERNS.length; i += 1) {
        if (PREFIX_PATTERNS[i].re.test(text)) {
          return PREFIX_PATTERNS[i].state;
        }
      }
    }

    const combined = detail ? `${text} ${detail}` : text;
    if (combined) {
      for (let i = 0; i < KEYWORD_PATTERNS.length; i += 1) {
        if (KEYWORD_PATTERNS[i].re.test(combined)) {
          return KEYWORD_PATTERNS[i].state;
        }
      }
    }

    if (testId === 'tool-group-collapsible') {
      return 'code';
    }
    return 'default';
  }

  return Object.freeze({
    STATE_ORDER,
    STATE_CONFIGS,
    HUB,
    HUB_VANISH,
    normalizeState,
    evaluateState,
    evaluateHubTransition,
    nextSeamAfter,
    createEngine,
    classifyActivity,
  });
});
