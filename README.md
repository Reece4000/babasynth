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
It rearranges itself to fit (`src/ui/layout.ts`):

- **Phone upright**: eight big keys, with one part of the deck above them at a time. Three
  buttons on the left switch between animal pads, knobs, and joystick, octaves and microphone.
  Tap the chosen one again to fold the deck away.
- **Phone on its side**: the same, with the deck beside the keys so the picture keeps its height.
- **Tablet upright**: everything, with the knobs in their own row, and fifteen white keys.
- **Computer or tablet on its side**: everything in one row.

| Input | What it does |
| --- | --- |
| Keys (on screen or MIDI) | One scale note per key, so every key is different and none are wrong. The 25 keys span about five octaves; the on-screen octave buttons shift by one. |
| Pads (MIDI notes 36–43 on channel 10, or on screen) | Animal friends visit: chicken, duck, cow, bird, frog, bubbles, boing, owl. |
| Joystick | One control: push any way to wiggle and whoosh (vibrato, the sound opens up, the world wiggles, and leans in the wind when you push sideways). Pitch bend, CC 1 and CC 2 all sound the same, because the MPK's stick sends all three: sideways, up and down. The on-screen stick follows a real one. |
| Hold a key | The note's creature opens its mouth and sings until you let go. |
| Tap something in the scene | A creature plays its note again with its own call. The hero sings the world's tune. Lots of the scenery does something: clouds rain, the barn opens, houses switch their lights off. |
| Tap / drag an empty part of the scene | Plays a new note there: left is low, right is high. |
| Computer keyboard | Letter rows play notes, `1`–`8` call the animals, space goes boing. |
| Microphone button, next to the joystick | Records a word or a giggle. The keys then play it back in tune. |
| Sing along (grown-ups panel) | Humming or singing plays matching notes. |

### Knobs (CC 70–77; older MPK minis' CC 3–8 also work)

Drag anywhere on a knob's tile to turn it, or tap it to step it round. A large copy shows over
the scene while it turns. The grown-ups panel has a button that puts every knob back.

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

## The seven worlds

Each world has its own key, scale, tempo, chords, lead instrument, singer for held notes, room,
rhythm section, ambience and hero. After a couple of dozen notes, while the playing is lively, something special goes by.

| World | Key and scale | Lead | Held notes | Hero | Creatures | Something special |
| --- | --- | --- | --- | --- | --- | --- |
| Garden | C major pentatonic | Kalimba | A child | Sun | Five kinds of flower, butterflies, bees, a snail | A rainbow |
| Ocean | D suspended pentatonic | Watery synth | A whale | Octopus | Fish, pufferfish, turtles, jellyfish, starfish | A whale |
| Farm | F major pentatonic | Banjo | A fiddle | Hen | Hens, chicks, eggs that hatch, sheep, pigs | A tractor parade |
| Jungle | D minor pentatonic | Balafon, an octave down | A didgeridoo | Elephant | Parrots, tiger cubs, frogs, butterflies, snakes | Swinging monkeys |
| Snow | E, a five-note scale with no third | Bells, an octave up | A choir | Snowman | Robins, foxes, fir trees, penguins, snowflakes | Sledging penguins |
| Night | E♭ Dorian pentatonic | Flute | Humming | Moon | Stars that join up into constellations, planets | A rocket |
| Toybox | D♭ Lydian pentatonic | Toy keyboard | A robot | Teddy | Blocks that stack and topple, balls, rubber ducks | A toy train |

## How it stays musical

- **No wrong notes.** Every key steps to the next note of the world's five-note
  scale, and the accompanying pad only uses that scale's tones. All the scales are
  built from whole tones and minor thirds only, so nothing in the melody register is
  ever a semitone apart. Note colours follow the scale degree, so the root is red in
  every world.
- **Never a racket.** Each note gets quieter the more notes there are in the last
  400 ms, polyphony is capped, and a compressor and limiter sit on the master.
- **An atmosphere that listens.** A slow pad, bass and nature texture are always
  there. The more the child plays, the more of the band joins in, one player at a
  time; it drifts away when they stop. The chords go round four times to make a tune:
  home, home, somewhere else, home.
- **Call and response.** After a short phrase and a pause, the world's hero sometimes
  sings it back: the same notes and shape (the last six, chords counted as their top
  note), in its own octave, with the rhythm tidied onto the band's beat. If the phrase
  didn't end on the home note, the answer walks there by step.
- **Rendered instruments.** Plucked and struck notes and the drums are worked out sample
  by sample the first time they're needed (`src/audio/render.ts`), then replayed, so
  they can be detailed without costing anything while playing.
- **Light on phones.** Touch devices get a bigger audio buffer, a shorter reverb,
  fewer voices, a 1.5× canvas and at most 60 frames a second. The band's
  background notes are capped, and still scenery is painted once and reused.
  Add `?light` to the URL to try the phone settings on a computer.
- **Sleepy mode.** After a minute of quiet everything dims and dozes off. Any note
  wakes it.

## Code map

```
src/audio/      Web Audio: engine (rooms, voices, singers, master chain), render (sample-by-
                sample instruments and drums), instruments, atmosphere (pad, bass, band,
                ambience), creature calls, mic (pitch, recording)
src/core/       conductor (input → note → sound + visuals), worlds, settings
src/visuals/    canvas stage, shared drawing, characters, one file per world, pad visitors
src/input/      Web MIDI and computer keyboard
src/ui/         React chrome: world tray, mini controller and its layouts, grown-ups panel, icons
```

No audio or animation libraries: everything is synthesised with the Web Audio API
and drawn on a 2D canvas.
