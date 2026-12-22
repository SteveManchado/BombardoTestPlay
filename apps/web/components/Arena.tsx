'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { MODES, TICK_RATE, type Dir, type FighterSnap, type RoomView, type Team } from '@bb/engine';
import { COLORS, TEAMS } from '@/lib/config';
import type { GameClient } from '@/lib/game/client';
import { REACH, aim } from '@/lib/game/stick';
import { buzz, toggleMuted, useMuted } from '@/lib/sound';
import { Icon, Soldier } from './bits';
import { Board } from './Board';
import type { Conn } from './Lobby';

const KEYS: Record<string, Dir> = {
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
};

interface Hud {
  left: number;
  count: number;
  scores: Record<number, number>;
  me: FighterSnap | undefined;
  enemies: number;
}

export function Arena({ conn, room }: { conn: Conn; room: RoomView }) {
  const { game, send } = conn;
  const [hud, setHud] = useState<Hud | null>(null);
  const hudKey = useRef('');
  const muted = useMuted();
  const playing = room.phase === 'playing';

  // El marcador solo se vuelve a pintar cuando cambia algo que muestra
  const onFrame = useCallback(() => {
    const s = game.latest;
    if (!s) return;
    const me = s.f.find((f) => f.i === game.you);
    const next: Hud = {
      left: s.left,
      count: s.n < 0 ? Math.ceil(-s.n / TICK_RATE) : 0,
      scores: Object.fromEntries(s.f.filter((f) => f.i > 0).map((f) => [f.i, f.k])),
      me,
      enemies: s.f.filter((f) => f.i < 0 && f.a).length,
    };
    const key = JSON.stringify([next.left, next.count, next.scores, me?.b, me?.r, me?.s, me?.a, next.enemies]);
    if (key === hudKey.current) return;
    hudKey.current = key;
    setHud(next);
  }, [game]);

  useEffect(() => {
    if (!playing) return;
    const down = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const dir = KEYS[e.code];
      if (!dir && e.code !== 'Space') return;
      e.preventDefault();
      if (e.repeat) return;
      if (dir) game.press(dir);
      else game.placeBomb(performance.now());
    };
    const up = (e: KeyboardEvent) => KEYS[e.code] && game.release(KEYS[e.code]);
    const stop = () => game.releaseAll();
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', stop);
    return () => {
      stop();
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', stop);
    };
  }, [game, playing]);

  // Los equipos no cambian en plena partida: quien se fue sigue con su color mientras se vea
  const known = useRef(new Map<number, number>());
  for (const p of room.players) known.current.set(p.slot, uniform(p));
  const colorOf = (slot: number) => known.current.get(slot) ?? 0;
  const { cols, rows, seconds, goal } = MODES[room.mode];
  const total = (team: Team) => room.players.reduce((n, p) => n + (p.team === team ? (hud?.scores[p.slot] ?? 0) : 0), 0);

  return (
    <main
      className="arena"
      data-many={room.mode === 'war' && room.players.length > 4}
      data-big={cols > 15}
      style={{ '--cols': cols, '--rows': rows } as React.CSSProperties}
    >
      <div className="hud">
        <ul>
          {room.mode === 'teams'
            ? ([1, 2] as const).map((t) => (
                <li key={t} className="team" style={{ '--c': COLORS[TEAMS[t].color].hex } as React.CSSProperties}>
                  <span>Equipo {TEAMS[t].name}</span>
                  <strong>
                    {total(t)} <small>de {goal}</small>
                  </strong>
                </li>
              ))
            : room.players.map((p) => (
                <li key={p.slot} style={{ '--c': COLORS[p.color].hex } as React.CSSProperties} data-away={!p.online}>
                  <span>{p.name}</span>
                  <strong>{hud?.scores[p.slot] ?? 0}</strong>
                </li>
              ))}
          {room.mode === 'coop' && (
            <li style={{ '--c': COLORS.at(-1)!.hex } as React.CSSProperties}>
              <span>Enemigos</span>
              <strong>{hud?.enemies ?? 0}</strong>
            </li>
          )}
        </ul>
        <strong className="clock" data-low={!!hud && hud.left <= 10} aria-label="Segundos restantes">
          {hud?.left ?? seconds}
        </strong>
      </div>

      <div className="stage">
        <Board game={game} colorOf={colorOf} onFrame={onFrame} label="Tablero de juego" />
        {playing && !!hud?.count && <p className="veil count">{hud.count}</p>}
        {playing && hud?.me && !hud.me.a && <p className="fallen">¡Te alcanzó el fuego!</p>}
        {room.phase === 'over' && <Result conn={conn} room={room} />}
      </div>

      <div className="stats">
        <span title="Bombas a la vez">
          <Icon kind="bomb" size={40} /> {hud?.me?.b ?? 1}
        </span>
        <span title="Alcance del fuego">
          <Icon kind="fire" size={40} /> {hud?.me?.r ?? 2}
        </span>
        <span title="Velocidad">
          <Icon kind="speed" size={40} /> {(hud?.me?.s ?? 4) - 3}
        </span>
        <span className="gap" />
        <FullScreen />
        <button className="tool" aria-label="Sonido" aria-pressed={!muted} onClick={toggleMuted}>
          <Icon kind={muted ? 'muted' : 'sound'} size={40} />
        </button>
        <Leave
          onLeave={() => {
            send({ t: 'leave' });
            location.assign('/');
          }}
        />
      </div>

      {playing && <Pad game={game} />}
    </main>
  );
}

