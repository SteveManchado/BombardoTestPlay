import type { Metadata } from 'next';
import { Ranking } from '@/components/Ranking';

export const metadata: Metadata = { title: 'Ranking', description: 'Los mejores jugadores de Bombardo, de la semana y de siempre' };

export default function Page() {
  return <Ranking />;
}
