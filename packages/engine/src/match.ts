import {
  BOMBS_BASE,
  BOT_SPEED,
  COUNTDOWN_TICKS,
  ENEMIES,
  FALL_TICKS,
  FLAME_TICKS,
  FUSE_TICKS,
  LIVES,
  MODES,
  QUEUE_MAX,
  RANGE_BASE,
  RESPAWN_TICKS,
  SHIELD_TICKS,
  SPEED_BASE,
  SPEED_MAX,
  SPEED_STEP,
  SUDDEN_DELAY,
  SUDDEN_KIT,
  TICK_RATE,
  TILE,
  enemiesAt,
  type ModeRules,
} from './constants';
import { ROUTINES, thinkBot, type Brain } from './bots';
import {
  Cell,
  cellAt,
  colOf,
  flameCells,
  generateField,
  neighbour,
  rowOf,
  spiral,
  type Dir,
  type Field,
  type ItemKind,
} from './field';
import { THEMES, type EnemyKind, type FieldSnap, type FighterSnap, type GameEvent, type Mode, type Team, type Theme, type TickSnap } from './protocol';
import { createRng, shuffled, type Rng } from './rng';

type Order = { kind: 'step'; dir: Dir } | { kind: 'bomb'; cell: number };

export interface Fighter {
  /** 1 a 8: jugadores. Negativo: enemigos de la campaña. */
  slot: number;
  bot: boolean;
  /** Qué enemigo de la campaña es (null: un jugador, o un bot que juega como tal). */
  enemy: EnemyKind | null;
  /** En la campaña todos los humanos comparten equipo; sin equipos, cada quien va por su cuenta. */
  team: number;
  spawn: number;
  /** Va de `from` a `to`; quieto, las dos son la misma casilla. */
  from: number;
  to: number;
  /** Píxeles recorridos entre `from` y `to`. */
  progress: number;
  dir: Dir;
  queue: Order[];
  /**
   * Cambia cada vez que el servidor corrige la posición (muerte, mapa nuevo, paso imposible).
   * Las órdenes de una época anterior ya no valen y se ignoran.
   */
  epoch: number;
  alive: boolean;
  /** Tick en el que reaparece (0: no reaparece). */
  respawnAt: number;
  shieldUntil: number;
  /** Vidas que le quedan en la campaña (null: sin límite). */
  lives: number | null;
  score: number;
  speed: number;
  range: number;
  maxBombs: number;
  /** Ticks que un bot espera antes de volver a decidir. */
  rest: number;
  /** Cómo juega, si es un bot. */
  brain: Brain;
  /** Extremos de pasillo a los que ha llegado patrullando. */
  laps: number;
}

export interface Bomb {
  cell: number;
  owner: number;
  range: number;
  at: number;
}

export interface Flame {
  cell: number;
  owner: number;
  shape: number;
  end: number;
}

export interface MatchOptions {
  mode: Mode;
  seed: number;
  theme: Theme;
  density: number;
  items: readonly ItemKind[];
  /** `team` solo cuenta en el modo por equipos. */
  players: readonly { slot: number; bot?: boolean; team?: Team }[];
  /** Sortea quién sale de cada esquina (y el lado de cada equipo). */
  shuffle?: boolean;
  /** Nivel de la campaña, desde 1. */
  level?: number;
}

/** `winner`: puesto del ganador, equipo ganador, 'team' o 'bots' en campaña, null si hubo empate. */
export interface MatchResult {
  winner: number | 'red' | 'blue' | 'team' | 'bots' | null;
  reason: 'score' | 'time' | 'sudden' | 'cleared' | 'wiped' | 'abandoned';
}

