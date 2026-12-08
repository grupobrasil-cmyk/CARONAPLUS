// Agendamento da manutenção (a cada 5 min): chama /api/cron/maintenance com o CRON_SECRET guardado no Netlify.
// Expira solicitações vencidas, sinaliza viagens não encerradas, limpa rastreamento antigo e processa estornos/repasses.
export default async () => {
  const base = process.env.URL;
  const secret = process.env.CRON_SECRET;
  if (!base || !secret) return;
  const res = await fetch(`${base}/api/cron/maintenance`, { headers: { authorization: `Bearer ${secret}` } });
  console.log("manutencao", res.status);
};

export const config = { schedule: "*/5 * * * *" };
