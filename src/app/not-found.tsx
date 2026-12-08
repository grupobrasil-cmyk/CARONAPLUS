import Link from "next/link";

export default function NotFound() {
  return (
    <div className="space-y-4 pt-8 text-center">
      <h1 className="text-2xl font-bold">Página ou oferta indisponível</h1>
      <p className="text-muted">A carona pode ter sido encerrada, lotada ou despublicada pelo motorista.</p>
      <Link href="/caronas" className="btn btn-primary">Ver caronas disponíveis</Link>
    </div>
  );
}
