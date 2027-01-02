import "server-only";
import { YA_ERA_DE_OTRO } from "./de-quien-sql";
import { hayAcceso, ponerAcceso } from "./acceso-db";
import { cerrarLlave, llaveCambiada } from "./llave-servidor"; // Seguridad · S-65
import { createHash, randomBytes } from "node:crypto";
import type { PoolClient } from "pg";
import type { Staff } from "./admin";
import { cifrar, huella } from "./cifrado";
import { normalizarTelefono } from "./cuenta";
import { db, tx } from "./db";
import { puntoFinal } from "./direcciones";
import { cotizar } from "./reparto-tarifas";
import type { Punto } from "./ruta-servidor";
import { esSuNegocio, esSuPersona } from "./su-persona";
import { ENTORNO } from "./entorno";
import { puedeCobrarNuevo, textoParte, textoParteFuera } from "./partes-vivas";

/* 9w-3 · Envíos y Mandao: la operación con tramos (decisiones AZ y BA; plan repartidor-envios-mandao.md §2.4, §3.6, §3.8 y §5; migración 0270).
   El servidor decide TODO lo que se ve y quién lo hace; la base impone las reglas (la máquina de estados, los prohibidos, el valor declarado, el link de
   un uso, las fotos privadas) aunque alguien se salte este archivo. Sin pantallas (9w-10 y 9w-11) y sin despacho (9w-4); el dinero de cada tramo es de
   9w-2 (cita delivery_legs.id).
   - Crear: un negocio (Envío) o una persona (Mandao). Interruptores reparto.envios y reparto.mandao por ciudad, apagados de fábrica. «Acepto» la lista de
     prohibidos VIGENTE y valor declarado dentro de su tope ($100, REVISION 0b). El teléfono de la otra persona se guarda cifrado; nunca sale.
   - Lo que ve cada quien (listas blancas, §5.2): quien pide y el negocio, lo suyo y lo que escribieron (la dirección que puso la otra persona, solo la
     calle); el repartidor, la calle y la distancia antes de aceptar y la dirección completa solo con el tramo suyo en curso; la otra persona (link), su
     código, el estado y el repartidor con nombre corto solo con el tramo en curso. Nadie recibe un teléfono (guardián telefonoNuncaSale): de la otra
     persona sale «••23».
   - El link: token de 128 bits, en la base solo su hash; vence; se ata al primer dispositivo; la acción vale una vez (guardianes linkSoloHash, linkVence,
     linkUnaAccion). */
type Bi = { es: string; en: string };
type Q = Pick<PoolClient, "query">;
const no = (es: string, en: string) => ({ ok: false as const, msg: { es, en } });
const ID = /^\d{1,18}$/, UUIDRE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/, NUM_ENVIO = /^(?:E|MD)-\d{1,12}$/, TOKEN = /^[A-Za-z0-9_-]{22}$/;
const sha = (t: string) => createHash("sha256").update(t).digest("hex");
const ISO = (x: string) => `to_char((${x}) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`;

export type Servicio = "envio" | "mandao";
export type TipoEnvio = "deliver" | "collect" | "round" | "send" | "fetch" | "between";
export type Estado = "scheduled" | "waiting_counterpart" | "searching" | "offered" | "accepted" | "at_pickup" | "picked_up" | "at_dropoff" | "delivered" | "returning" | "returned" | "no_driver" | "cancelled";
export type Lugar = { calle: string; apto?: string | null; zip: string; notas?: string | null; punto: Punto };
export type Persona = { nombre: string; telefono: string; lugar?: Lugar | null };
export type NuevoEnvio = {
  ciudad?: string; tipo: TipoEnvio; vuelta?: boolean; que: string; categoria: string; tamano: string; marcas?: string[]; valorCents?: number;
  cuando: "asap" | "later" | "counterpart"; ventana?: { desde: string; hasta: string } | null;
  paga?: "business" | "counterpart"; direccionLaPone: "requester" | "counterpart"; cobroCents?: number; cobroRotulo?: string | null;
  acepto: boolean; lista: string; fotoId?: string | null; otra: Persona; origen?: Persona | null; miLugar?: Lugar | null; clave: string;
};

const TIPOS: Record<Servicio, TipoEnvio[]> = { envio: ["deliver", "collect", "round"], mandao: ["send", "fetch", "between"] };
const CATEGORIAS = ["comida", "llaves", "documentos", "ropa", "regalo", "otro"], TAMANOS = ["envelope", "bag", "box", "large"], MARCAS = ["hanger", "fragile", "no_fold", "signature"];
/* 5 dic (9w-12h3) · El tope del valor declarado ya NO está fijo en el código: sale de la lista de prohibidos vigente (shipment_prohibited_lists.declared_max_cents),
   que el Super Admin cambia con motivo (lib/reparto-prohibidos.ts). Esto es solo el techo que el abogado pide (A-57: hasta $100, sin seguro de la mercancía):
   una versión nueva puede bajarlo, nunca subirlo (la base lo exige igual). */
export const VALOR_TECHO_CENTS = 10_000;
const limpio = (x: unknown, n: number) => String(x ?? "").replace(/[\u0000-\u001F\u007F]/g, "").replace(/\s+/g, " ").trim().slice(0, n);
const puntoOk = (p: unknown): p is Punto => { const q = p as Punto; return !!q && Number.isFinite(q.lat) && Number.isFinite(q.lng) && Math.abs(q.lat) <= 90 && Math.abs(q.lng) <= 180; };
function lugarOk(l: Lugar | null | undefined): string | null {
  if (!l) return null;
  if (limpio(l.calle, 200).length < 4 || limpio(l.calle, 200).length > 120) return "calle";
  if (!/^\d{5}$/.test(String(l.zip ?? ""))) return "zip";
  if (l.apto && limpio(l.apto, 40).length > 20) return "apto";
  if (l.notas && limpio(l.notas, 400).length > 160) return "notas";
  if (!puntoOk(l.punto)) return "punto";
  return null;
}

/* 9w-12h2 (M3) · Hasta cuántos días adelante empieza la hora de un Mandao, desde que se pidió: la retención de la tarjeta dura unos 7 días y el «Recogí»
   tiene que llegar antes. Es el mismo tope de quien pide (mandao-cliente.ts › PROGRAMA_DIAS) y el de la base (0289 › shipments_ventana_tope). */
export const VENTANA_MAX_DIAS = 6;
/* 9w-11s · El precio que la persona vio ya no vale (la tarifa cambió entre la cotización y el pago, o venció): mandao-cliente.ts lo reconoce y recotiza. */
export const PRECIO_CAMBIO: Bi = { es: "El precio cambió. Revisa el nuevo antes de pagar.", en: "The price changed. Check the new one before paying." };
/* Lo que la base dice, en palabras (ES/EN). Lo desconocido se relanza. */
function motivo(e: unknown): Bi | null {
  const t = String((e as { message?: string })?.message ?? "");
  const M: [RegExp, string, string][] = [
    [/^envio: apagado/, "Esto todavía no está disponible en tu ciudad.", "This isn't available in your city yet."],
    [/^envio: sin aceptar la lista de prohibidos/, "Acepta la lista de lo que no se manda (la más nueva) para seguir.", "Accept the list of items that can't be sent (the latest one) to continue."],
    [/^envio: valor declarado de más/, "El valor declarado pasa del tope vigente.", "The declared value is over the current limit."],
    [/^envio: falta la dirección del link/, "Pon tu dirección para confirmar.", "Add your address to confirm."],
    [/^envio: falta la hora del link/, "Escoge el día y la hora para confirmar.", "Choose the day and time to confirm."],
    [/^envio: la foto/, "La foto de lo que mandas no es válida. Tómala otra vez.", "The photo of what you're sending isn't valid. Take it again."],
    [/^envio: el origen y el destino son el mismo lugar/, "El origen y el destino son el mismo lugar.", "The pickup and the drop-off are the same place."],
    [/^envio: el origen es de/, "Para «De una persona a otra», la persona que lo entrega necesita su dirección guardada.", "For \"From one person to another\", the person handing it over needs a saved address."],
    [/^envio: la ventana ya pasó/, "Esa hora ya pasó. Escoge otra.", "That time already passed. Pick another one."],
    [/^envio: la ventana va hasta 6 días/, "Ese día ya queda muy lejos. Escoge uno más cercano.", "That day is too far out. Pick a closer one."],
    [/ventana/, "La ventana es de hasta 2 horas.", "The window is up to 2 hours."],
    [/^tramo: paso inválido/, "Ese paso ya no se puede dar.", "That step can't be taken anymore."],
    [/^tramo: ya terminó/, "Ese viaje ya terminó.", "That trip already ended."],
    [/^tramo: «Recogí» exige la foto/, "Toma la foto de lo que recoges.", "Take the photo of what you're picking up."],
    [/^tramo: «Entregado» exige el código/, "Escribe el código de quien recibe.", "Enter the recipient's code."],
    [/^tramo: «Entregado» exige la foto/, "Toma la foto en la puerta.", "Take the photo at the door."],
    [/^tramo: se espera 5 minutos/, "Espera 5 minutos antes de volver con lo que llevas.", "Wait 5 minutes before taking it back."],
    [/^tramo: «Devuelto» exige la foto/, "Toma la foto al devolverlo.", "Take the photo when you return it."],
    [/lleva su motivo/, "Escribe el motivo.", "Write the reason."],
    [/^tramo: con firma/, "Con firma se entrega en mano, con el código.", "With a signature it's handed over in person, with the code."],
    [/^tramo: espera la dirección o la hora/, "Falta que la otra persona ponga su dirección o su hora.", "The other person still needs to add their address or time."],
    [/^tramo: sin cotización/, "Falta el precio del viaje.", "The trip price is missing."],
    [/^tramo: la vuelta/, "La vuelta se abre cuando toca.", "The return opens when it's time."],
    [/^tramo: (?:un fijo solo lleva|un independiente lleva|ese repartidor no está activo|aceptar es de un repartidor)/, "Ese repartidor no puede llevar este viaje.", "That driver can't take this trip."],
    [/^tramo: el modo de entrega lo elige/, "La forma de entrega la elige quien pide el envío.", "The delivery method is chosen by whoever requested it."],
    [/^tramo: ese viaje no es tuyo/, "Ese viaje no existe.", "That trip doesn't exist."],
    [/^despacho: ya no puedes mover este viaje/, "Tu cuenta de repartidor ya no puede seguir con este viaje: soporte te llama para terminarlo.", "Your driver account can no longer continue this trip: support will call you to finish it."],
    [/^despacho: ese viaje ya se cobró/, "Ese viaje ya se cobró: lo resuelve soporte.", "That trip was already charged: support handles it."],
    [/^tramo: el repartidor solo se niega al recoger/, "Para dejar el viaje, suéltalo con el motivo.", "To leave the trip, release it with the reason."],
    [/^tramo: el modo de entrega ya no cambia/, "La forma de entrega ya no cambia.", "The delivery method can't change anymore."],
    [/delivery_legs_uno_en_curso/, "Ese repartidor ya lleva otro viaje.", "That driver is already on another trip."],
    [/^link: /, "Este link ya no sirve.", "This link no longer works."],
    // 9w-12h2 (M1, 0289 › shipment_links_cupo): el tope de links por SMS de una persona y a un mismo número.
    [/^mandao: tope de links \(persona\)/, "Ya mandaste muchos links hoy. Intenta mañana.", "You've sent a lot of links today. Try tomorrow."],
    [/^mandao: tope de links \(destino_dia\)/, "Esa persona ya recibió varios links hoy. Intenta mañana.", "That person already got several links today. Try tomorrow."],
    // 9w-12i3 (B2, 0292 › shipment_links_seguir_cupo): el tope de «Compartir» por envío al día.
    [/^envio: tope de links para seguir/, "Ya compartiste este envío muchas veces hoy. Intenta mañana.", "You already shared this delivery many times today. Try tomorrow."],
    [/^mandao: tope de links \(destino_semana\)/, "Esa persona ya recibió varios links esta semana. Intenta en unos días.", "That person already got several links this week. Try again in a few days."],
    // 9w-11s (0277): un precio que ya no vale (la tarifa cambió, venció o es de otro viaje) se vuelve a cotizar; cancelar con el repartidor en camino cobra.
    [/^tramo: (?:la tarifa cambió|la cotización venció|esa cotización no se puede atar|la cotización es de otro)/, PRECIO_CAMBIO.es, PRECIO_CAMBIO.en],
    [/^mandao: cancelar con el repartidor en camino/, "Un repartidor ya va en camino: cancelar tiene un cargo.", "A driver is already on the way: canceling has a fee."],
    [/^tramo: quien lo pidió lo está cancelando/, "Quien lo pidió lo está cancelando: no lo recojas.", "The requester is canceling it: don't pick it up."],
  ];
  for (const [re, es, en] of M) if (re.test(t)) return { es, en };
  return null;
}
async function atrapa<T>(f: () => Promise<T>, para: "cliente" | "negocio" = "cliente"): Promise<T | { ok: false; msg: Bi }> {
  try { return await f(); } catch (e) { const m = textoParteFuera(e, para) ?? motivo(e); if (m) return { ok: false as const, msg: m }; throw e; }
}

