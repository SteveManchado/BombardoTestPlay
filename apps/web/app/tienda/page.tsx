import type { Metadata } from 'next';
import { Shop } from '@/components/Shop';

export const metadata: Metadata = { title: 'Tienda', description: 'Uniformes, bombas, explosiones y más para tu recluta de Bombardo, con las monedas que ganas jugando', alternates: { canonical: '/tienda' } };

export default function Page() {
  return <Shop />;
}
