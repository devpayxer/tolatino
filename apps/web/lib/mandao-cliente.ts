import "server-only";
import { createHash } from "node:crypto";
import { db, tx } from "./db";
import { usd } from "./dinero-comun";
import * as GENTE from "./mandao-gente";
import { asentarEntrega, cobrarAlRepartidor, retenerTramo, soltarCobro } from "./repartidor-dinero";
import { cambiarRepeticion, crearEnvio, envioDeQuienPide, moverTramo, nuevoLink, PRECIO_CAMBIO, repetirCadaSemana as repetirBase, revocarLink, type Bloqueo, type Lugar, type NuevoEnvio, type PapelPaso } from "./reparto-envios";
import { cotizar, type Cotizacion } from "./reparto-tarifas";
import type { Punto } from "./ruta-servidor";
import type { PoolClient } from "pg";
import { qAcceso } from "./acceso-db";
import { fijarTarjeta, tarjetaParaCobrar } from "./tarjeta-viva";

/* 9w-11 · El servidor de la app de quien pide un Mandao (diseño R-002: Mandao-App.dc.html y Envio-Link.dc.html; plan repartidor-envios-mandao.md §2.4,
   §3, §5.3 y §6.2). Las pantallas llaman SOLO a este archivo (y a verLink/actuarLink de reparto-envios.ts para el link); aquí se decide todo:
   - «Tu gente» (mandao_contacts, lib/mandao-gente.ts): el teléfono se guarda cifrado y NUNCA sale (sale «••23»); la dirección la ubica el servidor.
   - La cotización la hace el servidor (cotizar → cotizar_tramo, 0268): la pantalla no calcula ni el viaje ni el total (guardián mandaoPrecioDelServidor) y
     lo que pasa de la distancia máxima de la ciudad no se pide (guardián mandaoLejosNoSePide), tampoco cuando la otra persona pone su dirección por el link
     (reparto-envios.ts › actuarLink).
   - Pedir = crear + atar EN LA MISMA transacción las cotizaciones que la persona VIO (si la tarifa cambió, vencieron o el total no es el del servidor, no
     nace nada: se rechaza con el precio nuevo) + retener cada tramo y la propina (repartidor-dinero.ts › retenerTramo; la propina, 100 % del repartidor) +
     abrir la búsqueda si es «ahora». Si el banco rechaza, el Mandao se cancela solo y no queda nada retenido: se pide otra vez con otra clave.
   - Cancelar: gratis mientras ningún repartidor va en camino; con uno en camino, el cargo de la tarifa de SU cotización (cancel_cents, entero al
     repartidor) y solo si la persona lo vio (la base también lo exige: 0277 delivery_legs_cancelar_con_cargo); después de recoger, no.
   - Calificar: una vez, solo quien lo pidió, con el Mandao entregado (la base lo impone: mandao_orders); la propina de después por el mismo camino de
     cargos (leg_charges.after_delivery), una vez.
   Cada función recibe el id de la SESIÓN (userId): nunca un id que mande la pantalla. Lo de otra persona «no existe».
   9w-12c · El total con propina lo dice la cotización (totalConPropinaCents; la pantalla no suma). La nota para el repartidor se guarda con el pago
   (mandao_orders.driver_note, 0282). La foto de lo que mandas se ata a su operación al pedir. La tarjeta: lo que se retiene con la persona en la app
   la deja guardada en su cliente de Stripe (setup_future_usage) para lo que se cobra después sin ella (el «cada semana», la dirección que pone la otra
   persona), que va «fuera de sesión». Y lo que corre el barrido (lib/mandao-barrido.ts): pedirCadaSemana y terminarCancelacion. */

export type Bi = { es: string; en: string };
export type No = { ok: false; msg: Bi };
const no = (es: string, en: string): No => ({ ok: false, msg: { es, en } });
const UUIDRE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/, ID = /^\d{1,18}$/, NUM = /^MD-\d{1,12}$/, PM = /^pm_[A-Za-z0-9_]{3,200}$/;
const ISO = (x: string) => `to_char((${x}) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`;
const NO_EXISTE = () => no("Ese Mandao no existe.", "That Mandao doesn't exist.");
const PROPINA_MAX = 20_000;
/* Un Mandao programado se paga (se retiene) al pedir: la retención dura unos 7 días, así que se programa hasta 6 días adelante (plan §3.3). */
const PROGRAMA_DIAS = 6;

/* ════════════════════ Tu gente ════════════════════ */
export type { Contacto, ContactoNuevo, LugarIn } from "./mandao-gente";
/* Tus personas activas, las más usadas primero (hasta 100; sin N+1). */
export const tuGente = GENTE.tuGente;
/* Agregar a alguien (nombre 2–40, teléfono de EE. UU. —en pruebas +1570555xxxx—, dirección opcional y ubicada por el servidor). El mismo teléfono otra
   vez = la misma persona (devuelve su id; no duplica). */
export const agregarContacto = GENTE.agregarContacto;
/* Editar a alguien de tu gente: cómo le dices y su dirección (nombre y teléfono no cambian). De otra persona: no existe. */
export const editarContacto = GENTE.editarContacto;
/* Quitar de tu gente (estado: nada se borra). Los Mandaos que ya pediste no cambian. */
export const quitarContacto = GENTE.quitarContacto;

/* ════════════════════ Cotizar y pedir ════════════════════ */
export type TipoMandao = "send" | "fetch" | "between";   // «Mandar algo» · «Que me traigan algo» · «De una persona a otra»
/* Lo que define el viaje (paso 1 y 2 del asistente). Siempre con contactos de «tu gente» (un contacto nuevo se agrega antes con agregarContacto). */
export type BorradorMandao = {
  ciudad: string;
  tipo: TipoMandao;
  vuelta: boolean;                         // «Que traigan algo de vuelta» (se cobra la vuelta)
  miDireccion?: string | null;             // send/fetch: una dirección guardada tuya (user_addresses.id)
  para: string;                            // el contacto: send = quien recibe; fetch = de quien se trae; between = quien recibe
  de?: string | null;                      // between: quien lo entrega (con su dirección guardada)
  direccion: "guardada" | "laPone" | { otra: GENTE.LugarIn };   // la del contacto `para`: la guardada, «que la ponga» (link) u otra escrita ahora
  propinaCents?: number;                   // la propina que escogió (0 = No): el total con propina lo dice el servidor
};
export type TramoCotizado = {
  seq: number; cotizacion: string; millas: number;
  viajeCents: number;       // «Viaje · 0.9 mi»
  cargoCents: number;       // «Cargo de To'Latino»
  precioCents: number;      // viaje + cargo (lo que se retiene de este tramo)
  lineas: { k: string; cents: number; millas?: number; tarifaCents?: number; minutos?: number }[];   // el desglose del viaje (las palabras las pone la pantalla)
};
export type CotizacionMandao = {
  tramos: TramoCotizado[];  // vacío si la dirección la pone la otra persona (el precio se calcula cuando la ponga)
  totalCents: number;       // la suma de los tramos, sin propina
  propinaCents: number;     // la propina que escogió (la del borrador, validada)
  totalConPropinaCents: number;   // 9w-12c · lo que se paga: tramos + propina (la pantalla lo enseña y lo manda de vuelta tal cual; no suma)
  vence: string;            // ISO: hasta cuándo vale este precio
  maxMillas: number;        // la distancia máxima de la ciudad
  sinPrecio: boolean;       // true = «se calcula cuando <nombre> ponga su dirección»
  // 9w-12h2 (M4) · Con «la pone la otra persona»: lo más que puede costar el viaje (todos sus tramos, a la distancia máxima de la ciudad y con todos los
  // recargos), y eso más la propina. Se enseña («como máximo») y queda en mandao_orders.cap_cents: lo que se retiene nunca pasa de ahí. null = hay precio.
  topeCents: number | null;
  topeConPropinaCents: number | null;
  sinSms?: Bi | null;       // S-78 · la otra persona pidió STOP: el link y el código no le llegarán (se dice antes de pagar)
};
export type Lejos = { millas: number; max: number };

type Resuelto = {
  ciudad: string; tipo: TipoMandao; vuelta: boolean; laPone: boolean;
  otra: GENTE.PersonaServidor & { id: string }; origen: (GENTE.PersonaServidor & { id: string }) | null; miLugar: Lugar | null;
  tramos: { recogida: Punto; entrega: Punto }[];   // vacío si la dirección la pone la otra persona
};
/* El borrador, con los datos de la base: tus contactos (vivos y tuyos), tu dirección guardada, la otra dirección ubicada por el servidor. */
async function resolver(userId: string, b: BorradorMandao): Promise<{ ok: true; r: Resuelto } | No> {
  if (!UUIDRE.test(String(userId))) return no("Entra a tu cuenta.", "Sign in to your account.");
  if (!b || !["send", "fetch", "between"].includes(b.tipo)) return no("Elige qué quieres hacer.", "Choose what you want to do.");
  const ciudad = String(b.ciudad ?? "");
  if (!/^[a-z]{2,8}$/.test(ciudad)) return no("Elige tu ciudad.", "Choose your city.");
  const otra = await GENTE.personaDeContacto(userId, String(b.para ?? ""));
  if (!otra) return no("Elige a la persona.", "Choose the person.");
  let origen: Resuelto["origen"] = null;
  if (b.tipo === "between") {
    if (String(b.de ?? "") === otra.id) return no("Elige dos personas distintas.", "Choose two different people.");
    origen = await GENTE.personaDeContacto(userId, String(b.de ?? ""));
    if (!origen?.lugar) return no("La persona que lo entrega necesita su dirección guardada.", "The person handing it over needs a saved address.");
  }
  let miLugar: Lugar | null = null;
  if (b.tipo !== "between") {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(String(b.miDireccion ?? ""))) return no("Elige tu dirección.", "Choose your address.");
    const a = (await db().query<{ calle: string; apto: string | null; zip: string; notas: string | null; lat: number; lng: number }>(
      `select a.street as calle, a.apt as apto, a.zip, a.instructions as notas, st_y(a.geo::geometry) as lat, st_x(a.geo::geometry) as lng
         from user_addresses a where a.id = $1::uuid and a.user_id = $2::uuid and a.removed_at is null and a.geo is not null`, [String(b.miDireccion ?? ""), userId])).rows[0];
    if (!a) return no("Elige tu dirección.", "Choose your address.");
    miLugar = { calle: a.calle, apto: a.apto, zip: a.zip, notas: a.notas, punto: { lat: a.lat, lng: a.lng } };
  }
  let lugar: GENTE.PersonaServidor["lugar"] = null, laPone = false;
  if (b.direccion === "guardada") {
    if (!otra.lugar) return no("Esa persona no tiene dirección guardada: que la ponga por el link, o escríbela.", "That person has no saved address: let them add it by link, or write it.");
    lugar = otra.lugar;
  } else if (b.direccion === "laPone") laPone = true;
  else if (b.direccion && typeof b.direccion === "object" && "otra" in b.direccion) {
    lugar = await GENTE.ubicarLugar(b.direccion.otra);
    if (!lugar) return no("No encontramos esa dirección. Revísala o mueve el pin a la puerta.", "We couldn't find that address. Check it or move the pin to the door.");
  } else return no("Elige la dirección.", "Choose the address.");
  const o = { ...otra, lugar };
  // 9w-12l1 (C-2) · Cada dirección del Mandao cae en la ciudad del pedido (su código postal es de esa ciudad: cities.zips, lo mismo con que se guarda una
  // dirección, direcciones.ts › guardarDireccion): con una dirección de otra ciudad se saltaría el interruptor y la tarifa de la suya. La que pone la otra
  // persona por el link se mira igual al guardarla (reparto-envios.ts › actuarLink). Guardián mandaoDireccionesEnLaCiudad.
  if (await fueraDeLaCiudad(ciudad, [...(miLugar ? [miLugar.zip] : []), ...(lugar ? [lugar.zip] : []), ...(origen?.lugar ? [origen.lugar.zip] : [])]))
    return no("Esa dirección queda fuera de tu ciudad. El Mandao va dentro de tu ciudad.", "That address is outside your city. Mandao works within your city.");
  const yo = miLugar?.punto, ella = lugar?.punto, de = origen?.lugar?.punto;
  const ida = laPone ? null : b.tipo === "send" ? { recogida: yo!, entrega: ella! } : b.tipo === "fetch" ? { recogida: ella!, entrega: yo! } : { recogida: de!, entrega: ella! };
  // El mismo lugar en las dos puntas (a menos de 50 m; la base lo vuelve a exigir para «entre dos»: shipments_completo): no es un viaje.
  if (ida && metros(ida.recogida, ida.entrega) < 50) return no("El origen y el destino son el mismo lugar.", "The pickup and the drop-off are the same place.");
  const tramos = ida ? [ida, ...(b.vuelta ? [{ recogida: ida.entrega, entrega: ida.recogida }] : [])] : [];
  return { ok: true, r: { ciudad, tipo: b.tipo, vuelta: !!b.vuelta, laPone, otra: o, origen, miLugar, tramos } };
}

/* ¿Alguna de estas direcciones queda fuera de la ciudad? (su código postal no es de la ciudad; una ciudad sin códigos postales no tiene Mandao). */
export async function fueraDeLaCiudad(ciudad: string, zips: (string | null | undefined)[]): Promise<boolean> {
  // Revisión de 9w-12l1 · Falla cerrado: una dirección sin código postal (o con uno que no es de 5 números) cuenta como fuera.
  if (zips.some((x) => typeof x !== "string" || !/^\d{5}$/.test(x))) return true;
  const z = zips as string[];
  if (!z.length) return false;
  return !(await db().query<{ ok: boolean }>(`select coalesce((select $2::text[] <@ c.zips from cities c where c.id = $1), false) as ok`, [ciudad, z])).rows[0]?.ok;
}
/* La distancia en línea recta (haversine), en metros. */
function metros(a: Punto, b: Punto): number {
  const r = Math.PI / 180, dLat = (b.lat - a.lat) * r, dLng = (b.lng - a.lng) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLng / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.min(1, Math.sqrt(h)));
}
async function maxMillas(ciudad: string): Promise<number> {
  return Number((await db().query<{ m: string | null }>(`select (reparto_tarifa_vigente($1)).max_miles::text as m`, [ciudad])).rows[0]?.m ?? 0);
}
/* «Muy lejos: 9.2 mi (hasta 8 mi)» (reparto-tarifas.ts › cotizar) → { millas, max }. */
function lejosDe(m: Bi): Lejos | null {
  const x = /^Muy lejos: ([\d.]+) mi \(hasta ([\d.]+) mi\)/.exec(m.es);
  return x ? { millas: Number(x[1]), max: Number(x[2]) } : null;
}
const aTramo = (seq: number, c: Cotizacion): TramoCotizado => ({
  seq, cotizacion: c.id, millas: c.millasViaje, viajeCents: c.precioClienteCents - c.cargoClienteCents, cargoCents: c.cargoClienteCents, precioCents: c.precioClienteCents,
  lineas: c.lineas.map((l) => ({ k: l.k, cents: l.cents, ...(l.miles != null ? { millas: l.miles } : {}), ...(l.rate_cents != null ? { tarifaCents: l.rate_cents } : {}), ...(l.minutes != null ? { minutos: l.minutes } : {}) })),
});
async function cotizarResuelto(userId: string, r: Resuelto, propina: number): Promise<{ ok: true; cot: CotizacionMandao } | (No & { lejos?: Lejos })> {
  const max = await maxMillas(r.ciudad);
  if (r.laPone) {
    const tope = await topeLaPone(r);
    if (tope == null) return no("Esto todavía no está disponible en tu ciudad.", "This isn't available in your city yet.");
    return { ok: true, cot: { tramos: [], totalCents: 0, propinaCents: propina, totalConPropinaCents: propina, vence: new Date().toISOString(), maxMillas: max, sinPrecio: true,
      topeCents: tope, topeConPropinaCents: tope + propina } };
  }
  const out: TramoCotizado[] = [];
  let vence = "";
  for (const [i, t] of r.tramos.entries()) {
    const q = await cotizar({ ciudad: r.ciudad, tipo: "mandao", recogida: t.recogida, entrega: t.entrega, por: userId });
    if (!q.ok) { const l = lejosDe(q.msg); return l ? { ok: false, msg: q.msg, lejos: l } : { ok: false, msg: q.msg }; }
    out.push(aTramo(i + 1, q.cot));
    if (!vence || q.cot.vence < vence) vence = q.cot.vence;
  }
  const total = out.reduce((a, x) => a + x.precioCents, 0);
  return { ok: true, cot: { tramos: out, totalCents: total, propinaCents: propina, totalConPropinaCents: total + propina, vence, maxMillas: max, sinPrecio: false, topeCents: null, topeConPropinaCents: null } };
}
/* 9w-12h2 (M4) · El tope de «la pone la otra persona»: el de un tramo en la tarifa vigente (0289 › mandao_tope_tramo), por cada tramo (con vuelta, dos). */
async function topeLaPone(r: Resuelto): Promise<number | null> {
  const t = (await db().query<{ t: number | null }>(`select mandao_tope_tramo($1) as t`, [r.ciudad])).rows[0]?.t ?? null;
  return t == null || !Number.isInteger(Number(t)) || Number(t) <= 0 ? null : Number(t) * (r.vuelta ? 2 : 1);
}
const propinaOk = (x: unknown): x is number => Number.isInteger(x) && (x as number) >= 0 && (x as number) <= PROPINA_MAX;

/* El precio del viaje (paso 2 y 5), del servidor. Muy lejos = { ok:false, lejos }. */
export async function cotizarMandao(userId: string, b: BorradorMandao): Promise<{ ok: true; cot: CotizacionMandao } | (No & { lejos?: Lejos })> {
  const propina = b?.propinaCents ?? 0;
  if (!propinaOk(propina)) return no("La propina va de $0 a $200.", "The tip goes from $0 to $200.");
  const r = await resolver(userId, b);
  if (!r.ok) return r;
  const c = await cotizarResuelto(userId, r.r, propina);
  if (!c.ok) return c;
  // S-78 · Lo que se sabe antes de pagar: si a la otra persona no le llegan nuestros mensajes. Si no se puede leer, el precio sale igual (al pagar se vuelve a mirar).
  const s = await sinMensajes(userId, r.r);
  if ("no" in s) return s.tope ? { ok: false, msg: s.no } : c;
  return { ok: true, cot: { ...c.cot, sinSms: s.aviso } };
}
const sinMensajes = async (userId: string, r: Resuelto) => (await import("./mandao-avisos")).avisoDeBaja(userId, [r.otra, ...(r.origen ? [r.origen] : [])]);

export type PedidoMandao = BorradorMandao & {
  que: string; categoria: "comida" | "llaves" | "documentos" | "ropa" | "regalo" | "otro"; tamano: "envelope" | "bag" | "box" | "large"; marcas?: string[]; valorCents?: number;
  cuando: "asap" | "later" | "counterpart"; ventana?: { desde: string; hasta: string } | null;
  acepto: boolean; lista: string;          // «Acepto» la lista de prohibidos VIGENTE (su id)
  fotoId?: string | null;                  // «Mandar algo» sale de tu casa: la foto de lo que mandas (privada)
  nota?: string | null;                    // «Detalle para el repartidor (opcional)», hasta 200 letras: la ve solo el repartidor del tramo en curso
  propinaCents: number;                    // 0 (No), 200, 300, 500 u otro monto (1–20000); 100 % del repartidor
  pm: string;                              // la tarjeta (en el sandbox, pm_sim_…)
  cotizaciones: string[];                  // las que la pantalla enseñó (cotizarMandao), en orden de tramo
  totalVistoCents: number;                 // el total que la persona vio (tramos + propina)
  topeVistoCents?: number | null;          // 9w-12h2 (M4) · con «la pone la otra persona»: el tope que vio («como máximo»), sin propina
  sinSmsVisto?: string | null;             // S-78 · el aviso (en español) de que a la otra persona no le llegan los mensajes, si la pantalla lo enseñó
  repetir: boolean;                        // «Repetir cada semana» (solo programado)
  clave: string;                           // uuid del toque: la misma clave = el mismo Mandao (doble toque). Tras un rechazo del banco, otra clave.
};
// 9w-12i2 · `linkNo`: el Mandao nació y su link para la otra persona NO salió (el tope de SMS se llenó entre el chequeo y el link, o el SMS no salió):
// por qué, en palabras. El seguimiento lo vuelve a decir y deja «Reenviar link» (seguimientoMandao › linkNo).
export type Pedido = { ok: true; numero: string; estado: "buscando" | "programado" | "esperando"; totalCents: number; verificar?: unknown; cadaSemana?: string | null; linkNo?: Bi };

