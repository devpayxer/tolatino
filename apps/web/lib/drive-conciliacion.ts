import "server-only";
import { OPERACION_DELICADA } from "./delicado-equipo";
import { createHash } from "node:crypto";
import { auditar, type Staff } from "./admin";
import { Fallos } from "./barrido-uno";
import { db, tx } from "./db";
import { CLASE, compararDrive, leerReporteDrive, llaveDif, REPORTE_API_MAX_FILAS, type ClaseDif, type Diferencia, type FilaReporte, type LibroEntrega, type ReporteEntrega } from "./drive-conciliacion-calculo";
import { crearReporteDrive, estadoReporteDrive, modoDrive, REPORTE_MAX_BYTES } from "./drive-proveedor";
import { esSuNegocio, susNegocios } from "./su-persona";
import { usd } from "./dinero-comun";

/* 9dd-9 (BN; plan docs/diseno/plan/doordash-drive.md §4.9, §2.6; migración 0425) · LA CONCILIACIÓN DIARIA con DoorDash Drive. El libro (drive_ledger, el
   cierre y el recobro de cada entrega) contra el reporte de DoorDash, entrega por entrega y componente por componente, por día (hora del Este) y ciudad.
   · El reporte: la Reporting API (DRIVE_INVOICE_TRANSACTIONS) por el adaptador (drive-proveedor; en pruebas, su simulador), UN DÍA por pedido, con su propio
     corte; el pedido de cada día queda anotado (drive_report_requests: su report_id, que se retoma en la vuelta siguiente, los intentos y la espera
     creciente). Mientras DoorDash no dé el acceso, el CSV del portal que el equipo sube en Super Admin › Transacciones › DoorDash › Conciliación (validado
     entero; hasta 31 días). Lo cargado es de SOLO INSERCIÓN; lo repetido no se duplica y lo CORREGIDO (el mismo id con otro monto) no se descarta: vale la
     versión de la API sobre la del CSV y, entre ellas, la más nueva, y el cambio es su propia diferencia. Un CSV se anula con dos firmas.
   · La corrida (conciliarDriveDia): las entregas aceptadas ese día y las del reporte de ese día; la corrida, sus diferencias y sus alertas se escriben juntas
     (la base cuenta las diferencias al confirmar). Una diferencia explicada o cerrada que cambia de monto se reabre sola (y su alerta). Una diferencia grande
     que desaparece porque llegó un CSV del equipo no se cierra sola: se arrastra hasta que la cierran dos personas. Un aviso al equipo de dinero por corrida.
   · El barrido (conciliarDriveAyer): pide los reportes de la ventana y concilia los días sin correr, los cubiertos por una carga nueva y los que tienen filas
     del reporte, anulaciones o asientos del libro posteriores a su última corrida (de cualquier fecha); un día sin reporte a los 3 días alerta al equipo.
   · Todo lo que se lee se acota a las ciudades de quien mira (s.cities); lo que se escribe, a las de su rol (s.ciudadesRol), con «Transacciones › aprobar».
   Guardián driveConciliado; al revés alrevesDriveConciliacion; de punta a punta din9dd9. */
type Bi = { es: string; en: string };
type Q = Pick<import("pg").PoolClient, "query">;
const no = (es: string, en: string) => ({ ok: false as const, msg: { es, en } });
const DIA = /^\d{4}-\d{2}-\d{2}$/;
const CIUDAD = /^[a-z0-9-]{1,40}$/;
const LLAVE = /^[a-z_]+:tl-[a-z0-9-]{3,80}$/;
const CONTROL = new RegExp("[\\u0000-\\u001F\\u007F-\\u009F\\u200B-\\u200F\\u2028-\\u202E\\u2060-\\u2069\\uFEFF]", "g");
const limpiar = (t: unknown) => (typeof t === "string" ? t : "").replace(CONTROL, " ").replace(/\s+/g, " ").trim();
const motivoDe = (t: unknown) => { const m = limpiar(t); return m.length >= 3 && m.length <= 300 ? m : null; };
const enAlcance = (s: Staff, ciudad: string) => !s.cities.length || s.cities.includes(ciudad);
const enRol = (s: Staff, ciudad: string) => !s.ciudadesRol.length || s.ciudadesRol.includes(ciudad);
/* El día (hora del Este) como rango de instantes: la base usa el índice de las entregas aceptadas. */
const DIA_DESDE = (p: string) => `(${p}::date)::timestamp at time zone 'America/New_York'`;
const DIA_HASTA = (p: string) => `(${p}::date + 1)::timestamp at time zone 'America/New_York'`;
/* El día de una fila del reporte: el de la aceptación de su entrega (si DoorDash la aceptó) o el del reporte. */
const DIA_DE_FILA = `coalesce((d.accepted_at at time zone 'America/New_York')::date, r.report_day)`;
export const DIAS_BARRIDO = 7;
export const DIAS_SIN_REPORTE = 3;
/* Cuántas corridas hace una subida o una anulación (un CSV cubre hasta 31 días; lo que pase, lo sigue el barrido) y cuántas el barrido por vuelta. */
export const CORRIDAS_POR_CARGA = 160;
export const CORRIDAS_POR_BARRIDO = 300;

/* ── Lo que se compara de un día y una ciudad (cuatro consultas, sin N+1) ── */
async function datosDelDia(c: Q, dia: string, ciudad: string): Promise<{ libro: LibroEntrega[]; reporte: (ReporteEntrega & { csvAt: number | null })[]; cubierto: boolean }> {
  const ext = (await c.query<{ e: string }>(
    `select d.external_delivery_id as e from drive_deliveries d
      where d.city_id = $2 and d.accepted_at >= ${DIA_DESDE("$1")} and d.accepted_at < ${DIA_HASTA("$1")}
     union
     select distinct r.external_delivery_id from drive_report_rows r
      where r.city_id = $2 and r.report_day = $1::date
        and not exists (select 1 from drive_deliveries d where d.external_delivery_id = r.external_delivery_id and d.accepted_at is not null
                          and not (d.accepted_at >= ${DIA_DESDE("$1")} and d.accepted_at < ${DIA_HASTA("$1")}))`, [dia, ciudad])).rows.map((x) => x.e);
  // Cubierto: una carga NO anulada que cubre ese día en ESA ciudad (la API cubre toda la cuenta; un CSV, sus ciudades).
  const cubierto = !!(await c.query<{ c: boolean }>(`select drive_dia_cubierto($1::date, $2) as c`, [dia, ciudad])).rows[0]?.c;
  if (!ext.length) return { libro: [], reporte: [], cubierto };
  const libro = (await c.query<LibroEntrega>(
    `select d.external_delivery_id as externo, d.id::text as entrega, d.business_id as negocio, d.accepted_at is not null as aceptada, d.status as estado, k.closing as cierre,
            coalesce(-sum(l.amount_cents) filter (where l.kind in ('fee', 'cancel_fee', 'return_fee')), 0)::int as costo,
            coalesce(-sum(l.amount_cents) filter (where l.kind = 'tip'), 0)::int as propina,
            coalesce(sum(l.amount_cents) filter (where l.kind = 'credit'), 0)::int as credito,
            coalesce(-sum(l.amount_cents) filter (where l.kind = 'adjustment'), 0)::int as ajuste,
            count(l.id) filter (where l.kind = 'fee')::int as fees, count(l.id) filter (where l.kind = 'tip')::int as tips,
            coalesce(d.fee_cents + d.tax_cents, 0)::int as "costoAceptado", coalesce(d.tip_cents, 0)::int as "propinaAceptada",
            (select coalesce(sum(r.amount_cents), 0) from drive_recoveries r where r.delivery_id = d.id and r.kind in ('reverse', 'carry'))::int as recobro
       from drive_deliveries d left join drive_closures k on k.delivery_id = d.id left join drive_ledger l on l.delivery_id = d.id
      where d.external_delivery_id = any($1::text[]) group by d.id, k.closing`, [ext])).rows;
  // Las filas VIGENTES de cada transacción de DoorDash: solo las que trajo una carga no anulada, y del CSV solo si ninguna carga de la API cubre ese día (lo
  // que trae la API manda: una fila que solo trajo un CSV no cuenta ni encoge lo de la API, N1; sí queda como versión anterior para «corregido» y, si la API
  // no trae ese id, es su propia diferencia «solo en el CSV», H1). De sus versiones (TODAS las de ese id de DoorDash, de
  // cualquier día y entrega) vale la de la API sobre la del CSV y, entre ellas, la de la carga más nueva. Es un reporte corregido solo si cambian los MONTOS
  // (antes = la versión más nueva con otros montos; ahora = la que vale); otro día u otra entrega con los mismos montos no lo es (N2).
  const reporte = (await c.query<ReporteEntrega & { csvAt: number | null }>(
    `with ids as (select distinct w.dd_id, w.line_type from drive_report_rows w where w.external_delivery_id = any($1::text[])),
     v as (
       select r.id, r.dd_id, r.line_type, r.external_delivery_id as e, r.fee_cents as f, r.tip_cents as t, r.refund_cents as rf, r.adjustment_cents as a,
              r.fee_cents + r.tip_cents - r.refund_cents + r.adjustment_cents as neto, x.api, x.ult, x.csv_at,
              x.api or not exists (select 1 from drive_report_uploads u where u.source <> 'csv' and r.report_day between u.day_from and u.day_to) as cuenta
         from ids join drive_report_rows r on r.dd_id = ids.dd_id and r.line_type = ids.line_type
         join lateral (select bool_or(u.source <> 'csv') as api, max(k.upload_id) as ult, max(u.created_at) filter (where u.source = 'csv') as csv_at
                         from drive_report_links k join drive_report_uploads u on u.id = k.upload_id
                        where k.row_id = r.id and not drive_carga_anulada(u.id)) x on x.ult is not null),
     o as (select v.*, row_number() over w as n, first_value(v.f) over w as f1, first_value(v.t) over w as t1, first_value(v.rf) over w as rf1, first_value(v.a) over w as a1
             from v window w as (partition by v.dd_id, v.line_type order by v.cuenta desc, v.api desc, v.ult desc, v.id desc)),
     m as (select o.*, min(o.n) filter (where (o.f, o.t, o.rf, o.a) is distinct from (o.f1, o.t1, o.rf1, o.a1)) over (partition by o.dd_id, o.line_type) as na,
                  max(o.csv_at) over (partition by o.dd_id, o.line_type) as cp from o),
     y as (select m.*, max(m.neto) filter (where m.n = m.na) over (partition by m.dd_id, m.line_type) as an from m)
     select y.e as externo, count(*) filter (where y.n = 1 and y.cuenta)::int as filas,
            coalesce(sum(y.f) filter (where y.n = 1 and y.cuenta), 0)::int as fee, coalesce(sum(y.t) filter (where y.n = 1 and y.cuenta), 0)::int as tip,
            coalesce(sum(y.rf) filter (where y.n = 1 and y.cuenta), 0)::int as refund, coalesce(sum(y.a) filter (where y.n = 1 and y.cuenta), 0)::int as ajuste,
            count(*) filter (where y.n = 1 and y.cuenta and y.na is not null)::int as corregidas,
            coalesce(sum(y.an) filter (where y.n = 1 and y.cuenta and y.na is not null), 0)::int as antes,
            coalesce(sum(y.neto) filter (where y.n = 1 and y.cuenta and y.na is not null), 0)::int as ahora,
            count(*) filter (where y.n = 1 and not y.cuenta)::int as "soloCsvN", coalesce(sum(y.neto) filter (where y.n = 1 and not y.cuenta), 0)::int as "soloCsv",
            count(*) filter (where not y.cuenta)::int as "csvFuera", extract(epoch from max(y.cp))::float8 as "csvAt"
       from y where y.e = any($1::text[]) group by y.e`, [ext])).rows;
  return { libro, reporte, cubierto };
}

