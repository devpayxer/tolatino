import "server-only";
import type { PoolClient } from "pg";
import { avisarPorDecidir, listaCompleta } from "@/lib/cierre-citas";
import type { ListaFuera } from "@/lib/cierre-txt";
import { guardarMirando } from "@/lib/fuera-de-horario";
import { accesoPanel, type Acceso } from "@/lib/panel";

/* 24 dic (CIT-3 y Belleza pieza A) · Por aquí pasa cada acción del panel que puede dejar una reserva sin resolver (guardián horarioMiraDentro). Guarda siempre; si algo quedó dentro, lo devuelve en
   `dentro`, de la misma transacción. Quien no tiene «Hoy y pedidos» recibe el número y no la lista (regla 8), y quien sí puede decidir recibe un aviso. */
export type ResHorario = { ok: true; dentro?: ListaFuera } | { ok: false; mensaje: { es: string; en: string } };
export async function mirando<T>(a: Acceso, escribir: (c: PoolClient) => Promise<T>): Promise<{ r: T; res: { ok: true; dentro?: ListaFuera } }> {
  const id = a.negocio.id, g = await guardarMirando(id, escribir);
  if (!g.dentro.length) return { r: g.r, res: { ok: true } };
  const ord = !!(await accesoPanel(id, "ord")), L = await listaCompleta(id, ord ? g.dentro : g.dentro.map((x) => ({ ...x, reclamo: true })), !!(await accesoPanel(id, "pay")));
  if (!ord) await avisarPorDecidir(id, g.dentro, `biz_por_decidir:${id}:${new Date().toISOString().slice(0, 16)}`);
  return { r: g.r, res: { ok: true, dentro: { ...L, lista: ord ? L.lista : null } } };
}
