/**
 * AGY Corner Dots — Core Math Engine, Moving-Loop Hub State Machine,
 * Choreographed Transitions, and Bilingual Semantic Activity Classifier.
 *
 * Base analytical loop geometry adapted from sentacraft/corner-dots
 * (https://github.com/sentacraft/corner-dots), MIT License.
 * Copyright (c) 2026 SentaCraft.
 *
 * Moving-loop transition continuity, per-state transition pacing & hub radii,
 * choreographed read/write blooms, overlapping code beats with depth radii,
 * grow intro, and seamless exit-revive interpolation implemented in pure math.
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
    'search',
    'write',
    'read',
    'code',
    'think',
  ]);

  // Per-state loop period, clean seam points, dot counts, measured transition pacing,
  // per-state hub radius, curated reduced-motion static phase, and bloom curve type.
  const STATE_CONFIGS = Object.freeze({
    default: Object.freeze({
      period: 1.3333,
      seams: Object.freeze([0]),
      dots: 3,
      outDuration: 0.47,
      inDuration: 0.53,
      hubRadius: 3.8,
      staticPhase: 0.95,
      fastIn: false,
    }),
    search: Object.freeze({
      period: 0.6667,
      seams: Object.freeze([0]),
      dots: 3,
      outDuration: 0.47,
      inDuration: 0.53,
      hubRadius: 2.8,
      staticPhase: 0.2,
      fastIn: false,
      holdPhase: true,
    }),
    write: Object.freeze({
      period: 2.0,
      seams: Object.freeze([0.83]),
      dots: 3,
      outDuration: 0.47,
      inDuration: 1.03,
      hubRadius: 2.6,
      staticPhase: 0.6,
      fastIn: false,
    }),
    read: Object.freeze({
      period: 2.0,
      seams: Object.freeze([0, 1 / 6, 2 / 6, 3 / 6, 4 / 6, 5 / 6]),
      dots: 3,
      outDuration: 0.63,
      inDuration: 0.70,
      hubRadius: 2.7,
      staticPhase: 0.733,
      fastIn: false,
    }),
    code: Object.freeze({
      period: 2.5,
      seams: Object.freeze([0, 0.24, 0.493, 0.747]),
      dots: 4,
      outDuration: 0.22,
      inDuration: 0.44,
      hubRadius: 3.15,
      staticPhase: 0.987,
      fastIn: false,
      holdPhase: true,
    }),
    think: Object.freeze({
      period: 3.6667,
      seams: Object.freeze([0, 0.491]),
      dots: 3,
      outDuration: 0.50,
      inDuration: 0.53,
      hubRadius: 1.8,
      staticPhase: 0.864,
      fastIn: true,
    }),
  });

  const HUB = Object.freeze({
    cx: 24,
    cy: 24,
    rx: 3.8,
    ry: 3.8,
    opacity: 1,
  });

  const HUB_VANISH = Object.freeze({
    cx: 24,
    cy: 24,
    rx: 0.45,
    ry: 0.45,
    opacity: 0,
  });

  const WRITE_FLOOR = 29.15;
  const GROW_START_RADIUS = 8.4;
  const DEFAULT_GROW_DURATION = 0.333;

  function makeHub(state) {
    const cfg = STATE_CONFIGS[normalizeState(state)];
    return {
      cx: 24,
      cy: 24,
      rx: cfg.hubRadius,
      ry: cfg.hubRadius,
      opacity: 1,
    };
  }

  function normalizeState(state) {
    if (state === 'idle' || state == null || state === '') return 'default';
    const key = String(state).trim().toLowerCase();
    if (key === 'idle') return 'default';
    if (!Object.prototype.hasOwnProperty.call(STATE_CONFIGS, key)) {
      throw new RangeError(`Unknown CornerDots state: "${String(state)}"`);
    }
    return key;
  }

  function clamp01(t) {
    return t <= 0 ? 0 : t >= 1 ? 1 : t;
  }

  function lerp(a, b, t) {
    return (1 - t) * a + t * b;
  }

  function dot(cx, cy, rx, ry, opacity = 1) {
    return { cx, cy, rx, ry: ry === undefined ? rx : ry, opacity };
  }

  function easeInOutCubic(t) {
    const x = clamp01(t);
    return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  }

  function easeOutCubic(t) {
    const x = clamp01(t);
    return 1 - Math.pow(1 - x, 3);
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

  // Analytical parametric equations in canonical 48x48 viewBox centered at (24, 24)
  const MODELS = {
    // Depth breath: outer dots glide inward and shrink while center dot grows (+0.019 phase calibration)
    default(uRaw) {
      const u = (uRaw + 0.019) % 1;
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

    // Carousel: one large dot sweeps right in front while two small ones return behind (+0.05 phase calibration)
    search(uRaw) {
      const u = uRaw + 0.05;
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
      const t1 = 0.344;
      const t2 = 0.675;
      return [0, 1, 2].map((k) => {
        const x = 7 + 17.07 * k;
        const t = (u + 0.023 - k / 12 + 1) % 1;
        if (t < t1) {
          const q = t / t1;
          const s = Math.sin(Math.PI * q);
          const sq = Math.max(0, (q - 0.72) / 0.28);
          return dot(x, WRITE_FLOOR - 14.9 * Math.pow(s, 1.04), r0, r0 + 1.29 * s - 1.09 * sq * sq);
        }
        if (t < t2) {
          const q = (t - t1) / (t2 - t1);
          const s = Math.sin(Math.PI * q);
          const sq = Math.max(0, (0.22 - q) / 0.22);
          return dot(x, WRITE_FLOOR - 13.1 * Math.pow(s, 1.04), r0, r0 + 1.24 * s - 1.09 * sq * sq);
        }
        return dot(x, WRITE_FLOOR, r0, r0);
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

    // Square: four beats with ~2-frame overlap (WIN=0.275), symmetric resting corners (r=4.56),
    // and perspective depth driven by starting side (right-side dot passes in front, left-side behind).
    code(uRaw) {
      const u = (((uRaw + 0.003) % 1) + 1) % 1;
      const X = 11.8;
      const Y = 11.9;
      const WIN = 0.275; // 0.25 beat + ~2 frames of overlap in total
      const wrap = (v) => v - Math.round(v);
      return [
        [-X, -Y],
        [X, -Y],
        [X, Y],
        [-X, Y],
      ].map(([x, y], k) => {
        const pair = k % 2;
        const rot = pair === 0 ? -1 : 1;
        const d1 = wrap(u - (pair * 0.25 + 0.125));
        const d2 = wrap(u - (pair * 0.25 + 0.625));
        let sign = 1;
        let t = 0;
        if (Math.abs(d1) <= WIN / 2) {
          t = d1 / WIN + 0.5;
        } else if (Math.abs(d2) <= WIN / 2) {
          sign = -1;
          t = d2 / WIN + 0.5;
        } else if (d1 > 0 && d2 < 0) {
          sign = -1; // resting on the swapped corner
        }
        const theta = Math.PI * (0.5 - 0.5 * Math.cos(Math.PI * clamp01(t)));
        const ca = Math.cos(theta);
        const sa = Math.sin(theta);
        const sx = x * sign;
        const sy = y * sign;
        const near = sx > 0 ? 1 : -1; // depth follows the starting side, not the dot index
        const p = 1 + near * 0.04 * sa;
        return dot(
          24 + (sx * ca + 0.1 * sx * sa) * p,
          24 + (sy * ca + rot * 0.8 * sx * sa) * p,
          4.56 * (1 + near * 0.05 * sa)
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

  function evaluateState(state, u) {
    const name = normalizeState(state);
    const loops = identityLoops(name);
    const wrapped = u - Math.floor(u / loops) * loops;
    return MODELS[name](wrapped);
  }

  // Pad or pair dot arrays when interpolating across 3 <-> 4 dot transitions (e.g. exit revive)
  function alignPoseCount(sourcePose, targetCount) {
    if (sourcePose.length === targetCount) return sourcePose;
    const out = sourcePose.slice(0, targetCount);
    while (out.length < targetCount) {
      out.push(dot(24, 24, 0, 0, 0));
    }
    return out;
  }

  // write.in: the hub drops to the floor and squashes, then pops three keycaps out one after another.
  function evaluateWriteIn(t, targetPose, hub) {
    const drop = Math.pow(clamp01(t / 0.24), 2.3);
    const ball = dot(24, lerp(24, 29.35, drop), lerp(hub.rx, 4.5, drop), lerp(hub.ry, 3.35, drop));
    const launch = [0.25, 0.37, 0.505];
    const land = [0.793, 0.92, 0.966];
    return targetPose.map((tp, k) => {
      if (t <= launch[k]) return { ...ball };
      const q = (t - launch[k]) / (land[k] - launch[k]);
      if (q >= 1) return tp; // landed: hand over to the live loop, which is grounded here
      const s = Math.sin(Math.PI * q);
      const squash = Math.max(0, 1 - q / 0.12);
      return dot(lerp(24, tp.cx, q), WRITE_FLOOR - 12.6 * s, 4.33, 4.33 + 0.75 * s - 0.8 * squash * squash);
    });
  }

  // write.out: keycaps are gathered left to right instead of all at once.
  function evaluateWriteOut(t, livePose, targetHub) {
    const start = [0, 0.09, 0.17];
    const span = [0.51, 0.63, 0.73];
    return livePose.map((p, k) => lerpSample(p, targetHub, easeInOutCubic((t - start[k]) / span[k])));
  }

  // Phase of dot k inside its half swing: 0 = centre, 0.25 = outer extreme, 0.5 = centre again.
  function readHalfSwing(u, k) {
    const v = (u + 0.67 - k / 6) * 2;
    return (v - Math.floor(v)) / 2;
  }

  // read.out: the inbound dot rides the loop into the centre, the outbound dot finishes its swing
  // and then falls back, the centre dot waits and grows into the hub.
  function evaluateReadOut(t, seamPhase, targetHub) {
    const cfg = STATE_CONFIGS.read;
    const adv = (t * cfg.outDuration) / cfg.period;
    const base = evaluateState('read', seamPhase);
    const g = clamp01(t / 0.3);
    const grow = 1 - (1 - g) * (1 - g);
    return base.map((b, k) => {
      const v = readHalfSwing(seamPhase, k);
      if (v < 0.04 || v > 0.46) return lerpSample(b, targetHub, grow);
      const inbound = v > 0.25;
      const p = evaluateState('read', seamPhase + Math.min(adv, (inbound ? 0.5 : 0.25) - v))[k];
      if (inbound) {
        const r = Math.max(p.rx, lerp(1.3, targetHub.rx, grow));
        return lerpSample(dot(p.cx, p.cy, r), targetHub, clamp01((t - 0.55) / 0.2));
      }
      const fall = clamp01((t - 0.383) / 0.617);
      return lerpSample(p, targetHub, fall * fall);
    });
  }

  // read.in: the hub itself is flung out along the -30 degree axis; the opposite dot is born at the
  // centre and follows the live loop; the third appears at the centre just before the loop starts.
  function evaluateReadIn(t, hub) {
    const cfg = STATE_CONFIGS.read;
    const u = ((t - 1) * cfg.inDuration) / cfg.period;
    const e = Math.sin((Math.PI / 2) * clamp01(t / 0.82));
    const lead = lerpSample(hub, evaluateState('read', Math.max(-0.087, u))[2], e);
    const follow = evaluateState('read', Math.max(-0.17, u))[0];
    const born = clamp01((u + 0.195) / 0.025);
    const centre = evaluateState('read', 0)[1];
    const late = clamp01((t - 0.93) / 0.07);
    return [
      dot(follow.cx, follow.cy, follow.rx * born),
      dot(lerp(24, centre.cx, late), lerp(24, centre.cy, late), centre.rx * late),
      lead,
    ];
  }

  /**
   * Evaluate a moving-loop hub transition (`out`, `in`, or `exit`).
   * Because the underlying loop keeps advancing during transitions and `easeInOutCubic`
   * has zero slope at both ends, velocity matches the live loop cleanly with no sudden stop.
   */
  function evaluateHubTransition(state, direction, progress, seamPhase = 0, opts = null) {
    const name = normalizeState(state);
    const cfg = STATE_CONFIGS[name];
    const t = clamp01(progress);
    const elapsed = opts && Number.isFinite(opts.elapsed) ? opts.elapsed : 0;
    const duration = opts && Number.isFinite(opts.duration) ? opts.duration : 0;
    const hubStart = makeHub(name);
    const hubEnd = opts && opts.nextState ? makeHub(opts.nextState) : hubStart;

    if (direction === 'out') {
      const e = easeInOutCubic(t);
      const liveU = seamPhase + (!cfg.holdPhase && elapsed > 0 ? elapsed / cfg.period : 0);
      // Smoothly blend hub radius toward nextState's hub in the second half of out
      const hubBlend = t > 0.5 ? easeInOutCubic((t - 0.5) * 2) : 0;
      const targetHub = lerpSample(hubStart, hubEnd, hubBlend);
      if (name === 'read') return evaluateReadOut(t, seamPhase, targetHub);
      if (name === 'write') return evaluateWriteOut(t, evaluateState(name, liveU), targetHub);
      return evaluateState(name, liveU).map((pose) => lerpSample(pose, targetHub, e));
    }

    if (direction === 'exit') {
      const e = easeInOutCubic(t);
      if (opts && Array.isArray(opts.fromPose) && opts.fromPose.length > 0) {
        return opts.fromPose.map((pose) => lerpSample(pose, HUB_VANISH, e));
      }
      const liveU = seamPhase + (elapsed > 0 ? elapsed / cfg.period : 0);
      return evaluateState(name, liveU).map((pose) => lerpSample(pose, HUB_VANISH, e));
    }

    // `in`: for continuous-motion states rewind phase from -(inDuration / period) -> 0;
    // for holdPhase states (code, search) bloom radially from their static pose without spinning
    const inU = !cfg.holdPhase && duration > 0 ? (elapsed - duration) / cfg.period : 0;
    const targetPose = evaluateState(name, inU);

    // Seamless revive from arbitrary mid-exit / mid-transition pose (zero visual jump)
    if (opts && Array.isArray(opts.fromPose) && opts.fromPose.length > 0) {
      const aligned = alignPoseCount(opts.fromPose, targetPose.length);
      const e = easeInOutCubic(t);
      return targetPose.map((tp, i) => lerpSample(aligned[i], tp, e));
    }

    if (name === 'read') return evaluateReadIn(t, hubStart);
    if (name === 'write') return evaluateWriteIn(t, targetPose, hubStart);
    const e = cfg.fastIn ? easeOutCubic(t) : easeInOutCubic(t);
    return targetPose.map((tp) => lerpSample(hubStart, tp, e));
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
    const transitionScale = Number.isFinite(options.transitionScale)
      ? Math.max(0.25, Math.min(2, options.transitionScale))
      : 1.0;

    // Optional explicit overrides (for tests / custom tuning); otherwise use per-state table
    const overrideOut = Number.isFinite(options.outDuration) ? Math.max(0, options.outDuration) : null;
    const overrideIn = Number.isFinite(options.inDuration) ? Math.max(0, options.inDuration) : null;
    const exitDuration = Math.max(0, Number.isFinite(options.exitDuration) ? options.exitDuration : 0.24);
    const growDuration = Math.max(
      0,
      Number.isFinite(options.growDuration) ? options.growDuration : DEFAULT_GROW_DURATION * transitionScale
    );

    const maxSeamWait =
      options.maxSeamWait === Infinity
        ? Infinity
        : Number.isFinite(options.maxSeamWait)
          ? Math.max(0, options.maxSeamWait)
          : Infinity;
    const onStateChange = typeof options.onStateChange === 'function' ? options.onStateChange : null;
    const onPhaseChange = typeof options.onPhaseChange === 'function' ? options.onPhaseChange : null;

    let phase = 0;
    let transitionPhase =
      transitionMode === 'hub' && options.startGrow
        ? 'grow'
        : transitionMode === 'hub' && options.startIn
          ? 'in'
          : 'loop';
    let elapsed = 0;
    let exitComplete = false;
    // Captured live pose when reviving mid-exit so `in` interpolates with zero jump
    let customFromPose = null;

    function getOutDuration(state) {
      if (overrideOut !== null) return overrideOut;
      return STATE_CONFIGS[state].outDuration * transitionScale;
    }

    function getInDuration(state) {
      if (overrideIn !== null) return overrideIn;
      return STATE_CONFIGS[state].inDuration * transitionScale;
    }

    function computeRawPose() {
      if (transitionPhase === 'loop') {
        return evaluateState(currentState, phase);
      }
      if (transitionPhase === 'grow') {
        const progress = growDuration > 0 ? clamp01(elapsed / growDuration) : 1;
        const e = easeInOutCubic(progress);
        const targetHub = makeHub(currentState);
        const r = lerp(GROW_START_RADIUS, targetHub.rx, e);
        const op = clamp01(progress / 0.18);
        return [dot(24, 24, r, r, op)];
      }
      if (transitionPhase === 'exit') {
        const progress = exitDuration > 0 ? elapsed / exitDuration : 1;
        return evaluateHubTransition(currentState, 'exit', progress, phase, {
          elapsed,
          duration: exitDuration,
          fromPose: customFromPose,
        });
      }
      const duration = transitionPhase === 'out' ? getOutDuration(currentState) : getInDuration(currentState);
      const progress = duration > 0 ? elapsed / duration : 1;
      return evaluateHubTransition(currentState, transitionPhase, progress, phase, {
        elapsed,
        duration,
        nextState: queuedState,
        fromPose: transitionPhase === 'in' ? customFromPose : null,
      });
    }

    function beginTransition() {
      const next = queuedState;
      if (next === null) return;
      queuedImmediate = false;
      exitComplete = false;
      customFromPose = null;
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

    function enterIn(preserveFromPose = null) {
      const next = queuedState ?? currentState;
      const changed = next !== currentState;
      currentState = next;
      queuedState = null;
      queuedImmediate = false;
      phase = 0;
      elapsed = 0;
      exitComplete = false;
      customFromPose = preserveFromPose;
      transitionPhase = 'in';
      if (changed) onStateChange?.(currentState);
      onPhaseChange?.('in');
    }

    function enterLoop() {
      phase = 0;
      elapsed = 0;
      exitComplete = false;
      customFromPose = null;
      transitionPhase = 'loop';
      onPhaseChange?.('loop');
    }

    return {
      setState(next, immediate = false) {
        const state = normalizeState(next);

        // Seamless revive when exiting: capture current live pose so next frame has ~0 delta!
        if (transitionPhase === 'exit') {
          const snapshotPose = computeRawPose();
          exitComplete = false;
          if (transitionMode === 'cut') {
            currentState = state;
            queuedState = null;
            queuedImmediate = false;
            phase = 0;
            elapsed = 0;
            customFromPose = null;
            transitionPhase = 'loop';
            onStateChange?.(currentState);
            onPhaseChange?.('loop');
            return;
          }
          queuedState = state;
          enterIn(snapshotPose);
          return;
        }

        // If still in initial grow phase, simply retarget the upcoming bloom state
        if (transitionPhase === 'grow') {
          const changed = state !== currentState;
          currentState = state;
          queuedState = null;
          queuedImmediate = false;
          if (changed) onStateChange?.(currentState);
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
        const midTransitionPose = transitionPhase === 'loop' ? null : computeRawPose();
        // Advance loop phase to current live instant if exiting from mid-transition
        if (transitionPhase === 'out') {
          phase += elapsed / STATE_CONFIGS[currentState].period;
        } else if (transitionPhase === 'in') {
          const inDur = getInDuration(currentState);
          phase = inDur > 0 ? (elapsed - inDur) / STATE_CONFIGS[currentState].period : 0;
        }
        queuedState = null;
        queuedImmediate = false;
        exitComplete = false;
        customFromPose = midTransitionPose;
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
        phase = STATE_CONFIGS[next].staticPhase;
        elapsed = 0;
        exitComplete = false;
        customFromPose = null;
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
          } else if (transitionPhase === 'grow') {
            const left = growDuration - elapsed;
            if (remaining < left) {
              elapsed += remaining;
              break;
            }
            remaining -= left;
            enterIn(null);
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
            const duration =
              transitionPhase === 'out' ? getOutDuration(currentState) : getInDuration(currentState);
            const left = duration - elapsed;
            if (remaining < left) {
              elapsed += remaining;
              break;
            }
            remaining -= left;
            if (transitionPhase === 'out') enterIn(null);
            else enterLoop();
          }
        }
      },

      currentPose() {
        return computeRawPose().slice().sort((a, b) => a.rx - b.rx);
      },
    };
  }

  // Official-aligned semantic activity mapping (EN + ZH, prefix verbs highest priority):
  // - search: web search / web fetch / browsing / marketplace
  // - read: file reading, viewing, grep, glob, list, exploring local files
  // - write: file writing/editing/creating/deleting, todo/plan updates, streaming reply extension
  // - code: terminal commands, build/test/lint, subagents, workflows, MCP calls
  // - think: thinking / reasoning
  // - default: generic working / loading / unknown
  const PREFIX_PATTERNS = [
    {
      state: 'think',
      re: /^(?:thinking|thought|reasoning|pondering|reflecting|deliberating|strategizing|思考中?|正在思考|深度思考|推理中?|正在推理|构思中?)/i,
    },
    {
      state: 'search',
      re: /^(?:web\s+search|searching\s+(?:the\s+)?web|searching|search\b|fetching|fetch\b|browsing|browse\b|looking\s+up|querying\s+web|搜索网页|网页搜索|搜索中?|正在搜索|浏览网页|正在浏览|检索网页|抓取)/i,
    },
    {
      state: 'write',
      re: /^(?:writing|wrote|write\b|editing|edited|edit\b|creating|created|create\b|updating|updated|modifying|patching|saving|saved|replacing|deleting|deleted|drafting|applying|refactoring|planning\s+steps|todo|写入中?|正在写入|已写入|编辑中?|正在编辑|已编辑|创建中?|正在创建|已创建|修改中?|正在修改|更新中?|正在更新|保存中?|替换中?|删除中?|编写中?|应用中?)/i,
    },
    {
      state: 'read',
      re: /^(?:reading|read\b|viewing|viewed|view\b|inspecting|inspected|checking|checked|opening|grep(?:ping)?|glob(?:bing)?|finding|find\b|listing|listed|list\b|exploring|explored|locating|scanning|analyzing|analysing|读取中?|正在读取|已读取|查看中?|正在查看|已查看|阅读中?|正在阅读|检查中?|打开中?|列出|查找中?|正在查找|检索中?|正在检索|探索中?|正在探索|扫描中?|分析中?)/i,
    },
    {
      state: 'code',
      re: /^(?:running|ran\b|run\b|executing|executed|building|built|compiling|testing|tested|debugging|installing|installed|calling|invoking|launching|linting|bundling|deploying|运行中?|正在运行|已运行|执行中?|正在执行|构建中?|编译中?|测试中?|调试中?|安装中?|调用中?|启动中?)/i,
    },
    {
      state: 'default',
      re: /^(?:working|loading|waiting|processing|preparing|connecting|initializing|处理中?|正在处理|加载中?|正在加载|等待中?|正在等待|准备中?|正在准备|连接中?|初始化中?)/i,
    },
  ];

  // For bash/command rows like "Running: List files..." or "运行中 inspect ...", honor first verb of description
  const RUN_COMMAND_PREFIX_RE = /^(?:running|executing|运行中?|正在运行|执行中?)\s*[:：]?\s*(.+)$/i;

  const KEYWORD_PATTERNS = [
    {
      state: 'think',
      re: /\b(?:thinking|reasoning|pondering|reflecting|deliberating|strategizing)\b|思考|推理|深度思考|构思/i,
    },
    {
      state: 'search',
      re: /\b(?:search_web|search_marketplace|read_url_content|web\s+search|web\s+fetch|browsing|fetch_url|searching\s+web)\b|网页搜索|搜索网页|浏览网页|抓取网页/i,
    },
    {
      state: 'write',
      re: /\b(?:write_file|edit_file|apply_edits|multi_replace|replace_file_content|write_to_file|delete_file|update_steps|todowrite|todo|writing|editing|creating|updating|modifying|patching|saving|replacing|deleting|refactoring)\b|写入|编辑|修改|创建|更新|保存|替换|删除|重构|编写|任务清单/i,
    },
    {
      state: 'read',
      re: /\b(?:read_file|read_slices|read_resource|view_file|view_code|grep_search|find_by_name|list_dir|list_resources|batch_search|codegraph|grep|glob|reading|viewing|inspecting|checking|exploring|listing|outline)\b|读取|查看|阅读|检查|列出目录|打开文件|查找文件|探索/i,
    },
    {
      state: 'code',
      re: /\b(?:run_command|run_checks|run_workflow|invoke_subagent|command|terminal|shell|powershell|bash|workflow|subagent|mcp|running|executing|building|compiling|testing|debugging|installing|linting|bundling|deploying)\b|运行|执行|构建|编译|测试|调试|安装|命令|终端|子代理|工作流|调用工具/i,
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
      // Check bash/command descriptions: if it says "Running: List ..." or "Running: Edit ...", classify by verb
      const cmdMatch = RUN_COMMAND_PREFIX_RE.exec(text);
      if (cmdMatch && cmdMatch[1]) {
        const inner = cmdMatch[1].trim();
        if (/^(?:list|read|view|show|cat|check|inspect|grep|find|ls|查看|读取|列出|检查)\b/i.test(inner)) {
          return 'read';
        }
        if (/^(?:edit|write|create|patch|update|save|format|编辑|写入|创建|修改)\b/i.test(inner)) {
          return 'write';
        }
        if (/^(?:search\s+web|fetch|curl\s+https?|搜索网页|抓取)\b/i.test(inner)) {
          return 'search';
        }
        return 'code';
      }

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
    GROW_START_RADIUS,
    makeHub,
    normalizeState,
    evaluateState,
    evaluateHubTransition,
    nextSeamAfter,
    createEngine,
    classifyActivity,
  });
});
