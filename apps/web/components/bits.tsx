import { COLOR_COUNT, NAME_MAX, type ItemKind } from '@bb/engine';
import { COLORS } from '@/lib/config';
import { ITEM } from '@/lib/game/sprites';
import type { Profile } from '@/lib/profile';

/** Un dibujo de la hoja de objetos. */
export function Icon({ kind, size = 32 }: { kind: ItemKind; size?: number }) {
  const [x, y] = ITEM[kind];
  return (
    <span
      className="icon"
      aria-hidden
      style={{ width: size, height: size, backgroundSize: `${size * 7}px ${size * 5}px`, backgroundPosition: `-${x * size}px -${y * size}px` }}
    />
  );
}

export function ProfileFields({
  value,
  onChange,
  taken = [],
  disabled = false,
}: {
  value: Profile;
  onChange: (p: Profile) => void;
  taken?: number[];
  disabled?: boolean;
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
          onChange={(e) => onChange({ ...value, name: e.target.value })}
        />
      </label>
      <div className="swatches" role="group" aria-label="Tu color">
        {COLORS.slice(0, COLOR_COUNT).map((c, i) => (
          <button
            key={c.name}
            type="button"
            aria-label={c.name}
            aria-pressed={value.color === i}
            disabled={taken.includes(i)}
            style={{ background: c.hex }}
            onClick={() => onChange({ ...value, color: i })}
          />
        ))}
      </div>
    </fieldset>
  );
}
