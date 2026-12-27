import type { WorldId } from '../core/worlds';

const INK = '#3A2B48';

function Eyes({ x, y, gap, r = 1.6 }: { x: number; y: number; gap: number; r?: number }) {
  return (
    <g fill={INK}>
      <ellipse cx={x - gap} cy={y} rx={r} ry={r * 1.2} />
      <ellipse cx={x + gap} cy={y} rx={r} ry={r * 1.2} />
      <circle cx={x - gap - r * 0.3} cy={y - r * 0.45} r={r * 0.38} fill="#fff" />
      <circle cx={x + gap - r * 0.3} cy={y - r * 0.45} r={r * 0.38} fill="#fff" />
    </g>
  );
}

function Smile({ x, y, w = 3 }: { x: number; y: number; w?: number }) {
  return <path d={`M ${x - w} ${y} Q ${x} ${y + w * 0.9} ${x + w} ${y}`} stroke={INK} strokeWidth={1.4} fill="none" strokeLinecap="round" />;
}

export function WorldIcon({ id }: { id: WorldId | 'voice' }) {
  switch (id) {
    case 'garden':
      return (
        <svg viewBox="0 0 40 40" aria-hidden>
          <path d="M20 26 Q19 32 20 38" stroke="#4F9D52" strokeWidth={2.4} fill="none" strokeLinecap="round" />
          <path d="M20 33 Q14 30 12 33 Q15 36 20 34Z" fill="#62B865" />
          {[0, 1, 2, 3, 4].map((i) => {
            const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
            return <circle key={i} cx={20 + Math.cos(a) * 7.5} cy={17 + Math.sin(a) * 7.5} r={6} fill="#FF7A7A" />;
          })}
          <circle cx={20} cy={17} r={6.5} fill="#FFE6A3" />
          <Eyes x={20} y={16.4} gap={2.5} r={1.2} />
          <Smile x={20} y={19} w={1.8} />
        </svg>
      );
    case 'ocean':
      return (
        <svg viewBox="0 0 40 40" aria-hidden>
          <path d="M8 20 L2 13 Q4 20 2 27 Z" fill="#2A9DB0" />
          <path d="M16 11 Q21 6 26 11" fill="#2A9DB0" />
          <ellipse cx={20} cy={20} rx={14} ry={9.5} fill="#38BFD2" />
          <ellipse cx={21} cy={23.5} rx={10} ry={4.5} fill="#A4E7EF" opacity={0.8} />
          <ellipse cx={26} cy={18} rx={2} ry={2.4} fill={INK} />
          <circle cx={25.4} cy={17.1} r={0.8} fill="#fff" />
          <path d="M30 23 Q32 24.5 33.5 23" stroke={INK} strokeWidth={1.3} fill="none" strokeLinecap="round" />
          <circle cx={34} cy={9} r={2.2} fill="none" stroke="#7FD6E0" strokeWidth={1.2} />
          <circle cx={30} cy={5} r={1.4} fill="none" stroke="#7FD6E0" strokeWidth={1} />
        </svg>
      );
    case 'farm':
      return (
        <svg viewBox="0 0 40 40" aria-hidden>
          <circle cx={15} cy={8.5} r={3} fill="#FF5D5D" />
          <circle cx={19.5} cy={7} r={3.4} fill="#FF5D5D" />
          <circle cx={24} cy={8.5} r={3} fill="#FF5D5D" />
          <circle cx={20} cy={21} r={13} fill="#fff" stroke="rgba(70,40,80,0.18)" strokeWidth={1} />
          <path d="M17.5 23 L22.5 23 L20 27 Z" fill="#FFA53A" />
          <ellipse cx={20} cy={29.5} rx={1.8} ry={2.4} fill="#FF5D5D" />
          <Eyes x={20} y={18} gap={4.5} r={1.6} />
          <ellipse cx={12} cy={22} rx={2.3} ry={1.3} fill="rgba(255,110,140,0.4)" />
          <ellipse cx={28} cy={22} rx={2.3} ry={1.3} fill="rgba(255,110,140,0.4)" />
        </svg>
      );
    case 'jungle':
      return (
        <svg viewBox="0 0 40 40" aria-hidden>
          <ellipse cx={8.5} cy={17} rx={7} ry={9} fill="#8E9DBF" />
          <ellipse cx={31.5} cy={17} rx={7} ry={9} fill="#8E9DBF" />
          <ellipse cx={8.5} cy={17.5} rx={4.4} ry={6.2} fill="#F7C3CF" />
          <ellipse cx={31.5} cy={17.5} rx={4.4} ry={6.2} fill="#F7C3CF" />
          <circle cx={20} cy={17} r={10.5} fill="#B4C1DC" />
          <path d="M20 21 Q19.5 29 20.5 31.5 Q22 35.5 26.5 33.5" stroke="#A9B7D4" strokeWidth={5.4} fill="none" strokeLinecap="round" />
          <Eyes x={20} y={15.5} gap={4.6} r={1.6} />
          <ellipse cx={13} cy={19.8} rx={2} ry={1.2} fill="rgba(255,110,140,0.4)" />
          <ellipse cx={27} cy={19.8} rx={2} ry={1.2} fill="rgba(255,110,140,0.4)" />
        </svg>
      );
    case 'snow':
      return (
        <svg viewBox="0 0 40 40" aria-hidden>
          <circle cx={20} cy={32} r={9.5} fill="#E3EDFB" stroke="#C3D3EE" strokeWidth={1} />
          <circle cx={20} cy={18.5} r={9.5} fill="#F6FAFF" stroke="#C3D3EE" strokeWidth={1} />
          <path d="M11.5 25.5 Q20 30 28.5 25.5 L28.5 28.4 Q20 33 11.5 28.4Z" fill="#FF6B6B" />
          <rect x={11} y={9.4} width={18} height={2.8} rx={1.4} fill="#4A3B5C" />
          <rect x={14.2} y={2} width={11.6} height={9} rx={1.6} fill="#4A3B5C" />
          <rect x={14.2} y={6.8} width={11.6} height={2.4} fill="#5AA8E8" />
          <Eyes x={20} y={16.8} gap={3.6} r={1.4} />
          <path d="M20 18.4 L12.8 20.6 L20 21.2Z" fill="#FF9A3D" />
          <Smile x={21.6} y={22.4} w={2} />
        </svg>
      );
    case 'night':
      return (
        <svg viewBox="0 0 40 40" aria-hidden>
          <path d="M24 5 A15 15 0 1 0 35 27 A12 12 0 1 1 24 5 Z" fill="#FFE9A3" />
          <path d="M12 21 Q14.5 23.5 17 21" stroke={INK} strokeWidth={1.4} fill="none" strokeLinecap="round" />
          <path d="M14 27 Q16 29.5 19 28" stroke={INK} strokeWidth={1.4} fill="none" strokeLinecap="round" />
          <path d="M31 6 l1.2 2.6 2.8 .3 -2.1 1.9 .6 2.8 -2.5 -1.4 -2.5 1.4 .6 -2.8 -2.1 -1.9 2.8 -.3Z" fill="#B9A8FF" />
        </svg>
      );
    case 'toybox':
      return (
        <svg viewBox="0 0 40 40" aria-hidden>
          <rect x={6} y={21} width={14} height={14} rx={3} fill="#4CB8F5" />
          <rect x={20} y={21} width={14} height={14} rx={3} fill="#5FD3A0" />
          <rect x={13} y={7} width={14} height={14} rx={3} fill="#FFB547" />
          <rect x={15.5} y={9.5} width={9} height={9} rx={2} fill="#FFD48A" />
          <Eyes x={20} y={13.3} gap={2.2} r={1} />
          <Smile x={20} y={15.8} w={1.5} />
        </svg>
      );
    case 'voice':
      return (
        <svg viewBox="0 0 40 40" aria-hidden>
          <rect x={14} y={5} width={12} height={20} rx={6} fill="#FF7A9C" />
          <rect x={16.5} y={8} width={3} height={8} rx={1.5} fill="#FFC2D2" />
          <path d="M10 19 Q10 30 20 30 Q30 30 30 19" stroke="#8E7BA6" strokeWidth={2.4} fill="none" strokeLinecap="round" />
          <path d="M20 30 L20 35 M14 35 L26 35" stroke="#8E7BA6" strokeWidth={2.4} strokeLinecap="round" />
        </svg>
      );
  }
}

