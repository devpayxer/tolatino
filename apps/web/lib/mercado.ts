import { yaEraDeOtro } from "./de-quien";
import { YA_ERA_DE_OTRO } from "./de-quien-sql";
import { soloCobros } from "./aviso-dinero";
import { leerMotivoCxNeg, motivoCxNegTexto, SOLO_ENTREGA_CX } from "./pedido-cancelar-comun";
import { VE_LA_CASA } from "./lugar-pedido";
import { pesarUna } from "./pesar";
import { montoVisto, type Montos } from "./monto-visto";
import { cerrarLlave, llaveCambiada } from "./llave-servidor"; // Seguridad · S-65
import { noEstaGuardada, tarjetaParaCobrar } from "./tarjeta-viva";
import { tomarFotoNueva } from "./foto-nueva";
import { FOTO_ITEM } from "./foto-se-ve";
import { cuentaDeOperacion } from "./cuenta-cobro-dueno";
import "server-only";
import { diasEspeciales, rangosDia } from "./dias-especiales";
import type { PoolClient } from "pg";
import { alertarNoSeCobra, anotarDevolucionPago, CAPTURA_TERMINAL, comisionDeRegla, devDeLaLlave, ejecutarDevolucionPago, registrarRetencion, retenerPedido, sinRespuesta, soltarSuelta, tarjetaDe, vendedorDeOperacion, pedidoDeOtroIntento, soltarVerificacion, soltarVerificacionVieja, type Retenida } from "./cobros";
import { cobrarYDecir, cobroDe, deQueEs, NO_ENTREGUES, NO_SALGA, porDecir, quedaPorDecir, CON_CARGOS_SQL, retencionMuerta, YA_COBRADO_SQL } from "./cobro-dicho";
import { guardia } from "./guardia-retencion";
import { alNoRetener, CAPTURA_TERMINAL_SQL } from "./deposito-comun";
import { YA_NO_SE_COBRA } from "./cobro-freno";
import { alcoholOkSql, datoPublico, decidirAlcohol, decisionDeOperacion, edadAlPedir, errorAlcohol, esAlcoholSql, VENTA_NEGOCIO_SQL } from "./alcohol-venta";
import type { MotivoAlcohol } from "./alcohol-comun";
import { avisarSuDinero, detalleRevisada, dicho, dineroCliente, dineroNegocio, llaveSalida, saldar, SE_DEBE_SQL, seDebe, voyADecirlo, yaToca } from "./devolucion-sola";
import { REVISADO_ANTES_SQL, SUJETO_RESUELTO_SQL, SUJETOS_MERCADO } from "./cobro-revisado";
import { conEspacio } from "./salida-tienda";
import { vistaSoltada, type DevCancelar, type SoltadaVista } from "./devolucion-cancelar";
import { db, tx } from "./db";
import { impuestoDeLinea, sinTasa, usd } from "./dinero-comun";
import { puedeCobrarNuevo, textoParte, textoParteFuera } from "./partes-vivas";
import { AGOTADO_SQL, QUEDAN_SQL } from "./menu";
import { elegirOpciones, GRUPOS_MERC_SQL, gruposMerc, opcionesDeLinea, opcVieja, sinOpciones, type ElegidaMerc, type GrupoMerc, type MercLineaIn, type OpcionLinea } from "./merc-opciones";
import { notaLinea } from "./nota-linea";
import { pasarela } from "./pagos/pasarela";
import { hayAcceso, ponerAcceso, qAcceso, txAcceso, type Acceso } from "./acceso-db";
import { bancoPide } from "./pagos/verificacion";
import { base, dirEntrega, topeFree, type Base } from "./pedir";
import { sinEnvioMerc } from "./lugar-pedido";
import { empezoSql, llegoSql } from "./reparto-comun";
import { EN, LIMITE_SQL, PEDIDO_MIN, plazoPedidoAhora, type PlazoPedido } from "./plazo-negocio";
import { topePersona } from "./tope-persona";
import { reglaCargos } from "./margenes";
import { reglaVistaVale } from "./margenes-calculo";
import { cargosDe, type ReglaCargos } from "./margenes-calculo";
import { congelarDrive, reglaDriveDe } from "./drive-dinero";
import { cargoDrive, claveDrive, pedidoParaDrive, reglaDriveVistaVale } from "./drive-dinero-calculo";
import { CONTROL_OK } from "./visible-publico";

/* Pedido del mercado (4p · fase4-mercados-tiendas.md §3 y §4p; prototipo neg-merc-flow.js). Reglas del servidor:
   - Al enviar con tarjeta se RETIENE el estimado + 10 % de lo que va por peso + el envío. Pagar en el mercado (EBT, efectivo): $0
     en la app, solo pickup.
   - El mercado acepta en 10 min (si no, se libera). Pesa cada línea por libra con la FOTO de la balanza; lo que no hay: propone un
     sustituto que el cliente acepta en 10 min (si no contesta, se quita y no se cobra) o lo quita.
   - El total real lo calcula la base (operation_lines.final_cents); nunca se cobra más de lo retenido sin un OK. 9n-4: si el peso real pasa lo
     retenido, el mercado «Pide OK por $X más» y el cliente lo da al tocar «Está bien, cobrar» (se retienen esos $X en la misma tarjeta, con
     3-D Secure si el banco lo pide) o dice «No, que corten» (el mercado pesa de nuevo). Sin ese OK no se marca listo.
   - «Está bien, cobrar»: se captura lo real y se libera el resto. Si el cliente no toca nada, a los 10 min le llega un recordatorio (una vez) y,
     si sigue sin tocar, se cobra lo real al recoger / entregar (nunca más de lo retenido).
   - 9n-4: el sustituto puede venderse por libra (se pesa con su foto como cualquier línea por peso).
   - 9n · Envío con el repartidor (LAUNCH «Envío del mercado con repartidor propio»): si el mercado tiene repartidores en la app (Entrega › Tus
     repartidores, sin app externa), «Está listo» deja el envío listo para el repartidor (status_detail 'listo') y se ofrece o se asigna como un
     pedido de comida (lib/repartidor-ofertas.ts). Desde que el repartidor lo tiene, el mercado ya no marca «Va en camino» ni «Entregado»: los
     pasos son del repartidor (lib/repartidor.ts) y lo real se cobra a SU «Entregado», con prueba (la base la exige: operations_prueba). Sin
     repartidores en la app, o si el mercado se lo quita, lo lleva el mercado como antes («Va en camino» → «Entregado»).
   - 9n · Ofertas de productos (Novedades): el precio de cada producto es oferta_precio() si hay una oferta en vivo para esa persona (lo mismo que ve en
     la ficha: lib/merc-publico.ts); si no, el del catálogo. Lo que va por libra lleva su oferta por libra: la línea guarda ese precio y la base cobra
     peso real × ese precio. El sustituto que propone el mercado también sale al precio de la oferta del cliente. Guardián ofertaProductoDelServidor.
   - P-1 (DA) · Corte y punto por línea: todos los grupos del producto (lib/merc-opciones.ts), releídos de la base y comparados con la etiqueta y los
     centavos que vio la persona; lo que suman las opciones va DENTRO del precio por unidad o por libra (unit_price_cents), así que el estimado, la
     retención, el pesaje (final_cents) y lo que no hubo ($0) lo llevan solos. La nota de la línea (lib/nota-linea.ts) es para quien corta: no la ve el
     equipo ni el repartidor. El sustituto hereda la nota, no las opciones. Las existencias se suman por artículo. Guardián opcionesMercado.
   - P-3 · Lo que se vende por caja (item_mayoreo) y los pedidos de mayoreo (operations.mayoreo) son de lib/mayoreo.ts: aquí no se piden, no vencen ni se cambian.
   - Todo idempotente; candado por negocio; cada paso queda en operation_events. */
type Bi = { es: string; en: string };
type Q = PoolClient | ReturnType<typeof db>;
const no = (es: string, en: string, neutro?: Bi) => ({ ok: false as const, msg: { es, en }, ...(neutro ? { neutro } : {}) });
/* S-148 · Lo mismo para quien no lleva Cobros: qué hacer, sin decir cuánto hay retenido. */
const SIN_SU_OK: Bi = { es: "El total pasa lo que el cliente aprobó: corta menos o pide su OK, y manda el peso otra vez.", en: "The total is over what the client approved: cut less or ask their OK, and send the weight again." };
const NADA_QUEDO: Bi = { es: "No quedó nada de lo que pidió: el pedido se cerró y el cliente lo sabe.", en: "Nothing they ordered was left: the order was closed and the client knows." };
/* 9al-5 · alcohol: por qué no se puede vender el alcohol del pedido y cuáles artículos son (la pantalla los quita o pide la edad: edad = true). */
export type ResM = { ok: true; numero?: string; soltada?: SoltadaVista; mensaje?: Bi; neutro?: Bi /* S-148 · lo mismo sin lo del dinero, para quien no lleva Cobros */ } | { ok: false; msg: Bi; neutro?: Bi; sinCobro?: true /* el banco ya no deja cobrar: no sale */; entrar?: true; tarjeta?: true; cargos?: true; /* S-48 · lo que se le enseñó cambió: el monto de ahora */ cambio?: true; vigente?: Montos; verificar?: import("./pagos/pasarela").Verificar;
  edad?: true; opciones?: { linea: number; item: string }; /* P-1 · qué línea del cuerpo (posición) hay que volver a elegir */ alcohol?: { motivo: MotivoAlcohol; items: string[]; dato?: unknown } };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const NUM = /^M-\d{1,10}$/;
const ID = /^\d{1,18}$/;
const money = usd;
export const QTY_MERC: Record<string, number[]> = { peso: [1, 2, 3, 5, 10], unid: [1, 2, 3, 6, 12], plato: [1, 2, 3, 4] };
const hm = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const hl = (m: number) => { const h = Math.floor(m / 60) % 24, mm = m % 60; return `${h % 12 || 12}:${String(mm).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`; };

/* ── Franjas: pickup cada 30 min desde +45 min; envío en franjas de 1 h desde +1.5 h; hoy y mañana; con cupo. ── */
export type Franja = { v: string; l: string; lleno: boolean };
export type DiaMerc = { k: "hoy" | "man"; f: string; pk: Franja[]; dl: Franja[] };
/* 23 dic (A-2) · Lo que el mercado puso en su panel vale al pedir, como en Comida (lib/pedir.ts): con «Pausar pedidos» o «Cerrar por hoy» no entra ningún
   pedido (ni para mañana: nadie contestaría), y «Mucho trabajo» corre la primera hora que se ofrece. El «último pedido» (hasta 45 min antes de cerrar) ya se
   cumple solo: la última hora de recoger se pide al menos 75 min antes del cierre. Prueba: pruebas/e2e/merc-pausa.cjs. */
export type ParoMerc = { t: Bi; s: Bi };
export function paroMercado(b: Pick<Base, "name" | "pause_until" | "tz" | "cerrado">): ParoMerc | null {
  if (b.cerrado) return { t: { es: "Cerrado hoy", en: "Closed today" }, s: { es: `Los pedidos se abren cuando ${b.name} abra.`, en: `Ordering opens when ${b.name} opens.` } };
  if (!b.pause_until) return null;
  const h = new Date(b.pause_until).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: b.tz });
  return { t: { es: "Pedidos en línea en pausa", en: "Online orders paused" }, s: { es: `${b.name} vuelve a tomar pedidos a las ${h}.`, en: `${b.name} takes orders again at ${h}.` } };
}
async function franjas(c: Q, negocio: string, cap: number, extra = 0): Promise<DiaMerc[]> {
  const n = (await c.query<{ hoy: string; man: string; m: number; dow: number }>(
    `select (now() at time zone ci.timezone)::date::text as hoy, ((now() at time zone ci.timezone)::date + 1)::text as man,
            extract(hour from now() at time zone ci.timezone)::int * 60 + extract(minute from now() at time zone ci.timezone)::int as m,
            extract(dow from now() at time zone ci.timezone)::int as dow
       from businesses b join cities ci on ci.id = b.city_id where b.id = $1`, [negocio])).rows[0]!;
  const H = (await c.query<{ weekday: number; open: boolean; ranges: [string, string][] }>(`select weekday, open, ranges from business_hours where business_id = $1 and module = ''`, [negocio])).rows;
  const de = await diasEspeciales(c, negocio, n.hoy, 2); // 9n-10 · feriados, días propios y temporada
  const usados = (await c.query<{ d: string; v: string; mode: string; n: number }>(
    `select (o.scheduled_at at time zone ci.timezone)::date::text as d, to_char(o.scheduled_at at time zone ci.timezone, 'HH24:MI') as v, o.mode, count(*)::int as n
       from operations o join cities ci on ci.id = o.city_id
      where o.business_id = $1 and o.kind = 'market_order' and o.status in ('pending', 'confirmed') and o.scheduled_at > now() - interval '1 hour' group by 1, 2, 3`, [negocio])).rows;
  const lleno = (d: string, v: string, mode: string) => (usados.find((u) => u.d === d && u.v === v && u.mode === mode)?.n ?? 0) >= cap;
  const toM = (s: string) => { const [h = 0, m = 0] = s.split(":").map(Number); return h * 60 + m; };
  return ([["hoy", n.hoy, n.dow], ["man", n.man, (n.dow + 1) % 7]] as const).map(([k, f]) => {
    const pk: Franja[] = [], dl: Franja[] = [];
    for (const [a, z] of rangosDia(H, de, f)) {
      const ini = toM(a), fin = z === "00:00" || z === "24:00" ? 1440 : toM(z);
      for (let m = Math.max(ini + 30, k === "hoy" ? Math.ceil((n.m + 45 + extra) / 30) * 30 : 0); m + 30 <= fin && pk.length < 24; m += 30) pk.push({ v: hm(m), l: hl(m), lleno: lleno(f, hm(m), "pickup") });
      for (let m = Math.max(ini + 60, k === "hoy" ? Math.ceil((n.m + 90 + extra) / 30) * 30 : 0); m + 60 <= fin && dl.length < 12; m += 60) dl.push({ v: hm(m), l: `${hl(m)}–${hl(m + 60)}`, lleno: lleno(f, hm(m), "delivery") });
    }
    return { k, f, pk, dl };
  });
}

const SIN_PUNTO: [string, string] = ["Este mercado todavía no hace envíos: le falta poner su punto en el mapa. Elige recogerlo.", "This market is not delivering yet: it still has to set its point on the map. Choose pickup."];

/* ── Lo que necesita la pantalla del pedido (APP-NEG-MERC-PEDIDO) ── */
export type OpcionesMerc = {
  negocio: { id: string; nombre: string; dir: string; alConfirmar: boolean; foto: string | null; tel: string | null };
  pk: boolean; env: boolean; fee: number; free: number; min: number; zona: number; sub: "call" | "similar" | "no"; ebt: boolean; tarjeta: boolean;
  cargos: ReglaCargos; // BO · la regla del cargo de servicio y del pedido pequeño de la ciudad (solo con tarjeta; la pantalla solo la muestra)
  // 9al-5 · edad: 21 = de 21+ (la pantalla pinta «21+»); puede: lo que es alcohol (esAlcoholSql) solo si la base lo deja vender (alcoholOkSql, 0442).
  /* MER-0b · Por qué no hay envío aunque el mercado lo tenga encendido: sin cuenta que cobre (el envío va con tarjeta) o sin su punto en el mapa. */
  sinEnvio: "tarjeta" | "punto" | null;
  drive: boolean;            // la regla de DoorDash está encendida para este mercado: la pantalla pide el cargo de ESTE carrito (ofertaDrive) antes de enviar
  pesaDelante: boolean;      // la balanza de frente, encendida por el mercado
  plazo: PlazoPedido | null; // hasta cuándo contestaría si se envía ahora (la hora de la base)
  paro: ParoMerc | null; // en pausa o cerrado hoy: la pantalla lo dice y no deja enviar
  dias: DiaMerc[]; prods: { id: string; name: Bi; cents: number; k: string; tax: number | null /* null = sin tasa: se ve y no se pide */; foto: string | null; opc: { t: Bi; o: Bi[] } | null; puede: boolean; edad: number;
    grp: GrupoMerc[]; nota: boolean }[]; // P-1 · todos sus grupos (opc = el de la pantalla de antes) y si ofrece «Nota para el mostrador»
  dir: { id: string; label: string; street: string; mi: number | null; dentro: boolean } | null;
};
export async function opcionesMercado(negocio: string, userId: string | null): Promise<OpcionesMerc | null> {
  if (!/^[a-z0-9-]{1,80}$/.test(negocio)) return null;
  const c = db();
  const b = await base(c, negocio);
  if (!b || b.cat !== "NEG-MERC" || !(b.mods ?? []).includes("pedidos") || (b.off ?? {}).menu || (b.off ?? {}).pedidos) return null;
  const r = (await c.query<{ sub_default: OpcionesMerc["sub"]; slot_cap: number; ebt: boolean; pesa: boolean }>(`select sub_default, slot_cap, ebt, weighs_front as pesa from retail_settings where business_id = $1`, [negocio])).rows[0];
  const P = (await c.query<{ id: string; name: Bi; cents: number; k: string; tax: number | null; foto: string | null; puede: boolean; edad: number; g: unknown; caja: boolean }>(
    `select i.id::text, i.name, coalesce(oferta_precio(i.id, $3::uuid), i.price_cents) as cents, coalesce(i.shop_kind, 'unid') as k, tasa_articulo_o_nula(i.id, (select nb.city_id from businesses nb where nb.id = i.business_id))::float as tax, ${FOTO_ITEM("i")} as foto, i.age_min as edad,
            (i.sell and not i.in_store_only and ${alcoholOkSql("i")} and i.status = 'live' and not ${AGOTADO_SQL("i", "$2")}) as puede,
            ${GRUPOS_MERC_SQL("i")} as g, exists (select 1 from item_mayoreo im where im.item_id = i.id and im.enabled) as caja
       from items i ${VENTA_NEGOCIO_SQL("$1")} where i.business_id = $1 and i.module = 'shop' and i.removed_at is null and ${CONTROL_OK("i")} order by i.sort, i.id limit 200`, [negocio, b.tz, userId])).rows;
  const T = await tarjetaDe(negocio);
  const d = userId ? await dirEntrega(c, userId, negocio, b.zone_mi, null) : null;
  const sinEnvio = sinEnvioMerc({ delivery: b.delivery || b.sin_punto, tarjeta: T.on, punto: b.lat != null }); // base() ya apaga el envío sin punto: sin_punto dice que lo tiene encendido
  if (!b.pickup && !(b.delivery && !sinEnvio)) return null; // sin forma de recibirlo no hay pedido: la página dice cómo ir o llamar
  const D = await franjas(c, negocio, r?.slot_cap ?? 6, b.busy_min), cupo = b.plan === "pro" ? null : await topeFree(c, b.id, b.mes, "market_order");
  return {
    sinEnvio, drive: b.delivery && !sinEnvio && !!(await reglaDriveDe(c, b.id, b.city)), pesaDelante: !!r?.pesa, plazo: await plazoPedidoAhora(negocio, D[1]!.f, 1439, b.tz),
    negocio: { id: b.id, nombre: b.name, dir: b.casa ? "" : b.address ?? "", alConfirmar: b.casa && !!b.address, foto: null, tel: b.phone ?? null },
    pk: b.pickup, env: b.delivery && !sinEnvio, fee: b.fee_cents, free: b.free_over_cents, min: b.min_order_cents, zona: b.zone_mi, sub: r?.sub_default ?? "call", ebt: !!r?.ebt, tarjeta: T.on,
    cargos: await reglaCargos(c, b.city).then(({ comisionBp: _c, ...x }) => x),
    paro: paroMercado(b) ?? (cupo && cupo.usados >= cupo.cap ? { t: { es: "Este mercado no toma más pedidos en línea este mes", en: "This market takes no more online orders this month" }, s: { es: "Ve directo o llámalo.", en: "Walk in or call." } } : null),
    dias: D,
    prods: P.map(({ g, caja, ...x }) => { const grp = gruposMerc(g); return { ...x, puede: x.puede && x.tax !== null && !caja && !sinOpciones(grp), opc: opcVieja(grp), grp, nota: x.k === "peso" || grp.length > 0 }; }),
    dir: d ? { id: d.id, label: d.label, street: d.street, mi: d.mi, dentro: d.dentro } : null,
  };
}

/* ── Enviar el pedido ── */
export type { MercLineaIn };
export type VistoMerc = { envio: number; total: number; retener: number };
export type MercIn = { negocio: string; clave: string; lineas: MercLineaIn[]; modo: string; sub: string; nota?: string; dia: string; hora: string; pago: { tipo: string; pm?: string }; direccion?: string | null;
  reglaEntrega?: string | null; // 9dd-3 · qué regla de DoorDash vio (claveDrive); null o sin ella = el envío del mercado. Ningún monto
  avisosDrive?: boolean;        // 9dd-7 · aceptó los avisos de DoorDash y de quien lleve el pedido (TCPA, plan §2.6); con la regla de Drive es obligatorio
  // Porción C (regla 13b) · Lo que la pantalla enseñó: el envío, el total y lo que se retiene con tarjeta (el total más el 10 % de lo que va por peso). Solo se COMPARA; lo
  // que se cobra lo calcula el servidor. Una app de antes no lo manda (sin el campo) y sigue como siempre; si viene, tiene que ser exacto.
  visto?: VistoMerc;
  anteriores?: string[];  // las claves de los envíos que se quedaron sin respuesta: si uno ya es un pedido, se va a ese
  anterior?: string;      // la clave del intento anterior cuando el monto cambió (la pantalla manda otra clave): su verificación del banco se suelta
  regla: string | null;   // BO · qué regla de cargos vio en pantalla (null = la de fábrica); ningún monto. Con tarjeta es obligatoria (falta = no se cobra)
  edad?: string };        // 9al-5 · la fecha de nacimiento, SOLO «AAAA-MM-DD», cuando la respuesta pidió la edad (edad: true). No se guarda (F3)
