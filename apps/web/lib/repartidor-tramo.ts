import "server-only";
import { cfgSql } from "./config";
import { db } from "./db";
import { llamadaDisponible, type Papel } from "./llamada";
import { moverTramo } from "./reparto-envios";

/* 9w-12i1 · El viaje del repartidor en la puerta (plan repartidor-envios-mandao.md §3.6; revisión de seguridad 9w-12, B6; migración 0290). Lo decide la
   base: aquí solo se llama y se dice en palabras lo que respondió.
   · Escribir desde el viaje: SOLO frases fijas (sin texto libre: nada de teléfonos), a quien tiene la app del otro lado (quien pidió el Mandao o el
     negocio del Envío), con su tope por viaje (tramo_escribir). Cada mensaje queda como intento de contacto (delivery_leg_contacts), igual que «Llamar»
     (masked_calls, lib/llamada.ts).
   · «Nadie recibe» exige 5 minutos en la puerta y un intento desde «Llegué»; «Llegué al lugar», «Llegué», «Nadie recibe» y «Devuelto» exigen al
     independiente su punto fresco cerca del lugar (tramo_mover). enPalabrasTramo da esos «no» en palabras.
   · «Nadie en el origen»: de vuelta y tampoco hay nadie, se deja en la puerta del origen con la foto, el tramo queda «Devuelto» y se abre la incidencia
     del equipo (tramo_nadie_origen). El dinero es el de cualquier «Devuelto» (lo cobrado de la vuelta queda; una persona decide). */
type Bi = { es: string; en: string };
type Res = { ok: true } | { ok: false; msg: Bi };
const no = (es: string, en: string): { ok: false; msg: Bi } => ({ ok: false, msg: { es, en } });
const ID = /^\d{1,18}$/, UUIDRE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type FraseTramo = "afuera" | "puerta" | "direccion" | "cinco" | "nadie";
export const FRASES_TRAMO: Record<FraseTramo, Bi> = {
  afuera: { es: "Llegué, estoy afuera.", en: "I'm here, I'm outside." },
  puerta: { es: "Estoy en la puerta, ¿me abres?", en: "I'm at the door, can you open?" },
  direccion: { es: "No encuentro la dirección.", en: "I can't find the address." },
  cinco: { es: "Llego en unos 5 minutos.", en: "About 5 minutes out." },
  nadie: { es: "Nadie abre. Espero unos minutos.", en: "No one is answering. I'll wait a few minutes." },
};
/* Las frases de cada paso (la base acepta cualquiera de la lista en esos pasos; la pantalla ofrece las que tienen sentido). */
export const FRASES_DEL_PASO: Partial<Record<string, FraseTramo[]>> = {
  at_pickup: ["afuera", "puerta", "direccion"], picked_up: ["cinco", "direccion"], at_dropoff: ["afuera", "puerta", "nadie", "direccion"], returning: ["cinco", "afuera", "nadie"],
};
const esFrase = (k: unknown): k is FraseTramo => typeof k === "string" && k in FRASES_TRAMO;

