"""The response side of the loop: a keyword intent router standing in for a model.

Swap in a language model by replacing `respond` with a call to one. Nothing else
in the loop knows or cares where the words come from.
"""

from __future__ import annotations

from dataclasses import dataclass

from voice_loop.intents import reply_for


@dataclass
class ScriptedAgent:
    """Answers by intent so the loop is testable and needs no API key."""

    think_ms: int = 350

    def respond(self, text: str) -> str:
        return reply_for(text)
