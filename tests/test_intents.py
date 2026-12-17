"""Tests for the keyword intent router.

Run: python3 -m unittest discover -s tests -t .
"""

import json
import pathlib
import unittest

from voice_loop.intents import FALLBACK, INTENTS, classify, reply_for, route

FIXTURES = json.loads((pathlib.Path(__file__).parent / "intent-fixtures.json").read_text())


class FixtureTest(unittest.TestCase):
    def test_every_fixture_routes_as_recorded(self):
        for case in FIXTURES:
            with self.subTest(text=case["text"]):
                result = route(case["text"])
                self.assertEqual(result.intent, case["intent"])
                self.assertEqual(result.text, case["reply"])

    def test_the_fixtures_cover_every_intent_and_the_fallback(self):
        covered = {case["intent"] for case in FIXTURES}
        self.assertEqual(covered, {intent.name for intent in INTENTS} | {"unknown"})


class RoutingTest(unittest.TestCase):
    def test_the_four_intents_the_demo_advertises(self):
        self.assertEqual(classify("I need a refund"), "refund")
        self.assertEqual(classify("remind me at seven"), "reminder")
        self.assertEqual(classify("where is my order"), "order_status")
        self.assertEqual(classify("order me a pizza"), "unknown")

    def test_the_fallback_is_a_question(self):
        self.assertEqual(reply_for("book a table for two"), FALLBACK)
        self.assertEqual(FALLBACK, "I didn't catch that, can you say it again?")

    def test_an_empty_utterance_is_not_routed(self):
        self.assertEqual(classify("   "), "unknown")
        self.assertEqual(reply_for(""), FALLBACK)

    def test_case_and_punctuation_do_not_matter(self):
        self.assertEqual(classify("REFUND, please!"), "refund")

    def test_stems_match_word_starts_only(self):
        self.assertEqual(classify("refunding the charge"), "refund")
        self.assertEqual(classify("unrefundable"), "unknown")

    def test_precedence_follows_the_table(self):
        # a refund that mentions the order number is still a refund
        self.assertEqual(classify("I need the order number for my refund"), "refund")

    def test_an_order_question_that_mentions_nothing_else(self):
        self.assertEqual(classify("has it shipped yet"), "order_status")

    def test_route_returns_the_intent_and_the_words(self):
        result = route("tell me about my refund please")
        self.assertEqual(result.intent, "refund")
        self.assertTrue(result.text.startswith("I can start a refund"))


if __name__ == "__main__":
    unittest.main()
