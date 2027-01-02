import { QUEDA } from "./cobros";
import "server-only";
import { FOGON_SIN_MARCAR_SQL } from "./pedido-tarde-comun";
import { ABIERTO, alDia, llaveOperacion, OPERACION_DELICADA, puedeAbrirCaso, rotuloReservado } from "./delicado-equipo";
import { CITA_APROBADO, CITA_DESDE, CITA_HASTA } from "./cita-precio";
import { TOTAL_VIGENTE_SQL } from "./total-sql";
import { RECIBOS_SQL, type FilaRecibo, type ReciboCita } from "./cita-recibo";
import { ES_UNA_SQL } from "./pro-camino";
import { NO_ENTREGA_SQL, type NoEntrega } from "./encargo-no-entregado-comun";
import { ESPERA_EST_SQL } from "./estimado-silencio";
import { FALTO_CON, SIFUI_HASTA, type Falto } from "./ayuda-etapa";
import { LIMITE_SQL } from "./plazo-negocio";
import type { Staff } from "./admin";
import { db } from "./db";
import { qAcceso } from "./acceso-db";
import { opcionesDeLinea, type OpcionLinea } from "./merc-opciones";
import { cantidadMedidaDe, precioCitaL, type CantMedida } from "./oficios-texto";
import { nombreOTel, telCompleto } from "./nombre-equipo";
import type { CierreTx } from "./admin-pedidos-cierre";
import { COBROS_TX, QUEDA_COBRO } from "./devolver-equipo";
import { cargosAppSql, cargosQuitadosSql, totalPagaSql } from "./reparto-comun";
const TZ_OP = "(select ci.timezone from cities ci where ci.id = o.city_id)";

/* 24 dic · Lo que se puede devolver de cada operación de la página: lo cobrado, lo devuelto (con lo que va en camino), lo que devolvió el banco y lo
   que queda (QUEDA_COBRO, la cuenta de la base con que devolverOperacion pone el tope). frena: una disputa abierta en cualquiera de sus cobros, la misma pregunta que hace devolverTx. */
export type DevolverTx = { cobrado: number; devuelto: number; camino: number; banco: number; queda: number; comision: number; tarjeta: string | null; frena: boolean };
export async function porDevolverTx(s: Pick<Staff, "id">, nums: string[]): Promise<Map<string, DevolverTx>> {
  if (!nums.length) return new Map();
  const r = await qAcceso<DevolverTx & { num: string }>({ equipo: s.id },
    `select o.number as num, coalesce(sum(p.amount_cents), 0)::int as cobrado, coalesce(sum(cobro_devuelto(p.id)), 0)::int as devuelto, coalesce(sum(cobro_al_banco(p.id)), 0)::int as banco, coalesce(sum(kq.com), 0)::int as comision, -- HGR-63 y HGR-65 · la que queda: la misma cuenta que el panel (cobros.ts)
            (array_agg(upper(p.card_brand) || ' ·· ' || p.card_last4 order by p.id) filter (where p.card_last4 is not null))[1] as tarjeta,
            coalesce(sum((select sum(r.amount_cents) from refunds r where r.payment_id = p.id and r.status = 'pending' and r.manual_at is null)), 0)::int as camino, coalesce(sum(${QUEDA_COBRO}), 0)::int as queda,
            exists (select 1 from payments p2 where p2.operation_id = o.id and cobro_en_disputa(p2.id)) as frena
       from operations o left join payments p on p.operation_id = o.id and ($2::jsonb -> o.kind) ? p.kind and p.status in ('captured', 'partially_refunded', 'refunded') left join ${QUEDA("p")} kq on p.id is not null
      where o.number = any($1::text[]) group by o.id`, [nums, JSON.stringify(COBROS_TX)]);
  return new Map(r.rows.map(({ num, ...x }) => [num, x]));
}

/* ADM-TX · Transacciones (Super Admin.dc.html secTx / txRow): pedidos, reservaciones y citas (3e: el depósito con
   tarjeta y la comisión de citas sobre el depósito) de los últimos 90 días de tus ciudades. Hoy todo se paga en el local o al recibir: no hay retenido, cobro con tarjeta, devoluciones ni comisión
   (llegan con Stripe, bloque 2d). Estados: pendiente · en curso · terminado · cancelado · no se dio (no lo aceptaron / sin respuesta). */
export type TabTx = "all" | "auto" | "ped" | "merc" | "rsv" | "cita" | "sal" | "pro" | "plan" | "renta" | "apt" | "fiesta" | "viaje" | "noche" | "insc" | "vis" | "bol" | "evp" | "alc" | "enc" | "dia" | "may";
export type EstTx = "pend" | "curso" | "done" | "cx" | "no";
/* E-2 · Auto: las citas de los negocios de Auto, filtrables por subcategoría (la de su servicio: details.svcId → item_subcategoria, 0512; «sin» = sin
   subcategoría). El filtro va dentro del corte de 90 días y ciudades, sin unir operation_lines. */
export type FiltrosTx = { tab: TabTx; q: string; st: EstTx[]; pag: number; sub: string | null };
const SUB_TX = `coalesce(case when o.details->>'svcId' ~ '^\\d{1,18}$' then item_subcategoria((o.details->>'svcId')::bigint) end, 'sin')`;
export const POR_PAGINA_TX = 20;
const ESTS = new Set<EstTx>(["pend", "curso", "done", "cx", "no"]);
export function leerFiltrosTx(sp: Record<string, string | undefined>): FiltrosTx {
  const tab = (["all", "auto", "ped", "merc", "rsv", "cita", "sal", "pro", "plan", "renta", "apt", "fiesta", "viaje", "noche", "insc", "vis", "bol", "evp", "alc", "enc", "dia", "may"].includes(sp.tab ?? "") ? sp.tab : "all") as TabTx;
  const st = String(sp.st ?? "").split(",").filter((x): x is EstTx => ESTS.has(x as EstTx));
  const sub = tab === "auto" && (/^NEG-AUTO-\d{2,3}$/.test(String(sp.sub ?? "")) || sp.sub === "sin") ? sp.sub! : null;
  return { tab, q: String(sp.q ?? "").trim().slice(0, 60), st, pag: Math.max(1, Math.min(500, Number(sp.pag) || 1)), sub };
}
export const EST_TX = `case when o.status in ('pending', 'change_proposed') then 'pend'
  when o.status = 'confirmed' and (o.kind <> 'order' or coalesce(o.stage, '') not in ('delivered', 'picked_up')) then 'curso'
  when o.status = 'done' or o.stage in ('delivered', 'picked_up') then 'done' when o.status = 'cancelled' then 'cx' else 'no' end`;
