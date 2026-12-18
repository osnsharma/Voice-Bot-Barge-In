// The same keyword intent router as voice_loop/intents.py, for the browser demo.
// Order is precedence, stems match on a word boundary, and anything else gets
// the fallback question. tests/intent-fixtures.json is checked by both suites,
// so the two implementations cannot drift apart without a test failing.

export const FALLBACK = "I didn't catch that, can you say it again?";

export const INTENTS = [
  {
    name: 'refund',
    keywords: ['refund', 'reimburse', 'money back', 'charge back', 'chargeback'],
    reply: 'I can start a refund, but I need the order number before I do anything.',
  },
  {
    name: 'reminder',
    keywords: ['remind', 'reminder'],
    reply: 'Done. I will remind you about that this evening.',
  },
  {
    name: 'order_status',
    keywords: ['order status', 'where is my order', 'track', 'tracking', 'order number', 'shipped', 'delivery'],
    reply: 'Your order shipped yesterday and is due on Friday.',
  },
  {
    name: 'weather',
    keywords: ['weather', 'forecast', 'raining', 'rain'],
    reply: 'It is clear and about twenty degrees where you are, with no rain expected today.',
  },
  {
    name: 'greeting',
    keywords: ['hi', 'hello', 'hey'],
    reply: 'Hey. What can I do for you?',
  },
];

const escape = stem => stem.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const matches = (stem, text) => new RegExp(`\\b${escape(stem)}`).test(text);

export function classify(text) {
  const lowered = String(text ?? '').toLowerCase().trim();
  if (!lowered) return 'unknown';
  const found = INTENTS.find(intent => intent.keywords.some(stem => matches(stem, lowered)));
  return found ? found.name : 'unknown';
}

export function replyFor(text) {
  const lowered = String(text ?? '').toLowerCase().trim();
  const found = INTENTS.find(intent => intent.keywords.some(stem => matches(stem, lowered)));
  return found ? found.reply : FALLBACK;
}

export function route(text) {
  return { intent: classify(text), reply: replyFor(text) };
}

export function routeLine(heard) {
  const { intent, reply } = route(heard);
  return { intent, reply, line: `you said \u201c${heard}\u201d \u2192 agent says \u201c${reply}\u201d (intent: ${intent})` };
}