/* Pedir y pagar. Precio viejo (la tarifa cambió, venció o el total no es el que el servidor tiene) = { ok:false, recotizar } con el precio nuevo. */
export async function pedirMandao(userId: string, p: PedidoMandao): Promise<Pedido | (No & { recotizar?: CotizacionMandao; lejos?: Lejos })> {
  if (!UUIDRE.test(String(userId))) return no("Entra a tu cuenta.", "Sign in to your account.");
  if (!p || !UUIDRE.test(String(p.clave ?? ""))) return no("Vuelve a intentarlo.", "Try again.");
  if (!PM.test(String(p.pm ?? ""))) return no("Elige tu tarjeta.", "Choose your card.");
  const propina = p.propinaCents;
  if (!propinaOk(propina)) return no("La propina va de $0 a $200.", "The tip goes from $0 to $200.");
  const nota = limpioNota(p.nota);
  if (nota === false) return no("El detalle para el repartidor va hasta 200 letras.", "The note for the driver goes up to 200 characters.");
  if (!Number.isInteger(p.totalVistoCents) || p.totalVistoCents < 0) return no("Vuelve a revisar el total.", "Check the total again.");
  if (!Array.isArray(p.cotizaciones) || p.cotizaciones.length > 2 || p.cotizaciones.some((q) => !ID.test(String(q)))) return no("Vuelve a revisar el precio.", "Check the price again.");
  if (p.repetir && p.cuando !== "later") return no("Solo se repite un Mandao programado (con día y hora).", "Only a scheduled Mandao (with a day and time) can repeat.");
  if (p.cuando === "later") {
    const d = new Date(String(p.ventana?.desde ?? "")).getTime();
    if (Number.isFinite(d) && d > Date.now() + PROGRAMA_DIAS * 86_400_000) return no(`Programa tu Mandao hasta ${PROGRAMA_DIAS} días adelante.`, `Schedule your Mandao up to ${PROGRAMA_DIAS} days ahead.`);
  }
  // La misma clave: el mismo Mandao (doble toque, red o la vuelta de la verificación del banco): se sigue donde quedó, sin volver a validar el precio.
  const ya = (await db().query<{ id: string; numero: string }>(`select id::text, number as numero from operations where user_id = $1::uuid and client_key = $2::uuid and kind = 'mandao'`, [userId, p.clave])).rows[0];
  if (ya) return conLinks(userId, ya.numero, await seguir(userId, ya.id, ya.numero, !!p.repetir));
  // Revisión de 9w-12e · Con el borrado de la cuenta pedido solo sale lo de «ahora»: lo que saldría después (programado, cada semana, o cuando la otra
  // persona ponga su dirección) no se despacha ni se cobra (guardián mandaoDeCuentaEnBorrado), así que no se acepta.
  if ((p.cuando !== "asap" || p.direccion === "laPone") && (await cuentaEnBorrado(userId)))
    return NO_PROGRAMAR_BORRADO();
  // 9w-12c · Solo con una tarjeta GUARDADA de la persona (payment_methods: en Stripe, adjunta a su cliente al guardarla): la cancelación con cargo, la propina
  // de después, el «cada semana» y la dirección que pone la otra persona se cobran después con esa misma tarjeta (guardián mandaoTarjetaGuardada).
  const tv = await tarjetaParaCobrar(userId, p.pm);
  if (!tv.ok) return no(tv.mensaje.es, tv.mensaje.en);
  if (!(await qAcceso({ usuario: userId }, `select 1 from payment_methods where user_id = $1::uuid and stripe_pm_id = $2 and status = 'active'`, [userId, p.pm])).rowCount)
    return no("Elige una de tus tarjetas guardadas.", "Choose one of your saved cards.");
  const rr = await resolver(userId, p);
  if (!rr.ok) return rr;
  const r = rr.r;
  // 9w-12h2 (M1) · El link sale por SMS: solo a un teléfono de EE. UU. y dentro del tope de links (de quien pide y de ese número). Se mira ANTES de crear
  // y de cobrar nada (la base lo vuelve a exigir al nacer el link). Guardián mandaoSmsConTope.
  // 9w-12l1 (B-1) · El link sale SIEMPRE (no solo si la dirección o la hora las pone la otra persona): quien recibe necesita su código de entrega, y quien
  // entrega, saber que va un repartidor y el número que le enseña. En «De una persona a otra», también a quien entrega (origin).
  for (const tel of [r.otra.telefono, ...(r.origen ? [r.origen.telefono] : [])]) {
    const m = await (await import("./mandao-avisos")).cupoDelLink(userId, tel);
    if (m) return { ok: false, msg: m };
  }
  // «De una persona a otra» manda DOS SMS: el tope por persona tiene que tener lugar para los dos (si no, nacería con el segundo link sin salir).
  if (r.origen) { const m = await (await import("./mandao-avisos")).cupoParaDos(userId); if (m) return { ok: false, msg: m }; }
  const b = await sinMensajes(userId, r);
  if ("no" in b) return { ok: false, msg: b.no };
  const recotizar = async (): Promise<No & { recotizar?: CotizacionMandao; lejos?: Lejos }> => {
    const c = await cotizarResuelto(userId, r, propina);
    return c.ok ? { ok: false, msg: PRECIO_CAMBIO, recotizar: { ...c.cot, sinSms: b.aviso } } : c;
  };
  // S-78 · Se vuelve a mirar al pagar: si la otra persona pidió STOP y quien paga no lo vio, no se crea ni se cobra nada; lo ve y decide.
  if (b.aviso && p.sinSmsVisto !== b.aviso.es) { const q = await recotizar(); return q.recotizar ? { ...q, msg: b.aviso } : q; }
  // El precio que la persona vio: las cotizaciones del servidor para ESTOS puntos, suyas, vivas, sin atar y de la tarifa vigente; y el total, el suyo.
  let total = propina, tope: number | null = null;
  if (r.laPone) {
    if (p.cotizaciones.length || p.totalVistoCents !== propina) return recotizar();
    // 9w-12h2 (M4) · El tope que vio («como máximo») tiene que ser el del servidor; si no, lo ve otra vez antes de pagar. Guardián laPoneConTope.
    tope = await topeLaPone(r);
    if (tope == null || p.topeVistoCents !== tope) return recotizar();
  } else {
    if (p.cotizaciones.length !== r.tramos.length) return recotizar();
    const Q = (await db().query<{ id: string; precio: number; vale: boolean }>(
      `select q.id::text, q.customer_price_cents as precio,
              (q.created_by = $2::uuid and q.kind = 'mandao' and q.city_id = $3 and q.leg_id is null and q.purged_at is null and q.expires_at > now()
               and q.rate_id = (reparto_tarifa_vigente($3)).id
               and st_dwithin(q.pickup, st_setsrid(st_makepoint(x.plng, x.plat), 4326)::geography, 100)
               and st_dwithin(q.dropoff, st_setsrid(st_makepoint(x.dlng, x.dlat), 4326)::geography, 100)) as vale
         from unnest($1::bigint[], $4::float8[], $5::float8[], $6::float8[], $7::float8[]) with ordinality as x(id, plat, plng, dlat, dlng, n)
         join delivery_quotes q on q.id = x.id order by x.n`,
      [p.cotizaciones, userId, r.ciudad, r.tramos.map((t) => t.recogida.lat), r.tramos.map((t) => t.recogida.lng), r.tramos.map((t) => t.entrega.lat), r.tramos.map((t) => t.entrega.lng)])).rows;
    if (Q.length !== r.tramos.length || Q.some((q) => !q.vale)) return recotizar();
    total += Q.reduce((a, q) => a + q.precio, 0);
    if (total !== p.totalVistoCents) return recotizar();
  }
  const cliente = await clienteStripe(userId, p.pm);
  const a: NuevoEnvio = {
    ciudad: r.ciudad, tipo: r.tipo, vuelta: r.vuelta, que: p.que, categoria: p.categoria, tamano: p.tamano, marcas: p.marcas ?? [], valorCents: p.valorCents ?? 0,
    cuando: p.cuando, ventana: p.ventana ?? null, direccionLaPone: r.laPone ? "counterpart" : "requester", acepto: p.acepto, lista: p.lista, fotoId: p.fotoId ?? null,
    otra: { nombre: r.otra.nombre, telefono: r.otra.telefono, lugar: r.otra.lugar }, origen: r.origen ? { nombre: r.origen.nombre, telefono: r.origen.telefono, lugar: r.origen.lugar } : null,
    miLugar: r.miLugar, clave: p.clave,
  };
  const c = await crearEnvio({ userId }, a, {
    cotizaciones: r.laPone ? null : p.cotizaciones.map(String),
    despues: async (cx, x) => {
      await tomarTarjeta(cx, userId, p.pm);
      await cx.query(`insert into mandao_orders (operation_id, city_id, user_id, pm, customer, tip_cents, seen_cents, driver_note, cap_cents) values ($1::bigint, $2, $3::uuid, $4, $5, $6, $7, $8, $9)`,
        [x.id, r.ciudad, userId, p.pm, cliente, propina, total, nota, tope]);
      // 9w-12c · La foto de lo que mandas queda de SU operación (owner_id), en la misma transacción: se purga como las fotos de entrega
      // (repartidor-barrido.ts › purgarFotosEntrega) y, mientras no la toma un Mandao, la purga el barrido del Mandao (purgarFotosSinMandao).
      if (a.fotoId) await atarFoto(cx, x.id, a.fotoId, userId);
    },
  }).catch(sinTarjeta);
  if (!c.ok) return c.msg.es === PRECIO_CAMBIO.es ? recotizar() : c;
  await GENTE.usarContactos(userId, [r.otra.id, ...(r.origen ? [r.origen.id] : [])]).catch(() => undefined);
  return conLinks(userId, c.numero, await seguir(userId, c.id, c.numero, !!p.repetir));
}

/* El link de cada parte por SMS, en cuanto el Mandao queda pedido (y pagado: con el banco pidiendo verificar todavía no, sale cuando vuelve con la misma
   clave). 9w-12i2 · Si no sale (el tope de SMS se llenó entre el chequeo de arriba y el link, que la base vuelve a exigir al nacer: shipment_links_cupo; o
   el SMS no salió), el Mandao queda pedido y se dice por qué; «Reenviar link» lo vuelve a intentar (el seguimiento lo dice también: linkNo). Guardián
   mandaoLinkNoSalio.
   9w-12l1 (B-1) · SIEMPRE, a la otra persona y (en «De una persona a otra») a quien entrega: solo a la parte que todavía no tiene link (un doble toque o
   la vuelta del banco no mandan otro SMS). Guardián mandaoLinkSiempre. */
async function conLinks(userId: string, numero: string, s: Pedido | No): Promise<Pedido | No> {
  if (!s.ok || s.verificar) return s;
  const faltan = (await db().query<{ papel: "counterpart" | "origin" }>(
    `select p.role as papel from shipment_parties p join shipments s on s.operation_id = p.operation_id join operations o on o.id = s.operation_id
      where o.number = $1 and s.requested_by = $2::uuid and s.service = 'mandao' and o.status = 'confirmed' and p.role in ('counterpart', 'origin')
        and not exists (select 1 from shipment_links k where k.operation_id = s.operation_id and k.role = p.role)
      order by p.role`, [numero, userId])).rows;
  // Revisión de 9w-12l1 · A CADA parte, aunque la de antes no salga (si no, quien entrega se quedaba sin link cuando fallaba el de quien recibe); se dice
  // el primero que no salió, con de quién es (el seguimiento lo vuelve a decir y «Reenviar link» va a esa parte: reenviarLink).
  let falla: Bi | null = null;
  for (const f of faltan) {
    const l = await mandarLink(userId, numero, f.papel).catch(() => null);
    if (!l?.ok) falla ??= f.papel === "origin" ? DE_QUIEN_ENTREGA(l?.msg ?? LINK_NO_SALIO) : (l?.msg ?? LINK_NO_SALIO);
  }
  return falla ? { ...s, linkNo: falla } : s;
}
/* Revisión de 9w-12l1 · Lo que no salió del link de quien entrega («De una persona a otra») se dice con de quién es. */
const DE_QUIEN_ENTREGA = (m: Bi): Bi => ({ es: `Link de quien entrega: ${m.es}`, en: `Link for the person handing it over: ${m.en}` });

const LINK_NO_SALIO: Bi = { es: "No pudimos mandar el mensaje. Intenta otra vez.", en: "We couldn't send the message. Try again." };
/* 9w-12j1 · El link existe pero su SMS no le llegó (el proveedor lo rechazó o se acabaron los intentos): se dice en palabras, con «Reenviar link». */
const LINK_SMS_FALLO: Bi = { es: "Su link está listo, pero el mensaje no le llegó. Toca «Reenviar link» para mandárselo otra vez. Si alguna vez nos respondió STOP, primero tiene que responder START a ese mensaje.",
  en: "Their link is ready, but the message didn't reach them. Tap «Resend link» to send it again. If they ever replied STOP to us, they need to reply START to that text first." };

/* «Detalle para el repartidor»: sin controles ni espacios de más; vacío = null; más de 200 = false. */
function limpioNota(x: unknown): string | null | false {
  const t = x == null ? "" : String(x).replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim();
  return !t ? null : t.length > 200 ? false : t;
}
/* La foto de lo que mandas, a su operación: solo la de quien pide que todavía espera su Mandao (owner_id 'mandao'). */
async function atarFoto(cx: { query: (q: string, v: unknown[]) => Promise<unknown> }, op: string, foto: string, userId: string): Promise<void> {
  await cx.query(`update media set owner_id = $1 where id = $2::uuid and owner_kind = 'delivery' and owner_id = 'mandao' and uploaded_by = $3::uuid`, [op, foto, userId]);
}

/* POR-2 · La tarjeta, tomada en la transacción que crea el Mandao (tarjeta-viva › fijarTarjeta): si la quitaron en ese momento, no nace nada. */
class TarjetaFuera extends Error { constructor(readonly msg: Bi) { super("mandao: la tarjeta ya no está guardada"); } }
async function tomarTarjeta(cx: { query: PoolClient["query"] } | unknown, userId: string, pm: string): Promise<void> {
  const fj = await fijarTarjeta(cx as PoolClient, userId, pm);
  if (!fj.ok) throw new TarjetaFuera(fj.mensaje);
}
const sinTarjeta = (e: unknown): No => { if (e instanceof TarjetaFuera) return { ok: false, msg: e.msg }; throw e; };
/* POR-2 · «Usar esta en su lugar» para un «cada semana»: desde el próximo, con esta tarjeta. El Mandao ya pedido sigue con la suya. */
export async function cambiarTarjetaSemana(userId: string, id: string, de: string, a: string): Promise<{ ok: true } | No> {
  if (!UUIDRE.test(String(userId)) || !ID.test(String(id))) return no("Eso ya no está.", "That's no longer there.");
  const cliente = await clienteStripe(userId, a);
  return tx(async (c): Promise<{ ok: true } | No> => {
    const r = (await c.query(`select 1 from mandao_recurrences r join mandao_orders m on m.operation_id = r.source_operation_id
       where r.id = $1::bigint and r.user_id = $2::uuid and r.status in ('active', 'paused') and coalesce(r.pm, m.pm) = $3 for update of r`, [id, userId, de])).rowCount;
    if (!r) return no("Eso ya no está.", "That's no longer there.");
    const fj = await fijarTarjeta(c, userId, a);
    if (!fj.ok) return { ok: false, msg: fj.mensaje };
    await c.query(`update mandao_recurrences set pm = $2, customer = $3 where id = $1::bigint`, [id, a, cliente]);
    return { ok: true };
  });
}

/* Stripe guarda la tarjeta en el cliente de la persona (en el sandbox, no hay cliente). */
async function clienteStripe(userId: string, pm: string): Promise<string | null> {
  try { return await (await import("./pagos/pasarela")).pasarela.cliente(userId, pm); } catch { return null; } // 9 dic · con su tarjeta: la simulada no lleva cliente
}

/* Revisión de 9w-12e · ¿La persona pidió borrar su cuenta (users.delete_at; su status sigue 'active' los 30 días)? Su Mandao programado o de cada semana
   no se despacha ni se cobra (guardián mandaoDeCuentaEnBorrado; al revés: alreves9w12e). */
async function cuentaEnBorrado(userId: string): Promise<boolean> {
  return !!(await db().query(`select 1 from users where id = $1::uuid and delete_at is not null`, [userId])).rowCount;
}
const NO_PROGRAMAR_BORRADO = (): No => no("Tu cuenta se está borrando. Cancela el borrado en Mi cuenta para programar un Mandao.", "Your account is being deleted. Cancel the deletion in My account to schedule a Mandao.");
const NOTA_BORRADO = "La cuenta de quien lo pidió se está borrando";
const NO_BORRADO = (): No & { borrado: true } => ({ ...no("Ese Mandao se canceló sin cargo: la cuenta de quien lo pidió se está borrando.", "That Mandao was canceled at no charge: the account that ordered it is being deleted."), borrado: true });
const NO_COBRA_BORRADO = (): No & { borrado: true } => ({ ...no("No se cobró nada más: la cuenta de quien lo pidió se está borrando.", "Nothing more was charged: the account that ordered it is being deleted."), borrado: true });

type Estado = "scheduled" | "waiting_counterpart" | "searching" | "offered" | "accepted" | "at_pickup" | "picked_up" | "at_dropoff" | "delivered" | "returning" | "returned" | "no_driver" | "cancelled";
type TramoPago = { id: string; seq: number; estado: Estado; q: string | null; precio: number | null; leg: boolean; tip: boolean };
/* Lo del pago de un Mandao y sus tramos (una consulta). */
/* 9w-12i2 · El Mandao de antes de la 0289 con «la dirección la pone la otra persona» no tiene tope guardado (cap_cents nulo): se le pone, al cobrar, el
   tope de la tarifa vigente (el de hoy al pedir: mandao_tope_tramo por cada tramo), y si ni eso se puede calcular, no se retiene nada (se cancela sin
   cargo). Nunca se cobra sin tope. Decisión de la casa (lo más seguro y reversible; REVISION). Guardián mandaoViejoConTope. */
async function pagoDe(opId: string) {
  const r = (await db().query<{ uid: string; op: string; numero: string; pm: string; cliente: string | null; propina: number; clave: string; cuando: string; estado: string; total: number;
    borrando: boolean; tope: number | null; topeHoy: number | null; laPone: boolean; tramos: TramoPago[] }>(
    `select s.requested_by::text as uid, o.id::text as op, o.number as numero, m.pm, m.customer as cliente, m.tip_cents as propina, o.client_key::text as clave, s.when_mode as cuando,
            o.status as estado, m.seen_cents as total, m.cap_cents as tope, exists (select 1 from users u where u.id = s.requested_by and u.delete_at is not null) as borrando,
            s.address_by = 'counterpart' as "laPone",
            case when m.cap_cents is null and s.address_by = 'counterpart'
                 then mandao_tope_tramo(s.city_id) * (select count(*)::int from delivery_legs l where l.operation_id = s.operation_id) end as "topeHoy",
            (select jsonb_agg(jsonb_build_object('id', l.id::text, 'seq', l.seq, 'estado', l.status, 'q', l.quote_id::text,
                    'precio', (select q.customer_price_cents from delivery_quotes q where q.id = l.quote_id),
                    'leg', exists (select 1 from leg_charges c where c.leg_id = l.id and c.kind = 'leg' and c.status in ('held', 'captured', 'partially_refunded', 'refunded')),
                    'tip', exists (select 1 from leg_charges c where c.leg_id = l.id and c.kind = 'tip' and not c.after_delivery and c.status in ('held', 'captured', 'partially_refunded', 'refunded')))
                    order by l.seq) from delivery_legs l where l.operation_id = s.operation_id) as tramos
       from shipments s join operations o on o.id = s.operation_id join mandao_orders m on m.operation_id = s.operation_id
      where s.operation_id = $1::bigint and s.service = 'mandao'`, [opId])).rows[0];
  return r ? { ...r, tope: r.tope ?? r.topeHoy } : null;
}
const ESTADO_PEDIDO = (e: Estado): Pedido["estado"] => (e === "waiting_counterpart" ? "esperando" : e === "scheduled" ? "programado" : "buscando");

/* Retener lo que falta (cada tramo con precio y la propina, con llaves del Mandao: repetir no cobra dos veces) y abrir la búsqueda si es «ahora». Si el
   banco rechaza: el Mandao se cancela y se suelta lo retenido. Si el banco pide verificar, se dice (y se vuelve a llamar con la misma clave).
   9w-12c · La tarjeta (LAUNCH «la tarjeta guardada en Stripe»): con la persona en la app (`fuera` falso) cada retención la deja guardada en su cliente
   de Stripe para lo de después (guardar → setup_future_usage «off_session»: una tarjeta nueva queda adjunta, y una ya guardada sigue igual); sin ella
   (`fuera`: el «cada semana» del barrido, la dirección que pone la otra persona por el link) va como cobro fuera de sesión (off_session), con esa
   tarjeta ya guardada. Una llave es siempre del mismo modo (Stripe exige lo mismo con la misma llave). */
