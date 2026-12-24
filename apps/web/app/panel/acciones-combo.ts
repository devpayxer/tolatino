"use server";
/* C-6, pieza 5 (docs/diseno/plan/c6-menu-y-alergias.md, regla 10) · Los combos del panel (Lo que vendes › Menú): guardar y quitar. Como cada acción del menú: mismo sitio, miembro activo
   con «Lo que vendes» (parte cat), datos revisados en el servidor y una línea en la auditoría, en la misma transacción. Además, Pro (EA-9) y el interruptor menu_completo: apagado, se
   niega. Quitar no pide Pro: quien lo dejó puede volver su combo un plato normal. */
import { POR_QUE_NO, type MalCombo } from "@/lib/combo-grupos";
import { esProNegocio, guardarCombo, menuCompleto, quitarCombo, type Guardado } from "@/lib/combos";
import { mismoOrigen } from "@/lib/cuenta";
import { tx } from "@/lib/db";
import { accesoPanel, type Acceso } from "@/lib/panel";
import type { HuecoIn } from "@/lib/combo-grupos";
import type { PoolClient } from "pg";
import type { Res } from "./acciones";

const no = (es: string, en: string): Res => ({ ok: false, mensaje: { es, en } });
const SIN_ACCESO = no("No tienes acceso a esta parte del panel.", "You don’t have access to this part of the dashboard.");
const ID = /^[1-9]\d{0,17}$/;

async function hacer(negocio: unknown, item: unknown, accion: "guardar" | "quitar", fn: (c: PoolClient, b: string, item: string) => Promise<Guardado>): Promise<Res> {
  if (!(await mismoOrigen())) return SIN_ACCESO;
  const a: Acceso | null = typeof negocio === "string" ? await accesoPanel(negocio, "cat") : null;
  if (!a) return SIN_ACCESO;
  if (typeof item !== "string" || !ID.test(item)) return no("Ese plato no existe.", "That item doesn’t exist.");
  try {
    return await tx(async (c) => {
      if (!(await menuCompleto(c))) return no(POR_QUE_NO.apagado.es, POR_QUE_NO.apagado.en);
      if (accion === "guardar" && !(await esProNegocio(c, a.negocio.id))) return no(POR_QUE_NO.pro.es, POR_QUE_NO.pro.en);
      const r = await fn(c, a.negocio.id, item);
      if (!r.ok) return { ok: false, mensaje: r.msg };
      await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after) values ('user', $1, $2, 'business', $3, $4, $5::jsonb, $6::jsonb)`,
        [a.yo.id, `menu.combo.${accion}`, a.negocio.id, a.negocio.city_id, JSON.stringify(r.antes ? { combo: r.name.es, partes: r.antes } : null), JSON.stringify({ combo: r.name.es, partes: r.despues })]);
      return { ok: true };
    });
  } catch (e) {
    // Lo que la base impide por su cuenta (0853) se dice con palabras; cualquier otro fallo sigue su camino.
    const m = /^combo_([a-z]+)$/.exec(String((e as { constraint?: string })?.constraint ?? ""))?.[1] as MalCombo | undefined;
    if (m && m in POR_QUE_NO) return no(POR_QUE_NO[m].es, POR_QUE_NO[m].en);
    throw e;
  }
}
export async function comboGuardar(negocio: string, itemId: string, huecos: HuecoIn[]): Promise<Res> {
  return hacer(negocio, itemId, "guardar", (c, b, item) => guardarCombo(c, b, item, huecos));
}
export async function comboQuitar(negocio: string, itemId: string): Promise<Res> {
  return hacer(negocio, itemId, "quitar", (c, b, item) => quitarCombo(c, b, item));
}
