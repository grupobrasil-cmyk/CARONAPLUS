import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

/** Abre um documento privado via URL assinada de 60s. Só admin; cada abertura é auditada. */
export async function GET(request: NextRequest) {
  const u = request.nextUrl.searchParams.get("u") ?? "";
  const p = request.nextUrl.searchParams.get("p") ?? "";
  if (!/^[0-9a-f-]{36}$/.test(u) || !p.startsWith(`${u}/`) || p.includes("..")) {
    return new NextResponse("Requisição inválida", { status: 400 });
  }
  const supabase = await createClient();
  const { error: logError } = await supabase.rpc("admin_log_document_view", { p_user: u, p_path: p });
  if (logError) return new NextResponse("Não autorizado", { status: 403 });
  const { data, error } = await supabase.storage.from("documents").createSignedUrl(p, 60);
  if (error || !data) return new NextResponse("Documento não encontrado", { status: 404 });
  const res = NextResponse.redirect(data.signedUrl);
  res.headers.set("Cache-Control", "no-store");
  return res;
}
