import { asColors, pickColor, type Colors } from './colors';
import { HOST_IDLE_SECONDS, MIN_MATCH_TICKS, MODES, NAME_MAX, OVER_SECONDS, TEAM_MAX, WATCHERS_MAX } from './constants';
import { canEmote, type Look } from './cosmetics';
import { ITEM_KINDS } from './field';
import { Match, type MatchResult } from './match';
import { THEMES, type Mode, type Phase, type RoomView, type Settings, type Team } from './protocol';

/** Algo que el jugador no puede hacer ahora. El texto se le muestra tal cual. */
export class RuleError extends Error {}
/** No hay nadie en la sala y no pidió crearla. */
export class EmptyRoomError extends RuleError {}

export interface Member {
  /** Identificador secreto de su conexión: nunca se envía a los demás. */
  id: string;
  slot: number;
  name: string;
  /** El que lleva en esta sala. */
  color: string;
  /** Los que eligió. */
  colors: Colors;
  team: Team;
  ready: boolean;
  online: boolean;
  /** Momento en que perdió la conexión. */
  goneAt: number;
  bot: boolean;
  /** Su cuenta V3D1, ya comprobada por el servidor (null: invitado). */
  account: string | null;
  look: Look;
  /** Su perfil es público. */
  open: boolean;
}

/** Mira la partida, o espera un puesto. */
interface Watcher {
  name: unknown;
  colors: Colors;
  account: string | null;
  look: Look;
  open: boolean;
}
const GUEST = { account: null, look: {}, open: false };

/** El resultado de una persona con cuenta, listo para guardarse. */
export interface MatchRecord {
  account: string;
  mode: Mode;
  won: boolean;
  points: number;
  /** Nivel superado en la campaña (0: ninguno). */
  level: number;
}

const asMode = (mode: unknown): Mode => (Object.hasOwn(MODES, String(mode)) ? (mode as Mode) : 'pvp');

const DENSITIES = [0.1, 0.25, 0.5];
const BOT_NAMES = ['Chispa', 'Mecha', 'Trueno', 'Petardo', 'Pólvora', 'Cañón', 'Tizón', 'Humo'];

export function cleanText(text: unknown, max: number): string {
  if (typeof text !== 'string') return '';
  const clean = text.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e]/g, '').trim();
  // por letras enteras: cortar por unidades partiría un emoji en dos
  return [...clean].slice(0, max).join('').trim();
}

/** Una sala: quién está, qué eligió el anfitrión y la partida en curso. */
export class Room {
  phase: Phase = 'lobby';
  mode: Mode = 'pvp';
  members: Member[] = [];
  hostId = '';
  settings: Settings = { theme: 'random', density: 0.25, items: [...ITEM_KINDS] };
  match: Match | null = null;
  level = 1;

  private watchers = new Map<string, Watcher>();
  private banned = new Set<string>();
  private records: MatchRecord[] = [];
  /** La partida la empezaron al menos dos personas distintas. */
  private contest = false;
  /** Desde cuándo se espera: la revancha, o a un anfitrión que no empieza. */
  private waitingSince = 0;

  constructor(readonly code: string) {}

  get max() {
    return MODES[this.mode].max;
  }

  get humans() {
    return this.members.filter((m) => !m.bot);
  }

  member(id: string) {
    return this.members.find((m) => !m.bot && m.id === id);
  }

  /** Está dentro: juega, mira o espera puesto. */
  has(id: string) {
    return !!this.member(id) || this.watchers.has(id);
  }