/* ── La corrida de un día y una ciudad ── */
export type Corrida = { dia: string; ciudad: string; estado: "cuadra" | "diferencias" | "sin_reporte"; id: string; diferencias: number; nuevas: number; reabiertas: number; arrastradas: number };
type DifCorrida = Diferencia & { arrastrada: boolean; recien?: boolean };
export async function conciliarDriveDia(dia: string, ciudad: string, quien: { por: "barrido" } | { por: "equipo"; staffId: string; motivo: string } = { por: "barrido" }): Promise<Corrida> {
  if (!DIA.test(dia) || !CIUDAD.test(ciudad)) throw new Error("conciliarDriveDia: día AAAA-MM-DD y ciudad");
  const started = new Date().toISOString();
  const al = await import("./dinero-alertas");
  const r = await tx(async (c) => {
    // Una corrida a la vez por día y ciudad (el barrido y una persona no escriben dos corridas cruzadas).
    await c.query(`select pg_advisory_xact_lock(hashtext($1))`, [`drive_conciliacion:${ciudad}:${dia}`]);
    const D = await datosDelDia(c, dia, ciudad);
    const k = compararDrive(D.libro, D.reporte, { cubierto: D.cubierto });
    const tope = Number((await c.query<{ v: number }>(`select cfg_int('drive_conciliacion_firma_cents') as v`)).rows[0]!.v);
    // La corrida anterior y sus diferencias: una GRANDE que ya no se ve, o que bajó más que el tope (N1), porque llegó un CSV del equipo después de esa
    // corrida (o que ya venía arrastrada) y que nadie cerró NO se cierra sola: se arrastra con su monto hasta que la cierran dos personas (A4).
    const prev = (await c.query<{ id: string; fin: number }>(`select r.id::text, extract(epoch from r.finished_at)::float8 as fin from drive_reconciliations r where r.city_id = $1 and r.day = $2::date order by r.id desc limit 1`, [ciudad, dia])).rows[0];
    const ahora = new Map(k.difs.map((x) => [llaveDif(x), x])), csv = new Map(D.reporte.map((x) => [x.externo, x.csvAt]));
    const fuera = new Set(D.reporte.filter((x) => (x.csvFuera ?? 0) > 0).map((x) => x.externo));
    const arr: DifCorrida[] = [], quitar = new Set<string>();
    if (prev) {
      const P = (await c.query<{ key: string; clase: ClaseDif; externo: string; entrega: string | null; negocio: string | null; libro: number; reporte: number; dif: number; carried: boolean; estado: string }>(
        `select d.diff_key as key, d.clase, d.external_delivery_id as externo, d.delivery_id::text as entrega, d.business_id as negocio, d.ledger_cents::int as libro,
                d.report_cents::int as reporte, d.diff_cents::int as dif, d.carried, drive_dif_estado(d.day, d.city_id, d.diff_key) as estado
           from drive_reconciliation_diffs d where d.run_id = $1::bigint`, [prev.id])).rows;
      for (const p of P) {
        if (Math.abs(p.dif) <= tope || p.estado === "closed") continue;
        // Sigue y no bajó más que el tope: vale lo de ahora. Si un CSV la ENCOGIÓ más que el tope (N1: otra fila, un ajuste negativo), es como si
        // desapareciera: conserva el monto anterior hasta las dos firmas.
        const cur = ahora.get(p.key);
        if (cur && Math.abs(p.dif) - Math.abs(cur.dif) <= tope) continue;
        const t = csv.get(p.externo);
        // También si la entrega tiene filas de CSV que dejaron de contar (llegó la API y cubre el día: H1); lo que desaparece con ellas espera dos firmas.
        if (p.carried || (t && t > prev.fin) || fuera.has(p.externo)) {
          arr.push({ clase: p.clase, externo: p.externo, entrega: p.entrega, negocio: p.negocio, libro: p.libro, reporte: p.reporte, dif: p.dif, arrastrada: true, recien: !p.carried });
          if (cur) quitar.add(p.key);
        }
      }
    }
    const difs: DifCorrida[] = [...k.difs.filter((x) => !quitar.has(llaveDif(x))).map((x) => ({ ...x, arrastrada: false })), ...arr];
    const estado = difs.length ? "diferencias" : !D.cubierto && k.reporteN === 0 ? "sin_reporte" : "cuadra";
    const suma = difs.reduce((a, x) => a + x.dif, 0);
    const id = (await c.query<{ id: string }>(
      `insert into drive_reconciliations (day, city_id, status, por, actor_id, ledger_n, report_n, ledger_cents, report_cents, diffs, diff_cents, started_at)
       values ($1::date, $2, $3, $4, $5::uuid, $6, $7, $8, $9, $10, $11, $12::timestamptz) returning id::text`,
      [dia, ciudad, estado, quien.por, quien.por === "equipo" ? quien.staffId : null, k.libroN, k.reporteN, k.libroCents, k.reporteCents, difs.length, suma, started])).rows[0]!.id;
    const llaves = difs.map(llaveDif);
    let reabiertas = new Set<string>(), est = new Map<string, string>();
    if (difs.length) {
      await c.query(
        `insert into drive_reconciliation_diffs (run_id, day, city_id, diff_key, clase, external_delivery_id, delivery_id, business_id, ledger_cents, report_cents, diff_cents, carried)
         select $1::bigint, $2::date, $3, x.k, x.c, x.e, x.d::bigint, x.b, x.l, x.r, x.f, x.a
           from unnest($4::text[], $5::text[], $6::text[], $7::text[], $8::text[], $9::bigint[], $10::bigint[], $11::bigint[], $12::boolean[]) as x(k, c, e, d, b, l, r, f, a)`,
        [id, dia, ciudad, llaves, difs.map((x) => x.clase), difs.map((x) => x.externo), difs.map((x) => x.entrega), difs.map((x) => x.negocio),
          difs.map((x) => x.libro), difs.map((x) => x.reporte), difs.map((x) => x.dif), difs.map((x) => x.arrastrada)]);
      // Una diferencia explicada o cerrada que cambió de monto vuelve a estar abierta (lo firmado era otro monto; A1). La base lo decide bajo su candado.
      reabiertas = new Set((await c.query<{ k: string }>(`select x.k from unnest($3::text[]) as x(k) where drive_dif_reabrir_sola($1::date, $2, x.k)`, [dia, ciudad, llaves])).rows.map((x) => x.k));
      est = new Map((await c.query<{ k: string; e: string }>(`select x.k, drive_dif_estado($1::date, $2, x.k) as e from unnest($3::text[]) as x(k)`, [dia, ciudad, llaves])).rows.map((x) => [x.k, x.e]));
    }
    if (quien.por === "equipo") await auditar(c, { actor: quien.staffId, action: "drive.conciliar", targetKind: "drive_reconciliation", targetId: `${ciudad}:${dia}`, city: ciudad,
      after: { dia, estado, diferencias: difs.length, corrida: id }, reason: quien.motivo });
    // Las alertas, EN la transacción de la corrida (M4): cada diferencia abierta tiene su alerta abierta (nueva, o reabierta si se había cerrado: volvió o
    // cambió de monto); la arrastrada la conserva; la que ya no se ve se cierra sola.
    const avisar: DifCorrida[] = [];
    for (const d of difs) {
      if (est.get(llaveDif(d)) !== "open" && !d.arrastrada) continue;
      const a = await al.driveReconAbiertaEnTx(c, `drive:${llaveDif(d)}`, { monto: Math.abs(d.dif), negocio: d.negocio, ciudad, detalle: detalleDe(d, dia) });
      // La que se empieza a arrastrar avisa aunque su alerta ya estuviera abierta: un CSV la hizo desaparecer y esperan dos firmas.
      if (a || d.recien) avisar.push(d);
    }
    const idas = (await c.query<{ k: string }>(
      `select distinct d.diff_key as k from drive_reconciliation_diffs d where d.city_id = $1 and d.day = $2::date and d.run_id <> $3::bigint and not (d.diff_key = any($4::text[]))`,
      [ciudad, dia, id, llaves])).rows.map((x) => x.k);
    for (const key of idas) await al.driveReconSolaEnTx(c, `drive:${key}`, { es: "La conciliación de DoorDash de ese día ya no la ve", en: "That day's DoorDash reconciliation no longer shows it" });
    return { id, estado, difs, avisar, reabiertas: reabiertas.size };
  });
  // UN aviso al equipo de dinero de la ciudad por corrida (M5), después del commit.
  if (r.avisar.length) {
    const n = r.avisar.length, m = r.avisar.reduce((a, x) => a + Math.abs(x.dif), 0), g = r.avisar.filter((x) => x.arrastrada).length;
    await al.avisarAlEquipo("drive_recon", { ciudad, detalle: {
      es: `${n} ${n === 1 ? "diferencia nueva o reabierta" : "diferencias nuevas o reabiertas"} con DoorDash del ${dia} (${ciudad}), por ${usd(m)}${g ? `; ${g} ${g === 1 ? "grande desapareció" : "grandes desaparecieron"} con un CSV del equipo y ${g === 1 ? "espera" : "esperan"} dos firmas` : ""}. Míralas en Transacciones › DoorDash › Conciliación`,
      en: `${n} new or reopened ${n === 1 ? "difference" : "differences"} with DoorDash on ${dia} (${ciudad}), for ${usd(m)}${g ? `; ${g} large ${g === 1 ? "one" : "ones"} vanished with a team CSV and ${g === 1 ? "waits" : "wait"} for two signatures` : ""}. See them in Transactions › DoorDash › Reconciliation` } }).catch(() => undefined);
  }
  return { dia, ciudad, estado: r.estado as Corrida["estado"], id: r.id, diferencias: r.difs.length, nuevas: r.avisar.length, reabiertas: r.reabiertas, arrastradas: r.difs.filter((x) => x.arrastrada).length };
}
function detalleDe(d: Diferencia, dia: string): Bi {
  const que = CLASE[d.clase], interna = d.clase === "libro_incompleto" || d.clase === "recobro", corr = d.clase === "reporte_corregido";
  if (d.clase === "solo_en_csv") return {
    es: `${que.es} (${d.externo}, ${dia}): la factura del portal dice ${usd(d.reporte)} y el reporte de la API no lo trae. Explícala o ciérrala con su motivo en Transacciones › DoorDash › Conciliación`,
    en: `${que.en} (${d.externo}, ${dia}): the portal invoice says ${usd(d.reporte)} and the API report does not have it. Explain or close it with its reason in Transactions › DoorDash › Reconciliation`,
  };
  return {
    es: `${que.es} (${d.externo}, ${dia}): ${corr ? "antes decía" : "el libro dice"} ${usd(d.libro)} y ${interna ? "debería ser" : corr ? "ahora dice" : "DoorDash dice"} ${usd(d.reporte)}. Explícala o ciérrala con su motivo en Transacciones › DoorDash › Conciliación`,
    en: `${que.en} (${d.externo}, ${dia}): ${corr ? "it said" : "the ledger says"} ${usd(d.libro)} and ${interna ? "it should be" : corr ? "now says" : "DoorDash says"} ${usd(d.reporte)}. Explain or close it with its reason in Transactions › DoorDash › Reconciliation`,
  };
}

