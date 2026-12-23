import "server-only";
import { createHash, randomBytes, randomInt } from "node:crypto";
import type { Staff } from "./admin";
import { huella } from "./cifrado";
import { usd } from "./dinero-comun";
import { db, tx } from "./db";
import { destinoDelPedido, destinosDelTramo, numeroParaPuentear, pedidosConDestino, tramosConDestino } from "./llamada-puente";
import * as V from "./voz-proveedor";

/* 9w-6 · Llamar con número oculto (decisión AZ; plan repartidor-envios-mandao.md §5.1; migración 0273). Entre el repartidor y la otra parte del tramo:
   quien recibe o entrega (la persona del Envío o del Mandao, desde su link), el negocio de un Envío y, en un Mandao, quien lo pidió. SOLO con el tramo
   activo (de «Aceptado» a «Entregado»), y lo decide la base en dos momentos: al tocar «Llamar» (llamada_intentar) y al entrar la llamada
   (llamada_tomar). Sin Telnyx (lib/voz-proveedor.ts) o con el interruptor «reparto.llamada_oculta» apagado, el botón no aparece y quedan los mensajes
   de la app: NUNCA se cae al número real.
   · Nadie ve el número del otro: a la persona solo le sale el número de To'Latino (numeroVoz); el del otro lo busca el servidor al puentear (lib/llamada-puente.ts) y
     va SOLO a la orden de Telnyx. De quien llama se guarda su huella (60 s de intento; se vacía al día). No se graba. El registro: duración y costo.
   · Límites: llamadas por persona en un viaje, «Llamar» seguidos (ráfaga) y el tope del mes (Costos; alerta voz_cost al 80 %). */
type Bi = { es: string; en: string };
const no = (es: string, en: string) => ({ ok: false as const, msg: { es, en } });
/* El número de un pedido que lleva el Repartidor («1051» o «M-6101») (como lib/reparto-comun.ts, sin importarlo). Los pedidos a domicilio: kind order o market_order con mode delivery, escrito en cada consulta. */
const NUM_PEDIDO = /^(?:\d{1,12}|M-\d{1,10})$/;
const ID = /^\d{1,18}$/, UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, TOKEN = /^[A-Za-z0-9_-]{22}$/;
export type Papel = "driver" | "requester" | "business" | "counterpart" | "origin" | "customer";
const PAPELES: Papel[] = ["driver", "requester", "business", "counterpart", "origin", "customer"];
const esPapel = (x: unknown): x is Papel => typeof x === "string" && (PAPELES as string[]).includes(x);

/* Lo que la base dice, en palabras (ES/EN). Lo desconocido se relanza. */
function enPalabras(e: unknown): Bi | null {
  const t = String((e as Error)?.message ?? e);
  const M: [RegExp, string, string][] = [
    [/^llamada: (apagada|tope del mes|sin proveedor)/, "Llamar no está disponible ahora. Escríbele por la app.", "Calling isn't available right now. Message them in the app."],
    [/^llamada: el viaje no está activo/, "Este viaje ya no está activo.", "This trip is no longer active."],
    [/^llamada: no es parte de este viaje/, "No puedes llamar en este viaje.", "You can't call on this trip."],
    [/^llamada: tope del viaje/, "Ya hiciste las llamadas de este viaje. Escríbele por la app.", "You already made this trip's calls. Message them in the app."],
    [/^llamada: espera/, "Tocaste «Llamar» muchas veces. Espera unos minutos o escríbele por la app.", "You tapped «Call» many times. Wait a few minutes or message them in the app."],
    [/^llamada: sin el teléfono/, "Tu cuenta no tiene un teléfono verificado.", "Your account doesn't have a verified phone."],
    [/^llamada: el link ya no sirve/, "Este link ya no sirve.", "This link no longer works."],
  ];
  for (const [re, es, en] of M) if (re.test(t)) return { es, en };
  return null;
}


/* Seguridad · S-11 (el botón) · «Llamar» solo se ofrece si el servidor va a dejar llamar: además de lo que mira la base (interruptor, entrega activa, tope del
   mes, par válido), quien llama tiene su teléfono verificado de EE. UU. y el destino de la otra parte es uno de EE. UU. validado (lib/llamada-puente.ts, la
   misma lista que la orden de puentear). Sin eso, no hay botón y la app ofrece el chat. Una consulta por pantalla, nunca una por fila. */
const telCliente = (t: string | null | undefined): boolean => /^\+1\d{10}$/.test(String(t ?? ""));
async function telQueLlama(userId: string): Promise<boolean> {
  return telCliente((await db().query<{ t: string | null }>(`select phone as t from users where id = $1::uuid and phone_verified_at is not null`, [userId])).rows[0]?.t);
}
/* ── ¿Hay botón? ── */
/* A quién puede llamar esta persona en este tramo (para dibujar «Llamar»). Vacío = sin botón: sin proveedor, con el interruptor apagado, con el tramo no
   activo, con el tope del mes, o si no es parte del tramo. Lo mismo que vuelve a mirar llamada_intentar. */