/* Lo que la base dice de la geocerca, el intento y los mensajes, en palabras (ES/EN). Lo desconocido: null (quien llama lo relanza o usa su propio texto). */
export function enPalabrasTramo(e: unknown): Bi | null {
  const t = String((e as { message?: string })?.message ?? e);
  const lejos = /^tramo: lejos del lugar \((\d+) m\)/.exec(t);
  if (lejos) return { es: `Estás lejos del lugar. Acércate a menos de ${lejos[1]} m y tócalo otra vez.`, en: `You're too far from the place. Get within ${lejos[1]} m and tap it again.` };
  const M: [RegExp, string, string][] = [
    [/^tramo: sin tu ubicación/, "Necesitamos tu ubicación para este paso. Conéctate, activa la ubicación del teléfono y tócalo otra vez.", "We need your location for this step. Go online, turn on your phone's location and tap it again."],
    [/^tramo: falta un intento de contacto/, "Primero escríbele o llámale desde esta pantalla (la llamada cuenta cuando marcas el número que te damos, a quien recibe): así queda el intento.", "First message or call them from this screen (a call counts once you dial the number we give you, to whoever receives): that records the attempt."],
    [/^tramo: tope de mensajes/, "Ya mandaste los mensajes de este viaje. Llama o usa «Problema».", "You already sent this trip's messages. Call or use \"Problem\"."],
    [/^tramo: ahora no se escribe/, "En este paso ya no se manda mensaje.", "Messages can't be sent at this step."],
    [/^tramo: se espera 5 minutos/, "Espera 5 minutos antes de volver con lo que llevas.", "Wait 5 minutes before taking it back."],
    [/^tramo: «Devuelto» exige la foto/, "Toma la foto al devolverlo.", "Take the photo when you return it."],
    [/^tramo: el repartidor solo se niega al recoger/, "Solo puedes negarte a recoger cuando ya llegaste a la recogida y antes de tocar «Recogí».", "You can only refuse to pick up once you are at the pickup and before tapping \"Picked up\"."],
    [/^tramo: ya terminó/, "Ese viaje ya terminó.", "That trip already ended."],
    [/^tramo: paso inválido/, "Ese paso ya no se puede dar.", "That step can't be taken anymore."],
    [/^tramo: (?:ese viaje no es tuyo|no existe)/, "Ese viaje no existe.", "That trip doesn't exist."],
    [/^despacho: ya no puedes mover este viaje/, "Tu cuenta de repartidor ya no puede seguir con este viaje: soporte te llama para terminarlo.", "Your driver account can no longer continue this trip: support will call you to finish it."],
  ];
  for (const [re, es, en] of M) if (re.test(t)) return { es, en };
  return null;
}

/* 9w-12j4 · Los «no» de DISTANCIA (lejos del lugar, sin su ubicación): se arreglan yendo al lugar y tocando otra vez. La app guarda así un «Llegué» que se envió ya
   lejos (en vez de descartarlo) y ofrece reintentar allí. Lo decide el servidor sobre el texto de la base, no la pantalla sobre el texto en palabras. */
export function esPorDistancia(e: unknown): boolean {
  return /^tramo: (?:lejos del lugar|sin tu ubicación)/.test(String((e as { message?: string })?.message ?? e));
}

/* Escribir desde el viaje (una frase fija). Le llega a quien tiene la app del otro lado; el aviso nunca deshace el mensaje (ya es el intento). */
export async function escribirTramo(userId: string, legId: string, kind: string): Promise<Res> {
  if (!UUIDRE.test(String(userId)) || !ID.test(String(legId))) return no("Ese viaje no existe.", "That trip doesn't exist.");
  if (!esFrase(kind)) return no("Elige qué decirle.", "Choose what to say.");
  let r: { to_role: "requester" | "business"; uid: string | null; negocio: string | null; numero: string; rep: string | null } | undefined;
  try {
    r = (await db().query<{ to_role: "requester" | "business"; uid: string | null; negocio: string | null; numero: string; rep: string | null }>(
      `select e.to_role, e.uid::text, e.negocio, e.numero,
              (select split_part(d.display_name, ' ', 1) from delivery_legs l join delivery_drivers d on d.id = l.driver_id where l.id = $1::bigint) as rep
         from tramo_escribir($1::bigint, $2::uuid, $3) e`, [legId, userId, kind])).rows[0];
  } catch (e) {
    const m = enPalabrasTramo(e);
    if (m) return { ok: false, msg: m };
    throw e;
  }
  if (!r) return no("Ese viaje no existe.", "That trip doesn't exist.");
  const f = FRASES_TRAMO[kind], vars = { repartidor: { es: r.rep || "Tu repartidor", en: r.rep || "Your driver" }, numero: r.numero, texto: f.es, texto_en: f.en };
  const A = await import("./avisos");
  if (r.to_role === "requester" && r.uid) await A.avisar(r.uid, "mandao_rep_msg", vars, { href: `/mandao?n=${r.numero}`, ref: ["leg", String(legId)] }).catch(() => undefined);
  else if (r.to_role === "business" && r.negocio) await A.avisarNegocio(r.negocio, "biz_env_rep_msg", vars, { href: `/panel/${r.negocio}/hoy`, ref: ["leg", String(legId)] }).catch(() => undefined);
  return { ok: true };
}

