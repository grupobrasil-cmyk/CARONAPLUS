// Stub mínimo do PostgREST para e2e (só leitura das views públicas). NÃO é o Supabase real.
import http from "node:http";

const TRIP_ID = "11111111-1111-4111-8111-111111111111";
const ROUTE_ID = "22222222-2222-4222-8222-222222222222";
const state = { seats: 2, calls: [] };
const trip = () => ({
  id: TRIP_ID, route_id: ROUTE_ID, origin: "Itacajá", destination: "Palmas", departs_at: "2099-12-14T09:30:00+00:00",
  price_cents: 9000, seats_total: 3, seats_available: state.seats, women_only: false, allow_luggage: true, allow_pet: false,
  allow_smoking: false, is_demo: true, driver_first_name: "Davi", driver_identity_verified: true, driver_cnh_verified: true,
  vehicle_verified: false, vehicle_brand: "Fiat", vehicle_model: "Argo", vehicle_color: "Prata", driver_rating_avg: 4.8,
  driver_rating_count: 12, driver_trips_completed: 20, driver_member_since: "2026-01-10T00:00:00+00:00",
});
const BACK_ROUTE_ID = "33333333-3333-4333-8333-333333333333";
const BACK_TRIP_ID = "44444444-4444-4444-8444-444444444444";
const backTrip = () => ({ ...trip(), id: BACK_TRIP_ID, route_id: BACK_ROUTE_ID, origin: "Palmas", destination: "Itacajá", departs_at: "2099-12-16T20:00:00+00:00" });
const routes = [{ id: ROUTE_ID, origin: "Itacajá", destination: "Palmas", active: true }, { id: BACK_ROUTE_ID, origin: "Palmas", destination: "Itacajá", active: true }];

