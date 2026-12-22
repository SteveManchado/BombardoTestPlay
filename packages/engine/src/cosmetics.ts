// Catálogo de la tienda, los retos y los rangos. Este archivo manda: `npm run catalog` lo copia en
// supabase/schema.sql, que es quien cobra y entrega. Por eso no importa nada: Node lo lee tal cual

export const KINDS = ['skin', 'bomb', 'fire', 'emote', 'face', 'frame', 'card', 'title'] as const;
export type Kind = (typeof KINDS)[number];
/** Lo que se lleva puesto: una cosa de cada tipo. Las reacciones se usan todas las que tengas. */
export type Worn = Exclude<Kind, 'emote'>;

export const RARITIES = ['comun', 'raro', 'epico', 'legendario'] as const;
export type Rarity = (typeof RARITIES)[number];
const PRICE: Record<Rarity, number> = { comun: 150, raro: 400, epico: 1000, legendario: 2500 };

export interface Item {
  /** `tipo:clave` */
  id: string;
  kind: Kind;
  key: string;
  name: string;
  rarity: Rarity;
  /** Monedas. 0: lo tienen todos. null: solo se gana en un reto. */
  price: number | null;
  /** Dibujo: hoja y casilla (se cuentan de izquierda a derecha y de arriba abajo, desde 0). */
  art?: readonly [sheet: string, cell: number];
  /** Colores del dibujo que ya existe, de oscuro a claro. */
  ramp?: readonly string[];
}

type Row = readonly [key: string, name: string, rarity: Rarity, from?: 'free' | 'goal', ramp?: string];

const make = (kind: Kind, rows: readonly Row[], art?: (key: string, i: number) => Item['art']): Item[] =>
  rows.map(([key, name, rarity, from, ramp], i) => ({
    id: `${kind}:${key}`,
    kind,
    key,
    name,
    rarity,
    price: from === 'free' ? 0 : from === 'goal' ? null : PRICE[rarity] * (kind === 'skin' ? 2 : 1),
    art: art?.(key, i),
    ramp: ramp?.split(' ').map((c) => `#${c}`),
  }));
const sheet = (name: string) => (_: string, i: number) => [name, i] as const;

