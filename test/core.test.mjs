import test from 'node:test';
import assert from 'node:assert/strict';
import '../src/corner-dots-core.js';

const core = globalThis.__agyCornerDotsCore;

test('STATE_CONFIGS exposes all six semantic states with per-state pacing, hub radii, and static phases', () => {
  assert.deepEqual(core.STATE_ORDER, ['default', 'search', 'write', 'read', 'code', 'think']);
  for (const state of core.STATE_ORDER) {
    const cfg = core.STATE_CONFIGS[state];
    assert.ok(cfg.period > 0, `${state} period > 0`);
    assert.ok(Array.isArray(cfg.seams) && cfg.seams.length >= 1, `${state} seams`);
    assert.ok(cfg.dots === 3 || cfg.dots === 4, `${state} dot count`);
    assert.ok(cfg.outDuration > 0 && cfg.inDuration > 0, `${state} transition durations`);
    assert.ok(cfg.hubRadius > 1 && cfg.hubRadius < 5, `${state} hub radius`);
    assert.ok(cfg.staticPhase >= 0 && cfg.staticPhase < 1, `${state} staticPhase`);
  }
});

test('normalizeState maps idle/null to default and rejects unknown states', () => {
  assert.equal(core.normalizeState('idle'), 'default');
  assert.equal(core.normalizeState(null), 'default');
  assert.equal(core.normalizeState('THINK'), 'think');
  assert.throws(() => core.normalizeState('bogus'), RangeError);
});

test('evaluateState produces finite bounded ellipses for every state across full cycle', () => {
  for (const state of core.STATE_ORDER) {
    const expectedCount = core.STATE_CONFIGS[state].dots;
    for (let i = 0; i <= 20; i += 1) {
      const u = i / 10;
      const dots = core.evaluateState(state, u);
      assert.equal(dots.length, expectedCount);
      for (const d of dots) {
        assert.ok(Number.isFinite(d.cx) && d.cx > 0 && d.cx < 48);
        assert.ok(Number.isFinite(d.cy) && d.cy > 0 && d.cy < 48);
        assert.ok(Number.isFinite(d.rx) && d.rx > 0);
        assert.ok(Number.isFinite(d.ry) && d.ry > 0);
      }
    }
  }
});

test('code loop exhibits front/back depth radius separation and smooth overlapping beats', () => {
  const midBeat = core.evaluateState('code', 0.125);
  const radii = midBeat.map((d) => d.rx).sort((a, b) => a - b);
  // Active front dot (~4.8+) should be noticeably larger than back partner (~4.2-4.3)
  assert.ok(radii[radii.length - 1] - radii[0] >= 0.4, `expected depth spread >= 0.4, got ${radii}`);

  // At beat boundary u=0.25, overlap means dots are not frozen at exact static corners
  const atBoundary = core.evaluateState('code', 0.25);
  const maxOffsetFromStatic = Math.max(
    ...atBoundary.map((d) => Math.min(Math.abs(Math.abs(d.cx - 24) - 11.73), Math.abs(Math.abs(d.cy - 24) - 11.9)))
  );
  assert.ok(maxOffsetFromStatic > 0.05, 'expected overlapping beat motion across beat boundary');
});

test('createEngine executes moving-loop seam -> out -> hub -> in -> loop transition cleanly', () => {
  const phases = [];
  const states = [];
  const engine = core.createEngine({
    state: 'default',
    transitionMode: 'hub',
    outDuration: 0.4,
    inDuration: 0.5,
    onStateChange: (s) => states.push(s),
    onPhaseChange: (p) => phases.push(p),
  });

  engine.setState('code');
  assert.equal(engine.getState(), 'default');
  assert.equal(engine.getQueuedState(), 'code');

  // Step through full default period (1.3333s) + out (0.4s) + in (0.5s)
  for (let i = 0; i < 130; i += 1) {
    engine.step(0.02);
  }

  assert.equal(engine.getState(), 'code');
  assert.equal(engine.getTransitionPhase(), 'loop');
  assert.equal(engine.currentPose().length, 4);
  assert.deepEqual(states, ['code']);
  assert.deepEqual(phases, ['out', 'in', 'loop']);
});

test('in transition uses slow-start easeInOutCubic for default/search and fast-start for think', () => {
  const defEarly = core.evaluateHubTransition('default', 'in', 0.1, 0, { elapsed: 0.053, duration: 0.53 });
  const defEnd = core.evaluateState('default', 0);
  const defStart = core.makeHub('default');
  const defTravel = Math.abs(defEarly[0].cx - defStart.cx) / Math.abs(defEnd[0].cx - defStart.cx);
  // easeInOutCubic(0.1) = 0.004 -> tiny smooth start (< 5%), NOT 27% jump like easeOutCubic
  assert.ok(defTravel < 0.08, `expected slow-start default.in travel < 8%, got ${(defTravel * 100).toFixed(1)}%`);

  // Think keeps brisk fast-start
  const thinkEarly = core.evaluateHubTransition('think', 'in', 0.1, 0, { elapsed: 0.053, duration: 0.53 });
  const thinkEnd = core.evaluateState('think', 0);
  const thinkStart = core.makeHub('think');
  const maxThinkDist = Math.max(
    ...thinkEarly.map((d, i) => Math.hypot(d.cx - thinkStart.cx, d.cy - thinkStart.cy) / Math.max(1, Math.hypot(thinkEnd[i].cx - thinkStart.cx, thinkEnd[i].cy - thinkStart.cy)))
  );
  assert.ok(maxThinkDist > 0.2, `expected fast-start think.in travel > 20%, got ${(maxThinkDist * 100).toFixed(1)}%`);
});

