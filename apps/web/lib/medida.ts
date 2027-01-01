import "server-only";
import type { PoolClient } from "pg";
import { ponerAcceso, qAcceso, txAcceso } from "./acceso-db";
import { alergiaValida } from "./alergia-comun";
import { registrarRetencion, retenerPedido, soltarSuelta, tarjetaRechazada, type Retenida } from "./cobros";
import { db } from "./db";
import { impuestoDeGrupo, leerDinero, LIM_NUM, usd } from "./dinero-comun";
import { diasConAnticipacion, errorEncargo, guardarEncargo, plazos, type DiaEncargo } from "./encargos";
import { diaTexto, FRANJA_MIN, momentoTexto } from "./encargos-comun";
import { diaReal } from "./fecha-real";
import { FOTO_PASTEL } from "./foto-pastel";
import { puedeVender } from "./fogon";
import { tomarFotoNueva } from "./foto-nueva";
import { guardia } from "./guardia-retencion";
import { cargosDe, precioVistoVale, reglaVistaVale, type Cargos, type PrecioVisto } from "./margenes-calculo";
import { reglaCargos } from "./margenes";
import { hoyClave } from "./medida-comun";
import type { EstadoMedida, MotivoMedida, OpcionMedida } from "./medida-comun";
import { notaLinea } from "./nota-linea";
import { textoParteFuera } from "./partes-vivas";
import { base, dirEntrega, entregaPlan, sinEntregaEncargo, type Base, type DirEntrega, type DropPref } from "./pedir";
import { envioPara } from "./tramos-envio";
import { topePersona } from "./tope-persona";

/* C-7c (LK; plan docs/diseno/plan/comida-parte-2.md, M1 a M16; base 1431) · El pastel a la medida, del lado de la persona. Comparado con Etsy (el pedido a la medida se contesta con un precio que solo
   ve quien lo pidió) y Square (el estimado que se aprueba y se paga). Las reglas:
   - Pedir es gratis y no aparta la fecha. El precio lo pone el negocio, vale unos días (medida_precio_dias) y nunca pasa del día en que tendría que empezar a hacerlo.
   - Lo que se cobra sale SIEMPRE del último precio de la base, con el impuesto de su clase y los cargos de siempre. La pantalla solo dice qué total vio: si no es el que rige, no se cobra.
   - Pagar es una transacción: la fila del pedido de precio tomada, la tarjeta retenida, el pedido creado como un encargo ya aceptado y medida_pagar, que repite todo en la base. La clave del pedido es
     la del precio: dos toques o dos teléfonos son un solo cobro. Desde ahí es un encargo (cobrar, cancelar, avisar, devolver: lib/encargos.ts y encargos-ciclo.ts).
   - La idea, las alergias y las fotos no salen en avisos, eventos ni auditoría, y el equipo no las lee.
   Guardián pastelSoloConSuPrecio. */
type Bi = { es: string; en: string };
type Q = Pick<PoolClient, "query">;
export type NoMedida = { ok: false; msg: Bi; entrar?: true; perfil?: true; fecha?: true; lleno?: true; tarjeta?: true; cargos?: true; precio?: PrecioVisto; cambio?: true; verificar?: unknown };
const no = (es: string, en: string, x: Omit<NoMedida, "ok" | "msg"> = {}): NoMedida => ({ ok: false, msg: { es, en }, ...x });
const ID = /^\d{1,18}$/, UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, HM = /^([01]\d|2[0-3]):[0-5]0$/;
export const IDEA_MAX = 300;
const NO_ES = no("Ese pedido de precio no existe.", "That price request does not exist.");

/* Lo que la base niega (1431), dicho a la persona; null = otro error (se lanza). */
export function errorMedida(e: unknown): NoMedida | null {
  const x = e as { hint?: string; detail?: string } | null, h = x?.hint;
  if (h === "encargo_lleno") return no("Ese día ya no tiene cupo. Elige otro.", "That day is full. Pick another.", { fecha: true, lleno: true });
  if (h === "medida_tarde") return no("Para esa fecha ya no hay tiempo. Elige otra.", "There is no time left for that date. Pick another.", { fecha: true });
  if (h === "medida_dia") return no("Ya pediste precio muchas veces hoy. Prueba mañana.", "You’ve asked for a price many times today. Try again tomorrow.");
  if (h === "medida_abiertas") return no(`Ya tienes ${x!.detail} pedidos de precio abiertos. Espera una respuesta o cierra uno.`, `You already have ${x!.detail} open price requests. Wait for a reply or close one.`);
  if (h === "medida_pastel") return no("Ese pastel ya no se ofrece.", "That cake is no longer offered.");
  if (h === "medida_fotos") return no("Puedes poner hasta 3 fotos.", "You can add up to 3 photos.");
  if (h === "medida_precio") return no("Ese precio ya no vale. Actualiza la pantalla.", "That price is no longer good. Refresh the screen.", { cambio: true });
  if (h === "medida_cambio" || h === "medida_paso" || h === "medida_forma") return no("Este pedido de precio ya cambió. Actualiza la pantalla.", "This price request already changed. Refresh the screen.", { cambio: true });
  const E = errorEncargo(e);
  return E ? { ok: false, msg: E } : null;
}

/* ── Lo que ofrece el negocio ── */
export type Pastel = { id: string; nombre: Bi; desde: number; sabores: OpcionMedida[]; rellenos: OpcionMedida[]; min: number; max: number; lead: number; cap: number; fotos: string[] };
const PASTEL = `p.id::text, p.nombre, p.desde_cents as desde, p.sabores, p.rellenos, p.porc_min as min, p.porc_max as max, p.lead_days as lead, p.cap_dia as cap, ${FOTO_PASTEL("p.id")} as fotos`;
export async function pastelesDe(negocio: string): Promise<Pastel[]> {
  const L = (await db().query<Pastel>(`select ${PASTEL} from medida_pasteles p where p.business_id = $1 and p.activo and p.retirado_at is null and medida_tasa(p.id) is not null order by p.sort, p.id limit 30`, [negocio])).rows;
  return L.length && (await puedeVender(db(), negocio, "medida", true)).ok ? L : [];
}
/* Otra repostería de su ciudad que hoy pueda tomar uno: sin ella, el botón no sale. */
export async function hayOtras(negocio: string): Promise<boolean> {
  // De la más nueva a la más vieja: la primera que puede vender basta. Las que ya no toman pedidos no tapan a las demás.
  for (const x of (await db().query<{ id: string }>(`select p.business_id as id from medida_pasteles p where p.city_id = (select city_id from businesses where id = $1) and p.business_id <> $1 and p.activo and p.retirado_at is null and negocio_recibe(p.business_id) and medida_tasa(p.id) is not null group by 1 order by max(p.id) desc limit 100`, [negocio])).rows)
    if ((await puedeVender(db(), x.id, "medida", true)).ok) return true;
  return false;
}
/* Las reposterías de una ciudad que hacen pasteles a la medida, menos una (la lista a la que lleva «Ver otras reposterías»). */
export async function reposterias(ciudad: string, menos: string | null): Promise<{ id: string; nombre: string; foto: string | null; desde: number; n: number }[]> {
  const L = (await db().query<{ id: string; nombre: string }>(`select b.id, b.name as nombre from businesses b where b.city_id = $1 and b.id is distinct from $2 and negocio_recibe(b.id) and exists (select 1 from medida_pasteles p where p.business_id = b.id and p.activo and p.retirado_at is null) order by b.name, b.id limit 30`, [ciudad, menos])).rows;
  const R = await Promise.all(L.map(async (b) => { const P = await pastelesDe(b.id); return P.length ? { id: b.id, nombre: b.nombre, foto: P.find((p) => p.fotos.length)?.fotos[0] ?? null, desde: Math.min(...P.map((p) => p.desde)), n: P.length } : null; }));
  return R.filter((x) => x !== null);
}

