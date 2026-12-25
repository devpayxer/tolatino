"use server";
/* Doctores · DO-2 (S9) · Catálogo › Seguros, por estado: agregar una aseguradora o un plan, ocultarlos o volver a mostrarlos, y abrir un estado con los seguros públicos. Quien
   tiene cat:editar, con motivo y auditoría en la misma transacción. Nada se borra: lo que un consultorio o una persona ya guardó se conserva y vuelve si se muestra otra vez.
   To'Latino solo dice qué seguros existen en el estado: quién los acepta lo dice cada consultorio. Pantalla: CatalogoSeguros.tsx. */
import { revalidatePath } from "next/cache";
import type { PoolClient } from "pg";
import { auditar, staff, type Staff } from "@/lib/admin";
import { tx } from "@/lib/db";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { ESTADOS, estadoNombre } from "@/lib/estados";
import { idioma } from "@/lib/idioma";
import { recalcularFiltrosSP, refrescarTarjetaSalud } from "@/lib/salud-pro";
import type { ResAdm } from "./acciones-colas";

type EF = (es: string, en: string) => string;
type Plan = { key: string; name: { es: string; en: string }; hidden?: boolean };
const no = (mensaje: string): ResAdm => ({ ok: false, mensaje });
const limpio = (m: unknown, max: number) => (typeof m === "string" ? m.replace(/[\u0000-\u001F\u007F<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "");
const stOk = (x: unknown): x is string => typeof x === "string" && Object.hasOwn(ESTADOS, x);
const claveOk = (x: unknown): x is string => typeof x === "string" && /^[a-z0-9_]{2,40}$/.test(x);
const claveDe = (n: string) => n.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 40);

async function hacer(st: unknown, motivo: unknown, fn: (c: PoolClient, s: Staff, E2: EF, m: string, st: string) => Promise<string | null>, ok: (E2: EF) => string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2: EF = (a, b) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s || !s.puede("cat", "editar")) return no(E2("Tu rol no edita el catálogo.", "Your role can’t edit the catalog."));
  if (!stOk(st)) return no(E2("Ese estado no existe.", "That state does not exist."));
  const m = limpio(motivo, 300);
  if (m.length < 3) return no(E2("Escribe el motivo.", "Write the reason."));
  const r = await tx((c) => fn(c, s, E2, m, st));
  if (r) return no(r);
  revalidatePath("/admin/catalogo");
  return { ok: true, mensaje: ok(E2) };
}
// Los filtros «medicaid», «seguro»… de los consultorios de ese estado que lo tenían marcado.
async function refrescarConsultorios(c: PoolClient, st: string, key: string): Promise<number> {
  const negs = (await c.query<{ id: string }>(`select h.business_id as id from health_settings h join businesses b on b.id = h.business_id join cities ci on ci.id = b.city_id where $1 = any(h.insurers) and ci.state = $2`, [key, st])).rows;
  for (const b of negs) { await recalcularFiltrosSP(c, b.id); await refrescarTarjetaSalud(c, b.id); }
  return negs.length;
}

/* Ocultar o volver a mostrar un seguro en un estado. */
export async function seguroVisible(st: string, key: string, mostrar: boolean, motivo: string): Promise<ResAdm> {
  return hacer(st, motivo, async (c, s, E2, m) => {
    if (!claveOk(key)) return E2("Ese seguro no existe.", "That insurance does not exist.");
    const x = (await c.query<{ es: string; hidden: boolean }>(`select name->>'es' as es, hidden from insurers where state = $1 and key = $2 for update`, [st, key])).rows[0];
    if (!x) return E2("Ese seguro no existe.", "That insurance does not exist.");
    if (x.hidden === !mostrar) return mostrar ? E2("Ya sale.", "It already shows.") : E2("Ya está oculto.", "It is already hidden.");
    await c.query(`update insurers set hidden = $3, updated_at = now() where state = $1 and key = $2`, [st, key, mostrar !== true]);
    const n = await refrescarConsultorios(c, st, key);
    await auditar(c, { actor: s.id, action: mostrar ? "catalogo.seguro.mostrar" : "catalogo.seguro.ocultar", targetKind: "insurer", targetId: `${st}:${key}`,
      before: { seguro: x.es, estado: estadoNombre(st).es, sale: mostrar ? "no" : "sí" }, after: { sale: mostrar ? "sí" : "no", consultorios: String(n) }, reason: m });
    return null;
  }, (E2) => (mostrar ? E2("Sale otra vez en Tu herramienta y en las fichas.", "It shows again in Your tool and on the listings.") : E2("Oculto: ya no sale en Tu herramienta ni en las fichas.", "Hidden: it no longer shows in Your tool or on the listings.")));
}

