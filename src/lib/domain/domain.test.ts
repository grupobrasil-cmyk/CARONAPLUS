import { describe, expect, it } from "vitest";
import { formatBrPhone, normalizeBrPhone } from "./phone";
import { formatBRL, parseBRLToCents } from "./money";
import { looksLikeInviteCode, normalizeInviteCode } from "./invite";
import { routeLabel } from "./routes";

describe("normalizeBrPhone", () => {
  it.each([
    ["(63) 99999-0000", "+5563999990000"],
    ["63999990000", "+5563999990000"],
    ["+55 63 99999-0000", "+5563999990000"],
    ["0055 63 99999-0000", "+5563999990000"],
    ["(63) 3212-3456", "+556332123456"],
  ])("aceita %s", (input, out) => expect(normalizeBrPhone(input)).toBe(out));

  it.each(["", "123", "(63) 89999-0000", "(03) 99999-0000", "6399999000", "+1 415 555 2671", "abc"])(
    "rejeita %j",
    (input) => expect(normalizeBrPhone(input)).toBeNull(),
  );

  it("formata para exibição", () => {
    expect(formatBrPhone("+5563999990000")).toBe("(63) 99999-0000");
    expect(formatBrPhone("+556332123456")).toBe("(63) 3212-3456");
  });
});

describe("money", () => {
  it("parseia valores em reais para centavos", () => {
    expect(parseBRLToCents("R$ 85,50")).toBe(8550);
    expect(parseBRLToCents("85")).toBe(8500);
    expect(parseBRLToCents("1.250,5")).toBe(125050);
  });
  it("rejeita inválidos/negativos", () => {
    for (const v of ["", "-5", "abc", "1,234", "1,2,3"]) expect(parseBRLToCents(v)).toBeNull();
  });
  it("formata BRL", () => {
    expect(formatBRL(8550).replace(/\s/g, " ")).toBe("R$ 85,50");
  });
});

describe("invite", () => {
  it("normaliza e valida", () => {
    expect(normalizeInviteCode("  AB12-CD34 EF56 ")).toBe("ab12cd34ef56");
    expect(looksLikeInviteCode("ab12cd34ef56")).toBe(true);
    expect(looksLikeInviteCode("curto")).toBe(false);
    expect(looksLikeInviteCode("zz12cd34ef56")).toBe(false);
  });
});

describe("routes", () => {
  it("rótulo com sentido", () => {
    expect(routeLabel({ origin: "Itacajá", destination: "Palmas" })).toBe("Itacajá → Palmas");
    expect(routeLabel({ origin: "Palmas", destination: "Itacajá" })).not.toBe("Itacajá → Palmas");
  });
});

import { documentPath, validateDocument } from "./documents";
describe("documents", () => {
  it("valida tipo e tamanho", () => {
    expect(validateDocument({ type: "image/jpeg", size: 1000 })).toBeNull();
    expect(validateDocument({ type: "application/pdf", size: 1000 })).toBeNull();
    expect(validateDocument({ type: "image/gif", size: 1000 })).not.toBeNull();
    expect(validateDocument({ type: "image/png", size: 9 * 1024 * 1024 })).not.toBeNull();
    expect(validateDocument({ type: "image/png", size: 0 })).not.toBeNull();
  });
  it("caminho começa com o uid e não usa nome original", () => {
    const p = documentPath("u-1", "identity", "selfie", "image/png", "abc");
    expect(p).toBe("u-1/identity/selfie-abc.png");
    expect(p.split("/")[0]).toBe("u-1");
  });
});
