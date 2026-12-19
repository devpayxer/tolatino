import "server-only";
import type { PoolClient } from "pg";
import { db } from "./db";
import type { Attrs, Bi } from "./oficios";
import { ESP } from "./catalogo-sub-comun";

/* Catálogo por subcategoría (0484): el perfil de cada subcategoría (familia de flujo, botón principal, formas de cobrar, qué se le pregunta al
   cliente, datos propios del negocio y cómo se llama su equipo) y sus servicios sugeridos (service_templates, SIN precio: el precio lo pone el
   negocio). El flujo cuelga del servicio: item → plantilla → subcategoría → familia. Sin perfil, una subcategoría sigue como antes.
   Lecturas en una consulta cada una (sin N+1); la validación vive aquí y la base repite los mismos límites (checks de 0484). */
export const FAMILIAS = ["taller", "rapido", "domicilio", "cotiza", "cristales", "estetica", "llantas", "urgencia", "piezas", "flota"] as const;
export const CTAS = ["reservar", "cotizar", "pedir", "llamar", "piezas"] as const;
export type Familia = (typeof FAMILIAS)[number];
export type Cta = (typeof CTAS)[number];
export type Pide = "req" | "opt" | "no";
export type Ask = { veh?: Pide; vin?: Pide; fotos?: Pide; ubic?: Pide; sintomas?: boolean; seguro?: boolean };
export type Perfil = { sub: string; familia: Familia; cta: Cta; kinds: string[]; ask: Ask; biz: string[]; equipo: Bi | null };
export type Plantilla = {
  id: string; sub: string; key: string; sort: number; name: Bi; desc: Bi; k: string; dur: number | null; a: Attrs; preguntas: Bi[]; coordina: boolean; on: boolean;
};

const SUB = /^NEG-[A-Z]+-\d{2,3}$/;
const subs = (ids: readonly string[]) => [...new Set(ids.filter((x) => typeof x === "string" && SUB.test(x)))];
type Q = Pick<PoolClient, "query">;

export async function perfilesDe(subIds: readonly string[], c: Q = db()): Promise<Map<string, Perfil>> {
  const ids = subs(subIds), out = new Map<string, Perfil>();
  if (!ids.length) return out;
  const r = await c.query<{ sub: string; familia: Familia; cta: Cta; kinds: string[]; ask: Ask; biz: string[]; equipo: Bi | null }>(
    `select subcategory_id as sub, family as familia, cta, kinds, ask, biz_fields as biz, staff_label as equipo
       from subcategory_profiles where subcategory_id = any($1::text[])`, [ids]);
  for (const p of r.rows) out.set(p.sub, p);
  return out;
}

export async function plantillasDe(subIds: readonly string[], soloEncendidas = true, c: Q = db()): Promise<Plantilla[]> {
  const ids = subs(subIds);
  if (!ids.length) return [];
  const r = await c.query<{ id: string; sub: string; key: string; sort: number; name: Bi; desc: Bi; k: string; dur: number | null; a: Attrs; preguntas: Bi[]; coordina: boolean; status: string }>(
    `select id::text, subcategory_id as sub, key, sort, name, descr as desc, svc_kind as k, duration_min as dur, attrs as a, questions as preguntas, coordina, status
       from service_templates where subcategory_id = any($1::text[]) and ($2::boolean is false or status = 'on')
      order by subcategory_id, sort, service_templates.id`, [ids, soloEncendidas]);
  return r.rows.map(({ status, ...t }) => ({ ...t, on: status === "on" }));
}

/* ── Validación (a mano, como limpiarOficio): lo que entra del Super Admin. ── */
type Res<T> = { ok: true; v: T } | { ok: false; es: string; en: string };
const txt = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, "").replace(/\s+/g, " ").trim().slice(0, max) : "");
const bi = (v: unknown, min: number, max: number): Bi | null => {
  const o = (v ?? {}) as Partial<Bi>, es = txt(o.es, max + 1), en = txt(o.en, max + 1);
  return es.length >= min && es.length <= max && en.length <= max ? { es, en } : null;
};
const ASK3 = ["veh", "vin", "fotos", "ubic"] as const, ASKB = ["sintomas", "seguro"] as const;
const ATTRS: (keyof Attrs)[] = ["rng", "sz", "days", "w", "walk", "per", "cred", "alt", "free", "mh", "u", "min", "sur", "fr", "cls", "sym", "inc", "no", "x"];
const W = ["espera", "deja", "ambos", "dom", "call"];