export type Quien = { userId: string; negocio?: string | null };
export async function llamadaDisponible(quien: Quien, legId: string): Promise<Papel[]> {
  if (!V.proveedorVoz() || !UUID.test(String(quien.userId)) || !ID.test(String(legId))) return [];
  const de = await papelDe(quien, legId);
  if (!de) return [];
  const roles = await disponibles(legId, de);
  if (!roles.length || !(await telQueLlama(quien.userId))) return [];
  const bien = await destinosDelTramo(legId, roles);
  return roles.filter((a) => bien.includes(a));
}
async function disponibles(legId: string, de: Papel): Promise<Papel[]> {
  const r = (await db().query<{ a: Papel[] | null }>(
    `select array_agg(x.a order by x.n) as a from delivery_legs l
       cross join lateral unnest(array['driver', 'requester', 'business', 'counterpart', 'origin']) with ordinality as x(a, n)
      where l.id = $1::bigint and llamada_tramo_activo(l.status) and flag_en_ciudad('reparto.llamada_oculta', l.city_id) and llamada_bajo_tope()
        and llamada_par_valido(l.id, $2, x.a)`, [legId, de])).rows[0];
  return (r?.a ?? []).filter(esPapel);
}
/* El papel de una persona (con su cuenta) en el tramo: su repartidor, quien pidió el Mandao, o alguien activo del negocio del Envío (si la pantalla del
   panel pasa su negocio). La base lo vuelve a comprobar al intentar.
   9w-12i3 (B3 de la revisión de seguridad) · Del negocio llama solo quien tiene en SU panel «Hoy» (ord) o «Entrega» (dlv) de ese negocio, o
   es su dueño: la misma regla que accesoPanel(negocio, "ord" | "dlv") (que /api/llamada ya pidió con la sesión). Antes bastaba ser miembro activo. La base
   lo exige igual (0292 › llamada_quien_es). Guardián llamadaNegocioConPanel. */
async function papelDe(quien: Quien, legId: string): Promise<Papel | null> {
  const r = (await db().query<{ rep: boolean; pide: boolean; neg: boolean }>(
    `select exists (select 1 from delivery_drivers d where d.id = l.driver_id and d.user_id = $2::uuid) as rep,
            s.service = 'mandao' and s.requested_by = $2::uuid as pide,
            s.service = 'envio' and $3::text is not null and s.business_id = $3::text
              and exists (select 1 from business_members m where m.business_id = s.business_id and m.user_id = $2::uuid and m.status = 'active' and m.panel_off_at is null
                             and (m.kind = 'owner' or m.panel_access && array['all', 'ord', 'dlv']::text[])) as neg
       from delivery_legs l join shipments s on s.operation_id = l.operation_id where l.id = $1::bigint`, [legId, quien.userId, quien.negocio ?? null])).rows[0];
  return !r ? null : r.rep ? "driver" : r.pide ? "requester" : r.neg ? "business" : null;
}

/* ── «Llamar» ── */
/* La persona con su cuenta (el repartidor en su app, quien pidió el Mandao, el negocio en su panel). Devuelve SOLO el número de To'Latino que su teléfono
   va a marcar y hasta cuándo vale. Su propio teléfono (el verificado de su cuenta) es el que la base reconoce cuando entra la llamada. */
export type Intento = { ok: true; numero: string; vence: string; pin: string } | { ok: false; msg: Bi };
/* 9w-12o1 (revisión de seguridad 9w-12, B8) · El PIN del intento: 2 números al azar (crypto) que se le muestran a quien llama junto a «Llamar». Si el
   número con el que marca no viene verificado por la red (STIR/SHAKEN distinto de «A»), To'Latino se lo pide antes de puentear (llamada_tomar_pin › «pin»,
   llamada_pin). La base guarda solo su huella con sal (HMAC con la llave de los datos): el PIN en claro no se guarda ni va a un registro. */
const huellaPin = (sal: string, pin: string) => huella(`llamada-pin:${sal}:${pin}`);
function nuevoPin(): { pin: string; sal: string; h: string } {
  const pin = String(randomInt(0, 100)).padStart(2, "0"), sal = randomBytes(16).toString("hex");
  return { pin, sal, h: huellaPin(sal, pin) };
}
export async function pedirLlamada(quien: Quien, legId: string, a: string): Promise<Intento> {
  const prov = V.proveedorVoz(), numero = V.numeroVoz();
  if (!prov || !numero) return no("Llamar no está disponible ahora. Escríbele por la app.", "Calling isn't available right now. Message them in the app.");
  if (!UUID.test(String(quien.userId)) || !ID.test(String(legId)) || !esPapel(a)) return no("No puedes llamar en este viaje.", "You can't call on this trip.");
  const de = await papelDe(quien, legId);
  if (!de) return no("No puedes llamar en este viaje.", "You can't call on this trip.");
  const tel = (await db().query<{ t: string | null }>(`select phone as t from users where id = $1::uuid and phone_verified_at is not null`, [quien.userId])).rows[0]?.t ?? null;
  if (!tel || !/^\+1\d{10}$/.test(tel)) return no("Tu cuenta no tiene un teléfono verificado.", "Your account doesn't have a verified phone.");
  if (!(await destinosDelTramo(legId, [a])).length) return no("Llamar no está disponible ahora. Escríbele por la app.", "Calling isn't available right now. Message them in the app."); // S-11 · el mismo destino que valida el botón
  const h = huella(tel), P = nuevoPin();
  return intentar(() => db().query<{ id: string }>(`select llamada_intentar_pin($1::bigint, $2, $3, $4::uuid, $5, $6, $7, $8)::text as id`, [legId, de, a, quien.userId, h, prov, P.sal, P.h]), numero, P.pin);
}
/* 9w-12p1 · «Llamar» en un pedido de comida o del mercado a domicilio (no usan tramos: 0271). Entre el repartidor del pedido y el cliente que lo pidió, con LAS
   MISMAS reglas que un tramo (migración 0306): solo con la entrega activa («confirmed», hasta «Entregado»), el mismo interruptor, los mismos topes, el PIN de
   2 dígitos y nadie ve el número del otro. La base lo decide (llamada_pedido_*); aquí solo se dice quién es la persona en ESE pedido (su repartidor o su cliente).
   Cada quien llama desde SU teléfono verificado; el del otro lo busca el servidor al puentear (llamada_destino) y va solo a la orden de Telnyx. */