export type FilaTx = { /* A-1 · el equipo puede cancelarlo: aceptado y sin salir */ cxPuede: boolean; /* Fogón · su día ya pasó y nadie lo marcó: el equipo lo cierra sin devolver (lib/fogon-cerrar.ts) */ sinMarcar: boolean; /* 0536 · el negocio marcó el servicio «Gratis» */ gratis: boolean; /* S-107 · una cita con el precio abierto: desde cuánto y hasta cuánto */ desde: boolean; hasta: number | null; /* S-89 · se preparó y nadie lo recogió: el cobro se queda */ sinRecoger: boolean; sinRecogerVuelve: boolean; rechazo: { m: string; t: string | null } | null /* C-4a · por qué el negocio no lo aceptó (Comida y Mercados) */; noEnt: NoEntrega | null /* P-2b · un encargo que salió y no se entregó */; num: string; k: "order" | "table" | "appointment" | "plan" | "rental" | "hold" | "market_order" | "party" | "trip" | "night" | "enrollment" | "visit" | "tickets" | "private_event" | "dine_in"; svc: string | null; dep: number; biz: string; bname: string; uid: string; suya?: boolean; suyoNeg?: boolean; quien: string; at: string; tz: string; total: number; p: number | null; mode: string | null; st: EstTx; detalle: string | null;
  pago: string | null; devuelto: number; devTot: number; comision: number; tarjeta: string | null; pid: string | null; disputa: string | null;
  servicio: number; // BO · cargo de servicio + pedido pequeño del cliente (congelado al pedir; de To'Latino; no es comisión del negocio)
  alc: boolean; alcId: string | null; // 9al-7 · lleva alcohol y el resultado de la última revisión de identificación (nunca la foto ni la fecha de nacimiento)
  cup: { code: string | null; c: number } | null; // 9n-21 · cupón para seguidores
  rep: string | null; // 9n · el repartidor que lleva (o llevó) el envío del mercado
  anotado: { n: number; como: import("./pago-local").ComoPago } | null; // 24 dic · lo que el negocio anotó que ya le pagaron en persona antes de cerrar
  enPersona: { falta: number; como: import("./pago-local").ComoPago | null } | null; // 22 dic (D5) · una cita cerrada con algo que se paga en persona, y cómo dijo el negocio que le pagaron
  // 4d: estimado de Auto y Hogar (versiones, aprobado, cobrado en la app y retenciones que no se pudieron renovar).
  volvio: number; // de la sobra, lo que ya salió
  sobra: number; // 23 dic (DS) · Auto y Hogar: lo que sobró del depósito al cerrar
  espEst: import("./silencio-texto").EsperaEstimado | null; espFalto: (Falto & { entro: boolean }) | null; estV: number; estAp: number; estCob: number; estFallo: number;
  dev?: DevolverTx | null; // 24 dic · lo que «Devolver» puede devolver de toda la operación (null en lo que no se devuelve desde aquí)
  recibo?: ReciboCita | null; // 23 dic (H-1b) · cita cerrada de Auto o de Hogar: lo que pagó en total, la misma cuenta que ve el cliente
  cant: CantMedida | null; // Cierre de Auto (CT) · la cantidad de una cita por unidad (null fuera de las citas)
  // 4f: planes, rentas y apartados (lo cobrado con tarjeta en la app y lo retenido, de todos sus cobros).
  desh: boolean; // S-70 · renta entregada antes de su día y todavía sin llegar: el equipo la puede deshacer
  cob: number; reten: number;
  // 4m: Doctores (solo si el seguro se aceptó; nunca el servicio, el motivo ni la nota) y Profesionales (el total por escrito y el paso).
  rub: string | null; proUna: boolean; proTot: number | null; proPaso: string | null;
  // 4p: pedido del mercado (estimado, retenido; lo cobrado y liberado salen de pago/devuelto/cob).
  mEst: number | null; mRet: number | null;
  // MER-0a · El dinero del pedido del mercado, de todas sus retenciones: ret = cob + lib + sigue; dev, aparte (lo cobrado no baja). null si no pasó por la app o es al por mayor.
  mDin: { ret: number; sigue: number; sol: number; cob: number; lib: number; dev: number } | null;
  // 4q–4r: apartado de Tiendas: tallas, envío y plan (pagado / total / estado).
  tallas: string | null; lay: { st: string; total: number; pagado: number; tienda: number /* lo pagado en la tienda */ } | null;
  // P-1 · Apartado: pagado en línea para recoger (o que lo era y pasó a la caja) y su impuesto. Nunca el código.
  apt: { linea: boolean; caja: boolean; imp: number; plan: boolean } | null;
  // 4v: fiesta (día, invitados, versión del acuerdo, quién canceló y si el depósito se quedó).
  fi: { dia: string; g: number | null; v: number | null; perdio: boolean; vis: boolean; cx: boolean; conf: boolean; fin: boolean; caso: boolean } | null;
  // 4y: viaje (forma, día y hora, asientos o cajas, la mitad cobrada, si canceló la salida el negocio y la versión del precio cerrado).
  vi: { k: string; dia: string; n: number; mitad: number; salida: boolean; cx: string | null; ya: boolean /* TR-1 · por qué se canceló; y si ya empezó (se puede cerrar) */; precioV: number | null; rastreo: string | null } | null;
  // 4ne: noche (lista o mesa, la noche, personas, cuántos entraron, cómo cerró y si el depósito se quedó). Nunca el código de la puerta.
  no: { k: string; noche: string; pax: number; inN: number | null; cierre: string | null; perdio: boolean } | null;
  // 4eg: inscripción (rubro, forma, grupo, inicio, plan por escrito, certificado, cómo cerró y si la matrícula se quedó). Nunca datos de un niño.
  ins: { rub: string; k: string; grupo: string | null; inicio: string | null; plan: number; cert: boolean; cierre: string | null; perdio: boolean; para: string } | null;
  // 4ie: visita o prueba de manejo (rubro, qué, la propiedad o el carro, el día, la COPIA del total al enviar, cómo cerró y la línea de tiempo).
  // Nunca la nota, la dirección de la casa del cliente ni datos de su licencia. Nada se cobra en la app.
  vis: { rub: string; que: string; item: string | null; dia: string; min: number; mudar: number | null; otd: number | null; precio: number | null; cierre: string | null; casa: boolean; linea: string | null } | null;
  // 6i: evento privado (día, personas, versión aceptada, cuántas propuestas, cómo cerró, si el depósito se quedó y si hay un cambio abierto). Nunca la nota.
  ep: { dia: string; pax: number; v: number | null; n: number; cierre: string | null; perdio: boolean; det: string | null } | null;
  // 9t: reservación que no se pudo con «Avísame si se libera»: la última entrada de su lista de espera (waiting · offered · taken · left · expired).
  esp: string | null;
  // 27 nov (LAUNCH 9q) · Renta: la última verificación del banco del depósito al recogerla (pendiente · vencida · verificada · fallo), si la hubo.
  // 28 nov (LAUNCH 9q) · La del COBRO de la renta lleva «cobro:» delante (cobro:pendiente · cobro:verificada · …).
  // 29 nov (LAUNCH 9q «3-D Secure en los demás cobros fuera de sesión») · La de «un día más» lleva «dia:», la de los días tarde «tarde:» (leído de su
  // intención) y la del cobro del mes de un plan del Hogar, «plan:».
  // 29 nov (LAUNCH 9q, 0249) · El plan que espera la cuenta de cobro del negocio: «plan:sin_cuenta» (manda sobre la última verificación).
  banco: string | null;
  mayoreo?: boolean; // P-3 · un pedido al por mayor
  otroDia: boolean; // F-1 · esa fecha es la de un pedido para otro día (no se le llama encargo)
  enc: string | null; // P-2 · la fecha de un encargo (AAAA-MM-DD); null = un pedido de siempre
  encH: string | null; // P-2b · la hora en que empieza su franja (HH:MM), solo con entrega
  subEs: string | null; subEn: string | null; // E-2 · la subcategoría de una cita de Auto (la de su servicio)
  noLlego: boolean; // 23 dic · el negocio no llegó (lo marcó el cliente)
  para: string | null; // 23 dic · el día y la hora de una cita, en la hora de su ciudad (AAAA-MM-DDTHH:MM)
  cierre: CierreTx | null; // 23 dic · «Ver cierre» de una cita o visita cancelada (lo mismo que CierrePedido enseña de un pedido)
};
/* 23 dic (admin-avisos-5) · Por qué se canceló una cita o una visita. En Salud y Profesionales el motivo escrito del negocio no sale (su línea de
   tiempo tampoco lo guarda). */
