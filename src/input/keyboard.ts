// The computer keyboard is fair game too: toddlers love mashing laptops. Every
// letter row plays notes, the number row brings out the animal friends.

const ROWS = ['zxcvbnm,./', 'asdfghjkl;', 'qwertyuiop'];
const PADS = '12345678';

export interface KeyHandlers {
  noteOn(key: string, degree: number): void;
  noteOff(key: string): void;
  pad(index: number): void;
}

export function startKeyboard(h: KeyHandlers): () => void {
  const degreeFor = (k: string): number | null => {
    for (let r = 0; r < ROWS.length; r++) {
      const i = ROWS[r].indexOf(k);
      if (i >= 0) return r * 5 + i;
    }
    return null;
  };

  const down = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'SELECT' || target.isContentEditable)) return;
    const k = e.key.toLowerCase();
    const deg = degreeFor(k);
    if (deg !== null) {
      e.preventDefault();
      if (!e.repeat) h.noteOn(`kb:${k}`, deg);
      return;
    }
    const p = PADS.indexOf(k);
    if (p >= 0) {
      e.preventDefault();
      if (!e.repeat) h.pad(p);
      return;
    }
    if (k === ' ') {
      e.preventDefault();
      if (!e.repeat) h.pad(6);
    }
  };
  const up = (e: KeyboardEvent) => {
    const k = e.key.toLowerCase();
    if (degreeFor(k) !== null) h.noteOff(`kb:${k}`);
  };
  window.addEventListener('keydown', down);
  window.addEventListener('keyup', up);
  return () => {
    window.removeEventListener('keydown', down);
    window.removeEventListener('keyup', up);
  };
}