/** Las esquinas y, en la guerra, también la mitad de cada lado. El puesto 1 sale de la primera. */
function openSpawns({ cols, rows, max }: ModeRules) {
  const [right, bottom, midC, midR] = [cols - 2, rows - 2, (cols - 1) / 2, (rows - 1) / 2];
  return [
    cellAt(1, 1),
    cellAt(right, bottom),
    cellAt(right, 1),
    cellAt(1, bottom),
    cellAt(midC, 1),
    cellAt(midC, bottom),
    cellAt(1, midR),
    cellAt(right, midR),
  ].slice(0, max);
}
/** Cada equipo sale de su lado: el rojo a la izquierda y el azul a la derecha. */
const TEAM_ROWS = [1, 11, 4, 8];
const teamSpawns = ({ cols }: ModeRules, team: number) => TEAM_ROWS.map((r) => cellAt(team === 1 ? 1 : cols - 2, r));
const COOP_SPAWNS = [cellAt(1, 1), cellAt(1, MODES.coop.rows - 2)];
const BOT_SPAWNS = [cellAt(MODES.coop.cols - 2, 1), cellAt(MODES.coop.cols - 2, MODES.coop.rows - 2), cellAt(9, 5), cellAt(13, 5), cellAt(7, 1), cellAt(7, 9)];
/** Por mucho que suba el nivel, siempre se les puede dejar atrás. */
const ENEMY_TOP_SPEED = SPEED_BASE - 0.2;

/**
 * Una partida. Es la única autoridad: los jugadores piden pasos y bombas, y aquí se decide
 * qué pasa. No sabe nada de red ni de pantalla, solo avanza tick a tick.
 */
export class Match {
  readonly mode: Mode;
  readonly rules: ModeRules;
  readonly lastTick: number;
  readonly rng: Rng;
  theme: Theme;
  tick = -COUNTDOWN_TICKS;
  field: Field;
  items = new Map<number, ItemKind>();
  bombs: Bomb[] = [];
  flames: Flame[] = [];
  fighters: Fighter[];
  result: MatchResult | null = null;

  /** Muerte súbita: los muros que van cayendo y cuándo empiezan. */
  sudden: { from: number; cells: number[] } | null = null;
  /** Puntos de quienes dejaron su equipo a media partida: el equipo los conserva. */
  private left: Record<number, number> = {};
  private events: GameEvent[] = [];
  private fieldDirty = true;

  constructor(private readonly options: MatchOptions) {
    this.mode = options.mode;
    this.rules = MODES[options.mode];
    const level = options.level ?? 1;
    const extra = this.mode === 'coop' ? 15 * (enemiesAt(level) - enemiesAt(1)) : 0;
    this.lastTick = (this.rules.seconds + extra) * TICK_RATE;
    this.theme = options.theme;
    this.rng = createRng(options.seed);
    const open = this.mode === 'coop' ? COOP_SPAWNS : openSpawns(this.rules);
    // Se sortean las primeras: dos jugadores salen siempre de esquinas opuestas
    const drawn = options.shuffle ? shuffled(this.rng, open.slice(0, options.players.length)) : null;
    const swap = options.shuffle && this.rng() < 0.5;
    const sides: Record<number, number[]> = { 1: teamSpawns(this.rules, swap ? 2 : 1), 2: teamSpawns(this.rules, swap ? 1 : 2) };
    this.fighters = options.players.map((p, i) => {
      const spawn = this.mode === 'teams' ? sides[p.team || 1].shift()! : drawn ? drawn[i] : open[p.slot - 1];
      return this.createFighter(p.slot, !!p.bot, spawn, this.mode === 'teams' ? p.team || 1 : this.mode === 'coop' ? 1 : p.slot);
    });
    if (this.mode === 'coop') {
      let kinds = shuffled(this.rng, Object.keys(ENEMIES) as EnemyKind[]);
      for (let i = 0; i < enemiesAt(level); i++) {
        // Se repiten todos menos el robot: el listo es uno solo
        if (!kinds.length) kinds = shuffled(this.rng, (Object.keys(ENEMIES) as EnemyKind[]).filter((k) => ENEMIES[k].brain !== 'hunter'));
        const f = this.createFighter(-(i + 1), true, BOT_SPAWNS[i], -1, kinds.pop());
        f.speed = Math.min(ENEMY_TOP_SPEED, f.speed * (1 + 0.06 * (level - 1)));
        this.fighters.push(f);
      }
    }
    this.assignBrains();
    this.field = this.newField();
  }

