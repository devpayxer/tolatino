"use server";
/* Hogar H-3 · Tu página › Confianza y garantía: lo que el negocio declara (seguro, fianza, licencia de oficio, antecedentes) y la garantía de su trabajo. Mismo sitio, miembro
   activo con «Tu página» (page), datos limpios en el servidor (lib/confianza.ts) y su línea de auditoría en la misma transacción. El número no va a la auditoría. */
import type { PoolClient } from "pg";
import { declarar, dejarDeDeclarar, ponerGarantia, type DeclararIn, type Fallo } from "@/lib/confianza";
import { mismoOrigen } from "@/lib/cuenta";
import { tx } from "@/lib/db";
import { accesoPanel, type Acceso } from "@/lib/panel";
import type { Res } from "./acciones";

const no = (es: string, en: string): Res => ({ ok: false, mensaje: { es, en } });
const SIN_ACCESO = no("No tienes acceso a esta parte del panel.", "You don’t have access to this part of the dashboard.");
const FALLO: Record<Fallo, Res> = {
  clase: no("Esto no lo pide ninguna de tus subcategorías.", "None of your subcategories ask for this."),
  numero: no("Revisa el número: solo letras, números y guiones.", "Check the number: letters, numbers and dashes only."),
  monto: no("Revisa el monto de la cobertura.", "Check the coverage amount."),
  fecha: no("Esa fecha ya pasó o no es válida.", "That date has passed or is not valid."),
  retirada: no("To’Latino retiró esta declaración. Escríbenos por Ayuda y Soporte para revisarla.", "To’Latino removed this declaration. Write to us in Help and Support to review it."),
  garantia: no("Elige cuánto dura y al menos una cosa que cubre.", "Choose how long it lasts and at least one thing it covers."),
  sub: no("Esa subcategoría no es de tu negocio.", "That subcategory is not part of your business."),
};
async function hacer(id: string, fn: (c: PoolClient, a: Acceso) => Promise<Res>): Promise<Res> {
  if (!(await mismoOrigen())) return SIN_ACCESO;
  const a = typeof id === "string" ? await accesoPanel(id, "page") : null;
  return a ? tx((c) => fn(c, a)) : SIN_ACCESO;
}
const auditar = (c: PoolClient, a: Acceso, action: string, before: unknown, after: unknown) =>
  c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after) values ('user', $1, $2, 'business', $3, $4, $5::jsonb, $6::jsonb)`,
    [a.yo.id, action, a.negocio.id, a.negocio.city_id, JSON.stringify(before ?? null), JSON.stringify(after ?? null)]);
const sinNumero = (x: unknown) => (x && typeof x === "object" ? { ...x, numero: (x as { numero?: string | null }).numero ? "•" : null } : null);

export async function confianzaDeclarar(negocio: string, p: DeclararIn): Promise<Res> {
  return hacer(negocio, async (c, a) => {
    const r = await declarar(c, a.negocio.id, a.yo.id, { clase: String(p?.clase ?? ""), numero: p?.numero, monto: p?.monto, vence: p?.vence });
    if ("no" in r) return FALLO[r.no];
    await auditar(c, a, "confianza.declarar", sinNumero(r.antes), sinNumero(r.despues));
    return { ok: true };
  });
}
export async function confianzaRetirar(negocio: string, clase: string): Promise<Res> {
  return hacer(negocio, async (c, a) => {
    if (await dejarDeDeclarar(c, a.negocio.id, clase)) await auditar(c, a, "confianza.retirar", { clase }, null);
    return { ok: true };
  });
}
export async function garantiaPoner(negocio: string, p: { sub: string | null; meses: number | null; cubre: string[]; noCubre: string[] }): Promise<Res> {
  return hacer(negocio, async (c, a) => {
    const sub = typeof p?.sub === "string" && p.sub ? p.sub : null, r = await ponerGarantia(c, a.negocio.id, a.yo.id, { sub, meses: p?.meses ?? null, cubre: p?.cubre ?? [], noCubre: p?.noCubre ?? [] });
    if ("no" in r) return FALLO[r.no];
    await auditar(c, a, "confianza.garantia", r.antes, { sub, meses: p.meses ?? null });
    return { ok: true };
  });
}
