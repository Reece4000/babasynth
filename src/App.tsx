import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Conductor } from './core/conductor';
import { NOTE_COLORS, WORLDS, type WorldId } from './core/worlds';
import { Stage } from './visuals/stage';
import { startMidi, type MidiStatus } from './input/midi';
import { startKeyboard } from './input/keyboard';
import { MiniKeys } from './ui/MiniKeys';
import { WorldTray } from './ui/WorldTray';
import { ParentPanel } from './ui/ParentPanel';
import { EarIcon, GearIcon } from './ui/Icons';

const TITLE = 'babasynth';

function StartScreen({ onStart }: { onStart(): void }) {
  return (
    <div className="start">
      <div className="start-card">
        <h1 className="logo" aria-label={TITLE}>
          {TITLE.split('').map((ch, i) => (
            <span key={i} style={{ color: NOTE_COLORS[i % 5], animationDelay: `${i * 0.09}s` }}>
              {ch}
            </span>
          ))}
        </h1>
        <p className="tagline">A gentle synthesiser for little hands. Every note sounds lovely.</p>
        <button className="play" onClick={onStart} aria-label="Start playing">
          <svg viewBox="0 0 100 100" aria-hidden>
            <circle cx={50} cy={50} r={46} fill="url(#pg)" />
            <defs>
              <radialGradient id="pg" cx="35%" cy="30%" r="75%">
                <stop offset="0%" stopColor="#FFE58F" />
                <stop offset="100%" stopColor="#FFB547" />
              </radialGradient>
            </defs>
            <ellipse cx={36} cy={44} rx={5} ry={6.5} fill="#3A2B48" />
            <ellipse cx={64} cy={44} rx={5} ry={6.5} fill="#3A2B48" />
            <circle cx={34.5} cy={41.5} r={2} fill="#fff" />
            <circle cx={62.5} cy={41.5} r={2} fill="#fff" />
            <ellipse cx={26} cy={56} rx={6} ry={3.4} fill="rgba(255,110,140,0.45)" />
            <ellipse cx={74} cy={56} rx={6} ry={3.4} fill="rgba(255,110,140,0.45)" />
            <path d="M40 58 Q50 70 60 58 Q50 64 40 58Z" fill="#3A2B48" />
          </svg>
          <span>Play</span>
        </button>
        <ul className="chips">
          <li>Touch, keyboard or MIDI</li>
          <li>Sings along with the mic</li>
          <li>Five little worlds</li>
        </ul>
        <p className="tip">Tip: plug in a MIDI keyboard first. Pads bring animal friends, knobs shape the sound.</p>
      </div>
    </div>
  );
}

