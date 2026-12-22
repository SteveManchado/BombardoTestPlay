'use client';

import { useEffect } from 'react';
import { startAuth } from '@/lib/auth';

/** Mantiene tu perfil al día con la cuenta en todas las páginas. */
export function AccountSync() {
  useEffect(startAuth, []);
  return null;
}