async function cobrarYAbrir(opId: string, o: { fuera?: boolean } = {}): Promise<{ ok: true; estado: Pedido["estado"]; totalCents: number; verificar?: unknown; verificando?: true } | (No & { borrado?: true })> {
  const modo = o.fuera ? { fuera: true } : { guardar: true };
  const m = await pagoDe(opId);
  if (!m) return NO_EXISTE();
  if (m.estado !== "confirmed") return m.estado === "cancelled" ? no("Ese Mandao se canceló. Pídelo otra vez.", "That Mandao was canceled. Order it again.") : NO_EXISTE();
  const uno = m.tramos[0]!;
  const falla = async (msg: Bi): Promise<No> => { await cancelarPorSistema(m.tramos, "El pago no pasó"); return { ok: false, msg }; };
  // Revisión de 9w-12e · Fuera de sesión (el «cada semana», la dirección que pone la otra persona) nunca se retiene de una cuenta que se está borrando:
  // el Mandao se cancela sin cargo y se suelta lo que hubiera retenido. Con el candado de cada tramo (cancelarSiBorra): si la persona canceló el borrado
  // mientras tanto, se sigue y se retiene; si algún tramo ya salió, no se cancela ni se retiene nada más.
  if (o.fuera && m.borrando) {
    const b = await cancelarSiBorra(m.op);
    if (b === "cancelado") return NO_BORRADO();
    if (b === "salio") return NO_COBRA_BORRADO();
  }
  // 9w-12h2 (M4) · «La dirección la pone la otra persona»: lo que se retiene nunca pasa del tope que vio quien pidió (mandao_orders.cap_cents). El link ya
  // no acepta una dirección que lo pase (reparto-envios.ts › actuarLink); si aun así el precio de los tramos lo pasa (la tarifa cambió entre medio), no se
  // retiene nada: el Mandao se cancela sin cargo y se le dice. Solo antes de retener el primer tramo. Guardián laPoneConTope.
  // 9w-12i2 · «La pone la otra persona» sin ningún tope (ni guardado ni el de hoy: sin tarifa vigente) no se retiene: se cancela sin cargo.
  if (m.laPone && m.tope == null && !m.tramos.some((t) => t.leg)) {
    await cancelarPorSistema(m.tramos, "Sin tope de precio");
    const { avisar } = await import("./avisos");
    await avisar(m.uid, "mandao_cancelado", { numero: m.numero, cargo: { es: "No se te cobró nada: no pudimos calcular lo más que costaría el viaje.", en: "You were not charged: we couldn't work out the most the trip would cost." } },
      { href: `/mandao?n=${m.numero}`, unaVez: `mdo-tope:${m.op}` }).catch(() => undefined);
    return no("No pudimos calcular lo más que costaría el viaje. No se cobró nada.", "We couldn't work out the most the trip would cost. Nothing was charged.");
  }
  if (m.tope != null && !m.tramos.some((t) => t.leg) && m.tramos.reduce((a, t) => a + (t.precio ?? 0), 0) > m.tope) {
    await cancelarPorSistema(m.tramos, "El precio pasó del tope");
    const { avisar } = await import("./avisos");
    await avisar(m.uid, "mandao_cancelado", { numero: m.numero, cargo: { es: `No se te cobró nada: con la dirección que puso, el viaje pasaba de ${usd(m.tope)}, lo más que aceptaste pagar.`,
      en: `You were not charged: with the address they added, the trip went over ${usd(m.tope)}, the most you agreed to pay.` } }, { href: `/mandao?n=${m.numero}`, unaVez: `mdo-tope:${m.op}` }).catch(() => undefined);
    return no("El precio pasó del tope que aceptaste. No se cobró nada.", "The price went over the limit you agreed to. Nothing was charged.");
  }
  for (const t of m.tramos) {
    if (!t.q || t.leg || t.estado !== "scheduled" && t.estado !== "waiting_counterpart") continue;
    const r = await retenerTramo({ tramo: t.id, clase: "leg", quien: m.uid, pm: m.pm, llave: `mdo:${m.clave}:${t.seq}`, cotizacion: t.q, operacion: m.op, cliente: m.cliente, ...modo });
    if (!r.ok) return falla(r.msg);
    if (r.estado === "verificar") return { ok: true, estado: ESTADO_PEDIDO(uno.estado), totalCents: m.total, verificar: r.verificar, verificando: true };
  }
  if (m.propina > 0 && uno.q && !uno.tip) {
    const r = await retenerTramo({ tramo: uno.id, clase: "tip", quien: m.uid, pm: m.pm, llave: `mdo:${m.clave}:tip`, propinaCents: m.propina, operacion: m.op, cliente: m.cliente, ...modo });
    if (!r.ok) return falla(r.msg);
    if (r.estado === "verificar") return { ok: true, estado: ESTADO_PEDIDO(uno.estado), totalCents: m.total, verificar: r.verificar, verificando: true };
  }
  let estado = uno.estado;
  if (m.cuando === "asap" && uno.estado === "scheduled" && uno.q) {
    const b = await (await import("./repartidor-ofertas")).buscarRepartidor(uno.id);
    if (b.ok) estado = "searching";
  }
  return { ok: true, estado: ESTADO_PEDIDO(estado), totalCents: m.total };
}
async function seguir(userId: string, opId: string, numero: string, repetir: boolean): Promise<Pedido | No> {
  const r = await cobrarYAbrir(opId);
  if (!r.ok) return r;
  let cadaSemana: string | null = null;
  if (repetir && !r.verificar) { const x = await repetirBase(userId, numero); if (x.ok) cadaSemana = x.id; }
  return { ok: true, numero, estado: r.estado, totalCents: r.totalCents, ...(r.verificar ? { verificar: r.verificar } : {}), cadaSemana };
}
/* 9w-12k1 (LAUNCH «El barrido sinRepartidorDetalle corre sin candado») · Soltar lo retenido de UN tramo, siempre con el candado de ESE tramo
   (repartidor-ofertas.ts › soltarTramoConCandado): el barrido del despacho y el de pagos pueden estar soltándolo a la vez (dos a la vez contaban dos vueltas
   por una). Aquí se espera a lo sumo SOLTAR_ESPERA_WEB_MS (la mayoría corre en la petición de una persona; lo que no alcance lo vuelve a soltar el barrido).
   Cada llamador lo hace DESPUÉS de su transacción, nunca dentro (el candado es de sesión, con su propia conexión, y habla con Stripe). Guardián
   soltarConCandadoDeTramo. */
async function soltar(tramo: string): Promise<{ soltados: number; quedan: number; deja: boolean }> {
  const O = await import("./repartidor-ofertas");
  return O.soltarTramoConCandado(tramo, { esperaMs: O.SOLTAR_ESPERA_WEB_MS });
}
/* Cancelar por el sistema (el pago no pasó): el tramo 1 (la vuelta se cancela sola) y se suelta lo retenido de cada tramo. */
async function cancelarPorSistema(tramos: { id: string; estado: Estado }[], nota: string) {
  for (const t of tramos) if (!["delivered", "returned", "cancelled"].includes(t.estado)) {
    const r = await moverTramo({ userId: null, papel: "system" }, t.id, "cancelled", { nota });
    if (!r.ok) break;
  }
  for (const t of tramos) await soltar(t.id).catch(() => null);
}

/* Revisión de 9w-12e · El Mandao programado (sin salir todavía) de una cuenta que se está borrando: se cancela sin cargo y se suelta lo retenido. Lo llama
   el barrido (mandao-barrido.ts › cancelarDeCuentasEnBorrado) al llegar su ventana o al vencer los 30 días. true = quedó cancelado. */
export async function cancelarPorBorrado(opId: string): Promise<boolean> {
  return (await cancelarSiBorra(String(opId))) === "cancelado";
}
/* Revisión de 9w-12e (regla 14, segunda revisión) · Mirar y cancelar en UNA transacción, con el candado de cada tramo tomado ANTES de mirar (el orden del
   repo: tramo y después oferta; aquí no hay oferta: lo programado no tiene). Antes se miraba sin candado y se cancelaba después: si en medio la persona
   cancelaba el borrado, el despacho abría el tramo y un repartidor lo aceptaba, el sistema cancelaba un viaje con el repartidor en camino (la base lo
   deja al sistema) y soltaba lo retenido de un viaje que seguía. Con el candado, nada mueve el tramo hasta que esto termina, y lo que se mira (cada
   sentencia ve lo ya confirmado) es lo de ahora: la cuenta sigue en borrado, la operación sigue en pie y ningún tramo salió. Lo retenido se suelta
   DESPUÉS de confirmar (Stripe fuera de la transacción) y solo de lo que esta llamada canceló. «sigue» = no toca (canceló el borrado, ya no está en pie
   o no es un Mandao); «salio» = algún tramo ya salió (no se cancela). */
async function cancelarSiBorra(op: string): Promise<"cancelado" | "sigue" | "salio"> {
  if (!ID.test(op)) return "sigue";
  const r = await tx(async (c): Promise<string[] | "sigue" | "salio"> => {
    const L = (await c.query<{ id: string; s: Estado }>(`select id::text, status as s from delivery_legs where operation_id = $1::bigint order by seq for update`, [op])).rows;
    const vivo = (await c.query(
      `select 1 from shipments s join operations o on o.id = s.operation_id join users u on u.id = s.requested_by
        where s.operation_id = $1::bigint and s.service = 'mandao' and o.status = 'confirmed' and u.delete_at is not null`, [op])).rowCount;
    if (!vivo || !L.length) return "sigue";
    if (L.some((t) => t.s !== "scheduled" && t.s !== "waiting_counterpart" && t.s !== "cancelled")) return "salio";
    for (const t of L) {
      // Cancelar la ida cancela sola la vuelta programada (el trigger de 0270): se vuelve a mirar cada una.
      const s = (await c.query<{ s: Estado }>(`select status as s from delivery_legs where id = $1::bigint`, [t.id])).rows[0]?.s;
      if (s && s !== "cancelled") await c.query(`select (tramo_mover($1::bigint, 'cancelled', null, 'system', null, $2)).id`, [t.id, NOTA_BORRADO]);
    }
    return L.map((t) => t.id);
  });
  if (!Array.isArray(r)) return r;
  for (const t of r) await soltar(t).catch(() => null);
  return "cancelado";
}

/* Después de que la otra persona puso su dirección por el link (reparto-envios.ts › actuarLink): el Mandao ya tiene precio y se retiene con la tarjeta
   con la que se pagó; si es «ahora», se busca repartidor. Nunca lanza. */
export async function trasLaDireccion(opId: string): Promise<void> {
  if (!ID.test(String(opId))) return;
  const m = await pagoDe(String(opId));
  if (!m || m.estado !== "confirmed") return;
  // Quien pidió no está en la app cuando la otra persona pone su dirección: fuera de sesión, con la tarjeta que dejó guardada al pedir.
  const r = await cobrarYAbrir(String(opId), { fuera: true });
  // 9w-12j1 · Fuera de sesión nadie puede confirmar lo que el banco pide verificar: antes el Mandao quedaba en pie SIN retención (un cobro pendiente que
  // nadie iba a confirmar). Ahora se cancela sin cargo en el acto (se suelta lo que haya) y se avisa, como el «cada semana» (cobrarSemana). Por
  // «verificando» (el banco pidió verificar), no por la hoja: sin ella (la pasarela no la arma sin `usuario`) el cobro queda igual de pendiente.
  if (r.ok && r.verificando) {
    const y = await pagoDe(String(opId));
    if (y) await cancelarPorSistema(y.tramos, "El banco pidió verificar y la persona no estaba");
    const { avisar } = await import("./avisos");
    await avisar(m.uid, "mandao_cancelado", { numero: m.numero, cargo: { es: "No se te cobró nada: tu banco pidió confirmar el pago y no estabas en la app para hacerlo. Pídelo otra vez.",
      en: "You were not charged: your bank asked to confirm the payment and you weren't in the app to do it. Order it again." } }, { href: `/mandao?n=${m.numero}`, unaVez: `mdo-verif:${m.op}` }).catch(() => undefined);
  }
}

/* ════════════════════ Tus Mandaos ════════════════════ */
// 9w-12h2 · «volviendo»: nadie lo recibió y el repartidor lo lleva de vuelta (returning); «devuelto»: ya volvió (returned). Cada uno con su nombre (antes
// «volviendo» se decía «En camino» y «devuelto», «Entregado»). Guardián mandaoEstadoReal.
export type EstadoMandao = "esperando" | "programado" | "buscando" | "va_a_recoger" | "recogiendo" | "en_camino" | "volviendo" | "entregado" | "devuelto" | "sin_repartidor" | "cancelado";
export type FilaMandao = {
  numero: string; tipo: TipoMandao; que: string;
  persona: { primero: string; iniciales: string };      // a quién (send/between) o de quién (fetch)
  origen: { primero: string; iniciales: string } | null; // between: de quién
  estado: EstadoMandao; tramo: { seq: number; de: number }; ventana: { desde: string; hasta: string } | null;
  // lo que pagaste (tramos + propinas). 9w-12j1 · null = nada retenido ni cobrado (nadie lo tomó y se soltó, o se canceló sin cargo): «Sin cobro», no «$0».
  totalCents: number | null;
  creado: string;
};
export type CadaSemana = { id: string; numero: string; que: string; persona: { primero: string; iniciales: string }; dia: number; desde: string; hasta: string; estado: "active" | "paused"; proxima: string | null };

const MAPA: Record<Estado, EstadoMandao> = {
  waiting_counterpart: "esperando", scheduled: "programado", searching: "buscando", offered: "buscando", accepted: "va_a_recoger", at_pickup: "recogiendo",
  picked_up: "en_camino", at_dropoff: "en_camino", returning: "volviendo", delivered: "entregado", returned: "devuelto", no_driver: "sin_repartidor", cancelled: "cancelado",
};
const TERMINADO = (e: Estado) => e === "delivered" || e === "returned" || e === "cancelled";
/* El tramo que se enseña: el primero sin terminar; si todos terminaron, el último entregado o devuelto (o el último). QA4 · Si todos se cancelaron, el primero (la ida):
   un Mandao con vuelta cancelado decía «VUELTA · 2 DE 2» y «De Rosa para Tú», al revés de lo que se pidió. */
function tramoActivo<T extends { seq: number; estado: Estado }>(ls: T[]): T {
  return ls.find((l) => !TERMINADO(l.estado)) ?? [...ls].reverse().find((l) => l.estado === "delivered" || l.estado === "returned") ?? (ls.every((l) => l.estado === "cancelled") ? ls[0]! : ls[ls.length - 1]!);
}
const PERSONA = (x: string) => `jsonb_build_object('primero', split_part(btrim(${x}), ' ', 1),
  'iniciales', upper(left(split_part(btrim(${x}), ' ', 1), 1) || coalesce(left(nullif(split_part(btrim(${x}), ' ', 2), ''), 1), '')))`;
// Lo de cada fila, en UNA consulta (sin N+1): la persona, los tramos y lo pagado (por delivery_legs → leg_charges, con sus índices).
const FILA = `o.number as numero, s.type as tipo, s.what as que,
  (select ${PERSONA("p.name")} from shipment_parties p where p.operation_id = s.operation_id and p.role = 'counterpart') as persona,
  (select ${PERSONA("p.name")} from shipment_parties p where p.operation_id = s.operation_id and p.role = 'origin') as origen,
  (select jsonb_agg(jsonb_build_object('seq', l.seq, 'estado', l.status) order by l.seq) from delivery_legs l where l.operation_id = s.operation_id) as tramos,
  case when s.window_start is null then null else jsonb_build_object('desde', ${ISO("s.window_start")}, 'hasta', ${ISO("s.window_end")}) end as ventana,
  (select case when count(*) > 0 then sum(c.amount_cents - c.refunded_cents)::int end from delivery_legs l join leg_charges c on c.leg_id = l.id
    where l.operation_id = s.operation_id and c.status in ('held', 'captured', 'partially_refunded', 'refunded')) as "totalCents",
  ${ISO("s.created_at")} as creado,
  to_char(s.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') || '|' || s.operation_id as k`;
type FilaCruda = Omit<FilaMandao, "estado" | "tramo"> & { tramos: { seq: number; estado: Estado }[]; k: string };
const aFila = ({ tramos, k: _k, ...f }: FilaCruda): FilaMandao => {
  const t = tramoActivo(tramos);
  return { ...f, estado: MAPA[t.estado], tramo: { seq: t.seq, de: tramos.length } };
};

/* «Tus Mandaos»: en curso (todos, hasta 50), cada semana (activos y en pausa) y la primera página de anteriores. */
export async function tusMandaos(userId: string): Promise<{ enCurso: FilaMandao[]; cadaSemana: CadaSemana[]; anteriores: FilaMandao[]; siguiente: string | null }> {
  if (!UUIDRE.test(String(userId))) return { enCurso: [], cadaSemana: [], anteriores: [], siguiente: null };
  const enCurso = (await db().query<FilaCruda>(
    `select ${FILA} from shipments s join operations o on o.id = s.operation_id
      where s.requested_by = $1::uuid and s.service = 'mandao' and o.status = 'confirmed' order by s.created_at desc, s.operation_id desc limit 50`, [userId])).rows.map(aFila);
  const cadaSemana = (await db().query<CadaSemana>(
    `select r.id::text, o.number as numero, s.what as que, (select ${PERSONA("p.name")} from shipment_parties p where p.operation_id = s.operation_id and p.role = 'counterpart') as persona,
            r.weekday as dia, to_char(r.window_start, 'HH24:MI') as desde, to_char(r.window_end, 'HH24:MI') as hasta, r.status as estado, r.next_on::text as proxima
       from mandao_recurrences r join shipments s on s.operation_id = r.source_operation_id join operations o on o.id = s.operation_id
      where r.user_id = $1::uuid and r.status in ('active', 'paused') order by r.created_at desc, r.id desc limit 50`, [userId])).rows;
  const a = await mandaosAnteriores(userId, null);
  return { enCurso, cadaSemana, anteriores: a.filas, siguiente: a.siguiente };
}
/* Más anteriores, por cursor (el `siguiente` de la página de antes; null = la primera). De 20 en 20. */
export async function mandaosAnteriores(userId: string, cursor: string | null): Promise<{ filas: FilaMandao[]; siguiente: string | null }> {
  if (!UUIDRE.test(String(userId))) return { filas: [], siguiente: null };
  const [t = "", id = ""] = String(cursor ?? "").split("|");
  const cur = cursor && !Number.isNaN(new Date(t).getTime()) && ID.test(id) ? [new Date(t).toISOString(), id] : [null, null];
  if (cursor && !cur[0]) return { filas: [], siguiente: null };
  const N = 20;
  const filas = (await db().query<FilaCruda>(
    `select ${FILA} from shipments s join operations o on o.id = s.operation_id
      where s.requested_by = $1::uuid and s.service = 'mandao' and o.status in ('done', 'cancelled')
        and ($2::timestamptz is null or (s.created_at, s.operation_id) < ($2::timestamptz, $3::bigint))
      order by s.created_at desc, s.operation_id desc limit $4`, [userId, cur[0], cur[1], N + 1])).rows;
  const mas = filas.length > N;
  return { filas: filas.slice(0, N).map(aFila), siguiente: mas ? filas[N - 1]!.k : null };
}
/* «Repetir cada semana» de un Mandao programado tuyo (uno «ahora» no se repite: la base lo impone). */
export async function repetirCadaSemana(userId: string, numero: string): Promise<{ ok: true; id: string } | No> {
  if (!NUM.test(String(numero))) return NO_EXISTE();
  // Revisión de 9w-12e · Con el borrado pedido no nace un «cada semana» (no saldría: pedirCadaSemana lo salta), como en pedirMandao.
  if (UUIDRE.test(String(userId)) && (await cuentaEnBorrado(userId))) return NO_PROGRAMAR_BORRADO();
  return repetirBase(userId, numero);
}
/* «Quitar» un cada semana (termina; nada se borra). */
export async function quitarCadaSemana(userId: string, id: string): Promise<{ ok: true } | No> {
  return cambiarRepeticion(userId, id, "ended");
}

