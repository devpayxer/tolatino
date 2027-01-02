import "server-only";
import { YA_ERA_DE_OTRO } from "./de-quien-sql";
import { cfgSql } from "./config";
import { db } from "./db";
import { leerPersonalizadoVarios, negocioEncargo, type Personalizado } from "./encargos";
import { diaTexto, FRANJA_MIN, franjaTexto, horaPared, momentoTexto, type ClaseEncargo, type ReglaItem } from "./encargos-comun";
import { usd } from "./dinero-comun";
import { VE_LA_NOTA } from "./lugar-pedido";
import { soloLectura } from "./vista-equipo";

/* P-2 (DB; plan docs/diseno/plan/productos-p2.md) · Lo que el panel del negocio lee de sus encargos (pedidos y apartados con fecha): la agenda por fecha, los pendientes (aparte de
   los de hoy) y sus ajustes. Solo lee. Escribe app/panel/acciones-encargos.ts; aceptar, «Listo», «Entregado» y cancelar son los de su operación (clase): los de un pedido (acciones-pedidos) o los de un apartado
   (acciones-apartados: tengo · no · listo · recogio, con código o identificación · cancelarEncargo). */
type Bi = { es: string; en: string };
export type EncargoAgenda = {
  clase: "ped" | "apt"; // ped: un pedido (?det=ped:<número>) · apt: un apartado (?det=apt:<número>)
  numero: string; quien: string; estado: "pend" | "futuro" | "cocina" | "listo" | "camino" | "entregado"; fecha: string; hora: string;
  // P-2b · modo: lo recogen o lo lleva el negocio; franja («10:00 AM–11:00 AM»), cerca (código postal y millas; la calle va en su detalle, ya aceptado), sale: a qué
  // hora tiene que salir, repartidor: quién lo lleva, y noSalio: la franja pasó y no ha salido. En uno para recoger: null y false.
  modo: "pickup" | "delivery"; franja: string | null; cerca: { zip: string; mi: number | null } | null; sale: string | null; repartidor: string | null; noSalio: boolean; puedeSalir: boolean; responde: Bi | null; empieza: Bi;
  total: string; cents: number; platos: number; alergia: boolean; // alergia: espera contestar una petición (C-6): se acepta en su detalle
  pago: "app" | "efectivo"; cobroPendiente: boolean;
  puedeListo: boolean; puedeEntregar: boolean; // puedeSalir: «En camino» (P-2b); lo mismo que decide el servidor al marcar (pedidos › cambiarPaso): la pantalla apaga el botón
  lineas: { id: string; q: number; name: Bi; opts: Bi[]; nota: string | null; personal: Personalizado[] }[]; nota: string | null;
};
export type DiaAgenda = { fecha: string; dia: Bi; hoy: boolean; cuantos: number; cupo: number | null; encargos: EncargoAgenda[] };
export type AgendaEncargos = { on: boolean; hoy: string; dias: DiaAgenda[]; pendientes: number; mas: boolean };