export function KeyFace({ open }: { open: boolean }) {
  return (
    <svg viewBox="0 0 30 20" className="key-face" aria-hidden>
      <ellipse cx={9} cy={7} rx={2.1} ry={2.6} fill={INK} />
      <ellipse cx={21} cy={7} rx={2.1} ry={2.6} fill={INK} />
      <circle cx={8.3} cy={6} r={0.8} fill="#fff" />
      <circle cx={20.3} cy={6} r={0.8} fill="#fff" />
      <ellipse cx={4.5} cy={11} rx={2.6} ry={1.4} fill="rgba(255,110,140,0.4)" />
      <ellipse cx={25.5} cy={11} rx={2.6} ry={1.4} fill="rgba(255,110,140,0.4)" />
      {open ? <ellipse cx={15} cy={13} rx={2.6} ry={3} fill={INK} /> : <path d="M12 11.5 Q15 14.5 18 11.5" stroke={INK} strokeWidth={1.5} fill="none" strokeLinecap="round" />}
    </svg>
  );
}

/** The three things a phone's deck can show. */
export function DeckIcon({ id }: { id: 'pads' | 'knobs' | 'stick' }) {
  if (id === 'pads') return <PadIcon i={4} />;
  if (id === 'knobs')
    return (
      <svg viewBox="0 0 32 32" aria-hidden>
        <path d="M8.2 23.8 A11 11 0 1 1 23.8 23.8" stroke="#FFD15C" strokeWidth={3.6} fill="none" strokeLinecap="round" />
        <circle cx={16} cy={16} r={6.6} fill="#fff" />
        <path d="M16 16 L19.4 11.4" stroke={INK} strokeWidth={2.4} strokeLinecap="round" />
      </svg>
    );
  return (
    <svg viewBox="0 0 32 32" aria-hidden>
      <ellipse cx={16} cy={25} rx={11} ry={4.4} fill="rgba(255,255,255,0.35)" />
      <path d="M16 24 L16 13" stroke="#fff" strokeWidth={3.4} strokeLinecap="round" />
      <circle cx={16} cy={9.6} r={6.2} fill="#FF8A8A" />
      <circle cx={14} cy={7.6} r={1.7} fill="rgba(255,255,255,0.75)" />
    </svg>
  );
}