  /** Entre los bots que juegan como personas también hay uno listo como mucho. */
  private assignBrains() {
    let brains = shuffled<Brain>(this.rng, ['hunter', ...ROUTINES]);
    for (const f of this.fighters.filter((x) => x.bot && !x.enemy)) {
      if (!brains.length) brains = shuffled(this.rng, ROUTINES);
      f.brain = brains.pop()!;
    }
  }

  private createFighter(slot: number, bot: boolean, spawn: number, team: number, enemy: EnemyKind | null = null): Fighter {
    return {
      slot,
      bot,
      enemy,
      team,
      spawn,
      from: spawn,
      to: spawn,
      progress: 0,
      dir: 'down',
      queue: [],
      epoch: 0,
      alive: true,
      respawnAt: 0,
      shieldUntil: -COUNTDOWN_TICKS,
      lives: this.mode === 'coop' && !enemy ? LIVES : null,
      score: 0,
      ...this.baseStats(bot, enemy),
      rest: 0,
      brain: enemy ? ENEMIES[enemy].brain : 'hunter',
      laps: 0,
    };
  }

  private baseStats(bot: boolean, enemy: EnemyKind | null) {
    if (enemy) return { speed: ENEMIES[enemy].speed, range: ENEMIES[enemy].range, maxBombs: ENEMIES[enemy].bombs };
    return { speed: bot ? BOT_SPEED : SPEED_BASE, range: RANGE_BASE, maxBombs: BOMBS_BASE };
  }

  private newField() {
    // Las salidas sin dueño también quedan libres: el mapa es igual de justo con menos jugadores
    const spawns = this.fighters.map((f) => f.spawn).concat(this.mode === 'coop' || this.mode === 'teams' ? [] : openSpawns(this.rules));
    const { cols, rows } = this.rules;
    return generateField(this.rng, { cols, rows, density: this.options.density, items: this.options.items, spawns });
  }

  fighter(slot: number) {
    return this.fighters.find((f) => f.slot === slot);
  }

  /** Casilla que ocupa (la más cercana si va entre dos). */
  cellOf(f: Fighter) {
    return f.progress >= TILE / 2 ? f.to : f.from;
  }

  bombAt(cell: number) {
    return this.bombs.find((b) => b.cell === cell);
  }

  walkable(cell: number) {
    return this.field.grid[cell] === Cell.Empty && !this.bombAt(cell);
  }

  activeBombs(slot: number) {
    return this.bombs.reduce((n, b) => n + (b.owner === slot ? 1 : 0), 0);
  }

  // ----- órdenes de los jugadores -----

  step(slot: number, epoch: number, dir: Dir) {
    this.enqueue(slot, epoch, { kind: 'step', dir });
  }

  bomb(slot: number, epoch: number, cell: number) {
    this.enqueue(slot, epoch, { kind: 'bomb', cell });
  }

  private enqueue(slot: number, epoch: number, order: Order) {
    const f = this.fighter(slot);
    if (!f || !f.alive || f.epoch !== epoch || this.tick < 0 || this.result) return;
    // Mandó más pasos de los que puede andar a su velocidad: vuelve a donde dice el servidor
    if (f.queue.length >= QUEUE_MAX) return this.correct(f);
    f.queue.push(order);
  }

  private correct(f: Fighter) {
    f.queue = [];
    f.epoch++;
  }

  /** Alguien se fue de la partida. */
  remove(slot: number) {
    const gone = this.fighter(slot);
    if (gone && this.mode === 'teams') this.left[gone.team] = (this.left[gone.team] ?? 0) + gone.score;
    this.fighters = this.fighters.filter((f) => f.slot !== slot);
    if (this.result) return;
    const humans = this.fighters.filter((f) => f.team !== -1);
    if (this.mode === 'coop') {
      if (!humans.length) this.finish('bots', 'abandoned');
    } else if (new Set(humans.map((f) => f.team)).size < 2) {
      this.finish(humans.length ? this.sideOf(humans[0].team) : null, 'abandoned');
    }
  }

