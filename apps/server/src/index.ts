import { Server, routePartykitRequest, type Connection, type WSMessage } from 'partyserver';
import {
  CHAT_MAX,
  COLS_MAX,
  DIRS,
  ROWS_MAX,
  Room as GameRoom,
  RuleError,
  TICK_MS,
  cleanText,
  type ChatMsg,
  type ClientMsg,
  type Dir,
  type ServerMsg,
} from '@bb/engine';

interface Env {
  Room: DurableObjectNamespace<Room>;
  ALLOWED_ORIGINS?: string;
  /** La web ya compilada (apps/web/out). */
  ASSETS: Fetcher;
}

/** Tiempo para volver tras un corte antes de perder el puesto. */
const GRACE_MS = 20_000;
const SWEEP_MS = 5_000;
const CHAT_GAP_MS = 500;
const CHAT_KEEP = 40;
/** Mensajes por segundo que se aceptan de una conexión (jugar rápido usa unos 15). */
const MAX_PER_SECOND = 60;
const MAX_MESSAGE = 1_000;
/** Si el servidor se atrasa, recupera como mucho estos ticks de golpe. */
const MAX_CATCH_UP = 5;

interface Usage {
  second: number;
  count: number;
  lastChat: number;
}

// ------------------------------------------------------------------
// Una instancia por código de sala. Las reglas viven en @bb/engine;
// aquí solo hay red: conexiones, reloj de la partida y límites de uso.
// ------------------------------------------------------------------
export class Room extends Server<Env> {
  private _room: GameRoom | null = null;
  private chat: ChatMsg[] = [];
  private chatSeq = 0;
  /**
   * Conexiones abiertas. partyserver las guarda por id, y al reconectar el cierre tardío de la
   * conexión vieja borraría a la nueva (tienen el mismo id): aquí se distinguen por objeto.
   */
  private live = new Set<Connection>();
  private usage = new Map<string, Usage>();
  private loop: ReturnType<typeof setInterval> | null = null;
  private sweeper: ReturnType<typeof setInterval> | null = null;
  private nextTick = 0;

  private get room(): GameRoom {
    return (this._room ??= new GameRoom(this.name.toUpperCase()));
  }

  // ----- envíos -----

  private send(conn: Connection, msg: ServerMsg) {
    conn.send(JSON.stringify(msg));
  }

  private *inside(): Generator<Connection> {
    for (const conn of this.live) if (conn.readyState === WebSocket.OPEN && this.room.member(conn.id)) yield conn;
  }

  private sendRoom() {
    for (const conn of this.inside()) this.send(conn, { t: 'room', room: this.room.viewFor(conn.id) });
  }

  private sendAll(msg: ServerMsg) {
    const raw = JSON.stringify(msg);
    for (const conn of this.inside()) conn.send(raw);
  }

  private say(msg: Omit<ChatMsg, 'id'>) {
    const m = { ...msg, id: ++this.chatSeq };
    this.chat.push(m);
    if (this.chat.length > CHAT_KEEP) this.chat.shift();
    this.sendAll({ t: 'chat', msgs: [m] });
  }

  private notice(text: string) {
    this.say({ slot: 0, name: '', color: 0, text });
  }

  // ----- reloj de la partida -----

  private startLoop() {
    this.stopLoop();
    this.nextTick = Date.now() + TICK_MS;
    this.loop = setInterval(() => this.onTick(), TICK_MS);
  }

  private stopLoop() {
    if (this.loop) clearInterval(this.loop);
    this.loop = null;
  }

  private onTick() {
    const now = Date.now();
    let ended = false;
    for (let i = 0; i < MAX_CATCH_UP && now >= this.nextTick && !ended; i++) {
      ended = this.room.advance();
      this.nextTick += TICK_MS;
      if (this.room.match) this.sendAll({ t: 'tick', s: this.room.match.flush() });
    }
    if (now > this.nextTick + TICK_MS * MAX_CATCH_UP) this.nextTick = now + TICK_MS;
    if (ended) this.sendRoom();
    if (this.room.phase !== 'playing') this.stopLoop();
  }

  /** Mientras haya alguien ausente, revisa si ya se le acabó el tiempo para volver. */
  private watchAbsent() {
    this.sweeper ??= setInterval(() => {
      for (const m of this.room.sweep(Date.now(), GRACE_MS)) this.afterLeave(m.name);
      if (this.room.members.every((m) => m.online)) {
        clearInterval(this.sweeper!);
        this.sweeper = null;
      }
    }, SWEEP_MS);
  }

  private afterLeave(name: string) {
    if (!this.room.members.length) {
      this.chat = [];
      this.stopLoop();
      return;
    }
    this.notice(`${name} salió de la sala`);
    this.sendRoom();
  }