export async function crearPedidoMercado(userId: string, p: MercIn, entorno: string): Promise<ResM> {
  if (!p || typeof p.negocio !== "string" || !/^[a-z0-9-]{1,80}$/.test(p.negocio)) return no("Ese mercado no existe.", "That market does not exist.");
  if (typeof p.clave !== "string" || !UUID.test(p.clave)) return no("No se pudo enviar. Prueba de nuevo.", "Could not send. Try again.");
  const lineas = Array.isArray(p.lineas) ? p.lineas.slice(0, 31) : [];
  if (!lineas.length) return no("Tu pedido está vacío.", "Your order is empty.");
  if (lineas.length > 30) return no("Tu pedido tiene demasiadas líneas.", "Your order has too many lines.");
  const modo = p.modo === "delivery" ? "delivery" : "pickup", sub = ["call", "similar", "no"].includes(p.sub) ? p.sub : "call";
  const dia = p.dia === "man" ? "man" : "hoy", hora = String(p.hora ?? "");
  if (!/^\d{2}:\d{2}$/.test(hora)) return no("Elige la hora.", "Pick the time.");
  const nG = notaLinea(p.nota); // la nota general, con la misma regla que la de cada línea
  if (!nG.ok) return no(nG.msg.es, nG.msg.en);
  const nota = nG.nota ?? "";
  const notas: (string | null)[] = [];
  for (const [n, l] of lineas.entries()) { const x = notaLinea(l?.nota); if (!x.ok) return { ...no(x.msg.es, x.msg.en), opciones: { linea: n, item: String(l?.item ?? "") } }; notas.push(x.nota); }
  const conTarjeta = p.pago?.tipo === "tarjeta";
  const pm = conTarjeta && typeof p.pago?.pm === "string" && /^pm_[A-Za-z0-9_]{3,80}$/.test(p.pago.pm) ? p.pago.pm : null;
  if (conTarjeta && !pm) return { ...no("Elige con qué tarjeta pagas.", "Choose the card you pay with."), tarjeta: true };
  if (!conTarjeta && modo === "delivery") return no("El envío se paga con tarjeta. Para pagar en el mercado, elige recogerlo.", "Delivery is paid by card. To pay at the market, choose pickup.");
  const T = conTarjeta ? await tarjetaDe(p.negocio) : null;
  if (conTarjeta && !T?.on) return { ...no("Este mercado no está cobrando con tarjeta ahora. Elige pagar en el mercado.", "This market is not taking cards right now. Choose to pay at the market."), tarjeta: true };
  await vencerMercado({ negocio: p.negocio });
  // 9al-5 (plan alcohol §4.2) · La edad, si la pantalla la manda: se declara ANTES del pedido (su propia transacción; la fecha se olvida). Con «menor», el
  // alcohol sale del carrito y lo demás se puede pedir.
  const edad = await edadAlPedir(userId, p.edad, p.negocio, lineas.map((l) => String(l?.item ?? "")));
  if (edad && !edad.ok) return { ...no(edad.msg.es, edad.msg.en), edad: true };
  if (edad?.resultado === "menor") return { ...no(edad.msg?.es ?? "", edad.msg?.en ?? ""), alcohol: { motivo: "edad", items: edad.alcohol } };
  const c = await db().connect();
  const gd = guardia(c);
  try {
    await c.query("begin");
    await ponerAcceso(c, { usuario: userId }); // quién pide, como en comida (lib/pedir.ts)
    await c.query(`select pg_advisory_xact_lock(hashtext('pedido:' || $1))`, [p.negocio]);
    const ya = (await c.query<{ number: string }>(`select number from operations where user_id = $1 and client_key = $2`, [userId, p.clave])).rows[0];
    if (ya) { await c.query("rollback"); return { ok: true, numero: ya.number }; }
    // 23 dic · Un envío anterior que se quedó sin respuesta (sin señal) sí pudo ser un pedido: si lo fue, la persona va a ese; nunca nace un segundo con otro monto.
    const antes = await pedidoDeOtroIntento(c, userId, p.clave, p.anteriores);
    if (antes) { await c.query("rollback"); return { ok: true, numero: antes }; }
    { const cb = await llaveCambiada(c, userId, p.clave, "mercado", p.negocio); if (cb) { await c.query("rollback"); return no(cb.es, cb.en); } } // Seguridad · S-65
    // Regla 13b · El monto cambió y la pantalla manda otra clave: lo que el banco verificó para el intento anterior se suelta (como en comida, lib/pedir.ts).
    if (typeof p.anterior === "string" && UUID.test(p.anterior) && p.anterior !== p.clave) await soltarVerificacionVieja(c, userId, p.anterior);
    const b = await base(c, p.negocio);
    if (!b || b.cat !== "NEG-MERC" || !(b.mods ?? []).includes("pedidos") || (b.off ?? {}).menu || (b.off ?? {}).pedidos) { await c.query("rollback"); return no("Este mercado no toma pedidos en To’Latino.", "This market does not take To’Latino orders."); }
    if (modo === "pickup" ? !b.pickup : !b.delivery && !b.sin_punto) { await c.query("rollback"); return modo === "pickup" ? no("Este mercado no tiene para recoger ahora.", "This market has no pickup now.") : no("Este mercado no hace envíos ahora. Elige recogerlo.", "This market is not delivering now. Choose pickup."); }
    const paro = paroMercado(b);
    if (paro) { await c.query("rollback"); return no(`${paro.t.es}. ${paro.s.es}`, `${paro.t.en}. ${paro.s.en}`); }
    // Techo Free: los pedidos del mes que cuentan (Pro, sin techo).
    const tope = await topePersona(c, userId, { id: b.id, name: b.name }, "market_order", { conDeposito: conTarjeta }); // negocio → persona → pagos → operaciones
    if (tope) { await c.query("rollback"); return { ok: false, msg: tope }; }
    if (b.plan !== "pro") { const t = await topeFree(c, b.id, b.mes, "market_order"); if (t.usados >= t.cap) { await c.query("rollback"); return no("Este mercado no toma más pedidos en línea este mes. Ve directo.", "This market takes no more online orders this month. Walk in."); } }
    const rs = (await c.query<{ slot_cap: number }>(`select slot_cap from retail_settings where business_id = $1`, [b.id])).rows[0];
    const D = await franjas(c, b.id, rs?.slot_cap ?? 6, b.busy_min), d = D.find((x) => x.k === dia)!, fr = (modo === "pickup" ? d.pk : d.dl).find((x) => x.v === hora);
    if (!fr) { await c.query("rollback"); return no("Esa hora ya no está. Elige otra.", "That time is no longer available. Pick another."); }
    if (fr.lleno) { await c.query("rollback"); return no("Esa franja ya está llena. Elige otra hora.", "That slot is full. Pick another time."); }
    // Productos: precio, impuesto y si se puede pedir los decide el servidor (lo que vino del teléfono solo dice cuál y cuánto).
    const ids = [...new Set(lineas.map((l) => String(l?.item ?? "")).filter((x) => ID.test(x)))];
    const I = (await c.query<{ id: string; name: Bi; cents: number; k: string; tax: number | null; puede: boolean; g: unknown; stk: string; left: number; caja: boolean }>(
      `select i.id::text, i.name, coalesce(oferta_precio(i.id, $4::uuid), i.price_cents) as cents, coalesce(i.shop_kind, 'unid') as k, tasa_articulo_o_nula(i.id, (select nb.city_id from businesses nb where nb.id = i.business_id))::float as tax, i.stock_mode as stk, ${QUEDAN_SQL("i", "$3")} as left,
              (i.sell and not i.in_store_only and ${alcoholOkSql("i")} and i.status = 'live' and not ${AGOTADO_SQL("i", "$3")}) as puede,
              ${GRUPOS_MERC_SQL("i")} as g, exists (select 1 from item_mayoreo im where im.item_id = i.id and im.enabled) as caja
         from items i ${VENTA_NEGOCIO_SQL("$1")} where i.business_id = $1 and i.module = 'shop' and i.removed_at is null and ${CONTROL_OK("i")} and i.id = any($2::bigint[]) for update of i`, [b.id, ids, b.tz, userId])).rows;
    const L: { it: (typeof I)[number]; q: number; peso: boolean; unit: number; tot: number; tax: number /* su tasa en %; nunca nula */; imp: number /* su impuesto, redondeado por línea */; ops: ElegidaMerc[]; nota: string | null }[] = [];
    const cuenta = new Map<string, number>(); // P-1 · lo pedido de cada artículo con existencias, sumando todas sus líneas
    for (const [n, l] of lineas.entries()) {
      const it = I.find((x) => x.id === String(l?.item ?? ""));
      if (!it) { await c.query("rollback"); return no("Un producto de tu pedido ya no está. Revisa tu pedido.", "A product in your order is no longer available. Check your order."); }
      // Porción C (regla 12) · Sin tasa no se vende: se dice cuál, y nunca se cuenta como 0.
      if (it.tax === null) { await c.query("rollback"); const t = sinTasa(it.name); return no(t.es, t.en); }
      if (it.caja) { await c.query("rollback"); return no(`«${it.name.es}» ahora se vende por caja: quítalo de este pedido y pídelo al por mayor.`, `“${it.name.en || it.name.es}” is now sold by the case: remove it from this order and order it wholesale.`); }
      const G = gruposMerc(it.g);
      if (!it.puede || sinOpciones(G)) { await c.query("rollback"); return no(`«${it.name.es}» no se puede pedir ahora. Quítalo de tu pedido.`, `“${it.name.en || it.name.es}” cannot be ordered now. Remove it from your order.`); }
      const q = Number(l.q);
      if (!(QTY_MERC[it.k] ?? QTY_MERC.unid!).includes(q)) { await c.query("rollback"); return no(`Revisa la cantidad de «${it.name.es}».`, `Check the quantity of “${it.name.en || it.name.es}”.`); }
      const E = elegirOpciones(it.name, G, l);
      if (!E.ok) { await c.query("rollback"); return { ...no(E.msg.es, E.msg.en), opciones: { linea: n, item: it.id } }; }
      const peso = it.k === "peso";
      if (!peso && it.stk !== "none") cuenta.set(it.id, (cuenta.get(it.id) ?? 0) + q);
      if (it.left < (cuenta.get(it.id) ?? 0)) { await c.query("rollback"); return no(`«${it.name.es}»: solo quedan ${it.left}.`, `“${it.name.en || it.name.es}”: only ${it.left} left.`); }
      const unit = it.cents + E.extra;
      const imp = impuestoDeLinea(unit * q, it.tax);
      if (imp === null) throw new Error("mercado: una línea sin tasa llegó a la cuenta"); // no pasa: se rechazó arriba
      L.push({ it, q, peso, unit, tot: unit * q, tax: it.tax, imp, ops: E.ops, nota: notas[n] ?? null });
    }
    const subt = L.reduce((a, x) => a + x.tot, 0), tax = L.reduce((a, x) => a + x.imp, 0);
    const pesoT = L.filter((x) => x.peso).reduce((a, x) => a + x.tot + x.imp, 0);
    let envio = 0, to: Record<string, unknown> | null = null;
    let RD: Awaited<ReturnType<typeof reglaDriveDe>> = null;
    if (modo === "delivery") {
      const falta = sinEnvioMerc({ delivery: true, tarjeta: conTarjeta && !!T?.on, punto: b.lat != null }); // la misma regla que la página
      if (falta) { await c.query("rollback"); return falta === "punto" ? no(...SIN_PUNTO) : no("El envío se paga con tarjeta. Para pagar en el mercado, elige recogerlo.", "Delivery is paid by card. To pay at the market, choose pickup."); }
      const dir = await dirEntrega(c, userId, b.id, b.zone_mi, typeof p.direccion === "string" && UUID.test(p.direccion) ? p.direccion : null);
      if (!dir) { await c.query("rollback"); return no("Agrega la dirección a donde te lo llevan.", "Add the address to deliver to."); }
      if (dir.mi == null) { await c.query("rollback"); return no("No encontramos tu dirección en el mapa. Revisa la calle en Mis direcciones, o elige recogerlo.", "We couldn't find your address on the map. Check it in My addresses, or choose pickup."); }
      if (!dir.dentro) { await c.query("rollback"); return no(`Tu dirección queda a ${dir.mi} mi y el mercado lleva hasta ${b.zone_mi} mi. Elige recogerlo.`, `Your address is ${dir.mi} mi away and the market delivers up to ${b.zone_mi} mi. Choose pickup.`); }
      if (b.min_order_cents && subt < b.min_order_cents) { await c.query("rollback"); return no(`El envío pide un mínimo de ${money(b.min_order_cents)}: te faltan ${money(b.min_order_cents - subt)}.`, `Delivery needs a ${money(b.min_order_cents)} minimum: add ${money(b.min_order_cents - subt)}.`); }
      envio = b.free_over_cents && subt >= b.free_over_cents ? 0 : b.fee_cents;
      // 9dd-3 · Con DoorDash Drive encendido para este mercado (regla del negocio, «reparto.drive» en su ciudad), el envío es el de la regla, congelado.
      let R0 = await reglaDriveDe(c, b.id, b.city);
      // 9dd-4 (§5) · driveSePuede con el carrito: lo que DoorDash no lleva nunca toma la regla de Drive; sin equipo propio, solo pickup con el motivo.
      if (R0 && conTarjeta) {
        const DD = await import("./drive-despacho"), car = { negocio: b.id, sub: subt, millas: dir.mi, articulos: L.map((x) => x.it.id), libras: L.reduce((a, x) => a + (x.peso ? x.q : 0), 0) };
        const pd = await DD.driveSePuede(c, car), sp = await DD.soloPickupDrive(c, car, pd);
        if (sp) { await c.query("rollback"); return no(sp.es, sp.en); }
        if (!pd.ok) R0 = null;
      }
      if (pedidoParaDrive(R0, subt, dir.mi, conTarjeta && !!T?.cuenta && !!pm)) { RD = R0; envio = cargoDrive(RD, subt); }
      to = { label: dir.label, street: dir.street, apt: dir.apt, zip: dir.zip, mi: dir.mi, addressId: dir.id };
    }
    // 9al-5 (BQ, plan alcohol §4.5) · LA decisión del alcohol, ANTES de retener, con la franja elegida como hora del pedido (la base: alcohol_puede_vender).
    // Sin alcohol, nada cambia. La base lo vuelve a exigir al confirmar.
    const AL = await decidirAlcohol(c, { negocio: b.id, userId, lineas: L.map((x) => ({ item: x.it.id, q: x.q })), modo, pago: conTarjeta ? "tarjeta" : "local",
      direccion: typeof to?.addressId === "string" ? to.addressId : null, cuando: { fecha: d.f, min: Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3, 5)), tz: b.tz } });
    if (!AL.ok) { await c.query("rollback"); return { ...no(AL.msg.es, AL.msg.en), alcohol: { motivo: AL.motivo, items: AL.items, dato: datoPublico(AL.dato) }, ...(AL.motivo === "edad" ? { edad: true as const } : {}) }; }
    const conAlcohol = AL.alcohol;
    // BO · Cargo de servicio y pedido pequeño: solo con tarjeta, sobre el subtotal estimado, con la regla que rige en la ciudad; se congelan al pedir (el peso
    // real no los mueve; si al final no se vende nada, no se cobran: totales). Van enteros a To'Latino dentro del application_fee.
    const RC = await reglaCargos(c, b.city);
    // Con tarjeta, la regla que vio es OBLIGATORIA: sin ella (pantalla vieja en caché, otro cliente) no se sabe qué total vio y no se cobra (BO · B1).
    if (conTarjeta && !reglaVistaVale(p.regla, RC.regla)) { await c.query("rollback"); return { ...no("El cargo de servicio cambió. Revisa el total antes de enviar.", "The service fee changed. Check the total before you place the order."), cargos: true }; }
    if (!reglaDriveVistaVale(p.reglaEntrega, RD ? claveDrive(RD) : null)) { await c.query("rollback"); return { ...no("El cargo de entrega cambió. Revisa el total antes de enviar.", "The delivery fee changed. Check the total before you place the order."), cargos: true }; }
    // 9dd-7 (plan §2.6) · Con la regla de Drive, el cliente tiene que haber aceptado los avisos de DoorDash y del Dasher ANTES de retener (queda anotado con el pedido).
    if (RD && p.avisosDrive !== true) { await c.query("rollback"); return no("Para que DoorDash pueda llevarlo, acepta recibir sus avisos de entrega.", "So DoorDash can deliver it, accept its delivery messages."); }
    const K = cargosDe(RC, subt, conTarjeta);
    const est = subt + tax + envio + K.servicio + K.pequeno, retener = est + Math.round(pesoT * 0.1);
    // Regla 13b · Si el precio, el envío o el impuesto cambiaron entre la pantalla y el envío, no se envía ni se retiene nada: se dice el monto nuevo y la pantalla lo trae
    // antes de enviar otra vez (cargos: true). Lo mismo que comida (lib/pedir.ts).
    // Seguridad · S-48 (Mercados) · Lo que vio es obligatorio: sin eso no se envía. Si bajó, se retiene lo de ahora (lo menor) y se dice.
    const V = (p.visto && typeof p.visto === "object" ? p.visto : {}) as Partial<VistoMerc>;
    const vio = montoVisto({ total: V.total, deposito: V.retener }, { total: est, ...(conTarjeta ? { deposito: retener } : {}) }, { deposito: { es: "se retienen", en: "the hold is" } });
    if (!vio.vale) { await c.query("rollback"); return { ok: false, msg: vio.msg, cargos: true, vigente: vio.vigente }; }
    const num = `M-${(await c.query<{ n: string }>(`select nextval('market_seq')::text as n`)).rows[0]!.n}`;
    let ret: Awaited<ReturnType<typeof retenerPedido>> | null = null;
    if (conTarjeta && T?.cuenta && pm) {
      // 9al-3/9al-5 · Con alcohol, el cobro sale a nombre del negocio (retenerPedido lee su cuenta; la base lo exige: 0441).
      ret = await retenerPedido({ negocio: b.id, cuenta: T.cuenta, clave: p.clave, total: retener, subtotal: subt, pm, userId, numero: num, tipo: "merc", alcohol: conAlcohol, regla: RC.regla, cargos: K.servicio + K.pequeno }, c);
      if (!ret.ok) { await c.query("rollback"); return { ...no(ret.mensaje.es, ret.mensaje.en), ...(noEstaGuardada(ret.codigo) ? {} : { tarjeta: true }) }; }
      const suya: Retenida = { pi: ret.pi, que: { es: "Pedido del mercado (se retuvo y no se guardó)", en: "Market order (held and not saved)" }, monto: retener, persona: userId, negocio: b.id, ciudad: b.city, llave: ret.llave };
      if (ret.estado === "accion") {
        // 9k · 3-D Secure: la hoja verifica y la pantalla vuelve a enviar con la misma clave (la retención verificada se reusa).
        await c.query("rollback");
        const v = (await import("./pagos/verificacion")).pideVerificar(ret);
        if (v) return { ...no("Tu banco pide confirmar que eres tú. Confírmalo y seguimos; no se cobró nada todavía.", "Your bank asks you to confirm it is you. Confirm it and we continue; nothing was charged yet."), tarjeta: true, ...v };
        await soltarSuelta(ret.pi, suya); return { ...no("Tu banco pide una verificación extra. Prueba con otra tarjeta o paga en el mercado.", "Your bank asks for an extra verification. Try another card or pay at the market."), tarjeta: true };
      }
      await gd.tomar(suya);
    }
    const fecha = d.f, min = Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3, 5));
    const op = (await c.query<{ id: string }>(
      `insert into operations (number, kind, city_id, business_id, user_id, status, stage, mode, scheduled_at, ready_at, customer_note, subtotal_cents, tax_cents, total_cents,
                               pay_mode, respond_by, answer_from, free_quota_month, client_key, is_test, details, delivery_cents, service_fee_cents, small_order_fee_cents, margin_rule_id,
                               alcohol, alcohol_license_id, alcohol_rule_id, alcohol_ml)
       select $1, 'market_order', $2, $3, $4, 'pending', 'sent', $5, ($6::date + make_interval(mins => $7::int)) at time zone $8, ($6::date + make_interval(mins => $7::int)) at time zone $8,
               nullif($9, ''), $10, $11, $12, $13, pn.vence, pn.abre, $14, $15, $16, $17::jsonb, $18, $19, $20, $21::bigint, $22, $23::bigint, $24::bigint, $25::jsonb
         from plazo_negocio($3, now(), ${PEDIDO_MIN}, ${EN("$6", "$7", "$8")} - interval '15 minutes') pn returning id::text`,
      [num, b.city, b.id, userId, modo, fecha, min, b.tz, nota, subt, tax, est, ret?.ok ? "app" : "local", b.plan === "pro" ? null : b.mes, p.clave, entorno !== "produccion",
        JSON.stringify({ sub, est_cents: est, hold_est_cents: ret?.ok ? retener : 0, ...(modo === "delivery" ? { to, window_end: hm(min + 60), ...(RD ? { avisosDrive: { aceptoEn: new Date().toISOString() } } : {}) } : {}) }), envio,
        ret?.ok ? K.servicio : 0, ret?.ok ? K.pequeno : 0, ret?.ok ? RC.regla : null,
        // 9al-5 · alcohol EN EL INSERT (un update después choca con operations_alcohol_vendedor y operations_alcohol_edad), con la licencia, la regla y lo que
        // suma por clase (congelado: no retroactivo).
        conAlcohol, AL.ok && AL.alcohol ? AL.licencia : null, AL.ok && AL.alcohol ? AL.regla : null, AL.ok && AL.alcohol ? JSON.stringify(AL.ml) : null])).rows[0]!;
    if (RD && ret?.ok) await congelarDrive(c, op.id, RD);
    if (ret?.ok) await registrarRetencion(c, { opId: op.id, userId, negocio: b.id, city: b.city, total: retener, comision: ret.comision, servicio: ret.servicio, r: ret, pm: pm ?? undefined });
    for (const x of L) {
      await c.query(`insert into operation_lines (operation_id, item_id, name, qty, unit_price_cents, line_total_cents, tax_pct, tax_pct_exact, options, weight_est, instructions) values ($1, $2, $3::jsonb, $4, $5, $6, round($7::numeric, 2), $7::numeric, $8::jsonb, $9, $10)`,
        [op.id, x.it.id, JSON.stringify({ es: x.it.name.es, en: x.it.name.en || x.it.name.es }), x.peso ? 1 : x.q, x.unit, x.tot, x.tax, JSON.stringify(x.ops), x.peso ? x.q : null, x.nota]);
    }
    // Una vez por artículo, desde lo que quedaba hoy (la «cuenta del día» que ya pasó vuelve a su número, como en Comida).
    for (const [id, q] of cuenta) await c.query(
      `update items set stock_left = greatest(0, $2::int - $3::int), stock_day = case when stock_mode = 'day' then (now() at time zone $4 - interval '6 hours')::date else stock_day end, updated_at = now() where id = $1::bigint`,
      [id, I.find((x) => x.id === id)?.left ?? 0, q, b.tz]);
    await c.query(`insert into operation_events (operation_id, kind, actor, actor_id, note) values ($1, 'sent', 'user', $2, $3::jsonb)`, [op.id, userId,
      JSON.stringify(ret?.ok ? { es: `Se retuvieron ${money(retener)} (estimado + 10 % de lo que va por peso)`, en: `${money(retener)} held (estimate + 10% of by-weight items)` } : { es: "Paga en el mercado al recoger", en: "Pays at the market at pickup" })]);
    await cerrarLlave(c, userId, p.clave, "mercado", p.negocio, { numero: num }); // Seguridad · S-65
    await gd.guardar();
    await avisar(num, "biz_merc", { modo: modo === "delivery" ? { es: "envío", en: "delivery" } : { es: "recoger", en: "pickup" }, cuando: { es: `${dia === "hoy" ? "hoy" : "mañana"} ${fr.l}`, en: `${dia === "hoy" ? "today" : "tomorrow"} ${fr.l}` }, n: String(L.length) });
    return { ok: true, numero: num, ...(vio.bajo ? { mensaje: { es: `El precio bajó: ahora ${conTarjeta ? "se retienen" : "son"} ${money(conTarjeta ? retener : est)}.`, en: `The price went down: ${conTarjeta ? "the hold is" : "it is"} now ${money(conTarjeta ? retener : est)}.` } } : {}) };
  } catch (e) {
    await gd.fallo();
    const fuera = textoParteFuera(e, "cliente"); // Decisión DE · la base no deja nacer el pedido (operations_partes); lo retenido ya se soltó
    if (fuera) return { ok: false, msg: fuera };
    // 9al-5 · Lo que la base vuelve a exigir al confirmar (alc_venta, alc_edad, alc_licencia…) es un «no» con su texto ES/EN, no un error 500.
    const A = errorAlcohol(e);
    if (A) return { ...no(A.es, A.en), alcohol: { motivo: A.motivo, items: [] } };
    throw e;
  } finally { c.release(); }
}

/* 9dd-3 · DoorDash ENTREGÓ un envío del mercado (lib/drive-despacho.ts, al leer «delivered» de la API): se cierra el pedido y se cobra lo real aquí, como al
   «Entregado» del repartidor (nunca más de lo retenido; idempotente: un pedido ya cerrado no se vuelve a cerrar ni a cobrar; si la pasarela falla,
   repararMercado lo reintenta). true = lo cerró esta llamada. */
export async function entregadoPorDoorDash(opId: string): Promise<boolean> {
  const u = await db().query(`update operations set status = 'done', stage = 'delivered', status_detail = 'done', done_at = now(), updated_at = now()
                               where id = $1::bigint and kind = 'market_order' and mode = 'delivery' and status = 'confirmed' and driver_id is null
                                 and exists (select 1 from drive_deliveries d where d.operation_id = $1::bigint and d.status = 'delivered')`, [opId]);
  if (!u.rowCount) return false;
  await db().query(`insert into operation_events (operation_id, kind, actor, note) values ($1::bigint, 'delivered', 'system', $2::jsonb)`, [opId, JSON.stringify({ es: "Entregado por DoorDash", en: "Delivered by DoorDash" })]);
  await liquidarMercado(opId).catch(() => undefined);
  return true;
}

/* 9dd-10 · DoorDash DEVOLVIÓ a la tienda un envío del mercado (return_to_pickup; lib/drive-despacho.ts, al leer «returned» de la API): el pedido se cierra
   como devuelto (status_detail 'devuelto', nunca «Entregado») y se cobra lo real como en la culpa del cliente (plan §4.8, BO #4: no se le devuelve el pedido
   ni la entrega; Ayuda puede devolver después). Idempotente (un pedido ya cerrado no se vuelve a cerrar ni a cobrar; si la pasarela falla, repararMercado
   lo reintenta). Así el cierre del dinero de DoorDash (cerrarDrive «culpa_cliente») encuentra su cobro. true = lo cerró esta llamada. */
