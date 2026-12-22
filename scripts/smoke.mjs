// Prueba de extremo a extremo: cuatro jugadores se conectan a un servidor de salas real y juegan.
// Uso: npm run smoke            (contra el servidor local, `npm run dev`)
//      npm run smoke -- HOST    (contra uno publicado, por ejemplo bombardo-server.cuenta.workers.dev)
import assert from 'node:assert/strict';

const host = process.argv[2] ?? '127.0.0.1:1998';
const proto = /^(localhost|127\.)/.test(host) ? 'ws' : 'wss';
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const code = Array.from({ length: 5 }, () => ALPHABET[Math.floor(Math.random() * ALPHABET.length)]).join('');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function until(what, check, ms = 8000) {
  const end = Date.now() + ms;
  while (!check()) {
    if (Date.now() > end) throw new Error(`No ocurrió a tiempo: ${what}`);
    await wait(15);
  }
}

class Player {
  constructor(name) {
    this.name = name;
    this.key = `smoke-${name}-${Math.random().toString(36).slice(2)}`;
    this.fallen = new Set();
    this.ticks = 0;
  }
  async enter() {
    const ws = new WebSocket(`${proto}://${host}/parties/room/${code}?_pk=${this.key}`);
    this.ws = ws;
    ws.onmessage = ({ data }) => {
      const m = JSON.parse(data);
      if (m.t === 'room') this.room = m.room;
      if (m.t === 'denied' || m.t === 'error') this.refused = m.text;
      if (m.t === 'chat') this.chat = m.msgs;
      if (m.t !== 'tick') return;
      this.ticks++;
      this.snap = m.s;
      if (m.s.field) this.field = m.s.field;
      for (const ev of m.s.ev ?? []) if (ev.e === 'die') this.fallen.add(ev.slot);
    };
    await new Promise((ok, no) => ((ws.onopen = ok), (ws.onerror = () => no(new Error(`Sin conexión con ${host}`)))));
    this.send({ t: 'hello', name: this.name, color: 0, mode: 'pvp' });
  }
  send(m) {
    this.ws.send(JSON.stringify(m));
  }
  get me() {
    return this.snap.f.find((f) => f.i === this.room.you);
  }
}

const team = ['Ana', 'Beto', 'Caro', 'Dani'].map((n) => new Player(n));
const [ana, beto, caro, dani] = team;
for (const p of team) {
  await p.enter();
  await until(`${p.name} entra`, () => p.room);
}
await until('la sala tiene cuatro personas', () => ana.room.players.length === 4);
assert.equal(new Set(ana.room.players.map((p) => p.color)).size, 4, 'colores distintos');

const late = new Player('Extra');
await late.enter();
await until('la quinta persona no cabe', () => late.refused);
assert.match(late.refused, /llena/);
late.ws.close();

ana.send({ t: 'start' });
await until('no se empieza sin estar listos', () => ana.refused);
for (const p of [beto, caro, dani]) p.send({ t: 'ready', ready: true });
await until('todos listos', () => ana.room.players.filter((p) => p.ready).length === 3);
ana.send({ t: 'start' });
await until('empieza la partida', () => team.every((p) => p.snap?.n >= 0));

const from = ana.me.x;
ana.send({ t: 'step', e: ana.me.e, d: 'right' });
await until('todos ven moverse a Ana', () => team.every((p) => p.snap.f.find((f) => f.i === 1).x === from + 32));

const [t0, n0] = [performance.now(), dani.ticks];
beto.ws.close();
await until('se nota la ausencia de Beto', () => ana.room.players.some((p) => !p.online));
await beto.enter();
await until('Beto recupera su puesto', () => ana.room.players.every((p) => p.online) && beto.room.you === 2);

dani.send({ t: 'bomb', e: dani.me.e, c: 9 * 15 + 1 });
await until('todos ven la bomba de Dani', () => team.every((p) => p.field.bombs.some(([, owner]) => owner === 4)));
await until('Dani cae en su propia bomba', () => team.every((p) => p.fallen.has(4)));
await until('Dani reaparece', () => dani.me.a === 1);
const rate = (dani.ticks - n0) / ((performance.now() - t0) / 1000);
assert.ok(rate > 26 && rate < 34, `el reloj va a ${rate.toFixed(1)} ticks por segundo`);

for (const p of [beto, caro, dani]) p.send({ t: 'leave' });
await until('gana quien se queda', () => ana.room.phase === 'over');
assert.equal(ana.room.result.winner, 1);
ana.send({ t: 'again' });
await until('vuelve a la sala de espera', () => ana.room.phase === 'lobby');
ana.send({ t: 'leave' });
await wait(50);
for (const p of team) p.ws.close();
console.log(`✓ Sala ${code}: 4 jugadores, reconexión, bombas y final correctos (${rate.toFixed(1)} ticks/s)`);
