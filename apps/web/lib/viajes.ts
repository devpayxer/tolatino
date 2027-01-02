import "server-only";
import { yaEraDeOtro } from "./de-quien";
import { soloCobros, type VarsNegocio } from "./aviso-dinero";
import { cerrarLlave, llaveCambiada } from "./llave-servidor"; // Seguridad · S-65
import { VE_LA_CASA } from "./lugar-pedido";
import { CONTROL_OK, CON_PRECIO_CATALOGO } from "./visible-publico";
import { negocioSeFue, sinParte, textoParteFuera } from "./partes-vivas";
import { atiendeEnDestino, SIN_PERMISO_AHI } from "./estado-cliente";
import type { PoolClient } from "pg";
import { sinCobro } from "./encendido-pendiente";
import { contexto } from "./citas";
import { alertarCapturaTarde, capturaSinRespuesta, cobrarOperacion, comision, devolucionesDe, devolverAlCancelar, reclamarAvisoCobro, registrarRetencion, soltarOtroMonto, soltarRetencion, type Retenida } from "./cobros";
import { cobrarYDecir, porDecir } from "./cobro-dicho";
import { guardia } from "./guardia-retencion";
import { alNoRetener, pagoDicho } from "./deposito-comun";
import { avisarSuDinero, dicho, llaveSalida, saldar, seDebe } from "./devolucion-sola";
import { contar, dineroAlCancelar, dineroAlCancelarCliente, dineroAlNegocio, faltaCobros, pideSoltarSi, sinDevoluciones, soltadaO, usdTxt, vistaDevuelta, vistaSoltada, type DevCancelar, type DevCuenta, type ReglaTarde, type Soltada, type SoltadaVista } from "./devolucion-cancelar";
import { cifrar } from "./cifrado";
import { cargoVisto, montoVisto } from "./monto-visto";
import { db, tx } from "./db";
import { AHORA_PIDE } from "./cuenta-activa";
import { hayAcceso, ponerAcceso, qAcceso, txAcceso, type Acceso } from "./acceso-db";
import { cfgSql, valor } from "./config";
import { destinatarioDe, fotosDe, precioDe, type Precio } from "./envios";
import { pasarela } from "./pagos/pasarela";
import { PAUSA_COT } from "./modulo-pausa";
import { bancoPide } from "./pagos/verificacion";
import { kindTrans, salidasDe } from "./transporte";
import type { Bi, SvcTrans } from "./transporte-comun";
import { articuloALaVista, estadoEscrito, permisoViaje, sinPermiso, type PermisoViaje } from "./viaje-permiso";
import { enteroONulo } from "./llave-sql";
import { apartarCupoGratis, sinCupo, viajesEnLinea } from "./viajes-gratis";
import { precioCambio } from "./total-servicio";
import { direccionCita } from "./lugar-auto";
import { tarjetaParaCobrar } from "./tarjeta-viva";
import { cambioAbierto, type CambioV } from "./viajes-cambio-leer";
import { alCancelarViaje, alEquipo, cancelarEntero, candadoViaje, cerrarViaje, devolverEntero, SALIDA_VIAJE_SQL, type AvisosViaje, type RelojViaje, type SalidaViaje } from "./viajes-salidas";

/* Reservar un viaje (Fase 4 · 4y-1 · fase4-fiestas-transporte.md §3 y §4y · neg-trans-flow.js).
   - Un viaje es una operación `trip` (V-9101…). El TOTAL cerrado (asientos × precio + niños × precio de niño + maletas extra, o el
     precio del vehículo) se RETIENE al reservar y se COBRA cuando el negocio confirma. Si no confirma, propone otra salida que no
     aceptas o no contesta a tiempo, se libera completo.
   - Los asientos van en run_seats y trip_runs.seats_booked es su suma: todo lo que toca una salida va con el candado
     «salida:{id}» y en la misma transacción, así nadie vende un asiento que no queda.
   - 23 dic (TR-1) · Qué pasa si se cancela, «no ha llegado», quién cancela devolviendo todo y qué hace el reloj: lib/viajes-salidas.ts.
   - Cancelar (cliente): sin confirmar → se libera; confirmado y faltan 24 h o más → devolución completa; menos → se cobra la mitad
     (la otra mitad vuelve; redondeo a favor del cliente). Si el negocio cancela la salida: devolución completa a cada pasajero.
   - Pasos de la salida: va tarde (aviso a todos) · salió · llegó (el viaje queda terminado).
   - 4y-2 · Envío de caja: cuántas cajas (1–4) × precio, recogida en tu dirección de la zona, DESTINATARIO cifrado en op_private
     (nunca en operations, avisos ni vistas públicas) y «Lo que no se puede mandar» aceptado; se retiene y se cobra igual que un
     viaje. Pasos del envío (lib/envios.ts): recogida hecha · salió del almacén con rastreo · entregada.
   - 4y-2 · Mudanza (cotiza): fotos (1–6, privadas), recogida y destino; hoy $0. El negocio manda el precio cerrado (vale 48 h); al
     aceptarlo se retiene y se cobra (lib/envios.ts). */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/, ID = /^\d{1,18}$/;
export const NUM_V = /^V-\d{1,10}$/;
export const HORAS_PRIV = Array.from({ length: 18 }, (_, i) => (i + 5) * 60); // vehículo completo: 5 AM – 10 PM
export const DIAS_VIAJE = 7; // hoy y los 6 días siguientes (DN L12)
/* 25 nov (revisión de 00ac9b7) · El monto de los avisos del viaje como el de lo que pasó con el dinero (devolucion-cancelar › usdTxt: «$22.50»): antes «$22.5»
   y «$22.50» en el mismo aviso. */
const money = usdTxt;
const no = (es: string, en: string, extra?: Record<string, true>) => ({ ok: false as const, msg: { es, en } as Bi, ...extra });
export const horaL = (m: number) => `${Math.floor(m / 60) % 12 || 12}:${String(m % 60).padStart(2, "0")} ${m < 720 ? "AM" : "PM"}`;
type Q = PoolClient | ReturnType<typeof db>;

/* Lo que se cobra (el servidor; la pantalla muestra lo mismo con la misma regla). */
export function calcularViaje(s: Pick<SvcTrans, "k" | "cents" | "child" | "gratis">, q: { adults?: number; kids?: number; bagsExtra?: number; boxes?: number }, extraBag: number | null) {
  if (s.k === "caja") { const boxes = Math.max(1, Math.min(4, Math.round(Number(q.boxes) || 1))); return { seats: 0, adults: 1, kids: 0, bags: 0, boxes, tot: boxes * s.cents }; }
  if (s.k === "cotiza") return { seats: 0, adults: 1, kids: 0, bags: 0, boxes: 0, tot: 0 }; // el precio cerrado llega después, con las fotos
  if (s.k === "asiento") {
    const adults = Math.max(0, Math.round(Number(q.adults) || 0)), kids = Math.max(0, Math.round(Number(q.kids) || 0)), bags = extraBag == null || s.gratis ? 0 : Math.max(0, Math.min(6, Math.round(Number(q.bagsExtra) || 0)));
    return { seats: adults + kids, adults, kids, bags, boxes: 0, tot: adults * s.cents + kids * (s.child ?? s.cents) + bags * (extraBag ?? 0) };
  }
  return { seats: 0, adults: Math.max(1, Math.round(Number(q.adults) || 1)), kids: 0, bags: 0, boxes: 0, tot: s.cents };
}

type SvcV = SvcTrans & { dur: number };
async function servicio(c: Q, negocio: string, id: string): Promise<SvcV | null> {
  if (!ID.test(id)) return null;
  return (await c.query<SvcV>(
    `select i.id::text, i.section_id::text as sec, i.name, ('{"es":"","en":""}'::jsonb || coalesce(i.descr, '{}')) as desc, i.price_cents as cents, i.svc_kind as k, i.is_free as gratis,
            coalesce((select array_agg(x::int order by x::int) from jsonb_array_elements_text(coalesce(i.svc_attrs->'sal', '[]'::jsonb)) x), '{}') as sal,
            (i.svc_attrs->>'pax')::int as pax, (i.svc_attrs->>'child')::int as child, i.svc_attrs->'to' as "to", i.svc_attrs->'from' as "from", (i.svc_attrs->>'dmin')::int as dmin,
            (i.svc_attrs->>'wait')::int as wait, coalesce(i.svc_attrs->'inc', '[]'::jsonb) as inc, i.photos[1] as foto, null::jsonb as prox, coalesce((i.svc_attrs->>'dmin')::int, 60) as dur
       from items i where i.id = $1::bigint and i.business_id = $2 and i.module = 'svc' and i.removed_at is null and i.sell and i.status = 'live' and i.svc_kind in ('asiento', 'priv', 'caja', 'cotiza') and ${CONTROL_OK("i")} and ${CON_PRECIO_CATALOGO("i")}`, [id, negocio])).rows[0] ?? null;
}
async function ajustes(c: Q, negocio: string) {
  const s = (await c.query<{ bags: number; extra: number | null; nino: boolean }>(`select bags_included as bags, extra_bag_cents as extra, child_seat as nino from trans_settings where business_id = $1`, [negocio])).rows[0];
  return { bags: s?.bags ?? 2, extra: s?.extra ?? null, nino: !!s?.nino };
}

/* ── El Booking (APP-NEG-TRANS-RESERVA) ── */
export type DiaViaje = { ymd: string; salidas: { run: string; m: number; quedan: number; libre: boolean }[] };
export type BookingViaje = {
  negocio: { id: string; nombre: string; foto: string | null; ciudad: string; estado: string; direccion: string | null; alConfirmar: boolean }; svc: SvcV; hoy: string; dias: DiaViaje[];
  aj: { bags: number; extra: number | null; nino: boolean }; enApp: boolean; booking: boolean; zone: number | null; dirs: { id: string; t: string; enZona: boolean; def: boolean }[];
};
export async function bookingViaje(negocio: string, svcId: string, userId: string | null): Promise<BookingViaje | null> {
  const c = db(), x = sinCobro("viajes", await contexto(c, negocio, ["NEG-TRANS"]));
  if (!x) return null;
  const s = await servicio(c, negocio, svcId);
  if (!s) return null;
  const b = (await c.query<{ zone: number | null; ciudad: string; estado: string }>(`select b.service_radius_mi as zone, ci.name as ciudad, ci.state as estado from businesses b join cities ci on ci.id = b.city_id where b.id = $1`, [negocio])).rows[0]!;
  const dias: DiaViaje[] = []; let conPermiso = false;
  for (let i = 0; i < DIAS_VIAJE; i++) {
    const ymd = (await c.query<{ d: string }>(`select ($1::date + $2::int)::text as d`, [x.hoy, i])).rows[0]!.d;
    if (s.k === "asiento") {
      const L = (await salidasDe(negocio, ymd)).filter((r) => r.item === s.id);
      dias.push({ ymd, salidas: L.map((r) => ({ run: r.run, m: r.m, quedan: r.quedan, libre: r.futura && !r.cancelada && r.quedan > 0 })) });
    } else dias.push({ ymd, salidas: HORAS_PRIV.map((m) => ({ run: "", m, quedan: 0, libre: i > 0 || m > x.now + 60 })) });
    // Seguridad · S-37 · Un día sin su permiso vigente no se ofrece.
    if ((await permisoViaje(c, s.id, { ymd, m: 720 })) !== "ok") for (const z of dias[i]!.salidas) z.libre = false; else conPermiso = true;
  }
  const dirs = s.k !== "asiento" && userId ? (await c.query<{ id: string; t: string; enZona: boolean; def: boolean }>(
    `select a.id::text, concat_ws(', ', a.street || coalesce(' ' || nullif(a.apt, ''), ''), a.zip) as t, a.is_default as def,
            coalesce(a.geo is null or bz.geo_publico is null or bz.service_radius_mi is null or st_dwithin(a.geo, bz.geo_publico, bz.service_radius_mi * 1609.344), true) as "enZona"
       from user_addresses a, businesses bz where bz.id = $2 and a.user_id = $1 and a.removed_at is null order by a.is_default desc, a.created_at limit 10`, [userId, negocio])).rows : [];
  return { negocio: { id: x.id, nombre: x.name, foto: x.foto, ciudad: b.ciudad, estado: b.estado, direccion: x.address, alConfirmar: x.alConfirmar }, svc: s, hoy: x.hoy, dias, aj: await ajustes(c, negocio), enApp: !!x.cuenta,
    booking: (await viajesEnLinea(c, negocio)).ok && !(s.k === "cotiza" && x.off.cot) && conPermiso, zone: b.zone, dirs };
}

