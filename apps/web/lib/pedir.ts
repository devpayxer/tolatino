import { decideAceptarSolo, type TopeAuto } from "./aceptar-solo";
import { VE_LA_CASA } from "./lugar-pedido";
import { cerrarLlave, llaveCambiada } from "./llave-servidor"; // Seguridad · S-65
import { FOTO_ITEM } from "./foto-se-ve";
import { diasEspeciales, horasDelDia } from "./dias-especiales";
import { textoParteFuera } from "./partes-vivas";
import { VENTAS_SQL, populares, type Ventas30 } from "./menu-ventas";
import { CONTROL_OK, PLATO_VIVO, SECCION_MENU_VISIBLE } from "./visible-publico";
import { platosGuardadosDe } from "./platos-guardados";
import { PUNTO_PUBLICO } from "./punto";
import { noEstaGuardada } from "./tarjeta-viva";
import "server-only";
import { pagoDicho } from "./deposito-comun";
import { guardia } from "./guardia-retencion";
import { esNoEntrega, type NoEntrega } from "./encargo-no-entregado-comun";
import { cfgSql } from "./config";
import { EN, LIMITE_SQL, PEDIDO_MIN, plazoPedidoAhora, type PlazoPedido } from "./plazo-negocio";
import { topePersona } from "./tope-persona";
import type { QueryResult, QueryResultRow } from "pg";
import { db } from "./db";
import { ponerAcceso, qAcceso } from "./acceso-db";
import type { Lang } from "./idioma";
import { AGOTADO_SQL, QUEDAN_SQL, type Av } from "./menu";
import { vencer } from "./pedidos";
import { cobrarOperacion, registrarRetencion, retenerPedido, soltarSuelta, pedidoDeOtroIntento, soltarVerificacionVieja, tarjetaDe, tarjetaRechazada, type Retenida } from "./cobros";
import { cuponDe, impuestoConDescuento } from "./cupon-seguidores";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { reglaCargos } from "./margenes";
import { precioVistoVale, reglaVistaVale, type PrecioVisto } from "./margenes-calculo";
import { cargosDe, type ReglaCargos } from "./margenes-calculo";
import { congelarDrive, reglaDriveDe } from "./drive-dinero";
import { cargoDrive, claveDrive, pedidoParaDrive, reglaDriveVistaVale } from "./drive-dinero-calculo";
import { alcoholOkSql, datoPublico, decidirAlcohol, edadAlPedir, EN_LA_MANO, errorAlcohol, esAlcoholSql, VENTA_NEGOCIO_SQL } from "./alcohol-venta";
import type { MotivoAlcohol } from "./alcohol-comun";
import { errorCamion, guardarParada, paradasDe, reservarParada, type PlanParada } from "./camion";
import type { ParadaVista } from "./camion-comun";
import { ajustesApertura, apartarApertura, errorApertura, fechasApertura, reservarApertura, type DiaApertura, type PlanApertura } from "./apertura";
import { errorEncargo, fechasPosibles, guardarEncargo, negocioEncargo, puedeCancelar, reglasCarrito, reservarEncargo, type DiaEncargo, type EntregaPlan, type ModoEncargo, type LineaEncargo, type Personalizado, type PlanEncargo } from "./encargos";
import { LISTO_AHORA_SQL } from "./pedido-tarde-comun";
import { diaBoton, diaLargo, diaTexto, FRANJA_MIN, type ClaseEncargo, franjaTexto, horaPared, momentoTexto, type ReglaItem } from "./encargos-comun";
import { errorFranja, franjaPara, franjasHoy, guardarFranja, LLENA_HORA, LLENA_HOY } from "./tope-franja";
import { envioPara, zonaDe, type Tramo } from "./tramos-envio";
import { APRUEBA_CASHAPP, CARTERAS, carteraVale, type Cartera } from "./pagos/carteras";
import { errorRecibe, guardarRecibe, leerRecibe, RECIBE_ALCOHOL, RECIBE_APAGADO, RECIBE_DOORDASH } from "./recibe-otra";
import { errorAlergia, guardarPeticion, leerPeticion, noAtiendeAlergias } from "./alergia-pedido";
import { notaLinea } from "./nota-linea";
import { leerCombos } from "./combos";
import { lineaDePedido, lineasConPartes, ponerCombos, sinOpciones, SIN_COMPLETO, type CobroCompleto, type OpGuardada } from "./linea-pedido";
import type { Mal } from "./linea-menu";
import { llegoSql, cargosAppSql, totalPagaSql } from "./reparto-comun";

/* El menú que ve el cliente (pestaña Menú de la ficha, Resumen · menú y checkout) y las reglas del pedido de Comida
   con pago en el local (Fase 2 · bloque 2b). El servidor decide todo: qué se ve, qué se puede pedir, a qué precio,
   cuándo está listo. La pantalla solo muestra; al enviar, el servidor vuelve a calcular y validar cada línea. */

type Bi = { es: string; en: string };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Q = { query: <R extends QueryResultRow = any>(text: string, values?: unknown[]) => Promise<QueryResult<R>> };
const tx = (x: Partial<Bi> | null | undefined, es: boolean) => ((es ? x?.es : x?.en || x?.es) ?? "").trim();
const hm2m = (hm: string) => { const [h = 0, m = 0] = hm.split(":").map(Number); return h * 60 + m; };
export const hora = (m: number) => { m = ((Math.round(m) % 1440) + 1440) % 1440; const h = Math.floor(m / 60), mm = m % 60; return `${h % 12 || 12}:${String(mm).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`; };
const horaCorta = (m: number) => { m = ((m % 1440) + 1440) % 1440; const h = Math.floor(m / 60), mm = m % 60; return `${h % 12 || 12}${mm ? `:${String(mm).padStart(2, "0")}` : ""} ${h < 12 ? "AM" : "PM"}`; };
const DN = (es: unknown) => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return [E2("DOM", "SUN"), E2("LUN", "MON"), E2("MAR", "TUE"), E2("MIÉ", "WED"), E2("JUE", "THU"), E2("VIE", "FRI"), E2("SÁB", "SAT")]; };
const diasL = (d: number[], es: boolean) => {
  const S = [...d].sort().join();
  return S === "0,1,2,3,4,5,6" ? "" : S === "1,2,3,4,5" ? (es ? "LUN–VIE" : "MON–FRI") : S === "0,6" ? (es ? "SÁB Y DOM" : "SAT AND SUN")
    : [1, 2, 3, 4, 5, 6, 0].filter((z) => d.includes(z)).map((z) => DN(es)[z]!).join(" · ");
};
/* Horario propio de un plato o su categoría (Panel · Menú): fuera de la ventana = no se puede pedir; la etiqueta como el
   prototipo (TLMenu.hrs): otro día → los días; antes → DESDE; durante, si termina antes de medianoche → HASTA. */
function ventana(av: Av | null, dow: number, now: number, es: boolean): { off: boolean; l: string | null; hasta: number | null; cuando: string } | null {
  if (!av || !Array.isArray(av.d)) return null;
  const inDay = av.d.includes(dow), off = !inDay || now < av.f || now >= av.t;
  const l = !inDay ? diasL(av.d, es) : now < av.f ? `${es ? "DESDE" : "FROM"} ${horaCorta(av.f)}` : av.t < 1440 ? `${es ? "HASTA" : "UNTIL"} ${horaCorta(av.t)}` : null;
  // Lo que dice el plato al abrirlo fuera de su hora: «Se sirve de 11 AM a 3 PM» y, si no es todos los días, cuáles.
  const dias = av.d.length < 7 ? ` · ${diasL(av.d, es)}` : "", cuando = `${av.f <= 0 && av.t >= 1440 ? (es ? "Se sirve todo el día" : "Served all day") : av.f <= 0 ? `${es ? "Se sirve hasta las" : "Served until"} ${horaCorta(av.t)}` : av.t >= 1440 ? `${es ? "Se sirve desde las" : "Served from"} ${horaCorta(av.f)}` : es ? `Se sirve de ${horaCorta(av.f)} a ${horaCorta(av.t)}` : `Served from ${horaCorta(av.f)} to ${horaCorta(av.t)}`}${dias}`;
  return { off, l: l || null, hasta: inDay && av.t < 1440 ? av.t : null, cuando };
}

export type PItem = {
  id: string; sec: string; name: string; desc: string; cents: number; tax: number | null /* porción C · su tasa en %; null = sin tasa: se ve y no se pide */; alc: boolean /* es alcohol: su impuesto va aparte y el cupón no lo toca */; img: string | null; tags: string[]; grp: string[];
  ago: boolean; left: number | null; maxQ: number; extra: number; nosell: boolean; sinCobro: boolean; hrsOff: boolean; hrsL: string | null; hrsC: string | null /* fuera de su hora: cuándo se sirve */; hasta: number | null;
  pick: boolean; dlv: boolean; // se pide para pickup / para delivery (Panel · Menú › Se piden)
  was: number | null; // C-008 · el precio del menú cuando una oferta en vivo (Novedades) lo baja: sale tachado. Nunca un número escrito a mano.
  lb: 1 | 0.5 | 0.25 | null; // C-6 · va por libra y de a cuánto (con comida.cobro_completo); null = por unidades
  encargo: ReglaItem | null; // P-2 · se hace por encargo (días antes, paquete, mínimo y lo que se personaliza): se pide con fecha (PedidoIn.encargo)
  edad: number; // 9al-5 · 21 = de 21+ (la pantalla pinta «21+»); si se puede pedir lo dice nosell (lo que es alcohol, solo si la base lo vende: alcoholOkSql)
};
/* C-6 · min, y el max y lo que abre cada opción, solo con comida.cobro_completo: los lee lib/linea-menu.ts. Un hueco de combo es un grupo con clave «c» + id. */
export type PGrp = { id: string; name: string; req: boolean; min?: number; max: number; o: { l: string; k: string; cents: number; off: boolean; max?: number; abre?: readonly string[] }[] };
export type PSec = { id: string; name: string; note: string; items: string[] };
export type PSlot = { v: string; l: string };
export type PEstado = {
  canOrd: boolean; later: boolean; closed: boolean; closedT: string; closedS: string; readyMin: number; now: number; openAt: number | null;
  sched: boolean; slots: PSlot[]; free: boolean; freeLeft: number | null; low: number; dia: string;
  encargos: { on: boolean; efectivo: boolean; entrega: boolean }; // P-2 · toma encargos (aunque esté cerrado, en pausa o pasado el último pedido), si se pagan en efectivo al recoger y si los entrega (P-2b)
  camion: { solo: boolean /* todo lo que vende sale en sus paradas */; paradas: ParadaVista[] } | null; // C-9 · un camión con paradas (lib/camion.ts)
  demora: number | null; // C-4b · minutos que se corre «lo antes posible» porque la cocina está llena (ya sumados); null = ahora no hay sitio: solo con hora
  llenas?: { pick: PSlot[]; dlv: PSlot[] }; // C-4b · las horas que salieron de slots y slotsD por estar llenas: la pantalla nueva las enseña apagadas. No se pueden pedir
  otraPersona: boolean; // C-7a · se puede pedir para otra persona
  propinaRecoger: boolean; // C-7a · se puede dejar propina al recoger, con tarjeta
  otroDia: { fecha: string; dia: Bi; corto: Bi; modos: ("delivery" | "pickup")[] } | null; // F-1 · recibe pedidos para otro día (el primero con sitio), con las formas de ese día
  auto: boolean; // acepta pedidos al instante ahora (abierto y sin pausa): con tarjeta, se cobra al enviar
  autoTope: TopeAuto; // C-4a · desde cuánto un pedido es grande y lo decide una persona
  // Delivery (Panel · Entrega): las formas de entrega de ahora, en el orden del diseño (delivery primero), y sus reglas.
  modes: ("delivery" | "pickup")[]; slotsD: PSlot[];
  dlv: { tramos: Tramo[] | null /* C-7a · el envío según la distancia; fee y min son los de su dirección (sin ella, los del primer tramo) */; zone: number; fee: number; free: number; min: number; travel: number; tip: boolean; ext: string | null; hasta: number | null; d1: number; d2: number } | null;
};
export type DirEntrega = { id: string; label: string; street: string; apt: string | null; zip: string; mi: number | null; dentro: boolean; drop: DropPref | null };
export type DropPref = { drop: "mano" | "puerta"; at: string[]; note: string };
export type MenuPublico = {
  negocio: { id: string; nombre: string; direccion: string | null; alConfirmar: boolean; telefono: string | null; pickupNote: string; lat: number | null; lng: number | null; pro: boolean };
  secs: PSec[]; items: Record<string, PItem>; grps: Record<string, PGrp>; pop: string[]; estado: PEstado; desde: number; vacio: boolean;
  dir: DirEntrega | null; // la dirección predeterminada de la persona y si este negocio llega
  guardados: string[];     // 9t · los platos de este menú que la persona guardó (el corazón de la hoja del plato; lib/platos-guardados.ts)
  cargos: ReglaCargos;     // BO · la regla del cargo de servicio y del pedido pequeño que rige en la ciudad (solo con tarjeta; la pantalla solo la MUESTRA)
  tarjeta: boolean;        // A-2 · D3 · este negocio cobra con tarjeta: al pagar viene puesta (pagar/page.tsx), así que el carrito no puede decir efectivo
  efectivo: "siempre" | "recoger" | "entrega" | null; pide: boolean; // A-2 · además cobra en efectivo: en todas sus formas de entrega, solo al recoger o solo al entregar · toma pedidos en la app (para decir el pago en la ficha)
};

export type Base = {
  id: string; name: string; cat: string; plan: string; address: string | null; alConfirmar: boolean; phone: string | null; lat: number | null; lng: number | null; city: string;
  tz: string; dow: number; hm: string; hoy: string; mes: string; open: boolean; cerrado: boolean; off: Record<string, { reason?: string }>; mods: string[];
  last_min: number; pause_until: string | null; busy_min: number; low_alert: number;
  pickup: boolean; pay_cash_pickup: boolean; pay_card: boolean; prep_min: number; scheduled_orders: boolean; auto_accept: boolean; auto_max_cents: number; grande_platos: number; pickup_note: Bi | null; casa: boolean;
  delivery: boolean; sin_punto: boolean /* tiene delivery pero su local no está en el mapa */; pay_cash_delivery: boolean; ask_tip: boolean; tramos: Tramo[] | null; otra: boolean; tip_pick: boolean /* C-7a · también al recoger, con tarjeta */; zone_mi: number; fee_cents: number; free_over_cents: number; min_order_cents: number;
  travel_min: number; last_delivery_min: number; who: string; external_app: string | null;
};

export async function base(c: Q, negocio: string) {
  const r = await c.query<Base>(
    `select b.id, b.name, b.category_id as cat, s.plan, b.address, b.works_from_home as casa, b.phone, ${PUNTO_PUBLICO("b")}, b.city_id as city,
            ci.timezone as tz, extract(dow from now() at time zone ci.timezone)::int as dow, to_char(now() at time zone ci.timezone, 'HH24:MI') as hm,
            (now() at time zone ci.timezone)::date::text as hoy, to_char(now() at time zone ci.timezone, 'YYYY-MM') as mes,
            negocio_abierto(b.id, now() at time zone ci.timezone) as open,
            coalesce(b.closed_on = (now() at time zone ci.timezone)::date, false) or coalesce(b.temp_closed_until > now(), false) as cerrado,
            b.modules_off as off, b.modules_on as mods,
            coalesce(ms.last_min, 15) as last_min, case when ms.pause_until > now() then ms.pause_until::text end as pause_until,
            coalesce(ms.busy_min, 0) as busy_min, coalesce(ms.low_alert, 3) as low_alert,
            coalesce(ds.pickup, true) as pickup, coalesce(ds.pay_cash_pickup, true) as pay_cash_pickup, coalesce(ds.pay_card, false) as pay_card,
            coalesce(ds.prep_min, 20) as prep_min, coalesce(ds.scheduled_orders, true) as scheduled_orders, coalesce(ds.auto_accept, false) as auto_accept,
            coalesce(ds.auto_max_cents, 15000) as auto_max_cents, ${cfgSql("pedido_grande_platos")} as grande_platos,
            ds.pickup_note, coalesce(ds.delivery, false) and b.geo_publico is not null as delivery, /* sin punto en el mapa no hay desde dónde medir: no se ofrece (el panel le dice al dueño que ponga el pin) */ coalesce(ds.delivery, false) and b.geo_publico is null as sin_punto, coalesce(ds.pay_cash_delivery, false) as pay_cash_delivery, coalesce(ds.ask_tip, true) as ask_tip, coalesce(ds.ask_tip, true) and flag_en_ciudad('comida.propina_recoger', b.city_id) as tip_pick, flag_en_ciudad('comida.otra_persona', b.city_id) as otra,
            case when b.category_id = 'NEG-FOOD' and flag_en_ciudad('comida.tramos_envio', b.city_id) then ds.tramos end as tramos,
            coalesce(ds.zone_mi, 3) as zone_mi, coalesce(ds.fee_cents, 300) as fee_cents, coalesce(ds.free_over_cents, 0) as free_over_cents,
            coalesce(ds.min_order_cents, 0) as min_order_cents, coalesce(ds.travel_min, 15) as travel_min, coalesce(ds.last_delivery_min, 0) as last_delivery_min,
            coalesce(ds.who, 'team') as who, ds.external_app
       from businesses b join business_stats_cache s on s.business_id = b.id join cities ci on ci.id = b.city_id
       left join menu_settings ms on ms.business_id = b.id left join delivery_settings ds on ds.business_id = b.id
      where b.id = $1 and b.status = 'active'`,
    [negocio],
  );
  const b = r.rows[0];
  return b ? { ...b, zone_mi: zonaDe(b.zone_mi, b.tramos) } : null;
}