/* ── Cargar el reporte (la API o el CSV del equipo) ── */
export type Tocado = { dia: string; ciudad: string };
export type Carga = { ok: true; carga: string; nuevas: number; repetidas: number; corregidas: number; desde: string; hasta: string; ciudades: string[]; tocados: Tocado[] } | { ok: false; msg: Bi };
export async function cargarReporteDrive(texto: string, quien: { source: "api" | "simulador"; maxBytes?: number; rango?: { desde: string; hasta: string } } | { source: "csv"; s: Staff; motivo: string }): Promise<Carga> {
  const L = leerReporteDrive(texto, quien.source === "csv" ? {} : { maxBytes: quien.maxBytes ?? REPORTE_MAX_BYTES, maxFilas: REPORTE_API_MAX_FILAS, maxDias: 63, rango: quien.rango });
  if (!L.ok) {
    const e = L.errores.map((x) => (x.linea ? { es: `línea ${x.linea}: ${x.es}`, en: `line ${x.linea}: ${x.en}` } : { es: x.es, en: x.en }));
    return no(`El reporte no se cargó. ${e.map((x) => x.es).join("; ")}.`.replace(/\.\./g, "."), `The report was not loaded. ${e.map((x) => x.en).join("; ")}.`.replace(/\.\./g, "."));
  }
  // La ciudad de cada entrega (la de la entrega o la de su id): ninguna de otra cuenta, y quien sube solo las de su rol.
  const ext = [...new Set(L.filas.map((f) => f.externo))];
  const cd = new Map((await db().query<{ e: string; c: string | null }>(
    `select x.e, coalesce(d.city_id, drive_ciudad_de_externo(x.e)) as c from unnest($1::text[]) as x(e) left join drive_deliveries d on d.external_delivery_id = x.e`, [ext])).rows.map((r) => [r.e, r.c]));
  const sinCiudad = ext.filter((e) => !cd.get(e));
  if (sinCiudad.length) return no(`El reporte no se cargó: ${sinCiudad.slice(0, 3).join(", ")} no son entregas de una ciudad de To'Latino.`, `The report was not loaded: ${sinCiudad.slice(0, 3).join(", ")} are not deliveries from a To'Latino city.`);
  const ciudades = [...new Set(ext.map((e) => cd.get(e)!))].sort();
  let motivo: string | null = null;
  if (quien.source === "csv") {
    if (!quien.s.puede("tx", "aprobar")) return no("Tu rol no decide sobre dinero.", "Your role doesn't decide on money.");
    const fuera = ciudades.filter((c) => !enRol(quien.s, c));
    if (fuera.length) return no(`El reporte trae entregas de ciudades que no son de tu rol (${fuera.join(", ")}): lo sube alguien que las tenga.`, `The report has deliveries from cities outside your role (${fuera.join(", ")}): someone who has them uploads it.`);
    motivo = motivoDe(quien.motivo);
    if (!motivo || motivo.length > 200) return no("Escribe el motivo (de 3 a 200 letras): queda en la auditoría.", "Write the reason (3 to 200 characters): it goes in the audit log.");
  }
  const sha = createHash("sha256").update(texto).digest("hex");
  const r = await tx(async (c) => {
    // Una carga a la vez: lo repetido se reconoce contra lo ya guardado.
    await c.query(`select pg_advisory_xact_lock(hashtext('drive_carga'))`);
    const id = (await c.query<{ id: string }>(
      `insert into drive_report_uploads (source, day_from, day_to, file_sha256, rows_total, created_by, reason, cities) values ($1, $2::date, $3::date, $4, $5, $6::uuid, $7, $8::text[]) returning id::text`,
      [quien.source, L.desde, L.hasta, sha, L.filas.length, quien.source === "csv" ? quien.s.id : null, motivo, quien.source === "csv" ? ciudades : null])).rows[0]!.id;
    const F: FilaReporte[] = L.filas;
    const cols = [F.map((f) => f.ddId), F.map((f) => f.tipo), F.map((f) => f.externo), F.map((f) => f.dia), F.map((f) => f.fee), F.map((f) => f.tip), F.map((f) => f.refund), F.map((f) => f.ajuste)];
    const X = (o: number) => `unnest($${o}::text[], $${o + 1}::text[], $${o + 2}::text[], $${o + 3}::text[], $${o + 4}::int[], $${o + 5}::int[], $${o + 6}::int[], $${o + 7}::int[]) as x(i, t, e, d, f, p, r, a)`;
    // Corregidas: la misma transacción de DoorDash con OTROS MONTOS que lo ya guardado (no se descarta: es otra versión; otro día o entrega con los mismos
    // montos se guarda, pero no es una corrección: N2).
    const corregidas = Number((await c.query<{ n: number }>(
      `select count(*)::int as n from ${X(1)}
        where exists (select 1 from drive_report_rows w where w.dd_id = x.i and w.line_type = x.t)
          and not exists (select 1 from drive_report_rows w where w.dd_id = x.i and w.line_type = x.t
                            and w.fee_cents = x.f and w.tip_cents = x.p and w.refund_cents = x.r and w.adjustment_cents = x.a)`, cols)).rows[0]!.n);
    const nuevas = (await c.query<{ id: string }>(
      `insert into drive_report_rows (upload_id, dd_id, line_type, external_delivery_id, city_id, report_day, fee_cents, tip_cents, refund_cents, adjustment_cents)
       select $1::bigint, x.i, x.t, x.e, 'x', x.d::date, x.f, x.p, x.r, x.a from ${X(2)}
       on conflict (dd_id, line_type, external_delivery_id, report_day, fee_cents, tip_cents, refund_cents, adjustment_cents) do nothing returning id::text`, [id, ...cols])).rows.map((x) => x.id);
    // Cada fila (nueva o repetida) queda enlazada a esta carga: si otra carga que la trajo se anula, esta la sigue sosteniendo.
    await c.query(
      `insert into drive_report_links (row_id, upload_id)
       select w.id, $1::bigint from ${X(2)} join drive_report_rows w on w.dd_id = x.i and w.line_type = x.t and w.external_delivery_id = x.e and w.report_day = x.d::date
          and w.fee_cents = x.f and w.tip_cents = x.p and w.refund_cents = x.r and w.adjustment_cents = x.a
       on conflict do nothing`, [id, ...cols]);
    // Los días que hay que volver a correr por las filas nuevas: el de la aceptación de su entrega (de cualquier fecha) o el del reporte (A5).
    const tocados = (await c.query<Tocado>(
      `select distinct to_char(${DIA_DE_FILA}, 'YYYY-MM-DD') as dia, r.city_id as ciudad from drive_report_rows r left join drive_deliveries d on d.id = r.delivery_id
        where r.id = any($1::bigint[]) order by 1, 2`, [nuevas])).rows;
    if (quien.source === "csv") await auditar(c, { actor: quien.s.id, action: "drive.reporte_subir", targetKind: "drive_report_upload", targetId: id, city: ciudades.length === 1 ? ciudades[0]! : null,
      after: { desde: L.desde, hasta: L.hasta, filas: F.length, nuevas: nuevas.length, corregidas, huella: sha.slice(0, 16), ciudades }, reason: motivo });
    return { id, n: nuevas.length, corregidas, tocados };
  });
  return { ok: true, carga: r.id, nuevas: r.n, repetidas: L.filas.length - r.n, corregidas: r.corregidas, desde: L.desde, hasta: L.hasta, ciudades, tocados: r.tocados };
}