/* ── Crear ── */
/* Un Envío (un negocio: quien.negocio, ya validado por la ruta) o un Mandao (una persona). La misma «clave» dos veces = un solo envío (doble toque). */
/* 9w-11s · `o.cotizaciones`: las cotizaciones que la persona vio, una por tramo y en orden, se atan EN LA MISMA transacción (si una ya no vale —la tarifa
   cambió, venció, es de otro viaje—, no nace nada: PRECIO_CAMBIO). `o.despues`: lo que el que llama guarda junto, en la misma transacción (el pago del
   Mandao). Con la misma clave (ya existía) no se vuelve a atar ni a guardar. */
export async function crearEnvio(quien: { userId: string; negocio?: string | null }, a: NuevoEnvio,
  o: { cotizaciones?: string[] | null; despues?: ((c: Q, x: { id: string; tramos: string[] }) => Promise<void>) | null } = {}):
  Promise<{ ok: true; numero: string; id: string; tramos: string[]; ya?: true } | { ok: false; msg: Bi }> {
  const servicio: Servicio = quien.negocio ? "envio" : "mandao";
  if (!UUIDRE.test(String(quien.userId ?? ""))) return no("Entra a tu cuenta.", "Sign in to your account.");
  if (!TIPOS[servicio].includes(a?.tipo)) return no("Elige qué quieres hacer.", "Choose what you want to do.");
  const vuelta = servicio === "envio" ? a.tipo === "round" : !!a.vuelta;
  const que = limpio(a.que, 200);
  if (que.length < 2 || que.length > 80) return no("Escribe qué es (de 2 a 80 letras).", "Write what it is (2 to 80 characters).");
  if (!CATEGORIAS.includes(a.categoria)) return no("Elige la categoría.", "Choose the category.");
  if (!TAMANOS.includes(a.tamano)) return no("Elige el tamaño.", "Choose the size.");
  const marcas = [...new Set(a.marcas ?? [])];
  if (marcas.some((m) => !MARCAS.includes(m))) return no("Hay una marca que no existe.", "One of the marks doesn't exist.");
  const valor = a.valorCents ?? 0;
  if (!Number.isInteger(valor) || valor < 0) return no("El valor declarado no es válido.", "The declared value is not valid.");
  if (valor > VALOR_TECHO_CENTS) return no(`El valor declarado va hasta $${VALOR_TECHO_CENTS / 100}.`, `The declared value goes up to $${VALOR_TECHO_CENTS / 100}.`);
  if (a.acepto !== true || !ID.test(String(a.lista ?? ""))) return no("Acepta la lista de lo que no se manda para seguir.", "Accept the list of items that can't be sent to continue.");
  if (!["asap", "later", "counterpart"].includes(a.cuando)) return no("Elige cuándo.", "Choose when.");
  let desde: Date | null = null, hasta: Date | null = null;
  if (a.cuando === "later") {
    desde = new Date(String(a.ventana?.desde ?? "")); hasta = new Date(String(a.ventana?.hasta ?? ""));
    if (Number.isNaN(desde.getTime()) || Number.isNaN(hasta.getTime()) || hasta <= desde || hasta.getTime() - desde.getTime() > 2 * 3_600_000) return no("La ventana es de hasta 2 horas.", "The window is up to 2 hours.");
  }
  const paga = servicio === "mandao" ? "requester" : a.paga;
  if (servicio === "envio" && !["business", "counterpart"].includes(String(paga))) return no("Elige quién paga el envío.", "Choose who pays for the delivery.");
  if (!["requester", "counterpart"].includes(a.direccionLaPone)) return no("Elige quién pone la dirección.", "Choose who adds the address.");
  const cobro = servicio === "envio" ? a.cobroCents ?? 0 : 0, rotulo = cobro > 0 ? limpio(a.cobroRotulo, 80) : null;
  if (!Number.isInteger(cobro) || cobro < 0 || cobro > 100_000 || (cobro > 0 && (!rotulo || rotulo.length < 2 || rotulo.length > 40))) return no("El cobro del trabajo no es válido.", "The charge for the work isn't valid.");
  if (!UUIDRE.test(String(a.clave ?? ""))) return no("Vuelve a intentarlo.", "Try again.");
  // Las personas: nombre, teléfono de 10 dígitos y, si toca, su dirección.
  const per = (p: Persona | null | undefined, conLugar: boolean) => {
    const nombre = limpio(p?.nombre, 80).replace(/\d{3,}/g, "").trim(), tel = normalizarTelefono(String(p?.telefono ?? ""));
    if (nombre.length < 2 || nombre.length > 40) return null;
    if (!tel) return null;
    if (conLugar ? lugarOk(p?.lugar) !== null || !p?.lugar : !!p?.lugar && lugarOk(p.lugar) !== null) return null;
    return { nombre, tel, lugar: p?.lugar ?? null };
  };
  const laPone = a.direccionLaPone === "counterpart";
  const otra = per(a.otra, !laPone);
  if (!otra) return no("Revisa el nombre, el teléfono y la dirección de la otra persona.", "Check the other person's name, phone and address.");
  if (laPone && otra.lugar) return no("Si la dirección la pone la otra persona, no la escribas tú.", "If the other person adds the address, don't write it yourself.");
  const origen = a.tipo === "between" ? per(a.origen, true) : null;
  if (a.tipo === "between" && !origen) return no("La persona que lo entrega necesita su dirección guardada.", "The person handing it over needs a saved address.");
  const conMiLugar = a.tipo === "send" || a.tipo === "fetch";
  if (conMiLugar && lugarOk(a.miLugar) !== null) return no("Elige tu dirección.", "Choose your address.");
  if (a.tipo === "send" && !UUIDRE.test(String(a.fotoId ?? ""))) return no("Toma la foto de lo que mandas.", "Take the photo of what you're sending.");
  const r = await atrapa(() => tx(async (c) => {
    // La misma clave: el mismo envío (doble toque o red).
    await c.query(`select pg_advisory_xact_lock(hashtextextended('intento:' || $1::text || ':' || lower($2::text), 0))`, [quien.userId, a.clave]); // Seguridad · S-65
    const ya = (await c.query<{ id: string; number: string }>(`select id::text, number from operations where user_id = $1 and client_key = $2::uuid and kind in ('shipment', 'mandao')`, [quien.userId, a.clave])).rows[0];
    if (ya) return { ok: true as const, ya: true as const, numero: ya.number, id: ya.id, tramos: (await c.query<{ id: string }>(`select id::text from delivery_legs where operation_id = $1::bigint order by seq`, [ya.id])).rows.map((x) => x.id) };
    if (!(await hayAcceso(c))) await ponerAcceso(c, { usuario: quien.userId }); // Seguridad · S-65 · la llave tiene RLS
    { const cb = await llaveCambiada(c, quien.userId, a.clave, "mandao", "nuevo"); if (cb) return no(cb.es, cb.en); } // Seguridad · S-65
    let ciudad: string;
    if (servicio === "envio") {
      const b = (await c.query<{ city: string; geo: boolean }>(`select city_id as city, geo is not null as geo from businesses where id = $1`, [quien.negocio])).rows[0];
      if (!b) return no("Ese negocio no existe.", "That business doesn't exist.");
      if (!b.geo) return no("Tu negocio necesita su dirección en el mapa para mandar envíos.", "Your business needs its address on the map to send deliveries.");
      // Decisión DE · Un envío nuevo es del negocio (no se mira a quien lo pide por él); lo que ya va en camino sigue.
      const pn = await puedeCobrarNuevo({ negocio: quien.negocio }, c);
      if (!pn.ok) return { ok: false as const, msg: textoParte(pn.parte, "negocio") };
      ciudad = b.city;
    } else {
      ciudad = String(a.ciudad ?? "");
      if (!(await c.query(`select 1 from cities where id = $1`, [ciudad])).rowCount) return no("Elige tu ciudad.", "Choose your city.");
    }
    // 5 dic (revisión de 9w-12h3) · La vigente por el NÚMERO (l.id): «select id::text … order by id» ordenaba el texto y con las versiones 999 y 1000 la
    // «vigente» era la 999 (el trigger decía 1000): nadie podía pedir. Guardián ordenSinTexto (también en subconsultas).
    const enc = (await c.query<{ on: boolean; lista: string; max: number }>(
      `select flag_en_ciudad($1, $2) as on, (select l.id::text from shipment_prohibited_lists l order by l.id desc limit 1) as lista,
              (select l.declared_max_cents from shipment_prohibited_lists l order by l.id desc limit 1) as max`, [servicio === "envio" ? "reparto.envios" : "reparto.mandao", ciudad])).rows[0]!;
    if (!enc.on) return no("Esto todavía no está disponible en tu ciudad.", "This isn't available in your city yet.");
    if (enc.lista !== String(a.lista)) return no("La lista de lo que no se manda cambió. Léela y acéptala otra vez.", "The list of items that can't be sent changed. Read it and accept it again.");
    if (valor > enc.max) { const tope = (enc.max / 100).toFixed(enc.max % 100 ? 2 : 0); return no(`El valor declarado va hasta $${tope}.`, `The declared value goes up to $${tope}.`); }
    const numero = `${servicio === "envio" ? "E" : "MD"}-${(await c.query<{ n: string }>(`select nextval('shipment_seq')::text as n`)).rows[0]!.n}`;
    const op = (await c.query<{ id: string }>(
      `insert into operations (number, kind, city_id, business_id, user_id, status, scheduled_at, pay_mode, confirmed_at, client_key, is_test)
       values ($1, $2, $3, $4, $5, 'confirmed', $6::timestamptz, 'app', now(), $7::uuid, $8) returning id::text`,
      [numero, servicio === "envio" ? "shipment" : "mandao", ciudad, quien.negocio ?? null, quien.userId, desde?.toISOString() ?? null, a.clave, ENTORNO !== "produccion"])).rows[0]!;
    await c.query(
      `insert into shipments (operation_id, city_id, service, requested_by, business_id, type, back, what, category, size, marks, declared_cents, when_mode, window_start, window_end,
                              payer, address_by, charge_cents, charge_label, prohibited_list_id, prohibited_accepted_at, photo_media_id)
       values ($1::bigint, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::text[], $12, $13, $14::timestamptz, $15::timestamptz, $16, $17, $18, $19, $20::bigint, now(), $21::uuid)`,
      [op.id, ciudad, servicio, quien.userId, quien.negocio ?? null, a.tipo, vuelta, que, a.categoria, a.tamano, marcas, valor, a.cuando, desde?.toISOString() ?? null, hasta?.toISOString() ?? null,
        paga, a.direccionLaPone, cobro, rotulo, a.lista, a.tipo === "send" ? a.fotoId : null]);
    const parte = async (rol: "requester" | "counterpart" | "origin", p: { nombre: string; tel: string | null; lugar: Lugar | null }, quienPone: "requester" | "counterpart" | null) =>
      (await c.query<{ id: string }>(
        `insert into shipment_parties (operation_id, city_id, role, user_id, name, phone_enc, phone_hash, phone_last2, street, apt, zip, instructions, geo, address_by)
         values ($1::bigint, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12,
                 case when $13::float8 is null then null else st_setsrid(st_makepoint($13::float8, $14::float8), 4326)::geography end, $15) returning id::text`,
        [op.id, ciudad, rol, rol === "requester" ? quien.userId : null, p.nombre, p.tel ? cifrar(p.tel) : null, p.tel ? huella(p.tel) : null, p.tel ? p.tel.slice(-2) : null,
          p.lugar ? limpio(p.lugar.calle, 120) : null, p.lugar?.apto ? limpio(p.lugar.apto, 20) : null, p.lugar ? p.lugar.zip : null, p.lugar?.notas ? limpio(p.lugar.notas, 160) : null,
          p.lugar?.punto.lng ?? null, p.lugar?.punto.lat ?? null, p.lugar ? quienPone : null])).rows[0]!.id;
    const cp = await parte("counterpart", { nombre: otra.nombre, tel: otra.tel, lugar: otra.lugar }, otra.lugar ? "requester" : null);
    const og = origen ? await parte("origin", { nombre: origen.nombre, tel: origen.tel, lugar: origen.lugar }, "requester") : null;
    let rq: string | null = null;
    if (conMiLugar) {
      const yo = (await c.query<{ n: string }>(`select coalesce(nullif(trim(coalesce(first_name, '') || ' ' || left(coalesce(last_name, ''), 1)), ''), 'Vecino') as n from users where id = $1`, [quien.userId])).rows[0];
      rq = await parte("requester", { nombre: yo?.n ?? "Vecino", tel: null, lugar: a.miLugar! }, "requester");
    }
    // Los tramos de su tipo (la base lo comprueba al terminar: shipments_completo).
    const P = (id: string | null) => (id ? ["party", id] : ["business", null]);
    const ida: [string, string | null, string, string | null] =
      a.tipo === "deliver" ? [...P(null), ...P(cp)] as never : a.tipo === "collect" || a.tipo === "round" ? [...P(cp), ...P(null)] as never
        : a.tipo === "send" ? [...P(rq), ...P(cp)] as never : a.tipo === "fetch" ? [...P(cp), ...P(rq)] as never : [...P(og), ...P(cp)] as never;
    const espera = !otra.lugar || a.cuando === "counterpart";
    const tramo = async (seq: number, t: [string, string | null, string, string | null], estado: string) =>
      (await c.query<{ id: string }>(`insert into delivery_legs (operation_id, seq, city_id, pickup_kind, pickup_party_id, dropoff_kind, dropoff_party_id, status)
                                      values ($1::bigint, $2, $3, $4, $5::bigint, $6, $7::bigint, $8) returning id::text`, [op.id, seq, ciudad, t[0], t[1], t[2], t[3], estado])).rows[0]!.id;
    const tramos = [await tramo(1, ida, espera ? "waiting_counterpart" : "scheduled")];
    if (vuelta) tramos.push(await tramo(2, [ida[2], ida[3], ida[0], ida[1]], "scheduled"));
    if (o.cotizaciones) {
      if (o.cotizaciones.length !== tramos.length || o.cotizaciones.some((q) => !ID.test(String(q)))) throw new Error("tramo: esa cotización no se puede atar");
      for (const [i, t] of tramos.entries()) await c.query(`select (tramo_atar_cotizacion($1::bigint, $2::bigint)).id`, [t, o.cotizaciones[i]]);
    }
    if (o.despues) await o.despues(c, { id: op.id, tramos });
    await cerrarLlave(c, quien.userId, a.clave, "mandao", "nuevo", { numero }); // Seguridad · S-65
    return { ok: true as const, numero, id: op.id, tramos };
  }), quien.negocio ? "negocio" : "cliente");
  return r;
}