async function papelEnPedido(userId: string, numero: string): Promise<{ id: string; de: Papel; a: Papel } | null> {
  if (!UUID.test(String(userId)) || !NUM_PEDIDO.test(String(numero))) return null;
  const r = (await db().query<{ id: string; rep: boolean; cli: boolean }>(
    `select o.id::text, exists (select 1 from delivery_drivers d where d.id = o.driver_id and d.user_id = $2::uuid) as rep, o.user_id = $2::uuid as cli
       from operations o where o.number = $1 and o.kind in ('order', 'market_order') and coalesce(o.mode, 'pickup') = 'delivery'`, [numero, userId])).rows[0];
  return !r ? null : r.rep ? { id: r.id, de: "driver", a: "customer" } : r.cli ? { id: r.id, de: "customer", a: "driver" } : null;
}
/* ¿Hay «Llamar» en este pedido para esta persona? Vacío = sin botón (sin proveedor, interruptor apagado, entrega no activa, tope del mes, o no es parte). */
export async function llamadaDisponiblePedido(userId: string, numero: string): Promise<Papel[]> {
  if (!V.proveedorVoz() || !V.numeroVoz()) return [];
  const p = await papelEnPedido(userId, numero);
  if (!p) return [];
  const ok = (await db().query<{ ok: boolean }>(`select llamada_pedido_disponible($1::bigint, $2) as ok`, [p.id, p.de])).rows[0]?.ok;
  return ok && (await telQueLlama(userId)) && (await destinoDelPedido(p.id, p.a)) ? [p.a] : [];
}
/* De estos pedidos activos de la persona como repartidor, en cuáles hay «Llamar» (una consulta; lo mismo que vuelve a mirar llamada_pedido_intentar_pin). */
export async function pedidosParaLlamar(userId: string, numeros: string[]): Promise<string[]> {
  if (!V.proveedorVoz() || !V.numeroVoz() || !UUID.test(String(userId))) return [];
  const ns = numeros.filter((n) => NUM_PEDIDO.test(String(n))).slice(0, 50);
  if (!ns.length) return [];
  const activos = (await db().query<{ n: string }>(
    `select o.number as n from operations o join delivery_drivers d on d.id = o.driver_id
      where d.user_id = $2::uuid and o.number = any($1::text[]) and o.kind in ('order', 'market_order') and coalesce(o.mode, 'pickup') = 'delivery' and llamada_pedido_disponible(o.id, 'driver')`, [ns, userId])).rows.map((x) => x.n);
  return activos.length && (await telQueLlama(userId)) ? pedidosConDestino(activos, "customer") : []; // S-11 · y el destino del cliente, el mismo que valida la ruta
}
export async function pedirLlamadaPedido(userId: string, numero: string): Promise<Intento> {
  const prov = V.proveedorVoz(), numeroVoz = V.numeroVoz();
  if (!prov || !numeroVoz) return no("Llamar no está disponible ahora. Escríbele por la app.", "Calling isn't available right now. Message them in the app.");
  const p = await papelEnPedido(userId, numero);
  if (!p) return no("No puedes llamar en este viaje.", "You can't call on this trip.");
  const tel = (await db().query<{ t: string | null }>(`select phone as t from users where id = $1::uuid and phone_verified_at is not null`, [userId])).rows[0]?.t ?? null;
  if (!tel || !/^\+1\d{10}$/.test(tel)) return no("Tu cuenta no tiene un teléfono verificado.", "Your account doesn't have a verified phone.");
  if (!(await destinoDelPedido(p.id, p.a))) return no("Llamar no está disponible ahora. Escríbele por la app.", "Calling isn't available right now. Message them in the app."); // S-11 · el mismo destino que valida el botón
  const h = huella(tel), P = nuevoPin();
  return intentar(() => db().query<{ id: string }>(`select llamada_pedido_intentar_pin($1::bigint, $2, $3, $4::uuid, $5, $6, $7, $8)::text as id`, [p.id, p.de, p.a, userId, h, prov, P.sal, P.h]), numeroVoz, P.pin);
}
/* La otra persona, desde SU link (vivo, atado a su dispositivo, el de quien recibe o entrega; el de «Compartir» no llama). Su teléfono es el que quien
   pidió escribió: la base (llamada_intentar_link) compara la huella guardada con la del teléfono que marca; aquí no se lee ni se abre. */
