// WebMIDI: listens to every connected input, hot-plug included. Knobs and pads
// follow the learnable map in midimap.ts (Akai MPK mini defaults); anything else
// on channel 10 still calls the animals, CC 3-8 still turn knobs (older MPK
// minis) and the joystick is pitch bend / mod wheel. Any keyboard works.

import { find, getLearning, offerToLearn } from './midimap';

export interface MidiHandlers {
  noteOn(key: string, note: number, velocity: number): void;
  noteOff(key: string): void;
  pad(index: number, velocity: number): void;
  knob(index: number, value: number): void;
  bend(amount: number): void; // -1..1
  modWheel(dir: 'up' | 'down', amount: number): void; // 0..1
  status(s: MidiStatus): void;
}

export interface MidiStatus {
  supported: boolean;
  allowed: boolean;
  devices: string[];
}

export async function startMidi(h: MidiHandlers): Promise<() => void> {
  if (!('requestMIDIAccess' in navigator)) {
    h.status({ supported: false, allowed: false, devices: [] });
    return () => {};
  }
  let access: MIDIAccess;
  try {
    access = await navigator.requestMIDIAccess();
  } catch {
    h.status({ supported: true, allowed: false, devices: [] });
    return () => {};
  }

  const lastCc = new Map<string, number>();
  const onMessage = (ev: MIDIMessageEvent) => {
    const data = ev.data;
    if (!data || data.length < 1) return;
    const [st, d1 = 0, d2 = 0] = data;
    const type = st & 0xf0;
    const ch = st & 0x0f;
    const src = (ev.currentTarget as MIDIInput | null)?.id ?? 'midi';
    const key = `${src}:${ch}:${d1}`;
    if (type === 0x90 && d2 > 0) {
      if (offerToLearn('note', d1, ch)) return;
      const pad = find('pads', 'note', d1, ch);
      if (pad >= 0) h.pad(pad, d2 / 127);
      else if (ch === 9) h.pad((d1 - 36 + 64) % 8, d2 / 127);
      else h.noteOn(key, d1, d2 / 127);
    } else if (type === 0x80 || (type === 0x90 && d2 === 0)) {
      if (ch !== 9 && find('pads', 'note', d1, ch) < 0) h.noteOff(key);
    } else if (type === 0xb0) {
      const prev = lastCc.get(key) ?? 0;
      lastCc.set(key, d2);
      if (d1 === 123 || d1 === 120) return h.noteOff('*');
      // A pad is learned from its press, a knob from any movement.
      if ((d2 > 0 || getLearning()?.group === 'knobs') && offerToLearn('cc', d1, ch)) return;
      const knob = find('knobs', 'cc', d1, ch);
      const pad = find('pads', 'cc', d1, ch);
      if (knob >= 0) h.knob(knob, d2 / 127);
      else if (pad >= 0) {
        if (d2 > 0 && prev === 0) h.pad(pad, d2 / 127);
      } else if (d1 === 1 || d1 === 2) h.modWheel(d1 === 1 ? 'up' : 'down', d2 / 127); // MPK joystick: CC1 up, CC2 down
      else if (d1 >= 3 && d1 <= 8) h.knob(d1 - 1, d2 / 127); // older MPK minis put knobs on CC1-8
    } else if (type === 0xc0) {
      if (offerToLearn('pc', d1, ch)) return;
      const pad = find('pads', 'pc', d1, ch);
      if (pad >= 0) h.pad(pad, 0.8);
    } else if (type === 0xe0) {
      const v = ((d2 << 7) | d1) - 8192;
      h.bend(v / 8192);
    }
  };

  const refresh = () => {
    const devices: string[] = [];
    access.inputs.forEach((input) => {
      input.onmidimessage = onMessage;
      devices.push(input.name ?? 'MIDI keyboard');
    });
    h.status({ supported: true, allowed: true, devices });
  };
  access.onstatechange = refresh;
  refresh();

  return () => {
    access.onstatechange = null;
    access.inputs.forEach((i) => (i.onmidimessage = null));
  };
}