/* Mover asientos (siempre con el candado de la salida). */
export async function tomarAsientos(c: PoolClient, op: string, run: string, seats: number): Promise<boolean> {
  await c.query(`select pg_advisory_xact_lock(hashtext('salida:' || $1))`, [run]);
  const r = await c.query(`update trip_runs set seats_booked = seats_booked + $2, updated_at = now() where id = $1::bigint and status = 'scheduled' and run_at > now() and seats_total - seats_outside - seats_booked >= $2`, [run, seats]);
  if (!r.rowCount) return false;
  await c.query(`insert into run_seats (operation_id, run_id, seats) values ($1::bigint, $2::bigint, $3)
                 on conflict (operation_id, run_id) do update set seats = excluded.seats, status = 'held', updated_at = now()`, [op, run, seats]);
  return true;
}
export async function soltarAsientos(c: PoolClient, op: string, solo: string | null = null) {
  const L = (await c.query<{ run: string; seats: number }>(`select run_id::text as run, seats from run_seats where operation_id = $1::bigint and status in ('held', 'boarded', 'noshow') and ($2::bigint is null or run_id = $2::bigint)`, [op, solo])).rows;
  for (const x of L) {
    await c.query(`select pg_advisory_xact_lock(hashtext('salida:' || $1))`, [x.run]);
    await c.query(`update run_seats set status = 'cancelled', updated_at = now() where operation_id = $1::bigint and run_id = $2::bigint and status in ('held', 'boarded', 'noshow')`, [op, x.run]);
    await c.query(`update trip_runs set seats_booked = greatest(0, seats_booked - $2), updated_at = now() where id = $1::bigint`, [x.run, x.seats]);
  }
}

/* ── Reservar ── */
export type Destino = { nombre: string; tel: string; prov: string; dir: string; ref?: string };
export type ViajeIn = { vistoGratis?: boolean; visto?: { total: number }; svc: string; day: string; m: number; run?: string | null; adults: number; kids?: number; childSeat?: boolean; bagsExtra?: number;
  pickup?: string | null; nota?: string; pm?: string | null; clave: string;
  boxes?: number; dest?: Destino | null; prohibido?: boolean; drop?: string; fotos?: string[] };
/* El destinatario de una caja: se revisa aquí y se guarda cifrado. */
const limpio = (v: unknown, max: number) => String(v ?? "").replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
export function destinoValido(d: Destino | null | undefined): Destino | null {
  if (!d || typeof d !== "object") return null;
  const x = { nombre: limpio(d.nombre, 80), tel: limpio(d.tel, 24), prov: limpio(d.prov, 60), dir: limpio(d.dir, 200), ref: limpio(d.ref, 120) };
  if (x.nombre.length < 3 || x.prov.length < 2 || x.dir.length < 6 || !/^\+?[\d\s().-]{7,24}$/.test(x.tel) || (x.tel.match(/\d/g) ?? []).length < 7) return null;
  return x;
}
type Res = { ok: true; numero: string; bajo?: boolean } | { ok: false; msg: Bi; precio?: true; tarjeta?: true; salida?: true; verificar?: import("./pagos/pasarela").Verificar };
export async function reservarViaje(userId: string, negocio: string, f: ViajeIn, entorno: string): Promise<Res> {
  if (!UUID.test(String(f?.clave)) || !ID.test(String(f?.svc)) || !/^\d{4}-\d{2}-\d{2}$/.test(String(f?.day))) return no("Revisa tu reserva y vuelve a intentarlo.", "Check your booking and try again.");
  const nota = String(f.nota ?? "").replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, "").trim().slice(0, 200);
  if (/(\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}/.test(nota)) return no("Por seguridad, sin teléfonos en la nota.", "For safety, no phone numbers in the note.");
  const c = await db().connect();
  const gd = guardia(c);
  try {
    await c.query("begin");
    await c.query(`select pg_advisory_xact_lock(hashtextextended('intento:' || $1::text || ':' || lower($2::text), 0))`, [userId, f.clave]); // Seguridad · S-65
    const ya = (await c.query<{ number: string }>(`select number from operations where user_id = $1 and client_key = $2`, [userId, f.clave])).rows[0];
    if (ya) { await c.query("rollback"); return { ok: true, numero: ya.number }; }
    if (!(await hayAcceso(c))) await ponerAcceso(c, { usuario: userId }); // Seguridad · S-65 · la llave tiene RLS
    { const cb = await llaveCambiada(c, userId, f.clave, "viaje", negocio); if (cb) { await c.query("rollback"); return no(cb.es, cb.en); } } // Seguridad · S-65
    const x = sinCobro("viajes", await contexto(c, negocio, ["NEG-TRANS"])), s = x ? await servicio(c, negocio, String(f.svc)) : null;
    if (!x || !s) { await c.query("rollback"); return no("Ese servicio no se reserva en línea.", "That service is not booked online."); }
    const cambio = precioCambio(f.vistoGratis, s);
    if (cambio) { await c.query("rollback"); return no(cambio.es, cambio.en, { precio: true }); }
    // TR-2 (regla 7) · Con Free, hasta el tope del mes: se cuenta aquí, una persona tras otra, y antes de tocar la tarjeta.
    const cupo = await apartarCupoGratis(c, x.id);
    if (!cupo.ok) { await c.query("rollback"); return { ok: false, msg: sinCupo(cupo, x.name) }; }
    // 9n · «Pedir precio» (mudanza) es de Cotizaciones: en pausa el servidor no la recibe (modules_off.cot).
    if (s.k === "cotiza" && x.off.cot) { await c.query("rollback"); return no(PAUSA_COT.es, PAUSA_COT.en); }
    // Caja: destinatario completo y «Lo que no se puede mandar» aceptado. Mudanza: fotos (1–6, del propio cliente) y el destino.
    const dest = s.k === "caja" ? destinoValido(f.dest) : null;
    if (s.k === "caja" && !dest) { await c.query("rollback"); return no("Completa el destinatario: nombre, teléfono, provincia y dirección.", "Complete the recipient: name, phone, province and address."); }
    if (s.k === "caja" && f.prohibido !== true) { await c.query("rollback"); return no("Confirma que la caja no lleva nada de «Lo que no se puede mandar».", "Confirm the box has nothing from “What can’t be shipped”."); }
    const fotos = s.k === "cotiza" && Array.isArray(f.fotos) ? [...new Set(f.fotos.map(String).filter((z) => UUID.test(z)))] : [];
    const drop = s.k === "cotiza" ? limpio(f.drop, 200) : "";
    if (s.k === "cotiza" && !fotos.length) { await c.query("rollback"); return no("Agrega al menos una foto: cuartos, muebles grandes y escaleras.", "Add at least one photo: rooms, large furniture and stairs."); }
    if (s.k === "cotiza" && fotos.length > 6) { await c.query("rollback"); return no("Hasta 6 fotos.", "Up to 6 photos."); }
    if (s.k === "cotiza" && drop.length < 6) { await c.query("rollback"); return no("Escribe a dónde va la mudanza.", "Write where the move is going."); }
    if (s.k === "cotiza" && !(await estadoEscrito(c, drop))) { await c.query("rollback"); return no("Agrega la ciudad y el estado, o el código postal, de a dónde va.", "Add the city and state, or the ZIP code, of where it is going."); }
    const dias = (await c.query<{ d: number }>(`select ($1::date - $2::date)::int as d`, [f.day, x.hoy])).rows[0]!.d;
    if (!(dias >= 0 && dias < DIAS_VIAJE)) { await c.query("rollback"); return no("Elige un día de esta semana.", "Pick a day this week.", { salida: true }); }
    const aj = await ajustes(c, negocio), calc = calcularViaje(s, { adults: f.adults, kids: f.kids, bagsExtra: f.bagsExtra, boxes: f.boxes }, aj.extra);
    let run: string | null = null, m = Math.floor(Number(f.m)), people = calc.adults + calc.kids;
    if (s.k === "asiento") {
      if (!calc.adults) { await c.query("rollback"); return no("¿Cuántos viajan? Al menos un adulto.", "How many are traveling? At least one adult."); }
      if (calc.seats > 14) { await c.query("rollback"); return no("Hasta 14 asientos por reserva.", "Up to 14 seats per booking."); }
      const L = (await salidasDe(negocio, f.day, c)).filter((r) => r.item === s.id);
      const r = L.find((z) => z.run === String(f.run ?? "")) ?? L.find((z) => z.m === m);
      if (!r || r.cancelada || !r.futura) { await c.query("rollback"); return no("Esa salida ya no está. Elige otra.", "That departure is no longer available. Pick another.", { salida: true }); }
      run = r.run; m = r.m;
    } else {
      if (!HORAS_PRIV.includes(m) || (dias === 0 && m <= x.now + 60)) { await c.query("rollback"); return no("Elige la hora: desde una hora a partir de ahora.", "Pick the time: from one hour from now.", { salida: true }); }
      if (s.pax && people > s.pax) { await c.query("rollback"); return no(`Caben hasta ${s.pax} personas.`, `Fits up to ${s.pax} people.`); }
    }
    // Recogida (vehículo completo, caja, mudanza): una de tus direcciones, dentro de su zona (PostGIS).
    let pickup: { id: string; t: string } | null = null;
    if (s.k !== "asiento") {
      if (!f.pickup || !UUID.test(String(f.pickup))) { await c.query("rollback"); return no("Elige dónde te recogen.", "Pick where they pick you up."); }
      const p = (await c.query<{ t: string; ok: boolean }>(
        `select concat_ws(', ', a.street || coalesce(' ' || nullif(a.apt, ''), ''), a.zip) as t,
                coalesce(a.geo is null or b.geo_publico is null or b.service_radius_mi is null or st_dwithin(a.geo, b.geo_publico, b.service_radius_mi * 1609.344), true) as ok
           from user_addresses a, businesses b where a.id = $1::uuid and a.user_id = $2 and a.removed_at is null and b.id = $3`, [f.pickup, userId, negocio])).rows[0];
      if (!p) { await c.query("rollback"); return no("Esa dirección ya no está.", "That address is gone."); }
      if (!p.ok) { await c.query("rollback"); return no(`Esa dirección queda fuera de la zona de ${x.name}.`, `That address is outside ${x.name}'s area.`); }
      // CA-7a (P4) · Lo recogen en su dirección: lo que pide permiso lo pide también en ese estado.
      if (!(await atiendeEnDestino(c, s.id, { dir: String(f.pickup) }))) { await c.query("rollback"); return no(SIN_PERMISO_AHI.es, SIN_PERMISO_AHI.en); }
      pickup = { id: String(f.pickup), t: p.t };
    }
    // Seguridad · S-37 · El permiso de este viaje: lo que vende, de dónde sale, a dónde va y su fecha.
    const perm = await permisoViaje(c, s.id, { ymd: f.day, m, recogida: pickup?.id, destino: drop });
    if (perm !== "ok") { await c.query("rollback"); const t = sinPermiso(perm, x.name); return no(t.es, t.en); }
    const pend = (await c.query<{ n: number }>(`select count(*)::int as n from operations where user_id = $1 and kind = 'trip' and status in ('pending', 'change_proposed')`, [userId])).rows[0]!.n;
    if (pend >= 3) { await c.query("rollback"); return no("Tienes 3 reservas esperando respuesta. Espera a que te contesten.", "You have 3 bookings waiting for a reply. Wait for an answer."); }
    const tot = calc.tot, enApp = !!x.cuenta && tot > 0;
    // Seguridad · S-48 · Nunca más de lo que la pantalla enseñó; si bajó, el menor, y se dice.
    const v = montoVisto(f.visto, { total: tot });
    if (!v.vale) { await c.query("rollback"); return no(v.msg.es, v.msg.en, { precio: true }); }
    const numero = `V-${(await c.query<{ n: string }>(`select nextval('trip_seq')::text as n`)).rows[0]!.n}`;
    let ret: Awaited<ReturnType<typeof pasarela.retener>> | null = null, fee = 0;
    if (enApp) {
      const pm = typeof f.pm === "string" && /^pm_[A-Za-z0-9_]{3,200}$/.test(f.pm) ? f.pm : null;
      if (!pm) { await c.query("rollback"); return no(...AHORA_PIDE, { tarjeta: true, precio: true }); }
      fee = Math.min(await comision(c, "viaje", tot), tot);
      const tv = await tarjetaParaCobrar(userId, pm);
      if (!tv.ok) { await c.query("rollback"); return no(`${tv.mensaje.es} No se retuvo nada.`, `${tv.mensaje.en} Nothing was held.`); }
      const cliente = await pasarela.cliente(userId, pm).catch(() => null), idem = `viaje-${f.clave}-${pm.slice(-24)}`;
      await ponerAcceso(c, { usuario: userId }); // payment_actions tiene RLS: sin declararse no se vería la retención vieja
      if (!(await soltarOtroMonto(c, { base: idem, monto: tot, userId, negocio: x.id, ciudad: x.city, numero }))) { await c.query("rollback"); return no("Tu banco no respondió. Prueba de nuevo en un momento.", "Your bank did not respond. Try again in a moment."); }
      ret = await pasarela.retener({ centavos: tot, comision: fee, destino: x.cuenta!, pm, cliente, idem: `viaje-${f.clave}-${pm.slice(-24)}`, usuario: { id: userId, negocio: x.id, ciudad: x.city }, meta: { trip: numero, business_id: x.id } });
      if (!ret.ok) { await c.query("rollback"); const d = alNoRetener(ret, { es: "No se retuvo nada.", en: "Nothing was held." }); return no(d.es, d.en, { tarjeta: true }); }
      const suya: Retenida = { pi: ret.pi, que: { es: `Viaje (se retuvo el total y no se guardó)`, en: `Trip (total held and not saved)` }, monto: tot, persona: userId, negocio: x.id, ciudad: x.city, llave: idem };
      if (ret.estado === "accion") { await c.query("rollback"); return bancoPide(ret, suya); }
      await gd.tomar(suya);
    }
    const det = { ...(s.gratis ? { gratis: true } : {}), svc: s.name, svcId: s.id, k: s.k, unit: s.cents, child: s.child, adults: calc.adults, kids: calc.kids, childSeat: !!f.childSeat && aj.nino, bagsIncl: aj.bags, bagsExtra: calc.bags, extraBag: aj.extra,
      inc: s.inc, from: s.from, to: s.to, run, pickup, sms: true, terms: { cancelH: 24, feePct: 50 },
      ...(s.k === "caja" ? { boxes: calc.boxes, prov: dest!.prov } : {}), ...(s.k === "cotiza" ? { quote: true, drop, fotos: fotos.length } : {}) };
    const op = (await c.query<{ id: string }>(
      `insert into operations (number, kind, city_id, business_id, user_id, status, scheduled_at, duration_min, buffer_min, customer_note, details, party_size,
                               subtotal_cents, total_cents, pay_mode, respond_by, free_quota_month, client_key, is_test)
       values ($1, 'trip', $2, $3, $4, 'pending', ($5::date + make_interval(mins => $6::int)) at time zone $7, $8, 0, nullif($9, ''), $10::jsonb, $11,
               $12, $12, $13, least(now() + case when $5::date = (now() at time zone $7)::date then interval '2 hours' else interval '24 hours' end, ($5::date + make_interval(mins => $6::int)) at time zone $7),
               $16, $14, $15) returning id::text`,
      [numero, x.city, x.id, userId, f.day, m, x.tz, Math.min(600, Math.max(15, s.dur)), nota, JSON.stringify(det), Math.min(500, Math.max(1, people)), tot, enApp || (s.k === "cotiza" && !!x.cuenta) ? "app" : "local", f.clave, entorno !== "produccion", cupo.mes])).rows[0]!.id;
    if (dest) {
      await ponerAcceso(c, { usuario: userId }); // E5 · op_private tiene RLS: el cliente guarda su destinatario
      await c.query(`insert into op_private (operation_id, reason, note_enc) values ($1::bigint, 'destinatario', $2)`, [op, cifrar(JSON.stringify(dest))]);
    }
    if (fotos.length) {
      const u = await c.query(`update media set owner_kind = 'trip', owner_id = $1, sort = array_position($3::uuid[], id) where id = any($3::uuid[]) and uploaded_by = $2 and owner_kind = 'user' and status = 'visible'`, [op, userId, fotos]);
      if (u.rowCount !== fotos.length) { await gd.deshacer(); return no("Una de las fotos ya no está. Súbela otra vez.", "One of the photos is gone. Upload it again."); }
    }
    if (run && !(await tomarAsientos(c, op, run, calc.seats))) { await gd.deshacer(); return no("Ya no quedan tantos asientos en esa salida. Elige otra.", "Not enough seats left on that departure. Pick another.", { salida: true }); }
    await c.query(`insert into operation_lines (operation_id, item_id, name, qty, unit_price_cents, line_total_cents, tax_pct, options) values ($1, $2, $3::jsonb, $4, $5, $6, 0, '[]'::jsonb)`,
      [op, s.id, JSON.stringify(s.name), Math.max(1, calc.seats || calc.boxes || 1), s.cents, tot]);
    if (ret?.ok) await registrarRetencion(c, { opId: op, userId, negocio: x.id, city: x.city, total: tot, comision: fee, r: ret, pm: f.pm ?? undefined, kind: "full" });
    await c.query(`insert into operation_events (operation_id, kind, actor, actor_id) values ($1, 'sent', 'user', $2)`, [op, userId]);
    await cerrarLlave(c, userId, f.clave, "viaje", negocio, { numero }); // Seguridad · S-65
    await gd.guardar();
    return { ok: true, numero, ...(v.bajo ? { bajo: true } : {}) };
  } catch (err) {
    await gd.fallo();
    const fuera = textoParteFuera(err, "cliente"); if (fuera) return { ok: false, msg: fuera }; // Decisión DE · lo retenido ya se soltó
    throw err;
  } finally {
    c.release();
  }
}

