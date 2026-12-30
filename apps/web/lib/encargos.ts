import "server-only";
import { esNoEntrega, NO_ENTREGA_SQL } from "./encargo-no-entregado-comun";
import type { PoolClient } from "pg";
import { hayAcceso, ponerAcceso, qAcceso } from "./acceso-db";
import { esAlcoholSql } from "./alcohol-comun";
import { devDeLaLlave } from "./cobros";
import { dicho, saldar } from "./devolucion-sola";
import { deber, RESUELTA_SQL, tomarCobros, yaLaResolvio } from "./salida-tienda";
import { cfgSql } from "./config";
import { db, tx, type AlGuardar } from "./db";
import type { DevCancelar } from "./devolucion-cancelar";
import { diasEspeciales, rangosDia, type Semana } from "./dias-especiales";
import { type ClaseEncargo, deClase, FRANJA_MIN, horaTexto, horasDeEntrega, horasDeRecogida, leerCampos, masDias, type CampoEncargo, type CampoLimpio } from "./encargos-comun";
import { diaReal } from "./fecha-real";
import { uuidONulo } from "./llave-sql";
import { PLAZO_HORAS } from "./plazo-negocio";
import { esSuPersona } from "./su-persona";
import { CONTROL_OK } from "./visible-publico";
import { soloLectura } from "./vista-equipo";

/* P-2 (decisión DB; plan docs/diseno/plan/productos-p2.md, «Los cambios de la revisión») · El motor de los encargos con fecha. No depende de la
   categoría: recibe un negocio y sus líneas, y trabaja sobre la operación que cree quien llama. Con entrega (P-2b) solo si quien llama trae cómo entrega el
   negocio (EntregaPlan: hoy, Comida); Tiendas no la trae y sigue solo para recoger.
   El servidor decide todo:
   - las reglas del carrito: manda la anticipación más larga; el mínimo se cuenta en paquetes; mezclado con algo de hoy, todo va para la fecha;
   - las fechas: el reloj del negocio (cities.timezone), su horario y días especiales de ESE día, anticipación + plazo para contestar, tope de días y cupo.
     «Cerrar por hoy», la pausa y el último pedido son de hoy: aquí no se miran;
   - el cupo: candado por negocio y día (encargo_candado) y se cuentan los encargos vivos; la base lo repite al guardar (operation_encargos_antes);
   - cancelar: gratis y completo hasta cancel_until, con candado de la operación, la devolución anotada en la misma transacción y la llave ccx-<op>;
   - lo personalizado: solo quien encargó y ese negocio (RLS «encargo», 0543); nunca sale en un aviso, un evento ni la auditoría.
   Guardián encargoConFecha. */
type Q = Pick<PoolClient, "query">;
type Bi = { es: string; en: string };
type No = { ok: false; msg: Bi; item?: string; campo?: string; fecha?: true; modo?: true };
const no = (es: string, en: string, x: Partial<Omit<No, "ok" | "msg">> = {}): No => ({ ok: false, msg: { es, en }, ...x });
const ID = /^\d{1,18}$/, HM = /^([01]\d|2[0-3]):[03]0$/;
/* Quien eligió la primera hora y tardó en pagar (la verificación de su banco) no la pierde: al reservar hay media hora de gracia sobre el plazo para contestar. */
const GRACIA_MIN = 30;

/* q: cuántos paquetes (la docena es 1). campos: lo personalizado, por nombre de campo (el texto, o el id de la foto que subió con destino privado). */
export type LineaEncargo = { item: string; q: number; campos?: unknown };
type Av = { d: number[]; f: number; t: number };
type Articulo = { id: string; nombre: Bi; encargo: boolean; lead: number; pack: number; min: number; campos: CampoEncargo[]; av: Av | null; vuelve: string | null };
/* P-2b · Cómo entrega el negocio: los minutos de viaje y los de antes de cerrar en que sale el último delivery. */
export type ModoEncargo = "pickup" | "delivery";
export type EntregaPlan = { viaje: number; margen: number };
export type NegocioEncargo = { id: string; ciudad: string; tz: string; hoy: string; on: boolean; cupo: number | null; diasMax: number; responderH: number; efectivo: boolean };
export type Carrito = { ok: true; hay: false } | { ok: true; hay: true; lead: number; negocio: NegocioEncargo; articulos: Map<string, Articulo>; entrega: EntregaPlan | null } | No;

export async function negocioEncargo(c: Q, negocio: string): Promise<NegocioEncargo | null> {
  return (await c.query<NegocioEncargo>(
    `select b.id, b.city_id as ciudad, ci.timezone as tz, (now() at time zone ci.timezone)::date::text as hoy, flag_en_ciudad('productos.encargos', b.city_id) as on,
            s.cap_dia::int as cupo, least(coalesce(s.dias_max, 30), ${cfgSql("encargo_dias_max")})::int as "diasMax", ${cfgSql("encargo_responder_h")}::int as "responderH", coalesce(s.efectivo, false) as efectivo
       from businesses b join cities ci on ci.id = b.city_id left join encargo_settings s on s.business_id = b.id where b.id = $1 and b.status = 'active'`, [negocio])).rows[0] ?? null;
}

