import { Suspense } from "react";
import { LoginForm } from "./LoginForm";

export const metadata = { title: "Entrar" };

export default async function EntrarPage({ searchParams }: PageProps<"/entrar">) {
  const sp = await searchParams;
  const motorista = typeof sp.next === "string" && sp.next.startsWith("/viagens");
  return (
    <div className="space-y-6 pt-4">
      <h1 className="text-2xl font-bold">{motorista ? "Entrar para oferecer carona" : "Entrar"}</h1>
      <p className="text-sm text-muted">
        {motorista
          ? "Depois de entrar, você envia identidade, CNH e documento do veículo. Nossa equipe confere tudo antes de você publicar."
          : "Entre para pedir vagas e acompanhar suas viagens. Para só ver as caronas disponíveis, não precisa de login."}
      </p>
      {sp.erro === "oauth" && <p role="alert" className="card text-sm font-medium text-danger">Não foi possível concluir o login. Tente novamente.</p>}
      <Suspense>
        <LoginForm />
      </Suspense>
    </div>
  );
}
