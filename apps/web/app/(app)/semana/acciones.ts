"use server";
/* C-10 (plan docs/diseno/plan/comida-parte-2.md, W1 a W15) · Lo que hace el cliente con su comida por semana. Aquí solo se revisa la forma de lo que llega: decide el servidor (lib/semana.ts). */
import { revalidatePath } from "next/cache";
import { mismoOrigen, yo } from "@/lib/cuenta";
import { ACEPTABLES, aceptar, contextoAceptar } from "@/lib/legal";
import * as S from "@/lib/semana";

type No = S.NoSemana;
const no = (es: string, en: string, x: Partial<No> = {}): No => ({ ok: false, msg: { es, en }, ...x });
const ORIGEN = no("Recarga la página.", "Reload the page.");
const MAL = no("Recarga la página.", "Reload the page.", { cambio: true });
const esId = (x: unknown): x is string => typeof x === "string" && /^\d{1,18}$/.test(x);
const esPm = (x: unknown): x is string => typeof x === "string" && /^pm_[A-Za-z0-9_]{3,200}$/.test(x);
const esMapa = (x: unknown) => x === null || (typeof x === "object" && !Array.isArray(x));
/* La persona, con su nombre: la cocina la llama así al entregar. */
async function quien(): Promise<{ id: string } | No> {
  const u = await yo();
  if (!u) return no("Entra para seguir.", "Sign in to continue.", { entrar: true });
  return u.first_name ? { id: u.id } : no("Dinos tu nombre para el pedido.", "Tell us your name for the order.", { perfil: true });
}
const al = <T extends { ok: boolean }>(r: T): T => { if (r.ok) { revalidatePath("/semana", "layout"); revalidatePath("/cuenta/pedidos"); } return r; };
async function hacer<T extends { ok: boolean }>(vale: boolean, f: (uid: string) => Promise<T>): Promise<T | No> {
  const u = await quien();
  if ("ok" in u) return u;
  return vale ? al(await f(u.id)) : MAL;
}

export async function apuntar(i: S.ApuntarIn): Promise<{ ok: true; id: string } | No> {
  if (!(await mismoOrigen())) return ORIGEN;
  const u = await quien();
  if ("ok" in u) return u;
  if (!i || typeof i !== "object" || typeof i.negocio !== "string" || !esId(i.semana) || !esPm(i.pm) || !Number.isInteger(i.total) || !esMapa(i.platos)) return MAL;
  const r = al(await S.apuntarse(u.id, i));
  if (!r.ok) return r;
  // 9e · Al apuntarse acepta los Términos y la Privacidad vigentes, como en cualquier pedido.
  const a = await contextoAceptar();
  await aceptar(u.id, ACEPTABLES, { via: "primer_pedido", app: a.app, ipHash: a.ipHash }).catch(() => 0);
  return r;
}
/* alergia: solo si la cambió ahí mismo (S.escoger la valida). */
export async function escogerPlatos(caja: string, platos: Record<string, number> | null, alergia?: S.ApuntarIn["alergia"]) { if (!(await mismoOrigen())) return ORIGEN; return hacer(esId(caja) && esMapa(platos), (u) => S.escoger(u, caja, platos, alergia)); }
export async function saltarSemana(caja: string) { if (!(await mismoOrigen())) return ORIGEN; return hacer(esId(caja), (u) => S.saltar(u, caja)); }
export async function ponerSemana(caja: string) { if (!(await mismoOrigen())) return ORIGEN; return hacer(esId(caja), (u) => S.volverAPoner(u, caja)); }
export async function pausarPlan(id: string, semanas: number) { if (!(await mismoOrigen())) return ORIGEN; return hacer(esId(id) && Number.isInteger(semanas), (u) => S.pausar(u, id, semanas)); }
export async function seguirPlan(id: string, pm: string | null) { if (!(await mismoOrigen())) return ORIGEN; return hacer(esId(id) && (pm === null || esPm(pm)), (u) => S.seguir(u, id, pm)); }
export async function terminar(id: string) { if (!(await mismoOrigen())) return ORIGEN; return hacer(esId(id), (u) => S.terminarPlan(u, id)); }
export async function aceptarNuevo(id: string, que: "precio" | "total", total: number) { if (!(await mismoOrigen())) return ORIGEN; return hacer(esId(id) && (que === "precio" || que === "total") && Number.isInteger(total), (u) => S.aceptarMonto(u, id, que, total)); }
export async function otraTarjeta(id: string, pm: string) { if (!(await mismoOrigen())) return ORIGEN; return hacer(esId(id) && esPm(pm), (u) => S.cambiarTarjeta(u, id, pm)); }
export async function pagarSemana(caja: string) { if (!(await mismoOrigen())) return ORIGEN; return hacer(esId(caja), (u) => S.pagarAhora(u, caja, null)); }
export async function avisame(negocio: string) { if (!(await mismoOrigen())) return ORIGEN; return hacer(typeof negocio === "string" && negocio.length < 80, (u) => S.esperar(u, negocio)); }
