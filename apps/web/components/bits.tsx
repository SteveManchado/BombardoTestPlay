'use client';

import { useEffect, useState } from 'react';
import { NAME_MAX, type ItemKind } from '@bb/engine';
import { ITEM, type Pos } from '@/lib/game/sprites';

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

/** Dibujos de controles.png. */
const CONTROL = {
  expand: [0, 1],
  shrink: [1, 1],
  rotate: [2, 1],
  podium: [0, 2],
  shop: [1, 2],
  coin: [2, 2],
  chest: [3, 2],
  lock: [0, 3],
  spray: [1, 3],
  helmet: [2, 3],
} as const satisfies Record<string, Pos>;

const SHEETS = [
  ['item', ITEM],
  ['control', CONTROL],
  ['', UI],
] as const;

/** Un objeto del juego o un icono de la interfaz. */
export function Icon({ kind, size = 32 }: { kind: ItemKind | keyof typeof CONTROL | keyof typeof UI; size?: number }) {
  const [sheet, cells] = SHEETS.find(([, s]) => kind in s)!;
  const [x, y] = (cells as Record<string, Pos>)[kind];
  return (
    <span
      className={`icon ${sheet}`}
      aria-hidden
      style={{ width: size, height: size, backgroundSize: size * 4, backgroundPosition: `-${x * size}px -${y * size}px` }}
    />
  );
}

/** Pide un segundo toque para lo que no se puede deshacer. */
export function SureButton(props: { label: string; ask: string; className: string; disabled?: boolean; onSure: () => void; children: React.ReactNode }) {
  const [sure, setSure] = useState(false);
  useEffect(() => {
    if (!sure) return;
    const id = setTimeout(() => setSure(false), 3000);
    return () => clearTimeout(id);
  }, [sure]);
  return (
    <button
      type="button"
      className={props.className}
      disabled={props.disabled}
      data-sure={sure}
      aria-label={sure ? `Toca otra vez: ${props.label}` : props.label}
      onClick={() => {
        setSure(!sure);
        if (sure) props.onSure();
      }}
    >
      {sure ? props.ask : props.children}
    </button>
  );
}

export function NameField({ value, onChange, disabled = false }: { value: string; onChange: (name: string) => void; disabled?: boolean }) {
  return (
    <label className="field">
      Tu nombre
      <input value={value} maxLength={NAME_MAX} disabled={disabled} autoComplete="nickname" placeholder="Jugador" onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}
