# Voice Bot Barge-In

A voice agent that stops talking the moment the caller interrupts it. The words
already played are kept, the rest of the reply is dropped, and what the caller
said becomes the next turn instead of being lost.

No dependencies, no API key, no microphone. Python 3.10 or newer.

```sh
python3 barge_in.py
```

```
Barge-in: the caller talks over the agent while it is mid-reply.

turn 1
  user    tell me about my refund please
  planned I can start a refund, but I need the order number before I do anything.
  speaking starts 2960 ms (1080 ms after the user stopped)
  cut off at 5120 ms, mid-sentence
  played and kept "I can start a refund, but I"
  never played    "need the order number before I do anything."
  turn marked interrupted, so the reply is not resumed later

turn 2
  user    actually just remind me tonight
  planned Done. I will remind you about that this evening.
  speaking starts 7660 ms (1080 ms after the user stopped)
  played in full  "Done. I will remind you about that this evening."
  reply finished 10300 ms

2 turns, 1 interruption, p50 first word 1080 ms

The words already played are kept, the rest of the reply is dropped,
and what the caller said next becomes the next turn instead of being lost.
```

## What that output shows

- The first reply is cut off mid-sentence at 5,120 ms. Only the words already
  played are kept: `I can start a refund, but I`.
- The rest of the reply is never played and never resumed later, because the
  turn is marked interrupted.
- The sentence the caller used to interrupt (`actually just remind me tonight`)
  becomes turn 2 with its own answer, rather than being discarded.
- Both turns report the time from the caller stopping to the agent's first word.

## Why the audio is simulated

The parts of a voice loop that break in production are timing: how much silence
ends a turn, what a pause mid-sentence does, what happens when the caller starts
talking over the reply. Those are hard to reproduce with a microphone and easy
to get wrong.

So the frames, the recogniser and the synthesiser are scripted, and the loop
runs on a 20 ms frame clock in a few milliseconds. The state machine is the real
one: `barge_in.py` runs a scenario, and every decision in the output above comes
from the loop in `voice_loop/`, which has its own tests.

## The browser demo, with real audio

There is a second demo in this repo that plays prerecorded speech through the
Web Audio API, so you can hear the cut instead of reading about it. Same
interruption, real WAV files, plus a live microphone mode.

```sh
python3 -m http.server 8765 --bind 127.0.0.1
```

Open <http://127.0.0.1:8765> and choose **Run baseline**, **Run fixed**, or
**Compare · 3 each**. Both replay modes use the same WAV files and time offsets.
At 1,000 ms the replay injects caller speech onset, at 1,180 ms it confirms the
interruption, and at 1,550 ms it delivers the late chunk. The scripted follow-up
starts at 5,100 ms. The caller cue is simulated rather than played through the
speakers.

**Type an utterance** in the box under "What the agent heard and what it says"
and press **Route it**. That box needs no microphone, no permission and no
speech service: it sends the text through the same intent router the terminal
demo uses and prints the you-said / agent-says / intent line. This is the
fallback that always works, on any browser, offline.

**Try live mic** runs the fixed mode with a simple sustained-volume detector and
starts speech recognition at the same time. Grant microphone permission, speak
during the first reply, and what you said is transcribed and answered by the
same router, so "where is my order" gets the order reply and "remind me at seven"
gets the reminder. Mic routing depends on the browser's own speech recognition
service (Chrome and Edge provide one; it uses the network and no API key of
yours). If it is missing, denied, errors, or hears nothing in 12 seconds, the
status line says which of those happened and points at the typed box. The
recogniser keeps listening past the two-second timing run, because the
interruption happens before you have finished speaking. Headphones help reduce
bot audio leaking into the microphone.

Three ways to see the routing, in order of how little they need: the typed box
(browser, offline), the terminal demo (`python3 barge_in.py`, no browser at all),
and the microphone (browser plus its speech service).

The header shows a build marker such as `build: router-2 · 2026-12-17 18:50 IST`.
If it does not say `router-2`, the browser is serving a cached copy: reload with
a hard refresh. Echo, music, background voices,
and other sustained sounds can cross the threshold. The browser processes
microphone samples locally and releases the stream when the run ends or you
press Stop. Replay works without microphone permission.

The timing table uses `performance.now()` and reports software timings. In
replay, the first interval reflects the injected confirmation schedule and
browser timer jitter. In live mic mode, onset is the first above-threshold
sample window of a confirmed burst. The stop timestamp is recorded just after
issuing `AudioBufferSourceNode.stop()`. Stale starts count source starts issued
for the interrupted response after confirmation.

## Tests

```sh
python3 -m unittest discover -s tests -t .
node --test
```

The Python suite covers the loop, the demo and the intent router: 56 tests over
the frame clock, the VAD guards, the turn policy, streaming synthesis,
cancellation, the barge-in narrative and the routing fixtures. The Node suite
covers the replay timing of the browser demo and runs the same intent fixtures
through the browser router.

## How it works

- **Frame clock.** 20 ms frames, each with a timestamp, an energy level and
  whatever the recogniser heard in it.
- **Energy VAD with two guards.** Two consecutive loud frames before speech
  opens, so a door slam does not start a turn, and a 300 ms hangover before it
  closes, so a breath mid-sentence does not end one.
- **A turn policy separate from the VAD.** The VAD says speech stopped; the
  policy says the caller finished a thought. 700 ms of silence ends a turn, a
  terminal punctuation mark drops that to 300 ms, and a trailing filler holds
  the turn open to a 1,600 ms cap.
- **Barge-in.** Real speech during a reply cancels synthesis, keeps the words
  already played, marks the turn interrupted, and turns what the caller is
  saying into the next turn. A backchannel such as "mm hmm" does not take the
  floor.
- **The agent is a keyword intent router, not a model.** `voice_loop/intents.py`
  recognises refund, reminder, order status, weather and a greeting, in that
  order of precedence, and answers anything else with "I didn't catch that, can
  you say it again?". Matching is on word stems, so "refunded" is a refund and
  "unrefundable" is not. `intents.mjs` is the same table for the browser, and
  `tests/intent-fixtures.json` is checked by both test suites so the two cannot
  drift apart. To use a real model, replace `ScriptedAgent.respond`; the loop,
  the turn policy and the barge-in do not care where the words come from.
- **Layout.** `barge_in.py` is the one-command demo. `voice_loop/` is the loop,
  the VAD, the recogniser, the synthesiser, the turn policy and the intent
  router, the same package used in the `streaming-voice-loop` repo, vendored
  here so this repo runs on its own. `app.mjs`, `replay.mjs`, `intents.mjs`,
  `index.html` and `style.css` are the browser demo.

```sh
python3 -m voice_loop --scenario barge-in --timeline
```

prints the same interruption as a state-by-state timeline, which is the view to
use when the summary above is not enough. It uses the CLI's own shorter scenario,
so the second reply is cut off by the end of the frames rather than finished.
