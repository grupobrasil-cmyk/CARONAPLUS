import { describe, expect, it } from "vitest";
import { matchesRoutine, routineSchema, describeWeekdays } from "./routine";
import { legState, reverseRoute, roundTripSummary } from "./roundtrip";
import { parseCopyRows, suggestWeekly } from "./copy";
import { localWeekdayMinutes, toLocalInput } from "./datetime";

const ROUTE = "22222222-2222-4222-8222-222222222222";

describe("routine", () => {
  it("valida e normaliza", () => {
    const r = routineSchema.safeParse({ route_id: ROUTE, weekdays: ["3", "1", "1"], time_from: "06:00", time_to: "09:00", meeting_points: "Posto\nPraça", return_preference: "same_day" });
    expect(r.success).toBe(true);
    if (r.success) { expect(r.data.weekdays).toEqual([1, 3]); expect(r.data.meeting_points).toEqual(["Posto", "Praça"]); }
  });
  it("recusa sem dia, faixa invertida e mais de 3 pontos", () => {
    expect(routineSchema.safeParse({ route_id: ROUTE, weekdays: [], time_from: "06:00", time_to: "09:00" }).success).toBe(false);
    expect(routineSchema.safeParse({ route_id: ROUTE, weekdays: [1], time_from: "10:00", time_to: "09:00" }).success).toBe(false);
    expect(routineSchema.safeParse({ route_id: ROUTE, weekdays: [1], time_from: "06:00", time_to: "09:00", meeting_points: "aaa;bbb;ccc;ddd" }).success).toBe(false);
  });
  it("combina viagem com a rotina no horário de Tocantins", () => {
    // 2026-12-14 é segunda; 09:30Z = 06:30 em Tocantins
    const r = { weekdays: [1], time_from: "06:00:00", time_to: "09:00:00" };
    expect(matchesRoutine(r, "2026-12-14T09:30:00Z")).toBe(true);
    expect(matchesRoutine(r, "2026-12-14T13:00:00Z")).toBe(false);   // 10:00 local
    expect(matchesRoutine(r, "2026-12-15T09:30:00Z")).toBe(false);   // terça
    // 02:30Z de segunda = 23:30 de domingo em Tocantins (o dia é o local, não o UTC)
    const night = { weekdays: [0], time_from: "22:00", time_to: "23:59" };
    expect(matchesRoutine(night, "2026-12-14T02:30:00Z")).toBe(true);
    expect(matchesRoutine({ ...night, weekdays: [1] }, "2026-12-14T02:30:00Z")).toBe(false);
  });
  it("descreve os dias", () => expect(describeWeekdays([5, 1])).toBe("seg, sex"));
});

describe("ida e volta", () => {
  const routes = [{ id: "a", origin: "Palmas", destination: "Itacajá" }, { id: "b", origin: "Itacajá", destination: "Palmas" }, { id: "c", origin: "Porto Nacional", destination: "Palmas" }];
  it("acha o sentido contrário", () => {
    expect(reverseRoute(routes, "a")?.id).toBe("b");
    expect(reverseRoute(routes, "c")).toBeNull();
    expect(reverseRoute(routes, "zzz")).toBeNull();
  });
  it("resume cada trecho de forma independente", () => {
    expect(legState("confirmed")).toBe("confirmed");
    expect(legState("approved")).toBe("pending");
    expect(legState("rejected")).toBe("none");
    expect(legState(undefined)).toBe("none");
    expect(roundTripSummary("confirmed", "none")).toBe("Ida confirmada · volta sem reserva.");
    expect(roundTripSummary("none", "confirmed")).toBe("Volta confirmada · ida sem reserva.");
    expect(roundTripSummary("confirmed", "confirmed")).toBe("Ida e volta confirmadas.");
    expect(roundTripSummary("pending", "none")).toBe("Ida aguardando · volta sem reserva.");
  });
});

