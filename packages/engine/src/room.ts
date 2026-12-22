import { COLOR_COUNT, MODES, NAME_MAX, TEAM_MAX } from './constants';
import { ITEM_KINDS } from './field';
import { Match } from './match';
import { THEMES, type Mode, type Phase, type RoomView, type Settings, type Team } from './protocol';

/** Algo que el jugador no puede hacer ahora. El texto se le muestra tal cual. */
export class RuleError extends Error {}

export interface Member {
  /** Identificador secreto de su conexión: nunca se envía a los demás. */
  id: string;
  slot: number;
  name: string;
  color: number;
  team: Team;
  ready: boolean;
  online: boolean;
  /** Momento en que perdió la conexión. */
  goneAt: number;
}

const asMode = (mode: unknown): Mode => (Object.hasOwn(MODES, String(mode)) ? (mode as Mode) : 'pvp');

const DENSITIES = [0.1, 0.25, 0.5];

export function cleanText(text: unknown, max: number): string {
  return String(text ?? '')
    .replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e]/g, '')
    .trim()
    .slice(0, max);
}

/** Una sala: quién está, qué eligió el anfitrión y la partida en curso. */
export class Room {
  phase: Phase = 'lobby';
  mode: Mode = 'pvp';
  members: Member[] = [];
  hostId = '';
  settings: Settings = { theme: 'random', density: 0.25, items: [...ITEM_KINDS] };
  match: Match | null = null;

  constructor(readonly code: string) {}

  get max() {
    return MODES[this.mode].max;
  }

  member(id: string) {
    return this.members.find((m) => m.id === id);
  }

  private require(id: string) {
    const m = this.member(id);
    if (!m) throw new RuleError('No estás en esta sala');
    return m;
  }

  private requireHost(id: string) {
    this.require(id);
    if (id !== this.hostId) throw new RuleError('Solo el anfitrión puede hacer eso');
  }

  private requireLobby() {
    if (this.phase !== 'lobby') throw new RuleError('La partida ya empezó');
  }

  // ----- entrar y salir -----

  /** Entra a la sala, o vuelve a su puesto si ya estaba. La primera persona elige el modo. */
  join(id: string, name: unknown, color: unknown, mode: unknown): Member {
    const back = this.member(id);
    if (back) {
      back.online = true;
      return back;
    }
    if (!this.members.length) {
      this.reset();
      this.mode = asMode(mode);
      this.hostId = id;
    }
    if (this.phase === 'playing') throw new RuleError('La partida ya empezó: espera a que termine');
    if (this.members.length >= this.max) throw new RuleError('La sala está llena');
    let slot = 1;
    while (this.members.some((m) => m.slot === slot)) slot++;
    const m: Member = { id, slot, name: '', color: -1, team: this.mode === 'teams' ? this.smallTeam() : 0, ready: false, online: true, goneAt: 0 };
    this.members.push(m);
    this.members.sort((a, b) => a.slot - b.slot);
    this.dress(m, name, color);
    return m;
  }

  private teamSize(team: Team) {
    return this.members.filter((m) => m.team === team).length;
  }

  private smallTeam(): Team {
    return this.teamSize(2) < this.teamSize(1) ? 2 : 1;
  }

  private reset() {
    this.phase = 'lobby';
    this.match = null;
    this.settings = { theme: 'random', density: 0.25, items: [...ITEM_KINDS] };
  }

  offline(id: string, now: number) {
    const m = this.member(id);
    if (!m) return;
    m.online = false;
    m.goneAt = now;
  }

  leave(id: string): Member | null {
    const m = this.member(id);
    if (!m) return null;
    this.members = this.members.filter((x) => x !== m);
    if (this.hostId === id) this.hostId = (this.members.find((x) => x.online) ?? this.members[0])?.id ?? '';
    this.match?.remove(m.slot);
    this.settle();
    if (!this.members.length) this.reset();
    return m;
  }

  /** Saca a quienes llevan demasiado tiempo sin conexión. */
  sweep(now: number, graceMs: number): Member[] {
    return this.members
      .filter((m) => !m.online && now - m.goneAt >= graceMs)
      .map((m) => this.leave(m.id)!);
  }

  // ----- sala de espera -----

