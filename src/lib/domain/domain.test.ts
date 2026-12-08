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

import { formatTripWhen, minLocalInput, parseTocantinsLocal } from "./datetime";
import { buildShareMessage, whatsappShareUrl } from "./whatsapp";
import { publishTripSchema, tripDbErrorMessage } from "./trip";

describe("datetime (Tocantins UTC-3)", () => {
  it("converte horário local para UTC", () => {
    expect(parseTocantinsLocal("2026-12-14T06:30")).toBe("2026-12-14T09:30:00.000Z");
    expect(parseTocantinsLocal("lixo")).toBeNull();
    expect(parseTocantinsLocal("2026-13-40T99:00")).toBeNull();
  });
  it("formata no fuso certo, inclusive virando o dia", () => {
    expect(formatTripWhen("2026-12-14T09:30:00.000Z")).toMatch(/^seg\.? 14\/12 às 06:30$/);
    expect(formatTripWhen("2026-12-14T02:00:00.000Z")).toMatch(/13\/12 às 23:00$/);
  });
  it("min do input respeita o fuso", () => {
    expect(minLocalInput(new Date("2026-12-14T09:00:00Z"), 60)).toBe("2026-12-14T07:00");
  });
});

describe("mensagem do WhatsApp", () => {
  const base = { origin: "Itacajá", destination: "Palmas", departsAt: "2026-12-14T09:30:00.000Z", priceCents: 9000, url: "https://x.app/v/abc" };
  it("traz rota, data, valor, vagas, link e aviso de confirmação", () => {
    const m = buildShareMessage({ ...base, seatsAvailable: 2 });
    for (const t of ["Itacajá → Palmas", "14/12 às 06:30", "R$", "90,00", "2 vagas disponíveis agora", "https://x.app/v/abc", "Confirme a disponibilidade"]) {
      expect(m.replace(/ /g, " ")).toContain(t);
    }
  });
  it("singular, esgotada e sem dados sensíveis", () => {
    expect(buildShareMessage({ ...base, seatsAvailable: 1 })).toContain("1 vaga disponível agora");
    expect(buildShareMessage({ ...base, seatsAvailable: 0 })).toContain("Sem vagas no momento");
    expect(buildShareMessage({ ...base, seatsAvailable: 2 })).not.toMatch(/\+55|placa|telefone/i);
  });
  it("link usa wa.me sem número e codifica o texto", () => {
    const u = whatsappShareUrl("a b\nc");
    expect(u).toBe("https://wa.me/?text=a%20b%0Ac");
  });
});

describe("publishTripSchema", () => {
  const ok = {
    route_id: "11111111-1111-4111-8111-111111111111", vehicle_id: "22222222-2222-4222-8222-222222222222",
    departs_local: "2026-12-14T06:30", seats_total: "3", price: "90,00", meeting_point: "Praça central",
    notes: "", allow_luggage: true, allow_pet: false, allow_smoking: false, women_only: false,
  };
  it("aceita dados válidos e converte", () => {
    const r = publishTripSchema.parse(ok);
    expect(r.price).toBe(9000);
    expect(r.seats_total).toBe(3);
    expect(r.departs_local).toBe("2026-12-14T09:30:00.000Z");
  });
  it.each([
    [{ price: "0" }], [{ price: "abc" }], [{ seats_total: "0" }], [{ seats_total: "9" }],
    [{ meeting_point: "x" }], [{ departs_local: "amanhã" }], [{ route_id: "nao-uuid" }],
  ])("rejeita %j", (patch) => expect(publishTripSchema.safeParse({ ...ok, ...patch }).success).toBe(false));
  it("traduz erros do banco", () => {
    expect(tripDbErrorMessage("price_above_cap")).toContain("teto");
    expect(tripDbErrorMessage("qualquer coisa")).toContain("Não foi possível");
  });
});

import { bookingErrorMessage, waMeLink } from "./booking";
describe("booking helpers", () => {
  it("traduz erros do banco", () => {
    expect(bookingErrorMessage("no_seats")).toContain("vagas");
    expect(bookingErrorMessage('duplicate key value violates unique constraint "bookings_one_active_per_passenger"')).toContain("ativa");
    expect(bookingErrorMessage("???")).toContain("Tente novamente");
  });
  it("wa.me", () => {
    expect(waMeLink("+5563999990000")).toBe("https://wa.me/5563999990000");
    expect(waMeLink("+5563999990000", "oi a")).toBe("https://wa.me/5563999990000?text=oi%20a");
  });
});

import { ago, buildSosMessage, mapsLink, shareTrackingMessage, waLinkTo } from "./safety";
describe("safety", () => {
  const info = { origin: "Itacajá", destination: "Palmas", departs_at: "2026-12-14T09:30:00.000Z", driver_first_name: "Davi", vehicle: "Fiat Argo Prata", plate: "ABC1D23", role: "passenger" as const };
  it("mensagem de SOS traz rota, carro, placa, motorista e localização", () => {
    const m = buildSosMessage(info, { lat: -10.2, lng: -48.3 }, "Ana");
    for (const t of ["Ana acionou", "Itacajá → Palmas", "ABC1D23", "Motorista: Davi", "openstreetmap.org", "190"]) expect(m).toContain(t);
  });
  it("sem GPS avisa que a localização não está disponível", () => {
    expect(buildSosMessage(info, null)).toContain("Localização indisponível");
    expect(buildSosMessage({ ...info, role: "driver" }, null)).not.toContain("Motorista:");
  });
  it("links", () => {
    expect(mapsLink(-10.2, -48.3)).toContain("mlat=-10.2");
    expect(waLinkTo("+5563999990000", "a b")).toBe("https://wa.me/5563999990000?text=a%20b");
    expect(shareTrackingMessage("https://x/a/t", info)).toContain("https://x/a/t");
  });
  it("tempo relativo", () => {
    const now = new Date("2026-12-14T10:00:00Z");
    expect(ago("2026-12-14T09:59:50Z", now)).toBe("agora há pouco");
    expect(ago("2026-12-14T09:50:00Z", now)).toBe("há 10 min");
    expect(ago("2026-12-14T07:00:00Z", now)).toBe("há 3 h");
  });
});
