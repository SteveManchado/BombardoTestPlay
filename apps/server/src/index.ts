import { Server, routePartykitRequest, type Connection, type WSMessage } from 'partyserver';
import {
  CHAT_MAX,
  COLS_MAX,
  DIRS,
  EmptyRoomError,
  ROWS_MAX,
  Room as GameRoom,
  RuleError,
  TICK_MS,
  asColors,
  cleanText,
  type ChatMsg,
  type ClientMsg,
  type Dir,
  type ServerMsg,
} from '@bb/engine';
import { lookOf, saveResults, whoIs, type ResultsEnv } from './results';

interface Env extends ResultsEnv {
  Room: DurableObjectNamespace<Room>;
  ALLOWED_ORIGINS?: string;
  /** 'true' en internet; al desarrollar no hay https. */
  FORCE_HTTPS?: string;
  /** La web ya compilada (apps/web/out). */
  ASSETS: Fetcher;
}

/** Tiempo para volver tras un corte antes de perder el puesto. */
const GRACE_MS = 20_000;
const CLOCK_MS = 1_000;
const CHAT_GAP_MS = 500;
const EMOTE_GAP_MS = 1_200;
const CHAT_KEEP = 40;
/** Mensajes por segundo que se aceptan de una conexión (jugar rápido usa unos 15). */
const MAX_PER_SECOND = 60;
const MAX_MESSAGE = 1_000;
/** La sesión V3D1 es más larga que cualquier otro mensaje. */
const MAX_TOKEN = 6_000;
const ACCOUNT_GAP_MS = 5_000;
/** Si el servidor se atrasa, recupera como mucho estos ticks de golpe. */
const MAX_CATCH_UP = 5;

interface Usage {
  second: number;
  count: number;
  lastChat: number;
  lastEmote: number;
  lastAccount: number;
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
  private clock: ReturnType<typeof setInterval> | null = null;
  private nextTick = 0;
  /** Identifica la partida en curso al guardar sus resultados. */
  private matchId = '';

  private get room(): GameRoom {
    return (this._room ??= new GameRoom(this.name.toUpperCase()));
  }

  // ----- envíos -----

  private send(conn: Connection, msg: ServerMsg) {
    conn.send(JSON.stringify(msg));
  }

  private *inside(): Generator<Connection> {
    for (const conn of this.live) if (conn.readyState === WebSocket.OPEN && this.room.has(conn.id)) yield conn;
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
    this.say({ slot: 0, name: '', color: '', text });
  }

  // ----- reloj de la partida -----

  private startLoop() {
    this.stopLoop();
    this.matchId = crypto.randomUUID();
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
    if (ended) {
      this.sendRoom();
      this.saveRecords();
    }
    if (this.room.phase !== 'playing') this.stopLoop();
  }

  /** Mientras haya alguien en la sala, cada segundo revisa ausentes y esperas. */
  private watch() {
    this.clock ??= setInterval(() => {
      const now = Date.now();
      for (const m of this.room.sweep(now, GRACE_MS)) this.afterLeave(m.name);
      const change = this.room.idle(now);
      if (change?.notice) this.notice(change.notice);
      if (change) this.sendRoom();
      if (!this.room.empty) return;
      clearInterval(this.clock!);
      this.clock = null;
    }, CLOCK_MS);
  }

  /** Guarda en las cuentas V3D1 los resultados pendientes y avisa a cada quien. */
  private saveRecords() {
    const records = this.room.takeRecords();
    if (!records.length) return;
    const who = new Map(records.map((r) => [r.account, this.accounts(r.account)]));
    this.ctx.waitUntil(
      saveResults(this.env, this.matchId, records).then((ok) => {
        for (const conns of who.values())
          for (const c of conns) {
            if (c.readyState !== WebSocket.OPEN) continue;
            this.send(c, ok ? { t: 'saved' } : { t: 'error', text: 'No se pudo guardar tu resultado' });
          }
      }),
    );
  }

  private accounts(account: string) {
    return [...this.live].filter((c) => this.room.member(c.id)?.account === account);
  }

  private afterLeave(name: string) {
    this.saveRecords();
    if (this.room.empty) {
      this.chat = [];
      this.stopLoop();
      return;
    }
    this.notice(`${name} salió de la sala`);
    this.sendRoom();
    this.rematch();
  }

  private seed = () => crypto.getRandomValues(new Uint32Array(1))[0];

  private rematch() {
    if (this.room.phase !== 'over') return;
    if (this.room.rematch(this.seed())) this.startLoop();
    // aunque no empiece (por ejemplo, faltan rivales), pudo volver a la sala de espera
    if (this.room.phase !== 'over') this.sendRoom();
  }

