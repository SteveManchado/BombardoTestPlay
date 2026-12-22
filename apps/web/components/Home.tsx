'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { CODE_LENGTH, REPO_URL, newRoomCode, normalizeCode } from '@/lib/config';
import { loadProfile, saveProfile, type Profile } from '@/lib/profile';
import { ProfileFields } from './bits';
import { Demo } from './Demo';

export function Home() {
  const router = useRouter();
  const [profile, setProfile] = useState<Profile>({ name: '', color: 0 });
  const [code, setCode] = useState('');
  useEffect(() => setProfile(loadProfile()), []);

  const change = (p: Profile) => {
    setProfile(p);
    saveProfile(p);
  };
  const go = (path: string) => {
    // aunque no escribas nada, ya elegiste jugar así: la sala no te lo vuelve a preguntar
    if (!profile.name.trim()) change({ ...profile, name: 'Jugador' });
    router.push(path);
  };

  return (
    <main className="home">
      <header>
        <h1 className="logo">Bombardo</h1>
        <p>Pon la bomba, corre y que el fuego alcance a tus amigos. Hasta 4 jugadores, sin instalar nada</p>
      </header>

      <div className="stage demo">
        <Demo />
      </div>

      <section className="panel play" aria-label="Jugar">
        <ProfileFields value={profile} onChange={change} />
        <button className="btn main" onClick={() => go(`/sala/${newRoomCode()}`)}>
          Crear batalla
          <small>2 a 4 jugadores</small>
        </button>
        <button className="btn" onClick={() => go(`/sala/${newRoomCode()}?modo=campana`)}>
          Campaña contra bots
          <small>1 o 2 jugadores</small>
        </button>
        <form
          className="join"
          onSubmit={(e) => {
            e.preventDefault();
            if (code.length === CODE_LENGTH) go(`/sala/${code}`);
          }}
        >
          <label className="field">
            ¿Te pasaron un código?
            <input
              className="code"
              value={code}
              placeholder="ABCDE"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              onChange={(e) => setCode(normalizeCode(e.target.value))}
            />
          </label>
          <button className="btn" disabled={code.length !== CODE_LENGTH}>
            Entrar
          </button>
        </form>
      </section>

      <footer>
        <Link href="/reglas">Cómo se juega</Link>
        <a href={REPO_URL}>Código en GitHub</a>
      </footer>
    </main>
  );
}