/* «Nadie en el origen»: la base cierra el tramo como «Devuelto» (con la foto, la geocerca y el intento) y abre la incidencia; aquí, la cola del equipo
   (alta) y el aviso a quien pidió (o al negocio), una vez. Lo que sigue al «Devuelto» (cobrar la vuelta, el libro) lo hace quien llama, como en «Devuelto». */
export async function nadieEnOrigen(userId: string, legId: string): Promise<Res> {
  if (!UUIDRE.test(String(userId)) || !ID.test(String(legId))) return no("Ese viaje no existe.", "That trip doesn't exist.");
  let inc: string | null = null;
  try {
    inc = (await db().query<{ i: string | null }>(`select tramo_nadie_origen($1::bigint, $2::uuid)::text as i`, [legId, userId])).rows[0]?.i ?? null;
  } catch (e) {
    const m = enPalabrasTramo(e);
    if (m) { await anotarFueraDeZona(userId, legId, "returned", e); return { ok: false, msg: m }; }   // 9w-12m2 · un «lejos» o «sin ubicación» queda anotado para el equipo
    throw e;
  }
  // 9w-12j4 · Si la incidencia no llega a la cola, se dice en el registro del servidor (como los demás pasos del reparto): el tramo ya quedó «Devuelto» y no se deshace.
  if (inc) await (await import("./repartidor-admin")).incidenciaACola(inc, true).catch((x) => console.error(`[reparto] nadie en el origen, tramo ${legId}: la incidencia ${inc} no llegó a la cola: ${String((x as Error)?.message ?? x).slice(0, 200)}`));
  // El tramo YA quedó «Devuelto»: si esta lectura falla, el aviso se pierde pero no se lanza (quien llama sigue con lo de cualquier «Devuelto»: la vuelta y el libro).
  const x = (await db().query<{ uid: string; negocio: string | null; numero: string; servicio: string }>(
    `select s.requested_by::text as uid, s.business_id as negocio, o.number as numero, s.service as servicio
       from delivery_legs l join shipments s on s.operation_id = l.operation_id join operations o on o.id = l.operation_id where l.id = $1::bigint`, [legId]).catch(() => null))?.rows[0];
  if (x) {
    const A = await import("./avisos");
    if (x.servicio === "mandao") await A.avisar(x.uid, "mandao_nadie_origen", { numero: x.numero }, { href: `/mandao?n=${x.numero}`, ref: ["leg", String(legId)], unaVez: `nadie-origen:${legId}` }).catch(() => undefined);
    else if (x.negocio) await A.avisarNegocio(x.negocio, "biz_env_nadie_origen", { numero: x.numero }, { href: `/panel/${x.negocio}/hoy`, ref: ["leg", String(legId)], unaVez: `nadie-origen:${legId}` }).catch(() => undefined);
  }
  return { ok: true };
}

/* 9w-12k3 (auditoría de 9w, B-2; plan §3.8) · «No puedo recogerlo»: ya en la recogida («Llegué al lugar») el repartidor se niega a llevar algo prohibido o abierto, con
   su motivo (de 3 a 120 letras). La base solo lo deja desde «at_pickup» y de su propio tramo (tramo_mover: «cancelled» del papel «driver»); el envío queda cancelado
   (la ida no se entregó: la vuelta programada se cancela sola), se SUELTA lo retenido de todos sus tramos (sinRepartidorDetalle, con el candado del tramo; la red del
   barrido, canceladosPorSoltar, lo reintenta) y se abre la incidencia del equipo (cola «entrega», prioridad alta) para que una persona decida lo que sigue. A
   quien lo pidió (o al negocio) se le dice, sin cobrarle nada. El pago al repartidor «de una cancelación» (§3.8) NO se hace solo: lo decide el equipo desde la
   incidencia (queda en LAUNCH). El paso ya hecho no se deshace si lo de después falla: se dice en el registro del servidor. */
