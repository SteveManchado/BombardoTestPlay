import type { Metadata } from 'next';
import { Goals } from '@/components/Goals';

export const metadata: Metadata = { title: 'Retos', description: 'Cumple metas en Bombardo y cobra monedas y cosméticos que no se venden', alternates: { canonical: '/retos' } };

export default function Page() {
  return <Goals />;
}
