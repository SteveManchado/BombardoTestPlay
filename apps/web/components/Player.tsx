'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { fetchPlayer, useAuth, type PlayerRow } from '@/lib/auth';
import { PlayerCard } from './Look';
import { Nav } from './Nav';

const isUid = (s: string | null): s is string => !!s && /^[0-9a-f-]{36}$/i.test(s);

/** undefined: cargando. null: no existe o está cerrada. */
export function usePlayer(uid: string | null) {
  const { ready, user } = useAuth();
  const [player, setPlayer] = useState<PlayerRow | null | undefined>(undefined);
  useEffect(() => {
    if (!ready) return;
    if (!isUid(uid)) return setPlayer(uid === null ? undefined : null);
    let gone = false;
    fetchPlayer(uid).then(
      (p) => !gone && setPlayer(p),
      () => !gone && setPlayer(null),
    );
    return () => {
      gone = true;
    };
  }, [ready, user?.id, uid]);
  return player;
}

export function ShareProfile({ id }: { id: string }) {
  const [copied, setCopied] = useState(false);
  const share = async () => {
    const url = `${location.origin}/jugador?id=${id}`;
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) return await navigator.share({ title: 'Mi perfil de Bombardo', url });
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* cerró el menú de compartir */
    }
  };
  return (
    <button type="button" className="btn" onClick={share}>
      {copied ? 'Enlace copiado' : 'Compartir perfil'}
    </button>
  );
}

/** La página de un perfil público: /jugador?id=… */
export function PlayerPage() {
  const [uid, setUid] = useState<string | null>(null);
  useEffect(() => setUid(new URLSearchParams(location.search).get('id') ?? ''), []);
  const player = usePlayer(uid);
  return (
    <main className="hall narrow">
      <Nav />
      {player ? (
        <PlayerCard player={player}>
          <ShareProfile id={player.id} />
        </PlayerCard>
      ) : (
        <section className="panel">
          <p role="status">{player === undefined ? 'Buscando a este recluta…' : 'Este perfil no existe o es privado'}</p>
        </section>
      )}
      <Link className="btn main" href="/">
        Jugar Bombardo
      </Link>
    </main>
  );
}

/** El mismo perfil, sin salir de donde estás. */
export function PlayerDialog({ uid, onClose }: { uid: string; onClose: () => void }) {
  const box = useRef<HTMLDialogElement>(null);
  const player = usePlayer(uid);
  useEffect(() => {
    const el = box.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog ref={box} className="modal" aria-label="Perfil del jugador" onCancel={onClose} onClick={(e) => e.target === box.current && onClose()}>
      {player ? <PlayerCard player={player} /> : <p className="panel">{player === undefined ? 'Buscando a este recluta…' : 'Este perfil es privado'}</p>}
      <button type="button" className="btn main" onClick={onClose}>
        Cerrar
      </button>
    </dialog>
  );
}