/* ── La hoja para pedir ── */
type Donde = { b: Base; p: Pastel; entrega: boolean };
async function abrir(c: Q, pastel: string): Promise<{ ok: true; x: Donde } | NoMedida> {
  const p = ID.test(pastel) ? (await c.query<Pastel & { biz: string }>(`select ${PASTEL}, p.business_id as biz from medida_pasteles p where p.id = $1::bigint and p.activo and p.retirado_at is null and medida_tasa(p.id) is not null`, [pastel])).rows[0] : undefined;
  if (!p) return no("Ese pastel ya no se ofrece.", "That cake is no longer offered.");
  const v = await puedeVender(c as PoolClient, p.biz, "medida", true);
  if (!v.ok) return { ok: false, msg: v.msg };
  return { ok: true, x: { b: v.b, p, entrega: !(await sinEntregaEncargo(c as PoolClient, v.b)) } };
}
/* Los días de un pastel: los del negocio (su horario, su cupo de encargos) y, además, el tope de ese pastel. */
async function diasDe(c: Q, x: Donde, modo: "pickup" | "delivery", solo?: string): Promise<{ dias: DiaEncargo[]; responderH: number } | null> {
  const r = await diasConAnticipacion(c, { negocio: x.b.id, lead: x.p.lead, entrega: modo === "delivery" ? entregaPlan(x.b) : null, solo, gracia: !!solo });
  if (!r) return null;
  const U = new Map((await c.query<{ d: string; n: number }>(`select x.d::text as d, medidas_del_dia($1::bigint, x.d) as n from unnest($2::date[]) x(d)`, [x.p.id, r.dias.map((d) => d.fecha)])).rows.map((d) => [d.d, d.n]));
  return { responderH: r.negocio.responderH, dias: r.dias.map((d) => { const lleno = d.lleno || (U.get(d.fecha) ?? 0) >= x.p.cap; return { ...d, lleno, horas: lleno ? [] : d.horas }; }) };
}
export type HojaPastel = { negocio: { id: string; nombre: string; zona: string; casa: boolean }; pastel: Pastel; entrega: boolean; alergias: boolean; dias: { pickup: DiaEncargo[]; delivery: DiaEncargo[] }; hoy: string; clave: string; responderH: number };
export async function hojaPastel(pastel: string): Promise<{ ok: true; h: HojaPastel } | NoMedida> {
  const r = await abrir(db(), pastel);
  if (!r.ok) return r;
  const { b, p, entrega } = r.x, [pk, dl, a] = await Promise.all([diasDe(db(), r.x, "pickup"), entrega ? diasDe(db(), r.x, "delivery") : null, atiendeAlergias(db(), b.id)]);
  const z = (await db().query<{ n: string; h: number }>(`select name as n, cfg_int('medida_responder_h') as h from cities where id = $1`, [b.city])).rows[0]!, zona = z.n;
  return { ok: true, h: { negocio: { id: b.id, nombre: b.name, zona, casa: b.casa }, pastel: p, entrega: entrega && !!dl?.dias.length, alergias: a, dias: { pickup: b.pickup ? pk?.dias ?? [] : [], delivery: dl?.dias ?? [] }, hoy: b.hoy, clave: hoyClave(), responderH: z.h } };
}
/* El negocio dijo que no atiende peticiones de alergia: no se le puede mandar una (se le llama antes). Sin tocarlo, las atiende. */
const atiendeAlergias = async (c: Q, negocio: string) => (await c.query<{ si: boolean }>(`select coalesce((select alergias from menu_settings where business_id = $1), true) as si`, [negocio])).rows[0]!.si;

