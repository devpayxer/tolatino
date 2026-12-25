"use server";
/* 23 dic (Br-2) · Catálogo › Reglas de vivienda: poner lo que pide un estado o una ciudad. Solo un Admin, con la fuente a la vista y auditoría en la misma transacción. No se corrige una
   fila: se pone otra, y la nueva manda desde su fecha. */
import { revalidatePath } from "next/cache";
import { auditar, staff } from "@/lib/admin";
import { HOY_ADMIN } from "@/lib/admin-cuota";
import { tx } from "@/lib/db";
import { leerDecimal, numeroDe } from "@/lib/dinero-comun";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { ESTADOS } from "@/lib/estados";
import { idioma } from "@/lib/idioma";
import { diaReal } from "@/lib/licencias-comun";
import type { ResAdm } from "./acciones-colas";

const no = (mensaje: string): ResAdm => ({ ok: false, mensaje });
const limpio = (m: unknown, max: number) => (typeof m === "string" ? m.replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "");
const MODOS: Record<string, string[]> = { deposit: ["cap", "none"], app_fee: ["cap", "cost", "banned", "none"], voucher: ["must", "free"], eviction: ["court"], senior: ["from"] };
export type ReglaIn = { st: string; ciudad: string; topic: string; mode: string; num: string; es: string; en: string; desde: string; fuente: string; url: string };

export async function reglaViviendaPoner(x: ReglaIn, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s || s.role !== "admin") return no(E2("Solo un Admin cambia las reglas de vivienda.", "Only an Admin changes the housing rules."));
  const m = limpio(motivo, 300), fuente = limpio(x?.fuente, 160), url = limpio(x?.url, 300), desde = limpio(x?.desde, 10), ciudad = limpio(x?.ciudad, 60) || null;
  if (m.length < 3) return no(E2("Escribe el motivo.", "Write the reason."));
  if (typeof x.st !== "string" || !Object.hasOwn(ESTADOS, x.st)) return no(E2("Ese estado no existe. Escribe sus dos letras.", "That state does not exist. Type its two letters."));
  if (!Object.hasOwn(MODOS, String(x.topic)) || !MODOS[x.topic]!.includes(x.mode)) return no(E2("Elige qué dice la ley.", "Pick what the law says."));
  if (fuente.length < 3) return no(E2("Escribe de dónde sale la regla.", "Write where the rule comes from."));
  if (url && !/^https:\/\/[^\s"'<>]+\.[^\s"'<>]+$/.test(url)) return no(E2("El enlace empieza con https://.", "The link starts with https://."));
  if (!diaReal(desde)) return no(E2("La fecha va así: 2026-12-17.", "The date goes like this: 2026-12-17."));
  let num: number | null = null;
  const n = numeroDe(x.num, (t) => leerDecimal(t, { decimales: x.topic === "deposit" ? 1 : x.topic === "app_fee" ? 2 : 0 })); // el tope del depósito se guarda en décimas de mes
  if (x.topic === "deposit" && x.mode === "cap") { num = Math.round(n * 10); if (!(num >= 5 && num <= 60)) return no(E2("El tope va de medio mes a 6 meses de renta.", "The cap goes from half a month to 6 months of rent.")); }
  if (x.topic === "app_fee" && x.mode === "cap") { num = Math.round(n * 100); if (!(num >= 100 && num <= 50000)) return no(E2("El tope va de $1 a $500.", "The cap goes from $1 to $500.")); }
  if (x.topic === "senior") { num = n; if (num !== 62 && num !== 55) return no(E2("La edad es 62 o 55.", "The age is 62 or 55.")); }
  const note = x.topic === "eviction" ? { es: limpio(x.es, 300), en: limpio(x.en, 300) } : null;
  if (note && (note.es.length < 10 || note.en.length < 10)) return no(E2("Escribe la regla en español y en inglés.", "Write the rule in Spanish and in English."));
  const r = await tx(async (c): Promise<string | null> => {
    const f = (await c.query<{ futura: boolean; vieja: boolean }>(`select $1::date > ${HOY_ADMIN} as futura, $1::date < ${HOY_ADMIN} - 365 as vieja`, [desde])).rows[0]!;
    if (f.futura) return E2("Esa fecha todavía no llega.", "That date has not come yet.");
    if (f.vieja) return E2("Pasó más de un año: confirma que la regla sigue igual y pon la fecha en que lo miraste.", "It’s been over a year: confirm the rule still stands and use the date you checked it.");
    if (ciudad && !(await c.query(`select 1 from cities where id = $1 and state = $2`, [ciudad, x.st])).rowCount) return E2("Esa ciudad no es de ese estado.", "That city is not in that state.");
    await c.query(`insert into housing_rules (scope, city_id, topic, mode, num, note, as_of, expires_on, source, source_url, created_by) values ($1, $2, $3, $4, $5, $6::jsonb, $7::date, $7::date + 400, $8, $9, $10)`,
      [x.st, ciudad, x.topic, x.mode, num, note ? JSON.stringify(note) : null, desde, fuente, url || null, s.id]);
    await auditar(c, { actor: s.id, action: "catalogo.vivienda_regla.poner", targetKind: "housing_rule", targetId: `${x.st}:${ciudad ?? "estado"}:${x.topic}`, before: { regla: "—" }, after: { regla: x.mode, ...(num != null ? { numero: num } : {}), ...(note ? { texto: note.es } : {}), desde, fuente }, reason: m });
    return null;
  });
  if (r) return no(r);
  revalidatePath("/admin/catalogo");
  return { ok: true, mensaje: E2("Guardado. Manda desde ahora.", "Saved. It applies from now on.") };
}