test('startGrow contracts single center dot from 8.4 -> hubRadius -> in -> loop', () => {
  const phases = [];
  const engine = core.createEngine({
    state: 'default',
    transitionMode: 'hub',
    startGrow: true,
    onPhaseChange: (p) => phases.push(p),
  });

  assert.equal(engine.getTransitionPhase(), 'grow');
  const p0 = engine.currentPose();
  assert.equal(p0.length, 1);
  assert.ok(Math.abs(p0[0].rx - core.GROW_START_RADIUS) < 1e-6);

  for (let i = 0; i < 60; i += 1) engine.step(0.02);
  assert.equal(engine.getTransitionPhase(), 'loop');
  assert.deepEqual(phases, ['in', 'loop']);
});

test('reviving mid-exit interpolates from live pose with zero jump (including 3 <-> 4 dots)', () => {
  const engine = core.createEngine({
    state: 'default',
    transitionMode: 'hub',
    exitDuration: 0.24,
  });

  engine.step(0.2);
  engine.collapseOut();
  engine.step(0.1); // mid-exit: dots shrunk and partially faded
  assert.equal(engine.getTransitionPhase(), 'exit');
  const beforeRevive = engine.currentPose();
  assert.ok(beforeRevive[0].opacity > 0.1 && beforeRevive[0].opacity < 0.9);

  // Revive to 4-dot `code` state: pose immediately at t=0 of `in` must match `beforeRevive`
  // (plus 1 zero-radius/zero-opacity center dot for the 4th dot)
  engine.setState('code');
  assert.equal(engine.getState(), 'code');
  assert.equal(engine.getTransitionPhase(), 'in');
  const afterRevive = engine.currentPose();
  assert.equal(afterRevive.length, 4);

  // First sorted dot is the newly padded zero-radius dot; remaining 3 match beforeRevive exactly
  assert.equal(afterRevive[0].rx, 0);
  assert.equal(afterRevive[0].opacity, 0);
  for (let i = 0; i < 3; i += 1) {
    assert.ok(Math.abs(afterRevive[i + 1].cx - beforeRevive[i].cx) < 1e-6);
    assert.ok(Math.abs(afterRevive[i + 1].cy - beforeRevive[i].cy) < 1e-6);
    assert.ok(Math.abs(afterRevive[i + 1].rx - beforeRevive[i].rx) < 1e-6);
    assert.ok(Math.abs(afterRevive[i + 1].opacity - beforeRevive[i].opacity) < 1e-6);
  }
});

test('showStatic uses curated per-state reduced-motion phases', () => {
  const engine = core.createEngine({ state: 'default' });
  for (const state of core.STATE_ORDER) {
    engine.showStatic(state);
    assert.ok(Math.abs(engine.getPhase() - core.STATE_CONFIGS[state].staticPhase) < 1e-6);
  }
});

test('classifyActivity aligns with official tool semantics and EN/ZH live & past-tense verbs', () => {
  assert.equal(core.classifyActivity({ testId: 'thinking-collapsible-trigger', text: 'Thinking' }), 'think');
  assert.equal(core.classifyActivity({ text: '深度思考中…' }), 'think');

  // Web search / fetch -> search; local grep / list / glob / explore -> read
  assert.equal(core.classifyActivity({ text: 'Searching the web for corner-dots' }), 'search');
  assert.equal(core.classifyActivity({ text: '正在搜索网页…' }), 'search');
  assert.equal(core.classifyActivity({ text: 'Fetching https://example.com' }), 'search');
  assert.equal(core.classifyActivity({ text: 'grep_search src/' }), 'read');
  assert.equal(core.classifyActivity({ text: 'Listing directory files' }), 'read');
  assert.equal(core.classifyActivity({ testId: 'tool-group-collapsible', text: '正在探索51s' }), 'read');
  assert.equal(core.classifyActivity({ text: 'Explored 3 files' }), 'read');

  // Bash command description first-verb detection
  assert.equal(core.classifyActivity({ text: 'Running: List project files' }), 'read');
  assert.equal(core.classifyActivity({ text: 'Running: Edit package.json' }), 'write');
  assert.equal(core.classifyActivity({ text: 'Running: npm test' }), 'code');
  assert.equal(core.classifyActivity({ text: '运行中 npm test' }), 'code');

  // Write / Todo / Streaming reply
  assert.equal(core.classifyActivity({ text: 'Editing plugin.json' }), 'write');
  assert.equal(core.classifyActivity({ text: 'Edited app.js' }), 'write');
  assert.equal(core.classifyActivity({ text: 'Updating TodoWrite plan' }), 'write');
  assert.equal(core.classifyActivity({ isStreamingReply: true, text: '' }), 'write');

  // Generic default
  assert.equal(core.classifyActivity({ text: 'Working…' }), 'default');
  assert.equal(core.classifyActivity({ text: '正在处理' }), 'default');
});