describe("copiar viagem", () => {
  const now = new Date("2026-12-08T12:00:00Z").getTime();
  it("sugere as próximas semanas, só no futuro e até 60 dias", () => {
    const s = suggestWeekly("2026-12-07T09:30:00Z", 4, now);
    expect(s).toHaveLength(4);
    expect(s[0]).toBe("2026-12-14T06:30");
    expect(suggestWeekly("2026-12-07T09:30:00Z", 20, now).length).toBeLessThanOrEqual(8);
  });
  it("valida linhas", () => {
    const ok = parseCopyRows([{ when: "2026-12-20T06:30", seats: "2", price: "85,00" }, { when: "", seats: "", price: "" }], now);
    expect("items" in ok && ok.items).toEqual([{ departs_at: "2026-12-20T09:30:00.000Z", seats_total: 2, price_cents: 8500 }]);
    expect(parseCopyRows([], now)).toHaveProperty("error");
    expect(parseCopyRows([{ when: "2026-12-01T06:30", seats: "", price: "" }], now)).toHaveProperty("error");
    expect(parseCopyRows([{ when: "2027-03-01T06:30", seats: "", price: "" }], now)).toHaveProperty("error");
    expect(parseCopyRows([{ when: "2026-12-20T06:30", seats: "", price: "" }, { when: "2026-12-20T06:30", seats: "", price: "" }], now)).toHaveProperty("error");
    expect(parseCopyRows([{ when: "2026-12-20T06:30", seats: "9", price: "" }], now)).toHaveProperty("error");
    const nine = Array.from({ length: 9 }, (_, i) => ({ when: `2026-12-${10 + i}T06:30`, seats: "", price: "" }));
    expect(parseCopyRows(nine, now)).toHaveProperty("error");
  });
  it("converte para horário local", () => {
    expect(toLocalInput("2026-12-14T09:30:00Z")).toBe("2026-12-14T06:30");
    expect(localWeekdayMinutes("2026-12-14T09:30:00Z")).toEqual({ weekday: 1, minutes: 390 });
  });
});

import { acceptanceRate, demandGrid, lastDays, occupancyRate, pct, totalMetrics, type RouteMetrics } from "./metrics";
describe("metrics", () => {
  const base = { route_id: "a", origin: "A", destination: "B", active: true, searches: 3, searches_no_result: 2, interested_people: 2, interests: 3, drivers_with_offers: 1, trips_offered: 2,
    requests: 4, accepted: 3, rejected: 1, confirmed: 3, trips_completed: 1, seats_offered: 4, seats_used: 1, cancelled_after_confirm: 0, trips_cancelled: 0, no_shows: 0, fee_cents: 900, cost_cents: 100 } as RouteMetrics;
  it("percentuais sem base viram null (não 0%)", () => {
    expect(pct(0, 0)).toBeNull();
    expect(pct(1, 4)).toBe(25);
    expect(acceptanceRate(base)).toBe(75);
    expect(acceptanceRate({ accepted: 0, rejected: 0 })).toBeNull();
    expect(occupancyRate(base)).toBe(25);
  });
  it("total soma os sentidos", () => {
    const t = totalMetrics([base, { ...base, route_id: "b", fee_cents: 100, requests: 1 }]);
    expect(t.requests).toBe(5);
    expect(t.fee_cents).toBe(1000);
    expect(t.interested_people).toBe(4);
  });
  it("grade de procura por dia e faixa", () => {
    const g = demandGrid([
      { route_id: "a", source: "interesse", weekday: 1, hour: 6, n: 2 },
      { route_id: "a", source: "interesse", weekday: 1, hour: 17, n: 1 },
      { route_id: "a", source: "interesse", weekday: 1, hour: null, n: 4 },
    ]);
    expect(g.cells[1]).toEqual([0, 2, 1, 0]);
    expect(g.noHour[1]).toBe(4);
    expect(g.max).toBe(4);
  });
  it("últimos N dias", () => {
    expect(lastDays("2026-12-08", 7)).toEqual({ from: "2026-12-02", to: "2026-12-08" });
    expect(lastDays("2026-03-01", 30).from).toBe("2026-01-31");
  });
});