/* Rangos de hoy en minutos (el que pasa de medianoche termina después de 1440) y el de ayer que sigue abierto. */
async function rangosHoy(c: Q, negocio: string, dow: number, ymd: string) {
  const r = await c.query<{ weekday: number; open: boolean; ranges: [string, string][] }>(
    `select weekday, open, ranges from business_hours where business_id = $1 and module = '' and weekday in ($2, ($2 + 6) % 7)`, [negocio, dow]);
  const hoy = r.rows.find((d) => d.weekday === dow), ayer = r.rows.find((d) => d.weekday === (dow + 6) % 7);
  // 9n-10 · Hoy con sus días especiales y la temporada: un feriado o fuera de temporada no ofrece horas; un día con horas propias, esas.
  const esp = horasDelDia(await diasEspeciales(c, negocio, ymd, 1), ymd);
  const R: [number, number][] = [];
  for (const [a, b] of ayer?.open ? ayer.ranges : []) { const A = hm2m(a), B = hm2m(b); if (B <= A && B > 0) R.push([0, B]); }
  for (const [a, b] of esp ?? (hoy?.open ? hoy.ranges : [])) { const A = hm2m(a), B = hm2m(b); R.push([A, B <= A ? B + 1440 : B]); }
  return R.sort((x, y) => x[0] - y[0]);
}

const mitad = (m: number) => Math.ceil(m / 30) * 30;

/* Si este negocio toma pedidos en la app y cómo (sin mirar la hora ni la pausa). La usan el estado de la ficha (calcEstado) y la tarjeta de las
   listas (lib/pide-en-app.ts · regla 13 de A-2). */
export function formasDePedido(b: Pick<Base, "pickup" | "delivery" | "pay_cash_pickup" | "pay_cash_delivery" | "pay_card" | "who" | "mods"> & { off: Record<string, unknown> }) {
  // Pedidos en línea: el módulo encendido por el negocio, no pausado por To'Latino y al menos una forma de entrega con
  // su pago: pickup (efectivo en la caja o tarjeta) o delivery (efectivo al entregar con su equipo, o tarjeta), sin pausa.
  const pickOk = b.pickup && (b.pay_cash_pickup || b.pay_card);
  const dlvOk = b.delivery && !b.off.delivery && ((b.pay_cash_delivery && b.who !== "external") || b.pay_card);
  const ordOff = !b.mods.includes("pedidos") || !!b.off.pedidos || (!pickOk && !dlvOk);
  return { pickOk, dlvOk, ordOff };
}

/* C-4a (K1, regla 10) · Cuántos caben de un mismo plato en un pedido. */
const MAX_POR_PLATO = 99;
/* C-4a · Lo que decide «Aceptar al instante» (lib/aceptar-solo.ts): si el negocio puede ahora y desde cuánto lo decide una persona. */
const enciendeAuto = (b: Pick<Base, "auto_accept" | "open" | "pause_until">) => b.auto_accept && b.open && !b.pause_until;
const topeAuto = (b: Pick<Base, "auto_max_cents" | "grande_platos">): TopeAuto => ({ platos: b.grande_platos, cents: b.auto_max_cents });

/* De dónde no pasa el plazo para contestar, en minutos del día. Programado: la hora prometida menos el camino y la preparación, pero nunca menos de diez minutos con el
   local abierto (antes de abrir, desde que abre). Lo antes posible: la hora en que estaría listo. El minuto de más es porque el reloj del negocio va sin segundos. */
function topeResponder(b: Pick<Base, "prep_min" | "travel_min">, est: Pick<PEstado, "now" | "later" | "openAt" | "readyMin">, x: { programado: number | null; modo: "pickup" | "delivery"; extra: number }): number {
  const minimo = (est.later && est.openAt != null ? est.openAt : est.now) + PEDIDO_MIN + 1;
  if (x.programado == null) return Math.max(minimo, est.now + est.readyMin + x.extra);
  return Math.min(x.programado, Math.max(minimo, x.programado - (x.modo === "delivery" ? b.travel_min : 0) - b.prep_min - x.extra));
}
/* La pantalla de pagar, antes de enviar: la misma cuenta que guarda crearPedido. `extra`: los minutos de más del plato que más tarda (solo para lo que se enseña). */
export async function plazoAntesDePedir(negocio: string, cuando: string, modo: "pickup" | "delivery", extra: number): Promise<PlazoPedido | null> {
  const b = await base(db(), negocio);
  if (!b || b.cat !== "NEG-FOOD") return null;
  const est = calcEstado(b, await rangosHoy(db(), negocio, b.dow, b.hoy), 0, 1, true);
  return plazoPedidoAhora(b.id, b.hoy, topeResponder(b, est, { programado: cuando === "asap" ? null : hm2m(cuando), modo, extra }), b.tz);
}

/* Estado de los pedidos en línea ahora (prototipo menuVals: later, shut, canOrd, closedT/closedS). */
function calcEstado(b: Base, R: [number, number][], usados: number, cap: number, es: boolean): PEstado {
  const E2 = (x: string, y: string) => dosIdiomas(es, x, y), now = hm2m(b.hm), pro = b.plan === "pro";
  const free = !pro, freeLeft = pro ? null : Math.max(0, cap - usados), planOk = pro || (freeLeft ?? 0) > 0;
  const actual = b.open ? R.find(([a, z]) => a <= now && now < z) : undefined;
  const sig = !b.open && !b.cerrado ? R.find(([a]) => a > now) : undefined;
  const { pickOk, dlvOk, ordOff } = formasDePedido(b);
  const paused = !!b.pause_until;
  const later = planOk && !ordOff && b.scheduled_orders && !!sig;
  const shut = !b.open && !later;
  // 9b-3 · Abierto las 24 horas (el rango de un día entero: «00:00–00:00», como lo lee la ficha) no tiene hora de cerrar: antes el «último pedido»
  // se contaba desde la medianoche y el negocio dejaba de tomar pedidos a las 11:30 PM todas las noches. Guardián veinticuatroHoras.
  const sinCierre = !!actual && actual[1] - actual[0] >= 1440;
  const lastAt = actual && b.last_min && !sinCierre ? actual[1] - b.last_min : null;
  // El último delivery (Entrega): con el último pedido, o 30 / 60 min antes de cerrar.
  const dlvTo = actual && !sinCierre ? actual[1] - Math.max(b.last_min, b.last_delivery_min) : null;
  const dlvAhora = dlvOk && !(dlvTo != null && now >= dlvTo);
  const tarde = lastAt != null && now >= lastAt;
  const canOrd = planOk && !shut && !paused && !ordOff && !tarde;
  const readyMin = b.prep_min + b.busy_min;
  const pausa = b.pause_until ? new Date(b.pause_until).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: b.tz }) : "";
  let closedT = "", closedS = "";
  if (!planOk) { /* Free sin pedidos este mes: la ficha ofrece Llamar (no hay aviso en el menú). */ }
  else if (ordOff) { closedT = E2("Sin pedidos en línea", "No online orders"); closedS = E2("Puedes ver el menú. Para pedir, llama o pasa por el local.", "You can browse the menu. To order, call or stop by."); }
  else if (paused) { closedT = E2("Pedidos en línea en pausa", "Online orders paused"); closedS = E2(`Puedes ver el menú. ${b.name} vuelve a tomar pedidos a las ${pausa}.`, `You can browse the menu. ${b.name} takes orders again at ${pausa}.`); }
  else if (!b.open && sig && !b.scheduled_orders) { closedT = E2(`Abre a las ${hora(sig[0])}`, `Opens at ${hora(sig[0])}`); closedS = E2(`Puedes ver el menú. ${b.name} no toma pedidos programados: pide cuando abra.`, `You can browse the menu. ${b.name} does not take scheduled orders: order when they open.`); }
  else if (shut) { closedT = E2("Cerrado hoy", "Closed today"); closedS = E2(`Puedes ver el menú. Los pedidos se abren cuando ${b.name} abra.`, `You can browse the menu. Ordering opens when ${b.name} opens.`); }
  else if (later && sig) { closedT = E2(`Abre a las ${hora(sig[0])}`, `Opens at ${hora(sig[0])}`); closedS = E2("Programa tu pedido desde ahora: sale a la hora que elijas.", "Schedule your order now: it goes out at the time you choose."); }
  else if (tarde) { closedT = E2("Ya no toma pedidos en línea hoy", "No more online orders today"); closedS = E2("Puedes ver el menú. Para pedir, llama o pasa por el local.", "You can browse the menu. To order, call or stop by."); }
  // Programar para hoy (cada 30 min): abierto → desde una hora después; antes de abrir → desde 30 min después de abrir; hasta una hora antes de cerrar.
  // 9n-2 · Con el reloj DEL NEGOCIO (b.hm, su zona) y sin tope en la medianoche: un horario que cruza (6 PM – 2 AM) se programa hasta la 1 AM (L260); las horas de
  // después de medianoche van como «24:30», «25:00» y salen «12:30 AM · de madrugada» (la fecha del pedido es la de hoy + esos minutos).
  const slots: PSlot[] = [];
  if (canOrd && b.scheduled_orders) {
    for (const [a, z] of R) {
      if (z <= now) continue;
      for (let m = later && a > now ? mitad(a + 30) : mitad(Math.max(a, now) + 60); m <= z - 60; m += 30) slots.push({ v: `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`, l: m >= 1440 ? `${hora(m)} · ${E2("de madrugada", "after midnight")}` : hora(m) });
    }
  }
  const dia = new Date(`${b.hoy}T12:00:00`).toLocaleDateString(es ? "es-US" : "en-US", { weekday: "long", day: "numeric", month: "short" });
  // Delivery programado: hasta 10 min antes del último delivery del rango.
  const slotsD = slots.filter((x) => { const m = hm2m(x.v), r = R.find(([a, z]) => a <= m && m < z); return r ? m <= r[1] - Math.max(b.last_min, b.last_delivery_min) - 10 : false; });
  const modes = [...(dlvOk && (dlvAhora || (later && slotsD.length > 0)) ? ["delivery" as const] : []), ...(pickOk ? ["pickup" as const] : [])];
  const dlv = dlvOk ? { tramos: b.tramos, zone: b.zone_mi, free: b.free_over_cents, ...envioPara({ fee: b.fee_cents, min: b.min_order_cents, tramos: b.tramos }, null), travel: b.travel_min, tip: b.ask_tip, ext: b.who === "external" ? b.external_app : null,
    hasta: dlvTo, d1: readyMin + b.travel_min, d2: readyMin + 2 * b.travel_min } : null;
  return { canOrd: canOrd && (!later || slots.length > 0) && modes.length > 0, later, closed: !!closedT, closedT, closedS, readyMin, now, openAt: sig?.[0] ?? null, sched: b.scheduled_orders, slots,
    free, freeLeft, low: b.low_alert, dia, modes, slotsD, dlv, encargos: { on: false, efectivo: false, entrega: false }, otroDia: null, camion: null, demora: 0, propinaRecoger: b.tip_pick, otraPersona: b.otra, auto: enciendeAuto(b), autoTope: topeAuto(b) };
}

/* ¿El negocio cobra de esta forma ahora? null = sí. Efectivo al recoger (pay_cash_pickup), efectivo al entregar (pay_cash_delivery, solo con su equipo: una app
   externa no cobra por él) o tarjeta (pay_card, con una cuenta que cobra). La misma regla que calcEstado usa para ofrecerlas. */
function formaDePago(b: Pick<Base, "pay_cash_pickup" | "pay_cash_delivery" | "pay_card" | "who">, modo: "pickup" | "delivery", tarjeta: boolean, cuenta: boolean): Bi | null {
  if (tarjeta) return b.pay_card && cuenta ? null : { es: "Este negocio no está cobrando con tarjeta ahora. Elige otra forma de pago.", en: "This business is not taking cards right now. Choose another way to pay." };
  if (modo === "delivery") return b.pay_cash_delivery && b.who !== "external" ? null : { es: "Este negocio no cobra en efectivo al entregar. Paga con tarjeta.", en: "This business does not take cash on delivery. Pay by card." };
  return b.pay_cash_pickup ? null : { es: "Este negocio no cobra en efectivo al recoger. Paga con tarjeta.", en: "This business does not take cash at pickup. Pay by card." };
}

/* FK (6) · En el mercado cuentan solo los que el negocio aceptó: uno vencido, rechazado o cancelado antes de aceptarse no gasta su mes. */
export async function topeFree(c: Q, negocio: string, mes: string, kind: "order" | "market_order" = "order") {
  const r = await c.query<{ cap: number; usados: number }>(
    `select cfg_int('free_ops_cap') as cap,
            (select count(*)::int from operations where business_id = $1 and kind <> 'table' and free_quota_month = $2 and ($3 <> 'market_order' or kind <> 'market_order' or confirmed_at is not null)) as usados`, [negocio, mes, kind]);
  return r.rows[0]!;
}

type FilaItem = {
  id: string; sec: string; name: Bi; desc: Bi; cents: number; base: number; tax: number | null; photos: string[]; sell: boolean; ch: string[]; agotado: boolean; stk: string; quedan: number;
  maxQ: number; tags: string[]; extra: number; feat: boolean; avail: string; av: Av | null; grp: string[]; sec_avail: string; sec_av: Av | null;
  /* 9al-5 · 21+ y «solo en la tienda»: antes el menú de Comida no los miraba (un plato marcado solo en la tienda o de 21+ se podía pedir). Ahora no se
     pide nada que sea solo en la tienda, y lo que es alcohol (es_alc: el predicado de la base, lib/alcohol-venta.ts › esAlcoholSql) solo si la base lo
     deja vender (alc_ok: alcohol_negocio_venta una vez por consulta y alcohol_articulo_ok por fila, 0442). alc = su clase (o null). */
  edad: number; tienda: boolean; alc: string | null; es_alc: boolean; alc_ok: boolean;
  /* C-6 · FRENO: sin comida.cobro_completo en la ciudad, un combo o una opción que abre otro grupo no se pide (sus partes y extras no viajarían). Apagar menu_completo no quita los
     combos ya creados: también frena. */
  sin_cobro: boolean; unit: string; lb_step: number;
};
/* C-6 · ¿Se cobran combos, dos pasos y medias libras aquí? (los dos interruptores de la ciudad) y, si sí, los combos del negocio como están ahora. */
async function cobroCompleto(c: Q, negocio: string): Promise<CobroCompleto> {
  const on = (await c.query<{ on: boolean }>(`select flag_en_ciudad('comida.cobro_completo', b.city_id) and flag_en_ciudad('menu_completo', b.city_id) as on from businesses b where b.id = $1`, [negocio])).rows[0]?.on === true;
  return on ? { on, combos: await leerCombos(c as Parameters<typeof leerCombos>[0], negocio) } : SIN_COMPLETO;
}
type Filas = Awaited<ReturnType<typeof filas>>;
/* El grupo y la opción (o la parte del combo) en los dos idiomas, como están en la base. */
function nombresDe(F: Filas, gid: string, ix: number): { g: Bi; o: Bi } | null {
  const dos = (x: { es: string; en?: string | null }): Bi => ({ es: x.es, en: x.en || x.es });
  if (!gid.startsWith("c")) { const g = F.g.find((x) => x.id === gid), o = g?.options[ix]; return g && o ? { g: g.name, o: dos(o) } : null; }
  for (const k of Object.values(F.cobro.combos)) for (const h of k.huecos) if (`c${h.id}` === gid) { const p = h.partes.filter((x) => x.viva)[ix]; return p ? { g: dos(h.name), o: dos(p.name) } : null; }
  return null;
}
/* Por qué una línea no se cobra, dicho a la persona. */
function noDeLinea(F: Filas, mal: Mal, grps: Record<string, PGrp>, plato: Bi): PedidoOut {
  const es = plato.es, en = plato.en || es;
  if (mal.por === "cambio") return no("El menú cambió. Revisa tu pedido.", "The menu changed. Check your order.", { menu: true });
  if (mal.por === "cantidad") return no(`Revisa la cantidad de «${es}».`, `Check the quantity of “${en}”.`);
  const g = grps[mal.gid]!, G = nombresDe(F, mal.gid, 0)?.g ?? { es: g.name, en: g.name };
  if (mal.por === "agotada" || mal.por === "tope") {
    const o = nombresDe(F, mal.gid, mal.ix)?.o ?? { es: "", en: "" };
    return mal.por === "agotada" ? no(`«${o.es}» se agotó. Cambia la opción de «${es}».`, `“${o.en}” sold out. Change the option for “${en}”.`, { menu: true }) : no(`«${o.es}» va hasta ${mal.n} en «${es}».`, `“${o.en}” goes up to ${mal.n} in “${en}”.`, { menu: true });
  }
  const n = mal.n > 1 && mal.por === "falta" ? mal.n : g.max, hasta = !g.req;
  return no(`Elige ${hasta ? "hasta " : ""}${n === 1 ? "una opción" : `${n} opciones`} en «${G.es}» de «${es}».`, `Choose ${hasta ? "up to " : ""}${n === 1 ? "one option" : `${n} options`} in “${G.en}” for “${en}”.`);
}
/* Precio: el de la oferta en vivo (Novedades) si la hay para esta persona; si no, el del menú. Lo mismo al mostrar y al cobrar. */
async function filas(c: Q, negocio: string, tz: string, lock = false, userId: string | null = null) {
  const tzq = `(select c.timezone from cities c join businesses b on b.city_id = c.id where b.id = $1)`;
  const qS = () => c.query<{ id: string; name: Bi; avail: string; av: Av | null }>(
      `select id::text, name, avail, av from item_sections where business_id = $1 and ${SECCION_MENU_VISIBLE("item_sections")} order by sort, item_sections.id`, [negocio]);
  const qI = () => c.query<FilaItem>(
      `select i.id::text, i.section_id::text as sec, i.name, i.descr as "desc", coalesce(oferta_precio(i.id, $2::uuid), i.price_cents) as cents, i.price_cents as base, tasa_articulo_o_nula(i.id, (select nb.city_id from businesses nb where nb.id = i.business_id))::float as tax, i.photos, i.sell, i.channels as ch,
              ${AGOTADO_SQL("i", tzq)} as agotado, i.stock_mode as stk, ${QUEDAN_SQL("i", tzq)} as quedan, i.max_qty as "maxQ", i.tags, i.extra_min as extra,
              i.featured as feat, i.avail, i.av, array(select x::text from unnest(i.group_ids) x) as grp, s.avail as sec_avail, s.av as sec_av,
              i.unit, i.lb_step::float as lb_step, i.age_min as edad, i.in_store_only as tienda, i.alcohol_class as alc, ${esAlcoholSql("i")} as es_alc, ${alcoholOkSql("i")} as alc_ok,
              (exists (select 1 from combo_slots cs where cs.item_id = i.id and cs.removed_at is null)
               or exists (select 1 from option_groups og where og.id = any(i.group_ids) and og.business_id = i.business_id and og.removed_at is null and jsonb_path_exists(og.options, '$[*].sub'))) as sin_cobro
         from items i join item_sections s on s.id = i.section_id and s.removed_at is null and s.visible ${VENTA_NEGOCIO_SQL("$1")}
        where i.business_id = $1 and ${PLATO_VIVO("i")}
        order by s.sort, s.id, i.sort, i.id${lock ? " for update of i" : ""}`, [negocio, userId]);
  const qG = () => c.query<{ id: string; name: Bi; required: boolean; max_pick: number; options: { es: string; en: string; cents: number; on: boolean; max?: number; sub?: string }[] }>(
      `select id::text, name, required, max_pick, options from option_groups where business_id = $1 and removed_at is null`, [negocio]);
  // Con un cliente de transacción (lock) van en fila: nunca dos consultas a la vez sobre el mismo cliente.
  const [s, i, g] = lock ? [await qS(), await qI(), await qG()] : await Promise.all([qS(), qI(), qG()]);
  // 9n-2 · Populares = lo fijado y, después, lo más pedido en 30 días (lib/menu-ventas.ts). Al cobrar (lock) no se calcula: no cambia el pedido.
  const ventas: Ventas30 = {};
  if (!lock) for (const r of (await c.query<{ id: string; pedidos: number; uds: number; cents: number }>(VENTAS_SQL, [negocio])).rows) ventas[r.id] = { pedidos: r.pedidos, uds: r.uds, cents: r.cents };
  // 9n · Cuántos platos ve y pide un Free: el límite del plan (Configuración · free_items), leído con el mismo cliente.
  const itemsFree = (await c.query<{ n: number }>(`select ${cfgSql("free_items")} as n`)).rows[0]!.n;
  // C-6 · Los combos se leen con los platos ya tomados (lock) y con el mismo cliente.
  const cobro = await cobroCompleto(c, negocio);
  if (cobro.on) for (const x of i.rows) x.sin_cobro = false; // lo que aun así no se pueda vender lo dice ponerCombos
  return { s: s.rows, i: i.rows, g: g.rows, tz, ventas, itemsFree, cobro };
}