/* Las reglas del carrito. hay: false = nada es por encargo (el pedido de siempre). */
export async function reglasCarrito(c: Q, negocio: string, lineas: LineaEncargo[], entrega: EntregaPlan | null = null): Promise<Carrito> {
  const ids = [...new Set(lineas.map((l) => String(l?.item ?? "")))];
  if (!ids.length || ids.some((x) => !ID.test(x))) return no("Revisa tu pedido.", "Check your order.");
  const F = (await c.query<{ id: string; nombre: Bi; lead: number | null; pack: number | null; min: number | null; campos: CampoEncargo[] | null; alcohol: boolean; vende: boolean; canal: boolean; av: Av | null; vuelve: string | null }>(
    `select i.id::text, i.name as nombre, case when e.item_id is not null then greatest(e.lead_days, ${cfgSql("encargo_anticipacion_min")}) end::int as lead, e.pack::int as pack, e.min_packs::int as min, e.campos, ${esAlcoholSql("i")} as alcohol,
            (i.sell and ${CONTROL_OK("i")} and not i.in_store_only and i.status = 'live' and i.removed_at is null and coalesce(s.visible and s.removed_at is null, true)) as vende, $3::text = any(i.channels) as canal,
            case when i.avail = 'own' then i.av when i.avail = 'cat' and s.avail = 'own' then s.av end as av,
            case when not i.sold_out then null when i.sold_out_until = 'manual' or i.sold_out_at is null then 'nunca'
                 else ((i.sold_out_at at time zone ci.timezone)::date + case when i.sold_out_until = 'hoy' then 1
                        else coalesce(nullif((12 - extract(dow from i.sold_out_at at time zone ci.timezone)::int) % 7, 0), 7) end)::text end as vuelve
       from items i join businesses b on b.id = i.business_id join cities ci on ci.id = b.city_id
       left join item_encargo e on e.item_id = i.id and e.enabled left join item_sections s on s.id = i.section_id
      where i.business_id = $1 and i.id = any($2::bigint[])`, [negocio, ids, entrega ? "dlv" : "pick"])).rows;
  const de = new Map(F.map((x) => [x.id, x]));
  if (!F.some((x) => x.lead != null)) return { ok: true, hay: false };
  const n = await negocioEncargo(c, negocio);
  if (!n || !n.on) return no("Este negocio no toma encargos ahora.", "This business is not taking special orders right now.");
  const articulos = new Map<string, Articulo>(), cuantos = new Map<string, number>();
  for (const l of lineas) {
    const x = de.get(String(l.item));
    if (!x || !x.vende || (!x.canal && !entrega)) return no("Un producto de tu pedido ya no está. Revisa tu pedido.", "A product in your order is no longer available. Check your order.", { item: String(l.item) });
    const nom = { es: x.nombre.es, en: x.nombre.en || x.nombre.es };
    if (!x.canal) return no(`«${x.nombre.es}» es solo para recoger. Elige recoger o quítalo.`, `“${x.nombre.en || x.nombre.es}” is pickup only. Choose pickup or remove it.`, { item: x.id, modo: true });
    if (x.alcohol) return no(`«${nom.es}» no va en un encargo. Pídelo aparte.`, `“${nom.en}” cannot go in a special order. Order it separately.`, { item: x.id });
    if (x.vuelve === "nunca") return no(`«${nom.es}» está agotado. Quítalo de tu pedido.`, `“${nom.en}” is sold out. Remove it from your order.`, { item: x.id });
    if (!Number.isInteger(l.q) || l.q < 1 || l.q > 20) return no(`Revisa la cantidad de «${nom.es}».`, `Check the quantity of “${nom.en}”.`, { item: x.id });
    cuantos.set(x.id, (cuantos.get(x.id) ?? 0) + l.q);
    articulos.set(x.id, { id: x.id, nombre: nom, encargo: x.lead != null, lead: x.lead ?? 0, pack: x.pack ?? 1, min: x.min ?? 1, campos: x.campos ?? [], av: x.av, vuelve: x.vuelve });
  }
  // Dos pasteles con distinto mensaje son dos líneas del mismo producto: el mínimo mira la suma, en paquetes.
  for (const a of articulos.values()) if (cuantos.get(a.id)! < a.min) {
    const p = a.pack > 1;
    return no(`«${a.nombre.es}» se encarga desde ${a.min} ${p ? `paquetes de ${a.pack}` : "unidades"}.`, `“${a.nombre.en}” starts at ${a.min} ${p ? `packs of ${a.pack}` : "units"}.`, { item: a.id });
  }
  return { ok: true, hay: true, lead: Math.max(...[...articulos.values()].map((a) => a.lead)), negocio: n, articulos, entrega };
}

/* Un día que el negocio podría hacerlo. horas vacío con lleno = ya no tiene cupo. quedan: null = sin tope. */
export type DiaEncargo = { fecha: string; horas: string[]; quedan: number | null; lleno: boolean };
/* contesta: hasta cuándo contestaría el negocio si se envía ahora (pared, «AAAA-MM-DD HH:MM»), antes de mirar cuándo empieza la preparación. */
export type Fechas = { ok: true; lead: number; diasMax: number; contesta: string; dias: DiaEncargo[] } | No;
export async function fechasPosibles(c: Q, negocio: string, lineas: LineaEncargo[], entrega: EntregaPlan | null = null): Promise<Fechas> {
  const r = await reglasCarrito(c, negocio, lineas, entrega);
  if (!r.ok) return r;
  if (!r.hay) return no("Nada de tu pedido es por encargo.", "Nothing in your order is made to order.");
  const n = r.negocio, contesta = (await c.query<{ h: string }>(`select to_char(${PLAZO_HORAS("$1::text", "$2", "null::timestamptz")} at time zone $3, 'YYYY-MM-DD HH24:MI') as h`, [n.id, Math.min(24, n.responderH), n.tz])).rows[0]!.h;
  return { ok: true, lead: r.lead, diasMax: n.diasMax, contesta, dias: await dias(c, r, null, 0) };
}
/* 1431 · Los días y las horas de algo que se hace con anticipación y no está en el menú (un pastel a la medida): el mismo reloj, horario, días especiales, plazo para contestar y cupo del negocio.
   null = ese negocio no existe o no está activo. */