  /** Quién gana cuando gana `team`: sin equipos, el equipo es el propio puesto. */
  private sideOf(team: number): MatchResult['winner'] {
    return this.mode === 'teams' ? (team === 1 ? 'red' : 'blue') : team;
  }

  // ----- avance -----

  advance() {
    if (this.result) return;
    this.tick++;
    if (this.tick < 0) return;

    for (const f of this.fighters) {
      if (!f.alive) {
        if (f.respawnAt && this.tick >= f.respawnAt) this.respawn(f);
        continue;
      }
      if (f.bot) thinkBot(this, f);
      this.move(f);
      this.pickup(f);
    }
    this.burnFuses();
    this.dropWall();
    this.flames = this.flames.filter((x) => x.end > this.tick);
    this.applyFlames();
    this.checkEnd();
    if (!this.result && !this.sudden) this.renewField();
  }

  private move(f: Fighter) {
    // Si trae varios pasos atrasados por la red, se apura un poco para alcanzarlos
    let budget = f.queue.length > 2 ? f.speed * 1.25 : f.speed;
    for (;;) {
      this.runOrders(f);
      if (f.from === f.to || budget <= 0) return;
      const d = Math.min(budget, TILE - f.progress);
      f.progress += d;
      budget -= d;
      if (f.progress >= TILE) {
        f.from = f.to;
        f.progress = 0;
      }
    }
  }

  private runOrders(f: Fighter) {
    while (f.queue.length) {
      const order = f.queue[0];
      if (order.kind === 'bomb') {
        f.queue.shift();
        if (order.cell === f.from || order.cell === f.to) this.placeBomb(f, order.cell);
        continue;
      }
      if (f.from !== f.to) return;
      const to = neighbour(f.from, order.dir);
      f.dir = order.dir;
      if (!this.walkable(to)) return this.correct(f);
      f.queue.shift();
      f.to = to;
    }
  }

  private placeBomb(f: Fighter, cell: number) {
    if (this.bombAt(cell) || this.activeBombs(f.slot) >= f.maxBombs) return;
    this.bombs.push({ cell, owner: f.slot, range: f.range, at: this.tick + FUSE_TICKS });
    this.fieldDirty = true;
  }

  private pickup(f: Fighter) {
    const cell = this.cellOf(f);
    const item = this.items.get(cell);
    if (!item || f.team === -1) return;
    this.items.delete(cell);
    if (item === 'fire') f.range++;
    else if (item === 'bomb') f.maxBombs++;
    else f.speed = Math.min(SPEED_MAX, f.speed + SPEED_STEP);
    this.events.push({ e: 'pick', slot: f.slot, item });
    this.fieldDirty = true;
  }

  private burnFuses() {
    const pending = this.bombs.filter((b) => b.at <= this.tick);
    if (!pending.length) return;
    // El mapa se rompe al final: dos bombas a la vez no atraviesan el mismo ladrillo
    const broken = new Set<number>();
    while (pending.length) {
      const b = pending.shift()!;
      const i = this.bombs.indexOf(b);
      if (i < 0) continue;
      this.bombs.splice(i, 1);
      for (const { cell, shape } of flameCells(this.field.grid, b.cell, b.range)) {
        this.flames.push({ cell, owner: b.owner, shape, end: this.tick + FLAME_TICKS });
        if (this.field.grid[cell] === Cell.Brick) broken.add(cell);
        else this.items.delete(cell);
        const chained = this.bombAt(cell);
        if (chained) pending.push(chained);
      }
    }
    for (const cell of broken) {
      this.field.grid[cell] = Cell.Empty;
      const item = this.field.hidden.get(cell);
      if (item) this.items.set(cell, item);
      this.field.hidden.delete(cell);
    }
    this.fieldDirty = true;
  }