const MOTIVO_CITA: Record<string, [string, string]> = {
  no_llego: ["El negocio no llegó (lo marcó el cliente)", "The business did not come (marked by the customer)"], lic_vencida: ["El cliente canceló: venció la licencia del negocio", "The customer cancelled: the business license expired"], no_atendio: ["No atendieron a la persona", "The customer was not seen"], nadie_vino: ["No llegó nadie a la visita", "Nobody came to the visit"], silencio: ["El negocio no contestó si se hizo", "The business did not say whether it happened"],
  retirado: ["El negocio retiró lo ofrecido", "The business withdrew the listing"], a_tiempo: ["El cliente canceló a tiempo", "The customer cancelled in time"],
  tarde: ["El cliente canceló tarde", "The customer cancelled late"], cliente: ["El cliente la canceló", "The customer cancelled it"], solicitud: ["El cliente retiró la solicitud", "The customer withdrew the request"],
  alt_no: ["El cliente no aceptó la otra hora", "The customer declined the new time"], alt_vencida: ["Venció la otra hora", "The new time expired"], seg_vencida: ["Venció sin respuesta sobre el seguro", "Expired with no answer about insurance"],
};
export function motivoCierreCita(razon: string | null, motivoNeg: string | null, rubro: string | null): { es: string; en: string } {
  if (razon === "negocio" && (rubro === "salud" || rubro === "pro")) return { es: "Motivo reservado (Salud y Profesionales)", en: "Reason kept private (Health and Professionals)" };
  if (razon === "negocio" && motivoNeg) return { es: motivoNeg, en: motivoNeg };
  const [es, en] = MOTIVO_CITA[razon ?? ""] ?? ["Sin motivo anotado", "No reason recorded"];
  return { es, en };
}
const DICE_RUBRO = (f: FiltrosTx) => f.tab === "sal" || f.tab === "pro" || f.tab === "auto";
/* Seguridad · S-99 · Cómo sale una fila reservada (lib/delicado-equipo.ts), decidido aquí y nunca en la pantalla:
   · «persona»: la persona; el negocio dice «Reservado».
   · «negocio»: si la pestaña o lo buscado ya dice el negocio o su rubro, la persona no sale.
   · en las dos: el estado, el día, la referencia del cobro y su dinero igual que siempre (lista y archivo cuadran con los totales); nunca el número ni de qué fue.
   · con el caso abierto por quien mira: la fila de siempre.
   VACIA obliga a que todo campo nuevo de la fila diga aquí qué vale cuando está tapada: lo que no se nombra no compila. */