/* ── Pedir precio, y pedirlo otra vez ── clave: la id que trae la pantalla; dos toques son un solo pedido de precio. */
export type PedirIn = { pastel: string; clave: string; porciones: number; sabor: number | null; relleno: number | null; idea: string; fotos: string[]; alergia?: unknown; modo: "pickup" | "delivery"; fecha: string; hora: string };
type Limpio = { porciones: number; sabor: OpcionMedida | null; relleno: OpcionMedida | null; idea: string; alergenos: string[] | null; nota: string | null; modo: "pickup" | "delivery"; fecha: string; hora: string; fotos: string[] };
function limpiar(p: Pastel, i: PedirIn): { ok: true; v: Limpio } | NoMedida {
  if (!i || typeof i !== "object") return no("Revisa lo que pides.", "Check what you are asking for.");
  if (!Number.isInteger(i.porciones) || i.porciones < p.min || i.porciones > p.max) return no(`Este pastel es de ${p.min} a ${p.max} porciones.`, `This cake is ${p.min} to ${p.max} servings.`);
  const de = (L: OpcionMedida[], n: unknown) => (L.length ? (Number.isInteger(n) ? L[n as number] ?? null : null) : null);
  const sabor = de(p.sabores, i.sabor), relleno = de(p.rellenos, i.relleno);
  if (p.sabores.length && !sabor) return no("Elige el sabor.", "Pick the flavor.");
  if (p.rellenos.length && !relleno) return no("Elige el relleno.", "Pick the filling.");
  const idea = notaLinea(i.idea, IDEA_MAX);
  if (!idea.ok) return idea;
  if (!idea.nota) return no("Cuenta tu idea para que te pongan precio.", "Tell them your idea so they can set a price.");
  const a = alergiaValida(i.alergia);
  if (!a.ok) return a;
  if (i.modo !== "pickup" && i.modo !== "delivery") return no("Elige cómo lo recibes.", "Choose how you get it.");
  if (typeof i.fecha !== "string" || !diaReal(i.fecha) || typeof i.hora !== "string" || !HM.test(i.hora)) return no("Elige el día y la hora.", "Pick the day and time.", { fecha: true });
  const fotos = Array.isArray(i.fotos) ? [...new Set(i.fotos.map(String))] : [];
  if (fotos.length > 3) return no("Puedes poner hasta 3 fotos.", "You can add up to 3 photos.");
  if (fotos.some((f) => !UUID.test(f))) return no("Sube la foto otra vez.", "Upload the photo again.");
  return { ok: true, v: { porciones: i.porciones, sabor, relleno, idea: idea.nota, alergenos: a.peticion?.alergenos.length ? a.peticion.alergenos : null, nota: a.peticion?.nota ?? null, modo: i.modo, fecha: i.fecha, hora: i.hora, fotos } };
}
/* La fecha, mirada otra vez al mandar: para, y hasta cuándo se cancela y se paga (los días de anticipación, a la misma hora de pared). */
async function momento(c: Q, x: Donde, v: Pick<Limpio, "modo" | "fecha" | "hora">): Promise<{ ok: true; para: string; corte: string } | NoMedida> {
  if (v.modo === "delivery" ? !x.entrega : !x.b.pickup) return no("Este negocio no lo entrega así. Elige otra forma.", "This business does not hand it over like that. Choose another way.");
  const D = await diasDe(c, x, v.modo, v.fecha), d = D?.dias[0];
  if (d?.lleno) return no("Ese día ya no tiene cupo. Elige otro.", "That day is full. Pick another.", { fecha: true, lleno: true });
  if (!d?.horas.includes(v.hora)) return no("Ese día o esa hora ya no se puede. Elige otra.", "That day or time is no longer available. Pick another.", { fecha: true });
  const P = await plazos(c, { negocio: x.b.id, tz: x.b.tz, fecha: v.fecha, hora: v.hora, lead: x.p.lead, responderH: D!.responderH });
  return { ok: true, para: P.para, corte: P.cancelUntil };
}
async function guardarDatos(c: PoolClient, id: string, userId: string, v: Limpio): Promise<void> {
  await c.query(`insert into medida_datos (medida_id, idea, alergenos, alergia_nota) values ($1::uuid, $2, $3::text[], $4)
    on conflict (medida_id) do update set idea = excluded.idea, alergenos = excluded.alergenos, alergia_nota = excluded.alergia_nota, incluye = null, mensaje = null, vaciado_at = null`, [id, v.idea, v.alergenos, v.nota]);
  // Las que quitó salen; las que ya estaban se quedan; las nuevas las subió esta persona, privadas y sin usar en otra cosa.
  await c.query(`update medida_fotos set quitada_at = now() where medida_id = $1::uuid and quitada_at is null and not (media_id = any($2::uuid[]))`, [id, v.fotos]);
  const ya = new Set((await c.query<{ id: string }>(`select media_id::text as id from medida_fotos where medida_id = $1::uuid and quitada_at is null`, [id])).rows.map((x) => x.id));
  for (const [i, f] of v.fotos.entries()) {
    if (ya.has(f)) continue;
    const mia = (await tomarFotoNueva(c, f, userId)) && (await c.query(`update media set owner_kind = 'medida', owner_id = $1 where id = $2::uuid and owner_kind = 'user' and private and url = '/api/medios/privada/' || id::text`, [id, f])).rowCount;
    if (!mia) throw new Alto(no("Sube la foto otra vez.", "Upload the photo again."));
    await c.query(`insert into medida_fotos (medida_id, media_id, sort) values ($1::uuid, $2::uuid, $3)`, [id, f, i]);
  }
}
class Alto extends Error { constructor(readonly r: NoMedida) { super("medida"); } }
async function enTx<T>(userId: string, fn: (c: PoolClient) => Promise<T>): Promise<T | NoMedida> {
  try { return await txAcceso({ usuario: userId }, fn); }
  catch (e) { if (e instanceof Alto) return e.r; const m = errorMedida(e); if (m) return m; const f = textoParteFuera(e, "cliente"); if (f) return { ok: false, msg: f }; throw e; }
}
export async function pedirPrecio(userId: string, i: PedirIn): Promise<{ ok: true; id: string } | NoMedida> {
  if (!i || !UUID.test(String(i.clave))) return no("No se pudo enviar. Prueba de nuevo.", "Could not send. Try again.");
  const r = await enTx(userId, async (c): Promise<{ ok: true; id: string; nuevo: boolean }> => {
    await c.query(`select pg_advisory_xact_lock(hashtextextended('medida-pide:' || $1, 0))`, [i.clave]);
    if ((await c.query(`select 1 from medidas where id = $1::uuid and user_id = $2::uuid`, [i.clave, userId])).rowCount) return { ok: true, id: i.clave, nuevo: false };
    const a = await abrir(c, String(i.pastel));
    if (!a.ok) throw new Alto(a);
    const v = limpiar(a.x.p, i);
    if (!v.ok) throw new Alto(v);
    if ((v.v.alergenos || v.v.nota) && !(await atiendeAlergias(c, a.x.b.id))) throw new Alto(NO_ALERGIAS);
    const m = await momento(c, a.x, v.v);
    if (!m.ok) throw new Alto(m);
    await c.query(`insert into medidas (id, pastel_id, business_id, city_id, user_id, nombre, porciones, sabor, relleno, modo, fecha, para, corte) values ($1::uuid, $2::bigint, $3, $4, $5::uuid, '{}'::jsonb, $6, $7::jsonb, $8::jsonb, $9, $10::date, $11::timestamptz, $12::timestamptz)`,
      [i.clave, a.x.p.id, a.x.b.id, a.x.b.city, userId, v.v.porciones, json(v.v.sabor), json(v.v.relleno), v.v.modo, v.v.fecha, m.para, m.corte]);
    await guardarDatos(c, i.clave, userId, v.v);
    return { ok: true, id: i.clave, nuevo: true };
  });
  if (!r.ok) return r;
  await alNegocio(r.id, "biz_med_pide", `biz_med_pide:${r.id}`); // con «una vez»: si el primer toque se cortó antes de avisar, el segundo avisa
  return { ok: true, id: r.id };
}
const json = (x: OpcionMedida | null) => (x ? JSON.stringify({ es: x.es, en: x.en || x.es }) : null);
const NO_ALERGIAS = no("Este negocio no atiende peticiones de alergia. Quítala para pedir precio, o llámalo antes.", "This business does not take allergy requests. Remove it to ask for a price, or call them first.");
/* «Pedir un cambio», «Cambiar algo primero», «Escoger otra fecha» y «Pedir precio otra vez»: el mismo pedido, otra versión y otras 24 horas. El precio de antes deja de valer. */
export async function pedirOtraVez(userId: string, id: string, i: PedirIn): Promise<{ ok: true; id: string } | NoMedida> {
  if (!UUID.test(String(id))) return NO_ES;
  const r = await enTx(userId, async (c): Promise<{ ok: true; version: number }> => {
    const m = await tomar(c, id, userId);
    if (!["precio", "no_puede", "sin_respuesta", "vencida"].includes(m.estado)) throw new Alto(YA_CAMBIO);
    const a = await abrir(c, m.pastel);
    if (!a.ok) throw new Alto(a);
    const v = limpiar(a.x.p, i);
    if (!v.ok) throw new Alto(v);
    if ((v.v.alergenos || v.v.nota) && !(await atiendeAlergias(c, a.x.b.id))) throw new Alto(NO_ALERGIAS);
    const t = await momento(c, a.x, v.v);
    if (!t.ok) throw new Alto(t);
    await c.query(`update medidas set estado = 'pidiendo', version = version + 1, motivo = null, porciones = $2, sabor = $3::jsonb, relleno = $4::jsonb, modo = $5, fecha = $6::date, para = $7::timestamptz, corte = $8::timestamptz where id = $1::uuid`,
      [id, v.v.porciones, json(v.v.sabor), json(v.v.relleno), v.v.modo, v.v.fecha, t.para, t.corte]);
    await guardarDatos(c, id, userId, v.v);
    return { ok: true, version: m.version + 1 };
  });
  if (!r.ok) return r;
  await alNegocio(id, "biz_med_cambia", `biz_med_cambia:${id}:${r.version}`);
  return { ok: true, id };
}
const YA_CAMBIO = no("Este pedido de precio ya cambió. Actualiza la pantalla.", "This price request already changed. Refresh the screen.", { cambio: true });
type Fila = { estado: EstadoMedida; pastel: string; biz: string; version: number; modo: "pickup" | "delivery"; fecha: string; op: string | null };
async function tomar(c: Q, id: string, userId: string): Promise<Fila> {
  const m = (await c.query<Fila>(`select estado, pastel_id::text as pastel, business_id as biz, version, modo, fecha::text as fecha, operation_id::text as op from medidas where id = $1::uuid and user_id = $2::uuid for update`, [id, userId])).rows[0];
  if (!m) throw new Alto(NO_ES);
  return m;
}
/* «Pedir precio otra vez», sin cambiar nada: lo mismo que ya pidió, con las opciones que el pastel tiene hoy. Si algo ya no está o la fecha no se puede, contesta con `cambio` y la pantalla abre el formulario. */
export async function repetir(userId: string, id: string): Promise<{ ok: true; id: string } | NoMedida> {
  const v = await medidaVista(userId, id);
  if (!v) return NO_ES;
  const p = (await db().query<Pastel>(`select ${PASTEL} from medida_pasteles p where p.id = $1::bigint`, [v.pastel])).rows[0], n = (L: OpcionMedida[], x: Bi | null) => { const i = x ? L.findIndex((o) => o.es === x.es) : -1; return i < 0 ? null : i; };
  if (!p || !v.idea) return no("Revisa lo que pides antes de mandarlo.", "Check your request before sending it.", { cambio: true });
  const r = await pedirOtraVez(userId, id, { pastel: v.pastel, clave: hoyClave(), porciones: v.porciones, sabor: n(p.sabores, v.sabor), relleno: n(p.rellenos, v.relleno), idea: v.idea, fotos: v.fotoIds, alergia: v.alergenos.length || v.alergiaNota ? { alergenos: v.alergenos, nota: v.alergiaNota ?? "" } : undefined, modo: v.modo, fecha: v.fecha, hora: v.hora });
  return r.ok ? r : { ...r, cambio: true };
}