/* ── Leer y avisar ── */
type Op = { id: string; num: string; biz: string; negocio: string; uid: string; cliente: string | null; status: string; detail: string | null; ymd: string; m: number; tz: string;
  det: Record<string, unknown>; tot: number; pay: string | null; pid: string | null; codigo?: string | null; amount: number | null; refunded: number | null; hours_to: number; past: boolean; cx: string | null; ayuda: "abierta" | "decidida" | null } & RelojViaje;
const SEL_VIAJE = `select o.id::text, o.number as num, o.business_id as biz, b.name as negocio, o.user_id::text as uid, nullif(u.first_name, '') as cliente, o.status, o.status_detail as detail,
                    (o.scheduled_at at time zone c.timezone)::date::text as ymd, (extract(hour from o.scheduled_at at time zone c.timezone) * 60 + extract(minute from o.scheduled_at at time zone c.timezone))::int as m,
                    c.timezone as tz, o.details as det, o.total_cents as tot, o.pay_status as pay, p.id::text as pid, p.failure_code as codigo, p.amount_cents as amount, p.refunded_cents as refunded,
                    (extract(epoch from (o.scheduled_at - now())) / 3600)::float8 as hours_to, o.scheduled_at < now() as past, o.cancel_reason as cx, (select case when h.status <> 'resolved' then 'abierta' when h.reason = 'nollego' then 'decidida' end from help_requests h where h.operation_id = o.id) as ayuda, ${SALIDA_VIAJE_SQL}
               from operations o join businesses b on b.id = o.business_id join cities c on c.id = o.city_id join users u on u.id = o.user_id
               left join payments p on p.operation_id = o.id and p.kind = 'full'`;
export async function leerViaje(c: Q, where: string, args: unknown[], lock = false): Promise<Op | null> {
  // nosemgrep: tolatino-sql-con-texto-interpolado — leerViaje() la usan este archivo y viajes-cambios.ts, y cada llamada pasa una condición fija con $1/$2
  return (await c.query<Op>(`${SEL_VIAJE} where o.kind = 'trip' and ${where}${lock ? " for update of o" : ""}`, args)).rows[0] ?? null;
}
/* Seguridad · S-02 · Leer fuera de una transacción, con quién pide declarado (el cobro tiene RLS: sin declarar se leería «sin cobro»). */
async function leerViajeComo(a: Acceso, where: string, args: unknown[]): Promise<Op | null> {
  return txAcceso(a, (c) => leerViaje(c, where, args));
}
const diaL = (ymd: string) => { const d = new Date(`${ymd}T12:00:00Z`); return `${["dom", "lun", "mar", "mié", "jue", "vie", "sáb"][d.getUTCDay()]} ${d.getUTCDate()}/${d.getUTCMonth() + 1}`; };
/* 25 nov (LAUNCH «el dinero dice lo que pasó» e) · El día de los avisos en los dos idiomas: avisos › avisar pone el de quien lo recibe (antes «mié 26/11»
   también en un aviso en inglés). */
export const diaBi = (ymd: string): Bi => { const d = new Date(`${ymd}T12:00:00Z`); return { es: diaL(ymd), en: `${["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][d.getUTCDay()]} ${d.getUTCMonth() + 1}/${d.getUTCDate()}` }; };
/* 25 nov (revisión de ae940a7) · unaVez: el aviso que se reintenta no se repite a quien pagó si ya lo tiene (avisos › avisar). */
async function avisarCliente(numero: string, tpl: string, extra: Record<string, string | Bi> = {}, unaVez?: string) {
  const o = await leerViajeComo({ sistema: "avisos-viajes" }, "o.number = $1", [numero]);
  if (!o) return false;
  const { avisar } = await import("./avisos");
  return avisar(o.uid, tpl, { negocio: o.negocio, dia: diaBi(o.ymd), hora: horaL(o.m), total: money(o.tot), dev: "", dinero: "", ...extra }, { href: `/viaje/${numero}`, ref: ["trip", numero], ...(unaVez ? { unaVez } : {}) });
}
/* 25 nov (LAUNCH e) · Cada valor en los dos idiomas (el servicio, las personas, el día y lo que se cobró): avisos › avisar pone el del dueño que lo recibe.
   Antes salía en español también en un aviso en inglés. Guardián avisoNegUnIdioma. */