/* ════════════════════ Seguimiento ════════════════════ */
export type SeguimientoMandao = {
  numero: string; tipo: TipoMandao; vuelta: boolean; que: string; categoria: string; tamano: string; creado: string;
  estado: EstadoMandao; tramo: { seq: number; de: number };
  cuando: string; ventana: { desde: string; hasta: string } | null;
  de: { quien: "tu" | "otra" | "origen"; primero: string; calle: string | null };     // recogida del tramo activo
  para: { quien: "tu" | "otra" | "origen"; primero: string; calle: string | null };   // entrega del tramo activo
  codigo: { tuyo: string } | { teEnsena: string } | null;   // «TU CÓDIGO» (recibes tú) o «EL REPARTIDOR TE ENSEÑA» el número del Mandao (entregas tú)
  repartidor: { nombre: string; vehiculo: string | null; calif?: number | null } | null;   // solo con el tramo en curso
  pasos: { estado: string; at: string }[];
  fotoRecogida: boolean;     // hay foto al recoger (la pantalla la pide a su ruta con fotoRecogidaClave)
  esperaLink: boolean;       // falta que la otra persona ponga su dirección u hora (Reenviar link)
  retenido: boolean;         // 9w-12h2 · el tramo activo todavía tiene algo retenido en la tarjeta (nadie lo tomó: lo que se retuvo ¿ya se soltó?)
  pagado: { tramosCents: number; propinaCents: number; totalCents: number; cancelacionCents: number; propinaPedirCents: number; propinaDespuesCents: number };
  nota: string | null;       // 9w-12c · «Detalle para el repartidor» (lo que escribió al pedir)
  // 0 = gratis. 9w-12i2 (B5) · Se enseña ANTES de confirmar: gratis = «minutos» (hasta gratisHasta, ISO) o «quieto» (el repartidor todavía no va hacia la
  // recogida); cargoLuegoCents = lo que costará cuando eso deje de ser cierto (el cargo de su tarifa).
  cancelar: { se: false } | { se: true; cargoCents: number; gratis: "minutos" | "quieto" | null; gratisHasta: string | null; cargoLuegoCents: number };
  link: "vivo" | "cerrado" | "sin_link";   // 9w-12i2 · el link de la otra persona («Quitar el link» con uno vivo)
  linkNo: Bi | null;                        // 9w-12i2 · esperando a la otra persona y su link no salió: por qué (y «Reenviar link»)
  // Revisión de 9w-12l1 · La parte a la que va «Reenviar link» (la de linkNo: la otra persona primero; si no, quien entrega) y el link de quien entrega
  // («De una persona a otra»; null si no hay): si está vivo, ya no abre o nunca salió, y lo que pasó con su SMS.
  reenviar: "counterpart" | "origin" | null;
  linkOrigen: { link: "vivo" | "cerrado" | "sin_link"; linkSms: "entregado" | "en_camino" | "sin_proveedor" | "fallo" | null } | null;
  // 9w-12j1 · el SMS del link de ahora: «entregado» (le llegó), «en_camino» (salió o sale; el proveedor no ha confirmado), «sin_proveedor» (todavía no
  // sale), «fallo» (no le llegó: va en linkNo) o null (no hay SMS atado a este Mandao: de antes de 9w-12j1)
  linkSms: "entregado" | "en_camino" | "sin_proveedor" | "fallo" | null;
  // 9w-12i2 · «Nadie lo tomó»: el precio de «Intentar de nuevo» (el mismo que pagó) y si se puede programar (la ida, hasta hastaDia); o por qué no se puede.
  // ventanaMin (revisión de 9w-12j1): el largo de la ventana que «Programarlo» ofrece y manda (su tope de Configuración, hasta 2 horas).
  sinRepartidor: { precioCents: number; seq: number; programar: boolean; hastaDia: string; ventanaMin: number } | { no: Bi } | null;
  calificar: { se: boolean; hecho: { estrellas: number; propinaCents: number } | null };
  cadaSemana: { id: string; estado: "active" | "paused" } | null;
  // COD (QA de Mandao) · El código de entrega bloqueado del tramo activo (nunca el código) y quién canceló (el papel). Guardián codigoBloqueadoSeDice.
  bloqueo: Bloqueo | null; cancelo: PapelPaso | null;
};
type Extra = {
  op: string; creado: string; opEstado: string;
  // 9w-12i2 (B5) · cancelCents: lo que cuesta cancelar ESE tramo ahora (mandao_cancel_cobra: 0 en los minutos gratis o si el repartidor no se acerca);
  // tarifaCancel: el cargo de su tarifa (lo que costará si se acerca); gracia: hasta cuándo es gratis (ISO), solo dentro de los minutos gratis.
  tramos: { id: string; seq: number; estado: Estado; foto: boolean; cancelCents: number; tarifaCancel: number; gracia: string | null; retenido: boolean }[];
  tramosCents: number; propinaCents: number; cancelacionCents: number; propinaDespues: number;
  estrellas: number | null; cada: { id: string; estado: "active" | "paused" } | null; nota: string | null;
  linkEstado: "vivo" | "cerrado" | "sin_link";   // 9w-12i2 · el link de la otra persona: vivo, ya no abre (revocado o vencido) o nunca salió
  smsEstado: string | null;   // 9w-12j1 · el estado del último SMS con el link de este Mandao (sms_outbox, origen mandao:<operación>)
  linkOrigen: "vivo" | "cerrado" | "sin_link" | null;   // revisión de 9w-12l1 · el de quien entrega (null: el Mandao no tiene quien entrega)
  smsOrigen: string | null;   // y su último SMS (origen mandao-origen:<operación>)
};
async function extraDe(userId: string, numero: string): Promise<Extra | null> {
  return (await db().query<Extra>(
    `select s.operation_id::text as op, ${ISO("s.created_at")} as creado, o.status as "opEstado",
            (select jsonb_agg(jsonb_build_object('id', l.id::text, 'seq', l.seq, 'estado', l.status,
                    'foto', exists (select 1 from delivery_leg_proofs f where f.leg_id = l.id and f.kind = 'recogida'),
                    'retenido', exists (select 1 from leg_charges c where c.leg_id = l.id and c.status in ('pending', 'held')),
                    'cancelCents', mandao_cancel_cobra(l.id),
                    'tarifaCancel', coalesce((select r.cancel_cents from delivery_quotes q join delivery_rates r on r.id = q.rate_id where q.id = l.quote_id), 0),
                    'gracia', case when l.status in ('accepted', 'at_pickup') and l.accepted_at > now() - make_interval(mins => cfg_int('mandao_cancelar_gratis_min'))
                                   then ${ISO("l.accepted_at + make_interval(mins => cfg_int('mandao_cancelar_gratis_min'))")} end) order by l.seq)
               from delivery_legs l where l.operation_id = s.operation_id) as tramos,
            coalesce(p.tramos, 0)::int as "tramosCents", coalesce(p.propina, 0)::int as "propinaCents", coalesce(p.cancela, 0)::int as "cancelacionCents", coalesce(p.despues, 0)::int as "propinaDespues",
            m.stars as estrellas, m.driver_note as nota,
            (select jsonb_build_object('id', r.id::text, 'estado', r.status) from mandao_recurrences r where r.source_operation_id = s.operation_id and r.status in ('active', 'paused')) as cada,
            case when exists (select 1 from shipment_links k where k.operation_id = s.operation_id and k.role = 'counterpart' and k.revoked_at is null and k.expires_at > now()) then 'vivo'
                 when exists (select 1 from shipment_links k where k.operation_id = s.operation_id and k.role = 'counterpart') then 'cerrado' else 'sin_link' end as "linkEstado",
            (select x.status from sms_outbox x where x.origin_kind = 'telefono' and x.origin_id = 'mandao:' || s.operation_id and x.tpl = 'mandao_link' order by x.id desc limit 1) as "smsEstado",
            case when not exists (select 1 from shipment_parties p where p.operation_id = s.operation_id and p.role = 'origin') then null
                 when exists (select 1 from shipment_links k where k.operation_id = s.operation_id and k.role = 'origin' and k.revoked_at is null and k.expires_at > now()) then 'vivo'
                 when exists (select 1 from shipment_links k where k.operation_id = s.operation_id and k.role = 'origin') then 'cerrado' else 'sin_link' end as "linkOrigen",
            (select x.status from sms_outbox x where x.origin_kind = 'telefono' and x.origin_id = 'mandao-origen:' || s.operation_id and x.tpl = 'mandao_link' order by x.id desc limit 1) as "smsOrigen"
       from shipments s join operations o on o.id = s.operation_id left join mandao_orders m on m.operation_id = s.operation_id
       left join lateral (select sum(c.amount_cents - c.refunded_cents) filter (where c.kind in ('leg', 'return')) as tramos,
                                 sum(c.amount_cents - c.refunded_cents) filter (where c.kind = 'tip') as propina,
                                 sum(c.amount_cents - c.refunded_cents) filter (where c.kind = 'cancel') as cancela,
                                 sum(c.amount_cents - c.refunded_cents) filter (where c.kind = 'tip' and c.after_delivery) as despues
                            from delivery_legs l join leg_charges c on c.leg_id = l.id
                           where l.operation_id = s.operation_id and c.status in ('held', 'captured', 'partially_refunded', 'refunded')) p on true
      where o.number = $1 and s.requested_by = $2::uuid and s.service = 'mandao'`, [numero, userId])).rows[0] ?? null;
}
/* Lo que cuesta cancelar ahora: null = ya no se cancela (recogido, o terminó); 0 = gratis; si no, el cargo de la tarifa de cada tramo en camino.
   9w-12i2 (B5, revisión de seguridad 9w-12) · El cargo de cada tramo lo dice la base (mandao_cancel_cobra, 0291): gratis los primeros minutos tras aceptar
   (Configuración › Repartidor: mandao_cancelar_gratis_min) y, después, mientras el repartidor no se acerca a la recogida (mandao_cancelar_acerco_m); en
   «llegué a recoger», el cargo. La misma regla la exige la base al cancelar (delivery_legs_cancelar_con_cargo). Guardián mandaoCancelarConGracia. */
function cargoCancelar(opEstado: string, tramos: Extra["tramos"]): number | null {
  if (opEstado !== "confirmed") return null;
  const vivos = tramos.filter((t) => !TERMINADO(t.estado));
  if (!vivos.length || vivos.some((t) => ["picked_up", "at_dropoff", "returning"].includes(t.estado))) return null;
  return vivos.filter((t) => t.estado === "accepted" || t.estado === "at_pickup").reduce((a, t) => a + t.cancelCents, 0);
}

export async function seguimientoMandao(userId: string, numero: string, visto?: Awaited<ReturnType<typeof envioDeQuienPide>>): Promise<SeguimientoMandao | null> {
  if (!UUIDRE.test(String(userId)) || !NUM.test(String(numero))) return null;
  const v = visto !== undefined ? visto : await envioDeQuienPide(userId, numero);   // la pantalla ya lo tiene: una sola consulta (con la calificación)
  const x = v ? await extraDe(userId, numero) : null;
  if (!v || !x || v.servicio !== "mandao") return null;
  const t = tramoActivo(v.tramos), xt = x.tramos.find((y) => y.seq === t.seq);
  const lugar = (l: typeof t.recogida) => ({ quien: (l.quien === "negocio" ? "otra" : l.quien) as "tu" | "otra" | "origen", primero: String(l.nombre ?? "").split(" ")[0] ?? "", calle: l.calle });
  const cargo = cargoCancelar(x.opEstado, x.tramos);
  const entregado = x.opEstado === "done" && x.tramos.some((y) => y.estado === "delivered");
  const enCamino = x.tramos.filter((y) => y.estado === "accepted" || y.estado === "at_pickup");
  const gratisAhora = enCamino.filter((y) => y.cancelCents === 0 && y.tarifaCancel > 0);
  const gratisHasta = gratisAhora.map((y) => y.gracia).filter((g): g is string => !!g).sort()[0] ?? null;
  const gratis = !gratisAhora.length ? null : gratisHasta ? "minutos" as const : "quieto" as const;
  const esperaLink = v.tramos[0]?.estado === "waiting_counterpart";
  // El link no salió (el tope de SMS se llenó entre el chequeo y el link, o el SMS falló): se dice por qué con las palabras del tope, si es eso.
  const linkSms = !x.smsEstado ? null : x.smsEstado === "entregado" ? "entregado" as const : x.smsEstado === "fallo" || x.smsEstado === "vencido" ? "fallo" as const
    : x.smsEstado === "sin_proveedor" ? "sin_proveedor" as const : "en_camino" as const;
  // 9w-12j1 · Con el link vivo pero su SMS fallido, también se dice (antes la pantalla decía «Le llegó el link»).
  // 9w-12l1 (B-1) · El link lleva el código de quien recibe: también fuera de «esperando», mientras el Mandao sigue, si no salió o su SMS falló se dice (y
  // «Reenviar link»). Un link que quien pidió quitó o que venció, fuera de «esperando», no se reclama.
  const sigue = x.opEstado === "confirmed" && x.tramos.some((y) => !TERMINADO(y.estado));
  const linkNo = !sigue ? null : x.linkEstado === "vivo" ? (linkSms === "fallo" ? LINK_SMS_FALLO : null)
    : !esperaLink && x.linkEstado !== "sin_link" ? null
    : (await (await import("./mandao-avisos")).cupoDelMandao(userId, x.op).catch(() => null)) ?? (x.linkEstado === "sin_link" ? LINK_NO_SALIO : null);
  // Revisión de 9w-12l1 · El link de quien entrega («De una persona a otra»): si nunca salió o su SMS falló, también se dice (con de quién es) y «Reenviar
  // link» va a esa parte. Uno que ya no abre (quitado o vencido) no se reclama: quien entrega no tiene nada que poner.
  const smsOrigen = !x.smsOrigen ? null : x.smsOrigen === "entregado" ? "entregado" as const : x.smsOrigen === "fallo" || x.smsOrigen === "vencido" ? "fallo" as const
    : x.smsOrigen === "sin_proveedor" ? "sin_proveedor" as const : "en_camino" as const;
  const noOrigen = !sigue || x.linkOrigen == null ? null : x.linkOrigen === "vivo" ? (smsOrigen === "fallo" ? LINK_SMS_FALLO : null)
    : x.linkOrigen === "sin_link" ? ((await (await import("./mandao-avisos")).cupoDelMandao(userId, x.op, "origin").catch(() => null)) ?? LINK_NO_SALIO) : null;
  const reenviar = linkNo ? "counterpart" as const : noOrigen ? "origin" as const : null;
  let sinRepartidor: SeguimientoMandao["sinRepartidor"] = null;
  if (t.estado === "no_driver" && x.opEstado === "confirmed") {
    const r = await sinRepDe(userId, numero);
    const p = r?.leg ? precioOtraVez(r) : NO_EXISTE();
    sinRepartidor = !p.ok ? { no: p.msg } : { precioCents: p.cents, seq: r!.leg!.seq, programar: r!.leg!.seq === 1 && !r!.borrando, ventanaMin: await ventanaProgramarMin(),
      hastaDia: new Date(new Date(r!.creado).getTime() + PROGRAMA_DIAS * 86_400_000).toISOString() };
  }
  return {
    numero: v.numero, tipo: v.tipo as TipoMandao, vuelta: v.vuelta, que: v.que, categoria: v.categoria, tamano: v.tamano, creado: x.creado,
    estado: MAPA[t.estado], tramo: { seq: t.seq, de: v.tramos.length }, cuando: v.cuando, ventana: v.ventana,
    de: lugar(t.recogida), para: lugar(t.entrega),
    codigo: t.codigo ? { tuyo: t.codigo } : t.recogida.quien === "tu" && (t.estado === "accepted" || t.estado === "at_pickup") ? { teEnsena: v.numero } : null,
    repartidor: t.repartidor, pasos: t.pasos, fotoRecogida: !!xt?.foto, esperaLink, retenido: !!xt?.retenido,
    pagado: { tramosCents: x.tramosCents, propinaCents: x.propinaCents, cancelacionCents: x.cancelacionCents, totalCents: x.tramosCents + x.propinaCents + x.cancelacionCents,
      propinaPedirCents: x.propinaCents - x.propinaDespues, propinaDespuesCents: x.propinaDespues },
    nota: x.nota,
    cancelar: cargo === null ? { se: false } : { se: true, cargoCents: cargo, gratis, gratisHasta: gratis === "minutos" ? gratisHasta : null,
      cargoLuegoCents: gratisAhora.reduce((a, y) => a + y.tarifaCancel, 0) },
    link: x.linkEstado, linkNo: linkNo ?? (noOrigen ? DE_QUIEN_ENTREGA(noOrigen) : null), linkSms, sinRepartidor, reenviar,
    linkOrigen: x.linkOrigen == null ? null : { link: x.linkOrigen, linkSms: smsOrigen },
    calificar: { se: entregado && x.estrellas == null, hecho: x.estrellas != null ? { estrellas: x.estrellas, propinaCents: x.propinaDespues } : null },
    cadaSemana: x.cada,
    bloqueo: t.bloqueo ?? null, cancelo: t.estado === "cancelled" ? t.cancelo ?? v.tramos.find((y) => y.cancelo)?.cancelo ?? null : null,
  };
}
/* La foto al recoger de un tramo de TU Mandao: la llave privada (privado/e/…) para que la ruta de la pantalla la sirva. Nunca de otro. */
export async function fotoRecogidaClave(userId: string, numero: string, seq: number): Promise<string | null> {
  if (!UUIDRE.test(String(userId)) || !NUM.test(String(numero)) || ![1, 2].includes(seq)) return null;
  const u = (await db().query<{ url: string }>(
    `select m.url from delivery_leg_proofs f join delivery_legs l on l.id = f.leg_id join shipments s on s.operation_id = l.operation_id join operations o on o.id = s.operation_id
       join media m on m.id = f.media_id
      where o.number = $1 and s.requested_by = $2::uuid and s.service = 'mandao' and l.seq = $3 and f.kind = 'recogida'`, [numero, userId, seq])).rows[0]?.url;
  return u && /^privado\/e\/[0-9a-f-]{36}\.jpg$/.test(u) ? u : null;
}
/* «Reenviar link»: un link nuevo para la otra persona (el anterior queda revocado) y su SMS. El token no se devuelve (solo sale por el mensaje). Hasta 5
   links por Mandao en 24 horas (cada SMS se paga).
   9w-12l1 (B-1) · Ya no solo mientras la otra persona confirma: mientras el Mandao sigue (algún tramo sin terminar), porque el link lleva su código de
   entrega. papel: 'counterpart' (la otra persona) u 'origin' (quien entrega en «De una persona a otra»). */
export async function mandarLink(userId: string, numero: string, papel: "counterpart" | "origin" = "counterpart"): Promise<{ ok: true } | No> {
  if (!UUIDRE.test(String(userId)) || !NUM.test(String(numero)) || (papel !== "counterpart" && papel !== "origin")) return NO_EXISTE();
  const s = (await db().query<{ op: string; ciudad: string; de: string | null; vivo: boolean; parte: boolean; n: number }>(
    `select s.operation_id::text as op, s.city_id as ciudad, nullif(btrim(u.first_name), '') as de,
            exists (select 1 from delivery_legs l where l.operation_id = s.operation_id and l.status not in ('delivered', 'returned', 'cancelled')) as vivo,
            exists (select 1 from shipment_parties p where p.operation_id = s.operation_id and p.role = $3) as parte,
            (select count(*)::int from shipment_links k where k.operation_id = s.operation_id and k.role = $3 and k.created_at > now() - interval '24 hours') as n
       from shipments s join operations o on o.id = s.operation_id join users u on u.id = s.requested_by
      where o.number = $1 and s.requested_by = $2::uuid and s.service = 'mandao' and o.status = 'confirmed'`, [numero, userId, papel])).rows[0];
  if (!s || !s.parte) return NO_EXISTE();
  if (!s.vivo) return no("Ese Mandao ya terminó.", "That Mandao already ended.");
  if (s.n >= 5) return no("Ya mandaste el link 5 veces hoy. Intenta mañana.", "You already sent the link 5 times today. Try tomorrow.");
  // 9w-12h2 (M1) · Solo a un teléfono de EE. UU. y dentro del tope de links (antes de revocar el link de antes y de crear otro).
  const AV = await import("./mandao-avisos");
  const tope = await AV.cupoDelMandao(userId, s.op, papel);
  if (tope) return { ok: false, msg: tope };
  const k = await nuevoLink({ userId }, numero, papel);
  if (!k.ok) return k;
  const sms = await AV.mandarLinkSms(userId, s.op, k.ruta, s.de ?? "", s.ciudad, papel);
  // 9w-12j1 · Lo que de verdad pasó con el SMS: si no salió o falló, el link existe pero NO le llegó, y se dice así (antes bastaba con que la fila naciera).
  if (!sms) return no("No pudimos mandar el mensaje. Intenta otra vez.", "We couldn't send the message. Try again.");
  if (sms === "fallo" || sms === "vencido") return { ok: false, msg: LINK_SMS_FALLO };
  if (sms === "baja") return { ok: false, msg: LINK_SMS_FALLO };   // S-78
  return { ok: true };
}
/* Revisión de 9w-12l1 · «Reenviar link»: a la parte cuyo link no salió o cuyo SMS falló (seguimientoMandao › reenviar: la otra persona primero; si no,
   quien entrega); si las dos están bien, a la otra persona (como antes: con «esperando», un link nuevo). Nunca revoca el link de la parte que sí lo
   tiene por el fallo de la otra. Con los topes de mandarLink. Guardián mandaoLinkSiempre. */
export async function reenviarLink(userId: string, numero: string): Promise<{ ok: true; papel: "counterpart" | "origin" } | No> {
  const s = await seguimientoMandao(userId, numero);
  if (!s) return NO_EXISTE();
  const papel = s.reenviar ?? "counterpart";
  const r = await mandarLink(userId, numero, papel);
  return r.ok ? { ok: true, papel } : r;
}
/* 9w-12l1 (B-3; plan §3.6) · «Nadie lo tomó», también a la otra persona y a quien entrega: a cada parte que ya recibió su link de este Mandao (sin link no
   sabe de él: no se le escribe de la nada), una vez por cada vez que el tramo se queda sin repartidor (si ya salió uno después de la última búsqueda, no
   otro). El SMS lo manda mandao-avisos.ts › mandarNadieSms. Nunca lanza. Lo llama el despacho (repartidor-ofertas.ts › nadie). Guardián mandaoNadieALaOtra. */
/* 9w-12o1 (LAUNCH «Una ida que espera la verificación puede salir pasada su ventana», 9w-12n1) · La ida programada que esperó a que el banco verificara
   el pago de su vuelta sale con su ventana corrida lo que esperó (despacho_programados, 0304: hasta despacho_espera_corre_max_min, la base lo decide).
   Aquí solo se avisa a quien lo pidió con la hora nueva (mandao_ida_corrida, una vez por tramo: unaVez y la marca de la base) y se anota avisado. Lo
   llama el barrido del despacho después de despacho_programados. Nunca lanza; devuelve cuántos avisó. Guardián idaCorridaSeAvisa. */
