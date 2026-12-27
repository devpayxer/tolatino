import "server-only";
import type { PoolClient } from "pg";
import { db } from "./db";
import { malAttrs, type AttrsPlantilla } from "./attrs-plantilla";
import type { Attrs, Bi } from "./oficios";
import type { Modulo, ReglasCat } from "./catalogo-kinds";
import type { GrupoOpc } from "./opciones-svc";
import { vehiculoTexto as _vehiculoTexto } from "./catalogo-auto-comun";
import { PLANTILLA_MENSUAL, SUBS_A_LA_VISTA } from "./visible-publico";
/* Para el servidor (solicitudes y citas), que ya lee este archivo: el texto de un vehículo con el nombre de su marca. */
export const vehiculoTexto = _vehiculoTexto;

/* Catálogo por subcategoría (0484): el perfil de cada subcategoría (familia de flujo, botón principal, formas de cobrar, qué se le pregunta al
   cliente, datos propios del negocio y cómo se llama su equipo) y sus servicios sugeridos (service_templates, SIN precio: el precio lo pone el
   negocio). El flujo cuelga del servicio: item → plantilla → subcategoría → familia. Sin perfil, una subcategoría sigue como antes.
   Lecturas en una consulta cada una (sin N+1); la validación vive aquí y la base repite los mismos límites (checks de 0484 y 0519).
   CA-2b · Nada de aquí es de una categoría: las familias son filas de catalog_families (familiasDe), y lo que acepta cada categoría (formas de cobrar,
   claves de ask y de biz_fields, clases de plantilla) lo pasa quien valida, leído de lib/catalogo-kinds.ts y de categories. */
export const CTAS = ["reservar", "cotizar", "pedir", "llamar", "piezas"] as const;
export type Familia = string;
export type Cta = (typeof CTAS)[number];
export type Pide = "req" | "opt" | "no";
/* C-2b · pq: la forma de la cotización de Auto de esa subcategoría (0499): «traslado» (39: origen, destino, fecha, si enciende y rueda; modo «tr») o
   «flota» (30: cuántos, de qué clases y cada cuánto). Sin la llave, la cotización de siempre. */
export const ASK_PQ = ["flota", "traslado"] as const;
export type Ask = { veh?: Pide; vin?: Pide; fotos?: Pide; ubic?: Pide; sintomas?: boolean; seguro?: boolean; pq?: (typeof ASK_PQ)[number] };
export type Perfil = { sub: string; familia: Familia; cta: Cta; kinds: string[]; ask: Ask; biz: string[]; equipo: Bi | null; edad?: number; camino?: Camino | null /* solo Profesionales */ };
/* mod: 'svc' servicio (k = su forma de cobrar), 'menu' plato o 'shop' producto (k vacío; unit y sk = shop_kind como en items). */
export type Plantilla = {
  id: string; sub: string; key: string; sort: number; name: Bi; desc: Bi; k: string; dur: number | null; a: AttrsPlantilla; preguntas: Bi[]; coordina: boolean; on: boolean;
  mod: Modulo; unit: string | null; sk: string | null;
  /* H-2 (pieza 4) · Sus opciones (sin precio: el editor las ofrece, nunca se publican solas) y la sección donde va. */
  opts?: GrupoOpc[]; sec?: Bi | null;
};
/* Una familia de una categoría (catalog_families, 0519): clave, nombre {es, en}, orden y si está encendida. */
export type FamiliaCat = { key: string; name: Bi; sort: number; on: boolean };

import type { Camino } from "./pro-camino";
const SUB = /^NEG-[A-Z]+-\d{2,3}$/;
const subs = (ids: readonly string[]) => [...new Set(ids.filter((x) => typeof x === "string" && SUB.test(x)))];
type Q = Pick<PoolClient, "query">;

export async function perfilesDe(subIds: readonly string[], c: Q = db()): Promise<Map<string, Perfil>> {
  const ids = subs(subIds), out = new Map<string, Perfil>();
  if (!ids.length) return out;
  const r = await c.query<{ sub: string; familia: Familia; cta: Cta; kinds: string[]; ask: Ask; biz: string[]; equipo: Bi | null; edad: number; camino: Camino | null }>(
    `select subcategory_id as sub, family as familia, cta, kinds, ask, biz_fields as biz, staff_label as equipo, min_age as edad, path as camino
       from subcategory_profiles where subcategory_id = any($1::text[])`, [ids]);
  for (const p of r.rows) out.set(p.sub, p);
  return out;
}