/* Cotiza los tramos que ya tienen sus dos puntos y todavía no tienen precio, y ata cada cotización a su tramo (tramo_atar_cotizacion: la única
   escritura de delivery_quotes de este bloque). La ruta la mide el servidor (cotizar → OSRM); un tramo que no se cotiza queda sin precio y lo dice. */
export async function cotizarTramos(opId: string, por: string | null = null): Promise<{ ok: true; tramos: { id: string; cotizacion: string; precioCents: number }[] } | { ok: false; msg: Bi }> {
  if (!ID.test(String(opId))) return no("Ese envío no existe.", "That delivery doesn't exist.");
  const ls = (await db().query<{ id: string; ciudad: string; servicio: Servicio; plat: number; plng: number; dlat: number; dlng: number }>(
    `select l.id::text, l.city_id as ciudad, s.service as servicio, st_y(l.pickup::geometry) as plat, st_x(l.pickup::geometry) as plng, st_y(l.dropoff::geometry) as dlat, st_x(l.dropoff::geometry) as dlng
       from delivery_legs l join shipments s on s.operation_id = l.operation_id
      where l.operation_id = $1::bigint and l.quote_id is null and l.pickup is not null and l.dropoff is not null and l.status in ('scheduled', 'waiting_counterpart') order by l.seq`, [opId])).rows;
  const out: { id: string; cotizacion: string; precioCents: number }[] = [];
  for (const l of ls) {
    const q = await cotizar({ ciudad: l.ciudad, tipo: l.servicio, recogida: { lat: l.plat, lng: l.plng }, entrega: { lat: l.dlat, lng: l.dlng }, por });
    if (!q.ok) return { ok: false as const, msg: q.msg };
    await db().query(`select tramo_atar_cotizacion($1::bigint, $2::bigint)`, [l.id, q.cot.id]);
    out.push({ id: l.id, cotizacion: q.cot.id, precioCents: q.cot.precioClienteCents });
  }
  return { ok: true as const, tramos: out };
}

/* ── Mover el tramo ── */
export type Papel = "requester" | "business" | "driver" | "admin" | "system";
/* Lo que cada papel puede pedir; la base decide si el paso existe y si tiene lo que exige. El repartidor llega al tramo con el despacho (9w-4: aceptar),
   no por aquí. El repartidor no cancela el envío: lo suelta («searching», con su motivo) o, al recoger, se niega (algo prohibido o abierto, plan §3.8):
   «cancelled» solo desde «at_pickup» (la base lo exige). */
const PUEDE: Record<Papel, Estado[]> = {
  requester: ["cancelled"],
  business: ["cancelled"],
  driver: ["at_pickup", "picked_up", "at_dropoff", "delivered", "returning", "returned", "searching", "cancelled"],
  admin: ["searching", "scheduled", "cancelled", "no_driver"],
  // 9w-4: «offered» y «accepted» ya no van por aquí: la oferta la crea despacho_ofrecer y el tramo se acepta SOLO desde ella (despacho_aceptar, la base
  // lo exige: delivery_legs_dueno). Ver lib/repartidor-ofertas.ts.
  system: ["searching", "no_driver", "scheduled", "cancelled"],
};
/* El modo de entrega (en mano con el código, o en la puerta con foto) lo eligen quien pide, el negocio o el equipo; nunca el repartidor ni el sistema. */
const ELIGE_MODO: Papel[] = ["requester", "business", "admin"];
type QuienTramo = { userId: string | null; papel: Papel; negocio?: string | null; staff?: Staff | null };
/* El tramo, si es de quien pregunta (de otra persona = no existe). */
const SUYO_P_ES = "En ese viaje está tu cuenta (lo pidió o lo lleva): lo decide otra persona del equipo.", SUYO_P_EN = "Your account is part of that trip (it requested it or delivers it): another team member decides it.";
const SUYO_N_ES = "Ese viaje es de un negocio tuyo: lo decide otra persona del equipo.", SUYO_N_EN = "That trip belongs to a business of yours: another team member decides it.";
async function tramoDeQuien(quien: QuienTramo, legId: string) {
  const l = (await db().query<{ op: string; ciudad: string; pide: string; negocio: string | null; repartidor: string | null; estado: Estado }>(
    `select l.operation_id::text as op, l.city_id as ciudad, s.requested_by::text as pide, s.business_id as negocio, d.user_id::text as repartidor, l.status as estado
       from delivery_legs l join shipments s on s.operation_id = l.operation_id left join delivery_drivers d on d.id = l.driver_id where l.id = $1::bigint`, [legId])).rows[0];
  const mio = !!l && (quien.papel === "system"
    || (quien.papel === "requester" && l.negocio === null && l.pide === quien.userId)
    || (quien.papel === "business" && !!quien.negocio && l.negocio === quien.negocio)
    || (quien.papel === "driver" && l.repartidor === quien.userId)
    || (quien.papel === "admin" && !!quien.staff?.puede("tx", "aprobar") && (!quien.staff.cities.length || quien.staff.cities.includes(l.ciudad))));
  return l && mio ? l : null;
}
export async function moverTramo(quien: QuienTramo, legId: string, a: Estado,
  o: { nota?: string | null; bolsa?: { revisados: number; total: number } | null; horaTelefono?: string | null; repartidor?: string | null; modo?: "hand" | "door" | null } = {}):
  Promise<{ ok: true; estado: Estado } | { ok: false; msg: Bi }> {
  if (!ID.test(String(legId))) return no("Ese viaje no existe.", "That trip doesn't exist.");
  if (!PUEDE[quien.papel]?.includes(a)) return no("Ese paso no es tuyo.", "That step isn't yours.");
  // El modo no se ignora en silencio: si lo pide quien no lo elige, se rechaza.
  if (o.modo != null && !ELIGE_MODO.includes(quien.papel)) return no("La forma de entrega la elige quien pide el envío.", "The delivery method is chosen by whoever requested it.");
  if (quien.papel !== "system" && !UUIDRE.test(String(quien.userId ?? ""))) return no("Entra a tu cuenta.", "Sign in to your account.");
  const l = await tramoDeQuien(quien, legId);
  if (!l) return no("Ese viaje no existe.", "That trip doesn't exist.");
  // 4 dic (revisión de 9w-4, A5) · El equipo no mueve un viaje de su persona (lo pidió o lo lleva) ni de un negocio suyo. equipoNoActuaSobreSuNegocio.
  if (quien.papel === "admin") {
    if (await esSuPersona(db(), String(quien.userId), l.pide, l.repartidor)) return no(SUYO_P_ES, SUYO_P_EN);
    if (await esSuNegocio(db(), String(quien.userId), l.negocio)) return no(SUYO_N_ES, SUYO_N_EN);
  }
  if (quien.papel === "driver" && a === "cancelled" && l.estado !== "at_pickup") return no("Para dejar el viaje, suéltalo con el motivo.", "To leave the trip, release it with the reason.");
  if (quien.papel === "admin" && limpio(o.nota, 400).length < 3) return no("Escribe el motivo.", "Write the reason.");
  const nota = o.nota ? limpio(o.nota, 200) : null;
  const bolsa = o.bolsa && Number.isInteger(o.bolsa.revisados) && Number.isInteger(o.bolsa.total) && o.bolsa.total >= 1 && o.bolsa.total <= 50 && o.bolsa.revisados >= 0 && o.bolsa.revisados <= o.bolsa.total
    ? { bolsa: { revisados: o.bolsa.revisados, total: o.bolsa.total } } : null;
  const hora = o.horaTelefono && !Number.isNaN(new Date(o.horaTelefono).getTime()) ? new Date(o.horaTelefono).toISOString() : null;
  return atrapa(async () => {
    // El punto del evento lo pone la base: el último que tiene del repartidor (nunca uno que mande el teléfono).
    const r = (await db().query<{ status: Estado }>(
      `select (tramo_mover($1::bigint, $2, $3::uuid, $4, $5::timestamptz, $6, $7::jsonb, $8::bigint, $9)).status`,
      [legId, a, quien.papel === "system" ? null : quien.userId, quien.papel, hora, nota, bolsa ? JSON.stringify(bolsa) : null, a === "accepted" ? o.repartidor ?? null : null, o.modo ?? null])).rows[0]!;
    return { ok: true as const, estado: r.status };
  });
}

