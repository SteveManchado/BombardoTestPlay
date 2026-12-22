import type { Metadata } from 'next';
import { RoomPage } from '@/components/RoomClient';

export const metadata: Metadata = {
  title: 'Sala de juego',
  robots: { index: false },
  openGraph: { title: '¡Te esperan en Bombardo!', description: 'Toca el enlace para entrar a la sala y jugar' },
};

/**
 * La web se publica como archivos estáticos, así que existe una sola página para todas las salas:
 * el servidor la entrega en /sala/LO-QUE-SEA y ella lee el código de la dirección.
 */
export const generateStaticParams = () => [{ code: 'codigo' }];

export default function SalaPage() {
  return <RoomPage />;
}