/* Arma el menú público. `ref` = minuto de referencia para los horarios propios (ahora, o la hora en que abre). */
function armar(b: Base, F: Awaited<ReturnType<typeof filas>>, est: PEstado, es: boolean, x: { modo?: "pick" | "dlv"; otroDia?: boolean } = {}) {
  const ref = est.later && est.openAt != null ? est.openAt : est.now;
  const grps: Record<string, PGrp> = {};
  for (const g of F.g) {
    const o = (Array.isArray(g.options) ? g.options : []).map((x) => ({ l: tx(x, es), k: x.es, cents: Math.max(0, Math.round(+x.cents || 0)), off: !x.on, ...(F.cobro.on ? { max: x.max ?? 1, abre: x.sub ? [String(x.sub)] : [] } : {}) }));
    if (o.length) grps[g.id] = { id: g.id, name: tx(g.name, es), req: g.required, max: Math.max(1, g.max_pick), o };
  }
  const secsAll = F.s.map((s) => {
    const w = s.avail === "own" ? ventana(s.av, b.dow, ref, es) : null;
    return { id: s.id, name: tx(s.name, es), note: w?.l ?? "", items: [] as string[] };
  });
  const items: Record<string, PItem> = {};
  for (const i of F.i) {
    if (i.sin_cobro) i.sell = false; // C-6 · el freno: lo que el cobro todavía no sabe cobrar no se vende
    const sec = secsAll.find((s) => s.id === i.sec);
    if (!sec) continue;
    const own = i.avail === "own" ? ventana(i.av, b.dow, ref, es) : i.avail === "siempre" ? null : i.sec_avail === "own" ? ventana(i.sec_av, b.dow, ref, es) : null;
    const grp = i.grp.filter((k) => grps[k]);
    const reqAgotado = sinOpciones(grp, grps);
    items[i.id] = {
      id: i.id, sec: i.sec, name: tx(i.name, es), desc: tx(i.desc, es), cents: i.cents, tax: i.tax, alc: i.es_alc, img: i.photos[0] ?? null, tags: i.tags, grp,
      ago: i.agotado || (i.stk !== "none" && i.quedan <= 0) || reqAgotado, left: i.stk !== "none" ? Math.max(0, i.quedan) : null, maxQ: i.maxQ, extra: i.extra,
      nosell: !i.sell || i.tienda || !i.alc_ok || i.tax === null, sinCobro: i.sin_cobro, edad: i.edad, hrsOff: !!own?.off, hrsC: own?.off ? own.cuando : null, hrsL: i.avail === "own" ? own?.l ?? null : null, hasta: own?.hasta ?? null, encargo: null, pick: i.ch.includes("pick"), dlv: i.ch.includes("dlv"),
      was: i.base > i.cents ? i.base : null, lb: F.cobro.on && i.unit === "lb" ? (i.lb_step as 1 | 0.5 | 0.25) : null,
    };
    sec.items.push(i.id);
  }
  ponerCombos({ items, grps }, F.cobro, { es, ...x });
  let secs = secsAll.filter((s) => s.items.length);
  // Free: se ven los primeros platos del menú, en su orden (9n · cuántos: el límite del plan free_items de Configuración, que llega en F).
  if (b.plan !== "pro") {
    const cinco = new Set(secs.flatMap((s) => s.items).slice(0, F.itemsFree));
    secs = secs.map((s) => ({ ...s, items: s.items.filter((id) => cinco.has(id)) })).filter((s) => s.items.length);
    for (const k of Object.keys(items)) if (!cinco.has(k)) delete items[k];
  }
  const visibles = secs.flatMap((s) => s.items);
  const pop = populares(F.ventas, F.i.filter((i) => i.feat && items[i.id]).map((i) => i.id), (id) => !!items[id]);
  const precios = visibles.map((id) => items[id]!.cents);
  return { secs, items, grps, pop, desde: precios.length ? Math.min(...precios) : 0, vacio: !visibles.length };
}

/* Menú para la ficha y el checkout. null = no es Comida, no está activo, el negocio no encendió el Menú o To'Latino lo pausó. */
export async function menuPublico(negocio: string, lang: Lang, userId?: string | null): Promise<MenuPublico | null> {
  const es = lang === "es";
  const crudo = await base(db(), negocio);
  if (!crudo || crudo.cat !== "NEG-FOOD" || !crudo.mods.includes("menu") || crudo.off.menu) return null;
  // Tarjeta encendida pero cuenta de cobro restringida = no cobra con tarjeta: la ficha y el carrito no ofrecen una forma de entrega que nadie puede pagar.
  const b = { ...crudo, pay_card: (await tarjetaDe(negocio)).on };
  await vencer({ negocio }); // lo que nadie contestó a tiempo devuelve su inventario antes de mostrar el menú
  const [R, tope, F, guardados] = await Promise.all([rangosHoy(db(), negocio, b.dow, b.hoy), topeFree(db(), negocio, b.mes), filas(db(), negocio, b.tz, false, userId ?? null), platosGuardadosDe(userId ?? null, negocio)]);
  const est = calcEstado(b, R, tope.usados, tope.cap, es);
  const m = armar(b, F, est, es);
  // C-4b · Con tope por franja: las horas llenas no se ofrecen y «lo antes posible» dice la primera con sitio.
  const cierre = R.find(([a, z]) => a <= est.now && est.now < z)?.[1] ?? null, FH = est.canOrd ? await franjasHoy(db(), { negocio, hoy: b.hoy, tz: b.tz, listo: est.now + est.readyMin, hasta: cierre, horas: [...est.slots, ...est.slotsD].map((s) => hm2m(s.v)), camino: b.travel_min }) : null;
  if (FH) {
    est.llenas = { pick: est.slots.filter((s) => FH.llenas.has(hm2m(s.v))), dlv: est.slotsD.filter((s) => FH.llenasD.has(hm2m(s.v))) };
    est.slots = est.slots.filter((s) => !FH.llenas.has(hm2m(s.v))); est.slotsD = est.slotsD.filter((s) => !FH.llenasD.has(hm2m(s.v))); est.demora = FH.demora;
    if (FH.demora) { est.readyMin += FH.demora; if (est.dlv) est.dlv = { ...est.dlv, d1: est.dlv.d1 + FH.demora, d2: est.dlv.d2 + FH.demora }; }
  }
  est.encargos = await ponerEncargos(b, F, m, tope);
  const forma = formasDePedido(b); if (!forma.ordOff) await ponerOtroDia(b, F, m, est, es);
  await ponerCamion(b, F, m, est, es, !forma.ordOff && forma.pickOk);
  const rec = forma.pickOk && b.pay_cash_pickup, ent = forma.dlvOk && b.pay_cash_delivery && b.who !== "external";
  const dir = userId && est.dlv ? await dirEntrega(db(), userId, b.id, est.dlv.zone, null) : null;
  if (est.dlv && dir) est.dlv = { ...est.dlv, ...envioPara(est.dlv, dir.mi) };
  return {
    negocio: { id: b.id, nombre: b.name, direccion: b.casa ? null : b.address, alConfirmar: b.casa && !!b.address, telefono: b.phone, pickupNote: tx(b.pickup_note, es), lat: b.lat, lng: b.lng, pro: b.plan === "pro" },
    ...m, estado: est, dir, guardados,
    cargos: await reglaCargos(db(), b.city).then(({ comisionBp: _c, ...r }) => r),
    tarjeta: b.pay_card,
    efectivo: rec && (ent || !forma.dlvOk) || ent && !forma.pickOk ? "siempre" : rec ? "recoger" : ent ? "entrega" : null,
    pide: !forma.ordOff && (b.plan === "pro" || (est.freeLeft ?? 0) > 0),
  };
}

/* F-1 · Pedir para otro día en la ficha. Si hoy se puede pedir, solo se dice que también hay otros días. Si no, el aviso, las formas de entrega y los platos pasan a ser los de ESE día: lo «agotado
   hoy», lo que queda hoy y el horario de ahora no cuentan. Quien decide es el motor, al elegir el día y al enviar (lib/apertura.ts). */
async function ponerOtroDia(b: Base, F: Awaited<ReturnType<typeof filas>>, m: ReturnType<typeof armar>, est: PEstado, es: boolean): Promise<void> {
  if (!(await ajustesApertura(db(), b.id))?.on) return;
  const r = await fechasOtroDia(b.id, []), d = r.ok ? r.dias.find((x) => !x.lleno) : undefined;
  if (!r.ok || !d) return;
  const dia = diaLargo(d.fecha);
  est.otroDia = { fecha: d.fecha, dia, corto: diaBoton(d.fecha), modos: r.modos };
  if (est.canOrd) return;
  est.modes = r.modos; est.closed = true;
  const E2 = (x: string, y: string) => dosIdiomas(es, x, y);
  const prox = (await db().query<{ dia: string; hora: string; en: number }>(
    `select x.l::date::text as dia, to_char(x.l, 'HH24:MI') as hora, x.l::date - $3::date as en from plazo_negocio($1, now(), ${PEDIDO_MIN}) p, lateral (select p.abre at time zone $2 as l) x where p.abre is not null`, [b.id, b.tz, b.hoy])).rows[0];
  if (prox && prox.en > 0) {
    const L = diaLargo(prox.dia), que = es ? (prox.en === 1 ? "mañana" : `el ${prox.en < 7 ? L.es.split(" ")[0] : L.es}`) : prox.en === 1 ? "tomorrow" : prox.en < 7 ? L.en.split(",")[0]! : L.en;
    est.closedT = E2(`Abre ${que} a las ${horaPared(prox.hora)}`, `Opens ${que} at ${horaPared(prox.hora)}`);
  } else if (!est.closedT) est.closedT = E2("Hoy ya no toma pedidos", "No more orders today");
  est.closedS = prox?.dia === d.fecha ? E2("Pide desde ahora y elige la hora.", "Order now and pick the time.") : E2(`Pide desde ahora para el ${dia.es}.`, `Order now for ${dia.en}.`);
  await deOtroDia(F, m, es);
}
/* Los platos como se piden para otro día: lo «agotado hoy», lo que queda hoy y el horario de ahora no cuentan. */
async function deOtroDia(F: Awaited<ReturnType<typeof filas>>, m: ReturnType<typeof armar>, es: boolean): Promise<void> {
  ponerCombos(m, F.cobro, { es, otroDia: true });
  const ago = F.i.filter((i) => m.items[i.id]?.ago || m.items[i.id]?.hrsOff || m.items[i.id]?.left != null);
  const nunca = !ago.length ? new Set<string>() : new Set((await db().query<{ id: string }>(`select i.id::text from items i where i.id = any($1::bigint[]) and ${CONTROL_OK("i")} and i.sold_out and (i.sold_out_until = 'manual' or i.sold_out_at is null)`, [ago.map((i) => i.id)])).rows.map((x) => x.id));
  for (const i of ago) {
    const it = m.items[i.id]!; if (it.encargo) continue;
    it.hrsOff = false; it.hrsC = null; it.hasta = null; if (i.stk === "day") it.left = null;
    it.ago = nunca.has(i.id) || (i.stk === "qty" && i.quedan <= 0) || sinOpciones(it.grp, m.grps);
  }
}

/* C-9 · Un camión: sus paradas y si todo lo que vende sale en ellas (T1). Entonces no hay pedido «ahora» ni «para otro día»: se elige la parada, y el servidor lo decide otra vez al enviar. */
async function ponerCamion(b: Base, F: Awaited<ReturnType<typeof filas>>, m: ReturnType<typeof armar>, est: PEstado, es: boolean, pide: boolean): Promise<void> {
  const k = (await db().query<{ on: boolean; solo: boolean }>(`select camion_encendido($1) as on, camion_solo_paradas($1) as solo`, [b.id])).rows[0]!, solo = k.solo;
  if (!k.on && !solo) return;
  const L = await paradasDe(b.id, 14);
  if (!L.length && !solo) return;
  const paradas = L.filter((x) => x.recibe && pide && b.pay_card);
  est.camion = { solo, paradas };
  if (!solo) return;
  const E2 = (x: string, y: string) => dosIdiomas(es, x, y);
  est.canOrd = false; est.otroDia = null; est.closed = false; // dónde está y cuándo lo dice su pieza (Paradas.tsx)
  est.closedT = paradas.length ? "" : L.length ? E2("Esta parada ya no recibe pedidos", "This stop no longer takes orders") : E2("Todavía no hay paradas esta semana", "No stops yet this week");
  est.closedS = "";
  if (!paradas.some((x) => x.hoy)) await deOtroDia(F, m, es);
}

/* P-2 · Los productos por encargo en el menú: su regla para la hoja. Hoy no los limita (ni el horario de ahora ni «agotado por hoy»); sin encargos en esta
   ciudad o este negocio no se pueden pedir. Quien decide es el motor al enviar (lib/encargos.ts). */