/* Cambiar la forma de entrega (en mano o en la puerta) sin cambiar de paso: quien pide, el negocio o el equipo (con su motivo). La base no deja si ya
   no se puede (entregado o con «Firma»). */
export async function modoTramo(quien: QuienTramo, legId: string, modo: "hand" | "door", nota?: string | null): Promise<{ ok: true } | { ok: false; msg: Bi }> {
  if (!ID.test(String(legId))) return no("Ese viaje no existe.", "That trip doesn't exist.");
  if (!ELIGE_MODO.includes(quien.papel)) return no("La forma de entrega la elige quien pide el envío.", "The delivery method is chosen by whoever requested it.");
  if (modo !== "hand" && modo !== "door") return no("Elige en mano o en la puerta.", "Choose in hand or at the door.");
  if (!UUIDRE.test(String(quien.userId ?? ""))) return no("Entra a tu cuenta.", "Sign in to your account.");
  if (quien.papel === "admin" && limpio(nota, 400).length < 3) return no("Escribe el motivo.", "Write the reason.");
  const l = await tramoDeQuien(quien, legId);
  if (!l) return no("Ese viaje no existe.", "That trip doesn't exist.");
  if (quien.papel === "admin") {
    if (await esSuPersona(db(), String(quien.userId), l.pide, l.repartidor)) return no(SUYO_P_ES, SUYO_P_EN);
    if (await esSuNegocio(db(), String(quien.userId), l.negocio)) return no(SUYO_N_ES, SUYO_N_EN);
  }
  return atrapa(async () => {
    await db().query(`select (tramo_modo($1::bigint, $2, $3::uuid, $4, $5)).id`, [legId, modo, quien.userId, quien.papel, nota ? limpio(nota, 200) : null]);
    return { ok: true as const };
  });
}

/* El repartidor escribe el código que le dicen en la entrega. Nunca se le devuelve el código; al quinto equivocado se bloquea (soporte). */
export async function codigoTramo(userId: string, legId: string, codigo: string): Promise<{ ok: true } | { ok: false; msg: Bi; bloqueado?: true }> {
  if (!ID.test(String(legId)) || !UUIDRE.test(String(userId))) return no("Ese viaje no existe.", "That trip doesn't exist.");
  const k = String(codigo ?? "").replace(/\D/g, "");
  if (k.length !== 4) return no("El código es de 4 números.", "The code is 4 digits.");
  try {
    const r = (await db().query<{ r: string }>(`select tramo_codigo($1::bigint, $2::uuid, $3) as r`, [legId, userId, k])).rows[0]!.r;
    if (r === "ok") return { ok: true };
    if (r === "bloqueado") return { ok: false, bloqueado: true, msg: { es: "El código se bloqueó por intentos equivocados. Toca «Problema» para que nuestro equipo lo revise; si nadie puede recibirlo, llévalo de vuelta.", en: "The code locked after wrong tries. Tap \"Problem\" so our team can review it; if no one can receive it, take it back." } };
    return no("Ese código no es. Pídeselo otra vez.", "That code isn't right. Ask for it again.");
  } catch (e) {
    if (/^tramo: el código lo escribe/.test(String((e as Error)?.message))) return no("Ese viaje no existe.", "That trip doesn't exist.");
    throw e;
  }
}

/* Una prueba con foto (al recoger, en la puerta, al devolver): la foto ya subió PRIVADA (privado/e/, la sube el repartidor del tramo) y la base lo
   comprueba (guardián fotoDeEnvioPrivada). */
export async function pruebaTramo(userId: string, legId: string, tipo: "recogida" | "puerta" | "devuelto", mediaId: string): Promise<{ ok: true } | { ok: false; msg: Bi }> {
  if (!ID.test(String(legId)) || !UUIDRE.test(String(userId)) || !UUIDRE.test(String(mediaId)) || !["recogida", "puerta", "devuelto"].includes(tipo)) return no("Esa foto no es válida.", "That photo isn't valid.");
  try {
    const n = (await db().query(
      `insert into delivery_leg_proofs (leg_id, operation_id, city_id, kind, media_id, driver_id, actor_id)
       select l.id, l.operation_id, l.city_id, $2, $3::uuid, l.driver_id, $4::uuid from delivery_legs l join delivery_drivers d on d.id = l.driver_id
        where l.id = $1::bigint and d.user_id = $4::uuid on conflict (leg_id, kind) do nothing`, [legId, tipo, mediaId, userId])).rowCount;
    if (n) return { ok: true };
    // Ya hay prueba de ese paso (la primera es la que queda de evidencia): la MISMA foto otra vez es un reintento (ok); OTRA foto no la reemplaza y se dice
    // (9w-7b, A5: antes respondía ok y la pantalla la daba por «lista»).
    const ya = (await db().query<{ m: string }>(`select p.media_id::text as m from delivery_leg_proofs p join delivery_drivers d on d.id = p.driver_id where p.leg_id = $1::bigint and p.kind = $2 and d.user_id = $3::uuid`, [legId, tipo, userId])).rows[0];
    if (!ya) return no("Ese viaje no existe.", "That trip doesn't exist.");
    return ya.m === String(mediaId).toLowerCase() ? { ok: true } : no("Ya quedó la foto de este paso: esa es la que vale.", "The photo for this step is already in: that one counts.");
  } catch (e) {
    // 9w-4 (0271): la foto es de ESTE envío, tomada en este viaje y una sola vez (también si dos llegan a la vez: el índice único).
    const m = String((e as Error)?.message), c = (e as { code?: string; constraint?: string });
    if (/^prueba: (la foto es de este envío|la foto se toma en este viaje|esa foto ya prueba)/.test(m) || (c?.code === "23505" && c?.constraint === "delivery_leg_proofs_una_foto"))
      return no("Esa foto no sirve: tómala ahora, en este viaje.", "That photo won't work: take it now, on this trip.");
    if (/^prueba: /.test(m)) return no("Esa foto no va en este paso.", "That photo doesn't go in this step.");
    throw e;
  }
}

/* «Ya está listo» (Envío de ida y vuelta): abre la vuelta cuando la ida se entregó. La retención del tramo 2 (9w-2) y su búsqueda (9w-4) siguen de aquí. */
export async function envioListo(negocio: string, numero: string): Promise<{ ok: true } | { ok: false; msg: Bi }> {
  if (!NUM_ENVIO.test(String(numero))) return no("Ese envío no existe.", "That delivery doesn't exist.");
  const s = (await db().query<{ op: string; listo: boolean }>(`select s.operation_id::text as op, s.ready_at is not null as listo from shipments s join operations o on o.id = s.operation_id
     where o.number = $1 and s.business_id = $2 and s.type = 'round'`, [numero, negocio])).rows[0];
  if (!s) return no("Ese envío no existe.", "That delivery doesn't exist.");
  if (s.listo) return no("Ya lo marcaste como listo.", "You already marked it as ready.");
  try {
    const n = (await db().query(`update shipments set ready_at = now() where operation_id = $1::bigint and ready_at is null`, [s.op])).rowCount;
    return n ? { ok: true } : no("Ya lo marcaste como listo.", "You already marked it as ready.");
  } catch (e) {
    if (/«Ya está listo»/.test(String((e as Error)?.message))) return no("Primero se recoge: marca «Ya está listo» cuando el trabajo esté hecho.", "It has to be picked up first: mark \"Ready\" when the work is done.");
    throw e;
  }
}

/* ── El link de la otra persona ── */
/* Un link nuevo (quien pide o su negocio): 128 bits al azar; la base guarda SOLO su hash. El de la otra persona (o el del origen) reemplaza al anterior
   (que queda revocado); «Compartir» (follow) solo sigue el envío. Vence a los 7 días, o 24 horas después de terminar (lo pone la base). El token solo
   sale aquí, para mandarlo (mensaje o «Compartir»); nunca se vuelve a leer. */
export async function nuevoLink(quien: { userId: string; negocio?: string | null }, numero: string, papel: "counterpart" | "origin" | "follow"):
  Promise<{ ok: true; token: string; ruta: string } | { ok: false; msg: Bi }> {
  if (!NUM_ENVIO.test(String(numero)) || !["counterpart", "origin", "follow"].includes(papel)) return no("Ese envío no existe.", "That delivery doesn't exist.");
  const token = randomBytes(16).toString("base64url");
  // 9w-12h2 (M1) · El link de la otra persona de un Mandao tiene tope (0289 › shipment_links_cupo): lleno, no nace y se dice en palabras.
  return atrapa(() => tx(async (c) => {
    const s = (await c.query<{ op: string; parte: string | null; vivo: boolean }>(
      `select s.operation_id::text as op, (select p.id::text from shipment_parties p where p.operation_id = s.operation_id and p.role = $3) as parte, o.status = 'confirmed' as vivo
         from shipments s join operations o on o.id = s.operation_id
        where o.number = $1 and (case when $4::text is null then s.business_id is null and s.requested_by = $2::uuid else s.business_id = $4 end) for update of s`,
      [numero, quien.userId, papel, quien.negocio ?? null])).rows[0];
    if (!s) return no("Ese envío no existe.", "That delivery doesn't exist.");
    if (!s.vivo) return no("Ese envío ya terminó.", "That delivery already ended.");
    if (papel !== "follow" && !s.parte) return no("Ese envío no tiene esa persona.", "That delivery doesn't have that person.");
    // 9w-12i3 (B2 de la revisión de seguridad; LAUNCH «Links de "Compartir" sin tope») · «Compartir» tiene tope por envío en 24 horas (Configuración ›
    // envio_compartir_dia), contado con el envío bloqueado (el «for update» de arriba: dos toques a la vez no lo pasan); la base lo vuelve a exigir
    // (0292 › shipment_links_seguir_cupo). No se reusa el token: un link se ata al primer dispositivo que lo abre (el mismo link a dos personas solo le
    // abriría a una) y reusarlo obligaría a guardarlo (la base guarda solo su hash). Guardián compartirConTope.
    if (papel === "follow") {
      const f = (await c.query<{ n: number; tope: number }>(
        `select count(*)::int as n, cfg_int('envio_compartir_dia') as tope from shipment_links where operation_id = $1::bigint and role = 'follow' and created_at > now() - interval '24 hours'`, [s.op])).rows[0]!;
      if (f.n >= f.tope) return no(`Ya compartiste este envío ${f.tope} veces hoy. Intenta mañana.`, `You already shared this delivery ${f.tope} times today. Try tomorrow.`);
    }
    if (papel !== "follow") await c.query(`update shipment_links set revoked_at = now(), revoked_by = $3::uuid where operation_id = $1::bigint and role = $2 and revoked_at is null`, [s.op, papel, quien.userId]);
    await c.query(`insert into shipment_links (operation_id, city_id, role, party_id, token_hash, created_by, expires_at) select $1::bigint, s.city_id, $2, $3::bigint, $4, $5::uuid, now() + interval '7 days' from shipments s where s.operation_id = $1::bigint`,
      [s.op, papel, papel === "follow" ? null : s.parte, sha(token), quien.userId]);
    return { ok: true as const, token, ruta: `/envio/${token}` };
  }));
}

