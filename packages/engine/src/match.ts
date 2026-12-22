import {
  BOMBS_BASE,
  BOT_SPEED,
  COLS,
  COOP_BOTS,
  COUNTDOWN_TICKS,
  ENEMIES,
  FLAME_TICKS,
  FUSE_TICKS,
  QUEUE_MAX,
  RANGE_BASE,
  RESPAWN_TICKS,
  ROUND_TICKS,
  ROWS,
  SHIELD_TICKS,
  SPEED_BASE,
  SPEED_MAX,
  SPEED_STEP,
  TICK_RATE,
  TILE,
  WIN_SCORE,
} from './constants';
import { thinkBot } from './bots';
import {
  Cell,
  cellAt,
  colOf,
  flameCells,
  generateField,
  neighbour,
  rowOf,
  type Dir,
  type Field,
  type ItemKind,
} from './field';
import { THEMES, type EnemyKind, type FieldSnap, type FighterSnap, type GameEvent, type Mode, type Theme, type TickSnap } from './protocol';
import { createRng, type Rng } from './rng';

type Order = { kind: 'step'; dir: Dir } | { kind: 'bomb'; cell: number };

export interface Fighter {
  /** 1 a 4: jugadores. Negativo: enemigos de la campaña. */
  slot: number;
  bot: boolean;
  /** Qué enemigo de la campaña es (null: un jugador, o un bot que juega como tal). */
  enemy: EnemyKind | null;
  /** En la campaña todos los humanos comparten equipo; en PvP cada quien va por su cuenta. */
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
  score: number;
  speed: number;
  range: number;
  maxBombs: number;
  /** Ticks que un bot espera antes de volver a decidir. */
  rest: number;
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
  players: readonly { slot: number; bot?: boolean }[];
}

/** `winner`: puesto del ganador, 'team' o 'bots' en campaña, null si hubo empate. */
export interface MatchResult {
  winner: number | 'team' | 'bots' | null;
  reason: 'score' | 'time' | 'cleared' | 'wiped' | 'abandoned';
}

const PVP_SPAWNS: Record<number, number> = {
  1: cellAt(1, 1),
  2: cellAt(COLS - 2, ROWS - 2),
  3: cellAt(COLS - 2, 1),
  4: cellAt(1, ROWS - 2),
};
const COOP_SPAWNS: Record<number, number> = { 1: cellAt(1, 1), 2: cellAt(1, ROWS - 2) };
const BOT_SPAWNS = [cellAt(COLS - 2, 1), cellAt(COLS - 2, ROWS - 2), cellAt(9, 5)];

/**
 * Una partida. Es la única autoridad: los jugadores piden pasos y bombas, y aquí se decide
 * qué pasa. No sabe nada de red ni de pantalla, solo avanza tick a tick.
 */
export class Match {
  readonly mode: Mode;
  readonly rng: Rng;
  theme: Theme;
  tick = -COUNTDOWN_TICKS;
  field: Field;
  items = new Map<number, ItemKind>();
  bombs: Bomb[] = [];
  flames: Flame[] = [];
  fighters: Fighter[];
  result: MatchResult | null = null;

  private events: GameEvent[] = [];
  private fieldDirty = true;

  constructor(private readonly options: MatchOptions) {
    this.mode = options.mode;
    this.theme = options.theme;
    this.rng = createRng(options.seed);
    this.fighters = options.players.map((p) =>
      this.createFighter(p.slot, !!p.bot, (this.mode === 'coop' ? COOP_SPAWNS : PVP_SPAWNS)[p.slot]),
    );
    if (this.mode === 'coop') {
      const kinds = Object.keys(ENEMIES) as EnemyKind[];
      for (let i = 0; i < COOP_BOTS; i++) {
        const [enemy] = kinds.splice(Math.floor(this.rng() * kinds.length), 1);
        this.fighters.push(this.createFighter(-(i + 1), true, BOT_SPAWNS[i], enemy));
      }
    }
    this.field = this.newField();
  }

  private createFighter(slot: number, bot: boolean, spawn: number, enemy: EnemyKind | null = null): Fighter {
    return {
      slot,
      bot,
      enemy,
      team: this.mode === 'coop' ? (bot ? -1 : 1) : slot,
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
      score: 0,
      ...this.baseStats(bot, enemy),
      rest: 0,
    };
  }

  private baseStats(bot: boolean, enemy: EnemyKind | null) {
    if (enemy) return { speed: ENEMIES[enemy].speed, range: ENEMIES[enemy].range, maxBombs: ENEMIES[enemy].bombs };
    return { speed: bot ? BOT_SPEED : SPEED_BASE, range: RANGE_BASE, maxBombs: BOMBS_BASE };
  }

  private newField() {
    const spawns = this.mode === 'coop' ? this.fighters.map((f) => f.spawn) : Object.values(PVP_SPAWNS);
    return generateField(this.rng, { density: this.options.density, items: this.options.items, spawns });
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
    this.fighters = this.fighters.filter((f) => f.slot !== slot);
    if (this.result) return;
    const humans = this.fighters.filter((f) => f.team !== -1);
    if (this.mode === 'pvp' && humans.length < 2) this.finish(humans[0]?.slot ?? null, 'abandoned');
    else if (this.mode === 'coop' && !humans.length) this.finish('bots', 'abandoned');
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
    this.flames = this.flames.filter((x) => x.end > this.tick);
    this.applyFlames();
    this.checkEnd();
    if (!this.result) this.renewField();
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
    f.respawnAt = f.team === -1 ? 0 : this.tick + RESPAWN_TICKS;
    const killer = this.fighter(by);
    if (killer) {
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
      const alive = (team: number) => this.fighters.some((f) => f.team === team && f.alive);
      if (!alive(1)) this.finish('bots', 'wiped');
      else if (!alive(-1)) this.finish('team', 'cleared');
      else if (this.tick >= ROUND_TICKS) this.finish('bots', 'time');
      return;
    }
    const best = Math.max(...this.fighters.map((f) => f.score));
    const timeUp = this.tick >= ROUND_TICKS;
    if (best < WIN_SCORE && !timeUp) return;
    const top = this.fighters.filter((f) => f.score === best);
    this.finish(top.length === 1 ? top[0].slot : null, best >= WIN_SCORE ? 'score' : 'time');
  }

  /** En PvP, cuando ya no quedan ladrillos se pasa al siguiente mapa. */
  private renewField() {
    if (this.mode !== 'pvp' || this.field.grid.includes(Cell.Brick)) return;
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
      grid: this.field.grid.join(''),
      items: [...this.items],
      bombs: this.bombs.map((b) => [b.cell, b.owner, b.at]),
      flames: this.flames.map((f) => [f.cell, f.end, f.shape]),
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
    };
  }

  /** Foto de este tick. `full` incluye siempre el mapa (para quien acaba de entrar). */
  snapshot(full = false): TickSnap {
    return {
      n: this.tick,
      left: Math.max(0, Math.ceil((ROUND_TICKS - Math.max(0, this.tick)) / TICK_RATE)),
      f: this.fighters.map((f) => this.fighterSnap(f)),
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
