import { usd } from "@/lib/dinero-comun";
import { evtPagosCongelados } from "./acciones-eventos";
import { previoFrenar } from "./acciones-negocios";
import type { Confirmar } from "./Colas";

/* S-46 (decisión IY) · Lo que el equipo lee antes de confirmar «Seguridad o posible estafa» sobre un negocio, o sobre una persona de su equipo: a cuántas personas se les cancela, cuánto se devuelve y qué queda para
   mirar a mano. Con «Otra cosa», nada: no devuelve nada solo. Lo usan Negocio 360° y Colas › Negocios nuevos. */
type EF = (es: string, en: string) => string;
export const previoNegocio = (id: string, E2: EF, miembro: string | null = null) => async (causa: string | null): Promise<string | null> => {
  if (causa !== "seguridad") return null;
  const p = await previoFrenar(id, miembro);
  if (p === "permiso") return E2("Frenar por seguridad lo hace quien puede ocultar negocios (un Admin). Pásale este caso.", "Someone who can hide businesses (an Admin) does the safety stop. Hand them this case.");
  if (!p) throw new Error("previo");
  return [p.personas ? E2(`Se cancela lo que ${p.personas} ${p.personas === 1 ? "persona tiene" : "personas tienen"} sin recibir. Se devuelve ${usd(p.devuelve)}. No se puede deshacer.`, `What ${p.personas} ${p.personas === 1 ? "person has" : "people have"} not received is cancelled. ${usd(p.devuelve)} is refunded. This can’t be undone.`) : E2("Nadie tiene nada por recibir.", "No one is waiting for anything."),
    p.suelta ? E2(`Se sueltan retenciones por ${usd(p.suelta)}, que no se habían cobrado.`, `${usd(p.suelta)} in holds that had not been charged is released.`) : "",
    p.empezadas ? E2(`${p.empezadas} ya ${p.empezadas === 1 ? "empezó o pasó: no se devuelve sola, queda" : "empezaron o pasaron: no se devuelven solas, quedan"} en Colas.`, `${p.empezadas} already started or happened: ${p.empezadas === 1 ? "it is" : "they are"} not refunded automatically and ${p.empezadas === 1 ? "stays" : "stay"} in Queues.`) : "",
    miembro ? E2("Si tiene su propia cuenta de cobro, queda congelada.", "If they have their own payout account, it is frozen.") : E2("Sus pagos al banco quedan congelados.", "Its bank payouts are frozen.")].filter(Boolean).join(" ");
};

/* «Soltar» lo congelado, en su caso de Colas y en 360° › Dinero: los pagos del negocio (y sus eventos) por un lado y los de personas de su equipo por otro; cada decisión con su motivo. */
export const soltarCongelados = (E2: EF, id: string, nombre: string, todo: boolean, gente: string, setConf: (c: Confirmar) => void) => {
  const p = [E2("Revisado: no era una estafa", "Reviewed: it was not a scam"), E2("Se aclaró con el negocio", "Cleared up with the business")];
  return [
    ...(todo ? [{ l: E2("Soltar los pagos", "Release the payouts"), v: "action", icon: "check", onClick: () => setConf({ titulo: E2(`Soltar · ${nombre}`, `Release · ${nombre}`), sub: E2("Los pagos del negocio y de sus eventos vuelven a salir en su día. El negocio recibe un aviso, sin tu motivo.", "The business’s and its events’ payouts go out on their day again. The business is notified, without your reason."), cta: E2("Soltar", "Release"), plantillas: p, nota: "interna", hacer: (m) => evtPagosCongelados(id, true, m, "negocio") }) }] : []),
    ...(gente ? [{ l: E2(`Soltar los de ${gente}`, `Release ${gente}’s`), v: "action", icon: "check", onClick: () => setConf({ titulo: E2(`Soltar los pagos de ${gente}`, `Release ${gente}’s payouts`), sub: E2("Los de su cuenta de cobro vuelven a salir en su día. Lo demás no cambia.", "Payouts to their account go out on their day again. Nothing else changes."), cta: E2("Soltar", "Release"), plantillas: p, nota: "interna", hacer: (m) => evtPagosCongelados(id, true, m, "equipo") }) }] : []),
  ];
};