/* Revocar un link: quien pide o su negocio. 5 dic (revisión de 9w-12h3) · El equipo YA NO revoca por aquí: esta ruta no pedía motivo, no auditaba y no
   miraba «lo suyo»; el equipo revoca solo por revocarLinkEquipo (lib/reparto-links-admin.ts). Guardián prohibidosYLinksDelEquipo. */
export async function revocarLink(quien: { userId: string; negocio?: string | null }, numero: string, papel: "counterpart" | "origin" | "follow"): Promise<{ ok: true } | { ok: false; msg: Bi }> {
  if (!NUM_ENVIO.test(String(numero))) return no("Ese envío no existe.", "That delivery doesn't exist.");
  const n = (await db().query(
    `update shipment_links k set revoked_at = now(), revoked_by = $2::uuid from shipments s join operations o on o.id = s.operation_id
      where k.operation_id = s.operation_id and o.number = $1 and k.role = $3 and k.revoked_at is null
        and (case when $4::text is null then s.business_id is null and s.requested_by = $2::uuid else s.business_id = $4 end)`,
    [numero, quien.userId, papel, quien.negocio ?? null])).rowCount;
  return n ? { ok: true } : no("Ese link ya no está.", "That link is no longer there.");
}

/* Abrir el link: vivo y en el PRIMER dispositivo que lo abrió (dispositivo = la cookie que la ruta le pone; aquí solo su huella). Otro dispositivo, un
   link vencido o revocado: no abre (y no dice por qué: «Este link ya no abre»). */
/* 9w-12c · Mirar el link SIN atarlo (LAUNCH «El link del Mandao y las vistas previas»): la vista previa de WhatsApp o iMessage pide la página con un GET y,
   si ese GET atara el link (verLink → link_abrir), la persona lo encontraría «ya no abre». La página solo mira (esta consulta no escribe nada): «suyo» = ya
   atado a ESTE dispositivo (se enseña con verLink); «libre» = sin atar todavía (lo abre el navegador de la persona: envio/[token]/acciones.ts › lkAbrir);
   «no» = vencido, revocado o de otro dispositivo (el mismo «ya no abre»). Guardián linkVistaPreviaNoAta. */
export async function mirarLink(token: string, dispositivo: string | null): Promise<"suyo" | "libre" | "no"> {
  if (!TOKEN.test(String(token))) return "no";
  const dev = dispositivo && String(dispositivo).length >= 16 ? huella(`link:${dispositivo}`) : null;
  const k = (await db().query<{ suyo: boolean; libre: boolean }>(
    `select coalesce(device_hash = $2, false) as suyo, device_hash is null as libre from shipment_links where token_hash = $1 and revoked_at is null and expires_at > now()`,
    [sha(token), dev])).rows[0];
  return k?.suyo ? "suyo" : k?.libre ? "libre" : "no";
}
export async function verLink(token: string, dispositivo: string): Promise<{ ok: true; envio: VistaLink } | { ok: false; msg: Bi }> {
  if (!TOKEN.test(String(token)) || String(dispositivo ?? "").length < 16) return no("Este link ya no abre.", "This link no longer opens.");
  const k = (await db().query<{ id: string | null }>(`select (link_abrir($1, $2)).id::text as id`, [sha(token), huella(`link:${dispositivo}`)])).rows[0];
  if (!k?.id) return no("Este link ya no abre.", "This link no longer opens.");
  const v = await vistaLink(db(), k.id);
  return v ? { ok: true, envio: v } : no("Este link ya no abre.", "This link no longer opens.");
}

/* 9w-12l1 (C-7; plan §5.3-5.4) · La foto al recoger de un tramo, para el link de la otra persona o de quien entrega: el link vivo y atado a ESTE dispositivo
   (como verLink, sin atarlo aquí), de papel 'counterpart' u 'origin' (el de «Compartir» no la ve). Devuelve la llave privada (privado/e/…) para que la ruta
   la sirva (app/envio/[token]/foto); nunca la URL. Guardián linkFotoRecogida. */
export async function fotoRecogidaDelLink(token: string, dispositivo: string, seq: number): Promise<string | null> {
  if (!TOKEN.test(String(token)) || String(dispositivo ?? "").length < 16 || ![1, 2].includes(seq)) return null;
  const u = (await db().query<{ url: string }>(
    `select m.url from shipment_links k join delivery_legs l on l.operation_id = k.operation_id and l.seq = $3
       join delivery_leg_proofs f on f.leg_id = l.id and f.kind = 'recogida' join media m on m.id = f.media_id
      where k.token_hash = $1 and k.device_hash = $2 and k.role in ('counterpart', 'origin') and k.revoked_at is null and k.expires_at > now()
      order by f.id desc limit 1`, [sha(token), huella(`link:${dispositivo}`), seq])).rows[0]?.url;
  return u && /^privado\/e\/[0-9a-f-]{36}\.jpg$/.test(u) ? u : null;
}

