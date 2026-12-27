import { useEffect, useState } from 'react';
import { KNOBS, type Conductor } from '../core/conductor';
import { KnobIcon } from './Icons';
import { KNOB_COLORS, arc } from './dial';

/** While a knob turns, a big copy of it over the scene, clear of the finger that's turning it. */
export function KnobRing({ conductor }: { conductor: Conductor }) {
  const [now, setNow] = useState<{ i: number; v: number } | null>(null);
  useEffect(() => {
    let timer = 0;
    const off = conductor.on('knob', (k) => {
      setNow(k);
      clearTimeout(timer);
      timer = window.setTimeout(() => setNow(null), 900);
    });
    return () => {
      off();
      clearTimeout(timer);
    };
  }, [conductor]);
  if (!now) return null;
  return (
    <div className="knob-ring" style={{ '--k': KNOB_COLORS[now.i] } as React.CSSProperties} aria-hidden>
      <svg viewBox="0 0 48 48">
        <path d={arc(-135, 135)} className="ring-track" />
        {now.v > 0.005 && <path d={arc(-135, -135 + now.v * 270)} className="ring-value" />}
      </svg>
      <KnobIcon i={now.i} />
      <span>{KNOBS[now.i]}</span>
    </div>
  );
}
