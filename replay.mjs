export const schedule = [
  [0, 'chunk', 'intro'],
  [350, 'chunk', 'queued'],
  [1000, 'speech onset'],
  [1180, 'interruption confirmed'],
  [1550, 'chunk', 'late'],
  [5100, 'follow-up', 'followup'],
];

export function createPlayback({ mode, play, emit }) {
  const invalid = new Set();
  let queue = [];
  let active;

  function pump() {
    if (active || !queue.length) return;
    const chunk = queue.shift();
    const entry = { chunk };
    active = entry;
    entry.stop = play(chunk.name, () => {
      if (active !== entry) return;
      active = undefined;
      emit('playback ended', chunk);
      pump();
    });
    emit('playback started', chunk);
  }

  return {
    receive(chunk) {
      emit('chunk arrived', chunk);
      if (invalid.has(chunk.id)) {
        emit('late chunk rejected', chunk);
        return;
      }
      queue.push(chunk);
      pump();
    },
    interrupt(id) {
      if (mode === 'fixed') invalid.add(id);
      queue = queue.filter(chunk => chunk.id !== id);
      if (active?.chunk.id === id) {
        const { stop } = active;
        active = undefined;
        stop();
        emit('playback stop command', { id });
      }
      pump();
    },
    dispose() {
      queue = [];
      const entry = active;
      active = undefined;
      entry?.stop();
    },
  };
}

export function summarize(events, interruptedId) {
  const onset = events.find(event => event.type === 'speech onset');
  const confirm = events.find(event => event.type === 'interruption confirmed');
  const stop = events.find(event => event.type === 'playback stop command');
  return {
    detector: confirm && onset ? confirm.ms - onset.ms : null,
    stop: stop && confirm ? stop.ms - confirm.ms : null,
    stale: events.filter(event => event.type === 'playback started' &&
      event.id === interruptedId && confirm && event.order > confirm.order).length,
    nextPlayed: events.some(event => event.type === 'playback started' && event.name === 'followup'),
  };
}