/** Press and hold so small hands can't open the grown-up settings by accident. */
function HoldButton({ onHold, children, label }: { onHold(): void; children: React.ReactNode; label: string }) {
  const [p, setP] = useState(0);
  const raf = useRef(0);
  const begin = (e: React.PointerEvent) => {
    e.preventDefault();
    const t0 = performance.now();
    const step = () => {
      const v = Math.min(1, (performance.now() - t0) / 450);
      setP(v);
      if (v >= 1) {
        setP(0);
        onHold();
        return;
      }
      raf.current = requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
  };
  const end = () => {
    cancelAnimationFrame(raf.current);
    setP(0);
  };
  return (
    <button className="hold" onPointerDown={begin} onPointerUp={end} onPointerLeave={end} onPointerCancel={end} aria-label={label} title="Hold for grown-ups">
      <svg viewBox="0 0 44 44" className="hold-ring" aria-hidden>
        {p > 0 && <circle cx={22} cy={22} r={19} pathLength={1} strokeDasharray={`${p} 1`} />}
      </svg>
      {children}
    </button>
  );
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const topRef = useRef<HTMLDivElement>(null);
  const keysRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<Stage | null>(null);
  const [conductor, setConductor] = useState<Conductor | null>(null);
  const [world, setWorld] = useState<WorldId>('garden');
  const [panel, setPanel] = useState(false);
  // The panel is a history entry, so the phone's back gesture closes it instead of leaving.
  const openPanel = () => {
    history.pushState({ babaPanel: true }, '');
    setPanel(true);
  };
  const closePanel = () => {
    if (history.state?.babaPanel) history.back();
    else setPanel(false);
  };
  useEffect(() => {
    if (history.state?.babaPanel) history.replaceState(null, ''); // reloaded with the panel open
    const pop = () => setPanel(!!history.state?.babaPanel);
    window.addEventListener('popstate', pop);
    return () => window.removeEventListener('popstate', pop);
  }, []);
  const [midi, setMidi] = useState<MidiStatus>({ supported: true, allowed: false, devices: [] });
  const [recording, setRecording] = useState(false);
  const [voiceOn, setVoiceOn] = useState(false);
  const [listening, setListening] = useState(false);
  const pointers = useRef(new Map<number, number>());

  // The scene lives from the first frame, behind the start screen too.
  useEffect(() => {
    const stage = new Stage(canvasRef.current!, 'garden');
    stageRef.current = stage;
    return () => stage.destroy();
  }, []);

  useLayoutEffect(() => {
    const measure = () => {
      const top = topRef.current?.getBoundingClientRect();
      const keys = keysRef.current?.getBoundingClientRect();
      // Keep the scene's ground clear of the controller so nothing hides behind it.
      const lift = Math.min(48, Math.max(18, window.innerHeight * 0.045));
      if (top && keys) stageRef.current?.setLayout(keys.top - lift, top.bottom);
    };
    measure();
    const ro = new ResizeObserver(measure);
    if (topRef.current) ro.observe(topRef.current);
    if (keysRef.current) ro.observe(keysRef.current);
    window.addEventListener('resize', measure);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, []);

  const start = async () => {
    const c = new Conductor(world);
    c.attachStage(stageRef.current);
    await c.start();
    if (import.meta.env.DEV) Object.assign(window, { __baba: c });
    setConductor(c);
  };

  useEffect(() => {
    if (!conductor) return;
    const offs = [
      conductor.on('world', setWorld),
      conductor.on('recording', setRecording),
      conductor.on('voice', setVoiceOn),
      conductor.on('settings', (s) => setListening(s.singAlong)),
    ];
    let stopMidi = () => {};
    void startMidi({
      noteOn: (k, n, v) => conductor.midiOn(k, n, v),
      noteOff: (k) => conductor.noteOff(k),
      pad: (i, v) => conductor.pad(i, v),
      knob: (i, v) => conductor.knob(i, v),
      bend: (a) => conductor.bend(a),
      modWheel: (v) => conductor.modWheel(v),
      status: setMidi,
    }).then((s) => (stopMidi = s));
    const stopKeys = startKeyboard({
      noteOn: (k, d) => conductor.keyOn(k, d, 0.8, 'keyboard'),
      noteOff: (k) => conductor.noteOff(k),
      pad: (i) => conductor.pad(i),
    });
    return () => {
      offs.forEach((o) => o());
      stopMidi();
      stopKeys();
    };
  }, [conductor]);

  const chooseWorld = useCallback(
    (id: WorldId, origin: { x: number; y: number }) => {
      if (!conductor) return;
      conductor.setWorld(id, origin);
      setWorld(id);
    },
    [conductor],
  );

  const voice = async () => {
    if (!conductor || recording) return;
    if (conductor.hasVoice && !voiceOn) {
      conductor.setUseVoice(true);
      return;
    }
    await conductor.recordVoice();
  };

  // Tapping or dragging across the scene plays too.
  const sceneDegree = (e: React.PointerEvent) => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    return Math.max(0, Math.min(9, Math.floor(((e.clientX - r.left) / r.width) * 10)));
  };
  const sceneDown = (e: React.PointerEvent) => {
    if (!conductor) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const d = sceneDegree(e);
    pointers.current.set(e.pointerId, d);
    conductor.keyOn(`scene${e.pointerId}`, d, 0.75, 'touch', { x: e.clientX, y: e.clientY });
  };
  const sceneMove = (e: React.PointerEvent) => {
    if (!conductor || !pointers.current.has(e.pointerId)) return;
    const d = sceneDegree(e);
    if (d === pointers.current.get(e.pointerId)) return;
    pointers.current.set(e.pointerId, d);
    conductor.noteOff(`scene${e.pointerId}`);
    conductor.keyOn(`scene${e.pointerId}`, d, 0.7, 'touch', { x: e.clientX, y: e.clientY });
  };
  const sceneUp = (e: React.PointerEvent) => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.delete(e.pointerId);
    conductor?.noteOff(`scene${e.pointerId}`);
  };

  const theme = WORLDS[world].theme;

  return (
    <div className={`app world-${world}`} style={{ '--accent': theme.accent, '--deep': theme.deep, '--soft': theme.soft } as React.CSSProperties}>
      <canvas ref={canvasRef} className="stage" onPointerDown={sceneDown} onPointerMove={sceneMove} onPointerUp={sceneUp} onPointerCancel={sceneUp} />

      <div className={`top${conductor ? '' : ' hidden'}`} ref={topRef}>
        <WorldTray world={world} voiceOn={voiceOn} recording={recording} onWorld={chooseWorld} onVoice={voice} />
        <div className="top-right">
          {listening && (
            <span className="listening" title="Listening">
              <EarIcon />
            </span>
          )}
          <HoldButton onHold={openPanel} label="Settings for grown-ups (press and hold)">
            <GearIcon />
          </HoldButton>
        </div>
      </div>

      <div className={`mpk-wrap${conductor ? '' : ' hidden'}`} ref={keysRef}>
        <MiniKeys conductor={conductor} />
      </div>

      {recording && (
        <div className="recording" aria-live="polite">
          <div className="rec-ring">
            <span />
          </div>
          <p>Say something!</p>
        </div>
      )}

      {!conductor && <StartScreen onStart={start} />}
      {conductor && panel && <ParentPanel conductor={conductor} midi={midi} onClose={closePanel} />}
    </div>
  );
}
