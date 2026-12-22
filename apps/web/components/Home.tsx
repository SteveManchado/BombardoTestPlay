'use client';

import Link from 'next/link';
import { useState } from 'react';
import { authEnabled, useAuth } from '@/lib/auth';
import { CODE_LENGTH, REPO_URL, newRoomCode, normalizeCode } from '@/lib/config';
import { saveProfile, useSaved } from '@/lib/profile';
import { ProfileFields } from './bits';
import { Demo } from './Demo';

export function Home() {
  const profile = useSaved();
  const { user, ready } = useAuth();
  const [code, setCode] = useState('');

  const go = (path: string) => {
    // aunque no escribas nada, ya elegiste jugar así: la sala no te lo vuelve a preguntar
    if (!profile.name.trim()) saveProfile({ name: 'Jugador', color: profile.color });
    // carga completa: todas las salas son la misma página estática y leen el código de la dirección
    location.assign(path);
  };

  return (
    <main className="home">
      <header>
        <h1>
          <img className="logo" src="/arte/logo.webp" width={960} height={235} alt="Bombardo" />
        </h1>
        <p>Guerra de bombas para 2 a 4 amigos, en el navegador y sin instalar nada</p>
      </header>

      <div className="stage demo">
        <Demo />
      </div>

      <section className="panel play" aria-label="Jugar">
        <ProfileFields value={profile} onChange={saveProfile} />
        <div className="modes">
          <button onClick={() => go(`/sala/${newRoomCode()}`)}>
            <img src="/arte/modo-batalla.webp" width={768} height={576} alt="" />
            <strong>Batalla</strong>
            <small>2 a 4 jugadores</small>
          </button>
          <button onClick={() => go(`/sala/${newRoomCode()}?modo=campana`)}>
            <img src="/arte/modo-campana.webp" width={768} height={576} alt="" />
            <strong>Campaña</strong>
            <small>1 o 2 contra bots</small>
          </button>
        </div>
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
        {authEnabled && ready && !user && (
          <p className="hint">
            <Link href="/cuenta">Crea tu cuenta</Link> para guardar tus victorias, o <Link href="/cuenta?modo=entrar">inicia sesión</Link>
          </p>
        )}
      </section>

      <footer>
        <Link href="/cuenta">Tu perfil</Link>
        <Link href="/reglas">Cómo se juega</Link>
        <a href={REPO_URL}>Código en GitHub</a>
      </footer>
    </main>
  );
}