/* M5 · El día se llenó mientras lo pensaba: escoge otro y el precio sigue siendo el mismo, dentro de su plazo. Si el día no está lleno, cambiar la fecha es pedir precio otra vez (la base lo exige). */
export async function otraFecha(userId: string, id: string, fecha: string, hora: string): Promise<{ ok: true } | NoMedida> {
  if (!UUID.test(String(id))) return NO_ES;
  if (typeof fecha !== "string" || !diaReal(fecha) || typeof hora !== "string" || !HM.test(hora)) return no("Elige el día y la hora.", "Pick the day and time.", { fecha: true });
  const r = await enTx(userId, async (c): Promise<{ ok: true }> => {
    const m = await tomar(c, id, userId);
    if (m.estado !== "precio") throw new Alto(YA_CAMBIO);
    const a = await abrir(c, m.pastel);
    if (!a.ok) throw new Alto(a);
    const t = await momento(c, a.x, { modo: m.modo, fecha, hora });
    if (!t.ok) throw new Alto(t);
    await c.query(`update medidas set fecha = $2::date, para = $3::timestamptz, corte = $4::timestamptz where id = $1::uuid`, [id, fecha, t.para, t.corte]);
    return { ok: true };
  });
  return r;
}
/* «Ya no lo quiero» y «No, gracias». No hay nada cobrado que devolver. */
export async function retirar(userId: string, id: string): Promise<{ ok: true } | NoMedida> {
  if (!UUID.test(String(id))) return NO_ES;
  return enTx(userId, async (c): Promise<{ ok: true }> => {
    const m = await tomar(c, id, userId);
    if (m.estado === "retirada") return { ok: true };
    if (m.estado !== "pidiendo" && m.estado !== "precio") throw new Alto(YA_CAMBIO);
    await c.query(`update medidas set estado = 'retirada' where id = $1::uuid`, [id]);
    return { ok: true };
  });
}

/* ── Lo que ve la persona ── */
export type MedidaVista = { id: string; estado: EstadoMedida; negocio: { id: string; nombre: string; zona: string }; pastel: string; nombre: Bi; porciones: number; sabor: Bi | null; relleno: Bi | null; modo: "pickup" | "delivery"; fecha: string; para: string; hora: string; corte: string; tz: string; responde: string; pidio: string; lleno: boolean; motivo: MotivoMedida | null;
  idea: string | null; alergenos: string[]; alergiaNota: string | null; incluye: string | null; mensaje: string | null; fotos: string[]; fotoIds: string[]; precio: { cents: number; clave: string; vence: string } | null; ultimo: { cents: number; vence: string } | null; numero: string | null; cerrada: string | null };
