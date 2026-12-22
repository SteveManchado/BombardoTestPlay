'use client';

import { useEffect, useRef, useState } from 'react';
import { CHAT_MAX, LIVES, TEAM_MAX, enemiesAt, type ItemKind, type Mode, type RoomView, type Settings, type Team, type Theme } from '@bb/engine';
import { TEAMS } from '@/lib/config';
import { legible } from '@/lib/looks';
import { loadProfile, saveProfile, useSaved } from '@/lib/profile';
import type { useRoom } from '@/lib/useRoom';
import { Icon, NameField, SureButton } from './bits';
import { Soldier, Title } from './Look';
import { PlayerDialog } from './Player';

export type Conn = ReturnType<typeof useRoom>;

const ITEM_NAMES: Record<ItemKind, string> = { fire: 'Fuego', bomb: 'Bomba', speed: 'Velocidad' };

const MAP_NAMES: Record<Theme, string> = { grass: 'Pradera', wood: 'Búnker', desert: 'Desierto', snow: 'Nieve' };

const MODES: Record<Mode, readonly [string, string]> = {
  pvp: ['Batalla', 'De 2 a 4 jugadores, a 3 puntos'],
  war: ['Guerra', 'Todos contra todos en un mapa grande: hasta 8 jugadores, a 5 puntos'],
  teams: ['Equipos', 'Rojos contra azules, hasta 4 contra 4: gana el equipo que sume 10 puntos'],
  coop: ['Campaña', '1 o 2 jugadores contra los enemigos, nivel tras nivel'],
};

export function Lobby({ conn, room }: { conn: Conn; room: RoomView }) {
  const { send } = conn;
  const me = room.players.find((p) => p.slot === room.you)!;
  const isHost = room.host === room.you;
  const teams = room.mode === 'teams';
  const size = (team: Team) => room.players.filter((p) => p.team === team).length;
  const rival: Team = me.team === 1 ? 2 : 1;
  const waiting =
    room.mode !== 'coop' && room.players.length < 2
      ? isHost
        ? 'Comparte el enlace o suma bots: hacen falta al menos 2 jugadores'
        : 'Hacen falta al menos 2 jugadores'
      : teams && Math.abs(size(1) - size(2)) > 1
        ? 'Los equipos están desparejos: que alguien se cambie'
        : room.players.some((p) => p.slot !== room.host && !p.ready)
          ? 'Esperando a que todos estén listos'
          : null;
  // Por equipos, cada columna es un bando
  const places = Array.from({ length: room.max }, (_, i) => {
    if (!teams) return { player: room.players.find((x) => x.slot === i + 1), team: null };
    const team = i % 2 ? 2 : 1;
    return { player: room.players.filter((x) => x.team === team)[i >> 1], team: TEAMS[team] };
  });

  const [seen, setSeen] = useState<string | null>(null);

  // El nombre se escribe aquí y se envía al hacer una pausa, no con cada letra
  const [name, setName] = useState(me.name);
  const sendName = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(sendName.current), []);
  const change = (next: string) => {
    setName(next);
    clearTimeout(sendName.current);
    sendName.current = setTimeout(() => {
      saveProfile({ name: next });
      send({ t: 'profile', ...loadProfile() });
    }, 400);
  };
  const mine = useSaved();
  const spare = !teams && me.color !== mine.color;

  return (
    <main className="lobby">
      <header className="panel invite">
        <h1>
          Sala <span className="code">{room.code}</span>
        </h1>
        <Invite code={room.code} />
        <button
          className="btn quiet"
          onClick={() => {
            send({ t: 'leave' });
            location.assign('/');
          }}
        >
          <Icon kind="exit" /> Salir
        </button>
      </header>

      <section className="panel" aria-label="Jugadores">
        <ul className="slots" data-many={room.max > 4}>
          {places.map(({ player: p, team }, i) => {
            const color = team?.color ?? p?.color;
            const style = { '--c': color && legible(color) } as React.CSSProperties;
            if (!p) {
              return (
                <li key={i} className="empty" style={style}>
                  {isHost ? (
                    <button type="button" className="add" onClick={() => send({ t: 'bot' })}>
                      + Bot
                    </button>
                  ) : team ? (
                    `Equipo ${team.name}`
                  ) : (
                    'Puesto libre'
                  )}
                </li>
              );
            }
            const state = p.bot ? 'Bot' : !p.online ? 'Reconectando' : p.slot === room.host ? 'Anfitrión' : p.ready ? 'Listo' : 'En espera';
            return (
              <li key={i} data-ready={p.ready || p.slot === room.host} style={style}>
                <Soldier color={color!} skin={p.look.skin} cheer={p.ready} size={room.max > 4 ? 44 : 56} />
                <strong>
                  {p.uid ? (
                    <button type="button" className="link" onClick={() => setSeen(p.uid!)} aria-label={`Ver el perfil de ${p.name}`}>
                      {p.name}
                    </button>
                  ) : (
                    p.name
                  )}
                  {p.slot === room.you && ' (tú)'}
                  <Title outfit={p.look} />
                </strong>
                <span>
                  <Icon kind={p.bot ? 'ready' : !p.online ? 'offline' : p.slot === room.host ? 'host' : p.ready ? 'ready' : 'waiting'} size={24} /> {state}
                </span>
                {isHost && p.slot !== room.you && (
                  <SureButton
                    className="kick"
                    label={`Sacar a ${p.name}`}
                    ask="¿Sacar?"
                    onSure={() => send({ t: 'kick', slot: p.slot })}
                  >
                    ×
                  </SureButton>
                )}
              </li>
            );
          })}
        </ul>
        <NameField value={name} onChange={change} disabled={me.ready} />
        {spare && <p className="hint">Alguien ya viste casi de tu color favorito: en esta sala llevas {me.color === mine.second ? 'el secundario' : 'uno que se distinga'}</p>}
        {teams && (
          <button className="btn" disabled={me.ready || room.players.filter((p) => p.team === rival && !p.bot).length >= TEAM_MAX} onClick={() => send({ t: 'team', team: rival })}>
            Pasarme al equipo {TEAMS[rival].name}
          </button>
        )}
        {isHost ? (
          <button className="btn main" disabled={!!waiting} onClick={() => send({ t: 'start' })}>
            Empezar
          </button>
        ) : (
          <button className={me.ready ? 'btn' : 'btn main'} onClick={() => send({ t: 'ready', ready: !me.ready })}>
            {me.ready ? 'Todavía no' : '¡Estoy listo!'}
          </button>
        )}
        <p className="hint" role="status">
          {waiting ?? (isHost ? 'Todo listo, empieza cuando quieras' : 'El anfitrión puede empezar')}
        </p>
        {room.watching > 0 && (
          <p className="hint">
            {room.watching === 1 ? '1 persona espera' : `${room.watching} personas esperan`} un puesto libre
          </p>
        )}
        {room.max > 4 && (
          <p className="hint turn">
            <Icon kind="rotate" size={48} /> Acuesta el celular para ver el mapa entero
          </p>
        )}
      </section>

      <Options
        room={room}
        isHost={isHost}
        onMode={(mode) => send({ t: 'mode', mode })}
        onChange={(settings) => send({ t: 'settings', settings })}
      />
      <Chat conn={conn} />
      {seen && <PlayerDialog uid={seen} onClose={() => setSeen(null)} />}
    </main>
  );
}

