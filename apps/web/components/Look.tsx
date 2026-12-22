'use client';

import { useEffect, useRef } from 'react';
import { rankOf, wornItem, xpOf, type Item, type Outfit } from '@bb/engine';
import { cleanStats } from '@/lib/profile';
import { bombNow, CHEER, FUSE, STAIN, fireNow, flamePos, heroSheet, IDLE, loadLook, loadSprites } from '@/lib/game/sprites';
import { artUrl, hasSheet } from '@/lib/looks';
import type { PlayerRow } from '@/lib/auth';
import { Icon } from './bits';

/** Un lienzo pequeño, a los píxeles exactos de la pantalla, que se pinta cuando sus dibujos terminan de cargar. */
function Pixels(props: {
  of: string;
  size: number;
  /** Cuadros de la animación. Con 1, `frame` llega como null: un dibujo quieto. */
  frames?: number;
  paint: (ctx: CanvasRenderingContext2D) => Promise<(w: number, frame: number | null) => void>;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const { size, frames = 1 } = props;
  const paint = useRef(props.paint);
  paint.current = props.paint;
  useEffect(() => {
    let gone = false;
    let timer: ReturnType<typeof setInterval> | undefined;
    const ctx = canvas.current!.getContext('2d')!;
    paint.current(ctx).then(
      (draw) => {
        if (gone) return;
        // el CSS lo achica en algunas pantallas
        const w = Math.round((ctx.canvas.clientWidth || size) * devicePixelRatio);
        Object.assign(ctx.canvas, { width: w, height: w });
        ctx.imageSmoothingQuality = 'high';
        if (frames === 1 || matchMedia('(prefers-reduced-motion: reduce)').matches) return draw(w, null);
        let frame = 0;
        draw(w, 0);
        timer = setInterval(() => draw(w, (frame = (frame + 1) % frames)), 125);
      },
      () => {},
    );
    return () => {
      gone = true;
      clearInterval(timer);
    };
  }, [props.of, size, frames]);
  return <canvas ref={canvas} className="soldier" style={{ width: size, height: size }} aria-hidden />;
}

type Sheet = HTMLImageElement | HTMLCanvasElement;
/** Copia un cuadro de una lámina a todo el lienzo. Al ampliar, primero por un número entero: así todos los píxeles miden lo mismo. */
function fit(ctx: CanvasRenderingContext2D, sheet: Sheet, x: number, y: number, s: number, w: number) {
  const k = Math.ceil(w / s);
  if (k > 1) {
    const big = document.createElement('canvas');
    big.width = big.height = s * k;
    const c = big.getContext('2d')!;
    c.imageSmoothingEnabled = false;
    c.drawImage(sheet, x, y, s, s, 0, 0, s * k, s * k);
    [sheet, x, y, s] = [big, 0, 0, s * k];
  }
  ctx.drawImage(sheet, x, y, s, s, 0, 0, w, w);
}

/** El recluta con su uniforme y su color. `bust`: solo la cabeza, para el retrato. */
export function Soldier(props: { color: string; skin?: string; cheer?: boolean; bust?: boolean; size?: number }) {
  const { color, skin = 'recluta', cheer = false, bust = false, size = 64 } = props;
  return (
    <Pixels
      of={`${skin}/${color}/${cheer}/${bust}`}
      size={size}
      paint={async (ctx) => {
        const hero = await heroSheet(skin, color).catch(() => heroSheet('recluta', color));
        const [x, y] = cheer ? CHEER : IDLE.down;
        const s = hero.width / 4;
        return (w) => (bust ? fit(ctx, hero, (x + 6 / 32) * s, (y + 1 / 32) * s, (s * 20) / 32, w) : fit(ctx, hero, x * s, y * s, s, w));
      }}
    />
  );
}

/** Una casilla de una lámina de 4×4. */
export function Sprite({ sheet, cell, size }: { sheet: string; cell: number; size: number }) {
  return (
    <span
      className="icon"
      aria-hidden
      style={{
        width: size,
        height: size,
        backgroundImage: `url('${artUrl(sheet)}')`,
        backgroundSize: size * 4,
        backgroundPosition: `-${(cell % 4) * size}px -${(cell >> 2) * size}px`,
      }}
    />
  );
}

function Bomb({ name, size }: { name: string; size: number }) {
  return (
    <Pixels
      of={name}
      size={size}
      paint={async (ctx) => {
        const { bombs } = await loadSprites();
        await loadLook('bomb', name).catch(() => {});
        const look = bombNow(name);
        const [x, y] = look?.cell ?? FUSE[0];
        const sheet = look?.sheet ?? bombs;
        const s = sheet.width / 4;
        return (w) => fit(ctx, sheet, x * s, y * s, s, w);
      }}
    />
  );
}

/** La explosión entera, de una casilla de alcance. En grande se ve animada, con el mismo ritmo que en la partida. */
function Fire({ name, size }: { name: string; size: number }) {
  return (
    <Pixels
      of={name}
      size={size}
      frames={size > 96 ? 12 : 1}
      paint={async (ctx) => {
        const { fire } = await loadSprites();
        await loadLook('fire', name).catch(() => {});
        const sheet = fireNow(name) ?? fire;
        const s = sheet.width / 4;
        const put = ([x, y]: readonly [number, number], turn: number, at: number) => {
          ctx.save();
          ctx.translate(96, 96);
          if (turn === 2) ctx.scale(-1, 1);
          else ctx.rotate((turn * Math.PI) / 2);
          ctx.drawImage(sheet, x * s, y * s, s, s, at * 64 - 32, -32, 64, 64);
          ctx.restore();
        };
        return (w, frame) => {
          ctx.setTransform(w / 192, 0, 0, w / 192, 0, 0);
          ctx.clearRect(0, 0, 192, 192);
          ctx.imageSmoothingEnabled = w / 3 < s;
          // cuatro cuadros de explosión, la mancha y un respiro. Quieta: el cuadro en que está más llena
          // en la vitrina los cuatro cuadros duran lo mismo, para que se aprecien
          const left = frame === null ? 0.7 : ([1, 0.7, 0.3, 0.05][frame] ?? 0);
          if (left <= 0) {
            if (frame! < 10) put(STAIN[frame! < 8 ? 0 : 1], 0, 0);
            return;
          }
          for (let i = 0; i < 4; i++) {
            put(flamePos('arm', left), i, 0.5);
            put(flamePos('tip', left), i, 1);
          }
          put(flamePos('center', left), 0, 0);
        };
      }}
    />
  );
}

/** El retrato con su marco. */
export function Avatar({ outfit, color, size = 56 }: { outfit?: Outfit | null; color: string; size?: number }) {
  const face = wornItem(outfit, 'face');
  const frame = wornItem(outfit, 'frame');
  const art = frame.art && hasSheet(frame.art[0]) ? frame.art : null;
  const [a, b] = frame.ramp ?? [];
  const inner = Math.round(size * 0.76);
  return (
    <span className="avatar" data-frame={art ? 'art' : frame.rarity} style={{ width: size, height: size, '--a': a, '--b': b } as React.CSSProperties}>
      <span className="face" style={{ width: inner, height: inner }}>
        {face.art ? <Sprite sheet={face.art[0]} cell={face.art[1]} size={inner} /> : <Soldier color={color} skin={wornItem(outfit, 'skin').key} bust size={inner} />}
      </span>
      {/* el marco dibujado deja aire alrededor en su casilla: más grande, para que abrace el retrato */}
      {art && <Sprite sheet={art[0]} cell={art[1]} size={Math.round(size * 1.3)} />}
    </span>
  );
}

/** El fondo de una tarjeta, para `style`. */
export function cardStyle(item: Item): React.CSSProperties {
  if (item.art && hasSheet(item.art[0])) {
    const [sheet, cell] = item.art;
    return { background: `url('${artUrl(sheet)}') ${(cell % 2) * 100}% ${((cell >> 1) / 3) * 100}% / 200% 400%` };
  }
  const [a, b] = item.ramp ?? ['#32304f', '#4a4770'];
  const block = `linear-gradient(135deg, ${b} 25%, transparent 25% 50%, ${b} 50% 75%, transparent 75%)`;
  return item.rarity === 'raro'
    ? { background: `linear-gradient(90deg, ${a} 45%, transparent), ${block} 0 0 / 32px 32px, ${a}` }
    : { background: `linear-gradient(115deg, ${a} 55%, ${b} 55% 68%, ${a} 68% 76%, ${b} 76%)` };
}

/** Cómo se ve un objeto en la tienda o entre los premios. */
export function ItemArt({ item, color, outfit, size = 72 }: { item: Item; color: string; outfit?: Outfit; size?: number }) {
  switch (item.kind) {
    case 'skin':
      return <Soldier color={color} skin={item.key} size={size} />;
    case 'bomb':
      return <Bomb name={item.key} size={size} />;
    case 'fire':
      return <Fire name={item.key} size={size} />;
    case 'frame':
      return <Avatar outfit={{ ...outfit, frame: item.key }} color={color} size={size} />;
    case 'card':
      return <span className="swatch" style={{ ...cardStyle(item), width: size * 1.5 }} />;
    case 'title':
      return <span className="titled" style={{ minHeight: size }}>{item.key === 'ninguno' ? '—' : item.name}</span>;
    case 'emote':
      return <Sprite sheet={item.art![0]} cell={item.art![1]} size={size} />;
    case 'face':
      return item.art ? <Sprite sheet={item.art[0]} cell={item.art[1]} size={size} /> : <Soldier color={color} skin={outfit?.skin} bust size={size} />;
  }
}

/** El título, si lleva uno. */
export function Title({ outfit }: { outfit?: Outfit | null }) {
  const t = wornItem(outfit, 'title');
  return t.key === 'ninguno' ? null : (
    <span className="title" data-rarity={t.rarity}>
      {t.name}
    </span>
  );
}

const MODE_NAMES = { pvp: 'Batalla', war: 'Guerra', teams: 'Equipos', coop: 'Campaña' } as const;

/** La ficha de un jugador: es lo que ven los demás. */
export function PlayerCard({ player: p, children }: { player: PlayerRow; children?: React.ReactNode }) {
  const s = cleanStats(p.stats);
  const rank = rankOf(xpOf(s));
  const figures: [React.ComponentProps<typeof Icon>['kind'], string, React.ReactNode][] = [
    ['trophy', 'Victorias', s.wins],
    ['battle', 'Batallas', s.battles],
    ['medals', 'Puntos', s.points],
    ['map', 'Nivel de campaña', s.level],
    ['ready', 'Retos cobrados', p.claimed],
    ['spray', 'Cosméticos', p.owned],
  ];
  return (
    <article className="panel card">
      <header style={cardStyle(wornItem(p.equipped, 'card'))}>
        <Avatar outfit={p.equipped} color={p.color} size={104} />
        <div>
          <h1>
            {p.username} <small>#{p.tag}</small>
          </h1>
          <Title outfit={p.equipped} />
        </div>
        <Soldier color={p.color} skin={p.equipped.skin} cheer size={88} />
      </header>
      {p.bio && <p className="bio">{p.bio}</p>}
      <div className="rank">
        {hasSheet('insignias') ? <Sprite sheet="insignias" cell={rank.index} size={48} /> : <Icon kind="host" size={48} />}
        <div>
          <strong>{rank.name}</strong>
          <progress value={rank.next?.progress ?? 1} aria-label="Avance hacia el siguiente rango" />
          <small>{rank.next ? `${rank.next.left} de experiencia para ser ${rank.next.name}` : 'El rango más alto'}</small>
        </div>
      </div>
      <dl className="record">
        {figures.map(([icon, label, value]) => (
          <div key={label}>
            <Icon kind={icon} size={36} />
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <div className="fielding">
        <ItemArt item={wornItem(p.equipped, 'bomb')} color={p.color} size={56} />
        <ItemArt item={wornItem(p.equipped, 'fire')} color={p.color} size={72} />
        {!!p.recent?.length && (
          <div>
            <small>Últimas partidas</small>
            <ol className="recent">
              {p.recent.map((r, i) => (
                <li key={i} data-won={r.won} title={`${MODE_NAMES[r.mode]}: ${r.won ? 'ganó' : 'perdió'}, ${r.points} puntos`}>
                  <span className="sr">{`${MODE_NAMES[r.mode]}: ${r.won ? 'ganó' : 'perdió'}`}</span>
                </li>
              ))}
            </ol>
          </div>
        )}
      </div>
      {children}
    </article>
  );
}