/* La acción del link (una vez): la otra persona pone su dirección y, si se la dejaron, su hora. Después el link solo sigue el envío. */
/* La zona de la ciudad del envío de un link (para armar la hora que escoge la otra persona). */
export async function zonaDelLink(token: string): Promise<string | undefined> {
  return (await db().query<{ tz: string }>(`select c.timezone as tz from shipment_links k join shipments s on s.operation_id = k.operation_id join cities c on c.id = s.city_id where k.token_hash = $1`, [sha(token)])).rows[0]?.tz;
}
/* OA · La zona del viaje de un Mandao (la de su ciudad): «Programarlo» arma la ventana en esa hora. */
export async function zonaDelMandao(numero: string, userId: string): Promise<string | undefined> {
  return (await db().query<{ tz: string }>(`select c.timezone as tz from operations o join cities c on c.id = o.city_id where o.number = $1 and o.user_id = $2::uuid`, [numero, userId])).rows[0]?.tz;
}
export async function actuarLink(token: string, dispositivo: string, d: { lugar?: Lugar | null; ventana?: { desde: string; hasta: string } | null }): Promise<{ ok: true } | { ok: false; msg: Bi }> {
  if (!TOKEN.test(String(token)) || String(dispositivo ?? "").length < 16) return no("Este link ya no sirve.", "This link no longer works.");
  if (d.lugar && lugarOk(d.lugar) !== null) return no("Revisa tu dirección.", "Check your address.");
  let desde: Date | null = null, hasta: Date | null = null;
  if (d.ventana) {
    desde = new Date(String(d.ventana.desde)); hasta = new Date(String(d.ventana.hasta));
    if (Number.isNaN(desde.getTime()) || Number.isNaN(hasta.getTime()) || hasta <= desde || hasta.getTime() - desde.getTime() > 2 * 3_600_000) return no("La ventana es de hasta 2 horas.", "The window is up to 2 hours.");
  }
  const accion = d.lugar && d.ventana ? "address_time" : d.lugar ? "address" : d.ventana ? "time" : "confirm";
  // 9w-12h2 (M6) · Lo que falta se mira ANTES de cotizar nada: un «Confirmar» sin la hora (o sin la dirección) no cotiza, no mide la ruta y no deja
  // cotizaciones de prueba (antes, cada intento con dirección y sin hora cotizaba cada tramo y después se rechazaba). Lo mismo se vuelve a exigir dentro de
  // la transacción (linkAccionCompleta). Guardián cotizarConTope.
  const h = (await db().query<{ pone: string; cuando: string; ventana: boolean; geo: boolean; servicio: Servicio; creado: string; tope: number | null }>(
    `select s.address_by as pone, s.when_mode as cuando, s.window_start is not null as ventana, p.geo is not null as geo, s.service as servicio, ${ISO("s.created_at")} as creado,
            (select m.cap_cents from mandao_orders m where m.operation_id = s.operation_id) as tope
       from shipment_links k join shipments s on s.operation_id = k.operation_id join shipment_parties p on p.id = k.party_id
      where k.token_hash = $1 and k.device_hash = $2 and k.role = 'counterpart' and k.revoked_at is null and k.expires_at > now() and k.acted_at is null`,
    [sha(token), huella(`link:${dispositivo}`)])).rows[0];
  // Revisión de 9w-12h2 · Un link que no es de este dispositivo, ya usado, revocado o vencido (lo mismo que exige link_actuar) se rechaza AQUÍ: sin link
  // vivo no se ubica la dirección ni se cotiza nada (un token inventado no pone al servidor a trabajar).
  if (!h) return no("Este link ya no sirve.", "This link no longer works.");
  // 9w-12l1 (B-1) · El link sale SIEMPRE (también cuando la dirección y la hora ya las puso quien pidió: solo sigue y lleva el código). Sin nada que poner,
  // no hay acción: no se gasta, no se cotiza y no se mueve nada. Guardián mandaoLinkSiempre.
  if (!(h.pone === "counterpart" && !h.geo) && !(h.cuando === "counterpart" && !h.ventana)) return no("Aquí ya no hay nada que confirmar.", "There's nothing left to confirm here.");
  if (h.pone === "counterpart" && !h.geo && !d.lugar) return { ok: false, msg: motivo(new Error("envio: falta la dirección del link"))! };
  if (h.cuando === "counterpart" && !h.ventana && !(desde && hasta)) return { ok: false, msg: motivo(new Error("envio: falta la hora del link"))! };
  // 9w-12h2 (M3) · La hora que escoge la otra persona no pasa de VENTANA_MAX_DIAS desde que se pidió (la retención de la tarjeta dura unos 7 días: el
  // «Recogí» tiene que llegar antes de que venza). La base lo vuelve a exigir (0289 › shipments_ventana_tope). Guardián ventanaConTope.
  if (desde && h.servicio === "mandao" && desde.getTime() > new Date(h.creado).getTime() + VENTANA_MAX_DIAS * 86_400_000) return { ok: false, msg: motivo(new Error("envio: la ventana va hasta 6 días"))! };
  // 9w-12h2 (M2) · La dirección que pone la otra persona pasa por el MISMO ubicador que las demás (direcciones.ts › puntoFinal): el punto que se cotiza y se
  // guarda es el que ubicó el servidor para esa calle, o el pin si está cerca de ella; un pin lejos de la calle escrita (o una calle que no existe) no se
  // guarda. Antes se guardaba el punto que mandaba el navegador, sin mirar la calle. Guardián linkDireccionUbicada.
  if (d.lugar) {
    const u = await puntoFinal(db(), limpio(d.lugar.calle, 120), d.lugar.zip, d.lugar.punto);
    if (u.error || u.lat == null || u.lng == null) return no("No encontramos esa dirección. Revísala o mueve el pin a la puerta.", "We couldn't find that address. Check it or move the pin to the door.");
    // 9w-12l1 (C-2) · La dirección de un Mandao cae en la ciudad del pedido (su código postal es de esa ciudad; como al pedir: mandao-cliente.ts ›
    // fueraDeLaCiudad). Guardián mandaoDireccionesEnLaCiudad.
    if (h.servicio === "mandao" && !(await db().query<{ ok: boolean }>(
      `select coalesce((select $3 = any(c.zips) from shipment_links k join shipments s on s.operation_id = k.operation_id join cities c on c.id = s.city_id
                         where k.token_hash = $1 and k.device_hash = $2), false) as ok`, [sha(token), huella(`link:${dispositivo}`), String(d.lugar.zip ?? "")])).rows[0]?.ok)
      return no("Esa dirección queda fuera de la ciudad de este Mandao.", "That address is outside this Mandao's city.");
    d = { ...d, lugar: { ...d.lugar, punto: { lat: u.lat, lng: u.lng } } };
  }
  // 9w-11s · mandaoLejosNoSePide: la dirección que pone la otra persona tampoco pasa de la distancia máxima de la ciudad. Antes de guardarla, el servidor
  // cotiza cada tramo que la toca con su otro punto (la ruta la mide él): muy lejos = no se guarda y se dice. (Una cotización de prueba que no se ata la
  // purga el barrido.)
  if (d.lugar) {
    const L = (await db().query<{ ciudad: string; servicio: Servicio; soyRecogida: boolean; olat: number | null; olng: number | null }>(
      `select l.city_id as ciudad, s.service as servicio, l.pickup_party_id = k.party_id as "soyRecogida",
              st_y((case when l.pickup_party_id = k.party_id then l.dropoff else l.pickup end)::geometry) as olat,
              st_x((case when l.pickup_party_id = k.party_id then l.dropoff else l.pickup end)::geometry) as olng
         from shipment_links k join delivery_legs l on l.operation_id = k.operation_id and (l.pickup_party_id = k.party_id or l.dropoff_party_id = k.party_id)
         join shipments s on s.operation_id = k.operation_id
        where k.token_hash = $1 and k.device_hash = $2 and k.role = 'counterpart' and k.revoked_at is null and k.expires_at > now() and k.acted_at is null and l.quote_id is null
        order by l.seq`, [sha(token), huella(`link:${dispositivo}`)])).rows;
    let suma = 0;
    for (const l of L) {
      if (l.olat == null || l.olng == null) continue;
      const otro = { lat: l.olat, lng: l.olng };
      const q = await cotizar({ ciudad: l.ciudad, tipo: l.servicio, recogida: l.soyRecogida ? d.lugar.punto : otro, entrega: l.soyRecogida ? otro : d.lugar.punto });
      if (!q.ok) return { ok: false as const, msg: q.msg };
      suma += q.cot.precioClienteCents;
    }
    // 9w-12h2 (M4) · El Mandao «la dirección la pone la otra persona» se pagó con un tope a la vista («hasta $X», mandao_orders.cap_cents): una dirección
    // con la que el viaje cuesta más no se guarda (se le dice a quien la pone; quien pidió no paga más de lo que aceptó). Guardián laPoneConTope.
    if (h.tope != null && suma > h.tope) return no("Con esa dirección el viaje cuesta más de lo que se aceptó pagar. Pide que te manden el Mandao otra vez.",
      "With that address the trip costs more than what was agreed. Ask them to send you the Mandao again.");
  }
  const r = await atrapa(() => tx(async (c) => {
    const k = (await c.query<{ op: string; parte: string }>(`select (x).operation_id::text as op, (x).party_id::text as parte from (select link_actuar($1, $2, $3) as x) y`,
      [sha(token), huella(`link:${dispositivo}`), accion])).rows[0]!;
    const s = (await c.query<{ pone: string; cuando: string; ventana: boolean; geo: boolean }>(
      `select s.address_by as pone, s.when_mode as cuando, s.window_start is not null as ventana, p.geo is not null as geo
         from shipments s join shipment_parties p on p.id = $2::bigint where s.operation_id = $1::bigint`, [k.op, k.parte])).rows[0]!;
    // 9w-12c · La acción única no se gasta a medias (LAUNCH, revisión de 9w-3): el servidor sabe lo que falta (la dirección, la hora o las dos) y lo que
    // no lo completa se rechaza ANTES de escribir; el throw deshace link_actuar y la acción sigue sin gastar. Guardián linkAccionCompleta.
    if (s.pone === "counterpart" && !s.geo && !d.lugar) throw new Error("envio: falta la dirección del link");
    if (s.cuando === "counterpart" && !s.ventana && !(desde && hasta)) throw new Error("envio: falta la hora del link");
    if (d.lugar) {
      if (s.pone !== "counterpart" || s.geo) throw new Error("link: la dirección ya está");
      await c.query(`update shipment_parties set street = $2, apt = $3, zip = $4, instructions = $5, geo = st_setsrid(st_makepoint($6, $7), 4326)::geography, address_by = 'counterpart' where id = $1::bigint`,
        [k.parte, limpio(d.lugar.calle, 120), d.lugar.apto ? limpio(d.lugar.apto, 20) : null, d.lugar.zip, d.lugar.notas ? limpio(d.lugar.notas, 160) : null, d.lugar.punto.lng, d.lugar.punto.lat]);
    }
    if (desde && hasta) {
      if (s.cuando !== "counterpart" || s.ventana) throw new Error("link: la hora ya está");
      await c.query(`update shipments set window_start = $2::timestamptz, window_end = $3::timestamptz where operation_id = $1::bigint`, [k.op, desde.toISOString(), hasta.toISOString()]);
      await c.query(`update operations set scheduled_at = $2::timestamptz, updated_at = now() where id = $1::bigint`, [k.op, desde.toISOString()]);
    }
    // Con lo que faltaba ya puesto, el tramo 1 deja de esperar: queda programado (la búsqueda la abre el despacho, 9w-4, con el dinero retenido, 9w-2).
    const uno = (await c.query<{ id: string; listo: boolean }>(
      `select l.id::text, l.pickup is not null and l.dropoff is not null and (s.when_mode <> 'counterpart' or s.window_start is not null) as listo
         from delivery_legs l join shipments s on s.operation_id = l.operation_id where l.operation_id = $1::bigint and l.seq = 1 and l.status = 'waiting_counterpart'`, [k.op])).rows[0];
    if (uno?.listo) await c.query(`select tramo_mover($1::bigint, 'scheduled', null, 'counterpart')`, [uno.id]);
    return { ok: true as const, op: k.op };
  }));
  if (!r.ok) return r;
  // El precio de los tramos que ya tienen sus dos puntos (después de la transacción: la ruta la mide el servidor).
  await cotizarTramos(r.op).catch(() => null);
  // 9w-11s · Un Mandao cuya dirección puso la otra persona: ahora que tiene precio, se retiene con la tarjeta con la que se pagó y, si es «ahora», se busca
  // repartidor (mandao-cliente.ts › trasLaDireccion; nunca lanza: lo que no salga queda dicho a quien lo pidió).
  await (await import("./mandao-cliente")).trasLaDireccion(r.op).catch(() => null);
  return { ok: true };
}

/* ── Lo que ve cada quien (listas blancas) ── */
const CALLE = (x: string) => `calle_sin_numero(${x})`;   // la calle sin el número (la base quita todo pedazo con un dígito; si no queda calle, nada)
const CORTO = (x: string) => `(split_part(btrim(${x}), ' ', 1) || coalesce(' ' || left(nullif(split_part(btrim(${x}), ' ', 2), ''), 1) || '.', ''))`;   // «María G.»
const ACTIVO = `('accepted', 'at_pickup', 'picked_up', 'at_dropoff', 'returning')`;
const SUYO_EN_CURSO_O_TERMINADO = `('accepted', 'at_pickup', 'picked_up', 'at_dropoff', 'returning', 'delivered', 'returned')`;
export type LugarVisto = { quien: "negocio" | "tu" | "otra" | "origen"; nombre: string | null; calle: string | null; completa: { calle: string; apto: string | null; zip: string; notas: string | null } | null };
export type TramoVisto = {
  id: string; seq: number; estado: Estado; desde: string; recogida: LugarVisto; entrega: LugarVisto; codigo: string | null; precioCents: number | null; millas: number | null;
  repartidor: { nombre: string; vehiculo: string | null; calif?: number | null } | null; pasos: { estado: Estado; at: string }[];
  // COD (QA de Mandao) · El código de entrega bloqueado se DICE (nunca el código): 'bloqueado' (5 equivocados; el equipo puede abrirlo una vez) o 'agotado' (se
  // volvió a bloquear después de abrirlo: ya no se abre, el repartidor lo lleva de vuelta). Con el tramo en la entrega, de vuelta o devuelto. Guardián codigoBloqueadoSeDice.
  bloqueo?: Bloqueo | null;
  // COD · Quién canceló el tramo (el papel del paso a «cancelado»: nunca quién es): «{de} canceló» solo si de verdad fue quien pidió o el negocio.
  cancelo?: PapelPaso | null;
};
export type Bloqueo = "bloqueado" | "agotado";
export type PapelPaso = "requester" | "counterpart" | "driver" | "business" | "admin" | "system";
/* COD · El estado del código de entrega de un tramo, sin el código: null si no está bloqueado o ya se verificó. */
export const BLOQUEO_SQL = (leg: string) => `(select case when k.verified_at is null and k.locked_at is not null then case when exists (select 1 from delivery_leg_code_opens o where o.leg_id = k.leg_id) then 'agotado' else 'bloqueado' end end
    from delivery_leg_codes k where k.leg_id = ${leg})`;
export type EnvioVisto = {
  numero: string; servicio: Servicio; tipo: TipoEnvio; vuelta: boolean; que: string; categoria: string; tamano: string; marcas: string[]; valorCents: number;
  cuando: string; ventana: { desde: string; hasta: string } | null; paga: string; cobro: { cents: number; rotulo: string } | null; estado: string;
  otra: { nombre: string; tel: string; laPone: boolean } ; tramos: TramoVisto[]; tz: string;
};
export type VistaLink = Omit<EnvioVisto, "otra" | "valorCents"> & { de: string; soyQuienPaga: boolean; puedoActuar: boolean;
  // 9w-12l1 (C-7; plan §5.3 «la foto de la recogida») · Los tramos (seq) con foto al recoger: el link de la otra persona o de quien entrega la ve (por su
  // ruta, /envio/<token>/foto, atada al mismo dispositivo). El de «Compartir», nunca.
  fotos: number[];
  ventanaHasta: string | null;   // 9w-12h2 (M3) · de un Mandao: hasta cuándo puede empezar la hora que escoja (VENTANA_MAX_DIAS desde que se pidió)
  // 9w-12i3 · De quién es el link: la persona que recibe o entrega ('counterpart'), la que entrega en «De una persona a otra» ('origin'), o quien solo
  // sigue el envío («Compartir», 'follow': ve los pasos, el repartidor con su nombre corto y la ventana; nada más — vistaSeguir).
  papel: "counterpart" | "origin" | "follow" };

// Un lugar del tramo visto por alguien: «completa» solo si ese alguien la puede ver; la calle sin número siempre que haya dirección.
const LUGAR = (k: string, pid: string, completa: string) => `case when ${k} = 'business' then jsonb_build_object('quien', 'negocio', 'nombre', b.name, 'calle', ${CALLE("b.address")}, 'completa', null)
  else (select jsonb_build_object('quien', case p.role when 'requester' then 'tu' when 'origin' then 'origen' else 'otra' end, 'nombre', ${CORTO("p.name")}, 'calle', ${CALLE("p.street")},
               'completa', case when p.street is not null and (${completa}) then jsonb_build_object('calle', p.street, 'apto', p.apt, 'zip', p.zip, 'notas', p.instructions) end)
          from shipment_parties p where p.id = ${pid}) end`;