/* bruto: el monto de una fila reservada, el de siempre; en Doctores, lo cobrado en la app (el importe de la cita no sale: saludSinDatosAlEquipo). */
type Vista = { bruto?: number; reservado?: "persona" | "negocio"; llave?: string; ref?: string | null };
type FilaPintada = Omit<FilaTx, "cierre"> & { cierre: CierreTx | null; suya: boolean; suyoNeg: boolean };
const VACIA: Omit<FilaPintada, "num" | "k" | "uid" | "quien" | "at" | "tz" | "st" | "bname" | "biz"> = {
  desde: false, hasta: null, espEst: null, espFalto: null, total: 0, p: null, mode: null, alc: false, alcId: null, detalle: null, noEnt: null, pago: null, devuelto: 0, devTot: 0, comision: 0, servicio: 0, tarjeta: null, pid: null, disputa: null, rep: null,
  otroDia: false, enc: null, mayoreo: false, encH: null, esp: null, banco: null, subEs: null, subEn: null, cup: null, svc: null, dep: 0, gratis: false, rub: null, proTot: null, proPaso: null, mEst: null, mRet: null,
  tallas: null, fi: null, vi: null, no: null, ins: null, vis: null, ep: null, apt: null, lay: null, enPersona: null, cxPuede: false, sinMarcar: false, noLlego: false, para: null, cierre: null, sobra: 0, volvio: 0,
  estV: 0, estAp: 0, estCob: 0, estFallo: 0, cant: null, cob: 0, reten: 0, recibo: null, suya: false, suyoNeg: false, sinRecoger: false, sinRecogerVuelve: false, rechazo: null, dev: null, anotado: null, desh: false, proUna: false, mDin: null,
};
function filaReservada(x: FilaPintada, porNegocio: boolean, rot: string, id: string | null, bruto: number): FilaPintada & Vista {
  const comun = { ...VACIA, llave: id ? llaveOperacion(id) : undefined, ref: x.pid, num: "", k: "" as string as FilaPintada["k"], at: alDia(x.at), tz: x.tz, st: x.st, total: bruto, pago: x.pago, devuelto: x.devuelto, devTot: x.devTot, comision: x.comision, servicio: x.servicio, cob: x.cob, reten: x.reten };
  return porNegocio ? { ...comun, reservado: "negocio", uid: "", quien: "", bname: x.bname, biz: x.biz } : { ...comun, reservado: "persona", uid: x.uid, quien: x.quien, bname: rot, biz: "" };
}
/* ¿Lo buscado encuentra al negocio? Entonces la fila es de ese negocio (la misma comparación que la consulta: sin mayúsculas, el texto entero). */
const porNegocioTx = (f: FiltrosTx, x: { bname: string; biz: string }) => DICE_RUBRO(f) || (!!f.q && [x.bname, x.biz].some((t) => t.toLowerCase().includes(f.q.toLowerCase())));
function donde(s: Staff, f: FiltrosTx) {
  const w = ["o.kind in ('order', 'table', 'appointment', 'plan', 'rental', 'hold', 'market_order', 'party', 'trip', 'night', 'enrollment', 'visit', 'tickets', 'private_event', 'dine_in')", "o.sent_at > now() - interval '90 days'", "(cardinality($1::text[]) = 0 or o.city_id = any($1::text[]))",
    // 6d · Una cortesía (orden de boletos sin cobro) no es dinero: no sale en Transacciones (sí en la ficha del evento y en Buscar boleto).
    "not (o.kind = 'tickets' and o.pay_mode = 'none')"], v: unknown[] = [s.cities];
  if (f.tab === "sal" || f.tab === "pro") w.push(`o.kind = 'appointment' and o.details->>'rubro' = '${f.tab === "sal" ? "salud" : "pro"}'`);
  else if (f.tab === "auto") {
    w.push("o.kind = 'appointment' and b.category_id = 'NEG-AUTO'");
    if (f.sub) { v.push(f.sub); w.push(`${SUB_TX} = $${v.length}`); }
  } else if (f.tab === "alc") w.push("o.alcohol"); // 9al-7 · Pedidos con alcohol (cualquier tipo), con la revisión de identificación
  else if (f.tab === "enc") w.push("exists (select 1 from operation_encargos e where e.operation_id = o.id and not e.mayoreo and e.clase = 'encargo')"); // P-2 · Encargos con fecha
  else if (f.tab === "dia") w.push("exists (select 1 from operation_encargos e where e.operation_id = o.id and e.clase = 'apertura')"); // F-1 · Pedidos para otro día
  else if (f.tab === "may") w.push("o.mayoreo"); // P-3 · Pedidos al por mayor
  else if (f.tab !== "all") w.push(`o.kind = '${({ ped: "order", merc: "market_order", cita: "appointment", rsv: "table", plan: "plan", renta: "rental", apt: "hold", fiesta: "party", viaje: "trip", noche: "night", insc: "enrollment", vis: "visit", bol: "tickets", evp: "private_event" } as const)[f.tab]}'`);
  if (f.st.length) { v.push(f.st); w.push(`(${EST_TX}) = any($${v.length}::text[])`); }
  // Seguridad · S-99 · En una pestaña que ya dice el rubro, lo reservado se encuentra por el negocio, nunca por la persona. Y en ninguna se encuentra por su número sin su caso abierto.
  const PERSONA = DICE_RUBRO(f) ? `not ${OPERACION_DELICADA("o")} and ` : "";
  if (f.q) { v.push(`%${f.q.replace(/[%_\\]/g, (m) => `\\${m}`)}%`); w.push(`(b.name ilike $${v.length} or o.business_id ilike $${v.length} or (o.number ilike $${v.length} and (not ${OPERACION_DELICADA("o")} or ${ABIERTO("operation", `$${v.length + 2}`, "o.id::text")})) or ${PERSONA}(u.phone = $${v.length + 1} or coalesce(u.first_name, '') || ' ' || coalesce(u.last_name, '') ilike $${v.length}))`); v.push(telCompleto(f.q), s.id); }
  return { w: w.join(" and "), v };
}
/* 25 nov (regla 13) · «Se quedó con el negocio» solo si perdio Y queda algo cobrado (captured o partially_refunded, menos lo devuelto): un perdio crudo
   decía «se quedó» aunque la captura no hubiera salido o el cobro ya estuviera devuelto o soltado (lo mismo que mira admin-analitica › quedo). */