  // ----- conexiones -----

  onConnect(conn: Connection) {
    this.live.add(conn);
  }

  onMessage(conn: Connection, raw: WSMessage) {
    if (typeof raw !== 'string' || raw.length > MAX_MESSAGE || !this.allow(conn.id)) return;
    let msg: ClientMsg;
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }
    if (!msg || typeof msg !== 'object') return;
    try {
      this.handle(conn, msg);
    } catch (e) {
      if (!(e instanceof RuleError)) throw e;
      this.send(conn, { t: msg.t === 'hello' ? 'denied' : 'error', text: e.message });
    }
  }

  private allow(id: string): boolean {
    const second = Math.floor(Date.now() / 1000);
    const u = this.usage.get(id) ?? { second, count: 0, lastChat: 0 };
    if (u.second !== second) {
      u.second = second;
      u.count = 0;
    }
    u.count++;
    this.usage.set(id, u);
    return u.count <= MAX_PER_SECOND;
  }

  private handle(conn: Connection, msg: ClientMsg) {
    const { room } = this;
    const id = conn.id;
    switch (msg.t) {
      case 'hello': {
        const known = !!room.member(id);
        const me = room.join(id, msg.name, msg.color, msg.mode);
        this.send(conn, { t: 'chat', msgs: this.chat });
        if (!known) this.notice(`${me.name} entró a la sala`);
        this.sendRoom();
        if (room.match) this.send(conn, { t: 'tick', s: room.match.snapshot(true) });
        return;
      }
      case 'step': {
        const me = room.member(id);
        if (me && DIRS.includes(msg.d as Dir)) room.match?.step(me.slot, msg.e, msg.d);
        return;
      }
      case 'bomb': {
        const me = room.member(id);
        if (me && Number.isInteger(msg.c) && msg.c >= 0 && msg.c < COLS_MAX * ROWS_MAX) room.match?.bomb(me.slot, msg.e, msg.c);
        return;
      }
      case 'chat': {
        const me = room.member(id);
        const text = cleanText(msg.text, CHAT_MAX);
        const u = this.usage.get(id)!;
        if (!me || !text || Date.now() - u.lastChat < CHAT_GAP_MS) return;
        u.lastChat = Date.now();
        this.say({ slot: me.slot, name: me.name, color: me.color, text });
        return;
      }
      case 'leave': {
        const m = room.leave(id);
        if (m) this.afterLeave(m.name);
        return;
      }
      case 'profile':
        room.profile(id, msg.name, msg.color);
        break;
      case 'ready':
        room.ready(id, msg.ready);
        break;
      case 'settings':
        room.configure(id, msg.settings);
        break;
      case 'mode':
        room.setMode(id, msg.mode);
        break;
      case 'team':
        room.joinTeam(id, msg.team);
        break;
      case 'again':
        room.again(id);
        break;
      case 'start':
        room.start(id, crypto.getRandomValues(new Uint32Array(1))[0]);
        this.startLoop();
        break;
      default:
        return;
    }
    this.sendRoom();
  }

  onClose(conn: Connection) {
    this.live.delete(conn);
    // partyserver acepta conexiones a medio cerrar: sin esto el navegador se queda esperando el cierre
    conn.close();
    // la misma persona puede haber vuelto ya con otra conexión
    for (const c of this.live) if (c.id === conn.id) return;
    this.usage.delete(conn.id);
    if (!this.room.member(conn.id)) return;
    this.room.offline(conn.id, Date.now());
    this.watchAbsent();
    this.sendRoom();
  }

  onError(conn: Connection) {
    this.onClose(conn);
  }
}

// ------------------------------------------------------------------
// Worker principal
// ------------------------------------------------------------------
export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const { host, origin: site, pathname } = new URL(req.url);
    if (pathname.startsWith('/parties/')) {
      if (!/^\/parties\/room\/[A-Z0-9]{5}$/.test(pathname)) return new Response('Sala no válida', { status: 404 });
      // Solo esta web (y las de ALLOWED_ORIGINS) puede abrir salas desde un navegador
      const origin = req.headers.get('Origin');
      const friends = (env.ALLOWED_ORIGINS ?? '').split(',').map((o) => o.trim());
      if (origin && URL.parse(origin)?.host !== host && !friends.includes(origin)) return new Response('Origen no permitido', { status: 403 });
      const res = await routePartykitRequest(req, env as unknown as Record<string, unknown>);
      if (res) return res;
    }
    // Todas las salas son la misma página: ella lee el código de la dirección
    if (pathname.startsWith('/sala/')) return env.ASSETS.fetch(new Request(`${site}/sala/codigo`, req));
    return env.ASSETS.fetch(req);
  },
} satisfies ExportedHandler<Env>;
