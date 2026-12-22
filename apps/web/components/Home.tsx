'use client';

import Link from 'next/link';
import { useState } from 'react';
import { authEnabled, useAuth } from '@/lib/auth';
import { CODE_LENGTH, newRoomCode, normalizeCode } from '@/lib/config';
import { saveProfile, useSaved } from '@/lib/profile';
import { NameField } from './bits';
import { Demo } from './Demo';
import { Hub } from './Nav';

export function Home({ children }: { children?: React.ReactNode }) {
  const profile = useSaved();
  const { user, ready, setup } = useAuth();
  const [code, setCode] = useState('');

  const go = (path: string) => {
    // aunque no escribas nada, ya elegiste jugar así: la sala no te lo vuelve a preguntar
    if (!profile.name.trim()) saveProfile({ name: 'Jugador' });
    // carga completa: todas las salas son la misma página estática y leen el código de la dirección
    location.assign(path);
  };

  return (
    <main className="home">
      <header>
        <h1>
          <img className="logo" src="/arte/logo.webp" width={960} height={235} alt="Bombardo" />
        </h1>
        <p>Guerra de bombas para 2 a 8 amigos, en el navegador y sin instalar nada</p>
        <Hub />
      </header>

      <div className="stage demo">
        <Demo />
      </div>

      <section className="panel play" aria-label="Jugar">
        <NameField value={profile.name} onChange={(name) => saveProfile({ name })} />
        <div className="modes">
          <button onClick={() => go(`/sala/${newRoomCode()}?modo=batalla`)}>
            <img src="/arte/modo-batalla.webp" width={768} height={576} alt="" />
            <strong>Batalla</strong>
            <small>2 a 4 jugadores</small>
          </button>
          <button onClick={() => go(`/sala/${newRoomCode()}?modo=campana`)}>
            <img src="/arte/modo-campana.webp" width={768} height={576} alt="" />
            <strong>Campaña</strong>
            <small>1 o 2, por niveles</small>
          </button>
          <button className="wide" onClick={() => go(`/sala/${newRoomCode()}?modo=guerra`)}>
            <img src="/arte/modo-guerra.webp" width={1024} height={256} alt="" />
            <strong>Guerra</strong>
            <small>Hasta 8 jugadores: todos contra todos o 4 contra 4</small>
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
            <Link href="/cuenta">Crea tu cuenta V3D1</Link> para ganar monedas y salir en el ranking, o{' '}
            <Link href="/cuenta?modo=entrar">inicia sesión</Link>
          </p>
        )}
        {setup && (
          <p className="note" data-good>
            Ya entraste con tu cuenta V3D1, <Link href="/cuenta">termina tu perfil de Bombardo</Link>
          </p>
        )}
      </section>

      {children}

      <footer>
        <Link href="/reglas">Cómo se juega</Link>
        <Link href="/privacidad">Privacidad</Link>
        <Link href="/terminos">Términos</Link>
      </footer>
    </main>
  );
}
