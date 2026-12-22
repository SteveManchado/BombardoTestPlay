import { KINDS, getItem, type Look, type MatchRecord } from '@bb/engine';

/** Lo que hace falta para hablar con las cuentas V3D1. Sin la clave, no se guarda nada. */
export interface ResultsEnv {
  SUPABASE_URL?: string;
  /** Clave pública del proyecto (la misma que lleva la web). */
  SUPABASE_KEY?: string;
  /** Secreto: solo este servidor puede anotar resultados (ver supabase/schema.sql). */
  RESULTS_KEY?: string;
}

const TIMEOUT_MS = 8_000;
const RETRY_MS = [0, 1_000, 4_000];

const headers = (env: ResultsEnv, token?: string) => ({
  apikey: env.SUPABASE_KEY!,
  'content-type': 'application/json',
  ...(token ? { authorization: `Bearer ${token}` } : {}),
});

/** De quién es esta sesión, preguntándole a Supabase (null: no es válida). */
export async function whoIs(env: ResultsEnv, token: string): Promise<string | null> {
  if (!env.SUPABASE_URL || !env.SUPABASE_KEY) return null;
  const res = await fetch(`${env.SUPABASE_URL}/auth/v1/user`, { headers: headers(env, token), signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok) return null;
  const { id } = (await res.json()) as { id?: unknown };
  return typeof id === 'string' ? id : null;
}

/** Lo que lleva puesto una cuenta. Sale de Supabase, no de su navegador: nadie se viste con lo que no tiene. */
export async function lookOf(env: ResultsEnv, account: string): Promise<{ look: Look; open: boolean }> {
  const res = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/bombardo_look`, {
    method: 'POST',
    headers: headers(env),
    body: JSON.stringify({ uid: account }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`bombardo_look ${res.status}`);
  const row = (await res.json()) as { open?: boolean; equipped?: Record<string, unknown>; emotes?: unknown[] } | null;
  const worn = KINDS.filter((k) => k !== 'emote' && getItem(`${k}:${row?.equipped?.[k]}`)).map((k) => [k, row!.equipped![k]]);
  const emotes = (row?.emotes ?? []).filter((e): e is string => !!getItem(`emote:${e}`));
  return { look: { ...Object.fromEntries(worn), emotes }, open: row?.open === true };
}

/** Guarda los resultados. Repetirlo es seguro: cada persona cuenta una vez por partida. */
export async function saveResults(env: ResultsEnv, match: string, records: MatchRecord[]): Promise<boolean> {
  if (!env.SUPABASE_URL || !env.SUPABASE_KEY || !env.RESULTS_KEY) return false;
  const rows = records.map(({ account, ...r }) => ({ player: account, ...r }));
  for (const wait of RETRY_MS) {
    if (wait) await new Promise((r) => setTimeout(r, wait));
    try {
      const res = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/bombardo_save`, {
        method: 'POST',
        headers: headers(env),
        body: JSON.stringify({ secret: env.RESULTS_KEY, match_id: match, results: rows }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (res.ok) return true;
      console.error('No se guardaron los resultados', res.status, (await res.text()).slice(0, 300));
      if (res.status < 500 && res.status !== 429) return false;
    } catch (e) {
      console.error('No se guardaron los resultados', String(e));
    }
  }
  return false;
}