/* 25 nov (revisión de efe56b9) · unaVez: el aviso que se reintenta no se repite a los dueños que ya lo tienen (avisos › avisarNegocio). */
async function avisarNeg(numero: string, tpl: string, extra: VarsNegocio = {}, unaVez?: string) {
  const o = await leerViajeComo({ sistema: "avisos-viajes" }, "o.number = $1", [numero]);
  if (!o) return false;
  const { avisarNegocio } = await import("./avisos");
  const a = Number(o.det.adults ?? 1), k = Number(o.det.kids ?? 0), n = a + k, svc = o.det.svc as Bi | undefined;
  return avisarNegocio(o.biz, tpl, { cliente: o.cliente ?? { es: "Cliente", en: "Customer" }, dia: diaBi(o.ymd), hora: horaL(o.m), servicio: svc?.es ? { es: svc.es, en: svc.en || svc.es } : "", personas: { es: `${n} ${n === 1 ? "persona" : "personas"}`, en: `${n} ${n === 1 ? "person" : "people"}` }, dep: "", ...extra },
    { href: `/panel/${o.biz}/hoy?det=viaje:${numero}`, ref: ["trip", numero], ...(unaVez ? { unaVez } : {}) });
}
export async function avisarViajeNuevo(numero: string) {
  const k = (await db().query<{ k: string }>(`select details->>'k' as k from operations where number = $1 and kind = 'trip'`, [numero])).rows[0]?.k;
  await avisarNeg(numero, k === "caja" ? "biz_envio" : k === "cotiza" ? "biz_mudanza" : "biz_viaje");
}
export async function ev(c: PoolClient, op: string, kind: string, actor: "user" | "member" | "system", actorId: string | null, note?: Bi) {
  await c.query(`insert into operation_events (operation_id, kind, actor, actor_id, note) values ($1::bigint, $2, $3, $4, $5::jsonb)`, [op, kind, actor, actorId, note ? JSON.stringify(note) : null]);
}
export const AVISOS_VIAJE: AvisosViaje = { cliente: avisarCliente, negocio: avisarNeg };
const ok1 = { ok: true as const };
/* 9v (quinta tanda) · {dinero} de viaje_no y viaje_exp (0222; antes la plantilla decía «Liberamos lo retenido» siempre): lo que de verdad pasó con la retención. */
const dineroSoltado = (s: Soltada) => soltadaO(s, s.e === "liberada" ? { es: " Liberamos lo retenido.", en: " We released the hold." } : { es: " No se cobró nada.", en: " Nothing was charged." });
type ResV = { ok: true } | { ok: false; msg: Bi };

/* Seguridad · S-37 · El permiso de una reserva ya hecha, en su fecha o en la hora propuesta. */
export async function permisoDelGuardado(c: PoolClient, o: { id: string; det: Record<string, unknown> }, en?: { ymd: string; m: number }): Promise<PermisoViaje> {
  const f = en ?? (await c.query<{ ymd: string; m: number }>(
    `select (o.scheduled_at at time zone ci.timezone)::date::text as ymd, (extract(hour from o.scheduled_at at time zone ci.timezone) * 60 + extract(minute from o.scheduled_at at time zone ci.timezone))::int as m
       from operations o join cities ci on ci.id = o.city_id where o.id = $1::bigint`, [o.id])).rows[0]!;
  return ID.test(String(o.det.svcId ?? "")) ? permisoViaje(c, String(o.det.svcId), { ymd: f.ymd, m: f.m, recogida: (o.det.pickup as { id?: string } | null)?.id }) : "no";
}

/* ── El negocio responde: Confirmar · Otra salida · No hay cupo ── */
export async function responderViaje(negocio: string, numero: string, paso: "confirmar" | "otra" | "nopuedo", actorId: string, alt?: { run?: string; day?: string; m?: number }): Promise<ResV & { soltada?: SoltadaVista }> {
  if (!NUM_V.test(numero)) return no("Ese viaje no existe.", "That trip does not exist.");
  await barrerViajes({ negocio, numero });
  let despues: (() => Promise<void>) | null = null, soltada: SoltadaVista | undefined;
  const r = await tx(async (c): Promise<ResV> => {
    await candadoViaje(c, numero);
    await ponerAcceso(c, { negocio });
    const vivo = await articuloALaVista(c, numero);
    const o = await leerViaje(c, "o.business_id = $1 and o.number = $2", [negocio, numero], true);
    if (!o) return no("Ese viaje no existe.", "That trip does not exist.");
    if (o.status !== "pending") return no("Esta reserva ya cambió. Actualiza la pantalla.", "This booking already changed. Refresh the screen.");
    if (!vivo && paso !== "nopuedo") return no("Este servicio no está a la vista: no se puede confirmar ni proponer otra hora. Usa «No hay cupo» o escríbenos en Soporte.", "This service is not showing: it can’t be confirmed or moved to another time. Use “No room” or write to us in Support.");
    if (o.det.k === "cotiza" && paso !== "nopuedo") return no("En una mudanza mandas el precio cerrado (o «No lo hacemos»).", "For a move you send the fixed price (or “We don’t do it”).");
    if (paso === "confirmar") {
      if (o.tot > 0 && o.pay && o.pay !== "held") return no("Lo retenido ya no está: usa «No hay cupo».", "The hold is gone: use “No room”.");
      if ((await permisoDelGuardado(c, o)) !== "ok") return no("Tu licencia no está vigente para este viaje. Revisa Tus licencias o usa «No hay cupo».", "Your license is not valid for this trip. Check Your licenses or use “No room”.");
      await c.query(`update operations set status = 'confirmed', answered_at = now(), confirmed_at = now(), respond_by = null, updated_at = now() where id = $1::bigint`, [o.id]);
      await ev(c, o.id, "accepted", "member", actorId);
      await porDecir(c, o.id);
      despues = async () => { await cobrarYDecir(o.id, () => cobrarOperacion(o.id), (d) => avisarCliente(numero, "viaje_ok_din", { dinero: d.cliente })); };
      return ok1;
    }
    if (paso === "nopuedo") {
      await soltarAsientos(c, o.id);
      await c.query(`update operations set status = 'declined', answered_at = now(), updated_at = now() where id = $1::bigint`, [o.id]);
      await ev(c, o.id, "declined", "member", actorId, { es: "No hay cupo", en: "No room" });
      // 9v (quinta tanda) · Lo que de verdad pasó con la retención (soltarRetencion: la que no se soltó alerta hold_stuck al equipo); nunca «Liberamos» sin mirar.
      despues = async () => { const s = await soltarRetencion(o.id, { es: "No hay cupo (el negocio)", en: "No room (the business)" }); soltada = vistaSoltada(s); await avisarCliente(numero, "viaje_no", { dinero: dineroSoltado(s) }); };
      return ok1;
    }
    // Otra salida: la ruta propone otra salida con asientos; el vehículo, otra hora o día.
    let prop: { run?: string; ymd: string; m: number };
    if (o.det.k === "asiento") {
      if (!alt?.run || !ID.test(alt.run)) return no("Elige la otra salida.", "Pick the other departure.");
      const seats = Number(o.det.adults ?? 0) + Number(o.det.kids ?? 0);
      const z = (await c.query<{ ymd: string; m: number; ok: boolean }>(
        `select (r.run_at at time zone $3)::date::text as ymd, (extract(hour from r.run_at at time zone $3) * 60 + extract(minute from r.run_at at time zone $3))::int as m,
                r.status = 'scheduled' and r.run_at > now() and r.seats_total - r.seats_outside - r.seats_booked >= $4 and r.id::text <> coalesce($5, '') as ok
           from trip_runs r where r.id = $1::bigint and r.business_id = $2 and r.item_id = $6::bigint`, [alt.run, negocio, o.tz, seats, o.det.run ?? null, enteroONulo(o.det.svcId)])).rows[0];
      if (!z?.ok) return no("Esa salida no tiene cupo.", "That departure has no room.");
      prop = { run: alt.run, ymd: z.ymd, m: z.m };
    } else {
      if (!alt?.day || !/^\d{4}-\d{2}-\d{2}$/.test(alt.day) || !HORAS_PRIV.includes(Number(alt.m))) return no("Elige la otra hora.", "Pick the other time.");
      const dd = (await c.query<{ ok: boolean }>(
        `select ($1::date + make_interval(mins => $2::int)) at time zone $3 > now() and $1::date < (now() at time zone $3)::date + $4::int as ok`, [alt.day, Number(alt.m), o.tz, DIAS_VIAJE])).rows[0];
      if (!dd?.ok) return no("Elige una hora que no haya pasado, dentro de esta semana.", "Pick a time that has not passed, within this week.");
      prop = { ymd: alt.day, m: Number(alt.m) };
    }
    // Seguridad · S-37 · La hora nueva también necesita su permiso vigente en su fecha.
    if ((await permisoDelGuardado(c, o, prop)) !== "ok")
      return no("Tu licencia no está vigente para esa fecha. Propón otra o revisa Tus licencias.", "Your license is not valid for that date. Propose another or check Your licenses.");
    await c.query(`insert into change_proposals (operation_id, kind, proposed, created_by, side, respond_by) values ($1::bigint, 'time', $2::jsonb, $3, 'business', least(now() + interval '24 hours', ($4::date + make_interval(mins => $5::int)) at time zone $6))`,
      [o.id, JSON.stringify(prop), actorId, prop.ymd, prop.m, o.tz]);
    await c.query(`update operations set status = 'change_proposed', answered_at = now(), respond_by = least(now() + interval '24 hours', scheduled_at), updated_at = now() where id = $1::bigint`, [o.id]);
    await ev(c, o.id, "change_proposed", "member", actorId, { es: `Propusiste ${diaL(prop.ymd)} a las ${horaL(prop.m)}`, en: `You proposed ${prop.ymd} at ${horaL(prop.m)}` });
    // 25 nov (regla 13) · «No me sirve» solo suelta la retención: el aviso lo dice si hay algo retenido ({dinero}, 0224).
    despues = async () => { await avisarCliente(numero, "viaje_alt", { alt: { es: `${diaL(prop.ymd)} a las ${horaL(prop.m)}`, en: `${diaBi(prop.ymd).en} at ${horaL(prop.m)}` }, dinero: pideSoltarSi("sirve", { st: o.pay, monto: o.amount ?? o.tot }, money) }); };
    return ok1;
  }).catch(sinParte("negocio")); // Decisión DE
  if (r.ok && despues) await (despues as () => Promise<void>)();
  return r.ok && soltada ? { ok: true, soltada } : r;
}

