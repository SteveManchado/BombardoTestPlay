import {
  Cell,
  FLAME_TICKS,
  FUSE_TICKS,
  TICK_MS,
  TILE,
  cellAt,
  colOf,
  neighbour,
  rowOf,
  type ClientMsg,
  type Dir,
  type EnemyKind,
  type FieldSnap,
  type FighterSnap,
  type TickSnap,
} from '@bb/engine';

/** Los demás se dibujan un poco en el pasado para que siempre haya dos fotos entre las que moverlos. */
const DELAY_TICKS = 3;
const KEEP_SNAPS = 30;
/** Cuánto se muestra tu bomba antes de que el servidor la confirme. */
const PENDING_BOMB_MS = 600;
const DEATH_MS = 1300;
const PUFF_MS = 900;
const EMOTE_MS = 2200;
const SPARKS: Sparks = { colors: ['#fbf236', '#df7126', '#d95763'] };

export interface SceneFighter {
  slot: number;
  enemy?: EnemyKind;
  x: number;
  y: number;
  dir: Dir;
  moving: boolean;
  shield: boolean;
}
export interface Death {
  slot: number;
  enemy?: EnemyKind;
  x: number;
  y: number;
  /** 0 a 1 */
  t: number;
  /** Lo eliminaste tú: sale un +1. */
  mine: boolean;
}
export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
  /** Caída, o subida si es negativa. */
  pull: number;
  /** Un trozo dibujado en la hoja de esa explosión. */
  chip?: { fire: string; cell: number };
}
/** Lo que salta de la explosión de alguien. */
export interface Sparks {
  colors?: readonly string[];
  /** La explosión de la que salen los trozos dibujados, y cómo se mueven. */
  fire?: string;
  pull?: number;
}
/** Lo que queda un momento después de la explosión: el ladrillo roto o la mancha del suelo. */
export interface Puff {
  cell: number;
  kind: 'brick' | 'stain';
  owner: number;
  /** 0 a 1 */
  t: number;
}
export interface Scene {
  field: FieldSnap;
  cells: readonly number[];
  /** `left`: ticks que le quedan a la mecha. */
  bombs: { cell: number; left: number; owner: number }[];
  /** `left`: de 1 (recién encendida) a 0. */
  flames: { cell: number; shape: number; left: number; owner: number }[];
  puffs: Puff[];
  fighters: SceneFighter[];
  deaths: Death[];
  particles: Particle[];
  /** Reacciones sobre la cabeza de cada quien. `t`: de 0 a 1. */
  emotes: { key: string; x: number; y: number; t: number }[];
}
export type Fx = 'bomb' | 'boom' | 'item' | 'die' | 'me-die' | 'start' | 'wall' | 'sudden';

/**
 * La partida vista desde el navegador. El servidor manda; aquí se adelanta tu propio
 * movimiento para que responda al instante, y se suaviza el de los demás.
 */
export class GameClient {
  /** Tu puesto (0: solo miras). */
  you = 0;
  /** Tick en el que empezó la muerte súbita. */
  suddenAt: number | null = null;
  latest: TickSnap | null = null;
  private field: FieldSnap | null = null;
  private cells: number[] = [];
  private snaps: TickSnap[] = [];
  /** Reloj local menos reloj del servidor, según el mensaje que menos tardó. */
  private offset = Infinity;
  private held: Dir[] = [];
  private tapped: Dir | null = null;
  private pending: { cell: number; until: number }[] = [];
  private deaths: { slot: number; enemy?: EnemyKind; x: number; y: number; at: number; mine: boolean }[] = [];
  private puffs: { cell: number; kind: Puff['kind']; owner: number; at: number }[] = [];
  private particles: Particle[] = [];
  private emotes = new Map<number, { key: string; at: number }>();
  /** Colores de las chispas de cada jugador (los de siempre si no se dice otra cosa). */
  sparks: (owner: number) => Sparks | undefined = () => undefined;
  /** Tu posición adelantada. Sin `synced` se muestra la del servidor hasta volver a coincidir. */
  private local = { from: 0, to: 0, progress: 0, dir: 'down' as Dir, epoch: -1, synced: false };

  constructor(
    private readonly send: (msg: ClientMsg) => void,
    private readonly onFx: (fx: Fx) => void = () => {},
  ) {}

  reset() {
    this.latest = null;
    this.suddenAt = null;
    this.field = null;
    this.snaps = [];
    this.offset = Infinity;
    this.held = [];
    this.tapped = null;
    this.pending = [];
    this.deaths = [];
    this.puffs = [];
    this.particles = [];
    this.emotes.clear();
    this.local.epoch = -1;
    this.local.synced = false;
  }

  // ----- lo que llega del servidor -----

  emote(slot: number, key: string, now: number) {
    this.emotes.set(slot, { key, at: now });
  }