export async function avisarIdasCorridas(): Promise<number> {
  const { avisar } = await import("./avisos");
  const r = (await db().query<{ tramo: string; quien: string; numero: string; minutos: number; desde: Date; hasta: Date; zona: string }>(
    `select tramo::text, quien::text, numero, minutos, desde, hasta, zona from despacho_idas_corridas(200)`)).rows;
  let n = 0;
  for (const x of r) {
    const hora = (d: Date, l: "es-US" | "en-US") => new Intl.DateTimeFormat(l, { hour: "numeric", minute: "2-digit", timeZone: x.zona }).format(d);
    try {
      await avisar(x.quien, "mandao_ida_corrida", { numero: x.numero, min: x.minutos, desde: { es: hora(x.desde, "es-US"), en: hora(x.desde, "en-US") }, hasta: { es: hora(x.hasta, "es-US"), en: hora(x.hasta, "en-US") } },
        { href: `/mandao?n=${x.numero}`, ref: ["leg", x.tramo], unaVez: `mdo-ida-corrida:${x.tramo}` });
      if ((await db().query<{ ok: boolean }>(`select despacho_ida_corrida_avisada($1::bigint) as ok`, [x.tramo])).rows[0]?.ok) n++;
    } catch (e) {
      console.error(`[despacho] aviso de la ida corrida ${x.numero}:`, (e as Error)?.message);
    }
  }
  return n;
}

export async function avisarNadieALaOtra(legId: string): Promise<number> {
  try {
    if (!ID.test(String(legId))) return 0;
    const P = (await db().query<{ op: string; uid: string; de: string | null; ciudad: string; papel: "counterpart" | "origin" }>(
      `select s.operation_id::text as op, s.requested_by::text as uid, nullif(btrim(u.first_name), '') as de, s.city_id as ciudad, p.role as papel
         from delivery_legs l join shipments s on s.operation_id = l.operation_id join operations o on o.id = s.operation_id join users u on u.id = s.requested_by
         join shipment_parties p on p.operation_id = s.operation_id and p.role in ('counterpart', 'origin')
        where l.id = $1::bigint and l.status = 'no_driver' and s.service = 'mandao' and s.business_id is null and o.status = 'confirmed'
          and exists (select 1 from shipment_links k where k.operation_id = s.operation_id and k.party_id = p.id and k.role = p.role)
          and not exists (select 1 from sms_outbox x where x.origin_kind = 'telefono' and x.tpl = 'mandao_nadie'
                            and x.origin_id = (case p.role when 'origin' then 'mandao-origen:' else 'mandao:' end) || s.operation_id
                            and x.created_at >= coalesce((select max(e.at) from delivery_leg_events e where e.leg_id = l.id and e.to_status = 'searching'), l.created_at))
        order by p.role`, [legId])).rows;
    if (!P.length) return 0;
    const AV = await import("./mandao-avisos");
    let n = 0;
    for (const x of P) if (await AV.mandarNadieSms(x.uid, x.op, x.de ?? "", x.ciudad, x.papel).then((e) => !!e && e !== "baja")) n++;
    return n;
  } catch (e) {
    console.error(`[mandao] nadie lo tomó, aviso a la otra persona del tramo ${legId}:`, (e as Error)?.message);
    return 0;
  }
}
/* «Compartir»: un link que solo sigue el Mandao (sin acción). */
export async function linkParaCompartir(userId: string, numero: string): Promise<{ ok: true; ruta: string } | No> {
  if (!UUIDRE.test(String(userId)) || !NUM.test(String(numero))) return NO_EXISTE();
  const k = await nuevoLink({ userId }, numero, "follow");
  return k.ok ? { ok: true, ruta: k.ruta } : k;
}
/* «Repetir este Mandao»: el borrador prellenado (las personas de tu gente que siguen ahí, qué es, el tamaño y la vuelta), para el paso 3 del asistente. */
export async function repetirMandao(userId: string, numero: string): Promise<{ ok: true; borrador: Partial<PedidoMandao> } | No> {
  if (!UUIDRE.test(String(userId)) || !NUM.test(String(numero))) return NO_EXISTE();
  const s = (await db().query<{ ciudad: string; tipo: TipoMandao; vuelta: boolean; que: string; categoria: PedidoMandao["categoria"]; tamano: PedidoMandao["tamano"]; marcas: string[];
    para: string | null; de: string | null; conLugar: boolean; nota: string | null }>(
    `select s.city_id as ciudad, s.type as tipo, s.back as vuelta, s.what as que, s.category as categoria, s.size as tamano, s.marks as marcas,
            (select m.driver_note from mandao_orders m where m.operation_id = s.operation_id) as nota,
            mandao_contacto_de($2::uuid, s.operation_id, 'counterpart')::text as para,
            case when s.type = 'between' then mandao_contacto_de($2::uuid, s.operation_id, 'origin')::text end as de,
            exists (select 1 from mandao_contacts c where c.id = mandao_contacto_de($2::uuid, s.operation_id, 'counterpart') and c.geo is not null) as "conLugar"
       from shipments s join operations o on o.id = s.operation_id where o.number = $1 and s.requested_by = $2::uuid and s.service = 'mandao'`, [numero, userId])).rows[0];
  if (!s) return NO_EXISTE();
  return { ok: true, borrador: { ciudad: s.ciudad, tipo: s.tipo, vuelta: s.vuelta, que: s.que, categoria: s.categoria, tamano: s.tamano, marcas: s.marcas, nota: s.nota,
    ...(s.para ? { para: s.para, direccion: s.conLugar ? "guardada" as const : "laPone" as const } : {}), ...(s.de ? { de: s.de } : {}) } };
}

/* ════════════════════ Nadie lo tomó: intentar de nuevo o programarlo (9w-12i2) ════════════════════ */
/* «Nadie lo tomó» (el tramo en no_driver: lo retenido ya se soltó) tiene salida para quien lo pidió (LAUNCH → 9w-12; el líder: DoorDash/Uber dejan
   volver a pedir sin rehacer el pedido):
   - «Intentar de nuevo · $X»: el tramo vuelve a buscar (mandao_reintentar, 0291: no_driver → searching, solo quien lo pidió) y DESPUÉS se retiene otra
     vez (sin dinero retenido el despacho no ofrece nada: despacho_indep_permitido). Al revés no: retener con el tramo todavía en «nadie lo tomó»
     dejaría que el barrido suelte lo recién retenido (tramosPorSoltar), con más razón mientras el banco pide verificar.
   - «Programarlo»: el tramo 1 pasa a programado con su nueva hora (mandao_programar: no_driver → scheduled y la ventana, la única edición que la base
     deja de lo pedido) y se retiene igual.
   El precio es el MISMO que pagó (la cotización atada al tramo), solo si su tarifa sigue vigente y si no pasa del tope que vio («como máximo»); si no,
   se dice (la tarifa cambió: se cancela sin cargo y se pide otra vez). `precioVistoCents` es el que la pantalla enseñó: otro = se rechaza con el de ahora.
   Las llaves: mdo-otra:<clave>:<tramo>:<n> y su propina (n = cuántos «otra vez» de ese tramo ya terminaron: rechazados o soltados). Doble toque, red o la
   vuelta de la verificación del banco = la misma llave = el mismo cobro; sin respuesta de Stripe, el cobro sigue pendiente y el siguiente toque lo manda
   con la misma llave. Banco que rechaza: el tramo vuelve a «nadie lo tomó» sin cobrar nada (al programar: el Mandao se cancela sin cargo; programado →
   «nadie lo tomó» no existe). Con la cuenta en borrado solo «Intentar de nuevo» (sale ahora); programar no (guardián mandaoDeCuentaEnBorrado).
   Guardián mandaoSinRepartidorSalidas; al revés: alreves9w12i2.
   9w-12j1 · Ida y vuelta con la ida en «nadie lo tomó»: lo retenido de la vuelta (tramo 2, programado) lo suelta el barrido a los 2 minutos
   (soltarVueltaSinIda; antes quedaba retenido hasta que Stripe lo vencía, ~7 días). «Intentar de nuevo» / «Programarlo» de la ida vuelve a retener la
   vuelta (`vta`: su precio va en el botón, su tarifa vigente, su llave mdo-otra:<clave>:v:<n>) ANTES que la ida: si el banco pide verificar, la ida sigue
   sin dinero (no se ofrece) hasta terminar. La retención de la vuelta que nunca se soltó (los primeros 2 minutos) se queda y no se cobra otra vez.
   Guardián mandaoVueltaSinIda; al revés: alreves9w12j1. */
type SinRep = { op: string; uid: string; numero: string; clave: string; pm: string; cliente: string | null; propina: number; ciudad: string; on: boolean; borrando: boolean;
  opEstado: string; tope: number | null; creado: string; suma: number;
  // 9w-12l1 (C-3) · El tope de «otra vez» (0299 › mandao_otra_vez_anotar; la base lo vuelve a exigir al mover el tramo): lleno por Mandao o por persona.
  topePedido: boolean; topePersona: boolean;
  leg: { id: string; seq: number; estado: Estado; q: string | null; precio: number | null; tarifaOk: boolean; n: number; vivos: string[]; soltando: boolean; pendOtra: boolean } | null;
  // 9w-12j1 · La vuelta (tramo 2, programado) de la ida que se intenta otra vez: guardada = su retención de al pedir sigue (no se suelta ni se cobra otra
  // vez); soltando = el barrido la está soltando; pend = su retención de «otra vez» espera al banco.
  vta: { id: string; q: string | null; precio: number | null; tarifaOk: boolean; n: number; guardada: boolean; soltando: boolean; pend: boolean } | null };
async function sinRepDe(userId: string, numero: string): Promise<SinRep | null> {
  const r = (await db().query<SinRep>(
    `select s.operation_id::text as op, s.requested_by::text as uid, o.number as numero, o.client_key::text as clave, m.pm, m.customer as cliente, m.tip_cents as propina,
            s.city_id as ciudad, flag_en_ciudad('reparto.mandao', s.city_id) as on, o.status as "opEstado", ${ISO("s.created_at")} as creado,
            coalesce((select u.delete_at is not null from users u where u.id = s.requested_by), false) as borrando,
            coalesce(m.cap_cents, case when s.address_by = 'counterpart' then mandao_tope_tramo(s.city_id) * (select count(*)::int from delivery_legs x where x.operation_id = s.operation_id) end) as tope,
            coalesce((select sum(q.customer_price_cents) from delivery_legs x join delivery_quotes q on q.id = x.quote_id where x.operation_id = s.operation_id), 0)::int as suma,
            (select count(*)::int from mandao_otra_vez v where v.operation_id = s.operation_id) >= cfg_int('mandao_otra_vez_pedido') as "topePedido",
            (select count(*)::int from mandao_otra_vez v where v.user_id = s.requested_by and v.at > now() - interval '24 hours') >= cfg_int('mandao_otra_vez_persona_dia') as "topePersona",
            (select jsonb_build_object('id', l.id::text, 'seq', l.seq, 'estado', l.status, 'q', l.quote_id::text, 'precio', q.customer_price_cents,
                    'tarifaOk', coalesce(q.rate_id = (reparto_tarifa_vigente(s.city_id)).id, false),
                    'n', (select count(*)::int from leg_charges c where c.leg_id = l.id and c.kind = 'leg' and c.idem_key like 'tramo:mdo-otra:%' and c.status in ('failed', 'released')),
                    'vivos', coalesce((select jsonb_agg(c.idem_key order by c.id) from leg_charges c where c.leg_id = l.id and c.kind in ('leg', 'tip') and not c.after_delivery
                                        and c.status in ('pending', 'held')), '[]'::jsonb),
                    'soltando', exists (select 1 from leg_charges c where c.leg_id = l.id and c.kind in ('leg', 'tip') and not c.after_delivery
                                         and (c.status = 'held' or (c.status = 'pending' and c.pi is not null))),
                    'pendOtra', exists (select 1 from leg_charges c where c.leg_id = l.id and c.kind in ('leg', 'tip') and c.idem_key like 'tramo:mdo-otra:%' and c.status = 'pending'))
               from delivery_legs l left join delivery_quotes q on q.id = l.quote_id
              where l.operation_id = s.operation_id and l.status not in ('delivered', 'returned', 'cancelled')
              order by (l.status = 'no_driver') desc, l.seq limit 1) as leg,
            (select jsonb_build_object('id', v.id::text, 'q', v.quote_id::text, 'precio', qv.customer_price_cents,
                    'tarifaOk', coalesce(qv.rate_id = (reparto_tarifa_vigente(s.city_id)).id, false),
                    'n', (select count(*)::int from leg_charges c where c.leg_id = v.id and c.kind = 'leg' and c.idem_key like 'tramo:mdo-otra:%:v:%' and c.status in ('failed', 'released')),
                    'guardada', exists (select 1 from leg_charges c where c.leg_id = v.id and c.kind = 'leg' and not c.after_delivery and c.status = 'held' and c.failure_code is null
                                         and c.idem_key not like 'tramo:mdo-otra:%'),
                    'soltando', exists (select 1 from leg_charges c where c.leg_id = v.id and c.kind = 'leg' and not c.after_delivery and c.failure_code is not null
                                         and (c.status = 'held' or (c.status = 'pending' and c.pi is not null))),
                    'pend', exists (select 1 from leg_charges c where c.leg_id = v.id and c.kind = 'leg' and c.idem_key like 'tramo:mdo-otra:%:v:%' and c.status = 'pending'))
               from delivery_legs v left join delivery_quotes qv on qv.id = v.quote_id
              where v.operation_id = s.operation_id and v.seq = 2 and v.status = 'scheduled') as vta
       from shipments s join operations o on o.id = s.operation_id join mandao_orders m on m.operation_id = s.operation_id
      where o.number = $1 and s.requested_by = $2::uuid and s.service = 'mandao' and s.business_id is null`, [numero, userId])).rows[0];
  if (!r) return null;
  // La vuelta solo cuenta cuando lo que se intenta otra vez es la ida; su retención que espera al banco es parte del mismo intento (se sigue con su llave).
  if (r.leg?.seq !== 1) r.vta = null;
  if (r.leg && r.vta?.pend) r.leg.pendOtra = true;
  return r;
}
const llavesOtra = (x: SinRep) => ({ leg: `mdo-otra:${x.clave}:${x.leg!.seq}:${x.leg!.n}`, tip: `mdo-otra:${x.clave}:tip:${x.leg!.n}` });
const propinaDe = (x: SinRep) => (x.leg?.seq === 1 ? x.propina : 0);
const llaveVuelta = (x: SinRep) => `mdo-otra:${x.clave}:v:${x.vta!.n}`;
/* Lo de la vuelta que se retiene otra vez con la ida (0 si su retención de al pedir sigue en pie). */
const vueltaDe = (x: SinRep) => (x.vta && !x.vta.guardada ? x.vta.precio ?? 0 : 0);
/* El precio de «otra vez» (lo que la pantalla enseña en el botón): el del tramo y, en la ida, la propina; null = no se puede (y por qué). */
/* 9w-12l1 (C-3/C-9) · Cada «otra vez» retiene otra vez en la tarjeta: sin tope servía para probar tarjetas. nuevo = un intento nuevo (no la vuelta del banco
   con la misma llave, que ya se contó). Guardián mandaoOtraVezConTope. */
const TOPE_OTRA_PEDIDO = (): No => no("Ya intentaste este Mandao muchas veces. Cancélalo sin cargo y pídelo otra vez más tarde.",
  "You've already tried this Mandao many times. Cancel it at no charge and order it again later.");
const TOPE_OTRA_PERSONA = (): No => no("Hoy ya lo intentaste muchas veces. Intenta mañana o cancélalo sin cargo.",
  "You've tried many times today. Try tomorrow or cancel it at no charge.");
function precioOtraVez(x: SinRep, nuevo = true): { ok: true; cents: number } | No {
  const l = x.leg;
  if (!l || !l.q || l.precio == null) return NO_EXISTE();
  if (!x.on) return no("El Mandao está apagado en tu ciudad por ahora.", "Mandao is off in your city for now.");
  if (nuevo && x.topePedido) return TOPE_OTRA_PEDIDO();
  if (nuevo && x.topePersona) return TOPE_OTRA_PERSONA();
  if (!l.tarifaOk) return no("La tarifa cambió desde que lo pediste. Cancélalo sin cargo y pídelo otra vez para ver el precio de hoy.",
    "The rate changed since you ordered it. Cancel it at no charge and order it again to see today's price.");
  if (x.tope != null && x.suma > x.tope) return no("El precio pasa de lo más que aceptaste pagar. Cancélalo sin cargo y pídelo otra vez.",
    "The price goes over the most you agreed to pay. Cancel it at no charge and order it again.");
  const otras = new Set(Object.values(llavesOtra(x)).map((k) => `tramo:${k}`));
  if (l.vivos.some((k) => !otras.has(k))) return no("Todavía estamos soltando lo que se retuvo antes en tu tarjeta. Intenta en unos minutos.",
    "We're still releasing the earlier hold on your card. Try again in a few minutes.");
  // Revisión de 9w-12i2 · En «nadie lo tomó», lo que ya llegó a Stripe (retenido, o pendiente con su intento) lo está soltando el barrido (tramosPorSoltar),
  // sea de la llave que sea: tampoco lo de un «otra vez» anterior se reusa (el barrido lo soltaría con el tramo ya buscando: un viaje ofrecido sin dinero).
  // Solo se reusa lo que no llegó a Stripe (pendiente sin intento: Stripe no respondió), que el barrido no toca.
  if (l.estado === "no_driver" && l.soltando) return no("Todavía estamos soltando lo que se retuvo antes en tu tarjeta. Intenta en unos minutos.",
    "We're still releasing the earlier hold on your card. Try again in a few minutes.");
  // 9w-12j1 · La vuelta programada se retiene otra vez con la ida (el barrido soltó la suya): con su tarifa vigente y sin lo que se está soltando.
  const v = x.vta;
  if (v && !v.guardada) {
    if (!v.q || v.precio == null) return NO_EXISTE();
    if (!v.tarifaOk) return no("La tarifa cambió desde que lo pediste. Cancélalo sin cargo y pídelo otra vez para ver el precio de hoy.",
      "The rate changed since you ordered it. Cancel it at no charge and order it again to see today's price.");
  }
  if (v?.soltando) return no("Todavía estamos soltando lo que se retuvo antes en tu tarjeta. Intenta en unos minutos.",
    "We're still releasing the earlier hold on your card. Try again in a few minutes.");
  return { ok: true, cents: l.precio + propinaDe(x) + vueltaDe(x) };
}
export type OtraVez = { ok: true; estado: "buscando" | "programado"; verificar?: unknown } | (No & { precioCents?: number });
const ERR_SINREP: [RegExp, string, string][] = [
  [/^mandao: ese Mandao no existe/, "Ese Mandao no existe.", "That Mandao doesn't exist."],
  [/^mandao: ese Mandao ya terminó/, "Ese Mandao ya terminó.", "That Mandao already ended."],
  [/^mandao: solo la ida se programa/, "Solo se programa otra vez la ida.", "Only the first trip can be scheduled again."],
  [/^mandao: la cuenta se está borrando/, NO_PROGRAMAR_BORRADO().msg.es, NO_PROGRAMAR_BORRADO().msg.en],
  [/^(?:mandao: esa hora ya no sirve|envio: la ventana ya pasó)/, "Esa hora ya no sirve. Elige otra (por lo menos 15 minutos desde ahora).", "That time no longer works. Choose another (at least 15 minutes from now)."],
  [/^mandao: la ventana es de hasta/, "Esa ventana es muy larga. Elige otra hora.", "That window is too long. Choose another time."],
  [/^mandao: la vuelta cambió/, "Lo retenido de la vuelta cambió mientras tanto. Revisa el precio e intenta otra vez en un momento.", "The hold for the return trip changed in the meantime. Check the price and try again in a moment."],
  [/^mandao: tope de intentos \(pedido\)/, TOPE_OTRA_PEDIDO().msg.es, TOPE_OTRA_PEDIDO().msg.en],
  [/^mandao: tope de intentos \(persona\)/, TOPE_OTRA_PERSONA().msg.es, TOPE_OTRA_PERSONA().msg.en],
];
async function enSql<T>(f: () => Promise<T>): Promise<T | No> {
  try { return await f(); } catch (e) {
    const t = String((e as Error)?.message);
    for (const [re, es, en] of ERR_SINREP) if (re.test(t)) return no(es, en);
    throw e;
  }
}
const esNo = (x: unknown): x is No => !!x && typeof x === "object" && (x as No).ok === false;
/* Revisión de 9w-12j1 (regla 14) · Mover la ida («Intentar de nuevo» / «Programarlo») y mirar la vuelta en UNA transacción, con el candado de los tramos
   (por seq: el mismo orden y el mismo candado de soltarVueltaSinIda). Antes el precio se leía sin candado y la ida se movía después: si en medio el
   barrido marcaba y soltaba la vuelta (la ida llevaba 2 minutos en «nadie lo tomó»), el intento seguía con `guardada` de la lectura vieja, NO la volvía a
   retener, y el Mandao salía a buscar con la vuelta sin dinero. Con el candado, una de dos: el barrido marcó antes (aquí se ve: la vuelta ya no está
   como se leyó → no se mueve nada, «la vuelta cambió») o la ida se movió antes (el barrido ve que ya no está en «nadie lo tomó» y no suelta).
   Guardián mandaoVueltaSinIda; al revés: alreves9w12j1. */