export function GearIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden>
      <path
        fill="currentColor"
        d="M19.4 13a7.5 7.5 0 0 0 0-2l2-1.6-2-3.4-2.4 1a7 7 0 0 0-1.7-1l-.4-2.6h-4l-.4 2.6a7 7 0 0 0-1.7 1l-2.4-1-2 3.4L4.6 11a7.5 7.5 0 0 0 0 2l-2 1.6 2 3.4 2.4-1a7 7 0 0 0 1.7 1l.4 2.6h4l.4-2.6a7 7 0 0 0 1.7-1l2.4 1 2-3.4zM12 15.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7z"
      />
    </svg>
  );
}

export function EarIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden>
      <path d="M8 9a4 4 0 1 1 8 0c0 3-3 3.5-3 6.5a2.5 2.5 0 0 1-5 0" stroke="currentColor" strokeWidth={2} fill="none" strokeLinecap="round" />
      <path d="M11 9.5a1.2 1.2 0 1 1 2.4 0" stroke="currentColor" strokeWidth={2} fill="none" strokeLinecap="round" />
    </svg>
  );
}

/** Little animal faces for the eight pads. */
export function PadIcon({ i }: { i: number }) {
  const eyes = (x: number, y: number, g: number, r = 1.5) => <Eyes x={x} y={y} gap={g} r={r} />;
  switch (i) {
    case 0:
      return <WorldIcon id="farm" />;
    case 1:
      return (
        <svg viewBox="0 0 40 40" aria-hidden>
          <circle cx={20} cy={19} r={12} fill="#FFD43B" />
          <ellipse cx={20} cy={26} rx={8} ry={3.6} fill="#FF9F2E" />
          <ellipse cx={20} cy={24.4} rx={7} ry={2.6} fill="#FFB347" />
          {eyes(20, 16, 4.5)}
          <path d="M18 7 Q20 3 23 6" stroke="#FFC531" strokeWidth={2} fill="none" strokeLinecap="round" />
        </svg>
      );
    case 2:
      return (
        <svg viewBox="0 0 40 40" aria-hidden>
          <ellipse cx={7} cy={14} rx={5} ry={2.6} fill="#fff" />
          <ellipse cx={33} cy={14} rx={5} ry={2.6} fill="#fff" />
          <rect x={9} y={6} width={22} height={28} rx={10} fill="#fff" />
          <ellipse cx={14} cy={11} rx={5} ry={4} fill="#4A3B44" />
          {eyes(20, 17, 4.5)}
          <ellipse cx={20} cy={27} rx={9} ry={6} fill="#FFC2CF" />
          <circle cx={17} cy={26} r={1.3} fill="#E58BA0" />
          <circle cx={23} cy={26} r={1.3} fill="#E58BA0" />
        </svg>
      );
    case 3:
      return (
        <svg viewBox="0 0 40 40" aria-hidden>
          <path d="M8 20 L2 15 L3 24Z" fill="#4A90C8" />
          <ellipse cx={19} cy={21} rx={13} ry={10} fill="#6CB8F0" />
          <ellipse cx={22} cy={25} rx={7} ry={4.5} fill="#FFF2E2" />
          <path d="M31 18 L37 20 L31 22Z" fill="#FFA53A" />
          <ellipse cx={26} cy={17} rx={1.8} ry={2.2} fill={INK} />
          <circle cx={25.5} cy={16.2} r={0.7} fill="#fff" />
          <ellipse cx={14} cy={19} rx={7} ry={4} fill="#4FA0DA" transform="rotate(-20 14 19)" />
        </svg>
      );
    case 4:
      return (
        <svg viewBox="0 0 40 40" aria-hidden>
          <circle cx={12} cy={13} r={6} fill="#93E86C" />
          <circle cx={28} cy={13} r={6} fill="#93E86C" />
          <ellipse cx={20} cy={23} rx={15} ry={11} fill="#7ED957" />
          <ellipse cx={20} cy={28} rx={8} ry={4} fill="#D8F7C2" />
          {eyes(20, 13, 8, 1.9)}
          <Smile x={20} y={22} w={5} />
        </svg>
      );
    case 5:
      return (
        <svg viewBox="0 0 40 40" aria-hidden>
          {[
            [14, 24, 8],
            [27, 14, 6],
            [28, 29, 4.5],
            [11, 9, 3.5],
          ].map(([x, y, r], k) => (
            <g key={k}>
              <circle cx={x} cy={y} r={r} fill="rgba(140,215,240,0.35)" stroke="#7FD6E0" strokeWidth={1.4} />
              <circle cx={x - r * 0.35} cy={y - r * 0.35} r={r * 0.25} fill="#fff" />
            </g>
          ))}
        </svg>
      );
    case 6:
      return (
        <svg viewBox="0 0 40 40" aria-hidden>
          <path d="M14 38 L26 35 L14 32 L26 29 L14 26 L26 23" stroke="#B9B4C8" strokeWidth={2.4} fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx={20} cy={13} r={10} fill="#FF7A7A" />
          {eyes(20, 12, 3.6, 1.4)}
          <ellipse cx={20} cy={16.6} rx={2} ry={2.3} fill={INK} />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 40 40" aria-hidden>
          <path d="M9 9 L12 3 L16 8Z M31 9 L28 3 L24 8Z" fill="#9A6646" />
          <ellipse cx={20} cy={21} rx={13} ry={15} fill="#B07A55" />
          <ellipse cx={20} cy={27} rx={8} ry={8} fill="#EED3AE" />
          <circle cx={14.5} cy={15} r={5} fill="#FFF6E5" />
          <circle cx={25.5} cy={15} r={5} fill="#FFF6E5" />
          {eyes(20, 15, 5.5, 2)}
          <path d="M18.5 19 L21.5 19 L20 22Z" fill="#FFA53A" />
        </svg>
      );
  }
}

