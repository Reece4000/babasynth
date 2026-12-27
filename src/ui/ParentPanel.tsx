import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { KNOBS, type Conductor } from '../core/conductor';
import type { Settings } from '../core/settings';
import type { MidiStatus } from '../input/midi';
import { clearBinding, describe, getLearning, getMap, noteName, resetMap, setLearning, subscribe, type Slot } from '../input/midimap';

const PADS = ['Hen', 'Duck', 'Cow', 'Bird', 'Frog', 'Bubbles', 'Boing', 'Owl'];

interface Props {
  conductor: Conductor;
  midi: MidiStatus;
  onClose(): void;
}

function Slider({ label, hint, value, onChange }: { label: string; hint?: string; value: number; onChange(v: number): void }) {
  return (
    <label className="row">
      <span className="row-text">
        <span className="row-label">{label}</span>
        {hint && <span className="row-hint">{hint}</span>}
      </span>
      <input type="range" min={0} max={1} step={0.01} value={value} onChange={(e) => onChange(Number(e.target.value))} style={{ '--v': `${value * 100}%` } as React.CSSProperties} />
    </label>
  );
}

function Toggle({ label, hint, value, onChange }: { label: string; hint?: string; value: boolean; onChange(v: boolean): void }) {
  return (
    <label className="row">
      <span className="row-text">
        <span className="row-label">{label}</span>
        {hint && <span className="row-hint">{hint}</span>}
      </span>
      <button type="button" role="switch" aria-checked={value} className={`switch${value ? ' on' : ''}`} onClick={() => onChange(!value)}>
        <span />
      </button>
    </label>
  );
}

/** MIDI learn: press Learn, then move a knob or hit a pad on the controller. */
function ControlMap() {
  const map = useSyncExternalStore(subscribe, getMap);
  const learning = useSyncExternalStore(subscribe, getLearning);
  useEffect(() => () => setLearning(null), []);

  const row = (slot: Slot, name: string) => {
    const active = learning?.group === slot.group && learning.i === slot.i;
    const b = map[slot.group][slot.i];
    return (
      <li key={`${slot.group}${slot.i}`} className={active ? 'learning' : ''}>
        <span className="cm-name">{name}</span>
        <span className="cm-binding">
          {active ? (slot.group === 'knobs' ? 'Turn a knob…' : 'Hit a pad…') : describe(b)}
          {!active && b?.kind === 'note' && ` (${noteName(b.num)})`}
        </span>
        <button type="button" className="cm-learn" aria-pressed={active} onClick={() => setLearning(active ? null : slot)}>
          {active ? 'Cancel' : 'Learn'}
        </button>
        <button type="button" className="cm-clear" aria-label={`Clear ${name}`} disabled={!b} onClick={() => clearBinding(slot)}>
          ×
        </button>
      </li>
    );
  };

  return (
    <details className="control-map">
      <summary>Knob and pad controls</summary>
      <p className="note">Press Learn, then turn a knob or hit a pad on your controller. Pads can be notes, CCs or program changes.</p>
      <h4>Knobs</h4>
      <ul>{KNOBS.map((k, i) => row({ group: 'knobs', i }, `${i + 1} · ${k}`))}</ul>
      <h4>Pads</h4>
      <ul>{PADS.map((p, i) => row({ group: 'pads', i }, `${i + 1} · ${p}`))}</ul>
      <button type="button" className="text-btn" onClick={resetMap}>
        Reset to MPK mini defaults
      </button>
    </details>
  );
}