async function moverConVuelta(x: SinRep, userId: string, ventana: { desde: string; hasta: string } | null): Promise<string | undefined> {
  return tx(async (c) => {
    await c.query(`select id from delivery_legs where operation_id = $1::bigint order by seq for update`, [x.op]);
    if (x.vta) {
      const v = (await c.query<{ guardada: boolean; soltando: boolean }>(
        `select exists (select 1 from leg_charges c where c.leg_id = $1::bigint and c.kind = 'leg' and not c.after_delivery and c.status = 'held' and c.failure_code is null
                          and c.idem_key not like 'tramo:mdo-otra:%') as guardada,
                exists (select 1 from leg_charges c where c.leg_id = $1::bigint and c.kind = 'leg' and not c.after_delivery and c.failure_code is not null
                          and (c.status = 'held' or (c.status = 'pending' and c.pi is not null))) as soltando`, [x.vta.id])).rows[0];
      if (!v || v.soltando || v.guardada !== x.vta.guardada) throw new Error("mandao: la vuelta cambió");
    }
    if (!ventana) return (await c.query<{ s: string }>(`select mandao_reintentar($1::bigint, $2::uuid) as s`, [x.leg!.id, userId])).rows[0]?.s;
    return (await c.query<{ s: string }>(`select mandao_programar($1::bigint, $2::uuid, $3::timestamptz, $4::timestamptz) as s`, [x.leg!.id, userId, ventana.desde, ventana.hasta])).rows[0]?.s;
  });
}
/* Retener lo de «otra vez» (tramo y, en la ida, la propina) con el tramo ya movido. Devuelve el resultado o el rechazo del banco. */
async function retenerOtraVez(x: SinRep): Promise<{ ok: true; espera: boolean; verificar?: unknown } | (No & { sinRespuesta?: boolean })> {
  const l = x.leg!, k = llavesOtra(x);
  // 9w-12j1 · Primero la vuelta (si su retención de al pedir ya se soltó): mientras el banco la verifica, la ida no tiene dinero y no se ofrece.
  if (x.vta && !x.vta.guardada) {
    const kv = llaveVuelta(x);
    const v = await retenerTramo({ tramo: x.vta.id, clase: "leg", quien: x.uid, pm: x.pm, llave: kv, cotizacion: x.vta.q, operacion: x.op, cliente: x.cliente, guardar: true });
    if (!v.ok) return { ...v, sinRespuesta: await pendienteSinRespuesta(kv) };
    if (v.estado === "verificar") return { ok: true, espera: true, verificar: v.verificar };
  }
  const r = await retenerTramo({ tramo: l.id, clase: "leg", quien: x.uid, pm: x.pm, llave: k.leg, cotizacion: l.q, operacion: x.op, cliente: x.cliente, guardar: true });
  if (!r.ok) return { ...r, sinRespuesta: await pendienteSinRespuesta(k.leg) };
  if (r.estado === "verificar") return { ok: true, espera: true, verificar: r.verificar };
  const p = propinaDe(x);
  if (p > 0) {
    const t = await retenerTramo({ tramo: l.id, clase: "tip", quien: x.uid, pm: x.pm, llave: k.tip, propinaCents: p, operacion: x.op, cliente: x.cliente, guardar: true });
    if (!t.ok) return { ...t, sinRespuesta: await pendienteSinRespuesta(k.tip) };
    if (t.estado === "verificar") return { ok: true, espera: true, verificar: t.verificar };
  }
  return { ok: true, espera: false };
}
/* ¿Stripe no respondió (el cobro sigue pendiente, sin intento)? Entonces no se sabe si retuvo: el siguiente toque va con la MISMA llave. */
async function pendienteSinRespuesta(llave: string): Promise<boolean> {
  return !!(await db().query(`select 1 from leg_charges where idem_key = $1 and status = 'pending'`, [`tramo:${llave}`])).rowCount;
}
const SIN_RESPUESTA_MSG: Bi = { es: "Tu banco no respondió. Si llegó a retener algo, se suelta solo. Intenta otra vez en un momento.",
  en: "Your bank didn't answer. If anything was held, it's released on its own. Try again in a moment." };
const NADA_COBRADO = (m: Bi): Bi => ({ es: `${m.es} No se te cobró nada.`, en: `${m.en} You were not charged.` });

export async function reintentarMandao(userId: string, numero: string, precioVistoCents: number): Promise<OtraVez> {
  if (!UUIDRE.test(String(userId)) || !NUM.test(String(numero))) return NO_EXISTE();
  if (!Number.isInteger(precioVistoCents) || precioVistoCents < 0) return no("Vuelve a revisar el precio.", "Check the price again.");
  const x = await sinRepDe(userId, numero);
  if (!x || !x.leg) return NO_EXISTE();
  if (x.opEstado !== "confirmed") return no("Ese Mandao ya terminó.", "That Mandao already ended.");
  const l = x.leg;
  // La vuelta de la verificación del banco o un doble toque: el tramo ya busca y algo de este intento sigue pendiente (el viaje, o su propina con el
  // viaje ya retenido y hasta ofrecido): se sigue con la misma llave. Revisión de 9w-12i2: antes, con el viaje retenido, la propina que el banco pidió
  // verificar se quedaba pendiente para siempre (el repartidor sin su propina).
  const sigue = (l.estado === "searching" || l.estado === "offered") && l.pendOtra;
  if (l.estado !== "no_driver" && !sigue)
    return l.estado === "searching" || l.estado === "offered" ? { ok: true, estado: "buscando" } : no("Ese Mandao ya no está en «Nadie lo tomó».", "That Mandao is no longer in «No driver took it».");
  const p = precioOtraVez(x, !sigue);
  if (!p.ok) return p;
  if (p.cents !== precioVistoCents) return { ok: false, msg: { es: `El precio es ${usd(p.cents)}. Revísalo antes de intentar de nuevo.`, en: `The price is ${usd(p.cents)}. Check it before trying again.` }, precioCents: p.cents };
  if (!sigue) {
    const m = await enSql(() => moverConVuelta(x, userId, null));
    if (esNo(m)) return m;
    if (m !== "searching") return no("Ese Mandao ya no está en «Nadie lo tomó».", "That Mandao is no longer in «No driver took it».");
  }
  const r = await retenerOtraVez(x);
  if (!r.ok) {
    // Sin retención el tramo no busca: vuelve a «nadie lo tomó» (el sistema) y se suelta lo que haya quedado. Sin respuesta, el cobro sigue pendiente y el
    // siguiente toque lo manda con la misma llave (n no cambia: no terminó).
    await moverTramo({ userId: null, papel: "system" }, l.id, "no_driver", { nota: r.sinRespuesta ? "El banco no respondió" : "El pago no pasó" }).catch(() => null);
    await soltar(l.id).catch(() => null);
    // 9w-12j1 · Y la vuelta que este intento alcanzó a retener (la ida otra vez sin repartidor): se suelta ya, no a los 2 minutos.
    if (x.vta) await soltarVueltaSinIda(x.op, true).catch(() => 0);
    return { ok: false, msg: r.sinRespuesta ? SIN_RESPUESTA_MSG : NADA_COBRADO(r.msg) };
  }
  // El banco pide verificar: el tramo busca SIN ofrecer (no hay dinero retenido) hasta que la persona confirma y vuelve a tocar (la misma llave).
  if (r.espera) return { ok: true, estado: "buscando", ...(r.verificar ? { verificar: r.verificar } : {}) };
  // Solo si sigue buscando: buscarRepartidor devuelve a «buscando» lo que no lo está (le quitaría la oferta al repartidor que ya la tiene abierta).
  if ((await db().query<{ s: Estado }>(`select status as s from delivery_legs where id = $1::bigint`, [l.id])).rows[0]?.s === "searching")
    await (await import("./repartidor-ofertas")).buscarRepartidor(l.id);
  return { ok: true, estado: "buscando" };
}

export async function programarMandao(userId: string, numero: string, ventana: { desde: string; hasta: string }, precioVistoCents: number): Promise<OtraVez> {
  if (!UUIDRE.test(String(userId)) || !NUM.test(String(numero))) return NO_EXISTE();
  if (!Number.isInteger(precioVistoCents) || precioVistoCents < 0) return no("Vuelve a revisar el precio.", "Check the price again.");
  const d = new Date(String(ventana?.desde ?? "")), h = new Date(String(ventana?.hasta ?? ""));
  if (!Number.isFinite(d.getTime()) || !Number.isFinite(h.getTime()) || h <= d) return no("Elige el día y la hora.", "Choose the day and time.");
  const x = await sinRepDe(userId, numero);
  if (!x || !x.leg) return NO_EXISTE();
  if (x.opEstado !== "confirmed") return no("Ese Mandao ya terminó.", "That Mandao already ended.");
  const l = x.leg;
  const sigue = l.estado === "scheduled" && l.seq === 1 && l.pendOtra;
  if (l.estado !== "no_driver" && !sigue) return no("Ese Mandao ya no está en «Nadie lo tomó».", "That Mandao is no longer in «No driver took it».");
  if (l.seq !== 1) return no("Solo se programa otra vez la ida.", "Only the first trip can be scheduled again.");
  if (x.borrando) return NO_PROGRAMAR_BORRADO();
  // La retención dura ~7 días: la ventana, hasta PROGRAMA_DIAS desde que se pidió (la base lo exige: shipments_ventana_tope).
  if (d.getTime() > new Date(x.creado).getTime() + PROGRAMA_DIAS * 86_400_000) return no(`Se programa hasta ${PROGRAMA_DIAS} días desde que lo pediste.`, `It can be scheduled up to ${PROGRAMA_DIAS} days from when you ordered it.`);
  if (!sigue && d.getTime() < Date.now() + 15 * 60_000) return ERR_HORA();
  // 9w-12j1 · El largo de la ventana, con su tope de Configuración (la base lo vuelve a exigir: mandao_programar, 0293).
  if (!sigue) {
    const max = (await db().query<{ m: number }>(`select cfg_int('mandao_programar_ventana_max_min') as m`)).rows[0]?.m ?? 120;
    if (h.getTime() - d.getTime() > max * 60_000) return no(`La ventana es de hasta ${max} minutos. Elige otra hora.`, `The window is up to ${max} minutes. Choose another time.`);
  }
  const p = precioOtraVez(x, !sigue);
  if (!p.ok) return p;
  if (p.cents !== precioVistoCents) return { ok: false, msg: { es: `El precio es ${usd(p.cents)}. Revísalo antes de programarlo.`, en: `The price is ${usd(p.cents)}. Check it before scheduling it.` }, precioCents: p.cents };
  if (!sigue) {
    const m = await enSql(() => moverConVuelta(x, userId, { desde: d.toISOString(), hasta: h.toISOString() }));
    if (esNo(m)) return m;
    if (m !== "scheduled") return no("Ese Mandao ya no está en «Nadie lo tomó».", "That Mandao is no longer in «No driver took it».");
  }
  const r = await retenerOtraVez(x);
  if (!r.ok) {
    // Programado no vuelve a «nadie lo tomó» (la base no lo deja): sin retención, el Mandao se cancela sin cargo (como al pedir) y se suelta lo que haya.
    const T = (await db().query<{ id: string; estado: Estado }>(`select id::text, status as estado from delivery_legs where operation_id = $1::bigint order by seq`, [x.op])).rows;
    await cancelarPorSistema(T, r.sinRespuesta ? "El banco no respondió" : "El pago no pasó");
    return { ok: false, msg: r.sinRespuesta ? { es: "Tu banco no respondió: el Mandao se canceló sin cargo. Si llegó a retener algo, se suelta solo.", en: "Your bank didn't answer: the Mandao was canceled at no charge. If anything was held, it's released on its own." }
      : { es: `${r.msg.es} El Mandao se canceló sin cargo.`, en: `${r.msg.en} The Mandao was canceled at no charge.` } };
  }
  return { ok: true, estado: "programado", ...(r.espera && r.verificar ? { verificar: r.verificar } : {}) };
}
/* Revisión de 9w-12j1 · El largo de la ventana que «Programarlo» ofrece y manda: el tope de Configuración, nunca más de 2 horas (lo que la hoja sabe
   decir). La hoja y mProgramar usan ESTE número: lo que se ofrece es lo que la base acepta (guardián mandaoProgramarVentanaTope). */
export async function ventanaProgramarMin(): Promise<number> {
  const m = Number((await db().query<{ m: number | null }>(`select cfg_int('mandao_programar_ventana_max_min') as m`)).rows[0]?.m);
  return Number.isInteger(m) && m >= 15 ? Math.min(120, m) : 120;
}
const ERR_HORA = (): No => no(ERR_SINREP[4]![1], ERR_SINREP[4]![2]);

/* 9w-12j1 · La vuelta (tramo 2, programado) de una ida que nadie tomó: lo retenido se suelta (LAUNCH 9w-12i2: antes quedaba retenido hasta que Stripe lo
   vencía, ~7 días). Lo llama el barrido (mandao-barrido.ts, paso «vueltas sin ida»: la ida lleva 2 minutos o más en «nadie lo tomó», tiempo para que la
   persona toque «Intentar de nuevo» sin perder la retención) y reintentarMandao cuando el intento no pasa (`ya`: sin esperar). Bajo el candado de los
   tramos (el orden del repo: por seq) se mira que la ida siga en «nadie lo tomó» y la vuelta programada, y se MARCA lo que se va a soltar (failure_code
   soltar:0): un «Intentar de nuevo» que entra después lo ve (precioOtraVez: «todavía estamos soltando») y nunca se suelta lo que retuvo un intento nuevo.
   Después de confirmar, cada cobro marcado por la regla de las sueltas (soltarCobro: dice lo que pasó y alerta si Stripe no la suelta); el que no se
   soltó queda «soltar:dejada» (con su alerta; no se reintenta en cada barrido). Nunca captura. Devuelve cuántos soltó. */
export async function soltarVueltaSinIda(opId: string, ya = false): Promise<number> {
  const op = String(opId);
  if (!ID.test(op)) return 0;
  const ids = await tx(async (c) => {
    const L = (await c.query<{ id: string; seq: number; s: Estado; quieta: boolean }>(
      `select id::text, seq, status as s, status_at < now() - interval '2 minutes' as quieta from delivery_legs where operation_id = $1::bigint order by seq for update`, [op])).rows;
    const uno = L.find((l) => l.seq === 1), dos = L.find((l) => l.seq === 2);
    if (!uno || !dos || uno.s !== "no_driver" || dos.s !== "scheduled" || (!ya && !uno.quieta)) return [];
    if (!(await c.query(`select 1 from shipments s join operations o on o.id = s.operation_id where s.operation_id = $1::bigint and s.service = 'mandao' and o.status = 'confirmed'`, [op])).rowCount) return [];
    // Lo marcado antes (el corte entre marcar y soltar) también se vuelve a soltar.
    return (await c.query<{ id: string }>(
      `update leg_charges set failure_code = 'soltar:0' where leg_id = $1::bigint and kind = 'leg' and not after_delivery
          and (status = 'held' or (status = 'pending' and pi is not null)) and (failure_code is null or failure_code = 'soltar:0') returning id::text`, [dos.id])).rows.map((x) => x.id);
  });
  let n = 0;
  for (const id of ids) {
    if (await soltarCobro(id)) { n++; continue; }
    await db().query(`update leg_charges set failure_code = 'soltar:dejada' where id = $1::bigint and status in ('held', 'pending') and failure_code = 'soltar:0'`, [id]);
  }
  return n;
}

/* 9w-12j1 · La verificación del banco (3DS) que nadie terminó: el cobro del Mandao quedó pendiente con su intento y su verificación venció (pasados
   verificacion_min; vencerVerificaciones ya soltó el intento en Stripe, pero el cobro seguía «pendiente» y el Mandao en pie SIN retención: LAUNCH
   «Programarlo con la verificación abandonada»). Lo llama el barrido (paso «verificaciones vencidas», 2 minutos después de vencer). Con el candado de los
   tramos:
   - Nada salió todavía (la ida programada o esperando a la otra persona: al pedir, o «Programarlo»): el Mandao se cancela sin cargo, se suelta todo y se
     avisa («No se te cobró nada: tu banco pidió confirmar el pago y no se confirmó»). Nunca queda programado sin retención.
   - El tramo buscando sin dinero («Intentar de nuevo» a medias; sin retención nunca se ofrece ni vence su búsqueda): vuelve a «nadie lo tomó» (el
     sistema) y se suelta lo de ese intento; la persona puede intentar otra vez. Lo mismo si lo pendiente era la vuelta de ese intento (la ida buscando).
   - 9w-12m1 (LAUNCH «Abandonar la verificación de la vuelta con la ida ya aceptada», 9w-12j1) · La vuelta (tramo 2, todavía programada) cuyo pago nadie
     verificó, con la ida ya en marcha con su dinero (buscando u ofrecida con su retención, aceptada, en camino o entregada): sin retención la vuelta no puede
     salir. Antes solo se soltaba el cobro y la vuelta quedaba programada sin dinero hasta terminar en «nadie lo tomó» (y el repartidor de la ida podía
     esperarla). Ahora se cancela sola, sin cargo, se suelta su cobro y se avisa a quien pidió (mandao_vuelta_sin_pago); la ida sigue con lo suyo.
   - Si no (la propina con el viaje ya retenido): solo se suelta ese cobro; lo demás sigue.
   Devuelve qué hizo. Guardián mandaoVerificacionVencida; al revés: alreves9w12j1 y alreves9w12m1. */
