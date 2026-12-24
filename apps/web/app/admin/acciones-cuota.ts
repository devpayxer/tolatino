"use server";
/* 23 dic (Br-1) · Catálogo › Cuota de una casa: poner la tasa de referencia y los costos de un estado. Solo un Admin, con la fuente a la vista y auditoría en la misma
   transacción. No se corrige una fila: se pone otra, y la nueva manda desde su fecha. */
import { revalidatePath } from "next/cache";
import { auditar, staff } from "@/lib/admin";
import { HOY_ADMIN } from "@/lib/admin-cuota";
import { tx } from "@/lib/db";
import { enteroDe, leerPorcentaje } from "@/lib/dinero-comun";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { ESTADOS } from "@/lib/estados";
import { idioma } from "@/lib/idioma";
import { diaReal } from "@/lib/licencias-comun";
import type { ResAdm } from "./acciones-colas";

const no = (mensaje: string): ResAdm => ({ ok: false, mensaje });
const limpio = (m: unknown, max: number) => (typeof m === "string" ? m.replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "");
/* «7.15» o «7.15 %» → 715 puntos base, con el lector de toda la app; vacío o raro → NaN (nunca 0 por accidente). */
const bp = (x: unknown) => { const l = typeof x === "string" ? leerPorcentaje(x.replace(/\s*%$/, "")) : null; return l?.ok ? Math.round(l.v * 100) : NaN; };
export type CuotaIn = { que: "tasa"; loan: string; tasa: string; anos: string; mi: string; desde: string; fuente: string; url: string } | { que: "costos"; st: string; tax: string; ins: string; desde: string; fuente: string; url: string };

export async function cuotaPoner(x: CuotaIn, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s || s.role !== "admin") return no(E2("Solo un Admin cambia la referencia de la cuota.", "Only an Admin changes the payment reference."));
  const m = limpio(motivo, 300), fuente = limpio(x?.fuente, 120), url = limpio(x?.url, 300), desde = limpio(x?.desde, 10);
  if (m.length < 3) return no(E2("Escribe el motivo.", "Write the reason."));
  if (fuente.length < 3) return no(E2("Escribe de dónde sale el número.", "Write where the number comes from."));
  if (url && !/^https:\/\/[^\s"'<>]+\.[^\s"'<>]+$/.test(url)) return no(E2("El enlace empieza con https://.", "The link starts with https://."));
  if (!diaReal(desde)) return no(E2("La fecha va así: 2026-12-17.", "The date goes like this: 2026-12-17."));
  const r = await tx(async (c): Promise<string | null> => {
    const f = (await c.query<{ futura: boolean; vieja: boolean }>(`select $1::date > ${HOY_ADMIN} as futura, $1::date < ${HOY_ADMIN} - $2::int as vieja`, [desde, x.que === "tasa" ? 30 : 365])).rows[0]!;
    if (f.futura) return E2("Esa fecha todavía no llega.", "That date has not come yet.");
    if (f.vieja) return x.que === "tasa" ? E2("Esa tasa ya pasó de 30 días: busca la de esta semana.", "That rate is over 30 days old: look up this week’s.") : E2("Ese dato ya pasó de un año.", "That figure is over a year old.");
    // D4 · Las cuotas guardadas se rehacen en el próximo barrido (lib/inmuebles.ts, rehacerCuotas); la ficha ya sale con la referencia nueva.
    const rehacer = (st: string | null) => c.query(`update inm_settings s set derived_on = null from cities ci where ci.id = s.city_id and s.derived_on is not null and ($1::text is null or ci.state = $1)`, [st]);
    if (x.que === "tasa") {
      const t = bp(x.tasa), mi = bp(x.mi), anos = enteroDe(x.anos);
      if (!["casa", "movil", "multi"].includes(x.loan)) return E2("Elige el tipo de préstamo.", "Pick the loan type.");
      if (!(t >= 50 && t <= 3000)) return E2("La tasa va de 0.5 a 30 %.", "The rate goes from 0.5 to 30%.");
      if (!(anos >= 5 && anos <= 40)) return E2("El plazo va de 5 a 40 años.", "The term goes from 5 to 40 years.");
      if (!(mi >= 0 && mi <= 500)) return E2("El seguro hipotecario va de 0 a 5 % al año.", "Mortgage insurance goes from 0 to 5% a year.");
      // Vale 30 días desde su fecha: la tasa se mira cada semana; si nadie la renueva, la cuota deja de salir.
      await c.query(`insert into mortgage_references (loan, rate_bp, months, mi_bp, as_of, expires_on, source, source_url, created_by) values ($1, $2, $3, $4, $5::date, $5::date + 30, $6, $7, $8)`, [x.loan, t, anos * 12, mi, desde, fuente, url || null, s.id]);
      await auditar(c, { actor: s.id, action: "catalogo.cuota.tasa", targetKind: "home_payment", targetId: `loan:${x.loan}`, before: { tasa: "—" }, after: { tasa: `${t / 100} %`, plazo: `${anos} años`, seguro_hipotecario: `${mi / 100} %`, desde, fuente }, reason: m });
      await rehacer(null);
      return null;
    }
    const tax = bp(x.tax), ins = bp(x.ins);
    if (x.que !== "costos" || typeof x.st !== "string" || !Object.hasOwn(ESTADOS, x.st)) return E2("Ese estado no existe. Escribe sus dos letras.", "That state does not exist. Type its two letters.");
    if (!(tax >= 0 && tax <= 600)) return E2("El impuesto a la propiedad va de 0 a 6 % al año.", "Property tax goes from 0 to 6% a year.");
    if (!(ins >= 0 && ins <= 600)) return E2("El seguro de la casa va de 0 a 6 % al año.", "Home insurance goes from 0 to 6% a year.");
    await c.query(`insert into home_cost_references (scope, tax_bp, insurance_bp, as_of, expires_on, source, source_url, created_by) values ($1, $2, $3, $4::date, $4::date + 540, $5, $6, $7)`, [x.st, tax, ins, desde, fuente, url || null, s.id]);
    await auditar(c, { actor: s.id, action: "catalogo.cuota.costos", targetKind: "home_payment", targetId: `state:${x.st}`, before: { impuesto: "—" }, after: { impuesto: `${tax / 100} %`, seguro: `${ins / 100} %`, desde, fuente }, reason: m });
    await rehacer(x.st);
    return null;
  });
  if (r) return no(r);
  revalidatePath("/admin/catalogo");
  return { ok: true, mensaje: E2("Guardado. Manda desde ahora.", "Saved. It applies from now on.") };
}
