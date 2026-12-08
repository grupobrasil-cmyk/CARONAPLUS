/** Relógio injetável: componentes de servidor leem a hora por aqui (regra de pureza do React) e testes podem trocar. */
export const nowMs = (): number => Date.now();