export async function negarseARecoger(userId: string, legId: string, motivo: string): Promise<Res> {
  if (!UUIDRE.test(String(userId)) || !ID.test(String(legId))) return no("Ese viaje no existe.", "That trip doesn't exist.");
  const nota = String(motivo ?? "").replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim().slice(0, 120);
  if (nota.length < 3) return no("Escribe por qué no puedes recogerlo.", "Write why you can't pick it up.");
  const x = (await db().query<{ op: string; uid: string; negocio: string | null; numero: string; servicio: string; ciudad: string; drv: string; nombre: string | null; estado: string; seq: number; legs: string[] }>(
    `select l.operation_id::text as op, s.requested_by::text as uid, s.business_id as negocio, o.number as numero, s.service as servicio, l.city_id as ciudad,
            l.driver_id::text as drv, d.display_name as nombre, l.status as estado, l.seq as seq,
            array(select x.id::text from delivery_legs x where x.operation_id = l.operation_id order by x.seq) as legs
       from delivery_legs l join delivery_drivers d on d.id = l.driver_id join shipments s on s.operation_id = l.operation_id join operations o on o.id = l.operation_id
      where l.id = $1::bigint and d.user_id = $2::uuid`, [legId, userId])).rows[0];
  if (!x) return no("Ese viaje no existe.", "That trip doesn't exist.");
  // Solo en la recogida: antes (aceptado) se suelta el viaje; después de «Recogí» ya no se niega (la base lo exige igual: tramo_mover; esto solo lo dice en palabras).
  if (x.estado !== "at_pickup") return ["accepted", "searching", "offered"].includes(x.estado)
    ? no("Solo puedes negarte cuando ya llegaste a la recogida. Si no vas a ir, suelta el viaje.", "You can only refuse once you are at the pickup. If you are not going, release the trip.")
    : no("Ya lo recogiste o el viaje ya terminó: ya no puedes negarte. Si hay un problema, usa «Problema».", "You already picked it up or the trip ended: you can no longer refuse. If there is a problem, use \"Problem\".");
  // Revisión Opus de 9w-12k3 · Solo en la ida (tramo 1): en la vuelta la ida ya se entregó y se cobró; cancelarla aquí diría «no se cobró nada» y soltaría lo
  // del primer repartidor. 9w-12m2 · Se deja el rechazo (no es seguro cancelar una vuelta con la ida ya cobrada) y se dice la verdad: qué pasó con la ida, qué pasa
  // con la vuelta y qué hacer. La vuelta usa «Problema» (lo decide el equipo).
  if (Number(x.seq) !== 1) return no("Esto es la vuelta: la ida ya se entregó y se cobró, y desde aquí no se cancela. Toca «Problema» y cuéntale a soporte por qué no puedes recogerlo: ellos deciden qué pasa con la vuelta.",
    "This is the return trip: the first leg was already delivered and charged, and it can't be canceled from here. Tap \"Problem\" and tell support why you can't pick it up: they decide what happens with the return.");
  let r: Awaited<ReturnType<typeof moverTramo>>;
  try { r = await moverTramo({ userId, papel: "driver" }, legId, "cancelled", { nota: `No pudo recogerlo: ${nota}` }); }
  catch (e) { const m = enPalabrasTramo(e); if (m) return { ok: false, msg: m }; throw e; }
  if (!r.ok) return r;
  // De aquí en adelante el tramo YA quedó cancelado: nada de esto se deshace ni se lanza.
  const falla = (que: string) => (e: unknown) => { console.error(`[reparto] negarse ${legId}: ${que}: ${String((e as Error)?.message ?? e).slice(0, 200)}`); return undefined; };
  const { soltarTramoConCandado, SOLTAR_ESPERA_WEB_MS } = await import("./repartidor-ofertas");
  // Solo lo de los tramos que la base dejó cancelados (este y la vuelta en cascada): nunca lo de un tramo entregado (revisión Opus de 9w-12k3).
  const cancelados = (await db().query<{ id: string }>(`select id::text from delivery_legs where operation_id = $1::bigint and status = 'cancelled' order by seq`, [x.op]).catch(falla("tramos cancelados")))?.rows.map((t) => t.id) ?? [String(legId)];
  for (const t of cancelados) await soltarTramoConCandado(t, { esperaMs: SOLTAR_ESPERA_WEB_MS }).catch(falla(`soltar ${t}`));
  const quien = x.nombre?.trim() || "El repartidor";
  const inc = await db().query<{ id: string }>(
    `insert into delivery_incidents (operation_id, driver_user, driver_id, business_id, city_id, kind, note)
     values ($1::bigint, $2::uuid, $3::bigint, $4, $5, 'otro', $6::jsonb)
     on conflict (operation_id, kind) where operation_id is not null and status = 'open' do update
       set note = jsonb_build_object('es', coalesce(delivery_incidents.note->>'es' || E'\\n', '') || (excluded.note->>'es'), 'en', coalesce(delivery_incidents.note->>'en' || E'\\n', '') || (excluded.note->>'en'))
     returning id::text`,
    [x.op, userId, x.drv, x.negocio, x.ciudad, JSON.stringify({
      es: `${quien} no recogió el envío ${x.numero}: ${nota}. El envío quedó cancelado y lo retenido se soltó (no se cobró). Habla con quien lo pidió y decide si el repartidor recibe el pago de una cancelación.`,
      en: `${quien} did not pick up delivery ${x.numero}: ${nota}. The delivery was canceled and the hold released (no charge). Talk to whoever requested it and decide whether the driver gets a cancellation payment.` })]).catch(falla("incidencia"));
  // 9w-12m2 · Si la operación ya tenía una incidencia «otro» abierta, el motivo se SUMA a su nota (como 0296 en «Nadie en el origen»); la anterior no se pierde.
  const incId = inc?.rows[0]?.id ?? (await db().query<{ id: string }>(`select id::text from delivery_incidents where operation_id = $1::bigint and kind = 'otro' and status = 'open'`, [x.op]).catch(falla("incidencia abierta")))?.rows[0]?.id;
  if (incId) await (await import("./repartidor-admin")).incidenciaACola(incId, true).catch(falla("cola"));
  const A = await import("./avisos");
  if (x.servicio === "mandao") {
    const cargo = { es: "No se te cobró nada: el repartidor no pudo recoger lo que mandabas. Pídelo otra vez cuando quieras.", en: "You were not charged: the driver could not pick up what you were sending. Order it again whenever you like." };
    await A.avisar(x.uid, "mandao_cancelado", { numero: x.numero, cargo }, { href: `/mandao?n=${x.numero}`, ref: ["leg", String(legId)], unaVez: `negarse:${legId}` }).catch(falla("aviso"));
  } else if (x.negocio) {
    await A.avisarNegocio(x.negocio, "biz_env_no_recogido", { numero: x.numero }, { href: `/panel/${x.negocio}/hoy`, ref: ["leg", String(legId)], unaVez: `negarse:${legId}` }).catch(falla("aviso"));
  }
  return { ok: true };
}

