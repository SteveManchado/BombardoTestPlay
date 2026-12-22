'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import PartySocket from 'partysocket';
import type { ChatMsg, ClientMsg, Mode, RoomView, ServerMsg } from '@bb/engine';
import { isLocalHost, partyHost } from './config';
import { accessToken, refreshStats } from './auth';
import { GameClient, type Fx } from './game/client';
import { addStats, loadProfile, sessionSecret, type Profile } from './profile';
import { buzz, play } from './sound';

const CHAT_KEEP = 40;

function onFx(fx: Fx) {
  if (fx === 'me-die') {
    play('die');
    buzz(200);
  } else play(fx);
}

/** Qué tal te fue: suena distinto y, si eres invitado, se suma a tu marcador. */
function finish({ mode, result, you, players, level }: RoomView) {
  if (!result || !you) return;
  const team = players.find((p) => p.slot === you)?.team;
  const won = result.winner === you || result.winner === 'team' || (result.winner === 'red' && team === 1) || (result.winner === 'blue' && team === 2);
  play(won ? 'win' : result.winner === null ? 'tie' : 'lose');
  if (!result.counts) return;
  const points = Math.max(0, result.scores[you] ?? 0);
  if (mode === 'coop') addStats({ campaigns: 1, cleared: won ? 1 : 0, points, level: won ? level : 0 });
  else addStats({ battles: 1, wins: won ? 1 : 0, points });
}

/** Conexión con una sala. Entra en cuanto hay perfil y vuelve sola si se corta. `create`: la abre si no hay nadie. */
export function useRoom(code: string, profile: Profile | null, mode: Mode, create: boolean) {
  const [room, setRoom] = useState<RoomView | null>(null);
  const [chat, setChat] = useState<ChatMsg[]>([]);
  const [connected, setConnected] = useState(false);
  const [denied, setDenied] = useState<{ text: string; empty: boolean } | null>(null);
  const [error, setError] = useState<{ id: number; text: string } | null>(null);
  const socket = useRef<PartySocket | null>(null);
  const hello = useRef<ClientMsg | null>(null);
  /** Si el servidor se reinicia, quien ya estaba dentro puede volver a abrir la sala como iba. */
  const inside = useRef<Mode | null>(null);

  const send = useCallback((msg: ClientMsg) => {
    // Sin conexión no se guarda nada: un paso atrasado no serviría
    if (socket.current?.readyState === WebSocket.OPEN) socket.current.send(JSON.stringify(msg));
  }, []);
  const [game] = useState(() => new GameClient(send, onFx));

  const entering = !!profile;

  if (profile) hello.current = { t: 'hello', ...profile, mode: inside.current ?? mode, create: create || !!inside.current };

  useEffect(() => {
    if (!entering) return;
    const host = partyHost();
    const ws = new PartySocket({
      host,
      protocol: isLocalHost(host) ? 'ws' : 'wss',
      party: 'room',
      room: code,
      id: sessionSecret(),
    });
    socket.current = ws;
    let phase = '';
    // La cuenta se manda ya dentro de la sala: antes, el servidor no sabría de quién es
    let known = false;
    const identify = () => {
      known = true;
      void accessToken().then((token) => token && send({ t: 'account', token }));
    };
    ws.addEventListener('open', () => {
      setConnected(true);
      known = false;
      // lo último que elegiste: el nombre se pudo cambiar en la sala
      ws.send(JSON.stringify({ ...hello.current, ...loadProfile() }));
    });
    ws.addEventListener('close', () => setConnected(false));
    ws.addEventListener('message', (e: MessageEvent) => {
      let msg: ServerMsg;
      try {
        msg = JSON.parse(e.data as string);
      } catch {
        return;
      }
      switch (msg.t) {
        case 'tick':
          return game.receive(msg.s, performance.now());
        case 'room':
          if (!known) identify();
          if (msg.room.phase === 'playing' && phase !== 'playing') game.reset();
          if (msg.room.phase === 'over' && phase === 'playing') finish(msg.room);
          inside.current = msg.room.mode;
          phase = msg.room.phase;
          game.you = msg.room.you;
          setDenied(null);
          return setRoom(msg.room);
        case 'chat':
          return setChat((old) => {
            const seen = new Set(old.map((m) => m.id));
            return [...old, ...msg.msgs.filter((m) => !seen.has(m.id))].slice(-CHAT_KEEP);
          });
        case 'emote':
          return game.emote(msg.slot, msg.key, performance.now());
        case 'denied':
          inside.current = null;
          known = false;
          return setDenied({ text: msg.text, empty: !!msg.empty });
        case 'saved':
          return void refreshStats();
        case 'error':
          return setError({ id: Date.now(), text: msg.text });
      }
    });
    // Con «Atrás» el navegador guarda la página viva: sin esto, los demás te seguirían viendo en la sala
    const hide = () => ws.close();
    const show = (e: PageTransitionEvent) => e.persisted && ws.reconnect();
    window.addEventListener('pagehide', hide);
    window.addEventListener('pageshow', show);
    return () => {
      window.removeEventListener('pagehide', hide);
      window.removeEventListener('pageshow', show);
      ws.close();
      socket.current = null;
    };
  }, [code, entering, game, send]);

  /** Vuelve a pedir entrar; con `open`, abriendo la sala aunque no haya nadie. */
  const retry = useCallback(
    (open = false) => {
      if (hello.current?.t === 'hello') send(open ? { ...hello.current, create: true } : hello.current);
    },
    [send],
  );

  return { room, chat, connected, denied, error, send, retry, game };
}
