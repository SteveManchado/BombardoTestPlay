'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { MODES, TICK_RATE, type Dir, type FighterSnap, type RoomView, type Team } from '@bb/engine';
import { COLORS, TEAMS } from '@/lib/config';
import type { GameClient } from '@/lib/game/client';
import { toggleMuted, useMuted } from '@/lib/sound';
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
        <button className="mute" aria-label="Sonido" aria-pressed={!muted} onClick={toggleMuted}>
          <Icon kind={muted ? 'muted' : 'sound'} size={40} />
        </button>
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

/** Controles táctiles. La cruceta sigue el pulgar: se puede cambiar de dirección sin levantarlo. */
function Pad({ game }: { game: GameClient }) {
  const [dir, setDir] = useState<Dir | null>(null);
  const current = useRef<Dir | null>(null);
  const set = (next: Dir | null) => {
    if (next === current.current) return;
    if (current.current) game.release(current.current);
    if (next) game.press(next);
    current.current = next;
    setDir(next);
  };
  const aim = (e: React.PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - box.left - box.width / 2;
    const y = e.clientY - box.top - box.height / 2;
    if (Math.hypot(x, y) < box.width * 0.1) return;
    set(Math.abs(x) > Math.abs(y) ? (x > 0 ? 'right' : 'left') : y > 0 ? 'down' : 'up');
  };
  return (
    <div className="pad">
      <div
        className="cross"
        data-dir={dir}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          aim(e);
        }}
        onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && aim(e)}
        onPointerUp={() => set(null)}
        onPointerCancel={() => set(null)}
        onContextMenu={(e) => e.preventDefault()}
      >
        <i data-d="up" />
        <i data-d="left" />
        <i data-d="right" />
        <i data-d="down" />
      </div>
      <button
        className="fire"
        aria-label="Poner bomba"
        onPointerDown={(e) => {
          e.preventDefault();
          game.placeBomb(performance.now());
        }}
        onContextMenu={(e) => e.preventDefault()}
      />
    </div>
  );
}