/* Lo que la pantalla del viaje necesita para el contacto: los intentos desde que llegó a la puerta («Llegué») o desde que empezó la vuelta (los cuenta la
   MISMA función de la base que los exige, tramo_intentos, 0296: los mensajes fijos y las llamadas que de verdad se marcaron a quien recibe en ese lugar; tocar
   «Llamar» sin marcar no cuenta), cuántos mensajes le quedan y a quién puede llamar con número oculto (vacío = sin «Llamar»). Solo del tramo SUYO. */
export type Contacto = { intentos: number; quedan: number; llamar: Papel[] };
export async function contactoDelViaje(userId: string, legId: string): Promise<Contacto> {
  const vacio: Contacto = { intentos: 0, quedan: 0, llamar: [] };
  if (!UUIDRE.test(String(userId)) || !ID.test(String(legId))) return vacio;
  const r = (await db().query<{ intentos: number; quedan: number; estado: string }>(
    `select l.status as estado,
            tramo_intentos(l.id, x.desde) as intentos,
            greatest(0, ${cfgSql("tramo_mensajes_max")} - (select count(*)::int from delivery_leg_contacts c where c.leg_id = l.id)) as quedan
       from delivery_legs l join delivery_drivers d on d.id = l.driver_id
       cross join lateral (select case l.status when 'at_dropoff' then l.at_dropoff_at else l.status_at end as desde) x
      where l.id = $1::bigint and d.user_id = $2::uuid`, [legId, userId])).rows[0];
  if (!r) return vacio;
  const llamar = ["accepted", "at_pickup", "picked_up", "at_dropoff", "returning"].includes(r.estado) ? await llamadaDisponible({ userId }, legId).catch(() => [] as Papel[]) : [];
  // El intento que la base exige nunca se queda sin mensaje (tramo_escribir): en la puerta o de vuelta, sin intento todavía, queda uno aunque el tope esté lleno.
  const quedan = r.quedan === 0 && r.intentos === 0 && (r.estado === "at_dropoff" || r.estado === "returning") ? 1 : r.quedan;
  return { intentos: r.intentos, quedan, llamar: llamar.filter((p) => p !== "driver") };
}

