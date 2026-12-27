import { WORLDS, WORLD_ORDER, type WorldId } from '../core/worlds';
import { WorldIcon } from './Icons';

interface Props {
  /** The world that's showing, if one should look chosen. */
  world: WorldId | null;
  onWorld(id: WorldId, origin: { x: number; y: number }): void;
}

export function WorldTray({ world, onWorld }: Props) {
  return (
    <nav className="tray" aria-label="Worlds">
      {WORLD_ORDER.map((id) => (
        <button
          key={id}
          className={`bubble${world === id ? ' on' : ''}`}
          style={{ '--accent': WORLDS[id].theme.accent, '--tint': WORLDS[id].theme.sky } as React.CSSProperties}
          // click, not pointerdown: starting sound on a phone needs a finished tap
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            onWorld(id, { x: r.left + r.width / 2, y: r.top + r.height / 2 });
          }}
          aria-label={WORLDS[id].name}
          aria-pressed={world === id}
        >
          <WorldIcon id={id} />
          <span className="bubble-label">{WORLDS[id].name}</span>
        </button>
      ))}
    </nav>
  );
}