// 9w-12l1 (C-6; plan §5.2-5.3) · En el link (de la otra persona o de quien entrega) la dirección del OTRO no sale: ni la calle sin número. De la parte del
// link, su dirección; de las otras, solo quién es y su nombre corto («María G.», §5.2). El negocio (su nombre y su calle) es público. Guardián linkSinDireccionDelOtro.
const LUGAR_LINK = (k: string, pid: string) => `case when ${k} = 'business' then jsonb_build_object('quien', 'negocio', 'nombre', b.name, 'calle', ${CALLE("b.address")}, 'completa', null)
  else (select jsonb_build_object('quien', case p.role when 'requester' then 'tu' when 'origin' then 'origen' else 'otra' end, 'nombre', ${CORTO("p.name")},
               'calle', case when p.id = k.party_id then ${CALLE("p.street")} end,
               'completa', case when p.id = k.party_id and p.street is not null then jsonb_build_object('calle', p.street, 'apto', p.apt, 'zip', p.zip, 'notas', p.instructions) end)
          from shipment_parties p where p.id = ${pid}) end`;
/* 9w-10 · La calificación del repartidor a la vista de quien recibe (plan §5.2): el promedio de estrellas de sus Mandaos (una decimal), solo con MIN_CALIF_VISIBLE o
   más (la misma regla que miCalificacion, lib/repartidor-tramo.ts › MIN_CALIFICACIONES: la prueba alt9w10 y el guardián calificacionConMinimo las comparan) y solo del tramo en curso. Nunca la nota
   escrita ni quién la dio. Usa mandao_orders_calif (0350: rated_driver, con stars en el índice: solo índice). */
export const MIN_CALIF_VISIBLE = 5;
const CALIF_SQL = `(select case when count(*) >= ${MIN_CALIF_VISIBLE} then round(avg(m.stars)::numeric, 1)::float8 end from mandao_orders m where m.rated_driver = d.user_id and m.stars is not null)`;
// Los tramos de una operación (una sola consulta, sin N+1). verCompleta(p): SQL sobre la persona p; codigo: quién recibe en este punto de vista.
// Revisión de 9w-12h2 · El código es de la entrega (tramo_codigo: solo en at_dropoff): con «Nadie lo tomó» (no_driver) o de vuelta (returning) no hay a quién
// dárselo y no se enseña, ni en la app de quien pide ni en el link. Si el tramo vuelve a buscarse, vuelve a salir.
const TRAMOS_DE = (recogida: string, entrega: string, codigo: string, precio: string) => `coalesce((select jsonb_agg(jsonb_build_object(
    'id', l.id::text, 'seq', l.seq, 'estado', l.status, 'desde', ${ISO("l.status_at")},
    'recogida', ${recogida}, 'entrega', ${entrega},
    'codigo', case when not tramo_terminado(l.status) and l.status not in ('no_driver', 'returning') and (${codigo}) then (select k.code from delivery_leg_codes k where k.leg_id = l.id and k.locked_at is null) end,
    'precioCents', case when ${precio} then q.customer_price_cents end, 'millas', q.trip_miles,
    'repartidor', case when l.status in ${ACTIVO} then (select jsonb_build_object('nombre', ${CORTO("coalesce(dp.display_name, d.display_name)")},
        'vehiculo', nullif(concat_ws(' ', dp.vehicle_color, dp.vehicle_make, dp.vehicle_model), ''), 'calif', ${CALIF_SQL})
        from delivery_drivers d left join driver_profiles dp on dp.user_id = d.user_id where d.id = l.driver_id) end,
    'pasos', coalesce((select jsonb_agg(jsonb_build_object('estado', e.to_status, 'at', ${ISO("e.at")}) order by e.id) from delivery_leg_events e where e.leg_id = l.id), '[]'::jsonb),
    'bloqueo', case when l.status in ('at_dropoff', 'returning', 'returned') then ${BLOQUEO_SQL("l.id")} end,
    'cancelo', case when l.status = 'cancelled' then (select e.actor_role from delivery_leg_events e where e.leg_id = l.id and e.to_status = 'cancelled' order by e.id desc limit 1) end)
    order by l.seq)
  from delivery_legs l left join delivery_quotes q on q.id = l.quote_id where l.operation_id = s.operation_id), '[]'::jsonb)`;
const TRAMOS = (completa: string, codigo: string, precio: string) => TRAMOS_DE(LUGAR("l.pickup_kind", "l.pickup_party_id", completa), LUGAR("l.dropoff_kind", "l.dropoff_party_id", completa), codigo, precio);
// 9w-12l1 (C-6) · Los del link: sin la dirección del otro (LUGAR_LINK).
const TRAMOS_LINK = (codigo: string, precio: string) => TRAMOS_DE(LUGAR_LINK("l.pickup_kind", "l.pickup_party_id"), LUGAR_LINK("l.dropoff_kind", "l.dropoff_party_id"), codigo, precio);
const COMUN = `o.number as numero, s.service as servicio, s.type as tipo, s.back as vuelta, s.what as que, s.category as categoria, s.size as tamano, s.marks as marcas,
  s.when_mode as cuando, case when s.window_start is null then null else jsonb_build_object('desde', ${ISO("s.window_start")}, 'hasta', ${ISO("s.window_end")}) end as ventana,
  s.payer as paga, case when s.charge_cents > 0 then jsonb_build_object('cents', s.charge_cents, 'rotulo', s.charge_label) end as cobro, o.status as estado,
  (select c.timezone from cities c where c.id = s.city_id) as tz`;

/* Quien pidió un Mandao. Ve lo suyo y lo que escribió; de la otra persona, el nombre y «••23»; la dirección que ella puso, solo la calle. */
export async function envioDeQuienPide(userId: string, numero: string): Promise<EnvioVisto | null> {
  if (!UUIDRE.test(String(userId)) || !NUM_ENVIO.test(String(numero))) return null;
  return (await db().query<EnvioVisto>(
    `select ${COMUN}, s.declared_cents as "valorCents",
            (select jsonb_build_object('nombre', ${CORTO("p.name")}, 'tel', '••' || p.phone_last2, 'laPone', s.address_by = 'counterpart') from shipment_parties p where p.operation_id = s.operation_id and p.role = 'counterpart') as otra,
            ${TRAMOS("p.address_by = 'requester'", "l.dropoff_kind = 'party' and exists (select 1 from shipment_parties r where r.id = l.dropoff_party_id and r.role = 'requester')", "true")} as tramos
       from shipments s join operations o on o.id = s.operation_id left join businesses b on b.id = s.business_id
      where o.number = $1 and s.requested_by = $2::uuid and s.business_id is null`, [numero, userId])).rows[0] ?? null;
}

/* El negocio, de SUS envíos (la ruta ya validó que la persona es del negocio). Igual que quien pide; el código, el de lo que le llega al negocio. */
export async function envioDelNegocio(negocio: string, numero: string): Promise<EnvioVisto | null> {
  if (!NUM_ENVIO.test(String(numero))) return null;
  return (await db().query<EnvioVisto>(
    `select ${COMUN}, s.declared_cents as "valorCents",
            (select jsonb_build_object('nombre', ${CORTO("p.name")}, 'tel', '••' || p.phone_last2, 'laPone', s.address_by = 'counterpart') from shipment_parties p where p.operation_id = s.operation_id and p.role = 'counterpart') as otra,
            ${TRAMOS("p.address_by = 'requester'", "l.dropoff_kind = 'business'", "true")} as tramos
       from shipments s join operations o on o.id = s.operation_id join businesses b on b.id = s.business_id
      where o.number = $1 and s.business_id = $2 and not ${YA_ERA_DE_OTRO("o.id", "$2")}`, [numero, negocio])).rows[0] ?? null;
}

/* Mis envíos (quien pide) o los del negocio, por cursor (created_at, id), sin N+1. */
export async function listaEnvios(de: { userId: string } | { negocio: string }, antes: string | null = null, n = 20): Promise<{ filas: { numero: string; servicio: Servicio; tipo: TipoEnvio; que: string; estado: string; creado: string }[]; siguiente: string | null }> {
  const [t = "", id = ""] = String(antes ?? "").split("|");
  const cur = antes && !Number.isNaN(new Date(t).getTime()) && ID.test(id) ? [new Date(t).toISOString(), id] : [null, null];
  const lim = Math.min(Math.max(1, Math.trunc(n)), 50);
  type F = { numero: string; servicio: Servicio; tipo: TipoEnvio; que: string; estado: string; creado: string; k: string };
  const filas = "userId" in de
    ? (await db().query<F>(
      `select o.number as numero, s.service as servicio, s.type as tipo, s.what as que, o.status as estado, ${ISO("s.created_at")} as creado,
              to_char(s.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') || '|' || s.operation_id as k
         from shipments s join operations o on o.id = s.operation_id
        where s.requested_by = $1::uuid and s.business_id is null and ($2::timestamptz is null or (s.created_at, s.operation_id) < ($2::timestamptz, $3::bigint))
        order by s.created_at desc, s.operation_id desc limit $4`, [de.userId, cur[0], cur[1], lim + 1])).rows
    : (await db().query<F>(
      `select o.number as numero, s.service as servicio, s.type as tipo, s.what as que, o.status as estado, ${ISO("s.created_at")} as creado,
              to_char(s.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') || '|' || s.operation_id as k
         from shipments s join operations o on o.id = s.operation_id
        where s.business_id = $1 and ($2::timestamptz is null or (s.created_at, s.operation_id) < ($2::timestamptz, $3::bigint))
        order by s.created_at desc, s.operation_id desc limit $4`, [de.negocio, cur[0], cur[1], lim + 1])).rows;
  const mas = filas.length > lim;
  return { filas: filas.slice(0, lim).map(({ k: _k, ...f }) => f), siguiente: mas ? filas[lim - 1]!.k : null };
}

/* El repartidor, de un tramo SUYO: en curso, la dirección completa y el nombre corto; entregado o devuelto, otra vez solo la calle. Nunca un teléfono, nunca
   el código de quien recibe.
   5 dic (9w-12b; hallado en 9w-7b) · La función lo acota ella sola: solo el tramo que lleva o llevó ESA persona (su fila es l.driver_id) en curso, entregado
   o devuelto. Antes daba también un tramo buscando u ofrecido a cualquier repartidor que lo podría tomar (con el nombre corto de la recogida); desde la app
   no se llegaba (miViaje ya lo exigía), pero la función por sí sola no lo acotaba. Lo de antes de aceptar sale de misOfertasTramo (lista blanca, sin
   nombres). Guardián tramoSoloAQuienPuede; al revés: alrevesTramos. */
export type TramoRepartidor = { id: string; numero: string; servicio: Servicio; que: string; tamano: string; marcas: string[]; estado: Estado; millas: number | null; pagoCents: number | null;
  recogida: LugarVisto; entrega: LugarVisto; vuelta: { seq: number; de: number };
  nota: string | null };   // 9w-12c · «Detalle para el repartidor» del Mandao (mandao_orders.driver_note): solo con el tramo SUYO y en curso