async function ponerEncargos(b: Base, F: Awaited<ReturnType<typeof filas>>, m: ReturnType<typeof armar>, tope: { cap: number; usados: number }): Promise<PEstado["encargos"]> {
  const L = (await db().query<ReglaItem & { id: string; nunca: boolean }>(
    `select e.item_id::text as id, greatest(e.lead_days, ${cfgSql("encargo_anticipacion_min")})::int as lead, e.pack::int as pack, e.min_packs::int as min, e.campos,
            (i.sold_out and (i.sold_out_until = 'manual' or i.sold_out_at is null)) as nunca
       from item_encargo e join items i on i.id = e.item_id where e.business_id = $1 and e.enabled and ${CONTROL_OK("i")}`, [b.id])).rows;
  if (!L.length) return { on: false, efectivo: false, entrega: false };
  const n = await negocioEncargo(db(), b.id), on = !!n?.on && !sinEncargos(b, tope) && (b.pay_card || n.efectivo);
  const entrega = !!n?.on && !sinEncargos(b, tope, "delivery") && !(await sinEntregaEncargo(db(), b));
  for (const { id, nunca, ...r } of L) {
    const it = m.items[id];
    if (!it) continue;
    it.encargo = r; it.left = null; it.hrsOff = false; it.hrsC = null; it.hasta = null;
    it.ago = nunca || sinOpciones(it.grp, m.grps);
    if (!(on && it.pick) && !(entrega && it.dlv)) it.nosell = true;
  }
  return { on: on || entrega, efectivo: !!n?.efectivo, entrega };
}
/* Por qué este negocio no toma encargos en línea (null = sí). No mira si está abierto, en pausa o pasado el último pedido: eso es de hoy. */
function sinEncargos(b: Base, tope: { cap: number; usados: number }, modo: ModoEncargo = "pickup"): Bi | null {
  if (!b.mods.includes("pedidos") || !!b.off.pedidos || (modo === "pickup" && !b.pickup)) return { es: "Este negocio no toma encargos en línea.", en: "This business does not take special orders online." };
  if (b.plan !== "pro" && tope.usados >= tope.cap) return { es: "Este negocio no toma más pedidos en línea este mes. Llama para encargar.", en: "This business takes no more online orders this month. Call to order." };
  return null;
}
/* F-1 · Por qué no toma pedidos para otro día (null = sí). El ajuste y las fechas los mira lib/apertura.ts; la pausa y el último pedido son de hoy. */
function sinApertura(b: Base, tope: { cap: number; usados: number }, modo: ModoEncargo): Bi | null {
  if (!b.mods.includes("pedidos") || !!b.off.pedidos || (modo === "pickup" && !b.pickup)) return { es: "Este negocio no toma pedidos en línea.", en: "This business does not take online orders." };
  if (b.plan !== "pro" && tope.usados >= tope.cap) return { es: "Este negocio no toma más pedidos en línea este mes. Llama para pedir.", en: "This business takes no more online orders this month. Call to order." };
  return null;
}
/* F-1 · Los días y las horas de ESTE carrito para otro día (vacío: los del negocio, para la ficha). Se vuelve a decidir al enviar, con candado. */
export type FechasOtroDia = { ok: true; modos: ModoEncargo[]; modo: ModoEncargo; efectivo: boolean; tarjeta: boolean; dias: (DiaApertura & { dia: Bi })[] } | { ok: false; msg: Bi; item?: string; paraHoy?: true };
export async function fechasOtroDia(negocio: string, pide: { item: string; q: number; ch?: unknown; lb?: unknown }[], modo: ModoEncargo = "pickup"): Promise<FechasOtroDia> {
  const c = db(), crudo = /^[a-z0-9-]{1,80}$/.test(negocio) ? await base(c, negocio) : null;
  if (!crudo || crudo.cat !== "NEG-FOOD" || !crudo.mods.includes("menu") || crudo.off.menu) return { ok: false, msg: { es: "Este negocio no toma pedidos en línea.", en: "This business does not take online orders." } };
  const b = { ...crudo, pay_card: (await tarjetaDe(negocio)).on }, tope = await topeFree(c, b.id, b.mes);
  const rec = !sinApertura(b, tope, "pickup") && formasDePedido(b).pickOk, lleva = !sinApertura(b, tope, "delivery") && !(await sinEntregaEncargo(c, b, "otroDia"));
  const modos: ModoEncargo[] = [...(lleva ? ["delivery" as const] : []), ...(rec ? ["pickup" as const] : [])], m = modos.includes(modo) ? modo : modos[0];
  if (!m) return { ok: false, msg: sinApertura(b, tope, modo) ?? { es: "Este negocio no toma pedidos en línea.", en: "This business does not take online orders." } };
  const lineas = pide.length ? lineasConPartes(await cobroCompleto(c, b.id), pide) : [];
  const est = calcEstado(b, await rangosHoy(c, b.id, b.dow, b.hoy), tope.usados, tope.cap, true), ids = lineas.map((l) => String(l?.item ?? "")).filter((x) => /^\d{1,18}$/.test(x));
  const ex = ids.length ? (await c.query<{ n: number }>(`select coalesce(max(i.extra_min), 0)::int as n from items i where i.business_id = $1 and i.id = any($2::bigint[]) and ${CONTROL_OK("i")}`, [b.id, ids])).rows[0]!.n : 0;
  const r = await fechasApertura(c, { negocio: b.id, lineas, prep: b.prep_min + ex, entrega: m === "delivery" ? entregaPlan(b) : null, hoyPuede: est.canOrd });
  return r.ok ? { ok: true, modos, modo: m, efectivo: m === "pickup" && !formaDePago(b, m, false, false), tarjeta: b.pay_card, dias: r.dias.map((d) => ({ ...d, dia: diaLargo(d.fecha) })) } : { ok: false, msg: r.msg, ...(r.item ? { item: r.item } : {}), ...(r.paraHoy ? { paraHoy: true as const } : {}) };
}
/* 24 dic · El que no está en el mapa es el NEGOCIO: no se le dice al cliente que revise su dirección. */
const SIN_PUNTO: Bi = { es: "Este negocio todavía no puede entregar a domicilio.", en: "This business can't deliver yet." };
/* P-2b · Por qué este negocio no entrega encargos (null = sí): solo con su propio equipo, cobrando con tarjeta y con al menos un repartidor activo. Con una app
   externa o con «DoorDash siempre» no hay quién lo lleve ese día. */
export async function sinEntregaEncargo(c: Q, b: Base, que: "encargo" | "otroDia" | "dueno" = "encargo"): Promise<Bi | null> {
  // «dueno»: lo lee el negocio en su panel, así que dice qué le falta.
  const NO: Bi = que === "dueno" ? { es: "Para llevarlo a domicilio necesitas tu propio equipo de reparto, con alguien activo, y cobrar con tarjeta en la app. Mientras tanto, lo pasan a recoger.", en: "To deliver it you need your own delivery team, with someone active, and card payments in the app. Meanwhile, customers pick it up." } : que === "otroDia" ? { es: `${b.name} no entrega pedidos para otro día. Elige recoger en el negocio.`, en: `${b.name} does not deliver orders for another day. Choose pickup at the business.` } : { es: `${b.name} no entrega encargos a domicilio. Elige recoger en el negocio.`, en: `${b.name} does not deliver special orders. Choose pickup at the business.` };
  if (b.sin_punto) return que === "dueno" ? { es: "Para llevarlo a domicilio falta ubicar tu negocio en el mapa: revisa tu dirección.", en: "To deliver it, your business needs to be on the map: check your address." } : SIN_PUNTO;
  if (!b.delivery || !!b.off.delivery || b.who !== "team" || !b.pay_card) return NO;
  return (await c.query<{ ok: boolean }>(
    `select coalesce((drive_regla_negocio($1)).drive_mode, 'off') <> 'always' and exists (select 1 from delivery_drivers d
              where d.business_id = $1 and d.kind = 'fixed' and d.status = 'active' and d.user_id is not null and repartidor_sancionado(d.user_id) is null) as ok`, [b.id])).rows[0]?.ok ? null : NO;
}
/* Cómo entrega: el viaje y cuánto antes de cerrar sale el último delivery (o el último pedido). */
export const entregaPlan = (b: Base): EntregaPlan => ({ viaje: b.travel_min, margen: Math.max(b.last_min, b.last_delivery_min) });
/* Por qué no se lleva a esa dirección (null = sí): la zona se dice al elegirla, no al pagar. */
function direccionNo(dir: DirEntrega | null, nombre: string, zona: number): Bi | null {
  if (!dir) return { es: "Agrega la dirección a donde te lo llevan.", en: "Add the address to deliver to." };
  if (dir.mi == null) return { es: "No encontramos tu dirección en el mapa. Revisa la calle y el número en Mis direcciones, o elige recoger.", en: "We couldn't find your address on the map. Check the street and number in My addresses, or choose pickup." };
  return dir.dentro ? null : { es: `Tu dirección queda a ${dir.mi} mi y ${nombre} lleva hasta ${zona} mi. Elige recoger.`, en: `Your address is ${dir.mi} mi away and ${nombre} delivers up to ${zona} mi. Choose pickup.` };
}
/* P-2b · La entrega de ESTE carrito, para la hoja de fecha: si se ofrece (y si no, por qué), lo que cuesta y la dirección con su motivo si no se llega.
   gratisDesde y minimo: 0 = no hay. dir solo con sesión, y solo una dirección suya. */
export type EntregaEncargo = { ofrece: boolean; porque: Bi | null; envio: number; gratisDesde: number; minimo: number; propina: boolean; zona: number; viaje: number; franjaMin: number; dir: DirEntrega | null; dirNo: Bi | null };
export type OpcFechas = { modo?: ModoEncargo; userId?: string | null; direccion?: string | null };
/* P-2 · Los días y las horas en que se puede recoger ESTE carrito (la acción del pago los enseña antes de pagar). lead: los días que manda el carrito: se
   cancela gratis hasta esa misma hora, `lead` días antes. El cupo y todo lo demás se vuelve a decidir al enviar, con candado. */
export type FechasEncargo = { ok: true; lead: number; diasMax: number; responderH: number; contesta?: string /* hasta cuándo contestarían si se envía ahora (pared) */; efectivo: boolean; tarjeta: boolean; modo: ModoEncargo; recoge: boolean; entrega: EntregaEncargo | null /* null: Tiendas, solo para recoger */; dias: (DiaEncargo & { dia: Bi })[] } | { ok: false; msg: Bi; item?: string; sinRecoger?: true /* P-2b · el negocio no tiene recoger, pero sí entrega encargos */ };
/* modo 'delivery' (P-2b): cada hora es el inicio de una franja de una hora (FRANJA_MIN); efectivo sale en false: la entrega va siempre con tarjeta. */
export async function fechasEncargo(negocio: string, lineas: LineaEncargo[], x: OpcFechas = {}): Promise<FechasEncargo> {
  const b = /^[a-z0-9-]{1,80}$/.test(negocio) ? await base(db(), negocio) : null;
  if (!b || b.cat !== "NEG-FOOD" || !b.mods.includes("menu") || b.off.menu) return { ok: false, msg: { es: "Este negocio no toma encargos en línea.", en: "This business does not take special orders online." } };
  const modo: ModoEncargo = x.modo ?? "pickup", tope = await topeFree(db(), b.id, b.mes), cierra = sinEncargos(b, tope, modo);
  if (cierra) return { ok: false, msg: cierra, ...(modo === "pickup" && !b.pickup && !sinEncargos(b, tope, "delivery") ? { sinRecoger: true as const } : {}) };
  const ent = entregaPlan(b), porque = (await sinEntregaEncargo(db(), b)) ?? (await reglasCarrito(db(), b.id, lineas, ent).then((k) => (k.ok ? null : k.msg)));
  if (modo === "delivery" && porque) return { ok: false, msg: porque };
  const r = await fechasPosibles(db(), b.id, lineas, modo === "delivery" ? ent : null);
  if (!r.ok) return { ok: false, msg: r.msg, ...("item" in r && r.item ? { item: String(r.item) } : {}) };
  const n = await negocioEncargo(db(), b.id), T = await tarjetaDe(b.id);
  const dir = !porque && x.userId ? await dirEntrega(db(), x.userId, b.id, b.zone_mi, typeof x.direccion === "string" && UUID.test(x.direccion) ? x.direccion : null) : null;
  const W = envioPara({ fee: b.fee_cents, min: b.min_order_cents, tramos: b.tramos }, dir?.mi);
  const entrega: EntregaEncargo = { ofrece: !porque, porque, envio: W.fee, gratisDesde: b.free_over_cents, minimo: W.min, propina: b.ask_tip, zona: b.zone_mi, viaje: b.travel_min, franjaMin: FRANJA_MIN,
    dir, dirNo: !porque && x.userId ? direccionNo(dir, b.name, b.zone_mi) : null };
  return { ok: true, lead: r.lead, diasMax: r.diasMax, responderH: n?.responderH ?? 24, contesta: r.contesta, efectivo: modo === "pickup" && !!n?.efectivo, tarjeta: T.on, modo, recoge: b.pickup, entrega, dias: r.dias.map((d) => ({ ...d, dia: diaTexto(d.fecha) })) };
}

/* La dirección de entrega (la predeterminada o la que se pide) y si queda dentro de la zona del negocio (en línea recta). */
export async function dirEntrega(c: Q, userId: string, negocio: string, zona: number, id: string | null): Promise<DirEntrega | null> {
  const r = await c.query<{ id: string; label: string; street: string; apt: string | null; zip: string; mi: number | null; drop_pref: DropPref | null }>(
    `select a.id::text, a.label, a.street, a.apt, a.zip, a.drop_pref,
            case when a.geo is null or b.geo_publico is null then null else round((st_distance(a.geo, b.geo_publico) / 1609.344)::numeric, 1)::float end as mi
       from user_addresses a, businesses b
      where a.user_id = $1 and a.removed_at is null and b.id = $2 and ($3::uuid is null or a.id = $3::uuid)
      order by ($3::uuid is not null and a.id = $3::uuid) desc, a.is_default desc, a.created_at limit 1`, [userId, negocio, id]);
  const a = r.rows[0];
  return a ? { id: a.id, label: a.label, street: a.street, apt: a.apt, zip: a.zip, mi: a.mi, dentro: a.mi != null && a.mi <= zona, drop: a.drop_pref } : null;
}

/* La distancia de cada dirección guardada a este negocio (la misma cuenta de dirEntrega), para decir al lado su envío y su mínimo. Solo lectura y solo las suyas. */
export async function millasDeMisDirecciones(c: Q, userId: string, negocio: string): Promise<Map<string, number>> {
  const r = await c.query<{ id: string; mi: number }>(
    `select a.id::text, round((st_distance(a.geo, b.geo_publico) / 1609.344)::numeric, 1)::float as mi from user_addresses a, businesses b
      where a.user_id = $1 and a.removed_at is null and a.geo is not null and b.id = $2 and b.geo_publico is not null`, [userId, negocio]);
  return new Map(r.rows.map((x) => [x.id, x.mi]));
}

/* ── Enviar el pedido ── */

export type LineaIn = { item: string; ch: Record<string, number[]>; k?: Record<string, string[]>; q: number; nota?: string;
  lb?: number;                                             // C-6 · las libras de lo que va por libra (entonces q = 1)
  campos?: Record<string, string> };                        // P-2 · lo personalizado de un producto por encargo, por nombre de campo (el texto, o el id de la foto que subió con destino privado)
export type PedidoIn = {
  alergia?: { alergenos: string[]; nota: string };         // C-6 · la petición de alergia (lib/alergia-pedido.ts): un dato de salud, solo viaja aquí y nunca se copia a la nota del pedido
  encargo?: { fecha: string; hora: string };                // P-2 · el carrito lleva algo por encargo: el día (AAAA-MM-DD) y la hora (HH:MM) del negocio. Con esto «cuando» no se mira
  apertura?: { fecha: string; hora: string };               // F-1 · un pedido normal para otro día, con el local cerrado (lib/apertura.ts). Si algo va por encargo, manda el encargo
  parada?: { id: string; hora: string; lugar: string };                    // C-9 · para recoger en una parada de un camión (lib/camion.ts)
  negocio: string; lineas: LineaIn[]; cuando: string; nota?: string; clave: string;
  listo?: number;                                          // C-4b · los minutos del día en que la pantalla dijo que estaría listo; solo se mira si la cocina está llena y se corre (lib/tope-franja.ts)
  recibe?: unknown;                                         // C-7a · «Es para otra persona»: nombre, teléfono y nota (lib/recibe-otra.ts); sin esto, lo recibe quien pide
  modo?: "pickup" | "delivery"; direccion?: string; propina?: { k: string; texto?: string }; entrega?: DropPref & { guardar?: boolean };
  pago?: { tipo: "tarjeta" | "efectivo"; pm?: string; cartera?: string /* C-7b · apple, google o cashapp */ };   // tarjeta: la referencia de Stripe (pm_…), nunca el número
  cupon?: string;                                           // 9n-21 · el código que escribió; el servidor decide si vale y cuánto
  regla: string | null;                                     // BO · qué regla de cargos vio en pantalla (su id; null = la de fábrica). Ningún monto. Con tarjeta es
                                                            // obligatoria: si falta o ya no rige, no se envía y se le pide revisar el total (nunca se cobra un total que no vio)
  avisosDrive?: boolean;                                    // 9dd-7 · aceptó los avisos de DoorDash y de quien lleve el pedido (TCPA, plan §2.6); con la regla de Drive es obligatorio
  reglaEntrega?: string | null;                             // 9dd-2 · qué regla de DoorDash vio (claveDrive: regla del negocio y límites de la ciudad; null o sin ella = el envío del negocio). Ningún monto: si no es la que rige, no se envía
  visto: PrecioVisto;                                       // 9dd-10 · el envío, la propina y el total que la pantalla mostró. Solo se COMPARA (precioVistoVale): lo que se cobra lo calcula el servidor
  anteriores?: string[];                                    // 23 dic · las claves de los envíos que se quedaron sin respuesta: si uno ya es un pedido, se va a ese
  anterior?: string;                                        // 9dd-10 · la clave del intento anterior cuando el monto cambió (la pantalla manda otra clave): su verificación del banco se suelta
  edad?: string;                                            // 9al-5 · la fecha de nacimiento, SOLO «AAAA-MM-DD», cuando la respuesta pidió la edad (edad: true). No se guarda (F3)
};
/* 9al-5 · alcohol: por qué no se puede vender el alcohol de este pedido y cuáles artículos son (la pantalla los quita o pide la edad: edad = true). */
export type PedidoOut = { ok: true; numero: string; ya?: string /* este envío no lo creó: ya existía, desde cuándo */; sinAlergia?: true } | { ok: false; msg: Bi; entrar?: true; perfil?: true; menu?: true; tarjeta?: true; cupon?: true; cargos?: true; avisosDrive?: true; verificar?: import("./pagos/pasarela").Verificar; precio?: PrecioVisto;
  edad?: true; alcohol?: { motivo: MotivoAlcohol; items: string[]; dato?: unknown };
  apertura?: { fecha?: boolean; item?: string };             // F-1 · qué corregir de un pedido para otro día
  hora?: true;                                               // C-4b · la hora (o «lo antes posible») se quedó sin sitio en la cocina
  listo?: number;                                            // C-4b · la cocina está llena: estaría listo a esta hora (minutos del día); la pantalla la enseña y vuelve a enviar con ella
  recibe?: true;                                             // C-7a · los datos de quien recibe: hay que corregirlos
  parada?: true;                                             // C-9 · esa parada o esa hora ya no: hay que elegir otra
  encargo?: { fecha?: boolean; item?: string; campo?: string } };   // P-2 · qué corregir de un encargo: la fecha, o el campo de un producto

