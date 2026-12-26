import { usd } from "./dinero-comun";
import { GOV_APARTE_SQL } from "./pro-camino";
import { gruposPro, type GrupoPro } from "./pro-opciones";
import "server-only";
import type { PoolClient } from "pg";
import { db } from "./db";
import { valores } from "./config";
import { centavosDe } from "./dinero-comun";
import { TIPO_SQL } from "./tipo-negocio";
import { LANGS_SALUD, dichoPro, PRO_DEF, PRO_LEGAL, proKind, type Aseguradora, type Bi, type HerrPro, type HerrSalud, type HerrSP, type DichoPro } from "./salud-pro-comun";

/* Tu herramienta de Doctores (health_settings) y de Profesionales (pro_settings) · 4h-2 (fase4-salud-pro.md §6).
   Si el negocio todavía no la guardó, se lee de su página (category_attrs: ins, cash, wait) y de sus filtros. Los
   filtros de la categoría salen de aquí y de los servicios (recalcularFiltrosSP), nunca se editan a mano. */
/* El estado del negocio, el de su dirección (0782): de ahí salen sus aseguradoras. */
export const estadoDelNegocio = async (negocio: string, c?: PoolClient): Promise<string> =>
  (await (c ?? db()).query<{ st: string }>(`select estado_negocio($1) as st`, [negocio])).rows[0]?.st ?? "";

export async function catalogoSeguros(negocio: string, c?: PoolClient): Promise<Aseguradora[]> {
  return (await (c ?? db()).query<Aseguradora>(`select key, kind, name from insurers where not hidden and state = estado_negocio($1) order by sort, key`, [negocio])).rows;
}

/* Un precio de consulta sin seguro que se puede guardar ($20 a $400, de 5 en 5); cualquier otra cosa es «no lo dijo». */
export const cashValido = (cents: number): number | null => (Number.isInteger(cents) && cents >= 2000 && cents <= 40000 && cents % 500 === 0 ? cents : null);

/* DO-1 (D3, S2) · Lo que el consultorio dijo al publicar (seguros, precio sin seguro, video) nace en su herramienta, dentro de la misma transacción del alta. */
export async function nacerSalud(c: PoolClient, negocio: string, actor: string, tool: { ins?: unknown; cash?: unknown; langs?: unknown; tele?: unknown } | null) {
  const cat = await catalogoSeguros(negocio, c), ins = Array.isArray(tool?.ins) ? cat.map((x) => x.key).filter((k) => (tool!.ins as unknown[]).includes(k)) : [];
  // DO-2 · Los idiomas, los que marcó: sin marcar ninguno no se dice «habla español» ni sale en ese filtro.
  const langs = Array.isArray(tool?.langs) ? LANGS_SALUD.map((x) => x[0]).filter((l) => (tool!.langs as unknown[]).includes(l)) : [];
  await c.query(`insert into health_settings (business_id, insurers, uninsured, cash_cents, tele, updated_by, langs) values ($1, $2, true, $3, $4, $5, $6) on conflict (business_id) do nothing`,
    [negocio, ins, cashValido(centavosDe(tool?.cash)), tool?.tele === true, actor, langs]);
  await recalcularFiltrosSP(c, negocio);
}

