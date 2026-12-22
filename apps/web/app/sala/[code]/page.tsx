import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { RoomClient } from '@/components/RoomClient';
import { CODE_LENGTH, normalizeCode } from '@/lib/config';

type Props = { params: Promise<{ code: string }>; searchParams: Promise<{ modo?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const code = normalizeCode((await params).code);
  const title = `Sala ${code}`;
  return { title, robots: { index: false }, openGraph: { title: `¡Te esperan en Bombardo! ${title}` } };
}

export default async function SalaPage({ params, searchParams }: Props) {
  const code = normalizeCode((await params).code);
  if (code.length !== CODE_LENGTH) notFound();
  return <RoomClient code={code} mode={(await searchParams).modo === 'campana' ? 'coop' : 'pvp'} />;
}
