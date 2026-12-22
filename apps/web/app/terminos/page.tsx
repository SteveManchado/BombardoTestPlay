import type { Metadata } from 'next';
import Link from 'next/link';
import { CONTACT_EMAIL, LEGAL_UPDATED } from '@/lib/config';

export const metadata: Metadata = { title: 'Términos', description: 'Términos de uso de Bombardo', alternates: { canonical: '/terminos' } };

export default function Terminos() {
  return (
    <main className="page">
      <article className="panel prose">
        <h1>Términos de uso</h1>
        <p className="hint">Última actualización: {LEGAL_UPDATED}</p>
        <p>Bombardo es un juego de V3D1. Al jugar aceptas estos términos</p>

        <h2>Uso del juego</h2>
        <ul className="dots">
          <li>Bombardo es gratuito y por ahora no vende nada</li>
          <li>Eres responsable de tu cuenta V3D1 y de mantener segura tu contraseña</li>
          <li>No uses el nombre ni el chat para insultar, acosar, hacer spam o compartir contenido inapropiado</li>
          <li>No está permitido hacer trampa, automatizar jugadas, inflar resultados ni atacar el servicio</li>
          <li>Podemos corregir marcadores o cerrar cuentas que no respeten estas reglas</li>
          <li>El servicio se ofrece tal cual y puede cambiar o interrumpirse</li>
        </ul>

        <h2>Tus datos</h2>
        <p>
          Lo que guardamos y cómo pedir que se borre está en la <Link href="/privacidad">política de privacidad</Link>
        </p>

        <h2>Contacto</h2>
        <p>
          Para cualquier duda, escríbenos a <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
        </p>

        <Link className="btn main" href="/">
          Volver al inicio
        </Link>
      </article>
    </main>
  );
}