const QUEDO = `(coalesce((o.details->>'perdio')::boolean, false) and coalesce(py.status in ('captured', 'partially_refunded') and py.amount_cents > coalesce(py.refunded_cents, 0), false))`;
const DESDE = `from operations o join businesses b on b.id = o.business_id and o.kind in ('order', 'table', 'appointment', 'plan', 'rental', 'hold', 'market_order', 'party', 'trip', 'night', 'enrollment', 'visit', 'tickets', 'private_event', 'dine_in') join users u on u.id = o.user_id`;
export async function listaTx(s: Staff, f: FiltrosTx) {
  const { w, v } = donde(s, f), YO = "$" + (v.length + 1);
  const [L, n, k] = await Promise.all([
    qAcceso<Omit<FilaTx, "cierre"> & { opId: string; tapada: boolean; dia: string; bruto: number; quitados?: number; aprobado?: number | null; cierre: { por: string; razon: string | null; motivo: string | null; quien: string | null; cuando: string; cobros: CierreTx["cobros"] } | null }>({ equipo: s.id },
      // nosemgrep: tolatino-sql-con-texto-interpolado — donde() solo pone condiciones fijas con $n (la pestaña por mapa fijo); la página es un número
      `select o.id::text as "opId", case when o.details->>'rubro' = 'salud' or b.category_id = 'NEG-SALUD' then (select coalesce(sum(pb.amount_cents), 0)::int from payments pb where pb.operation_id = o.id and pb.status in ('held', 'captured', 'partially_refunded', 'refunded')) when o.kind = 'appointment' and o.status = 'confirmed' and coalesce(o.details->>'rubro', '') in ('auto', 'hogar') and not ${CITA_DESDE("o")} then (select t.total from cita_total_final(o.id) t) when o.mayoreo then mayoreo_debe(o.id) else o.total_cents end as bruto, ${OPERACION_DELICADA("o")} and not ${ABIERTO("operation", YO, "o.id::text")} as "tapada", o.number as num, o.kind as k, o.business_id as biz, b.name as bname, u.id::text as uid, ${nombreOTel("u")} as quien,
              to_char(o.sent_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as at, to_char(o.sent_at at time zone zona_ciudad(o.city_id), 'YYYY-MM-DD') as dia, zona_ciudad(o.city_id) as tz, case when o.details->>'rubro' = 'salud' or b.category_id = 'NEG-SALUD' then 0 when o.kind = 'appointment' and o.status = 'confirmed' and coalesce(o.details->>'rubro', '') in ('auto', 'hogar') and not ${CITA_DESDE("o")} then (select t.total from cita_total_final(o.id) t) else case when o.mayoreo then mayoreo_debe(o.id) else o.total_cents end end as total, ${cargosQuitadosSql("o")} as quitados, o.party_size as p, o.mode, o.alcohol as alc, case when o.alcohol then (select c.result from alcohol_id_checks c where c.operation_id = o.id order by c.id desc limit 1) end as "alcId", ${EST_TX} as st, o.cancelled_by as detalle, case when o.status = 'cancelled' and o.cancel_reason in ${NO_ENTREGA_SQL} then o.cancel_reason end as "noEnt", (o.status = 'cancelled' and o.cancel_reason = 'no_recogido') as "sinRecoger", o.mayoreo as "sinRecogerVuelve", case when o.status = 'declined' and o.kind in ('order', 'market_order') then o.details->'cxNeg' end as rechazo,
              py.status as pago, coalesce(py.refunded_cents, 0) as devuelto, (select coalesce(sum(p4.refunded_cents), 0)::int from payments p4 where p4.operation_id = o.id) as "devTot", coalesce(kq.com, 0)::int as comision, case when o.mayoreo then (select x.cargos from mayoreo_cuenta(o.id) x) else coalesce((select sum(p4.service_cents)::int from payments p4 where o.kind = 'market_order' and p4.operation_id = o.id and p4.kind in ('full', 'extra') and p4.status in ('captured', 'partially_refunded', 'refunded')), ${cargosAppSql("o")}) end as servicio, case when py.card_last4 is null then null else upper(py.card_brand) || ' ·· ' || py.card_last4 end as tarjeta,
              py.id::text as pid, (select d.status from disputes d where d.payment_id = py.id order by d.id desc limit 1) as disputa,
              case when o.kind = 'market_order' then (select dd.display_name from delivery_drivers dd where dd.id = o.driver_id) end as rep,
              (select e.fecha::text from operation_encargos e where e.operation_id = o.id) as enc, exists (select 1 from operation_encargos e where e.operation_id = o.id and e.clase in ('apertura', 'fogon', 'semana', 'parada')) as "otroDia", o.mayoreo,
              (select to_char(o.scheduled_at at time zone ci.timezone, 'HH24:MI') from operation_encargos e join cities ci on ci.id = o.city_id where e.operation_id = o.id and e.modo = 'delivery') as "encH",
              case when o.kind = 'table' then (select w.status from reservation_waitlist w where w.operation_id = o.id order by w.id desc limit 1) end as esp,
              case when o.kind = 'rental' then (select case when pa.base_idem like '%-cobro' then coalesce((select q.detail->>'que' from offsession_charges q where q.idem_key = left(pa.base_idem, -6) and q.detail->>'que' in ('dia', 'tarde')), 'cobro') || ':' else '' end
                  || case when pa.status = 'pendiente' and pa.expires_at <= now() then 'vencida' else pa.status end from payment_actions pa
                where pa.operation_id = o.id and pa.kind = 'renta' order by pa.created_at desc limit 1)
                   when o.kind = 'plan' then coalesce((select 'plan:sin_cuenta' from plan_subscriptions ps where ps.operation_id = o.id and ps.status = 'paused' and ps.account_wait_at is not null),
                (select 'plan:' || case when pa.status = 'pendiente' and pa.expires_at <= now() then 'vencida' else pa.status end from payment_actions pa
                where pa.operation_id = o.id and pa.kind = 'plan' order by pa.created_at desc limit 1)) end as banco,
              case when o.kind = 'appointment' and b.category_id = 'NEG-AUTO' then (select x.name->>'es' from subcategories x where x.id = ${SUB_TX}) end as "subEs",
              case when o.kind = 'appointment' and b.category_id = 'NEG-AUTO' then (select x.name->>'en' from subcategories x where x.id = ${SUB_TX}) end as "subEn",
              case when o.discount_cents > 0 then jsonb_build_object('code', coalesce((select bp.coupon_code from business_posts bp where bp.id = o.coupon_post_id), (select d.code from ticket_holds h join discount_codes d on d.id = h.code_id where o.kind = 'tickets' and h.operation_id = o.id order by h.id limit 1)), 'c', o.discount_cents) end as cup,
              case when o.details->>'rubro' = 'salud' or ${OPERACION_DELICADA("o")} then null else o.details->'svc'->>'es' end as svc, coalesce(o.deposit_cents, 0) as dep,
              ${CITA_APROBADO("o")} as aprobado, ${CITA_DESDE("o")} as desde, ${CITA_HASTA("o")} as hasta, coalesce(o.details->>'gratis' = 'true', false) as gratis, o.details->>'rubro' as rub,
              case when o.details->>'rubro' = 'pro' then ${TOTAL_VIGENTE_SQL} end as "proTot",
              case when o.details->>'rubro' = 'pro' then o.status_detail end as "proPaso", ${ES_UNA_SQL("o")} as "proUna",
              case when o.mayoreo then mayoreo_debe(o.id) when o.kind = 'market_order' then coalesce((o.details->>'est_cents')::int, o.total_cents) end as "mEst", case when o.kind = 'market_order' then py.held_cents end as "mRet",
              case when o.kind = 'market_order' and not o.mayoreo then (select jsonb_build_object('ret', coalesce(sum(m.h), 0)::int, 'sigue', coalesce(sum(m.h) filter (where m.status = 'held'), 0)::int, 'sol', coalesce(sum(m.h) filter (where m.sol), 0)::int,
                  'cob', coalesce(sum(m.a) filter (where m.co), 0)::int, 'lib', coalesce(sum(case when m.sol then 0 when m.status = 'released' then m.h when m.co then m.h - m.a else 0 end), 0)::int, 'dev', coalesce(sum(m.refunded_cents), 0)::int)
                from (select pm.status, pm.status = 'released' and pm.failure_code is not distinct from 'soltar' as sol, pm.refunded_cents, pm.amount_cents as a, greatest(coalesce(pm.held_cents, pm.amount_cents), case when pm.status in ('captured', 'partially_refunded', 'refunded') then pm.amount_cents else 0 end) as h,
                  pm.status in ('captured', 'partially_refunded', 'refunded') as co from payments pm where pm.operation_id = o.id and pm.kind in ('full', 'extra') and pm.status in ('held', 'released', 'captured', 'partially_refunded', 'refunded')) m having count(*) > 0) end as "mDin",
              case when o.kind = 'hold' then (select string_agg(distinct l.variant_label, ', ') from operation_lines l where l.operation_id = o.id and l.variant_label is not null) end as tallas,
              case when o.kind = 'party' then jsonb_build_object('dia', to_char(o.scheduled_at at time zone zona_ciudad(o.city_id), 'YYYY-MM-DD'), 'g', (o.details->>'g')::int, 'v', (select max(t.version) from written_totals t where t.operation_id = o.id and t.status = 'accepted'),
                'perdio', ${QUEDO}, 'vis', coalesce((o.details->>'visit')::boolean, false),
                'cx', o.status in ('pending', 'change_proposed', 'confirmed'), 'conf', o.status = 'confirmed', 'fin', o.status = 'confirmed' and o.scheduled_at + make_interval(mins => o.duration_min) <= now(), 'caso', exists (select 1 from help_requests h where h.operation_id = o.id and h.status <> 'resolved')) end as fi,
              case when o.kind = 'trip' then jsonb_build_object('k', o.details->>'k', 'dia', to_char(o.scheduled_at at time zone zona_ciudad(o.city_id), 'YYYY-MM-DD HH24:MI'),
                'n', case when o.details->>'k' = 'caja' then coalesce((o.details->>'boxes')::int, 1) else coalesce((o.details->>'adults')::int, 1) + coalesce((o.details->>'kids')::int, 0) end,
                'mitad', coalesce((o.details->>'cobroMitad')::int, 0), 'salida', coalesce(o.cancel_reason = 'salida', false), 'cx', o.cancel_reason, 'ya', o.scheduled_at <= now(),
                'precioV', (select max(t.version) from written_totals t where t.operation_id = o.id and t.status = 'accepted'), 'rastreo', o.details->'tracking'->>'code') end as vi,
              case when o.kind = 'night' then jsonb_build_object('k', o.details->>'k', 'noche', o.night_date::text, 'pax', coalesce(o.party_size, 1), 'inN', (o.details->>'in_n')::int,
                'cierre', o.status_detail, 'perdio', ${QUEDO}) end as no,
              case when o.kind = 'enrollment' then jsonb_build_object('rub', o.details->>'rubro', 'k', o.details->>'k', 'grupo', case when not ${OPERACION_DELICADA("o")} then o.details->'group'->>'es' end, 'inicio', o.details->>'starts_on',
                'plan', coalesce((o.details->>'plan_n')::int, 0), 'cert', coalesce((o.details->>'cert_given')::boolean, false), 'cierre', coalesce(o.cancel_reason, o.status_detail),
                'perdio', ${QUEDO}, 'para', o.details->>'for') end as ins,
              case when o.kind = 'visit' then jsonb_build_object('rub', o.details->>'rubro', 'que', o.details->>'what', 'item', case when not ${OPERACION_DELICADA("o")} then o.details->'item'->>'es' end, 'dia', o.details->>'dia', 'min', (o.details->>'min')::int,
                'mudar', (o.details->>'move_in_cents')::int, 'otd', (o.details->>'otd_cents')::int, 'precio', (o.details->>'price_cents')::int, 'cierre', coalesce(o.status_detail, o.cancel_reason),
                'casa', coalesce((o.details->>'at_home')::boolean, false), 'linea', (select string_agg(e.kind, ' > ' order by e.at, e.id) from operation_events e where e.operation_id = o.id)) end as vis,
              case when o.kind = 'private_event' then jsonb_build_object('dia', to_char(o.scheduled_at at time zone zona_ciudad(o.city_id), 'YYYY-MM-DD HH24:MI'), 'pax', o.party_size,
                'v', (select max(q.version) from private_event_quotes q join private_event_acceptances a on a.quote_id = q.id where q.operation_id = o.id), 'n', (select count(*)::int from private_event_quotes q where q.operation_id = o.id),
                'cierre', coalesce(o.cancel_reason, o.status_detail), 'perdio', ${QUEDO}, 'det', o.status_detail) end as ep,
              case when o.kind = 'hold' then jsonb_build_object('linea', (o.details->>'como' in ('pagado', 'encargo') and o.pay_mode = 'app') is true, 'caja', (o.details->>'como' = 'pagado' and o.pay_mode = 'local') is true, 'imp', coalesce(o.tax_cents, 0), 'plan', exists (select 1 from layaway_plans lp where lp.operation_id = o.id)) end as apt,
              (select jsonb_build_object('st', lp.status, 'total', lp.total_cents, 'pagado', (select coalesce(sum(lpp.amount_cents), 0) from layaway_payments lpp where lpp.plan_id = lp.id and lpp.status in ('paid', 'waived')), 'tienda', (select coalesce(sum(lpp.amount_cents), 0) from layaway_payments lpp where lpp.plan_id = lp.id and lpp.status = 'waived')) from layaway_plans lp where lp.operation_id = o.id) as lay,
              case when o.counter_cents > 0 and (coalesce(o.local_paid, 'unpaid') = 'unpaid' or cita_por_pagar(o.id) > o.counter_cents) then jsonb_build_object('n', o.counter_cents, 'como', o.counter_how) end as anotado,
              case when o.kind = 'appointment' and o.status = 'done' and coalesce(o.details->>'rubro', '') in ('', 'auto', 'hogar') and cita_por_pagar(o.id) > 0 then jsonb_build_object('falta', cita_por_pagar(o.id) - case when o.local_paid in ('cash', 'card', 'other') and cita_por_pagar(o.id) > o.counter_cents then o.counter_cents else 0 end, 'como', o.local_paid) end as "enPersona",
              o.mayoreo and o.status = 'confirmed' or coalesce(o.kind in ('order', 'market_order') and not o.mayoreo and o.status = 'confirmed' and coalesce(o.stage, 'preparing') in ('accepted', 'preparing', 'ready') and (o.kind <> 'market_order' or coalesce(o.status_detail, 'preparando') in ('preparando', 'pesado', 'listo'))
                and not exists (select 1 from delivery_codes k where k.operation_id = o.id and k.recogido_at is not null)
                or (o.kind = 'hold' and o.status = 'confirmed' and o.stage is distinct from 'on_the_way' and not exists (select 1 from operation_encargos e where e.operation_id = o.id)), false) as "cxPuede", ${FOGON_SIN_MARCAR_SQL} as "sinMarcar",
              coalesce(o.status = 'cancelled' and o.cancel_reason in ('no_llego', 'nadie_vino'), false) as "noLlego",
              case when o.kind = 'appointment' then (select to_char(o.scheduled_at at time zone ci.timezone, 'YYYY-MM-DD"T"HH24:MI') from cities ci where ci.id = o.city_id) end as para,
              case when o.kind in ('appointment', 'visit') and o.status = 'cancelled' then jsonb_build_object('por', o.cancelled_by, 'razon', o.cancel_reason, 'motivo', o.details->>'motivoNeg',
                'cuando', to_char(o.cancelled_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
                'quien', (select nullif(trim(coalesce(x.first_name, '') || ' ' || coalesce(x.last_name, '')), '') from operation_events e join users x on x.id = uuid_o_nulo(e.actor_id)
                           where e.operation_id = o.id and e.kind in ('cancelled', 'vis_cx', 'vis_biz_cx') order by e.at desc, e.id desc limit 1),
                'cobros', (select coalesce(jsonb_agg(jsonb_build_object('st', p4.status, 'monto', case when p4.status in ('held', 'released') then coalesce(p4.held_cents, p4.amount_cents) else p4.amount_cents end,
                             'devuelto', p4.refunded_cents) order by p4.id), '[]'::jsonb) from payments p4 where p4.operation_id = o.id)) end as cierre,
              greatest(0, coalesce(o.surplus_cents, 0) - coalesce((select sum(cobro_al_banco(p5.id)) from payments p5 where p5.operation_id = o.id and p5.kind in ('deposit', 'estimate', 'extra')), 0), case when o.surplus_cents > 0 then coalesce((select sum(r.amount_cents) from refunds r join payments p2 on p2.id = r.payment_id where p2.operation_id = o.id and r.status = 'done' and r.idem_key like 'dsb-' || o.id::text || '-p%'), 0)::int else 0 end)::int as "sobra",
              case when o.surplus_cents > 0 then coalesce((select sum(r.amount_cents) from refunds r join payments p2 on p2.id = r.payment_id where p2.operation_id = o.id and r.status = 'done' and r.idem_key like 'dsb-' || o.id::text || '-p%'), 0)::int else 0 end as "volvio",
              ${ESPERA_EST_SQL(TZ_OP)} as "espEst", case when o.details->>'rubro' = 'salud' or b.category_id = 'NEG-SALUD' then null else ${FALTO_CON(LIMITE_SQL(SIFUI_HASTA, TZ_OP))} || jsonb_build_object('entro', not o.details ? 'ausencia') end as "espFalto",
              (select count(distinct l.estimate_id)::int from estimate_lines l where l.operation_id = o.id and not l.is_extra) as "estV",
              (select coalesce(sum(coalesce(l.final_cents, l.line_total_cents)), 0)::int from estimate_lines l where l.operation_id = o.id and l.decision = 'ok') as "estAp",
              (select coalesce(sum(p2.amount_cents), 0)::int from payments p2 where p2.operation_id = o.id and p2.kind in ('estimate', 'extra') and p2.status in ('captured', 'partially_refunded', 'refunded')) as "estCob",
              (select count(*)::int from operation_events ev where ev.operation_id = o.id and ev.kind = 'hold_failed') as "estFallo",
              case when o.kind = 'appointment' then jsonb_build_object('n', o.details->'n', 'u', o.details->'u', 'medida', o.details->'medida', 'nose', o.details->'nose') end as cant,
              (o.kind = 'rental' and exists (select 1 from rentals r3 join cities c3 on c3.id = r3.city_id where r3.operation_id = o.id and r3.status = 'out' and (now() at time zone c3.timezone)::date < r3.pick_on)) as desh,
              (select coalesce(sum(p3.amount_cents - p3.refunded_cents), 0)::int from payments p3 where p3.operation_id = o.id and p3.status in ('captured', 'partially_refunded')) as cob,
              (select coalesce(sum(coalesce(p3.held_cents, p3.amount_cents)), 0)::int from payments p3 where p3.operation_id = o.id and p3.status = 'held') as reten
         ${DESDE} left join payments py on py.operation_id = o.id and py.kind in ('full', 'deposit') left join ${QUEDA("py")} kq on py.id is not null where ${w} order by o.id desc limit ${POR_PAGINA_TX} offset ${(f.pag - 1) * POR_PAGINA_TX}`, [...v, s.id]),
    // nosemgrep: tolatino-sql-con-texto-interpolado — donde() solo pone condiciones fijas con $n (la pestaña por mapa fijo); la página es un número
    db().query<{ n: number }>(`select count(*)::int as n ${DESDE} where ${w}`, v),
    qAcceso<{ hoy: number; hoyc: number; done: number; donec: number; perdidos: number; rsv: number; cit: number; citd: number; plan: number; renta: number; apt: number; ret: number; retc: number; com: number; svc: number; dev: number; fallos: number }>({ equipo: s.id }, 
      `select count(*) filter (where o.sent_at > now() - interval '1 day')::int as hoy, coalesce(sum(${totalPagaSql("o")}) filter (where o.sent_at > now() - interval '1 day' and o.kind = 'order'), 0)::int as hoyc,
              count(*) filter (where (${EST_TX}) = 'done' and o.kind = 'order')::int as done, coalesce(sum(${totalPagaSql("o")}) filter (where (${EST_TX}) = 'done' and o.kind = 'order'), 0)::int as donec,
              count(*) filter (where (${EST_TX}) in ('cx', 'no'))::int as perdidos, count(*) filter (where o.kind = 'table')::int as rsv,
              count(*) filter (where o.kind = 'appointment')::int as cit, count(*) filter (where o.kind = 'plan')::int as plan, count(*) filter (where o.kind = 'rental')::int as renta, count(*) filter (where o.kind = 'hold')::int as apt, coalesce(sum(o.deposit_cents) filter (where o.kind = 'appointment' and (${EST_TX}) in ('curso', 'done')), 0)::int as citd,
              (select count(*)::int from payments p where p.status = 'held' and (cardinality($1::text[]) = 0 or p.city_id = any($1::text[]))) as ret,
              (select coalesce(sum(amount_cents), 0)::int from payments p where p.status = 'held' and (cardinality($1::text[]) = 0 or p.city_id = any($1::text[]))) as retc,
              (select coalesce(sum(kq.com), 0)::int from payments p cross join ${QUEDA("p")} kq where p.status in ('captured', 'partially_refunded', 'refunded') and p.captured_at > now() - interval '90 days' and (cardinality($1::text[]) = 0 or p.city_id = any($1::text[]))) as com,
              (select coalesce(sum(kq.serv), 0)::int from payments p cross join ${QUEDA("p")} kq where p.status in ('captured', 'partially_refunded', 'refunded') and p.captured_at > now() - interval '90 days' and (cardinality($1::text[]) = 0 or p.city_id = any($1::text[]))) as svc,
              (select coalesce(sum(refunded_cents), 0)::int from payments p where p.updated_at > now() - interval '90 days' and (cardinality($1::text[]) = 0 or p.city_id = any($1::text[]))) as dev,
              (select count(*)::int from operation_events ev join operations o2 on o2.id = ev.operation_id where ev.kind = 'hold_failed' and ev.at > now() - interval '90 days' and (cardinality($1::text[]) = 0 or o2.city_id = any($1::text[]))) as fallos
         from operations o where o.kind in ('order', 'table', 'appointment', 'plan', 'rental', 'hold', 'market_order', 'party', 'trip', 'night', 'enrollment', 'visit', 'tickets', 'private_event', 'dine_in') and o.sent_at > now() - interval '90 days' and (cardinality($1::text[]) = 0 or o.city_id = any($1::text[]))`, [s.cities]),
  ]);
  if (f.q && n.rows[0]?.n === 0) await (await import("./admin-busqueda-rastro")).rastroSinResultado(s, { tel: /^\+?\d+$/.test(f.q) ? f.q : null, texto: f.q }, "transacciones.lista", { alEscribir: true }); // S-45 · el teléfono se busca con lo escrito tal cual: solo dígitos lo pueden encontrar
  // 30 nov (0258 · segunda revisión de Fable) · «suya»: la operación es de su propia persona (sus_cuentas de la cuenta en que terminó la suya); la pantalla
  // no ofrece «Devolver» (devolverTx lo exige). Una lectura por página.
  const mias = new Set((await db().query<{ c: string[] }>(`select sus_cuentas(cuenta_que_queda($1::uuid)) as c`, [s.id])).rows[0]?.c ?? []);
  // 30 nov (0260 · la DECISIÓN TOMADA «El dinero hacia tu negocio») · «suyoNeg»: la operación es de un negocio suyo (otra consulta, para la página): sin
  // «Devolver» y lo dice (devolverTx lo exige). Guardián equipoNoActuaSobreSuNegocio.
  const negs = [...new Set(L.rows.map((x) => x.biz).filter((x): x is string => !!x))];
  const negSuyos = new Set(negs.length ? (await db().query<{ c: string[] }>(`select array(select x from unnest($2::text[]) x where es_su_negocio($1::uuid, array[x])) as c`, [s.id, negs])).rows[0]?.c ?? [] : []);
  const cierreCita = (x: (typeof L.rows)[number]): CierreTx | null => x.cierre && { num: x.num, k: x.k, bname: x.bname, por: x.cierre.por, quien: x.cierre.quien, cuando: x.cierre.cuando, tz: x.tz,
    motivo: motivoCierreCita(x.cierre.razon, x.cierre.motivo, x.rub), relato: null, cobros: x.cierre.cobros, efectivo: false, pruebas: null };
  // 23 dic (H-1b) · Lo que pagó en total quien ya cerró su cita de Auto o de Hogar: la misma cuenta que ve en su cita (lib/cita-recibo.ts). Una lectura por página.
  const citas = L.rows.filter((x) => x.k === "appointment").map((x) => x.num);
  const recibos = new Map(citas.length ? (await qAcceso<FilaRecibo>({ equipo: s.id }, RECIBOS_SQL, [citas])).rows.map((x) => [x.num, x.r]) : []);
  const devs = await porDevolverTx(s, L.rows.filter((x) => COBROS_TX[x.k]).map((x) => x.num)); // 24 dic · una lectura por página
  const rot = await rotuloReservado(), abre = puedeAbrirCaso(s, "operation");
  return { filas: L.rows.map((x): FilaPintada & Vista => {
    const { opId, tapada, dia, bruto, aprobado, quitados, ...y } = x, fila: FilaPintada = { ...y, total: (aprobado ?? x.total) - (quitados ?? 0), cierre: cierreCita(x), recibo: recibos.get(x.num) ?? null, dev: devs.get(x.num) ?? null, ...(tapada ? { at: dia } /* S-99 · el día del lugar */ : {}), cant: x.cant ? cantidadMedidaDe(x.cant) : null, suya: mias.has(x.uid), suyoNeg: negSuyos.has(x.biz) };
    return tapada ? filaReservada(fila, porNegocioTx(f, x), rot, abre ? opId : null, (aprobado ?? bruto) - (quitados ?? 0)) : fila;
  }), total: n.rows[0]!.n, kpi: k.rows[0]! };
}
export type ListaTx = Awaited<ReturnType<typeof listaTx>>;