/* La ida ya salió con su dinero: buscando u ofrecida (con su retención: el intento a medias, sin ella, va arriba), aceptada, en camino o entregada. */
const IDA_EN_MARCHA = new Set<string>(["searching", "offered", "accepted", "at_pickup", "picked_up", "at_dropoff", "delivered"]);
const NOTA_VUELTA = "El banco pidió verificar el pago de la vuelta y no se confirmó";
export async function verificacionVencida(cobro: string): Promise<"cancelado" | "sin_repartidor" | "vuelta_cancelada" | "soltado" | "nada"> {
  const id = String(cobro);
  if (!ID.test(id)) return "nada";
  const NOTA = "El banco pidió verificar y no se confirmó";
  const r = await tx(async (c): Promise<{ que: "cancelado"; tramos: string[]; op: string; uid: string; numero: string } | { que: "sin_repartidor"; tramo: string }
      | { que: "vuelta_cancelada"; tramo: string; op: string; uid: string; numero: string } | { que: "soltado" | "nada" }> => {
    const k = (await c.query<{ leg: string; op: string }>(
      `select c.leg_id::text as leg, l.operation_id::text as op from leg_charges c join delivery_legs l on l.id = c.leg_id join shipments s on s.operation_id = l.operation_id
        where c.id = $1::bigint and s.service = 'mandao' and c.kind in ('leg', 'tip') and not c.after_delivery`, [id])).rows[0];
    if (!k) return { que: "nada" };
    const L = (await c.query<{ id: string; seq: number; s: Estado }>(`select id::text, seq, status as s from delivery_legs where operation_id = $1::bigint order by seq for update`, [k.op])).rows;
    // Ya con el candado: el cobro sigue pendiente con su intento y TODAS sus verificaciones vencieron (una viva = la persona todavía puede confirmar).
    // Revisión de 9w-12m1 · «for update of c»: la fila del cobro queda tomada hasta el commit. Quien confirma el pago (retenerTramo › pending → held) no
    // toma el candado del tramo: sin esto, la confirmación que llega entre esta lectura y el commit dejaba la vuelta (o el Mandao) cancelada con su pago
    // retenido y el aviso «sin cargo». Con el candado, la que llegó antes se ve aquí (deja de estar pendiente: no se cancela nada) y la que llega después
    // espera y la suelta soltarCobro, después del commit. Guardián mandaoVueltaSinPagoSeCancela.
    const x = (await c.query<{ kind: string; uid: string; numero: string; opEstado: string }>(
      `select c.kind, c.payer_user::text as uid, o.number as numero, o.status as "opEstado" from leg_charges c join operations o on o.id = $2::bigint
        where c.id = $1::bigint and c.status = 'pending' and c.pi is not null
          and exists (select 1 from payment_actions a where a.base_idem = 'tramo-' || c.id)
          and not exists (select 1 from payment_actions a where a.base_idem = 'tramo-' || c.id and a.expires_at > now() - interval '2 minutes')
        for update of c`, [id, k.op])).rows[0];
    if (!x) return { que: "nada" };
    const uno = L.find((l) => l.seq === 1), suyo = L.find((l) => l.id === k.leg);
    // Revisión de 9w-12m1 · Ya cancelado por ESTA causa (la nota del cambio de estado) y el cobro todavía pendiente: el proceso murió entre el commit y el
    // aviso o la suelta. Se vuelve a avisar (unaVez: nunca dos veces) y a soltar.
    const porEsto = async (t: { id: string } | undefined, nota: string) => !!t
      && !!(await c.query(`select 1 from delivery_leg_events e where e.leg_id = $1::bigint and e.to_status = 'cancelled' and e.note = $2 limit 1`, [t.id, nota])).rowCount;
    if (x.kind === "leg" && suyo?.seq === 2 && suyo.s === "cancelled" && await porEsto(suyo, NOTA_VUELTA)) return { que: "vuelta_cancelada", tramo: suyo.id, op: k.op, uid: x.uid, numero: x.numero };
    if (uno?.s === "cancelled" && L.every((l) => l.s === "cancelled") && await porEsto(uno, NOTA)) return { que: "cancelado", tramos: L.map((t) => t.id), op: k.op, uid: x.uid, numero: x.numero };
    // 9w-12n1 (LAUNCH «El despacho puede arrancar una ida programada con la verificación de su vuelta pendiente», 9w-12m1) · La ida programada (o esperando
    // a la otra persona) CON su dinero retenido esperó a la verificación de su vuelta (despacho_programados, 0302, no la abre mientras vive): vencida, se
    // cancela solo la vuelta, sin cargo, y la ida sigue sola (el plan no lo dice; decisión 9w-12n1, la misma regla que con la ida ya en marcha). La ida
    // SIN su retención (al «Programarlo» se retiene primero la vuelta) no tiene dinero: el Mandao entero se cancela (abajo). Guardián idaEsperaVerificacionVuelta.
    if (x.opEstado === "confirmed" && x.kind === "leg" && suyo?.seq === 2 && suyo.s === "scheduled" && uno && (uno.s === "scheduled" || uno.s === "waiting_counterpart")
        && (await c.query(`select 1 from leg_charges where leg_id = $1::bigint and kind = 'leg' and status = 'held'`, [uno.id])).rowCount
        && (await c.query(`select 1 from leg_charges where leg_id = $1::bigint and kind = 'leg' and status = 'held'`, [suyo.id])).rowCount === 0) {
      const vuelta = suyo.id;
      await c.query(`select (tramo_mover($1::bigint, 'cancelled', null, 'system', null, $2)).id`, [vuelta, NOTA_VUELTA]);
      return { que: "vuelta_cancelada", tramo: vuelta, op: k.op, uid: x.uid, numero: x.numero };
    }
    if (x.opEstado === "confirmed" && uno && (uno.s === "scheduled" || uno.s === "waiting_counterpart") && L.every((l) => l.s === "scheduled" || l.s === "waiting_counterpart" || l.s === "cancelled")) {
      for (const t of L) {
        // Cancelar la ida cancela sola la vuelta programada (el trigger de 0270): se vuelve a mirar cada una.
        const e = (await c.query<{ s: Estado }>(`select status as s from delivery_legs where id = $1::bigint`, [t.id])).rows[0]?.s;
        if (e && e !== "cancelled") await c.query(`select (tramo_mover($1::bigint, 'cancelled', null, 'system', null, $2)).id`, [t.id, NOTA]);
      }
      return { que: "cancelado", tramos: L.map((t) => t.id), op: k.op, uid: x.uid, numero: x.numero };
    }
    // El intento de «otra vez» a medias: el tramo que busca sin dinero (el suyo, o la ida cuando lo pendiente es la vuelta de ese intento).
    const busca = x.kind === "leg" && suyo?.s === "searching" ? suyo : x.kind === "leg" && suyo?.seq === 2 && suyo.s === "scheduled" && uno?.s === "searching" ? uno : null;
    if (x.opEstado === "confirmed" && busca && !(await c.query(`select 1 from leg_charges where leg_id = $1::bigint and kind = 'leg' and status = 'held'`, [busca.id])).rowCount) {
      await c.query(`select (tramo_mover($1::bigint, 'no_driver', null, 'system', null, $2)).id`, [busca.id, NOTA]);
      return { que: "sin_repartidor", tramo: busca.id };
    }
    // 9w-12m1 · La vuelta sin su pago con la ida ya en marcha (con su dinero): se cancela sola, sin cargo; la ida sigue.
    if (x.opEstado === "confirmed" && x.kind === "leg" && suyo?.seq === 2 && suyo.s === "scheduled" && uno && IDA_EN_MARCHA.has(uno.s)
        && !(await c.query(`select 1 from leg_charges where leg_id = $1::bigint and kind = 'leg' and status = 'held'`, [suyo.id])).rowCount) {
      await c.query(`select (tramo_mover($1::bigint, 'cancelled', null, 'system', null, $2)).id`, [suyo.id, NOTA_VUELTA]);
      return { que: "vuelta_cancelada", tramo: suyo.id, op: k.op, uid: x.uid, numero: x.numero };
    }
    return { que: "soltado" };
  });
  if (r.que === "nada") return "nada";
  // Revisión de 9w-12m1 · El aviso va ANTES de soltar: mientras el cobro siga pendiente, la reentrada (arriba) lo repite; después de soltar ya no se ve.
  if (r.que === "cancelado") {
    const { avisar } = await import("./avisos");
    await avisar(r.uid, "mandao_cancelado", { numero: r.numero, cargo: { es: "No se te cobró nada: tu banco pidió confirmar el pago y no se confirmó a tiempo. Pídelo otra vez.",
      en: "You were not charged: your bank asked to confirm the payment and it wasn't confirmed in time. Order it again." } }, { href: `/mandao?n=${r.numero}`, unaVez: `mdo-verif:${r.op}` }).catch(() => undefined);
    for (const t of r.tramos) await soltar(t).catch(() => null);
    await soltarCobro(id).catch(() => false);
    return "cancelado";
  }
  if (r.que === "sin_repartidor") {
    await soltar(r.tramo).catch(() => null);
    await soltarCobro(id).catch(() => false);
    return "sin_repartidor";
  }
  if (r.que === "vuelta_cancelada") {
    const { avisar } = await import("./avisos");
    await avisar(r.uid, "mandao_vuelta_sin_pago", { numero: r.numero }, { href: `/mandao?n=${r.numero}`, unaVez: `mdo-vuelta-verif:${r.op}` }).catch(() => undefined);
    await soltar(r.tramo).catch(() => null);
    await soltarCobro(id).catch(() => false);
    return "vuelta_cancelada";
  }
  await soltarCobro(id).catch(() => false);
  return "soltado";
}

/* «Quitar el link» (9w-12i2): quien pidió revoca el link de la otra persona (deja de abrir al momento; «Reenviar link» manda uno nuevo). Solo de SU
   Mandao en pie y con un link vivo; lo hace revocarLink (reparto-envios.ts), el mismo de Envíos. Guardián mandaoRevocarLink. */
export async function revocarLinkMandao(userId: string, numero: string): Promise<{ ok: true } | No> {
  if (!UUIDRE.test(String(userId)) || !NUM.test(String(numero))) return NO_EXISTE();
  const s = (await db().query<{ estado: string; vivo: boolean }>(
    `select o.status as estado, exists (select 1 from shipment_links k where k.operation_id = s.operation_id and k.role = 'counterpart' and k.revoked_at is null and k.expires_at > now()) as vivo
       from shipments s join operations o on o.id = s.operation_id where o.number = $1 and s.requested_by = $2::uuid and s.service = 'mandao' and s.business_id is null`, [numero, userId])).rows[0];
  if (!s) return NO_EXISTE();
  if (s.estado !== "confirmed") return no("Ese Mandao ya terminó.", "That Mandao already ended.");
  if (!s.vivo) return no("Ese link ya no abre.", "That link no longer opens.");
  return revocarLink({ userId }, numero, "counterpart");
}

/* ════════════════════ Cancelar y calificar ════════════════════ */
/* Cancelar: `cargoVistoCents` es el que la pantalla enseñó (0 = «Cancelar», gratis; 300 = «Cancelar · $3»). Si el servidor tiene otro (un repartidor
   aceptó mientras tanto), se rechaza con el cargo de ahora para que la persona lo vea. El cargo se cobra al momento con la tarjeta del Mandao, entero al
   repartidor, ANTES de cancelar; lo retenido de cada tramo se suelta. `llave`: la del toque (uuid); el cobro de la cancelación es uno por tramo.
   El cobro y el «Recogí» no se cruzan (0277 §4b): si el repartidor recogió primero, el cobro no nace y se dice el estado de ahora; si el cobro nació
   primero, el tramo ya no avanza y la cancelación sigue. Nunca queda una cancelación cobrada con el Mandao siguiendo. */
async function yaCancelado(op: string, userId: string): Promise<{ ok: true; cargoCents: number } | null> {
  const r = (await db().query<{ suyo: boolean; c: number }>(
    `select exists (select 1 from delivery_leg_events e join delivery_legs l on l.id = e.leg_id where l.operation_id = $1::bigint and e.to_status = 'cancelled' and e.actor_role = 'requester' and e.actor_id = $2::uuid) as suyo,
            coalesce((select sum(k.amount_cents - k.refunded_cents) from leg_charges k where k.kind = 'cancel' and k.status in ('captured', 'partially_refunded') and k.leg_id in (select l.id from delivery_legs l where l.operation_id = $1::bigint)), 0)::int as c`, [op, userId])).rows[0];
  return r?.suyo ? { ok: true, cargoCents: r.c } : null;
}
export async function cancelarMandao(userId: string, numero: string, cargoVistoCents: number, llave: string): Promise<{ ok: true; cargoCents: number } | (No & { cargoCents?: number })> {
  if (!UUIDRE.test(String(userId)) || !NUM.test(String(numero))) return NO_EXISTE();
  if (!UUIDRE.test(String(llave ?? "")) || !Number.isInteger(cargoVistoCents) || cargoVistoCents < 0) return no("Vuelve a intentarlo.", "Try again.");
  const x = await extraDe(userId, numero);
  if (!x) return NO_EXISTE();
  const cargo = cargoCancelar(x.opEstado, x.tramos);
  const yaNo = (opEstado: string) => opEstado !== "confirmed" ? no("Ese Mandao ya terminó.", "That Mandao already ended.")
    : no("Ya lo recogieron: no se puede cancelar. Si hay un problema, escríbenos desde Ayuda.", "It was already picked up: it can't be canceled. If there's a problem, write to us from Help.");
  // Seguridad · S-65
  if (cargo === null) return (x.opEstado === "cancelled" ? await yaCancelado(x.op, userId) : null) ?? yaNo(x.opEstado);
  const cambio = (c: number) => ({ ok: false as const, cargoCents: c, msg: c > 0
    ? { es: `Un repartidor ya va en camino: cancelar cuesta ${usd(c)}, entero para el repartidor.`, en: `A driver is already on the way: canceling costs ${usd(c)}, all for the driver.` }
    : { es: "Cancelar ya es gratis: ningún repartidor va en camino.", en: "Canceling is free now: no driver is on the way." } });
  if (cargo !== cargoVistoCents) return cambio(cargo);
  // 9w-12j1 · La respuesta dice lo COBRADO de verdad (la suma de cada cobro que salió), no el cargo de la primera lectura: entre las dos lecturas (sin
  // candado) el repartidor pudo alejarse y la cancelación salir gratis; antes respondía «cargoCents: 300» sin cobro. Guardián mandaoCancelarDiceLoCobrado.
  let cobrado = 0;
  if (cargo > 0) {
    const m = await pagoDe(x.op);
    if (!m) return NO_EXISTE();
    // 9w-12c · La llave es del tramo y de su intento: la misma mientras el cobro sigue vivo (reintentar no cobra dos veces); tras un rechazo o una cancelación
    // que el barrido soltó (terminarCancelacion), la persona puede volver a cancelar con otra.
    const L = (await db().query<{ id: string; q: string; drv: string | null; c: number; n: number }>(
      `select l.id::text, l.quote_id::text as q, d.user_id::text as drv, r.cancel_cents as c,
              (select count(*)::int from leg_charges k where k.leg_id = l.id and k.kind = 'cancel' and k.status in ('failed', 'released')) as n
         from delivery_legs l join delivery_quotes q on q.id = l.quote_id
         join delivery_rates r on r.id = q.rate_id left join delivery_drivers d on d.id = l.driver_id
        where l.operation_id = $1::bigint and l.status in ('accepted', 'at_pickup') and mandao_cancel_cobra(l.id) > 0 order by l.seq`, [x.op])).rows;
    for (const l of L) {
      if (!l.drv) return cambio((await extraDe(userId, numero).then((y) => (y ? cargoCancelar(y.opEstado, y.tramos) : null))) ?? 0);
      const c = await cobrarAlRepartidor({ tramo: l.id, clase: "cancel", quien: userId, pm: m.pm, llave: `mdo-cancel:${l.id}${l.n ? `:${l.n}` : ""}`, cotizacion: l.q, repartidor: l.drv, cliente: m.cliente, operacion: x.op });
      if (!c.ok) {
        // El «Recogí» llegó antes que el cobro (la base no lo deja nacer): el estado de ahora, sin cobrar nada.
        const y = await extraDe(userId, numero);
        return y && cargoCancelar(y.opEstado, y.tramos) === null ? yaNo(y.opEstado) : c;
      }
      cobrado += c.monto;
    }
  }
  for (const t of x.tramos) {
    const e = (await db().query<{ s: Estado }>(`select status as s from delivery_legs where id = $1::bigint`, [t.id])).rows[0]?.s;
    if (!e || TERMINADO(e)) continue;
    const r = await moverTramo({ userId, papel: "requester" }, t.id, "cancelled", { nota: "Cancelado por quien lo pidió" });
    if (!r.ok) {
      // Un repartidor aceptó entre la lectura y el cambio: la base no deja cancelar gratis (0277). Se dice el cargo de ahora.
      const y = await extraDe(userId, numero), c = y ? cargoCancelar(y.opEstado, y.tramos) : null;
      return y && c === null ? yaNo(y.opEstado) : c !== null && c !== cargo ? cambio(c) : r;
    }
  }
  for (const t of x.tramos) await soltar(t.id).catch(() => null);
  return { ok: true, cargoCents: cobrado };
}
/* Calificar (1–5 estrellas, nota opcional de hasta 300) y, si quiere, más propina (0 o 1–20000; 100 % del repartidor, al que llevó el último tramo
   entregado). Una vez; solo quien lo pidió; con el Mandao entregado. Primero se toma la calificación (`stars is null`, una sola gana) y SOLO quien la
   tomó cobra la propina (una por Mandao, su llave): dos toques nunca cobran dos veces ni dicen «Ya calificaste» con la propina cobrada. Si la propina no
   pasa, la calificación queda: `propinaCents` 0 y `aviso` dice que no se cobró. */
export async function calificarMandao(userId: string, numero: string, c: { estrellas: number; nota?: string | null; propinaCents: number; llave: string }): Promise<{ ok: true; propinaCents: number; aviso?: Bi } | No> {
  if (!UUIDRE.test(String(userId)) || !NUM.test(String(numero))) return NO_EXISTE();
  if (!Number.isInteger(c?.estrellas) || c.estrellas < 1 || c.estrellas > 5) return no("Elige de 1 a 5 estrellas.", "Choose 1 to 5 stars.");
  const nota = c.nota ? String(c.nota).replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim() : "";
  if (nota.length > 300) return no("La nota va hasta 300 letras.", "The note goes up to 300 characters.");
  const propina = c.propinaCents;
  if (!Number.isInteger(propina) || propina < 0 || propina > PROPINA_MAX) return no("La propina va de $0 a $200.", "The tip goes from $0 to $200.");
  const s = (await db().query<{ op: string; estado: string; estrellas: number | null; pm: string; cliente: string | null; leg: string | null }>(
    `select s.operation_id::text as op, o.status as estado, m.stars as estrellas, m.pm, m.customer as cliente,
            (select l.id::text from delivery_legs l where l.operation_id = s.operation_id and l.status = 'delivered' order by l.seq desc limit 1) as leg
       from shipments s join operations o on o.id = s.operation_id join mandao_orders m on m.operation_id = s.operation_id
      where o.number = $1 and s.requested_by = $2::uuid and s.service = 'mandao'`, [numero, userId])).rows[0];
  if (!s) return NO_EXISTE();
  // Seguridad · S-65
  if (s.estrellas != null) {
    const p = s.estrellas !== c.estrellas ? null : propina === 0 ? 0 : (await db().query<{ c: number }>(`select amount_cents as c from leg_charges where operation_id = $1::bigint and kind = 'tip' and idem_key like 'mdo-propina:%' and amount_cents = $2::int and status in ('held', 'captured')`, [s.op, propina])).rows[0]?.c ?? null;
    return p === null ? no("Ya calificaste este Mandao.", "You already rated this Mandao.") : { ok: true, propinaCents: p };
  }
  if (s.estado !== "done" || !s.leg) return no("Califica cuando te lo entreguen.", "Rate it once it's delivered.");
  try {
    const n = (await db().query(`update mandao_orders set stars = $2, note = $3 where operation_id = $1::bigint and stars is null returning rated_leg_id`, [s.op, c.estrellas, nota || null])).rowCount;
    if (!n) return no("Ya calificaste este Mandao.", "You already rated this Mandao.");
  } catch (e) {
    const t = String((e as Error)?.message);
    if (/^mandao: ya calificaste/.test(t)) return no("Ya calificaste este Mandao.", "You already rated this Mandao.");
    if (/^mandao: se califica/.test(t)) return no("Califica cuando te lo entreguen.", "Rate it once it's delivered.");
    throw e;
  }
  if (propina === 0) return { ok: true, propinaCents: 0 };
  // 9w-12c · Dice CUÁL propina no pasó (la de después): la de al pedir sigue cobrada y la pantalla la dice aparte (mandaoPantallaFiel).
  const sinPropina = (m: Bi) => ({ ok: true as const, propinaCents: 0, aviso: {
    es: `Tu calificación quedó guardada. La propina de ${usd(propina)} que agregaste ahora no pasó y no se cobró: ${m.es}`,
    en: `Your rating was saved. The ${usd(propina)} tip you just added didn't go through and wasn't charged: ${m.en}` } });
  const r = await retenerTramo({ tramo: s.leg, clase: "tip", quien: userId, pm: s.pm, llave: `mdo-propina:${s.op}`, propinaCents: propina, operacion: s.op, cliente: s.cliente, despues: true });
  if (!r.ok) return sinPropina(r.msg);
  if (r.estado === "verificar") return sinPropina({ es: "tu banco pide confirmarla.", en: "your bank asks to confirm it." });
  // Al repartidor que llevó el tramo, por el camino de siempre (la base lo exige): cobrada y en su libro.
  await asentarEntrega(s.leg).catch(() => null);
  return { ok: true, propinaCents: propina };
}

/* ════════════════════ Lo que corre el barrido (lib/mandao-barrido.ts) ════════════════════ */
/* 9w-12c · «Cada semana» (LAUNCH «Mandao cada semana»; plan §2.4: «el barrido crea la operación y hace el cobro retenido la víspera; si la tarjeta falla,
   avisa y no se manda»). Un «cada semana» activo cuya próxima ventana empieza en 24 horas o menos: se pide el Mandao de esa semana desde la plantilla (el
   Mandao programado del que nació): las mismas personas (de «tu gente», con su teléfono de ahora), los mismos lugares, qué es, la nota, la propina y la
   tarjeta; precio de HOY (cotizado por el servidor) y retenido fuera de sesión con la tarjeta guardada.
   - Nunca se cobra más de lo que la persona vio: si el total de hoy (con propina) pasa del que pagó en la plantilla, esa semana no sale y se le dice (una
     vez por precio); el «cada semana» sigue (la semana que el precio vuelva, sale).
   - Lo que ya no puede salir nunca lo termina (y se dice por qué): la persona ya no está en su gente, la lista de lo que no se manda cambió (hay que
     aceptarla otra vez), la foto de lo que se manda ya no está, la tarjeta ya no está guardada.
   - La clave del Mandao sale del «cada semana» y su fecha (md5): dos barridos a la vez son UN Mandao; next_on avanza en la MISMA transacción que lo crea.
   - Si el banco rechaza o pide verificar (la persona no está para hacerlo), ese Mandao se cancela sin cobrar nada y se avisa; el «cada semana» sigue. */