export const ITEMS: readonly Item[] = [
  // ----- uniformes: una hoja completa de 16 posturas cada uno -----
  ...make('skin', [['recluta', 'Recluta', 'comun', 'free']]),
  ...make(
    'skin',
    [
      ['pirata', 'Pirata', 'raro'],
      ['chef', 'Chef explosivo', 'raro'],
      ['vikingo', 'Vikingo', 'raro'],
      ['buzo', 'Buzo', 'epico'],
      ['samurai', 'Samurái', 'epico'],
      ['esqueleto', 'Esqueleto', 'epico'],
      ['robot', 'Robot', 'legendario'],
      ['caballero', 'Caballero', 'legendario'],
    ],
    (key) => [`uniforme-${key}`, 0],
  ),

  // ----- bombas: las primeras son la de siempre pintada -----
  ...make('bomb', [
    ['clasica', 'Clásica', 'comun', 'free'],
    ['cobalto', 'Cobalto', 'comun', undefined, '0f1330 26358c 3f64e0 8fc0ff'],
    ['rubi', 'Rubí', 'comun', undefined, '2a0a18 7d1436 c92f52 ff94a3'],
    ['toxica', 'Tóxica', 'raro', undefined, '0c2412 1f6b2c 55b83a c9f76f'],
    ['amatista', 'Amatista', 'raro', undefined, '1d0f38 56309a 9a5fe0 e2bdff'],
    ['chicle', 'Chicle', 'raro', undefined, '3d1233 b0417f f27db4 ffd3ea'],
    ['marfil', 'Marfil', 'epico', undefined, '3a3550 8f8aa8 d8d2e6 ffffff'],
    ['veterana', 'Veterana', 'epico', 'goal', '2b1608 7a4416 c98631 ffdf8a'],
  ]),
  ...make(
    'bomb',
    [
      ['calavera', 'Calavera', 'raro'],
      ['calabaza', 'Calabaza', 'raro'],
      ['dinamita', 'Dinamita', 'raro'],
      ['barril', 'Barril de pólvora', 'raro'],
      ['regalo', 'Regalo sorpresa', 'raro'],
      ['corazon', 'Corazón', 'raro'],
      ['despertador', 'Despertador', 'epico'],
      ['disco', 'Bola disco', 'epico'],
      ['hielo', 'Hielo', 'epico'],
      ['lava', 'Lava', 'epico'],
      ['ojo', 'Ojo', 'epico'],
      ['globo', 'Pez globo', 'epico'],
      ['cabeza-robot', 'Cabeza de robot', 'legendario'],
      ['planeta', 'Planeta', 'legendario'],
      ['dragon', 'Huevo de dragón', 'legendario'],
      ['real', 'Bomba real', 'legendario', 'goal'],
    ],
    sheet('bombas-2'),
  ),

  // ----- explosiones: el fuego de siempre con otros colores -----
  ...make('fire', [
    ['clasica', 'Fuego', 'comun', 'free'],
    ['hielo', 'Fuego helado', 'comun', undefined, '10204a 2a5fc4 56b3f0 b9f0ff ffffff'],
    ['toxico', 'Fuego tóxico', 'comun', undefined, '0c2a14 2b8a34 7fd63a dcff7a ffffff'],
    ['rosa', 'Algodón de azúcar', 'raro', undefined, '4a1240 c43c8c ff7fc0 ffd0ec ffffff'],
    ['violeta', 'Rayo violeta', 'raro', undefined, '1e0e40 6a2fc0 a86bff e4c8ff ffffff'],
    ['sangre', 'Infierno', 'raro', undefined, '1a0408 7a0c1c d8202c ff6a5a ffd9c0'],
    ['menta', 'Menta', 'epico', undefined, '06302e 0f8a7e 3fe0c0 b8fff0 ffffff'],
    ['sombra', 'Sombra', 'epico', undefined, '08060f 2c2350 5b4a94 b3a2e8 ffffff'],
    ['neon', 'Neón', 'legendario', undefined, '2a0a5e d41c9c ff4fd8 3ff0ff ffffff'],
    ['oro', 'Oro puro', 'legendario', 'goal', '4a2a06 b8780c f2c230 fff08a ffffff'],
    ['eclipse', 'Eclipse', 'legendario', 'goal', 'ffffff ffb02e e0480f 3a1030 07040d'],
  ]),
  // cada una con su propia hoja animada (ver FLAME_ROW en apps/web/lib/game/sprites.ts); los colores son los de sus chispas
  ...make(
    'fire',
    [
      ['agua', 'Globo de agua', 'raro', undefined, '123a8c 2f7de0 6cc4f5 d8f6ff ffffff'],
      ['slime', 'Slime', 'raro', undefined, '1c5a1e 4fae2c 8fe03a dcff8a ffffff'],
      ['caramelo', 'Caramelo', 'raro', undefined, '8c1f5c f0508c ffc83c 6cd8f0 ffffff'],
      ['palomitas', 'Palomitas', 'raro', undefined, 'a83220 e8b040 ffe08a fff6d8 ffffff'],
      ['burbujas', 'Burbujas', 'raro', undefined, '4a5cc0 7cb8f0 d8a8f0 c8f8ff ffffff'],
      ['confeti', 'Confeti', 'epico', undefined, '7038c0 f04f5c ffc83c 40b8e8 ffffff'],
      ['flores', 'Flores', 'epico', undefined, 'a02860 f070a8 ffd040 ffc8e0 ffffff'],
      ['tinta', 'Tinta', 'epico', undefined, '120c28 2c2058 5a3ca0 a080e8 ffffff'],
      ['cristal', 'Cristal', 'epico', undefined, '20408c 58a0e8 a0e0ff e0fbff ffffff'],
      ['rayo', 'Tormenta', 'legendario', undefined, '2c1870 5c4cf0 ffe040 fff8b0 ffffff'],
      ['galaxia', 'Galaxia', 'legendario', undefined, '180c40 6028b0 e050c8 60d0ff ffffff'],
      ['pixel', 'Error de sistema', 'legendario', undefined, '101028 f030a0 30e0e8 f8f040 ffffff'],
    ],
    (key) => [`explosion-${key}`, 0],
  ),

  // ----- reacciones -----
  ...make(
    'emote',
    [
      ['bombas', 'Guerra', 'comun', 'free'],
      ['punos', '¡Choca!', 'comun', 'free'],
      ['trofeo', 'Trofeo', 'comun', 'free'],
      ['puntos', 'Sin palabras', 'comun', 'free'],
    ],
    (_, i) => ['iconos', [8, 9, 10, 14][i]],
  ),
  ...make(
    'emote',
    [
      ['risa', 'Risa', 'comun'],
      ['enojo', 'Furia', 'comun'],
      ['llanto', 'Llanto', 'comun'],
      ['susto', 'Susto', 'comun'],
      ['guino', 'Guiño', 'comun'],
      ['amor', 'Enamorado', 'raro'],
      ['genial', 'Genial', 'raro'],
      ['mareo', 'Mareado', 'raro'],
      ['chamuscado', 'Chamuscado', 'raro'],
      ['dormido', 'Dormido', 'raro'],
      ['bandera', 'Bandera blanca', 'raro'],
      ['pulgar', 'Pulgar arriba', 'raro'],
      ['fuego', 'En llamas', 'epico'],
      ['fantasma', 'Fantasma', 'epico'],
      ['corona', 'Corona', 'epico'],
      ['diablo', 'Diablillo', 'legendario'],
    ],
    sheet('reacciones'),
  ),

  // ----- retratos: los primeros salen de las hojas del juego -----
  ...make('face', [['recluta', 'Recluta', 'comun', 'free']]),
  ...make(
    'face',
    [
      ['mina', 'Mina', 'comun'],
      ['tanque', 'Tanque', 'comun'],
      ['robot', 'Autómata', 'comun'],
      ['monociclo', 'Monociclo', 'comun'],
    ],
    (_, i) => ['enemigos', i * 4],
  ),
  ...make(
    'face',
    [
      ['bomba-oro', 'Bomba de oro', 'epico'],
      ['casco', 'Casco con estrella', 'raro'],
      ['cofre', 'Cofre', 'raro'],
    ],
    (_, i) => ['controles', [15, 14, 11][i]],
  ),
  ...make(
    'face',
    [
      ['veterano', 'Veterano', 'comun'],
      ['general', 'General', 'epico'],
      ['medica', 'Médica', 'comun'],
      ['mecanica', 'Mecánica', 'comun'],
      ['pirata', 'Pirata', 'raro'],
      ['caballero', 'Caballero', 'raro'],
      ['chef', 'Chef', 'comun'],
      ['buzo', 'Buzo', 'raro'],
      ['androide', 'Androide', 'epico'],
      ['esqueleto', 'Esqueleto', 'raro'],
      ['zombi', 'Zombi', 'raro'],
      ['vikinga', 'Vikinga', 'raro'],
      ['samurai', 'Samurái', 'epico'],
      ['maga', 'Maga', 'epico'],
      ['emperatriz', 'Emperatriz', 'legendario'],
      ['alien', 'Alien', 'legendario'],
    ],
    sheet('retratos-1'),
  ),
  ...make(
    'face',
    [
      ['gato', 'Gato recluta', 'comun'],
      ['perro', 'Perro bombero', 'comun'],
      ['mapache', 'Mapache', 'comun'],
      ['mono', 'Mono', 'comun'],
      ['panda', 'Panda', 'raro'],
      ['zorro', 'Zorro', 'raro'],
      ['buho', 'Búho', 'raro'],
      ['tiburon', 'Tiburón', 'raro'],
      ['toro', 'Toro', 'raro'],
      ['pulpo', 'Pulpo', 'raro'],
      ['pato', 'Pato de goma', 'epico'],
      ['rata', 'Rata con mecha', 'epico'],
      ['bomba-brava', 'Bomba brava', 'epico'],
      ['llama', 'Llama viva', 'epico'],
      ['dragon', 'Dragón', 'legendario'],
      ['fenix', 'Fénix', 'legendario', 'goal'],
    ],
    sheet('retratos-2'),
  ),

  // ----- marcos: los primeros los pinta la web -----
  ...make('frame', [
    ['simple', 'Sencillo', 'comun', 'free'],
    ['acero', 'Acero', 'comun', undefined, '595652 cbdbfc'],
    ['cielo', 'Cielo', 'comun', undefined, '306082 5fcde4'],
    ['selva', 'Selva', 'comun', undefined, '37946e 99e550'],
    ['alerta', 'Alerta', 'raro', undefined, '222034 fbf236'],
    ['caramelo', 'Caramelo', 'raro', undefined, 'd95763 ffffff'],
    ['galaxia', 'Galaxia', 'epico', undefined, '5b2a9a ff7fc0'],
    ['oro', 'Oro', 'legendario', 'goal', 'c4681c fbf236'],
  ]),
  ...make(
    'frame',
    [
      ['alambre', 'Alambre de púas', 'raro'],
      ['mecha', 'Mecha encendida', 'raro'],
      ['sacos', 'Trinchera', 'raro'],
      ['madera', 'Caja de munición', 'raro'],
      ['remaches', 'Blindaje', 'raro'],
      ['engranajes', 'Engranajes', 'raro'],
      ['huesos', 'Huesos', 'epico'],
      ['hielo', 'Escarcha', 'epico'],
      ['llamas', 'Llamas', 'epico'],
      ['tentaculos', 'Tentáculos', 'epico'],
      ['cadenas', 'Cadenas', 'epico'],
      ['rayos', 'Rayos', 'epico'],
      ['laurel', 'Laurel', 'legendario', 'goal'],
      ['dragon', 'Dragón', 'legendario'],
      ['joyas', 'Joyas', 'legendario'],
      ['corona', 'Corona imperial', 'legendario', 'goal'],
    ],
    sheet('marcos'),
  ),

  // ----- tarjetas: el fondo del perfil -----
  ...make('card', [
    ['cuartel', 'Cuartel', 'comun', 'free'],
    ['cielo', 'Cielo', 'comun', undefined, '1c3f73 2f6fb5'],
    ['selva', 'Selva', 'comun', undefined, '1f4d2c 37864a'],
    ['vino', 'Vino', 'comun', undefined, '4d1630 8a2a4d'],
    ['alerta', 'Zona de peligro', 'raro', undefined, '222034 8a6a10'],
    ['noche', 'Noche violeta', 'raro', undefined, '24104a 5a30a0'],
    ['brasas', 'Brasas', 'epico', undefined, '3a0f10 b8421c'],
  ]),
  ...make(
    'card',
    [
      ['trinchera', 'Trinchera', 'raro'],
      ['ciudad', 'Ciudad en ruinas', 'raro'],
      ['desierto', 'Base del desierto', 'raro'],
      ['nevada', 'Puesto nevado', 'raro'],
      ['muelle', 'Muelle pirata', 'raro'],
      ['fabrica', 'Fábrica de bombas', 'epico'],
      ['volcan', 'Volcán', 'epico'],
      ['submarino', 'Fondo del mar', 'epico'],
    ],
    sheet('tarjetas-1'),
  ),
  ...make(
    'card',
    [
      ['arcade', 'Salón arcade', 'epico'],
      ['castillo', 'Castillo sitiado', 'epico'],
      ['tormenta', 'Tormenta', 'epico'],
      ['selva-perdida', 'Templo perdido', 'epico'],
      ['orbita', 'Órbita', 'legendario'],
      ['gran-explosion', 'La gran explosión', 'legendario'],
      ['tesoro', 'Cámara del tesoro', 'legendario'],
      ['podio', 'Noche de campeones', 'legendario', 'goal'],
    ],
    sheet('tarjetas-2'),
  ),

  // ----- títulos -----
  ...make('title', [
    ['ninguno', 'Sin título', 'comun', 'free'],
    ['mechacorta', 'Mecha corta', 'comun'],
    ['pies-ligeros', 'Pies ligeros', 'comun'],
    ['sin-frenos', 'Sin frenos', 'comun'],
    ['manos-de-humo', 'Manos de humo', 'comun'],
    ['peligro-publico', 'Peligro público', 'raro'],
    ['arquitecto', 'Arquitecto del caos', 'raro'],
    ['rompemuros', 'Rompemuros', 'raro'],
    ['cabeza-caliente', 'Cabeza caliente', 'raro'],
    ['estratega', 'Estratega', 'epico'],
    ['senor-polvora', 'Señor de la pólvora', 'epico'],
    ['intocable', 'Intocable', 'legendario'],
    ['ganador', 'Primera sangre', 'comun', 'goal'],
    ['campeon', 'Campeón', 'raro', 'goal'],
    ['leyenda', 'Leyenda', 'legendario', 'goal'],
    ['incansable', 'Incansable', 'raro', 'goal'],
    ['demoledor', 'Demoledor', 'epico', 'goal'],
    ['chatarrero', 'Chatarrero', 'raro', 'goal'],
    ['puntual', 'Puntual', 'comun', 'goal'],
    ['centenario', 'Centenario', 'legendario', 'goal'],
    ['coleccionista', 'Coleccionista', 'epico', 'goal'],
  ]),
];