export async function pedirLlamadaDesdeLink(token: string, dispositivo: string, legId: string): Promise<Intento> {
  const prov = V.proveedorVoz(), numero = V.numeroVoz();
  if (!prov || !numero) return no("Llamar no está disponible ahora. Escríbele por la app.", "Calling isn't available right now. Message them in the app.");
  if (!TOKEN.test(String(token)) || String(dispositivo ?? "").length < 16 || !ID.test(String(legId))) return no("Este link ya no sirve.", "This link no longer works.");
  if (!(await tramosParaLlamarDesdeLink(token, dispositivo)).includes(String(legId))) return no("Este link ya no sirve.", "This link no longer works."); // S-11 · el link se valida antes que el destino: la misma respuesta con o sin destino válido
  const t = createHash("sha256").update(token).digest("hex"), d = huella(`link:${dispositivo}`), P = nuevoPin();
  return intentar(() => db().query<{ id: string }>(`select llamada_intentar_link_pin($1::bigint, $2, $3, $4, $5, $6)::text as id`, [legId, t, d, prov, P.sal, P.h]), numero, P.pin);
}
/* 9w-12f (revisión) · ¿Hay «Llamar» en el link? Los tramos donde la persona del link puede llamar al repartidor, con LA MISMA regla que llamada_intentar_link
   vuelve a mirar al tocarlo: el link vivo en SU dispositivo y de quien recibe o entrega (el de «Compartir», 'follow', no llama: el servidor lo rechaza), su
   parte en ESE tramo, el tramo activo, el interruptor de la ciudad, el tope del mes y la otra parte (llamada_par_valido). Sin proveedor de voz, ninguno.
   Vacío = sin botón (guardián linkLlamaSoloDondeVale). Ni el token ni el dispositivo se guardan: solo sus huellas, como al llamar. */
export async function tramosParaLlamarDesdeLink(token: string, dispositivo: string): Promise<string[]> {
  if (!V.proveedorVoz() || !V.numeroVoz()) return [];
  if (!TOKEN.test(String(token)) || String(dispositivo ?? "").length < 16) return [];
  const t = createHash("sha256").update(token).digest("hex"), d = huella(`link:${dispositivo}`);
  const r = (await db().query<{ ids: string[] | null }>(
    `select array_agg(l.id::text order by l.seq) as ids
       from shipment_links x join delivery_legs l on l.operation_id = x.operation_id
      where x.token_hash = $1 and x.device_hash = $2 and x.revoked_at is null and x.expires_at > now() and x.role in ('counterpart', 'origin')
        and x.party_id in (l.pickup_party_id, l.dropoff_party_id)
        and llamada_tramo_activo(l.status) and flag_en_ciudad('reparto.llamada_oculta', l.city_id) and llamada_bajo_tope() and llamada_par_valido(l.id, x.role, 'driver')`,
    [t, d])).rows[0];
  return tramosConDestino(r?.ids ?? [], "driver"); // S-11 · y el destino del repartidor, el mismo que valida la ruta
}
/* El intento en la base (una consulta) y, en otra, hasta cuándo vale: una fila que inserta una función no se ve en la misma consulta que la llama. */
async function intentar(pedir: () => Promise<{ rows: { id: string }[] }>, numero: string, pin: string): Promise<Intento> {
  try {
    const id = (await pedir()).rows[0]?.id;
    const r = id ? (await db().query<{ vence: string }>(`select to_char(expires_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as vence from masked_calls where id = $1::bigint`, [id])).rows[0] : null;
    if (!r) return no("Llamar no está disponible ahora. Escríbele por la app.", "Calling isn't available right now. Message them in the app.");
    return { ok: true, numero, vence: r.vence, pin };
  } catch (e) {
    const m = enPalabras(e);
    if (m) return { ok: false, msg: m };
    throw e;
  }
}

/* ── El webhook de Telnyx (y del simulador, por el mismo camino) ── */
const AVISO: Record<"es" | "en", string> = {
  es: "No tienes un pedido activo. Si lo tienes, toca Llamar en la app de To'Latino y marca otra vez.",
  en: "You don't have an active order. If you do, tap Call in the To'Latino app and dial again.",
};
/* 9w-12o1 (B8) · Lo que dice To'Latino al pedir el PIN (SSML: español y, dentro, inglés). Nunca dice el PIN ni un número de teléfono. */
const PIN_VOZ: Record<"pide" | "otra", { es: string; en: string }> = {
  pide: { es: "Para conectar tu llamada, marca el PIN de dos números que ves en la app de To'Latino, junto al botón Llamar.",
    en: "To connect your call, enter the two-digit PIN shown in the To'Latino app, next to the Call button." },
  otra: { es: "Ese PIN no es. Márcalo otra vez.", en: "That PIN is not right. Enter it again." },
};
const ssml = (x: { es: string; en: string }) => `<speak>${x.es} <lang xml:lang="en-US">${x.en}</lang></speak>`;
export type Recibido = "firma" | "ignorado" | "repetido" | "ok";
/* Verifica la firma ANTES de leer el JSON; cada evento una vez (masked_call_events, único por proveedor e id; el repetido no se vuelve a aplicar). Lo de la
   base va en una transacción con su evento; las órdenes a Telnyx, después. Un evento FIRMADO que no es de una llamada (otro tipo, sin el id de la llamada,
   o ni siquiera JSON) se ignora y se anota una vez (sin su cuerpo): 200, para que Telnyx no lo reintente. Sin intento vigente, la base decide si se
   contesta con el mensaje corto o se rechaza sin contestar (llamada_sin_intento: con el tope, apagada, sin huella o si ese teléfono repite, no gasta). */