  get empty() {
    return !this.humans.length && !this.watchers.size;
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

  /**
   * Entra a la sala, o vuelve a su puesto si ya estaba. Quien la crea elige el modo. Si hay una
   * partida en curso o no quedan puestos, se queda mirando (null) y entra en cuanto se pueda.
   */
  join(id: string, name: unknown, colors: Colors, mode: unknown, create = false): Member | null {
    const back = this.member(id);
    if (back) {
      back.online = true;
      // quizá pasó por su perfil y se cambió el nombre o los colores
      if (this.phase === 'lobby' && !back.ready) this.dress(back, name, colors);
      return back;
    }
    if (this.watchers.has(id)) return null;
    if (this.banned.has(id)) throw new RuleError('El anfitrión te sacó de esta sala');
    if (this.empty) {
      if (!create) throw new EmptyRoomError('No hay nadie en esta sala');
      this.reset();
      this.mode = asMode(mode);
      this.hostId = id;
    }
    const who = { name, colors, ...GUEST };
    if (this.phase === 'lobby' && this.hasSeat()) return this.seat(id, who);
    if (this.watchers.size >= WATCHERS_MAX) throw new RuleError('La sala está llena');
    this.watchers.set(id, who);
    return null;
  }

  /** Queda un puesto libre, o uno de un bot que se puede ceder. */
  private hasSeat() {
    return this.humans.length < this.max;
  }

  private seat(id: string, { name, colors, ...identity }: Watcher, bot = false): Member {
    const spare = this.members.length >= this.max && this.members.filter((m) => m.bot).at(-1);
    if (spare) this.members = this.members.filter((m) => m !== spare);
    let slot = 1;
    while (this.members.some((m) => m.slot === slot)) slot++;
    const team = this.mode === 'teams' ? this.smallTeam() : 0;
    const m: Member = { id, slot, name: '', color: '', colors, team, ready: bot, online: true, goneAt: 0, bot, ...identity };
    this.members.push(m);
    this.members.sort((a, b) => a.slot - b.slot);
    this.dress(m, name, colors);
    return m;
  }

  /** Quienes esperaban ocupan los puestos libres, en orden de llegada. */
  private promote() {
    for (const [id, who] of this.watchers) {
      if (!this.hasSeat()) return;
      this.watchers.delete(id);
      this.seat(id, who);
    }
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
    this.members = [];
    this.level = 1;
    this.waitingSince = 0;
    this.banned.clear();
    this.settings = { theme: 'random', density: 0.25, items: [...ITEM_KINDS] };
  }

  offline(id: string, now: number) {
    // Quien solo mira no guarda puesto
    if (this.watchers.delete(id)) return;
    const m = this.member(id);
    if (!m) return;
    m.online = false;
    m.goneAt = now;
  }

  leave(id: string): Member | null {
    this.watchers.delete(id);
    const m = this.member(id);
    if (!m) return null;
    // Irse a media partida cuenta como derrota: si no, bastaría con salirse para no perder
    if (this.phase === 'playing' && this.match!.tick >= 0 && (this.contest || this.mode === 'coop')) this.note(m, false);
    this.members = this.members.filter((x) => x !== m);
    if (!this.humans.length) {
      const waiting = this.watchers.size > 0;
      this.reset();
      if (waiting) this.promote();
    } else {
      this.match?.remove(m.slot);
      this.settle();
      if (this.phase === 'lobby') this.promote();
    }
    if (!this.member(this.hostId)) this.hostId = (this.humans.find((x) => x.online) ?? this.humans[0])?.id ?? '';
    return m;
  }

  /** Saca a quienes llevan demasiado tiempo sin conexión. */
  sweep(now: number, graceMs: number): Member[] {
    return this.humans.filter((m) => !m.online && now - m.goneAt >= graceMs).map((m) => this.leave(m.id)!);
  }

  /** El anfitrión saca a un bot o a una persona. Devuelve a quién sacó. */
  kick(id: string, slot: unknown): Member {
    this.requireHost(id);
    if (this.phase === 'playing') throw new RuleError('Espera a que termine la partida');
    const m = this.members.find((x) => x.slot === slot);
    if (!m || m.id === id) throw new RuleError('Ese puesto está libre');
    if (m.bot) this.members = this.members.filter((x) => x !== m);
    else {
      this.leave(m.id);
      this.banned.add(m.id);
    }
    return m;
  }

  // ----- sala de espera -----

  /** Pone nombre y color. Los bots se cambian el suyo si se parece al de una persona. */
  private dress(m: Member, name: unknown, colors: Colors) {
    m.name = cleanText(name, NAME_MAX) || `Jugador ${m.slot}`.slice(0, NAME_MAX);
    m.colors = colors;
    const worn = (list: Member[]) => list.filter((x) => x !== m).map((x) => x.color);
    m.color = pickColor(colors, worn(m.bot ? this.members : this.humans));
    if (m.bot) return;
    for (const bot of this.members.filter((x) => x.bot)) {
      bot.color = pickColor({ color: bot.color, second: bot.color }, this.members.filter((x) => x !== bot).map((x) => x.color));
    }
  }

  profile(id: string, name: unknown, colors: Colors) {
    const m = this.require(id);
    this.requireLobby();
    this.dress(m, name, colors);
  }

  /** Listo para empezar o, al terminar una partida, para la revancha. */
  ready(id: string, ready: unknown) {
    const m = this.require(id);
    if (this.phase === 'playing') throw new RuleError('La partida ya empezó');
    m.ready = ready === true;
  }

  addBot(id: string) {
    this.requireHost(id);
    this.requireLobby();
    if (this.members.length >= this.max) throw new RuleError('No quedan puestos libres');
    const name = BOT_NAMES.find((n) => !this.members.some((m) => m.name === n));
    this.seat('', { name, colors: asColors(null, null), ...GUEST }, true);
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
    const { max } = MODES[next];
    const { humans } = this;
    if (humans.length > max) throw new RuleError(`Ese modo es para ${max} jugadores como mucho`);
    // Si no caben todos, los que sobran son bots
    const bots = this.members.filter((m) => m.bot).slice(0, max - humans.length);
    this.members = this.members.filter((m) => !m.bot || bots.includes(m));
    if (next !== this.mode) this.level = 1;
    this.mode = next;
    // Sin huecos: los modos pequeños solo usan los primeros puestos
    this.members.forEach((m, i) => {
      m.slot = i + 1;
      m.team = next === 'teams' ? (((i % 2) + 1) as Team) : 0;
    });
    this.promote();
  }

  joinTeam(id: string, team: unknown) {
    const m = this.require(id);
    this.requireLobby();
    if (this.mode !== 'teams' || (team !== 1 && team !== 2) || m.team === team) return;
    if (this.teamSize(team) >= TEAM_MAX) {
      // Un bot de ese equipo cambia de lado para dejarle el sitio
      const bot = this.members.find((x) => x.bot && x.team === team);
      if (!bot) throw new RuleError('Ese equipo está completo');
      bot.team = m.team;
    }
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
    this.begin(seed);
  }

  private begin(seed: number) {
    const { theme, density, items } = this.settings;
    this.match = new Match({
      mode: this.mode,
      seed,
      // En la campaña cada nivel tiene su mapa
      theme: theme !== 'random' ? theme : THEMES[(this.mode === 'coop' ? this.level - 1 : seed) % THEMES.length],
      density,
      items,
      players: this.members.map((m) => ({ slot: m.slot, team: m.team, bot: m.bot })),
      shuffle: this.mode !== 'coop',
      level: this.level,
    });
    this.phase = 'playing';
    this.waitingSince = 0;
    // La misma cuenta en dos pestañas es una sola persona
    this.contest = new Set(this.humans.map((m) => m.account ?? m.id)).size > 1;
    for (const m of this.members) m.ready = m.bot;
  }

  // ----- al terminar -----

  /** Sube de nivel si se superó, y todos vuelven a la sala de espera. */
  private toLobby() {
    if (this.match?.result?.reason === 'cleared') this.level++;
    this.phase = 'lobby';
    this.match = null;
    this.waitingSince = 0;
    this.promote();
  }

  again(id: string) {
    this.requireHost(id);
    if (this.phase !== 'over') throw new RuleError('La partida no ha terminado');
    this.toLobby();
    for (const m of this.humans) m.ready = false;
  }

  /** Empieza la revancha si todos los presentes la pidieron. Devuelve si empezó. */
  rematch(seed: number): boolean {
    const here = this.humans.filter((m) => m.online);
    if (this.phase !== 'over' || !here.length || !here.every((m) => m.ready)) return false;
    this.toLobby();
    // Quien miraba entra jugando, y quien se cortó conserva el puesto
    for (const m of this.members) m.ready = true;
    if (this.blocked()) return false;
    this.begin(seed);
    return true;
  }

  /** El anfitrión hizo algo: sigue ahí. */
  touch(id: string) {
    if (id === this.hostId && this.phase === 'lobby') this.waitingSince = 0;
  }

  /** Una vez por segundo: nadie se queda atascado esperando a otro. Devuelve si algo cambió y el aviso. */
  idle(now: number): { notice?: string } | null {
    const waiting = this.phase === 'over' || (this.phase === 'lobby' && this.humans.length > 1 && !this.blocked());
    if (!waiting) {
      this.waitingSince = 0;
      return null;
    }
    this.waitingSince ||= now;
    const secs = (now - this.waitingSince) / 1000;
    if (this.phase === 'over') {
      if (secs < OVER_SECONDS) return null;
      this.toLobby();
      return {};
    }
    const next = this.humans.find((m) => m.online && m.id !== this.hostId);
    if (secs < HOST_IDLE_SECONDS || !next) return null;
    const before = this.member(this.hostId)!;
    before.ready = false;
    this.hostId = next.id;
    this.waitingSince = 0;
    return { notice: `${before.name} no responde: ahora el anfitrión es ${next.name}` };
  }

  /** Avanza la partida un tick. Devuelve true si acaba de terminar. */
  advance(): boolean {
    if (this.phase !== 'playing' || !this.match) return false;
    this.match.advance();
    return this.settle();
  }

  private settle(): boolean {
    const result = this.match?.result;
    if (this.phase !== 'playing' || !result) return false;
    this.phase = 'over';
    if (this.counts(result)) for (const m of this.humans) this.note(m, this.won(m, result));
    return true;
  }

  // ----- resultados -----

  /** Un duelo contra puros bots, o uno que se vació enseguida, no suma. */
  private counts(result: MatchResult) {
    if (this.mode === 'coop') return true;
    return this.contest && !(result.reason === 'abandoned' && this.match!.tick < MIN_MATCH_TICKS);
  }

  private won(m: Member, { winner }: MatchResult) {
    return winner === 'team' || winner === m.slot || (winner === 'red' && m.team === 1) || (winner === 'blue' && m.team === 2);
  }

  private note(m: Member, won: boolean) {
    const { account } = m;
    // Con la misma cuenta en dos puestos solo cuenta el primero
    if (!account || this.humans.find((x) => x.account === account) !== m) return;
    const points = this.match!.fighter(m.slot)?.score ?? 0;
    this.records.push({ account, mode: this.mode, won, points, level: won && this.mode === 'coop' ? this.level : 0 });
  }

  /** El servidor comprobó de quién es esta conexión y qué lleva puesto. */
  identify(id: string, account: string, look: Look = {}, open = false) {
    const who = this.member(id) ?? this.watchers.get(id);
    if (who) Object.assign(who, { account, look, open });
  }

  /** Su puesto, si puede usar esa reacción ahora. */
  emote(id: string, key: unknown): number | null {
    const m = this.member(id);
    return m && this.phase !== 'lobby' && canEmote(m.look, key) ? m.slot : null;
  }

  /** Entrega, una sola vez, los resultados que faltan por guardar. */
  takeRecords(): MatchRecord[] {
    return this.records.splice(0);
  }

  viewFor(id: string): RoomView {
    if (!this.has(id)) throw new RuleError('No estás en esta sala');
    const result = this.phase === 'over' ? this.match?.result : null;
    return {
      code: this.code,
      phase: this.phase,
      mode: this.mode,
      host: this.member(this.hostId)?.slot ?? 0,
      you: this.member(id)?.slot ?? 0,
      max: this.max,
      settings: this.settings,
      players: this.members.map(({ slot, name, color, ready, online, team, bot, look, open, account }) => ({
        slot,
        name,
        color,
        ready,
        online,
        team,
        bot,
        look,
        uid: open && account ? account : undefined,
      })),
      watching: this.watchers.size,
      level: this.level,
      result: result
        ? {
            ...result,
            scores: Object.fromEntries(this.match!.fighters.filter((f) => f.slot > 0).map((f) => [f.slot, f.score])),
            counts: this.counts(result),
          }
        : null,
    };
  }
}