export async function devueltoPorDoorDash(opId: string): Promise<boolean> {
  // MER-0b · El cierre y su evento, en la misma transacción; los dos avisos, con su candado: si el proceso se corta a la mitad, la próxima lectura los termina.
  const cerro = await tx(async (c) => {
    const u = await c.query(`update operations set status = 'done', status_detail = 'devuelto', done_at = now(), updated_at = now()
                               where id = $1::bigint and kind = 'market_order' and mode = 'delivery' and status = 'confirmed' and driver_id is null
                                 and exists (select 1 from drive_deliveries d where d.operation_id = $1::bigint and d.status = 'returned')`, [opId]);
    if (u.rowCount) await c.query(`insert into operation_events (operation_id, kind, actor, note) values ($1::bigint, 'drive_returned', 'system', $2::jsonb)`,
      [opId, JSON.stringify({ es: "DoorDash no pudo entregarlo y lo devolvió a la tienda", en: "DoorDash could not deliver it and returned it to the store" })]);
    return !!u.rowCount;
  });
  // Los avisos (0437, como DoorDash e Instacart «no pudimos entregar»): al cliente, qué pasó y que se cobra lo preparado (el monto llega en merc_cobrado, al
  // cobrar); al negocio, que vuelve a su tienda.
  const p = (await db().query<{ num: string; reciente: boolean }>(`select o.number as num, o.done_at > now() - interval '2 days' as reciente from operations o where o.id = $1::bigint and o.kind = 'market_order' and o.status = 'done' and o.status_detail = 'devuelto'`, [opId])).rows[0];
  if (!p) return cerro; // no quedó cerrado como devuelto (lo lleva otro, o ya se entregó o canceló): aquí no se cobra nada
  const n = p.num;
  if (p.reciente) {
    await unaVezAviso(`merc_devuelto:${opId}`, async () => { await avisar(n, "merc_devuelto", {}); });
    await unaVezAviso(`biz_merc_devuelto:${opId}`, async () => { await avisar(n, "biz_merc_devuelto", {}); });
  }
  // También en la vuelta siguiente, si el proceso se cortó entre cerrar y cobrar: es idempotente.
  await liquidarMercado(opId).catch(() => undefined);
  return cerro;
}

/* Un aviso que sale una sola vez aunque el proceso se corte: el candado se toma al salir y se devuelve si no salió. */
async function unaVezAviso(llave: string, f: () => Promise<unknown>) {
  if (!(await db().query(`insert into notif_once (key) values ($1) on conflict do nothing`, [llave])).rowCount) return;
  await f().catch(() => db().query(`delete from notif_once where key = $1`, [llave]).catch(() => undefined));
}

/* ── Totales (siempre de la base) ── */
/* 9n-4 · mas: lo que el peso real pasa lo retenido (sin el OK del cliente no se cobra ni se marca listo); extra: lo que se retuvo con ese OK.
   MER-0a · Lo soltado ya no es retenido (ret, extra). Una retención de más que no alcanza no se suma: se suelta y se retiene la que sí, así que `mas` es entero. */
export type Totales = { est: number; real: number; sub: number; tax: number; envio: number; ret: number;
  /* BO, DF · El cargo de servicio y el de pedido pequeño (solo con tarjeta) sobre lo que de verdad se recibe: el menor entre el que vio al pedir y la misma cuenta
     con la regla de ese pedido (la base: cargos_de_lo_recibido, 0557). Nunca suben. Ya cobrado: los que se cobraron (payments.service_cents). */
  servicio: number; pequeno: number; regla: string | null; cobrado: number; liberado: number; tarjeta: string | null; pendiente: boolean; noSale: boolean /* el banco ya no deja cobrar lo que sigue retenido en el libro */; extra: number; mas: number;
  /* 9v (sexta tanda) · Lo que sigue retenido en la tarjeta y lo devuelto de lo cobrado (la pantalla de un pedido que no se dio dice lo que pasó). */
  retenido: number; devuelto: number; caida: boolean; // el banco ya soltó la primera retención: hace falta otra tarjeta
  /* MER-0a · Lo de más ya soltado en la base que la pasarela todavía no soltó, y lo retenido de más que sigue vivo. */
  soltando: number; viva: number };
export { totales as totalesDe };
async function totales(c: Q, opId: string): Promise<Totales> {
  const r = (await c.query<{ svc: number; peq: number; vioSvc: number; vioPeq: number; anotado: number; regla: string | null; est: number; sub: number; tax: number; envio: number; ret: number; xtra: number; xviva: number; cob: number; lib: number; tarjeta: string | null; pend: boolean; nosale: boolean; sigue: number; sol: number; dev: number; caida: boolean }>(
    `select z.*, k.servicio as svc, k.pequeno as peq from (
     select coalesce((o.details->>'est_cents')::int, o.total_cents) as est, coalesce(sum(l.final_cents), 0)::int as sub, coalesce(sum(round(l.final_cents * tasa_de_linea(l) / 100)), 0)::int as tax,
            coalesce(o.delivery_cents, 0) as envio, o.service_fee_cents as "vioSvc", o.small_order_fee_cents as "vioPeq", o.margin_rule_id::text as regla,
            (select coalesce(sum(y.service_cents), 0)::int from payments y where y.operation_id = o.id and y.kind in ('full', 'extra') and y.status in ('captured', 'partially_refunded', 'refunded')) as anotado,
            (select coalesce(sum(p.held_cents), 0)::int from payments p where p.operation_id = o.id and p.kind in ('full', 'extra') and p.status <> 'released') as ret,
            (select coalesce(sum(p.held_cents), 0)::int from payments p where p.operation_id = o.id and p.kind = 'extra' and p.status <> 'released') as xtra,
            (select coalesce(sum(p.held_cents), 0)::int from payments p where p.operation_id = o.id and p.kind = 'extra' and p.status = 'held') as xviva,
            (select coalesce(sum(p.amount_cents), 0)::int from payments p where p.operation_id = o.id and p.kind in ('full', 'extra') and p.status in ('captured', 'partially_refunded', 'refunded')) as cob,
            (select coalesce(sum(case when p.status = 'released' then case when p.failure_code = 'soltar' then 0 else p.held_cents end when p.status in ('captured', 'partially_refunded', 'refunded') then p.held_cents - p.amount_cents else 0 end), 0)::int from payments p where p.operation_id = o.id and p.kind in ('full', 'extra')) as lib,
            (select case when p.card_last4 is null then null else upper(coalesce(p.card_brand, '')) || ' ·· ' || p.card_last4 end from payments p where p.operation_id = o.id and p.kind = 'full' limit 1) as tarjeta,
            exists (select 1 from payments p where p.operation_id = o.id and p.kind in ('full', 'extra') and p.status = 'held') as pend,
            exists (select 1 from payments p where p.operation_id = o.id and p.kind in ('full', 'extra') and p.status = 'held' and p.failure_code = any($2::text[])) as nosale,
            (select coalesce(sum(p.held_cents), 0)::int from payments p where p.operation_id = o.id and p.kind in ('full', 'extra') and p.status = 'held') as sigue,
            (select coalesce(sum(p.held_cents), 0)::int from payments p where p.operation_id = o.id and p.kind = 'extra' and p.status = 'released' and p.failure_code = 'soltar') as sol,
            (select coalesce(sum(p.refunded_cents), 0)::int from payments p where p.operation_id = o.id and p.kind in ('full', 'extra')) as dev, ${CAIDA_SQL} as caida
       from operations o left join operation_lines l on l.operation_id = o.id where o.id = $1::bigint group by o.id) z cross join lateral cargos_de_lo_recibido(z.regla::bigint, z."vioSvc", z."vioPeq", z.sub) k`, [opId, [...CAPTURA_TERMINAL]])).rows[0]!;
  // Ya cobrado, la cuenta no se vuelve a hacer: los cargos son los que se anotaron con el cobro. Sin nada recibido no se cobra nada: tampoco el envío.
  const cerrado = r.cob > 0 && !r.pend, igual = !cerrado || r.anotado === r.svc + r.peq;
  const servicio = igual ? r.svc : Math.min(r.vioSvc, r.anotado), pequeno = igual ? r.peq : Math.min(r.vioPeq, r.anotado - servicio), envio = r.sub > 0 || cerrado ? r.envio : 0;
  if (r.svc == null || r.peq == null) throw new Error(`mercado: el pedido ${opId} no encuentra su regla de cargos`); // nunca cobrar sin saber el cargo
  const real = r.sub + r.tax + envio + servicio + pequeno;
  return { est: r.est, real, sub: r.sub, tax: r.tax, envio, servicio, pequeno, regla: r.regla, ret: r.ret, cobrado: r.cob, liberado: r.lib, tarjeta: r.tarjeta, pendiente: r.pend, noSale: r.nosale, extra: r.xtra, mas: r.ret > 0 && real > r.ret ? real - (r.ret - r.xviva) : 0, retenido: r.sigue, soltando: r.sol, viva: r.xviva, devuelto: r.dev, caida: r.caida };
}

/* ── Cobrar lo real y liberar el resto (idempotente; repararMercado reintenta si la pasarela falla) ──
   9n-4 · Con el OK por más hay dos retenciones (la primera, «full», y la del OK, «extra»): se cobra de la primera hasta lo que tiene y lo que falta
   de la segunda; lo que sobra de cada una se libera. Nunca más de lo retenido. La comisión (solo sobre lo vendido) se reparte en proporción. */
/* Seguridad · S-02 · quien: quién pide (los cobros tienen RLS: sin declarar se leería «nada retenido» y no se cobraría). El cliente que aprueba el peso, el
   negocio que da el paso o repara; sin nadie con acceso a los cobros (el repartidor, DoorDash), el sistema. */
export async function liquidarMercado(opId: string, quien: Acceso = { sistema: "liquidar-mercado" }): Promise<{ cobrado: number; liberado: number }> {
  // A-1 · Solo cobra si el pedido, leído bajo candado, todavía se cobra (SE_COBRA). La pasarela va fuera de la transacción: si alguien lo cancela justo
  // después, lo cobrado se devuelve entero (al final y, si el proceso muere, repararMercado).
  const ini = await txAcceso(quien, async (c) => {
    const { o, P: T } = await tomarCobros(c, opId), P = [...T.filter((p) => p.kind === "full"), ...T.filter((p) => p.kind !== "full")].filter((p) => p.st === "held");
    if (!o || !P.length || !SE_COBRA(o)) return null;
    // Nadie abrió: lo que ya volvió de un cobro que el equipo había revisado no cuenta para el viaje; lo que falte sale de los demás.
    const revisa = NADIE_ABRIO(o) ? await revisadosDeNadie(c, opId) : new Map<string, number>(), vuelto = T.reduce((s, p) => s + (revisa.has(p.id) ? p.amt - revisa.get(p.id)! : 0), 0);
    const T1 = await totales(c, opId), T0 = { ...T1, cobrado: Math.max(0, T1.cobrado - vuelto) }, nadie = NADIE_ABRIO(o);
    return { num: o.num, P, nadie, tope: o.tope, t: nadie ? soloElViaje(T0, o.viaje) : T0 };
  });
  if (!ini) return { cobrado: 0, liberado: 0 };
  const { P, t, num, nadie, tope } = ini;
  // Lo ya cobrado de esta orden (un reintento después de una captura a medias) cuenta: nunca se cobra dos veces lo mismo.
  // MER-0a · Lo que se cobra en total: lo real, nunca más de lo retenido vivo ni de lo que la persona aprobó (approved_total; sin él, sin ese tope).
  const sobre = Math.min(t.real, t.retenido + t.cobrado, tope ?? t.real);
  let resto = Math.max(0, sobre - t.cobrado);
  // BO, DF · La comisión con la regla que el pedido congeló (comisionDeRegla) + los cargos del cliente sobre lo que recibe (totales; enteros a To'Latino).
  // Con una de las dos retenciones ya cobrada (un reintento), la comisión y los cargos que ya quedaron anotados en ella cuentan: el pedido lleva los suyos una vez.
  const ya = t.cobrado > 0 ? (await qAcceso<{ fee: number; svc: number }>(quien, `select coalesce(sum(fee_cents), 0)::int as fee, coalesce(sum(service_cents), 0)::int as svc from payments where operation_id = $1::bigint and kind in ('full', 'extra') and status in ('captured', 'partially_refunded', 'refunded')`, [opId])).rows[0]! : { fee: 0, svc: 0 };
  const cargos = Math.max(0, t.servicio + t.pequeno - ya.svc);
  let feeTot = Math.min(await comisionDeRegla(db(), "merc", Math.min(t.sub, resto), t.regla) + cargos, resto);
  if (t.cobrado > 0) feeTot = Math.min(Math.max(0, await comisionDeRegla(db(), "merc", Math.min(t.sub, resto + t.cobrado), t.regla) - (ya.fee - ya.svc)) + cargos, resto);
  // M4 · La parte del application_fee que es del cliente (cargos) se reparte entre las retenciones en la misma proporción que el fee: así la fila «extra»
  // también anota su parte (service_cents) y el panel no la cuenta como comisión del negocio.
  const svcTot = Math.min(cargos, feeTot);
  let cobrado = 0, liberado = 0, feeResto = feeTot, svcResto = svcTot, falla = false;
  for (const p of P) {
    const monto = p.cobra ? Math.min(resto, p.held) : 0;
    if (monto <= 0) {
      // 26 nov (LAUNCH «el dinero dice lo que pasó» (1)) · Por cobros › soltarSuelta con su fila: la que Stripe ya había cobrado queda 'captured' con lo que
      // capturó (cuenta como cobrado: el aviso dice lo que de verdad se cobró) y el equipo de dinero tiene su alerta; la que no se suelta la sigue soltando
      // repararMercado, ya no en silencio: al tope (SUELTA_INTENTOS) alerta, y la alerta se cierra sola cuando se suelta. Guardián liberarSoloPorLaRegla.
      const r = await soltarSuelta(p.pi, { que: { es: `Pedido del mercado ${num} (al liquidar no quedaba nada que cobrar de esta retención)`, en: `Market order ${num} (nothing was left to charge from this hold at settlement)` },
        monto: p.held, persona: p.uid, negocio: p.biz, ciudad: p.city, pago: p.id, luego: "sigue" });
      if (r.e === "cobrada") { cobrado += r.cobrado; liberado += Math.max(0, p.held - r.cobrado); continue; }
      if (r.e !== "liberada") { falla = true; continue; }
      const u = await qAcceso(quien, `update payments set status = 'released', released_at = now(), updated_at = now() where id = $1::bigint and status = 'held'`, [p.id]);
      if (u.rowCount) liberado += p.held;
      continue;
    }
    const fee = p === P[P.length - 1] || resto - monto <= 0 ? Math.min(feeResto, monto) : Math.min(feeResto, Math.round((feeTot * monto) / Math.max(1, sobre)));
    const ultimo = p === P[P.length - 1] || resto - monto <= 0;
    const svc = Math.min(svcResto, fee, ultimo ? svcResto : Math.round((svcTot * fee) / Math.max(1, feeTot)));
    const r = await pasarela.cobrar(p.pi, monto, fee);
    if (!r.ok) { await qAcceso(quien, `update payments set failure_code = $2, updated_at = now() where id = $1::bigint and status = 'held' and stripe_payment_intent = $3`, [p.id, r.codigo ?? "error", p.pi]);
      // S-130 · Lo que la pasarela ya no deja cobrar: el equipo lo sabe una vez y el barrido deja de reintentarlo (YA_NO_SE_COBRA). También el viaje de uno que nadie abrió (cancelado).
      if (CAPTURA_TERMINAL.has(r.codigo ?? "")) {
        if (!nadie) await alertarNoSeCobra(opId, p.id, monto, r.codigo!);
        else await (await import("./dinero-alertas")).alertar("hold_stuck", `cobrar:${p.id}`, { monto, negocio: p.biz, ciudad: p.city, detalle: {
          es: `${num}: nadie abrió y el viaje (${money(monto)}) ya no se deja cobrar (Stripe: ${r.codigo}). No se cobró nada y el barrido ya no lo reintenta: resuélvelo con el negocio y la persona.`,
          en: `${num}: nobody answered the door and the trip (${money(monto)}) can no longer be charged (Stripe: ${r.codigo}). Nothing was charged and the sweep no longer retries it: sort it out with the business and the person.` } });
      }
      falla = true; break; }
    // 25 nov · Ya capturado (reintento o respuesta perdida): se anota lo que Stripe capturó de verdad (r.cobrado), no lo pedido.
    const real = r.cobrado ?? monto;
    const u = await qAcceso<{ amt: number; fee: number; svc: number }>(quien, `update payments set status = 'captured', amount_cents = $2, fee_cents = least($3::int, $2::int), service_cents = least($4::int, $3::int, $2::int), captured_at = now(), failure_code = null, updated_at = now() where id = $1::bigint and status = 'held' returning amount_cents as amt, fee_cents as fee, service_cents as svc`, [p.id, real, fee, svc]);
    if (u.rowCount) { cobrado += real; liberado += Math.max(0, p.held - real); }
    // 25 nov (revisión de 621f214) · Otro monto que el pedido (Stripe ya lo había capturado): el equipo de dinero lo sabe (dinero-alertas › alertarOtroMonto).
    if (u.rowCount) await (await import("./dinero-alertas")).alertarOtroMontoPago(p.id, monto, r.cobrado);
    // 25 nov (revisión de 483a3af) · Lo que falta cobrar y la comisión que falta repartir bajan con lo ANOTADO (lo que Stripe capturó y least(comisión, eso)),
    // no con lo pedido: antes restaban monto y fee aunque se anotara otra cosa. Si otro lo anotó primero, se relee su fila; si no quedó cobrado, baja lo
    // pedido (nunca se cobra de más). Guardián liberarMira.
    const an = u.rows[0] ?? (await qAcceso<{ amt: number; fee: number; svc: number }>(quien, `select amount_cents as amt, fee_cents as fee, service_cents as svc from payments where id = $1::bigint and status in ('captured', 'partially_refunded', 'refunded')`, [p.id])).rows[0];
    feeResto = Math.max(0, feeResto - (an ? an.fee : fee));
    svcResto = Math.max(0, svcResto - (an ? an.svc : svc));
    resto = Math.max(0, resto - (an ? an.amt : monto));
  }
  if (falla && !nadie) await quedaPorDecir(opId).catch((e) => console.error(`[mercado] ${num}: lo del cobro queda por decir: ${String((e as Error)?.message ?? e).slice(0, 200)}`));
  if (!cobrado && (falla || !liberado)) return { cobrado, liberado };
  const hecho = await txAcceso(quien, async (c) => {
    const { o, P: T } = await tomarCobros(c, opId);
    if (o && !SE_COBRA(o)) { // lo cancelaron mientras la pasarela cobraba: queda dicho lo que se cobró y se devuelve entero
      await yaToca(c, opId); // la deuda la escribió quien lo cerró: con lo recién cobrado se salda ya
      if (cobrado) await ev(c, opId, "payment_captured", "system", null, { es: `Se cobraron ${money(cobrado)} mientras el pedido se cancelaba: se devuelven`, en: `${money(cobrado)} charged while the order was being cancelled: it is refunded` });
      return "cancelado" as const;
    }
    if (falla || T.some((p) => p.st === "held")) return false;
    await c.query(`update operations set pay_status = case when $2::boolean then 'captured' else 'released' end, details = details || jsonb_build_object('settled_at', now()) where id = $1::bigint`, [opId, cobrado > 0 || t.cobrado > 0]);
    if (cobrado) await ev(c, opId, "payment_captured", "system", null, { es: `Se cobraron ${money(cobrado)}${liberado ? ` y se liberaron ${money(liberado)}` : ""}`, en: `${money(cobrado)} charged${liberado ? ` and ${money(liberado)} released` : ""}` });
    else await ev(c, opId, "payment_released", "system", null, { es: `Se liberaron ${money(liberado)}`, en: `${money(liberado)} released` });
    return o && NADIE_ABRIO(o) ? "nadie" as const : true;
  });
  if (hecho === "cancelado") { await devolverCancelado(opId); return { cobrado: 0, liberado }; }
  // Nadie abrió: lo dice su propio aviso (encargo-no-entregado). Si se cerró mientras la pasarela cobraba lo real, lo que pasa del viaje se devuelve.
  if (hecho === "nadie") { if (!nadie) await devolverCancelado(opId); return { cobrado, liberado }; }
  if (hecho && cobrado) await avisar(num, "merc_cobrado", { monto: money(cobrado), libre: liberado ? { es: ` · se liberan ${money(liberado)}`, en: ` · ${money(liberado)} released` } : "" });
  return { cobrado, liberado };
}

/* ── A-1 · Un pedido del mercado que se cancela no cuesta nada, gane quien gane la carrera ── */
/* Lo que se cobra: aceptado, terminado o cerrado porque nadie abrió. Lo demás es una salida: se suelta o se devuelve entero (saldarSalida). */
const NADIE = "enc_nadie";
const NADIE_L: Bi = { es: "nadie lo recibió", en: "nobody received it" };
const SE_COBRA = (o: { status: string; motivo: string | null }) => ["confirmed", "done"].includes(o.status) || (o.status === "cancelled" && o.motivo === NADIE);
/* A-1, pieza 4 · Cerrado porque nadie abrió: de lo retenido o cobrado se queda SOLO el viaje (envío y propina), nunca lo que se pidió. */
const NADIE_ABRIO = (o: { status: string; motivo: string | null }) => o.status === "cancelled" && o.motivo === NADIE;
const soloElViaje = (t: Totales, viaje: number): Totales => ({ ...t, sub: 0, tax: 0, servicio: 0, pequeno: 0, envio: viaje, real: viaje });
/* El orden de candados del proyecto: primero los cobros (por id), después el pedido; y el estado se lee con los dos tomados. */
async function tomarCobros(c: PoolClient, opId: string) {
  const P = (await c.query<{ id: string; st: string; kind: string; pi: string; held: number; amt: number; ref: number; uid: string; biz: string; city: string }>(
    `select id::text, status as st, kind, stripe_payment_intent as pi, coalesce(held_cents, amount_cents) as held, amount_cents as amt, refunded_cents as ref, user_id::text as uid, business_id as biz, city_id as city
       from payments where operation_id = $1::bigint and kind in ('full', 'extra') order by payments.id for update`, [opId])).rows;
  const o = (await c.query<{ num: string; status: string; motivo: string | null; viaje: number; tope: number | null; ap: boolean }>(`select number as num, (details->>'approved_total')::int as tope, details ? 'approved_at' as ap, status, cancel_reason as motivo, coalesce(delivery_cents, 0) + coalesce(tip_cents, 0) as viaje from operations where id = $1::bigint and kind = 'market_order' for update`, [opId])).rows[0];
  // MER-0a · Sin el OK escrito, lo retenido de más no se cobra nunca: el tope es la primera retención.
  if (o && !o.ap) o.tope = P.filter((p) => p.kind === "full" && p.st !== "released").reduce((a, p) => a + p.held, 0);
  return { o, P: P.map((p) => ({ ...p, cobra: p.kind === "full" || !!o?.ap })) };
}
/* MER-0a · Lo retenido de más que ya no va: queda soltado en la base con los candados tomados (tomarCobros) y solo si el pedido no está aprobado; la pasarela lo
   suelta después del commit (soltarMarcadas). Mientras no conteste, la fila lleva failure_code «soltar» y repararMercado insiste. */
type Marcada = { id: string; pi: string; held: number; num: string; uid: string; biz: string; city: string };
/* El banco ya no deja cobrar la primera retención (alias o): mientras la persona no ponga otra tarjeta no se le pide ni se le retiene más, y los 10 minutos del OK no corren. */
const CAIDA_SQL = `exists (select 1 from payments cq where cq.operation_id = o.id and cq.kind = 'full' and cq.status = 'held' and cq.failure_code in ${CAPTURA_TERMINAL_SQL})`;
/* El OK por más que sigue en pie: mandado, pedido, sin «No, que corten» y con lo retenido alcanzando. Lo demás retenido de más, sin aprobar, sobra (alias o y p). */
const SIN_OK_SQL = `not coalesce(o.status_detail = 'pesado' and not (o.details ? 'ok_mas_no') and p.held_cents >= (o.details->>'ok_mas')::int, false)`;
async function marcarSoltadas(c: PoolClient, opId: string, soloSinOk = false): Promise<Marcada[]> {
  return (await c.query<Marcada>(`update payments p set status = 'released', released_at = now(), failure_code = 'soltar', updated_at = now() from operations o
    where p.operation_id = $1::bigint and o.id = p.operation_id and p.kind = 'extra' and p.status = 'held' and o.status = 'confirmed' and not (o.details ? 'approved_at') and (not $2::boolean or ${SIN_OK_SQL} or ${CAIDA_SQL})
    returning p.id::text, p.stripe_payment_intent as pi, coalesce(p.held_cents, p.amount_cents) as held, o.number as num, p.user_id::text as uid, p.business_id as biz, p.city_id as city`, [opId, soloSinOk])).rows;
}
/* Devuelve los montos que la pasarela todavía no soltó. */
async function soltarMarcadas(L: Marcada[]): Promise<number[]> {
  const sin: number[] = [];
  for (const p of L) {
    const r = await soltarSuelta(p.pi, { que: { es: `Pedido del mercado ${p.num} (lo de más retenido con su OK; el total cambió)`, en: `Market order ${p.num} (the extra held with their OK; the total changed)` },
      monto: p.held, persona: p.uid, negocio: p.biz, ciudad: p.city, pago: p.id, luego: "sigue" });
    if (r.e === "cobrada") { const o = await opDe(db(), p.num, {}); if (o) await cobradaTarde(o.id); }
    // Si no salió, soltarSuelta cuenta el intento (al tercero, alerta); si la pasarela ya la había cobrado, la deja 'captured' con lo que cobró.
    if (r.e !== "liberada") { if (r.e === "retenida") sin.push(p.held); continue; }
    const u = await qAcceso<{ op: string }>({ sistema: "soltar-mercado" }, `update payments set failure_code = null, updated_at = now() where id = $1::bigint and status = 'released' and failure_code = 'soltar' returning operation_id::text as op`, [p.id]);
    if (u.rows[0]) await ponerPago(u.rows[0].op);
  }
  return sin;
}
/* Cómo quedó la tarjeta, en el pedido: nunca 'released' con una retención viva, tampoco la que la pasarela todavía no soltó. */
const ponerPago = (opId: string) => qAcceso({ sistema: "soltar-mercado" }, `update operations o set pay_status = case when exists (select 1 from payments p where p.operation_id = o.id and (p.status = 'held' or (p.status = 'released' and p.failure_code = 'soltar'))) then 'held' when exists (select 1 from payments p where p.operation_id = o.id and p.status = 'captured') then 'captured' else 'released' end
    where o.id = $1::bigint and o.pay_status in ('held', 'released') and not exists (select 1 from payments p where p.operation_id = o.id and p.status in ('partially_refunded', 'refunded'))`, [opId]);
