// Static checks on the browser wiring, because the mic path itself needs a real
// browser. These fail if the handler stops routing what the recogniser heard.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const app = readFileSync(new URL('../app.mjs', import.meta.url), 'utf8');
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const version = readFileSync(new URL('../version.mjs', import.meta.url), 'utf8');

const slice = (from, to) => {
  const start = app.indexOf(from);
  assert.notEqual(start, -1, `missing ${from}`);
  const end = to ? app.indexOf(to, start) : app.length;
  assert.notEqual(end, -1, `missing ${to} after ${from}`);
  return app.slice(start, end);
};

test('the page imports the router the terminal demo uses', () => {
  assert.match(app, /import \{ routeLine \} from '\.\/intents\.mjs'/);
});

test('the rendered reply comes from route(), not from a scenario string', () => {
  const showRoute = slice('function showRoute(', 'function showNote(');
  assert.match(showRoute, /routeLine\(heard\)/);
  assert.match(showRoute, /line/);
});

test('the recogniser result is passed to showRoute', () => {
  const listening = slice('function startListening(', 'function monitorMic(');
  assert.match(listening, /\.onresult = /);
  assert.match(listening, /transcript/);
  assert.match(listening, /showRoute\(heard/);
  assert.match(listening, /\.start\(\)/);
});

test('mic mode starts the recogniser', () => {
  const micBranch = slice('if (button.dataset.mic) {', 'const report = {};');
  assert.match(micBranch, /startListening\(\)/);
});

test('the two-second timing run does not own the recogniser', () => {
  const replay = slice('function runReplay(', 'async function run(');
  assert.doesNotMatch(replay, /startListening|listenOnce/);
  const cleanup = slice('  } finally {', 'buildLabel.textContent');
  assert.doesNotMatch(cleanup, /stopListening/);
});

test('the page shows a build marker so a stale cache is obvious', () => {
  assert.match(html, /id="build"/);
  assert.match(app, /import \{ BUILD \} from '\.\/version\.mjs'/);
  assert.match(app, /buildLabel\.textContent = `build: \$\{BUILD\}`/);
  assert.match(version, /export const BUILD = 'router-\d/);
});

test('the routed panel exists where the code writes to it', () => {
  assert.match(html, /id="routed"/);
  assert.match(app, /querySelector\('#routed'\)/);
});

test('an unanswered microphone prompt cannot hang the page', () => {
  assert.match(app, /function withTimeout\(/);
  const micBranch = slice('if (button.dataset.mic) {', 'startListening();');
  assert.match(micBranch, /withTimeout\(/);
  assert.match(micBranch, /not answered in 10 seconds/);
  assert.match(app, /If that was the microphone, type the utterance in the box above instead/);
});
