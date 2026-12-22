# Bombardo · real-time multiplayer bomb arcade

TypeScript · Cloudflare Workers + Durable Objects · Next.js · HTML5 Canvas

Drop bombs, break bricks and catch your friends in the blast. Up to 4 players per room, on phone or desktop, nothing to install

- **Authoritative server:** the room simulates the match at 30 ticks per second and validates every step and bomb, so nobody can cheat by editing the client. Items hidden under bricks are never sent
- **Client-side prediction:** your player moves instantly and still ends up exactly where the server says, tested with simulated lag and jitter
- **Shared rules engine:** a pure TypeScript package with tests, used by the server, the web client and the bot match on the home page
- **Monorepo:** `packages/engine`, `apps/server` (Cloudflare), `apps/web` (Next.js on Vercel)

> Documentación completa en español abajo

---

# 💣 Bombardo

Juego de bombas multijugador por salas: crea una, comparte el enlace y que gane quien mejor corra

## Modos

| Modo | Jugadores | Cómo se gana |
|---|---|---|
| Batalla | 2 a 4 | Primero en llegar a 3 puntos, o quien más tenga a los 2 minutos |
| Campaña | 1 o 2 | Acabar con los 3 enemigos antes de 2 minutos |

**Controles:** flechas o `WASD` para moverte y `Espacio` para la bomba. En el celular, cruceta y botón en pantalla

## Estructura

| Carpeta | Qué es | Dónde corre |
|---|---|---|
| `packages/engine` | Reglas del juego, bots y sala (TypeScript puro) + pruebas | Lo usan la web y el servidor |
| `apps/server` | Salas en tiempo real (Cloudflare Workers + Durable Objects, `partyserver`) | Cloudflare |
| `apps/web` | Web (Next.js): portada, sala, partida y reglas | Vercel |
| `art-src` | Hoja de dibujos original y el script que genera iconos y fondos | Tu equipo |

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
| `npm test` | Reglas, salas, bots y predicción con red simulada |
| `npm run smoke` | Cuatro jugadores contra un servidor real (con `npm run dev` abierto) |
| `npm run typecheck` | Tipos de los tres paquetes |
| `npm run build` | Compilación de la web |

## Despliegue

### 1. Servidor de salas → Cloudflare

```powershell
cd apps/server
npx wrangler login
npx wrangler deploy
```

Te dará una dirección tipo `bombardo-server.TU-CUENTA.workers.dev`. Compruébala desde la raíz con `npm run smoke -- bombardo-server.TU-CUENTA.workers.dev`

### 2. Web → Vercel

1. *Add New Project* → importa el repositorio
2. **Root Directory:** `apps/web`
3. Variables de entorno:
   - `NEXT_PUBLIC_PARTY_HOST` = la dirección del paso 1, sin `https://`
   - `NEXT_PUBLIC_SITE_URL` = la dirección final de la web, con `https://`

### 3. Cerrar el servidor a otras webs

En `apps/server/wrangler.toml` pon `ALLOWED_ORIGINS = "https://tu-web.com"` y vuelve a desplegar

## Licencia

[MIT](LICENSE)