const ADMIN = { id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", role: "admin", full_name: "Ana Admin", display_name: "Ana", phone: "+5563900000000", gender: "feminino", invite_redeemed_at: "2026-01-01T00:00:00Z", banned_at: null };
const metricRow = (id, origin, destination, active, extra = {}) => ({ route_id: id, origin, destination, active, searches: 0, searches_no_result: 0, interested_people: 0, interests: 0, drivers_with_offers: 0,
  trips_offered: 0, requests: 0, accepted: 0, rejected: 0, confirmed: 0, trips_completed: 0, seats_offered: 0, seats_used: 0, cancelled_after_confirm: 0, trips_cancelled: 0, no_shows: 0, fee_cents: 0, cost_cents: 0, ...extra });
const adminRpc = (fn) => ({
  admin_metrics: [metricRow(ROUTE_ID, "Itacajá", "Palmas", true, { searches: 10, searches_no_result: 4, interested_people: 3, interests: 5, drivers_with_offers: 2, trips_offered: 6, requests: 8, accepted: 5, rejected: 1,
    confirmed: 4, trips_completed: 3, seats_offered: 9, seats_used: 6, cancelled_after_confirm: 1, no_shows: 1, fee_cents: 2700, cost_cents: 500 }), metricRow(BACK_ROUTE_ID, "Palmas", "Itacajá", false)],
  admin_reuse: [{ route_id: ROUTE_ID, cohort7: 3, returned7: 2, cohort30: 0, returned30: 0 }],
  admin_demand: [{ route_id: ROUTE_ID, source: "busca", weekday: 1, hour: null, n: 7 }, { route_id: ROUTE_ID, source: "interesse", weekday: 2, hour: 6, n: 2 }],
  admin_costs_general: 300,
  admin_demo_counts: [{ trips: 6, bookings: 4, interests: 3, searches: 12, costs: 1, people: 5 }],
}[fn]);

const cors = {
  "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "GET,POST,OPTIONS",
  "access-control-expose-headers": "*",
};

http.createServer((req, res) => {
  const url = new URL(req.url, "http://x");
  if (req.method === "OPTIONS") { res.writeHead(204, cors); return res.end(); }
  if (url.pathname === "/__calls") { res.writeHead(200, { ...cors, "content-type": "application/json" }); return res.end(JSON.stringify(state.calls)); }
  if (url.pathname === "/__reset") { state.calls = []; res.writeHead(200, cors); return res.end("ok"); }
  if (url.pathname.startsWith("/rest/v1/rpc/")) {
    let raw = ""; req.on("data", (c) => (raw += c));
    return req.on("end", () => { state.calls.push({ fn: url.pathname.split("/").pop(), args: raw ? JSON.parse(raw) : {} }); const fn = url.pathname.split("/").pop(); const args = raw ? JSON.parse(raw) : {};
      let out = "confirmed";
      if (fn.startsWith("admin_") && req.headers.authorization === "Bearer admin-token") out = adminRpc(fn) ?? out;
      if (fn === "expire_stale_bookings") out = 3;
      if (fn === "flag_stale_trips" || fn === "purge_old_tracking") out = 0;
      if (fn === "trip_share_view") out = args.p_token === "abcdef0123456789abcdef0123456789" ? {
        origin: "Itacajá", destination: "Palmas", departs_at: "2099-12-14T09:30:00+00:00", status: "in_progress", shared_by: "Ana", driver_first_name: "Davi",
        vehicle: "Fiat Argo Prata", plate: "ABC1D23", position: { lat: -10.2, lng: -48.3, at: new Date().toISOString() }, expires_at: "2099-12-15T00:00:00+00:00" } : null;
      res.writeHead(200, { ...cors, "content-type": "application/json" }); res.end(JSON.stringify(out)); });
  }
  if (url.pathname === "/__set") { state.seats = Number(url.searchParams.get("seats")); res.writeHead(200, cors); return res.end("ok"); }
  const send = (code, body) => { res.writeHead(code, { ...cors, "content-type": "application/json" }); res.end(JSON.stringify(body)); };
  const wantsObject = (req.headers.accept ?? "").includes("vnd.pgrst.object");
  const respond = (rows) => (wantsObject ? (rows.length === 1 ? send(200, rows[0]) : send(406, { code: "PGRST116", message: "no rows" })) : send(200, rows));

  if (url.pathname === "/rest/v1/public_trips") {
    let rows = [trip(), backTrip()];
    const id = url.searchParams.get("id"); if (id) rows = rows.filter((r) => `eq.${r.id}` === id);
    const w = url.searchParams.get("women_only"); if (w === "eq.true") rows = rows.filter((r) => r.women_only);
    const rid = url.searchParams.get("route_id"); if (rid) rows = rows.filter((r) => `eq.${r.route_id}` === rid);
    return respond(rows);
  }
  if (url.pathname === "/rest/v1/search_events" && req.method === "POST") {
    let raw = ""; req.on("data", (c) => (raw += c));
    return req.on("end", () => { state.calls.push({ fn: "search_events", args: JSON.parse(raw || "{}") }); res.writeHead(201, cors); res.end(); });
  }
  if (url.pathname === "/rest/v1/routes") return respond(routes);
  if (url.pathname === "/rest/v1/payments") return respond([]);
  const isAdmin = req.headers.authorization === "Bearer admin-token";
  if (url.pathname === "/auth/v1/user" && isAdmin) return send(200, { id: ADMIN.id, aud: "authenticated", role: "authenticated", email: "", phone: ADMIN.phone, app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" });
  if (url.pathname === "/rest/v1/profiles" && isAdmin) return respond([ADMIN]);
  if (url.pathname === "/rest/v1/cost_entries" && isAdmin) return respond([{ id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc", route_id: null, kind: "hospedagem", amount_cents: 300, occurred_on: "2026-12-01", note: "servidor", is_demo: false }]);
  if (url.pathname.startsWith("/auth/v1/")) return send(401, { message: "no session" });
  send(404, { message: "stub: not found" });
}).listen(54399, "127.0.0.1", () => console.log("stub supabase on 54399"));