/* CA-7a, porción H (H2) · Los perfiles que un negocio puede notar: solo con la experiencia de SU categoría encendida (categories.catalog_on). Cargada y apagada,
   vacío: el panel no enseña sugeridos ni especialidades, no se liga nada a un sugerido y todo sigue como antes. El Super Admin lee perfilesDe, que los trae todos:
   ahí la categoría apagada se ve entera. Guardián catalogoApagadoInvisible. */
export async function perfilesEncendidosDe(cat: string, subIds: readonly string[], c: Q = db()): Promise<Map<string, Perfil>> {
  if (!subs(subIds).length || (await c.query<{ on: boolean }>(`select catalog_on as on from categories where id = $1`, [cat])).rows[0]?.on !== true) return new Map();
  return perfilesDe(subIds, c);
}

/* C-0a (0570) · La subcategoría que revisa un abogado (subcategory_controls, con su categoría encendida) no la agrega nadie, ni sus sugeridos: el alta, el panel y el equipo
   leen esto. `id` es la columna con la subcategoría. Lo ya publicado lo decide la base (articulo_permitido). Guardián controlEnTodoLector. */
export const SIN_ABOGADO = (id: string) => `not exists (select 1 from subcategorias_controladas sk where sk.subcategory_id = ${id} and sk.control = 'abogado')`;
/* De esas subcategorías, las que no revisa un abogado. */
export async function sinAbogado(subIds: readonly string[], c: Q = db()): Promise<string[]> {
  const ids = subs(subIds);
  if (!ids.length) return [];
  return (await c.query<{ id: string }>(`select u.id from unnest($1::text[]) u(id) where ${SIN_ABOGADO("u.id")}`, [ids])).rows.map((r) => r.id);
}

/* Las familias de una categoría en su orden, en una consulta (llave primaria category_id, key). soloEncendidas: las que un perfil puede usar. */
export async function familiasDe(cat: string, soloEncendidas = true, c: Q = db()): Promise<FamiliaCat[]> {
  if (!/^NEG-[A-Z]+$/.test(String(cat))) return [];
  const r = await c.query<{ key: string; name: Bi; sort: number; status: string }>(
    `select key, name, sort, status from catalog_families where category_id = $1 and ($2::boolean is false or status = 'on') order by sort, key`, [cat, soloEncendidas]);
  return r.rows.map(({ status, ...f }) => ({ ...f, name: { es: f.name.es, en: f.name.en || f.name.es }, on: status === "on" }));
}

/* soloEncendidas: lo que se le sugiere al negocio (sin los planes que no son de una vez al mes, H-1b). El Super Admin las ve todas. */
export async function plantillasDe(subIds: readonly string[], soloEncendidas = true, c: Q = db()): Promise<Plantilla[]> {
  const ids = subs(subIds);
  if (!ids.length) return [];
  const r = await c.query<{ id: string; sub: string; key: string; sort: number; name: Bi; desc: Bi; k: string; dur: number | null; a: AttrsPlantilla; preguntas: Bi[]; coordina: boolean; status: string; mod: Modulo; unit: string | null; sk: string | null; opts: GrupoOpc[]; sec: Bi | null }>(
    `select id::text, subcategory_id as sub, key, sort, name, descr as desc, coalesce(svc_kind, '') as k, duration_min as dur, attrs as a, questions as preguntas, coordina, status,
            module as mod, unit, shop_kind as sk, opts, section as sec
       from service_templates where subcategory_id = any($1::text[]) and ($2::boolean is false or (status = 'on' and ${PLANTILLA_MENSUAL("service_templates")}))
      order by subcategory_id, sort, service_templates.id`, [ids, soloEncendidas]);
  return r.rows.map(({ status, ...t }) => ({ ...t, on: status === "on" }));
}

/* ── Validación (a mano, como limpiarOficio): lo que entra del Super Admin. ── */
type Res<T> = { ok: true; v: T } | { ok: false; es: string; en: string };
/* El recorte es por caracteres completos (Array.from): un acento compuesto o un carácter de dos unidades no se parte a la mitad. */
const txt = (v: unknown, max: number) => (typeof v === "string" ? Array.from(v.replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, "").replace(/\s+/g, " ").trim()).slice(0, max).join("").trim() : "");
const bi = (v: unknown, min: number, max: number): Bi | null => {
  const o = (v ?? {}) as Partial<Bi>, es = txt(o.es, max + 1), en = txt(o.en, max + 1);
  return es.length >= min && es.length <= max && en.length <= max ? { es, en } : null;
};
const ASK3 = ["veh", "vin", "fotos", "ubic"] as const, ASKB = ["sintomas", "seguro"] as const;
const W = ["espera", "deja", "ambos", "dom", "call"];