export async function recibirEventoVoz(cuerpo: Buffer, firma: string | null, hora: string | null): Promise<Recibido> {
  const prov = V.proveedorVoz();
  if (!prov || !V.firmaVozValida(cuerpo, firma, hora, Math.floor(Date.now() / 1000))) return "firma";
  let crudo: unknown = null;
  try { crudo = JSON.parse(cuerpo.toString("utf8")); } catch { crudo = null; }
  const e = V.leerEventoVoz(crudo);
  if (!e) {
    // Su id y su tipo si los trae; si no, la huella del cuerpo (para anotarlo una vez) y «desconocido». Nada más del cuerpo.
    const d = (crudo as { data?: { id?: unknown; event_type?: unknown } } | null)?.data;
    const id = typeof d?.id === "string" && /^[A-Za-z0-9_-]{3,100}$/.test(d.id) ? d.id : createHash("sha256").update(cuerpo).digest("hex");
    const tipo = typeof d?.event_type === "string" && /^[a-z_.]{3,60}$/.test(d.event_type) ? d.event_type : "desconocido";
    const r = await db().query(`insert into masked_call_events (provider, event_id, kind, call_id, outcome) values ($1, $2, $3, null, 'ignorado') on conflict do nothing`, [prov, id, tipo]);
    return r.rowCount ? "ignorado" : "repetido";
  }
  type Hacer = { puentear?: { id: string; seg: number }; aviso?: true; rechazar?: true; hablar?: "es" | "en"; colgar?: true; pin?: string; pedirPin?: { id: string; otra: boolean } };
  let hacer: Hacer = {};
  try {
    hacer = await tx(async (c) => {
      if ((await c.query(`select 1 from masked_call_events where provider = $1 and event_id = $2`, [prov, e.id])).rowCount) throw new Error("repetido");
      let outcome: "aplicado" | "ignorado" | "sin_intento" | "rechazada" = "ignorado", callId: string | null = null;
      const h: Hacer = {};
      const k = e.estado && "k" in e.estado ? e.estado.k : null;
      if (e.tipo === "call.initiated" && e.direccion === "incoming") {
        // 9w-12o1 (B8) · Con el número verificado por la red se puentea; si no, la base toma el intento y pide el PIN (To'Latino contesta y lo pide).
        const t = e.deHuella ? (await c.query<{ id: string; seg: number | null; pin: boolean }>(`select id::text, max_seg as seg, pide_pin as pin from llamada_tomar_pin($1, $2, $3, $4)`,
          [e.deHuella, e.llamada, prov, e.verificado])).rows[0] : null;
        if (t?.pin) { outcome = "aplicado"; callId = t.id; h.pin = t.id; }
        else if (t) { outcome = "aplicado"; callId = t.id; h.puentear = { id: t.id, seg: t.seg ?? 600 }; }
        else {
          const r = (await c.query<{ r: string }>(`select llamada_sin_intento($1) as r`, [e.deHuella])).rows[0]?.r;
          if (r === "contestada") { outcome = "sin_intento"; h.aviso = true; } else { outcome = "rechazada"; h.rechazar = true; }
        }
      } else if (k && ((e.tipo === "call.answered" && e.direccion === "outgoing") || e.tipo === "call.bridged")) {
        // Contestó la otra parte (la pata que sale, o el puente hecho); la llamada que entra no cuenta como contestada por sí sola.
        callId = k; outcome = (await c.query<{ r: string }>(`select llamada_evento($1::bigint, 'contestada', null, null) as r`, [k])).rows[0]!.r as typeof outcome;
      } else if (k && e.tipo === "call.hangup") {
        // La otra pata (la que sale) que termina normal y con segundos SÍ contestó, aunque su «contestó» no haya llegado: cuenta, con su costo.
        const que = e.direccion === "outgoing" && e.motivo === "normal_clearing" && (e.segundos ?? 0) > 0 ? "colgada_contestada" : e.direccion === "outgoing" ? "colgada_salida" : "colgada"; // A-1 (0565) · la pata que sale trae cuánto timbró
        callId = k; outcome = (await c.query<{ r: string }>(`select llamada_evento($1::bigint, $2, $3::int, $4) as r`, [k, que, e.segundos, e.motivo])).rows[0]!.r as typeof outcome;
      } else if (e.estado && "p" in e.estado && e.direccion === "incoming") {
        // 9w-12o1 (B8) · La llamada que espera el PIN: contestada → se pide; lo marcado (su huella, en el acto) → la base decide (puentear, otra vez o
        // colgar al tope); colgó → «bloqueada». La sal la da la base solo de una llamada que espera el PIN con ESE id de llamada.
        const p = e.estado.p;
        callId = p;
        if (e.tipo === "call.answered") { outcome = "aplicado"; h.pedirPin = { id: p, otra: false }; }
        else if (e.tipo === "call.gather.ended") {
          const sal = (await c.query<{ s: string | null }>(`select llamada_pin_sal($1::bigint, $2) as s`, [p, e.llamada])).rows[0]?.s ?? null;
          const hp = sal && e.digitos && /^\d{2}$/.test(e.digitos) ? huellaPin(sal, e.digitos) : null;
          const r = sal ? (await c.query<{ r: string; seg: number | null }>(`select r, max_seg as seg from llamada_pin($1::bigint, $2, $3)`, [p, e.llamada, hp])).rows[0] : null;
          if (r?.r === "ok") { outcome = "aplicado"; h.puentear = { id: p, seg: r.seg ?? 600 }; }
          else if (r?.r === "otra") { outcome = "aplicado"; h.pedirPin = { id: p, otra: true }; }
          else if (r?.r === "fin") { outcome = "aplicado"; h.colgar = true; }
        } else if (e.tipo === "call.hangup") {
          outcome = (await c.query<{ r: string }>(`select llamada_pin_colgo($1::bigint, $2) as r`, [p, e.llamada])).rows[0]!.r as typeof outcome;
        }
      } else if (e.estado && "e" in e.estado && e.direccion === "incoming") {
        // El mensaje corto a quien llamó sin intento: contestada → en español; terminó → en inglés; terminó → colgar.
        if (e.tipo === "call.answered" && e.estado.e === "aviso") h.hablar = "es";
        else if (e.tipo === "call.speak.ended" && e.estado.e === "es") h.hablar = "en";
        else if (e.tipo === "call.speak.ended" && e.estado.e === "en") h.colgar = true;
      }
      if (callId && !(await c.query(`select 1 from masked_calls where id = $1::bigint`, [callId])).rowCount) callId = null;
      await c.query(`insert into masked_call_events (provider, event_id, kind, call_id, outcome) values ($1, $2, $3, $4::bigint, $5)`, [prov, e.id, e.tipo, callId, outcome]);
      return h;
    });
  } catch (x) {
    if ((x as Error)?.message === "repetido" || (x as { code?: string })?.code === "23505") return "repetido";
    throw x;
  }
  // Las órdenes, fuera de la transacción. Si el puente no sale (sin número, un destino fuera de EE. UU. continental, Telnyx no lo toma o algo falla),
  // la llamada se da por fallida con su motivo y se rechaza sin contestar (nunca se marca a otro número).
  if (hacer.puentear) {
    const id = hacer.puentear.id;
    let ok = false, motivo = "sin_puente";
    try {
      const d = await numeroParaPuentear(id);
      if ("a" in d) {
        const st = V.estadoCliente({ k: id });
        ok = await V.comando(e.llamada, { accion: "transfer", a: d.a, limiteSeg: hacer.puentear.seg, estado: st }, `tl-${id}-transfer`);
      } else motivo = d.motivo;
    } catch {
      ok = false; motivo = "error";
    }
    if (!ok) {
      // Seguridad · S-11 · Anotar la fallida con un reintento antes de rechazar: si se perdiera, quedaría puenteando y el barrido la cobraría al tope.
      try { await db().query(`select llamada_evento($1::bigint, 'fallo', null, $2)`, [id, motivo]); } catch { try { await db().query(`select llamada_evento($1::bigint, 'fallo', null, $2)`, [id, motivo]); } catch { /* sin base dos veces: el barrido la cierra (sin_aviso) */ } }
      await V.comando(e.llamada, { accion: "reject" }, `tl-${id}-reject`);
    }
  } else if (hacer.rechazar) await V.comando(e.llamada, { accion: "reject" }, `tl-${e.id}-reject`);
  else if (hacer.aviso) await V.comando(e.llamada, { accion: "answer", estado: V.estadoCliente({ e: "aviso" }) }, `tl-${e.id}-answer`);
  else if (hacer.pin) await V.comando(e.llamada, { accion: "answer", estado: V.estadoCliente({ p: hacer.pin }) }, `tl-${hacer.pin}-answer-pin`);
  else if (hacer.pedirPin) await V.comando(e.llamada, { accion: "gather_using_speak", texto: ssml(PIN_VOZ[hacer.pedirPin.otra ? "otra" : "pide"]), estado: V.estadoCliente({ p: hacer.pedirPin.id }) }, `tl-${e.id}-gather`);
  else if (hacer.hablar) await V.comando(e.llamada, { accion: "speak", texto: AVISO[hacer.hablar], idioma: hacer.hablar === "es" ? "es-US" : "en-US", estado: V.estadoCliente({ e: hacer.hablar }) }, `tl-${e.id}-speak`);
  else if (hacer.colgar) await V.comando(e.llamada, { accion: "hangup" }, `tl-${e.id}-hangup`);
  return "ok";
}

