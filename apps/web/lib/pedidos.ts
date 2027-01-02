import { yaEraDeOtro } from "./de-quien";
import { YA_ERA_DE_OTRO } from "./de-quien-sql";
import { VE_TELEFONO } from "./ve-telefono";
import { driveSinCobros } from "./sin-cobros";
import { DETALLES_PARA_NEGOCIO, VE_AL_CLIENTE, VE_LA_NOTA } from "./lugar-pedido";
import "server-only";
import { esNoEntrega, NO_ENTREGA_SQL } from "./encargo-no-entregado-comun";
import type { PoolClient } from "pg";
import { avisarSuDinero, dicho, llaveSalida, saldar, seDebe } from "./devolucion-sola";
import { cobrarOperacion, pagoDe, QUEDA, repararPagos, vendidoHoy, type PagoVista } from "./cobros";
import { alergiaEspera, alergiasEnCocina, CONTESTA, errorAlergia, responderPeticion } from "./alergia-pedido";
import { db, tx, txAuditada, type AlGuardar } from "./db";
import { qAcceso } from "./acceso-db";
import { COBRO_ABIERTO } from "./reparto-comun";
import { textoParteFuera } from "./partes-vivas";
import { soloLectura } from "./vista-equipo";
import { vistaSoltada } from "./devolucion-cancelar";
import type { Lang } from "./idioma";
import { hora } from "./pedir";
import { AUTO_MAX_FABRICA } from "./aceptar-solo";
import { cuando, EFECTIVA_SQL, ESPERA_DOORDASH_SQL, esMotivoTarde, LISTO_AHORA_SQL, SIN_LISTO_SQL, type CierreTarde, type SinRecoger, type TardePanel } from "./pedido-tarde-comun";
import { deClase, type ClaseEncargo, franjaTexto, diaTexto, horaPared, momentoTexto } from "./encargos-comun";
import { cargosAppSql, recogerQuitaSql, totalPagaSql } from "./reparto-comun";
import { carritoDeOps } from "./linea-pedido";

/* El ciclo de vida del pedido de Comida (Fase 2 · bloque 2c): el negocio acepta o rechaza en su plazo (diez minutos con el local abierto), lo marca listo
   y entregado; el cliente cancela gratis mientras no lo acepten. Sin tareas programadas: el pedido que nadie contestó
   se vence al leer (en el panel, en la página del pedido y antes de cada pedido nuevo) y su inventario vuelve.
   Cada paso queda en la línea de tiempo (operation_events, solo inserción). */

type Bi = { es: string; en: string };
const hm2m = (hm: string) => { const [h = 0, m = 0] = hm.split(":").map(Number); return h * 60 + m; };

/* Devuelve al inventario lo que el pedido había descontado: stock siempre; la cuenta del día solo si es el mismo día. */
export async function devolver(c: PoolClient, opId: string, soloAlcohol = false) {
  // P-2 · Un encargo no descontó el inventario de hoy: tampoco lo devuelve.
  if ((await c.query(`select 1 from operation_encargos where operation_id = $1::bigint`, [opId])).rowCount) return;
  // C-6 (1500) · Las partes de un combo y las libras: inventario_de_pedido dice lo que gastó. Lo de alcohol nunca va en un combo.
  const ls = (await c.query<{ item_id: string; qty: number }>(soloAlcohol ? `select item_id::text, sum(qty)::int as qty from operation_lines l where operation_id = $1::bigint and item_id is not null and returned_at is not null and l.alcohol_class is not null group by item_id`
    : `select item_id::text, cant as qty from inventario_de_pedido($1::bigint) order by inventario_de_pedido.item_id`, [opId])).rows;
  for (const l of ls) {
    await c.query(
      `update items i set stock_left = least(9999, i.stock_left + $2), updated_at = now()
         from operations o join cities ci on ci.id = o.city_id
        where o.id = $3 and i.id = $1::bigint and i.business_id = o.business_id
          and (i.stock_mode = 'qty' or (i.stock_mode = 'day' and i.stock_day = (o.sent_at at time zone ci.timezone - interval '6 hours')::date))`,
      [l.item_id, l.qty, opId]);
  }
}

const SIN_CONTESTAR: Bi = { es: "El negocio no contestó a tiempo", en: "The business did not answer in time" };
/* Vence los pedidos pendientes que nadie contestó a tiempo (de un negocio, de una persona o un pedido). Solo pedidos: las
   reservaciones tienen su propio vencer (lib/reservas.ts · vencerMesas). */
export async function vencer(f: { negocio?: string; userId?: string; numero?: string }) {
  const w: string[] = [], v: unknown[] = [];
  if (f.negocio) { v.push(f.negocio); w.push(`business_id = $${v.length}`); }
  if (f.userId) { v.push(f.userId); w.push(`user_id = $${v.length}::uuid`); }
  if (f.numero) { v.push(f.numero); w.push(`number = $${v.length}`); }
  // 9 dic (CI 48248898324) · Sin filtro = todos: es la llamada del barrido central (lib/barrido.ts › «pedidos»). Antes salía aquí sin hacer nada:
  // un pedido sin respuesta seguía «pendiente» (y lo retenido en la tarjeta, retenido) hasta que alguien abría una página del negocio o del cliente.
  const W = w.length ? w.join(" and ") : "true";
  // Barato: solo si hay alguno (índice parcial de pendientes).
  const hay = await db().query(`select 1 from operations where kind = 'order' and status = 'pending' and respond_by <= now() and ${W} limit 1`, v);
  if (!hay.rowCount) return;
  const vencidos = await tx(async (c) => {
    // C-6 · Si el negocio propuso un cambio y el cliente no lo aprobó a tiempo, no es que nadie contestara: se cancela solo, y no cuenta contra el negocio.
    const ids = (await c.query<{ id: string; num: string; enc: boolean; aj: boolean }>(
      `update operations set status = case when alergia_espera(id) = 'cliente' then 'cancelled' else 'expired' end, cancelled_at = case when alergia_espera(id) = 'cliente' then now() end,
              cancelled_by = case when alergia_espera(id) = 'cliente' then 'system' end, cancel_reason = case when alergia_espera(id) = 'cliente' then 'cambio_sin_aprobar' end, updated_at = now()
        where kind = 'order' and status = 'pending' and respond_by <= now() and ${W} returning id::text, number as num, status = 'cancelled' as aj, exists (select 1 from operation_encargos e where e.operation_id = operations.id) as enc`, v)).rows;
    for (const { id, num, enc, aj } of ids) {
      await devolver(c, id);
      // S-82 · En la misma transacción queda escrito que su dinero vuelve (lib/devolucion-sola.ts). Un encargo lo devuelve su propio motor (encargos › devolverEncargo).
      if (!enc) await seDebe(c, { opId: id, idem: llaveSalida(num), motivo: aj ? { es: "El cliente no aprobó el cambio a tiempo", en: "The client did not approve the change in time" } : SIN_CONTESTAR, por: "policy", actorId: null });
      await c.query(`insert into operation_events (operation_id, kind, actor, note) values ($1, $3, 'system', $2::jsonb)`, [id, JSON.stringify(aj ? { es: "El cliente no aprobó el cambio a tiempo", en: "The client did not approve the change in time" } : SIN_CONTESTAR), aj ? "cancelled" : "expired"]);
    }
    return ids;
  });
  // Lo retenido en la tarjeta se suelta completo; si Stripe ya lo había cobrado, se devuelve solo. Lo que no salió a la primera lo termina el barrido (barrerDeudas).
  // Siempre se le dice a la persona que venció y lo que pasó con su dinero, también si pagaba en efectivo. Un encargo lleva su propio aviso, con la fecha. El que venció
  // esperando que ella aprobara un cambio (C-6) no: ahí no faltó la respuesta del negocio.
  for (const { id, num, enc, aj } of vencidos) try {
    if (enc) { await (aj ? (await import("./encargos")).devolverEncargo(id, null) : (await import("./encargos-ciclo")).avisarEncargoVencido(id)); continue; }
    const L = await saldar(llaveSalida(num));
    if (!aj) await (await import("./avisos")).avisarPedido(num, "ord_exp"); // cierra la deuda como dicha cuando el aviso quedó
    else if (await avisarSuDinero(llaveSalida(num), L)) await dicho(llaveSalida(num));
  } catch (e) { console.error(`[vencer] ${num}: ${String((e as Error)?.message ?? e).slice(0, 160)}`); } // uno que falla no deja a los demás sin su aviso; su dinero lo termina el barrido
}

/* ── Lo que ve el panel ── */
export type Est = "pend" | "ok" | "ready" | "out" | "done" | "no" | "exp" | "cx";
/* Aceptado y aún no entregado: en cocina, listo para recoger o en camino. Todo filtro de «en curso» pasa por aquí. */
export const enCurso = (s: Est) => s === "ok" || s === "ready" || s === "out";
/* P-2 · Un encargo con fecha: el día y la hora para los que es (reloj del negocio), hasta cuándo se contesta y si su preparación todavía no empieza (futuro:
   no va «En cocina» ni cuenta entre los del día). null = un pedido de siempre. */
export type EncargoFila = { clase: ClaseEncargo; entrega: boolean; /* P-2b · lo lleva el negocio: `hora` es su franja */ fecha: string; dia: Bi; hora: string; responde: Bi | null; futuro: boolean };
export type Fila = { vaTarde?: true; /* S-89 · pasó su hora sin estar listo */ encargo: EncargoFila | null; numero: string; who: string; modo: string; count: number; amt: number; st: Est; s: Bi; programado: string | null; responde: string | null; grande?: boolean /* C-4a · «Aceptar al instante» no lo aceptó por grande: lo decide una persona */; trae?: { platos: Bi; nota: boolean; alergia: "negocio" | "cliente" | null /* C-6 · hay una petición de alergia y a quién espera (nunca cuál) */; notaTxt?: Bi | null /* COM-31 · en cocina, lo que escribió el cliente, sin abrir el pedido */; peticion?: import("./alergia-pedido").AlergiaCocina | null } /* 24 dic · antes de aceptar: qué pidió y si dejó una nota (la nota se lee en el detalle) */; viaDrive?: boolean /* 9dd-6 · lo lleva (o llevó) DoorDash: la etiqueta de la lista */ };
type FilaDb = { no_entrega?: boolean; cxr?: string | null; hoy?: string; efectiva?: string | null; otra?: boolean; tarde?: boolean;
  number: string; first_name: string | null; last_name: string | null; mode: string | null; n: number; total_cents: number; status: string; stage: string | null;
  sent: string; mins: number; listo: string | null; programado: string | null; responde: string | null; hecho: string | null; dias_hecho: number | null; cancelado: string | null; cancelled_by: string | null; drive?: boolean; grande: boolean;
  enc: { c: ClaseEncargo; f: string; r: string | null } | null; trae: { platos: { q: number; n: Bi }[]; mas: number; nota: boolean; alergia: "negocio" | "cliente" | null } | null; notas?: { n: string | null; l: { n: Bi; i: string }[] } | null;
};
const estado = (x: { status: string; stage: string | null }): Est =>
  x.status === "pending" ? "pend" : x.status === "confirmed" ? (x.stage === "ready" ? "ready" : x.stage === "on_the_way" ? "out" : "ok") : x.status === "done" ? "done"
    : x.status === "declined" ? "no" : x.status === "expired" ? "exp" : "cx";
