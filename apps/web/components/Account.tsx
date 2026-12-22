'use client';

import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import {
  accountName,
  authEnabled,
  finishSetup,
  googleEnabled,
  saveCard,
  sendReset,
  signIn,
  signInWithGoogle,
  signOut,
  signUp,
  updatePassword,
  useAuth,
} from '@/lib/auth';
import { saveProfile, useSaved, type Wallet } from '@/lib/profile';
import { Icon, NameField } from './bits';
import { ColorFields } from './Colors';
import { PlayerCard, Soldier } from './Look';
import { Nav, useLoadingAccount } from './Nav';
import { ShareProfile, usePlayer } from './Player';

type Note = { text: string; good?: boolean } | null;

export function Account() {
  const me = useSaved();
  const { setup } = useAuth();
  const loading = useLoadingAccount();
  const s = me.stats;
  return (
    <main className="hall narrow">
      <Nav />
      <div className="account">
        {setup && <Setup />}
        {!setup && me.wallet && <Mine wallet={me.wallet} />}
        {loading && (
          <p className="panel" role="status">
            Cargando tu cuenta…
          </p>
        )}
        {!setup && !me.wallet && !loading && (
          <section className="panel" aria-label="Tu perfil">
            <header className="who">
              <Soldier color={me.color} cheer size={96} />
              <h1>{me.name.trim() || 'Recluta sin nombre'}</h1>
            </header>
            <NameField value={me.name} onChange={(name) => saveProfile({ name })} />
            <ColorFields />
            <dl className="record">
              <Stat icon="battle" label="Batallas" value={s.battles} />
              <Stat icon="trophy" label="Victorias" value={s.wins} />
              <Stat icon="medals" label="Puntos" value={s.points} />
              <Stat icon="campaign" label="Campañas superadas" value={`${s.cleared} de ${s.campaigns}`} />
              <Stat icon="map" label="Nivel más alto" value={s.level} />
            </dl>
          </section>
        )}
        <Access />
        <Link className="btn" href="/">
          Volver al inicio
        </Link>
      </div>
    </main>
  );
}

/** Tu ficha tal como la ven los demás, y lo que puedes cambiar de ella. */
function Mine({ wallet }: { wallet: Wallet }) {
  const me = useSaved();
  const player = usePlayer(me.account);
  const [bio, setBio] = useState(wallet.bio);
  const [error, setError] = useState<string | null>(null);
  const save = async (patch: Parameters<typeof saveCard>[0]) => setError(await saveCard(patch));
  return (
    <>
      {player && (
        <PlayerCard
          player={{ ...player, username: me.name.trim() || 'Jugador', color: me.color, equipped: wallet.equipped, stats: me.stats, bio: wallet.bio }}
        >
          <div className="actions">
            <Link className="btn main" href="/tienda">
              Cambiar mi aspecto
            </Link>
            {wallet.open && <ShareProfile id={player.id} />}
          </div>
        </PlayerCard>
      )}
      <section className="panel" aria-label="Editar tu perfil">
        <h2>Editar perfil</h2>
        <NameField value={me.name} onChange={(name) => saveProfile({ name })} />
            <ColorFields />
        <form
          className="join"
          onSubmit={(e) => {
            e.preventDefault();
            void save({ bio });
          }}
        >
          <label className="field">
            Preséntate
            <input value={bio} maxLength={120} placeholder="Una frase que verán los demás" onChange={(e) => setBio(e.target.value)} />
          </label>
          <button className="btn" disabled={bio.trim() === wallet.bio}>
            Guardar
          </button>
        </form>
        <label className="check">
          <input type="checkbox" checked={wallet.open} onChange={(e) => void save({ open: e.target.checked })} />
          <span>
            Perfil público
            <small>Cualquiera puede abrir tu ficha. Si lo apagas, en el ranking solo se ven tu nombre, tu aspecto y tu puesto</small>
          </span>
        </label>
        {error && (
          <p className="note" role="alert">
            {error}
          </p>
        )}
      </section>
    </>
  );
}

/** Quien ya tenía cuenta por otro juego solo elige cómo se verá en este. */
function Setup() {
  const { user } = useAuth();
  const me = useSaved();
  const [name, setName] = useState(() => me.name || (user ? accountName(user) : ''));
  return (
    <section className="panel" aria-label="Termina tu perfil">
      <header className="who">
        <Soldier color={me.color} cheer size={96} />
        <h1>Termina tu perfil de Bombardo</h1>
      </header>
      <p>Tu cuenta V3D1 ya existe, así que no hay que registrarse otra vez. Solo elige cómo te llamas en este juego. Los colores de tu uniforme los cambias después, aquí mismo</p>
      <form
        className="access"
        onSubmit={(e) => {
          e.preventDefault();
          void finishSetup({ name: name.trim() || 'Jugador' });
        }}
      >
        <NameField value={name} onChange={setName} />
        <button className="btn main">Guardar mi perfil</button>
      </form>
    </section>
  );
}