export async function diasConAnticipacion(c: Q, x: { negocio: string; lead: number; entrega?: EntregaPlan | null; solo?: string; gracia?: boolean; contestado?: boolean }): Promise<{ negocio: NegocioEncargo; dias: DiaEncargo[] } | null> {
  const n = await negocioEncargo(c, x.negocio);
  if (!n) return null;
  const negocio = { ...n, diasMax: Math.max(n.diasMax, x.lead + 30) }; // con un pastel que pide 25 días, 30 no dejan casi ninguno
  return { negocio, dias: await dias(c, { ok: true, hay: true, lead: x.lead, negocio, articulos: new Map(), entrega: x.entrega ?? null }, x.solo ?? null, x.contestado ? 200 * 60 : x.gracia ? GRACIA_MIN : 0) }; // contestado: el negocio ya respondió; su plazo (144 horas como mucho) no quita días
}
async function dias(c: Q, r: Extract<Carrito, { hay: true }>, solo: string | null, gracia: number): Promise<DiaEncargo[]> {
  const n = r.negocio, ent = r.entrega, H = (await c.query<Semana[number]>(`select weekday, open, ranges from business_hours where business_id = $1 and module = ''`, [n.id])).rows;
  const E = await diasEspeciales(c as Parameters<typeof diasEspeciales>[0], n.id, masDias(n.hoy, -1), n.diasMax + 2), D: string[] = [], M: number[] = [];
  for (let i = 0; i <= n.diasMax; i++) {
    const f = masDias(n.hoy, i);
    if (solo && f !== solo) continue;
    if ([...r.articulos.values()].some((a) => a.vuelve && a.vuelve > f)) continue;
    const dow = new Date(`${f}T12:00:00Z`).getUTCDay(), avs = [...r.articulos.values()].flatMap((a) => (a.av && Array.isArray(a.av.d) ? [a.av] : []));
    const hoyR = rangosDia(H, E, f), ayerR = rangosDia(H, E, masDias(f, -1));
    // Con entrega, el horario propio de un producto se mira cuando sale (la franja menos el viaje).
    for (const m of ent ? horasDeEntrega(hoyR, ayerR, ent.viaje, ent.margen) : horasDeRecogida(hoyR, ayerR)) if (avs.every((v) => v.d.includes(dow) && m - (ent?.viaje ?? 0) >= v.f && m < v.t)) { D.push(f); M.push(m); }
  }
  if (!D.length) return [];
  // El reloj lo pone la base, con la zona de la ciudad del negocio: la hora que ese día no existe (cambio de hora) no sale; la preparación empieza a la misma
  // hora de pared, `lead` días antes; y tiene que quedar entero el plazo para contestar (la misma cuenta con la que vence, con el local abierto).
  const V = (await c.query<{ d: string; m: number }>(
    `with z as materialized (select ${PLAZO_HORAS("$8::text", "$5", "null::timestamptz")} - make_interval(mins => $7::int) as desde)
     select x.d::text as d, x.m from z, unnest($1::date[], $2::int[]) x(d, m), lateral (select x.d + make_interval(mins => x.m) as loc) l
      where (l.loc at time zone $3) at time zone $3 = l.loc and (l.loc - make_interval(days => $4::int)) at time zone $3 >= z.desde
        and ($6::int = 0 or ((l.loc + make_interval(mins => $6::int)) at time zone $3) at time zone $3 = l.loc + make_interval(mins => $6::int))
      order by x.d, x.m`, [D, M, n.tz, r.lead, Math.min(24, n.responderH), ent ? FRANJA_MIN : 0, gracia, n.id])).rows;
  const por = new Map<string, string[]>();
  for (const v of V) (por.get(v.d) ?? por.set(v.d, []).get(v.d)!).push(horaTexto(v.m));
  const usados = n.cupo == null ? new Map<string, number>() : new Map((await c.query<{ d: string; n: number }>(
    `select x.d::text as d, encargos_del_dia($1, x.d) as n from unnest($2::date[]) x(d)`, [n.id, [...por.keys()]])).rows.map((x) => [x.d, x.n]));
  return [...por].map(([fecha, horas]) => {
    const quedan = n.cupo == null ? null : Math.max(0, n.cupo - (usados.get(fecha) ?? 0));
    return { fecha, horas: quedan === 0 ? [] : horas, quedan, lleno: quedan === 0 };
  });
}

/* Los momentos de un encargo, en ISO (los calcula la base): para cuándo es; desde cuándo se prepara (la misma hora de pared, `lead` días antes); hasta cuándo
   se cancela solo (lo mismo); y hasta cuándo contesta el negocio: encargo_responder_h con el local abierto (lib/plazo-negocio.ts › PLAZO_HORAS), o antes si la preparación empieza antes. listo (P-2b): cuándo tiene que estar hecho; con
   entrega, el viaje antes de que empiece la franja (el viaje no suma días de anticipación). */