/* Los días y ciudades con algo de DoorDash entre dos días (entregas aceptadas o filas del reporte). */
async function diasConDrive(desde: string, hasta: string, ciudades: string[] | null): Promise<Tocado[]> {
  return (await db().query<Tocado>(
    `select distinct to_char(x.dia, 'YYYY-MM-DD') as dia, x.ciudad from (
       select (d.accepted_at at time zone 'America/New_York')::date as dia, d.city_id as ciudad from drive_deliveries d
        where d.accepted_at >= ${DIA_DESDE("$1")} and d.accepted_at < ${DIA_HASTA("$2")} and ($3::text[] is null or d.city_id = any($3::text[]))
       union
       select r.report_day, r.city_id from drive_report_rows r where r.report_day between $1::date and $2::date and ($3::text[] is null or r.city_id = any($3::text[]))) x
      order by 1, 2`, [desde, hasta, ciudades])).rows;
}
/* Volver a correr los días que tocó una carga o una anulación (hasta CORRIDAS_POR_CARGA; el resto, el barrido). */
/* Un día que falla no deja sin turno a los demás (N3): se anota cuál y se dice al final. */
async function correrTocados(L: Tocado[], quien: { por: "barrido" } | { por: "equipo"; staffId: string; motivo: string }): Promise<{ dias: number; difs: number; resto: number; fallidos: string[] }> {
  const hoy = (await db().query<{ d: string }>(`select to_char((now() at time zone 'America/New_York')::date, 'YYYY-MM-DD') as d`)).rows[0]!.d;
  const U = [...new Map(L.filter((x) => x.dia < hoy).map((x) => [`${x.dia}|${x.ciudad}`, x])).values()].sort((a, b) => (a.dia + a.ciudad).localeCompare(b.dia + b.ciudad));
  let difs = 0;
  const fallidos: string[] = [];
  for (const x of U.slice(0, CORRIDAS_POR_CARGA)) {
    try { difs += (await conciliarDriveDia(x.dia, x.ciudad, quien)).diferencias; } catch (e) {
      fallidos.push(`${x.ciudad} ${x.dia}`);
      console.error(`[drive] conciliación ${x.ciudad} ${x.dia}: ${String((e as Error)?.message ?? e).slice(0, 200)}`);
    }
  }
  return { dias: Math.min(U.length, CORRIDAS_POR_CARGA) - fallidos.length, difs, resto: Math.max(0, U.length - CORRIDAS_POR_CARGA), fallidos };
}