export function validarPerfil(kindsRubro: readonly string[], p: { familia?: unknown; cta?: unknown; kinds?: unknown; ask?: unknown; biz?: unknown; equipo?: unknown }): Res<Omit<Perfil, "sub">> {
  const familia = String(p?.familia ?? "") as Familia, cta = String(p?.cta ?? "") as Cta;
  if (!FAMILIAS.includes(familia)) return { ok: false, es: "Elige la familia.", en: "Pick the family." };
  if (!CTAS.includes(cta)) return { ok: false, es: "Elige el botón principal.", en: "Pick the main button." };
  const kinds = [...new Set((Array.isArray(p?.kinds) ? p.kinds : []).map(String))];
  if (!kinds.length || kinds.some((k) => !kindsRubro.includes(k))) return { ok: false, es: "Elige al menos una forma de cobrar válida.", en: "Pick at least one valid way to charge." };
  const s = (p?.ask && typeof p.ask === "object" && !Array.isArray(p.ask) ? p.ask : {}) as Record<string, unknown>, ask: Ask = {};
  for (const k of Object.keys(s)) if (![...ASK3, ...ASKB].includes(k as never)) return { ok: false, es: "Hay un dato del cliente que no existe.", en: "There is a customer field that does not exist." };
  for (const k of ASK3) if (s[k] !== undefined) { if (!["req", "opt", "no"].includes(String(s[k]))) return { ok: false, es: "Di si cada dato es obligatorio, opcional o no se pide.", en: "Say whether each field is required, optional or not asked." }; ask[k] = String(s[k]) as Pide; }
  for (const k of ASKB) if (s[k] !== undefined) ask[k] = s[k] === true;
  const biz = [...new Set((Array.isArray(p?.biz) ? p.biz : []).map(String))];
  if (biz.length > 20 || biz.some((x) => !/^[a-z0-9_]{2,40}$/.test(x) || !Object.prototype.hasOwnProperty.call(ESP, x))) return { ok: false, es: "Los datos del negocio no son válidos.", en: "The business fields are not valid." };
  let equipo: Bi | null = null;
  if (p?.equipo != null && p.equipo !== "") { equipo = bi(p.equipo, 2, 40); if (!equipo) return { ok: false, es: "El nombre del equipo va de 2 a 40 letras.", en: "The team name goes from 2 to 40 letters." }; }
  return { ok: true, v: { familia, cta, kinds, ask, biz, equipo } };
}

export function validarPlantilla(kindsPerfil: readonly string[], p: { key?: unknown; name?: unknown; desc?: unknown; k?: unknown; dur?: unknown; a?: unknown; preguntas?: unknown; coordina?: unknown }): Res<Omit<Plantilla, "id" | "sub" | "sort" | "on">> {
  const key = String(p?.key ?? "");
  if (!/^[a-z0-9_]{2,40}$/.test(key)) return { ok: false, es: "La clave va en minúsculas, números y «_» (2 a 40).", en: "The key uses lowercase, digits and “_” (2 to 40)." };
  const name = bi(p?.name, 2, 60);
  if (!name) return { ok: false, es: "Escribe el nombre del servicio (2 a 60 letras).", en: "Type the service name (2 to 60 letters)." };
  const desc = bi(p?.desc, 0, 200) ?? { es: "", en: "" };
  const k = String(p?.k ?? "");
  if (!kindsPerfil.includes(k)) return { ok: false, es: "Elige una forma de cobrar de esta subcategoría.", en: "Pick a way to charge from this subcategory." };
  let dur: number | null = null;
  if (p?.dur != null && p.dur !== "") { const n = Number(p.dur); if (!Number.isInteger(n) || n < 5 || n > 480) return { ok: false, es: "La duración va de 5 a 480 minutos.", en: "Duration goes from 5 to 480 minutes." }; dur = n; }
  const s = (p?.a && typeof p.a === "object" && !Array.isArray(p.a) ? p.a : {}) as Record<string, unknown>;
  if (Object.keys(s).some((x) => !ATTRS.includes(x as keyof Attrs))) return { ok: false, es: "Hay un dato del servicio que no existe.", en: "There is a service field that does not exist." };
  if (s.w !== undefined && !W.includes(String(s.w))) return { ok: false, es: "Elige dónde se hace.", en: "Pick where it is done." };
  const a = s as Attrs;
  const pr = Array.isArray(p?.preguntas) ? p.preguntas : [];
  if (pr.length > 3) return { ok: false, es: "Hasta 3 preguntas.", en: "Up to 3 questions." };
  const preguntas = pr.map((x) => bi(x, 2, 200));
  if (preguntas.some((x) => !x)) return { ok: false, es: "Cada pregunta va de 2 a 200 letras.", en: "Each question goes from 2 to 200 letters." };
  return { ok: true, v: { key, name, desc, k, dur, a, preguntas: preguntas as Bi[], coordina: p?.coordina === true } };
}
