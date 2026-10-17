import { WORLDS, WORLD_ORDER, type WorldId } from '../core/worlds';
import { WorldIcon } from './Icons';

interface Props {
  world: WorldId;
  voiceOn: boolean;
  recording: boolean;
  onWorld(id: WorldId, origin: { x: number; y: number }): void;
  onVoice(): void;
}

export function WorldTray({ world, voiceOn, recording, onWorld, onVoice }: Props) {
  const origin = (e: React.PointerEvent | React.MouseEvent) => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  };
  return (
    <nav className="tray" aria-label="Worlds">
      {WORLD_ORDER.map((id) => (
        <button
          key={id}
          className={`bubble${world === id && !voiceOn ? ' on' : ''}`}
          style={{ '--accent': WORLDS[id].theme.accent } as React.CSSProperties}
          onPointerDown={(e) => {
            e.preventDefault();
            onWorld(id, origin(e));
          }}
          aria-label={WORLDS[id].name}
          aria-pressed={world === id && !voiceOn}
        >
          <WorldIcon id={id} />
          <span className="bubble-label">{WORLDS[id].name}</span>
        </button>
      ))}
      <span className="tray-sep" />
      <button
        className={`bubble voice${voiceOn ? ' on' : ''}${recording ? ' rec' : ''}`}
        style={{ '--accent': '#FF7A9C' } as React.CSSProperties}
        onPointerDown={(e) => {
          e.preventDefault();
          onVoice();
        }}
        aria-label="My voice"
        aria-pressed={voiceOn}
      >
        <WorldIcon id="voice" />
        <span className="bubble-label">My voice</span>
      </button>
    </nav>
  );
}
