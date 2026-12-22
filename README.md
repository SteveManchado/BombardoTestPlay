# Bombardo · real-time multiplayer bomb arcade

**Play: [bombardo.v3d1.com](https://bombardo.v3d1.com)** · TypeScript · Cloudflare Workers + Durable Objects · Next.js · HTML5 Canvas · Supabase

Drop bombs, break bricks and catch your friends in the blast. Up to 8 players per room, on phone or desktop, nothing to install

- **Authoritative server:** the room simulates the match at 30 ticks per second and validates every step and bomb, so nobody can cheat by editing the client. Items hidden under bricks are never sent
- **Client-side prediction:** your player moves instantly and still ends up exactly where the server says, tested with simulated lag and jitter
- **Shared rules engine:** a pure TypeScript package with tests, used by the server, the web client and the bot match on the home page
- **Server-side economy:** coins, purchases, challenges and rankings are decided by Postgres functions; the browser can only ask
- **Monorepo:** `packages/engine`, `apps/server` (Cloudflare), `apps/web` (Next.js static export). A single Worker serves both the site and the rooms

> Documentación completa en español abajo

---

# 💣 Bombardo

![Cuatro reclutas corren delante de una explosión](apps/web/app/opengraph-image.jpg)

Juego de bombas multijugador por salas: crea una, comparte el enlace y que gane quien mejor corra

## Modos

| Modo | Jugadores | Cómo se gana |
|---|---|---|
| Batalla | 2 a 4 | Primero en llegar a 3 puntos, o quien más tenga a los 2 minutos |
| Guerra | 2 a 8 | Todos contra todos en un mapa más grande: primero en llegar a 5 puntos, o quien más tenga a los 3 minutos |
| Equipos | 2 a 8 | Rojos contra azules, hasta 4 contra 4: gana el equipo que sume 10 puntos |
| Campaña | 1 o 2 | Acabar con todos los enemigos a tiempo para pasar de nivel, con 3 vidas |

Si el tiempo acaba en empate hay muerte súbita: nadie reaparece y los muros cierran el mapa. El anfitrión puede completar la sala con bots, y quien llega a mitad de partida mira y entra en la siguiente

Hay cuatro mapas (pradera, búnker, desierto y nieve) y cuatro enemigos en la campaña: mina, tanque, robot y monociclo

**Controles:** flechas o `WASD` para moverte y `Espacio` para la bomba. En el celular, cruceta y botón en pantalla

## Estructura

| Carpeta | Qué es | Dónde corre |
|---|---|---|
| `packages/engine` | Reglas del juego, bots y sala (TypeScript puro) + pruebas | Lo usan la web y el servidor |
| `apps/server` | Salas en tiempo real (Cloudflare Workers + Durable Objects, `partyserver`). También entrega la web | Cloudflare |
| `apps/web` | Web (Next.js): portada, sala, partida, tienda, retos, ranking, perfiles y reglas. Se compila a archivos estáticos | Cloudflare, en el mismo Worker |
| `supabase` | Tablas, permisos y funciones de las cuentas, la tienda, los retos y el ranking | Supabase |
| `art-src` | El script que convierte las láminas en las hojas del juego, los iconos y los fondos | Tu equipo |

### Cómo viaja una partida

1. El navegador envía intenciones: «doy un paso a la derecha», «pongo una bomba aquí»
2. La sala las pone en fila, comprueba que se puedan hacer y las ejecuta a la velocidad del jugador
3. Treinta veces por segundo envía a todos la posición de cada quien. El mapa solo viaja cuando cambia
4. El navegador adelanta tu propio movimiento (`apps/web/lib/game/client.ts`) y suaviza el de los demás. Si el servidor no acepta un paso, te devuelve a tu sitio y descarta los que venían detrás

## Desarrollo local

Necesitas Node 22 o más nuevo

```powershell
npm install
npm run dev
```

- Web: http://localhost:3010
- Servidor de salas: http://127.0.0.1:1998

Para jugar contra ti, abre la misma sala en dos pestañas: cada una es un jugador distinto

| Comando | Qué comprueba |
|---|---|
| `npm test` | Reglas, salas, bots, predicción con red simulada y que el catálogo coincida con el de la base de datos |
| `npm run catalog` | Copia el catálogo de la tienda a `supabase/schema.sql` |
| `npm run smoke` | Cuatro jugadores contra un servidor real (con `npm run dev` abierto) |
| `npm run typecheck` | Tipos de los tres paquetes |
| `npm run build` | Compilación de la web |

## Despliegue

Todo va en un solo Worker de Cloudflare. El dominio está en `apps/server/wrangler.toml`; Cloudflare crea el DNS y el certificado

```powershell
npx wrangler login
npm run deploy
```

Para comprobarlo con una batalla de cuatro y una guerra de ocho: `npm run smoke -- bombardo.v3d1.com`

### Cuenta V3D1 (opcional)

El registro es uno solo para todos los juegos de V3D1 y vive en el proyecto V3D1 de Supabase, junto a ParesPeste. Cada juego guarda su perfil en su propia tabla; la de Bombardo es `bombardo_profiles`. Quien ya tenía cuenta entra con ella y solo elige su nombre y su color

Sin configurar esto se juega como invitado y el marcador se guarda en el navegador

1. **SQL Editor:** pega `supabase/schema.sql` y pulsa *Run*. Solo añade lo de Bombardo
2. **Authentication → URL Configuration:** añade `https://bombardo.v3d1.com/**` a *Redirect URLs*. *Site URL* se queda como está
3. Copia la dirección del proyecto y la clave pública (*publishable*) en `apps/web/.env.production`, con los nombres de `.env.example`, y vuelve a publicar

4. **Resultados:** `npm run results-key` crea el secreto del servidor en Cloudflare e imprime un SQL con su huella; pégalo también en *SQL Editor*

El marcador lo escribe solo el servidor de las partidas, con la función `bombardo_save`: el navegador puede cambiar el nombre y el color, pero no los resultados

### Tienda, retos y ranking

El catálogo vive en `packages/engine/src/cosmetics.ts`: objetos, precios, retos, monedas y rangos. Después de cambiarlo, corre `npm run catalog`, pega `supabase/schema.sql` en *SQL Editor* y vuelve a publicar, en ese orden

- Las monedas, las compras y los premios los decide Supabase (`bombardo_buy`, `bombardo_equip`, `bombardo_claim`, `bombardo_checkin`). El navegador solo puede cambiar el nombre, el color, la presentación y si el perfil es público
- Los cosméticos que se ven en la partida los pide el servidor de salas a Supabase, no al jugador
- Los objetos cuya lámina todavía no existe no aparecen en la web. `python art-src/build.py tienda` convierte las láminas nuevas y los activa

La clave pública puede verse: los permisos de la tabla hacen que cada persona solo acceda a su perfil. La clave secreta (`service_role`) no se usa y no debe ponerse aquí

## Licencia

[MIT](LICENSE)
