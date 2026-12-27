export const KNOB_COLORS = ['#FFD15C', '#A9C7FF', '#5FD3A0', '#FF8A8A', '#FF9F43', '#4CB8F5', '#9C8CFF', '#FF7AB6'];

/** An arc of a knob's ring in a 48-unit box. Angles are in degrees, clockwise from the top. */
export function arc(from: number, to: number, r = 19) {
  const p = (deg: number) => {
    const rad = ((deg - 90) * Math.PI) / 180;
    return `${24 + Math.cos(rad) * r} ${24 + Math.sin(rad) * r}`;
  };
  return `M ${p(from)} A ${r} ${r} 0 ${to - from > 180 ? 1 : 0} 1 ${p(to)}`;
}