const BY_ID = new Map(ITEMS.map((i) => [i.id, i]));
export const getItem = (id: unknown) => (typeof id === 'string' ? BY_ID.get(id) : undefined);

/** Lo que lleva puesto alguien, por clave. Lo que falte es lo de siempre. */
export type Outfit = Partial<Record<Worn, string>>;
/** Lo que los demás ven de ti en la sala. */
export interface Look extends Outfit {
  /** Reacciones que tiene, además de las gratis. */
  emotes?: string[];
}

export const DEFAULT_OUTFIT = Object.fromEntries(
  KINDS.filter((k) => k !== 'emote').map((k) => [k, ITEMS.find((i) => i.kind === k && i.price === 0)!.key]),
) as Record<Worn, string>;

/** El objeto que lleva puesto de un tipo (siempre hay uno). */
export const wornItem = (o: Outfit | null | undefined, kind: Worn): Item =>
  getItem(`${kind}:${o?.[kind]}`) ?? getItem(`${kind}:${DEFAULT_OUTFIT[kind]}`)!;

export const canEmote = (look: Look | null | undefined, key: unknown): key is string => {
  const item = getItem(`emote:${key}`);
  return !!item && (item.price === 0 || !!look?.emotes?.includes(item.key));
};

// ----- monedas -----

