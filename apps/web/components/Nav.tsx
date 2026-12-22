'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { GOALS } from '@bb/engine';
import { authEnabled, useAuth } from '@/lib/auth';
import { artUrl } from '@/lib/looks';
import { progressOf, today, useSaved, type Saved } from '@/lib/profile';
import { Icon } from './bits';

export const PLACES = [
  ['/tienda', 'Tienda', 'shop'],
  ['/retos', 'Retos', 'chest'],
  ['/ranking', 'Ranking', 'podium'],
  ['/cuenta', 'Perfil', 'helmet'],
] as const;

/** Hay un premio esperando: el de hoy o el de algún reto. */
export const hasPrize = (me: Saved) =>
  !!me.wallet && (me.wallet.checkinOn !== today() || GOALS.some((g) => !me.wallet!.claimed.includes(g.id) && progressOf(me, g.metric) >= g.goal));

export function Coins({ value }: { value: number }) {
  return (
    <span className="coins">
      <Icon kind="coin" size={28} /> {value.toLocaleString('es')}
      <span className="sr"> monedas</span>
    </span>
  );
}

/** Ya entró, pero sus datos todavía vienen en camino: no hay que tratarlo como invitado. */
export function useLoadingAccount(): boolean {
  const { ready, user, setup, error } = useAuth();
  const { wallet } = useSaved();
  return authEnabled && !error && !wallet && (!ready || (!!user && !setup));
}

/** Lo que ve quien no tiene la cuenta abierta donde hace falta. */
export function SignIn({ children }: { children: React.ReactNode }) {
  const { user, error } = useAuth();
  const loading = useLoadingAccount();
  if (loading) return <p role="status">Cargando tu cuenta…</p>;
  if (user && error) return <p className="note">No se pudo traer tu cuenta, recarga la página para intentarlo de nuevo</p>;
  return (
    <Link className="btn main" href="/cuenta">
      {children}
    </Link>
  );
}

/** Los accesos a tienda, retos, ranking y perfil. */
export function Hub() {
  const me = useSaved();
  const path = usePathname();
  return (
    <nav className="hub" aria-label="Secciones">
      {PLACES.map(([href, name, icon]) => (
        <Link key={href} href={href} aria-current={path === href ? 'page' : undefined}>
          <Icon kind={icon} size={36} />
          {name}
          {href === '/retos' && hasPrize(me) && <b title="Tienes premios por cobrar" />}
        </Link>
      ))}
    </nav>
  );
}

/** Cabecera de las páginas que no son la portada ni la sala. */
export function Nav() {
  const { wallet } = useSaved();
  return (
    <header className="nav">
      <Link href="/" className="brand">
        <img src="/arte/logo.webp" width={960} height={235} alt="Bombardo, volver al inicio" />
      </Link>
      <Hub />
      {wallet && <Coins value={wallet.coins} />}
    </header>
  );
}

/** El título de una sección, con su cartel cuando exista. */
export function Banner({ title, art, children }: { title: string; art: string | null; children: React.ReactNode }) {
  return (
    <header className="panel banner" data-art={!!art} style={art ? ({ '--art': `url('${artUrl(art)}')` } as React.CSSProperties) : undefined}>
      <h1>{title}</h1>
      <p>{children}</p>
    </header>
  );
}
