import type { Metadata } from 'next';
import Link from 'next/link';
import { CONTACT_EMAIL, LEGAL_UPDATED } from '@/lib/config';

export const metadata: Metadata = { title: 'Privacidad', description: 'Qué datos guarda Bombardo y cómo pedir que se borren', alternates: { canonical: '/privacidad' } };

export default function Privacidad() {
  return (
    <main className="page">
      <article className="panel prose">
        <h1>Política de privacidad</h1>
        <p className="hint">Última actualización: {LEGAL_UPDATED}</p>

        <h2>Qué datos guardamos</h2>
        <ul className="dots">
          <li>Si juegas como invitado, tu nombre, tus colores, tus ajustes y tu marcador se guardan solo en tu navegador</li>
          <li>
            Si creas una cuenta V3D1, guardamos tu correo, tu nombre de jugador, tus colores, tu marcador, tus monedas y cosméticos,
            tu presentación y el resultado de cada partida (modo, fecha, puntos y si ganaste). La cuenta es la misma en todos los juegos de V3D1 y funciona con Supabase
          </li>
          <li>
            Tu perfil es público: cualquiera puede ver tu nombre de jugador, tu aspecto, tu presentación, tu marcador y si ganaste o perdiste
            tus últimas partidas. Nunca se muestra tu correo. Puedes cerrarlo en tu perfil, y entonces en el ranking solo se ven tu nombre, tu
            aspecto y tu puesto
          </li>
          <li>
            Durante una partida, el servidor tiene en memoria los nombres y los mensajes del chat de la sala. Se borran cuando la sala se
            vacía
          </li>
          <li>El juego se sirve desde Cloudflare, que procesa datos técnicos como tu dirección IP para entregarlo y protegerlo</li>
          <li>Cloudflare también cuenta las visitas y mide qué tan rápido carga la página, sin cookies</li>
        </ul>

        <h2>Publicidad y cookies</h2>
        <p>Bombardo no muestra anuncios ni usa cookies de publicidad. Lo que guarda en tu navegador es lo necesario para jugar</p>

        <h2>Borrar tus datos</h2>
        <p>
          Escríbenos a <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> desde el correo de tu cuenta. Puedes pedir que borremos solo tu
          perfil de Bombardo o tu cuenta V3D1 completa, que se usa también en los demás juegos
        </p>

        <h2>Menores</h2>
        <p>Para jugar no hace falta cuenta ni dar datos personales. Lo que escribes en el chat lo ve toda la sala</p>

        <Link className="btn main" href="/">
          Volver al inicio
        </Link>
      </article>
    </main>
  );
}
