import { previoFrenar } from "./acciones-negocios";

/* S-46 (decisión IY) · Lo que el equipo lee antes de confirmar «Seguridad o posible estafa» sobre un negocio, o sobre una persona de su equipo: a cuántas personas se les cancela, cuánto se devuelve y qué queda para
   mirar a mano. Con «Otra cosa», nada: no devuelve nada solo. Lo usan Negocio 360° y Colas › Negocios nuevos. */
type EF = (es: string, en: string) => string;
const usd = (c: number) => `$${(c / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const previoNegocio = (id: string, E2: EF, miembro: string | null = null) => async (causa: string | null): Promise<string | null> => {
  if (causa !== "seguridad") return null;
  const p = await previoFrenar(id, miembro);
  if (!p) throw new Error("previo");
  return [p.personas ? E2(`Se cancela lo que ${p.personas} ${p.personas === 1 ? "persona tiene" : "personas tienen"} sin recibir. Se devuelve ${usd(p.devuelve)}. No se puede deshacer.`, `What ${p.personas} ${p.personas === 1 ? "person has" : "people have"} not received is cancelled. ${usd(p.devuelve)} is refunded. This can’t be undone.`) : E2("Nadie tiene nada por recibir.", "No one is waiting for anything."),
    p.suelta ? E2(`Se sueltan retenciones por ${usd(p.suelta)}, que no se habían cobrado.`, `${usd(p.suelta)} in holds that had not been charged is released.`) : "",
    p.empezadas ? E2(`${p.empezadas} ya ${p.empezadas === 1 ? "empezó o pasó: no se devuelve sola, queda" : "empezaron o pasaron: no se devuelven solas, quedan"} en Colas.`, `${p.empezadas} already started or happened: ${p.empezadas === 1 ? "it is" : "they are"} not refunded automatically and ${p.empezadas === 1 ? "stays" : "stay"} in Queues.`) : "",
    miembro ? E2("Si tiene su propia cuenta de cobro, queda congelada.", "If they have their own payout account, it is frozen.") : E2("Sus pagos al banco quedan congelados.", "Its bank payouts are frozen.")].filter(Boolean).join(" ");
};
