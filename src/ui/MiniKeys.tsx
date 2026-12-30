import { useEffect, useRef, useState } from 'react';
import { KNOBS, type Conductor } from '../core/conductor';
import { NOTE_COLORS } from '../core/worlds';
import { KEY_BOTTOM, keyToDegree, mod } from '../audio/music';
import { DeckIcon, KeyFace, KnobIcon, PadIcon, WorldIcon } from './Icons';
import { KNOB_COLORS, arc } from './dial';
import type { Mode } from './layout';

// A little MPK-mini-style controller: joystick, octave buttons, eight animal
// pads, eight knobs and a keyboard. Every key is its own note in the scale.
// Phones show one part of the deck at a time so the keys can stay big.

const PAD_COLORS = ['#FF8A8A', '#FFC960', '#F3A6C8', '#7CC8F2', '#8FDB7A', '#7FD6E0', '#FF9F7A', '#C9A2F5'];
const PADS = ['Hen', 'Duck', 'Cow', 'Bird', 'Frog', 'Bubbles', 'Boing', 'Owl'];
const WHITE = [0, 2, 4, 5, 7, 9, 11];
const isWhite = (n: number) => WHITE.includes(mod(n, 12));

/** One octave starts five notes up, so its middle is the middle of the full board. */
const board = (span: number, shift: number) => {
  const notes = Array.from({ length: span + 1 }, (_, i) => KEY_BOTTOM + i);
  return { span, shift, notes, whites: notes.filter(isWhite), blacks: notes.filter((n) => !isWhite(n)) };
};
const SMALL = board(12, 5);
const FULL = board(24, 0);

const useFlash = () => {
  const [on, setOn] = useState<Set<number>>(() => new Set());
  const timers = useRef(new Map<number, number>());
  const flash = (id: number, ms = 240) => {
    setOn((s) => new Set(s).add(id));
    clearTimeout(timers.current.get(id));
    timers.current.set(
      id,
      window.setTimeout(() => {
        setOn((s) => {
          const n = new Set(s);
          n.delete(id);
          return n;
        });
      }, ms),
    );
  };
  return [on, flash] as const;
};

/** Keep the stick inside its round well. */
const inWell = (x: number, y: number) => {
  const m = Math.max(1, Math.hypot(x, y));
  return { x: x / m, y: y / m };
};

function Joystick({ conductor }: { conductor: Conductor | null }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ x: 0, y: 0, held: false });
  // Follow a real joystick, unless a finger has hold of this one.
  useEffect(() => conductor?.on('stick', ({ x, y }) => setPos((p) => (p.held ? p : { ...inWell(x, y), held: false }))), [conductor]);
  const move = (e: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    const { x, y } = inWell(((e.clientX - r.left) / r.width) * 2 - 1, ((e.clientY - r.top) / r.height) * 2 - 1);
    setPos({ x, y, held: true });
    conductor?.joystick(x, y);
  };
  const release = () => {
    setPos({ x: 0, y: 0, held: false });
    conductor?.joystick(0, 0);
  };
  return (
    <div
      className={`stick${pos.held ? ' held' : ''}`}
      ref={ref}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        move(e);
      }}
      onPointerMove={(e) => pos.held && move(e)}
      onPointerUp={release}
      onPointerCancel={release}
      aria-label="Joystick: push any way to wiggle and whoosh"
    >
      <span className="stick-ball" style={{ transform: `translate(${pos.x * 32}%, ${pos.y * 32}%)` }} />
    </div>
  );
}