/* ── El cliente: cancelar (24 h; después la mitad), aceptar la otra salida o «No me sirve» ── */
export async function viajeCliente(userId: string, numero: string, que: "cancelar" | "aceptar" | "nogracias" | "nollego" | "llegue", visto?: unknown): Promise<ResV & { soltada?: SoltadaVista }> {
  if (!NUM_V.test(numero)) return no("Ese viaje no existe.", "That trip does not exist.");
  await barrerViajes({ userId, numero });
  let despues: (() => Promise<void>) | null = null, soltada: SoltadaVista | undefined;
  const r = await tx(async (c): Promise<ResV> => {
    await candadoViaje(c, numero);
    await ponerAcceso(c, { usuario: userId });
    const vivo = await articuloALaVista(c, numero);
    const o = await leerViaje(c, "o.user_id = $1 and o.number = $2", [userId, numero], true);
    if (!o) return no("Ese viaje no existe.", "That trip does not exist.");
    const ya = no("Este viaje ya cambió. Actualiza la pantalla.", "This trip already changed. Refresh the screen.");
    const s = alCancelarViaje(o);
    if (que === "llegue") {
      if (!s.llegue || !(await cerrarViaje(c, { id: o.id, actor: "user", actorId: userId, nota: { es: "El cliente dijo que llegó bien", en: "The customer said they arrived well" } }))) return ya;
      despues = async () => { await avisarCliente(numero, "viaje_llego"); };
      return ok1;
    }
    if (que === "nollego" && s.noLlego === "espera") return no(`Todavía puede llegar. Desde las ${s.desde} puedes cancelar y te vuelve todo.`, `They may still come. From ${s.desde} you can cancel and get everything back.`);
    if (que === "nollego" && s.noLlego === "equipo") {
      const h = await alEquipo(c, { id: o.id, userId, nota: { es: "El cliente dice que no llegó: lo revisa el equipo de To'Latino", en: "The customer says it did not arrive: the To'Latino team is reviewing it" },
        body: o.detail === "camino" ? "El negocio marcó que salió y el cliente dice que no llegó." : o.marcado ? "El negocio marcó al pasajero en la salida y el cliente dice que no llegó." : "Nadie marcó el viaje y el cliente dice que no llegó." });
      if (!h) return no("Ya tienes una solicitud de ayuda de este viaje.", "You already have a help request for this trip.");
      despues = async () => { await avisarNeg(numero, "biz_viaje_reclamo"); };
      return ok1;
    }
    if (que === "nollego" && s.noLlego !== "cancela") return ya;
    // El negocio no llegó o ya no da servicio: vuelve todo, con la misma devolución la pida quien la pida.
    if (que === "nollego" || (que === "cancelar" && s.puede && (s.razon === "no_llego" || s.razon === "sin_servicio"))) {
      const razon = s.razon === "sin_servicio" ? "sin_servicio" : "no_llego";
      if (!(await cancelarEntero(c, { id: o.id, razon, sinMarcar: true, por: "user", actorId: userId, nota: razon === "no_llego" ? { es: "Canceló: el negocio no llegó", en: "Cancelled: the business did not come" } : { es: "Canceló: el negocio ya no da servicio", en: "Cancelled: the business no longer operates" } }))) return ya;
      despues = async () => {
        const d = await devolverEntero(o.id, numero, razon, userId), con = o.tot > 0;
        await avisarCliente(numero, "viaje_cx", { dinero: dineroAlCancelarCliente(d, undefined) });
        await avisarNeg(numero, "biz_viaje_nollego", { dinero: soloCobros(con ? dineroAlNegocio(d) : "") });
      };
      return ok1;
    }
    if (que === "cancelar") {
      if (!s.puede) return ya;
      const conf = o.status === "confirmed", aTiempo = s.razon !== "tarde";
      // Tarde: se cobra la mitad (redondeo a favor del cliente: se queda con la mitad hacia abajo), y nunca más de lo que se le dijo al confirmar (visto).
      const cobra = s.mitad;
      const queda = o.pay === "held" ? o.amount ?? 0 : ["captured", "partially_refunded"].includes(o.pay ?? "") ? Math.max(0, (o.amount ?? 0) - (o.refunded ?? 0)) : 0;
      // Seguridad · S-62 · Lo que se pierde ahora contra lo que dijo la pantalla, antes de soltar o escribir nada.
      const cargo = Math.min(cobra, queda);
      const v = cargoVisto(visto, cargo);
      if (!v.vale) return no(v.msg.es, v.msg.en);
      await soltarAsientos(c, o.id);
      await c.query(`update change_proposals set status = 'declined', answered_at = now() where operation_id = $1::bigint and status = 'open'`, [o.id]);
      await c.query(`update operations set status = 'cancelled', cancelled_by = 'user', cancelled_at = now(), cancel_reason = $2, details = details || $3::jsonb, updated_at = now() where id = $1::bigint`,
        [o.id, s.razon, JSON.stringify({ cobroMitad: cobra })]);
      // 25 nov (regla 13, revisión) · La nota del historial dice solo la regla (neutra), antes de actuar: lo que se cobró de verdad lo dicen cobroMitad (lo
      // que quedaba cobrado), la pantalla y el aviso, después.
      await ev(c, o.id, "cancelled", "user", userId, cobra ? { es: "Canceló a menos de 24 h", en: "Cancelled less than 24 h before" } : undefined);
      // Seguridad · S-126 · Sin costo: todo vuelve, y queda escrito aquí mismo (lib/devolucion-sola.ts lo termina aunque ahora no se pueda).
      if (!cobra) await seDebe(c, { opId: o.id, idem: llaveSalida(numero), motivo: { es: "Cancelación a tiempo", en: "Cancelled in time" }, por: "policy", actorId: userId });
      // 9v (cuarta tanda) · Lo que de verdad pasó con el dinero (devolverAlCancelar: hecha · en camino · fallida, que alerta al equipo · liberada · retenida ·
      // nada), en el aviso ({dinero}); nunca «Te devolvemos todo» sin mirar. Tarde: se cobra la mitad (si la captura no sale, no se dice «Se cobró la mitad»:
      // la retención se suelta, como haría el barrido con un viaje cancelado) y se devuelve el resto.
      despues = async () => {
        // Confirmado sin capturar todavía: se cobra y se devuelve lo que toca. Si cobrarOperacion lanza, lo que pasó lo dice la base (p): sigue retenido →
        // mitad 0 (cobroMitad 0) y la retención se suelta; nunca «Se cobró la mitad».
        // Si lanza (la base; un «no» de Stripe vuelve como ok:false), el rastro queda en el registro dentro del catch y la alerta al equipo de dinero sale
        // después de soltar (alertarCapturaTarde: la captura pudo salir en Stripe aunque la base no la anotara).
        // 25 nov (LAUNCH g) · Igual si Stripe NO CONTESTÓ (ok:false de red o error de Stripe: capturaSinRespuesta): no se sabe si salió. Un «no» claro (la
        // tarjeta, cancelado, vencido) no alerta: no se cobró. Si salió, soltar la encuentra cobrada (pasarela.liberar mira el intento): «cobrada», nunca
        // «liberada».
        let fallo = false, err: unknown = null, cap: Awaited<ReturnType<typeof cobrarOperacion>> = null;
        if (conf && !aTiempo && o.pay === "held") { try { cap = await cobrarOperacion(o.id); } catch (e) { fallo = true; err = e; console.error(`[captura tarde] ${numero} (operación ${o.id}): ${String((e as Error)?.message ?? e).slice(0, 200)}`); } }
        if (capturaSinRespuesta(cap)) console.error(`[captura tarde] ${numero} (operación ${o.id}): Stripe no contestó (${cap.codigo})`);
        const leerP = async () => (await qAcceso<{ id: string; amount: number; refunded: number; status: string }>({ usuario: userId }, `select id::text, amount_cents as amount, refunded_cents as refunded, status from payments where operation_id = $1::bigint and kind = 'full'`, [o.id])).rows[0];
        const cerrar = async (p: Awaited<ReturnType<typeof leerP>>) => {
          // 25 nov (regla 13) · Lo que se queda el negocio sale de lo que QUEDA cobrado (menos lo ya devuelto), nunca más: un cobro ya devuelto entero no
          // «cobra la mitad». La pantalla lo dice igual antes de confirmar (ViajeEstado: Math.min(mitad, lo que queda)).
          const mitad = cobra && p && ["captured", "partially_refunded"].includes(p.status) ? Math.min(cobra, Math.max(0, p.amount - (p.refunded ?? 0))) : 0;
          if (cobra) await db().query(`update operations set details = details || jsonb_build_object('cobroMitad', $2::int) where id = $1::bigint`, [o.id, mitad]);
          const d = await devolverAlCancelar({ id: o.id, pay: p?.status ?? o.pay, pid: p?.id ?? null, amount: p?.amount ?? null, refunded: p?.refunded ?? null },
            { actorId: userId, motivo: mitad ? "Cancelación tarde: se cobra la mitad" : cobra ? (fallo || capturaSinRespuesta(cap) ? "Cancelación tarde (no se sabe si la captura salió)" : "Cancelación tarde (la captura no salió)") : "Cancelación a tiempo",
              idem: `vcx-${numero}`, por: "policy", seQueda: mitad });
          return { p, mitad, d };
        };
        const x: Awaited<ReturnType<typeof cerrar>> = cobra ? await cerrar(await leerP()) : { p: undefined as never, mitad: 0, d: (await saldar(llaveSalida(numero)))[0] ?? { e: "nada", monto: 0 } };
        if (fallo) await alertarCapturaTarde(numero, x.p?.id ?? null, { err }, x.d);
        else if (capturaSinRespuesta(cap)) await alertarCapturaTarde(numero, x.p?.id ?? null, { codigo: cap.codigo }, x.d);
        // 25 nov (LAUNCH g) · La captura tarde SÍ había salido (al soltar, Stripe la encontró cobrada y la base ya la dice cobrada, con su alerta cobrada:): la
        // regla de la cancelación tarde ya se aplicó con lo cobrado (cobros › reglaTardeConLoCobrado: se queda la mitad y se pide la devolución del resto,
        // con la llave vcx-<número>), y se dice eso; nunca «No se cobró nada».
        // 25 nov (revisión de 483a3af) · regla también llega cuando el barrido ganó la carrera (devolverAlCancelar la relee: cobros › reglaTardeLeida).
        const { mitad, d } = x.d.e === "cobrada" && x.d.regla ? { mitad: x.d.regla.queda, d: x.d.regla.dev ?? { e: "nada" as const, monto: 0 } } : x;
        // El aviso que dice lo cobrado va una vez: si el barrido ya lo dijo (aplicó la regla primero), no se repite (cobros › reclamarAvisoCobro).
        if ((mitad > 0 || x.d.e === "cobrada") && !(await reclamarAvisoCobro(o.id))) return;
        const seCobro =mitad === cobra ? { es: `Se cobró la mitad: ${money(mitad)}.`, en: `Half was charged: ${money(mitad)}.` } : { es: `Se cobró lo que quedaba: ${money(mitad)}.`, en: `What was left was charged: ${money(mitad)}.` };
        await avisarCliente(numero, "viaje_cx", { dinero: dineroAlCancelarCliente(d, mitad ? seCobro : undefined) });
        await avisarNeg(numero, "biz_viaje_cx", { dep: soloCobros(mitad ? { es: ` ${seCobro.es}`, en: ` ${seCobro.en}` } : "") });
        if (!cobra) await dicho(llaveSalida(numero));
      };
      return ok1;
    }
    if (o.status !== "change_proposed") return ya;
    const p = (await c.query<{ id: string; run: string | null; ymd: string; m: number }>(`select id::text, proposed->>'run' as run, proposed->>'ymd' as ymd, (proposed->>'m')::int as m from change_proposals where operation_id = $1::bigint and side = 'business' and status = 'open' order by change_proposals.id desc limit 1`, [o.id])).rows[0];
    if (!p) return ya;
    if (que === "nogracias") {
      await soltarAsientos(c, o.id);
      await c.query(`update change_proposals set status = 'declined', answered_at = now() where id = $1`, [p.id]);
      await c.query(`update operations set status = 'cancelled', cancelled_by = 'user', cancelled_at = now(), cancel_reason = 'alt_no', updated_at = now() where id = $1::bigint`, [o.id]);
      await ev(c, o.id, "alt_declined", "user", userId);
      // Sin aviso al negocio sobre el dinero; a quien pagó se le dice lo que pasó, y la pantalla también. Seguridad · S-126: la deuda, en la transacción.
      await seDebe(c, { opId: o.id, idem: llaveSalida(numero), motivo: { es: "No le sirvió la otra salida (el cliente)", en: "The other departure did not work (the client)" }, por: "policy", actorId: userId });
      despues = async () => { const L = await saldar(llaveSalida(numero)); soltada = vistaSoltada(L[0]) ?? vistaDevuelta(L[0]); if (await avisarSuDinero(llaveSalida(numero), L)) await dicho(llaveSalida(numero)); };
      return ok1;
    }
    if (!vivo) return no("Este servicio ya no se ofrece. Elige «No me sirve»: no se cobra.", "This service is no longer offered. Choose “Doesn’t work”: nothing is charged.");
    if ((await permisoDelGuardado(c, o, p)) !== "ok") return no("El negocio ya no tiene vigente la licencia de este viaje. Elige «No me sirve»: no se cobra.", "The business no longer has a valid license for this trip. Choose “Doesn’t work”: nothing is charged.");
    if (o.tot > 0 && o.pay !== "held") return no("Lo retenido ya no está. Elige «No me sirve» y reserva otra vez.", "The hold is gone. Choose “Doesn’t work” and book again.");
    if (p.run) {
      const seats = Number(o.det.adults ?? 0) + Number(o.det.kids ?? 0);
      // Primero el asiento nuevo: si no cabe, este «no» se guarda sin haber soltado el que ya tenía.
      if (!(await tomarAsientos(c, o.id, p.run, seats))) return no("Esa salida ya se llenó. Elige «No me sirve».", "That departure filled up. Choose “Doesn’t work”.");
      const viejo = String(o.det.run ?? "");
      if (ID.test(viejo) && viejo !== p.run) await soltarAsientos(c, o.id, viejo);
    }
    await c.query(`update operations set status = 'confirmed', scheduled_at = ($2::date + make_interval(mins => $3::int)) at time zone $4, details = case when $5::text is null then details else jsonb_set(details, '{run}', to_jsonb($5::text)) end,
                     confirmed_at = now(), respond_by = null, updated_at = now() where id = $1::bigint`, [o.id, p.ymd, p.m, o.tz, p.run]);
    await c.query(`update change_proposals set status = 'accepted', answered_at = now() where id = $1`, [p.id]);
    await ev(c, o.id, "alt_accepted", "user", userId);
    await porDecir(c, o.id);
    despues = async () => { await cobrarYDecir(o.id, () => cobrarOperacion(o.id), (d) => avisarNeg(numero, "biz_viaje_alt_ok_din", { dinero: d.negocio })); };
    return ok1;
  }).catch(sinParte("cliente")); // Decisión DE
  if (r.ok && despues) await (despues as () => Promise<void>)();
  return r.ok && soltada ? { ok: true, soltada } : r;
}

