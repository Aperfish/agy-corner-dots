import test from 'node:test';
import assert from 'node:assert/strict';
import '../src/corner-dots-core.js';

const core = globalThis.__agyCornerDotsCore;

test('STATE_CONFIGS exposes all six semantic states with valid periods and seams', () => {
  assert.deepEqual(core.STATE_ORDER, ['default', 'think', 'search', 'read', 'write', 'code']);
  for (const state of core.STATE_ORDER) {
    const cfg = core.STATE_CONFIGS[state];
    assert.ok(cfg.period > 0, `${state} period > 0`);
    assert.ok(Array.isArray(cfg.seams) && cfg.seams.length >= 2, `${state} seams`);
    assert.ok(cfg.dots === 3 || cfg.dots === 4, `${state} dot count`);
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

test('createEngine executes seam -> out -> hub -> in -> loop transition cleanly', () => {
  const phases = [];
  const states = [];
  const engine = core.createEngine({
    state: 'default',
    transitionMode: 'hub',
    outDuration: 0.18,
    inDuration: 0.22,
    onStateChange: (s) => states.push(s),
    onPhaseChange: (p) => phases.push(p),
  });

  engine.setState('code');
  assert.equal(engine.getState(), 'default');
  assert.equal(engine.getQueuedState(), 'code');

  // Step through first seam (0.5 * 1.3333 ~= 0.667s) + out (0.18s) + in (0.22s)
  for (let i = 0; i < 80; i += 1) {
    engine.step(0.02);
  }

  assert.equal(engine.getState(), 'code');
  assert.equal(engine.getTransitionPhase(), 'loop');
  assert.equal(engine.currentPose().length, 4);
  assert.deepEqual(states, ['code']);
  assert.deepEqual(phases, ['out', 'in', 'loop']);
});

test('classifyActivity maps English and Chinese Antigravity status rows to six states', () => {
  assert.equal(core.classifyActivity({ testId: 'thinking-collapsible-trigger', text: 'Thinking' }), 'think');
  assert.equal(core.classifyActivity({ text: '深度思考中…' }), 'think');
  assert.equal(core.classifyActivity({ text: 'Searching codebase for corner-dots' }), 'search');
  assert.equal(core.classifyActivity({ text: '正在搜索网页…' }), 'search');
  assert.equal(core.classifyActivity({ text: 'Reading src/client.js' }), 'read');
  assert.equal(core.classifyActivity({ text: '正在查看配置文件' }), 'read');
  assert.equal(core.classifyActivity({ text: 'Editing plugin.json' }), 'write');
  assert.equal(core.classifyActivity({ text: '正在写入样式文件' }), 'write');
  assert.equal(core.classifyActivity({ text: 'Running command: npm test' }), 'code');
  assert.equal(core.classifyActivity({ text: '正在执行终端命令' }), 'code');
  assert.equal(core.classifyActivity({ text: '运行中inspect live step DOM' }), 'code');
  assert.equal(core.classifyActivity({ text: '编辑中search.js' }), 'write');
  assert.equal(core.classifyActivity({ text: '搜索中read_file' }), 'search');
  assert.equal(core.classifyActivity({ testId: 'tool-group-collapsible', text: '正在探索51s' }), 'search');
  assert.equal(core.classifyActivity({ text: '读取中run.sh' }), 'read');
  assert.equal(core.classifyActivity({ isStreamingReply: true, text: '' }), 'write');
  assert.equal(core.classifyActivity({ testId: 'tool-group-collapsible', text: '3 steps' }), 'code');
  assert.equal(core.classifyActivity({ text: 'Working…' }), 'default');
  assert.equal(core.classifyActivity({ text: '处理中…' }), 'default');
  assert.equal(core.classifyActivity({ text: '正在处理' }), 'default');
});

test('createEngine supports startIn enter bloom, maxSeamWait hub morph, and collapseOut exit/revive', () => {
  const phases = [];
  const engine = core.createEngine({
    state: 'think',
    transitionMode: 'hub',
    startIn: true,
    maxSeamWait: 0.45,
    outDuration: 0.22,
    inDuration: 0.26,
    exitDuration: 0.18,
    onPhaseChange: (p) => phases.push(p),
  });

  // Starts blooming out from center HUB
  assert.equal(engine.getTransitionPhase(), 'in');
  const startPose = engine.currentPose();
  for (const d of startPose) {
    assert.equal(d.cx, core.HUB.cx);
    assert.equal(d.cy, core.HUB.cy);
  }

  // Finish enter bloom -> loop
  for (let i = 0; i < 20; i += 1) engine.step(0.02);
  assert.equal(engine.getTransitionPhase(), 'loop');

  // Switch from long-period think (3.67s, next seam ~1.7s away) -> code;
  // maxSeamWait (0.45s) immediately initiates smooth out -> hub -> in morph
  engine.setState('code');
  assert.equal(engine.getTransitionPhase(), 'out');
  for (let i = 0; i < 30; i += 1) engine.step(0.02);
  assert.equal(engine.getState(), 'code');
  assert.equal(engine.getTransitionPhase(), 'loop');

  // Collapse out toward vanish at HUB
  engine.collapseOut();
  assert.equal(engine.getTransitionPhase(), 'exit');
  assert.equal(engine.isExitComplete(), false);
  engine.step(0.1);
  // Revive mid-exit -> blooms smoothly back into search
  engine.setState('search');
  assert.equal(engine.getState(), 'search');
  assert.equal(engine.getTransitionPhase(), 'in');

  // Complete exit cleanly
  engine.collapseOut();
  for (let i = 0; i < 15; i += 1) engine.step(0.02);
  assert.equal(engine.isExitComplete(), true);
  for (const d of engine.currentPose()) {
    assert.equal(d.opacity, 0);
  }
  assert.ok(phases.includes('out'));
  assert.ok(phases.includes('in'));
  assert.ok(phases.includes('exit'));
});