/* La verificación del banco (3-D Secure) de un OK por más que ya no va se suelta. Con el candado del OK por más y sin filas tomadas: la que otro toque esté
   usando ya tiene su cobro. Se queda la del monto que todavía se pide. Si algo falla, la suelta el barrido de las verificaciones al vencer. */
const VERIF_SQL = `select a.pi, a.amount_cents as amt, a.business_id as biz, a.city_id as city from payment_actions a where a.user_id = $1::uuid and a.status in ('pendiente', 'verificada') and starts_with(a.base_idem, $2::text) and a.base_idem <> $3::text
        and not exists (select 1 from payments y where y.stripe_payment_intent = a.pi) order by a.created_at`;
type Verif = { pi: string; amt: number; biz: string | null; city: string | null };
async function soltarVerifs(L: Verif[], userId: string, numero: string): Promise<void> {
  for (const a of L) await soltarVerificacion(a.pi, { que: { es: `Verificación del banco del pedido ${numero} por otro monto (el total cambió)`, en: `Bank verification of order ${numero} for another amount (the total changed)` }, monto: a.amt, persona: userId, negocio: a.biz, ciudad: a.city, luego: "sigue", ultimo: false });
}
async function soltarVerificadas(userId: string, opId: string, numero: string): Promise<void> {
  try {
    await txAcceso({ usuario: userId }, async (c) => {
      const v = [userId, `merc-mas-${opId}-`, ""];
      if (!(await c.query(VERIF_SQL, v)).rowCount) return;
      await c.query(`select pg_advisory_xact_lock(hashtext('merc-mas:' || $1))`, [opId]);
      const va = (await c.query(`select 1 from operations o where o.id = $1::bigint and not ${CAIDA_SQL} and ${PIDE_MAS_SQL}`, [opId])).rowCount, mas = va ? (await totales(c, opId)).mas : 0;
      await soltarVerifs((await c.query<Verif>(VERIF_SQL, v)).rows.filter((a) => a.amt !== mas), userId, numero);
    });
  } catch (e) { console.error(`[mercado] ${numero}: la verificación del banco no se soltó: ${String((e as Error)?.message ?? e).slice(0, 200)}`); }
}
/* El pedido todavía espera el OK por más (alias o). */
const PIDE_MAS_SQL = `o.status = 'confirmed' and o.status_detail in ('pesado', 'listo', 'camino') and o.details ? 'ok_mas' and not (o.details ? 'ok_mas_no') and not (o.details ? 'approved_at')`;
/* MER-0a · El mercado cambia un pedido que ya había mandado: vuelve a «preparando», el OK de antes ya no vale, lo retenido de más se suelta y el cliente espera el
   total nuevo. Con el pedido bloqueado (tomarCobros). Lo que devuelve va después del commit. Si no estaba mandado, no hay nada que corregir. */
async function corregir(c: PoolClient, o: { id: string; uid: string; detail: string | null }, numero: string, quien: Acceso): Promise<() => Promise<void>> {
  if (o.detail !== "pesado") return async () => undefined;
  await ponerAcceso(c, quien);
  await c.query(`update operations set status_detail = 'preparando', details = (details - 'ok_mas' - 'ok_mas_no' - 'weighed_at' - 'rec10') || jsonb_build_object('corrige', now()), updated_at = now() where id = $1::bigint`, [o.id]);
  const L = await marcarSoltadas(c, o.id);
  await ev(c, o.id, "correcting", "system", null, { es: "Cambió después de mandarlo: falta mandar el nuevo total", en: "Changed after it was sent: the new total still has to be sent" });
  return async () => { await soltarMarcadas(L); await soltarVerificadas(o.uid, o.id, numero); await avisar(numero, "merc_corrige", {}); };
}
/* P-3 (DF) y MER-0a · No quedó nada de lo que pidió: se cierra como «El mercado no puede», sin cobro (tampoco el envío), y se suelta la tarjeta entera. */
async function cerrarSinNada(c: PoolClient, opId: string, numero: string, actor: "member" | "system", actorId: string | null): Promise<() => Promise<DevCancelar[]>> {
  const idem = llaveSalida(numero);
  // Lo retenido de más con su OK también se suelta en el acto: se marca antes de cerrar (marcarSoltadas mira un pedido confirmado) y la pasarela, después del commit.
  if (!(await hayAcceso(c))) await ponerAcceso(c, { sistema: "soltar-mercado" });
  const extra = await marcarSoltadas(c, opId);
  await c.query(`update operations set status = 'declined', details = details || '{"cxNeg":{"m":"agotado","t":null}}'::jsonb, updated_at = now() where id = $1::bigint`, [opId]); // C-4a · aquí no se pregunta: no quedó nada
  await c.query(INVENTARIO_VUELVE_SQL("select $1::bigint"), [opId]);
  // S-82 · Lo que se debe, escrito aquí mismo: si el proceso se corta, lo termina el barrido.
  await seDebe(c, { opId, idem, motivo: { es: "El mercado no tenía nada de lo pedido", en: "The market had none of the items ordered" }, por: actor === "member" ? "business" : "policy", actorId });
  await ev(c, opId, "declined", actor, actorId, { es: "No había nada de lo que pidió: el pedido se cerró sin cobro", en: "Nothing they ordered was available: the order was closed with no charge" });
  return async () => {
    await soltarMarcadas(extra);
    const L = await saldar(idem); // la que la pasarela todavía no soltó cuenta como retenida: la deuda sigue abierta hasta que conteste
    const por = motivoCxNegTexto("agotado", null), nada = todoSuelto(L);
    await avisar(numero, "merc_no", { dinero: conMotivo(por, nada ? NO_SE_COBRO : conEspacio(dineroCliente(L))) }); await dicho(idem); return L;
  };
}
/* Lo que pasó con TODOS sus cobros, para el cliente. Sin cobros (paga en el mercado) o con todo soltado: «No se cobró nada». */
const todoSuelto = (D: DevCancelar[]) => !D.some((x) => x.e !== "liberada"), NO_SE_COBRO: Bi = { es: " No se cobró nada.", en: " Nothing was charged." };
const dineroSinNada = (D: DevCancelar[]): Bi => (todoSuelto(D) ? NO_SE_COBRO : conEspacio(dineroCliente(D)));
const QUEDAN_LINEAS_SQL = `select (select count(*)::int from operation_lines l where l.operation_id = $1::bigint and l.status = 'ok') as quedan,
        (select count(*)::int from change_proposals cp where cp.operation_id = $1::bigint and cp.kind = 'items' and cp.status = 'open') as espera`;
/* El último cambio se rechazó o venció: si no queda nada, se cierra solo. Con el pedido bloqueado. */
async function cerrarSiNada(c: PoolClient, o: { id: string; status: string; detail: string | null; det: Record<string, unknown> }, numero: string): Promise<(() => Promise<DevCancelar[]>) | null> {
  if (o.status !== "confirmed" || !["preparando", "pesado"].includes(o.detail ?? "") || o.det.approved_at) return null;
  const q = (await c.query<{ quedan: number; espera: number }>(QUEDAN_LINEAS_SQL, [o.id])).rows[0]!;
  return q.quedan || q.espera ? null : cerrarSinNada(c, o.id, numero, "system", null);
}
/* ── S-82 · Las salidas del mercado (rechazado, vencido, cancelado por quien sea, sin nada que entregar, no se pudo llevar): todo vuelve ──
   Quien cierra escribe la deuda en su misma transacción; tras el commit se salda (lib/devolucion-sola.ts: suelta lo retenido o devuelve lo cobrado), se avisa lo que
   pasó y se da por dicho. La llave es `sal-<número>` antes de aceptarse y `mcx-<pedido>` después: una deuda por pedido, y cada cobro con la suya (llaveCancelado).
   No son salidas, y se quedan como están: marcarSoltadas (el pedido sigue vivo: cambió el peso, dijo «No, que corten» o se retuvo otro monto; lo primero sigue retenido
   y se cobra después), lo que sobra al cobrar (liquidarMercado: se cobró lo real), la verificación del banco (no es dinero de una operación) y «nadie abrió» (el viaje se queda).
   Mayoreo: por el motor de los encargos, con su llave. Guardián ningunaSalidaSoloAvisa; prueba mercado-salidas. */
export const llaveDeuda = (opId: string) => `mcx-${opId}`;
/* Terminó sin darse y todo vuelve (alias o). */
const SALIDA_SQL = `(o.kind = 'market_order' and not o.mayoreo and o.status in ('declined', 'expired', 'cancelled') and not (o.status = 'cancelled' and o.cancel_reason is not distinct from '${NADIE}'))`;
/* Sigue en la tarjeta: retenida, o soltada en la base sin respuesta de la pasarela (alias p). */
const VIVA_SQL = `(p.status = 'held' or (p.status = 'released' and p.failure_code is not distinct from 'soltar'))`;
/* Un cobro de antes que el equipo ya resolvió (quizá por fuera de Stripe): no se vuelve a devolver (alias o y p). */
const DEL_EQUIPO_SQL = `(${REVISADO_ANTES_SQL} or ${SUJETO_RESUELTO_SQL(SUJETOS_MERCADO)})`;
/* 24 dic · … y el que resolvió con el pedido vivo, antes de cancelarse: la deuda se escribe igual, para que saldar abra la alerta nueva y el aviso lo diga (lib/devolucion-sola.ts). */
/* La deuda de un pedido que ya se cerró, con los candados tomados (tomarCobros): la que hay, o la que falta. Si ya estaba saldada y después entró otro cobro (el OK por más que
   se cruzó con la cancelación, o Stripe ya había cobrado lo que se soltó), se abre otra vez. Se mira cobro por cobro: con uno que se deba, la deuda se escribe entera y saldar aparta
   los que el equipo resolvió antes de abrirla (created_at). Las alertas abiertas de lo que ahora vuelve solo se cierran a la vez: nadie lo devuelve además a mano. null: no se debe nada, o ya lo resolvió el equipo. */
async function deberMercado(c: PoolClient, opId: string, motivo: Bi = { es: "El pedido del mercado se canceló", en: "The market order was cancelled" }): Promise<string | null> {
  const z = (await c.query<{ idem: string | null; st: string | null; debe: boolean; rev: boolean; avisos: { k: "hold_stuck" | "refund_stuck"; s: string }[] }>(
    `with b as (select p.id, p.stripe_payment_intent as pi from payments p join operations o on o.id = p.operation_id where o.id = $1::bigint and p.kind in ('full', 'extra')
                  and (${VIVA_SQL} or (p.status in ('captured', 'partially_refunded') and (cobro_queda(p.id) > 0 or cobro_en_duda(p.id) is not null) and not ${DEL_EQUIPO_SQL})))
     select d.idem_key as idem, d.status as st, exists (select 1 from b) as debe,
            exists (select 1 from payments p where p.operation_id = o.id and p.kind in ('full', 'extra') and p.status in ('captured', 'partially_refunded') and cobro_queda(p.id) > 0 and ${REVISADO_ANTES_SQL}) as rev,
            coalesce((select jsonb_agg(jsonb_build_object('k', a.kind, 's', a.subject_id)) from b join money_alerts a on (a.kind = 'hold_stuck' and a.subject_id in ('cobrada:' || b.id, 'suelta:' || b.pi)) or (a.kind = 'refund_stuck' and a.subject_id = 'cancelacion:mcx-' || o.id || '-p' || b.id)
                       join payments p on p.id = b.id and p.status in ('captured', 'partially_refunded')), '[]') as avisos
       from operations o left join lateral (select x.idem_key, x.status from refund_dues x where x.operation_id = o.id order by x.status = 'done', x.id desc limit 1) d on true
      where o.id = $1::bigint and ${SALIDA_SQL}`, [opId])).rows[0];
  if (!z) return null;
  if (!z.debe && (z.idem || !z.rev)) return z.idem;
  if (!z.idem || z.st === "done") { // saldada con otra llave (antes de aceptarse): lo que entró después lleva la suya, y se dice
    await seDebe(c, { opId, idem: llaveDeuda(opId), motivo, por: "policy", actorId: null });
    await c.query(`update refund_dues set status = 'open', done_at = null, next_at = now(), created_at = clock_timestamp() where idem_key = $1`, [llaveDeuda(opId)]);
  }
  if (z.avisos.length) { const { cerrarAlertaSola } = await import("./dinero-alertas"); for (const a of z.avisos) await cerrarAlertaSola(a.k, a.s, { es: "El pedido no se dio: vuelve solo a quien pagó. No lo devuelvas a mano.", en: "The order did not happen: it goes back to the payer by itself. Do not refund it by hand." }, c); }
  return z.idem && z.st !== "done" ? z.idem : llaveDeuda(opId);
}
/* La pasarela ya había cobrado lo que se iba a soltar: si el pedido se cerró, se debe (aunque su deuda ya estuviera saldada) y vuelve ya. */
async function cobradaTarde(opId: string): Promise<void> {
  await txAcceso({ sistema: "mercado-cancelado" }, async (c) => { await tomarCobros(c, opId); await deberMercado(c, opId); await yaToca(c, opId); });
}
/* Lo retenido de más de un pedido que ya se cerró: saldar suelta la primera retención; esta, con su fila (soltarSuelta), antes de saldar. */
async function soltarDeMas(opId: string): Promise<void> {
  const quien: Acceso = { sistema: "soltar-mercado" };
  const H = (await qAcceso<{ id: string; pi: string; held: number; num: string; uid: string; biz: string; city: string }>(quien,
    `select p.id::text, p.stripe_payment_intent as pi, coalesce(p.held_cents, p.amount_cents) as held, o.number as num, p.user_id::text as uid, p.business_id as biz, p.city_id as city
       from payments p join operations o on o.id = p.operation_id where p.operation_id = $1::bigint and p.kind = 'extra' and ${VIVA_SQL} and ${SALIDA_SQL} order by p.id`, [opId])).rows;
  for (const p of H) {
    const r = await soltarSuelta(p.pi, { que: { es: `Pedido del mercado ${p.num} (se cerró; lo de más retenido con su OK)`, en: `Market order ${p.num} (it was closed; the extra held with their OK)` },
      monto: p.held, persona: p.uid, negocio: p.biz, ciudad: p.city, pago: p.id, luego: "sigue" });
    if (r.e === "retenida") continue;
    await yaToca(db(), opId);
    if (r.e !== "liberada") continue;
    const u = await qAcceso(quien, `update payments p set status = 'released', released_at = now(), failure_code = null, updated_at = now() where p.id = $1::bigint and ${VIVA_SQL}`, [p.id]);
    if (u.rowCount) await ev(db(), opId, "payment_released", "system", null, { es: `Se liberaron ${money(p.held)} retenidos con su OK`, en: `${money(p.held)} held with their OK was released` });
  }
}
/* Con el commit hecho: asegura la deuda, suelta lo de más y salda. Se puede repetir: cada cobro vuelve una vez. No avisa: lo hace quien cerró o, si se cortó, barrerDeudas. */
export async function saldarSalida(opId: string, motivo?: Bi): Promise<void> {
  const idem = await txAcceso({ sistema: "mercado-cancelado" }, async (c) => { await tomarCobros(c, opId); return deberMercado(c, opId, motivo); });
  await soltarDeMas(opId);
  if (idem) await saldar(idem);
  await ponerPago(opId);
}
/* La pasarela cobró y el pedido quedó cancelado: vuelve todo lo que queda cobrado, una vez por cobro (llave mcx-<pedido>-p<cobro>). Se anota con los
   candados tomados y se manda después del commit; si el proceso muere en medio, la termina barrerDevolucionesPago. La que ya se pidió con su llave (también
   la que falló: tiene su alerta) no se repite, y con una disputa abierta no se devuelve aparte. Nunca pasa de lo cobrado (anotarDevolucionPago). */
export const llaveCancelado = (opId: string, pago: string) => `mcx-${opId}-p${pago}`;
export const DISPUTA_VIVA = `('needs_response', 'under_review', 'lost', 'accepted')`;
export async function devolverCancelado(opId: string): Promise<void> {
  // S-82 · Solo «nadie abrió» (el viaje se queda) se anota aquí; las demás salidas tienen su deuda escrita.
  if (!(await db().query(`select 1 from operations where id = $1::bigint and status = 'cancelled' and cancel_reason = '${NADIE}'`, [opId])).rowCount) return saldarSalida(opId);
  let va: { paymentId: string; centavos: number; idem: string } | undefined; // la que se está anotando
  const mal: { idem: string; centavos: number; por: string }[] = [];
  const ids = await tx(async (c) => {
    await ponerAcceso(c, { sistema: "mercado-cancelado" });
    const nuevas: string[] = [];
    for (const d of await porDevolverCancelado(c, opId)) {
      if ((await c.query(`select 1 from money_alerts where kind = 'refund_stuck' and subject_id = $1`, [`cancelacion:${d.idem}`])).rowCount) continue; // ya la tiene el equipo
      va = d;
      const a = await anotarDevolucionPago(c, { ...d, por: "policy", actorId: null, motivo: "El pedido se canceló y la tarjeta ya se había cobrado", nadieMira: true });
      if (a.ok && a.estado === "pending") nuevas.push(a.id);
      // Con otra en camino para este cobro, la próxima pasada; si no, no entra: al equipo.
      else if (!a.ok && !(await c.query(`select 1 from refunds where payment_id = $1::bigint and status = 'pending' limit 1`, [d.paymentId])).rowCount) mal.push({ ...d, por: a.msg.es });
    }
    va = undefined;
    return nuevas;
  }).catch((e: unknown) => {
    if (!va || !NO_LA_BASE(e)) throw e; // un corte de la base se reintenta; una regla que no la deja entrar, no
    mal.push({ ...va, por: String((e as Error).message).slice(0, 160) });
    return [] as string[];
  });
  for (const id of ids) await ejecutarDevolucionPago(id, { nadieMira: true });
  for (const x of mal) await atascadaMerc(opId, x.idem, x.centavos, { es: `la devolución de ${money(x.centavos)} no se pudo anotar (${x.por}). Revisa el cobro y termina la devolución.`, en: `the ${money(x.centavos)} refund could not be recorded (${x.por}). Check the charge and finish the refund.` });
  await comisionDeNadie(opId);
}
/* Lo que la base rechazó por una de sus reglas (no un corte, un bloqueo ni un reinicio, que se reintentan). */
export const NO_LA_BASE = (e: unknown) => /^(?:P0001|2[23])/.test(String((e as { code?: unknown } | null)?.code ?? ""));
/* Un arreglo que no sale solo: una alerta al equipo de dinero (única por sujeto) y el barrido deja de insistir (CANCELADOS_COBRADOS_SQL y COMISION_NADIE_SQL la miran). */
async function atascadaMerc(opId: string, llave: string, monto: number, q: Bi): Promise<void> {
  const o = (await db().query<{ num: string; biz: string; ciudad: string }>(`select number as num, business_id as biz, city_id as ciudad from operations where id = $1::bigint`, [opId])).rows[0];
  if (o) await (await import("./dinero-alertas")).alertar("refund_stuck", `cancelacion:${llave}`, { monto, negocio: o.biz, ciudad: o.ciudad, detalle: { es: `Pedido del mercado ${o.num}, cancelado: ${q.es}`, en: `Market order ${o.num}, cancelled: ${q.en}` } });
}
/* Nadie abrió y ya estaba cobrado: con lo demás devuelto, el viaje queda entero para el negocio, igual que cuando estaba retenido (ahí se cobra sin comisión). La
   pasarela baja la comisión solo en proporción: aquí se le devuelve el resto, una vez, y el cobro queda con comisión 0. */