/** El color que se ve en el tablero: por equipos, el del equipo. */
const uniform = (p: { color: number; team: Team }) => (p.team ? TEAMS[p.team].color : p.color);

const REASONS = {
  score: 'La meta de puntos se alcanzó antes de tiempo',
  time: 'Se acabó el tiempo',
  cleared: 'No quedó ni un enemigo',
  wiped: 'No quedó ningún jugador en pie',
  abandoned: 'Los demás se fueron de la partida',
} as const;

function Result({ conn, room }: { conn: Conn; room: RoomView }) {
  const r = room.result;
  if (!r) return null;
  const winner = room.players.find((p) => p.slot === r.winner);
  const side = r.winner === 'red' ? 1 : r.winner === 'blue' ? 2 : null;
  const heroes = side ? room.players.filter((p) => p.team === side) : r.winner === 'team' ? room.players : winner ? [winner] : [];
  const title = side
    ? heroes.some((p) => p.slot === room.you)
      ? '¡Ganó tu equipo!'
      : `Ganó el equipo ${TEAMS[side].name}`
    : r.winner === 'team'
      ? '¡Campaña superada!'
      : r.winner === 'bots'
        ? 'Ganaron los bots'
        : r.winner === null
          ? 'Empate'
          : r.winner === room.you
            ? '¡Ganaste!'
            : `Ganó ${winner?.name ?? `el jugador ${r.winner}`}`;
  return (
    <div className="veil result" role="status">
      {heroes.length > 0 && (
        <div className="heroes">
          {heroes.map((p) => (
            <Soldier key={p.slot} color={uniform(p)} cheer size={heroes.length > 2 ? 80 : 128} />
          ))}
        </div>
      )}
      <h1>{title}</h1>
      <p>{REASONS[r.reason]}</p>
      {room.host === room.you ? (
        <button className="btn main" onClick={() => conn.send({ t: 'again' })}>
          Volver a la sala
        </button>
      ) : (
        <p className="hint">Esperando a que el anfitrión vuelva a la sala</p>
      )}
    </div>
  );
}

/** Pantalla completa, donde el navegador la permita (en iPhone, no). */
function FullScreen() {
  const [can, setCan] = useState(false);
  const [full, setFull] = useState(false);
  useEffect(() => {
    const change = () => setFull(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', change);
    return () => document.removeEventListener('fullscreenchange', change);
  }, []);
  useEffect(() => setCan(document.fullscreenEnabled && matchMedia('(pointer: coarse)').matches), []);
  if (!can) return null;
  const toggle = () =>
    void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {});
  return (
    <button className="tool" aria-label={full ? 'Salir de pantalla completa' : 'Pantalla completa'} onClick={toggle}>
      <Icon kind={full ? 'shrink' : 'expand'} size={44} />
    </button>
  );
}

