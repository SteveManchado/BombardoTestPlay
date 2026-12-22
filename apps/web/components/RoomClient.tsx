'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import type { Mode } from '@bb/engine';
import { CODE_LENGTH, normalizeCode } from '@/lib/config';
import { loadProfile, saveProfile, type Profile } from '@/lib/profile';
import { unlockAudio } from '@/lib/sound';
import { useRoom } from '@/lib/useRoom';
import { Arena } from './Arena';
import { Lobby } from './Lobby';
import { NameField } from './bits';

/** Al crear una sala, la dirección lleva el modo. Los enlaces para invitar no lo llevan. */
const MODE_PARAM: Record<string, Mode> = { batalla: 'pvp', guerra: 'war', equipos: 'teams', campana: 'coop' };

/** Lee de la dirección a qué sala vas. */
export function RoomPage() {
  const [target, setTarget] = useState<{ code: string; mode: Mode; create: boolean } | null>(null);
  useEffect(() => {
    const code = normalizeCode(location.pathname.split('/')[2] ?? '');
    const mode = MODE_PARAM[new URLSearchParams(location.search).get('modo') ?? ''];
    setTarget({ code, mode: mode ?? 'pvp', create: !!mode });
  }, []);
  if (!target) return null;
  if (target.code.length !== CODE_LENGTH) {
    return (
      <Notice title="Esa sala no existe">
        <p>Revisa el enlace: el código tiene {CODE_LENGTH} letras o números</p>
      </Notice>
    );
  }
  return <RoomClient {...target} />;
}

function RoomClient({ code, mode, create }: { code: string; mode: Mode; create: boolean }) {
  const [draft, setDraft] = useState<Profile | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);

  useEffect(() => {
    const p = loadProfile();
    setDraft(p);
    if (p.name.trim()) setProfile(p);
  }, []);
  useEffect(() => {
    window.addEventListener('pointerdown', unlockAudio);
    window.addEventListener('keydown', unlockAudio);
    return () => {
      window.removeEventListener('pointerdown', unlockAudio);
      window.removeEventListener('keydown', unlockAudio);
    };
  }, []);

  const conn = useRoom(code, profile, mode, create);
  const { room, connected, denied, error, retry } = conn;
  const empty = !!denied?.empty;
  // Quizá llegaste antes que quien te invitó: se vuelve a intentar solo
  useEffect(() => {
    if (!empty) return;
    const id = setInterval(() => retry(), 4000);
    return () => clearInterval(id);
  }, [empty, retry]);
  const [toast, setToast] = useState<string | null>(null);
  useEffect(() => {
    if (!error) return;
    setToast(error.text);
    const id = setTimeout(() => setToast(null), 3000);
    return () => clearTimeout(id);
  }, [error]);

  if (draft && !profile) {
    return (
      <main className="page">
        <form
          className="panel play"
          onSubmit={(e) => {
            e.preventDefault();
            const p = { ...draft, name: draft.name.trim() || 'Jugador' };
            saveProfile(p);
            setProfile(p);
          }}
        >
          <h1>Te invitaron a la sala {code}</h1>
          <NameField value={draft.name} onChange={(name) => setDraft({ ...draft, name })} />
          <button className="btn main">Entrar a jugar</button>
        </form>
      </main>
    );
  }
  if (denied) {
    return (
      <Notice title={empty ? `No hay nadie en la sala ${code}` : 'No puedes entrar'}>
        {empty ? (
          <>
            <p>Revisa que el código esté bien escrito. Si es el correcto, espera aquí: entras en cuanto llegue quien te invitó</p>
            <button className="btn main" onClick={() => retry(true)}>
              Abrir yo esta sala
            </button>
          </>
        ) : (
          <>
            <p>{denied.text}</p>
            <button className="btn main" onClick={() => retry()}>
              Intentar de nuevo
            </button>
          </>
        )}
      </Notice>
    );
  }
  if (!room) {
    return (
      <Notice title={`Sala ${code}`}>
        <p role="status">Conectando con la sala…</p>
      </Notice>
    );
  }
  if (!room.you && room.phase === 'lobby') {
    return (
      <Notice title="La sala está llena">
        <p role="status">Espera aquí: entras en cuanto quede un puesto libre</p>
      </Notice>
    );
  }
  return (
    <>
      {room.phase === 'lobby' ? <Lobby conn={conn} room={room} /> : <Arena conn={conn} room={room} />}
      {!connected && (
        <p className="toast" role="status">
          Se cortó la conexión, reconectando…
        </p>
      )}
      {connected && toast && (
        <p className="toast" role="alert">
          {toast}
        </p>
      )}
    </>
  );
}

function Notice({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <main className="page">
      <section className="panel prose">
        <h1>{title}</h1>
        {children}
        <Link className="btn" href="/">
          Volver al inicio
        </Link>
      </section>
    </main>
  );
}