/* Una compañía privada nueva en un estado. Si ya existe con ese nombre en otro, usa la misma clave: así el seguro de una persona vale en los dos. */
export async function seguroAgregar(st: string, nombre: string, motivo: string): Promise<ResAdm> {
  return hacer(st, motivo, async (c, s, E2, m) => {
    const n = limpio(nombre, 60);
    if (n.length < 2) return E2("Escribe el nombre de la compañía.", "Write the company name.");
    if ((await c.query(`select 1 from insurers where state = $1 and (lower(name->>'es') = lower($2) or lower(name->>'en') = lower($2))`, [st, n])).rowCount) return E2("Esa compañía ya está en la lista de ese estado.", "That company is already on that state’s list.");
    const otra = (await c.query<{ key: string; name: object }>(`select key, name from insurers where state <> $1 and kind = 'priv' and lower(name->>'es') = lower($2) order by state limit 1`, [st, n])).rows[0];
    const key = otra?.key ?? claveDe(n);
    if (!claveOk(key) || ["medicaid", "medicare", "chip", "none"].includes(key)) return E2("Ese nombre no sirve para una compañía privada.", "That name does not work for a private company.");
    const r = await c.query(`insert into insurers (state, key, kind, name, sort) select $1, $2, 'priv', $3::jsonb, coalesce(max(sort), 0) + 1 from insurers where state = $1 on conflict do nothing`, [st, key, JSON.stringify(otra?.name ?? { es: n, en: n })]);
    if (!r.rowCount) return E2("Esa compañía ya está en la lista de ese estado.", "That company is already on that state’s list.");
    await auditar(c, { actor: s.id, action: "catalogo.seguro.agregar", targetKind: "insurer", targetId: `${st}:${key}`, before: { estado: estadoNombre(st).es, seguro: "—" }, after: { seguro: n }, reason: m });
    return null;
  }, (E2) => E2("Agregada. Los consultorios de ese estado ya la pueden marcar.", "Added. Clinics in that state can now check it."));
}

/* Abrir un estado: Medicaid, Medicare y CHIP. Los planes de Medicaid no se copian de otro estado, porque son distintos: se agregan aquí uno por uno. */
export async function segurosPublicos(st: string, motivo: string): Promise<ResAdm> {
  return hacer(st, motivo, async (c, s, E2, m) => {
    const PUB: [string, string, string, Plan[]][] = [["medicaid", "Medicaid", "Medicaid", []], ["chip", "CHIP (niños)", "CHIP (kids)", []],
      ["medicare", "Medicare", "Medicare", [{ key: "orig", name: { es: "Medicare original", en: "Original Medicare" } }, { key: "adv", name: { es: "Medicare Advantage", en: "Medicare Advantage" } }]]];
    let n = 0;
    for (const [i, [key, es, en, plans]] of PUB.entries())
      n += (await c.query(`insert into insurers (state, key, kind, name, plans, sort) values ($1, $2, 'pub', $3::jsonb, $4::jsonb, $5) on conflict do nothing`, [st, key, JSON.stringify({ es, en }), JSON.stringify(plans), i])).rowCount ?? 0;
    if (!n) return E2("Ese estado ya tiene los seguros públicos.", "That state already has the public insurance.");
    await auditar(c, { actor: s.id, action: "catalogo.seguro.abrir_estado", targetKind: "insurer", targetId: `${st}:publicos`, before: { estado: estadoNombre(st).es, publicos: "—" }, after: { publicos: "Medicaid · CHIP · Medicare" }, reason: m });
    return null;
  }, (E2) => E2("Listo. Agrega ahora los planes de Medicaid de ese estado.", "Done. Now add that state’s Medicaid plans."));
}