export async function herramientaSP(negocio: string, rubro: "salud" | "pro", c?: PoolClient): Promise<HerrSP | null> {
  const q = c ?? db();
  const b = (await q.query<{ subs: string[]; tipo: string | null; fv: string[]; attrs: Record<string, unknown> }>(`select b.subcategory_ids as subs, ${TIPO_SQL()} as tipo, b.filter_values as fv, b.category_attrs as attrs from businesses b where b.id = $1`, [negocio])).rows[0];
  if (!b) return null;
  const svc = (await q.query<{ k: string; c: number; a: Record<string, unknown> }>(
    `select svc_kind as k, price_cents as c, coalesce(svc_attrs, '{}'::jsonb) as a from items where business_id = $1 and module = 'svc' and removed_at is null and sell and status = 'live'`, [negocio])).rows;
  const fv = new Set(b.fv ?? []);
  if (rubro === "salud") {
    const cat = await catalogoSeguros(negocio, c), st = await estadoDelNegocio(negocio, c), F = await valores("sp_nollego_veces", "sp_nollego_meses"), faltas = { veces: F.sp_nollego_veces, meses: F.sp_nollego_meses };
    const h = (await q.query<{ ins: string[]; sin: boolean; cash: number | null; langs: string[]; tele: boolean; nuevos: boolean; wait: number | null; escala: boolean; sinid: boolean; interp: boolean; llamar: boolean; fila: boolean }>(
      `select insurers as ins, uninsured as sin, cash_cents as cash, langs, tele, new_patients as nuevos, walk_wait_min as wait, sliding as escala, no_id as sinid, interp, call_after_noshow as llamar, walk_queue as fila from health_settings where business_id = $1`, [negocio])).rows[0];
    const walk = svc.some((s) => s.k === "walk");
    if (h) return { rubro, st, ...h, ins: h.ins.filter((k) => cat.some((x) => x.key === k)), wait: h.wait ?? 20, walk, faltas, cat } satisfies HerrSalud;
    const ins0 = Array.isArray(b.attrs?.ins) ? (b.attrs.ins as string[]).filter((k) => cat.some((x) => x.key === k)) : [];
    // DO-1 · El precio sin seguro es el que puso el consultorio; sin él, null: la app no pone uno de fábrica. Guardián saludPrecioDeclarado.
    return { rubro, st, ins: ins0, sin: fv.has("sinseguro") || !ins0.length, cash: cashValido(Number(b.attrs?.cash) * 100), langs: fv.has("esp") ? ["es"] : [], tele: fv.has("tele"),
      nuevos: true, walk, wait: Math.max(0, Math.min(180, Number(b.attrs?.wait ?? 20) || 20)), escala: fv.has("escala"), sinid: fv.has("sinid"), interp: fv.has("interp"), llamar: false, fila: false, faltas, cat };
  }
  const kind = proKind(b.tipo), legal = PRO_LEGAL.includes(kind), D = PRO_DEF[kind] ?? { days: 2, warr: 0, est: true };
  const p = (await q.query<{ days: number; warr: number; est: boolean; cos: number | null; cmp: boolean; plan: boolean; urgente: boolean; dijo: DichoPro[] }>(
    `select days, warranty_days as warr, estimate_first as est, insurers_n as cos, compares as cmp, payment_plan as plan, urgent as urgente, said as dijo from pro_settings where business_id = $1`, [negocio])).rows[0];
  const gov = legal ? (await q.query<{ id: string; name: Bi; cents: number; gov: number; gx: boolean; opts: GrupoPro[] }>(
    `select id::text, name, coalesce(svc_opts, '[]'::jsonb) as opts, price_cents as cents, coalesce((svc_attrs->>'gov')::int, 0) as gov, ${GOV_APARTE_SQL("items")} as gx from items
      where business_id = $1 and module = 'svc' and removed_at is null and svc_kind = 'fijo' and not is_free and (coalesce((svc_attrs->>'gov')::int, 0) > 0 or price_cents > 10000 or ${GOV_APARTE_SQL("items")}) order by sort, items.id`, [negocio])).rows.map(({ opts, ...x }) => ({ ...x, opc: gruposPro({ k: "fijo", cents: x.cents, dur: 0, gov: 0, opts }).some((g) => g.o.some((o) => o.p !== 0)) })) : [];
  // PR-2a · Lo que no dijo parte del valor de su oficio, no del que la fila trae por defecto (al guardar un campo, la fila nace con los demás en 0).
  const S = new Set<string>(p?.dijo ?? []);
  return {
    rubro, kind, legal, gov,
    days: p && S.has("days") ? p.days : D.days, warr: p && S.has("warr") ? p.warr : D.warr, est: p && S.has("est") ? p.est : D.est, cos: (S.has("cos") ? p?.cos : null) ?? 6, cmp: p?.cmp ?? false,
    plan: p?.plan ?? false, urgente: p?.urgente ?? false, dijo: p?.dijo ?? [], // lo de fábrica es solo el punto de partida del panel
  } satisfies HerrPro;
}

/* Los filtros de Doctores y Profesionales que salen de los datos. Los que no salen de aquí (hoy, noche, finde, niños,
   esp de Pro, presencial, sábado, y10, lic…) se conservan tal cual. */