export type Plazos = { para: string; listo: string; prepFrom: string; cancelUntil: string; respondBy: string };
export async function plazos(c: Q, x: { negocio: string; tz: string; fecha: string; hora: string; lead: number; responderH: number; viaje?: number }): Promise<Plazos> {
  const [h = 0, m = 0] = x.hora.split(":").map(Number);
  const r = (await c.query<{ para: Date; prep: Date; resp: Date }>(
    `select l.loc at time zone $2 as para, p.prep, ${PLAZO_HORAS("$6::text", "$5", "p.prep")} as resp
       from (select $1::date + make_interval(mins => $3::int) as loc) l, lateral (select (l.loc - make_interval(days => $4::int)) at time zone $2 as prep) p`,
    [x.fecha, x.tz, h * 60 + m, x.lead, Math.min(24, x.responderH), x.negocio])).rows[0]!;
  return { para: r.para.toISOString(), listo: new Date(r.para.getTime() - (x.viaje ?? 0) * 60_000).toISOString(), prepFrom: r.prep.toISOString(), cancelUntil: r.prep.toISOString(), respondBy: r.resp.toISOString() };
}

/* ── Reservar y guardar ──
   En la transacción que crea el pedido: reservarEncargo ANTES de retener la tarjeta (toma el candado del día y lo decide todo) y guardarEncargo después de
   insertar la operación y sus líneas. El candado dura hasta el commit: entre los dos nadie se lleva el lugar. */
export type PlanEncargo = Plazos & { negocio: string; modo: ModoEncargo; fecha: string; hora: string; lead: number; efectivo: boolean; campos: CampoLimpio[][]; clase?: ClaseEncargo /* F-1 (1390), F-2 (1400) */ };
export async function reservarEncargo(c: PoolClient, x: { negocio: string; userId: string; lineas: LineaEncargo[]; fecha: unknown; hora: unknown; modo?: ModoEncargo; entrega?: EntregaPlan | null }): Promise<{ ok: true; plan: PlanEncargo } | No> {
  const modo = x.modo ?? "pickup", ent = modo === "delivery" ? x.entrega ?? null : null;
  if (modo !== "pickup" && !ent) return no("Este encargo es solo para recoger. Elige recoger en el negocio.", "This special order is pickup only. Choose pickup at the business.", { modo: true });
  const r = await reglasCarrito(c, x.negocio, x.lineas, ent);
  if (!r.ok) return r;
  if (!r.hay) return no("Nada de tu pedido es por encargo.", "Nothing in your order is made to order.");
  if (typeof x.fecha !== "string" || !diaReal(x.fecha) || typeof x.hora !== "string" || !HM.test(x.hora)) return no("Elige el día y la hora.", "Pick the day and time.", { fecha: true });
  const campos: CampoLimpio[][] = [];
  for (const l of x.lineas) {
    const a = r.articulos.get(String(l.item))!, v = leerCampos(a.campos, l.campos);
    if (!v.ok) return no(v.msg.es, v.msg.en, { item: a.id, campo: v.campo });
    campos.push(v.campos);
  }
  // La foto: subida por quien encarga, privada, a la vista (pasó la revisión automática) y sin usar en otra cosa.
  const F = campos.flat().flatMap((k) => (k.foto ? [k.foto] : []));
  if (F.length) {
    const suyas = (await c.query(
      `select 1 from media where id = any($1::uuid[]) and uploaded_by = $2::uuid and owner_kind = 'user' and private and status = 'visible' and purged_at is null and url = '/api/medios/privada/' || id::text
          and not exists (select 1 from rentals r where r.damage_photo = media.id or r.said_photo = media.id)`, [F, x.userId])).rowCount ?? 0;
    if (suyas !== new Set(F).size || suyas !== F.length) return no("Sube la foto otra vez.", "Upload the photo again.");
  }
  await c.query(`select encargo_candado($1, $2::date)`, [x.negocio, x.fecha]);
  const d = (await dias(c, r, x.fecha, GRACIA_MIN))[0];
  if (d?.lleno) return no("Ese día ya no tiene cupo. Elige otro.", "That day is full. Pick another.", { fecha: true });
  if (!d || !d.horas.includes(x.hora)) return no("Ese día o esa hora ya no se puede. Elige otra.", "That day or time is no longer available. Pick another.", { fecha: true });
  const p = await plazos(c, { negocio: x.negocio, tz: r.negocio.tz, fecha: x.fecha, hora: x.hora, lead: r.lead, responderH: r.negocio.responderH, viaje: ent?.viaje ?? 0 });
  return { ok: true, plan: { ...p, negocio: x.negocio, modo, fecha: x.fecha, hora: x.hora, lead: r.lead, efectivo: r.negocio.efectivo, campos } };
}
/* lineas: los ids de operation_lines, en el mismo orden que las líneas que se reservaron. */
export async function guardarEncargo(c: PoolClient, x: { opId: string; userId: string; plan: PlanEncargo; lineas: string[] }): Promise<void> {
  if (!(await hayAcceso(c))) await ponerAcceso(c, { usuario: x.userId });
  if (x.lineas.length !== x.plan.campos.length) throw new Error("encargo: las líneas no son las que se reservaron");
  const o = await c.query(`insert into operation_encargos (operation_id, business_id, city_id, fecha, prep_from, cancel_until, modo, clase)
    select o.id, o.business_id, o.city_id, $3::date, $4::timestamptz, $5::timestamptz, $7, $8 from operations o where o.id = $1::bigint and o.user_id = $2::uuid and o.business_id = $6`,
    [x.opId, x.userId, x.plan.fecha, x.plan.prepFrom, x.plan.cancelUntil, x.plan.negocio, x.plan.modo, x.plan.clase ?? "encargo"]);
  if (!o.rowCount) throw new Error("encargo: la operación no es de quien encarga");
  for (const [i, linea] of x.lineas.entries()) for (const k of x.plan.campos[i]!) {
    if (k.foto) {
      const m = await c.query(`update media set owner_kind = 'line', owner_id = $1 where id = $2::uuid and uploaded_by = $3::uuid and owner_kind = 'user' and private and status = 'visible' and purged_at is null`, [linea, k.foto, x.userId]);
      if (!m.rowCount) throw new Error("encargo: la foto ya no se puede usar");
    }
    await c.query(`insert into operation_line_encargo (operation_id, line_id, campo, etiqueta, texto, media_id) values ($1::bigint, $2::bigint, $3, $4::jsonb, $5, $6::uuid)`,
      [x.opId, linea, k.k, JSON.stringify(k.etiqueta), k.texto, k.foto]);
  }
}
/* Lo que la base niega al guardar (0543), dicho a la persona; null = otro error (se lanza). */
export function errorEncargo(e: unknown): Bi | null {
  const h = (e as { hint?: string } | null)?.hint;
  return h === "encargo_lleno" ? { es: "Ese día ya no tiene cupo. Elige otro.", en: "That day is full. Pick another." }
    : h === "encargo_alcohol" ? { es: "El alcohol no va en un encargo.", en: "Alcohol cannot go in a special order." }
    : h === "encargo_foto" ? { es: "Sube la foto otra vez.", en: "Upload the photo again." }
    : h === "encargo_forma" ? { es: "Un encargo así no se puede guardar. Elige otra vez cómo lo recibes.", en: "This special order cannot be saved like this. Choose again how you get it." }
    : h === "encargo_entrega" ? { es: "La entrega de un encargo va con tarjeta, a tu dirección y en la mano. Revisa cómo lo recibes.", en: "Special order delivery is paid by card, to your address and handed to you. Check how you get it." } : null;
}