/* ── El reporte de UN día por la Reporting API (A6): el pedido queda anotado aunque falle; se retoma su report_id; espera creciente ── */
export async function reporteDelDiaDrive(dia: string): Promise<string> {
  if (!DIA.test(dia)) return "día";
  const modo = modoDrive();
  if (modo === "apagado") return "apagado";
  await db().query(`insert into drive_report_requests (report_day) values ($1::date) on conflict (report_day) do nothing`, [dia]);
  // Un día ya cargado se pide UNA vez más pasadas 48 h (N5): DoorDash anota tarde algunas filas (ajustes, reembolsos). Lo repetido solo se enlaza.
  await db().query(
    `update drive_report_requests set status = 'pendiente', upload_id = null, report_id = null, attempts = 0, last_error = null, rounds = 2, next_at = now(), updated_at = now()
      where report_day = $1::date and status = 'lista' and rounds = 1 and updated_at < now() - interval '48 hours'`, [dia]);
  // Tomarlo (un proceso a la vez): se corre su próxima vez 15 minutos, por si este proceso cae a la mitad.
  const p = (await db().query<{ rid: string | null }>(
    `update drive_report_requests set next_at = now() + interval '15 minutes', updated_at = now()
      where report_day = $1::date and status = 'pendiente' and next_at <= now() returning report_id as rid`, [dia])).rows[0];
  if (!p) return "no toca";
  const fallo = async (codigo: string, olvidar: boolean) => {
    await db().query(
      `update drive_report_requests set attempts = attempts + 1, last_error = $2, report_id = case when $3 then null else report_id end, updated_at = now(),
              next_at = now() + least(interval '6 hours', interval '15 minutes' * power(2, least(attempts, 10)))
        where report_day = $1::date`, [dia, /^[a-z0-9_]{1,60}$/.test(codigo) ? codigo : "otro", olvidar]);
    return codigo;
  };
  let rid = p.rid;
  if (!rid) {
    const c = await crearReporteDrive(dia, dia);
    if (!c.ok) return fallo(c.codigo, false);
    rid = c.id;
    await db().query(`update drive_report_requests set report_id = $2, updated_at = now() where report_day = $1::date`, [dia, rid]);
  }
  const g = await estadoReporteDrive(rid);
  // DoorDash no lo pudo hacer o ya no lo tiene: se pide otro la próxima vez. Otro fallo: se retoma el mismo.
  if (!g.ok) return fallo(g.codigo, g.codigo === "reporte_fallo" || g.estado === 404);
  if (!g.listo) return fallo("en_curso", false);
  const k = await cargarReporteDrive(g.csv, { source: modo === "simulador" ? "simulador" : "api", rango: { desde: dia, hasta: dia } });
  if (!k.ok) return fallo("carga", true);
  await db().query(`update drive_report_requests set status = 'lista', upload_id = $2::bigint, last_error = null, updated_at = now() where report_day = $1::date`, [dia, k.carga]);
  return `${k.nuevas} nuevas${k.corregidas ? `, ${k.corregidas} corregidas` : ""}`;
}

/* ── El barrido ── */
export async function conciliarDriveAyer(o: { sinHora?: boolean; reportes?: boolean } = {}): Promise<string> {
  const h = (await db().query<{ hora: number; cfg: number; hoy: string; desde: string; hasta: string }>(
    `select extract(hour from now() at time zone 'America/New_York')::int as hora, cfg_int('conciliacion_hora') as cfg,
            to_char((now() at time zone 'America/New_York')::date, 'YYYY-MM-DD') as hoy,
            to_char((now() at time zone 'America/New_York')::date - ${DIAS_BARRIDO}, 'YYYY-MM-DD') as desde,
            to_char((now() at time zone 'America/New_York')::date - 1, 'YYYY-MM-DD') as hasta`)).rows[0]!;
  if (h.hora < h.cfg && !o.sinHora) return "todavía no";
  return barrerConciliacionDrive({ reportes: o.reportes ?? true });
}
/* Lo que hace el barrido pasada la hora (las pruebas lo llaman con sinHora y sin pedir reportes). */
async function barrerConciliacionDrive(o: { reportes: boolean }): Promise<string> {
  const h = (await db().query<{ hoy: string; desde: string; hasta: string }>(
    `select to_char((now() at time zone 'America/New_York')::date, 'YYYY-MM-DD') as hoy,
            to_char((now() at time zone 'America/New_York')::date - ${DIAS_BARRIDO}, 'YYYY-MM-DD') as desde,
            to_char((now() at time zone 'America/New_York')::date - 1, 'YYYY-MM-DD') as hasta`)).rows[0]!;
  const out: string[] = [], B = new Fallos("driveConciliacion");
  // (1) El reporte de la API, un día por pedido (los de la ventana que no están listos y cuya espera pasó; sin acceso o sin llaves, cada uno espera más).
  if (o.reportes && modoDrive() !== "apagado") {
    for (let i = DIAS_BARRIDO; i >= 1; i--) {
      const dia = (await db().query<{ d: string }>(`select to_char((now() at time zone 'America/New_York')::date - $1::int, 'YYYY-MM-DD') as d`, [i])).rows[0]!.d;
      const x = await B.uno(`reporte ${dia}`, () => reporteDelDiaDrive(dia));
      if (x && x !== "no toca") out.push(`reporte ${dia}: ${x}`);
    }
  }
  // (2) Los días que tocan (A5): sin correr en la ventana; cubiertos por una carga más nueva que su corrida; o, de CUALQUIER fecha, con filas del reporte,
  // anulaciones de cargas o asientos del libro posteriores a su última corrida (lo de los últimos 8 días: el barrido corre cada día).
  const tocan = (await db().query<Tocado>(
    `with cand as (
       select (d.accepted_at at time zone 'America/New_York')::date as dia, d.city_id as ciudad, null::timestamptz as t from drive_deliveries d
        where d.accepted_at >= ${DIA_DESDE("$1")} and d.accepted_at < ${DIA_HASTA("$2")}
       union all
       select r.report_day, r.city_id, null from drive_report_rows r where r.report_day between $1::date and $2::date
       union all
       select ${DIA_DE_FILA}, r.city_id, k.created_at from drive_report_links k join drive_report_rows r on r.id = k.row_id left join drive_deliveries d on d.id = r.delivery_id
        where k.created_at > now() - interval '8 days'
       union all
       select ${DIA_DE_FILA}, r.city_id, n.created_at from drive_report_upload_notes n join drive_report_links k on k.upload_id = n.upload_id
         join drive_report_rows r on r.id = k.row_id left join drive_deliveries d on d.id = r.delivery_id
        where n.action = 'annulled' and n.created_at > now() - interval '8 days'
       union all
       select (d.accepted_at at time zone 'America/New_York')::date, d.city_id, l.created_at from drive_ledger l join drive_deliveries d on d.id = l.delivery_id
        where l.created_at > now() - interval '8 days' and d.accepted_at is not null),
     g as (select dia, ciudad, max(t) as t from cand group by dia, ciudad)
     select to_char(g.dia, 'YYYY-MM-DD') as dia, g.ciudad from g
       left join lateral (select r.finished_at from drive_reconciliations r where r.city_id = g.ciudad and r.day = g.dia order by r.id desc limit 1) r on true
      where g.dia < $3::date and (r.finished_at is null or g.t > r.finished_at
         or exists (select 1 from drive_report_uploads u where g.dia between u.day_from and u.day_to and (u.cities is null or g.ciudad = any(u.cities)) and u.created_at > r.finished_at))
      order by g.dia, g.ciudad limit ${CORRIDAS_POR_BARRIDO}`, [h.desde, h.hasta, h.hoy])).rows;
  // Cada día por su cuenta (N3): uno que falla no deja sin turno a los demás; al final la tarea sale fallida diciendo cuáles (lib/barrido-uno.ts).
  await B.cada(tocan, (x) => `${x.ciudad} ${x.dia}`, async (x) => {
    const r = await conciliarDriveDia(x.dia, x.ciudad);
    out.push(`${x.ciudad} ${x.dia}: ${r.estado}${r.diferencias ? ` (${r.diferencias})` : ""}`);
  });
  // (3) Un día sin reporte a los DIAS_SIN_REPORTE días: el equipo sube el CSV del portal (una alerta por día y ciudad).
  const viejos = (await db().query<{ dia: string; ciudad: string }>(
    `select to_char(r.day, 'YYYY-MM-DD') as dia, r.city_id as ciudad from drive_reconciliations r
      where r.day between (now() at time zone 'America/New_York')::date - ${DIAS_BARRIDO} and (now() at time zone 'America/New_York')::date - ${DIAS_SIN_REPORTE}
        and r.id = (select max(y.id) from drive_reconciliations y where y.city_id = r.city_id and y.day = r.day) and r.status = 'sin_reporte'`)).rows;
  const al = await import("./dinero-alertas");
  for (const v of viejos) await al.alertar("drive_recon", `drive:sin_reporte:${v.ciudad}:${v.dia}`, { monto: 0, ciudad: v.ciudad, detalle: {
    es: `No hay reporte de DoorDash del ${v.dia} y ya pasaron ${DIAS_SIN_REPORTE} días: baja el CSV de la factura en el portal de DoorDash y súbelo en Transacciones › DoorDash › Conciliación`,
    en: `There is no DoorDash report for ${v.dia} and ${DIAS_SIN_REPORTE} days have passed: download the invoice CSV from the DoorDash portal and upload it in Transactions › DoorDash › Reconciliation` } });
  B.fin();
  return out.join(" · ") || "nada que conciliar";
}