/* 25 nov (revisión de 483a3af) · La cancelación tarde cuya retención resultó cobrada DESPUÉS (el barrido la encontró cobrada y aplicó la regla: cobros ›
   soltarRetencion › avisarTardeCobrada, que ya reclamó el aviso): a quien pagó le habíamos dicho «No se cobró nada, pero la retención todavía no se
   soltó». Su aviso de la cancelación (viaje_cx) y el del negocio (biz_viaje_cx) otra vez, con lo aplicado: se cobró la mitad (o lo que quedaba) y lo que
   pasó con la devolución del resto.
   25 nov (revisión de 621f214) · partes: los avisos que faltan (el barrido de cobros › barrerCobradasTarde reintenta solo el que no quedó). Devuelve cuáles
   quedaron (el que no se pidió cuenta como quedó): quien llama devuelve el reclamo si alguno no quedó.
   25 nov (revisión de efe56b9) · Cada parte por su cuenta (avisoParte): si la del negocio tira, la de quien pagó sigue contando como quedó (antes se perdía
   y el reintento se la repetía); y el del negocio con su llave (unaVez): el reintento no se lo repite a los dueños que ya lo tienen.
   25 nov (revisión de ae940a7) · El de quien pagó también con su llave (cobrada:viaje_cx:<número>:<persona>): avisoParte vive en avisos.ts. */
export async function avisarViajeTardeCobrado(numero: string, regla: ReglaTarde, partes: { cli: boolean; neg: boolean } = { cli: true, neg: true }): Promise<{ cli: boolean; neg: boolean }> {
  const o = await leerViajeComo({ sistema: "avisos-viajes" }, "o.number = $1", [numero]);
  if (!o) return { cli: !partes.cli, neg: !partes.neg };
  const cobra = Math.floor(o.tot / 2), mitad = regla.queda, d: DevCancelar = regla.dev ?? { e: "nada", monto: 0 };
  const ya = { es: "La retención sí se había cobrado.", en: "The hold had in fact been charged." }, { avisoParte } = await import("./avisos");
  const seCobro = mitad === cobra ? { es: `${ya.es} Se cobró la mitad: ${money(mitad)}.`, en: `${ya.en} Half was charged: ${money(mitad)}.` } : { es: `${ya.es} Se cobró lo que quedaba: ${money(mitad)}.`, en: `${ya.en} What was left was charged: ${money(mitad)}.` };
  const cli = !partes.cli || (await avisoParte(numero, "viaje_cx", () => avisarCliente(numero, "viaje_cx", { dinero: dineroAlCancelarCliente(d, mitad ? seCobro : ya) }, `cobrada:viaje_cx:${numero}`)));
  const neg = !partes.neg || (await avisoParte(numero, "biz_viaje_cx", () => avisarNeg(numero, "biz_viaje_cx", { dep: soloCobros({ es: ` ${mitad ? seCobro.es : ya.es}`, en: ` ${mitad ? seCobro.en : ya.en}` }) }, `cobrada:biz_viaje_cx:${numero}`)));
  return { cli, neg };
}

/* ── La salida (Panel › Hoy › Salidas): va tarde · salió · llegó · el negocio la cancela (devolución completa a todos) ── */
export async function pasoSalida(negocio: string, run: string, paso: "tarde" | "salio" | "llego", actorId: string, min?: number): Promise<ResV> {
  if (!ID.test(run)) return no("Esa salida no existe.", "That departure does not exist.");
  let despues: (() => Promise<void>) | null = null;
  const r = await tx(async (c): Promise<ResV> => {
    await c.query(`select pg_advisory_xact_lock(hashtext('salida:' || $1))`, [run]);
    const R = (await c.query<{ st: string; at: string; tz: string; dep: string | null }>(`select r.status as st, r.run_at::text as at, ci.timezone as tz, r.departed_at::text as dep from trip_runs r join cities ci on ci.id = r.city_id where r.id = $1::bigint and r.business_id = $2 for update`, [run, negocio])).rows[0];
    if (!R) return no("Esa salida no existe.", "That departure does not exist.");
    const ops = (await c.query<{ id: string; num: string }>(`select o.id::text, o.number as num from run_seats s join operations o on o.id = s.operation_id where s.run_id = $1::bigint and s.status in ('held', 'boarded', 'noshow') and o.status = 'confirmed'`, [run])).rows;
    if (paso === "tarde") {
      const n = [10, 15, 20, 30, 45, 60].includes(Number(min)) ? Number(min) : 15;
      if (R.st !== "scheduled") return no("Esa salida ya cambió.", "That departure already changed.");
      await c.query(`update trip_runs set late_until = run_at + make_interval(mins => $2::int), updated_at = now() where id = $1::bigint`, [run, n]);
      const nueva = (await c.query<{ m: number }>(`select (extract(hour from (run_at + make_interval(mins => $2::int)) at time zone $3) * 60 + extract(minute from (run_at + make_interval(mins => $2::int)) at time zone $3))::int as m from trip_runs where id = $1::bigint`, [run, n, R.tz])).rows[0]!.m;
      for (const o of ops) await ev(c, o.id, "run_late", "member", actorId, { es: `La salida va tarde: sale a las ${horaL(nueva)}`, en: `The departure is late: leaves at ${horaL(nueva)}` });
      despues = async () => { for (const o of ops) await avisarCliente(o.num, "viaje_tarde", { nueva: horaL(nueva) }); };
      return ok1;
    }
    if (paso === "salio") {
      if (R.st !== "scheduled") return no("Esa salida ya cambió.", "That departure already changed.");
      await c.query(`update trip_runs set status = 'departed', departed_at = now(), updated_at = now() where id = $1::bigint`, [run]);
      for (const o of ops) { if ((await c.query(`update operations set status_detail = 'camino', updated_at = now() where id = $1::bigint and status = 'confirmed'`, [o.id])).rowCount) await ev(c, o.id, "run_departed", "member", actorId); }
      despues = async () => { for (const o of ops) await avisarCliente(o.num, "viaje_salio"); };
      return ok1;
    }
    if (R.st !== "departed") return no("Primero marca «Salió».", "Mark “Left” first.");
    await c.query(`update trip_runs set status = 'arrived', arrived_at = now(), updated_at = now() where id = $1::bigint`, [run]);
    for (const o of ops) { if ((await c.query(`update operations set status = 'done', status_detail = 'llego', done_at = now(), updated_at = now() where id = $1::bigint and status = 'confirmed'`, [o.id])).rowCount) await ev(c, o.id, "run_arrived", "member", actorId); }
    despues = async () => { for (const o of ops) await avisarCliente(o.num, "viaje_llego"); };
    return ok1;
  });
  if (r.ok && despues) await (despues as () => Promise<void>)();
  return r;
}
export async function cancelarSalida(negocio: string, run: string, motivo: string, actorId: string, pagar: boolean): Promise<ResV & { n?: number; devolucion?: DevCuenta }> {
  const mot = String(motivo ?? "").replace(/[\u0000-\u001F\u007F]/g, " ").trim().slice(0, 200);
  if (!ID.test(run)) return no("Esa salida no existe.", "That departure does not exist.");
  if (mot.length < 4) return no("Escribe el motivo: los pasajeros lo ven.", "Write the reason: passengers see it.");
  let ops: { id: string; num: string; status: string; pay: string | null }[] = [];
  const r = await tx(async (c): Promise<ResV> => {
    await c.query(`select pg_advisory_xact_lock(hashtext('salida:' || $1))`, [run]);
    const R = (await c.query<{ st: string }>(`select status as st from trip_runs where id = $1::bigint and business_id = $2 for update`, [run, negocio])).rows[0];
    if (!R || R.st !== "scheduled") return no("Esa salida ya cambió.", "That departure already changed.");
    ops = (await c.query<{ id: string; num: string; status: string; pay: string | null }>(
      `select o.id::text, o.number as num, o.status, o.pay_status as pay from run_seats s join operations o on o.id = s.operation_id where s.run_id = $1::bigint and s.status in ('held', 'boarded', 'noshow') and o.status in ('pending', 'change_proposed', 'confirmed') for update of o`, [run])).rows;
    const sinPermiso = faltaCobros(ops, pagar); if (sinPermiso) return sinPermiso;
    for (const o of ops) {
      await c.query(`update run_seats set status = 'cancelled', updated_at = now() where operation_id = $1::bigint and run_id = $2::bigint`, [o.id, run]);
      await c.query(`update operations set status = 'cancelled', cancelled_by = 'business', cancelled_at = now(), cancel_reason = 'salida', details = details || $2::jsonb, updated_at = now() where id = $1::bigint`, [o.id, JSON.stringify({ motivoNeg: mot })]);
      await c.query(`update change_proposals set status = 'declined', answered_at = now() where operation_id = $1::bigint and status = 'open'`, [o.id]);
      await ev(c, o.id, "run_cancelled", "member", actorId, { es: `El negocio canceló la salida: ${mot}`, en: `The business cancelled the departure: ${mot}` });
    }
    await c.query(`update trip_runs set status = 'cancelled', cancel_reason = $2, seats_booked = 0, updated_at = now() where id = $1::bigint`, [run, mot]);
    return ok1;
  });
  if (!r.ok) return r;
  // 9v · Lo que de verdad pasó con el dinero de cada pasajero (devolverAlCancelar: hecha · en camino · fallida, que alerta al equipo · liberada · nada), en su
  // aviso ({dinero}) y en lo que ve el negocio; nunca «todos reciben su dinero» sin mirar.
  let devolucion = sinDevoluciones();
  for (const o of ops) {
    const p = (await qAcceso<{ id: string; amount: number; refunded: number }>({ negocio }, `select id::text, amount_cents as amount, refunded_cents as refunded from payments where operation_id = $1::bigint and kind = 'full'`, [o.id])).rows[0];
    const d = await devolverAlCancelar({ id: o.id, pay: o.pay, pid: p?.id ?? null, amount: p?.amount ?? null, refunded: p?.refunded ?? null }, { actorId, motivo: "El negocio canceló la salida", idem: `vsx-${o.num}` });
    devolucion = contar(devolucion, d);
    await avisarCliente(o.num, "viaje_cancelada", { motivo: mot, dinero: dineroAlCancelar(d) });
  }
  return { ok: true, n: ops.length, devolucion };
}
/* 23 dic (TR-1, regla 1) · El negocio cancela un vehículo completo, una mudanza o una caja que no ha recogido, con motivo: vuelve todo. El asiento se cancela con su salida. */
export async function negocioCancela(negocio: string, numero: string, motivo: string, actorId: string, pagar: boolean): Promise<ResV & { devolucion?: DevCuenta }> {
  const mot = String(motivo ?? "").replace(/[\u0000-\u001F\u007F]/g, " ").trim().slice(0, 200);
  if (!NUM_V.test(numero)) return no("Ese viaje no existe.", "That trip does not exist.");
  if (mot.length < 4) return no("Escribe el motivo: tu cliente lo ve.", "Write the reason: your customer sees it.");
  let id = "";
  const r = await tx(async (c): Promise<ResV> => {
    await candadoViaje(c, numero);
    await ponerAcceso(c, { negocio });
    const o = await leerViaje(c, "o.business_id = $1 and o.number = $2", [negocio, numero], true);
    if (!o || o.status !== "confirmed") return no("Este viaje ya cambió.", "This trip already changed.");
    if (o.det.run) return no("Este pasajero va en una salida: cancela la salida.", "This passenger is on a departure: cancel the departure.");
    if (o.det.k === "caja" && o.detail) return no("Ya recogiste la caja: entrégala o escribe a Soporte.", "You already picked up the box: deliver it or write to Support.");
    const sinPermiso = faltaCobros(o, pagar); if (sinPermiso) return sinPermiso;
    id = o.id;
    return (await cancelarEntero(c, { id, razon: "negocio", motivo: mot, sinMarcar: false, por: "business", actorId, nota: { es: `El negocio canceló: ${mot}`, en: `The business cancelled: ${mot}` } })) ? ok1 : no("Este viaje ya cambió.", "This trip already changed.");
  });
  if (!r.ok) return r;
  const d = await devolverEntero(id, numero, "negocio", actorId);
  await avisarCliente(numero, "viaje_neg_cx", { motivo: mot, dinero: dineroAlCancelar(d) });
  return { ok: true, devolucion: contar(sinDevoluciones(), d) };
}
/* Abordó / No llegó (por pasajero; el cobro no cambia). */
export async function abordo(negocio: string, numero: string, si: boolean, actorId: string): Promise<ResV> {
  if (!NUM_V.test(numero)) return no("Ese viaje no existe.", "That trip does not exist.");
  return tx(async (c): Promise<ResV> => {
    await candadoViaje(c, numero);
    await ponerAcceso(c, { negocio });
    const o = await leerViaje(c, "o.business_id = $1 and o.number = $2", [negocio, numero], true);
    if (!o || o.status !== "confirmed" || !o.det.run) return no("Este viaje ya cambió.", "This trip already changed.");
    await c.query(`update run_seats set status = $3, updated_at = now() where operation_id = $1::bigint and run_id = $2::bigint and status in ('held', 'boarded', 'noshow')`, [o.id, o.det.run, si ? "boarded" : "noshow"]);
    await ev(c, o.id, si ? "boarded" : "noshow", "member", actorId);
    return ok1;
  });
}
/* Vehículo completo: salió · llegó (por viaje). */
export async function pasoViaje(negocio: string, numero: string, paso: "salio" | "llego", actorId: string): Promise<ResV> {
  if (!NUM_V.test(numero)) return no("Ese viaje no existe.", "That trip does not exist.");
  let despues: (() => Promise<void>) | null = null;
  const r = await tx(async (c): Promise<ResV> => {
    await ponerAcceso(c, { negocio });
    const o = await leerViaje(c, "o.business_id = $1 and o.number = $2", [negocio, numero], true);
    if (!o || o.status !== "confirmed" || (o.det.k !== "priv" && o.det.k !== "cotiza")) return no("Este viaje ya cambió.", "This trip already changed.");
    if (paso === "salio") {
      if (o.detail === "camino") return no("Ya salió.", "Already left.");
      await c.query(`update operations set status_detail = 'camino', updated_at = now() where id = $1::bigint`, [o.id]); await ev(c, o.id, "run_departed", "member", actorId);
      despues = async () => { await avisarCliente(numero, "viaje_salio"); }; return ok1;
    }
    if (o.detail !== "camino") return no("Primero marca «Salió».", "Mark “Left” first.");
    await c.query(`update operations set status = 'done', status_detail = 'llego', done_at = now(), updated_at = now() where id = $1::bigint`, [o.id]); await ev(c, o.id, "run_arrived", "member", actorId);
    despues = async () => { await avisarCliente(numero, "viaje_llego"); }; return ok1;
  });
  if (r.ok && despues) await (despues as () => Promise<void>)();
  return r;
}