  // ----- conexiones -----

  onConnect(conn: Connection) {
    this.live.add(conn);
  }

  onMessage(conn: Connection, raw: WSMessage) {
    if (typeof raw !== 'string' || raw.length > MAX_TOKEN || !this.allow(conn.id)) return;
    let msg: ClientMsg;
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }
    if (!msg || typeof msg !== 'object' || (raw.length > MAX_MESSAGE && msg.t !== 'account')) return;
    try {
      this.handle(conn, msg);
    } catch (e) {
      // Un mensaje dañado no puede dejar muda la conexión
      if (!(e instanceof RuleError)) console.error('Mensaje no válido', msg.t, String(e));
      else if (msg.t !== 'hello') this.send(conn, { t: 'error', text: e.message });
      else this.send(conn, { t: 'denied', text: e.message, empty: e instanceof EmptyRoomError });
    }
  }

  private allow(id: string): boolean {
    const second = Math.floor(Date.now() / 1000);
    const u = this.usage.get(id) ?? { second, count: 0, lastChat: 0, lastEmote: 0, lastAccount: 0 };
    if (u.second !== second) {
      u.second = second;
      u.count = 0;
    }
    u.count++;
    this.usage.set(id, u);
    return u.count <= MAX_PER_SECOND;
  }

  /** De quién es la conexión y cómo viste. Si solo falla lo segundo, sus resultados se guardan igual. */
  private async identify(id: string, token: string) {
    const account = await whoIs(this.env, token);
    if (!account) return;
    this.room.identify(id, account);
    const { look, open } = await lookOf(this.env, account);
    this.room.identify(id, account, look, open);
    if (this.room.has(id)) this.sendRoom();
  }

  private handle(conn: Connection, msg: ClientMsg) {
    const { room } = this;
    const id = conn.id;
    room.touch(id);
    switch (msg.t) {
      case 'hello': {
        const known = !!room.member(id);
        const me = room.join(id, msg.name, asColors(msg.color, msg.second), msg.mode, msg.create === true);
        this.watch();
        this.send(conn, { t: 'chat', msgs: this.chat });
        if (me && !known) this.notice(`${me.name} entró a la sala`);
        this.sendRoom();
        if (room.match) this.send(conn, { t: 'tick', s: room.match.snapshot(true) });
        return;
      }
      case 'account': {
        const u = this.usage.get(id)!;
        if (typeof msg.token !== 'string' || !room.has(id) || Date.now() - u.lastAccount < ACCOUNT_GAP_MS) return;
        u.lastAccount = Date.now();
        this.identify(id, msg.token).catch((e) => console.error('No se pudo comprobar la cuenta', String(e)));
        return;
      }
      case 'emote': {
        const u = this.usage.get(id)!;
        const slot = room.emote(id, msg.key);
        if (slot === null || Date.now() - u.lastEmote < EMOTE_GAP_MS) return;
        u.lastEmote = Date.now();
        this.sendAll({ t: 'emote', slot, key: msg.key });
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
        else this.sendRoom();
        return;
      }
      case 'profile':
        room.profile(id, msg.name, asColors(msg.color, msg.second));
        break;
      case 'ready':
        room.ready(id, msg.ready);
        this.rematch();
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
      case 'bot':
        room.addBot(id);
        break;
      case 'kick': {
        const gone = room.kick(id, msg.slot);
        if (gone.bot) break;
        for (const c of this.live) if (c.id === gone.id) this.send(c, { t: 'denied', text: 'El anfitrión te sacó de esta sala' });
        this.afterLeave(gone.name);
        return;
      }
      case 'again':
        room.again(id);
        break;
      case 'start':
        room.start(id, this.seed());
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
    if (!this.room.has(conn.id)) return;
    this.room.offline(conn.id, Date.now());
    this.sendRoom();
    this.rematch();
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
    const { host, origin: site, pathname, protocol, search } = new URL(req.url);
    if (protocol === 'http:' && env.FORCE_HTTPS === 'true') {
      return Response.redirect(`https://${host}${pathname}${search}`, 301);
    }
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
    const res = await env.ASSETS.fetch(req);
    // El nombre de estos archivos cambia con su contenido, así que valen para siempre. Un 404 no:
    // justo al publicar puede faltar alguno por unos segundos, y el navegador lo recordaría
    if (!pathname.startsWith('/_next/static/') || (res.status !== 200 && res.status !== 304)) return res;
    const kept = new Response(res.body, res);
    kept.headers.set('Cache-Control', 'public, max-age=31536000, immutable');
    return kept;
  },
} satisfies ExportedHandler<Env>;