  receive(s: TickSnap, now: number) {
    if (this.latest && s.n < this.latest.n) this.reset();
    if (this.latest && this.latest.n < 0 && s.n >= 0) this.onFx('start');
    this.latest = s;
    if (s.sd && this.suddenAt === null) {
      this.suddenAt = s.n;
      this.onFx('sudden');
    }
    this.snaps.push(s);
    if (this.snaps.length > KEEP_SNAPS) this.snaps.shift();
    const offset = now - s.n * TICK_MS;
    this.offset = Math.min(offset, Number.isFinite(this.offset) ? this.offset + 0.2 : offset);

    if (s.field) this.updateField(s.field, s.n, now);
    for (const ev of s.ev ?? []) {
      if (ev.e === 'pick') this.onFx('item');
      else if (ev.e === 'die') {
        const f = s.f.find((x) => x.i === ev.slot);
        if (f) this.deaths.push({ slot: ev.slot, enemy: f.t, x: f.x, y: f.y, at: now, mine: !s.sd && ev.by === this.you && this.you !== ev.slot && this.you > 0 });
        this.onFx(ev.slot === this.you ? 'me-die' : 'die');
      }
    }
    this.syncLocal();
  }

  private updateField(next: FieldSnap, tick: number, now: number) {
    const prev = this.field;
    this.field = next;
    const cells = [...next.grid].map(Number);
    if (prev && prev.theme === next.theme) {
      const before = new Set(prev.bombs.map(([c]) => c));
      const mine = new Set(this.pending.map((p) => p.cell));
      if (next.bombs.some(([c]) => !before.has(c) && !mine.has(c))) this.onFx('bomb');
      const burning = new Set(prev.flames.filter(([, end]) => end > tick).map(([c, end]) => `${c}/${end}`));
      cells.forEach((c, cell) => {
        if (c !== Cell.Wall || this.cells[cell] === Cell.Wall) return;
        this.burst(cell, true);
        this.onFx('wall');
      });
      const fresh = next.flames.filter(([c, end]) => !burning.has(`${c}/${end}`));
      if (fresh.length) this.onFx('boom');
      for (const [cell, , shape, owner] of fresh) {
        const brick = this.cells[cell] === Cell.Brick;
        this.burst(cell, brick, this.sparks(owner));
        if (brick || shape === 0) this.puffs.push({ cell, kind: brick ? 'brick' : 'stain', owner, at: now });
      }
    }
    this.cells = cells;
    const placed = new Set(next.bombs.map(([c]) => c));
    this.pending = this.pending.filter((p) => !placed.has(p.cell));
  }

  private burst(cell: number, brick: boolean, { colors = SPARKS.colors!, fire, pull = 0 }: Sparks = SPARKS) {
    const tones = brick ? ['#696a6a', '#9badb7', '#595652'] : colors;
    const chips = !brick && fire;
    for (let i = 0; i < 6; i++) {
      const chip = chips && i < 2 ? { fire: chips, cell: 12 + i } : undefined;
      this.particles.push({
        x: colOf(cell) * TILE + TILE / 2,
        y: rowOf(cell) * TILE + TILE / 2,
        vx: (Math.random() - 0.5) * 180,
        // los que caen salen primero hacia arriba
        vy: (Math.random() - 0.5) * 180 - (chips && pull > 200 ? 90 : 0),
        life: (0.2 + Math.random() * 0.25) * (chips ? 1.8 : 1),
        color: tones[i % tones.length],
        pull: chips ? pull : 0,
        chip,
      });
    }
  }

  private mySnap(): FighterSnap | undefined {
    return this.latest?.f.find((f) => f.i === this.you);
  }

  /** Si el servidor corrigió tu posición, se adopta la suya en cuanto te deje quieto. */
  private syncLocal() {
    const s = this.mySnap();
    const l = this.local;
    if (!s) return;
    if (!s.a || s.e !== l.epoch) {
      l.epoch = s.e;
      l.synced = false;
    }
    if (l.synced || !s.a || s.m) return;
    l.from = l.to = cellAt(Math.round(s.x / TILE), Math.round(s.y / TILE));
    l.progress = 0;
    l.dir = s.d;
    l.synced = true;
  }

  // ----- lo que haces tú -----

  press(dir: Dir) {
    this.held = [...this.held.filter((d) => d !== dir), dir];
    this.tapped = dir;
  }

  release(dir: Dir) {
    this.held = this.held.filter((d) => d !== dir);
  }

  /** La palanca táctil: todas las direcciones a la vez, la principal al final. */
  steer(dirs: Dir[]) {
    const main = dirs.at(-1);
    if (main && main !== this.held.at(-1)) this.tapped = main;
    this.held = dirs;
  }

  releaseAll() {
    this.held = [];
    this.tapped = null;
  }

  private canPlay() {
    return !!this.latest && this.latest.n >= 0 && this.local.synced;
  }

  placeBomb(now: number) {
    const s = this.mySnap();
    if (!this.canPlay() || !s || !this.field) return;
    const l = this.local;
    const cell = l.progress >= TILE / 2 ? l.to : l.from;
    const mine = this.field.bombs.filter(([, owner]) => owner === this.you).length + this.pending.length;
    if (mine >= s.b || this.bombAt(cell)) return;
    this.pending.push({ cell, until: now + PENDING_BOMB_MS });
    this.send({ t: 'bomb', e: l.epoch, c: cell });
    this.onFx('bomb');
  }