/* ── Simulador del sandbox: «marcar» el número de To'Latino desde el teléfono `tel` ── */
/* Lo que haría Telnyx, firmado como él y por el mismo camino (recibirEventoVoz): entra la llamada; si el servidor puentea, la otra parte contesta (o no) y
   cuelgan a los `segundos`; si no, contesta To'Latino, dice el mensaje corto y cuelga, o rechaza sin contestar. Solo con el simulador (nunca en producción). */
/* 9w-12o1 (B8) · `atestacion`: lo que dice la red del número que marca (STIR/SHAKEN; «A» de fábrica, como hasta hoy; null = sin dato). Si To'Latino pide
   el PIN, `pin` es lo que se marca en cada intento, en orden ("" = no marcó nada a tiempo); acabada la lista, quien llama cuelga. `pedidos`: cuántas veces
   se pidió el PIN. `timbre`: si no contesta, cuántos segundos timbró (30 de fábrica). «pin_fin»: To'Latino colgó sin puentear (PIN equivocado al tope, o algo ya no valía); «colgo_pin»: quien llamó colgó esperando. */
export type Simulada = { resultado: "puenteada" | "sin_intento" | "rechazada" | "fallo" | "pin_fin" | "colgo_pin"; estado: string | null; segundos: number | null; costoCents: number | null; pedidos: number };
export async function simularLlamada(tel: string, o: { contesta?: boolean; timbre?: number; segundos?: number; atestacion?: "A" | "B" | "C" | null; pin?: string[] } = {}): Promise<Simulada | null> {
  if (V.modoVoz() !== "simulador" || !/^\+1\d{10}$/.test(tel)) return null;
  const numero = V.numeroVoz()!, A = `v3:sim-${createHash("sha256").update(`${tel}:${Date.now()}:${Math.random()}`).digest("hex").slice(0, 32)}`;
  const mandar = async (tipo: string, payload: Record<string, unknown>) => {
    const ev = V.eventoSimulado(tipo, payload);
    if (!ev) throw new Error("simulador sin llave");
    return recibirEventoVoz(ev.cuerpo, ev.firma, ev.hora);
  };
  const antes = V.ordenesSimulador().length;
  const at = o.atestacion === undefined ? "A" : o.atestacion;
  await mandar("call.initiated", { call_control_id: A, direction: "incoming", from: tel, to: numero, state: "parked", ...(at ? { shaken_stir_attestation: at, shaken_stir_validated: at === "A" } : {}) });
  const ordenes = () => V.ordenesSimulador().slice(antes).filter((x) => x.llamada === A);
  let pedidos = 0;
  const conPin = ordenes().find((x) => { const s = x.accion === "answer" ? V.leerEstadoCliente(x.estado) : null; return !!s && "p" in s; });
  if (conPin?.estado) {
    const marcas = [...(o.pin ?? [])];
    await mandar("call.answered", { call_control_id: A, direction: "incoming", client_state: conPin.estado });
    for (let i = 0; i < 10; i++) {
      const g = ordenes().filter((x) => x.accion === "gather_using_speak");
      if (g.length <= pedidos) break;
      pedidos = g.length;
      const d = marcas.shift();
      if (d === undefined) break;
      await mandar("call.gather.ended", { call_control_id: A, direction: "incoming", client_state: g[g.length - 1]!.estado, digits: d, status: d ? "valid" : "timeout" });
      if (ordenes().some((x) => x.accion === "transfer" || x.accion === "hangup")) break;
    }
    if (!ordenes().some((x) => x.accion === "transfer")) {
      const colgo = !ordenes().some((x) => x.accion === "hangup");
      await mandar("call.hangup", { call_control_id: A, direction: "incoming", client_state: conPin.estado, hangup_cause: "normal_clearing" });
      const f = (await db().query<{ s: string }>(`select status as s from masked_calls where call_ref = $1`, [A])).rows[0];
      return { resultado: colgo ? "colgo_pin" : "pin_fin", estado: f?.s ?? null, segundos: null, costoCents: null, pedidos };
    }
  }
  const puente = ordenes().find((x) => x.accion === "transfer");
  if (puente?.estado) {
    const B = `${A}-b`, seg = Math.max(0, Math.min(Math.round(o.segundos ?? 42), 3600)), fin = Date.now(), ini = fin - seg * 1000;
    const st = puente.estado;
    await mandar("call.initiated", { call_control_id: B, direction: "outgoing", from: numero, state: "bridging", client_state: st });
    if (o.contesta !== false) {
      await mandar("call.answered", { call_control_id: B, direction: "outgoing", client_state: st });
      await mandar("call.bridged", { call_control_id: A, direction: "incoming", client_state: st });
      await mandar("call.hangup", { call_control_id: B, direction: "outgoing", client_state: st, hangup_cause: "normal_clearing",
        start_time: new Date(ini).toISOString(), end_time: new Date(fin).toISOString() });
    } else {
      await mandar("call.hangup", { call_control_id: B, direction: "outgoing", client_state: st, hangup_cause: "timeout", start_time: new Date(fin - Math.max(0, Math.min(Math.round(o.timbre ?? 30), 600)) * 1000).toISOString(), end_time: new Date(fin).toISOString() });
    }
    await mandar("call.hangup", { call_control_id: A, direction: "incoming", client_state: st, hangup_cause: "normal_clearing", start_time: new Date(ini).toISOString(), end_time: new Date(fin).toISOString() });
    const id = V.leerEstadoCliente(st);
    const r = id && "k" in id ? (await db().query<{ s: string; d: number | null; c: number }>(`select status as s, duration_sec as d, cost_cents as c from masked_calls where id = $1::bigint`, [id.k])).rows[0] : null;
    return { resultado: "puenteada", estado: r?.s ?? null, segundos: r?.d ?? null, costoCents: r?.c ?? null, pedidos };
  }
  if (ordenes().some((x) => x.accion === "answer")) {
    const aviso = V.estadoCliente({ e: "aviso" });
    await mandar("call.answered", { call_control_id: A, direction: "incoming", client_state: aviso });
    await mandar("call.speak.ended", { call_control_id: A, direction: "incoming", client_state: V.estadoCliente({ e: "es" }) });
    await mandar("call.speak.ended", { call_control_id: A, direction: "incoming", client_state: V.estadoCliente({ e: "en" }) });
    await mandar("call.hangup", { call_control_id: A, direction: "incoming", client_state: aviso, hangup_cause: "normal_clearing" });
    return { resultado: "sin_intento", estado: null, segundos: null, costoCents: null, pedidos };
  }
  // Rechazada sin contestar (sin intento, o el intento «bloqueado» al entrar); «fallo» = se tomó pero el puente no salió.
  const f = (await db().query<{ s: string }>(`select status as s from masked_calls where call_ref = $1`, [A])).rows[0];
  return { resultado: f?.s !== "failed" && ordenes().some((x) => x.accion === "reject") ? "rechazada" : "fallo", estado: f?.s ?? null, segundos: null, costoCents: null, pedidos };
}