export function ParentPanel({ conductor, midi, onClose }: Props) {
  const [s, setS] = useState<Settings>(conductor.settings);
  const [micLevel, setMicLevel] = useState(0);
  const [fs, setFs] = useState(!!document.fullscreenElement);
  const panel = useRef<HTMLDivElement>(null);
  // The panel opens under a finger that's still down on the settings button. Letting
  // go can count as a click on whatever is there now, so wait for a fresh press.
  const pressed = useRef(false);

  useEffect(() => conductor.on('settings', setS), [conductor]);
  useEffect(() => conductor.on('miclevel', setMicLevel), [conductor]);
  useEffect(() => {
    const f = () => setFs(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', f);
    return () => document.removeEventListener('fullscreenchange', f);
  }, []);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (getLearning()) setLearning(null);
      else onClose();
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);

  const set = (p: Partial<Settings>) => conductor.update(p);

  return (
    <div
      className="scrim"
      onPointerDownCapture={() => (pressed.current = true)}
      onClickCapture={(e) => e.detail > 0 && !pressed.current && e.stopPropagation()}
      onPointerDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <aside className="panel" ref={panel} role="dialog" aria-label="Grown-ups">
        <header className="panel-head">
          <div>
            <h2>For grown-ups</h2>
            <p>Everything here is safe to leave as it is.</p>
          </div>
          <button className="close" onClick={onClose} aria-label="Close">
            ×
          </button>
        </header>

        <section>
          <h3>Sound</h3>
          <Slider label="Volume" value={s.volume} onChange={(v) => set({ volume: v })} />
          <Slider label="Background music" hint="Pads, bass and nature sounds" value={s.atmosphere} onChange={(v) => set({ atmosphere: v })} />
          <Slider label="Sparkle" hint="Brightness" value={s.brightness} onChange={(v) => conductor.knob(0, v)} />
          <Slider label="Space" hint="Reverb" value={s.space} onChange={(v) => conductor.knob(1, v)} />
          <Slider label="Echo" value={s.echo} onChange={(v) => conductor.knob(2, v)} />
          <button className="text-btn" onClick={() => conductor.resetKnobs()}>
            Put every knob back
          </button>
          <Toggle label="Band joins in" hint="A soft rhythm fades in while they play" value={s.groove} onChange={(v) => set({ groove: v })} />
          <Toggle label="Friends sing back" hint="After a little tune, the world answers" value={s.answer} onChange={(v) => set({ answer: v })} />
        </section>

        <section>
          <h3>Microphone</h3>
          <Toggle label="Sing along" hint="Singing or humming plays matching notes" value={s.singAlong} onChange={(v) => set({ singAlong: v })} />
          {(s.singAlong || conductor.mic.active) && (
            <div className="meter" aria-label="Microphone level">
              <span style={{ width: `${Math.round(micLevel * 100)}%` }} />
            </div>
          )}
          <p className="note">The microphone button next to the joystick records a word or a giggle, and the keys then play it back in tune. Nothing is uploaded or saved.</p>
          {conductor.mic.active && (
            <button className="text-btn" onClick={() => { conductor.update({ singAlong: false }); conductor.stopMic(); conductor.setUseVoice(false); }}>
              Turn microphone off
            </button>
          )}
        </section>

        <section>
          <h3>MIDI keyboard</h3>
          {!midi.supported && <p className="note">This browser doesn't support Web MIDI. Chrome or Edge on a computer will.</p>}
          {midi.supported && !midi.allowed && <p className="note">MIDI access wasn't allowed. Allow it in the browser's site settings, then reload.</p>}
          {midi.supported && midi.allowed && (
            <ul className="devices">
              {midi.devices.length === 0 && <li className="none">Nothing connected yet. Plug one in; it's picked up automatically.</li>}
              {midi.devices.map((d) => (
                <li key={d}>
                  <span className="dot" />
                  {d}
                </li>
              ))}
            </ul>
          )}
          <dl className="map">
            <dt>Keys</dt>
            <dd>Each key plays a different note of the scale. Hold one and its animal sings</dd>
            <dt>The picture</dt>
            <dd>Tap an animal, the sun, a cloud, a house. Tap an empty place for a new note</dd>
            <dt>Pads</dt>
            <dd>An animal visits</dd>
            <dt>Knobs 1–8</dt>
            <dd>Sparkle, space, echo, size, band, speed, sky, twins. Drag one, or tap it to step it</dd>
            <dt>Joystick</dt>
            <dd>Push any way to wiggle and whoosh</dd>
            <dt>Computer keys</dt>
            <dd>Letters play, numbers 1–8 call the animals</dd>
          </dl>
          {midi.supported && midi.allowed && <ControlMap />}
        </section>

        <section className="panel-foot">
          {document.fullscreenEnabled && (
            <button
              className="pill-btn"
              onClick={() => {
                if (document.fullscreenElement) void document.exitFullscreen();
                else void document.documentElement.requestFullscreen?.();
              }}
            >
              {fs ? 'Leave full screen' : 'Full screen'}
            </button>
          )}
          <span className="note">Dozes off after a minute of quiet. Any note wakes it.</span>
        </section>
      </aside>
    </div>
  );
}