/* Los encargos vivos desde hoy (y los atrasados sin entregar), por día; con `fecha`, solo ese día y también los entregados. Hasta 200. */
export async function agendaEncargos(negocio: string, fecha: string | null = null, de: ClaseEncargo | null = null /* F-1 · los encargos y los pedidos para otro día van en agendas distintas; null = los dos */): Promise<AgendaEncargos> {
  const n = await negocioEncargo(db(), negocio);
  if (!n) return { on: false, hoy: "", dias: [], pendientes: 0, mas: false };
  const f = fecha && /^\d{4}-\d{2}-\d{2}$/.test(fecha) ? fecha : null, TOPE = 200;
  const { qAcceso } = await import("./acceso-db"); // la nota y las de cada producto: lib/lugar-pedido.ts
  const R = (await qAcceso<{ id: string; apt: boolean; numero: string; quien: string; status: string; stage: string | null; fecha: string; hora: string; responde: string | null; empieza: string; total: number; pay: string; pst: string | null; listo: boolean; dia: boolean; nota: string | null; veNota: boolean; dlv: boolean; zip: string | null; mi: number | null; sale: string; rep: string | null; tarde: boolean; al: boolean }>({ negocio },
    `select o.id::text, o.kind = 'hold' as apt, o.number as numero, coalesce(nullif(trim(coalesce(u.first_name, '') || ' ' || left(coalesce(u.last_name, ''), 1)), ''), '') as quien, o.status, o.stage, e.fecha::text as fecha,
            to_char((o.scheduled_at + make_interval(mins => o.extra_min)) at time zone c.timezone, 'HH24:MI') as hora, to_char(o.respond_by at time zone c.timezone, 'YYYY-MM-DD HH24:MI') as responde, to_char(e.prep_from at time zone c.timezone, 'YYYY-MM-DD HH24:MI') as empieza,
            o.total_cents as total, o.pay_mode as pay, (select p.status from payments p where p.operation_id = o.id and p.kind = 'full' order by p.id desc limit 1) as pst,
            now() >= e.prep_from as listo, (now() at time zone c.timezone)::date >= e.fecha as dia, case when ${soloLectura() ? "false" : VE_LA_NOTA("o")} then o.customer_note end as nota, ${soloLectura() ? "false" : VE_LA_NOTA("o")} as "veNota",
            e.modo = 'delivery' as dlv, o.details->'to'->>'zip' as zip, (o.details->'to'->>'mi')::float as mi, to_char(o.ready_at at time zone c.timezone, 'HH24:MI') as sale,
            (select d.display_name from delivery_drivers d where d.id = o.driver_id and d.business_id = o.business_id) as rep, o.scheduled_at + interval '${FRANJA_MIN} minutes' <= now() as tarde, alergia_espera(o.id) is not null as al
       from operation_encargos e join operations o on o.id = e.operation_id join users u on u.id = o.user_id join cities c on c.id = o.city_id
      where e.business_id = $1 and not e.mayoreo and (o.status = 'pending' and o.respond_by > now() or o.status = 'confirmed' or $2::date is not null and o.status = 'done' and not ${YA_ERA_DE_OTRO()})
        and ($2::date is null or e.fecha = $2::date) and ($3::text is null or e.clase = $3) order by e.fecha, o.scheduled_at, o.id limit ${TOPE + 1}`, [negocio, f, de])).rows;
  const L = R.slice(0, TOPE), ids = L.map((x) => x.id);
  const [ls, per, cu, pend] = await Promise.all([
    db().query<{ op: string; id: string; q: number; name: Bi; options: { o: Bi }[] | null; talla: string | null; nota: string | null }>(
      `select operation_id::text as op, id::text, qty as q, name, options, variant_label as talla, case when operation_id = any($2::bigint[]) then instructions end as nota from operation_lines where operation_id = any($1::bigint[]) order by operation_lines.id`, [ids, L.filter((x) => x.veNota).map((x) => x.id)]),
    leerPersonalizadoVarios(ids, negocio),
    db().query<{ f: string; n: number }>(`select f::text as f, encargos_del_dia($1, f) as n from unnest($2::date[]) f`, [negocio, [...new Set(L.map((x) => x.fecha))]]),
    encargosPendientes(negocio),
  ]);
  const usados = new Map(cu.rows.map((x) => [x.f, x.n])), dias = new Map<string, DiaAgenda>();
  for (const x of L) {
    const d = dias.get(x.fecha) ?? dias.set(x.fecha, { fecha: x.fecha, dia: diaTexto(x.fecha), hoy: x.fecha === n.hoy, cuantos: usados.get(x.fecha) ?? 0, cupo: n.cupo, encargos: [] }).get(x.fecha)!;
    const p = per.get(x.id) ?? [], vivo = x.status === "confirmed";
    d.encargos.push({
      clase: x.apt ? "apt" : "ped", numero: x.numero, quien: x.quien, estado: x.status === "pending" ? "pend" : x.status === "done" ? "entregado" : x.stage === "accepted" ? "futuro" : x.stage === "ready" ? "listo" : x.stage === "on_the_way" ? "camino" : "cocina",
      modo: x.dlv ? "delivery" : "pickup", franja: x.dlv ? franjaTexto(x.hora) : null, cerca: x.dlv && x.zip ? { zip: x.zip, mi: x.mi } : null, sale: x.dlv ? horaPared(x.sale) : null, repartidor: x.dlv ? x.rep : null,
      noSalio: x.dlv && vivo && x.tarde && x.stage !== "on_the_way", puedeSalir: x.dlv && vivo && x.dia && x.stage === "ready" && x.pst !== "held",
      fecha: x.fecha, hora: horaPared(x.hora), responde: x.status === "pending" && x.responde ? momentoTexto(x.responde) : null, empieza: momentoTexto(x.empieza), total: usd(x.total), cents: x.total, alergia: x.al, platos: ls.rows.filter((l) => l.op === x.id).reduce((n, l) => n + l.q, 0),
      pago: x.pay === "app" ? "app" : "efectivo", cobroPendiente: vivo && x.pst === "held", puedeListo: vivo && x.listo && x.stage !== "ready" && x.stage !== "on_the_way", puedeEntregar: vivo && x.dia && !(x.apt && x.pst === "held") && !(x.dlv && (x.pst === "held" || (x.stage !== "ready" && x.stage !== "on_the_way"))), nota: x.nota,
      lineas: ls.rows.filter((l) => l.op === x.id).map((l) => ({ id: l.id, q: l.q, name: l.name, opts: [...(l.options ?? []).map((o) => o.o), ...(l.talla ? [{ es: l.talla, en: l.talla }] : [])], nota: l.nota, personal: p.filter((y) => y.linea === l.id) })),
    });
  }
  return { on: n.on, hoy: n.hoy, dias: [...dias.values()], pendientes: pend, mas: R.length > TOPE };
}
/* Cuántos encargos esperan respuesta (aparte de los pedidos de hoy: pedidos › pedidosPendientes). */
export async function encargosPendientes(negocio: string): Promise<number> {
  return (await db().query<{ n: number }>(
    `select count(*)::int as n from operation_encargos e join operations o on o.id = e.operation_id where e.business_id = $1 and not e.mayoreo and o.status = 'pending' and o.respond_by > now()`, [negocio])).rows[0]?.n ?? 0;
}
/* Los ajustes: la regla de cada producto y los del negocio, con los topes de Configuración (la pantalla los enseña; la acción los vuelve a mirar). */
export type AjustesEncargo = { on: boolean; items: Record<string, ReglaItem & { on: boolean }>; cupoDia: number | null; diasMax: number; efectivo: boolean; topes: { leadMin: number; leadMax: number; diasMax: number; responderH: number } };
export async function ajustesEncargo(negocio: string): Promise<AjustesEncargo> {
  const [n, I, T] = await Promise.all([
    negocioEncargo(db(), negocio),
    db().query<ReglaItem & { id: string; on: boolean }>(`select item_id::text as id, enabled as on, lead_days::int as lead, pack::int as pack, min_packs::int as min, campos from item_encargo where business_id = $1`, [negocio]),
    db().query<{ a: number; z: number; d: number; h: number }>(`select ${cfgSql("encargo_anticipacion_min")}::int as a, ${cfgSql("encargo_anticipacion_max")}::int as z, ${cfgSql("encargo_dias_max")}::int as d, ${cfgSql("encargo_responder_h")}::int as h`),
  ]);
  const t = T.rows[0]!;
  return { on: !!n?.on, items: Object.fromEntries(I.rows.map(({ id, ...x }) => [id, x])), cupoDia: n?.cupo ?? null, diasMax: n?.diasMax ?? 30, efectivo: !!n?.efectivo, topes: { leadMin: t.a, leadMax: t.z, diasMax: t.d, responderH: t.h } };
}
