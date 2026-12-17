import { createPlayback, schedule, summarize } from './replay.mjs';
import { route } from './intents.mjs';
import { BUILD } from './version.mjs';

const status = document.querySelector('#status');
const timeline = document.querySelector('#events');
const results = document.querySelector('#results');
const totals = document.querySelector('#totals');
const routed = document.querySelector('#routed');
const buildLabel = document.querySelector('#build');
const scriptedCaller = 'actually just remind me tonight';
let recognition;
let listenTimer;
const runButtons = [...document.querySelectorAll('[data-count]')];
const stopButton = document.querySelector('#stop');
const fixtureNames = ['intro', 'queued', 'late', 'followup'];
let context;
let fixturePromise;
let running;
let responseNumber = 0;

function loadFixtures() {
  return Promise.all(fixtureNames.map(async name => {
    const response = await fetch(`audio/${name}.wav`);
    if (!response.ok) throw new Error(`Could not load ${name}`);
    const buffer = await context.decodeAudioData(await response.arrayBuffer());
    if (!buffer.length) throw new Error(`Empty audio fixture: ${name}`);
    return [name, buffer];
  })).then(Object.fromEntries);
}

function showRoute(heard, source) {
  const { intent, reply } = route(heard);
  const row = document.createElement('li');
  const who = document.createElement('b');
  who.textContent = `${source}: `;
  row.append(who, `you said “${heard}” → agent says “${reply}” (intent: ${intent})`);
  routed.append(row);
}

function showNote(text) {
  const row = document.createElement('li');
  row.textContent = text;
  routed.append(row);
}

function stopListening() {
  clearTimeout(listenTimer);
  listenTimer = undefined;
  const current = recognition;
  recognition = undefined;
  if (current) {
    try { current.abort(); } catch { /* already stopped */ }
  }
}

function startListening() {
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Recognition) {
    showNote('This browser has no speech recognition, so mic mode times the interruption without transcribing it. Chrome and Edge provide it.');
    return;
  }
  stopListening();
  const current = new Recognition();
  recognition = current;
  current.lang = 'en-US';
  current.interimResults = true;
  current.continuous = false;
  current.maxAlternatives = 1;
  current.onresult = event => {
    const result = event.results[event.results.length - 1];
    const heard = result[0].transcript.trim();
    if (!heard) return;
    if (!result.isFinal) {
      status.textContent = `hearing: “${heard}”…`;
      return;
    }
    showRoute(heard, 'live mic');
    status.textContent = 'Heard you. The reply above is from the same router the terminal demo uses.';
  };
  current.onerror = event => {
    if (event.error === 'aborted' || event.error === 'no-speech') return;
    showNote(`speech recognition error: ${event.error}`);
  };
  try {
    current.start();
  } catch (error) {
    showNote(`could not start speech recognition: ${error.message}`);
    return;
  }
  // Keep listening past the timing run, which finishes in about two seconds.
  listenTimer = setTimeout(stopListening, 15000);
}

function monitorMic(stream, signal, onOnset, onConfirm) {
  const input = context.createMediaStreamSource(stream);
  const analyser = context.createAnalyser();
  analyser.fftSize = 1024;
  input.connect(analyser);
  const samples = new Float32Array(analyser.fftSize);
  let frame;
  let onset;
  function sample() {
    analyser.getFloatTimeDomainData(samples);
    const rms = Math.sqrt(samples.reduce((sum, value) => sum + value * value, 0) / samples.length);
    const now = performance.now();
    if (rms < 0.025) onset = undefined;
    else if (onset === undefined) onset = now;
    else if (now - onset >= 180) {
      onOnset(onset);
      onConfirm();
      return;
    }
    frame = requestAnimationFrame(sample);
  }
  frame = requestAnimationFrame(sample);
  signal.addEventListener('abort', () => {
    cancelAnimationFrame(frame);
    input.disconnect();
  }, { once: true });
}