/* ── El barrido y los Costos ── */
/* Cada minuto (lib/barrido.ts): vence los intentos, cierra lo que quedó sin aviso del proveedor, vacía las huellas de más de un día y mira el costo del mes:
   al 80 % del tope, la alerta voz_cost al equipo de dinero (una vez al mes); al 100 % la base ya no deja intentar (el botón no aparece). */
export async function barrerLlamadas(): Promise<{ vencidos: number; cerradas: number; huellas: number; costo: number; tope: number }> {
  const b = (await db().query<{ x: { vencidos: number; cerradas: number; huellas: number } }>(`select llamada_barrido(500) as x`)).rows[0]!.x;
  const c = await costoLlamadas();
  return { ...b, costo: c.costo, tope: c.tope };
}
/* 5 dic (9w-12d; revisión de Opus a 9w-9b) · `numero`: lo fijo del mes del número de To'Latino (llamada_numero_mes_cents), que ya va dentro de `costo`;
   en la misma consulta (Costos del mes lo muestra junto al costo). */
export async function costoLlamadas(): Promise<{ llamadas: number; costo: number; tope: number; numero: number }> {
  const r = (await db().query<{ llamadas: number; costo: string; tope: number; numero: number; mes: string }>(
    `select c.llamadas, c.costo_cents::text as costo, coalesce(cfg_int('llamada_tope_mes_cents'), 5000) as tope, coalesce(cfg_int('llamada_numero_mes_cents'), 100)::int as numero,
            to_char(now() at time zone 'America/New_York', 'YYYY-MM') as mes from llamada_costo_mes() c`)).rows[0]!;
  const x = { llamadas: r.llamadas, costo: Number(r.costo), tope: r.tope, numero: r.numero };
  if (x.tope > 0 && x.costo * 100 >= x.tope * 80) {
    await (await import("./dinero-alertas")).alertar("voz_cost", `voz:${r.mes}`, { monto: x.costo, detalle: {
      es: `El costo estimado de las llamadas con número oculto del mes (${usd(x.costo)}: ${x.llamadas} llamadas) llegó al 80 % del tope de ${usd(x.tope)}. Al llegar al tope, «Llamar» deja de aparecer hasta el mes siguiente.`,
      en: `This month's estimated masked-call cost (${usd(x.costo)}: ${x.llamadas} calls) reached 80% of the ${usd(x.tope)} cap. At the cap, «Call» stops showing until next month.` } });
  }
  return x;
}