/** Pide un segundo toque: en plena partida es fácil rozarlo. */
function Leave({ onLeave }: { onLeave: () => void }) {
  const [sure, setSure] = useState(false);
  useEffect(() => {
    if (!sure) return;
    const id = setTimeout(() => setSure(false), 3000);
    return () => clearTimeout(id);
  }, [sure]);
  return (
    <button
      className="tool"
      data-sure={sure}
      aria-label={sure ? 'Toca otra vez para salir' : 'Salir de la partida'}
      onClick={() => (sure ? onLeave() : setSure(true))}
    >
      {sure ? '¿Salir?' : <Icon kind="exit" size={40} />}
    </button>
  );
}

/**
 * Controles táctiles. A la izquierda, la palanca sale donde pongas el pulgar; a la derecha, toda la
 * zona pone bombas. Así no hay que mirar los controles
 */
function Pad({ game }: { game: GameClient }) {
  const pad = useRef<HTMLDivElement>(null);
  const cross = useRef<HTMLDivElement>(null);
  const center = useRef<{ x: number; y: number } | null>(null);
  const dirs = useRef<Dir[]>([]);
  const [main, setMain] = useState<Dir | null>(null);
  const [bombing, setBombing] = useState(false);

  // Sin esto, el iPhone hace zoom con dos toques seguidos o vuelve atrás al deslizar desde el borde
  useEffect(() => {
    const el = pad.current!;
    const stop = (e: TouchEvent) => e.preventDefault();
    el.addEventListener('touchstart', stop, { passive: false });
    return () => el.removeEventListener('touchstart', stop);
  }, []);

  const steer = (next: Dir[]) => {
    if (next.join() === dirs.current.join()) return;
    if (next.at(-1) && next.at(-1) !== dirs.current.at(-1)) buzz(8);
    dirs.current = next;
    game.steer(next);
    setMain(next.at(-1) ?? null);
  };
  const track = (e: React.PointerEvent<HTMLDivElement>) => {
    const c = center.current!;
    const zone = e.currentTarget.getBoundingClientRect();
    const far = Math.hypot(e.clientX - c.x, e.clientY - c.y);
    if (far > REACH) {
      c.x += (e.clientX - c.x) * (1 - REACH / far);
      c.y += (e.clientY - c.y) * (1 - REACH / far);
    }
    const [dx, dy] = [e.clientX - c.x, e.clientY - c.y];
    const { style } = cross.current!;
    style.left = `${c.x - zone.left}px`;
    style.top = `${c.y - zone.top}px`;
    style.setProperty('--x', `${dx * 0.7}px`);
    style.setProperty('--y', `${dy * 0.7}px`);
    steer(aim(dx, dy, dirs.current));
  };
  const drop = () => {
    center.current = null;
    cross.current?.removeAttribute('style');
    steer([]);
  };
  return (
    <div className="pad" ref={pad} onContextMenu={(e) => e.preventDefault()}>
      <div
        className="stick"
        onPointerDown={(e) => {
          if (center.current) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          // Sobre la cruceta funciona como botones; fuera de ella, el centro va al pulgar
          const box = cross.current!.getBoundingClientRect();
          const rest = { x: box.left + box.width / 2, y: box.top + box.height / 2 };
          const near = Math.hypot(e.clientX - rest.x, e.clientY - rest.y) < box.width / 2;
          center.current = near ? rest : { x: e.clientX, y: e.clientY };
          track(e);
        }}
        onPointerMove={(e) => center.current && e.currentTarget.hasPointerCapture(e.pointerId) && track(e)}
        onLostPointerCapture={drop}
      >
        <div className="cross" ref={cross} data-dir={main}>
          <i data-d="up" />
          <i data-d="left" />
          <i data-d="right" />
          <i data-d="down" />
          <b />
        </div>
      </div>
      <button
        className="fire"
        aria-label="Poner bomba"
        data-on={bombing}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          setBombing(true);
          buzz(15);
          game.placeBomb(performance.now());
        }}
        onLostPointerCapture={() => setBombing(false)}
      >
        <i />
      </button>
    </div>
  );
}
