export type NoteSource = 'midi' | 'keys' | 'touch' | 'keyboard' | 'mic' | 'answer';

export interface NoteEvent {
  id: number;
  key: string;
  degree: number;
  midi: number;
  velocity: number; // 0..1
  colorIndex: number; // 0..4, the scale degree's colour
  color: string;
  x: number; // 0..1, low to high pitch
  pos?: { x: number; y: number }; // screen point, when the child tapped the scene
  source: NoteSource;
  raw?: number; // the MIDI key that played it, for lighting the on-screen keyboard
  scale?: number; // Size knob: bigger creatures for lower notes
  again?: boolean; // a creature already in the scene was tapped: play it, don't make another
}
