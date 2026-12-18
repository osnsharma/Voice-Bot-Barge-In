// The browser router is checked against the same fixtures as the Python one.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { FALLBACK, INTENTS, classify, replyFor, route, routeLine } from '../intents.mjs';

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

test('the routed line names what was said, the reply and the intent', () => {
  const { intent, reply, line } = routeLine('where is my order');
  assert.equal(intent, 'order_status');
  assert.equal(reply, 'Your order shipped yesterday and is due on Friday.');
  assert.equal(
    line,
    'you said \u201cwhere is my order\u201d \u2192 agent says \u201cYour order shipped yesterday and is due on Friday.\u201d (intent: order_status)',
  );
});

test('an unmatched utterance produces the fallback line', () => {
  const { intent, line } = routeLine('book a table for two');
  assert.equal(intent, 'unknown');
  assert.match(line, /I didn't catch that, can you say it again\?/);
});

test('every fixture can be rendered as a line', () => {
  for (const { text } of fixtures) {
    const { line } = routeLine(text);
    assert.ok(line.includes(text) || text === '', `line for ${JSON.stringify(text)}`);
  }
});