/** Icons for the eight knobs: sparkle, space, echo, size, band, speed, sky, twins. */
export function KnobIcon({ i }: { i: number }) {
  const s = { stroke: 'currentColor', strokeWidth: 1.8, fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  switch (i) {
    case 0:
      return (
        <svg viewBox="0 0 24 24" aria-hidden>
          <path d="M12 3 Q12.6 10.8 20 12 Q12.6 13.2 12 21 Q11.4 13.2 4 12 Q11.4 10.8 12 3Z" fill="currentColor" />
          <path d="M19 3.5 Q19.2 5.6 21 6 Q19.2 6.4 19 8.5 Q18.8 6.4 17 6 Q18.8 5.6 19 3.5Z" fill="currentColor" />
        </svg>
      );
    case 1:
      return (
        <svg viewBox="0 0 24 24" aria-hidden>
          <circle cx={8} cy={13} r={4.5} fill="currentColor" opacity={0.45} />
          <circle cx={15.5} cy={9} r={5.5} fill="currentColor" opacity={0.7} />
          <circle cx={16} cy={17.5} r={2.5} fill="currentColor" opacity={0.35} />
        </svg>
      );
    case 2:
      return (
        <svg viewBox="0 0 24 24" aria-hidden>
          <circle cx={6} cy={12} r={2.2} fill="currentColor" />
          <path d="M10 8 Q12.5 12 10 16" {...s} />
          <path d="M14 5.5 Q18 12 14 18.5" {...s} opacity={0.7} />
          <path d="M18 3.5 Q23 12 18 20.5" {...s} opacity={0.4} />
        </svg>
      );
    case 3:
      return (
        <svg viewBox="0 0 24 24" aria-hidden>
          <circle cx={8} cy={14} r={6} fill="currentColor" />
          <circle cx={18.5} cy={8} r={3} fill="currentColor" opacity={0.6} />
        </svg>
      );
    case 4:
      return (
        <svg viewBox="0 0 24 24" aria-hidden>
          <ellipse cx={12} cy={9} rx={8} ry={3} {...s} />
          <path d="M4 9 V16 Q12 21 20 16 V9" {...s} />
          <path d="M3 3 L9 8 M21 3 L15 8" {...s} />
        </svg>
      );
    case 5:
      return (
        <svg viewBox="0 0 24 24" aria-hidden>
          <path d="M3 8 H11 M2 12 H9 M4 16 H11" {...s} opacity={0.6} />
          <circle cx={16} cy={12} r={5} fill="currentColor" />
        </svg>
      );
    case 6:
      return (
        <svg viewBox="0 0 24 24" aria-hidden>
          <circle cx={9} cy={13} r={5} fill="currentColor" opacity={0.55} />
          <path d="M16 4 A7 7 0 1 0 22 14 A5.5 5.5 0 1 1 16 4Z" fill="currentColor" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 24 24" aria-hidden>
          <ellipse cx={7} cy={17} rx={3} ry={2.3} fill="currentColor" />
          <ellipse cx={16} cy={15} rx={3} ry={2.3} fill="currentColor" />
          <path d="M9.8 16.6 V5 L18.8 3 V14.6" {...s} />
        </svg>
      );
  }
}
