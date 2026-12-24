import { usd } from "@/lib/dinero-comun";
import type { ResAdm } from "./acciones-colas";
import { pagosPausar, pausaTraspasoQuitar } from "./acciones-dinero";
import { evtPagosCongelados } from "./acciones-eventos";
import { previoFrenar, vivasDeCambio } from "./acciones-negocios";
import type { Confirmar } from "./Colas";

/* Belleza pieza A · Antes de confirmar un cambio que puede dejar reservas sin resolver: cuántas hay (vivasDeCambio). `VISTO` guarda, por negocio, el número que se enseñó: viaja con la acción. Tras un «no»
   se vuelve a contar (`trasNo`): si era porque ya son otras, el número nuevo es el que se confirma la próxima vez. Con «Seguridad» no se cuenta aquí: se cancelan solas. */
type QueVivas = Parameters<typeof vivasDeCambio>[1];
export const VISTO: Record<string, number | null> = {};
const DE: Record<string, [QueVivas, string | null]> = {};
const contar = async (id: string) => (VISTO[id] = (await vivasDeCambio(id, ...DE[id]!))?.n ?? null);
export const previoVivas = (id: string, E2: EF, que: QueVivas, cual: string | null = null) => async (): Promise<string | null> => {
  DE[id] = [que, cual];
  const k = await contar(id);
  if (k === null) return null;
  if (!k) return E2("No tiene reservas por delante que dependan de esto.", "No upcoming bookings depend on this.");
  const h = k === 1 ? E2("Hay 1 reserva por delante.", "There is 1 upcoming booking.") : E2(`Hay ${k} reservas por delante.`, `There are ${k} upcoming bookings.`);
  return `${h} ${que === "suspender" || que === "cerrar" ? E2("Elige qué pasa con ellas.", "Choose what happens to them.") : E2("No se cancelan solas: el negocio recibe el aviso y decide en Hoy.", "They are not cancelled on their own: the business is told and decides in Today.")}`;
};
export const trasNo = (id: string) => async <R extends { ok: boolean }>(r: R): Promise<R> => { if (!r.ok && DE[id]) await contar(id); return r; };
/* Al suspender o cerrar, con reservas por delante, además se elige qué pasa con ellas. */
export const susReservas = (id: string, E2: EF) => (causa: string | null) => (causa && causa !== "seguridad" && (VISTO[id] ?? 0) > 0
  ? { label: E2("SUS RESERVAS", "THEIR BOOKINGS"), items: [{ k: "cancelar", l: E2("Cancelar con devolución", "Cancel with refund") }, { k: "igual", l: E2("Que se atiendan", "Let them go ahead") }] } : null);
export type QueReservas = "cancelar" | "igual" | null;

/* S-46 (decisión IY) · Lo que el equipo lee antes de confirmar «Seguridad o posible estafa» sobre un negocio, o sobre una persona de su equipo: a cuántas personas se les cancela, cuánto se devuelve y qué queda para
   mirar a mano. Con «Otra cosa», nada: no devuelve nada solo. Lo usan Negocio 360° y Colas › Negocios nuevos. */
type EF = (es: string, en: string) => string;
export const previoNegocio = (id: string, E2: EF, miembro: string | null = null, estado: "ocultar" | "suspender" | "cerrar" = "ocultar") => async (causa: string | null): Promise<string | null> => {
  if (causa !== "seguridad") return previoVivas(id, E2, miembro ? "persona" : estado, miembro)();
  const p = await previoFrenar(id, miembro);
  if (p === "permiso") return E2("Frenar por seguridad lo hace quien puede ocultar negocios (un Admin). Pásale este caso.", "Someone who can hide businesses (an Admin) does the safety stop. Hand them this case.");
  if (!p) throw new Error("previo");
  return [p.personas ? E2(`Se cancela lo que ${p.personas} ${p.personas === 1 ? "persona tiene" : "personas tienen"} sin recibir. Se devuelve ${usd(p.devuelve)}. No se puede deshacer.`, `What ${p.personas} ${p.personas === 1 ? "person has" : "people have"} not received is cancelled. ${usd(p.devuelve)} is refunded. This can’t be undone.`) : E2("Nadie tiene nada por recibir.", "No one is waiting for anything."),
    p.suelta ? E2(`Se sueltan retenciones por ${usd(p.suelta)}, que no se habían cobrado.`, `${usd(p.suelta)} in holds that had not been charged is released.`) : "",
    p.empezadas ? E2(`${p.empezadas} ya ${p.empezadas === 1 ? "empezó o pasó: no se devuelve sola, queda" : "empezaron o pasaron: no se devuelven solas, quedan"} en Colas.`, `${p.empezadas} already started or happened: ${p.empezadas === 1 ? "it is" : "they are"} not refunded automatically and ${p.empezadas === 1 ? "stays" : "stay"} in Queues.`) : "",
    miembro ? E2("Si tiene su propia cuenta de cobro, queda congelada.", "If they have their own payout account, it is frozen.") : E2("Sus pagos al banco quedan congelados.", "Its bank payouts are frozen.")].filter(Boolean).join(" ");
};

