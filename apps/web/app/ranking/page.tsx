import type { Metadata } from 'next';
import { Ranking } from '@/components/Ranking';

export const metadata: Metadata = { title: 'Ranking', description: 'Los mejores jugadores de Bombardo, de la semana y de siempre', alternates: { canonical: '/ranking' } };

export default function Page() {
  return <Ranking />;
}
