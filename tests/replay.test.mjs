import assert from 'node:assert/strict';
import test from 'node:test';
import { createPlayback, schedule, summarize } from '../replay.mjs';

function harness(mode) {
  const events = [];
  const sources = new Map();
  let ms = 0;
  function emit(type, chunk) {
    events.push({ type, ...chunk, ms, order: events.length });
  }
  const playback = createPlayback({
    mode,
    emit,
    play(name, end) {
      const source = { end, stopped: false };
      sources.set(name, source);
      return () => { source.stopped = true; };
    },
  });
  function replay() {
    for (const [time, action, name] of schedule) {
      ms = time;
      if (action === 'chunk') playback.receive({ id: 'old', name });
      if (action === 'speech onset') emit(action);
      if (action === 'interruption confirmed') {
        emit(action);
        playback.interrupt('old');
      }
      if (action === 'follow-up') {
        sources.get('late')?.end();
        playback.receive({ id: 'new', name });
      }
    }
  }
  return { replay, playback, sources, events };
}

for (const mode of ['baseline', 'fixed']) {
  test(`${mode}: interrupt active audio, clear queue and play the next response`, () => {
    const { replay, sources, events } = harness(mode);
    replay();
    assert.equal(sources.get('intro').stopped, true);
    assert.equal(sources.has('queued'), false);
    assert.equal(sources.has('late'), mode === 'baseline');
    assert.equal(events.some(event => event.type === 'late chunk rejected'), mode === 'fixed');
    assert.deepEqual(summarize(events, 'old'), {
      detector: 180,
      stop: 0,
      stale: mode === 'baseline' ? 1 : 0,
      nextPlayed: true,
    });
  });
}

test('the old source ending asynchronously cannot release the next active source', () => {
  const { playback, sources } = harness('fixed');
  playback.receive({ id: 'old', name: 'intro' });
  playback.interrupt('old');
  playback.receive({ id: 'new', name: 'followup' });
  playback.receive({ id: 'new', name: 'next queued' });
  sources.get('intro').end();
  assert.equal(sources.has('next queued'), false);
  sources.get('followup').end();
  assert.equal(sources.has('next queued'), true);
});