const quien = (a: string | null, b: string | null) => [a, b ? `${b[0]}.` : ""].filter(Boolean).join(" ") || "—";
const encargoDe = (x: FilaDb, st: Est): EncargoFila | null => (x.enc ? { clase: x.enc.c, entrega: x.mode === "delivery", fecha: x.enc.f, dia: diaTexto(x.enc.f), hora: x.programado ? (x.mode === "delivery" ? franjaTexto(x.programado) : horaPared(x.programado)) : "", responde: st === "pend" && x.enc.r ? momentoTexto(x.enc.r) : null, futuro: st === "pend" || (st === "ok" && x.stage === "accepted") } : null);
function sub(x: FilaDb, st: Est): Bi {
  const n = x.n, art = { es: `${n} ${n === 1 ? "artículo" : "artículos"}`, en: `${n} ${n === 1 ? "item" : "items"}` };
  const e = encargoDe(x, st);
  // S-89 · Pasó su hora sin estar listo, o es para la otra hora que propuso el negocio.
  if (st === "ok" && x.efectiva && x.hoy && (x.tarde || x.otra)) { const t = cuando(x.efectiva, x.hoy); return x.tarde ? { es: `Va tarde · era para ${t.es} · ${art.es}`, en: `Running late · was for ${t.en} · ${art.en}` } : { es: `En cocina · ahora para ${t.es} · ${art.es}`, en: `Cooking · now for ${t.en} · ${art.en}` }; }
  if (e && (st === "pend" || st === "ok" || st === "ready")) {
    const p = { es: `para el ${e.dia.es}, ${e.hora}`, en: `for ${e.dia.en}, ${e.hora}` };
    return st === "pend" ? deClase({ es: `Encargo ${p.es} · ${art.es}`, en: `Special order ${p.en} · ${art.en}` }, e.clase) : st === "ready" ? x.mode === "delivery" ? { es: `Listo para llevar · ${p.es}`, en: `Ready to deliver · ${p.en}` } : { es: `Listo para recoger · ${p.es}`, en: `Ready for pickup · ${p.en}` }
      : e.futuro ? deClase({ es: `Encargo aceptado · ${p.es}`, en: `Special order accepted · ${p.en}` }, e.clase) : { es: `En cocina · ${p.es}`, en: `Cooking · ${p.en}` };
  }
  const hace = x.mins < 1 ? { es: "ahora", en: "now" } : x.mins < 60 ? { es: `hace ${x.mins} min`, en: `${x.mins} min ago` } : { es: `a las ${hora(hm2m(x.sent))}`, en: `at ${hora(hm2m(x.sent))}` };
  const prog = x.programado ? { es: ` · para las ${hora(hm2m(x.programado))}`, en: ` · for ${hora(hm2m(x.programado))}` } : { es: "", en: "" };
  switch (st) {
    case "pend": return { es: `${art.es}${prog.es} · ${hace.es}`, en: `${art.en}${prog.en} · ${hace.en}` };
    case "ok": if (!x.listo) return { es: `En cocina · ${art.es}`, en: `Cooking · ${art.en}` };
      return x.mode === "delivery" ? { es: `En cocina · sale ${hora(hm2m(x.listo))}`, en: `Cooking · leaves ${hora(hm2m(x.listo))}` } : { es: `En cocina · listo ${hora(hm2m(x.listo))}`, en: `Cooking · ready ${hora(hm2m(x.listo))}` };
    case "out": return { es: `En camino · ${art.es}`, en: `On the way · ${art.en}` };
    case "ready": return x.mode === "delivery" ? { es: `Listo para llevar · ${art.es}`, en: `Ready to deliver · ${art.en}` } : { es: `Listo para recoger · ${art.es}`, en: `Ready for pickup · ${art.en}` };
    case "done": { // QA2 · un pedido de otro día decía solo la hora («Entregado 8:19 PM»): parecía de hoy (y a veces del futuro). Con el día cuando no es de hoy.
      const h = x.hecho ? hora(hm2m(x.hecho)) : "", d = x.dias_hecho ?? 0;
      const es = d <= 0 ? h : d === 1 ? `ayer ${h}` : `hace ${d} días · ${h}`, en = d <= 0 ? h : d === 1 ? `yesterday ${h}` : `${d} days ago · ${h}`;
      return { es: `Entregado ${es}`.trim(), en: `Delivered ${en}`.trim() };
    }
    case "no": return { es: `No se pudo · ${art.es}`, en: `Declined · ${art.en}` };
    case "exp": return { es: `Nadie contestó a tiempo · ${art.es}`, en: `No reply in time · ${art.en}` };
    default: if (x.cxr === "no_recogido") return { es: "Nadie lo recogió", en: "Nobody picked it up" };
      if (esMotivoTarde(x.cxr) && x.cancelled_by === "system") return { es: "Se canceló solo: pasó su hora", en: "Cancelled automatically: it was past its time" };
      if (x.no_entrega) return { es: `No se entregó${x.cancelado ? ` a las ${hora(hm2m(x.cancelado))}` : ""}`, en: `Not delivered${x.cancelado ? ` at ${hora(hm2m(x.cancelado))}` : ""}` };
      return { es: `${x.cancelled_by === "user" ? "Lo canceló el cliente" : x.cancelled_by === "business" ? "Lo cancelaste" : "Cancelado"}${x.cancelado ? ` a las ${hora(hm2m(x.cancelado))}` : ""}`, en: `${x.cancelled_by === "user" ? "Cancelled by the client" : x.cancelled_by === "business" ? "You cancelled it" : "Cancelled"}${x.cancelado ? ` at ${hora(hm2m(x.cancelado))}` : ""}` };
  }
}
const COLS = `o.number, u.first_name, u.last_name, o.mode, (select coalesce(sum(qty), 0)::int from operation_lines l where l.operation_id = o.id) as n, ${totalPagaSql("o")} as total_cents, o.status, o.stage,
  to_char(o.sent_at at time zone c.timezone, 'HH24:MI') as sent, greatest(0, floor(extract(epoch from now() - o.sent_at) / 60))::int as mins,
  to_char(${LISTO_AHORA_SQL} at time zone c.timezone, 'HH24:MI') as listo, to_char((o.scheduled_at + make_interval(mins => o.extra_min)) at time zone c.timezone, 'HH24:MI') as programado, (o.status = 'pending' and o.details ? 'grande') as grande,
  to_char(o.respond_by at time zone c.timezone, 'HH24:MI') as responde, to_char(o.done_at at time zone c.timezone, 'HH24:MI') as hecho,
  ((now() at time zone c.timezone)::date - (o.done_at at time zone c.timezone)::date)::int as dias_hecho,
  to_char(o.cancelled_at at time zone c.timezone, 'HH24:MI') as cancelado, o.cancelled_by, (o.status = 'cancelled' and o.cancel_reason in ${NO_ENTREGA_SQL}) as no_entrega, case when o.status = 'cancelled' then o.cancel_reason end as cxr,
  to_char(now() at time zone c.timezone, 'YYYY-MM-DD') as hoy, case when ${SIN_LISTO_SQL} then to_char(${EFECTIVA_SQL} at time zone c.timezone, 'YYYY-MM-DD HH24:MI') end as efectiva,
  (${SIN_LISTO_SQL} and now() >= ${EFECTIVA_SQL} and not ${ESPERA_DOORDASH_SQL}) as tarde, exists (select 1 from operation_delays td where td.operation_id = o.id and td.new_at > now()) as otra,
  (flag_en_ciudad('reparto.drive', o.city_id) and exists (select 1 from drive_deliveries dd where dd.operation_id = o.id and dd.status not in ('quote_rejected', 'cancelled'))) as drive,
  (select jsonb_build_object('c', e.clase, 'f', e.fecha::text, 'r', to_char(o.respond_by at time zone c.timezone, 'YYYY-MM-DD HH24:MI')) from operation_encargos e where e.operation_id = o.id) as enc,
  case when o.status = 'pending' or (o.status = 'confirmed' and o.stage is distinct from 'ready' and o.stage is distinct from 'on_the_way') then (select jsonb_build_object('platos', coalesce(jsonb_agg(jsonb_build_object('q', l.qty, 'n', l.name) order by l.id) filter (where l.k <= case o.status when 'pending' then 3 else 8 end), '[]'::jsonb), 'mas', greatest(0, count(*) - case o.status when 'pending' then 3 else 8 end),
     'nota', coalesce(btrim(o.customer_note), '') <> '' or coalesce(bool_or(btrim(l.instructions) <> ''), false), 'alergia', alergia_espera(o.id)) from (select x.*, row_number() over (order by x.id) as k from operation_lines x where x.operation_id = o.id) l) end as trae`;
const platosDe = (t: NonNullable<FilaDb["trae"]>, k: "es" | "en", conUno = false /* panel nuevo: «2 La bandera, 1 Morir soñando» */) => `${t.platos.map((p) => `${conUno ? `${p.q} ` : p.q > 1 ? `${p.q} × ` : ""}${p.n?.[k] || p.n?.es || ""}`).join(", ")}${t.mas ? (k === "es" ? ` y ${t.mas} más` : ` and ${t.mas} more`) : ""}`;
/* COM-31 · La nota del pedido y las de cada plato, enteras: una alergia cortada con puntos suspensivos sería peor que ninguna. */
const notasDe = (n: FilaDb["notas"]): Bi | null => { const t = (k: "es" | "en") => [n?.n?.trim(), ...(n?.l ?? []).map((x) => `${x.n?.[k] || x.n?.es || ""}: ${x.i.trim()}`)].filter(Boolean).join(" · "); return t("es") ? { es: t("es"), en: t("en") } : null; };
const fila = (x: FilaDb): Fila => {
  const st = estado(x);
  return { ...(x.tarde && st === "ok" ? { vaTarde: true as const } : {}), encargo: encargoDe(x, st), numero: x.number, who: quien(x.first_name, x.last_name), modo: x.mode === "delivery" ? "Delivery" : "Pickup", count: x.n, amt: x.total_cents, st, s: sub(x, st),
    programado: x.programado ? hora(hm2m(x.programado)) : null, responde: st === "pend" && !x.enc && x.responde ? hora(hm2m(x.responde)) : null, viaDrive: !!x.drive, grande: x.grande,
    ...((st === "pend" || st === "ok") && x.trae ? { trae: { platos: { es: platosDe(x.trae, "es"), en: platosDe(x.trae, "en") }, nota: x.trae.nota, alergia: x.trae.alergia, notaTxt: st === "ok" ? notasDe(x.notas) : null } } : {}) };
};

/* Panel › Hoy: el tablero de pedidos. Pestañas por estado con su número (UNA consulta agrupada), buscador (nombre o número), filtros (Delivery /
   Pickup, quién lo lleva, programados) y páginas por cursor de 20; todo en el servidor. Por aceptar nunca se parte ni se recorta con los filtros:
   son los urgentes. Lo vendido hoy y los contadores de arriba no dependen de la búsqueda ni de los filtros. */
export type TabHoy = "pend" | "cocina" | "listos" | "camino" | "hechos" | "todos";
export type QuienHoy = "equipo" | "doordash" | "ext";
export type OpcHoy = { h?: string | null; q?: string | null; modo?: string | null; quien?: string | null; prog?: boolean; antes?: string | null; persona?: string | null /* quien mira, si atiende pedidos: sin ella no viaja ninguna alergia */;
  vivos?: boolean /* 28 dic (LU) · el panel nuevo: además, todo lo que está en marcha en una sola lista. No sale de la dirección: lo pide page.tsx con su interruptor */ };
