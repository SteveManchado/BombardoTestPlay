'use client';

import { useState } from 'react';
import { COINS, GOALS, getItem, type Goal, type Metric } from '@bb/engine';
import { checkIn, claim } from '@/lib/auth';
import { hasSheet, isReady } from '@/lib/looks';
import { progressOf, today, useSaved } from '@/lib/profile';
import { Icon } from './bits';
import { ItemArt, Sprite } from './Look';
import { Banner, Coins, Nav, SignIn } from './Nav';

const FAMILIES: Record<Metric, readonly [name: string, one: string, many: string, icon: React.ComponentProps<typeof Icon>['kind']]> = {
  wins: ['Al podio', 'Gana tu primera batalla', 'Gana {n} batallas', 'trophy'],
  battles: ['Carne de cañón', 'Juega una batalla', 'Juega {n} batallas', 'battle'],
  points: ['Demolición', 'Consigue un punto', 'Consigue {n} puntos', 'medals'],
  level: ['Campaña', 'Supera el nivel 1 de la campaña', 'Supera el nivel {n} de la campaña', 'map'],
  days: ['Pasar lista', 'Recoge tu paga un día', 'Recoge tu paga {n} días', 'ready'],
  streak: ['Racha', 'Juega un día', 'Juega {n} días seguidos', 'fire'],
  owned: ['Arsenal', 'Consigue un cosmético', 'Consigue {n} cosméticos', 'chest'],
};
const METRICS = Object.keys(FAMILIES) as Metric[];

export const goalText = (g: Goal) => (g.goal === 1 ? FAMILIES[g.metric][1] : FAMILIES[g.metric][2].replace('{n}', g.goal.toLocaleString('es')));

export function Goals() {
  const me = useSaved();
  const { wallet } = me;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (action: Promise<string | null>) => {
    setBusy(true);
    setError(await action);
    setBusy(false);
  };
  const paid = wallet?.checkinOn === today();
  const alive = !!wallet?.streakOn && wallet.streakOn >= today(1);

  return (
    <main className="hall">
      <Nav />
      <Banner title="Retos" art={hasSheet('cartel-retos') ? 'cartel-retos' : null}>
        Juega, cumple metas y cobra monedas y cosméticos que no se venden
      </Banner>
      {!wallet && (
        <section className="panel">
          <p>Los premios se guardan en tu cuenta V3D1, así te siguen a cualquier dispositivo</p>
          <SignIn>Entrar o crear cuenta</SignIn>
        </section>
      )}
      {wallet && (
        <section className="panel daily" aria-label="Paga del día">
          <Icon kind="coin" size={56} />
          <div>
            <h2>Paga del día</h2>
            <p className="hint">
              Llevas {wallet.checkinDays} {wallet.checkinDays === 1 ? 'día' : 'días'}
              {alive && wallet.streak > 1 && ` · racha de ${wallet.streak} días jugando`}
            </p>
          </div>
          <button className="btn main" disabled={busy || paid} onClick={() => run(checkIn())}>
            {paid ? 'Vuelve mañana' : <>Cobrar {<Coins value={COINS.daily} />}</>}
          </button>
        </section>
      )}
      {error && (
        <p className="note" role="alert">
          {error}
        </p>
      )}
      <ul className="goals">
        {METRICS.map((metric, i) => {
          const family = GOALS.filter((g) => g.metric === metric);
          const [name, , , icon] = FAMILIES[metric];
          const done = family.filter((g) => wallet?.claimed.includes(g.id));
          const next = family.find((g) => !done.includes(g));
          const now = progressOf(me, metric);
          const prizes = next?.items.map((id) => getItem(id)!).filter(isReady) ?? [];
          const ready = !!wallet && !!next && now >= next.goal;
          return (
            <li key={metric} className="panel goal" data-ready={ready}>
              <header>
                {hasSheet('insignias') ? <Sprite sheet="insignias" cell={8 + i} size={52} /> : <Icon kind={icon} size={52} />}
                <div>
                  <h2>{name}</h2>
                  <span className="pips" aria-label={`${done.length} de ${family.length} cobrados`}>
                    {family.map((g) => (
                      <i key={g.id} data-on={done.includes(g)} />
                    ))}
                  </span>
                </div>
              </header>
              {next ? (
                <>
                  <p>{goalText(next)}</p>
                  <progress value={Math.min(1, now / next.goal)} aria-label="Avance" />
                  <p className="hint">
                    {Math.min(now, next.goal).toLocaleString('es')} de {next.goal.toLocaleString('es')}
                  </p>
                  <div className="prizes">
                    <Coins value={next.coins} />
                    {prizes.map((p) => (
                      <span key={p.id} title={p.name}>
                        {p.kind === 'title' ? <em>«{p.name}»</em> : <ItemArt item={p} color={me.color} size={44} />}
                      </span>
                    ))}
                  </div>
                  {ready && (
                    <button className="btn main" disabled={busy} onClick={() => run(claim(next.id))}>
                      Cobrar premio
                    </button>
                  )}
                </>
              ) : (
                <p>¡Completado! Cobraste todos los premios</p>
              )}
            </li>
          );
        })}
      </ul>
    </main>
  );
}