function runReplay({ mode, fixtures, stream, signal }) {
  const started = performance.now();
  const id = `reply-${++responseNumber}`;
  const nextId = `reply-${++responseNumber}`;
  const events = [];
  const timers = [];
  const rows = document.createDocumentFragment();

  function emit(type, detail = {}, now = performance.now()) {
    events.push({ type, ...detail, ms: now - started, order: events.length });
    const row = document.createElement('li');
    row.textContent = `${(now - started).toFixed(1)} ms · ${type}${detail.id ? ` · ${detail.id}` : ''}${detail.name ? ` · ${detail.name}` : ''}`;
    rows.append(row);
  }

  const playback = createPlayback({
    mode,
    emit,
    play(name, onEnd) {
      const source = context.createBufferSource();
      source.buffer = fixtures[name];
      source.connect(context.destination);
      source.onended = () => {
        source.disconnect();
        onEnd();
        if (name === 'followup') finish(summarize(events, id));
      };
      source.start();
      return () => source.stop();
    },
  });

  let finish;
  const completed = new Promise(resolve => {
    finish = resolve;
  });
  function abort() {
    finish(null);
  }
  function later(ms, callback) {
    timers.push(setTimeout(callback, Math.max(0, started + ms - performance.now())));
  }
  function arrival(name, responseId = id) {
    playback.receive({ name, id: responseId });
  }
  function confirm() {
    emit('interruption confirmed', { id });
    playback.interrupt(id);
  }
  function followup() {
    emit('scripted follow-up', { id: nextId });
    arrival('followup', nextId);
  }

  emit(`run started · ${mode}${stream ? ' · live mic' : ' · replay'}`);
  signal.addEventListener('abort', abort, { once: true });
  if (stream) {
    arrival('intro');
    later(350, () => arrival('queued'));
    monitorMic(stream, signal, now => emit('speech onset', { id }, now), () => {
      confirm();
      const elapsed = performance.now() - started;
      later(elapsed + 370, () => arrival('late'));
      later(elapsed + 750, followup);
    });
    later(14000, () => {
      if (!events.some(event => event.type === 'interruption confirmed')) {
        finish(summarize(events, id));
      }
    });
  } else {
    for (const [ms, action, name] of schedule) {
      later(ms, () => {
        if (action === 'chunk') arrival(name);
        else if (action === 'speech onset') emit(action, { id });
        else if (action === 'interruption confirmed') confirm();
        else {
          followup();
          showRoute(scriptedCaller, 'scripted caller line');
        }
      });
    }
  }

  // Publish pending rows after each timing-critical task without inserting DOM work between events.
  const refresh = setInterval(() => timeline.append(rows), 50);
  return completed.finally(() => {
    signal.removeEventListener('abort', abort);
    clearInterval(refresh);
    timers.forEach(clearTimeout);
    playback.dispose();
    timeline.append(rows);
  });
}

async function run(button) {
  const controller = new AbortController();
  running = controller;
  const { signal } = controller;
  let stream;
  results.replaceChildren();
  routed.replaceChildren();
  timeline.replaceChildren();
  totals.textContent = '';
  runButtons.forEach(control => { control.disabled = true; });
  stopButton.disabled = false;
  try {
    status.textContent = 'Preparing audio…';
    context ??= new AudioContext();
    await context.resume();
    fixturePromise ??= loadFixtures().catch(error => {
      fixturePromise = undefined;
      throw error;
    });
    const fixtures = await fixturePromise;
    if (signal.aborted) return;
    if (button.dataset.mic) {
      status.textContent = 'Waiting for microphone permission…';
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: false },
      });
      if (signal.aborted) return;
      startListening();
    }
    const report = {};
    const count = Number(button.dataset.count);
    for (let index = 0; index < count && !signal.aborted; index++) {
      const mode = button.dataset.mode ?? (index % 2 ? 'fixed' : 'baseline');
      status.textContent = stream
        ? 'Listening. Say “Wait, I already tried that” while the reply plays.'
        : `Running ${mode} · ${index + 1} of ${count}`;
      const result = await runReplay({ mode, fixtures, stream, signal });
      if (!result) break;
      const row = results.insertRow();
      const format = value => value === null ? '—' : `${value.toFixed(1)} ms`;
      for (const value of [stream ? 'fixed · live mic' : mode, format(result.detector),
        format(result.stop), result.stale, result.nextPlayed ? 'Played' : '—']) {
        row.insertCell().textContent = value;
      }
      report[mode] ??= { stale: 0, runs: 0 };
      report[mode].stale += result.stale;
      report[mode].runs++;
      totals.textContent = Object.entries(report).map(([name, { stale, runs }]) =>
        `${name}: ${stale} stale starts across ${runs} run(s)`).join(' · ');
    }
    status.textContent = signal.aborted
      ? 'Stopped.'
      : stream
        ? 'Timing run done. Still listening: say a request and it routes above.'
        : 'Complete.';
  } catch (error) {
    status.textContent = signal.aborted ? 'Stopped.' : error.message;
  } finally {
    if (signal.aborted) status.textContent = 'Stopped.';
    controller.abort();
    stream?.getTracks().forEach(track => track.stop());
    running = undefined;
    runButtons.forEach(control => { control.disabled = false; });
    stopButton.disabled = !recognition;
  }
}

buildLabel.textContent = `build: ${BUILD}`;
runButtons.forEach(button => button.addEventListener('click', () => run(button)));
stopButton.addEventListener('click', () => {
  stopListening();
  running?.abort();
});