const PARED = "'YYYY-MM-DD HH24:MI'";
/* Quien pregunta va en el acceso: la base solo le da lo suyo a esa persona. Las horas, en la pared del negocio. */
export async function medidaVista(userId: string, id: string): Promise<MedidaVista | null> {
  if (!UUID.test(String(id))) return null;
  const m = (await qAcceso<Omit<MedidaVista, "precio" | "ultimo" | "negocio"> & { biz: string; bname: string; zona: string; tarde: boolean; vc: number | null; vk: string | null; vv: string | null; uc: number | null; uv: string | null }>({ usuario: userId },
    `select m.id::text, m.estado, m.business_id as biz, b.name as bname, c.name as zona, m.pastel_id::text as pastel, m.nombre, m.porciones, m.sabor, m.relleno, m.modo, m.fecha::text as fecha, to_char(m.para at time zone c.timezone, ${PARED}) as para, to_char(m.para at time zone c.timezone, 'HH24:MI') as hora,
            to_char(m.corte at time zone c.timezone, ${PARED}) as corte, c.timezone as tz, to_char(m.respond_by at time zone c.timezone, ${PARED}) as responde, to_char(m.updated_at at time zone c.timezone, ${PARED}) as pidio, m.estado = 'precio' and medida_lleno(m.pastel_id, m.fecha) as lleno, m.respond_by <= now() as tarde, m.motivo,
            d.idea, coalesce(d.alergenos, '{}'::text[]) as alergenos, d.alergia_nota as "alergiaNota", d.incluye, d.mensaje, m.cerrada_motivo as cerrada, o.number as numero, v.cents as vc, v.clave::text as vk, to_char(v.vale_hasta at time zone c.timezone, ${PARED}) as vv, u.cents as uc, to_char(u.vale_hasta at time zone c.timezone, ${PARED}) as uv,
            coalesce(f.urls, '{}'::text[]) as fotos, coalesce(f.ids, '{}'::text[]) as "fotoIds"
       from medidas m join businesses b on b.id = m.business_id join cities c on c.id = m.city_id left join medida_datos d on d.medida_id = m.id left join operations o on o.id = m.operation_id
       left join lateral medida_precio_vigente(m.id) v on true left join lateral (select p.cents, least(p.vale_hasta, m.corte) as vale_hasta from medida_precios p where p.medida_id = m.id order by p.id desc limit 1) u on true
       left join lateral (select array_agg(q.url order by x.sort, q.id) as urls, array_agg(q.id::text order by x.sort, q.id) as ids from medida_fotos x join media q on q.id = x.media_id where x.medida_id = m.id and x.quitada_at is null and q.status = 'visible' and q.purged_at is null) f on true
      where m.id = $1::uuid and m.user_id = $2::uuid`, [id, userId])).rows[0];
  if (!m) return null;
  const { biz, bname, zona, tarde, vc, vk, vv, uc, uv, ...x } = m;
  // Lo que ya venció se dice vencido aunque el barrido todavía no haya pasado.
  const estado = x.estado === "precio" && !vk ? "vencida" : x.estado === "pidiendo" && tarde ? "sin_respuesta" : x.estado;
  return { ...x, estado, negocio: { id: biz, nombre: bname, zona }, precio: vc != null && vk && vv ? { cents: vc, clave: vk, vence: vv } : null, ultimo: uc != null && uv ? { cents: uc, vence: uv } : null };
}
/* Los pedidos de precio que la persona tiene sin terminar (Mi cuenta › Pedidos): sin la idea ni las fotos. */
export type MedidaMia = { id: string; estado: "pidiendo" | "precio"; negocio: string; nombre: Bi; porciones: number; fecha: string; cents: number | null; vence: string | null };
export async function misMedidas(userId: string): Promise<MedidaMia[]> {
  return (await qAcceso<MedidaMia>({ usuario: userId },
    `select m.id::text, m.estado, b.name as negocio, m.nombre, m.porciones, m.fecha::text as fecha, v.cents, to_char(v.vale_hasta at time zone c.timezone, ${PARED}) as vence from medidas m join businesses b on b.id = m.business_id join cities c on c.id = m.city_id left join lateral medida_precio_vigente(m.id) v on true
      where m.user_id = $1::uuid and (m.estado = 'pidiendo' or m.estado = 'precio' and v.id is not null) order by m.para, m.id limit 20`, [userId])).rows;
}

/* Ya pagado y para recoger: su código, solo mientras el pedido está en pie. Lo ve quien lo pidió; al entregarlo se pide (lib/pedidos.ts). */
export async function codigoMedida(userId: string, numero: string): Promise<string | null> {
  if (!/^\d{1,12}$/.test(numero)) return null;
  return (await qAcceso<{ k: string }>({ usuario: userId }, `select k.cliente as k from operations o join delivery_codes k on k.operation_id = o.id where o.number = $1 and o.user_id = $2::uuid and o.status = 'confirmed' and o.mode = 'pickup' and (medida_de(o.id) or semana_de(o.id) or camion_de(o.id))`, [numero, userId])).rows[0]?.k ?? null;
}

/* ── La cuenta y pagar ── */
export type CuentaMedida = { sub: number; tax: number; envio: number; propina: number; cargos: Cargos; total: number; regla: string | null };
export type EntregaMedida = { direccion?: string; propina?: { k: string; texto?: string }; entrega?: DropPref };
async function cuentaDe(c: Q, b: Base, pastel: string, cents: number, modo: "pickup" | "delivery", userId: string, x: EntregaMedida): Promise<{ ok: true; K: CuentaMedida; tasa: number; dir: DirEntrega | null } | NoMedida> {
  const t = (await c.query<{ t: string | null }>(`select medida_tasa($1::bigint)::text as t`, [pastel])).rows[0]?.t;
  const tasa = t == null ? null : Number(t), tax = tasa == null ? null : impuestoDeGrupo([{ c: cents, pct: tasa }]);
  if (tasa == null || tax === null) return no("Este negocio no puede cobrar este pastel ahora.", "This business cannot charge for this cake right now.");
  let envio = 0, propina = 0, dir: DirEntrega | null = null;
  if (modo === "delivery") {
    const m = await sinEntregaEncargo(c as PoolClient, b);
    if (m) return { ok: false, msg: m };
    dir = await dirEntrega(c as PoolClient, userId, b.id, b.zone_mi, typeof x.direccion === "string" && UUID.test(x.direccion) ? x.direccion : null);
    if (!dir) return no("Agrega la dirección a donde te lo llevan.", "Add the address to deliver to.");
    if (dir.mi == null) return no("No encontramos tu dirección en el mapa. Revisa la calle y el número en Mis direcciones.", "We couldn't find your address on the map. Check the street and number in My addresses.");
    if (!dir.dentro) return no(`Tu dirección queda a ${dir.mi} mi y ${b.name} lleva hasta ${b.zone_mi} mi.`, `Your address is ${dir.mi} mi away and ${b.name} delivers up to ${b.zone_mi} mi.`);
    const W = envioPara({ fee: b.fee_cents, min: b.min_order_cents, tramos: b.tramos }, dir.mi); // C-7a · según la distancia
    envio = b.free_over_cents && cents >= b.free_over_cents ? 0 : W.fee;
    if (b.ask_tip && x.propina && typeof x.propina === "object") {
      const k = String(x.propina.k), otra = k === "otro" && String(x.propina.texto ?? "").trim() ? leerDinero(x.propina.texto, LIM_NUM.propina) : null;
      if (otra && !otra.ok) return no(`Propina: ${otra.msg.es}`, `Tip: ${otra.msg.en}`);
      propina = k === "otro" ? (otra?.ok ? otra.v : 0) : ["p15", "p18", "p20"].includes(k) ? Math.round((cents * Number(k.slice(1))) / 100) : 0;
    }
  }
  const RC = await reglaCargos(c as PoolClient, b.city), K = cargosDe(RC, cents, true);
  return { ok: true, tasa, dir, K: { sub: cents, tax, envio, propina, cargos: K, total: cents + tax + envio + propina + K.servicio + K.pequeno, regla: RC.regla } };
}
/* La pantalla de pago: el precio que vale ahora y su cuenta. */
export async function pagoMedida(userId: string, id: string, x: EntregaMedida = {}): Promise<{ ok: true; v: MedidaVista; cuenta: CuentaMedida | null; falta: Bi | null; dir: DirEntrega | null; pideProp: boolean; dirLocal: string | null } | NoMedida> {
  const v = await medidaVista(userId, id);
  if (!v) return NO_ES;
  if (v.estado === "pagada") return { ok: true, v, cuenta: null, falta: null, dir: null, pideProp: false, dirLocal: null };
  if (!v.precio) return YA_CAMBIO;
  const pv = await puedeVender(db(), v.negocio.id, "medida");
  if (!pv.ok) return { ok: false, msg: pv.msg };
  const q = await cuentaDe(db(), pv.b, v.pastel, v.precio.cents, v.modo, userId, x);
  return { ok: true, v, cuenta: q.ok ? q.K : null, falta: q.ok ? null : q.msg, dir: q.ok ? q.dir : null, pideProp: v.modo === "delivery" && pv.b.ask_tip, dirLocal: pv.b.alConfirmar ? null : pv.b.address };
}