const llaveComision = (opId: string, pago: string) => `mcf-${opId}-p${pago}`;
async function comisionDeNadie(opId: string): Promise<void> {
  const quien: Acceso = { sistema: "mercado-cancelado" };
  const L = (await qAcceso<{ id: string; pi: string; fee: number }>(quien, COMISION_NADIE_SQL, [null, opId, 5])).rows;
  for (const p of L) {
    const r = await pasarela.devolverComision(p.pi).catch(() => ({ ok: false, codigo: "error" }));
    if (!r.ok) {
      const codigo = String(r.codigo ?? "error").slice(0, 60);
      if (!sinRespuesta(codigo)) await atascadaMerc(opId, llaveComision(opId, p.id), p.fee, { es: `la comisión del envío no se le devolvió al negocio (${codigo}). Devuélvela en Stripe.`, en: `the delivery commission was not returned to the business (${codigo}). Return it in Stripe.` });
      continue; // sin respuesta: la próxima pasada
    }
    await txAcceso(quien, async (c) => {
      const u = await c.query(`update payments set fee_cents = 0, service_cents = 0, updated_at = now() where id = $1::bigint and fee_cents > 0 and status in ('captured', 'partially_refunded')`, [p.id]);
      if (u.rowCount) await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after, reason) select 'system', null, 'pago.comision_devuelta', 'operation', o.id::text, o.city_id, jsonb_build_object('comision', $2::int), jsonb_build_object('comision', 0), 'Nadie lo recibió: el envío y la propina son del negocio, sin comisión' from operations o where o.id = $1::bigint`, [opId, p.fee]);
    });
  }
}
/* Nadie abrió: los cobros que el equipo ya había resuelto con el pedido vivo, y lo que queda cobrado de cada uno (cobro_queda: sin lo que volvió, va de vuelta o devolvió el banco). */
async function revisadosDeNadie(c: Q, opId: string): Promise<Map<string, number>> {
  return new Map((await c.query<{ id: string; n: number }>(`select p.id::text, cobro_queda(p.id) as n from payments p join operations o on o.id = p.operation_id
      where o.id = $1::bigint and p.kind in ('full', 'extra') and p.status in ('captured', 'partially_refunded', 'refunded') and ${REVISADO_ANTES_SQL}`, [opId])).rows.map((x) => [x.id, x.n]));
}
/* Lo que hay que devolver de un cancelado, con los candados tomados y en la transacción de quien llama (la que cancela: lib/pedido-cancelar.ts, o la de
   arriba), con su llave: quien llama lo anota en esa misma transacción. */
export async function porDevolverCancelado(c: PoolClient, opId: string): Promise<{ paymentId: string; centavos: number; idem: string }[]> {
  if (!(await hayAcceso(c))) await ponerAcceso(c, { sistema: "mercado-cancelado" });
  const { o, P } = await tomarCobros(c, opId), L: { paymentId: string; centavos: number; idem: string }[] = [];
  if (o?.status !== "cancelled") return L;
  if (!NADIE_ABRIO(o)) await deberMercado(c, opId); // S-82 · lo retenido, y lo que la pasarela cobre entre medias, quedan escritos en la transacción que cierra
  let queda = NADIE_ABRIO(o) ? o.viaje : 0; // nadie abrió: el viaje se queda (del primer cobro y, si no alcanza, del segundo); lo demás vuelve
  // Nadie abrió y el equipo ya había resuelto un cobro con el pedido vivo: no vuelve solo. El viaje sale primero de él, hasta lo que le queda; de los demás, solo lo que falte.
  const revisa = NADIE_ABRIO(o) ? await revisadosDeNadie(c, opId) : new Map<string, number>();
  for (const p of [...P.filter((x) => revisa.has(x.id)), ...P.filter((x) => !revisa.has(x.id))].filter((x) => ["captured", "partially_refunded"].includes(x.st))) {
    const r = (await c.query<{ queda: number; duda: boolean; ya: boolean; disputa: boolean; equipo: boolean }>(
      `select cobro_queda($1::bigint) as queda, cobro_en_duda($1::bigint) is not null as duda, coalesce(bool_or(split_part(r.idem_key, '~fallida-', 1) = $2), false) as ya,
              cobro_en_disputa($1::bigint) as disputa, (select ${DEL_EQUIPO_SQL} from payments p join operations o on o.id = p.operation_id where p.id = $1::bigint) as equipo from refunds r where r.payment_id = $1::bigint`, [p.id, llaveCancelado(opId, p.id)])).rows[0]!;
    const enRev = revisa.get(p.id);
    if (enRev !== undefined) {
      const viaje = Math.min(queda, enRev);
      queda -= viaje;
      if (enRev > 0) await (await import("./dinero-alertas")).anotarNuevaEnTx(c, "refund_stuck", `revisada:${p.id}`, { monto: enRev, negocio: p.biz, ciudad: p.city, detalle: detalleRevisada(o.num, NADIE_L, enRev, viaje) }); // el aviso al equipo, tras el commit (dineroDeNadie)
      continue;
    }
    if (r.duda && queda > 0) break; // el viaje se queda una sola vez: primero se sabe qué hay en este cobro
    const hay = r.queda, deja = Math.min(queda, hay), falta = hay - deja;
    queda -= deja;
    if (r.equipo && !NADIE_ABRIO(o)) continue; // lo resolvió el equipo con el pedido vivo: no vuelve solo (saldar le abre su alerta)
    if (!r.ya && !r.disputa && !r.duda && falta > 0) L.push({ paymentId: p.id, centavos: falta, idem: llaveCancelado(opId, p.id) });
  }
  return L;
}
/* El dinero de un pedido del mercado que se acaba de cancelar, ya con el commit: manda lo anotado, suelta las dos retenciones, devuelve lo que la pasarela
   cobró entre medias y dice lo que quedó EN LA BASE, sumado por lo que pasó (nunca lo decidido). Repetirlo no mueve nada dos veces (las mismas llaves). */
export async function dineroDelCancelado(opId: string, motivo: Bi): Promise<DevCancelar[]> {
  const pend = (await qAcceso<{ id: string }>({ sistema: "mercado-cancelado" }, `select r.id::text from refunds r where r.payment_id in (select p.id from payments p where p.operation_id = $1::bigint) and r.status = 'pending' and r.manual_at is null
      and r.idem_key like $2 order by r.id`, [opId, `${llaveCancelado(opId, "")}%`])).rows;
  for (const r of pend) await ejecutarDevolucionPago(r.id, { nadieMira: true });
  await saldarSalida(opId, motivo);
  return comoQuedo(opId);
}
/* Lo que el equipo tiene que decidir de un pedido cerrado (lo había revisado con el pedido vivo): por cobro, cuánto. Para quien dice cómo quedó sin pasar por comoQuedo. */
export async function enRevision(opId: string): Promise<Map<string, number>> {
  const R = (await qAcceso<{ id: string; n: number }>({ sistema: "mercado-cancelado" }, `select p.id::text, cobro_queda(p.id) as n from payments p join operations o on o.id = p.operation_id
      where o.id = $1::bigint and ${SALIDA_SQL} and p.kind in ('full', 'extra') and p.status in ('captured', 'partially_refunded') and ${REVISADO_ANTES_SQL}`, [opId])).rows;
  return new Map(R.filter((x) => x.n > 0).map((x) => [x.id, x.n]));
}
/* Cómo está, sin mover nada. */
async function comoQuedo(opId: string): Promise<DevCancelar[]> {
  const L = (await qAcceso<{ id: string; st: string; held: number; falta: number; disputa: boolean; banco: number; cierre: number; llave: string; equipo: boolean; queda: number; revisado: boolean }>({ sistema: "mercado-cancelado" },
    `select p.id::text, case when ${VIVA_SQL} then 'held' else p.status end as st, coalesce((select d.idem_key from refund_dues d where d.operation_id = o.id order by d.id desc limit 1), 'mcx-' || o.id) || '-p' || p.id as llave, ${DEL_EQUIPO_SQL} as equipo, cobro_queda(p.id) as queda, ${REVISADO_ANTES_SQL} as revisado, coalesce(p.held_cents, p.amount_cents) as held, p.amount_cents - p.refunded_cents as falta, cobro_en_disputa(p.id) as disputa, cobro_al_banco(p.id) as banco,
            (select coalesce(sum(r.amount_cents), 0)::int from refunds r where r.payment_id = p.id and r.status = 'done' and r.idem_key like 'drive-dev-%') as cierre
       from payments p join operations o on o.id = p.operation_id where p.operation_id = $1::bigint and p.kind in ('full', 'extra') order by p.id`, [opId])).rows;
  const S = new Map<DevCancelar["e"], number>(), suma = (e: DevCancelar["e"], n: number) => S.set(e, (S.get(e) ?? 0) + n);
  for (const p of L) {
    if (p.st === "held") { suma("retenida", p.held); continue; }
    if (p.st === "released") { suma("liberada", p.held); continue; }
    if (!["captured", "partially_refunded", "refunded"].includes(p.st)) continue;
    const r = await devDeLaLlave(p.id, p.llave);
    if (r) suma(r.e, r.monto);
    else if (p.revisado && p.queda > 0) suma("revision", p.queda);
    else if (p.equipo && !p.revisado && p.falta > 0) suma("fallida", p.falta); // no salió sola y el equipo la resolvió
    else if (p.falta <= 0) suma("hecha", p.cierre); // ya había vuelto todo: el cierre de DoorDash (con su monto) o una devolución de antes (sin cifra)
    else if (p.disputa) suma("disputada", p.falta); // S-98 · espera al banco; ganada, el barrido lo devuelve
    else if (p.banco > 0) suma("banco", p.banco);
    else suma("en_camino", p.falta); // otra devolución de ese cobro sigue en camino: el resto lo manda el barrido (repararMercado)
  }
  return (["revision", "fallida", "disputada", "banco", "cobrada", "en_camino", "hecha", "retenida", "liberada"] as const).flatMap((e) => (S.has(e) ? [{ e, monto: S.get(e)! }] : []));
}

/* A-1, pieza 4 · El dinero de uno que se cerró porque nadie abrió, ya con el commit: manda lo anotado, cobra de lo retenido SOLO el viaje y suelta el resto, y
   devuelve lo que la pasarela cobró de más entre medias. Dice lo que quedó en la base: lo que se queda (queda), lo que vuelve o se suelta (L). Repetirlo no
   mueve nada dos veces. */
export async function dineroDeNadie(opId: string): Promise<{ queda: number; L: DevCancelar[] }> {
  const quien: Acceso = { sistema: "mercado-cancelado" };
  const pend = (await qAcceso<{ id: string }>(quien, `select r.id::text from refunds r where r.payment_id in (select p.id from payments p where p.operation_id = $1::bigint) and r.status = 'pending' and r.manual_at is null
      and r.idem_key like $2 order by r.id`, [opId, `${llaveCancelado(opId, "")}%`])).rows;
  for (const r of pend) await ejecutarDevolucionPago(r.id, { nadieMira: true });
  await liquidarMercado(opId);
  await devolverCancelado(opId);
  // La alerta de un cobro en revisión se abrió en la transacción que cerró: aquí, una vez, se avisa al equipo.
  for (const a of (await qAcceso<{ s: string; ciudad: string; detalle: Bi }>(quien, `select a.subject_id as s, a.city_id as ciudad, a.detail as detalle from money_alerts a join payments p on a.subject_id = 'revisada:' || p.id where a.kind = 'refund_stuck' and p.operation_id = $1::bigint`, [opId])).rows)
    if ((await db().query(`insert into notif_once (key) values ($1) on conflict do nothing`, [a.s])).rowCount) await (await import("./dinero-alertas")).avisarAlEquipo("refund_stuck", { ciudad: a.ciudad, detalle: a.detalle }).catch((e) => console.error(`[mercado] ${a.s}: el aviso al equipo no salió`, e));
  return comoVaNadie(opId);
}
/* Cómo está, sin mover nada. */
export async function comoVaNadie(opId: string): Promise<{ queda: number; L: DevCancelar[] }> {
  const P = (await qAcceso<{ id: string; st: string; held: number; amt: number; queda: number }>({ sistema: "mercado-cancelado" },
    `select p.id::text, p.status as st, coalesce(p.held_cents, p.amount_cents) as held, p.amount_cents as amt, cobro_queda(p.id) as queda
       from payments p where p.operation_id = $1::bigint and p.kind in ('full', 'extra') order by p.id`, [opId])).rows;
  const S = new Map<DevCancelar["e"], number>(), suma = (e: DevCancelar["e"], n: number) => { if (n > 0) S.set(e, (S.get(e) ?? 0) + n); };
  const revisa = await txAcceso({ sistema: "mercado-cancelado" }, (c) => revisadosDeNadie(c, opId));
  let queda = 0, devuelto = false, enRev = 0;
  for (const p of P) {
    const n = revisa.get(p.id);
    if (n !== undefined) { enRev += n; if (n > 0) suma("revision", n); else if (p.st === "refunded") S.set("hecha", S.get("hecha") ?? 0); continue; } // lo decide el equipo; ya devuelto entero, sin cifra
    if (p.st === "held") { suma("retenida", p.held); continue; }
    if (p.st === "released") { suma("liberada", p.held); continue; }
    if (!["captured", "partially_refunded", "refunded"].includes(p.st)) continue;
    queda += p.queda;
    const r = await devDeLaLlave(p.id, llaveCancelado(opId, p.id));
    if (r) { devuelto = true; suma(r.e, r.monto); }
    else suma("liberada", p.held - p.amt);
  }
  // Ya estaba cobrado al cerrarlo (vuelve por devolución): lo que se soltó antes, al cobrar, no es de este cierre.
  if (devuelto) S.delete("liberada");
  // De lo que está en revisión, el negocio se queda el viaje: es lo que se dice que queda cobrado.
  if (enRev > 0) queda += Math.min(enRev, (await db().query<{ v: number }>(`select coalesce(delivery_cents, 0) + coalesce(tip_cents, 0) as v from operations where id = $1::bigint`, [opId])).rows[0]!.v);
  return { queda, L: (["revision", "fallida", "en_camino", "hecha", "retenida", "liberada"] as const).flatMap((e) => (S.has(e) ? [{ e, monto: S.get(e)! }] : [])) };
}

async function ev(c: Q, opId: string, kind: string, actor: "user" | "member" | "system", actorId: string | null, note: Bi) {
  await c.query(`insert into operation_events (operation_id, kind, actor, actor_id, note) values ($1::bigint, $2, $3, $4, $5::jsonb)`, [opId, kind, actor, actorId, JSON.stringify(note)]);
}

/* P-1 · Lo que un pedido cancelado, rechazado o vencido había descontado vuelve al inventario, en la misma transacción que cambia su estado (como pedidos.ts ›
   devolver): las existencias siempre; la cuenta del día, solo si es el mismo día. Lo que va por peso no se descuenta, así que no vuelve. `ops` = la consulta que
   da los pedidos. */
const INVENTARIO_VUELVE_SQL = (ops: string) => `update items i set stock_left = least(9999, i.stock_left + z.q), updated_at = now()
  from (select l.item_id, sum(l.qty)::int as q from operation_lines l join operations o on o.id = l.operation_id join cities ci on ci.id = o.city_id join items a on a.id = l.item_id
         where l.operation_id in (${ops}) and o.kind = 'market_order' and l.weight_est is null and l.sub_of is null and l.status = 'ok'
           and (a.stock_mode = 'qty' or (a.stock_mode = 'day' and a.stock_day = (o.sent_at at time zone ci.timezone - interval '6 hours')::date)) group by l.item_id) z
 where i.id = z.item_id`;

export const devolverInventarioMercado = async (c: PoolClient, opId: string) => { await c.query(INVENTARIO_VUELVE_SQL("select $1::bigint"), [opId]); };

/* ── Vencer: 10 min para aceptar; 10 min para contestar una sustitución (se quita y no se cobra) ── */
export async function vencerMercado(f: { negocio?: string; numero?: string }) {
  const w = f.negocio ? "o.business_id = $1" : f.numero ? "o.number = $1" : "true", v = f.negocio ? [f.negocio] : f.numero ? [f.numero] : [];
  const exp = (await db().query<{ id: string; number: string }>(
    `with v as (update operations o set status = 'expired', updated_at = now() where o.kind = 'market_order' and not o.mayoreo and o.status = 'pending' and o.respond_by <= now() and ${w} returning o.id, o.number),
          inv as (${INVENTARIO_VUELVE_SQL("select v.id from v")}), debe as (${SE_DEBE_SQL(`$${v.length + 1}`)})
     select v.id::text, v.number from v`, [...v, JSON.stringify({ es: "El pedido del mercado venció sin que lo aceptaran", en: "The market order expired without being accepted" })])).rows;
  // {dinero} de merc_exp (0222): lo que de verdad pasó. S-82 · Uno que falla no deja a los demás sin su aviso; el suyo lo termina barrerDeudas.
  await (await import("./barrido-uno")).cadaUno("mercado.vencidos", exp, (x) => x.number, async (x) => {
    await ev(db(), x.id, "expired", "system", null, { es: "No aceptaron a tiempo", en: "Not accepted in time" });
    const L = await saldar(llaveSalida(x.number));
    if (!(await voyADecirlo(llaveSalida(x.number)))) return; // con una tanda larga, el barrido de las deudas pudo decirlo ya
    await avisar(x.number, "merc_exp", { dinero: dineroSinNada(L) }); await dicho(llaveSalida(x.number));
  });
  // MER-0a · Cada pedido con un cambio vencido, por su cuenta y bloqueado: se vence y, si no quedó nada, se cierra solo (una vez, aunque lleguen varios).
  const V = (await db().query<{ number: string }>(
    `select distinct o.number from change_proposals cp join operations o on o.id = cp.operation_id where o.kind = 'market_order' and not o.mayoreo and cp.kind = 'items' and cp.status = 'open' and cp.respond_by <= now() and ${w} order by 1 limit 500`, v)).rows;
  await (await import("./barrido-uno")).cadaUno("mercado.cambios", V, (x) => x.number, async (x) => {
    const luego = await tx(async (c) => {
      const o = await opDe(c, x.number, {}, true);
      if (!o || !(await c.query(`update change_proposals set status = 'expired', answered_at = now() where operation_id = $1::bigint and kind = 'items' and status = 'open' and respond_by <= now()`, [o.id])).rowCount) return null;
      return cerrarSiNada(c, o, x.number);
    });
    if (luego) await luego();
  });
  // 9n-4 · «Está bien, cobrar»: si a los 10 min de mandar el peso el cliente no lo tocó, un recordatorio (una vez por pedido: la marca rec10 es el candado).
  // Con la tarjeta caída no se manda: primero pone otra (entonces sí, si todavía no lo aprobó).
  const rec = (await qAcceso<{ number: string }>({ sistema: "cobros" },
    `update operations o set details = o.details || jsonb_build_object('rec10', now()), updated_at = now()
      where o.kind = 'market_order' and o.status = 'confirmed' and o.status_detail = 'pesado' and o.pay_mode = 'app' and not (o.details ? 'approved_at') and not (o.details ? 'settled_at') and not (o.details ? 'ok_mas')
        and not exists (select 1 from payments p where p.operation_id = o.id and p.status = 'held' and p.failure_code in ${CAPTURA_TERMINAL_SQL})
        and not (o.details ? 'rec10') and (o.details->>'weighed_at')::timestamptz <= now() - interval '10 minutes' and ${w}
      returning o.number`, v)).rows;
  for (const x of rec) await avisar(x.number, "merc_rec10", { mas: "" }).catch(() => undefined);
  // MER-0b (S10) · El «OK por más» sin respuesta también tiene plazo, el mismo de un sustituto: recordatorio a los 5 minutos y, a los 10, vale como «no» (nunca se cobra más por silencio): el mercado corta a lo
  // retenido o lo quita. Las dos preguntas, fijas: $1 el negocio y $2 el pedido, o ninguno en el barrido.
  const de = [f.negocio ?? null, f.negocio ? null : f.numero ?? null];
  const recMas = (await txAcceso({ sistema: "cobros" }, (c) => c.query<{ number: string; mas: number }>(
    `update operations o set details = o.details || jsonb_build_object('rec10', now()), updated_at = now()
      where o.kind = 'market_order' and not o.mayoreo and ${MAS_VIVO_SQL} and not ${CAIDA_SQL} and not (o.details ? 'rec10') and (o.details->>'weighed_at')::timestamptz <= now() - interval '5 minutes' and (o.details->>'weighed_at')::timestamptz + ${PLAZO_OK} > now()
        and ($1::text is null or o.business_id = $1) and ($2::text is null or o.number = $2) returning o.number, (o.details->>'ok_mas')::int as mas`, de))).rows;
  for (const x of recMas) await avisar(x.number, "merc_rec_mas", { mas: money(x.mas) }).catch(() => undefined);
  const X = (await txAcceso({ sistema: "cobros" }, (c) => c.query<{ number: string; negocio: string }>(
    `select o.number, o.business_id as negocio from operations o where o.kind = 'market_order' and not o.mayoreo and ((${MAS_VENCIDO_SQL} and not ${CAIDA_SQL}) or (${MAS_VIVO_SQL} and ${CAIDA_SQL} and ${TARJETA_HASTA_SQL} <= now())) and ($1::text is null or o.business_id = $1) and ($2::text is null or o.number = $2) order by o.id limit 200`, de))).rows;
  await (await import("./barrido-uno")).cadaUno("mercado.okmas", X, (x) => x.number, (x) => vencerOkMas(x.negocio, x.number));
}
const PLAZO_OK = "interval '10 minutes'";
const MAS_VIVO_SQL = `o.status = 'confirmed' and o.status_detail = 'pesado' and o.details ? 'ok_mas' and not (o.details ? 'ok_mas_no') and not (o.details ? 'approved_at') and not (o.details ? 'settled_at')`;
/* Con la tarjeta caída la espera también se acaba: el plazo de «otra tarjeta» de los pedidos de comida (pedido_otra_tarjeta_min), desde que se le avisó o desde que se pidió el OK, lo último.
   Pasado, la pregunta se cierra como un «no» y el mercado decide (cortar menos, esperar o cancelar). Si la pone antes, los 10 minutos empiezan ahí (otra-tarjeta › pagarConOtra). */
const TARJETA_HASTA_SQL = `(select greatest((o.details->>'weighed_at')::timestamptz, coalesce(n.at, cq.updated_at)) + make_interval(mins => cfg_int('pedido_otra_tarjeta_min'))
  from payments cq left join notif_once n on n.key = 'ret_no:' || cq.stripe_payment_intent || ':ya:' || o.user_id::text
 where cq.operation_id = o.id and cq.kind = 'full' and cq.status = 'held' and cq.failure_code in ${CAPTURA_TERMINAL_SQL} order by cq.id limit 1)`;
const MAS_VENCIDO_SQL = `${MAS_VIVO_SQL} and (o.details->>'weighed_at')::timestamptz + ${PLAZO_OK} <= now()`;
async function vencerOkMas(negocio: string, numero: string): Promise<void> {
  // Antes de darlo por no contestado se le pregunta al banco: si soltó la tarjeta, no es que no contestó; falta la tarjeta, y su plazo empieza al avisarle.
  const p = (await db().query<{ id: string }>(`select id::text from operations where number = $1 and business_id = $2 and kind = 'market_order' and status = 'confirmed'`, [numero, negocio])).rows[0];
  if (p) await retencionMuerta(p.id);
  const r = await txAcceso({ negocio }, async (c) => {
    const o = await opConCobros(c, numero, { negocio }); // los cobros primero, como el OK del cliente: gana uno solo
    if (!o) return null;
    if (!(await c.query(`update operations o set details = o.details || jsonb_build_object('ok_mas_no', now(), 'ok_mas_vencio', now()), updated_at = now() where o.id = $1::bigint and not ${CAIDA_SQL} and ${MAS_VENCIDO_SQL}`, [o.id])).rowCount) {
      if (!(await c.query(`update operations o set details = o.details || jsonb_build_object('ok_mas_vencio', now(), 'ok_mas_no', now()), updated_at = now() where o.id = $1::bigint and ${MAS_VIVO_SQL} and ${CAIDA_SQL} and ${TARJETA_HASTA_SQL} <= now()`, [o.id])).rowCount) return null;
      await ev(c, o.id, "extra_no", "system", null, { es: "No puso otra tarjeta a tiempo: no se cobra más de lo que aceptó", en: "No other card in time: nothing over what they agreed to is charged" });
      return { op: o.id, uid: o.uid, S: await marcarSoltadas(c, o.id), caida: true };
    }
    await ev(c, o.id, "extra_no", "system", null, { es: "No contestó a tiempo: no se cobra más de lo retenido", en: "No answer in time: nothing over the hold is charged" });
    return { op: o.id, uid: o.uid, S: await marcarSoltadas(c, o.id), caida: false };
  });
  if (!r) return;
  await soltarMarcadas(r.S);
  await soltarVerificadas(r.uid, r.op, numero);
  if (r.caida) { // a la persona ya se le pidió otra tarjeta; al mercado, que ahora decide
    await (await import("./avisos")).avisarNegocio(negocio, "biz_cobro_no", { num: await deQueEs(r.op), dice: { es: "el cliente todavía no pone otra tarjeta. Corta menos, sigue esperando o cancélalo.", en: "the client has not added another card yet. Cut less, keep waiting or cancel it.", sin: NO_ENTREGUES } }, { href: `/panel/${negocio}/hoy?det=merc:${numero}`, ref: ["order", numero] }).catch(() => undefined);
    return;
  }
  await avisar(numero, "biz_merc_mas_venc", {}).catch(() => undefined);
  await avisar(numero, "merc_mas_venc", {}).catch(() => undefined);
}

/* ── Cliente ── */
export type LineaVista = { id: string; name: Bi; q: number; peso: boolean; est: number; lb: number | null; lbReal: number | null; final: number; foto: string | null; ops: string[]; st: string; subOf: string | null;
  unit: number; opc: OpcionLinea[]; nota: string | null }; // P-1 · precio por unidad o libra con sus opciones; las opciones (ES/EN, centavos) y la nota para quien corta
export type PropVista = { id: string; line: string; name: Bi; cents: number; vence: string; lb: number | null };
export type MercadoVista = {
  numero: string; st: string; detalle: string | null; modo: string; cuando: string; win: string | null; negocio: { id: string; nombre: string; dir: string; alConfirmar: boolean; tel: string | null };
  lineas: LineaVista[]; props: PropVista[]; t: Totales; local: boolean; sub: string; nota: string | null; aprobado: boolean; vence: string | null; plazo: PlazoPedido | null /* esperando respuesta: la hora que guardó la base */; eventos: { k: string; at: string; t: Bi }[];
  rechazo: Bi | null; extra: number; masMin: import("./pedido-minutos-comun").MasMin | null; // C-4a · por qué no lo aceptaron, los minutos pedidos de más (cuando y win ya los llevan) y, en el panel, si se pueden pedir
  // 9n-4 · El mercado pidió tu OK por $X más (el peso real pasa lo retenido) y si dijiste que no («que corten»).
  okMas: number | null; noMas: boolean; noMasSolo: boolean /* venció sin respuesta: nunca se cobra más por silencio */; okMasVence: string | null;
  okEspera: { mas: number; vence: string | null } | null; // se pidió, y la tarjeta ya no se deja cobrar: primero otra (hasta qué hora se espera)
  corrige: boolean; // MER-0a · cambió después de mandarlo: falta el nuevo total
  // 9n · El envío con el repartidor (solo con envío). El cliente ve SU código para recibir; el panel, el de recogida, la oferta y la prueba. Nunca
  // los dos a la vez (lo decide quién pide la vista).
  reparto: RepartoMerc | null;
  // A-1 · Solo para el panel: cuánto vuelve si no se pudo entregar, si ya pasó su plazo en camino y por qué se canceló.
  noEntrega?: import("./encargo-no-entregado").VistaNoEntrega | null; tarde?: boolean; cancelado?: { m: string; t: string | null; noEntrega: boolean } | null; sinCobroTienda?: boolean /* se le puede cobrar en la tienda: nada se cobró ya en la app */; tiendaNo?: "cargos" | "cobrado" | null /* y si no, por qué */; pideOk?: boolean /* sin Cobros: el total pasa lo aprobado, sin decir cuánto (sin-cobros) */; sinCobro?: boolean /* la tarjeta ya no deja cobrar (el monto no viaja: lo lee también quien no lleva Cobros) */;
};
export type RepartoMerc = {
  rep: { id: string; nombre: string } | null; empezo: boolean; llego: boolean; prueba: string[]; foto: string | null; mensajes: { t: Bi; at: string; de: string | null }[]; // de: quien lo escribió (nombre de pila), aunque ya lo lleve otro
 
  codigo: string | null; recogida: string | null; recogido: boolean; pideRec: boolean; oferta: { seg: number; a: string | null; rechazos: number } | null;
  conRepartidores: boolean;
};
const ISO = (x: string) => `to_char((${x}) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`;
/* ¿Se le puede cobrar en la tienda? Y si no, por qué: lleva cargos de la app (se congelan al pedir) o una parte ya se cobró. Lo mismo mira otra-tarjeta › cobrarEnTienda antes de soltar nada. */
async function deTienda(opId: string, negocio: string): Promise<{ sinCobroTienda: boolean; tiendaNo: "cargos" | "cobrado" | null }> {
  const r = (await qAcceso<{ cobrado: boolean; cargos: boolean }>({ negocio }, `select exists (select 1 from payments where payments.operation_id = o.id and ${YA_COBRADO_SQL}) as cobrado, coalesce((${CON_CARGOS_SQL}), false) as cargos from operations o where o.id = $1::bigint`, [opId])).rows[0];
  return { sinCobroTienda: !!r && !r.cobrado && !r.cargos, tiendaNo: r?.cobrado ? "cobrado" : r?.cargos ? "cargos" : null };
}

export async function vistaMercado(numero: string, filtro: { userId?: string; negocio?: string; equipo?: boolean }): Promise<MercadoVista | null> { // equipo = To'Latino mirando el panel: sin la nota de cada línea
  if (!NUM.test(numero)) return null;
  await vencerMercado({ numero });
  if (filtro.negocio && (await yaEraDeOtro(filtro.negocio, numero))) return null;
  const o = (await db().query<{ id: string; status: string; detail: string | null; mode: string; cuando: string; det: Record<string, unknown>; bid: string; bname: string; addr: string | null; alConfirmar: boolean; tel: string | null; pay: string; nota: string | null; resp: string | null; plazo: PlazoPedido | null; masVence: string | null; cxr: string | null; extra: number }>(
    `select o.cancel_reason as cxr, o.extra_min as extra, o.id::text, o.status, o.status_detail as detail, o.mode, ${ISO("o.scheduled_at + make_interval(mins => o.extra_min)")} as cuando, o.details as det,
            b.id as bid, b.name as bname, case when b.works_from_home and not ${VE_LA_CASA("o")} then null else b.address end as addr, (b.works_from_home and b.address is not null and o.status not in ('confirmed', 'done')) as "alConfirmar", b.phone as tel, o.pay_mode as pay, o.customer_note as nota, ${ISO("o.respond_by")} as resp,
            case when o.status = 'pending' and o.respond_by is not null then json_build_object('hasta', ${LIMITE_SQL("o.respond_by", "ci.timezone")}, 'abierto', coalesce(o.answer_from <= now(), true), 'abre', case when o.answer_from > now() then ${LIMITE_SQL("o.answer_from", "ci.timezone")} end) end as plazo,
            ${ISO(`(o.details->>'weighed_at')::timestamptz + ${PLAZO_OK}`)} as "masVence"
       from operations o join businesses b on b.id = o.business_id join cities ci on ci.id = o.city_id
      where o.number = $1 and o.kind = 'market_order' and ($2::uuid is null or o.user_id = $2::uuid) and ($3::text is null or o.business_id = $3)`, [numero, filtro.userId ?? null, filtro.negocio ?? null])).rows[0];
  if (!o) return null;
  const cx = o.det.cxNeg as { m: string; t?: string | null } | undefined;
  const L = (await db().query<Omit<LineaVista, "ops" | "opc"> & { ops0: unknown }>(
    `select l.id::text, l.name, l.qty as q, l.weight_est is not null as peso, l.line_total_cents as est, l.weight_est::float as lb, l.weight_final::float as "lbReal", l.final_cents as final,
            m.url as foto, l.options as ops0, l.status as st, l.sub_of::text as "subOf",
            l.unit_price_cents as unit, case when $2::boolean then null else l.instructions end as nota
       from operation_lines l left join media m on m.id = l.weigh_photo_id where l.operation_id = $1::bigint order by l.id`, [o.id, !!filtro.equipo])).rows;
  const P = (await db().query<PropVista>(
    `select cp.id::text, cp.line_id::text as line, cp.proposed->'name' as name, (cp.proposed->>'cents')::int as cents, ${ISO("cp.respond_by")} as vence, (cp.proposed->>'lb')::float as lb
       from change_proposals cp where cp.operation_id = $1::bigint and cp.kind = 'items' and cp.status = 'open' order by cp.id`, [o.id])).rows;
  const tt = await txAcceso(filtro.userId ? { usuario: filtro.userId } : { negocio: filtro.negocio ?? o.bid }, (c) => totales(c, o.id));
  const espera = tt.caida ? (await qAcceso<{ vence: string | null }>({ sistema: "cobros" }, `select ${ISO(TARJETA_HASTA_SQL)} as vence from operations o where o.id = $1::bigint and ${MAS_VIVO_SQL}`, [o.id])).rows[0] ?? null : null;
  // A-1 · Las notas son del negocio (nombran a quien atiende y lo que escribió): a la página de quien pidió solo va qué pasó y cuándo.
  const E = (await db().query<{ k: string; at: string; t: Bi }>(`select kind as k, ${ISO("at")} as at, case when $2::boolean and note is not null then note else '{"es":"","en":""}'::jsonb end as t from operation_events where operation_id = $1::bigint order by id`, [o.id, !!filtro.negocio && !filtro.userId])).rows;
  const reparto = o.mode === "delivery" ? await repartoDe(o.id, numero, o.bid, o.status, filtro) : null;
  const panel = !!filtro.negocio && !filtro.userId, camino = panel && o.mode === "delivery" && o.status === "confirmed" && o.detail === "camino";
  const { esNoEntrega } = await import("./encargo-no-entregado-comun");
  return {
    noEntrega: camino ? await (await import("./encargo-no-entregado")).vistaNoEntrega(o.id, o.bid) : null, tarde: camino ? await (await import("./entrega-tarde")).vaTarde(o.bid, o.id) : false,
    ...(panel && o.pay === "app" && o.mode === "pickup" ? await deTienda(o.id, o.bid) : { sinCobroTienda: false }),
    sinCobro: panel && o.pay === "app" ? await (await import("./otra-tarjeta")).faltaTarjeta({ negocio: o.bid }, numero) > 0 : false,
    cancelado: panel && o.status === "cancelled" && o.cxr ? { m: o.cxr, t: (o.det.cxNeg as { t?: string | null } | undefined)?.t ?? null, noEntrega: esNoEntrega(o.cxr) } : null,
    rechazo: o.status === "declined" && cx ? motivoCxNegTexto(cx.m, cx.t ?? null) : null, extra: o.extra, masMin: panel && o.status === "confirmed" ? await (await import("./pedido-minutos")).masMinDe(o.bid, o.id) : null,
    numero, st: o.status, detalle: o.detail, modo: o.mode, cuando: o.cuando, win: typeof o.det.window_end === "string" ? hl(Number(o.det.window_end.slice(0, 2)) * 60 + Number(o.det.window_end.slice(3, 5))) : null, negocio: { id: o.bid, nombre: o.bname, dir: o.addr ?? "", alConfirmar: !!o.alConfirmar, tel: o.tel },
    lineas: L.map(({ ops0, ...x }) => { const opc = opcionesDeLinea(ops0); return { ...x, ops: opc.map((z) => z.o.es), opc }; }), props: P, t: tt, local: o.pay !== "app", sub: String(o.det.sub ?? "call"),
    nota: filtro.equipo ? null : o.nota, aprobado: !!o.det.approved_at || !!o.det.settled_at, vence: o.status === "pending" ? o.resp : null, plazo: o.plazo, eventos: E,
    okMas: o.det.ok_mas != null && !o.det.ok_mas_no && tt.mas > 0 && !tt.caida ? tt.mas : null, okEspera: espera && tt.mas > 0 ? { mas: tt.mas, vence: espera.vence } : null, noMas: !!o.det.ok_mas_no, noMasSolo: !!o.det.ok_mas_no && o.det.ok_mas_vencio === o.det.ok_mas_no, okMasVence: o.det.ok_mas != null && !o.det.ok_mas_no && !tt.caida ? o.masVence : null, reparto,
    corrige: o.status === "confirmed" && o.detail === "preparando" && !!o.det.corrige,
  };
}
/* 9n · El repartidor del envío. El código del cliente solo al cliente (y mientras está en curso y con repartidor); el de recogida, la oferta y si
   hay repartidores en la app, solo al panel. */
async function repartoDe(opId: string, numero: string, negocio: string, status: string, filtro: { userId?: string; negocio?: string }): Promise<RepartoMerc> {
  const panel = !!filtro.negocio && !filtro.userId;
  const k = (await db().query<{ rid: string | null; rnombre: string | null; empezo: boolean; llego: boolean; prueba: string[] | null; foto: string | null; cliente: string | null; recogida: string | null;
    recogido: boolean; pide_rec: boolean; con: boolean }>(
    `select o.driver_id::text as rid, d.display_name as rnombre,
            ${empezoSql("o")} as empezo, -- de quien lo lleva ahora: lo que tocó el de antes no cuenta
            ${llegoSql("o", "d.user_id")} as llego,
            (select array_agg(p.kind order by p.kind) from delivery_proofs p where p.operation_id = o.id) as prueba,
            (select p.media_id::text from delivery_proofs p where p.operation_id = o.id and p.kind = 'foto') as foto,
            dc.cliente, dc.recogida, dc.recogido_at is not null as recogido, coalesce(s.pickup_code, false) as pide_rec,
            coalesce(s.who, 'team') <> 'external' and exists (select 1 from delivery_drivers x where x.business_id = o.business_id and x.status = 'active' and x.user_id is not null) as con
       from operations o left join delivery_drivers d on d.id = o.driver_id left join delivery_codes dc on dc.operation_id = o.id left join delivery_settings s on s.business_id = o.business_id
      where o.id = $1::bigint`, [opId])).rows[0]!;
  const vivo = status === "confirmed";
  const msgs = await (await import("./repartidor-ofertas")).mensajesDelPedido(opId, filtro.negocio ? { negocio: filtro.negocio } : { usuario: String(filtro.userId) });
  const of = panel && vivo && !k.rid ? await (await import("./repartidor-ofertas")).ofertaDe(negocio, numero) : null;
  return {
    rep: k.rid && k.rnombre ? { id: k.rid, nombre: panel ? k.rnombre : (k.rnombre.split(" ")[0] ?? k.rnombre) } : null, empezo: k.empezo, llego: k.llego, prueba: k.prueba ?? [], foto: k.foto,
    mensajes: panel ? [] : msgs, codigo: !panel && vivo && k.rid ? k.cliente : null, recogida: panel && vivo && k.pide_rec && k.rid ? k.recogida : null, recogido: k.recogido, pideRec: k.pide_rec,
    oferta: of ? { seg: of.seg, a: of.a, rechazos: of.rechazos } : null, conRepartidores: panel ? k.con : false,
  };
}

async function opDe(c: Q, numero: string, filtro: { userId?: string; negocio?: string }, lock = false) {
  return (await c.query<{ id: string; status: string; detail: string | null; mode: string; bid: string; uid: string; pay: string; det: Record<string, unknown>; driver: string | null }>(
    `select id::text, status, status_detail as detail, mode, business_id as bid, user_id::text as uid, pay_mode as pay, details as det, driver_id::text as driver from operations
      where number = $1 and kind = 'market_order' and not mayoreo and ($2::uuid is null or user_id = $2::uuid) and ($3::text is null or business_id = $3)${lock ? " for update" : ""}`,
    [numero, filtro.userId ?? null, filtro.negocio ?? null])).rows[0] ?? null;
}

/* El pedido bloqueado con el orden del proyecto: primero sus cobros, después él. Declara quién pide (los cobros tienen RLS). */
async function opConCobros(c: PoolClient, numero: string, filtro: { userId: string } | { negocio: string }) {
  await ponerAcceso(c, "userId" in filtro ? { usuario: filtro.userId } : { negocio: filtro.negocio });
  const o = await opDe(c, numero, filtro);
  if (!o) return null;
  await c.query(`select pg_advisory_xact_lock(hashtext('merc-mas:' || $1))`, [o.id]); // MER-0a · nadie cambia el pedido mientras se retiene lo de más
  await tomarCobros(c, o.id);
  return opDe(c, numero, filtro, true);
}

/* 9al-5 · Deshace la transacción del sustituto cuando el alcohol del pedido ya no se puede vender con él. */
class SinAlcohol extends Error { constructor(readonly msg: Bi) { super("alcohol"); } }
export async function decidirSustituto(userId: string, numero: string, prop: string, si: boolean): Promise<ResM> {
  if (!NUM.test(numero) || !ID.test(String(prop))) return no("Ese pedido no existe.", "That order does not exist.");
  await vencerMercado({ numero });
  let r: ResM, luego: (() => Promise<DevCancelar[] | void>) | null = null;
  try { r = await tx(async (c): Promise<ResM> => {
    const o = await opConCobros(c, numero, { userId });
    if (!o) return no("Ese pedido no existe.", "That order does not exist.");
    if (o.status !== "confirmed" || !["preparando", "pesado"].includes(o.detail ?? "") || o.det.approved_at) return no("Este pedido ya cambió. Actualiza la pantalla.", "This order already changed. Refresh the screen.");
    const cp = (await c.query<{ id: string; line: string; p: { item: string; name: Bi; cents: number; q: number; tax: number; lb?: number } }>(
      `select id::text, line_id::text as line, proposed as p from change_proposals where id = $1::bigint and operation_id = $2::bigint and kind = 'items' and status = 'open' and respond_by > now() for update`, [prop, o.id])).rows[0];
    if (!cp) return no("Ese cambio ya no está: pasaron los 10 minutos o ya contestaste.", "That swap is no longer open: 10 minutes passed or you already answered.");
    await c.query(`update change_proposals set status = $2, answered_at = now() where id = $1::bigint`, [cp.id, si ? "accepted" : "declined"]);
    // 9n-4 · Un sustituto por libra entra como línea por peso (lb pedidas = las de la línea que no había): se pesa con su foto como las demás.
    if (si) await c.query(`insert into operation_lines (operation_id, item_id, name, qty, unit_price_cents, line_total_cents, tax_pct, tax_pct_exact, sub_of, weight_est, instructions)
      values ($1::bigint, $2, $3::jsonb, $4, $5, $6, round($7::numeric, 2), $7::numeric, $8::bigint, $9, (select x.instructions from operation_lines x where x.id = $8::bigint and x.operation_id = $1::bigint))`, // P-1 · hereda la nota, no las opciones
      [o.id, cp.p.item, JSON.stringify(cp.p.name), cp.p.lb ? 1 : cp.p.q, cp.p.cents, Math.round(cp.p.cents * (cp.p.lb ?? cp.p.q)), cp.p.tax, cp.line, cp.p.lb ?? null]);
    // 9al-5 · Si el sustituto es alcohol, el pedido entero vuelve a pasar por LA decisión (límite, hora, edad…): si no, no se acepta y no queda nada.
    if (si && (await c.query<{ a: boolean }>(`select ${esAlcoholSql("i")} as a from items i where i.id = $1::bigint`, [cp.p.item])).rows[0]?.a) {
      const A = await decisionDeOperacion(c, o.id);
      if (!A.ok) throw new SinAlcohol(A.msg);
    }
    await ev(c, o.id, si ? "sub_ok" : "sub_no", "user", userId, si ? { es: `Aceptó el cambio: ${cp.p.name.es}`, en: `Accepted the swap: ${cp.p.name.en || cp.p.name.es}` } : { es: "No quiso el cambio: se quita y no se cobra", en: "Declined the swap: removed and not charged" });
    luego = si ? await corregir(c, o, numero, { usuario: userId }) : await cerrarSiNada(c, o, numero);
    return { ok: true };
  }); } catch (e) {
    if (e instanceof SinAlcohol) return no(e.msg.es, e.msg.en);
    const A = errorAlcohol(e); // lo que la base vuelve a exigir al confirmar: su texto, no un 500
    if (A) return no(A.es, A.en);
    throw e;
  }
  if (!r.ok) return r;
  await avisar(numero, "biz_merc_sust", { respuesta: si ? { es: "aceptó", en: "accepted" } : { es: "no quiso", en: "declined" } });
  const D = luego ? await (luego as () => Promise<DevCancelar[] | void>)() : null;
  if (si || !D) return r;
  const d = dineroSinNada(D);
  return { ok: true, mensaje: { es: `No quedó nada de lo que pediste: el pedido se cerró.${d.es}`, en: `Nothing you ordered was left: the order was closed.${d.en}` } };
}

/* «Está bien, cobrar». 9n-4: si el mercado pidió tu OK por $X más (el peso real pasa lo retenido), este toque ES el OK: se retienen esos $X en la
   MISMA tarjeta (con 3-D Secure si el banco lo pide: la pantalla abre la hoja y lo vuelve a mandar con la misma llave) y luego se cobra lo real.
   El monto lo calcula la base (nunca el teléfono).
   Seguridad · S-48 (Mercados) · La pantalla manda lo que mostró: el total real y, si se retiene de más, cuánto. Se compara con el pedido bloqueado (mirarYAprobar),
   antes de retener y otra vez después; lo aprobado queda escrito (approved_total) en esa misma transacción y es el tope de lo que se cobra (liquidarMercado). */
export async function aprobarPeso(userId: string, numero: string, visto?: unknown): Promise<ResM & { cobrado?: number; liberado?: number; bajo?: boolean; dice?: Bi }> {
  if (!NUM.test(numero)) return no("Ese pedido no existe.", "That order does not exist.");
  let m = await mirarYAprobar(userId, numero, visto, 0);
  // Antes de retener más se le pregunta al banco por la primera retención: si ya la soltó, primero va otra tarjeta.
  if (m.q === "falta" && (await retencionMuerta(m.id)).muerta) {
    m = await mirarYAprobar(userId, numero, visto, 0);
    if (m.q === "falta") return { ...PRIMERO_OTRA, cambio: true };
  }
  if (m.q === "falta") {
    const mas = m.mas, r = await retenerMas(userId, m.id, numero, mas);
    if (!r.ok) return r;
    m = await mirarYAprobar(userId, numero, visto, mas);
  }
  if (m.q === "cerrado") return noAprobado(numero, userId);
  if (m.q === "ya") return { ok: true };
  if (m.q === "no") return m.r;
  if (m.q === "falta") return { ...no("Este pedido ya cambió. Actualiza la pantalla.", "This order already changed. Refresh the screen."), cambio: true };
  const t = await liquidarMercado(m.id, { usuario: userId });
  if (t.cobrado) await avisar(numero, "biz_merc_ok", { monto: soloCobros(money(t.cobrado), { es: "los artículos", en: "the total" }) });
  // No se cobró nada: se le dice por qué (el banco todavía no confirma, o ya no se puede), según lo que quedó en la base.
  const d = t.cobrado ? null : await cobroDe(m.id);
  return { ok: true, ...t, ...(m.bajo ? { bajo: true } : {}), ...(d && (d.e === "despues" || d.e === "nunca") ? { dice: { es: d.cliente.es.trim(), en: d.cliente.en.trim() } } : {}) };
}
const PRIMERO_OTRA = no("Primero elige otra tarjeta: la de antes ya no se deja cobrar. No se cobró nada.", "Choose another card first: the earlier one can no longer be charged. Nothing was charged.");
type Mirada = { q: "no"; r: ResM } | { q: "ya" } | { q: "cerrado" } | { q: "falta"; id: string; mas: number } | { q: "ok"; id: string; bajo: boolean };
/* Una mirada entera bajo candado (merc-mas → cobros → pedido): estado, cambios sin contestar, el OK por más y los totales, contra lo que la persona vio. Si no falta
   retener nada, aprueba ahí mismo. `retenido`: lo que se acaba de retener de más (0 la primera vez); si ya no vale, se suelta. Nunca llama a la pasarela con la fila tomada. */
async function mirarYAprobar(userId: string, numero: string, visto: unknown, retenido: number): Promise<Mirada> {
  let suelta: Marcada[] = [], op = "";
  const m = await txAcceso({ usuario: userId }, async (c): Promise<Mirada> => {
    const o = await opConCobros(c, numero, { userId });
    if (!o) return { q: "no", r: no("Ese pedido no existe.", "That order does not exist.") };
    op = o.id;
    if (o.det.approved_at) return { q: "ya" };
    if (["cancelled", "declined", "expired"].includes(o.status)) return { q: "cerrado" };
    const para = async (r: ResM): Promise<Mirada> => { if (retenido) suelta = await marcarSoltadas(c, o.id); return { q: "no", r: retenido ? { ...r, cambio: true } as ResM : r }; };
    if (o.pay !== "app") return para(no("Este pedido se paga en el mercado: aquí no se cobra nada.", "This order is paid at the market: nothing is charged here."));
    if (o.status === "confirmed" && o.det.corrige && o.detail === "preparando") return para({ ...no("El mercado está corrigiendo tu pedido: espera el nuevo total. No se cobró nada.", "The market is correcting your order: wait for the new total. Nothing was charged."), cambio: true });
    if (o.status !== "confirmed" || !["pesado", "listo", "camino"].includes(o.detail ?? "")) return para(no("Todavía no lo han pesado.", "It has not been weighed yet."));
    if ((await c.query(`select 1 from change_proposals where operation_id = $1::bigint and kind = 'items' and status = 'open' limit 1`, [o.id])).rowCount) return para(no("Primero contesta el cambio que te proponen.", "First answer the proposed swap."));
    if (o.det.ok_mas_no) return para(o.det.ok_mas_vencio ? no("Se venció el tiempo para contestar: no se cobra más de lo retenido. Espera a que el mercado mande el nuevo peso.", "The time to answer ran out: nothing over the hold is charged. Wait for the market to send the new weight.") : no("Dijiste que no a pagar más: espera a que el mercado mande el nuevo peso.", "You said no to paying more: wait for the market to send the new weight."));
    const t = await totales(c, o.id);
    if (t.caida && (t.mas > 0 || t.viva > 0)) return para({ ...PRIMERO_OTRA, cambio: true });
    if (t.mas > 0 && o.det.ok_mas == null) return para(no("El peso real pasa lo retenido: el mercado tiene que pedirte el OK o cortar menos.", "The real weight is over the hold: the market has to ask your OK or cut less."));
    const v = montoVisto(visto, { total: t.real, ...(t.mas > 0 ? { deposito: t.mas } : {}) }, { deposito: { es: "se retienen además", en: "also held:" } });
    if (!v.vale) return para({ ok: false, msg: v.msg, cambio: true, vigente: v.vigente });
    // Falta retener: la de más que no alcanza se suelta y se retiene la que sí (retenerMas), con el pedido ya libre.
    if (t.mas > 0) { suelta = await marcarSoltadas(c, o.id); return { q: "falta", id: o.id, mas: t.mas }; }
    // A-1 · El estado se exige en la misma sentencia.
    const u = await c.query(`update operations set details = details || jsonb_build_object('approved_at', now(), 'approved_total', $2::int) where id = $1::bigint and status = 'confirmed' and not (details ? 'approved_at')`, [o.id, t.real]);
    if (!u.rowCount) return { q: "cerrado" };
    await ev(c, o.id, "approved", "user", userId, t.extra > 0 ? { es: `Dijo que está bien: ${money(t.real)} (con ${money(t.extra)} más)`, en: `Approved: ${money(t.real)} (with ${money(t.extra)} more)` } : { es: `Dijo que está bien: ${money(t.real)}`, en: `Approved: ${money(t.real)}` });
    return { q: "ok", id: o.id, bajo: v.bajo };
  });
  await soltarMarcadas(suelta);
  if (op && m.q !== "falta" && m.q !== "ya") await soltarVerificadas(userId, op, numero);
  return m;
}
async function noAprobado(numero: string, userId: string): Promise<ResM> {
  const o = await opDe(db(), numero, { userId });
  if (o?.status === "confirmed" && o.det.approved_at) return { ok: true }; // el doble toque: el otro ya lo aprobó
  if (!o || !["cancelled", "declined", "expired"].includes(o.status) || o.det.approved_at) return no("Este pedido ya cambió. Actualiza la pantalla.", "This order already changed. Refresh the screen.");
  const m = (await db().query<{ motivo: string | null }>(`select cancel_reason as motivo from operations where id = $1::bigint`, [o.id])).rows[0];
  if (m?.motivo === NADIE) return no("Este pedido ya se cerró. Actualiza la pantalla.", "This order is already closed. Refresh the screen.");
  // La deuda la escribió quien lo cerró (si no, aquí); lo retenido de más justo ahora también se suelta. El aviso a las dos partes es de quien cerró.
  await saldarSalida(o.id, { es: "El pedido se canceló antes de aprobar el peso", en: "The order was cancelled before the weight was approved" });
  const d = dineroSinNada(await comoQuedo(o.id));
  return o.status === "cancelled" ? no(`Este pedido se canceló.${d.es}`, `This order was cancelled.${d.en}`) : no(`Este pedido ya se cerró.${d.es}`, `This order is already closed.${d.en}`);
}
/* 9n-4 · Retener lo que falta (el OK por más) en la tarjeta del primer cobro. Idempotente por pedido y tarjeta (la misma llave al volver de la hoja); si cambió el monto, la pasarela suelta lo de antes. */
async function retenerMas(userId: string, opId: string, numero: string, mas: number): Promise<ResM> {
  const c = await db().connect();
  const gd = guardia(c);
  try {
    await c.query("begin");
    await ponerAcceso(c, { usuario: userId });
    await c.query(`select pg_advisory_xact_lock(hashtext('merc-mas:' || $1))`, [opId]);
    // Ya aprobado, ya retenido entero (doble toque, o volvió de la hoja después de que entró) o ahora falta otra cosa: no se retiene; quien llama vuelve a mirar.
    // Tampoco si ya dijo «No, que corten» o el mercado lo está corrigiendo.
    const va = (await c.query(`select 1 from operations o where o.id = $1::bigint and not ${CAIDA_SQL} and ${PIDE_MAS_SQL}`, [opId])).rowCount;
    if (!va || (await totales(c, opId)).mas !== mas) { await c.query("rollback"); return { ok: true }; }
    // Cada retención de más tiene su número (una soltada no se reusa) y su llave lo lleva.
    const seq = (await c.query<{ n: number }>(`select coalesce(max(seq), 0)::int + 1 as n from payments where operation_id = $1::bigint and kind = 'extra'`, [opId])).rows[0]!.n;
    const p = (await c.query<{ pm: string | null; biz: string; city: string; regla: string | null }>(
      `select p.payment_method as pm, p.business_id as biz, p.city_id as city, o.margin_rule_id::text as regla from payments p join operations o on o.id = p.operation_id
        where p.operation_id = $1::bigint and p.kind = 'full' and p.user_id = $2::uuid order by p.id limit 1`, [opId, userId])).rows[0];
    if (!p?.pm) { await c.query("rollback"); return no("No encontramos la tarjeta de este pedido. Llama al mercado para arreglarlo.", "We could not find this order's card. Call the market to sort it out."); }
    // Decisión DE · Retener más de lo aceptado es dinero nuevo; con «No, que corten» el pedido sigue con lo que ya estaba retenido.
    const pn = await puedeCobrarNuevo({ negocio: p.biz, persona: userId }, c);
    if (!pn.ok) { await c.query("rollback"); return { ok: false, msg: textoParte(pn.parte, "cliente") }; }
    const suya = await cuentaDeOperacion(c, opId), T = suya ? { on: suya.cobra, cuenta: suya.cuenta } : await tarjetaDe(p.biz), cuenta = T.cuenta; // 24 dic (1144) · la del primer cobro del pedido
    if (!T.on || !cuenta) { await c.query("rollback"); return no("El mercado no está cobrando con tarjeta ahora. Pídeles que corten menos.", "The market is not taking cards right now. Ask them to cut less."); }
    // BO · M3 · La comisión de lo de más, con la regla de Márgenes que el pedido congeló (la misma con que se cobra al final), no la de fee_rules.
    const fee = Math.min(await comisionDeRegla(c, "merc", mas, p.regla), mas);
    // La tarjeta es la del pedido (aquí no se elige): si ya no está guardada, no se retiene más.
    if (!(await tarjetaParaCobrar(userId, p.pm)).ok) { await c.query("rollback"); return no("La tarjeta de este pedido ya no está guardada. No se cobró nada: pídele al mercado que corte menos.", "This order's card is no longer saved. Nothing was charged: ask the market to cut less."); }
    // La llave dice de qué retención es (su número), nunca el monto: ese lo compara la pasarela. Con `pago`, lo que quedó sin respuesta o verificándose de otra se averigua y se suelta antes.
    const linea = String(seq), idem = `merc-mas-${opId}-${linea}-${p.pm.slice(-24)}`;
    // Lo que el banco confirmó (o tiene pendiente) por otro monto de este pedido ya no se usa: se suelta antes de retener el de ahora.
    await soltarVerifs((await c.query<Verif>(VERIF_SQL, [userId, `merc-mas-${opId}-`, idem])).rows, userId, numero);
    const cliente = await pasarela.cliente(userId, p.pm).catch(() => null);
    // 9al-3/9al-5 (plan alcohol §5.2) · El extra por peso HEREDA el vendedor del primer cobro del pedido (con alcohol, a nombre del negocio; sin alcohol, null
    // y lo de siempre, byte a byte). La pasarela lo exige igual al destino y registrarRetencion anota lo que contestó; la base lo comprueba (0441).
    const aNombreDe = await vendedorDeOperacion(c, opId);
    const ret = await pasarela.retener({ centavos: mas, comision: fee, destino: cuenta, pm: p.pm, cliente, pago: `merc-mas-${opId}-`, idem: `merc-mas-${opId}-${linea}-${p.pm.slice(-24)}`, /* la misma de arriba */ usuario: { id: userId, negocio: p.biz, ciudad: p.city }, meta: { order: numero, business_id: p.biz, kind: "extra" },
      ...(aNombreDe ? { aNombreDe } : {}) });
    if (!ret.ok) { await c.query("rollback"); const d = alNoRetener(ret, { es: "No se cobró nada: pídele al mercado que corte menos.", en: "Nothing was charged: ask the market to cut less." }); return { ...no(d.es, d.en), tarjeta: true }; }
    const demas: Retenida = { pi: ret.pi, que: { es: `Pedido del mercado (se retuvo lo de más con su OK y no se guardó)`, en: `Market order (the extra was held with their OK and not saved)` }, monto: mas, persona: userId, negocio: p.biz, ciudad: p.city, llave: aNombreDe ? `${idem}-a-${aNombreDe}` : idem };
    if (ret.estado === "accion") { await c.query("rollback"); return bancoPide(ret, demas); }
    await gd.tomar(demas);
    await registrarRetencion(c, { opId, userId, negocio: p.biz, city: p.city, total: mas, comision: fee, r: ret, pm: p.pm, kind: "extra", seq });
    await ev(c, opId, "extra_held", "user", userId, { es: `Se retuvieron ${money(mas)} más con su OK`, en: `${money(mas)} more held with their OK` });
    await gd.guardar();
    return { ok: true };
  } catch (e) {
    await gd.fallo();
    throw e;
  } finally { c.release(); }
}
/* 9n-4 · «No, que corten»: el cliente no quiere pagar más; el mercado pesa otra vez (o quita algo) y vuelve a mandar el peso. */
export async function noMasMercado(userId: string, numero: string): Promise<ResM> {
  if (!NUM.test(numero)) return no("Ese pedido no existe.", "That order does not exist.");
  let op = "";
  const L = await txAcceso({ usuario: userId }, async (c) => {
    const o = await opConCobros(c, numero, { userId });
    if (!o || o.status !== "confirmed" || o.detail !== "pesado" || o.det.ok_mas == null || o.det.ok_mas_no || o.det.approved_at) return null;
    await c.query(`update operations set details = details || jsonb_build_object('ok_mas_no', now()), updated_at = now() where id = $1::bigint and details ? 'ok_mas' and not (details ? 'ok_mas_no') and not (details ? 'approved_at')`, [o.id]);
    await ev(c, o.id, "extra_no", "user", userId, { es: "No quiso pagar más: que corten", en: "Did not want to pay more: cut less" });
    op = o.id;
    return marcarSoltadas(c, o.id); // no quiere pagar más: lo que ya se hubiera retenido de más vuelve
  });
  if (!L) return no("Este pedido ya cambió. Actualiza la pantalla.", "This order already changed. Refresh the screen.");
  await soltarMarcadas(L);
  await soltarVerificadas(userId, op, numero);
  await avisar(numero, "biz_merc_mas_no", {});
  return { ok: true };
}

export async function cancelarMercado(userId: string, numero: string): Promise<ResM> {
  if (!NUM.test(numero)) return no("Ese pedido no existe.", "That order does not exist.");
  await vencerMercado({ numero });
  const o = await tx(async (c) => {
    const x = await opDe(c, numero, { userId }, true);
    if (!x || x.status !== "pending") return null;
    await c.query(`update operations set status = 'cancelled', cancelled_by = 'user', cancelled_at = now(), updated_at = now() where id = $1::bigint`, [x.id]);
    await c.query(INVENTARIO_VUELVE_SQL("select $1::bigint"), [x.id]);
    await ev(c, x.id, "cancelled", "user", userId, { es: "Lo canceló el cliente antes de que lo aceptaran", en: "Cancelled by the customer before acceptance" });
    await seDebe(c, { opId: x.id, idem: llaveSalida(numero), motivo: { es: "El cliente canceló el pedido del mercado", en: "The client cancelled the market order" }, por: "policy", actorId: userId });
    return x;
  });
  if (!o) return no("Ya no se puede cancelar: el mercado lo aceptó. Escríbeles o pide ayuda.", "It can no longer be cancelled: the market accepted it. Message them or ask for help.");
  // S-82 · Lo que de verdad pasó con el dinero, en la pantalla y en su aviso (con todo suelto, la pantalla dice lo de siempre).
  const k = llaveSalida(numero), L = await saldar(k);
  if (await avisarSuDinero(k, L)) await dicho(k);
  if (todoSuelto(L)) return { ok: true };
  const t = conEspacio(dineroCliente(L)), s = vistaSoltada(L[0]);
  return { ok: true, ...(s ? { soltada: s } : {}), mensaje: { es: `Cancelado.${t.es}`, en: `Cancelled.${t.en}` } };
}

/* ── Negocio ── */
export type FilaMerc = { numero: string; who: string; modo: string; cuando: string; n: number; st: string; detalle: string | null; est: number; vence: string | null; rep: string | null; corrige: boolean; peso: boolean /* lleva algo por libra: solo entonces se habla de pesar */ };
export async function mercadoHoy(negocio: string): Promise<FilaMerc[]> {
  await vencerMercado({ negocio });
  return (await db().query<FilaMerc>(
    `select /* pantalla */ o.number as numero, coalesce(u.first_name, 'Cliente') as who, o.mode as modo, to_char((o.scheduled_at + make_interval(mins => o.extra_min)) at time zone ci.timezone, 'FMHH12:MI AM') as cuando,
            exists (select 1 from operation_lines l where l.operation_id = o.id and l.weight_est is not null) as peso,
            (select count(*)::int from operation_lines l where l.operation_id = o.id and l.sub_of is null) as n, o.status as st, o.status_detail as detalle,
            coalesce((o.details->>'est_cents')::int, o.total_cents) as est, case when o.status = 'pending' then ${ISO("o.respond_by")} end as vence,
            (select d.display_name from delivery_drivers d where d.id = o.driver_id) as rep, o.status = 'confirmed' and o.status_detail = 'preparando' and o.details ? 'corrige' as corrige
       from operations o join users u on u.id = o.user_id join cities ci on ci.id = o.city_id
      where o.business_id = $1 and o.kind = 'market_order' and not o.mayoreo and (o.status in ('pending', 'confirmed') or (o.status = 'done' and o.done_at > now() - interval '12 hours' and not ${YA_ERA_DE_OTRO()}))
      order by o.status = 'pending' desc, o.scheduled_at limit 30`, [negocio])).rows;
}

/* 9n-4 · «mas» = mandar el peso pidiendo el OK del cliente por lo que pasa de lo retenido («Pedir OK por $X más»).
   9n · «camino» = el envío listo para el repartidor lo lleva el mercado mismo (sin repartidor asignado). */
export type PasoMerc = "aceptar" | "rechazar" | "mandar" | "mas" | "listo" | "camino" | "entregado";
export async function pasoMercado(negocio: string, numero: string, paso: PasoMerc, actorId: string, motivo?: unknown): Promise<ResM> {
  if (!NUM.test(numero)) return no("Ese pedido no existe.", "That order does not exist.");
  await vencerMercado({ negocio });
  // Con un «no» claro del banco no sale ni se entrega (si solo no contesta, sí: el barrido lo cobra). Se pregunta antes de tomar los candados.
  if (paso === "listo" || paso === "camino" || paso === "entregado") {
    const v = (await db().query<{ id: string; como: "recoge" | "camino" | "envio" }>(`select id::text, case when mode = 'pickup' then 'recoge' when status_detail = 'camino' then 'camino' else 'envio' end as como from operations where number = $1 and business_id = $2 and kind = 'market_order' and status = 'confirmed' and pay_mode = 'app'`, [numero, negocio])).rows[0];
    const mu = v ? await retencionMuerta(v.id) : null;
    if (v && mu?.muerta) { const m = NO_SALGA(v.como === "recoge" && mu.parte ? "envio" : v.como); return { ...no(m.es, m.en), sinCobro: true }; }
  }
  // Al mandar el peso también se pregunta: si la soltó y nadie lo había anotado, queda anotado y no se pide el OK por más sobre una tarjeta caída.
  if (paso === "mandar" || paso === "mas") {
    const p = (await db().query<{ id: string }>(`select id::text from operations where number = $1 and business_id = $2 and kind = 'market_order' and status = 'confirmed' and pay_mode = 'app'`, [numero, negocio])).rows[0];
    if (p) await retencionMuerta(p.id);
  }
  let despues: (() => Promise<void>) | null = null, soltada: SoltadaVista | undefined, dice: Bi | undefined, neutro: Bi | undefined, suelta: Marcada[] = [];
  const r = await tx(async (c): Promise<ResM> => {
    await ponerAcceso(c, { negocio });
    await c.query(`select pg_advisory_xact_lock(hashtext('pedido:' || $1))`, [negocio]);
    const o = await opConCobros(c, numero, { negocio });
    if (!o) return no("Ese pedido no existe.", "That order does not exist.");
    const cambio = no("Este pedido ya cambió. Actualiza la pantalla.", "This order already changed. Refresh the screen.");
    if (paso === "aceptar" || paso === "rechazar") {
      if (o.status !== "pending") return cambio;
      if (paso === "aceptar") {
        await c.query(`update operations set status = 'confirmed', status_detail = 'preparando', stage = 'accepted', confirmed_at = now(), answered_at = now(), updated_at = now() where id = $1::bigint`, [o.id]);
        await ev(c, o.id, "accepted", "member", actorId, { es: "Aceptado · lo están armando", en: "Accepted · being prepared" });
        despues = () => avisar(numero, "merc_ok", {});
      } else {
        // C-4a (K1, regla 8) · Con su motivo de la lista: la misma lista y el mismo lugar que Comida (pedido-cancelar-comun, details.cxNeg); se traduce al leer.
        const x = motivo && typeof motivo === "object" ? motivo as { m?: unknown; t?: unknown } : {}, mo = leerMotivoCxNeg(x.m, x.t);
        if (!mo.ok) return mo;
        if (o.mode !== "delivery" && SOLO_ENTREGA_CX.includes(mo.m)) return no("Ese motivo es solo para pedidos con entrega.", "That reason is only for delivery orders.");
        await c.query(`update operations set status = 'declined', details = details || jsonb_build_object('cxNeg', jsonb_build_object('m', $2::text, 't', $3::text)), answered_at = now(), updated_at = now() where id = $1::bigint`, [o.id, mo.m, mo.t]);
        await c.query(INVENTARIO_VUELVE_SQL("select $1::bigint"), [o.id]);
        await ev(c, o.id, "declined", "member", actorId, { es: "El mercado no puede hoy", en: "The market cannot today" });
        // S-82 · Lo retenido se suelta y, si Stripe ya lo había cobrado, vuelve solo (lib/devolucion-sola.ts); si el proceso se corta, lo termina el barrido.
        await seDebe(c, { opId: o.id, idem: llaveSalida(numero), motivo: { es: "El mercado no puede (rechazó el pedido)", en: "The market cannot (declined the order)" }, por: "business", actorId: null });
        despues = async () => {
          const L = await saldar(llaveSalida(numero)), n = dineroNegocio(L);
          soltada = vistaSoltada(L[0]); dice = { es: `Listo: el cliente sabe.${n.es}`, en: `Done: the client knows.${n.en}` };
          await avisar(numero, "merc_no", { dinero: conMotivo(motivoCxNegTexto(mo.m, mo.t), conEspacio(dineroCliente(L))) }); await dicho(llaveSalida(numero));
        };
      }
      return { ok: true };
    }
    if (o.status !== "confirmed") return cambio;
    // P-3 (DF) · No quedó nada de lo que pidió (todo «No hay», sin sustituto aceptado): no sale ni se entrega vacío. Se cierra como «El mercado no puede» y se
    // suelta la tarjeta entera. Con un sustituto esperando su respuesta, primero contesta.
    if ((paso === "mandar" || paso === "mas" || paso === "listo") && (o.detail === "preparando" || o.detail === "pesado")) {
      const q = (await c.query<{ quedan: number; espera: number }>(QUEDAN_LINEAS_SQL, [o.id])).rows[0]!;
      if (!q.quedan && q.espera) return no("Espera la respuesta del cliente al cambio (10 min).", "Wait for the customer’s answer to the swap (10 min).");
      if (!q.quedan) {
        const cierra = await cerrarSinNada(c, o.id, numero, "member", actorId);
        despues = async () => {
          const D = await cierra(), n = dineroNegocio(D);
          soltada = vistaSoltada(D[0]); dice = { es: `${NADA_QUEDO.es}${n.es}`, en: `${NADA_QUEDO.en}${n.en}` }; neutro = NADA_QUEDO;
        };
        return { ok: true };
      }
    }
    if (paso === "mandar" || paso === "mas") {
      if (o.detail !== "preparando" && o.detail !== "pesado") return cambio;
      const f = (await c.query<{ sin: number; prop: number }>(
        `select count(*) filter (where l.weight_est is not null and l.status = 'ok' and l.weight_final is null)::int as sin,
                (select count(*)::int from change_proposals cp where cp.operation_id = $1::bigint and cp.kind = 'items' and cp.status = 'open') as prop
           from operation_lines l where l.operation_id = $1::bigint`, [o.id])).rows[0]!;
      if (f.sin) return no(`Falta pesar ${f.sin} ${f.sin === 1 ? "artículo" : "artículos"} con su foto.`, `${f.sin} ${f.sin === 1 ? "item still needs" : "items still need"} weighing with a photo.`);
      if (f.prop) return no("Espera la respuesta del cliente al cambio (10 min).", "Wait for the customer’s answer to the swap (10 min).");
      // MER-0a · Lo retenido de más con un OK que no se terminó de aprobar no vale para este peso: se suelta y, si hace falta, se vuelve a pedir.
      if (!o.det.approved_at) suelta = await marcarSoltadas(c, o.id);
      const t = await totales(c, o.id);
      const pide = o.pay === "app" && t.mas > 0;
      if (pide && t.caida) return no(`El total real (${money(t.real)}) pasa lo que el cliente aceptó (${money(t.ret)}) y su tarjeta ya no se deja cobrar. Corta menos; para pedir su OK por más, primero tiene que poner otra tarjeta.`, `The real total (${money(t.real)}) is over what the client agreed to (${money(t.ret)}) and their card can no longer be charged. Cut less; to ask their OK for more, they first have to add another card.`, { es: "El total real pasa lo que el cliente aprobó. Corta menos y manda el peso otra vez.", en: "The real total is over what the client approved. Cut less and send the weight again." });
      if (pide && paso === "mas") { const pn = await puedeCobrarNuevo({ negocio, persona: o.uid }, c); if (!pn.ok) return { ok: false, msg: { es: `${textoParte(pn.parte, "negocio").es} Corta menos: se cobra hasta lo ya retenido.`, en: `${textoParte(pn.parte, "negocio").en} Cut less: only what is already held can be charged.` } }; }
      if (pide && paso !== "mas") return no(`El total real (${money(t.real)}) pasa lo retenido (${money(t.ret)}). Corta menos o pide su OK por ${money(t.mas)} más: sin su OK no se cobra más.`, `The real total (${money(t.real)}) is over the hold (${money(t.ret)}). Cut less or ask their OK for ${money(t.mas)} more: without their OK no more is charged.`, SIN_SU_OK);
      // Cada vez que se manda el peso: el OK por más es el de ESTE peso (lo calcula la base) y el recordatorio de los 10 min vuelve a contar.
      await c.query(`update operations set status_detail = 'pesado', details = (details - 'ok_mas' - 'ok_mas_no' - 'ok_mas_vencio' - 'rec10' - 'corrige') || jsonb_build_object('weighed_at', now()) || case when $2::int > 0 then jsonb_build_object('ok_mas', $2::int) else '{}'::jsonb end, updated_at = now() where id = $1::bigint`, [o.id, pide ? t.mas : 0]);
      await ev(c, o.id, "weighed", "member", actorId, pide ? { es: `Pesado · total real ${money(t.real)} · pide su OK por ${money(t.mas)} más`, en: `Weighed · real total ${money(t.real)} · asks their OK for ${money(t.mas)} more` } : { es: `Pesado · total real ${money(t.real)}`, en: `Weighed · real total ${money(t.real)}` });
      despues = () => (pide ? avisar(numero, "merc_mas", { monto: money(t.real), mas: money(t.mas) }) : avisar(numero, "merc_pesado", { monto: money(t.real) }));
      return { ok: true };
    }
    if (paso === "listo") {
      if (o.detail !== "pesado") return no("Primero manda el peso al cliente.", "First send the weight to the customer.");
      // 9n-4 · Sin el OK por lo que pasa de lo retenido, no sale: o corta menos y manda el peso otra vez, o espera el OK.
      if (o.det.ok_mas_no) return o.det.ok_mas_vencio ? no("Se venció el tiempo para contestar: corta menos y manda el peso otra vez.", "The time to answer ran out: cut less and send the weight again.") : no("Dijo que no a pagar más: corta menos y manda el peso otra vez.", "They said no to paying more: cut less and send the weight again.");
      // MER-0a · Retenido y sin aprobar (el proceso se cortó): tampoco sale.
      if (o.pay === "app") {
        const t = await totales(c, o.id), falta = (n: number) => no(`Falta el OK del cliente por ${money(n)} más (o corta menos y manda el peso otra vez).`, `The customer's OK for ${money(n)} more is missing (or cut less and send the weight again).`, SIN_SU_OK);
        if (t.mas > 0) return falta(t.mas);
        if (t.viva > 0 && !o.det.approved_at) return falta(t.viva);
      }
      // 9n · Con repartidores en la app (y sin app externa), el envío queda listo para el repartidor: se ofrece o se asigna (y con «Ofrecer solo», sale
      // solo). Sin repartidores, lo lleva el mercado como antes.
      const rep = o.mode === "delivery" && !!(await c.query(
        `select 1 from delivery_drivers x left join delivery_settings s on s.business_id = x.business_id
          where x.business_id = $1 and x.status = 'active' and x.user_id is not null and coalesce(s.who, 'team') <> 'external' limit 1`, [negocio])).rowCount;
      // 9dd-3 · Con el respaldo de DoorDash para este envío (regla del mercado, ciudad encendida, todo lo que exige), también queda «listo»: lo lleva DoorDash.
      const drv = o.mode === "delivery" && !rep && (await (await import("./drive-despacho")).driveSePuede(c, o.id)).ok;
      const d = o.mode === "delivery" && !rep && !drv ? "camino" : "listo";
      await c.query(`update operations set status_detail = $2, stage = $3, ready_at = now(), updated_at = now() where id = $1::bigint`, [o.id, d, d === "camino" ? "on_the_way" : "ready"]);
      await ev(c, o.id, d === "camino" ? "on_the_way" : "ready", "member", actorId, d === "camino" ? { es: "Va en camino", en: "On the way" } : rep ? { es: "Listo · sale con el repartidor", en: "Ready · goes out with the driver" } : { es: "Listo para recoger", en: "Ready for pickup" });
      despues = rep ? async () => { await (await import("./repartidor-auto")).asignarSolos({ negocio, numero }).catch(() => 0); }
        : drv ? async () => {
          // 9dd-10 · Pesado temprano: DoorDash espera a la franja que eligió el cliente (respaldoDrive mira A SU HORA y dice «lo llevará»); a su hora lo manda el barrido.
          if (!(await (await import("./drive-despacho")).respaldoDrive(negocio, numero, "nadie_en_linea").catch(() => false))) await avisar(numero, "merc_listo", {});
        }
        : () => avisar(numero, d === "camino" ? "merc_camino" : "merc_listo", {});
      return { ok: true };
    }
    // 9n · El envío listo para el repartidor lo lleva el mercado mismo (nadie lo tomó, o prefiere llevarlo): «Va en camino», como antes.
    if (paso === "camino") {
      if (o.mode !== "delivery" || o.detail !== "listo") return cambio;
      if (o.driver) return no("Ya lo tiene un repartidor: quítaselo primero si lo vas a llevar tú.", "A driver already has it: remove them first if you will take it yourself.");
      if (await (await import("./drive-despacho")).driveVivo(c, o.id, true)) return no("Lo lleva DoorDash: si lo vas a llevar tú, cancela primero la entrega de DoorDash.", "DoorDash has it: if you will take it yourself, cancel the DoorDash delivery first.");
      await c.query(`update delivery_offers set status = 'cancelled' where operation_id = $1::bigint and status = 'open'`, [o.id]);
      await c.query(`update operations set status_detail = 'camino', stage = 'on_the_way', updated_at = now() where id = $1::bigint`, [o.id]);
      await ev(c, o.id, "on_the_way", "member", actorId, { es: "Va en camino · lo lleva el mercado", en: "On the way · the market delivers it" });
      despues = () => avisar(numero, "merc_camino", {});
      return { ok: true };
    }
    if (o.detail !== "listo" && o.detail !== "camino") return no("Primero márcalo listo.", "Mark it ready first.");
    // 9n · Lo lleva el repartidor: «Entregado» es suyo (con la prueba) y ahí se cobra lo real. El mercado no lo cierra mientras lo tiene (guardián
    // mercadoConRepartidor; la base tampoco lo deja sin la prueba del repartidor: operations_prueba).
    if (o.mode === "delivery" && o.driver) return no("Lo lleva el repartidor: él marca «Entregado» con la prueba. Si no puede terminarlo, quítale el pedido y márcalo tú.", "The driver has it: they mark it “Delivered” with proof. If they cannot finish it, remove them from the order and mark it yourself.");
    // 9dd-3 · Lo lleva DoorDash: «Entregado» lo dice DoorDash (y ahí se cobra lo real: entregadoPorDoorDash).
    if (o.mode === "delivery" && (await (await import("./drive-despacho")).driveVivo(c, o.id))) return no("Lo lleva DoorDash: se marca entregado solo cuando DoorDash lo entrega.", "DoorDash has it: it is marked delivered only when DoorDash delivers it.");
    // 9dd-10 (revisión) · DoorDash lo DEVOLVIÓ a la tienda: no se entregó; se cierra como devuelto (devueltoPorDoorDash, también desde el barrido), nunca «Entregado».
    if (o.mode === "delivery" && (await c.query(`select 1 from drive_deliveries where operation_id = $1::bigint and status = 'returned'`, [o.id])).rowCount) return no("DoorDash lo devolvió a la tienda: no se entregó. El pedido se cierra como devuelto.", "DoorDash returned it to the store: it was not delivered. The order closes as returned.");
    if (o.mode === "delivery" && o.detail === "listo") return no("Primero «Va en camino» (o dáselo a un repartidor).", "First “On the way” (or give it to a driver).");
    await c.query(`update operations set status = 'done', status_detail = 'done', stage = $2, done_at = now(), updated_at = now() where id = $1::bigint`, [o.id, o.mode === "delivery" ? "delivered" : "picked_up"]);
    await ev(c, o.id, o.mode === "delivery" ? "delivered" : "picked_up", "member", actorId, o.mode === "delivery" ? { es: "Entregado", en: "Delivered" } : { es: "Lo recogió", en: "Picked up" });
    // Si el cliente no tocó «Está bien», se cobra lo real al recoger o entregar (nunca más de lo retenido).
    await porDecir(c, o.id);
    // El monto cobrado lo dice «Pedido cobrado» al liquidar; aquí se le dice al negocio lo que de verdad pasó.
    if (o.pay === "app") despues = async () => { const d = await cobrarYDecir(o.id, () => liquidarMercado(o.id, { negocio }), async () => undefined); if (d.e !== "sin") dice = { es: `Listo.${d.negocio.sin.es}`, en: `Done.${d.negocio.sin.en}` }; };
    return { ok: true };
  }).catch((e: unknown): ResM => {
    suelta = []; // la transacción no quedó: nada se soltó en la base
    const msg = textoParteFuera(e, "negocio"); // Decisión DE · al aceptar, la base exige a las dos partes
    if (msg) return { ok: false, msg };
    throw e;
  }).catch((e: unknown): ResM => {
    // 9al-7 · Un pedido con alcohol para recoger no pasa a «Lo recogió» sin una revisión de identificación en regla: lo decide la base
    // (operations_alcohol_mostrador, 0444: sin_revision; operations_alcohol_entregado, 0443: alcohol_entrega); aquí solo se traduce.
    if (["sin_revision", "alcohol_entrega"].includes((e as { hint?: string })?.hint ?? "")) return no("Antes de entregarlo, revisa la identificación de quien recoge.", "Before handing it over, check the pickup person’s ID.");
    throw e;
  });
  await soltarMarcadas(suelta);
  if (r.ok && despues) await (despues as () => Promise<void>)();
  return r.ok && (soltada || dice) ? { ok: true, ...(soltada ? { soltada } : {}), ...(dice ? { mensaje: dice } : {}), ...(neutro ? { neutro } : {}) } : r;
}