/* r = lo que acepta la categoría de la subcategoría: sus familias ENCENDIDAS (familiasDe) y sus reglas (catalogo-kinds.ts reglasDe). Una clave de ask que
   la categoría no acepta solo pasa si dice «no se pide» (no / false) y entonces no se guarda: así el editor de siempre, que manda todas, sigue sirviendo. */
export function validarPerfil(r: ReglasCat & { familias: readonly string[] }, p: { camino?: unknown; familia?: unknown; cta?: unknown; kinds?: unknown; ask?: unknown; biz?: unknown; equipo?: unknown }): Res<Omit<Perfil, "sub">> {
  const familia = String(p?.familia ?? "") as Familia, cta = String(p?.cta ?? "") as Cta;
  if (!r.familias.includes(familia)) return { ok: false, es: "Elige una familia de esta categoría.", en: "Pick a family from this category." };
  if (!CTAS.includes(cta)) return { ok: false, es: "Elige el botón principal.", en: "Pick the main button." };
  const kinds = [...new Set((Array.isArray(p?.kinds) ? p.kinds : []).map(String))];
  if (kinds.length < r.kindsMin || kinds.some((k) => !r.kinds.includes(k))) return { ok: false, es: "Elige al menos una forma de cobrar válida.", en: "Pick at least one valid way to charge." };
  const s = (p?.ask && typeof p.ask === "object" && !Array.isArray(p.ask) ? p.ask : {}) as Record<string, unknown>, ask: Ask = {};
  for (const k of Object.keys(s)) if (![...ASK3, ...ASKB, "pq"].includes(k as never)) return { ok: false, es: "Hay un dato del cliente que no existe.", en: "There is a customer field that does not exist." };
  for (const k of Object.keys(s)) {
    if (r.ask.includes(k)) continue;
    const v = s[k];
    if (v === undefined || v === null || v === "" || v === "no" || v === false) { delete s[k]; continue; }
    return { ok: false, es: "Esta categoría no le pide ese dato al cliente.", en: "This category does not ask the customer for that." };
  }
  for (const k of ASK3) if (s[k] !== undefined) { if (!["req", "opt", "no"].includes(String(s[k]))) return { ok: false, es: "Di si cada dato es obligatorio, opcional o no se pide.", en: "Say whether each field is required, optional or not asked." }; ask[k] = String(s[k]) as Pide; }
  for (const k of ASKB) if (s[k] !== undefined) ask[k] = s[k] === true;
  if (s.pq !== undefined && s.pq !== null && s.pq !== "") { if (!(ASK_PQ as readonly unknown[]).includes(s.pq)) return { ok: false, es: "La forma de cotizar no existe.", en: "That quote form does not exist." }; ask.pq = s.pq as Ask["pq"]; }
  const biz = [...new Set((Array.isArray(p?.biz) ? p.biz : []).map(String))];
  if (biz.length > 20 || biz.some((x) => !/^[a-z0-9_]{2,40}$/.test(x) || !r.biz.includes(x))) return { ok: false, es: "Los datos del negocio no son válidos.", en: "The business fields are not valid." };
  let equipo: Bi | null = null;
  if (p?.equipo != null && p.equipo !== "") {
    equipo = bi(p.equipo, 2, 40);
    if (!equipo) return { ok: false, es: "El nombre del equipo va de 2 a 40 letras.", en: "The team name goes from 2 to 40 letters." };
    // La ficha en inglés muestra el rótulo en inglés: con el español, el inglés también es obligatorio (2 a 40).
    if (equipo.en.length < 2) return { ok: false, es: "Escribe también el nombre del equipo en inglés (2 a 40 letras).", en: "Also type the team name in English (2 to 40 letters)." };
  }
  // PR-2a D · El camino es de Profesionales; en otra categoría no existe.
  const camino = p?.camino == null || p.camino === "" ? r.caminos[0] ?? null : String(p.camino) as Camino;
  if (camino && !r.caminos.includes(camino)) return { ok: false, es: "Elige el camino de esta subcategoría.", en: "Pick this subcategory’s path." };
  return { ok: true, v: { familia, cta, kinds, ask, biz, equipo, camino } };
}

