// The browser router is checked against the same fixtures as the Python one.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { FALLBACK, INTENTS, classify, replyFor, route } from '../intents.mjs';

const fixtures = JSON.parse(
  readFileSync(new URL('./intent-fixtures.json', import.meta.url), 'utf8'),
);

test('every shared fixture routes as recorded', () => {
  for (const { text, intent, reply } of fixtures) {
    const result = route(text);
    assert.equal(result.intent, intent, `intent for ${JSON.stringify(text)}`);
    assert.equal(result.reply, reply, `reply for ${JSON.stringify(text)}`);
  }
});

test('the fixtures cover every intent and the fallback', () => {
  const covered = new Set(fixtures.map(fixture => fixture.intent));
  const names = new Set(INTENTS.map(intent => intent.name));
  names.add('unknown');
  assert.deepEqual([...covered].sort(), [...names].sort());
});

test('unmatched speech gets the fallback question', () => {
  assert.equal(replyFor('book a table for two'), FALLBACK);
  assert.equal(replyFor(''), FALLBACK);
  assert.equal(FALLBACK, "I didn't catch that, can you say it again?");
});

test('stems match word starts only', () => {
  assert.equal(classify('refunding the charge'), 'refund');
  assert.equal(classify('unrefundable'), 'unknown');
});

test('precedence follows the table', () => {
  assert.equal(classify('I need the order number for my refund'), 'refund');
});