/* P-1 (DA) · El detalle por línea de los pedidos del mercado (una consulta para la página, no una por fila): opciones y centavos de cada línea, en las
   ciudades de quien mira. La nota de la línea NO se lee aquí: es texto libre del cliente para quien corta. */
export type LineaMercTx = { id: string; name: { es: string; en: string }; q: number; lb: number | null; lbReal: number | null; unit: number; est: number; final: number; st: "ok" | "out" | "removed"; sustituto: boolean; opc: OpcionLinea[] };
export async function lineasMercTx(s: Staff, nums: string[]): Promise<Record<string, LineaMercTx[]>> {
  const N = [...new Set(nums)].filter((x) => /^M-\d{1,10}$/.test(x)).slice(0, 100), out: Record<string, LineaMercTx[]> = {};
  if (!N.length) return out;
  const r = await qAcceso<Omit<LineaMercTx, "opc"> & { num: string; ops: unknown }>({ equipo: s.id },
    `select o.number as num, l.id::text, linea_nombre(l.item_id, l.name, l.operation_id) as name, l.qty as q, l.weight_est::float as lb, l.weight_final::float as "lbReal", l.unit_price_cents as unit,
            l.line_total_cents as est, l.final_cents as final, l.status as st, l.sub_of is not null as sustituto, l.options as ops
       from operations o join operation_lines l on l.operation_id = o.id
      where o.number = any($1::text[]) and o.kind = 'market_order' and (cardinality($2::text[]) = 0 or o.city_id = any($2::text[])) order by l.id`, [N, s.cities]);
  for (const { num, ops, ...x } of r.rows) (out[num] ??= []).push({ ...x, opc: opcionesDeLinea(ops) });
  return out;
}

