"use client";
/** Botão de submit que pede confirmação (ações destrutivas). */
export function ConfirmSubmit({ message, children, className = "btn" }: { message: string; children: React.ReactNode; className?: string }) {
  return <button className={className} onClick={(e) => { if (!confirm(message)) e.preventDefault(); }}>{children}</button>;
}