/* Auto C1 · Dónde se hace un servicio sugerido, coherente con su perfil (ask.ubic), igual que wPorPerfil en lib/oficios.ts para el negocio:
   «req» = va a donde está el carro (w = 'dom'; la grúa, w = 'call', también); «no» = nunca a domicilio; «opt» o sin perfil = cualquiera.
   La usa el Super Admin junto con validarPlantilla al agregar o editar una plantilla. */
export function wPlantilla(ubic: Pide | undefined, w: Attrs["w"] | undefined): { ok: true } | { ok: false; es: string; en: string } {
  if (ubic === "req" && w !== "dom" && w !== "call") return { ok: false, es: "Esta subcategoría siempre va a donde está el carro: elige «a domicilio».", en: "This subcategory always goes to where the car is: pick “at your location”." };
  if (ubic === "no" && w === "dom") return { ok: false, es: "Esta subcategoría no se hace a domicilio: elige otro lugar.", en: "This subcategory is not done at the customer's location: pick another place." };
  return { ok: true };
}

/* Los mismos valores que items.unit (0022) e items.shop_kind (0064), como los checks de service_templates (0519). */
export const UNIDADES = ["u", "lb", "hora", "dia", "semana", "mes", "persona"] as const;
export const SHOP_KINDS = ["peso", "unid", "plato", "talla", "plan", "serv"] as const;
/* r = lo que acepta esta plantilla: las formas de cobrar de SU perfil y las clases de plantilla de su categoría (catalogo-kinds.ts modulosDe). Un servicio
   ('svc') lleva su forma de cobrar; un plato ('menu') o un producto ('shop') no: lleva su unidad (y en la tienda, su clase), sin duración, sin lugar ni
   preguntas. Ninguna lleva precio. */
export function validarPlantilla(r: { kinds: readonly string[]; modulos: readonly Modulo[] }, p: { key?: unknown; name?: unknown; desc?: unknown; k?: unknown; dur?: unknown; a?: unknown; preguntas?: unknown; coordina?: unknown; mod?: unknown; unit?: unknown; sk?: unknown }): Res<Omit<Plantilla, "id" | "sub" | "sort" | "on">> {
  const key = String(p?.key ?? "");
  if (!/^[a-z0-9_]{2,40}$/.test(key)) return { ok: false, es: "La clave va en minúsculas, números y «_» (2 a 40).", en: "The key uses lowercase, digits and “_” (2 to 40)." };
  const name = bi(p?.name, 2, 60);
  if (!name) return { ok: false, es: "Escribe el nombre del servicio (2 a 60 letras).", en: "Type the service name (2 to 60 letters)." };
  const desc = bi(p?.desc, 0, 200) ?? { es: "", en: "" };
  const mod = String(p?.mod ?? "svc") as Modulo;
  if (!r.modulos.includes(mod)) return { ok: false, es: "Esta categoría no lleva esa clase de sugerido.", en: "This category does not take that kind of suggestion." };
  if (mod !== "svc") {
    const unit = String(p?.unit ?? "u"), sk = p?.sk == null || p.sk === "" ? null : String(p.sk);
    if (!(UNIDADES as readonly string[]).includes(unit)) return { ok: false, es: "Elige la unidad.", en: "Pick the unit." };
    if (sk !== null && (mod !== "shop" || !(SHOP_KINDS as readonly string[]).includes(sk))) return { ok: false, es: "Elige qué clase de producto es.", en: "Pick what kind of product it is." };
    if (sk !== null && (sk === "peso") !== (unit === "lb")) return { ok: false, es: "Lo que se vende por peso va por libra.", en: "What is sold by weight goes by the pound." };
    if ((p?.k != null && p.k !== "") || (p?.dur != null && p.dur !== "") || (p?.a && typeof p.a === "object" && Object.keys(p.a).length) || (Array.isArray(p?.preguntas) && p.preguntas.length) || p?.coordina === true)
      return { ok: false, es: "Un producto no lleva forma de cobrar, duración, lugar ni preguntas.", en: "A product has no way to charge, duration, place or questions." };
    return { ok: true, v: { key, name, desc, k: "", dur: null, a: {}, preguntas: [], coordina: false, mod, unit, sk } };
  }
  if (p?.unit != null && p.unit !== "" || p?.sk != null && p.sk !== "") return { ok: false, es: "Un servicio no lleva unidad de producto.", en: "A service has no product unit." };
  const k = String(p?.k ?? "");
  if (!r.kinds.includes(k)) return { ok: false, es: "Elige una forma de cobrar de esta subcategoría.", en: "Pick a way to charge from this subcategory." };
  let dur: number | null = null;
  if (p?.dur != null && p.dur !== "") { const n = Number(p.dur); if (!Number.isInteger(n) || n < 5 || n > 480) return { ok: false, es: "La duración va de 5 a 480 minutos.", en: "Duration goes from 5 to 480 minutes." }; dur = n; }
  const s = (p?.a && typeof p.a === "object" && !Array.isArray(p.a) ? p.a : {}) as Record<string, unknown>;
  const mA = malAttrs(k, s);
  if (mA && mA.que === null) return { ok: false, es: "Hay un dato del servicio que no existe.", en: "There is a service field that does not exist." };
  if (s.w !== undefined && !W.includes(String(s.w))) return { ok: false, es: "Elige dónde se hace.", en: "Pick where it is done." };
  if (s.pm !== undefined && (s.pm !== true || k !== "goma")) return { ok: false, es: "«Precio según la medida» va solo en un servicio por llanta.", en: "\"Price depends on size\" only goes on a per-tire service." };
  if (mA) return { ok: false, es: "Un dato del servicio no va con esa forma de cobrar.", en: "A service field does not go with that way to charge." };
  const a = s as AttrsPlantilla;
  const pr = Array.isArray(p?.preguntas) ? p.preguntas : [];
  if (pr.length > 3) return { ok: false, es: "Hasta 3 preguntas.", en: "Up to 3 questions." };
  const preguntas = pr.map((x) => bi(x, 2, 200));
  if (preguntas.some((x) => !x)) return { ok: false, es: "Cada pregunta va de 2 a 200 letras.", en: "Each question goes from 2 to 200 letters." };
  return { ok: true, v: { key, name, desc, k, dur, a, preguntas: preguntas as Bi[], coordina: p?.coordina === true, mod: "svc", unit: null, sk: null } };
}