export const COINS = {
  /** Con las que empieza cada cuenta. */
  start: 150,
  match: 15,
  win: 20,
  point: 5,
  /** Puntos que se pagan como mucho en una partida. */
  maxPoints: 10,
  /** Campaña: por superar el nivel, más esto por cada nivel (hasta 10). */
  level: 10,
  perLevel: 2,
  daily: 25,
  /** Tope por día jugando: así no compensa dejar partidas arregladas. */
  dayCap: 600,
} as const;

// ----- retos -----

export type Metric = 'wins' | 'battles' | 'points' | 'level' | 'days' | 'streak' | 'owned';

export interface Goal {
  id: string;
  metric: Metric;
  goal: number;
  tier: number;
  coins: number;
  items: string[];
}

const tiers: Record<Metric, readonly (readonly [goal: number, coins: number, ...items: string[]])[]> = {
  wins: [
    [1, 100, 'title:ganador'],
    [10, 300, 'title:campeon'],
    [50, 1000, 'frame:oro'],
    [150, 2500, 'frame:laurel', 'card:podio'],
    [500, 6000, 'title:leyenda', 'frame:corona', 'bomb:real'],
  ],
  battles: [
    [5, 100],
    [25, 300, 'title:incansable'],
    [100, 1000, 'bomb:veterana'],
    [300, 3000, 'face:fenix'],
  ],
  points: [
    [10, 100],
    [100, 400],
    [500, 1200, 'title:demoledor'],
    [2000, 4000, 'fire:oro'],
  ],
  level: [
    [1, 100],
    [3, 300],
    [6, 800, 'title:chatarrero'],
    [10, 2000, 'fire:eclipse'],
  ],
  days: [
    [3, 100, 'title:puntual'],
    [7, 250],
    [30, 1000],
    [100, 4000, 'title:centenario'],
  ],
  streak: [
    [3, 150],
    [7, 400],
    [30, 2000],
  ],
  owned: [
    [5, 150],
    [15, 500],
    [40, 2000, 'title:coleccionista'],
  ],
};

export const GOALS: readonly Goal[] = (Object.keys(tiers) as Metric[]).flatMap((metric) =>
  tiers[metric].map(([goal, coins, ...items], i) => ({ id: `${metric}-${goal}`, metric, goal, tier: i + 1, coins, items })),
);

// ----- rangos: suben solos con lo que juegas -----

export const RANKS = [
  ['Recluta', 0],
  ['Soldado', 100],
  ['Cabo', 300],
  ['Sargento', 800],
  ['Teniente', 2000],
  ['Capitán', 5000],
  ['Coronel', 12000],
  ['General', 30000],
] as const;

export const xpOf = (s: { battles: number; wins: number; points: number; cleared: number }) =>
  s.battles * 10 + s.wins * 25 + s.points * 5 + s.cleared * 15;

export function rankOf(xp: number) {
  const index = RANKS.filter(([, from]) => xp >= from).length - 1;
  const next = RANKS[index + 1];
  return { index, name: RANKS[index][0], next: next ? { name: next[0], left: next[1] - xp, progress: (xp - RANKS[index][1]) / (next[1] - RANKS[index][1]) } : null };
}