/* Lo filtrado para exportar (hasta 5,000 filas); el CSV se arma en la acción, con las celdas neutralizadas. */
export async function filasExportTx(s: Staff, f: FiltrosTx) {
  const { w, v } = donde(s, f);
  const r = await qAcceso<{ num: string; at: string; dia: string; k: string; biz: string; bname: string; quien: string; total: number | null; bruto: number; quitados: number; aprobado: number | null; desde: boolean; hasta: number | null; st: string; del: boolean; ref: string | null }>({ equipo: s.id },
    // nosemgrep: tolatino-sql-con-texto-interpolado — donde() solo pone condiciones fijas con $n (la pestaña por mapa fijo); la página es un número
    `select o.number as num, to_char(o.sent_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as at, to_char(o.sent_at at time zone zona_ciudad(o.city_id), 'YYYY-MM-DD') as dia, o.kind as k, o.business_id as biz, b.name as bname, ${OPERACION_DELICADA("o")} as del, case when o.details->>'rubro' = 'salud' or b.category_id = 'NEG-SALUD' then (select coalesce(sum(pb.amount_cents), 0)::int from payments pb where pb.operation_id = o.id and pb.status in ('held', 'captured', 'partially_refunded', 'refunded')) when o.mayoreo then mayoreo_debe(o.id) else o.total_cents end as bruto, (select max(p9.id)::text from payments p9 where p9.operation_id = o.id and p9.kind in ('full', 'deposit')) as ref,
            ${nombreOTel("u")} as quien, case when o.details->>'rubro' = 'salud' or b.category_id = 'NEG-SALUD' then null else case when o.mayoreo then mayoreo_debe(o.id) else o.total_cents end end as total, ${cargosQuitadosSql("o")} as quitados, ${CITA_APROBADO("o")} as aprobado, ${CITA_DESDE("o")} as desde, ${CITA_HASTA("o")} as hasta, ${EST_TX} as st
       ${DESDE} where ${w} order by o.id desc limit 5000`, v);
  const ST: Record<string, string> = { pend: "Pendiente", curso: "En curso", done: "Terminado", cx: "Cancelado", no: "No se dio" };
  // S-99 · Un archivo no se abre con motivo: lo reservado sale siempre tapado, como en la lista, con su monto y la referencia de su cobro.
  const rot = await rotuloReservado(), fila = (x: (typeof r.rows)[number]) => (!x.del ? x : { ...x, num: x.ref ? `Cobro ${x.ref}` : "", at: x.at.slice(0, 10), k: rot, total: x.aprobado ?? x.bruto, aprobado: null, desde: false, hasta: null, ...(porNegocioTx(f, x) ? { quien: rot } : { bname: rot }) });
  for (const x of r.rows) if (x.del) x.at = x.dia; // S-99 · en lo reservado, el día del lugar
  return r.rows.map(fila).map((x) => [x.num, x.at, ({ order: "Pedido", market_order: "Pedido del mercado", appointment: "Cita", table: "Reservación", plan: "Plan", rental: "Renta", hold: "Apartado", party: "Fiesta", trip: "Viaje", visit: "Visita", enrollment: "Inscripción", night: "Noche", tickets: "Boletos", private_event: "Evento privado" } as Record<string, string>)[x.k] ?? x.k, x.bname, x.quien, x.total == null ? "" : x.desde ? precioCitaL(x.total, x, true) : (((x.aprobado ?? x.total) - x.quitados) / 100).toFixed(2), ST[x.st] ?? x.st]);
}
