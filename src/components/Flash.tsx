export function Flash({ ok, error }: { ok?: string; error?: string }) {
  if (error) return <p role="alert" className="card text-sm font-medium text-danger">{error}</p>;
  if (ok) return <p role="status" className="card text-sm">{ok}</p>;
  return null;
}
