export interface Settings {
  volume: number;
  atmosphere: number;
  groove: boolean;
  answer: boolean;
  singAlong: boolean;
  space: number;
  echo: number;
  brightness: number;
}

export const DEFAULTS: Settings = {
  volume: 0.7,
  atmosphere: 0.8,
  groove: true,
  answer: true,
  singAlong: false,
  space: 0.5,
  echo: 0.5,
  brightness: 0.72,
};

const KEY = 'babasynth.settings.v1';

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...DEFAULTS, ...JSON.parse(raw), singAlong: false };
  } catch {
    /* private mode etc. */
  }
  return { ...DEFAULTS };
}

export function saveSettings(s: Settings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* ignore */
  }
}