/** The whole cell is the handle: drag it any way, or tap to step it round. */
function Knob({ i, value, turned, onChange }: { i: number; value: number; turned: boolean; onChange(v: number): void }) {
  const drag = useRef<{ x: number; y: number; v: number; moved: boolean } | null>(null);
  const a = -135 + value * 270;
  const step = () => onChange([0.25, 0.5, 0.75, 1].find((n) => n > value + 0.02) ?? 0);
  return (
    <div
      className={`knob${turned ? ' turned' : ''}`}
      style={{ '--k': KNOB_COLORS[i] } as React.CSSProperties}
      onPointerDown={(e) => {
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = { x: e.clientX, y: e.clientY, v: value, moved: false };
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d) return;
        const by = d.y - e.clientY + (e.clientX - d.x);
        if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 6) return;
        d.moved = true;
        onChange(Math.min(1, Math.max(0, d.v + by / 130)));
      }}
      onPointerUp={() => {
        if (drag.current && !drag.current.moved) step();
        drag.current = null;
      }}
      onPointerCancel={() => (drag.current = null)}
      onKeyDown={(e) => {
        const by = { ArrowUp: 0.05, ArrowRight: 0.05, ArrowDown: -0.05, ArrowLeft: -0.05 }[e.key];
        if (!by) return;
        e.preventDefault();
        onChange(Math.min(1, Math.max(0, value + by)));
      }}
      role="slider"
      tabIndex={0}
      aria-label={KNOBS[i]}
      aria-valuemin={0}
      aria-valuemax={1}
      aria-valuenow={Math.round(value * 100) / 100}
    >
      <svg viewBox="0 0 48 48" className="knob-dial" aria-hidden>
        <path d={arc(-135, 135)} className="knob-track" />
        {value > 0.005 && <path d={arc(-135, a)} className="knob-value" />}
        <circle cx={24} cy={24} r={13.5} className="knob-cap" />
        <line x1={24} y1={24} x2={24 + Math.sin((a * Math.PI) / 180) * 10} y2={24 - Math.cos((a * Math.PI) / 180) * 10} className="knob-tick" />
      </svg>
      <span className="knob-label">
        <KnobIcon i={i} />
        {KNOBS[i]}
      </span>
    </div>
  );
}

type Tab = 'pads' | 'knobs' | 'stick';
const TABS: { id: Tab; label: string }[] = [
  { id: 'pads', label: 'Animal pads' },
  { id: 'knobs', label: 'Sound knobs' },
  { id: 'stick', label: 'Joystick, octaves and my voice' },
];

interface Props {
  conductor: Conductor | null;
  mode: Mode;
  voiceOn: boolean;
  recording: boolean;
  onVoice(): void;
}

