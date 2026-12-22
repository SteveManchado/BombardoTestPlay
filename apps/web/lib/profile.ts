export interface Profile {
  name: string;
  color: number;
}

const KEY = 'bb_profile_v1';
const SECRET = 'bb_secret_v1';

export function loadProfile(): Profile {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Profile>;
    return { name: typeof p.name === 'string' ? p.name : '', color: Number.isInteger(p.color) ? p.color! : 0 };
  } catch {
    return { name: '', color: 0 };
  }
}

export function saveProfile(p: Profile) {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    /* navegación privada: se juega igual, solo que no se recuerda */
  }
}

/** Tu llave en las salas. Es de esta pestaña: así puedes recargar sin perder el puesto, o jugar con dos pestañas. */
export function sessionSecret(): string {
  const fresh = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
  try {
    const saved = sessionStorage.getItem(SECRET);
    if (saved) return saved;
    const s = fresh();
    sessionStorage.setItem(SECRET, s);
    return s;
  } catch {
    return fresh();
  }
}
