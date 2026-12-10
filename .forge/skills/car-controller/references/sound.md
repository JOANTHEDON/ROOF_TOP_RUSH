# Sound: a synthesised engine, tyres, wind and pops

Section 6 (`scripts/sound.js`). Every sound is synthesised in the page with Web Audio: no audio file, no download,
no worklet. Like sections 4 and 5 it only reads the car (`CAR.out`, `CAR.pose`, `CAR.body`, `CAR.signals`).
`"sound": false` leaves it out; one voice set to `false` leaves that voice out.

## Rules of the page

- **A browser plays nothing before a gesture.** No audio object exists before the Drive click or the first key
  press; at that moment every node is made ONCE (one context), and afterwards only values move, with one exception:
- **A player holds its buffer before it starts.** A looped `AudioBufferSourceNode` started with no buffer and given
  one later stays SILENT in Chromium (measured on a test page with a real click: rms 0 against 0.35). The engine's
  ladder did exactly that and the whole engine was silent in Play while road, wind and squeal played. So each loop
  gets its level node at the gesture, and its player is made when the loop is worked out: buffer first, then
  `start`. A buffer given after `start(0, offset)` also loses the offset (every noise starts at the same place and
  panned voices go mono). The offline check refuses a buffer after start (mutation `lateBuffer`).
- **Lasting sounds ease, short sounds fire on their event.** Engine, squeal, road, wind follow targets the audio clock
  eases toward, so a slow frame is heard as a late change, never as a click. A pop or a gear change is fired by the
  event that causes it, never by a timer.
- **Silence in the showroom.** Every voice at zero and the audio context suspended; a lost focus silences at once; the
  mute key (`muteKey`, a LETTER read with `event.key`) toggles the master.
- **A fault in the sound never stops the car**: caught and said once in the console.
- **Share the triggers with what is seen**: the squeal uses the smoke's slide threshold, the scrape the sparks' gate,
  the pops count `CAR.signals.exhaust.bursts`. The emitter copies the thresholds unless the car's file sets others.
- `window.CAR_SOUND` exposes the context, the master gain and each voice's nodes for tests.

## The engine: a ladder of synthesised loops

Racing games play recordings: a ladder of steady loops every few hundred rpm, on load and off load, crossfaded and
pitched by the revs. Recordings cannot ship here, so the skill keeps that STRUCTURE and synthesises the loops:

- **A model of the engine renders each loop** (`engineTake`): each cylinder fires once per cycle (two crank turns) and
  sends a pulse down its bank's pipe, a sharp blow that dies in a time set by the gas, not the revs (pulses stand
  apart at idle and run together near the redline). Each cylinder has its own small lag and strength (`burble`, the
  lope of a V8); no two firings are alike and the whole engine breathes over a few cycles (`rough`). Turbulence rides
  on each pulse. Each bank has its pipe, which rings at pitches that do NOT follow the revs (`pipe` Hz): that is what
  gives a car its voice at any revs. Off load the fuel is cut: soft irregular pulses, less low-mid. The intake breathes
  under load (`intake`); the block thumps and the valves tick (`block`).
- **Seamless loops**: a whole number of cycles, every filter warmed on the loop's end before one pass, so the loop
  wraps with no seam. No single loud event inside a loop (it would come back every second): those belong to the pops.
- **19 rungs** from idle to past the redline (x1.2 apart, then 500 rpm apart), on load and off load, 32 kHz, 1.6 s each
  (idle 2.5 s). About a second of work in all, done in the showroom as a generator: 2.5 ms and a slice per frame, the
  idle first, then every third rung, so the car can be driven before the ladder is full.
- **Playback**: one looped buffer source per loop, its rate set so that its revs are the car's; the two neighbouring
  rungs crossfade at equal power, and so do the two loads, by the throttle. A loop is never pitched far from where it
  was made. Then load EQ, a soft clip and make-up gain. The two banks are panned at width 0.4 (fully apart they
  measured an L/R correlation of 0.12 and sounded hollow; 0.78 after narrowing).
- Settings: `cylinders` (the firing rate, so the pitch at given revs), `rough`, `burble`, `pipe`, `idle` (level off
  the throttle), `intake`, `block`, `volume`.

## The other voices

