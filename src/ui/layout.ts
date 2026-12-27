import { useSyncExternalStore } from 'react';

/**
 * How the controller is arranged:
 *  phone  one part of the deck at a time, above eight big keys
 *  short  the same, but beside the keys, for a phone on its side
 *  tall   two rows of deck above fifteen keys, for a tablet held upright
 *  wide   everything in one row
 */
export type Mode = 'phone' | 'short' | 'tall' | 'wide';

function pick(): Mode {
  const { innerWidth: w, innerHeight: h } = window;
  if (h < 540 && w > h) return 'short';
  if (w < 640) return 'phone';
  if (w < 900 || h > w) return 'tall';
  return 'wide';
}

const subscribe = (fn: () => void) => {
  window.addEventListener('resize', fn);
  return () => window.removeEventListener('resize', fn);
};

export const useMode = () => useSyncExternalStore(subscribe, pick);