/* Pesar una línea: peso real + foto de la balanza (subida por quien pesa). La base calcula lo que se cobra. */
export async function pesarLinea(negocio: string, numero: string, linea: string, lb: number, foto: string, actorId: string): Promise<ResM> {
  if (!NUM.test(numero) || !ID.test(String(linea))) return no("Esa línea no existe.", "That line does not exist.");
  let luego: (() => Promise<void>) | null = null;
  const r = await tx(async (c): Promise<ResM> => {
    const o = await opConCobros(c, numero, { negocio });
    if (!o || o.status !== "confirmed" || !["preparando", "pesado"].includes(o.detail ?? "") || o.det.approved_at) return no("Este pedido ya no se puede pesar.", "This order can no longer be weighed.");
    const p = await pesarUna(c, { op: o.id, linea, lb, foto, actor: actorId });
    if (!p.ok) return p;
    await ev(c, o.id, "line_weighed", "member", actorId, { es: `${p.nombre}: pidió ${p.est} lb · pesó ${p.lb} lb`, en: `${p.nombre}: asked ${p.est} lb · weighed ${p.lb} lb` });
    if (p.cambio) luego = await corregir(c, o, numero, { negocio });
    return { ok: true };
  });
  if (r.ok && luego) await (luego as () => Promise<void>)();
  return r;
}