export async function tramoDelRepartidor(userId: string, legId: string): Promise<TramoRepartidor | null> {
  if (!UUIDRE.test(String(userId)) || !ID.test(String(legId))) return null;
  const COMPLETA = `l.driver_id is not null and l.status in ${ACTIVO} and exists (select 1 from delivery_drivers dd where dd.id = l.driver_id and dd.user_id = $2::uuid)`;
  return (await db().query<TramoRepartidor>(
    `select l.id::text, o.number as numero, s.service as servicio, s.what as que, s.size as tamano, s.marks as marcas, l.status as estado, q.trip_miles::float8 as millas, q.driver_pay_cents as "pagoCents",
            ${LUGAR("l.pickup_kind", "l.pickup_party_id", COMPLETA)} as recogida, ${LUGAR("l.dropoff_kind", "l.dropoff_party_id", COMPLETA)} as entrega,
            jsonb_build_object('seq', l.seq, 'de', case when s.back then 2 else 1 end) as vuelta,
            case when ${COMPLETA} then (select m.driver_note from mandao_orders m where m.operation_id = s.operation_id) end as nota
       from delivery_legs l join shipments s on s.operation_id = l.operation_id join operations o on o.id = s.operation_id
       left join businesses b on b.id = s.business_id left join delivery_quotes q on q.id = l.quote_id
      where l.id = $1::bigint and l.status in ${SUYO_EN_CURSO_O_TERMINADO}
        and exists (select 1 from delivery_drivers dd where dd.id = l.driver_id and dd.user_id = $2::uuid)`, [legId, userId])).rows[0] ?? null;
}

/* 9w-12i3 (B7 de la revisión de seguridad; plan §5.3) · El link de «Compartir» (role 'follow') lo puede recibir cualquiera: LISTA BLANCA aparte, solo los
   pasos, el repartidor (nombre corto, sin el carro) con el tramo en curso y la ventana. Sin calles ni nombres de las partes, sin qué va ni su número, sin
   el cobro, sin precio, sin millas y sin código. Guardián compartirEnseniaPoco. */
const LUGAR_SEGUIR = (k: string, pid: string) => `case when ${k} = 'business' then jsonb_build_object('quien', 'negocio', 'nombre', null, 'calle', null, 'completa', null)
  else (select jsonb_build_object('quien', case p.role when 'requester' then 'tu' when 'origin' then 'origen' else 'otra' end, 'nombre', null, 'calle', null, 'completa', null)
          from shipment_parties p where p.id = ${pid}) end`;
const TRAMOS_SEGUIR = `coalesce((select jsonb_agg(jsonb_build_object(
    'id', l.id::text, 'seq', l.seq, 'estado', l.status, 'desde', ${ISO("l.status_at")},
    'recogida', ${LUGAR_SEGUIR("l.pickup_kind", "l.pickup_party_id")}, 'entrega', ${LUGAR_SEGUIR("l.dropoff_kind", "l.dropoff_party_id")},
    'codigo', null, 'precioCents', null, 'millas', null,
    'repartidor', case when l.status in ${ACTIVO} then (select jsonb_build_object('nombre', ${CORTO("coalesce(dp.display_name, d.display_name)")}, 'vehiculo', null)
        from delivery_drivers d left join driver_profiles dp on dp.user_id = d.user_id where d.id = l.driver_id) end,
    'pasos', coalesce((select jsonb_agg(jsonb_build_object('estado', e.to_status, 'at', ${ISO("e.at")}) order by e.id) from delivery_leg_events e where e.leg_id = l.id), '[]'::jsonb),
    'cancelo', case when l.status = 'cancelled' then (select e.actor_role from delivery_leg_events e where e.leg_id = l.id and e.to_status = 'cancelled' order by e.id desc limit 1) end)
    order by l.seq)
  from delivery_legs l where l.operation_id = s.operation_id), '[]'::jsonb)`;
async function vistaSeguir(c: Q, linkId: string): Promise<VistaLink | null> {
  return (await c.query<VistaLink>(
    `select '' as numero, s.service as servicio, s.type as tipo, s.back as vuelta, '' as que, '' as categoria, '' as tamano, '{}'::text[] as marcas,
            s.when_mode as cuando, case when s.window_start is null then null else jsonb_build_object('desde', ${ISO("s.window_start")}, 'hasta', ${ISO("s.window_end")}) end as ventana,
            '' as paga, null::jsonb as cobro, o.status as estado, (select c.timezone from cities c where c.id = s.city_id) as tz,
            coalesce(b.name, (select ${CORTO("coalesce(nullif(trim(coalesce(u.first_name, '') || ' ' || coalesce(u.last_name, '')), ''), 'Vecino')")} from users u where u.id = s.requested_by)) as de,
            false as "soyQuienPaga", false as "puedoActuar", null::text as "ventanaHasta", 'follow' as papel, '[]'::jsonb as fotos,
            ${TRAMOS_SEGUIR} as tramos
       from shipment_links k join shipments s on s.operation_id = k.operation_id join operations o on o.id = s.operation_id left join businesses b on b.id = s.business_id
      where k.id = $1::bigint and k.role = 'follow'`, [linkId])).rows[0] ?? null;
}

/* Lo que enseña el link (Envio-Link.dc.html): quién lo manda (nombre corto o el negocio), qué es, la ventana, los pasos, SU código si recibe, el repartidor
   solo con el tramo en curso, el precio solo si le toca pagar. Ni teléfonos ni la dirección del otro. El de «Compartir» enseña menos (vistaSeguir). */
async function vistaLink(c: Q, linkId: string): Promise<VistaLink | null> {
  const papel = (await c.query<{ r: string }>(`select role as r from shipment_links where id = $1::bigint`, [linkId])).rows[0]?.r;
  if (!papel) return null;
  if (papel === "follow") return vistaSeguir(c, linkId);
  // 9w-12l1 (B-1) · «puedoActuar» solo con algo que poner (su dirección o su hora): el link que sale siempre, sin nada que poner, solo sigue y lleva el código.
  return (await c.query<VistaLink>(
    `select ${COMUN}, k.role as papel,
            coalesce(b.name, (select ${CORTO("coalesce(nullif(trim(coalesce(u.first_name, '') || ' ' || coalesce(u.last_name, '')), ''), 'Vecino')")} from users u where u.id = s.requested_by)) as de,
            k.role = 'counterpart' and s.payer = 'counterpart' as "soyQuienPaga",
            k.role = 'counterpart' and k.acted_at is null and o.status = 'confirmed'
              and ((s.address_by = 'counterpart' and (select kp.geo is null from shipment_parties kp where kp.id = k.party_id)) or (s.when_mode = 'counterpart' and s.window_start is null)) as "puedoActuar",
            case when s.service = 'mandao' then ${ISO(`s.created_at + make_interval(days => ${VENTANA_MAX_DIAS})`)} end as "ventanaHasta",
            coalesce((select jsonb_agg(l.seq order by l.seq) from delivery_legs l where l.operation_id = s.operation_id
                        and exists (select 1 from delivery_leg_proofs f where f.leg_id = l.id and f.kind = 'recogida')), '[]'::jsonb) as fotos,
            ${TRAMOS_LINK("l.dropoff_party_id = k.party_id", "k.role = 'counterpart' and s.payer = 'counterpart'")} as tramos
       from shipment_links k join shipments s on s.operation_id = k.operation_id join operations o on o.id = s.operation_id left join businesses b on b.id = s.business_id
      where k.id = $1::bigint and k.role <> 'follow'`, [linkId])).rows[0] ?? null;
}

/* Super Admin › Envíos y Mandao: el envío con su línea de tiempo (quién y cuándo, con la nota). Sin teléfonos. Ciudad del equipo.
   9w-12i3 (B4 de la revisión de seguridad) · Sin la dirección completa de nadie («completa» = false): antes daba la de las dos partes a quien tenía
   tx:ver, sin renglón de auditoría. Hoy nadie la llama (la pantalla usa admin-reparto-9w.ts › envioDe, también sin direcciones); si un día el equipo
   necesita la dirección completa, se pide con motivo y queda en la auditoría. Guardián direccionCompletaConAuditoria. */
export async function envioAdmin(s: Staff, numero: string): Promise<(EnvioVisto & { eventos: { tramo: number; de: string | null; a: string; papel: string; at: string; nota: string | null }[] }) | null> {
  if (!s.puede("tx", "ver") || !NUM_ENVIO.test(String(numero))) return null;
  return (await db().query(
    `select ${COMUN}, s.declared_cents as "valorCents",
            (select jsonb_build_object('nombre', ${CORTO("p.name")}, 'tel', '••' || p.phone_last2, 'laPone', s.address_by = 'counterpart') from shipment_parties p where p.operation_id = s.operation_id and p.role = 'counterpart') as otra,
            ${TRAMOS("false", "false", "true")} as tramos,
            coalesce((select jsonb_agg(jsonb_build_object('tramo', l.seq, 'de', e.from_status, 'a', e.to_status, 'papel', e.actor_role, 'at', ${ISO("e.at")}, 'nota', e.note) order by e.id)
                        from delivery_leg_events e join delivery_legs l on l.id = e.leg_id where e.operation_id = s.operation_id), '[]'::jsonb) as eventos
       from shipments s join operations o on o.id = s.operation_id left join businesses b on b.id = s.business_id
      where o.number = $1 and (cardinality($2::text[]) = 0 or s.city_id = any ($2::text[]))`, [numero, s.cities])).rows[0] ?? null;
}

/* ── «Repetir cada semana» (Mandao programado) ── */
export async function repetirCadaSemana(userId: string, numero: string): Promise<{ ok: true; id: string } | { ok: false; msg: Bi }> {
  if (!UUIDRE.test(String(userId)) || !NUM_ENVIO.test(String(numero))) return no("Ese Mandao no existe.", "That Mandao doesn't exist.");
  try {
    const r = (await db().query<{ id: string }>(
      `insert into mandao_recurrences (city_id, user_id, source_operation_id, weekday, window_start, window_end, next_on)
       select s.city_id, s.requested_by, s.operation_id, extract(dow from s.window_start at time zone ci.timezone)::smallint,
              (s.window_start at time zone ci.timezone)::time, (s.window_end at time zone ci.timezone)::time, ((s.window_start at time zone ci.timezone)::date + 7)
         from shipments s join operations o on o.id = s.operation_id join cities ci on ci.id = s.city_id
        where o.number = $1 and s.requested_by = $2::uuid and s.service = 'mandao'
       on conflict (source_operation_id) do nothing returning id::text`, [numero, userId])).rows[0];
    if (r) return { ok: true, id: r.id };
    const ya = (await db().query<{ id: string }>(`select r.id::text from mandao_recurrences r join operations o on o.id = r.source_operation_id where o.number = $1 and r.user_id = $2::uuid`, [numero, userId])).rows[0];
    return ya ? { ok: true, id: ya.id } : no("Ese Mandao no existe.", "That Mandao doesn't exist.");
  } catch (e) {
    if (/^mandao: «cada semana»/.test(String((e as Error)?.message))) return no("Solo se repite un Mandao programado (con día y hora).", "Only a scheduled Mandao (with a day and time) can repeat.");
    throw e;
  }
}
/* Pausar, seguir o quitar (terminar) un «cada semana» propio. Nada se borra. */
export async function cambiarRepeticion(userId: string, id: string, a: "paused" | "active" | "ended"): Promise<{ ok: true } | { ok: false; msg: Bi }> {
  if (!UUIDRE.test(String(userId)) || !ID.test(String(id)) || !["paused", "active", "ended"].includes(a)) return no("Eso ya no está.", "That's no longer there.");
  const n = (await db().query(
    `update mandao_recurrences set status = $3, ended_reason = case when $3 = 'ended' then 'Quitado por quien lo pidió' end
      where id = $1::bigint and user_id = $2::uuid and status <> 'ended' and status <> $3`, [id, userId, a])).rowCount;
  return n ? { ok: true } : no("Eso ya no está.", "That's no longer there.");
}
