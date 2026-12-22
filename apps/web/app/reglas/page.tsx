import type { Metadata } from 'next';
import Link from 'next/link';
import { COINS, LIVES, MODES, enemiesAt } from '@bb/engine';
import { Icon } from '@/components/bits';

export const metadata: Metadata = { title: 'Cómo se juega', description: 'Controles, objetos y modos de juego de Bombardo', alternates: { canonical: '/reglas' } };

const ENEMIES = [
  ['Mina', 0, 'Patrulla: va y viene por su pasillo. Apréndete su ruta y espérala'],
  ['Tanque', 1, 'Va de ladrillo en ladrillo abriendo paso. Es lento, pero su fuego llega más lejos'],
  ['Robot', 2, 'El listo: te busca, ve venir tus bombas y puede tener dos a la vez'],
  ['Monociclo', 3, 'Corre directo hacia ti y casi no mira por dónde pisa: déjale una bomba en el camino'],
] as const;

export default function Reglas() {
  return (
    <main className="page">
      <article className="panel prose">
        <h1>Cómo se juega</h1>
        <p>
          Pon bombas para abrirte paso, recoge lo que esconden y atrapa a tus rivales en la explosión. Cada bomba tarda 3 segundos en
          estallar y enciende a las que alcance
        </p>

        <h2>Controles</h2>
        <dl className="keys">
          <dt>
            <kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> o flechas
          </dt>
          <dd>Moverte</dd>
          <dt>
            <kbd>Espacio</kbd>
          </dt>
          <dd>Poner una bomba</dd>
          <dt>
            <kbd>1</kbd> a <kbd>9</kbd>
          </dt>
          <dd>Reaccionar. En el celular, con el botón del globo</dd>
          <dt>Celular y tableta</dt>
          <dd>
            Desliza el pulgar en la mitad izquierda para moverte: la palanca aparece donde lo pongas. Toca la mitad derecha para poner una
            bomba. Con el celular acostado, el tablero se ve más grande
          </dd>
        </dl>

        <h2>Objetos</h2>
        <ul className="loot">
          <li>
            <Icon kind="fire" size={48} />
            <span>
              <strong>Fuego</strong> Tus explosiones llegan una casilla más lejos
            </span>
          </li>
          <li>
            <Icon kind="bomb" size={48} />
            <span>
              <strong>Bomba</strong> Puedes tener una bomba más a la vez
            </span>
          </li>
          <li>
            <Icon kind="speed" size={48} />
            <span>
              <strong>Velocidad</strong> Corres más rápido
            </span>
          </li>
        </ul>
        <p>Si te eliminan, vuelves a tu esquina sin las mejoras y protegido durante un segundo y medio</p>
        <p>Cuando no queda ni un ladrillo, la partida sigue en otro mapa: todos vuelven a su salida sin las mejoras</p>

        <h2>Modos</h2>
        <h3>Batalla, de 2 a 4 jugadores</h3>
        <p>
          Eliminar a un rival suma un punto y caer en tu propia bomba te lo quita. Gana quien llegue primero a {MODES.pvp.goal} puntos, o quien
          más tenga a los 2 minutos
        </p>
        <h3>Guerra, de 2 a 8 jugadores</h3>
        <p>
          Todos contra todos en un mapa más grande, con las mismas reglas: gana quien llegue primero a {MODES.war.goal} puntos, o quien más
          tenga a los 3 minutos
        </p>
        <h3>Equipos, hasta 4 contra 4</h3>
        <p>
          Rojos contra azules, cada equipo desde su lado. Los puntos se suman y gana el primero en llegar a {MODES.teams.goal}. Cuidado: tu
          bomba también quema a los tuyos, y eso te quita un punto
        </p>
        <h3>Muerte súbita</h3>
        <p>
          Si el tiempo se acaba con un empate, los empatados se lo juegan todo: nadie reaparece, los muros van cerrando el mapa y gana quien
          quede en pie
        </p>
        <h3>Campaña, 1 o 2 jugadores</h3>
        <p>
          Acaba con todos los enemigos antes de que se cumpla el tiempo para pasar de nivel. Empiezas con {enemiesAt(1)}, cada nivel trae más y
          son más rápidos. Tienes {LIVES} vidas, y las bombas de tu compañero también queman
        </p>
        <ul className="loot">
          {ENEMIES.map(([name, row, text]) => (
            <li key={name}>
              <span className="foe" style={{ backgroundPosition: `0 ${row * -56}px` }} aria-hidden />
              <span>
                <strong>{name}</strong> {text}
              </span>
            </li>
          ))}
        </ul>
        <h2>Bots y marcador</h2>
        <p>
          Si faltan jugadores, el anfitrión puede sumar bots. Juegan con las mismas mañas que los enemigos, y en cada partida hay uno listo
          como mucho. Las partidas entre al menos dos personas suman a tu marcador; contra puros bots
          son de práctica. Irse a media partida cuenta como derrota
        </p>
        <h2>Monedas y retos</h2>
        <p>
          Con tu cuenta V3D1, cada partida contra otras personas y cada nivel superado de la campaña te dan monedas, hasta {COINS.dayCap} al día. También las
          ganas con la paga diaria y los <Link href="/retos">retos</Link>. Sirven para cambiar tu aspecto en la{' '}
          <Link href="/tienda">tienda</Link>: ningún objeto da ventaja
        </p>
        <Link className="btn main" href="/">
          Ir a jugar
        </Link>
      </article>
    </main>
  );
}
