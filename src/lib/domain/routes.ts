export type RouteRow = { id: string; origin: string; destination: string; active: boolean };

export function routeLabel(r: Pick<RouteRow, "origin" | "destination">): string {
  return `${r.origin} → ${r.destination}`;
}