/* 28 dic (LU) · Un pedido en marcha en la lista del panel nuevo: sus millas, si le falta quien lo lleve y entre qué horas corre su barra (contestar, o prepararlo). */
export type FilaViva = FilaHoy & { mi: number | null; falta: boolean; rep: string | null; /* quién de tu equipo lo lleva, el mismo nombre del detalle */ va: [string, string] | null; recoge: string | null; /* listo y para recoger: la hora que se le dijo */ lineas: Bi };
export type FilaHoy = Fila & { lleva: "equipo" | "doordash" | "ext" | null };
/* P-2 · Hoy no mezcla los encargos de otro día: los que esperan respuesta y los aceptados cuya preparación no empieza van en su agenda (lib/encargos-panel.ts)
   y se cuentan aparte (nEncPend, nEncFuturos). Desde que empieza su preparación salen en «En cocina» como los demás. */
const ENC = `exists (select 1 from operation_encargos e where e.operation_id = o.id)`;
const ENC_FUTURO = `(o.status = 'confirmed' and o.stage is not distinct from 'accepted' and ${ENC})`;
const DE_FOGON = `exists (select 1 from operation_encargos ef where ef.operation_id = o.id and ef.clase = 'fogon')`; // los de una venta con fecha se ven en su Fogón, no en la agenda de encargos
const DE_SEMANA = `exists (select 1 from operation_encargos es where es.operation_id = o.id and es.clase = 'semana')`; // C-10 · los de comida por semana, en su pantalla
export const TABS_HOY: TabHoy[] = ["pend", "cocina", "listos", "camino", "hechos"];
export const PAGINA_HOY = 20;
const esc = (x: string) => x.replace(/[\\%_]/g, (m) => `\\${m}`);
export async function pedidosHoy(negocio: string, op: OpcHoy = {}) {
  await repararPagos(negocio).catch(() => undefined);
  await vencer({ negocio });
  const busca = (typeof op.q === "string" ? op.q : "").trim().replace(/^#/, "").slice(0, 40);
  const modo = op.modo === "delivery" || op.modo === "pickup" ? op.modo : null;
  const drive = (await db().query<{ on: boolean }>(`select flag_en_ciudad('reparto.drive', b.city_id) as on from businesses b where b.id = $1`, [negocio])).rows[0]?.on === true;
  const quien: QuienHoy | null = op.quien === "equipo" || op.quien === "ext" || (op.quien === "doordash" && drive) ? op.quien : null;
  const prog = op.prog === true;
  const v: unknown[] = [negocio];
  const val = (x: unknown) => { v.push(x); return `$${v.length}`; };
  // Búsqueda: aplica a todas las pestañas. Filtros: a todas menos Por aceptar.
  const wq = busca ? (() => { const p = val(`%${esc(busca.toLowerCase())}%`); return `(o.number like ${p} or lower(coalesce(u.first_name, '') || ' ' || coalesce(u.last_name, '')) like ${p})`; })() : "true";
  const DD = `exists (select 1 from drive_deliveries dd where dd.operation_id = o.id and dd.status not in ('quote_rejected', 'cancelled'))`;
  const wf = [
    modo ? `o.mode = ${val(modo)}` : "true",
    quien === "doordash" ? `(o.mode = 'delivery' and ${DD})` : quien === "ext" ? `(o.mode = 'delivery' and o.details->>'ext' is not null)`
      : quien === "equipo" ? `(o.mode = 'delivery' and o.details->>'ext' is null and not ${DD})` : "true",
    prog ? "o.scheduled_at is not null" : "true"].join(" and ");
  const ESTADOS: Record<Exclude<TabHoy, "todos">, string> = {
    pend: `(o.status = 'pending' and not ${ENC})`,
    cocina: `(o.status = 'confirmed' and o.stage is distinct from 'ready' and o.stage is distinct from 'on_the_way' and not ${ENC_FUTURO})`,
    listos: "(o.status = 'confirmed' and o.stage = 'ready')",
    camino: "(o.status = 'confirmed' and o.stage = 'on_the_way')",
    hechos: "(o.status = 'done' and (coalesce(o.done_at, o.sent_at) at time zone c.timezone)::date = (now() at time zone c.timezone)::date)",
  };
  const VENTANA = `(o.status in ('pending', 'confirmed') or o.sent_at > now() - interval '36 hours' or (o.done_at > now() - interval '36 hours' and ${ENC}))`;
  const BASE = `from operations o join users u on u.id = o.user_id join cities c on c.id = o.city_id where o.business_id = $1 and o.kind = 'order' and ${VENTANA} and not ${YA_ERA_DE_OTRO()}`;
  const cu = (await db().query<Record<"pend" | "cocina" | "listos" | "camino" | "hechos" | "todos" | "agenda" | "pend_todo" | "enc_pend" | "enc_fut" | "fog_fut", number>>(
    // nosemgrep: tolatino-sql-con-texto-interpolado — ESTADOS y BASE son fijos; wq y wf solo llevan condiciones fijas con $n (val()): la búsqueda y el modo van como parámetros, «quien» por lista fija
    `select count(*) filter (where ${ESTADOS.pend} and ${wq})::int as pend,
            count(*) filter (where ${ESTADOS.cocina} and ${wq} and ${wf})::int as cocina, count(*) filter (where ${ESTADOS.listos} and ${wq} and ${wf})::int as listos,
            count(*) filter (where ${ESTADOS.camino} and ${wq} and ${wf})::int as camino, count(*) filter (where ${ESTADOS.hechos} and ${wq} and ${wf})::int as hechos,
            count(*) filter (where ${wq} and ${wf})::int as todos,
            count(*) filter (where o.status = 'confirmed' and not ${ENC_FUTURO})::int as agenda, count(*) filter (where o.status = 'pending' and not ${ENC})::int as pend_todo,
            count(*) filter (where o.status = 'pending' and ${ENC})::int as enc_pend, count(*) filter (where ${ENC_FUTURO} and not ${DE_FOGON} and not ${DE_SEMANA})::int as enc_fut, count(*) filter (where ${ENC_FUTURO} and ${DE_FOGON})::int as fog_fut
       ${BASE}`, v)).rows[0]!;
  // La pestaña: la pedida si existe (y «todos» solo con búsqueda); si no, Por aceptar si hay, y si no la primera con algo (En cocina si no hay nada).
  const h: TabHoy = typeof op.h === "string" && (TABS_HOY as string[]).includes(op.h) || (op.h === "todos" && busca) ? (op.h as TabHoy) : busca ? "todos" : cu.pend ? "pend" : "cocina";
  // Cursor por VALORES (no por número de pedido): la clave del último pedido de la página tal como se ordenó (microsegundos desde 1970, «i» = sin
  // hora, y el id). Si ese pedido cambia de hora prometida o de pestaña entre una página y otra, la siguiente sigue justo donde quedó la anterior: no
  // repite ni salta. Empates: el id desempata en el mismo sentido que el orden. Un cursor con otra forma se ignora (página 1).
  const us = (x: string) => `coalesce(((extract(epoch from ${x}) * 1000000)::bigint)::text, 'i')`;
  const ts = (p: string) => `coalesce(timestamptz 'epoch' + ${p}::bigint * interval '1 microsecond', 'infinity'::timestamptz)`;
  const orden = h === "hechos" ? "coalesce(o.done_at, o.sent_at)" : h === "todos" ? "o.sent_at" : null;
  const K1 = "coalesce(o.respond_by, 'infinity'::timestamptz)", K2 = "coalesce(o.scheduled_at, o.ready_at, 'infinity'::timestamptz)";
  const clave = orden ? `${us(orden)} || '.' || o.id::text` : `${us("o.respond_by")} || '.' || ${us("coalesce(o.scheduled_at, o.ready_at)")} || '.' || o.id::text`;
  // Por aceptar: el filtro no la recorta (son los urgentes) y nunca se parte en páginas: el cursor no aplica ahí.
  // (`or true` y no quitarlo: así sus parámetros siguen en la consulta y Postgres sabe su tipo).
  const w = [h === "todos" ? "true" : ESTADOS[h], wq, h === "pend" ? `(${wf} or true)` : wf];
  const antes = h === "pend" || typeof op.antes !== "string" ? null : orden ? /^(\d{1,17})\.(\d{1,18})$/.exec(op.antes) : /^(\d{1,17}|i)\.(\d{1,17}|i)\.(\d{1,18})$/.exec(op.antes);
  if (antes && orden) w.push(`(${orden}, o.id) < (${ts(val(antes[1]))}, ${val(antes[2])}::bigint)`);
  else if (antes) w.push(`(${K1}, ${K2}, o.id) > (${ts(val(antes[1] === "i" ? null : antes[1]))}, ${ts(val(antes[2] === "i" ? null : antes[2]))}, ${val(antes[3])}::bigint)`);
  // Por urgencia: la hora límite para responder, luego la hora prometida. Hechos y búsqueda: lo más reciente primero. Por aceptar: todos (con un tope
  // de seguridad de 200; tras vencer() solo quedan los que siguen en su plazo).
  // COM-31 · Lo escrito por el cliente, solo con el pedido en marcha y nunca para el equipo que mira el panel (lib/lugar-pedido.ts).
  const NOTAS = soloLectura() ? "null::jsonb" : `case when o.status = 'confirmed' and ${VE_LA_NOTA("o")} then jsonb_build_object('n', nullif(btrim(o.customer_note), ''), 'l', (select coalesce(jsonb_agg(jsonb_build_object('n', l.name, 'i', l.instructions) order by l.id), '[]'::jsonb) from operation_lines l where l.operation_id = o.id and btrim(l.instructions) <> '')) end`;
  const r = await db().query<FilaDb & { drive: boolean; ext: string | null; clave: string }>(
    // nosemgrep: tolatino-sql-con-texto-interpolado — COLS, DD, clave, NOTAS, BASE, orden, K1 y K2 son fijos; w solo lleva condiciones fijas (ESTADOS por pestaña de lista fija) con $n (val(): la búsqueda, el modo y el cursor validado por regex van como parámetros); el límite es un número fijo
    `select ${COLS}, ${DD} as drive, o.details->>'ext' as ext, ${clave} as clave, ${NOTAS} as notas ${BASE} and ${w.join(" and ")}
      order by ${orden ? `${orden} desc, o.id desc` : `${K1}, ${K2}, o.id`}
      limit ${h === "pend" ? 200 : PAGINA_HOY + 1}`, v);
  const pag = r.rows.slice(0, h === "pend" ? undefined : PAGINA_HOY);
  const enMarcha = !op.vivos ? null : (await db().query<FilaDb & { drive: boolean; ext: string | null; mi: number | null; rep: string | null; falta: boolean; va0: Date | null; va1: Date | null; todo: NonNullable<FilaDb["trae"]> }>(
    `select ${COLS}, ${DD} as drive, o.details->>'ext' as ext, ${NOTAS} as notas, (o.details->'to'->>'mi')::float8 as mi, (select r.display_name from delivery_drivers r where r.id = o.driver_id) as rep, (o.mode = 'delivery' and o.status = 'confirmed' and o.stage is distinct from 'on_the_way' and o.driver_id is null and o.details->>'ext' is null and not ${DD} and not ${ENC}
              and coalesce((select who from delivery_settings where business_id = o.business_id), 'team') = 'team') as falta,
            case when o.status = 'pending' then o.sent_at when o.stage is distinct from 'ready' and o.stage is distinct from 'on_the_way' then coalesce(o.confirmed_at, o.sent_at) end as va0, case when o.status = 'pending' then o.respond_by else ${LISTO_AHORA_SQL} end as va1,
            (select jsonb_build_object('platos', coalesce(jsonb_agg(jsonb_build_object('q', l.qty, 'n', l.name) order by l.id) filter (where l.k <= 4), '[]'::jsonb), 'mas', greatest(0, count(*) - 4)) from (select y.*, row_number() over (order by y.id) as k from operation_lines y where y.operation_id = o.id) l) as todo
       ${BASE} and (${ESTADOS.pend} or ${ESTADOS.cocina} or ${ESTADOS.listos} or ${ESTADOS.camino}) order by ${K1}, ${K2}, o.id limit 200`, [negocio])).rows;
  const enCocina = [...new Set([...pag, ...(enMarcha ?? [])])].filter((x) => estado(x) === "ok").map((x) => x.number), al = op.persona ? await alergiasEnCocina(negocio, op.persona, enCocina) : null;
  const conAlergia = (f: Fila): Fila => (f.trae && al?.has(f.numero) ? { ...f, trae: { ...f.trae, peticion: al.get(f.numero)! } } : f);
  const filas: FilaHoy[] = pag.map((x) => ({ ...conAlergia(fila(x)), viaDrive: !!x.drive && drive, lleva: x.mode !== "delivery" ? null : x.drive && drive ? "doordash" as const : x.ext ? "ext" as const : "equipo" as const }));
  const vivos: FilaViva[] | undefined = enMarcha?.map((x) => ({ ...conAlergia(fila(x)), viaDrive: !!x.drive && drive,
      lleva: x.mode !== "delivery" ? null : x.drive && drive ? "doordash" as const : x.ext ? "ext" as const : "equipo" as const, mi: x.mi, rep: x.mode === "delivery" ? x.rep : null, falta: x.falta, va: x.va0 && x.va1 ? [x.va0.toISOString(), x.va1.toISOString()] : null, recoge: x.mode !== "delivery" && estado(x) === "ready" && x.listo ? hora(hm2m(x.listo)) : null, lineas: { es: platosDe(x.todo, "es", true), en: platosDe(x.todo, "en", true) } }));
  return {
    vivos, h, q: busca, modo, quien, prog, drive, filas, desde: !!antes, mas: h !== "pend" && r.rows.length > PAGINA_HOY ? pag[pag.length - 1]!.clave : null,
    cuentas: { pend: cu.pend, cocina: cu.cocina, listos: cu.listos, camino: cu.camino, hechos: cu.hechos, todos: cu.todos } as Record<TabHoy, number>,
    nPend: cu.pend_todo, nAgenda: cu.agenda, nEncPend: cu.enc_pend, nEncFuturos: cu.enc_fut, nFogFuturos: cu.fog_fut, vendido: (await vendidoHoy(negocio)).cents, // lo cerrado hoy, la misma cuenta de Cobros
  };
}

/* Panel › Clientes › Pedidos: todos, con filtro, búsqueda por nombre o número y paginación por cursor. */
export type FiltroPed = "all" | "pend" | "cur" | "done" | "no";
const FILTROS: Record<FiltroPed, string> = {
  all: "true", pend: "o.status = 'pending'", cur: "o.status = 'confirmed'", done: "o.status = 'done'", no: "o.status in ('declined', 'expired', 'cancelled')",
};
export async function pedidosLista(negocio: string, f: FiltroPed, q: string, antes: string | null) {
  await vencer({ negocio });
  const v: unknown[] = [negocio];
  const w = ["o.business_id = $1", FILTROS[f] ?? "true", `not ${YA_ERA_DE_OTRO()}`];
  const busca = q.trim().replace(/^#/, "").slice(0, 40);
  if (busca) { v.push(`%${busca.toLowerCase()}%`); w.push(`(o.number like $${v.length} or lower(coalesce(u.first_name, '') || ' ' || coalesce(u.last_name, '')) like $${v.length})`); }
  if (antes && /^\d{1,12}$/.test(antes)) { v.push(antes); w.push(`o.id < (select id from operations where number = $${v.length})`); }
  const r = await db().query<FilaDb>(
    `select ${COLS} from operations o join users u on u.id = o.user_id join cities c on c.id = o.city_id
      where o.kind = 'order' and ${w.join(" and ")} order by o.id desc limit 31`, v);
  const filas = r.rows.slice(0, 30).map(fila);
  // Cuántos hay en cada filtro (con la búsqueda aplicada), para los chips.
  const vq = busca ? [negocio, `%${busca.toLowerCase()}%`] : [negocio];
  const wq = busca ? ` and (o.number like $2 or lower(coalesce(u.first_name, '') || ' ' || coalesce(u.last_name, '')) like $2)` : "";
  const cu = (await db().query<Record<FiltroPed, number> & { pend_todo: number; total: number }>(
    `select count(*)::int as "all", count(*) filter (where ${FILTROS.pend})::int as pend, count(*) filter (where ${FILTROS.cur})::int as cur,
            count(*) filter (where ${FILTROS.done})::int as done, count(*) filter (where ${FILTROS.no})::int as "no",
            (select count(*)::int from operations o where o.business_id = $1 and o.kind = 'order' and o.status = 'pending' and not ${ENC}) as pend_todo,
            (select count(*)::int from operations where business_id = $1 and kind = 'order') as total
       from operations o join users u on u.id = o.user_id where o.business_id = $1 and o.kind = 'order' and not ${YA_ERA_DE_OTRO()}${wq}`, vq)).rows[0]!;
  return { filas, mas: r.rows.length > 30 ? filas[filas.length - 1]!.numero : null, pend: cu.pend_todo, total: cu.total,
    cuentas: { all: cu.all, pend: cu.pend, cur: cu.cur, done: cu.done, no: cu.no } as Record<FiltroPed, number> };
}

/* Panel › detalle de un pedido: cliente, prometido, pago, nota, platos, total e historial. */
export type EntregaPed = {
  to: { label: string; street: string; apt: string | null; zip: string; mi: number | null } | null; drop: { drop: string; at: string[]; note: string } | null;
  ext: string | null; seguimiento: string | null; llega: string | null;
  cerca: { zip: string; mi: number | null } | null; // sin aceptar, ya cerrado o en la vista del equipo (lib/lugar-pedido.ts): solo el código postal y las millas; to, drop y el teléfono vienen vacíos
};
export type DetallePed = Fila & {
  lineas: { id: string; q: number; name: Bi; opts: Bi[]; nota: string | null; cents: number; unidad: string | null /* por qué se cobró (0574) */ }[]; nota: string | null; listo: string; sub: number; tax: number;
  envio: number; propina: number; entrega: EntregaPed | null; telCliente: string | null;
  servicio: number; // BO · cargo de servicio + pedido pequeño que pagó el cliente: es de To'Latino, no del negocio (no llega en el pago del martes)
  cupon: { code: string; cents: number } | null; // 9n-21 · el cupón para seguidores que usó el cliente (lo pone el negocio)
  tl: { t: Bi; at: string; cobro?: true /* habla del cobro de la tarjeta: solo para quien lleva Cobros (sinLoDeCobros) */ }[];
  drive: import("./drive-panel").DriveVista | null; driveAntes: { nota: Bi; siempre: boolean } | null; driveNo: Bi | null; // 9dd-4 · por qué no va con DoorDash · 9dd-6 · «Lo lleva DoorDash» y la nota de antes de aceptar (null con «reparto.drive» apagado)
  sinCobro: import("./pedido-sin-cobro").SinCobroPed | null; // 25 dic · la tarjeta ya no se deja cobrar: hasta cuándo se espera otra y qué puede decidir
  pago: PagoVista | null; // tarjeta en la app (retenido, cobrado, liberado, devuelto)
  repartidor: { id: string; nombre: string } | null; equipo: boolean; // delivery con «Mi equipo»: quién lo lleva
  // BX · el negocio lo canceló ya aceptado: el motivo (lib/pedido-cancelar-comun.ts) y lo que DE VERDAD pasó con el dinero (leído de la base, no lo decidido):
  // efectivo · hecha (devuelto) · en_camino (devolución pendiente) · fallida · liberada (retención soltada) · retenida (sin soltar todavía).
  rechazo: { m: string; t: string | null } | null; // por qué lo rechazó, si lo dijo
  cxNeg: { m: string; t: string | null; dinero: "efectivo" | "hecha" | "en_camino" | "fallida" | "liberada" | "retenida" | "" /* sin Cobros: no se dice (sinLoDeCobros) */; monto?: number } | null; // monto: solo en un encargo que no se entregó (P-2b)
  noEntrega: import("./encargo-no-entregado").VistaNoEntrega | null; // P-2b y A-1 · en camino: cuánto vuelve si no se pudo entregar
  fogon: { venta: string; dia: string; pasado: boolean; total: number } | null; // F-3 · de una venta con fecha, para recoger y sin marcar: pasado = su día ya pasó y se dice qué pasó con él
  medida: import("./medida-panel").EntregaMedidaP | null; // C-7c · un pastel a la medida para recoger: se entrega con su código
  otraHora: TardePanel | null; sinRecoger: SinRecoger | null; cierreTarde: CierreTarde | null; // S-89
  tarde: boolean; // A-1 · lleva en camino más que su plazo
  sinQuien: "apagada" | "sin_repartidor" | null; // P-2b · un encargo con entrega por aceptar y hoy nadie que lo lleve
  masMin: import("./pedido-minutos-comun").MasMin | null; // C-4a · «Más minutos»: cuántos lleva y hasta cuántos (null = no se le pueden pedir)
  enCuanto: import("./pedido-minutos-comun").EnCuanto | null; // panel nuevo · «¿En cuánto está listo?» antes de aceptar (null = ya tiene su hora)
  personal: Array<import("./encargos").Personalizado>; // P-2 · lo que pidió el cliente en un encargo (texto y foto), por línea (lineas[].id)
  resena: import("./resena-pedir").EstadoPedir | null; // 9n-2 · «Pedir reseña» (solo en un pedido entregado)
  // 9n · El código de recogida (solo el negocio lo ve), la prueba de la entrega, la oferta abierta y los mensajes del repartidor al cliente.
  rep9n: { recogida: string | null; recogido: boolean; pideRec: boolean; pidePrueba: boolean; prueba: string[]; foto: string | null; oferta: { seg: number; a: string | null; rechazos: number } | null; mensajes: number } | null;
};
/* BX · Lo que de verdad pasó con el dinero de un pedido que el negocio canceló ya aceptado (el cobro y sus devoluciones, de la base). */
async function dineroCxNeg(opId: string): Promise<"efectivo" | "hecha" | "en_camino" | "fallida" | "liberada" | "retenida"> {
  const p = (await qAcceso<{ st: string; amt: number; ref: number; pend: boolean; fallo: boolean }>({ sistema: "pedidos" }, 
    `select p.status as st, p.amount_cents as amt, p.refunded_cents as ref,
            exists (select 1 from refunds r where r.payment_id = p.id and r.status = 'pending') as pend,
            exists (select 1 from refunds r where r.payment_id = p.id and r.status = 'failed') as fallo
       from payments p where p.operation_id = $1::bigint and p.kind = 'full' order by p.id desc limit 1`, [opId])).rows[0];
  if (!p) return "efectivo";
  if (p.st === "released") return "liberada";
  if (p.st === "held") return "retenida";
  if (p.st === "refunded" || (p.amt > 0 && p.ref >= p.amt)) return "hecha";
  // R3 · «En camino» solo con una devolución pendiente de verdad. Cobro capturado sin devolución, cobro fallido o cualquier otro caso: lo revisa el equipo.
  if (p.pend) return "en_camino";
  return "fallida";
}
/* P-2b · Un encargo que no se entregó: su devolución puede ser de una parte (el envío y la propina se quedan). Lo que dice sale de su llave. */
async function dineroNoEntrega(opId: string): Promise<{ dinero: "hecha" | "en_camino" | "fallida"; monto: number }> {
  const d = await (await import("./encargo-no-entregado")).comoQuedo(opId);
  return { dinero: d.e === "fallida" || d.e === "en_camino" ? d.e : "hecha", monto: d.monto };
}
/* 25 dic · Lo que del cobro no le toca a quien no lleva Cobros no sale del servidor: ni la tarjeta, ni lo retenido o devuelto, ni la comisión, ni cuánto se cobraría en persona o volvería si no se entrega, ni qué pasó con la devolución, ni los renglones del historial que lo cuentan. El estado sí: con él se frena la entrega. */
const COBRO_EN_HISTORIAL = (kind: string, n: Bi | null) => /^(payment|refund|dispute|card)_?|^alc_dinero$/.test(kind) || /\$\s?\d|stripe|tarjeta|banco/i.test(n?.es ?? "");
/* Con el pedido en pie, «sin confirmar» es lo único del pago que le toca a quien lo prepara: no lo entregues todavía. Retenido, devuelto o soltado no se le dice. */
const porConfirmar = (x: DetallePed) => ["ok", "ready", "out", "done"].includes(x.st) && ["held", "failed"].includes(x.pago?.estado ?? "");
export function sinLoDeCobros(x: DetallePed): DetallePed {
  return { ...x, tl: x.tl.filter((e) => !e.cobro), pago: x.pago && { ...x.pago, id: "", monto: 0, devuelto: 0, banco: 0, disputa: false, marca: null, ultimos4: null, estado: porConfirmar(x) ? x.pago.estado : "nodicho" }, sinCobro: x.sinCobro && { ...x.sinCobro, enPersona: 0 }, cierreTarde: x.cierreTarde && { ...x.cierreTarde, dinero: { es: "", en: "" } }, cxNeg: x.cxNeg && { m: x.cxNeg.m, t: x.cxNeg.t, dinero: "" }, noEntrega: null,
    drive: x.drive && driveSinCobros(x.drive), driveAntes: x.driveAntes && { ...x.driveAntes, nota: { es: "", en: "" } } };
}
export type QuedaPed = { cobrado: number; dev: number; serv: number; com: number; neto: number };
/* 28 dic (LU) · De un pedido pagado con tarjeta: lo cobrado, lo devuelto, los cargos de To'Latino, la comisión y lo que le queda al negocio. La misma regla de Cobros (QUEDA), así que
   cobrado - dev - serv - com = neto. Solo la pide quien lleva Cobros (guardián recorteDeCobros). */
export async function quedaDelPedido(negocio: string, numero: string): Promise<QuedaPed | null> {
  if (!/^\d{1,12}$/.test(numero)) return null;
  return (await qAcceso<QuedaPed>({ negocio }, `select p.amount_cents as cobrado, k.dev, k.serv, k.com, k.neto from operations o join payments p on p.operation_id = o.id and p.kind = 'full' cross join ${QUEDA("p")} k
      where o.business_id = $1 and o.number = $2 and o.kind = 'order' and p.status not in ('released', 'failed') and not ${YA_ERA_DE_OTRO()} order by p.id desc limit 1`, [negocio, numero])).rows[0] ?? null;
}
export async function pedidoNegocio(negocio: string, numero: string, soloVer = false): Promise<DetallePed | null> { // soloVer: To'Latino mirando el panel, sin la dirección ni el teléfono del cliente
  if (!/^\d{1,12}$/.test(numero)) return null;
  await vencer({ negocio, numero });
  if (await yaEraDeOtro(negocio, numero)) return null;
  const VE = soloVer ? "false" : VE_AL_CLIENTE("o"); // lib/lugar-pedido.ts
  const VT = soloVer ? "false" : VE_TELEFONO("o"); // lib/ve-telefono.ts
  const r = await db().query<FilaDb & { id: string; ve: boolean; ve_nota: boolean; customer_note: string | null; subtotal_cents: number; tax_cents: number; delivery_cents: number; tip_cents: number; discount_cents: number; cargos_app: number; cupon: string | null;
    details: { to?: EntregaPed["to"]; drop?: EntregaPed["drop"]; ext?: string | null; tracking?: string | null; eta?: { d1: number; d2: number }; cxNeg?: { m: string; t: string | null } }; phone: string | null; rid: string | null; rnombre: string | null; equipo: boolean }>(
    `select ${COLS}, o.id::text, case when ${soloVer ? "false" : VE_LA_NOTA("o")} then o.customer_note end as customer_note, ${soloVer ? "false" : VE_LA_NOTA("o")} as ve_nota, o.subtotal_cents, o.tax_cents, o.delivery_cents - ${recogerQuitaSql("o", "envio")} as delivery_cents, o.tip_cents - ${recogerQuitaSql("o", "propina")} as tip_cents, o.discount_cents, ${cargosAppSql("o")} as cargos_app, (select bp.coupon_code from business_posts bp where bp.id = o.coupon_post_id) as cupon,
            ${DETALLES_PARA_NEGOCIO("o", VE)} as details, case when ${VT} then u.phone end as phone, ${VE} as ve,
            o.driver_id::text as rid, (select display_name from delivery_drivers where id = o.driver_id) as rnombre,
            coalesce((select who from delivery_settings where business_id = o.business_id), 'team') = 'team' as equipo
       from operations o join users u on u.id = o.user_id join cities c on c.id = o.city_id
      where o.business_id = $1 and o.number = $2 and o.kind = 'order'`, [negocio, numero]);
  const o = r.rows[0];
  if (!o) return null;
  const [ls, ev] = await Promise.all([
    db().query<{ id: string; q: number; name: Bi; options: { o: Bi }[]; instructions: string | null; total: number; unit: string | null }>(
      `select id::text, qty as q, name, options, case when $2::boolean then instructions end as instructions, unit, line_total_cents as total from operation_lines where operation_id = $1 order by operation_lines.id`, [o.id, o.ve_nota]),
    db().query<{ kind: string; actor: string; at: string; quien: string | null; note: Bi | null }>(
      `select e.kind, e.actor, to_char(e.at at time zone c.timezone, 'HH24:MI') as at, e.note,
              case when e.actor in ('member', 'business') then (select coalesce(nullif(u.first_name, ''), 'Alguien') from users u where u.id = uuid_o_nulo(e.actor_id)) end as quien
         from operation_events e join operations o on o.id = e.operation_id join cities c on c.id = o.city_id
        where e.operation_id = $1 order by e.at, e.id`, [o.id]),
  ]);
  const recorta = o.mode === "delivery" && !o.ve; // la base ya la mandó sin calle
  const pago = await pagoDe(o.id, { negocio });
  const rep9n = o.mode === "delivery" ? await (async () => {
    const k = (await qAcceso<{ recogida: string | null; recogido: boolean; pide_rec: boolean; pide_prueba: boolean; prueba: string[] | null; foto: string | null; mensajes: number }>({ negocio }, 
      `select dc.recogida, dc.recogido_at is not null as recogido, coalesce(s.pickup_code, false) as pide_rec, coalesce(s.proof, false) as pide_prueba,
              (select array_agg(p.kind order by p.kind) from delivery_proofs p where p.operation_id = o.id) as prueba,
              (select p.media_id::text from delivery_proofs p where p.operation_id = o.id and p.kind = 'foto') as foto,
              (select count(*)::int from delivery_messages m where m.operation_id = o.id) as mensajes
         from operations o left join delivery_codes dc on dc.operation_id = o.id left join delivery_settings s on s.business_id = o.business_id where o.id = $1::bigint`, [o.id])).rows[0];
    const of = o.status === "confirmed" && !o.rid ? await (await import("./repartidor-ofertas")).ofertaDe(negocio, numero) : null;
    return { recogida: k?.pide_rec && o.status === "confirmed" ? k.recogida : null, recogido: !!k?.recogido, pideRec: !!k?.pide_rec, pidePrueba: !!k?.pide_prueba, prueba: k?.prueba ?? [], foto: k?.foto ?? null,
      oferta: of ? { seg: of.seg, a: of.a, rechazos: of.rechazos } : null, mensajes: k?.mensajes ?? 0 };
  })() : null;
  // La nota de uno cancelado porque no se pudo cobrar se escribió para quien pidió («tu tarjeta»): aquí la lee el negocio.
  if (o.cxr === "sin_pago") for (const e of ev.rows) if (e.note) e.note = { es: e.note.es.replace("cobrar tu tarjeta", "cobrar la tarjeta"), en: e.note.en.replace("Your card", "The card") };
  const T: Record<string, (q: string | null) => Bi> = {
    sent: () => ({ es: "Llegó por To’Latino", en: "Came in through To’Latino" }),
    accepted: (q) => (q ? { es: `Aceptado por ${q}`, en: `Accepted by ${q}` } : { es: "Aceptado al instante", en: "Accepted instantly" }),
    declined: (q) => ({ es: `Rechazado${q ? ` por ${q}` : ""}`, en: `Declined${q ? ` by ${q}` : ""}` }),
    ready: (q) => (o.mode === "delivery" ? { es: `Listo para llevar${q ? ` · ${q}` : ""}`, en: `Ready to deliver${q ? ` · ${q}` : ""}` } : { es: `Listo para recoger${q ? ` · ${q}` : ""}`, en: `Ready for pickup${q ? ` · ${q}` : ""}` }),
    on_the_way: (q) => ({ es: `Salió en camino${q ? ` · ${q}` : ""}`, en: `Out for delivery${q ? ` · ${q}` : ""}` }),
    delivered: (q) => (pago ? { es: `Entregado${q ? ` · ${q}` : ""}`, en: `Delivered${q ? ` · ${q}` : ""}` } : { es: `Entregado · cobrado en efectivo${q ? ` · ${q}` : ""}`, en: `Delivered · paid in cash${q ? ` · ${q}` : ""}` }),
    pickup_switch: () => ({ es: "El cliente pasó a recogerlo", en: "The client switched to pickup" }),
    en_persona: (q) => ({ es: `La tarjeta no se dejó cobrar: se paga en persona${q ? ` · ${q}` : ""}`, en: `The card could not be charged: paid in person${q ? ` · ${q}` : ""}` }),
    otra_tarjeta: () => ({ es: "El cliente pagó con otra tarjeta", en: "The client paid with another card" }),
    tracking: (q) => ({ es: `Enlace de seguimiento${q ? ` · ${q}` : ""}`, en: `Tracking link${q ? ` · ${q}` : ""}` }),
    driver_unassigned: (q) => ({ es: `Sin repartidor${q ? ` · ${q}` : ""}`, en: `Driver removed${q ? ` · ${q}` : ""}` }),
    not_collected: (q) => (q ? { es: `Nadie lo recogió · ${q}`, en: `Nobody picked it up · ${q}` } : { es: "Se cerró solo: nadie lo recogió", en: "Closed automatically: nobody picked it up" }),
    not_delivered: (q) => ({ es: `No se pudo entregar${q ? ` · ${q}` : ""}`, en: `Could not deliver${q ? ` · ${q}` : ""}` }),
    picked_up: (q) => (pago ? { es: `Entregado${q ? ` · ${q}` : ""}`, en: `Delivered${q ? ` · ${q}` : ""}` } : { es: `Entregado · pagó en el local${q ? ` · ${q}` : ""}`, en: `Delivered · paid at the store${q ? ` · ${q}` : ""}` }),
    expired: () => SIN_CONTESTAR,
    cancelled: (q) => (q ? { es: `Cancelado por ${q}`, en: `Cancelled by ${q}` } : { es: "Lo canceló el cliente", en: "Cancelled by the client" }),
  };
  return {
    ...fila(o), nota: o.customer_note, listo: (o.programado ?? o.listo) ? hora(hm2m((o.programado ?? o.listo)!)) : "—", sub: o.subtotal_cents, tax: o.tax_cents, envio: o.delivery_cents, propina: o.tip_cents, servicio: o.cargos_app, cupon: o.discount_cents > 0 ? { code: o.cupon ?? "", cents: o.discount_cents } : null,
    // El teléfono del cliente solo en delivery (para avisar al llegar).
    telCliente: o.mode === "delivery" ? o.phone : null,
    entrega: o.mode === "delivery" ? { cerca: recorta && o.details?.to?.zip ? { zip: o.details.to.zip, mi: o.details.to.mi ?? null } : null, to: o.details?.to?.street && !recorta ? o.details.to : null, // al borrar la cuenta, la calle sale de details.to: sin calle, sin dirección
      drop: recorta ? null : o.details?.drop ?? null, ext: o.details?.ext ?? null, seguimiento: o.details?.tracking ?? null,
      llega: o.details?.eta ? `${hora(o.details.eta.d1)}–${hora(o.details.eta.d2)}` : null } : null,
    lineas: ls.rows.map((l) => ({ id: l.id, q: l.q, name: l.name, opts: (Array.isArray(l.options) ? l.options : []).map((x) => x.o), nota: soloVer ? null : l.instructions, cents: l.total, unidad: l.unit })),
    tl: ev.rows.map((e) => ({ t: e.kind === "cancelled" && e.note && (e.actor === "system" || esMotivoTarde(o.cxr)) || e.kind === "delivered" && !pago && e.note ? e.note /* JW · cuánto le dieron, qué es del negocio y si faltó: el corte manda a mirarlo aquí */ : (T[e.kind] ?? (() => (soloVer ? { es: "Actualización", en: "Update" } : e.note ?? { es: e.kind, en: e.kind })))(e.quien), at: hora(hm2m(e.at)), ...(!T[e.kind] && COBRO_EN_HISTORIAL(e.kind, e.note) ? { cobro: true as const } : {}) })),
    pago, sinCobro: pago?.estado === "failed" && o.status === "confirmed" ? await (await import("./pedido-sin-cobro")).sinCobroDe(negocio, o.id).then((s) => s && { ...s, hasta: s.hasta && hora(hm2m(s.hasta)) }) : null, repartidor: o.rid && o.rnombre ? { id: o.rid, nombre: o.rnombre } : null, equipo: o.equipo, rep9n,
    rechazo: o.status === "declined" && o.details?.cxNeg ? { m: String(o.details.cxNeg.m), t: o.details.cxNeg.t ?? null } : null,
    cxNeg: o.status === "cancelled" && o.cancelled_by === "business" && o.details?.cxNeg ? { m: String(o.details.cxNeg.m), t: o.details.cxNeg.t ?? null, ...(esNoEntrega(o.details.cxNeg.m) ? await dineroNoEntrega(o.id) : { dinero: await dineroCxNeg(o.id) }) } : null,
    noEntrega: o.mode === "delivery" && o.status === "confirmed" && o.stage === "on_the_way" ? await (await import("./encargo-no-entregado")).vistaNoEntrega(o.id, negocio) : null,
    tarde: o.mode === "delivery" && o.status === "confirmed" && o.stage === "on_the_way" ? await (await import("./entrega-tarde")).vaTarde(negocio, o.id) : false,
    fogon: o.enc?.c === "fogon" && o.mode !== "delivery" && o.status === "confirmed" ? await (await import("./fogon-panel-lee")).fogonDelPedido(negocio, o.id) : null,
    medida: (o.enc?.c === "encargo" || o.enc?.c === "semana") && o.mode === "pickup" && o.status === "confirmed" ? await (await import("./medida-panel")).entregaMedida(o.id) : null,
    ...(await (async () => { const T = await import("./pedido-tarde"); // S-89
      return { otraHora: o.status === "confirmed" ? await T.tardeDelPanel(negocio, numero) : null, sinRecoger: o.status === "confirmed" && o.stage === "ready" ? await T.sinRecogerDelPanel(negocio, numero) : null,
        cierreTarde: o.status === "cancelled" ? (await T.cierreTarde({ negocio }, numero))?.negocio ?? null : null }; })()),
    sinQuien: o.enc && o.mode === "delivery" && o.status === "pending" ? await (await import("./encargo-no-entregado")).sinQuienLoLleve(negocio) : null,
    ...(o.mode === "delivery" ? await (async () => { const P = await import("./drive-panel"); return { drive: await P.driveDePedido(negocio, numero), driveAntes: o.status === "pending" ? await P.driveAntesDeAceptar(negocio, numero) : null, driveNo: await P.drivePorQueNo(negocio, numero) }; })() : { drive: null, driveAntes: null, driveNo: null }),
    enCuanto: o.status === "pending" && !o.enc && !soloVer ? await (await import("./pedido-minutos")).enCuantoDe(negocio, o.id) : null,
    masMin: o.status === "confirmed" && !o.enc ? await (await import("./pedido-minutos")).masMinDe(negocio, o.id) : null,
    personal: o.enc ? await (await import("./encargos")).leerPersonalizado(o.id, { negocio }) : [],
    resena: o.status === "done" ? await (await import("./resena-pedir")).estadoPedirResena(negocio, numero) : null,
  };

}

/* ── Lo que cambia el estado ── */
export type Paso = "aceptar" | "rechazar" | "listo" | "encamino" | "entregado";
const DESDE: Record<Paso, { status: string[]; stage?: (string | null)[]; mode?: string }> = {
  aceptar: { status: ["pending"] }, rechazar: { status: ["pending"] },
  listo: { status: ["confirmed"], stage: ["accepted", "preparing"], mode: "pickup" }, encamino: { status: ["confirmed"], stage: ["accepted", "preparing", "ready"], mode: "delivery" },
  entregado: { status: ["confirmed"] },
};
/* cobro (P-2): al aceptar un encargo, si ya se cobró, quedó pendiente o se paga en efectivo. devolucion: lo que pasó con el dinero al cancelar uno. */
export type ResPaso = { ok: true; soltada?: import("./devolucion-cancelar").SoltadaVista; cobro?: "cobrado" | "pendiente" | "efectivo"; devolucion?: import("./devolucion-cancelar").DevCancelar } | { ok: false; msg: Bi; codigo?: "pide" | "agotado" };
export type Recoge = { codigo?: string | null; identificacion?: boolean };
/* C-6 · peticion: quien toca «Aceptar» lo hace desde la petición de alergia, que tiene delante. cliente: quien pidió aprueba el cambio que le propuso el negocio (solo vale para aceptar
   y solo si hay un cambio esperándolo). */
export async function cambiarPaso(negocio: string, numero: string, paso: Paso, actorId: string, alGuardar?: AlGuardar, x: { peticion?: boolean; cliente?: boolean; motivo?: { m: string; t: string | null } | null; recoge?: Recoge /* F-2 · el código o la identificación, al entregar uno del Fogón */; min?: number /* en cuánto está listo, al aceptar */ } = {}): Promise<ResPaso> {
  if (!/^\d{1,12}$/.test(numero) || !DESDE[paso]) return { ok: false, msg: { es: "Ese pedido no existe.", en: "That order does not exist." } };
  await vencer({ negocio, numero });
  // P-2 · Un encargo con el cobro pendiente se cobra antes de entregarlo; si no se deja, no se entrega (abajo, con el candado).
  if (paso === "entregado" || paso === "encamino") await (await import("./encargos-ciclo")).cobrarAntesDeEntregar(negocio, numero);
  // 25 dic (dinero) · Con un «no» claro del banco no sale ni se entrega (pedido-sin-cobro.ts); lo que ya va en camino se termina.
  if (paso === "entregado" || paso === "encamino") { const m = await (await import("./pedido-sin-cobro")).noSaleSinCobro({ negocio, numero }); if (m) return { ok: false, msg: m }; }
  // S-89 · Con DoorDash pedido, «Listo» también vale en un delivery del día: dice que la comida ya espera al Dasher (si él tarda, no es del negocio).
  let clase: ClaseEncargo = "encargo"; // F-1 · con qué palabra se dice
  return txAuditada(alGuardar, async (c) => {
    const o = (await c.query<{ id: string; status: string; stage: string | null; vivo: boolean; mode: string; alcohol: boolean; drive: boolean; enc: { clase: ClaseEncargo; listo: boolean; dia: boolean } | null }>(
      `select id::text, status, stage, (status <> 'pending' or respond_by > clock_timestamp()) as vivo, coalesce(mode, 'pickup') as mode, alcohol, exists (select 1 from drive_deliveries dd where dd.operation_id = operations.id and dd.status not in ('delivered', 'returned', 'cancelled', 'quote_rejected')) as drive,
              (select jsonb_build_object('clase', e.clase, 'listo', clock_timestamp() >= e.prep_from, 'dia', (clock_timestamp() at time zone c.timezone)::date >= e.fecha)
                 from operation_encargos e join cities c on c.id = e.city_id where e.operation_id = operations.id) as enc from operations where business_id = $1 and number = $2 and kind = 'order' for update`, [negocio, numero])).rows[0];
    if (!o) return { ok: false, msg: { es: "Ese pedido no existe.", en: "That order does not exist." } };
    const d = DESDE[paso];
    if (!d.status.includes(o.status) || (d.stage && !d.stage.includes(o.stage)) || (d.mode && d.mode !== o.mode && !((o.enc || o.drive) && paso === "listo")) || !o.vivo) {
      const ya = o.status === "cancelled" ? { es: "El cliente ya lo canceló.", en: "The client already cancelled it." }
        : o.status === "expired" && o.enc ? deClase({ es: "No se contestó a tiempo: el encargo se liberó.", en: "It was not answered in time: the special order was released." }, o.enc.clase)
        : o.status === "expired" ? { es: "Se pasó la hora de contestar: el pedido se liberó.", en: "The time to answer passed: the order was released." }
          : { es: "Este pedido ya cambió. Actualiza la pantalla.", en: "This order already changed. Refresh the screen." };
      return { ok: false, msg: ya };
    }
    // P-2 · Un encargo no se marca antes de tiempo: «Listo» desde que empieza su preparación y «Entregado» desde su día, con el reloj del negocio.
    if (o.enc && paso === "listo" && !o.enc.listo) return { ok: false, msg: deClase({ es: "Es un encargo para otro día: su preparación todavía no empieza.", en: "This special order is for another day: its preparation has not started." }, o.enc.clase) };
    if (o.enc && paso === "entregado" && !o.enc.dia) return { ok: false, msg: deClase({ es: "Es un encargo para otro día: se entrega en su fecha.", en: "This special order is for another day: hand it over on its date." }, o.enc.clase) };
    if (o.enc && paso === "entregado" && await (await import("./encargos-ciclo")).sigueSinCobrar(c, o.id)) return { ok: false, msg: { es: "El pago no está confirmado: todavía no lo entregues. Prueba de nuevo en un momento o escríbenos.", en: "The payment is not confirmed: do not hand it over yet. Try again in a moment or contact us." } };
    // F-2 · Lo que se compró en una venta con fecha se entrega con su código o su identificación (la base lo repite: operations_fogon_recoge).
    if (o.enc && paso === "entregado" && o.mode === "pickup" && (o.enc.clase === "fogon" || (await c.query<{ si: boolean }>(`select medida_de($1::bigint) or semana_de($1::bigint) or camion_de($1::bigint) as si`, [o.id])).rows[0]?.si)) { const m = await (await import("./fogon-recoge")).recogerConCodigo(c, o.id, x.recoge); if (m) return m; }
    // P-2b · Un encargo con entrega sale y se entrega en su día, «Listo» y cobrado: lo mismo que contesta la base al repartidor (encargo-salida).
    if (o.enc && o.mode === "delivery" && (paso === "encamino" || paso === "entregado")) { const m = await (await import("./encargo-salida")).motivoSalida(c, o.id); if (m) return { ok: false, msg: m }; }
    // 9al-6 · «Lo recogió» / «Entregado» de un pedido con alcohol: con la identificación revisada «ok» (en el mostrador, con el pedido listo; a domicilio, la
    // del repartidor asignado, en la puerta), en esta misma transacción (alcohol_entrega_motivo). El disparador operations_alcohol_entregado lo repite.
    if (paso === "entregado" && o.alcohol) {
      if (o.mode === "pickup" && o.stage !== "ready") return { ok: false, msg: { es: "Este pedido lleva alcohol: márcalo listo y revisa la identificación antes de entregarlo.", en: "This order has alcohol: mark it ready and check the ID before handing it over." } };
      const m = await (await import("./alcohol-entrega")).motivoEntrega(c, o.id);
      if (m) return { ok: false, msg: m };
    }
    // 31 dic · «¿En cuánto está listo?»: con el pedido bloqueado y antes de aceptarlo; si no vale, no se acepta. El tiempo lo escoge el negocio, nunca el cliente que aprueba un cambio.
    if (x.min !== undefined) {
      const m = paso !== "aceptar" || x.cliente ? { es: "Este pedido ya cambió. Actualiza la pantalla.", en: "This order already changed. Refresh the screen." } : await (await import("./pedido-minutos")).listoEn(c, o.id, x.min);
      if (m) return { ok: false, msg: m };
    }
    // C-6 · La petición de alergia se contesta con el pedido, en esta transacción: entran los dos pasos o ninguno. Sin contestarla, «Aceptar» no acepta (la base lo repite).
    if (paso === "aceptar" || paso === "rechazar") {
      const espera = await alergiaEspera(c, o.id);
      if (x.cliente && (paso !== "aceptar" || espera !== "cliente")) return { ok: false, msg: { es: "Este pedido ya cambió. Actualiza la pantalla.", en: "This order already changed. Refresh the screen." } };
      if (paso === "aceptar" && espera === "cliente" && !x.cliente) return { ok: false, msg: { es: "Propusiste un cambio: espera a que el cliente lo apruebe.", en: "You suggested a change: wait for the client to approve it." } };
      if (paso === "aceptar" && espera === "negocio" && !x.peticion) return { ok: false, msg: CONTESTA };
      if (espera === "negocio" || x.cliente) {
        const p = await responderPeticion(c, { opId: o.id, respuesta: paso === "aceptar" ? "aceptada" : "rechazada", por: x.cliente ? { usuario: actorId } : { negocio, persona: actorId } });
        if (!p.ok) return p;
      }
    }
    const set = {
      aceptar: `status = 'confirmed', stage = '${o.enc ? "accepted" : "preparing"}', answered_at = now(), confirmed_at = now()`,
      rechazar: `status = 'declined', answered_at = now()`,
      listo: `stage = 'ready'`,
      encamino: `stage = 'on_the_way'`,
      entregado: o.mode === "delivery" ? `status = 'done', stage = 'delivered', done_at = now()` : `status = 'done', stage = 'picked_up', done_at = now()`,
    }[paso];
    // 9n · Un delivery con repartidor de un negocio que pide prueba: el negocio lo puede cerrar él mismo (se queda sin batería, lo entregó en
    // el local…) y la prueba queda con SU nombre («negocio»); la base exige una prueba (trigger operations_prueba). P-2b · Un encargo con entrega la lleva siempre.
    if (paso === "entregado" && o.mode === "delivery")
      await c.query(`insert into delivery_proofs (operation_id, city_id, kind, actor_id)
                     select o.id, o.city_id, 'negocio', $2 from operations o left join delivery_settings s on s.business_id = o.business_id
                      where o.id = $1::bigint and (o.driver_id is not null and s.proof or exists (select 1 from operation_encargos e where e.operation_id = o.id)) and not exists (select 1 from delivery_proofs p where p.operation_id = o.id)
                     on conflict (operation_id, kind) do nothing`, [o.id, actorId]);
    await c.query(`update operations set ${set}, updated_at = now() where id = $1`, [o.id]);
    // Por qué no pudo (dueno-7): el mismo lugar y la misma lista que al cancelar uno aceptado; el cliente lo lee en su aviso y en su pedido.
    if (paso === "rechazar" && x.motivo) await c.query(`update operations set details = details || jsonb_build_object('cxNeg', jsonb_build_object('m', $2::text, 't', $3::text)) where id = $1::bigint and kind = 'order'`, [o.id, x.motivo.m, x.motivo.t]);
    if (paso === "rechazar") await devolver(c, o.id);
    if (paso === "rechazar" && !o.enc) await seDebe(c, { opId: o.id, idem: llaveSalida(numero), motivo: { es: "El negocio rechazó el pedido", en: "The business declined the order" }, por: "business", actorId: null });
    const kind = { aceptar: "accepted", rechazar: "declined", listo: "ready", encamino: "on_the_way", entregado: o.mode === "delivery" ? "delivered" : "picked_up" }[paso];
    await c.query(`insert into operation_events (operation_id, kind, actor, actor_id) values ($1, $2, $4, $3)`, [o.id, kind, actorId, x.cliente ? "user" : "member"]);
    clase = o.enc?.clase ?? "encargo";
    return { ok: true, op: o.id, enc: !!o.enc } as const;
  }).catch((e: unknown) => {
    // Decisión DE · Al aceptar, la base exige a las dos partes (operations_partes); no se cobró nada: la retención se suelta al vencer su plazo.
    const msg = textoParteFuera(e, "negocio");
    if (msg) return { ok: false as const, msg };
    const al = errorAlergia(e);
    if (al) return { ok: false as const, msg: al };
    // 0829 · Un repartidor dice que ya cobró este pedido: primero se decide (lo impide la base; aquí se dice).
    if ((e as { hint?: string })?.hint === "cobro_abierto") return { ok: false as const, msg: COBRO_ABIERTO };
    throw e;
  }).then(async (r) => {
    // P-2 · Aceptar un encargo: cobra, avisa con su fecha y, si la tarjeta dice que no, el encargo no queda aceptado.
    if (r.ok && "op" in r && r.enc && paso === "aceptar") {
      const e = await (await import("./encargos-ciclo")).terminarAceptar(r.op as string);
      const NO_COBRO = { msg: { es: "La tarjeta del cliente no se dejó cobrar: el encargo no quedó aceptado. Ya se le avisó para que lo haga otra vez con otra tarjeta.", en: "The client’s card could not be charged: the special order was not accepted. They were told so they can place it again with another card." }, neutro: { es: "El encargo no quedó aceptado; el cliente ya lo sabe.", en: "The special order was not accepted; the client already knows." } /* sin Cobros */ };
      if (e === "rechazada") return { ok: false as const, msg: deClase(NO_COBRO.msg, clase), neutro: deClase(NO_COBRO.neutro, clase) };
      return e === "cancelado" ? { ok: false as const, msg: { es: "El cliente ya lo canceló.", en: "The client already cancelled it." } } : { ok: true as const, cobro: e };
    }
    // La tarjeta: se cobra al aceptar; se libera si se rechaza (después de guardar el paso, fuera de la transacción).
    if (r.ok && "op" in r && paso === "aceptar") await cobrarOperacion(r.op as string);
    // 26 nov (LAUNCH (2)) · La que no se soltó o que Stripe ya había cobrado: soltada (devolucion-cancelar › vistaSoltada); el panel lo dice con notaAlSoltar.
    // S-82 · Soltar o devolver, lo que toque, lo hace la función común; el aviso al cliente (acciones-pedidos › avisarPedido) dice lo que de verdad pasó.
    const sol = r.ok && "op" in r && paso === "rechazar" ? vistaSoltada(r.enc ? await (await import("./encargos")).devolverEncargo(r.op as string, null) : (await saldar(llaveSalida(numero)))[0]) : undefined;
    if (sol) return { ok: true as const, soltada: sol };
    if (r.ok && "op" in r && paso === "entregado") await (await import("./correo/recibos")).reciboPedido(r.op as string); // 2q: recibo por correo
    if (r.ok && "op" in r && paso === "entregado") await (await import("./avisos")).avisarEntregado(r.op as string); // 9l: «Tu pedido llegó»
    return r.ok ? { ok: true as const } : r;
  });
}

/* Con una app externa (DoorDash, Uber Eats…): el enlace de seguimiento que pega el negocio; el cliente lo ve en su pedido. */
export async function guardarSeguimiento(negocio: string, numero: string, url: string, actorId: string, alGuardar?: AlGuardar): Promise<ResPaso> {
  const u = String(url ?? "").trim().slice(0, 300);
  let ok = false;
  try { const x = new URL(u); ok = x.protocol === "https:" && !!x.hostname; } catch { ok = false; }
  if (!ok) return { ok: false, msg: { es: "Pega el enlace completo (empieza con https://).", en: "Paste the full link (starts with https://)." } };
  return txAuditada(alGuardar, async (c) => {
    const o = (await c.query<{ id: string }>(
      `select id::text from operations where business_id = $1 and number = $2 and kind = 'order' and mode = 'delivery' and status = 'confirmed' for update`, [negocio, numero])).rows[0];
    if (!o) return { ok: false, msg: { es: "Este pedido ya cambió. Actualiza la pantalla.", en: "This order already changed. Refresh the screen." } };
    await c.query(`update operations set details = details || jsonb_build_object('tracking', $2::text), updated_at = now() where id = $1`, [o.id, u]);
    await c.query(`insert into operation_events (operation_id, kind, actor, actor_id) values ($1, 'tracking', 'member', $2)`, [o.id, actorId]);
    return { ok: true } as const;
  });
}

/* El cliente cancela gratis mientras el negocio no lo acepta. */
export const MOTIVOS_CANCELAR = ["error", "tarda", "ya", "otra"] as const;
export async function cancelarDelCliente(userId: string, numero: string, motivo: string): Promise<ResPaso> {
  if (!/^\d{1,12}$/.test(numero)) return { ok: false, msg: { es: "Ese pedido no existe.", en: "That order does not exist." } };
  await vencer({ userId, numero });
  // P-2 · Un encargo tiene su propia regla (gratis hasta que empieza la preparación, también ya aceptado): la decide el motor. Nunca sigue por aquí.
  if ((await db().query(`select 1 from operations o where o.user_id = $1::uuid and o.number = $2 and o.kind = 'order' and ${ENC}`, [userId, numero])).rowCount) {
    const r = await (await import("./encargos-ciclo")).cancelarEncargoCliente(userId, numero, (MOTIVOS_CANCELAR as readonly string[]).includes(motivo) ? motivo : null);
    if (!r.ok) return r;
    const s = vistaSoltada(r.devolucion);
    return { ok: true, devolucion: r.devolucion, ...(s ? { soltada: s } : {}) };
  }
  return tx(async (c) => {
    const o = (await c.query<{ id: string; status: string }>(
      `select id::text, status from operations where user_id = $1 and number = $2 and kind = 'order' for update`, [userId, numero])).rows[0];
    if (!o) return { ok: false, msg: { es: "Ese pedido no existe.", en: "That order does not exist." } };
    if (o.status !== "pending") return { ok: false, msg: o.status === "confirmed" ? { es: "El negocio ya lo aceptó: llama para cambiarlo.", en: "The business already accepted it: call to change it." } : { es: "Este pedido ya no está activo.", en: "This order is no longer active." } };
    const m = (MOTIVOS_CANCELAR as readonly string[]).includes(motivo) ? motivo : null;
    await c.query(`update operations set status = 'cancelled', cancelled_at = now(), cancelled_by = 'user', cancel_reason = $2, updated_at = now() where id = $1`, [o.id, m]);
    await devolver(c, o.id);
    await seDebe(c, { opId: o.id, idem: llaveSalida(numero), motivo: { es: "El cliente canceló el pedido", en: "The client cancelled the order" }, por: "policy", actorId: userId });
    await c.query(`insert into operation_events (operation_id, kind, actor, actor_id) values ($1, 'cancelled', 'user', $2)`, [o.id, userId]);
    return { ok: true, op: o.id } as const;
  }).then(async (r) => {
    if (!r.ok) return r;
    const k = llaveSalida(numero), L = await saldar(k), sol = vistaSoltada(L[0]);
    if (await avisarSuDinero(k, L)) await dicho(k);
    if (sol) return { ok: true as const, soltada: sol };
    return r.ok ? { ok: true as const } : r;
  });
}

/* C-6 · El cliente aprueba el cambio que le propuso el negocio por su petición de alergia: el pedido se acepta por el mismo camino que «Aceptar» (cobro, encargo y aviso al negocio). */
export async function aprobarCambioCliente(userId: string, numero: string): Promise<{ ok: true; negocio: string } | { ok: false; msg: Bi }> {
  if (!/^\d{1,12}$/.test(numero)) return { ok: false, msg: { es: "Ese pedido no existe.", en: "That order does not exist." } };
  const o = (await db().query<{ negocio: string }>(`select business_id as negocio from operations where user_id = $1::uuid and number = $2 and kind = 'order'`, [userId, numero])).rows[0];
  if (!o) return { ok: false, msg: { es: "Ese pedido no existe.", en: "That order does not exist." } };
  const r = await cambiarPaso(o.negocio, numero, "aceptar", userId, undefined, { cliente: true });
  return r.ok ? { ok: true, negocio: o.negocio } : r;
}

/* Para «Volver a pedir» y «Cancelar y editar»: las líneas como carrito (plato, opciones por grupo e índice).
   P-2 · Lo que es por encargo no se copia: hay que personalizarlo y elegir la fecha otra vez (personalizarOtraVez dice cuáles son). */
const POR_ENCARGO = `exists (select 1 from item_encargo ie where ie.item_id = l.item_id and (ie.enabled or exists (select 1 from operation_encargos e where e.operation_id = l.operation_id and e.clase = 'encargo')))`;
export async function personalizarOtraVez(userId: string, numero: string): Promise<{ negocio: string; items: string[] } | null> {
  if (!/^\d{1,12}$/.test(numero)) return null;
  const r = (await qAcceso<{ negocio: string; items: string[] | null }>({ usuario: userId },
    `select o.business_id as negocio, (select array_agg(distinct l.item_id::text) from operation_lines l where l.operation_id = o.id and l.item_id is not null and ${POR_ENCARGO}) as items
       from operations o where o.user_id = $1::uuid and o.number = $2 and o.kind = 'order'`, [userId, numero])).rows[0];
  return r?.items?.length ? { negocio: r.negocio, items: r.items } : null;
}
export async function lineasComoCarrito(userId: string, numero: string) {
  const r = await qAcceso<{ negocio: string; item_id: string | null; qty: number; options: unknown; lb: number | null; instructions: string | null }>({ usuario: userId },
    `select o.business_id as negocio, l.item_id::text, l.qty, l.options, l.lb::float as lb, l.instructions
       from operation_lines l join operations o on o.id = l.operation_id where o.user_id = $1 and o.number = $2 and not ${POR_ENCARGO} order by l.id`, [userId, numero]);
  return r.rows.filter((l) => l.item_id).map((l) => {
    return { negocio: l.negocio, id: l.item_id!, ...carritoDeOps(l.options), q: l.qty, nt: l.instructions ?? "", ...(l.lb ? { lb: l.lb } : {}) };
  });
}

/* ── Pedidos en línea (ajustes del negocio, DeliverySettings) ── */
export type AjustesPed = {
  prep: number; sched: boolean; auto: boolean; cashP: boolean; card: boolean; on: boolean; admOff: string | null; pickupNote: Bi | null; busy: number; last: number;
  // Entrega (DASH-ENTREGA) y cómo se paga en delivery.
  pickup: boolean; delivery: boolean; cashD: boolean; tip: boolean; zone: number; fee: number; free: number; min: number; travel: number; dEnd: number;
  who: "team" | "external"; ext: "doordash" | "uber_eats" | "other" | null; dlvAdm: string | null;
  autoMax: number; // C-4a · por encima de este subtotal, «Aceptar al instante» no acepta solo
  proof: boolean; pickupCode: boolean; // 9n · prueba de entrega y código de recogida (Mi equipo)
  sinPunto: boolean; // el local no está en el mapa: sin el pin no se ofrece delivery
  autoOffer: boolean; // 9n-4 · ofrecer solo a los repartidores en línea (lib/repartidor-auto.ts)
  drivePausa: boolean; // 9dd-8 (0430) · To'Latino pausó DoorDash para este negocio (el candado del equipo; el motivo es interno y no se muestra)
  stripe: "none" | "pending" | "enabled" | "restricted"; // la cuenta de cobro (Cobros): la tarjeta pide «enabled» o «restricted» con cargos
};
type FilaAjustesPed = { prep: number; sched: boolean; auto: boolean; cashp: boolean; card: boolean; on: boolean; adm: string | null; note: Bi | null; busy: number; last: number;
    pickup: boolean; delivery: boolean; cashd: boolean; tip: boolean; zone: number; fee: number; free: number; min: number; travel: number; dend: number; who: "team" | "external"; ext: AjustesPed["ext"]; dadm: string | null; stripe: string | null; cargos: boolean | null;
    proof: boolean | null; pcode: boolean | null; aoff: boolean | null; ddp: boolean; sinp: boolean; amax: number | null };
export async function ajustesPedidos(negocio: string): Promise<AjustesPed> {
  const r = await qAcceso<FilaAjustesPed>({ negocio },
    `select coalesce(d.prep_min, 20) as prep, coalesce(d.scheduled_orders, true) as sched, coalesce(d.auto_accept, false) as auto,
            coalesce(d.pay_cash_pickup, true) as cashp, coalesce(d.pay_card, false) as card, 'pedidos' = any(b.modules_on) as on,
            b.modules_off->'pedidos'->>'reason' as adm, d.pickup_note as note, coalesce(m.busy_min, 0) as busy, coalesce(m.last_min, 15) as last,
            coalesce(d.pickup, true) as pickup, coalesce(d.delivery, false) as delivery, coalesce(d.pay_cash_delivery, false) as cashd, coalesce(d.ask_tip, true) as tip,
            coalesce(d.zone_mi, 3) as zone, coalesce(d.fee_cents, 300) as fee, coalesce(d.free_over_cents, 0) as free, coalesce(d.min_order_cents, 0) as min,
            coalesce(d.travel_min, 15) as travel, coalesce(d.last_delivery_min, 0) as dend, coalesce(d.who, 'team') as who, d.external_app as ext,
            b.modules_off->'delivery'->>'reason' as dadm, sa.status as stripe, sa.charges_enabled as cargos, d.proof, d.pickup_code as pcode, d.auto_offer as aoff,
            drive_pausado(b.id) as ddp, b.geo_publico is null as sinp, d.auto_max_cents as amax
       from businesses b left join delivery_settings d on d.business_id = b.id left join menu_settings m on m.business_id = b.id left join stripe_accounts sa on sa.business_id = b.id where b.id = $1`, [negocio]);
  const x = r.rows[0];
  return { prep: x?.prep ?? 20, sched: x?.sched ?? true, auto: x?.auto ?? false, cashP: x?.cashp ?? true, card: x?.card ?? false, on: !!x?.on, admOff: x?.adm ?? null, pickupNote: x?.note ?? null, busy: x?.busy ?? 0, last: x?.last ?? 15,
    pickup: x?.pickup ?? true, delivery: x?.delivery ?? false, cashD: x?.cashd ?? false, tip: x?.tip ?? true, zone: x?.zone ?? 3, fee: x?.fee ?? 300, free: x?.free ?? 0, min: x?.min ?? 0,
    travel: x?.travel ?? 15, dEnd: x?.dend ?? 0, who: x?.who ?? "team", ext: x?.ext ?? null, dlvAdm: x?.dadm ?? null, proof: !!x?.proof, pickupCode: !!x?.pcode, autoOffer: !!x?.aoff, drivePausa: !!x?.ddp, sinPunto: !!x?.sinp, autoMax: x?.amax ?? AUTO_MAX_FABRICA,

    stripe: !x?.stripe ? "none" : x.cargos ? (x.stripe === "restricted" ? "restricted" : "enabled") : "pending" };
}

/* Cuántos pedidos esperan respuesta del negocio (pestañas de Clientes). Los encargos se cuentan aparte (lib/encargos-panel.ts › encargosPendientes). */
export async function pedidosPendientes(negocio: string) {
  await vencer({ negocio });
  return (await db().query<{ n: number }>(`select count(*)::int as n from operations o where o.business_id = $1 and o.kind = 'order' and o.status = 'pending' and not ${ENC}`, [negocio])).rows[0]?.n ?? 0;
}