/* Un plan (p. ej. los de Medicaid): agregar, ocultar o volver a mostrar. */
export async function planAgregar(st: string, key: string, nombre: string, motivo: string): Promise<ResAdm> {
  return hacer(st, motivo, async (c, s, E2, m) => {
    const n = limpio(nombre, 60), k = claveDe(n).slice(0, 40);
    if (n.length < 2 || !claveOk(k)) return E2("Escribe el nombre del plan.", "Write the plan name.");
    const x = claveOk(key) ? (await c.query<{ es: string; plans: Plan[] }>(`select name->>'es' as es, plans from insurers where state = $1 and key = $2 and kind = 'pub' for update`, [st, key])).rows[0] : undefined;
    if (!x) return E2("Ese seguro no existe.", "That insurance does not exist.");
    if (x.plans.some((p) => p.key === k || p.name.es.toLowerCase() === n.toLowerCase())) return E2("Ese plan ya está en la lista.", "That plan is already on the list.");
    if (x.plans.length >= 40) return E2("Ya hay 40 planes. Oculta los que no existen.", "There are 40 plans already. Hide the ones that no longer exist.");
    await c.query(`update insurers set plans = $3::jsonb, updated_at = now() where state = $1 and key = $2`, [st, key, JSON.stringify([...x.plans, { key: k, name: { es: n, en: n } }])]);
    await auditar(c, { actor: s.id, action: "catalogo.seguro.plan_agregar", targetKind: "insurer", targetId: `${st}:${key}`, before: { seguro: x.es, estado: estadoNombre(st).es, plan: "—" }, after: { plan: n }, reason: m });
    return null;
  }, (E2) => E2("Plan agregado.", "Plan added."));
}
export async function planVisible(st: string, key: string, plan: string, mostrar: boolean, motivo: string): Promise<ResAdm> {
  return hacer(st, motivo, async (c, s, E2, m) => {
    const x = claveOk(key) ? (await c.query<{ es: string; plans: Plan[] }>(`select name->>'es' as es, plans from insurers where state = $1 and key = $2 for update`, [st, key])).rows[0] : undefined, p = x?.plans.find((z) => z.key === plan);
    if (!x || !p) return E2("Ese plan no existe.", "That plan does not exist.");
    if (!p.hidden === (mostrar === true)) return mostrar === true ? E2("Ya sale.", "It already shows.") : E2("Ya está oculto.", "It is already hidden.");
    const L = x.plans.map((z) => (z.key !== plan ? z : { key: z.key, name: z.name, ...(mostrar === true ? {} : { hidden: true }) }));
    await c.query(`update insurers set plans = $3::jsonb, updated_at = now() where state = $1 and key = $2`, [st, key, JSON.stringify(L)]);
    await auditar(c, { actor: s.id, action: mostrar === true ? "catalogo.seguro.plan_mostrar" : "catalogo.seguro.plan_ocultar", targetKind: "insurer", targetId: `${st}:${key}`, before: { seguro: x.es, estado: estadoNombre(st).es, plan: p.name.es, sale: mostrar === true ? "no" : "sí" }, after: { sale: mostrar === true ? "sí" : "no" }, reason: m });
    return null;
  }, (E2) => (mostrar === true ? E2("El plan sale otra vez.", "The plan shows again.") : E2("Plan oculto: nadie nuevo lo elige; quien ya lo tiene lo conserva.", "Plan hidden: no one new can pick it; whoever has it keeps it.")));
}