/* ── El barrido: vence lo pendiente, la otra salida sin respuesta. Idempotente. ── */
export async function barrerViajes(f: { negocio?: string; userId?: string; numero?: string } = {}) {
  await avisarSinSalir(f.negocio);
  const w: string[] = [], a: unknown[] = [];
  if (f.negocio) { a.push(f.negocio); w.push(`o.business_id = $${a.length}`); }
  if (f.userId) { a.push(f.userId); w.push(`o.user_id = $${a.length}::uuid`); }
  if (f.numero) { a.push(f.numero); w.push(`o.number = $${a.length}`); }
  const y = w.length ? ` and ${w.join(" and ")}` : "";
  const L = (await db().query<{ id: string; num: string; st: string }>(
    `select o.id::text, o.number as num, o.status as st from operations o where o.kind = 'trip' and o.status in ('pending', 'change_proposed') and o.respond_by < now()${y} limit 50`, a)).rows;
  for (const v of L) {
    const hecho = await tx(async (c) => {
      await candadoViaje(c, v.num);
      const o = (await c.query<{ st: string }>(`select status as st from operations where id = $1::bigint for update`, [v.id])).rows[0];
      if (!o || o.st !== v.st) return false;
      await soltarAsientos(c, v.id);
      if (v.st === "pending") {
        await c.query(`update operations set status = 'expired', status_detail = case when status_detail = 'precio' then 'precio_vencido' else 'sin_respuesta' end, updated_at = now() where id = $1::bigint`, [v.id]);
        await c.query(`update written_totals set status = 'expired' where operation_id = $1::bigint and status = 'sent'`, [v.id]);
      }
      else { await c.query(`update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now(), cancel_reason = 'alt_vencida', updated_at = now() where id = $1::bigint`, [v.id]); await c.query(`update change_proposals set status = 'expired', answered_at = now() where operation_id = $1::bigint and status = 'open'`, [v.id]); }
      await ev(c, v.id, v.st === "pending" ? "expired" : "cancelled", "system", null, v.st === "pending" ? { es: "No contestaron a tiempo", en: "No reply in time" } : { es: "No respondió a la otra salida", en: "No answer to the other departure" });
      return true;
    });
    if (!hecho) continue;
    const s = await soltarRetencion(v.id, { es: "La reserva del viaje venció sin respuesta", en: "The trip booking expired without a reply" });
    if (v.st === "pending") await avisarCliente(v.num, "viaje_exp", { dinero: dineroSoltado(s) });
    // «Otra salida» que el cliente no contestó: se cancela y se avisa a los dos, una vez (solo quien la cancela avisa; otra pasada ya no la ve). Con lo que pasó con la retención.
    else {
      await avisarCliente(v.num, "viaje_alt_fin", { dinero: dineroSoltado(s) });
      await avisarNeg(v.num, "biz_viaje_alt_fin", { dinero: soloCobros(soltadaO(s, s.e === "liberada" ? { es: " Se liberó lo retenido.", en: " The hold was released." } : { es: " No se cobró nada.", en: " Nothing was charged." }, "negocio")) });
    }
  }
}

/* Salidas con pasajeros que a los 15 min de su hora (o de la hora nueva si «va tarde») no marcaron «Salió»: un aviso a cada
   pasajero y uno al negocio, UNA vez (late_alert_at se marca en la misma sentencia que las elige: dos barridos a la vez no
   avisan dos veces). */
async function avisarSinSalir(negocio?: string) {
  const R = (await db().query<{ run: string; nums: string[] }>(
    `update trip_runs r set late_alert_at = now(), updated_at = now()
      where r.id in (select r2.id from trip_runs r2 where r2.status = 'scheduled' and r2.late_alert_at is null and coalesce(r2.late_until, r2.run_at) < now() - make_interval(mins => ${cfgSql("viaje_aviso_min")})
                       and r2.run_at > now() - interval '6 hours' and ($1::text is null or r2.business_id = $1)
                       and exists (select 1 from run_seats s join operations o on o.id = s.operation_id where s.run_id = r2.id and s.status in ('held', 'boarded') and o.status = 'confirmed')
                     order by r2.run_at limit 50 for update skip locked)
      returning r.id::text as run, (select array_agg(o.number order by o.id) from run_seats s join operations o on o.id = s.operation_id where s.run_id = r.id and s.status in ('held', 'boarded') and o.status = 'confirmed') as nums`,
    [negocio ?? null])).rows;
  for (const x of R) {
    for (const n of x.nums ?? []) await avisarCliente(n, "viaje_retraso").catch(() => undefined);
    if (x.nums?.[0]) await avisarNeg(x.nums[0], "biz_salida_sin_salir").catch(() => undefined);
  }
}

/* ── El viaje del cliente (APP-NEG-TRANS-ESTADO) ── */
export type ViajeVista = {
  // 9v · Las devoluciones que no están hechas: en camino o que no salieron (cobros › devolucionesDe).
  devolucion: { camino: number; fallida: number };
  numero: string; status: string; detalle: string | null; negocio: { id: string; nombre: string; telefono: string | null; direccion: string | null; alConfirmar: boolean }; svc: Bi; svcId: string; k: string;
  ymd: string; m: number; adults: number; kids: number; childSeat: boolean; bagsIncl: number; bagsExtra: number; inc: Bi[]; from: Bi | null; to: Bi | null; pickup: string | null;
  tot: number; pago: { st: string | null; monto: number; devuelto: number; marca: string | null; l4: string | null }; horasFaltan: number; cobroMitad: number; motivoNeg: string | null;
  alt: { ymd: string; m: number } | null; tarde: number | null; linea: { at: number; kind: string; note: Bi | null }[];
  // 4y-2: caja (cajas, destinatario descifrado solo para su dueño, rastreo) y mudanza (fotos, destino, precio cerrado)
  boxes: number; dest: Destino | null; rastreo: string | null; fotos: string[]; drop: string | null; precio: Precio | null;
  cambio: CambioV | null; // el negocio pide cambiar la hora o el precio de lo confirmado: sin tu OK queda como estaba
  cx: string | null; ayuda: "abierta" | "decidida" | "puede" | null; // por qué se canceló; y la ayuda: abierta, un «no llegó» ya decidido, o se puede pedir
  salida: SalidaViaje; // qué pasa si cancela ahora, y «no ha llegado»
};
export async function viajeVista(userId: string, numero: string): Promise<ViajeVista | null> {
  if (!NUM_V.test(numero)) return null;
  await barrerViajes({ userId, numero });
  const o = await leerViajeComo({ usuario: userId }, "o.user_id = $1 and o.number = $2", [userId, numero]);
  if (!o) return null;
  const [B, P, E, R] = await Promise.all([
    qAcceso<{ phone: string | null; address: string | null; alConfirmar: boolean; marca: string | null; l4: string | null }>({ usuario: userId }, `select b.phone, case when b.works_from_home and not ${VE_LA_CASA("o")} then null else b.address end as address, (b.works_from_home and b.address is not null and o.status not in ('confirmed', 'done')) as "alConfirmar", p.card_brand as marca, p.card_last4 as l4 from businesses b join operations o on o.id = $2::bigint left join payments p on p.operation_id = o.id and p.kind = 'full' where b.id = $1`, [o.biz, o.id]),
    db().query<{ ymd: string; m: number }>(`select proposed->>'ymd' as ymd, (proposed->>'m')::int as m from change_proposals where operation_id = $1::bigint and side = 'business' and status = 'open' order by id desc limit 1`, [o.id]),
    db().query<{ at: number; kind: string; note: Bi | null }>(`select (extract(epoch from at) * 1000)::float8 as at, kind, note from operation_events where operation_id = $1::bigint order by id`, [o.id]),
    o.det.run ? db().query<{ m: number | null }>(`select case when late_until is null then null else (extract(hour from late_until at time zone $2) * 60 + extract(minute from late_until at time zone $2))::int end as m from trip_runs where id = $1::bigint`, [String(o.det.run), o.tz]) : Promise.resolve({ rows: [] as { m: number | null }[] }),
  ]);
  const d = o.det, b = B.rows[0];
  return {
    numero, status: o.status, detalle: o.detail, salida: alCancelarViaje(o), cx: o.cx, ayuda: o.ayuda ? o.ayuda : o.status === "confirmed" && o.marcado ? "puede" : null, cambio: o.status === "confirmed" ? await cambioAbierto(db(), o.id) : null, negocio: { id: o.biz, nombre: o.negocio, telefono: b?.phone ?? null, direccion: b?.address ?? null, alConfirmar: !!b?.alConfirmar }, svc: (d.svc as Bi | undefined) ?? { es: "Viaje", en: "Trip" }, svcId: String(d.svcId ?? ""), k: String(d.k),
    ymd: o.ymd, m: o.m, adults: Number(d.adults ?? 1), kids: Number(d.kids ?? 0), childSeat: !!d.childSeat, bagsIncl: Number(d.bagsIncl ?? 0), bagsExtra: Number(d.bagsExtra ?? 0),
    inc: (d.inc as Bi[] | undefined) ?? [], from: (d.from as Bi | null) ?? null, to: (d.to as Bi | null) ?? null, pickup: (d.pickup as { t: string } | null)?.t ?? null,
    tot: o.tot, pago: { st: pagoDicho(o.status, o.pay, o.codigo ?? null), monto: o.amount ?? o.tot, devuelto: o.refunded ?? 0, marca: b?.marca ?? null, l4: b?.l4 ?? null }, horasFaltan: o.hours_to, cobroMitad: Number(d.cobroMitad ?? 0), motivoNeg: (d.motivoNeg as string | undefined) ?? null,
    alt: P.rows[0] ?? null, tarde: R.rows[0]?.m ?? null, linea: E.rows,
    devolucion: await devolucionesDe(o.id),
    boxes: Number(d.boxes ?? 0), dest: d.k === "caja" ? await destinatarioDe(o.id, { usuario: userId }) : null, rastreo: ((d.tracking as { code?: string } | undefined)?.code) ?? null,
    fotos: d.k === "cotiza" ? await fotosDe(o.id) : [], drop: (d.drop as string | undefined) ?? null, precio: d.k === "cotiza" ? await precioDe(o.id) : null,
  };
}

