import Image from "next/image";

/**
 * Marca carona+ (arquivos fornecidos pelo designer, em public/brand). São imagens raster com fundo transparente:
 * o texto tem versão creme para o modo escuro; olhos e boca do símbolo são vazados (mostram o fundo da página).
 * Proporções originais: símbolo 271×240 e texto 845×240 na mesma altura.
 */
const RATIO = { symbol: 271 / 240, word: 845 / 240 };

export function LogoMark({ size = 32, className }: { size?: number; className?: string }) {
  return <Image src="/brand/symbol.png" alt="" aria-hidden="true" width={Math.round(size * RATIO.symbol)} height={size} className={className} unoptimized />;
}

export function Logo({ size = 40, wordmark = true }: { size?: number; wordmark?: boolean }) {
  const w = Math.round(size * RATIO.word);
  return (
    <span className="inline-flex items-center" role="img" aria-label="carona+" style={{ gap: size * 0.12 }}>
      <LogoMark size={size} />
      {wordmark && (
        <>
          <Image src="/brand/wordmark.png" alt="" aria-hidden="true" width={w} height={size} className="dark:hidden" unoptimized />
          <Image src="/brand/wordmark-light.png" alt="" aria-hidden="true" width={w} height={size} className="hidden dark:block" unoptimized />
        </>
      )}
    </span>
  );
}