/* ── B3 · La reserva por servicio (Booking y pre-estimado de Auto) ──
   Lo que el perfil de la subcategoría del servicio pide al cliente (ask) y las preguntas de su plantilla (hasta 3, ES/EN). Se lee por
   items.subcategory_id e items.template_id, nunca de lo que manda la pantalla. null = el servicio no tiene subcategoría o ella no tiene perfil:
   la reserva sigue exactamente como antes. La misma lectura la usan la página (para mostrar) y el servidor (para validar). */
/* S-1 · aviso: el aviso fijo de la plantilla (service_templates.notice), solo para leer; no se contesta ni se guarda. */
export type AskServicio = { ask: Ask; preguntas: Bi[]; aviso?: Bi };
/* Una respuesta guardada: la pregunta copiada de la plantilla al reservar (si la plantilla cambia después, la cita conserva lo que se preguntó). */
export type Respuesta = { q: Bi; a: string };
/* Si el perfil del servicio pide placa y VIN («req» u «opt»): solo entonces el servidor guarda su copia en la cita o la solicitud. */
export const pidePlacaVin = (A: AskServicio | null): boolean => A?.ask.vin === "req" || A?.ask.vin === "opt";
/* El tope de la base para las respuestas con sus preguntas (0487: octet_length(customer_answers::text) <= 8000). La base escribe el jsonb con un
   espacio tras cada «:» y «,»: se cuenta con margen para que el rechazo salga aquí, con su mensaje, y no de la base. */