/* ── Super Admin › Transacciones › DoorDash › Conciliación ── */
export type EstadoDia = "sin_correr" | "sin_reporte" | "cuadra" | "open" | "explained" | "closed";
export type FilaDia = { dia: string; ciudad: string; nombre: string; estado: EstadoDia; diferencias: number; abiertas: number; difCents: number; libroN: number; reporteN: number; corrio: string | null };
/* Una carga del reporte con su estado (un CSV se anula con dos firmas: una persona lo pide y otra lo confirma). */
export type CargaDrive = {
  id: string; fuente: string; cuando: string; quien: string | null; desde: string; hasta: string; filas: number; ciudades: string[] | null; motivo: string | null;
  estado: "vigente" | "pedida" | "anulada"; pedida: { quien: string; mia: boolean; motivo: string } | null; puede: boolean;
};
export type VistaConciliacion = {
  dias: FilaDia[]; mas: string | null; abiertas: number; abiertasCents: number; tope: number;
  carga: { fuente: string; cuando: string; quien: string | null; desde: string; hasta: string } | null; cargas: CargaDrive[]; puede: boolean; modo: string;
};
const QUIEN = (u: string) => `coalesce(nullif(trim(coalesce(${u}.first_name, '') || ' ' || left(coalesce(${u}.last_name, ''), 1)), ''), '—')`;
const ISO = (c: string) => `to_char((${c}) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`;
export const POR_PAGINA_CONC = 20;
export const CARGAS_A_LA_VISTA = 8;
export async function vistaConciliacion(s: Staff, f: { ciudad: string | null; despues: string | null }): Promise<VistaConciliacion | null> {
  if (!s.puede("tx", "ver")) return null;
  const cs = f.ciudad ? (enAlcance(s, f.ciudad) ? [f.ciudad] : []) : s.cities;
  if (f.ciudad && !cs.length) return null;
  // Cursor «AAAA-MM-DD|ciudad»: los días de antes (o del mismo día, las ciudades de después).
  const cur = f.despues && /^\d{4}-\d{2}-\d{2}\|[a-z0-9-]{1,40}$/.test(f.despues) ? f.despues.split("|") : null;
  const dias = (await db().query<FilaDia & { abiertas: number }>(
    `select to_char(x.day, 'YYYY-MM-DD') as dia, x.city_id as ciudad, ci.name as nombre, e.estado, e.diferencias, e.abiertas, e.diferencia_cents::int as "difCents",
            e.libro_n as "libroN", e.reporte_n as "reporteN", ${ISO("e.corrio_at")} as corrio
       from (select distinct r.day, r.city_id from drive_reconciliations r
              where ($1::text[] = '{}' or r.city_id = any($1::text[])) and ($2::date is null or (r.day, r.city_id) < ($2::date, $3::text))
              order by r.day desc, r.city_id desc limit $4) x
       join cities ci on ci.id = x.city_id, lateral drive_conciliacion_del_dia(x.day, x.city_id) e
      order by x.day desc, x.city_id desc`, [cs, cur?.[0] ?? null, cur?.[1] ?? null, POR_PAGINA_CONC + 1])).rows;
  const mas = dias.length > POR_PAGINA_CONC ? `${dias[POR_PAGINA_CONC - 1]!.dia}|${dias[POR_PAGINA_CONC - 1]!.ciudad}` : null;
  // Lo abierto de los últimos 60 días (las diferencias de la última corrida de cada día que siguen «open»).
  const ab = (await db().query<{ n: number; c: number }>(
    `select count(*)::int as n, coalesce(sum(abs(d.diff_cents)), 0)::int as c
       from drive_reconciliations r join drive_reconciliation_diffs d on d.run_id = r.id
      where r.day >= (now() at time zone 'America/New_York')::date - 60 and ($1::text[] = '{}' or r.city_id = any($1::text[]))
        and r.id = (select max(y.id) from drive_reconciliations y where y.city_id = r.city_id and y.day = r.day)
        and drive_dif_estado(d.day, d.city_id, d.diff_key) = 'open'`, [cs])).rows[0]!;
  // Las últimas cargas que quien mira puede ver (de la API o de un CSV de sus ciudades), con su estado.
  const cargas = (await db().query<Omit<CargaDrive, "puede" | "pedida"> & { ult: string | null; pq: string | null; pmia: boolean | null; pm: string | null }>(
    `select u.id::text, u.source as fuente, ${ISO("u.created_at")} as cuando, case when u.created_by is null then null else ${QUIEN("p")} end as quien,
            to_char(u.day_from, 'YYYY-MM-DD') as desde, to_char(u.day_to, 'YYYY-MM-DD') as hasta, u.rows_total as filas, u.cities as ciudades, u.reason as motivo,
            n.action as ult, case when n.staff_id is null then null else ${QUIEN("q")} end as pq, coalesce(cuenta_que_queda(n.staff_id) = cuenta_que_queda($2::uuid), false) as pmia, n.reason as pm,
            case n.action when 'annulled' then 'anulada' when 'annul_requested' then 'pedida' else 'vigente' end as estado
       from drive_report_uploads u left join users p on p.id = u.created_by
       left join lateral (select x.* from drive_report_upload_notes x where x.upload_id = u.id order by x.id desc limit 1) n on true left join users q on q.id = n.staff_id
      where ($1::text[] = '{}' or u.cities is null or u.cities <@ $1::text[]) order by u.id desc limit ${CARGAS_A_LA_VISTA}`, [cs, s.id])).rows;
  const tope = Number((await db().query<{ v: number }>(`select cfg_int('drive_conciliacion_firma_cents') as v`)).rows[0]!.v);
  const puede = s.puede("tx", "aprobar");
  const ult = cargas[0] ?? null;
  return {
    dias: dias.slice(0, POR_PAGINA_CONC), mas, abiertas: ab.n, abiertasCents: ab.c, tope, puede, modo: modoDrive(),
    carga: ult ? { fuente: ult.fuente, cuando: ult.cuando, quien: ult.quien, desde: ult.desde, hasta: ult.hasta } : null,
    cargas: cargas.map(({ ult: _u, pq, pmia, pm, ...c }) => ({ ...c, pedida: c.estado === "pedida" ? { quien: pq ?? "—", mia: !!pmia, motivo: pm ?? "" } : null,
      puede: puede && c.fuente === "csv" && c.estado !== "anulada" && (c.ciudades ?? []).every((x) => enRol(s, x)) })),
  };
}