/* ── Lo personalizado ── Lo leen quien encargó y ese negocio, nadie más: la RLS lo cierra y el equipo mirando el panel (solo lectura) no recibe nada. El
   negocio deja de ver la foto 30 días después de terminar (encargo_foto_negocio, la misma regla de la ruta de la foto). */
export type Personalizado = { linea: string; campo: string; etiqueta: Bi; texto: string | null; foto: string | null; fotoVencida: boolean };
export async function leerPersonalizado(opId: string, quien: { usuario: string } | { negocio: string }): Promise<Personalizado[]> {
  const uid = "usuario" in quien ? uuidONulo(quien.usuario) : null;
  if (!ID.test(opId) || ("usuario" in quien && !uid)) return [];
  const neg = "negocio" in quien;
  if (neg && soloLectura()) return [];
  return (await qAcceso<Personalizado>(neg ? { negocio: quien.negocio } : { usuario: quien.usuario },
    `select x.line_id::text as linea, x.campo, x.etiqueta, x.texto, case when m.id is not null and v.ve then m.url end as foto, (m.id is not null and not v.ve) as "fotoVencida"
       from operation_line_encargo x join operations o on o.id = x.operation_id
       left join media m on m.id = x.media_id and m.purged_at is null and m.status = 'visible'
       cross join lateral (select not $3::boolean or encargo_foto_negocio(o.id) as ve) v
      where x.operation_id = $1::bigint and case when $3::boolean then o.business_id = $2 else o.user_id = $4::uuid end order by x.line_id, x.id`,
    [opId, neg ? quien.negocio : null, neg, uid])).rows;
}

/* Lo mismo, de varios encargos de UN negocio en una consulta (la agenda del panel): las mismas reglas que leerPersonalizado. */
export async function leerPersonalizadoVarios(ops: string[], negocio: string): Promise<Map<string, Personalizado[]>> {
  const L = ops.filter((x) => ID.test(x)), out = new Map<string, Personalizado[]>();
  if (!L.length || soloLectura()) return out;
  const R = (await qAcceso<Personalizado & { op: string }>({ negocio },
    `select x.operation_id::text as op, x.line_id::text as linea, x.campo, x.etiqueta, x.texto, case when m.id is not null and v.ve then m.url end as foto, (m.id is not null and not v.ve) as "fotoVencida"
       from operation_line_encargo x join operations o on o.id = x.operation_id
       left join media m on m.id = x.media_id and m.purged_at is null and m.status = 'visible'
       cross join lateral (select encargo_foto_negocio(o.id) as ve) v
      where x.operation_id = any($1::bigint[]) and o.business_id = $2 order by x.operation_id, x.line_id, x.id`, [L, negocio])).rows;
  for (const { op, ...x } of R) (out.get(op) ?? out.set(op, []).get(op)!).push(x);
  return out;
}

/* ── Cancelar ── */
export type Cancelable = { puede: boolean; aceptado: boolean; hasta: string };
const YA_LISTO = ["ready", "on_the_way", "delivered", "picked_up"];
/* ¿Lo puede cancelar solo quien encargó? null = no es un encargo suyo. */
export async function puedeCancelar(c: Q, opId: string, userId: string): Promise<Cancelable | null> {
  if (!ID.test(opId)) return null;
  const r = (await c.query<{ puede: boolean; aceptado: boolean; hasta: Date }>(
    `select (camion_cancela(o.id) and o.status in ('pending', 'confirmed') or o.status in ('pending', 'confirmed') and coalesce(o.stage, '') <> all($3::text[]) and (clock_timestamp() < e.cancel_until or e.mayoreo and o.status = 'pending') and not (e.mayoreo and coalesce(o.stage, '') = 'preparing')
             and (o.status <> 'pending' or o.respond_by is null or o.respond_by > clock_timestamp())) as puede, o.status = 'confirmed' as aceptado, e.cancel_until as hasta
       from operations o join operation_encargos e on e.operation_id = o.id where o.id = $1::bigint and o.user_id = $2::uuid`, [opId, userId, YA_LISTO])).rows[0];
  return r ? { puede: r.puede, aceptado: r.aceptado, hasta: r.hasta.toISOString() } : null;
}