  private bombAt(cell: number) {
    return this.pending.some((p) => p.cell === cell) || !!this.field?.bombs.some(([c]) => c === cell);
  }

  /** Mismas reglas que Match.move en el servidor; cada paso que empieza aquí se le envía. */
  private walk(dt: number) {
    const s = this.mySnap();
    const l = this.local;
    if (!s || !this.canPlay()) return;
    let budget = (s.s * dt) / TICK_MS;
    while (budget > 0) {
      if (l.from === l.to) {
        const wanted = [...this.held].reverse();
        if (this.tapped && !wanted.includes(this.tapped)) wanted.unshift(this.tapped);
        this.tapped = null;
        if (!wanted.length) return;
        const dir = wanted.find((d) => {
          const to = neighbour(l.from, d);
          return this.cells[to] === Cell.Empty && !this.bombAt(to);
        });
        l.dir = dir ?? wanted[0];
        if (!dir) return;
        l.to = neighbour(l.from, dir);
        this.send({ t: 'step', e: l.epoch, d: dir });
      }
      const d = Math.min(budget, TILE - l.progress);
      l.progress += d;
      budget -= d;
      if (l.progress >= TILE) {
        l.from = l.to;
        l.progress = 0;
      }
    }
  }

  // ----- lo que se dibuja -----

  frame(now: number, dt: number): Scene | null {
    const { field, latest } = this;
    if (!field || !latest) return null;
    this.walk(Math.min(dt, 100));
    this.pending = this.pending.filter((p) => p.until > now);
    this.deaths = this.deaths.filter((d) => now - d.at < DEATH_MS);
    this.puffs = this.puffs.filter((p) => now - p.at < PUFF_MS);
    const secs = dt / 1000;
    this.particles = this.particles.filter((p) => {
      p.vy += p.pull * secs;
      p.x += p.vx * secs;
      p.y += p.vy * secs;
      p.life -= secs;
      return p.life > 0;
    });

    const serverTick = (now - this.offset) / TICK_MS;
    const fighters = this.fighters(serverTick - DELAY_TICKS);
    for (const [slot, e] of this.emotes) if (now - e.at > EMOTE_MS) this.emotes.delete(slot);
    return {
      field,
      cells: this.cells,
      bombs: [
        ...field.bombs.map(([cell, owner, at]) => ({ cell, owner, left: at - serverTick })),
        ...this.pending.map((p) => ({ cell: p.cell, owner: this.you, left: FUSE_TICKS })),
      ],
      flames: field.flames.filter(([, end]) => end > serverTick).map(([cell, end, shape, owner]) => ({ cell, shape, owner, left: (end - serverTick) / FLAME_TICKS })),
      puffs: this.puffs.map((p) => ({ cell: p.cell, kind: p.kind, owner: p.owner, t: (now - p.at) / PUFF_MS })),
      fighters,
      deaths: this.deaths.map((d) => ({ slot: d.slot, enemy: d.enemy, x: d.x, y: d.y, t: (now - d.at) / DEATH_MS, mine: d.mine })),
      particles: this.particles,
      emotes: fighters.flatMap((f) => {
        const e = this.emotes.get(f.slot);
        return e ? [{ key: e.key, x: f.x, y: f.y, t: (now - e.at) / EMOTE_MS }] : [];
      }),
    };
  }

  private fighters(tick: number): SceneFighter[] {
    const { snaps, latest, local: l } = this;
    let i = snaps.length - 1;
    while (i > 0 && snaps[i].n > tick) i--;
    const a = snaps[i];
    const b = snaps[Math.min(i + 1, snaps.length - 1)];
    const k = b.n === a.n ? 0 : Math.max(0, Math.min(1, (tick - a.n) / (b.n - a.n)));

    const out: SceneFighter[] = [];
    for (const now of latest!.f) {
      if (!now.a) continue;
      const shield = !!now.h;
      if (now.i === this.you && l.synced) {
        const t = l.progress / TILE;
        const mix = (p: number, q: number) => (p + (q - p) * t) * TILE;
        out.push({
          slot: now.i,
          x: mix(colOf(l.from), colOf(l.to)),
          y: mix(rowOf(l.from), rowOf(l.to)),
          dir: l.dir,
          moving: l.from !== l.to,
          shield,
        });
        continue;
      }
      const p = a.f.find((f) => f.i === now.i) ?? now;
      const q = b.f.find((f) => f.i === now.i) ?? now;
      // Reapareció o cambió el mapa: salta, no se desliza por todo el campo
      const jump = !p.a || p.e !== q.e || Math.abs(p.x - q.x) + Math.abs(p.y - q.y) > TILE;
      const t = jump ? 1 : k;
      if (!q.a) continue;
      out.push({ slot: now.i, enemy: now.t, x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t, dir: q.d, moving: !!(p.m || q.m), shield });
    }
    return out;
  }
}