const ID = /^\d{1,18}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const no = (es: string, en: string, x: Partial<Extract<PedidoOut, { ok: false }>> = {}): PedidoOut => ({ ok: false, msg: { es, en }, ...x });

export async function crearPedido(userId: string, p: PedidoIn, entorno: string): Promise<PedidoOut> {
  if (!p || typeof p.negocio !== "string" || !/^[a-z0-9-]{1,80}$/.test(p.negocio)) return no("Ese negocio no existe.", "That business does not exist.");
  if (typeof p.clave !== "string" || !UUID.test(p.clave)) return no("No se pudo enviar. Prueba de nuevo.", "Could not send. Try again.");
  const lineas = Array.isArray(p.lineas) ? p.lineas : [];
  if (!lineas.length) return no("Tu pedido está vacío.", "Your order is empty.");
  if (lineas.length > 40) return no("Tu pedido tiene demasiadas líneas.", "Your order has too many lines.");
  const cuando = typeof p.cuando === "string" ? p.cuando : "asap";
  if (cuando !== "asap" && !/^\d{2}:\d{2}$/.test(cuando)) return no("Elige cuándo lo recoges.", "Pick when you pick it up.");
  const nCli = notaLinea(p.nota); // la misma regla que la nota de cada plato: sin teléfonos, correos ni enlaces
  if (!nCli.ok) return nCli;
  const notaCliente = nCli.nota ?? "";
  // C-6 · Antes de tocar la tarjeta: lo que pidió se entiende y el negocio lo atiende. Nunca se envía un pedido callando su alergia.
  const pa = leerPeticion(p.alergia);
  if (!pa.ok) return pa;
  if (pa.peticion) { const m = await noAtiendeAlergias(p.negocio); if (m) return no(m.es, m.en); }
  await vencer({ negocio: p.negocio });
  const conTarjeta = p.pago?.tipo === "tarjeta";
  const pm = conTarjeta && typeof p.pago?.pm === "string" && /^pm_[A-Za-z0-9_]{3,80}$/.test(p.pago.pm) ? p.pago.pm : null;
  if (conTarjeta && !pm) return no("Elige con qué tarjeta pagas.", "Choose the card you pay with.", { tarjeta: true });
  const T = conTarjeta ? await tarjetaDe(p.negocio) : null;
  if (conTarjeta && !T?.on) return no("Este negocio no está cobrando con tarjeta ahora. Paga en el local.", "This business is not taking cards right now. Pay at the store.", { tarjeta: true });
  // 9al-5 (plan alcohol §4.2) · La edad, si la pantalla la manda: se declara ANTES del pedido (la declaración tiene su transacción y la fecha se olvida); con
  // «menor», el alcohol sale del carrito y lo demás se puede pedir. La decisión de abajo exige la declaración vigente.
  const edad = await edadAlPedir(userId, p.edad, p.negocio, lineas.map((l) => String(l?.item ?? "")));
  if (edad && !edad.ok) return no(edad.msg.es, edad.msg.en, { edad: true });
  if (edad?.resultado === "menor") return no(edad.msg?.es ?? "", edad.msg?.en ?? "", { alcohol: { motivo: "edad", items: edad.alcohol } });
  // 26 nov · La retención recién creada y de quién es: si el pedido no se guarda, se suelta por cobros › soltarSuelta (alerta si Stripe no la suelta).
  const c = await db().connect(), dinero = guardia(c); // 25 dic · lo retenido que no llega a pedido se suelta por una sola regla (lib/guardia-retencion.ts)
  try {
    await c.query("begin");
    await ponerAcceso(c, { usuario: userId });
    // Un pedido a la vez por negocio: el techo Free y el inventario no se pasan aunque lleguen dos al mismo tiempo.

    await c.query(`select pg_advisory_xact_lock(hashtext('pedido:' || $1))`, [p.negocio]);
    const ya = await c.query<{ number: string; cuando: Date }>(`select number, sent_at as cuando from operations where user_id = $1 and client_key = $2`, [userId, p.clave]);
    if (ya.rows[0]) { await c.query("rollback"); return { ok: true, numero: ya.rows[0].number, ya: new Date(ya.rows[0].cuando).toISOString() }; }
    // 23 dic · Un envío anterior que se quedó sin respuesta (sin señal) sí pudo ser un pedido: si lo fue, la persona va a ese; nunca nace un segundo con otro monto.
    const antes = await pedidoDeOtroIntento(c, userId, p.clave, p.anteriores);
    if (antes) { const f = await c.query<{ cuando: Date }>(`select sent_at as cuando from operations where user_id = $1 and number = $2`, [userId, antes]); await c.query("rollback"); return { ok: true, numero: antes, ya: new Date(f.rows[0]!.cuando).toISOString() }; }
    { const cb = await llaveCambiada(c, userId, p.clave, "comida", p.negocio); if (cb) { await c.query("rollback"); return no(cb.es, cb.en); } } // Seguridad · S-65
    // 9dd-10 · El monto cambió y la pantalla manda otra clave: la verificación del banco del intento anterior (3-D Secure, retenida a su nombre) se suelta
    // ya, con el candado del negocio puesto (un envío con la clave vieja espera detrás), y queda anotada (cobros › soltarVerificacionVieja). Antes quedaba
    // retenida hasta que la soltaba el barrido.
    if (typeof p.anterior === "string" && UUID.test(p.anterior) && p.anterior !== p.clave) await soltarVerificacionVieja(c, userId, p.anterior);
    // Regla 13 de plazo-del-negocio.md · Cuántos pedidos puede tener una persona (Comida, también los encargos): después del candado del negocio (esta función toma el de la
    // persona) y antes de anotar, apartar o retener nada.
    const nombreNeg = (await c.query<{ name: string }>(`select name from businesses where id = $1`, [p.negocio])).rows[0]?.name;
    if (nombreNeg == null) { await c.query("rollback"); return no("Ese negocio no existe.", "That business does not exist."); }
    const topeP = await topePersona(c, userId, { id: p.negocio, name: nombreNeg }, "order");
    if (topeP) { await c.query("rollback"); return no(topeP.es, topeP.en); }
    // P-2 · ¿Va algo por encargo? Lo dice la base, no la pantalla: un producto por encargo nunca entra como pedido de hoy.
    const ids = [...new Set(lineas.map((l) => String(l?.item ?? "")))].filter((x) => ID.test(x));
    const deEncargo = !!p.encargo || !!(await c.query(`select 1 from item_encargo where business_id = $1 and enabled and item_id = any($2::bigint[]) limit 1`, [p.negocio, ids])).rowCount;
    // F-1 · Un pedido normal para otro día.
    const paraOtroDia = !deEncargo && !p.parada && !!p.apertura;
    // C-9 · Para una parada de un camión (T1): solo para recoger y con tarjeta.
    const enParada = !!p.parada;
    if (enParada && deEncargo) { await c.query("rollback"); return no("Tu pedido lleva algo que se hace por encargo: pídelo aparte.", "Your order has something made to order: order it separately."); }
    if (enParada && (p.modo === "delivery" || !conTarjeta)) { await c.query("rollback"); return conTarjeta ? no("En una parada solo se pide para recoger.", "Stop orders are pickup only.") : no("Lo de una parada se paga al pedir, con tarjeta.", "Stop orders are paid by card when you order.", { tarjeta: true }); }
    if (!enParada && !deEncargo && (await c.query<{ si: boolean }>(`select camion_solo_paradas($1) as si`, [p.negocio])).rows[0]!.si) { await c.query("rollback"); return no("Elige en cuál de sus paradas lo recoges.", "Pick which of its stops you’ll pick up at.", { parada: true }); }
    // Lo que va con fecha espera hasta un día: no gasta el tope de los pedidos de hoy (y al revés).
    const pend = await c.query<{ n: number }>(`select count(*)::int as n from operations o where o.user_id = $1 and o.kind = 'order' and o.status = 'pending' and o.respond_by > now() and exists (select 1 from operation_encargos e where e.operation_id = o.id) = $2::boolean`, [userId, deEncargo || paraOtroDia || enParada]);
    if ((pend.rows[0]?.n ?? 0) >= 3) { await c.query("rollback"); return no("Tienes 3 pedidos esperando respuesta. Espera a que te contesten.", "You have 3 orders waiting for a reply. Wait for an answer."); }

    const b = await base(c, p.negocio);
    if (!b || b.cat !== "NEG-FOOD" || !b.mods.includes("menu") || b.off.menu) { await c.query("rollback"); return no("Este negocio no toma pedidos en línea.", "This business does not take online orders."); }
    // Una conexión en transacción: las consultas van una tras otra (nunca en paralelo sobre el mismo cliente).
    const R = await rangosHoy(c, b.id, b.dow, b.hoy), tope = await topeFree(c, b.id, b.mes), F = await filas(c, b.id, b.tz, true, userId);
    const planas = lineasConPartes(F.cobro, lineas); // C-6 · con las partes de cada combo como platos: lo que revisan otro día y las paradas
    const est = calcEstado(b, R, tope.usados, tope.cap, true);
    const modo = p.modo === "delivery" ? "delivery" : "pickup";
    // P-2 · El encargo: el motor decide la fecha, el mínimo, lo personalizado y el cupo, con el candado de ese día hasta el commit, ANTES de retener.
    let E: PlanEncargo | null = null, AP: PlanApertura | null = null, PCM: PlanParada | null = null;
    if (deEncargo) {
      const cierra = sinEncargos(b, tope, modo) ?? (modo === "delivery" ? await sinEntregaEncargo(c, b) : null);
      if (cierra) { await c.query("rollback"); return no(cierra.es, cierra.en, { menu: true }); }
      if (!p.encargo) { await c.query("rollback"); return no("Tu pedido lleva algo que se hace por encargo: elige el día y la hora.", "Your order has something made to order: pick the day and time.", { encargo: { fecha: true } }); }
      const r = await reservarEncargo(c, { negocio: b.id, userId, modo, entrega: modo === "delivery" ? entregaPlan(b) : null, fecha: p.encargo.fecha, hora: p.encargo.hora, lineas: lineas.map((l): LineaEncargo => ({ item: String(l?.item ?? ""), q: Number(l?.q), campos: l?.campos })) });
      if (!r.ok) { await c.query("rollback"); const x = r as { fecha?: unknown; item?: unknown; campo?: unknown }; return no(r.msg.es, r.msg.en, { encargo: { ...(x.fecha ? { fecha: true } : {}), ...(x.item ? { item: String(x.item) } : {}), ...(x.campo ? { campo: String(x.campo) } : {}) } }); }
      E = r.plan;
      // P-2b · La entrega de un encargo va siempre con tarjeta (aunque el negocio tome efectivo al recoger) y en la mano.
      if (!conTarjeta && modo === "delivery") { await c.query("rollback"); return no("La entrega de un encargo se paga con tarjeta. Elige con qué tarjeta pagas, o recógelo en el negocio.", "Special order delivery is paid by card. Choose the card you pay with, or pick it up at the business.", { tarjeta: true }); }
      if (modo === "delivery" && p.entrega && typeof p.entrega === "object" && p.entrega.drop === "puerta") { await c.query("rollback"); return no("Un encargo se entrega en la mano: no se deja en la puerta.", "A special order is handed to you: it is not left at the door."); }
      if (!conTarjeta && !E.efectivo) { await c.query("rollback"); return no("Este negocio cobra los encargos con tarjeta. Elige con qué tarjeta pagas.", "This business charges special orders by card. Choose the card you pay with.", { tarjeta: true }); }
      if (conTarjeta && !T?.cuenta) { await c.query("rollback"); return no("Este negocio no está cobrando con tarjeta ahora.", "This business is not taking cards right now.", { tarjeta: true }); }
    }
    if (!E && !paraOtroDia && !enParada && est.canOrd && !est.modes.includes(modo)) { await c.query("rollback"); return modo === "delivery" ? b.sin_punto ? no(SIN_PUNTO.es, SIN_PUNTO.en, { menu: true }) : no(`${b.name} no hace delivery ahora. Pide para recoger.`, `${b.name} is not delivering now. Order pickup.`, { menu: true }) : no(`${b.name} no tiene para recoger ahora.`, `${b.name} has no pickup now.`, { menu: true }); }
    if (!E && !paraOtroDia && !enParada && !est.canOrd) { await c.query("rollback"); return no(est.closedT ? `${est.closedT}.` : "Este negocio no toma más pedidos en línea este mes. Llama para pedir.", est.closedT ? "Online ordering is not available right now." : "This business takes no more online orders this month. Call to order."); }
    // La forma de pago es una de las que el negocio tiene encendidas ahora (una pantalla vieja puede traer otra). Lo del encargo ya se miró arriba; lo de otro día (F-1), antes de reservarlo.
    if (!E) {
      const F1 = formaDePago(b, modo, conTarjeta, !!T?.cuenta);
      if (F1) { await c.query("rollback"); return no(F1.es, F1.en, { tarjeta: true }); }
    }
    // F-1 · Para otro día: el motor decide el día, la hora, el plazo y los topes, con el candado de ese día hasta el commit, ANTES de retener.
    if (paraOtroDia) {
      const cierra = sinApertura(b, tope, modo) ?? (modo === "delivery" ? await sinEntregaEncargo(c, b, "otroDia") : null);
      if (cierra) { await c.query("rollback"); return no(cierra.es, cierra.en, { menu: true }); }
      if (modo === "delivery" && !conTarjeta) { await c.query("rollback"); return no("A domicilio para otro día se paga con tarjeta. Elige con qué tarjeta pagas, o recógelo en el negocio.", "Delivery for another day is paid by card. Choose the card you pay with, or pick it up at the business.", { tarjeta: true }); }
      if (modo === "delivery" && p.entrega && typeof p.entrega === "object" && p.entrega.drop === "puerta") { await c.query("rollback"); return no("Un pedido para otro día se entrega en la mano: no se deja en la puerta.", "An order for another day is handed to you: it is not left at the door."); }
      const nEx = new Map(F.i.map((i) => [i.id, i.extra])), r = await reservarApertura(c, { negocio: b.id, modo, entrega: modo === "delivery" ? entregaPlan(b) : null, hoyPuede: est.canOrd, fecha: p.apertura!.fecha, hora: p.apertura!.hora, nLineas: lineas.length,
        prep: b.prep_min + Math.max(0, ...planas.map((l) => nEx.get(l.item) ?? 0)), lineas: planas });
      if (!r.ok) { await c.query("rollback"); return no(r.msg.es, r.msg.en, { apertura: { ...(r.fecha ? { fecha: true } : {}), ...(r.item ? { item: r.item } : {}) }, ...(r.item ? { menu: true as const } : {}) }); }
      E = AP = r.plan;
    }
    // C-9 · Para una parada: la hora, el cupo y lo que se sirve ese día se deciden aquí, ANTES de retener.
    if (enParada) {
      const cierra = sinApertura(b, tope, "pickup");
      if (cierra) { await c.query("rollback"); return no(cierra.es, cierra.en, { menu: true }); }
      const nEx = new Map(F.i.map((i) => [i.id, i.extra])), r = await reservarParada(c, { negocio: b.id, parada: p.parada?.id, hora: p.parada?.hora, lugar: p.parada?.lugar, prep: b.prep_min + Math.max(0, ...planas.map((l) => nEx.get(l.item) ?? 0)), peticion: !!pa.peticion, lineas: planas });
      if (!r.ok) { await c.query("rollback"); return no(r.msg.es, r.msg.en, r.item ? { menu: true } : { parada: true }); }
      E = PCM = r.plan;
    }
    const deHoy = !E || (!!PCM && !PCM.otroDia); // lo que se prepara hoy: cuenta lo agotado, el horario del plato y lo que queda hoy
    let refMin = est.now, programado: number | null = null;
    if (E) { programado = hm2m(E.hora) + (PCM?.cruza ? 1440 : 0); refMin = programado; }
    else if (cuando === "asap") { if (est.later) { await c.query("rollback"); return no("Elige la hora: el negocio todavía no abre.", "Pick a time: the business is not open yet."); } }
    else {
      const s = (modo === "delivery" ? est.slotsD : est.slots).find((x) => x.v === cuando);
      if (!s) { await c.query("rollback"); return no("Esa hora ya no está disponible. Elige otra.", "That time is no longer available. Pick another."); }
      programado = hm2m(cuando); refMin = programado;
    }
    // C-7a · Para otra persona: se revisa antes de retener (la base lo vuelve a exigir al guardar).
    const RB = leerRecibe(p.recibe, modo);
    if (!RB.ok) { await c.query("rollback"); return no(RB.msg.es, RB.msg.en, { recibe: true }); }
    if (RB.v && !est.otraPersona) { await c.query("rollback"); return no(RECIBE_APAGADO.es, RECIBE_APAGADO.en, { recibe: true }); }
    const m = armar(b, F, { ...est, later: false, now: refMin }, true, { modo: modo === "pickup" ? "pick" : "dlv", otroDia: !deHoy });
    const filasPorId = new Map(F.i.map((i) => [i.id, i]));
    const cuenta = new Map<string, number>(), pocos: { id: string; antes: number; despues: number; nombre: string }[] = [];
    const L: { it: FilaItem; name: Bi; q: number; unit: number; total: number; lb: number | null; gasta: string[]; tax: number /* nunca nula: sin tasa ya se rechazó */; ops: OpGuardada[]; nota: string }[] = [];
    let extra = 0;
    for (const l of lineas) {
      const id = String(l?.item ?? "");
      const it = ID.test(id) ? m.items[id] : undefined, fila = filasPorId.get(id);
      if (!it || !fila) { await c.query("rollback"); return no("Un plato de tu pedido ya no está en el menú. Revisa tu pedido.", "A dish in your order is no longer on the menu. Check your order.", { menu: true }); }
      const nom = fila.name.es;
      const q = Math.floor(+l.q);
      if (!(q >= 1 && q <= MAX_POR_PLATO)) { await c.query("rollback"); return no(`Revisa la cantidad de «${nom}».`, `Check the quantity of “${fila.name.en || nom}”.`); }
      if (modo === "pickup" ? !it.pick : !it.dlv) { await c.query("rollback"); return no(`«${nom}» es solo ${modo === "pickup" ? "delivery" : "para recoger"}: cambia a ${modo === "pickup" ? "Delivery" : "Recoger"} o quítalo.`, `“${fila.name.en || nom}” is ${modo === "pickup" ? "delivery" : "pickup"} only: switch to ${modo === "pickup" ? "Delivery" : "Pickup"} or remove it.`, { menu: true }); }
      // Porción C (regla 12) · Sin tasa no se vende: se dice cuál, y nunca se cuenta como 0.
      if (fila.tax === null) { await c.query("rollback"); const t = sinTasa(fila.name); return no(t.es, t.en, { menu: true }); }
      if (it.sinCobro) { await c.query("rollback"); return no(`«${nom}» no se puede pedir ahora. Quítalo de tu pedido.`, `“${fila.name.en || nom}” can’t be ordered right now. Remove it from your order.`, { menu: true }); }
      // P-2 · En un encargo, lo agotado y los horarios se miran para SU día (reglasCarrito y reservarEncargo), no para hoy.
      if ((deHoy && (it.ago || it.hrsOff)) || it.nosell) { await c.query("rollback"); return no(`«${nom}» no está disponible ${programado != null ? "a esa hora" : "ahora"}. Quítalo de tu pedido.`, `“${fila.name.en || nom}” is not available ${programado != null ? "at that time" : "now"}. Remove it from your order.`, { menu: true }); }
      // C-6 (piezas 9 y 10) · Las opciones, las partes de un combo y las libras las revisa y las suma una sola función (lib/linea-menu.ts, por lib/linea-pedido.ts).
      const R1 = lineaDePedido(F.cobro, { id, cents: fila.cents, grp: it.grp, lb: it.lb }, m.grps, { es: nom, en: fila.name.en || nom }, { ch: l.ch, k: l.k, q, lb: l.lb }, (gid, ix) => nombresDe(F, gid, ix));
      if (!R1.ok) { await c.query("rollback"); return noDeLinea(F, R1.mal, m.grps, fila.name); }
      const X = R1.l;
      if (E && !AP && !PCM && X.gasta.length > 1) { await c.query("rollback"); return no(`«${nom}» es un combo: pídelo aparte de lo que va por encargo.`, `“${fila.name.en || nom}” is a combo: order it separately from the made-to-order items.`, { menu: true }); }
      for (const g of X.gasta) {
        const suyo = m.items[g.id], fG = filasPorId.get(g.id);
        if (!suyo || !fG) { await c.query("rollback"); return no("El menú cambió. Revisa tu pedido.", "The menu changed. Check your order.", { menu: true }); }
        const nE = fG.name.es, nI = fG.name.en || nE, total = (cuenta.get(g.id) ?? 0) + g.n;
        const cap = Math.min(!deHoy ? MAX_POR_PLATO : suyo.left ?? MAX_POR_PLATO, suyo.maxQ || MAX_POR_PLATO);
        if (total > cap && cap === MAX_POR_PLATO) { await c.query("rollback"); return no(`«${nE}»: hasta ${cap} por pedido. Para más, llama al negocio.`, `“${nI}”: up to ${cap} per order. For more, call the business.`, { menu: true }); }
        if (total > cap) { await c.query("rollback"); return no(suyo.maxQ && suyo.maxQ === cap ? `«${nE}»: máximo ${cap} por pedido.` : `«${nE}»: solo quedan ${cap}.`, suyo.maxQ && suyo.maxQ === cap ? `“${nI}”: up to ${cap} per order.` : `“${nI}”: only ${cap} left.`, { menu: true }); }
        cuenta.set(g.id, total);
        extra = Math.max(extra, suyo.extra);
      }
      // P-1/P-2 · La nota por línea, con la regla común (lib/nota-linea.ts): sin teléfonos, correos ni enlaces.
      const nt = notaLinea(l.nota);
      if (!nt.ok) { await c.query("rollback"); return no(nt.msg.es, nt.msg.en); }
      L.push({ it: fila, name: X.nombre, q, unit: X.unit, total: X.total, lb: X.lb, gasta: X.gasta.map((g) => g.id), tax: fila.tax, ops: X.ops, nota: nt.nota ?? "" });
    }
    // Un plato con horario que termina antes de la hora programada no puede ir programado después.
    if (deHoy && programado != null) for (const x of L) for (const suyo of x.gasta) { const h = m.items[suyo]!.hasta; if (h != null && programado > h - 30) { await c.query("rollback"); return no(`«${x.name.es}» se sirve hasta las ${hora(h)}: programa hasta las ${hora(h - 30)}.`, `“${x.name.en}” is served until ${hora(h)}: schedule up to ${hora(h - 30)}.`); } }

    const sub = L.reduce((a, x) => a + x.total, 0);
    // 9n-21 · Cupón para seguidores: lo decide el servidor (lib/cupon-seguidores.ts) con el candado del negocio puesto; el descuento lo pone el
    // negocio y el impuesto va sobre lo que queda.
    // 9al-5 (plan alcohol §4.5) · El cupón nunca toca el alcohol: su base (y su compra mínima) es solo lo que no es alcohol (es_alc, el predicado de la base),
    // y el descuento no rebaja el impuesto del alcohol.
    const baseCupon = L.filter((x) => !x.it.es_alc).reduce((a, x) => a + x.total, 0);
    let desc = 0, cup: Extract<Awaited<ReturnType<typeof cuponDe>>, { ok: true }> | null = null;
    if (typeof p.cupon === "string" && p.cupon.trim()) {
      const r = await cuponDe(c, b.id, p.cupon, userId, baseCupon);
      if (!r.ok) { await c.query("rollback"); return no(r.msg.es, r.msg.en, { cupon: true }); }
      cup = r; desc = r.off;
    }
    // Porción C (regla 13) · La cuenta entera: se suma sin redondear y se redondea una vez por grupo (sin alcohol y alcohol). La misma que enseña la pantalla (calc).
    const impNoAlcohol = impuestoDeGrupo(L.filter((x) => !x.it.es_alc).map((x) => ({ c: x.total, pct: x.tax })));
    const impAlcohol = impuestoDeGrupo(L.filter((x) => x.it.es_alc).map((x) => ({ c: x.total, pct: x.tax })));
    if (impNoAlcohol === null || impAlcohol === null) throw new Error("pedir: una línea sin tasa llegó a la cuenta"); // no pasa: se rechazó arriba
    const tax = impuestoConDescuento(impNoAlcohol, baseCupon, desc) + impAlcohol;
    // Delivery: la dirección de la persona dentro de la zona, el mínimo, el envío (gratis desde) y la propina.
    let envio = 0, propina = 0, dir: DirEntrega | null = null;
    const D = est.dlv;
    // 9dd-2 (§4.3) · Con DoorDash encendido en la ciudad y en el negocio, un pedido con tarjeta dentro de sus límites paga la entrega con la regla de Drive
    // (la decide y la congela el servidor; la base la comprueba al congelar). Sin eso, el envío del negocio, como siempre.
    let RD: Awaited<ReturnType<typeof reglaDriveDe>> = null;
    if (modo === "delivery") {
      if (!D) { await c.query("rollback"); return b.sin_punto ? no(SIN_PUNTO.es, SIN_PUNTO.en, { menu: true }) : no(`${b.name} no hace delivery ahora. Pide para recoger.`, `${b.name} is not delivering now. Order pickup.`, { menu: true }); }
      dir = await dirEntrega(c, userId, b.id, D.zone, typeof p.direccion === "string" && UUID.test(p.direccion) ? p.direccion : null);
      if (!dir) { await c.query("rollback"); return no("Agrega la dirección a donde te lo llevan.", "Add the address to deliver to."); }
      if (dir.mi == null) { await c.query("rollback"); return no("No encontramos tu dirección en el mapa. Revisa la calle y el número en Mis direcciones, o pide para recoger.", "We couldn't find your address on the map. Check the street and number in My addresses, or order pickup."); }
      if (!dir.dentro) { await c.query("rollback"); return no(`Tu dirección queda a ${dir.mi} mi y ${b.name} lleva hasta ${D.zone} mi. Pide para recoger.`, `Your address is ${dir.mi} mi away and ${b.name} delivers up to ${D.zone} mi. Order pickup.`); }
      const W = envioPara(D, dir.mi); // C-7a · según la distancia, si el negocio tiene tramos
      if (W.min && sub < W.min) { await c.query("rollback"); return no(`Delivery desde ${money(W.min)}: te faltan ${money(W.min - sub)}.`, `Delivery from ${money(W.min)}: you need ${money(W.min - sub)} more.`, { menu: true }); }
      envio = D.free && sub >= D.free ? 0 : W.fee;
      let R0 = E ? null : await reglaDriveDe(c, b.id, b.city); // P-2b · un encargo lo lleva el equipo del negocio: nunca la regla de DoorDash
      // 9dd-4 (§5) · driveSePuede con el carrito: lo que DoorDash no lleva (artículo marcado o de 21+, valor, distancia, categoría) nunca toma la regla de
      // Drive; y si el negocio no tiene equipo propio, nadie lo llevaría: solo pickup, con el motivo («Este pedido lleva …: solo para recoger»).
      if (R0 && conTarjeta) {
        const DD = await import("./drive-despacho"), car = { negocio: b.id, sub, millas: dir.mi, articulos: [...new Set(L.flatMap((x) => x.gasta))] };
        const pd = await DD.driveSePuede(c, car), sp = await DD.soloPickupDrive(c, car, pd);
        if (sp) { await c.query("rollback"); return no(sp.es, sp.en); }
        if (!pd.ok) R0 = null;
      }
      if (pedidoParaDrive(R0, sub, dir.mi, conTarjeta && !!T?.cuenta && !!pm)) { RD = R0; envio = cargoDrive(RD, sub); }
      if (RD && RB.v) { await c.query("rollback"); return no(RECIBE_DOORDASH.es, RECIBE_DOORDASH.en, { recibe: true }); }
    }
    // C-7a · La propina: al entregar, como siempre; al recoger, con tarjeta y donde esté encendida (comida.propina_recoger). Al recoger es del negocio.
    {
      if ((modo === "delivery" ? D?.tip : b.tip_pick && conTarjeta) && p.propina && typeof p.propina === "object") {
        const k = String(p.propina.k);
        // «Otro»: lo que la persona escribió, con el mismo lector y tope de su pantalla. Lo que no se lee o pasa de $100 se dice; nunca se recorta ni se cambia.
        // Una pantalla abierta antes del cambio manda `monto` y no `texto`: se dice; nunca se queda en $0 callado.
        if (k === "otro" && typeof p.propina.texto !== "string" && (p.propina as { monto?: unknown }).monto != null) { await c.query("rollback"); return no(PANTALLA_VIEJA.es, PANTALLA_VIEJA.en); }
        const otra = k === "otro" && String(p.propina.texto ?? "").trim() ? leerDinero(p.propina.texto, LIM_NUM.propina) : null;
        if (otra && !otra.ok) { await c.query("rollback"); return no(`Propina: ${otra.msg.es}`, `Tip: ${otra.msg.en}`); }
        propina = k === "otro" ? (otra?.ok ? otra.v : 0) : ["p15", "p18", "p20"].includes(k) ? Math.round((sub * Number(k.slice(1))) / 100) : 0;
      }
    }
    // 9al-5 (BQ, plan alcohol §4.5) · LA decisión del alcohol, ANTES de retener: licencia, negocio, artículo, límite, hora, pago, edad, modo, dirección y
    // pedido activo, en ese orden (la base: alcohol_puede_vender). Sin alcohol, nada cambia. La base lo vuelve a exigir al confirmar.
    const AL = await decidirAlcohol(c, { negocio: b.id, userId, lineas: L.map((x) => ({ item: x.it.id, q: x.q })), modo, pago: conTarjeta ? "tarjeta" : "efectivo",
      direccion: dir?.id ?? null, cuando: programado != null ? { fecha: E?.fecha ?? b.hoy, min: programado, tz: b.tz } : null });
    if (!AL.ok) { await c.query("rollback"); return no(AL.msg.es, AL.msg.en, { alcohol: { motivo: AL.motivo, items: AL.items, dato: datoPublico(AL.dato) }, ...(AL.motivo === "edad" ? { edad: true as const } : {}) }); }
    const conAlcohol = AL.alcohol;
    if (conAlcohol && RB.v) { await c.query("rollback"); return no(RECIBE_ALCOHOL.es, RECIBE_ALCOHOL.en, { recibe: true }); }
    // Con alcohol no se deja en la puerta: se entrega en la mano, con la identificación (plan §4.3).
    if (conAlcohol && modo === "delivery" && p.entrega && typeof p.entrega === "object" && p.entrega.drop === "puerta") { await c.query("rollback"); return no(EN_LA_MANO.es, EN_LA_MANO.en); }
    // BO · Cargo de servicio y pedido pequeño: solo con tarjeta, con la regla que rige en la ciudad, sobre lo que paga por la comida (subtotal − cupón).
    // Lo calcula y congela el servidor (la base lo vuelve a comprobar al insertar: operations_cargos_antes). Va entero a To'Latino (en el application_fee).
    const RC = await reglaCargos(c, b.city);
    // Con tarjeta, la regla que vio es OBLIGATORIA: sin ella (pantalla vieja en caché, otro cliente) no se sabe qué total vio y no se cobra (BO · B1).
    if (conTarjeta && !reglaVistaVale(p.regla, RC.regla)) { await c.query("rollback"); return no("El cargo de servicio cambió. Revisa el total antes de enviar.", "The service fee changed. Check the total before you place the order.", { cargos: true }); }
    if (!reglaDriveVistaVale(p.reglaEntrega, RD ? claveDrive(RD) : null)) { await c.query("rollback"); return no("El cargo de entrega cambió. Revisa el total antes de enviar.", "The delivery fee changed. Check the total before you place the order.", { cargos: true }); }
    // 9dd-7 (plan §2.6) · Con la regla de Drive, el cliente tiene que haber aceptado los avisos de DoorDash y del Dasher ANTES de pedir (queda anotado con el pedido).
    if (RD && p.avisosDrive !== true) { await c.query("rollback"); return no("Para que DoorDash pueda llevarlo, acepta recibir sus avisos de entrega.", "So DoorDash can deliver it, accept its delivery messages.", { avisosDrive: true }); }
    const K = cargosDe(RC, sub - desc, conTarjeta);
    const total = sub - desc + tax + envio + propina + K.servicio + K.pequeno;
    // 9dd-10 · Lo que vio la persona: el envío, la propina y el total de su pantalla. Si el servidor llega a otro monto (un precio del menú, el envío o la
    // propina cambiaron entre la pantalla y el envío), no se envía ni se retiene nada: «el precio cambió», con el nuevo, y la pantalla lo trae antes de
    // enviar otra vez (cargos: true). Nunca se cobra un monto que la persona no vio. Guardián precioVistoEnElPedido.
    const precio: PrecioVisto = { envio, propina, total };
    if (!precioVistoVale(p.visto, precio)) { await c.query("rollback"); return no(`El precio cambió: ahora son ${money(total)}. Revisa el total antes de enviar.`, `The price changed: it is now ${money(total)}. Check the total before you place the order.`, { cargos: true, precio }); }
    // C-4b · El tope por franja, con el candado del negocio y ANTES de retener. Una hora elegida no se mueve; «lo antes posible» pasa a la primera con sitio, y si es más tarde de lo que la persona vio, se le enseña.
    const listoPide = programado != null ? programado - (modo === "delivery" && D ? D.travel : 0) : est.now + est.readyMin + extra, nPlatos = Math.max(1, L.reduce((a, x) => a + x.q, 0));
    const FR = E ? null : await franjaPara(c, { negocio: b.id, hoy: b.hoy, tz: b.tz, listo: listoPide, platos: nPlatos, fijo: programado != null, hasta: R.find(([a, z]) => a <= est.now && est.now < z)?.[1] ?? null });
    if (FR && !FR.ok) { await c.query("rollback"); const x = programado != null ? LLENA_HORA : LLENA_HOY; return no(x.es, x.en, { hora: true }); }
    const listoMin = FR?.listo ?? listoPide;
    if (listoMin > listoPide && !(Number(p.listo) >= listoMin)) { await c.query("rollback"); return no(`La cocina está llena: estaría listo a las ${hora(listoMin)}. Confírmalo o elige otra hora.`, `The kitchen is full: it would be ready at ${hora(listoMin)}. Confirm or pick another time.`, { listo: listoMin }); }
    const num = (await c.query<{ n: string }>(`select nextval('operations_order_seq')::text as n`)).rows[0]!.n;
    // Tarjeta: se retiene el total antes de guardar el pedido (si el banco la rechaza, no hay pedido).
    let ret: Awaited<ReturnType<typeof retenerPedido>> | null = null, cartera: Cartera | null = null;
    if (conTarjeta && T?.cuenta && pm) {
      const w = await carteraVale(b.id, p.pago?.cartera, pm, { hoy: !E && !AP && !PCM, alcohol: conAlcohol }); // C-7b · con qué se paga lo dice la pasarela
      if (!w.ok) { await c.query("rollback"); return no(w.msg.es, w.msg.en, { tarjeta: true }); }
      cartera = w.cartera;
      // 9al-3/9al-5 · Con alcohol, el cobro sale a nombre del negocio (retenerPedido lee su cuenta; la base lo exige: 0441).
      ret = await retenerPedido({ negocio: b.id, cuenta: T.cuenta, clave: p.clave, total, subtotal: sub - desc, pm, userId, numero: num, alcohol: conAlcohol, cartera, regla: RC.regla, cargos: K.servicio + K.pequeno }, c);
      if (!ret.ok) { await c.query("rollback"); if ("definitivo" in ret && ret.definitivo) await tarjetaRechazada(userId, pm); return no(ret.mensaje.es, ret.mensaje.en, noEstaGuardada(ret.codigo) ? {} : { tarjeta: true }); }
      const retenido: Retenida = { pi: ret.pi, que: { es: "Un pedido de comida que no se guardó", en: "A food order that was not saved" }, monto: total, persona: userId, negocio: b.id, ciudad: b.city, llave: ret.llave };
      if (ret.estado === "accion") {
        // 9k · 3-D Secure: el pedido no se guarda todavía; la hoja completa la verificación y la pantalla lo vuelve a enviar con la misma clave (la
        // retención verificada se reusa: nada se cobra dos veces). Sin verificación a su nombre, como antes: se suelta y se pide otra tarjeta.
        await c.query("rollback");
        const v = (await import("./pagos/verificacion")).pideVerificar(ret);
        if (v && cartera === "cashapp") return no(APRUEBA_CASHAPP.es, APRUEBA_CASHAPP.en, { tarjeta: true, ...v });
        if (v) { return no("Tu banco pide confirmar que eres tú. Confírmalo y seguimos; no se cobró nada todavía.", "Your bank asks you to confirm it is you. Confirm it and we continue; nothing was charged yet.", { tarjeta: true, ...v }); }
        await soltarSuelta(ret.pi, retenido); return no("Tu banco pide una verificación extra. Prueba con otra tarjeta o paga en el local.", "Your bank asks for an extra verification. Try another card or pay at the store.", { tarjeta: true });
      }
      await dinero.tomar(retenido);
    }
    const drop: DropPref | null = modo === "delivery" && p.entrega && typeof p.entrega === "object" ? {
      drop: p.entrega.drop === "puerta" ? "puerta" : "mano", at: Array.isArray(p.entrega.at) ? p.entrega.at.filter((x) => ["timbre", "noTimbre", "llamar", "texto"].includes(x)).slice(0, 4) : [],
      note: String(p.entrega.note ?? "").trim().slice(0, 200) } : E && modo === "delivery" ? { drop: "mano", at: [], note: "" } : null;
    // C-4a (K1, regla 10) · Lo decide lib/aceptar-solo.ts y nadie más; un pedido grande espera a una persona y queda marcado para el panel.
    const solo = decideAceptarSolo({ enciende: enciendeAuto(b), encargo: !!E, programado: programado != null, cantidades: cuenta.values(), sub, tope: topeAuto(b) }), grande = solo.grande;
    // C-6 · Con petición de alergia tampoco: la contesta una persona.
    const auto = PCM ? !pa.peticion : !E && solo.auto && !pa.peticion; // C-9 · en una parada quedó hecho al pagar
    const op = await c.query<{ id: string }>(
      `with z as materialized (select vence, abre from plazo_negocio($3, now(), ${PEDIDO_MIN}, ${EN("$8", "$36", "$9")}))
       insert into operations (alcohol, alcohol_license_id, alcohol_rule_id, alcohol_ml,
                               number, kind, city_id, business_id, user_id, status, stage, mode, scheduled_at, ready_at, customer_note, subtotal_cents, tax_cents, total_cents,
                               pay_mode, respond_by, answer_from, confirmed_at, answered_at, free_quota_month, client_key, is_test, details, delivery_cents, tip_cents, discount_cents, coupon_post_id,
                               service_fee_cents, small_order_fee_cents, margin_rule_id)
       values ($28, $29::bigint, $30::bigint, $31::jsonb, $1, 'order', $2, $3, $4, $5, $6, $19,
               case when $7::int is null then null else ($8::date + make_interval(mins => $7::int)) at time zone $9 end,
               coalesce($32::timestamptz, ($8::date + make_interval(mins => $10::int)) at time zone $9), nullif($11, ''), $12, $13, $14, $20,
               coalesce($33::timestamptz, (select vence from z)), case when $35::boolean then $34::timestamptz else (select abre from z) end, case when $5 = 'confirmed' then now() end, case when $5 = 'confirmed' then now() end, $15, $16, $17, $18::jsonb, $21, $22, $23, $24::bigint,
               $25, $26, $27::bigint)
       returning id::text`,
      [num, b.city, b.id, userId, auto ? "confirmed" : "pending", auto ? "accepted" : "sent", programado, E?.fecha ?? b.hoy, b.tz, listoMin, notaCliente, sub, tax, total,
        b.plan === "pro" ? null : b.mes, p.clave, entorno !== "produccion",
        JSON.stringify({ ...(grande ? { grande: true } : {}), ...(modo === "delivery" && dir && D ? {
          // Lo que necesitan el negocio y su repartidor, guardado como era al pedir.
          to: { label: dir.label, street: dir.street, apt: dir.apt, zip: dir.zip, mi: dir.mi, addressId: dir.id }, drop, ext: D.ext,
          ...(RD ? { avisosDrive: { aceptoEn: new Date().toISOString() } } : {}),
          eta: { d1: (programado ?? est.now + extra + listoMin - listoPide) + (programado != null ? 0 : D.d1), d2: E ? ((programado ?? 0) + FRANJA_MIN) % 1440 : (programado ?? est.now + extra + listoMin - listoPide) + (programado != null ? 10 : D.d2) }, // P-2b · un encargo promete su franja de una hora
        } : { pickupNote: b.pickup_note ?? null }) }),
        modo, ret?.ok ? "app" : modo === "delivery" ? "entrega" : "local", envio, propina, desc, cup?.post ?? null,
        ret?.ok ? K.servicio : 0, ret?.ok ? K.pequeno : 0, ret?.ok ? RC.regla : null,
        // 9al-5 · alcohol EN EL INSERT (un update después choca con operations_alcohol_vendedor y operations_alcohol_edad), con la licencia y la regla con
        // que se vende y lo que suma por clase (congelado: no retroactivo).
        conAlcohol, AL.ok && AL.alcohol ? AL.licencia : null, AL.ok && AL.alcohol ? AL.regla : null, AL.ok && AL.alcohol ? JSON.stringify(AL.ml) : null,
        E?.listo ?? null, E?.respondBy ?? null, AP?.answerFrom ?? null, !!(AP ?? PCM), // P-2 · un encargo trae el suyo, con sus horas y antes de que empiece su preparación (encargos.ts › plazos)
        topeResponder(b, est, { programado: E ? null : programado, modo, extra })],
    );
    const opId = op.rows[0]!.id;
    if (pa.peticion) { const g = await guardarPeticion(c, { opId, userId, negocio: b.id, peticion: pa.peticion }); if (!g.ok) { await dinero.deshacer(); return g; } }
    if (FR?.ok) await guardarFranja(c, { opId, negocio: b.id, hoy: b.hoy, tz: b.tz, franja: FR.franja, platos: nPlatos }); // C-4b
    if (RB.v) await guardarRecibe(c, { opId, userId, negocio: b.id, v: RB.v }); // C-7a
    // 9n-21 · El uso del cupón (una vez por persona: el índice único lo cierra aunque lleguen dos a la vez; vuelve solo si el pedido no sigue).
    if (cup) await c.query(`insert into follower_coupon_uses (post_id, business_id, city_id, user_id, operation_id, code, off_cents) values ($1::bigint, $2, $3, $4, $5::bigint, $6, $7)`,
      [cup.post, b.id, b.city, userId, opId, cup.code, desc]);
    if (ret?.ok) await registrarRetencion(c, { opId, userId, negocio: b.id, city: b.city, total, comision: ret.comision, servicio: ret.servicio, r: ret, pm: pm ?? undefined, cartera });
    // 9dd-2 · El reparto de DoorDash queda congelado con el pedido (la regla que rigió, lo que pagó el cliente, la propina entera y el tope del negocio).
    if (RD && ret?.ok) await congelarDrive(c, opId, RD);
    const lineasId: string[] = [];
    for (const x of L) {
      const ln = await c.query<{ id: string }>(
        `insert into operation_lines (operation_id, item_id, name, qty, unit_price_cents, line_total_cents, tax_pct, tax_pct_exact, options, instructions, lb)
         values ($1, $2, $3::jsonb, $4, $5, $6, round($7::numeric, 2), $7::numeric, $8::jsonb, nullif($9, ''), $10::numeric) returning id::text`,
        [opId, x.it.id, JSON.stringify(x.name), x.q, x.unit, x.total, x.tax, JSON.stringify(x.ops), x.nota, x.lb]);
      lineasId.push(ln.rows[0]!.id);
    }
    if (E) await guardarEncargo(c, { opId, userId, plan: E, lineas: lineasId });
    // Inventario (Panel · Menú · Inventario): el pedido enviado descuenta lo que se cuenta; en 0 queda agotado solo.
    // P-2 · Un encargo es para otro día: no toca lo de hoy.
    if (AP) await apartarApertura(c, opId, cuenta); // F-1 · el fijo se aparta ya; el del día, contra el de su fecha
    if (PCM) { await guardarParada(c, opId, PCM); if (PCM.otroDia) await apartarApertura(c, opId, cuenta); } // C-9 · lo de otro día se aparta; lo de hoy se descuenta aquí abajo
    if (deHoy) for (const [id, q] of cuenta) {
      const f = filasPorId.get(id)!;
      if (f.stk === "none") continue;
      // 9l · «Quedan pocos» (L226): lo que este pedido deja en el umbral o por debajo (y no en 0: ahí ya sale agotado) se avisa al negocio después del commit.
      if (f.quedan != null) pocos.push({ id, antes: f.quedan, despues: Math.max(0, f.quedan - q), nombre: f.name.es });
      await c.query(
        `update items set stock_left = greatest(0, $2::int - $3::int), stock_day = case when stock_mode = 'day' then (now() at time zone $4 - interval '6 hours')::date else stock_day end, updated_at = now()
          where id = $1::bigint`, [id, f.quedan, q, b.tz]);
    }
    // «Guardar para Casa»: cómo se entrega queda en esa dirección para la próxima vez.
    if (dir && drop && p.entrega?.guardar) await c.query(`update user_addresses set drop_pref = $2::jsonb, updated_at = now() where id = $1 and user_id = $3`, [dir.id, JSON.stringify(drop), userId]);
    await c.query(`insert into operation_events (operation_id, kind, actor, actor_id) values ($1, 'sent', 'user', $2)`, [opId, userId]);
    if (auto) await c.query(`insert into operation_events (operation_id, kind, actor, note) values ($1, 'accepted', 'system', $2::jsonb)`, [opId, JSON.stringify({ es: "Aceptado al instante", en: "Accepted instantly" })]);
    await cerrarLlave(c, userId, p.clave, "comida", p.negocio, { numero: num }); // Seguridad · S-65
    await dinero.guardar();
    if (PCM && auto) await (await import("./encargos-ciclo")).terminarAceptar(opId).catch((e) => console.error(`[camion] cobrar op ${opId}: lo termina el barrido: ${String((e as Error)?.message ?? e).slice(0, 200)}`));
    else if (ret?.ok && auto) await cobrarOperacion(opId); // acepta pedidos al instante: se cobra al enviar
    if (pocos.length) await quedanPocos(b.id, b.name, pocos).catch(() => undefined);
    return { ok: true, numero: num };
  } catch (e) {
    await dinero.fallo();
    // P-2 · Lo que la base vuelve a exigir al guardar un encargo (el cupo, la foto): un «no» con su texto.
    const CA = errorCamion(e);
    if (CA) return no(CA.es, CA.en, { parada: true });
    const Y = errorApertura(e);
    if (Y) return no(Y.es, Y.en, { menu: true, apertura: { fecha: Y.fecha } });
    const X = errorEncargo(e);
    if (X) return no(X.es, X.en, { encargo: { fecha: (e as { hint?: string }).hint === "encargo_lleno" } });
    // 9al-5 · Lo que la base vuelve a exigir al confirmar (alc_venta, alc_edad, alc_licencia…) es un «no» con su texto ES/EN, no un error 500.
    const FE = errorFranja(e);
    if (FE) return no(FE.es, FE.en, { hora: true });
    const RE = errorRecibe(e);
    if (RE) return no(RE.es, RE.en, { recibe: true });
    const G = errorAlergia(e);
    if (G) return no(G.es, G.en);
    const A = errorAlcohol(e);
    if (A) return no(A.es, A.en, { alcohol: { motivo: A.motivo, items: [] } });
    const fuera = textoParteFuera(e, "cliente"); if (fuera) return { ok: false, msg: fuera }; // Decisión DE · lo retenido ya se soltó
    throw e;
  } finally {
    c.release();
  }
}

