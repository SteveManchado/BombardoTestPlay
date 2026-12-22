import type { Metadata } from 'next';
import { Account } from '@/components/Account';

export const metadata: Metadata = { title: 'Tu perfil', description: 'Tu nombre, tu color y tus victorias en Bombardo' };

export default function Cuenta() {
  return <Account />;
}
