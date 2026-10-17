# babasynth

A gentle synthesiser for toddlers. Every note is in key, every key press grows
something with a smiley face, and the whole thing stays pleasant for the grown-ups
in the room even after an hour of enthusiastic mashing.

![The Garden world: smiling flowers grow from the keys, with the on-screen controller below](docs/screenshot.png)

```sh
npm install
npm run dev      # http://localhost:5173
npm run build    # static site in dist/
```

Use Chrome or Edge for Web MIDI. Touch, the computer keyboard and the microphone
work everywhere, including iPad Safari.

## Playing

The bottom of the screen is a little MPK-style controller, and a real one mirrors it.

| Input | What it does |
| --- | --- |
| Keys (on screen or MIDI) | One scale note per key, so every key is different and none are wrong. The 25 keys span about five octaves; the on-screen octave buttons shift by one. |
| Pads (MIDI notes 36–43 on channel 10, or on screen) | Animal friends visit: chicken, duck, cow, bird, frog, bubbles, boing, owl. |
| Joystick | One control: push any way to wiggle and whoosh (vibrato, the sound opens up, the world wiggles and leans in the wind). Pitch bend and mod wheel are treated the same, because the MPK's stick sends both. |
| Tap / drag the scene | Plays too: left is low, right is high. |
| Computer keyboard | Letter rows play notes, `1`–`8` call the animals, space goes boing. |
| Microphone bubble | Records a word or a giggle. The keys then play it back in tune. |
| Sing along (grown-ups panel) | Humming or singing plays matching notes. |

### Knobs (CC 70–77; older MPK minis' CC 3–8 also work)

Knobs and pads can be re-mapped with MIDI learn in the grown-ups panel (MIDI keyboard → Knob and pad controls): press Learn, then turn a knob or hit a pad. Pads can be notes, CCs or program changes. The map is saved in the browser.

| Knob | Sound | Picture |
| --- | --- | --- |
| Sparkle | Brightness | Glitter twinkles everywhere |
| Space | Reverb | Dreamy drifting bokeh and haze |
| Echo | Echo | Ripples repeat in time with the echoes |
| Size | Octave down / up | Bigger or smaller creatures |
| Band | Holds the rhythm in | Everyone dances harder, spotlights sweep |
| Speed | Tempo | The whole world speeds up or slows down |
| Sky | Warmer, softer pad | Day, golden sunset, starry night |
| Twins | Adds harmony notes | Every note brings friends |

Hold the gear button (top right) for about half a second to open the grown-ups panel: volume,
background level, the band, call and response, the mic, MIDI status and MIDI learn.

## The five worlds

Each world has its own key, scale (Garden and Farm share the major pentatonic), tempo, chord loop, instrument, ambience and hero.

- **Garden** (C major pentatonic, sunny; kalimba): flowers bloom, butterflies, a singing sun.
- **Ocean** (D suspended pentatonic, open and floaty; vibraphone): fish, pufferfish, jellyfish, starfish, an octopus, distant whales.
- **Farm** (F major pentatonic over a plain I–IV–I–V, the Old MacDonald sound; nylon harp): hens, chicks hatching from eggs, sheep, pigs, a windmill.
- **Night** (E♭ Dorian pentatonic, a soft-minor lullaby; flute): smiling stars, planets, shooting stars, fireflies, a dozing moon.
- **Toybox** (D♭ Lydian pentatonic, a little magic; music box): blocks that stack and topple, beach balls, rubber ducks, a teddy.

## How it stays musical

- **No wrong notes.** Every key steps to the next note of the world's five-note
  scale, and the accompanying pad only uses that scale's tones. All the scales are
  built from whole tones and minor thirds only, so nothing in the melody register is
  ever a semitone apart. Note colours follow the scale degree, so the root is red in
  every world.
- **Never a racket.** Each note gets quieter the more notes there are in the last
  400 ms, polyphony is capped, and a compressor and limiter sit on the master. A
  ten-key palm smash peaks at about the same level as one note.
- **An atmosphere that listens.** A slow pad, bass and nature texture are always
  there. The more the child plays, the more a soft band (shaker, kick, arpeggios)
  fades in; it drifts away when they stop.
- **Call and response.** After a short phrase and a pause, the world's hero sometimes
  sings it back: the same notes and shape (the last six, chords counted as their top
  note), in its own octave, with the rhythm tidied onto the band's beat. If the phrase
  didn't end on the home note, the answer walks there by step.
- **Light on phones.** Touch devices get a bigger audio buffer, a shorter reverb,
  fewer voices, a 1.5× canvas and at most 60 frames a second. Each note's
  overtones stop as soon as they fade, and the band's background notes are capped.
  Add `?light` to the URL to try the phone settings on a computer.
- **Sleepy mode.** After a minute of quiet everything dims and dozes off. Any note
  wakes it.

## Code map

```
src/audio/      Web Audio: engine (master chain, voices), instruments, atmosphere
                (pad, bass, groove, ambience), creature calls, mic (pitch, recording)
src/core/       conductor (input → note → sound + visuals), worlds, settings
src/visuals/    canvas stage, shared drawing, characters, one file per world, pad visitors
src/input/      Web MIDI and computer keyboard
src/ui/         React chrome: world tray, mini controller, grown-ups panel, icons
```

No audio or animation libraries: everything is synthesised with the Web Audio API
and drawn on a 2D canvas.