/* 9l · «Avísame por SMS cuando queden N» (Panel › Menú › Inventario, low_alert 2 / 3 / 5; 0 = no avisar): el pedido que CRUZA el umbral (antes había más,
   ahora quedan N o menos y más de 0) avisa una vez al dueño (push y SMS de respaldo). Al reponer y volver a cruzar, avisa otra vez. */
async function quedanPocos(negocio: string, nombre: string, L: { id: string; antes: number; despues: number; nombre: string }[]) {
  const low = (await db().query<{ n: number }>(`select coalesce((select low_alert from menu_settings where business_id = $1), 3) as n`, [negocio])).rows[0]?.n ?? 0;
  if (!low) return;
  const { avisarNegocio } = await import("./avisos");
  for (const x of L) if (x.antes > low && x.despues <= low && x.despues > 0)
    await avisarNegocio(negocio, "biz_quedan_pocos", { n: x.despues, item: x.nombre, negocio: nombre }, { href: `/panel/${negocio}/vendes/menu?det=item:${x.id}`, ref: ["item", x.id] });
}

/* ── El pedido (APP-NEG-PEDIDO): solo lo ve quien lo hizo. ── */
export type PedidoVista = {
  numero: string; negocio: { id: string; nombre: string; direccion: string | null; alConfirmar: boolean; zona: string /* la ciudad: lo único que se ve de una cocina en casa hasta que acepta */; telefono: string | null; lat: number | null; lng: number | null };
  status: string; stage: string | null; sinRespuesta: boolean; enviado: string | null; enviadoDia: string | null /* «lunes, 21 de diciembre», para el recibo */; listo: string | null; programado: string | null; respondeHasta: string | null; contestaTarde: boolean /* esperando, y pueden contestar después de la hora de lista: no se promete cuándo llega */; plazo: PlazoPedido | null /* esperando: hasta cuándo contestan y, si está cerrado, cuándo abre */;
  lineas: { q: number; name: string; sum: string; price: string; img: string | null }[]; nota: string | null; pickupNote: string;
  sub: string; tax: string; total: string; taxL: string; count: number; subC: number; taxC: number;
  tiempos: Record<string, string>; canceladoPor: string | null;
  // P-2 · Un encargo con fecha. para: «sáb, 26 de dic, 10:00 AM»; cancela: ¿se puede cancelar solo y hasta cuándo?; futuro: aceptado y su preparación no empieza;
  // sinCobro: la tarjeta no se dejó cobrar y no quedó en pie; personal: lo que pidió (texto y foto). null = un pedido de siempre.
  // entrega (P-2b): lo llevan a su dirección entre `franja` («10:00 AM–11:00 AM»); noSalio: esa franja ya pasó y no ha salido (puede pedir ayuda «No llegó»).
  // clase (F-1): 'apertura' = un pedido para otro día; nunca se le llama encargo. largo: «sábado 2 de enero, 12:30 PM».
  encargo: { clase: ClaseEncargo; largo: string; entrega: boolean; franja: string | null; noSalio: boolean; fecha: string; para: string; responde: string | null; futuro: boolean; cancela: { puede: boolean; hasta: string; limite: string | null /* la misma hora, para la pantalla que sigue abierta cuando pasa */ }; sinCobro: boolean; personal: Personalizado[] } | null;
  noEntregado: NoEntrega | null; // P-2b · un encargo que salió y no se entregó (cxNeg trae el motivo escrito)
  masMin: number; // C-4a · los minutos que el negocio pidió de más (0 = ninguno); las horas de arriba ya los llevan
  cxNeg: string | null; // BX · el negocio lo rechazó o lo canceló ya aceptado: el motivo, en el idioma de la persona
  // Delivery: a dónde, cómo, cuánto el envío y la propina, cuándo llega y el enlace de la app externa.
  delivery: boolean; envio: string | null; propina: string | null;
  servicio: string | null; pequeno: string | null; // BO · cargo de servicio y pedido pequeño (congelados al pedir; solo con tarjeta)
  servicioL: string; pequenoL: string;            // BO · sus nombres en el idioma de la persona (el recibo por correo los usa tal cual)
  cupon: { code: string; monto: string } | null; // 9n-21 · cupón para seguidores aplicado
  entrega: { to: { label: string; street: string; apt: string | null; zip: string } | null; drop: DropPref | null; ext: string | null; seguimiento: string | null; llega: string | null } | null;
  // Tarjeta en la app: el estado del dinero (retenido, cobrado, liberado, devuelto) y con qué tarjeta.
  pago: { estado: string; monto: string; devuelto: string | null; queda: string | null /* lo cobrado menos lo ya devuelto: lo más que puede volver */; tarjeta: string | null } | null;
  repartidor: { nombre: string; llego: boolean } | null; // delivery con el equipo del negocio
  rep9n: { codigo: string | null; foto: string | null; mensajes: { t: string; at: string; de: string | null }[] } | null; // 9n · código del cliente, foto de la entrega, mensajes de quien lo llevó en ese momento
};