const DER_S = ["walk", "cita", "online", "seguro", "medicaid", "medicare", "chip", "sinseguro", "escala", "sinid", "esp", "tele", "interp", "medesp"];
// «lic» la pone y la quita la base al verificar o retirar una licencia (licencias_refrescar): aquí no se toca.
const DER_P = ["walk", "cita", "online", "gratis", "fijo", "hora", "plan", "remoto", "urgente"];
/* La línea de la tarjeta de Buscar: seguros y precio sin seguro, derivados de la herramienta (nadie la edita aparte). La escriben el panel al guardar y el equipo al ocultar o mostrar un seguro. */
export function feeSalud(h: { ins: string[]; sin: boolean; cash: number | null }) {
  const pubs = ["medicaid", "medicare", "chip"].filter((k) => h.ins.includes(k)), NM: Record<string, string> = { medicaid: "Medicaid", medicare: "Medicare", chip: "CHIP" };
  const lst = (L: string[], y: string) => (L.length > 1 ? `${L.slice(0, -1).join(", ")}${y}${L[L.length - 1]}` : L[0] ?? "");
  return { es: `${pubs.length ? lst(pubs.map((k) => NM[k]!), " y ") : h.ins.length ? "Seguros privados" : "Sin seguro"}${h.sin && h.cash ? ` · sin seguro ${usd(h.cash)}` : ""}`,
    en: `${pubs.length ? lst(pubs.map((k) => NM[k]!), " & ") : h.ins.length ? "Private insurance" : "Uninsured"}${h.sin && h.cash ? ` · uninsured ${usd(h.cash)}` : ""}` };
}
export async function refrescarTarjetaSalud(c: PoolClient, negocio: string) {
  const h = await herramientaSP(negocio, "salud", c);
  if (h?.rubro !== "salud") return;
  await c.query(`update businesses set category_attrs = jsonb_set(category_attrs, '{ins}', to_jsonb($2::text[]))
    || jsonb_build_object('tarjeta', coalesce(category_attrs->'tarjeta', '{}'::jsonb) || jsonb_build_object('fee', $3::jsonb)), updated_at = now() where id = $1`, [negocio, h.ins, JSON.stringify(feeSalud(h))]);
}

export async function recalcularFiltrosSP(c: PoolClient, negocio: string) {
  const b = (await c.query<{ cat: string; fv: string[]; mods: string[] }>(`select category_id as cat, filter_values as fv, modules_on as mods from businesses where id = $1`, [negocio])).rows[0];
  if (!b || (b.cat !== "NEG-SALUD" && b.cat !== "NEG-PRO")) return;
  const salud = b.cat === "NEG-SALUD", h = await herramientaSP(negocio, salud ? "salud" : "pro", c);
  if (!h) return;
  const S = (await c.query<{ k: string; c: number; a: Record<string, unknown> }>(
    `select svc_kind as k, price_cents as c, coalesce(svc_attrs, '{}'::jsonb) as a from items where business_id = $1 and module = 'svc' and removed_at is null and sell and status = 'live'`, [negocio])).rows;
  const on = (b.mods ?? []).includes("citas"), F = new Set<string>();
  if (S.some((s) => s.k === "walk")) F.add("walk");
  if (on && S.some((s) => s.k !== "walk")) { F.add("cita"); F.add("online"); }
  if (h.rubro === "salud") {
    if (h.ins.length) F.add("seguro");
    for (const k of ["medicaid", "medicare", "chip"]) if (h.ins.includes(k)) F.add(k);
    if (h.sin) F.add("sinseguro");
    if (h.escala || S.some((s) => s.a?.esc === true)) F.add("escala");
    if (h.sinid) F.add("sinid");
    if (h.langs.includes("es")) F.add("esp");
    if (h.tele || S.some((s) => s.k === "tele")) F.add("tele");
    if (h.interp) F.add("interp");
    // «El médico habla español»: alguien del equipo con licencia VERIFICADA que habla español (nunca lo dice el negocio).
    if ((await c.query(`select 1 from licenses l join business_members m on m.id = l.member_id where l.business_id = $1 and l.status = 'valid' and licencia_vale(l.id) and m.status = 'active' and 'es' = any(m.languages) limit 1`, [negocio])).rowCount) F.add("medesp");
  } else {
    if (S.some((s) => s.k === "cons" && !s.c)) F.add("gratis");
    if (S.some((s) => s.k === "fijo")) F.add("fijo");
    if (S.some((s) => s.k === "hora")) F.add("hora");
    if (S.some((s) => s.a?.rem === true)) F.add("remoto");
    const x = dichoPro(h);
    if (x.plan) F.add("plan");
    if (x.urgente) F.add("urgente");
  }
  const der = salud ? DER_S : DER_P, fv = [...(b.fv ?? []).filter((x) => !der.includes(x)), ...F];
  await c.query(`update businesses set filter_values = $2, updated_at = now() where id = $1`, [negocio, fv]);
}
