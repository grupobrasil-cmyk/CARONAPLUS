import { SYMBOL_COLOR, SYMBOL_PATH, WORDMARK_PATH } from "./logo-paths";

/**
 * Marca carona+ em vetor (arquivos oficiais do designer). O símbolo é sempre #FB4931; olhos e boca são vazados (mostram o fundo da página).
 * O texto usa currentColor: navy no tema claro e creme no escuro, sem arquivo extra.
 */
export function LogoMark({ size = 32, className }: { size?: number; className?: string }) {
  return (
    <svg viewBox="65 117 499 446" height={size} width={Math.round((size * 499) / 446)} className={className} aria-hidden="true" focusable="false">
      <path fill={SYMBOL_COLOR} fillRule="evenodd" d={SYMBOL_PATH} />
    </svg>
  );
}

/** `size` = altura do logo completo (símbolo + texto). */
export function Logo({ size = 34, wordmark = true }: { size?: number; wordmark?: boolean }) {
  if (!wordmark) return <span role="img" aria-label="carona+" className="inline-flex"><LogoMark size={size} /></span>;
  return (
    <svg viewBox="60 112 1920 456" height={size} width={Math.round((size * 1920) / 456)} role="img" aria-label="carona+" focusable="false">
      <path fill={SYMBOL_COLOR} fillRule="evenodd" d={SYMBOL_PATH} />
      <path fill="currentColor" fillRule="evenodd" d={WORDMARK_PATH} />
    </svg>
  );
}