import { impuestoDeGrupo, leerDinero, LIM_NUM, PANTALLA_VIEJA, sinTasa } from "./dinero-comun";
import { usd as money } from "./dinero-comun";
import { motivoCxNegTexto } from "./pedido-cancelar-comun";
export async function pedidoDe(userId: string, numero: string, lang: Lang): Promise<PedidoVista | null> {
  if (!/^\d{1,12}$/.test(numero)) return null;
  const es = lang === "es";
  await vencer({ userId, numero });
  const r = await db().query<{
    id: string; number: string; business_id: string; name: string; address: string | null; alConfirmar: boolean; phone: string | null; lat: number | null; lng: number | null;
    status: string; stage: string | null; vencido: boolean; enviado: string | null; enviadoDia: string | null; listo: string | null; programado: string | null; responde: string | null; tardio: boolean | null; plazo: PlazoPedido | null; customer_note: string | null;
    subtotal_cents: number; tax_cents: number; total_cents: number; pickup_note: Bi | null; cancelled_by: string | null;
    mode: string | null; delivery_cents: number; tip_cents: number; discount_cents: number; service_fee_cents: number; small_order_fee_cents: number; cupon: string | null; repartidor: string | null; llego: boolean; extra: number; pidio: number | null; zona: string; enc: { k: ClaseEncargo; f: string; p: string; r: string | null; c: string; e: boolean; t: boolean } | null; cxr: string | null; det: { to?: { label: string; street: string; apt: string | null; zip: string }; drop?: DropPref; ext?: string | null; tracking?: string | null; eta?: { d1: number; d2: number }; cxNeg?: { m: string; t: string | null } } | null;
  }>(
    `select o.id::text, o.number, o.business_id, b.name, c.name as zona, case when b.works_from_home and not ${VE_LA_CASA("o")} then null else b.address end as address, (b.works_from_home and b.address is not null and o.status not in ('confirmed', 'done')) as "alConfirmar", b.phone, st_y((case when ${VE_LA_CASA("o")} then b.geo else b.geo_publico end)::geometry) as lat, st_x((case when ${VE_LA_CASA("o")} then b.geo else b.geo_publico end)::geometry) as lng,
            o.status, o.stage, (o.status = 'pending' and o.respond_by <= now()) as vencido,
            to_char(o.sent_at at time zone c.timezone, 'HH24:MI') as enviado, to_char(o.sent_at at time zone c.timezone, 'YYYY-MM-DD') as "enviadoDia", to_char(${LISTO_AHORA_SQL} at time zone c.timezone, 'HH24:MI') as listo,
            o.extra_min as extra, entero_o_nulo(o.details->>'pidio_min')::int as pidio, to_char((o.scheduled_at + make_interval(mins => o.extra_min)) at time zone c.timezone, 'HH24:MI') as programado, to_char(o.respond_by at time zone c.timezone, 'HH24:MI') as responde, (o.status = 'pending' and o.respond_by > ${LISTO_AHORA_SQL}) as tardio,
            case when o.status = 'pending' and o.respond_by > now() then json_build_object('hasta', ${LIMITE_SQL("o.respond_by", "c.timezone")}, 'abierto', coalesce(o.answer_from <= now(), true), 'abre', case when o.answer_from > now() then ${LIMITE_SQL("o.answer_from", "c.timezone")} end) end as plazo,
            o.customer_note, o.subtotal_cents, o.tax_cents, ${totalPagaSql("o")} as total_cents, o.details->'pickupNote' as pickup_note, o.cancelled_by,
            o.mode, o.delivery_cents, o.tip_cents, o.discount_cents, ${cargosAppSql("o")} - least(o.small_order_fee_cents, ${cargosAppSql("o")}) as service_fee_cents, least(o.small_order_fee_cents, ${cargosAppSql("o")}) as small_order_fee_cents, (select p.coupon_code from business_posts p where p.id = o.coupon_post_id) as cupon, o.details as det,
            (select split_part(display_name, ' ', 1) from delivery_drivers where id = o.driver_id) as repartidor,
            ${llegoSql("o", "(select d.user_id from delivery_drivers d where d.id = o.driver_id)")} as llego, o.cancel_reason as cxr,
            (select jsonb_build_object('k', e.clase, 'f', e.fecha::text, 'p', to_char((o.scheduled_at + make_interval(mins => o.extra_min)) at time zone c.timezone, 'YYYY-MM-DD HH24:MI'), 'r', to_char(o.respond_by at time zone c.timezone, 'YYYY-MM-DD HH24:MI'),
                                       'c', to_char(e.cancel_until at time zone c.timezone, 'YYYY-MM-DD HH24:MI'),
                                       'e', e.modo = 'delivery', 't', e.modo = 'delivery' and o.status = 'confirmed' and coalesce(o.stage, '') not in ('on_the_way', 'delivered') and o.scheduled_at + interval '${FRANJA_MIN} minutes' <= now()) from operation_encargos e where e.operation_id = o.id) as enc
       from operations o join businesses b on b.id = o.business_id join cities c on c.id = o.city_id
      where o.number = $1 and o.user_id = $2 and o.kind = 'order'`, [numero, userId]);
  const o = r.rows[0];
  if (!o) return null;
  // Un pedido viejo o de la semilla puede no tener hora de listo o de respuesta (null en la base): la pantalla no se cae, muestra sin hora.
  const horaO = (x: string | null) => (x ? hora(hm2m(x)) : null);
  const ls = await db().query<{ q: number; name: Bi; options: { g: Bi; o: Bi }[]; instructions: string | null; total: number; img: string | null; tax: number }>(
    `select l.qty as q, l.name, l.options, l.instructions, l.line_total_cents as total, (select ${FOTO_ITEM("i")} from items i where i.id = l.item_id) as img, tasa_de_linea(l)::float as tax
       from operation_lines l where l.operation_id = $1 order by l.id`, [o.id]);
  const taxes = [...new Set(ls.rows.filter((l) => l.tax > 0).map((l) => l.tax))];
  // A qué hora pasó cada etapa (línea de tiempo del pedido).
  const ev = await db().query<{ kind: string; at: string }>(
    `select e.kind, to_char(e.at at time zone c.timezone, 'HH24:MI') as at from operation_events e join operations o on o.id = e.operation_id join cities c on c.id = o.city_id
      where e.operation_id = $1 order by e.at, e.id`, [o.id]);
  const tiempos: Record<string, string> = {};
  for (const e of ev.rows) tiempos[e.kind] = hora(hm2m(e.at));
  const pg = (await qAcceso<{ fallo: string | null; st: string; amount: number; refunded: number; brand: string | null; l4: string | null; cartera: Cartera | null }>({ usuario: userId }, 
    `select failure_code as fallo, status as st, amount_cents as amount, refunded_cents as refunded, card_brand as brand, card_last4 as l4, cartera from payments where operation_id = $1 and kind = 'full' and not (status = 'released' and exists (select 1 from operations z where z.id = $1 and z.pay_mode <> 'app'))`, [o.id])).rows[0];
  const MARCA: Record<string, string> = { visa: "Visa", mc: "Mastercard", mastercard: "Mastercard", amex: "Amex", disc: "Discover", discover: "Discover" };
  // 9n · El código del cliente (se lo dice al repartidor al recibir), la foto de la entrega y lo que le escribió su repartidor. Solo de SU pedido
  // (pedidoDe ya filtró por user_id). El código solo mientras el pedido está en curso.
  const k9 = o.mode === "delivery" ? (await db().query<{ codigo: string | null; foto: string | null }>(
    `select case when o.status = 'confirmed' then dc.cliente end as codigo, (select p.media_id::text from delivery_proofs p where p.operation_id = o.id and p.kind = 'foto') as foto
       from operations o left join delivery_codes dc on dc.operation_id = o.id where o.id = $1::bigint`, [o.id])).rows[0] : null;
  const msgs = o.mode === "delivery" ? await (await import("./repartidor-ofertas")).mensajesDelPedido(o.id, { usuario: userId }) : [];
  const cuandoT = (x: string) => momentoTexto(x)[es ? "es" : "en"];
  const can = o.enc ? await puedeCancelar(db(), o.id, userId) : null;
  return {
    encargo: o.enc ? { clase: o.enc.k, largo: `${diaLargo(o.enc.p.slice(0, 10))[es ? "es" : "en"]}, ${o.enc.e ? franjaTexto(o.enc.p.slice(11)) : horaPared(o.enc.p.slice(11))}`, entrega: o.enc.e, franja: o.enc.e ? franjaTexto(o.enc.p.slice(11)) : null, noSalio: o.enc.t, fecha: o.enc.f, para: o.enc.e ? `${diaTexto(o.enc.p.slice(0, 10))[es ? "es" : "en"]}, ${franjaTexto(o.enc.p.slice(11))}` : cuandoT(o.enc.p), responde: o.status === "pending" && o.enc.r ? cuandoT(o.enc.r) : null, futuro: o.status === "confirmed" && o.stage === "accepted",
      cancela: { puede: can?.puede ?? false, hasta: cuandoT(o.enc.c), limite: can?.hasta ?? null }, sinCobro: o.status === "cancelled" && o.cxr === "tarjeta",
      personal: await (await import("./encargos")).leerPersonalizado(o.id, { usuario: userId }) } : null,
    repartidor: o.repartidor ? { nombre: o.repartidor, llego: o.llego } : null,
    rep9n: o.mode === "delivery" ? { codigo: k9?.codigo ?? null, foto: k9?.foto ?? null, mensajes: msgs.map((m) => ({ t: es ? m.t.es : m.t.en, at: m.at, de: m.de })) } : null,
    pago: pg ? { estado: pagoDicho(o.status, pg.st, pg.fallo)!, monto: money(pg.amount), devuelto: pg.refunded ? money(pg.refunded) : null, queda: ["captured", "partially_refunded"].includes(pg.st) && pg.amount > pg.refunded ? money(pg.amount - pg.refunded) : null, tarjeta: [pg.cartera && CARTERAS[pg.cartera].n, pg.brand && pg.l4 && `${MARCA[pg.brand] ?? pg.brand} ·· ${pg.l4}`].filter(Boolean).join(", ") || null /* «Apple Pay, Visa ·· 4242» */ } : null,
    numero: o.number, negocio: { id: o.business_id, nombre: o.name, direccion: o.address, alConfirmar: o.alConfirmar, zona: o.zona, telefono: o.phone, lat: o.lat, lng: o.lng },
    status: o.status, stage: o.stage, sinRespuesta: o.vencido, enviado: horaO(o.enviado), enviadoDia: o.enviadoDia ? diaLargo(o.enviadoDia)[es ? "es" : "en"] : null, listo: horaO(o.listo), programado: horaO(o.programado),
    respondeHasta: horaO(o.responde), contestaTarde: !!o.tardio, plazo: o.plazo,
    lineas: ls.rows.map((l) => ({
      q: l.q, name: tx(l.name, es), img: l.img, price: money(l.total),
      sum: [(Array.isArray(l.options) ? l.options : []).map((x) => tx(x.o, es)).join(" · "), l.instructions ? `“${l.instructions}”` : ""].filter(Boolean).join(" · "),
    })),
    nota: o.customer_note, pickupNote: tx(o.pickup_note, es), sub: money(o.subtotal_cents), tax: money(o.tax_cents), total: money(o.total_cents),
    taxL: taxes.length === 1 ? (es ? `Impuestos (${taxes[0]}%)` : `Taxes (${taxes[0]}%)`) : es ? "Impuestos" : "Taxes", count: ls.rows.reduce((a, l) => a + l.q, 0),
    subC: o.subtotal_cents, taxC: o.tax_cents, tiempos, canceladoPor: o.cancelled_by,
    noEntregado: o.status === "cancelled" && o.enc && esNoEntrega(o.cxr) ? o.cxr : null,
    masMin: o.pidio ?? o.extra,
    cxNeg: (o.status === "declined" || (o.status === "cancelled" && o.cancelled_by === "business")) && o.det?.cxNeg ? tx(motivoCxNegTexto(o.det.cxNeg.m, o.det.cxNeg.t), es) : null,
    delivery: o.mode === "delivery", envio: o.mode === "delivery" ? money(o.delivery_cents) : null, propina: o.tip_cents ? money(o.tip_cents) : null,
    servicio: o.service_fee_cents ? money(o.service_fee_cents) : null, pequeno: o.small_order_fee_cents ? money(o.small_order_fee_cents) : null,
    servicioL: es ? "Cargo de servicio (To'Latino)" : "Service fee (To'Latino)", pequenoL: es ? "Pedido pequeño (To'Latino)" : "Small order fee (To'Latino)",
    cupon: o.discount_cents > 0 ? { code: o.cupon ?? "", monto: money(o.discount_cents) } : null,
    entrega: o.mode === "delivery" ? { to: o.det?.to?.street ? o.det.to : null, drop: o.det?.drop ?? null, ext: o.det?.ext === "doordash" ? "DoorDash" : o.det?.ext === "uber_eats" ? "Uber Eats" : o.det?.ext ? (es ? "una app externa" : "an external app") : null,
      seguimiento: o.det?.tracking ?? null, llega: o.det?.eta ? `${hora(o.det.eta.d1)}–${hora(o.det.eta.d2)}` : null } : null,
  };
}

/* Techo Free del panel: cuántos pedidos o citas en línea van este mes (mes de la ciudad) y el techo vigente. */
export async function topeFreeDe(negocio: string) {
  const r = await db().query<{ mes: string; cat: string }>(`select to_char(now() at time zone c.timezone, 'YYYY-MM') as mes, b.category_id as cat from businesses b join cities c on c.id = b.city_id where b.id = $1`, [negocio]);
  return topeFree(db(), negocio, r.rows[0]?.mes ?? "", r.rows[0]?.cat === "NEG-MERC" ? "market_order" : "order");
}

/* Pedidos (y citas) en línea de un negocio este mes, todos los planes. Las mesas no cuentan: Reservaciones es de Pro. */
export async function usadosMes(negocio: string) {
  const r = await db().query<{ n: number }>(
    `select count(*)::int as n from operations o join cities c on c.id = o.city_id
      where o.business_id = $1 and o.kind <> 'table' and o.sent_at >= date_trunc('month', now() at time zone c.timezone) at time zone c.timezone`, [negocio]);
  return r.rows[0]?.n ?? 0;
}