/* ── Super Admin › Envíos y Mandao (el detalle del envío) ── */
/* Las llamadas de un tramo: quién llamó a quién (papeles), cuándo, el estado, la duración y el costo. Sin números ni huellas. Ciudad del equipo. */
export type LlamadaVista = { de: Papel; a: Papel; estado: string; creada: string; duracion: number | null; costoCents: number; motivo: string | null };
/* 5 dic (9w-12d; revisión de Opus a 9w-9b) · Por lote: las de TODOS los tramos de un envío en una consulta (leg_id = any), hasta 100 por tramo; sin N+1. */
export async function llamadasDeTramos(s: Staff, legIds: string[]): Promise<Map<string, LlamadaVista[]>> {
  const ids = legIds.filter((x) => ID.test(String(x))).slice(0, 50), out = new Map<string, LlamadaVista[]>();
  if (!s.puede("tx", "ver") || !ids.length) return out;
  const r = await db().query<LlamadaVista & { tramo: string }>(
    `select x.tramo, x.de, x.a, x.estado, x.creada, x.duracion, x."costoCents", x.motivo from (
       select m.leg_id::text as tramo, m.caller_role as de, m.callee_role as a, m.status as estado, to_char(m.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as creada,
              m.duration_sec as duracion, m.cost_cents as "costoCents", m.end_reason as motivo, m.id, row_number() over (partition by m.leg_id order by m.id) as n
         from masked_calls m where m.leg_id = any($1::bigint[]) and (cardinality($2::text[]) = 0 or m.city_id = any($2::text[]))) x
      where x.n <= 100 order by x.tramo, x.id`, [ids, s.cities]);
  for (const { tramo, ...v } of r.rows) { const l = out.get(tramo) ?? []; l.push(v); out.set(tramo, l); }
  return out;
}