| Voice | What drives it | How it is made |
|---|---|---|
| `shift` | a gear going in | a low thump (the engine's load is cut for the shift); going down, a rev blip (`blip`) |
| `squeal` | slide and wheel spin above `from` | noise through four narrow resonators at inharmonic ratios (1, 1.37, 1.93, 2.61 x `pitch`) and a saw, RANDOM pitch wander, stick-slip level flutter, a hiss that grows with the heat squared (`tone`), grit on spin or lock; 13 ms up, 50 ms down |
| `road` | speed | the tyres' roar, the tread's hum that follows the speed, a mid grain, left and right; silent at rest |
| `brake` | the pedal | a soft rush of pads on discs |
| `scrape` | the sparks' gate | the body grinding the road |
| `pops` | each exhaust burst | two to four cracks ringing through a short feedback delay (the pipe) plus a thud |
| `wind` | above `fromKmh`, with speed squared | left and right noise with gusts |
| `room` | everything | a small synthesised stereo impulse in one shared convolver |

## The agent cannot hear: measure instead

Nothing crosses the bridge and nothing is in a capture, and no key can be pressed in Play from the MCP, so the audio
never even starts there. The loop that replaces the ear:

1. `node scripts/check.mjs fixture.json --tape tape.json` drives a scripted 25 s lap made for listening (idle, launch
   through the gears, lift, hard braking, a handbrake turn, a slide, a stop) and writes down every call the document
   makes to the audio.
2. Open `scripts/listen.html` in a browser and load the tape: it rebuilds the graph on an `OfflineAudioContext` and
   renders the mix and each voice alone, with levels, and saves WAVs.
3. Measure the WAVs: peak and level while active per voice, band shares, the strongest spectral line against the
   firing rate the revs ask for (within 5 %), a probe for steady buzz.
4. Compare with real recordings of the kind of car you want (analysis only, never shipped):
   `python3 scripts/sound_traits.py ref.wav@2:6 render.wav@10:14` prints level, crest factor, octave shares, slope,
   tonal share and the cycle-to-cycle level swing.
5. Give the user the WAVs to judge BEFORE the sound goes into Play. A first sound sent without this was judged "not
   professional"; a trait table against recordings should come before the first delivery, not after the verdict.

Traits that separated a real engine from a flat synthesised one (full throttle, steady revs):

| Trait | Real V8 race car | Real sports car | Flat synthesis (rejected) | Loop ladder |
|---|---|---|---|---|
| level swing cycle to cycle (dB) | 5.4 | 5.2 | 1.4 | 2-3 (7-9 at idle) |
| slow breathing (envelope 4-20 Hz) | 6e-4 | 7e-3 | 2e-4 | 5e-4 to 2e-3 |
| spectrum slope (dB/octave) | -6.9 | -9.7 | -5.2 | -6.3 to -9.1 |
| 125-250 Hz share (dB) | -7.3 | -9.1 | -12.1 | within 3 dB of the references |
| tonal share | 0.75 | 0.91 | 0.91 | 0.85-0.93 |

Too steady is the main "synthetic" marker; then no slow breathing, too bright under load, thin in the low-mids.

Levels of the delivered mix on the scripted lap: engine -19.7 dB, squeal -24.4, scrape -23.0, pops -23.7, road -33.2,
wind -35.9, mix -18.9 dB while active, peak -5.1 dBFS, no sample at the ceiling. The first render of an earlier mix
was 7 dB hotter with the wind 28 dB under the engine: levels come from measured rounds, never from a first guess.

## Traps

- A browser's `DynamicsCompressorNode` adds make-up gain (about 6 dB at -14 dB threshold, 4:1): take it back on the bus.
- A `tanh` ceiling has a small-signal gain (1.66 for `tanh(1.5x) / tanh(1.5)`): it raised every voice. Use a curve
  that leaves the signal alone below 0.6.
- Filtering a loop twice (a "two laps" warm-up that ran every stage twice) was only found by measuring the render.
- A random path (two bursts in one frame) made "one pop per burst" fail one run in three: guard it in the code.
- An effect's per-frame hook registered after an `await` runs after the sound's: a burst was heard a frame late.
- A stand-in must refuse what the real platform refuses, and a replay tool must not do things in a better order than
  the document: the silent engine passed the check and rendered fine in `listen.html` (which gave buffers first).
  When a platform behaviour is in doubt, test it on a tiny page in a real browser with a real click before changing
  the code.
- The off-line render is stereo but says levels and pitch, not feel: the user's ear has the last word (engine
  character, squeal level, pop timing, the overall mix). Say so when delivering.