/* MER-0b · El pedido con su sustituto y con los otros que ya esperan respuesta (la persona puede aceptarlos todos), por las mismas reglas de DoorDash (drive_prohibido): el motivo si no lo lleva y el mercado no tiene otra forma de entregarlo. */
async function sustitutoSinDrive(c: PoolClient, op: string, negocio: string, linea: string, x: { item: string; cents: number; libras: number }): Promise<Bi | null> {
  const o = (await c.query<{ con: boolean; mi: number | null; ids: string[]; sub: number; libras: number }>(
    `select exists (select 1 from operation_drive_splits s where s.operation_id = o.id) as con, nullif(o.details->'to'->>'mi', '')::float8 as mi, z.ids || w.ids as ids, z.sub + w.sub as sub, z.libras + w.libras as libras
       from operations o, lateral (select coalesce(array_agg(l.item_id::text) filter (where l.item_id is not null), '{}') as ids, coalesce(sum(coalesce(l.final_cents, l.line_total_cents)), 0)::int as sub, coalesce(sum(coalesce(l.weight_final, l.weight_est)), 0)::float8 as libras
                                     from operation_lines l where l.operation_id = o.id and l.status = 'ok' and l.id <> $2::bigint) z,
            lateral (select coalesce(array_agg(cp.proposed->>'item'), '{}') as ids, coalesce(sum(round((cp.proposed->>'cents')::numeric * coalesce((cp.proposed->>'lb')::numeric, (cp.proposed->>'q')::numeric))), 0)::int as sub, coalesce(sum((cp.proposed->>'lb')::numeric), 0)::float8 as libras
                       from change_proposals cp where cp.operation_id = o.id and cp.kind = 'items' and cp.status = 'open' and cp.respond_by > now() and cp.line_id is distinct from $2::bigint) w where o.id = $1::bigint`, [op, linea])).rows[0];
  if (!o?.con) return null;
  const DD = await import("./drive-despacho"), car = { negocio, sub: o.sub + x.cents, millas: o.mi, articulos: [...o.ids, x.item], libras: o.libras + x.libras };
  return DD.soloPickupDrive(c, car, await DD.driveSePuede(c, car));
}

