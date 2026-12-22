import type { Metadata } from 'next';
import Link from 'next/link';
import { Home } from '@/components/Home';

export const metadata: Metadata = { alternates: { canonical: '/' } };

/** Qué es el juego, en texto: es lo único de la portada que un buscador puede leer. */
export default function Page() {
  return (
    <Home>
      <section className="panel about">
        <h2>Un juego de bombas para jugar con tus amigos</h2>
        <p>
          Bombardo es un juego arcade multijugador en pixel art: pon bombas, rompe ladrillos, recoge mejoras y atrapa a tus rivales en la
          explosión. Es gratis y se juega en el navegador, en el celular o en el computador, sin descargar nada
        </p>
        <div>
          <h3>Juega en línea con un enlace</h3>
          <p>Crea una sala, comparte el enlace o el código y empiecen: nadie necesita cuenta. Si falta gente, suma bots</p>
        </div>
        <div>
          <h3>De 1 a 8 jugadores</h3>
          <p>
            Batalla de 2 a 4, guerra de hasta 8, equipos de 4 contra 4 y una campaña para jugar a solas o en pareja. Mira{' '}
            <Link href="/reglas">cómo se juega</Link>
          </p>
        </div>
        <div>
          <h3>Tu recluta, a tu manera</h3>
          <p>
            Gana monedas, cumple <Link href="/retos">retos</Link> y cambia uniformes, bombas y explosiones en la{' '}
            <Link href="/tienda">tienda</Link>. Nada da ventaja en la partida
          </p>
        </div>
      </section>
    </Home>
  );
}
