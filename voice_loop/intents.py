"""A keyword intent router: what the caller said in, what to say back out.

The demo needs an agent that answers the thing the caller actually asked. A
language model would do it, and it would also need a key, a network call and a
non-deterministic test suite, none of which belong in a demo someone runs on a
laptop. So this is a router: a small ordered table of intents, each with word
stems to look for and a reply.

Three decisions keep it honest:

- **Order is precedence.** The first intent whose keyword appears wins, so the
  table is ordered from most specific to least. "I need the order number for my
  refund" is a refund, not an order lookup.
- **Stems match on a word boundary.** "refund" matches refunded, refunding and
  refunds, and does not match inside another word. Crude substring matching is
  what makes keyword routers look broken.
- **Anything else falls back to a question**, not to a guess. A router that
  invents an answer to an utterance it did not understand is worse than one that
  asks again.

The same table and the same fallback text exist in `intents.mjs` for the browser
demo, and `tests/intent-fixtures.json` is the list both test suites check, so
the two implementations cannot drift apart without a test failing.

    route("where is my order")  ->  Reply("order_status", "Your order shipped ...")

Swapping in a model means replacing `ScriptedAgent.respond` with a call; the
loop, the turn policy and the barge-in do not care where the words come from.
"""

from __future__ import annotations

import re
from dataclasses import dataclass

__all__ = ["FALLBACK", "INTENTS", "Intent", "Reply", "classify", "reply_for", "route"]

FALLBACK = "I didn't catch that, can you say it again?"


@dataclass(frozen=True)
class Intent:
    """One intent: the stems that trigger it and the sentence it answers with."""

    name: str
    keywords: tuple[str, ...]
    reply: str


@dataclass(frozen=True)
class Reply:
    intent: str
    text: str


INTENTS: tuple[Intent, ...] = (
    Intent(
        "refund",
        ("refund", "reimburse", "money back", "charge back", "chargeback"),
        "I can start a refund, but I need the order number before I do anything.",
    ),
    Intent(
        "reminder",
        ("remind", "reminder"),
        "Done. I will remind you about that this evening.",
    ),
    Intent(
        "order_status",
        ("order status", "where is my order", "track", "tracking", "order number", "shipped", "delivery"),
        "Your order shipped yesterday and is due on Friday.",
    ),
    Intent(
        "weather",
        ("weather", "forecast", "raining", "rain"),
        "It is clear and about twenty degrees where you are, with no rain expected today.",
    ),
    Intent(
        "greeting",
        ("hi", "hello", "hey"),
        "Hey. What can I do for you?",
    ),
)


def _matches(stem: str, text: str) -> bool:
    return re.search(rf"\b{re.escape(stem)}", text) is not None


def classify(text: str) -> str:
    """The name of the first intent whose keyword appears, or "unknown"."""
    lowered = (text or "").lower().strip()
    if not lowered:
        return "unknown"
    for intent in INTENTS:
        if any(_matches(stem, lowered) for stem in intent.keywords):
            return intent.name
    return "unknown"


def reply_for(text: str) -> str:
    """The sentence to say back. Unknown input gets the fallback question."""
    lowered = (text or "").lower().strip()
    for intent in INTENTS:
        if any(_matches(stem, lowered) for stem in intent.keywords):
            return intent.reply
    return FALLBACK


def route(text: str) -> Reply:
    """Both halves of the decision, for a caller that wants to log the intent."""
    return Reply(classify(text), reply_for(text))
