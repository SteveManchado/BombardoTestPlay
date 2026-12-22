'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import PartySocket from 'partysocket';
import type { ChatMsg, ClientMsg, Mode, RoomView, ServerMsg } from '@bb/engine';
import { isLocalHost, partyHost } from './config';
import { GameClient, type Fx } from './game/client';
import { addStats, sessionSecret, type Profile } from './profile';
import { buzz, play } from './sound';

const CHAT_KEEP = 40;

function onFx(fx: Fx) {
  if (fx === 'me-die') {
    play('die');
    buzz(200);
  } else play(fx);
}

/** Suma la partida que acaba de terminar a tu marcador. */
function record({ mode, result, you, players }: RoomView) {
  if (!result) return;
  const team = players.find((p) => p.slot === you)?.team;
  const won = result.winner === you || (result.winner === 'red' && team === 1) || (result.winner === 'blue' && team === 2);
  const points = Math.max(0, result.scores[you] ?? 0);
  if (mode === 'coop') addStats({ campaigns: 1, cleared: result.winner === 'team' ? 1 : 0, points });
  else addStats({ battles: 1, wins: won ? 1 : 0, points });
}

/** Conexión con una sala. Entra en cuanto hay perfil y vuelve sola si se corta. */
export function useRoom(code: string, profile: Profile | null, mode: Mode) {
  const [room, setRoom] = useState<RoomView | null>(null);
  const [chat, setChat] = useState<ChatMsg[]>([]);
  const [connected, setConnected] = useState(false);
  const [denied, setDenied] = useState<string | null>(null);
  const [error, setError] = useState<{ id: number; text: string } | null>(null);
  const socket = useRef<PartySocket | null>(null);
  const hello = useRef<ClientMsg | null>(null);

  const send = useCallback((msg: ClientMsg) => {
    // Sin conexión no se guarda nada: un paso atrasado no serviría
    if (socket.current?.readyState === WebSocket.OPEN) socket.current.send(JSON.stringify(msg));
  }, []);
  const [game] = useState(() => new GameClient(send, onFx));

  const entering = !!profile;
  if (profile) hello.current = { t: 'hello', ...profile, mode };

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
    ws.addEventListener('open', () => {
      setConnected(true);
      ws.send(JSON.stringify(hello.current));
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
          if (msg.room.phase === 'playing' && phase !== 'playing') game.reset();
          if (msg.room.phase === 'over' && phase === 'playing') {
            play('win');
            record(msg.room);
          }
          phase = msg.room.phase;
          game.you = msg.room.you;
          setDenied(null);
          return setRoom(msg.room);
        case 'chat':
          return setChat((old) => {
            const seen = new Set(old.map((m) => m.id));
            return [...old, ...msg.msgs.filter((m) => !seen.has(m.id))].slice(-CHAT_KEEP);
          });
        case 'denied':
          return setDenied(msg.text);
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
  }, [code, entering, game]);

  const retry = useCallback(() => {
    if (hello.current) send(hello.current);
  }, [send]);

  return { room, chat, connected, denied, error, send, retry, game };
}