function Invite({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  const share = async () => {
    const url = `${location.origin}/sala/${code}`;
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) return await navigator.share({ title: 'Bombardo', url });
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* cerró el menú de compartir, o el navegador no deja copiar: el código sigue a la vista */
    }
  };
  return (
    <button className="btn" onClick={share}>
      <Icon kind="invite" /> {copied ? 'Enlace copiado' : 'Invitar'}
    </button>
  );
}

function Choice<T extends string | number>(props: {
  label: string;
  value: T;
  options: readonly (readonly [T, string])[];
  disabled: boolean;
  onPick: (v: T) => void;
}) {
  return (
    <div className="choice" role="group" aria-label={props.label}>
      <span>{props.label}</span>
      <div>
        {props.options.map(([v, text]) => (
          <button key={v} type="button" aria-pressed={v === props.value} disabled={props.disabled} onClick={() => props.onPick(v)}>
            {text}
          </button>
        ))}
      </div>
    </div>
  );
}

function Options(props: { room: RoomView; isHost: boolean; onMode: (m: Mode) => void; onChange: (s: Partial<Settings>) => void }) {
  const { room, onChange } = props;
  const s = room.settings;
  const locked = !props.isHost;
  const toggle = (k: ItemKind) => onChange({ items: s.items.includes(k) ? s.items.filter((x) => x !== k) : [...s.items, k] });
  return (
    <section className="panel options" aria-label="Opciones de la partida">
      <h2>Partida</h2>
      <Choice
        label="Modo"
        value={room.mode}
        disabled={locked}
        onPick={props.onMode}
        options={(Object.keys(MODES) as Mode[]).map((m) => [m, MODES[m][0]] as const)}
      />
      <p className="hint">{MODES[room.mode][1]}</p>
      {room.mode === 'coop' && (
        <p>
          <strong>Nivel {room.level}</strong>: {enemiesAt(room.level)} enemigos y {LIVES} vidas para cada jugador
        </p>
      )}
      <Choice
        label="Mapa"
        value={s.theme}
        disabled={locked}
        onPick={(theme) => onChange({ theme })}
        options={[['random', 'Al azar'], ...(Object.entries(MAP_NAMES) as [Theme, string][])]}
      />
      <Choice
        label="Cantidad de objetos"
        value={s.density}
        disabled={locked}
        onPick={(density) => onChange({ density })}
        options={[
          [0.1, 'Pocos'],
          [0.25, 'Normal'],
          [0.5, 'Muchos'],
        ]}
      />
      <div className="choice" role="group" aria-label="Objetos permitidos">
        <span>Objetos permitidos</span>
        <div>
          {(Object.keys(ITEM_NAMES) as ItemKind[]).map((k) => (
            <button
              key={k}
              type="button"
              aria-label={ITEM_NAMES[k]}
              aria-pressed={s.items.includes(k)}
              disabled={locked}
              onClick={() => toggle(k)}
            >
              <Icon kind={k} size={40} />
            </button>
          ))}
        </div>
      </div>
      {locked && <p className="hint">Las opciones las elige el anfitrión</p>}
    </section>
  );
}

function Chat({ conn }: { conn: Conn }) {
  const [text, setText] = useState('');
  const log = useRef<HTMLUListElement>(null);
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [conn.chat]);
  return (
    <section className="panel chat" aria-label="Chat">
      <h2>Chat</h2>
      <ul ref={log} aria-live="polite">
        {conn.chat.map((m) =>
          m.slot ? (
            <li key={m.id}>
              <strong style={{ color: legible(m.color) }}>{m.name}</strong> {m.text}
            </li>
          ) : (
            <li key={m.id} className="hint">
              {m.text}
            </li>
          ),
        )}
      </ul>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!text.trim()) return;
          conn.send({ t: 'chat', text });
          setText('');
        }}
      >
        <input
          value={text}
          maxLength={CHAT_MAX}
          aria-label="Mensaje"
          placeholder="Escribe un mensaje"
          autoComplete="off"
          onChange={(e) => setText(e.target.value)}
        />
        <button className="btn">Enviar</button>
      </form>
    </section>
  );
}
