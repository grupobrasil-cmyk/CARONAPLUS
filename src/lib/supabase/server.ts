import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { supabaseEnv } from "./env";

/** Cliente por requisição (respeita a sessão do usuário e, portanto, a RLS). */
export async function createClient() {
  const env = supabaseEnv();
  if (!env) throw new Error("Supabase não configurado (veja .env.example).");
  const cookieStore = await cookies();
  return createServerClient(env.url, env.key, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll(list) {
        try {
          list.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Chamado de um Server Component: o proxy já renova a sessão. Ignorar.
        }
      },
    },
  });
}