/* «No hay»: se quita (no se cobra) o se propone un sustituto del mismo mercado que el cliente acepta en 10 min. */
export async function noHay(negocio: string, numero: string, linea: string, sustituto: string | null, actorId: string): Promise<ResM> {
  if (!NUM.test(numero) || !ID.test(String(linea)) || (sustituto != null && !ID.test(String(sustituto)))) return no("Esa línea no existe.", "That line does not exist.");
  let aviso: Record<string, Bi> | null = null, luego: (() => Promise<void>) | null = null;
  const r = await tx(async (c): Promise<ResM> => {
    const o = await opConCobros(c, numero, { negocio });
    if (!o || o.status !== "confirmed" || !["preparando", "pesado"].includes(o.detail ?? "") || o.det.approved_at) return no("Este pedido ya no se puede cambiar.", "This order can no longer be changed.");
    const l = (await c.query<{ name: Bi; q: number; peso: boolean; item: string | null; lb: number | null }>(`select name, qty as q, weight_est is not null as peso, item_id::text as item, weight_est::float as lb from operation_lines where id = $1::bigint and operation_id = $2::bigint and status = 'ok' and sub_of is null for update`, [linea, o.id])).rows[0];
    if (!l) return no("Esa línea ya no está.", "That line is gone.");
    // Se marca «no hay» solo cuando ya se sabe que el cambio sigue: un sustituto que no se puede ofrecer deja la línea y el pedido como estaban.
    const marcar = () => c.query(`update operation_lines set status = 'out', weight_final = null, weigh_photo_id = null where id = $1::bigint`, [linea]);
    if (sustituto) {
      // MER-0b (S5) · Quien pidió «no lo cambies» no recibe sustitutos: lo que no hay se quita y no se cobra.
      if (o.det.sub === "no") return no("Pidió que no le cambien nada: quítalo y no se cobra.", "They asked for no substitutions: remove it and it is not charged.");
      const s = (await c.query<{ name: Bi; cents: number; tax: number | null; k: string }>(
        `select name, coalesce(oferta_precio(id, $3::uuid), price_cents) as cents, tasa_articulo_o_nula(items.id, (select nb.city_id from businesses nb where nb.id = items.business_id))::float as tax, coalesce(shop_kind, 'unid') as k from items ${VENTA_NEGOCIO_SQL("$2")}
          where id = $1::bigint and business_id = $2 and module = 'shop' and removed_at is null and status = 'live' and sell and not in_store_only and not exists (select 1 from item_mayoreo im where im.item_id = items.id and im.enabled) and ${CONTROL_OK("items")}
            and (not ${esAlcoholSql("items")} or (exists (select 1 from operations x where x.id = $4::bigint and x.alcohol) and ${alcoholOkSql("items")}))`, [sustituto, negocio, o.uid, o.id])).rows[0];
      // 9al-5 · De 21+ solo un alcohol que la base deja vender y en un pedido que ya lleva alcohol (el cliente lo acepta y, al aceptarlo, el pedido entero
      // vuelve a pasar por LA decisión: decidirSustituto). Nunca alcohol en un pedido sin alcohol (su cobro no salió a nombre del negocio).
      if (!s || sustituto === l.item) return no("Ese producto no se puede ofrecer.", "That product cannot be offered.");
      // Porción C (regla 12) · Sin tasa no se vende, tampoco como sustituto: aquí lo lee el negocio, que es quien lo arregla.
      if (s.tax === null) return no(`«${s.name.es}» no se puede ofrecer: le falta el impuesto. Míralo en Lo que vendes.`, `“${s.name.en || s.name.es}” cannot be offered: its tax is missing. Check it in What you sell.`);
      // MER-0b · Si este pedido solo puede ir por DoorDash, un sustituto que DoorDash no lleva lo dejaría sin quien lo entregue: se dice cuál, antes de proponerlo.
      // 9n-4 · Por libra: se piden las mismas libras de la línea que no había (o 1 lb si era por unidad) y se pesa con su foto; el precio es por libra.
      const lb = s.k === "peso" ? (l.peso ? l.lb ?? 1 : 1) : null, porLb = lb != null ? "/lb" : "";
      if (o.mode === "delivery") {
        const nd = await sustitutoSinDrive(c, o.id, negocio, linea, { item: sustituto, cents: Math.round(s.cents * (lb ?? (l.peso ? 1 : l.q))), libras: lb ?? 0 });
        if (nd) return no(`Con ese producto DoorDash no puede llevar el pedido. ${nd.es}`, `With that product DoorDash can’t take the order. ${nd.en}`);
      }
      await marcar();
      await c.query(`insert into change_proposals (operation_id, kind, proposed, side, respond_by, created_by, line_id) values ($1::bigint, 'items', $2::jsonb, 'customer', now() + interval '10 minutes', $3, $4::bigint)`,
        [o.id, JSON.stringify({ item: sustituto, name: { es: s.name.es, en: s.name.en || s.name.es }, cents: s.cents, q: l.peso ? 1 : l.q, tax: s.tax, ...(lb != null ? { lb } : {}) }), actorId, linea]);
      await ev(c, o.id, "sub_proposed", "member", actorId, { es: `No hay ${l.name.es}: proponen ${s.name.es} (${money(s.cents)}${porLb}${lb != null ? ` · ${lb} lb` : ""})`, en: `Out of ${l.name.en || l.name.es}: proposing ${s.name.en || s.name.es} (${money(s.cents)}${porLb}${lb != null ? ` · ${lb} lb` : ""})` });
      aviso = { articulo: { es: l.name.es, en: l.name.en || l.name.es }, sustituto: { es: `${s.name.es} ${money(s.cents)}${porLb}`, en: `${s.name.en || s.name.es} ${money(s.cents)}${porLb}` } };
    } else { await marcar(); await ev(c, o.id, "line_out", "member", actorId, { es: `No hay ${l.name.es}: se quita y no se cobra`, en: `Out of ${l.name.en || l.name.es}: removed and not charged` }); }
    luego = await corregir(c, o, numero, { negocio });
    return { ok: true };
  });
  if (r.ok && luego) await (luego as () => Promise<void>)();
  if (r.ok && aviso) await avisar(numero, "merc_sust", aviso);
  return r;
}

/* A-1 · Los pedidos del mercado cancelados y cobrados que todavía no tienen su devolución pedida (la llave es la de llaveCancelado): los de un negocio ($1), o
   los de todos (null), los más viejos primero. Una sola consulta: la que repara (repararMercado) y la que elige a qué negocios ir (lib/barrido.ts ›
   negociosConRetenido). La sostiene operations_merc_cancelado_idx (0562). Un pedido al por mayor no entra: lo devuelve el motor de los encargos, con su llave. */
/* Nadie abrió: queda comisión en un cobro del que ya volvió todo menos el viaje, sin nada en camino ni en disputa (alias o y p). */
const COMISION_NADIE_SQL = `select p.id::text, p.stripe_payment_intent as pi, p.fee_cents as fee, o.id::text as op, o.status as st, o.cancel_reason as motivo, o.business_id as b
      from operations o join payments p on p.operation_id = o.id where ($1::text is null or o.business_id = $1) and ($2::bigint is null or o.id = $2) and o.updated_at > now() - interval '60 days' and o.kind = 'market_order' and not o.mayoreo and o.status = 'cancelled' and o.cancel_reason = '${NADIE}' and p.kind in ('full', 'extra') and p.status in ('captured', 'partially_refunded') and p.fee_cents > 0 and p.amount_cents > p.refunded_cents
      and coalesce(o.delivery_cents, 0) + coalesce(o.tip_cents, 0) >= (select coalesce(sum(y.amount_cents - y.refunded_cents), 0) from payments y where y.operation_id = o.id and y.kind in ('full', 'extra') and y.status in ('captured', 'partially_refunded'))
      and not exists (select 1 from refunds r join payments y on y.id = r.payment_id where y.operation_id = o.id and r.status = 'pending') and not exists (select 1 from disputes d where d.payment_id = p.id and d.status in ${DISPUTA_VIVA})
      and not exists (select 1 from money_alerts a where a.kind = 'refund_stuck' and a.subject_id = 'cancelacion:mcf-' || o.id || '-p' || p.id)
      order by o.updated_at, p.id limit $3`;
const COBRADO_SIN_VOLVER = `p.operation_id = o.id and p.kind in ('full', 'extra') and p.status in ('captured', 'partially_refunded') and p.amount_cents > p.refunded_cents and cobro_queda(p.id) > 0 and not cobro_en_disputa(p.id)
                      and not exists (select 1 from refunds r where r.payment_id = p.id and (r.status = 'pending' or split_part(r.idem_key, '~fallida-', 1) in ('mcx-' || o.id || '-p' || p.id, 'sal-' || o.number || '-p' || p.id)))`;
/* S-82 · De una salida: solo lo que no tiene una deuda abierta (esas las termina barrerDeudas) ni resolvió ya el equipo. De «nadie abrió»: lo que pasa del viaje, como siempre. */
/* La de un negocio, con lo rechazado y lo vencido; la de todos (cada minuto), solo los cancelados: es lo que tiene índice (0562). */
const CERRADO_SQL = "o.status in ('cancelled', 'declined', 'expired')";
const CERRADOS_COBRADOS_SQL = `select o.id::text as op, o.status as st, o.cancel_reason as motivo, o.business_id as b from operations o
      where ($1::text is null or o.business_id = $1) and o.kind = 'market_order' and not o.mayoreo and ${CERRADO_SQL} and o.updated_at > now() - interval '60 days'
        and ((${SALIDA_SQL} and not exists (select 1 from refund_dues d where d.operation_id = o.id and d.status <> 'done') and exists (select 1 from payments p where ${COBRADO_SIN_VOLVER} and not ${DEL_EQUIPO_SQL}))
          or (o.status = 'cancelled' and o.cancel_reason = '${NADIE}' and coalesce(o.delivery_cents, 0) + coalesce(o.tip_cents, 0) < (select coalesce(sum(y.amount_cents - y.refunded_cents), 0) from payments y where y.operation_id = o.id and y.kind in ('full', 'extra') and y.status in ('captured', 'partially_refunded'))
            and exists (select 1 from payments p where ${COBRADO_SIN_VOLVER} and not ${REVISADO_ANTES_SQL} and not exists (select 1 from money_alerts a where a.kind = 'refund_stuck' and a.subject_id = 'cancelacion:mcx-' || o.id || '-p' || p.id))))
      order by o.updated_at, o.id limit $2::int`;
const CANCELADOS_COBRADOS_SQL = CERRADOS_COBRADOS_SQL.replace(CERRADO_SQL, "o.status = 'cancelled'");
export const negociosPorDevolver = async (): Promise<string[]> => [...(await qAcceso<{ b: string }>({ sistema: "barrido" }, CANCELADOS_COBRADOS_SQL, [null, 500])).rows, ...(await qAcceso<{ b: string }>({ sistema: "barrido" }, COMISION_NADIE_SQL, [null, null, 500])).rows].map((x) => x.b);
/* Lo que quedó a medias (la pasarela falló): un pedido que no se dio con algo retenido o cobrado → su deuda, escrita si falta, y saldar (saldarSalida); terminado sin cobrar, o cerrado porque
   nadie abrió (solo el viaje) → liquidar. */
export async function repararMercado(negocio: string) {
  const L = (await qAcceso<{ op: string; st: string; motivo: string | null }>({ negocio },
    `select p.operation_id::text as op, o.status as st, o.cancel_reason as motivo from payments p join operations o on o.id = p.operation_id
      where p.business_id = $1 and p.status = 'held' and o.kind = 'market_order' and not o.mayoreo and
        not ((o.status = 'done' or (o.status = 'cancelled' and o.cancel_reason = '${NADIE}')) and exists (select 1 from payments p where p.operation_id = o.id and p.status = 'held' and ${YA_NO_SE_COBRA}))
        and (o.status in ('declined', 'expired', 'cancelled', 'done')
          or o.status = 'confirmed' and o.details ? 'approved_at' and not (o.details ? 'settled_at') and not ${YA_NO_SE_COBRA} and p.updated_at < now() - interval '2 minutes') -- 25 dic · aprobó el peso y el banco no contestó
      order by p.held_at nulls first, p.id limit 20`, [negocio])).rows;
  const C = (await qAcceso<{ op: string; st: string; motivo: string | null }>({ negocio }, CERRADOS_COBRADOS_SQL, [negocio, 20])).rows;
  const N = (await qAcceso<{ op: string; st: string; motivo: string | null }>({ negocio }, COMISION_NADIE_SQL, [negocio, null, 20])).rows; // A-1 · la comisión del viaje que falta devolverle
  // MER-0a · Lo de más que se soltó en la base y la pasarela todavía no contestó.
  await soltarMarcadas((await qAcceso<Marcada>({ negocio }, `select p.id::text, p.stripe_payment_intent as pi, coalesce(p.held_cents, p.amount_cents) as held, o.number as num, p.user_id::text as uid, p.business_id as biz, p.city_id as city
    from payments p join operations o on o.id = p.operation_id where p.business_id = $1 and p.status = 'released' and p.failure_code = 'soltar' and p.kind = 'extra' and o.kind = 'market_order' order by p.updated_at, p.id limit 20`, [negocio])).rows);
  // MER-0a · El proceso se cortó entre retener y aprobar, y ese OK ya no está en pie: lo de más se suelta (con el pedido tomado se vuelve a mirar).
  const S = (await qAcceso<{ op: string; num: string }>({ negocio }, `select o.id::text as op, o.number as num from operations o join payments p on p.operation_id = o.id
      where p.business_id = $1 and p.kind = 'extra' and p.status = 'held' and o.kind = 'market_order' and not o.mayoreo and o.status = 'confirmed' and not (o.details ? 'approved_at') and (${SIN_OK_SQL} or ${CAIDA_SQL}) order by p.id limit 20`, [negocio])).rows;
  await (await import("./barrido-uno")).cadaUno(`mercado.sinok ${negocio}`, S, (x) => `op ${x.op}`, async (x) => {
    await soltarMarcadas(await txAcceso({ negocio }, async (c) => ((await opConCobros(c, x.num, { negocio })) ? marcarSoltadas(c, x.op, true) : [])));
  });
  const T = [...L, ...C, ...N].filter((x, i, a) => a.findIndex((y) => y.op === x.op) === i);
  // 9t9 · Lo más viejo primero (antes sin orden) y cada pedido por su cuenta (lib/barrido-uno.ts): uno que falla no deja a los demás sin cobrar o liberar.
  await (await import("./barrido-uno")).cadaUno(`mercado.reparar ${negocio}`, T, (x) => `op ${x.op}`, async (x) => {
    if (SE_COBRA({ status: x.st, motivo: x.motivo })) { await liquidarMercado(x.op, { negocio }); if (x.st === "cancelled") await devolverCancelado(x.op); return; }
    await saldarSalida(x.op); // la que sigue retenida, la próxima vuelta; a las dos partes les avisa barrerDeudas, si nadie lo dijo
  });
}

/* Avisos (al cliente con enlace a su pedido; al negocio con enlace al detalle). */
/* {dinero} de merc_no y merc_exp (0222; antes la plantilla decía «No se cobró nada» a secas, también con la retención todavía en la tarjeta). */
const conMotivo = (m: Bi, d: Bi | string): Bi => { const y = typeof d === "string" ? { es: d, en: d } : d; return { es: ` Motivo: ${m.es}.${y.es}`, en: ` Reason: ${m.en}.${y.en}` }; };
async function avisar(numero: string, tpl: `biz_${string}`, extra: import("./aviso-dinero").VarsNegocio): Promise<void>;
async function avisar(numero: string, tpl: `${"merc" | "ord"}_${string}`, extra: Record<string, string | Bi>): Promise<void>;
async function avisar(numero: string, tpl: string, extra: import("./aviso-dinero").VarsNegocio | Record<string, string | Bi>) {
  const { avisar: a, avisarNegocio } = await import("./avisos");
  const o = (await db().query<{ uid: string; biz: string; negocio: string; cliente: string | null }>(
    `select o.user_id::text as uid, b.id as biz, b.name as negocio, u.first_name as cliente from operations o join businesses b on b.id = o.business_id join users u on u.id = o.user_id where o.number = $1`, [numero])).rows[0];
  if (!o) return;
  if (tpl.startsWith("biz_")) await avisarNegocio(o.biz, tpl, { cliente: o.cliente ?? { es: "Un cliente", en: "A customer" }, num: numero, ...extra }, { href: `/panel/${o.biz}/hoy?det=merc:${numero}`, ref: ["order", numero] });
  else await a(o.uid, tpl, { negocio: o.negocio, num: numero, ...extra }, { href: `/mercado/${numero}`, ref: ["order", numero] });
}
