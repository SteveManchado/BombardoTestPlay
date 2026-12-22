'use client';

import { useState } from 'react';
import { PALETTE, alike, asColor, toHex, toRgb } from '@bb/engine';
import { saveProfile, useSaved } from '@/lib/profile';
import { Soldier } from './Look';

const SLOTS = [
  ['color', 'Favorito', 'Pinta tu uniforme'],
  ['second', 'Secundario', 'Si en la sala alguien ya lleva uno muy parecido'],
] as const;
const CHANNELS = ['Rojo', 'Verde', 'Azul'] as const;

/** Tus dos colores, a gusto: por canal, en hexadecimal o desde un color de partida. */
export function ColorFields() {
  const me = useSaved();
  const [slot, setSlot] = useState<'color' | 'second'>('color');
  /** Lo que se está escribiendo, mientras no sea un color completo. */
  const [typed, setTyped] = useState<string | null>(null);
  const hex = me[slot];
  const rgb = toRgb(hex);
  const pick = (next: string) => {
    setTyped(null);
    saveProfile({ [slot]: next });
  };
  const channel = (i: number, v: number) => toHex(rgb.map((old, j) => (i === j ? v : old)));
  return (
    <fieldset className="colors">
      <legend>Tus colores</legend>
      <div className="pair">
        {SLOTS.map(([key, name, hint]) => (
          <button
            key={key}
            type="button"
            aria-pressed={slot === key}
            style={{ '--c': me[key] } as React.CSSProperties}
            onClick={() => {
              setSlot(key);
              setTyped(null);
            }}
          >
            <Soldier color={me[key]} skin={me.wallet?.equipped.skin} size={72} />
            <strong>{name}</strong>
            <small>{hint}</small>
          </button>
        ))}
      </div>
      <div className="mixer">
        {CHANNELS.map((name, i) => (
          <label key={name}>
            {name}
            <input
              type="range"
              max={255}
              value={rgb[i]}
              style={{ background: `linear-gradient(90deg, ${channel(i, 0)}, ${channel(i, 255)})` }}
              onChange={(e) => pick(channel(i, e.target.valueAsNumber))}
            />
            <output>{rgb[i]}</output>
          </label>
        ))}
      </div>
      <div className="presets">
        <label className="field">
          Código
          <input
            value={typed ?? hex}
            maxLength={7}
            spellCheck={false}
            autoComplete="off"
            onChange={(e) => {
              const full = asColor(e.target.value.replace(/^#?/, '#'));
              if (full) pick(full);
              else setTyped(e.target.value);
            }}
            onFocus={(e) => e.target.select()}
            onBlur={() => setTyped(null)}
          />
        </label>
        <div role="group" aria-label="Colores de partida">
          {PALETTE.map((c) => (
            <button key={c} type="button" aria-label={`Color ${c}`} aria-pressed={c === hex} style={{ background: c }} onClick={() => pick(c)} />
          ))}
        </div>
      </div>
      {alike(me.color, me.second) && <p className="note">Tus dos colores se parecen mucho: cambia uno para que el secundario te sirva de repuesto</p>}
    </fieldset>
  );
}