const CANCELO = { es: "El cliente canceló su encargo a tiempo", en: "The client cancelled their special order in time" };
const YA_NO_VA = { es: "Un encargo que ya no va", en: "A special order that is off" };
/* El número de la operación: el de un pedido (1051) o con su letra delante (A-12). */
const NUMERO = /^(?:[A-Z]{1,3}-)?\d{1,12}$/;
const NO_ES: No = no("Ese encargo no existe.", "That special order does not exist.");
/* Lo cobrado de un encargo que todavía no vuelve (ni está en camino de volver). */
export async function porDevolver(c: Q, op: string): Promise<{ pid: string; falta: number } | undefined> {
  return (await c.query<{ pid: string; falta: number }>(
    `select p.id::text as pid, cobro_queda(p.id) as falta
       from payments p where p.operation_id = $1::bigint and p.kind = 'full' and p.status in ('captured', 'partially_refunded') order by p.id desc limit 1`, [op])).rows[0];
}
/* El cobro se toma antes que la operación, como todo lo que mueve dinero (cobros.ts): cancelar mientras se cobra espera su turno, no se bloquean entre sí. */
export const tomarCobro = (c: Q, numero: string) => c.query(`select 1 from payments p where p.operation_id = (select o.id from operations o where o.number = $1 and o.kind in ('order', 'hold', 'market_order')) and p.kind = 'full' order by p.id for update`, [numero]);
/* P-3 · Mayoreo: las cajas de un pedido que ya no va vuelven al inventario, en la transacción que lo cierra: lo que el mayorista dijo tener (o lo pedido) menos lo
   que faltó. Solo existencias fijas. Lo que no es mayoreo no tiene operation_line_mayoreo: no toca nada. */
export async function cajasVuelven(c: PoolClient, opId: string): Promise<void> {
  await c.query(`select 1 from items where id in (select l.item_id from operation_line_mayoreo m join operation_lines l on l.id = m.line_id where m.operation_id = $1::bigint) order by id for update`, [opId]);
  await c.query(`update items i set stock_left = least(9999, i.stock_left + z.q), updated_at = now()
    from (select l.item_id, sum(coalesce(m.q_propuesta, m.q_pedida) - m.q_falta)::int as q from operation_line_mayoreo m join operation_lines l on l.id = m.line_id where m.operation_id = $1::bigint group by l.item_id) z
   where i.id = z.item_id and i.stock_mode = 'qty' and z.q > 0`, [opId]);
}
/* Quien encargó lo cancela, esperando respuesta o ya aceptado, hasta cancel_until: todo vuelve. Un segundo toque (o el proceso que murió después de
   cancelar) solo termina lo que falte, con la misma llave. Quien llama avisa con lo que de verdad pasó (devolucion). */
export async function cancelarEncargo(userId: string, numero: string, motivo: string | null): Promise<{ ok: true; ya?: true; opId: string; aceptado: boolean; devolucion: DevCancelar } | No> {
  if (!NUMERO.test(numero)) return NO_ES;
  const r = await tx(async (c): Promise<{ ok: true; ya?: true; opId: string; aceptado: boolean } | No> => {
    await ponerAcceso(c, { sistema: "encargos" });
    await tomarCobro(c, numero);
    // El candado primero; el estado y el plazo se miran después, con la hora de verdad (clock_timestamp): quien esperó detrás de «aceptar» ve lo aceptado.
    const id = (await c.query<{ id: string }>(`select o.id::text from operations o where o.number = $1 and o.user_id = $2::uuid and exists (select 1 from operation_encargos e where e.operation_id = o.id) for update of o`, [numero, userId])).rows[0]?.id;
    if (!id) return NO_ES;
    const o = (await c.query<{ status: string; por: string | null; confirmado: boolean; detalle: string | null; motivo: string | null; clase: string }>(`select status, cancelled_by as por, confirmed_at is not null as confirmado, status_detail as detalle, cancel_reason as motivo, (select e.clase from operation_encargos e where e.operation_id = operations.id) as clase from operations where id = $1::bigint`, [id])).rows[0]!;
    // P-3 · «No» a menos cajas: solo mientras esa pregunta sigue abierta, mirado con la fila tomada (o el segundo toque del mismo «no»).
    if (motivo === "menos" && !(o.status === "pending" && o.detalle === "menos") && !(o.status === "cancelled" && o.por === "user" && o.motivo === "menos")) return no("Este pedido ya cambió. Actualiza la pantalla.", "This order already changed. Refresh the screen.");
    if (o.status === "cancelled" && o.por === "user") return { ok: true, ya: true, opId: id, aceptado: o.confirmado };
    if (o.status !== "pending" && o.status !== "confirmed") return { ok: false, msg: deClase({ es: "Este encargo ya no está activo.", en: "This special order is no longer active." }, o.clase) };
    const p = await puedeCancelar(c, id, userId);
    if (!p?.puede) return p?.aceptado ? no("La preparación ya empezó: para cancelarlo, habla con el negocio.", "Preparation has already started: to cancel, talk to the business.") : { ok: false, msg: deClase({ es: "Este encargo ya no se puede cancelar.", en: "This special order can no longer be cancelled." }, o.clase) };
    await c.query(`update operations set status = 'cancelled', cancelled_at = now(), cancelled_by = 'user', cancel_reason = $2, updated_at = now() where id = $1::bigint`, [id, motivo ? motivo.slice(0, 40) : null]);
    await c.query(`insert into operation_events (operation_id, kind, actor, actor_id) values ($1::bigint, 'cancelled', 'user', $2::uuid)`, [id, userId]);
    await cajasVuelven(c, id);
    // Todo vuelve, retenido o cobrado: la deuda queda escrita aquí mismo.
    const MOTIVO = deClase(CANCELO, o.clase);
    await deber(c, { opId: id, idem: `ccx-${id}`, motivo: MOTIVO, por: "policy", actorId: userId });
    return { ok: true, opId: id, aceptado: o.confirmado };
  });
  if (!r.ok) return r;
  return { ...r, devolucion: await devolverEncargo(r.opId, userId) };
}

