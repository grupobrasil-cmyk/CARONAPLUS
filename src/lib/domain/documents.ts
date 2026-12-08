export const ALLOWED_DOC_TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"] as const;
export const MAX_DOC_BYTES = 8 * 1024 * 1024;

const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" };

export function validateDocument(file: { type: string; size: number }): string | null {
  if (!(ALLOWED_DOC_TYPES as readonly string[]).includes(file.type)) return "Envie JPG, PNG, WEBP ou PDF.";
  if (file.size <= 0) return "Arquivo vazio.";
  if (file.size > MAX_DOC_BYTES) return "Arquivo maior que 8 MB.";
  return null;
}

/** Caminho no bucket privado: {uid}/{kind}/{slot}-{rand}.{ext}. Nunca usa o nome original (pode conter dados pessoais). */
export function documentPath(uid: string, kind: string, slot: string, mime: string, rand: string): string {
  return `${uid}/${kind}/${slot}-${rand}.${EXT[mime] ?? "bin"}`;
}

export const VERIFICATION_SLOTS: Record<"identity" | "cnh" | "vehicle", { title: string; help: string; slots: { id: string; label: string }[] }> = {
  identity: {
    title: "Identidade",
    help: "Selfie segurando o documento e foto do documento (RG ou CNH, frente).",
    slots: [{ id: "selfie", label: "Selfie com o documento" }, { id: "documento", label: "Foto do documento" }],
  },
  cnh: {
    title: "Habilitação (CNH)",
    help: "Foto legível da CNH válida, categoria B ou superior.",
    slots: [{ id: "cnh", label: "CNH (frente e verso, ou PDF digital)" }],
  },
  vehicle: {
    title: "Documento do veículo",
    help: "CRLV do ano vigente, em nome do motorista ou com autorização.",
    slots: [{ id: "crlv", label: "CRLV" }],
  },
};
