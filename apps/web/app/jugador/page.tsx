import type { Metadata } from 'next';
import { PlayerPage } from '@/components/Player';

export const metadata: Metadata = { title: 'Perfil de jugador', description: 'Mira el perfil de este jugador de Bombardo', robots: { index: false } };

export default function Page() {
  return <PlayerPage />;
}