export type PagarMedidaIn = EntregaMedida & { id: string; clave: string; pm: string; regla: string | null; visto: PrecioVisto };
export async function pagarMedida(userId: string, p: PagarMedidaIn, entorno: string): Promise<{ ok: true; numero: string; cobro: "cobrado" | "pendiente" } | NoMedida> {
  if (!p || !UUID.test(String(p.id)) || !UUID.test(String(p.clave))) return NO_ES;
  const pm = typeof p.pm === "string" && /^pm_[A-Za-z0-9_]{3,80}$/.test(p.pm) ? p.pm : null;
  if (!pm) return no("Elige con qué tarjeta pagas.", "Choose the card you pay with.", { tarjeta: true });
  const r = await guardar();
  if (!r.ok) return r;
  // Guardado: se cobra y se dice. Si el proceso muere aquí, lo termina el barrido de los pedidos con fecha.
  const fin = await (await import("./encargos-ciclo")).terminarAceptar(r.op).catch((e) => { console.error(`[medida] pedido ${r.op}: el cobro queda para el barrido: ${String((e as Error)?.message ?? e).slice(0, 200)}`); return "pendiente" as const; });
  if (fin === "rechazada") return no("Tu banco no completó el cobro. No se cobró nada y tu pedido no quedó. Pídelo de nuevo desde el menú del negocio para intentarlo con otra tarjeta.", "Your bank did not complete the charge. Nothing was charged and your order did not go through. Request it again from the business’s menu to try another card.", { tarjeta: true, cambio: true });
  if (fin === "cancelado") return no("Ese pedido se canceló. Lo cobrado vuelve completo a tu tarjeta.", "That order was cancelled. Everything charged goes back to your card.", { cambio: true });
  return { ok: true, numero: r.numero, cobro: fin === "cobrado" ? "cobrado" : "pendiente" };

  async function guardar(): Promise<{ ok: true; op: string; numero: string } | NoMedida> {
    const c = await db().connect(), gd = guardia(c);
    try {
      await c.query("begin");
      await ponerAcceso(c, { usuario: userId });
      // El candado del negocio, como en cualquier pedido (el tope del plan gratis), y después la fila: el segundo toque espera aquí y encuentra el pedido hecho.
      const biz = (await c.query<{ biz: string }>(`select business_id as biz from medidas where id = $1::uuid and user_id = $2::uuid`, [p.id, userId])).rows[0]?.biz;
      if (!biz) { await gd.deshacer(); return NO_ES; }
      await c.query(`select pg_advisory_xact_lock(hashtext('pedido:' || $1))`, [biz]);
      const m = (await c.query<{ estado: EstadoMedida; op: string | null; numero: string | null; pastel: string; nombre: Bi; porciones: number; sabor: Bi | null; relleno: Bi | null; modo: "pickup" | "delivery"; fecha: string; hora: string; para: string; corte: string; lead: number }>(
        `select m.estado, m.operation_id::text as op, (select o.number from operations o where o.id = m.operation_id) as numero, m.pastel_id::text as pastel, m.nombre, m.porciones, m.sabor, m.relleno, m.modo, m.fecha::text as fecha, to_char(m.para at time zone c.timezone, 'HH24:MI') as hora,
                ${ISO("m.para")} as para, ${ISO("m.corte")} as corte, ((m.para at time zone c.timezone)::date - (m.corte at time zone c.timezone)::date)::int as lead from medidas m join cities c on c.id = m.city_id where m.id = $1::uuid and m.user_id = $2::uuid for update of m`, [p.id, userId])).rows[0]!;
      if (m.estado === "pagada" && m.op && m.numero) { await gd.deshacer(); return { ok: true, op: m.op, numero: m.numero }; }
      const v = (await c.query<{ cents: number; clave: string }>(`select cents, clave::text from medida_precio_vigente($1::uuid)`, [p.id])).rows[0];
      if (!v || v.clave !== p.clave) { await gd.deshacer(); return no("Ese precio ya no vale. Actualiza la pantalla.", "That price is no longer good. Refresh the screen.", { cambio: true }); }
      const pv = await puedeVender(c, biz, "medida");
      if (!pv.ok) { await gd.deshacer(); return { ok: false, msg: pv.msg }; }
      const b = pv.b, tope = await topePersona(c, userId, { id: b.id, name: b.name }, "order");
      if (tope) { await gd.deshacer(); return { ok: false, msg: tope }; }
      // El día, antes de tocar la tarjeta y con su candado: si se llenó, no se retiene nada y el precio sigue para otra fecha.
      await c.query(`select encargo_candado($1, $2::date)`, [b.id, m.fecha]);
      if ((await c.query<{ x: boolean }>(`select medida_lleno($1::bigint, $2::date) as x`, [m.pastel, m.fecha])).rows[0]!.x) { await gd.deshacer(); return no("Ese día se llenó. No se cobró nada: escoge otra fecha y el precio sigue siendo el mismo.", "That day filled up. Nothing was charged: pick another date and the price stays the same.", { fecha: true, lleno: true }); }
      // Lo que cambió el negocio desde que puso el precio: si ese día u hora ya no abre, o ya no lo entrega así, no se cobra. El plazo para contestar ya no cuenta (contestó); un pastel que ya no ofrece sí se paga: el precio lo compromete.
      const D0 = m.modo === "pickup" && !b.pickup ? null : await diasConAnticipacion(c, { negocio: b.id, lead: m.lead, entrega: m.modo === "delivery" ? entregaPlan(b) : null, solo: m.fecha, contestado: true });
      if (!D0?.dias[0]?.horas.includes(m.hora)) { await gd.deshacer(); return no("El negocio cambió su horario y ese día u hora ya no se puede. No se cobró nada: toca «Pedir un cambio» y escoge otra fecha.", "The business changed its schedule and that day or time is no longer available. Nothing was charged: tap “Ask for a change” and pick another date."); }
      const q = await cuentaDe(c, b, m.pastel, v.cents, m.modo, userId, p);
      if (!q.ok) { await gd.deshacer(); return q; }
      const K = q.K, precio: PrecioVisto = { envio: K.envio, propina: K.propina, total: K.total };
      // Nunca se cobra un monto que la persona no vio.
      if (!reglaVistaVale(p.regla, K.regla) || !precioVistoVale(p.visto, precio)) { await gd.deshacer(); return no(`El total cambió: ahora son ${usd(K.total)}. Revísalo antes de pagar.`, `The total changed: it is now ${usd(K.total)}. Check it before you pay.`, { cargos: true, precio }); }
      const numero = (await c.query<{ n: string }>(`select nextval('operations_order_seq')::text as n`)).rows[0]!.n;
      const ret = await retenerPedido({ negocio: b.id, cuenta: pv.cuenta, clave: v.clave, total: K.total, subtotal: K.sub, pm: pm!, userId, numero, regla: K.regla, cargos: K.cargos.servicio + K.cargos.pequeno }, c);
      if (!ret.ok) { await gd.deshacer(); if ("definitivo" in ret && ret.definitivo) await tarjetaRechazada(userId, pm!); return no(ret.mensaje.es, ret.mensaje.en, { tarjeta: true }); }
      const retenido: Retenida = { pi: ret.pi, que: { es: "Un pastel a la medida que no se guardó", en: "A custom cake order that was not saved" }, monto: K.total, persona: userId, negocio: b.id, ciudad: b.city, llave: ret.llave };
      if (ret.estado === "accion") {
        await gd.deshacer();
        const vf = (await import("./pagos/verificacion")).pideVerificar(ret);
        if (vf) return no("Tu banco pide confirmar que eres tú. Confírmalo y seguimos; no se cobró nada todavía.", "Your bank asks you to confirm it is you. Confirm it and we continue; nothing was charged yet.", { tarjeta: true, ...vf });
        await soltarSuelta(ret.pi, retenido);
        return no("Tu banco pide una verificación extra. Prueba con otra tarjeta. No se cobró nada.", "Your bank asks for an extra verification. Try another card. Nothing was charged.", { tarjeta: true });
      }
      await gd.tomar(retenido);
      const D = p.entrega, dir = q.dir, min = Number(m.hora.slice(0, 2)) * 60 + Number(m.hora.slice(3, 5)), listo = m.modo === "delivery" ? new Date(new Date(m.para).getTime() - b.travel_min * 60_000).toISOString() : m.para;
      const drop: DropPref | null = dir ? { drop: "mano", at: Array.isArray(D?.at) ? D.at.filter((x) => ["timbre", "noTimbre", "llamar", "texto"].includes(x)).slice(0, 4) : [], note: String(D?.note ?? "").trim().slice(0, 200) } : null;
      const det = { medida: p.id, ...(dir ? { to: { label: dir.label, street: dir.street, apt: dir.apt, zip: dir.zip, mi: dir.mi, addressId: dir.id }, drop, ext: null, eta: { d1: min, d2: (min + FRANJA_MIN) % 1440 } } : { pickupNote: b.pickup_note ?? null }) };
      const op = (await c.query<{ id: string }>(
        `insert into operations (number, kind, city_id, business_id, user_id, status, stage, mode, scheduled_at, ready_at, subtotal_cents, tax_cents, total_cents, pay_mode, confirmed_at, answered_at, free_quota_month, client_key, is_test, details,
                                 delivery_cents, tip_cents, discount_cents, service_fee_cents, small_order_fee_cents, margin_rule_id)
         values ($1, 'order', $2, $3, $4, 'confirmed', 'accepted', $5, $6::timestamptz, $7::timestamptz, $8, $9, $10, 'app', now(), now(), $11, $12::uuid, $13, $14::jsonb, $15, $16, 0, $17, $18, $19::bigint) returning id::text`,
        [numero, b.city, b.id, userId, m.modo, m.para, listo, K.sub, K.tax, K.total, b.plan === "pro" ? null : b.mes, v.clave, entorno !== "produccion", JSON.stringify(det), K.envio, K.propina, K.cargos.servicio, K.cargos.pequeno, K.regla])).rows[0]!.id;
      await registrarRetencion(c, { opId: op, userId, negocio: b.id, city: b.city, total: K.total, comision: ret.comision, servicio: ret.servicio, r: ret, pm: pm! });
      const ops = [{ g: { es: "Porciones", en: "Servings" }, o: { es: `${m.porciones} porciones`, en: `${m.porciones} servings` }, cents: 0 }, ...(m.sabor ? [{ g: { es: "Sabor", en: "Flavor" }, o: m.sabor, cents: 0 }] : []), ...(m.relleno ? [{ g: { es: "Relleno", en: "Filling" }, o: m.relleno, cents: 0 }] : [])];
      const linea = (await c.query<{ id: string }>(`insert into operation_lines (operation_id, item_id, name, qty, unit_price_cents, line_total_cents, tax_pct, tax_pct_exact, options) values ($1::bigint, null, $2::jsonb, 1, $3, $3, round($4::numeric, 2), $4::numeric, $5::jsonb) returning id::text`,
        [op, JSON.stringify(m.nombre), K.sub, q.tasa, JSON.stringify(ops)])).rows[0]!.id;
      await guardarEncargo(c, { opId: op, userId, lineas: [linea], plan: { para: m.para, listo, prepFrom: m.corte, cancelUntil: m.corte, respondBy: m.corte, negocio: b.id, modo: m.modo, fecha: m.fecha, hora: m.hora, lead: m.lead, efectivo: false, campos: [[]], clase: "encargo" } });
      await c.query(`select medida_pagar($1::uuid, $2::uuid, $3::bigint)`, [p.id, v.clave, op]);
      await c.query(`insert into operation_events (operation_id, kind, actor, actor_id) values ($1::bigint, 'sent', 'user', $2)`, [op, userId]);
      await c.query(`insert into operation_events (operation_id, kind, actor, note) values ($1::bigint, 'accepted', 'system', $2::jsonb)`, [op, JSON.stringify({ es: "Aprobó el precio del negocio", en: "Approved the business’s price" })]);
      await gd.guardar();
      return { ok: true, op, numero };
    } catch (e) {
      await gd.fallo();
      const x = errorMedida(e) ?? ((f) => (f ? { ok: false as const, msg: f } : null))(textoParteFuera(e, "cliente"));
      if (!x) throw e;
      return x;
    } finally { c.release(); }
  }
}
const ISO = (x: string) => `to_char(${x} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`;