type Parte = { rol: "requester" | "counterpart" | "origin"; calle: string | null; apto: string | null; zip: string | null; notas: string | null; lat: number | null; lng: number | null };
type Plantilla = {
  id: string; uid: string; ciudad: string; src: string; dia: string; viva: string; desde: string; hasta: string; tarde: boolean; toca: boolean;
  tipo: TipoMandao; vuelta: boolean; que: string; categoria: PedidoMandao["categoria"]; tamano: PedidoMandao["tamano"]; marcas: string[]; valor: number;
  lista: string; vigente: string | null; foto: string | null; fotoViva: boolean; pm: string; cliente: string | null; propina: number; nota: string | null; ref: number;
  tarjeta: boolean; para: string | null; de: string | null; partes: Parte[]; cuenta: string; borrando: boolean;
};
async function plantilla(recId: string): Promise<Plantilla | null> {
  // Seguridad · S-02 (0466) · «cada semana» lo pide el barrido (proceso del servidor): pregunta por la tarjeta de la persona como el sistema.
  return (await qAcceso<Plantilla>({ sistema: "mandao-semana" },
    `select r.id::text, r.user_id::text as uid, r.city_id as ciudad, r.source_operation_id::text as src, r.next_on::text as dia, r.status as viva,
            ${ISO("x.desde")} as desde, ${ISO("x.hasta")} as hasta, x.desde < now() + interval '15 minutes' as tarde, x.desde <= now() + interval '24 hours' as toca,
            s.type as tipo, s.back as vuelta, s.what as que, s.category as categoria, s.size as tamano, s.marks as marcas, s.declared_cents as valor,
            s.prohibited_list_id::text as lista, (select pl.id::text from shipment_prohibited_lists pl order by pl.id desc limit 1) as vigente,
            s.photo_media_id::text as foto, exists (select 1 from media f where f.id = s.photo_media_id and f.status = 'visible' and f.purged_at is null) as "fotoViva",
            coalesce(r.pm, m.pm) as pm, case when r.pm is null then m.customer else r.customer end as cliente, m.tip_cents as propina, m.driver_note as nota,
            greatest(m.seen_cents, m.tip_cents + coalesce((select sum(c.amount_cents) from leg_charges c join delivery_legs l on l.id = c.leg_id
                      where l.operation_id = s.operation_id and c.kind = 'leg' and c.status in ('held', 'captured', 'partially_refunded', 'refunded')), 0))::int as ref,
            tarjeta_viva(r.user_id, coalesce(r.pm, m.pm)) as tarjeta,
            (select case when u.status = 'suspended' and u.status_until is not null and u.status_until <= now() then 'active' else u.status end from users u where u.id = r.user_id) as cuenta,
            exists (select 1 from users u where u.id = r.user_id and u.delete_at is not null) as borrando,
            mandao_contacto_de(r.user_id, s.operation_id, 'counterpart')::text as para,
            case when s.type = 'between' then mandao_contacto_de(r.user_id, s.operation_id, 'origin')::text end as de,
            coalesce((select jsonb_agg(jsonb_build_object('rol', p.role, 'calle', p.street, 'apto', p.apt, 'zip', p.zip, 'notas', p.instructions,
                      'lat', st_y(p.geo::geometry), 'lng', st_x(p.geo::geometry)) order by p.id) from shipment_parties p where p.operation_id = s.operation_id), '[]'::jsonb) as partes
       from mandao_recurrences r join cities ci on ci.id = r.city_id join shipments s on s.operation_id = r.source_operation_id
       join mandao_orders m on m.operation_id = s.operation_id
       cross join lateral (select ((r.next_on + r.window_start) at time zone ci.timezone) as desde,
                                  ((r.next_on + r.window_end + case when r.window_end <= r.window_start then interval '1 day' else interval '0 days' end) at time zone ci.timezone) as hasta) x
      where r.id = $1::bigint and r.next_on is not null`, [recId])).rows[0] ?? null;
}
/* La clave (uuid) del Mandao de una semana: la misma para el mismo «cada semana» y la misma fecha. */
function claveSemana(rec: string, dia: string): string {
  const h = createHash("md5").update(`mdo-semana:${rec}:${dia}`).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-${((parseInt(h[16]!, 16) & 3) | 8).toString(16)}${h.slice(17, 20)}-${h.slice(20, 32)}`;
}
async function semanaNoSale(uid: string, que: string, motivo: Bi, unaVez: string): Promise<void> {
  const { avisar } = await import("./avisos");
  await avisar(uid, "mandao_semana_no", { que, motivo }, { href: "/mandao", unaVez }).catch(() => undefined);
}
/* «El banco rechazó la tarjeta.» → «el banco rechazó la tarjeta» (va dentro de la frase del aviso). */
const minus = (x: string) => x.replace(/\.$/, "").replace(/^\p{Lu}(?!\p{Lu})/u, (c) => c.toLowerCase());
const lugarDe = (p: Parte | undefined): GENTE.PersonaServidor["lugar"] =>
  p && p.calle && p.zip && p.lat != null && p.lng != null ? { calle: p.calle, apto: p.apto, zip: p.zip, notas: p.notas, punto: { lat: p.lat, lng: p.lng } } : null;

export type Semana = "pedido" | "saltado" | "terminado" | "nada";
export async function pedirCadaSemana(recId: string): Promise<Semana> {
  if (!ID.test(String(recId))) return "nada";
  const t = await plantilla(String(recId));
  if (!t || t.viva !== "active" || !t.toca) return "nada";
  const terminar = async (por: string, motivo: Bi): Promise<Semana> => {
    const n = (await db().query(`update mandao_recurrences set status = 'ended', ended_reason = $2 where id = $1::bigint and status = 'active'`, [t.id, por])).rowCount;
    if (n) await semanaNoSale(t.uid, t.que, { es: `${motivo.es} Ese «cada semana» terminó; si lo quieres, pide el Mandao otra vez y marca «Repetir cada semana».`,
      en: `${motivo.en} That weekly Mandao ended; if you want it, order the Mandao again and check «Repeat every week».` }, `mdo-semana-fin:${t.id}`);
    return "terminado";
  };
  // Esta semana no sale: next_on pasa a la próxima fecha que todavía llega a tiempo (si el barrido se atrasó días, no se avisa una vez por semana perdida).
  const saltar = async (motivo: Bi, k: string): Promise<Semana> => {
    const n = (await db().query(`update mandao_recurrences set next_on = next_on + 7 * (1 + greatest(0, ((now() at time zone (select c.timezone from cities c where c.id = city_id))::date - next_on) / 7)) where id = $1::bigint and next_on = $2::date and status = 'active'`,
      [t.id, t.dia])).rowCount;
    if (n) await semanaNoSale(t.uid, t.que, motivo, `mdo-semana:${t.id}:${k}`);
    return "saltado";
  };
  // 9w-12c · La cuenta borrada, fusionada o expulsada no pide nada: el «cada semana» termina sin aviso. Suspendida: esa semana no sale (se le dice).
  if (["deleted", "deleted_pending", "merged", "banned"].includes(t.cuenta)) {
    await db().query(`update mandao_recurrences set status = 'ended', ended_reason = 'La cuenta ya no está activa' where id = $1::bigint and status = 'active'`, [t.id]);
    return "terminado";
  }
  // Revisión de 9w-12e · Con el borrado pedido (delete_at; el status sigue 'active' los 30 días) esa semana no sale ni se cobra, y sin aviso (la persona
  // pidió irse). Si cancela el borrado, la semana siguiente sale; si no, la purga termina su «cada semana» (mapa de datos).
  if (t.borrando) {
    await db().query(`update mandao_recurrences set next_on = next_on + 7 * (1 + greatest(0, ((now() at time zone (select c.timezone from cities c where c.id = city_id))::date - next_on) / 7)) where id = $1::bigint and next_on = $2::date and status = 'active'`,
      [t.id, t.dia]);
    return "saltado";
  }
  if (t.cuenta === "suspended") return saltar({ es: "tu cuenta está suspendida", en: "your account is suspended" }, `cuenta:${t.dia}`);
  if (t.tarde) return saltar({ es: "ya era muy tarde para prepararlo", en: "it was too late to set it up" }, `tarde:${t.dia}`);
  if (!t.para || (t.tipo === "between" && !t.de)) return terminar("La persona ya no está en su gente", { es: "Una de las personas ya no está en tu gente.", en: "One of the people is no longer in your contacts." });
  if (!t.vigente || t.vigente !== t.lista) return terminar("Cambió la lista de lo que no se manda", { es: "La lista de lo que no se manda cambió y hay que aceptarla otra vez.", en: "The list of items that can't be sent changed and has to be accepted again." });
  if (t.tipo === "send" && !t.fotoViva) return terminar("La foto de lo que se manda ya no está", { es: "La foto de lo que mandas ya no está.", en: "The photo of what you send is no longer there." });
  if (!t.tarjeta) return terminar("La tarjeta ya no está guardada", { es: "La tarjeta con la que lo pagaste ya no está guardada.", en: "The card you paid with is no longer saved." });
  const otra = await GENTE.personaDeContacto(t.uid, t.para);
  const origen = t.tipo === "between" ? await GENTE.personaDeContacto(t.uid, String(t.de)) : null;
  if (!otra || (t.tipo === "between" && !origen)) return terminar("La persona ya no está en su gente", { es: "Una de las personas ya no está en tu gente.", en: "One of the people is no longer in your contacts." });
  // Los lugares de la plantilla (lo que se acordó, incluida la dirección que puso la otra persona por el link); el teléfono, el de su contacto de hoy.
  const parte = (rol: Parte["rol"]) => lugarDe(t.partes.find((p) => p.rol === rol));
  const lCp = parte("counterpart"), lOg = parte("origin"), lYo = parte("requester");
  if (!lCp || (t.tipo === "between" ? !lOg : !lYo)) return terminar("Falta una dirección", { es: "Falta una de las direcciones.", en: "One of the addresses is missing." });
  const ida = t.tipo === "send" ? { recogida: lYo!.punto, entrega: lCp.punto } : t.tipo === "fetch" ? { recogida: lCp.punto, entrega: lYo!.punto } : { recogida: lOg!.punto, entrega: lCp.punto };
  const r: Resuelto = {
    ciudad: t.ciudad, tipo: t.tipo, vuelta: t.vuelta, laPone: false, otra: { ...otra, lugar: lCp }, origen: origen ? { ...origen, lugar: lOg } : null, miLugar: t.tipo === "between" ? null : lYo,
    tramos: [ida, ...(t.vuelta ? [{ recogida: ida.entrega, entrega: ida.recogida }] : [])],
  };
  const q = await cotizarResuelto(t.uid, r, t.propina);
  if (!q.ok) return saltar({ es: minus(q.msg.es), en: minus(q.msg.en) }, `cotizar:${t.dia}`);
  const total = q.cot.totalConPropinaCents;
  if (total > t.ref) return saltar({ es: `el precio de hoy (${usd(total)}) es más que lo que pagaste (${usd(t.ref)}). Si lo quieres a ese precio, pídelo desde Mandao`,
    en: `today's price (${usd(total)}) is more than what you paid (${usd(t.ref)}). If you want it at that price, order it from Mandao` }, `precio:${total}`);
  const a: NuevoEnvio = {
    ciudad: t.ciudad, tipo: t.tipo, vuelta: t.vuelta, que: t.que, categoria: t.categoria, tamano: t.tamano, marcas: t.marcas ?? [], valorCents: t.valor,
    cuando: "later", ventana: { desde: t.desde, hasta: t.hasta }, direccionLaPone: "requester", acepto: true, lista: t.lista, fotoId: t.tipo === "send" ? t.foto : null,
    otra: { nombre: otra.nombre, telefono: otra.telefono, lugar: lCp }, origen: origen ? { nombre: origen.nombre, telefono: origen.telefono, lugar: lOg } : null,
    miLugar: r.miLugar, clave: claveSemana(t.id, t.dia),
  };
  const c = await crearEnvio({ userId: t.uid }, a, {
    cotizaciones: q.cot.tramos.map((x) => x.cotizacion),
    despues: async (cx, x) => {
      await tomarTarjeta(cx, t.uid, t.pm);
      await cx.query(`insert into mandao_orders (operation_id, city_id, user_id, pm, customer, tip_cents, seen_cents, driver_note) values ($1::bigint, $2, $3::uuid, $4, $5, $6, $7, $8)`,
        [x.id, t.ciudad, t.uid, t.pm, t.cliente, t.propina, total, t.nota]);
      await cx.query(`update shipments set recurrence_id = $2::bigint where operation_id = $1::bigint`, [x.id, t.id]);
      // La semana avanza en la MISMA transacción: si otro barrido ya la avanzó, no nace nada.
      const n = (await cx.query(`update mandao_recurrences set next_on = next_on + 7 where id = $1::bigint and next_on = $2::date and status = 'active'`, [t.id, t.dia])).rowCount;
      if (!n) throw new Error("mandao: ese «cada semana» ya avanzó");
    },
  }).catch((e) => { if (e instanceof TarjetaFuera) return null; throw e; });
  if (!c) return "nada"; // POR-2 · la quitaron en este momento: la próxima vuelta lee la tarjeta que tenga y, si no tiene, lo termina con su aviso
  if (!c.ok) {
    if (/lista de lo que no se manda cambió/.test(c.msg.es)) return terminar("Cambió la lista de lo que no se manda", { es: "La lista de lo que no se manda cambió y hay que aceptarla otra vez.", en: "The list of items that can't be sent changed and has to be accepted again." });
    return saltar({ es: minus(c.msg.es), en: minus(c.msg.en) }, `crear:${t.dia}`);
  }
  return (await cobrarSemana(c.id, t.uid, t.que)) ? "pedido" : "saltado";
}
/* Retener lo del Mandao de una semana (fuera de sesión). Rechazo o «verificar» = ese Mandao se cancela sin cobrar y se avisa. Sin respuesta del banco: el
   cobro sigue pendiente y el barrido lo vuelve a intentar con la misma llave (reintentarCadaSemana). true = quedó retenido. */
async function cobrarSemana(op: string, uid: string, que: string): Promise<boolean> {
  const r = await cobrarYAbrir(op, { fuera: true });
  if (r.ok && !r.verificar) return true;
  if (r.ok) {
    const m = await pagoDe(op);
    if (m) await cancelarPorSistema(m.tramos, "El banco pidió verificar y la persona no estaba");
    await semanaNoSale(uid, que, { es: "tu banco pidió confirmar el cobro y no estabas para hacerlo", en: "your bank asked to confirm the charge and you weren't there to do it" }, `mdo-semana-cobro:${op}`);
    return false;
  }
  // La cuenta pidió borrarse mientras se preparaba: sin aviso (como en pedirCadaSemana).
  if (r.borrado) return false;
  // cobrarYAbrir ya canceló el Mandao y soltó lo retenido (falla).
  await semanaNoSale(uid, que, { es: minus(r.msg.es), en: minus(r.msg.en) }, `mdo-semana-cobro:${op}`);
  return false;
}
/* El Mandao de una semana que nació y no quedó retenido (el proceso se cortó, o el banco no contestó): otra vez, con la misma llave. */
export async function reintentarCadaSemana(opId: string): Promise<boolean> {
  if (!ID.test(String(opId))) return false;
  const s = (await db().query<{ uid: string; que: string }>(
    `select s.requested_by::text as uid, s.what as que from shipments s join operations o on o.id = s.operation_id
      where s.operation_id = $1::bigint and s.service = 'mandao' and s.recurrence_id is not null and o.status = 'confirmed'`, [opId])).rows[0];
  return s ? cobrarSemana(String(opId), s.uid, s.que) : false;
}

/* 9w-12c · La cancelación a medias (LAUNCH «Cancelación a medias»). Cancelar con un repartidor en camino cobra primero (cobrarAlRepartidor) y después
   cancela; si el banco no contestó en medio, o el proceso se cortó, el tramo queda congelado (0277: no avanza a «Recogí» con un cobro de cancelación
   vivo). El barrido (lib/mandao-barrido.ts) la termina, por cada cobro de cancelación quieto más de 2 minutos:
   - Cobrado y el Mandao sigue: se termina de cancelar (lo que faltó tras cobrar) y se avisa.
   - Pendiente o retenido, con el MISMO repartidor en camino (aceptó antes del cobro) y de menos de 15 minutos: se vuelve a intentar con la MISMA llave
     (no cobra dos veces). Cobrado: se cancela. Rechazo de verdad: el Mandao sigue y se le dice (puede volver a cancelar: otra llave). Sin respuesta:
     el barrido siguiente.
   - Si no (el repartidor soltó el tramo o es otro, ya no va en camino, o pasaron 15 minutos sin que el banco conteste): ya no toca cargo. Lo que
     Stripe pudo haber cobrado (captura sin respuesta) se termina de cobrar primero, al repartidor que iba; lo demás se cancela GRATIS (el sistema) y
     se suelta todo lo retenido; se avisa «sin cargo».
   Decisiones de la casa a confirmar (REVISION): los 15 minutos, y que con otro repartidor la cancelación pendiente termine gratis. */
export type FinCancelacion = "cobrada" | "sigue" | "gratis" | "espera" | "nada";
type CobroCancel = { id: string; st: string; fc: string | null; pi: string | null; idem: string; drvCobro: string | null; leg: string; legSt: Estado; q: string | null;
  drv: string | null; mismo: boolean; joven: boolean; op: string; opSt: string; numero: string; uid: string; pm: string; cliente: string | null; monto: number; pasado: boolean };
const leerCobroCancel = async (cobro: string) => (await db().query<CobroCancel>(
  `select c.id::text, c.status as st, c.failure_code as fc, c.pi, c.idem_key as idem, c.driver_user::text as "drvCobro", l.id::text as leg, l.status as "legSt",
          l.quote_id::text as q, d.user_id::text as drv, coalesce(l.accepted_at <= c.created_at, false) as mismo, c.created_at > now() - interval '15 minutes' as joven,
          o.id::text as op, o.status as "opSt", o.number as numero, s.requested_by::text as uid, m.pm, m.customer as cliente, c.amount_cents as monto,
          exists (select 1 from delivery_legs x where x.operation_id = s.operation_id and x.status in ('picked_up', 'at_dropoff', 'returning')) as pasado
     from leg_charges c join delivery_legs l on l.id = c.leg_id join shipments s on s.operation_id = l.operation_id join operations o on o.id = s.operation_id
     join mandao_orders m on m.operation_id = s.operation_id left join delivery_drivers d on d.id = l.driver_id
    where c.id = $1::bigint and c.kind = 'cancel' and s.service = 'mandao'`, [cobro])).rows[0];
/* Lo que falta de una cancelación: cada tramo sin terminar a «cancelado» (como quien lo pidió si el cargo ya se cobró —la base lo exige—, o el sistema si
   termina gratis) y lo retenido de cada tramo se suelta. */
async function cerrarCancelacion(op: string, quien: string | null): Promise<boolean> {
  const L = (await db().query<{ id: string; s: Estado }>(`select id::text, status as s from delivery_legs where operation_id = $1::bigint order by seq`, [op])).rows;
  for (const t of L) if (!TERMINADO(t.s)) {
    const r = await moverTramo(quien ? { userId: quien, papel: "requester" } : { userId: null, papel: "system" }, t.id, "cancelled",
      { nota: quien ? "Cancelado por quien lo pidió" : "Cancelación terminada sin cargo" });
    if (!r.ok) return false;
  }
  for (const t of L) await soltar(t.id).catch(() => null);
  return true;
}
export async function terminarCancelacion(cobro: string): Promise<FinCancelacion> {
  if (!ID.test(String(cobro))) return "nada";
  const c = await leerCobroCancel(String(cobro));
  if (!c) return "nada";
  const { avisar } = await import("./avisos");
  const ref = { href: `/mandao?n=${c.numero}` };
  const cobrada = async (): Promise<FinCancelacion> => {
    if (!(await cerrarCancelacion(c.op, c.uid))) return "espera";
    await avisar(c.uid, "mandao_cancelado", { numero: c.numero, cargo: { es: `Se cobró ${usd(c.monto)}, entero para el repartidor que iba en camino.`, en: `${usd(c.monto)} was charged, all for the driver who was on the way.` } },
      { ...ref, unaVez: `mdo-cancel-fin:${c.id}` }).catch(() => undefined);
    return "cobrada";
  };
  if (["captured", "partially_refunded", "refunded"].includes(c.st)) return c.opSt === "confirmed" && !TERMINADO(c.legSt) ? cobrada() : "nada";
  if (c.st !== "pending" && c.st !== "held") return "nada";
  const llave = c.idem.replace(/^tramo:/, "");
  const sigueVivo = async () => ["pending", "held"].includes((await db().query<{ s: string }>(`select status as s from leg_charges where id = $1::bigint`, [c.id])).rows[0]?.s ?? "");
  // El mismo repartidor sigue en camino: el cargo aplica; se termina de cobrar con la misma llave (mismo modo: sin guardar ni fuera de sesión, como al tocar).
  if (c.opSt === "confirmed" && ["accepted", "at_pickup"].includes(c.legSt) && c.mismo && c.drv && c.q && c.joven) {
    const r = await cobrarAlRepartidor({ tramo: c.leg, clase: "cancel", quien: c.uid, pm: c.pm, llave, cotizacion: c.q, repartidor: c.drv, cliente: c.cliente, operacion: c.op });
    if (r.ok) return cobrada();
    if (await sigueVivo()) return "espera";
    await avisar(c.uid, "mandao_cancelacion_no", { numero: c.numero }, { ...ref, unaVez: `mdo-cancel-no:${c.id}` }).catch(() => undefined);
    return "sigue";
  }
  // Ya no toca cargo. Una captura sin respuesta pudo haber salido en Stripe: se termina de cobrar primero (al repartidor que iba), nunca se suelta a ciegas.
  if (c.st === "held" && /^cobrar:/.test(c.fc ?? "") && c.drvCobro && c.q) {
    const r = await cobrarAlRepartidor({ tramo: c.leg, clase: "cancel", quien: c.uid, pm: c.pm, llave, cotizacion: c.q, repartidor: c.drvCobro, cliente: c.cliente, operacion: c.op });
    if (r.ok) return c.opSt === "confirmed" ? cobrada() : "nada";
    if (await sigueVivo() && /^cobrar:/.test((await db().query<{ fc: string | null }>(`select failure_code as fc from leg_charges where id = $1::bigint`, [c.id])).rows[0]?.fc ?? "")) return "espera";
  }
  // La retención que Stripe no contestó (sin pi): se le vuelve a preguntar con la misma llave, para saber qué soltar.
  if (c.st === "pending" && !c.pi && c.fc && c.q) {
    await retenerTramo({ tramo: c.leg, clase: "cancel", quien: c.uid, pm: c.pm, llave, cotizacion: c.q, cliente: c.cliente, operacion: c.op });
    const y = (await db().query<{ s: string; pi: string | null }>(`select status as s, pi from leg_charges where id = $1::bigint`, [c.id])).rows[0];
    if (y?.s === "pending" && !y.pi) return "espera";
  }
  // Con algo ya recogido (la base no lo deja con un cobro de cancelación vivo; por si acaso) no se cancela nada: lo ve una persona en Transacciones.
  if (c.pasado) return "nada";
  if (c.opSt === "confirmed") {
    if (!(await cerrarCancelacion(c.op, null))) return "espera";
    await avisar(c.uid, "mandao_cancelado", { numero: c.numero, cargo: { es: "No se te cobró nada.", en: "You were not charged." } }, { ...ref, unaVez: `mdo-cancel-fin:${c.id}` }).catch(() => undefined);
    return "gratis";
  }
  // El Mandao ya terminó (cancelado o sin repartidor): solo se suelta lo que quedó.
  if (TERMINADO(c.legSt) || c.legSt === "no_driver") await soltar(c.leg).catch(() => null);
  return "nada";
}
