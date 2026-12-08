/** Convites são hex minúsculo (12 chars). Normaliza digitação do usuário. */
export function normalizeInviteCode(input: string): string {
  return input.trim().toLowerCase().replace(/[\s-]/g, "");
}
export function looksLikeInviteCode(code: string): boolean {
  return /^[0-9a-f]{12}$/.test(code);
}
