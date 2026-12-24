import "server-only";
import type { PoolClient } from "pg";
import { listaDe } from "@/lib/cierre-citas";
import { cuantas, type ListaFuera } from "@/lib/cierre-txt";
import { guardarMirando } from "@/lib/fuera-de-horario";
import { accesoPanel, type Acceso } from "@/lib/panel";

/* 24 dic (CIT-3) · Por aquí pasa cada acción del panel que escribe un horario (guardián horarioMiraDentro). Si el cambio deja reservas fuera y la pantalla no mandó la huella de la lista que la
   persona vio, no guarda y se la devuelve. Quien solo edita la página, sin «Hoy y pedidos», recibe el número y no la lista (regla 12). */
export type ResHorario = { ok: true; dentro?: number } | { ok: false; mensaje: { es: string; en: string }; dentro?: ListaFuera };
export async function mirando<T>(a: Acceso, huella: unknown, escribir: (c: PoolClient) => Promise<T>): Promise<{ r: T | null; res: ResHorario }> {
  const g = await guardarMirando(a.negocio.id, typeof huella === "string" ? huella : null, escribir);
  if (g.ok) return { r: g.r, res: g.dentro ? { ok: true, dentro: g.dentro } : { ok: true } };
  const L = listaDe(g.lista), n = cuantas(L.n), ord = !!(await accesoPanel(a.negocio.id, "ord"));
  return { r: null, res: { ok: false, mensaje: { es: `No se guardó: tienes ${n.es} en ese horario.`, en: `Not saved: you have ${n.en} in those hours.` }, dentro: { ...L, lista: ord ? L.lista : null } } };
}
