import { PALETTE } from '@bb/engine';

// Valores públicos (no son secretos). Se configuran con las variables de .env.example
const isProd = process.env.NODE_ENV === 'production';
/** Servidor de salas, sin https://. En producción es la misma dirección que la web. */
export const partyHost = () => process.env.NEXT_PUBLIC_PARTY_HOST || (isProd ? location.host : '127.0.0.1:1998');
export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || (isProd ? 'https://bombardo.v3d1.com' : 'http://localhost:3010');
/** Cuentas (Supabase → Project Settings → API). Vacío: sin cuentas, todos juegan como invitados. */
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
export const SUPABASE_KEY = process.env.NEXT_PUBLIC_SUPABASE_KEY || '';

export const CONTACT_EMAIL = 'info@v3d1.com';
/** Última revisión de la privacidad y los términos: cámbiala al editarlos. */
export const LEGAL_UPDATED = '22 de diciembre de 2026';

export function isLocalHost(host: string) {
  return /^(localhost|127\.0\.0\.1|\[::1\]|192\.168\.|10\.)/.test(host);
}

/** El de los enemigos de la campaña. */
export const ENEMY_COLOR = '#7d8597';
/** Por equipos, todos visten el color del suyo: 1 es el rojo y 2 el azul. */
export const TEAMS = { 1: { name: 'rojo', color: PALETTE[0] }, 2: { name: 'azul', color: PALETTE[1] } } as const;

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const CODE_LENGTH = 5;

export function newRoomCode() {
  return Array.from(crypto.getRandomValues(new Uint32Array(CODE_LENGTH)), (n) => ALPHABET[n % ALPHABET.length]).join('');
}

export function normalizeCode(s: string) {
  return s.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, CODE_LENGTH);
}