/* El negocio (o el equipo de To'Latino, equipo) cancela uno que ya aceptó, hasta entregarlo: todo vuelve, con el mismo candado, la devolución anotada en la misma transacción y la MISMA llave
   (ccx-<op>): lo cancele quien lo cancele, un encargo se devuelve una vez. Lo usan las operaciones que no son un pedido de comida (ese tiene lib/pedido-cancelar.ts). */
export async function cancelarEncargoNegocio(x: { negocio: string; numero: string; actorId: string; motivo: string; alGuardar?: AlGuardar; equipo?: { m: string; t: string | null; nota: { es: string; en: string } } /* los de lib/mayoreo-equipo.ts */ }): Promise<{ ok: true; ya?: true; opId: string; devolucion: DevCancelar } | No> {
  if (!NUMERO.test(x.numero)) return NO_ES;
  const por = x.equipo ? "admin" : "business";
  const r = await tx(async (c): Promise<{ ok: true; ya?: true; opId: string } | No> => {
    await ponerAcceso(c, { sistema: "encargos" });
    await tomarCobro(c, x.numero);
    const id = (await c.query<{ id: string }>(`select o.id::text from operations o where o.number = $1 and o.business_id = $2 and exists (select 1 from operation_encargos e where e.operation_id = o.id) for update of o`, [x.numero, x.negocio])).rows[0]?.id;
    if (!id) return NO_ES;
    const o = (await c.query<{ uid: string | null; status: string; por: string | null; motivo: string | null }>(`select status, cancelled_by as por, cancel_reason as motivo, user_id::text as uid from operations where id = $1::bigint`, [id])).rows[0]!;
    // Lo que salió y no se entregó, o nadie recogió, se cerró con su propia cuenta: esto no es su segundo toque.
    if (o.status === "cancelled" && o.por === por && !esNoEntrega(o.motivo) && o.motivo !== "no_recogido") return { ok: true, ya: true, opId: id };
    if (o.status === "pending") return no("Este encargo todavía no está aceptado: contesta que no puedes.", "This special order is not accepted yet: answer that you cannot.");
    if (o.status !== "confirmed") return no("Este encargo ya no está activo.", "This special order is no longer active.");
    if (x.equipo) {
      if (await esSuPersona(c, x.actorId, o.uid)) return no("Ese pedido es de tu cuenta, o de una que se juntó con la tuya: lo cancela otra persona del equipo.", "That order belongs to your account, or one merged with yours: another team member cancels it.");
    }
    if (x.equipo && (await c.query(`select 1 from payments p join disputes d on d.payment_id = p.id where p.operation_id = $1::bigint and d.status in ('needs_response', 'under_review', 'lost', 'accepted') limit 1`, [id])).rowCount)
      return no("El cobro de este pedido tiene una disputa: se resuelve desde la disputa, no cancelando.", "This order's charge has a dispute: it is resolved from the dispute, not by cancelling.");
    await c.query(`update operations set status = 'cancelled', cancelled_at = now(), cancelled_by = $2, cancel_reason = coalesce($3, cancel_reason),
      details = case when $3::text is null then details else details || jsonb_build_object('cxEq', jsonb_build_object('m', $3::text, 't', $4::text)) end, updated_at = now() where id = $1::bigint`, [id, por, x.equipo?.m ?? null, x.equipo?.t ?? null]);
    await c.query(`insert into operation_events (operation_id, kind, actor, actor_id, note) values ($1::bigint, 'cancelled', $3, $2::uuid, $4::jsonb)`, [id, x.actorId, por, x.equipo ? JSON.stringify(x.equipo.nota) : null]);
    await cajasVuelven(c, id);
    await deber(c, { opId: id, idem: `ccx-${id}`, motivo: { es: `${x.equipo ? "El equipo de To'Latino" : "El negocio"} canceló el encargo: ${x.motivo}`.slice(0, 200), en: x.equipo ? "The To'Latino team cancelled the special order" : "The business cancelled the special order" }, por: x.equipo ? "policy" : "business", actorId: x.actorId });
    await x.alGuardar?.(c);
    return { ok: true, opId: id };
  });
  return r.ok ? { ...r, devolucion: await devolverEncargo(r.opId, x.actorId) } : r;
}

/* El dinero de un encargo que ya no va: lo retenido se suelta y lo cobrado vuelve completo, una vez, con la llave ccx-<op> (S-82: una deuda, lib/devolucion-sola.ts). Quien lo cerró ya la dejó
   escrita en su transacción; si cierra otro (un pedido de comida), se escribe aquí. Solo con el encargo cerrado. Quien avisa llama después a encargoDicho. */