/* ── El panel: Hoy › Salidas y los que esperan respuesta ── */
export type FilaViaje = { numero: string; st: string; who: string; svc: Bi; k: string; ymd: string; m: number; adults: number; kids: number; childSeat: boolean; bagsExtra: number; tot: number; resp: number | null; detalle: string | null; run: string | null; abordo: string | null;
  pasada: boolean }; // terminó y nadie marcó cómo
export type SalidaPanel = { run: string; svc: Bi; ymd: string; m: number; total: number; fuera: number; booked: number; st: string; tarde: number | null; chofer: string | null; dinero: boolean; pasajeros: FilaViaje[] };
export async function viajesHoy(negocio: string): Promise<{ esperan: FilaViaje[]; salidas: SalidaPanel[]; privados: FilaViaje[]; choferes: { id: string; nombre: string }[] }> {
  await barrerViajes({ negocio });
  const L = (await db().query<FilaViaje>(
    `select /* pantalla */ o.number as numero, o.status as st, coalesce(nullif(u.first_name, ''), 'Cliente') || coalesce(' ' || left(nullif(u.last_name, ''), 1) || '.', '') as who, o.details->'svc' as svc, o.details->>'k' as k,
            (o.scheduled_at at time zone c.timezone)::date::text as ymd, (extract(hour from o.scheduled_at at time zone c.timezone) * 60 + extract(minute from o.scheduled_at at time zone c.timezone))::int as m,
            coalesce((o.details->>'adults')::int, 1) as adults, coalesce((o.details->>'kids')::int, 0) as kids, coalesce((o.details->>'childSeat')::boolean, false) as "childSeat",
            coalesce((o.details->>'bagsExtra')::int, 0) as "bagsExtra", o.total_cents as tot, (extract(epoch from o.respond_by) * 1000)::float8 as resp, o.status_detail as detalle, o.details->>'run' as run,
            (select s.status from run_seats s where s.operation_id = o.id and s.run_id = entero_o_nulo(o.details->>'run')) as abordo,
            o.status = 'confirmed' and o.details->>'k' <> 'caja' and o.scheduled_at + make_interval(mins => coalesce(o.duration_min, 60)) < now() as pasada
       from operations o join users u on u.id = o.user_id join cities c on c.id = o.city_id
      where o.business_id = $1 and o.kind = 'trip' and o.status in ('pending', 'change_proposed', 'confirmed')
      order by o.scheduled_at limit 600`, [negocio])).rows;
  const runs = [...new Set(L.filter((x) => x.st === "confirmed" && x.run).map((x) => x.run!))];
  const R = runs.length ? (await db().query<Omit<SalidaPanel, "pasajeros">>(
    `select r.id::text as run, i.name as svc, (r.run_at at time zone c.timezone)::date::text as ymd, (extract(hour from r.run_at at time zone c.timezone) * 60 + extract(minute from r.run_at at time zone c.timezone))::int as m,
            r.seats_total as total, r.seats_outside as fuera, r.seats_booked as booked, r.status as st, r.driver_id::text as chofer,
            exists (select 1 from run_seats s join operations o on o.id = s.operation_id where s.run_id = r.id and s.status in ('held', 'boarded', 'noshow') and ((o.status = 'confirmed' and o.pay_status = 'held') or o.pay_status in ('captured', 'partially_refunded'))) as dinero,
            case when r.late_until is null then null else (extract(hour from r.late_until at time zone c.timezone) * 60 + extract(minute from r.late_until at time zone c.timezone))::int end as tarde
       from trip_runs r join items i on i.id = r.item_id join cities c on c.id = r.city_id where r.id = any($1::bigint[]) order by r.run_at`, [runs])).rows : [];
  return { esperan: L.filter((x) => x.st === "pending" || x.st === "change_proposed"), salidas: R.map((r) => ({ ...r, pasajeros: L.filter((x) => x.st === "confirmed" && x.run === r.run) })),
    privados: L.filter((x) => x.st === "confirmed" && !x.run),
    choferes: R.length ? (await db().query<{ id: string; nombre: string }>(`select id::text, display_name as nombre from delivery_drivers where business_id = $1 and status = 'active' order by display_name`, [negocio])).rows : [] };
}
export type ViajePanelV = FilaViaje & { cambio: CambioV | null; puede: { cancelar: boolean; cambiar: boolean }; hoy: string; // el cambio que espera al cliente, y lo que el negocio puede hacer ahora
  pickup: string | null; espera: boolean; millas: number | null; prov: string | null; // espera: la dirección se ve al confirmar
  nota: string | null; pay: string | null; dicho: string | null /* el pago como se dice (pagoDicho) */; alt: { ymd: string; m: number } | null; otras: { run: string; ymd: string; m: number; quedan: number }[]; eventos: { at: number; kind: string; note: Bi | null }[];
  boxes: number; dest: Destino | null; rastreo: string | null; fotos: string[]; drop: string | null; precio: Precio | null;
  destDias: number }; // 9n-5 · a los cuántos días se borra el destinatario (con las notas cifradas: Configuración · sp_notas_purga_dias)
export async function viajePanel(negocio: string, numero: string): Promise<ViajePanelV | null> {
  if (!NUM_V.test(numero)) return null;
  await barrerViajes({ negocio, numero });
  if (await yaEraDeOtro(negocio, numero)) return null;
  const o = await leerViajeComo({ negocio }, "o.business_id = $1 and o.number = $2", [negocio, numero]);
  if (!o) return null;
  const d = o.det;
  // Lo que va con la dirección de la persona (dónde recoger, a dónde va la mudanza y el destinatario de la caja), por la misma regla (lib/lugar-auto.ts
  // direccionCita): completo solo con el viaje confirmado; antes, las millas de la zona y la calle de destino sin número; después, nada.
  const lugar = await direccionCita(db(), { negocio, opId: o.id }), exacto = !!lugar?.exacto, espera = !!lugar && !exacto, drop = (d.drop as string | undefined) ?? null;
  const dropZona = espera && drop ? (await db().query<{ z: string | null }>(`select nullif(calle_sin_numero($1), '') as z`, [drop])).rows[0]?.z ?? null : null;
  const [E, P, N] = await Promise.all([
    db().query<{ at: number; kind: string; note: Bi | null }>(`select (extract(epoch from at) * 1000)::float8 as at, kind, note from operation_events where operation_id = $1::bigint order by id`, [o.id]),
    db().query<{ ymd: string; m: number }>(`select proposed->>'ymd' as ymd, (proposed->>'m')::int as m from change_proposals where operation_id = $1::bigint and side = 'business' and status = 'open' order by id desc limit 1`, [o.id]),
    db().query<{ nota: string | null; resp: number | null }>(`select customer_note as nota, (extract(epoch from respond_by) * 1000)::float8 as resp from operations where id = $1::bigint`, [o.id]),
  ]);
  // Otras salidas con cupo de la misma ruta (hoy y los próximos días) para «Otra salida».
  const seats = Number(d.adults ?? 0) + Number(d.kids ?? 0);
  let otras: ViajePanelV["otras"] = [];
  if (d.k === "asiento") {
    const hoy = (await db().query<{ d: string }>(`select (now() at time zone $1)::date::text as d`, [o.tz])).rows[0]!.d;
    // Las 6 salidas con cupo más cercanas a la que pidió (antes o después), en orden.
    const t0 = (await db().query<{ d: number }>(`select ($1::date - $2::date)::int as d`, [o.ymd, hoy])).rows[0]!.d * 1440 + o.m;
    const cand: (ViajePanelV["otras"][number] & { t: number })[] = [];
    for (let i = 0; i < DIAS_VIAJE; i++) {
      const ymd = (await db().query<{ d: string }>(`select ($1::date + $2::int)::text as d`, [hoy, i])).rows[0]!.d;
      for (const r of await salidasDe(negocio, ymd, db(), o.id)) if (r.item === String(d.svcId) && r.run !== d.run && r.futura && !r.cancelada && r.quedan >= seats) cand.push({ run: r.run, ymd, m: r.m, quedan: r.quedan, t: i * 1440 + r.m });
    }
    otras = cand.sort((a, z) => Math.abs(a.t - t0) - Math.abs(z.t - t0)).slice(0, 6).sort((a, z) => a.t - z.t).map(({ t: _t, ...r }) => r);
  }
  return { numero, st: o.status, who: o.cliente ?? "Cliente", svc: (d.svc as Bi | undefined) ?? { es: "Viaje", en: "Trip" }, k: String(d.k), ymd: o.ymd, m: o.m, adults: Number(d.adults ?? 1), kids: Number(d.kids ?? 0), childSeat: !!d.childSeat, bagsExtra: Number(d.bagsExtra ?? 0),
    tot: o.tot, resp: N.rows[0]?.resp ?? null, detalle: o.detail, run: (d.run as string | null) ?? null, abordo: null, pasada: o.termino, cambio: o.status === "confirmed" ? await cambioAbierto(db(), o.id) : null, puede: { cancelar: o.status === "confirmed" && !o.det.run && !(o.det.k === "caja" && !!o.detail), cambiar: o.status === "confirmed" && !o.marcado && !o.past }, hoy: (await db().query<{ d: string }>(`select (now() at time zone $1)::date::text as d`, [o.tz])).rows[0]!.d, pickup: lugar?.exacto ? lugar.dir : null, espera, millas: lugar?.millas ?? null, nota: N.rows[0]?.nota ?? null, pay: o.pay, dicho: pagoDicho(o.status, o.pay, o.codigo ?? null),
    alt: P.rows[0] ?? null, otras, eventos: E.rows,
    boxes: Number(d.boxes ?? 0), dest: d.k === "caja" && exacto ? await destinatarioDe(o.id, { negocio }) : null, prov: d.k === "caja" && espera ? String(d.prov ?? "") || null : null, rastreo: ((d.tracking as { code?: string } | undefined)?.code) ?? null,
    fotos: d.k === "cotiza" ? await fotosDe(o.id) : [], drop: exacto ? drop : dropZona, precio: d.k === "cotiza" ? await precioDe(o.id) : null,
    destDias: await valor("sp_notas_purga_dias") };
}
