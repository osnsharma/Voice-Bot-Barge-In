"""Watch a voice agent get cut off mid-sentence, and keep what it already said.

Run: python3 barge_in.py

No dependencies, no API key, no microphone. The audio, the recogniser and the
synthesiser are scripted, so the run takes milliseconds and the same thing
happens every time. The loop, the turn policy and the barge-in handling are the
real ones: this is the same `voice_loop` package, with the frames simulated.
"""

from voice_loop.audio import scripted_frames
from voice_loop.loop import VoiceLoop
from voice_loop.turns import DEFAULT_TURN_CONFIG

# (frames of 20 ms, what the caller says in them)
SCENARIO = [
    (400, ""),                                 # quiet
    (1200, "tell me about my refund please"),   # the caller's first request
    (900, ""),                                  # they stop
    (2600, ""),                                 # the agent starts answering
    (1200, "actually just remind me tonight"),  # and gets cut off here
    (1200, ""),                                 # the caller stops
    (4000, ""),                                 # room for the second answer to finish
]


def run_demo(words_per_second: float = 3.0):
    """Run the barge-in scenario and hand back the loop result."""
    loop = VoiceLoop(config=DEFAULT_TURN_CONFIG)
    loop.tts.words_per_second = words_per_second
    return loop.run(scripted_frames(SCENARIO))


def narrative(result) -> list[str]:
    """The story the result tells, in the order a person watching would see it."""
    lines: list[str] = []
    events = {event.kind: event.at_ms for event in result.events}
    barge_in_at = events.get("barge_in")

    for turn in result.turns:
        lines.append("")
        lines.append(f"turn {turn.index + 1}")
        lines.append(f"  user    {turn.transcript}")
        lines.append(f"  planned {turn.reply}")
        if turn.first_word_ms is not None:
            lines.append(
                f"  speaking starts {turn.first_word_ms} ms "
                f"({turn.latency_to_first_word_ms} ms after the user stopped)"
            )
        if turn.interrupted:
            kept = turn.spoken
            dropped = turn.reply[len(kept):].strip()
            lines.append(f"  cut off at {barge_in_at} ms, mid-sentence")
            lines.append(f'  played and kept "{kept}"')
            lines.append(f'  never played    "{dropped}"')
            lines.append("  turn marked interrupted, so the reply is not resumed later")
        elif turn.spoken == turn.reply:
            lines.append(f'  played in full  "{turn.spoken}"')
            lines.append(f"  reply finished {turn.last_word_ms} ms")
        else:
            lines.append(f'  played          "{turn.spoken}"')
            lines.append("  the recording ended before the reply did")

    summary = result.summary()
    lines.append("")
    lines.append(
        f"{summary['turns']} turns, {summary['interruptions']} interruption, "
        f"p50 first word {summary['first_word_p50_ms']} ms"
    )
    return lines


def main() -> int:
    result = run_demo()
    print("Barge-in: the caller talks over the agent while it is mid-reply.")
    for line in narrative(result):
        print(line)
    print()
    print("The words already played are kept, the rest of the reply is dropped,")
    print("and what the caller said next becomes the next turn instead of being lost.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