export type NotaDif = { accion: "explained" | "close_requested" | "closed" | "reopened" | "reopened_auto"; quien: string | null; mia: boolean; motivo: string; cuando: string; dif: number };
export type FilaDifDrive = {
  key: string; clase: ClaseDif; externo: string; numero: string | null; negocio: string | null; libro: number; reporte: number; dif: number; arrastrada: boolean;
  estado: "open" | "explained" | "closed"; pedidoCierre: { quien: string; mio: boolean } | null; notas: NotaDif[]; suyo: boolean; grande: boolean;
};
export type DiaDrive = {
  dia: string; ciudad: string; nombre: string; estado: EstadoDia; corrio: string | null; por: string | null; quien: string | null; diferencias: number; abiertas: number;
  libroN: number; reporteN: number; libroCents: number; reporteCents: number; difs: FilaDifDrive[]; mas: string | null; tope: number; puede: boolean; cubierto: boolean;
};
export const DIFS_POR_PAGINA = 50;
export async function diaConciliacion(s: Staff, dia: string, ciudad: string, despues: string | null = null): Promise<DiaDrive | null> {
  if (!s.puede("tx", "ver") || !DIA.test(dia) || !CIUDAD.test(ciudad) || !enAlcance(s, ciudad)) return null;
  const r = (await db().query<{ nombre: string; estado: EstadoDia; corrio: string | null; run: string | null; por: string | null; quien: string | null; diferencias: number; abiertas: number; libroN: number; reporteN: number; libroCents: number; reporteCents: number; cubierto: boolean }>(
    `select ci.name as nombre, e.estado, ${ISO("e.corrio_at")} as corrio, e.run_id::text as run, x.por, case when x.actor_id is null then null else ${QUIEN("p")} end as quien,
            e.diferencias, e.abiertas, e.libro_n as "libroN", e.reporte_n as "reporteN", e.libro_cents::int as "libroCents", e.reporte_cents::int as "reporteCents",
            drive_dia_cubierto($1::date, $2) as cubierto
       from cities ci, lateral drive_conciliacion_del_dia($1::date, $2) e left join drive_reconciliations x on x.id = e.run_id left join users p on p.id = x.actor_id
      where ci.id = $2`, [dia, ciudad])).rows[0];
  if (!r) return null;
  const tope = Number((await db().query<{ v: number }>(`select cfg_int('drive_conciliacion_firma_cents') as v`)).rows[0]!.v);
  // Por páginas (cursor «|monto|id» de la última vista: de la más grande a la más chica, sin cortar en un número fijo).
  const cur = despues && /^\|\d{1,12}\|\d{1,18}$/.test(despues) ? despues.slice(1).split("|") : null;
  const difs = r.run ? (await db().query<Omit<FilaDifDrive, "notas" | "suyo" | "grande" | "pedidoCierre"> & { negocioId: string | null; id: string }>(
    `select d.id::text, d.diff_key as key, d.clase, case when ${OPERACION_DELICADA("o")} then 'Entrega ' || dd.id else d.external_delivery_id end as externo, case when not ${OPERACION_DELICADA("o")} then o.number end as numero, b.name as negocio, d.business_id as "negocioId",
            d.ledger_cents::int as libro, d.report_cents::int as reporte, d.diff_cents::int as dif, d.carried as arrastrada, drive_dif_estado(d.day, d.city_id, d.diff_key) as estado
       from drive_reconciliation_diffs d left join drive_deliveries dd on dd.id = d.delivery_id left join operations o on o.id = dd.operation_id left join businesses b on b.id = d.business_id
      where d.run_id = $1::bigint and ($2::bigint is null or (abs(d.diff_cents), -d.id) < ($2::bigint, -$3::bigint))
      order by abs(d.diff_cents) desc, d.id limit $4`, [r.run, cur?.[0] ?? null, cur?.[1] ?? null, DIFS_POR_PAGINA + 1])).rows : [];
  const mas = difs.length > DIFS_POR_PAGINA ? `|${Math.abs(difs[DIFS_POR_PAGINA - 1]!.dif)}|${difs[DIFS_POR_PAGINA - 1]!.id}` : null;
  const pag = difs.slice(0, DIFS_POR_PAGINA);
  // «mía»: de la persona de quien mira (cuenta_que_queda de las dos, como la segunda firma de la base), no solo de la misma cuenta. Sin persona: el sistema.
  const notas = pag.length ? (await db().query<{ key: string; accion: NotaDif["accion"]; mia: boolean; quien: string | null; motivo: string; cuando: string; dif: number }>(
    `select n.diff_key as key, n.action as accion, coalesce(cuenta_que_queda(n.staff_id) = cuenta_que_queda($4::uuid), false) as mia,
            case when n.staff_id is null then null else ${QUIEN("p")} end as quien, n.reason as motivo, ${ISO("n.created_at")} as cuando, n.diff_cents::int as dif
       from drive_reconciliation_notes n left join users p on p.id = n.staff_id
      where n.city_id = $1 and n.day = $2::date and n.diff_key = any($3::text[]) order by n.id`, [ciudad, dia, pag.map((d) => d.key), s.id])).rows : [];
  const suyos = await susNegocios(db(), s.id);
  return {
    dia, ciudad, nombre: r.nombre, estado: r.estado, corrio: r.corrio, por: r.por, quien: r.quien, diferencias: r.diferencias, abiertas: r.abiertas,
    libroN: r.libroN, reporteN: r.reporteN, libroCents: r.libroCents, reporteCents: r.reporteCents, mas, tope, puede: s.puede("tx", "aprobar") && enRol(s, ciudad), cubierto: r.cubierto,
    difs: pag.map(({ negocioId, id: _id, ...d }) => {
      const N = notas.filter((n) => n.key === d.key), ult = N[N.length - 1];
      return { ...d, suyo: !!negocioId && suyos.has(negocioId), grande: Math.abs(d.dif) > tope,
        pedidoCierre: ult?.accion === "close_requested" && ult.dif === d.dif ? { quien: ult.quien ?? "—", mio: ult.mia } : null,
        notas: N.map((n) => ({ accion: n.accion, quien: n.quien, mia: n.mia, motivo: n.motivo, cuando: n.cuando, dif: n.dif })) };
    }),
  };
}

/* Explicar, cerrar (o pedir el cierre de una grande) y reabrir una diferencia. Quien firma, firma el MONTO que vio (dif): si la corrida lo cambió mientras
   miraba, no se firma. La base vuelve a exigir el orden, el monto y la segunda firma. */
export type AccionDif = "explicar" | "cerrar" | "reabrir";
export async function notaDriveDif(s: Staff, x: { dia: string; ciudad: string; key: string; accion: AccionDif; motivo: string; dif: number }): Promise<{ ok: true; msg: Bi } | { ok: false; msg: Bi }> {
  if (!s.puede("tx", "aprobar")) return no("Tu rol no decide sobre dinero.", "Your role doesn't decide on money.");
  if (!DIA.test(String(x.dia)) || !CIUDAD.test(String(x.ciudad)) || !LLAVE.test(String(x.key)) || !["explicar", "cerrar", "reabrir"].includes(String(x.accion)) || !Number.isSafeInteger(x.dif)) return no("Esa diferencia no existe.", "That difference does not exist.");
  if (!enRol(s, x.ciudad)) return no("Esa ciudad no es de tu rol.", "That city is not in your role.");
  const m = motivoDe(x.motivo);
  if (!m) return no("Escribe el motivo (de 3 a 300 letras): queda en la auditoría.", "Write the reason (3 to 300 characters): it goes in the audit log.");
  const d = (await db().query<{ negocio: string | null; dif: number }>(
    `select business_id as negocio, diff_cents::int as dif from drive_reconciliation_diffs where city_id = $1 and day = $2::date and diff_key = $3 order by run_id desc limit 1`, [x.ciudad, x.dia, x.key])).rows[0];
  if (!d) return no("Esa diferencia no existe.", "That difference does not exist.");
  if (await esSuNegocio(db(), s.id, d.negocio)) return no("Ese dinero es de un negocio tuyo: lo decide otra persona del equipo.", "That money belongs to a business of yours: another team member decides it.");
  if (d.dif !== x.dif) return no(`Esa diferencia cambió de monto (ahora ${usd(d.dif)}): mírala otra vez.`, `That difference changed amount (now ${usd(d.dif)}): look at it again.`);
  try {
    return await tx(async (c) => {
      let accion: "explained" | "close_requested" | "closed" | "reopened" = x.accion === "explicar" ? "explained" : x.accion === "reabrir" ? "reopened" : "closed";
      if (accion === "closed") {
        // Por encima del tope: la primera persona pide el cierre (de ese monto); la segunda (otra) lo cierra. La base lo vuelve a exigir.
        const tope = Number((await c.query<{ v: number }>(`select cfg_int('drive_conciliacion_firma_cents') as v`)).rows[0]!.v);
        const ult = (await c.query<{ action: string; dif: number }>(`select n.action, n.diff_cents::int as dif from drive_reconciliation_notes n where n.city_id = $1 and n.day = $2::date and n.diff_key = $3 order by n.id desc limit 1`,
          [x.ciudad, x.dia, x.key])).rows[0];
        if (Math.abs(d.dif) > tope && (ult?.action !== "close_requested" || ult.dif !== d.dif)) accion = "close_requested";
      }
      await c.query(`insert into drive_reconciliation_notes (day, city_id, diff_key, action, staff_id, reason, diff_cents) values ($1::date, $2, $3, $4, $5::uuid, $6, $7::bigint)`, [x.dia, x.ciudad, x.key, accion, s.id, m, x.dif]);
      await auditar(c, { actor: s.id, action: `drive.conciliacion_${accion}`, targetKind: "drive_reconciliation_diff", targetId: `${x.ciudad}:${x.dia}:${x.key}`, city: x.ciudad, after: { accion, diferencia: d.dif }, reason: m });
      // La alerta del dinero de esa diferencia sigue su estado: cerrada → resuelta; reabierta → reabierta (con quién y el mismo motivo).
      if (accion === "closed" || accion === "reopened") await (await import("./dinero-alertas")).notaDriveReconEnTx(c, `drive:${x.key}`, accion === "closed" ? "resuelta" : "reabierta", s.id, m);
      const msg: Record<typeof accion, Bi> = {
        explained: { es: "Explicada. Quedó en la auditoría.", en: "Explained. It's in the audit log." },
        close_requested: { es: "Pediste el cierre: la cierra otra persona del equipo. Quedó en la auditoría.", en: "You asked to close it: another team member closes it. It's in the audit log." },
        closed: { es: "Cerrada. Quedó en la auditoría.", en: "Closed. It's in the audit log." },
        reopened: { es: "Otra vez abierta. Quedó en la auditoría.", en: "Open again. It's in the audit log." },
      };
      return { ok: true as const, msg: msg[accion] };
    });
  } catch (e) {
    const h = (e as { hint?: string })?.hint;
    if (h === "drive_firma") return no("Esta diferencia es grande: la cierra otra persona del equipo, no quien pidió el cierre.", "This difference is large: another team member closes it, not whoever asked to close it.");
    if (h === "drive_nota") return no("Esa diferencia ya cambió (otra persona o la conciliación la movió). Mira cómo quedó.", "That difference already changed (someone else or the reconciliation moved it). See how it stands.");
    throw e;
  }
}