function Stat({ icon, label, value }: { icon: React.ComponentProps<typeof Icon>['kind']; label: string; value: React.ReactNode }) {
  return (
    <div>
      <Icon kind={icon} size={40} />
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

function Access() {
  const { user, ready, error } = useAuth();
  const [mode, setMode] = useState<'in' | 'up'>('up');
  const [email, setEmail] = useState('');
  const [pass, setPass] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<Note>(null);
  const [resetting, setResetting] = useState(false);
  const [google, setGoogle] = useState(false);

  useEffect(() => {
    const query = new URLSearchParams(location.search);
    setResetting(query.has('reset'));
    if (query.get('modo') === 'entrar') setMode('in');
    const failed = query.get('error_description') ?? new URLSearchParams(location.hash.slice(1)).get('error_description');
    if (failed) setNote({ text: 'El enlace ya no sirve o caducó, pide uno nuevo' });
    if (authEnabled) void googleEnabled().then(setGoogle);
  }, []);

  const run = async (action: () => Promise<Note>) => {
    setBusy(true);
    setNote(null);
    setNote(await action().catch(() => ({ text: 'No hay conexión con las cuentas, inténtalo de nuevo' })));
    setBusy(false);
  };
  const fail = (text: string | null): Note => (text ? { text } : null);
  const message = note && (
    <p className="note" data-good={!!note.good} role="status">
      {note.text}
    </p>
  );

  if (!authEnabled) {
    return (
      <section className="panel">
        <h2>Juegas como invitado</h2>
        <p>Tu marcador se guarda en este navegador. Muy pronto podrás crear una cuenta para llevarlo a todas partes</p>
      </section>
    );
  }
  if (!ready) {
    return (
      <section className="panel">
        <p role="status">Buscando tu sesión…</p>
      </section>
    );
  }
  if (user) {
    const change = (e: FormEvent) => {
      e.preventDefault();
      void run(async () => {
        const bad = await updatePassword(pass);
        if (bad) return { text: bad };
        setPass('');
        setResetting(false);
        history.replaceState(null, '', '/cuenta');
        return { text: 'Contraseña cambiada', good: true };
      });
    };
    return (
      <section className="panel">
        <h2>Tu cuenta V3D1</h2>
        <p>
          Entraste como <strong className="mail">{user.email}</strong>. Es la misma en todos los juegos de V3D1, y tu perfil de Bombardo te
          sigue a cualquier dispositivo
        </p>
        {resetting && (
          <form className="access" onSubmit={change}>
            <label className="field">
              Contraseña nueva
              <input
                type="password"
                required
                minLength={6}
                autoComplete="new-password"
                value={pass}
                onChange={(e) => setPass(e.target.value)}
              />
            </label>
            <button className="btn main" disabled={busy}>
              Guardar contraseña
            </button>
          </form>
        )}
        {message}
        {error && <p className="note">No se pudo guardar tu perfil, se intentará de nuevo con el próximo cambio</p>}
        <button className="btn" disabled={busy} onClick={() => run(async () => (await signOut(), null))}>
          Cerrar sesión
        </button>
      </section>
    );
  }

  const enter = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => {
      if (mode === 'in') return fail(await signIn(email.trim(), pass));
      const r = await signUp(email.trim(), pass);
      return r.confirm ? { text: 'Te enviamos un correo: ábrelo para confirmar tu cuenta', good: true } : fail(r.error);
    });
  };
  const forgot = () => {
    if (!email.trim()) return setNote({ text: 'Escribe tu correo y vuelve a tocar el enlace' });
    void run(async () => {
      const bad = await sendReset(email.trim());
      return bad ? { text: bad } : { text: 'Si ese correo tiene cuenta, te llegará un enlace para cambiar la contraseña', good: true };
    });
  };
  return (
    <section className="panel">
      <h2>{mode === 'up' ? 'Crea tu cuenta V3D1' : 'Entra con tu cuenta V3D1'}</h2>
      <p>
        {mode === 'up'
          ? 'Una sola cuenta para todos los juegos de V3D1. ¿Ya juegas ParesPeste con cuenta? Es la misma: toca «Ya tengo cuenta»'
          : 'Usa el mismo correo y la misma contraseña que en ParesPeste. Lo que juegues con tu sesión abierta queda en tu marcador'}
      </p>
      <form className="access" onSubmit={enter}>
        <label className="field">
          Correo
          <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="field">
          Contraseña
          <input
            type="password"
            required
            minLength={6}
            autoComplete={mode === 'in' ? 'current-password' : 'new-password'}
            value={pass}
            onChange={(e) => setPass(e.target.value)}
          />
        </label>
        <button className="btn main" disabled={busy}>
          {busy ? 'Un momento…' : mode === 'up' ? 'Crear cuenta' : 'Iniciar sesión'}
        </button>
        {mode === 'up' && (
          <p className="hint">
            Al crear tu cuenta aceptas los <Link href="/terminos">términos de uso</Link> y la{' '}
            <Link href="/privacidad">política de privacidad</Link>. Tu marcador empieza de cero: lo jugado como invitado no se suma
          </p>
        )}
      </form>
      {google && (
        <button className="btn" disabled={busy} onClick={() => run(async () => fail(await signInWithGoogle()))}>
          Continuar con Google
        </button>
      )}
      {message}
      <div className="switch">
        <button
          className="btn quiet"
          onClick={() => {
            setMode(mode === 'up' ? 'in' : 'up');
            setNote(null);
          }}
        >
          {mode === 'up' ? 'Ya tengo cuenta' : 'Crear una cuenta'}
        </button>
        {mode === 'in' && (
          <button className="btn quiet" disabled={busy} onClick={forgot}>
            Olvidé mi contraseña
          </button>
        )}
      </div>
    </section>
  );
}
