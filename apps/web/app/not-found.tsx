import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="page">
      <section className="panel prose">
        <h1>Aquí ya explotó todo</h1>
        <p>Esta página no existe. Revisa que el código de la sala tenga 5 letras o números</p>
        <Link className="btn main" href="/">
          Volver al inicio
        </Link>
      </section>
    </main>
  );
}