/* «Conciliar otra vez» un día y una ciudad (con su motivo y en la auditoría, en la transacción de la corrida). */
export async function conciliarDriveOtraVez(s: Staff, dia: string, ciudad: string, motivo: string): Promise<{ ok: true; r: Corrida } | { ok: false; msg: Bi }> {
  if (!s.puede("tx", "aprobar")) return no("Tu rol no decide sobre dinero.", "Your role doesn't decide on money.");
  if (!DIA.test(String(dia)) || !CIUDAD.test(String(ciudad))) return no("Elige un día y una ciudad.", "Pick a day and a city.");
  if (!enRol(s, ciudad)) return no("Esa ciudad no es de tu rol.", "That city is not in your role.");
  const hoy = (await db().query<{ d: string }>(`select to_char((now() at time zone 'America/New_York')::date, 'YYYY-MM-DD') as d`)).rows[0]!.d;
  if (dia >= hoy) return no("Elige un día que ya terminó.", "Pick a day that has already ended.");
  const m = motivoDe(motivo);
  if (!m) return no("Escribe el motivo (de 3 a 300 letras): queda en la auditoría.", "Write the reason (3 to 300 characters): it goes in the audit log.");
  return { ok: true, r: await conciliarDriveDia(dia, ciudad, { por: "equipo", staffId: s.id, motivo: m }) };
}

/* Subir el CSV del portal: se carga (validado) y se vuelven a correr los días que cubre en sus ciudades y el de aceptación de cada entrega con filas nuevas. */
export async function subirReporteDrive(s: Staff, texto: string, motivo: string): Promise<{ ok: true; msg: Bi } | { ok: false; msg: Bi }> {
  if (!s.puede("tx", "aprobar")) return no("Tu rol no decide sobre dinero.", "Your role doesn't decide on money.");
  if (typeof texto !== "string") return no("Elige el archivo CSV del reporte.", "Choose the report's CSV file.");
  const k = await cargarReporteDrive(texto, { source: "csv", s, motivo });
  if (!k.ok) return k;
  const m = motivoDe(motivo)!;
  const r = await correrTocados([...(await diasConDrive(k.desde, k.hasta, k.ciudades)), ...k.tocados], { por: "equipo", staffId: s.id, motivo: m });
  const corr = k.corregidas ? { es: ` ${k.corregidas} ${k.corregidas === 1 ? "corrige" : "corrigen"} lo que ya estaba (queda como diferencia).`, en: ` ${k.corregidas} ${k.corregidas === 1 ? "corrects" : "correct"} what was there (it shows as a difference).` } : { es: "", en: "" };
  const resto = { es: (r.resto ? ` El barrido sigue con ${r.resto} más.` : "") + fallaron(r.fallidos).es, en: (r.resto ? ` The sweep goes on with ${r.resto} more.` : "") + fallaron(r.fallidos).en };
  return { ok: true, msg: {
    es: `Reporte cargado: ${k.nuevas} filas nuevas${k.repetidas ? ` y ${k.repetidas} que ya estaban` : ""}, del ${k.desde} al ${k.hasta}.${corr.es} ${r.dias} ${r.dias === 1 ? "día conciliado" : "días conciliados"}: ${r.difs} ${r.difs === 1 ? "diferencia" : "diferencias"}.${resto.es}`,
    en: `Report loaded: ${k.nuevas} new rows${k.repetidas ? ` and ${k.repetidas} already there` : ""}, from ${k.desde} to ${k.hasta}.${corr.en} ${r.dias} ${r.dias === 1 ? "day" : "days"} reconciled: ${r.difs} ${r.difs === 1 ? "difference" : "differences"}.${resto.en}` } };
}

/* Anular un CSV del equipo (A4): una persona lo pide, OTRA lo confirma (la base lo exige) o alguien lo mantiene. Al anularse, lo que trajo deja de contar y
   se vuelven a correr sus días (lo que vuelva a verse, vuelve a estar abierto con su alerta). */
export type AccionCarga = "pedir" | "anular" | "mantener";
export async function anularCargaDrive(s: Staff, x: { carga: string; accion: AccionCarga; motivo: string }): Promise<{ ok: true; msg: Bi } | { ok: false; msg: Bi }> {
  if (!s.puede("tx", "aprobar")) return no("Tu rol no decide sobre dinero.", "Your role doesn't decide on money.");
  if (!/^\d{1,18}$/.test(String(x.carga)) || !["pedir", "anular", "mantener"].includes(String(x.accion))) return no("Esa carga no existe.", "That upload does not exist.");
  const m = motivoDe(x.motivo);
  if (!m) return no("Escribe el motivo (de 3 a 300 letras): queda en la auditoría.", "Write the reason (3 to 300 characters): it goes in the audit log.");
  const u = (await db().query<{ source: string; cities: string[] | null; desde: string; hasta: string }>(
    `select source, cities, to_char(day_from, 'YYYY-MM-DD') as desde, to_char(day_to, 'YYYY-MM-DD') as hasta from drive_report_uploads where id = $1::bigint`, [x.carga])).rows[0];
  if (!u || u.source !== "csv") return no("Solo se anula un CSV que subió el equipo.", "Only a CSV uploaded by the team can be voided.");
  const fuera = (u.cities ?? []).filter((c) => !enRol(s, c));
  if (fuera.length) return no(`Esa carga trae ciudades que no son de tu rol (${fuera.join(", ")}).`, `That upload has cities outside your role (${fuera.join(", ")}).`);
  const accion = x.accion === "pedir" ? "annul_requested" : x.accion === "anular" ? "annulled" : "kept";
  try {
    await tx(async (c) => {
      await c.query(`insert into drive_report_upload_notes (upload_id, action, staff_id, reason) values ($1::bigint, $2, $3::uuid, $4)`, [x.carga, accion, s.id, m]);
      await auditar(c, { actor: s.id, action: `drive.carga_${accion}`, targetKind: "drive_report_upload", targetId: x.carga, city: u.cities?.length === 1 ? u.cities[0]! : null, after: { accion }, reason: m });
    });
  } catch (e) {
    const h = (e as { hint?: string })?.hint;
    if (h === "drive_firma") return no("La anulación la confirma otra persona del equipo, no quien la pidió.", "Another team member confirms the voiding, not whoever asked for it.");
    if (h === "drive_carga") return no("Esa carga ya cambió (otra persona la movió). Mira cómo quedó.", "That upload already changed (someone else moved it). See how it stands.");
    throw e;
  }
  if (accion === "annul_requested") return { ok: true, msg: { es: "Pediste anular la carga: la confirma otra persona del equipo. Quedó en la auditoría.", en: "You asked to void the upload: another team member confirms it. It's in the audit log." } };
  if (accion === "kept") return { ok: true, msg: { es: "La carga sigue vigente. Quedó en la auditoría.", en: "The upload stays in effect. It's in the audit log." } };
  const tocados = (await db().query<Tocado>(
    `select distinct to_char(${DIA_DE_FILA}, 'YYYY-MM-DD') as dia, r.city_id as ciudad from drive_report_links k join drive_report_rows r on r.id = k.row_id
       left join drive_deliveries d on d.id = r.delivery_id where k.upload_id = $1::bigint`, [x.carga])).rows;
  const r = await correrTocados([...(await diasConDrive(u.desde, u.hasta, u.cities)), ...tocados], { por: "equipo", staffId: s.id, motivo: m });
  return { ok: true, msg: {
    es: `Carga anulada: lo que trajo ya no cuenta. ${r.dias} ${r.dias === 1 ? "día conciliado" : "días conciliados"} otra vez: ${r.difs} ${r.difs === 1 ? "diferencia" : "diferencias"}.${r.resto ? ` El barrido sigue con ${r.resto} más.` : ""}${fallaron(r.fallidos).es}`,
    en: `Upload voided: what it brought no longer counts. ${r.dias} ${r.dias === 1 ? "day" : "days"} reconciled again: ${r.difs} ${r.difs === 1 ? "difference" : "differences"}.${r.resto ? ` The sweep goes on with ${r.resto} more.` : ""}${fallaron(r.fallidos).en}` } };
}
/* Los días que no se pudieron conciliar en una subida o anulación: se dicen; el barrido los vuelve a intentar. */
function fallaron(f: string[]): Bi {
  if (!f.length) return { es: "", en: "" };
  const l = f.slice(0, 5).join(", ") + (f.length > 5 ? "…" : "");
  return { es: ` No se pudo conciliar ${l}: el barrido lo vuelve a intentar.`, en: ` Could not reconcile ${l}: the sweep retries it.` };
}