/* El pedido de precio del que salió este pedido, o null si es otro encargo. */
export const medidaDe = async (op: string): Promise<string | null> => (await qAcceso<{ id: string }>({ sistema: "medida" }, `select id::text from medidas where operation_id = $1::bigint and estado = 'pagada'`, [op])).rows[0]?.id ?? null;

/* ── Los avisos ── Nunca llevan la idea, la alergia ni lo que se escribieron. */
type DatoAviso = { uid: string; biz: string; negocio: string; cliente: string; nombre: Bi; porciones: number; fecha: string; hora: string; responde: string; cents: number | null; vence: string | null; motivo: string | null; num: string | null };
const datoDe = async (id: string): Promise<DatoAviso | null> => (await qAcceso<DatoAviso>({ sistema: "medida" },
  `select m.user_id::text as uid, m.business_id as biz, b.name as negocio, coalesce(nullif(u.first_name, ''), '') as cliente, m.nombre, m.porciones, m.fecha::text as fecha, to_char(m.para at time zone c.timezone, 'HH24:MI') as hora, to_char(m.respond_by at time zone c.timezone, ${PARED}) as responde,
          p.cents, to_char(least(p.vale_hasta, m.corte) at time zone c.timezone, ${PARED}) as vence, m.cerrada_motivo as motivo, o.number as num
     from medidas m join businesses b on b.id = m.business_id join users u on u.id = m.user_id join cities c on c.id = m.city_id left join operations o on o.id = m.operation_id left join lateral (select * from medida_precios x where x.medida_id = m.id order by x.id desc limit 1) p on true where m.id = $1::uuid`, [id])).rows[0] ?? null;