/* 9w-12m2 · Un intento de «Llegué» / «Nadie recibe» / «Devuelto» que la geocerca rechazó (lejos del lugar o sin su ubicación) se anota para el Super Admin
   (delivery_geo_fallos, 0301: solo inserción; SIN posición ni distancia, solo la clase, el paso y el radio que regía). La base rechaza con una excepción que
   deshace lo que ella escribiera, por eso lo anota la app, aparte, después. Nunca lanza ni cambia lo que se le dice al repartidor. Solo su tramo (la base lo exige). */
const PASO_GEO: Record<string, string> = { at_pickup: "at_pickup", at_dropoff: "at_dropoff", returning: "returning", returned: "returned" };
export async function anotarFueraDeZona(userId: string, legId: string, paso: string, e: unknown): Promise<void> {
  try {
    if (!UUIDRE.test(String(userId)) || !ID.test(String(legId)) || !PASO_GEO[paso]) return;
    const t = String((e as { message?: string })?.message ?? e);
    const lejos = /^tramo: lejos del lugar \((\d+) m\)/.exec(t);
    const razon = lejos ? "lejos" : /^tramo: sin tu ubicación/.test(t) ? "sin_ubicacion" : null;
    if (!razon) return;
    await db().query(`select tramo_anotar_fuera($1::bigint, $2::uuid, $3, $4, $5::integer)`, [legId, userId, PASO_GEO[paso], razon, lejos ? Number(lejos[1]) : null]);
  } catch (err) { console.error(`[reparto] anotar fuera de zona ${legId}: ${String((err as Error)?.message ?? err).slice(0, 200)}`); }
}

/* 9w-12m2 (A-2) · Lo que el repartidor ve de su calificación en el Mandao: el promedio, cuántas y las últimas 10 (el número del Mandao, las estrellas y el día).
   NUNCA la nota escrita ni quién calificó (puede traer datos de esa persona). Solo lo suyo: mandao_orders.rated_driver es él. */
export type MiCalificacion = { promedio: number | null; n: number; ultimas: { numero: string; estrellas: number; en: string }[] };
export async function miCalificacion(userId: string): Promise<MiCalificacion> {
  const vacio: MiCalificacion = { promedio: null, n: 0, ultimas: [] };
  if (!UUIDRE.test(String(userId))) return vacio;
  const [r, u] = await Promise.all([
    db().query<{ promedio: string | null; n: number }>(`select round(avg(m.stars)::numeric, 1)::text as promedio, count(*)::int as n from mandao_orders m where m.rated_driver = $1::uuid and m.stars is not null`, [userId]),
    db().query<{ numero: string; estrellas: number; en: string }>(
      `select o.number as numero, m.stars::int as estrellas, to_char(m.rated_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as en
         from mandao_orders m join operations o on o.id = m.operation_id where m.rated_driver = $1::uuid and m.stars is not null order by m.rated_at desc, m.operation_id desc limit 10`, [userId])]);
  const f = r.rows[0];
  return f && f.n > 0 ? { promedio: f.promedio == null ? null : Number(f.promedio), n: f.n, ultimas: u.rows } : vacio;
}