/* Soltar lo congelado o reanudar una pausa, con su segundo paso si quedan devoluciones a clientes sin terminar: el servidor dice cuántas y cuánto, y solo a un Admin le ofrece decidirlo igual, en otra hoja y con su motivo escrito. */
const dosPasos = (E2: EF, nombre: string, setConf: (c: Confirmar) => void, llamar: (m: string, igual: string | null) => Promise<ResAdm>) => {
  const paso = async (m: string, igual: string | null) => {
    const r = await llamar(m, igual), d = r.ok ? null : r.segunda;
    if (d) setConf({ titulo: E2(`${nombre}: ${d.n === 1 ? "queda 1 devolución" : `quedan ${d.n} devoluciones`} por ${usd(d.centavos)}`, `${nombre}: ${d.n === 1 ? "1 refund" : `${d.n} refunds`} for ${usd(d.centavos)} not finished`),
      sub: E2(`${d.fallidas ? `${d.fallidas} no ${d.fallidas === 1 ? "salió" : "salieron"}. ` : ""}Si sueltas ahora, el negocio cobra antes de que sus clientes reciban lo suyo, y To’Latino puede tener que ponerlo. Lo normal es resolverlas primero en Planes › Ingresos › Alertas.`,
        `${d.fallidas ? `${d.fallidas} failed. ` : ""}If you release now, the business gets paid before its customers get their money back, and To’Latino may have to cover it. Normally you resolve them first in Plans › Revenue › Alerts.`),
      peligro: true, cta: E2("Soltar de todos modos", "Release anyway"), nota: "interna", hacer: (m2) => paso(m2, d.clave) });
    return r;
  };
  return (m: string) => paso(m, null);
};
export const soltarPagos = (E2: EF, id: string, nombre: string, que: "negocio" | "equipo", setConf: (c: Confirmar) => void) => dosPasos(E2, nombre, setConf, (m, igual) => evtPagosCongelados(id, true, m, que, igual));
export const reanudarPagos = (E2: EF, id: string, nombre: string, setConf: (c: Confirmar) => void) => dosPasos(E2, nombre, setConf, (m, igual) => pagosPausar(id, false, m, igual));
/* La pausa por cambio de dueño: lo mismo. */
export const quitarPausaTraspaso = (E2: EF, id: string, nombre: string, setConf: (c: Confirmar) => void) => dosPasos(E2, nombre, setConf, (m, igual) => pausaTraspasoQuitar(id, m, igual));

/* «Soltar» lo congelado, en su caso de Colas y en 360° › Dinero: los pagos del negocio (y sus eventos) por un lado y los de personas de su equipo por otro; cada decisión con su motivo. */
export const soltarCongelados = (E2: EF, id: string, nombre: string, todo: boolean, gente: string, setConf: (c: Confirmar) => void) => {
  const p = [E2("Revisado: no era una estafa", "Reviewed: it was not a scam"), E2("Se aclaró con el negocio", "Cleared up with the business")];
  return [
    ...(todo ? [{ l: E2("Soltar los pagos", "Release the payouts"), v: "action", icon: "check", onClick: () => setConf({ titulo: E2(`Soltar · ${nombre}`, `Release · ${nombre}`), sub: E2("Los pagos del negocio y de sus eventos vuelven a salir en su día. El negocio recibe un aviso, sin tu motivo.", "The business’s and its events’ payouts go out on their day again. The business is notified, without your reason."), cta: E2("Soltar", "Release"), plantillas: p, nota: "interna", hacer: soltarPagos(E2, id, nombre, "negocio", setConf) }) }] : []),
    ...(gente ? [{ l: E2(`Soltar los de ${gente}`, `Release ${gente}’s`), v: "action", icon: "check", onClick: () => setConf({ titulo: E2(`Soltar los pagos de ${gente}`, `Release ${gente}’s payouts`), sub: E2("Los de su cuenta de cobro vuelven a salir en su día. Lo demás no cambia.", "Payouts to their account go out on their day again. Nothing else changes."), cta: E2("Soltar", "Release"), plantillas: p, nota: "interna", hacer: soltarPagos(E2, id, gente, "equipo", setConf) }) }] : []),
  ];
};
