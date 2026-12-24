"use server";
/* 24 dic (Va-1f) · Catálogo › Cargo del dealer: poner el tope del cargo o la tasa máxima de un estado. Solo un Admin, con la fuente a la vista y auditoría en la misma transacción. No se corrige
   una fila: se pone otra, y la nueva manda desde su fecha. Los cargos que pasan del tope nuevo bajan en esa misma transacción; los totales se rehacen después, por lotes. */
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
export type ReglaDealerIn = { st: string; topic: string; mode: string; num: string; alt: string; years: string; desde: string; fuente: string; url: string };

export async function reglaDealerPoner(x: ReglaDealerIn, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s || s.role !== "admin") return no(E2("Solo un Admin cambia las reglas del dealer.", "Only an Admin changes the dealer rules."));
  const m = limpio(motivo, 300), fuente = limpio(x?.fuente, 160), url = limpio(x?.url, 300), desde = limpio(x?.desde, 10), topic = String(x?.topic), mode = String(x?.mode);
  if (m.length < 3) return no(E2("Escribe el motivo.", "Write the reason."));
  if (typeof x.st !== "string" || !Object.hasOwn(ESTADOS, x.st)) return no(E2("Ese estado no existe. Escribe sus dos letras.", "That state does not exist. Type its two letters."));
  if (!["doc_fee", "max_rate", "car_tax"].includes(topic) || !["cap", "none"].includes(mode)) return no(E2("Elige qué dice la ley.", "Pick what the law says."));
  if (fuente.length < 3) return no(E2("Escribe de dónde sale la regla.", "Write where the rule comes from."));
  if (url && !/^https:\/\/[^\s"'<>]+\.[^\s"'<>]+$/.test(url)) return no(E2("El enlace empieza con https://.", "The link starts with https://."));
  if (!diaReal(desde)) return no(E2("La fecha va así: 2026-12-17.", "The date goes like this: 2026-12-17."));
  let num: number | null = null, alt: number | null = null, years: number | null = null;
  if (mode === "cap") {
    const lee = (t: string, decimales: number) => numeroDe(t, (z) => leerDecimal(z, { decimales }));
    const d = topic === "doc_fee" ? 0 : topic === "car_tax" ? 3 : 2;
    num = Math.round(lee(x.num, d) * (topic === "car_tax" ? 1000 : 100)); alt = topic === "car_tax" ? (x.alt === "1" ? 1 : x.alt === "0" ? 0 : NaN) : Math.round(lee(x.alt, d) * 100);
    if (topic === "car_tax" && !(num >= 1 && num <= 20000 && (alt === 0 || alt === 1))) return no(E2("El impuesto va hasta 20 %, y di si el carro a cambio lo baja.", "The tax goes up to 20%, and say if a trade-in lowers it."));
    if (topic === "doc_fee" && !(num >= 0 && num <= 200000 && alt >= 0 && alt <= 200000)) return no(E2("El tope va de $0 a $2,000, en dólares enteros.", "The cap goes from $0 to $2,000, in whole dollars."));
    if (topic === "max_rate") {
      years = lee(x.years, 0);
      if (!(num >= 100 && num <= 10000 && alt >= 100 && alt <= 10000)) return no(E2("La tasa va de 1 % a 100 %.", "The rate goes from 1% to 100%."));
      if (!(years >= 0 && years <= 30)) return no(E2("Los años van de 0 a 30.", "The years go from 0 to 30."));
    }
  }
  let bajados = 0;
  const r = await tx(async (c): Promise<string | null> => {
    const f = (await c.query<{ futura: boolean; vieja: boolean }>(`select $1::date > ${HOY_ADMIN} as futura, $1::date < ${HOY_ADMIN} - 365 as vieja`, [desde])).rows[0]!;
    if (f.futura) return E2("Esa fecha todavía no llega.", "That date has not come yet.");
    if (f.vieja) return E2("Pasó más de un año: confirma que la regla sigue igual y pon la fecha en que lo miraste.", "It’s been over a year: confirm the rule still stands and use the date you checked it.");
    await c.query(`select pg_advisory_xact_lock(hashtext('dealer_rules'))`); // dos Admins a la vez: uno detrás del otro
    const ya = (await c.query<{ mode: string; num: number | null; alt: number | null; years: number | null; d: string; luego: boolean }>(
      `select mode, num, alt, years, as_of::text as d, as_of > $3::date as luego from dealer_rules where scope = $1 and topic = $2 order by as_of desc, id desc limit 1`, [x.st, topic, desde])).rows[0];
    if (ya?.luego) return E2(`Ya hay una regla con fecha ${ya.d}, y seguiría mandando esa. Usa esa fecha o una más nueva.`, `There is already a rule dated ${ya.d}, and it would still win. Use that date or a newer one.`);
    await c.query(`insert into dealer_rules (scope, topic, mode, num, alt, years, as_of, expires_on, source, source_url, created_by) values ($1, $2, $3, $4, $5, $6, $7::date, $7::date + 400, $8, $9, $10)`,
      [x.st, topic, mode, num, alt, years, desde, fuente, url || null, s.id]);
    await auditar(c, { actor: s.id, action: "catalogo.dealer_regla.poner", targetKind: "dealer_rule", targetId: `${x.st}:${topic}`, before: ya ? { regla: ya.mode, numero: ya.num, otro: ya.alt, anios: ya.years, desde: ya.d } : { regla: "—" }, after: { regla: mode, ...(num != null ? { numero: num, otro: alt } : {}), ...(years != null ? { anios: years } : {}), desde, fuente }, reason: m });
    if (topic === "doc_fee") for (const b of await (await import("@/lib/autos")).bajarAlTope(c, x.st)) { bajados++;
      await auditar(c, { actor: s.id, action: "autos.cargo.bajado_al_tope", targetKind: "business", targetId: b.id, before: { cargo: `$${b.antes / 100}` }, after: { cargo: `$${b.ahora / 100}` }, reason: m }); }
    return null;
  });
  if (r) return no(r);
  await (await import("@/lib/autos")).recalcularTodosPorLotes();
  revalidatePath("/admin/catalogo");
  return { ok: true, mensaje: bajados ? E2(`Guardado. ${bajados} ${bajados === 1 ? "dealer bajó" : "dealers bajaron"} su cargo al tope.`, `Saved. ${bajados} ${bajados === 1 ? "dealer" : "dealers"} lowered to the cap.`) : E2("Guardado. Manda desde ahora.", "Saved. It applies from now on.") };
}