export function MiniKeys({ conductor, mode, voiceOn, recording, onVoice }: Props) {
  const keysRef = useRef<HTMLDivElement>(null);
  const pointers = useRef(new Map<number, number>());
  const [octave, setOctave] = useState(0);
  const [lit, flashKey] = useFlash();
  const [held, setHeld] = useState<Set<number>>(() => new Set());
  const [padsLit, flashPad] = useFlash();
  const [turned, flashKnob] = useFlash();
  const [knobs, setKnobs] = useState<number[]>(() => conductor?.knobs.slice() ?? [0.72, 0.5, 0.5, 0.5, 0, 0.5, 0, 0]);
  const [tab, setTab] = useState<Tab | null>('pads');
  const tabbed = mode === 'phone' || mode === 'short';
  const keys = tabbed ? SMALL : FULL;
  const { span } = keys;

  useEffect(() => {
    if (!conductor) return;
    setKnobs(conductor.knobs.slice());
    const offs = [
      conductor.on('note', (e) => {
        if (e.source !== 'midi' || e.raw === undefined) return;
        let n = e.raw;
        while (n < KEY_BOTTOM) n += 12;
        while (n > KEY_BOTTOM + span) n -= 12;
        flashKey(n, 300);
      }),
      conductor.on('knob', ({ i, v }) => {
        setKnobs((k) => {
          const n = [...k];
          n[i] = v;
          return n;
        });
        flashKnob(i, 500);
      }),
      conductor.on('pad', (i) => flashPad(i, 280)),
    ];
    return () => offs.forEach((o) => o());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conductor, span]);

  const keyAt = (e: React.PointerEvent) => (document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null)?.closest<HTMLElement>('[data-note]') ?? null;
  const press = (id: number, el: HTMLElement, e: React.PointerEvent) => {
    const n = Number(el.dataset.note);
    pointers.current.set(id, n);
    setHeld(new Set(pointers.current.values()));
    const r = keysRef.current!.getBoundingClientRect();
    const k = el.getBoundingClientRect();
    const vel = 0.55 + Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) * 0.4;
    // The scene keeps an 8% margin each side; undo it, so the note appears straight above its key.
    let at = ((k.left + k.width / 2) / window.innerWidth - 0.08) / 0.84;
    // Beside the deck the keys only cover half the picture, so spread the notes out over it.
    if (mode === 'short') at += ((k.left + k.width / 2 - r.left) / r.width - at) * 0.65;
    conductor?.midiOn(`mk${id}`, n, vel, 'keys', keys.shift + octave * 5, at);
  };
  const lift = (id: number) => {
    if (!pointers.current.has(id)) return;
    pointers.current.delete(id);
    setHeld(new Set(pointers.current.values()));
    conductor?.noteOff(`mk${id}`);
  };

  const down = (e: React.PointerEvent) => {
    if (!conductor) return;
    e.preventDefault();
    keysRef.current!.setPointerCapture(e.pointerId);
    const el = keyAt(e);
    if (el) press(e.pointerId, el, e);
  };
  const move = (e: React.PointerEvent) => {
    if (!pointers.current.has(e.pointerId)) return;
    const el = keyAt(e);
    if (!el || Number(el.dataset.note) === pointers.current.get(e.pointerId)) return;
    conductor?.noteOff(`mk${e.pointerId}`);
    press(e.pointerId, el, e);
  };
  const up = (e: React.PointerEvent) => lift(e.pointerId);

  const keyColor = (n: number) => NOTE_COLORS[mod(keyToDegree(n) + keys.shift + octave * 5, 5)];
  const down1 = (n: number) => lit.has(n) || held.has(n);
  const whiteW = 100 / keys.whites.length;
  const show = (t: Tab) => !tabbed || tab === t;

  return (
    <div className={`mpk${tabbed && !tab ? ' folded' : ''}`}>
      <div className="deck">
        {tabbed && (
          <div className="rail">
            {TABS.map((t) => (
              <button key={t.id} className={tab === t.id ? 'on' : ''} onClick={() => setTab(tab === t.id ? null : t.id)} aria-label={t.label} aria-pressed={tab === t.id}>
                <DeckIcon id={t.id} />
              </button>
            ))}
          </div>
        )}

        {show('stick') && (
          <div className="hand">
            <Joystick conductor={conductor} />
            <div className="octave">
              <button onPointerDown={(e) => (e.preventDefault(), setOctave((o) => Math.max(-2, o - 1)))} aria-label="Octave down">
                −
              </button>
              <span className="oct-dots">
                {[-2, -1, 0, 1, 2].map((o) => (
                  <i key={o} className={o === octave ? 'on' : ''} />
                ))}
              </span>
              <button onPointerDown={(e) => (e.preventDefault(), setOctave((o) => Math.min(2, o + 1)))} aria-label="Octave up">
                +
              </button>
            </div>
            <button className={`mic${voiceOn ? ' on' : ''}${recording ? ' rec' : ''}`} onClick={onVoice} aria-label="My voice" aria-pressed={voiceOn}>
              <WorldIcon id="voice" />
            </button>
          </div>
        )}

        {show('pads') && (
          <div className="pads">
            {[4, 5, 6, 7, 0, 1, 2, 3].map((i) => (
              <button
                key={i}
                className={`pad${padsLit.has(i) ? ' hit' : ''}`}
                style={{ '--p': PAD_COLORS[i] } as React.CSSProperties}
                onPointerDown={(e) => {
                  e.preventDefault();
                  conductor?.pad(i);
                }}
                aria-label={PADS[i]}
              >
                <PadIcon i={i} />
              </button>
            ))}
          </div>
        )}

        {show('knobs') && (
          <div className="knobs">
            {KNOBS.map((name, i) => (
              <Knob key={name} i={i} value={knobs[i]} turned={turned.has(i)} onChange={(v) => conductor?.knob(i, v)} />
            ))}
          </div>
        )}
      </div>

      <div className="mkeys" ref={keysRef} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onLostPointerCapture={up}>
        {keys.whites.map((n) => (
          <div key={n} data-note={n} className={`wkey${down1(n) ? ' lit' : ''}`} style={{ '--c': keyColor(n) } as React.CSSProperties}>
            <span className="tab">
              <KeyFace open={down1(n)} />
            </span>
          </div>
        ))}
        {keys.blacks.map((n) => {
          const left = keys.whites.filter((w) => w < n).length * whiteW;
          return (
            <div
              key={n}
              data-note={n}
              className={`bkey${down1(n) ? ' lit' : ''}`}
              style={{ '--c': keyColor(n), left: `calc(${left}% - ${whiteW * 0.31}%)`, width: `${whiteW * 0.62}%` } as React.CSSProperties}
            >
              <span className="tab" />
            </div>
          );
        })}
      </div>
    </div>
  );
}
