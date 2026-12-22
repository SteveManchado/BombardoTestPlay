// Prueba de extremo a extremo: una batalla de cuatro y una guerra por equipos de ocho en un servidor de salas real.
// Uso: npm run smoke            (contra el servidor local, `npm run dev`)
//      npm run smoke -- HOST    (contra uno publicado, por ejemplo bombardo.v3d1.com)
import assert from 'node:assert/strict';

const host = process.argv[2] ?? '127.0.0.1:1998';
const proto = /^(localhost|127\.)/.test(host) ? 'ws' : 'wss';
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newCode = () => Array.from({ length: 5 }, () => ALPHABET[Math.floor(Math.random() * ALPHABET.length)]).join('');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function until(what, check, ms = 8000) {
  const end = Date.now() + ms;
  while (!check()) {
    if (Date.now() > end) throw new Error(`No ocurrió a tiempo: ${what}`);
    await wait(15);
  }
}

const code = newCode();
class Player {
  constructor(name, room = code, mode = 'pvp', create = false) {
    this.create = create;
    this.code = room;
    this.mode = mode;
    this.name = name;
    this.key = `smoke-${name}-${Math.random().toString(36).slice(2)}`;
    this.fallen = new Set();
    this.ticks = 0;
  }
  async enter() {
    const ws = new WebSocket(`${proto}://${host}/parties/room/${this.code}?_pk=${this.key}`);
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
    this.send({ t: 'hello', name: this.name, color: '#d04648', second: '#4a8fe7', mode: this.mode, create: this.create });
  }
  send(m) {
    this.ws.send(JSON.stringify(m));
  }
  get me() {
    return this.snap.f.find((f) => f.i === this.room.you);
  }
}

const lost = new Player('Perdido');
await lost.enter();
await until('un código sin sala no crea nada', () => lost.refused);
assert.match(lost.refused, /No hay nadie/);
lost.ws.close();

const team = ['Ana', 'Beto', 'Caro', 'Dani'].map((n) => new Player(n, code, 'pvp', n === 'Ana'));
const [ana, beto, caro, dani] = team;
for (const p of team) {
  await p.enter();
  await until(`${p.name} entra`, () => p.room);
}
await until('la sala tiene cuatro personas', () => ana.room.players.length === 4);
assert.equal(new Set(ana.room.players.map((p) => p.color)).size, 4, 'colores distintos');

const late = new Player('Extra');
await late.enter();
await until('la quinta persona espera puesto', () => late.room?.you === 0);
late.ws.close();

ana.send({ t: 'start' });
await until('no se empieza sin estar listos', () => ana.refused);
for (const p of [beto, caro, dani]) p.send({ t: 'ready', ready: true });
await until('todos listos', () => ana.room.players.filter((p) => p.ready).length === 3);
ana.send({ t: 'start' });
await until('empieza la partida', () => team.every((p) => p.snap?.n >= 0));

const from = ana.me.x;
ana.send({ t: 'step', e: ana.me.e, d: from === 32 ? 'right' : 'left' });
await until('todos ven moverse a Ana', () => team.every((p) => p.snap.f.find((f) => f.i === 1).x === from + (from === 32 ? 32 : -32)));

const [t0, n0] = [performance.now(), dani.ticks];
beto.ws.close();
await until('se nota la ausencia de Beto', () => ana.room.players.some((p) => !p.online));
await beto.enter();
await until('Beto recupera su puesto', () => ana.room.players.every((p) => p.online) && beto.room.you === 2);

dani.send({ t: 'bomb', e: dani.me.e, c: Math.round(dani.me.y / 32) * 19 + Math.round(dani.me.x / 32) });
await until('todos ven la bomba de Dani', () => team.every((p) => p.field.bombs.some(([, owner]) => owner === 4)));
await until('Dani cae en su propia bomba', () => team.every((p) => p.fallen.has(4)));
await until('Dani reaparece', () => dani.me.a === 1);
const rate = (dani.ticks - n0) / ((performance.now() - t0) / 1000);
assert.ok(rate > 26 && rate < 34, `el reloj va a ${rate.toFixed(1)} ticks por segundo`);

for (const p of [caro, dani]) p.send({ t: 'leave' });
await wait(100);
beto.send({ t: 'leave' });
await until('gana quien se queda', () => ana.room.phase === 'over');
assert.equal(ana.room.result.winner, 1);
ana.send({ t: 'again' });
await until('vuelve a la sala de espera', () => ana.room.phase === 'lobby');
ana.send({ t: 'bot' });
ana.send({ t: 'start' });
await until('juega contra un bot', () => ana.room.phase === 'playing' && ana.room.players[1].bot);
ana.send({ t: 'leave' });
await wait(50);
for (const p of team) p.ws.close();
console.log(`✓ Sala ${code}: 4 jugadores, reconexión, bombas y final correctos (${rate.toFixed(1)} ticks/s)`);

// ----- guerra por equipos: ocho jugadores -----
const big = newCode();
const army = Array.from({ length: 8 }, (_, i) => new Player(`Rec${i + 1}`, big, 'teams', i === 0));
for (const p of army) {
  await p.enter();
  await until(`${p.name} entra`, () => p.room);
}
const boss = army[0];
await until('hay ocho personas, cuatro por equipo', () => [1, 2].every((t) => boss.room.players.filter((p) => p.team === t).length === 4));
const ninth = new Player('Noveno', big, 'teams');
await ninth.enter();
await until('la novena persona espera puesto', () => ninth.room?.you === 0);
ninth.ws.close();
for (const p of army.slice(1)) p.send({ t: 'ready', ready: true });
await until('los ocho están listos', () => boss.room.players.filter((p) => p.ready).length === 7);
boss.send({ t: 'start' });
await until('empieza la guerra', () => army.every((p) => p.snap?.n >= 0));
assert.deepEqual([boss.field.cols, boss.field.rows, boss.snap.f.length], [19, 13, 8]);
const [t1, n1] = [performance.now(), army[7].ticks];
for (const p of army) p.send({ t: 'bomb', e: p.me.e, c: Math.round(p.me.y / 32) * 19 + Math.round(p.me.x / 32) });
await until('las ocho bombas llegan a todos', () => army.every((p) => p.field.bombs.length === 8));
await until('explotan', () => army.every((p) => p.fallen.size === 8));
const bigRate = (army[7].ticks - n1) / ((performance.now() - t1) / 1000);
assert.ok(bigRate > 26 && bigRate < 34, `el reloj de la guerra va a ${bigRate.toFixed(1)} ticks por segundo`);
for (const i of [0, 2, 4, 6]) army[i].send({ t: 'leave' });
await until('gana el equipo que se queda', () => army[1].room.phase === 'over');
assert.equal(army[1].room.result.winner, 'blue');
for (const i of [1, 3, 5, 7]) army[i].send({ t: 'leave' });
await wait(50);
for (const p of army) p.ws.close();
console.log(`✓ Sala ${big}: 8 jugadores, 4 contra 4 (${bigRate.toFixed(1)} ticks/s)`);
