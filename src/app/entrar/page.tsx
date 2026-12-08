import { Suspense } from "react";
import { LoginForm } from "./LoginForm";

export const metadata = { title: "Entrar" };

export default function EntrarPage() {
  return (
    <div className="space-y-6 pt-4">
      <h1 className="text-2xl font-bold">Entrar</h1>
      <Suspense>
        <LoginForm />
      </Suspense>
    </div>
  );
}
