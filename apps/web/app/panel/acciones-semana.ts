"use server";
/* C-10 · Las acciones de «Comida por semana» en el panel del negocio. Ver y «esta semana no cocino» piden «Hoy y pedidos» (ord); la oferta y el menú, «Lo que vendes» (cat). El motor repite lo que importa. */
import { mismoOrigen } from "@/lib/cuenta";
import { accesoPanel } from "@/lib/panel";
import { contestarAlergia, dejarDeOfrecer, guardarMenu, guardarPlan, noCocina, publicarMenu, unaSemana, type PlanIn, type PlatoIn } from "@/lib/semana-panel";
import type { Res } from "./acciones";

const SIN_ACCESO: Res = { ok: false, mensaje: { es: "No tienes acceso a esta parte del panel.", en: "You don’t have access to this part of the dashboard." } };
const entrar = async (id: unknown, parte: "ord" | "cat") => ((await mismoOrigen()) && typeof id === "string" ? accesoPanel(id, parte) : null);
const res = (r: { ok: true } | { ok: false; msg: { es: string; en: string } }): Res => (r.ok ? { ok: true } : { ok: false, mensaje: r.msg });

export async function semanaGuardarPlan(negocio: string, x: PlanIn): Promise<Res> {
  const a = await entrar(negocio, "cat");
  return a ? res(await guardarPlan(a.negocio.id, a.yo.id, x)) : SIN_ACCESO;
}
export async function semanaDejar(negocio: string): Promise<Res> {
  const a = await entrar(negocio, "cat");
  return a ? res(await dejarDeOfrecer(a.negocio.id, a.yo.id)) : SIN_ACCESO;
}
export async function semanaMenu(negocio: string, semana: string, platos: PlatoIn[]): Promise<Res> {
  const a = await entrar(negocio, "cat");
  return a ? res(await guardarMenu(a.negocio.id, a.yo.id, String(semana ?? ""), platos)) : SIN_ACCESO;
}
/* Copiar la semana pasada: se agregan los platos que aquí todavía no están (por nombre). Se lee en el servidor; el cliente no manda platos. */
export async function semanaCopiar(negocio: string, semana: string): Promise<Res> {
  const a = await entrar(negocio, "cat");
  if (!a) return SIN_ACCESO;
  const s = await unaSemana(a.negocio.id, String(semana ?? ""), null);
  const de = s?.anterior ? await unaSemana(a.negocio.id, s.anterior, null) : null;
  if (!s || !de) return { ok: false, mensaje: { es: "No hay una semana anterior con menú.", en: "There is no earlier week with a menu." } };
  const ya = new Set(s.lista.map((p) => p.nombre.es.toLowerCase()));
  const pasa = (p: (typeof s.lista)[number], id: string | null): PlatoIn => ({ id, nombre: p.nombre, descr: p.descr, foto: p.foto, alergenos: p.alergenos, coc: p.coc });
  const nuevos = de.lista.filter((p) => !ya.has(p.nombre.es.toLowerCase())).map((p) => ({ ...pasa(p, null), coc: s.estado === "publicada" ? 0 : p.coc }));
  return res(await guardarMenu(a.negocio.id, a.yo.id, s.id, [...s.lista.map((p) => pasa(p, p.id)), ...nuevos]));
}
export async function semanaPublicar(negocio: string, semana: string): Promise<Res> {
  const a = await entrar(negocio, "cat");
  return a ? res(await publicarMenu(a.negocio.id, a.yo.id, String(semana ?? ""))) : SIN_ACCESO;
}
export async function semanaNoCocina(negocio: string, semana: string, mensaje: string): Promise<Res & { cobrada?: boolean }> {
  const a = await entrar(negocio, "ord");
  if (!a) return SIN_ACCESO;
  // Pasado el corte devuelve dinero ya cobrado: pide además «Cobros», como todo lo que cancela con dinero.
  const r = await noCocina(a.negocio.id, a.yo.id, String(semana ?? ""), String(mensaje ?? ""), !!(await accesoPanel(a.negocio.id, "pay")));
  return r.ok ? { ok: true, cobrada: r.cobrada } : { ok: false, mensaje: r.msg };
}
/* La alergia de quien está apuntado: contesta quien atiende pedidos (el motor y la base lo comprueban otra vez). */
export async function semanaAlergia(negocio: string, id: string, v: number, si: boolean): Promise<Res> {
  const a = await entrar(negocio, "ord");
  return a ? res(await contestarAlergia(a.negocio.id, a.yo.id, { id: String(id ?? ""), v, si })) : SIN_ACCESO;
}