export const RESPUESTAS_MAX_BYTES = 8000;
export async function askServicio(negocio: string, svc: string, c: Q = db()): Promise<AskServicio | null> {
  if (!/^\d{1,18}$/.test(String(svc))) return null;
  const r = (await c.query<{ ask: Ask | null; preguntas: unknown; aviso: Bi | null }>(
    `select sp.ask, coalesce(case when t.subcategory_id = i.subcategory_id then t.questions end, '[]'::jsonb) as preguntas, case when t.subcategory_id = i.subcategory_id then t.notice end as aviso
       from items i join businesses n on n.id = i.business_id join categories k on k.id = n.category_id and k.catalog_on -- H2: cargada y apagada, no pide nada nuevo
            join subcategory_profiles sp on sp.subcategory_id = i.subcategory_id left join service_templates t on t.id = i.template_id
      where i.id = $1::bigint and i.business_id = $2`, [svc, negocio])).rows[0];
  if (!r) return null;
  const preguntas = (Array.isArray(r.preguntas) ? r.preguntas : []).slice(0, 3)
    .filter((x): x is Bi => !!x && typeof x === "object" && typeof (x as Bi).es === "string")
    .map((x) => ({ es: x.es, en: typeof x.en === "string" && x.en ? x.en : x.es }));
  return { ask: r.ask ?? {}, preguntas, ...(r.aviso?.es ? { aviso: { es: r.aviso.es, en: r.aviso.en || r.aviso.es } } : {}) };
}
/* Las respuestas que manda el cliente, por posición (una por pregunta, vacía = sin responder): recortadas a 200, sin teléfonos (el mismo filtro
   que la nota) y con la pregunta de la plantilla copiada aquí. Las posiciones de más se ignoran. null = ninguna respuesta. */
const TEL_R = /(\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}/;
/* S-1 · La edad mínima de quien recibe el servicio (0600: subcategory_profiles.min_age; 0 = cualquiera): la mayor entre el servicio y sus extras. Con su
   subcategoría, la de ella; sin subcategoría (lo que el dueño escribió en el panel), la menor de las del negocio (un estudio que solo tatúa la pide en todo, una
   barbería que además tatúa no), salvo que su nombre diga que es un tatuaje o una perforación: entonces la mayor.
   S-2 · También la del sugerido del que salió (0535: service_templates.age_min; microblading, 18): manda la mayor. Categoría apagada: 0. */
export async function edadMinima(negocio: string, svcs: string[], c: Q = db()): Promise<number> {
  const ids = svcs.map(String).filter((x) => /^\d{1,18}$/.test(x));
  if (!ids.length) return 0;
  return (await c.query<{ n: number }>(
    `select coalesce(max(greatest(t.age_min, case when i.subcategory_id is not null then (select sp.min_age from subcategory_profiles sp where sp.subcategory_id = i.subcategory_id)
                              else (select case when i.name::text ~* '(tatua|tattoo|piercing|perforaci)' then max(sp.min_age) else min(sp.min_age) end
                                      from subcategory_profiles sp where sp.subcategory_id = any(n.subcategory_ids)) end)), 0)::int as n
       from items i join businesses n on n.id = i.business_id join categories k on k.id = n.category_id and k.catalog_on
            left join service_templates t on t.id = i.template_id
      where i.id = any($1::bigint[]) and i.business_id = $2`, [ids, negocio])).rows[0]?.n ?? 0;
}
/* S-1b · El ejemplo de la nota sale de la especialidad del servicio; sin subcategoría, de las del negocio (lib/nota-ejemplo.ts). No depende de catalog_on: solo es un texto. */
export async function subsDeNota(negocio: string, svc: string, c: Q = db()): Promise<string[]> {
  if (!/^\d{1,18}$/.test(String(svc))) return [];
  return (await c.query<{ subs: string[] | null }>(
    `select case when i.subcategory_id is not null then array[i.subcategory_id]::text[] else ${SUBS_A_LA_VISTA("n")}::text[] end as subs
       from items i join businesses n on n.id = i.business_id where i.id = $1::bigint and i.business_id = $2`, [svc, negocio])).rows[0]?.subs ?? [];
}
export function respuestasDe(raw: unknown, preguntas: readonly Bi[]): { ok: true; v: Respuesta[] | null } | { ok: false; msg: Bi } {
  const L = Array.isArray(raw) ? raw : [], out: Respuesta[] = [];
  for (const [i, q] of preguntas.slice(0, 3).entries()) {
    const a = txt(L[i], 200);
    if (!a) continue;
    if (TEL_R.test(a)) return { ok: false, msg: { es: "Por seguridad, sin teléfonos en tus respuestas.", en: "For safety, no phone numbers in your answers." } };
    out.push({ q: { es: q.es, en: q.en || q.es }, a });
  }
  if (out.length && new TextEncoder().encode(JSON.stringify(out)).length + 16 * out.length > RESPUESTAS_MAX_BYTES)
    return { ok: false, msg: { es: "Tus respuestas son muy largas. Acórtalas un poco.", en: "Your answers are too long. Shorten them a bit." } };
  return { ok: true, v: out.length ? out : null };
}