export async function devolverEncargo(opId: string, actorId: string | null): Promise<DevCancelar> {
  const llave = `ccx-${opId}`;
  await tx(async (c) => {
    await tomarCobros(c, opId);
    const SOLTAR = deClase(YA_NO_VA, (await c.query<{ clase: string }>(`select clase from operation_encargos where operation_id = $1::bigint`, [opId])).rows[0]?.clase);
    if (!(await yaLaResolvio(c, llave)) && (await c.query(`select 1 from operations where id = $1::bigint and status in ('cancelled', 'declined', 'expired') for no key update`, [opId])).rowCount) await deber(c, { opId, idem: llave, motivo: SOLTAR, por: "policy", actorId });
  });
  const L = await saldar(llave);
  const y = (await qAcceso<{ pid: string; st: string; amt: number }>({ sistema: "encargos" }, `select id::text as pid, status as st, amount_cents as amt from payments where operation_id = $1::bigint and kind = 'full' order by id desc limit 1`, [opId])).rows[0];
  const d: DevCancelar = L[0] ?? (y?.st === "released" ? { e: "liberada", monto: y.amt } : y?.st === "refunded" ? (await devDeLaLlave(y.pid, llave)) ?? { e: "hecha", monto: 0 } : { e: "nada", monto: 0 });
  // La alerta «resultó cobrada» (soltarRetencion, la ponga quien la ponga) pide mirarlo a mano: con la devolución hecha ya no hace falta.
  if (y && d.e === "hecha") await (await import("./dinero-alertas")).cerrarAlertaSola("hold_stuck", `cobrada:${y.pid}`,
    { es: "Cerrada sola: era un encargo cancelado y se devolvió completo.", en: "Closed by itself: it was a cancelled special order and it was fully refunded." }).catch(() => false);
  return d;
}
/* Las dos partes ya saben qué pasó con el dinero (lib/encargos-ciclo.ts): el barrido no lo repite. */
export const encargoDicho = (opId: string): Promise<boolean> => dicho(`ccx-${opId}`);

/* El barrido (lib/barrido.ts, cada minuto): un encargo que ya no va (cancelado, rechazado o vencido) y quedó cobrado sin su devolución: la captura iba en
   camino cuando se canceló. Solo encargos; una vez (la llave ccx-<op>; la del negocio, pcx-<op>, también cuenta). Con una disputa abierta no se toca.
   P-2b · Uno que salió y no se entregó tampoco: lo que se queda (envío y propina) es a propósito (encargo-no-entregado). */
export async function barrerEncargosSinDevolver(): Promise<number> {
  const L = (await qAcceso<{ op: string }>({ sistema: "encargos" },
    `select o.id::text as op from operation_encargos e join operations o on o.id = e.operation_id
       join payments p on p.operation_id = o.id and p.kind = 'full' and p.status in ('captured', 'partially_refunded') and p.refunded_cents < p.amount_cents
      where e.fecha > (now() - interval '60 days')::date and o.status in ('cancelled', 'declined', 'expired') and o.updated_at < now() - interval '2 minutes'
        and not exists (select 1 from refunds r where r.payment_id = p.id and (r.status = 'pending' or split_part(r.idem_key, '~fallida-', 1) in ('ccx-' || o.id, 'pcx-' || o.id)))
        and not ${RESUELTA_SQL("'ccx-' || o.id")}
        and not exists (select 1 from refund_dues d where d.operation_id = o.id)
        and cobro_queda(p.id) > 0
        and coalesce(o.cancel_reason, '') not in ${NO_ENTREGA_SQL}
        and (o.mayoreo or coalesce(o.cancel_reason, '') <> 'no_recogido') -- S-89 · se preparó y nadie lo recogió; en mayoreo las cajas vuelven y el dinero también
      order by o.updated_at, o.id limit 50`)).rows;
  let n = 0;
  const B = new (await import("./barrido-uno")).Fallos("encargosSinDevolver");
  await B.cada(L, (x) => `op ${x.op}`, async (x) => { if ((await devolverEncargo(x.op, null)).e === "hecha") n++; });
  B.fin();
  return n;
}
/* P-3 · Lo retenido de un pedido al por mayor que ya no va (cancelado, rechazado o vencido) y sigue en la tarjeta: la pasarela no contestó, o el proceso murió después de cerrarlo.
   Lo termina el mismo motor (devolverEncargo: suelta y, si resultó cobrado, devuelve con la llave ccx-<op>). Primero lo que el equipo todavía no tiene en su lista (hold_stuck
   liberar:<cobro>), y de a 50. Los demás retenidos los suelta repararPagos (cobros). */
export async function barrerMayoreoSinSoltar(): Promise<number> {
  const L = (await qAcceso<{ op: string }>({ sistema: "encargos" },
    `select o.id::text as op from payments p join operations o on o.id = p.operation_id
      where p.status = 'held' and p.kind = 'full' and o.mayoreo and o.status in ('cancelled', 'declined', 'expired') and o.updated_at < now() - interval '2 minutes'
      order by exists (select 1 from money_alerts a where a.kind = 'hold_stuck' and a.subject_id = 'liberar:' || p.id), p.held_at nulls first, p.id limit 50`)).rows;
  let n = 0;
  const B = new (await import("./barrido-uno")).Fallos("mayoreoSinSoltar");
  await B.cada(L, (x) => `op ${x.op}`, async (x) => { const d = await devolverEncargo(x.op, null); if (d.e === "liberada" || d.e === "hecha") n++; });
  B.fin();
  return n;
}