  private applyFlames() {
    for (const f of this.fighters) {
      if (!f.alive || f.shieldUntil > this.tick) continue;
      const cell = this.cellOf(f);
      const flame = this.flames.find((x) => x.cell === cell);
      if (flame) this.kill(f, flame.owner);
    }
  }

  private kill(f: Fighter, by: number) {
    f.alive = false;
    this.correct(f);
    // Los enemigos de la campaña no vuelven: hay que poder acabar con ellos
    if (f.lives) f.lives--;
    const back = f.team !== -1 && f.lives !== 0 && !this.sudden;
    f.respawnAt = back ? this.tick + RESPAWN_TICKS : 0;
    const killer = this.fighter(by);
    // En la muerte súbita ya no se cuentan puntos: vale quedar en pie
    if (killer && !this.sudden) {
      if (killer.team === f.team) killer.score = Math.max(0, killer.score - 1);
      else killer.score++;
    }
    this.events.push({ e: 'die', slot: f.slot, by });
  }

  private respawn(f: Fighter) {
    f.from = f.to = f.spawn;
    f.progress = 0;
    f.dir = 'down';
    f.alive = true;
    f.respawnAt = 0;
    f.shieldUntil = this.tick + SHIELD_TICKS;
    Object.assign(f, this.baseStats(f.bot, f.enemy));
    f.rest = 0;
    this.correct(f);
  }

  private checkEnd() {
    if (this.mode === 'coop') {
      const alive = (team: number) => this.fighters.some((f) => f.team === team && (f.alive || !!f.lives));
      if (!alive(1)) this.finish('bots', 'wiped');
      else if (!alive(-1)) this.finish('team', 'cleared');
      else if (this.tick >= this.lastTick) this.finish('bots', 'time');
      return;
    }
    if (this.sudden) {
      const standing = [...new Set(this.fighters.filter((f) => f.alive).map((f) => f.team))];
      if (standing.length < 2) this.finish(standing.length ? this.sideOf(standing[0]) : null, 'sudden');
      return;
    }
    const totals = this.totals();
    const best = Math.max(...totals.values());
    const { goal } = this.rules;
    if (best < goal && this.tick < this.lastTick) return;
    const top = [...totals].filter(([, points]) => points === best);
    if (top.length > 1) this.startSudden(top.map(([team]) => team));
    else this.finish(this.sideOf(top[0][0]), best >= goal ? 'score' : 'time');
  }

  /** Puntos de cada equipo (sin equipos, de cada puesto). */
  private totals() {
    const out = new Map<number, number>();
    for (const f of this.fighters) out.set(f.team, (out.get(f.team) ?? this.left[f.team] ?? 0) + f.score);
    return out;
  }

  // ----- muerte súbita -----

  /** Hay empate: los empatados vuelven a su salida, nadie reaparece y el mapa se cierra. */
  private startSudden(tied: number[]) {
    this.bombs = [];
    this.flames = [];
    for (const f of this.fighters) {
      if (tied.includes(f.team)) {
        this.respawn(f);
        Object.assign(f, SUDDEN_KIT);
      } else {
        f.alive = false;
        f.respawnAt = 0;
        this.correct(f);
      }
    }
    const { cols, rows } = this.rules;
    // Se sortea por qué esquina empieza: siempre hay alguien en una de ellas
    const [flipC, flipR] = [this.rng() < 0.5, this.rng() < 0.5];
    const cells = spiral(cols, rows).map((x) => cellAt(flipC ? cols - 1 - colOf(x) : colOf(x), flipR ? rows - 1 - rowOf(x) : rowOf(x)));
    this.sudden = { from: this.tick + SUDDEN_DELAY, cells };
    this.events.push({ e: 'sudden' });
    this.fieldDirty = true;
  }

  /** Las próximas casillas donde caerá un muro. */
  falling(n: number): number[] {
    return this.sudden?.cells.slice(0, n) ?? [];
  }

