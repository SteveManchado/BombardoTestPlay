'use client';

import { useEffect, useRef } from 'react';
import { COLOR_COUNT, NAME_MAX, type ItemKind } from '@bb/engine';
import { COLORS } from '@/lib/config';
import { CHEER, IDLE, ITEM, loadSprites, type Pos } from '@/lib/game/sprites';
import type { Profile } from '@/lib/profile';

const UI = {
  sound: [0, 0],
  muted: [1, 0],
  invite: [2, 0],
  exit: [3, 0],
  host: [0, 1],
  ready: [1, 1],
  waiting: [2, 1],
  offline: [3, 1],
  battle: [0, 2],
  campaign: [1, 2],
  trophy: [2, 2],
  medals: [3, 2],
  map: [0, 3],
  clock: [1, 3],
  chat: [2, 3],
  play: [3, 3],
} as const satisfies Record<string, Pos>;

/** Un objeto del juego o un icono de la interfaz. */
export function Icon({ kind, size = 32 }: { kind: ItemKind | keyof typeof UI; size?: number }) {
  const item = kind in ITEM;
  const [x, y] = item ? ITEM[kind as ItemKind] : UI[kind as keyof typeof UI];
  return (
    <span
      className={item ? 'icon item' : 'icon'}
      aria-hidden
      style={{ width: size, height: size, backgroundSize: size * 4, backgroundPosition: `-${x * size}px -${y * size}px` }}
    />
  );
}

/** El recluta con el uniforme de un color. */
export function Soldier({ color, cheer = false, size = 64 }: { color: number; cheer?: boolean; size?: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let gone = false;
    loadSprites().then(
      ({ hero }) => {
        const ctx = canvas.current?.getContext('2d');
        if (gone || !ctx) return;
        const [x, y] = cheer ? CHEER : IDLE.down;
        ctx.clearRect(0, 0, 32, 32);
        ctx.drawImage(hero[color], x * 32, y * 32, 32, 32, 0, 0, 32, 32);
      },
      () => {},
    );
    return () => {
      gone = true;
    };
  }, [color, cheer]);
  return <canvas ref={canvas} className="soldier" width={32} height={32} style={{ width: size, height: size }} aria-hidden />;
}

export function ProfileFields({
  value,
  onChange,
  taken = [],
  disabled = false,
  uniform = true,
}: {
  value: Profile;
  onChange: (p: Profile) => void;
  taken?: number[];
  disabled?: boolean;
  /** Si se puede elegir color. */
  uniform?: boolean;
}) {
  return (
    <fieldset className="profile" disabled={disabled}>
      <legend className="sr">Tu jugador</legend>
      <label className="field">
        Tu nombre
        <input
          value={value.name}
          maxLength={NAME_MAX}
          autoComplete="nickname"
          placeholder="Jugador"
          onChange={(e) => onChange({ name: e.target.value, color: value.color })}
        />
      </label>
      {uniform && (
        <div className="swatches" role="group" aria-label="Tu color">
          {COLORS.slice(0, COLOR_COUNT).map((c, i) => (
            <button
              key={c.name}
              type="button"
              aria-label={c.name}
              aria-pressed={value.color === i}
              disabled={taken.includes(i)}
              style={{ background: c.hex }}
              onClick={() => onChange({ name: value.name, color: i })}
            />
          ))}
        </div>
      )}
    </fieldset>
  );
}
