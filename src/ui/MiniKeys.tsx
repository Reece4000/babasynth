import { useEffect, useRef, useState } from 'react';
import { KNOBS, type Conductor } from '../core/conductor';
import { NOTE_COLORS } from '../core/worlds';
import { KEY_BOTTOM, KEY_SPAN, keyToDegree, mod } from '../audio/music';
import { KnobIcon, PadIcon } from './Icons';

// A little MPK-mini-style controller: joystick, octave buttons, eight animal
// pads, eight knobs and 25 keys. Every key is its own note in the scale.

const PAD_COLORS = ['#FF8A8A', '#FFC960', '#F3A6C8', '#7CC8F2', '#8FDB7A', '#7FD6E0', '#FF9F7A', '#C9A2F5'];
const KNOB_COLORS = ['#FFD15C', '#A9C7FF', '#5FD3A0', '#FF8A8A', '#FF9F43', '#4CB8F5', '#9C8CFF', '#FF7AB6'];
const WHITE = [0, 2, 4, 5, 7, 9, 11];
const NOTES = Array.from({ length: KEY_SPAN + 1 }, (_, i) => KEY_BOTTOM + i);
const WHITES = NOTES.filter((n) => WHITE.includes(mod(n, 12)));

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

function Joystick({ conductor }: { conductor: Conductor | null }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ x: 0, y: 0, held: false });
  const move = (e: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    let x = ((e.clientX - r.left) / r.width) * 2 - 1;
    let y = ((e.clientY - r.top) / r.height) * 2 - 1;
    const m = Math.hypot(x, y);
    if (m > 1) {
      x /= m;
      y /= m;
    }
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

function Knob({ i, value, turned, onChange }: { i: number; value: number; turned: boolean; onChange(v: number): void }) {
  const start = useRef<{ y: number; x: number; v: number } | null>(null);
  const a0 = -135;
  const a = a0 + value * 270;
  const r = 19;
  const arc = (from: number, to: number) => {
    const p = (deg: number) => {
      const rad = ((deg - 90) * Math.PI) / 180;
      return `${24 + Math.cos(rad) * r} ${24 + Math.sin(rad) * r}`;
    };
    return `M ${p(from)} A ${r} ${r} 0 ${to - from > 180 ? 1 : 0} 1 ${p(to)}`;
  };
  return (
    <div className={`knob${turned ? ' turned' : ''}`} style={{ '--k': KNOB_COLORS[i] } as React.CSSProperties}>
      <svg
        viewBox="0 0 48 48"
        className="knob-dial"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          start.current = { y: e.clientY, x: e.clientX, v: value };
        }}
        onPointerMove={(e) => {
          if (!start.current) return;
          const d = (start.current.y - e.clientY + (e.clientX - start.current.x)) / 140;
          onChange(Math.min(1, Math.max(0, start.current.v + d)));
        }}
        onPointerUp={() => (start.current = null)}
        onPointerCancel={() => (start.current = null)}
        role="slider"
        aria-label={KNOBS[i]}
        aria-valuemin={0}
        aria-valuemax={1}
        aria-valuenow={Math.round(value * 100) / 100}
      >
        <path d={arc(a0, 135)} className="knob-track" />
        {value > 0.005 && <path d={arc(a0, a)} className="knob-value" />}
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

export function MiniKeys({ conductor }: { conductor: Conductor | null }) {
  const keysRef = useRef<HTMLDivElement>(null);
  const pointers = useRef(new Map<number, number>());
  const [octave, setOctave] = useState(0);
  const [lit, flashKey] = useFlash();
  const [held, setHeld] = useState<Set<number>>(() => new Set());
  const [padsLit, flashPad] = useFlash();
  const [turned, flashKnob] = useFlash();
  const [knobs, setKnobs] = useState<number[]>(() => conductor?.knobs.slice() ?? [0.72, 0.5, 0.5, 0.5, 0, 0.5, 0, 0]);

  useEffect(() => {
    if (!conductor) return;
    setKnobs(conductor.knobs.slice());
    const offs = [
      conductor.on('note', (e) => {
        if (e.source !== 'midi' || e.raw === undefined) return;
        let n = e.raw;
        while (n < KEY_BOTTOM) n += 12;
        while (n > KEY_BOTTOM + KEY_SPAN) n -= 12;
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
    ];
    return () => offs.forEach((o) => o());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conductor]);

  const noteAt = (e: React.PointerEvent): number | null => {
    const el = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null;
    const n = el?.closest<HTMLElement>('[data-note]')?.dataset.note;
    return n === undefined ? null : Number(n);
  };
  const velAt = (e: React.PointerEvent) => {
    const r = keysRef.current!.getBoundingClientRect();
    return 0.55 + Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) * 0.4;
  };
  const press = (id: number, n: number, e: React.PointerEvent) => {
    pointers.current.set(id, n);
    setHeld(new Set(pointers.current.values()));
    conductor?.midiOn(`mk${id}`, n, velAt(e), 'keys', octave * 5);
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
    const n = noteAt(e);
    if (n !== null) press(e.pointerId, n, e);
  };
  const move = (e: React.PointerEvent) => {
    if (!pointers.current.has(e.pointerId)) return;
    const n = noteAt(e);
    if (n === null || n === pointers.current.get(e.pointerId)) return;
    conductor?.noteOff(`mk${e.pointerId}`);
    press(e.pointerId, n, e);
  };
  const up = (e: React.PointerEvent) => lift(e.pointerId);

  const keyColor = (n: number) => NOTE_COLORS[mod(keyToDegree(n) + octave * 5, 5)];
  const whiteW = 100 / WHITES.length;

  return (
    <div className="mpk">
      <div className="deck">
        <div className="deck-left">
          <Joystick conductor={conductor} />
          <div className="octave" aria-label="Octave">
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
        </div>

        <div className="pads">
          {[4, 5, 6, 7, 0, 1, 2, 3].map((i) => (
            <button
              key={i}
              className={`pad${padsLit.has(i) ? ' hit' : ''}`}
              style={{ '--p': PAD_COLORS[i] } as React.CSSProperties}
              onPointerDown={(e) => {
                e.preventDefault();
                conductor?.pad(i);
                flashPad(i, 280);
              }}
              aria-label={`Animal pad ${i + 1}`}
            >
              <PadIcon i={i} />
            </button>
          ))}
        </div>

        <div className="knobs">
          {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
            <Knob key={i} i={i} value={knobs[i]} turned={turned.has(i)} onChange={(v) => conductor?.knob(i, v)} />
          ))}
        </div>
      </div>

      <div className="mkeys" ref={keysRef} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onLostPointerCapture={up}>
        {WHITES.map((n) => (
          <div key={n} data-note={n} className={`wkey${lit.has(n) || held.has(n) ? ' lit' : ''}`} style={{ '--c': keyColor(n) } as React.CSSProperties}>
            <span className="tab" />
          </div>
        ))}
        {NOTES.filter((n) => !WHITE.includes(mod(n, 12))).map((n) => {
          const left = WHITES.filter((w) => w < n).length * whiteW;
          return (
            <div
              key={n}
              data-note={n}
              className={`bkey${lit.has(n) || held.has(n) ? ' lit' : ''}`}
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