export async function alCliente(id: string, tpl: "med_precio" | "med_no" | "med_sin" | "med_vence" | "med_cerrada", unaVez: string): Promise<void> {
  const d = await datoDe(id);
  if (d) await (await import("./avisos")).avisar(d.uid, tpl, { negocio: d.negocio, dia: diaTexto(d.fecha), ...(d.cents != null && d.vence ? { monto: usd(d.cents), hasta: momentoTexto(d.vence) } : {}), ...(d.motivo ? { motivo: d.motivo } : {}) }, { href: `/pastel/p/${id}`, ref: ["medida", id], unaVez });
}
export async function alNegocio(id: string, tpl: "biz_med_pide" | "biz_med_cambia" | "biz_med_pago" | "biz_med_vence" | "biz_med_cerrada", unaVez: string): Promise<void> {
  const d = await datoDe(id);
  if (!d) return;
  const { hora12 } = await import("./medida-comun");
  await (await import("./avisos")).avisarNegocio(d.biz, tpl, { cliente: d.cliente || { es: "Un cliente", en: "A customer" }, que: { es: `${d.nombre.es}, ${d.porciones} porciones`, en: `${d.nombre.en || d.nombre.es}, ${d.porciones} servings` }, dia: diaTexto(d.fecha), hora: hora12(d.hora), responde: momentoTexto(d.responde), num: d.num ?? "", ...(d.motivo ? { motivo: d.motivo } : {}) },
    d.num ? { href: `/panel/${d.biz}/hoy?det=ped:${d.num}`, ref: ["order", d.num], unaVez } : { href: `/panel/${d.biz}/pasteles/${id}`, ref: ["medida", id], unaVez });
}

/* ── Los barridos ── Lo que nadie contestó, los precios que vencieron, y vaciar lo personal de lo que no se pagó. Cada uno por su cuenta: uno que falla no frena a los demás. */
export async function barrerMedidas(): Promise<number> {
  const U = await import("./barrido-uno"), B = new U.Fallos("medidas");
  let n = 0;
  const L = (await qAcceso<{ id: string; estado: string; version: number }>({ sistema: "medida" }, `select id::text, estado, version from medidas m where estado = 'pidiendo' and respond_by <= now() or estado = 'precio' and not exists (select 1 from medida_precio_vigente(m.id)) order by respond_by, m.id limit 200`)).rows;
  await U.porTandas(B, 200, async (vistos) => L.filter((x) => !vistos.includes(x.id)), (x) => x.id, async (x) => {
    const st = x.estado === "pidiendo" ? "sin_respuesta" : "vencida";
    // Se vuelve a mirar con la fila tomada: el negocio puso precio, o la persona pagó, mientras tanto.
    const hecho = await txAcceso({ sistema: "medida" }, async (c) => {
      await c.query(`select 1 from medidas where id = $1::uuid for update`, [x.id]);
      return (await c.query(`update medidas set estado = $2 where id = $1::uuid and version = $3 and (estado = 'pidiendo' and $2 = 'sin_respuesta' and respond_by <= clock_timestamp() or estado = 'precio' and $2 = 'vencida' and not exists (select 1 from medida_precio_vigente($1::uuid)))`, [x.id, st, x.version])).rowCount;
    });
    if (!hecho) return;
    n++;
    await alCliente(x.id, st === "vencida" ? "med_vence" : "med_sin", `${st}:${x.id}:${x.version}`);
    if (st === "sin_respuesta") await alNegocio(x.id, "biz_med_vence", `biz_med_vence:${x.id}:${x.version}`);
  });
  B.fin();
  return n;
}
export async function vaciarMedidas(): Promise<number> {
  const U = await import("./barrido-uno"), B = new U.Fallos("medidasVaciar"), { mediosListos } = await import("./medios");
  const viejos = (await qAcceso<{ id: string }>({ sistema: "medida" },
    // Todo o nada: si la idea se vacía, sus fotos salen con ella.
    `with v as (update medida_datos d set idea = null, alergenos = null, alergia_nota = null, incluye = null, mensaje = null, vaciado_at = now() from medidas m
      where m.id = d.medida_id and d.vaciado_at is null and m.estado not in ('pidiendo', 'precio', 'pagada') and m.cerrada_at < now() - make_interval(days => cfg_int('retener_medida_dias')) returning m.id),
     f as (update medida_fotos x set quitada_at = now() from v where x.medida_id = v.id and x.quitada_at is null returning 1) select v.id::text as id from v`)).rows;
  if (mediosListos()) {
    const { borrarConVariantes } = await import("./fotos-privadas"), { conFotoLibre } = await import("./foto-libre");
    // Las fotos que ya no están en ningún pedido de precio (las quitó, o se vació): el archivo sale del almacén.
    await U.porTandas(B, 50, async (vistos) => (await qAcceso<{ id: string; url: string; w: number | null; var_widths: number[] | null }>({ sistema: "medida" },
      `select m.id::text, m.url, m.w, m.var_widths from media m where m.owner_kind = 'medida' and m.purged_at is null and m.private and not foto_se_queda(m.id) and not exists (select 1 from medida_fotos x where x.media_id = m.id and x.quitada_at is null) and not (m.id = any($1::uuid[])) order by m.created_at, m.id limit 50`, [vistos])).rows,
    (m) => m.id, async (m) => { await conFotoLibre(m.id, async () => {
      const { llavePrivada } = await import("./fotos-privadas");
      await borrarConVariantes(llavePrivada(m.id), m.w, m.var_widths);
      await db().query(`update media set purged_at = now(), status = 'removed', removed_reason = 'sin_usar', removed_at = now() where id = $1::uuid and owner_kind = 'medida' and purged_at is null`, [m.id]);
    }); });
  }
  B.fin();
  return viejos.length;
}
