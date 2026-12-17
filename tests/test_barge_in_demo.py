"""Tests for the one-command barge-in demo.

Run: python3 -m unittest discover -s tests -t .
"""

import unittest

from barge_in import narrative, run_demo


class DemoResultTest(unittest.TestCase):
    def setUp(self):
        self.result = run_demo()
        self.first, self.second = self.result.turns

    def test_the_caller_gets_two_turns(self):
        self.assertEqual(len(self.result.turns), 2)
        self.assertEqual(self.first.transcript, "tell me about my refund please")
        self.assertEqual(self.second.transcript, "actually just remind me tonight")

    def test_the_first_reply_is_interrupted(self):
        self.assertTrue(self.first.interrupted)
        self.assertFalse(self.second.interrupted)
        self.assertEqual(self.result.interruptions, 1)

    def test_the_words_already_played_are_a_prefix_of_the_reply(self):
        self.assertTrue(self.first.reply.startswith(self.first.spoken))
        self.assertTrue(self.first.spoken)
        self.assertNotEqual(self.first.spoken, self.first.reply)

    def test_the_rest_of_the_reply_is_dropped(self):
        dropped = self.first.reply[len(self.first.spoken):].strip()
        self.assertTrue(dropped)
        self.assertTrue(dropped.startswith("need"))

    def test_the_interruption_happens_while_the_agent_is_speaking(self):
        kinds = [event.kind for event in self.result.events]
        self.assertIn("barge_in", kinds)
        self.assertLess(kinds.index("first_word"), kinds.index("barge_in"))
        self.assertNotIn("reply_done", kinds[: kinds.index("barge_in")])

    def test_the_second_reply_is_played_in_full(self):
        self.assertEqual(self.second.spoken, self.second.reply)
        self.assertIsNotNone(self.second.latency_to_first_word_ms)

    def test_a_faster_voice_has_played_more_words_by_the_interruption(self):
        slow = run_demo(words_per_second=3.0).turns[0].spoken
        fast = run_demo(words_per_second=6.0).turns[0].spoken
        self.assertGreater(len(fast.split()), len(slow.split()))


class NarrativeTest(unittest.TestCase):
    def setUp(self):
        self.result = run_demo()
        self.text = "\n".join(narrative(self.result))

    def test_it_shows_the_cut_and_what_survived(self):
        first = self.result.turns[0]
        self.assertIn("cut off", self.text)
        self.assertIn(first.spoken, self.text)
        self.assertIn(first.reply[len(first.spoken):].strip(), self.text)

    def test_it_shows_the_new_request_as_the_next_turn(self):
        self.assertIn("turn 2", self.text)
        self.assertIn("actually just remind me tonight", self.text)

    def test_it_ends_with_the_counts(self):
        self.assertIn("2 turns, 1 interruption", self.text)

    def test_the_same_run_reads_the_same_way_twice(self):
        self.assertEqual(narrative(run_demo()), narrative(run_demo()))


if __name__ == "__main__":
    unittest.main()
