'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { authEnabled, fetchRanking, useAuth, type RankRow } from '@/lib/auth';
import { hasSheet } from '@/lib/looks';
import { Avatar, Title } from './Look';
import { Banner, Nav } from './Nav';
import { PlayerDialog } from './Player';

const PERIODS = [
  ['week', 'Esta semana'],
  ['all', 'De siempre'],
] as const;
const METRICS = [
  ['wins', 'Victorias'],
  ['points', 'Puntos'],
  ['battles', 'Batallas'],
  ['level', 'Campaña'],
] as const;
type Metric = (typeof METRICS)[number][0];

export function Ranking() {
  const { ready, user } = useAuth();
  const [period, setPeriod] = useState<'week' | 'all'>('week');
  const [metric, setMetric] = useState<Metric>('wins');
  const [rows, setRows] = useState<RankRow[] | null | 'error'>(null);
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    if (!ready || !authEnabled) return;
    let gone = false;
    setRows(null);
    fetchRanking(period, metric).then(
      (r) => !gone && setRows(r),
      () => !gone && setRows('error'),
    );
    return () => {
      gone = true;
    };
  }, [ready, user?.id, period, metric]);

  return (
    <main className="hall">
      <Nav />
      <Banner title="Ranking" art={hasSheet('cartel-ranking') ? 'cartel-ranking' : null}>
        Solo cuentan las batallas contra otras personas. El de la semana empieza de cero cada lunes
      </Banner>
      <section className="panel" aria-label="Clasificación">
        <div className="tabs" role="group" aria-label="Periodo">
          {PERIODS.map(([k, name]) => (
            <button
              key={k}
              type="button"
              aria-pressed={k === period}
              onClick={() => {
                setPeriod(k);
                if (k === 'week' && metric === 'level') setMetric('wins');
              }}
            >
              {name}
            </button>
          ))}
        </div>
        <div className="tabs" role="group" aria-label="Ordenar por">
          {METRICS.filter(([k]) => period === 'all' || k !== 'level').map(([k, name]) => (
            <button key={k} type="button" aria-pressed={k === metric} onClick={() => setMetric(k)}>
              {name}
            </button>
          ))}
        </div>
        {rows === null && <p role="status">Contando bajas…</p>}
        {rows === 'error' && <p className="note">No se pudo traer el ranking, inténtalo de nuevo en un momento</p>}
        {Array.isArray(rows) && !rows.length && <p>Todavía no hay nadie aquí: el primer puesto está libre</p>}
        {Array.isArray(rows) && (
          <ol className="ranking">
            {rows.map((r, i) => {
              const body = (
                <>
                  <b data-place={r.place}>{r.place}</b>
                  <Avatar outfit={r.equipped} color={r.color} size={48} />
                  <span>
                    <strong>
                      {r.username}
                      {r.me && ' (tú)'}
                    </strong>
                    <Title outfit={r.equipped} />
                  </span>
                  <strong>{r.value.toLocaleString('es')}</strong>
                </>
              );
              return (
                <li key={r.uid ?? `${r.tag}${i}`} data-me={r.me}>
                  {r.uid ? (
                    <button type="button" onClick={() => setOpen(r.uid)} aria-label={`Ver el perfil de ${r.username}`}>
                      {body}
                    </button>
                  ) : (
                    <div>{body}</div>
                  )}
                </li>
              );
            })}
          </ol>
        )}
        {ready && !user && (
          <p className="hint">
            <Link href="/cuenta">Entra con tu cuenta</Link> para aparecer aquí
          </p>
        )}
      </section>
      {open && <PlayerDialog uid={open} onClose={() => setOpen(null)} />}
    </main>
  );
}
