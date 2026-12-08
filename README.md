# Voice Bot Barge-In

A browser demo of interrupted bot playback using fictional router troubleshooting and prerecorded speech. Python serves the files, and the browser runs the demo locally.

Run from the project directory.

```sh
python3 -m http.server 8765 --bind 127.0.0.1
```

Open <http://127.0.0.1:8765> and choose **Run baseline**, **Run fixed**, or **Compare · 3 each**. Both replay modes use the same WAV files and time offsets. At 1,000 ms the replay injects caller speech onset, at 1,180 ms it confirms the interruption, and at 1,550 ms it delivers the late chunk. The scripted follow-up starts at 5,100 ms. The caller cue is simulated rather than played through the speakers.

**Try live mic** runs the fixed mode with a simple sustained-volume detector. Grant microphone permission and speak during the first reply. Headphones help reduce bot audio leaking into the microphone. Echo, music, background voices, and other sustained sounds can cross the threshold. The browser processes microphone samples locally and releases the stream when the run ends or you press Stop. Replay works without microphone permission.

The timing table uses `performance.now()` and reports software timings. In replay, the first interval reflects the injected confirmation schedule and browser timer jitter. In live mic mode, onset is the first above-threshold sample window of a confirmed burst. The stop timestamp is recorded just after issuing `AudioBufferSourceNode.stop()`. Stale starts count source starts issued for the interrupted response after confirmation.

Run the cancellation checks with Node.js.

```sh
node --test
```