  /** Pone nombre y color; si el color ya lo tiene alguien, da el primero libre. */
  private dress(m: Member, name: unknown, color: unknown) {
    m.name = cleanText(name, NAME_MAX) || `Jugador ${m.slot}`.slice(0, NAME_MAX);
    const taken = new Set(this.members.filter((x) => x !== m).map((x) => x.color));
    const wanted = Number.isInteger(color) && (color as number) >= 0 && (color as number) < COLOR_COUNT ? (color as number) : 0;
    if (!taken.has(wanted)) m.color = wanted;
    else if (m.color < 0) m.color = Array.from({ length: COLOR_COUNT }, (_, i) => i).find((i) => !taken.has(i))!;
  }

  profile(id: string, name: unknown, color: unknown) {
    const m = this.require(id);
    this.requireLobby();
    this.dress(m, name, color);
  }

  ready(id: string, ready: unknown) {
    const m = this.require(id);
    this.requireLobby();
    m.ready = ready === true;
  }

  configure(id: string, s: Partial<Settings> | undefined) {
    this.requireHost(id);
    this.requireLobby();
    if (s?.theme === 'random' || THEMES.some((t) => t === s?.theme)) this.settings.theme = s!.theme!;
    if (s && DENSITIES.includes(s.density as number)) this.settings.density = s.density!;
    if (Array.isArray(s?.items)) this.settings.items = ITEM_KINDS.filter((k) => s.items!.includes(k));
  }

  setMode(id: string, mode: unknown) {
    this.requireHost(id);
    this.requireLobby();
    const next = asMode(mode);
    if (this.members.length > MODES[next].max) throw new RuleError(`Ese modo es para ${MODES[next].max} jugadores como mucho`);
    this.mode = next;
    // Sin huecos: los modos pequeños solo usan los primeros puestos
    this.members.forEach((m, i) => {
      m.slot = i + 1;
      m.team = next === 'teams' ? ((i % 2) + 1) as Team : 0;
    });
  }

  joinTeam(id: string, team: unknown) {
    const m = this.require(id);
    this.requireLobby();
    if (this.mode !== 'teams' || (team !== 1 && team !== 2) || m.team === team) return;
    if (this.teamSize(team) >= TEAM_MAX) throw new RuleError('Ese equipo está completo');
    m.team = team;
  }

  /** Por qué no se puede empezar todavía (null: ya se puede). */
  blocked(): string | null {
    if (this.mode !== 'coop' && this.members.length < 2) return 'Hacen falta al menos 2 jugadores';
    if (this.mode === 'teams' && Math.abs(this.teamSize(1) - this.teamSize(2)) > 1) return 'Los equipos están desparejos: que alguien se cambie';
    if (this.members.some((m) => m.id !== this.hostId && !m.ready)) return 'Faltan jugadores por estar listos';
    return null;
  }

  start(id: string, seed: number) {
    this.requireHost(id);
    this.requireLobby();
    const why = this.blocked();
    if (why) throw new RuleError(why);
    const { theme, density, items } = this.settings;
    this.match = new Match({
      mode: this.mode,
      seed,
      theme: theme === 'random' ? THEMES[seed % THEMES.length] : theme,
      density,
      items,
      players: this.members.map((m) => ({ slot: m.slot, team: m.team })),
    });
    this.phase = 'playing';
  }

  /** Después de una partida, todos vuelven a la sala de espera. */
  again(id: string) {
    this.requireHost(id);
    if (this.phase !== 'over') throw new RuleError('La partida no ha terminado');
    this.phase = 'lobby';
    this.match = null;
    for (const m of this.members) m.ready = false;
  }

  /** Avanza la partida un tick. Devuelve true si acaba de terminar. */
  advance(): boolean {
    if (this.phase !== 'playing' || !this.match) return false;
    this.match.advance();
    return this.settle();
  }

  private settle(): boolean {
    if (this.phase !== 'playing' || !this.match?.result) return false;
    this.phase = 'over';
    return true;
  }

  viewFor(id: string): RoomView {
    const me = this.require(id);
    const result = this.phase === 'over' ? this.match?.result : null;
    return {
      code: this.code,
      phase: this.phase,
      mode: this.mode,
      host: this.member(this.hostId)?.slot ?? 0,
      you: me.slot,
      max: this.max,
      settings: this.settings,
      players: this.members.map(({ slot, name, color, ready, online, team }) => ({ slot, name, color, ready, online, team })),
      result: result
        ? { ...result, scores: Object.fromEntries(this.match!.fighters.filter((f) => f.slot > 0).map((f) => [f.slot, f.score])) }
        : null,
    };
  }
}
