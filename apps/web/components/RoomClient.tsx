'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import type { Mode } from '@bb/engine';
import { PARTY_HOST } from '@/lib/config';
import { loadProfile, saveProfile, type Profile } from '@/lib/profile';
import { unlockAudio } from '@/lib/sound';
import { useRoom } from '@/lib/useRoom';
import { Arena } from './Arena';
import { Lobby } from './Lobby';
import { ProfileFields } from './bits';

export function RoomClient({ code, mode }: { code: string; mode: Mode }) {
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

  const conn = useRoom(code, profile, mode);
  const { room, connected, denied, error } = conn;
  const [toast, setToast] = useState<string | null>(null);
  useEffect(() => {
    if (!error) return;
    setToast(error.text);
    const id = setTimeout(() => setToast(null), 3000);
    return () => clearTimeout(id);
  }, [error]);

  if (!PARTY_HOST) {
    return (
      <Notice title="Las salas aún no están abiertas">
        <p>Esta web todavía no tiene conectado su servidor de salas</p>
      </Notice>
    );
  }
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
          <ProfileFields value={draft} onChange={setDraft} />
          <button className="btn main">Entrar a jugar</button>
        </form>
      </main>
    );
  }
  if (denied) {
    return (
      <Notice title="No puedes entrar todavía">
        <p>{denied}</p>
        <button className="btn main" onClick={conn.retry}>
          Intentar de nuevo
        </button>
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