  private dropWall() {
    const s = this.sudden;
    if (!s || this.tick < s.from || (this.tick - s.from) % FALL_TICKS || !s.cells.length) return;
    const cell = s.cells.shift()!;
    this.field.grid[cell] = Cell.Wall;
    this.field.hidden.delete(cell);
    this.items.delete(cell);
    this.bombs = this.bombs.filter((b) => b.cell !== cell);
    this.fieldDirty = true;
    for (const f of this.fighters) {
      if (!f.alive || (f.from !== cell && f.to !== cell)) continue;
      const here = this.cellOf(f);
      if (here === cell) this.kill(f, 0);
      else {
        // iba hacia ese hueco, o acababa de salir de él: se queda donde está
        f.from = f.to = here;
        f.progress = 0;
        this.correct(f);
      }
    }
  }

  /** Fuera de la campaña, cuando ya no quedan ladrillos se pasa al siguiente mapa. */
  private renewField() {
    if (this.mode === 'coop' || this.field.grid.includes(Cell.Brick)) return;
    this.theme = THEMES[(THEMES.indexOf(this.theme) + 1) % THEMES.length];
    this.bombs = [];
    this.flames = [];
    this.items.clear();
    this.field = this.newField();
    for (const f of this.fighters) this.respawn(f);
    this.events.push({ e: 'map' });
    this.fieldDirty = true;
  }

  private finish(winner: MatchResult['winner'], reason: MatchResult['reason']) {
    this.result = { winner, reason };
  }

  // ----- lo que ven los jugadores -----

  /** El mapa visible. Los objetos bajo los ladrillos no se envían: nadie puede espiarlos en la red. */
  fieldSnap(): FieldSnap {
    return {
      theme: this.theme,
      cols: this.rules.cols,
      rows: this.rules.rows,
      grid: this.field.grid.join(''),
      items: [...this.items],
      bombs: this.bombs.map((b) => [b.cell, b.owner, b.at]),
      flames: this.flames.map((f) => [f.cell, f.end, f.shape, f.owner]),
      ...(this.sudden ? { warn: this.falling(3) } : {}),
    };
  }

  fighterSnap(f: Fighter): FighterSnap {
    const k = f.progress / TILE;
    const mix = (a: number, b: number) => Math.round((a + (b - a) * k) * TILE * 10) / 10;
    return {
      i: f.slot,
      x: mix(colOf(f.from), colOf(f.to)),
      y: mix(rowOf(f.from), rowOf(f.to)),
      d: f.dir,
      m: f.from !== f.to ? 1 : 0,
      a: f.alive ? 1 : 0,
      h: f.shieldUntil > this.tick ? 1 : 0,
      k: f.score,
      s: f.speed,
      r: f.range,
      b: f.maxBombs,
      e: f.epoch,
      ...(f.enemy ? { t: f.enemy } : {}),
      ...(f.lives !== null ? { v: f.lives } : {}),
    };
  }

  /** Foto de este tick. `full` incluye siempre el mapa (para quien acaba de entrar). */
  snapshot(full = false): TickSnap {
    return {
      n: this.tick,
      left: Math.max(0, Math.ceil((this.lastTick - Math.max(0, this.tick)) / TICK_RATE)),
      f: this.fighters.map((f) => this.fighterSnap(f)),
      ...(this.sudden ? { sd: 1 as const } : {}),
      ...(this.mode === 'teams' ? { pts: [1, 2].map((t) => this.totals().get(t) ?? this.left[t] ?? 0) as [number, number] } : {}),
      ...(this.events.length && !full ? { ev: this.events } : {}),
      ...(full || this.fieldDirty ? { field: this.fieldSnap() } : {}),
    };
  }

  /** La foto para todos: después de enviarla se olvidan los sucesos y cambios ya contados. */
  flush(): TickSnap {
    const snap = this.snapshot();
    this.events = [];
    this.fieldDirty = false;
    return snap;
  }
}
