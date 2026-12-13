import "server-only";
import { createHash } from "node:crypto";
import { auditar, type Staff } from "./admin";
import { db, tx } from "./db";
import { CLASE, compararDrive, leerReporteDrive, llaveDif, type ClaseDif, type Diferencia, type FilaReporte, type LibroEntrega, type ReporteEntrega } from "./drive-conciliacion-calculo";
import { modoDrive, reporteDrive, REPORTE_MAX_BYTES } from "./drive-proveedor";
import { esSuNegocio, susNegocios } from "./su-persona";
import { usd } from "./dinero-comun";

/* 9dd-9 (BN; plan docs/diseno/plan/doordash-drive.md §4.9, §2.6; migración 0425) · LA CONCILIACIÓN DIARIA con DoorDash Drive. El libro (drive_ledger, el
   cierre y el recobro de cada entrega) contra el reporte de DoorDash, entrega por entrega, por día (hora del Este) y ciudad.
   · El reporte: la Reporting API (DRIVE_INVOICE_TRANSACTIONS) por el adaptador (drive-proveedor › reporteDrive; en pruebas, su simulador) una vez al día, y
     mientras DoorDash no dé el acceso, el CSV del portal que el equipo sube en Super Admin › Transacciones › DoorDash › Conciliación (validado entero:
     tamaño, filas, columnas, ids, fechas y montos; una fila mala rechaza la carga). Lo cargado es de SOLO INSERCIÓN e idempotente por el id de DoorDash.
   · La corrida (conciliarDriveDia): las entregas aceptadas ese día y las del reporte de ese día; la corrida y sus diferencias se escriben juntas (la base
     las cuenta al confirmar). Cada diferencia abre UNA alerta del dinero por clase y entrega (drive_recon) y queda «open» hasta que alguien la explica o la
     cierra con su motivo; una diferencia grande (drive_conciliacion_firma_cents) la cierra OTRA persona (la base lo exige). Si otra corrida del día ya no
     la ve (llegó el reporte, un asiento la corrigió), su alerta se cierra sola. Nada se «arregla» solo: un asiento nuevo con su motivo (§4.9).
   · El barrido (conciliarDriveAyer): a la hora de la conciliación de Stripe, los últimos 7 días que no corrieron o que tienen un reporte más nuevo que su
     corrida; un día sin reporte a los 3 días alerta al equipo (hay que subir el CSV).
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
export const DIAS_BARRIDO = 7;
export const DIAS_SIN_REPORTE = 3;

/* ── Lo que se compara de un día y una ciudad (cuatro consultas, sin N+1) ── */
async function datosDelDia(c: Q, dia: string, ciudad: string): Promise<{ libro: LibroEntrega[]; reporte: ReporteEntrega[]; cubierto: boolean }> {
  const ext = (await c.query<{ e: string }>(
    `select d.external_delivery_id as e from drive_deliveries d
      where d.city_id = $2 and d.accepted_at >= ${DIA_DESDE("$1")} and d.accepted_at < ${DIA_HASTA("$1")}
     union
     select distinct r.external_delivery_id from drive_report_rows r
      where r.city_id = $2 and r.report_day = $1::date
        and not exists (select 1 from drive_deliveries d where d.external_delivery_id = r.external_delivery_id and d.accepted_at is not null
                          and not (d.accepted_at >= ${DIA_DESDE("$1")} and d.accepted_at < ${DIA_HASTA("$1")}))`, [dia, ciudad])).rows.map((x) => x.e);
  const cubierto = !!(await c.query(`select 1 from drive_report_uploads u where $1::date between u.day_from and u.day_to limit 1`, [dia])).rowCount;
  if (!ext.length) return { libro: [], reporte: [], cubierto };
  const libro = (await c.query<LibroEntrega>(
    `select d.external_delivery_id as externo, d.id::text as entrega, d.business_id as negocio, d.accepted_at is not null as aceptada, d.status as estado, k.closing as cierre,
            coalesce(-sum(l.amount_cents) filter (where l.kind in ('fee', 'cancel_fee', 'return_fee')), 0)::int as costo,
            coalesce(-sum(l.amount_cents) filter (where l.kind = 'tip'), 0)::int as propina,
            coalesce(sum(l.amount_cents) filter (where l.kind = 'credit'), 0)::int as credito,
            count(l.id) filter (where l.kind = 'fee')::int as fees, count(l.id) filter (where l.kind = 'tip')::int as tips,
            coalesce(d.fee_cents + d.tax_cents, 0)::int as "costoAceptado", coalesce(d.tip_cents, 0)::int as "propinaAceptada",
            (select coalesce(sum(r.amount_cents), 0) from drive_recoveries r where r.delivery_id = d.id and r.kind in ('reverse', 'carry'))::int as recobro
       from drive_deliveries d left join drive_closures k on k.delivery_id = d.id left join drive_ledger l on l.delivery_id = d.id
      where d.external_delivery_id = any($1::text[]) group by d.id, k.closing`, [ext])).rows;
  const reporte = (await c.query<ReporteEntrega>(
    `select external_delivery_id as externo, count(*)::int as filas, coalesce(sum(fee_cents), 0)::int as fee, coalesce(sum(tip_cents), 0)::int as tip,
            coalesce(sum(refund_cents), 0)::int as refund, coalesce(sum(adjustment_cents), 0)::int as ajuste
       from drive_report_rows where external_delivery_id = any($1::text[]) group by external_delivery_id`, [ext])).rows;
  return { libro, reporte, cubierto };
}

/* ── La corrida de un día y una ciudad ── */
export type Corrida = { dia: string; ciudad: string; estado: "cuadra" | "diferencias" | "sin_reporte"; id: string; diferencias: number; nuevas: number };
export async function conciliarDriveDia(dia: string, ciudad: string, quien: { por: "barrido" } | { por: "equipo"; staffId: string; motivo: string } = { por: "barrido" }): Promise<Corrida> {
  if (!DIA.test(dia) || !CIUDAD.test(ciudad)) throw new Error("conciliarDriveDia: día AAAA-MM-DD y ciudad");
  const started = new Date().toISOString();
  const r = await tx(async (c) => {
    // Una corrida a la vez por día y ciudad (el barrido y una persona no escriben dos corridas cruzadas).
    await c.query(`select pg_advisory_xact_lock(hashtext($1))`, [`drive_conciliacion:${ciudad}:${dia}`]);
    const D = await datosDelDia(c, dia, ciudad);
    const k = compararDrive(D.libro, D.reporte, { cubierto: D.cubierto });
    const estado = k.difs.length ? "diferencias" : !D.cubierto && k.reporteN === 0 ? "sin_reporte" : "cuadra";
    const suma = k.difs.reduce((a, x) => a + x.dif, 0);
    const id = (await c.query<{ id: string }>(
      `insert into drive_reconciliations (day, city_id, status, por, actor_id, ledger_n, report_n, ledger_cents, report_cents, diffs, diff_cents, started_at)
       values ($1::date, $2, $3, $4, $5::uuid, $6, $7, $8, $9, $10, $11, $12::timestamptz) returning id::text`,
      [dia, ciudad, estado, quien.por, quien.por === "equipo" ? quien.staffId : null, k.libroN, k.reporteN, k.libroCents, k.reporteCents, k.difs.length, suma, started])).rows[0]!.id;
    if (k.difs.length) {
      await c.query(
        `insert into drive_reconciliation_diffs (run_id, day, city_id, diff_key, clase, external_delivery_id, delivery_id, business_id, ledger_cents, report_cents, diff_cents)
         select $1::bigint, $2::date, $3, x.k, x.c, x.e, x.d::bigint, x.b, x.l, x.r, x.f
           from unnest($4::text[], $5::text[], $6::text[], $7::text[], $8::text[], $9::bigint[], $10::bigint[], $11::bigint[]) as x(k, c, e, d, b, l, r, f)`,
        [id, dia, ciudad, k.difs.map(llaveDif), k.difs.map((x) => x.clase), k.difs.map((x) => x.externo), k.difs.map((x) => x.entrega), k.difs.map((x) => x.negocio),
          k.difs.map((x) => x.libro), k.difs.map((x) => x.reporte), k.difs.map((x) => x.dif)]);
    }
    if (quien.por === "equipo") await auditar(c, { actor: quien.staffId, action: "drive.conciliar", targetKind: "drive_reconciliation", targetId: `${ciudad}:${dia}`, city: ciudad,
      after: { dia, estado, diferencias: k.difs.length, corrida: id }, reason: quien.motivo });
    // Las diferencias de la corrida anterior del mismo día que esta ya no ve: su alerta se cierra sola (después del commit).
    const antes = (await c.query<{ k: string }>(
      `select distinct d.diff_key as k from drive_reconciliation_diffs d where d.city_id = $1 and d.day = $2::date and d.run_id <> $3::bigint and not (d.diff_key = any($4::text[]))`,
      [ciudad, dia, id, k.difs.map(llaveDif)])).rows.map((x) => x.k);
    return { id, estado, difs: k.difs, antes };
  });
  let nuevas = 0;
  const al = await import("./dinero-alertas");
  for (const d of r.difs) {
    // Una alerta por clase y entrega (money_alerts, única): solo la primera vez avisa al equipo de dinero de la ciudad. Una ya cerrada por el equipo no se reabre.
    if (await al.alertar("drive_recon", `drive:${llaveDif(d)}`, { monto: Math.abs(d.dif), negocio: d.negocio, ciudad, detalle: detalleDe(d, dia) })) nuevas++;
  }
  for (const key of r.antes) await al.cerrarAlertaSola("drive_recon", `drive:${key}`, { es: "La conciliación de DoorDash de ese día ya cuadra", en: "That day's DoorDash reconciliation now matches" });
  return { dia, ciudad, estado: r.estado as Corrida["estado"], id: r.id, diferencias: r.difs.length, nuevas };
}
function detalleDe(d: Diferencia, dia: string): Bi {
  const que = CLASE[d.clase], interna = d.clase === "libro_incompleto" || d.clase === "recobro";
  return {
    es: `${que.es} (${d.externo}, ${dia}): el libro dice ${usd(d.libro)} y ${interna ? "debería ser" : "DoorDash dice"} ${usd(d.reporte)}. Explícala o ciérrala con su motivo en Transacciones › DoorDash › Conciliación`,
    en: `${que.en} (${d.externo}, ${dia}): the ledger says ${usd(d.libro)} and ${interna ? "it should be" : "DoorDash says"} ${usd(d.reporte)}. Explain or close it with its reason in Transactions › DoorDash › Reconciliation`,
  };
}

/* ── Cargar el reporte (la API o el CSV del equipo) ── */
export type Carga = { ok: true; carga: string; nuevas: number; repetidas: number; desde: string; hasta: string; ciudades: string[] } | { ok: false; msg: Bi };
export async function cargarReporteDrive(texto: string, quien: { source: "api" | "simulador"; maxBytes?: number } | { source: "csv"; s: Staff; motivo: string }): Promise<Carga> {
  const L = leerReporteDrive(texto, { maxBytes: quien.source === "csv" ? undefined : quien.maxBytes ?? REPORTE_MAX_BYTES });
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
    const id = (await c.query<{ id: string }>(
      `insert into drive_report_uploads (source, day_from, day_to, file_sha256, rows_total, created_by, reason) values ($1, $2::date, $3::date, $4, $5, $6::uuid, $7) returning id::text`,
      [quien.source, L.desde, L.hasta, sha, L.filas.length, quien.source === "csv" ? quien.s.id : null, motivo])).rows[0]!.id;
    const F: FilaReporte[] = L.filas;
    const n = (await c.query(
      `insert into drive_report_rows (upload_id, dd_id, line_type, external_delivery_id, city_id, report_day, fee_cents, tip_cents, refund_cents, adjustment_cents)
       select $1::bigint, x.i, x.t, x.e, 'x', x.d::date, x.f, x.p, x.r, x.a
         from unnest($2::text[], $3::text[], $4::text[], $5::text[], $6::int[], $7::int[], $8::int[], $9::int[]) as x(i, t, e, d, f, p, r, a)
       on conflict (dd_id, line_type) do nothing returning id`,
      [id, F.map((f) => f.ddId), F.map((f) => f.tipo), F.map((f) => f.externo), F.map((f) => f.dia), F.map((f) => f.fee), F.map((f) => f.tip), F.map((f) => f.refund), F.map((f) => f.ajuste)])).rowCount ?? 0;
    if (quien.source === "csv") await auditar(c, { actor: quien.s.id, action: "drive.reporte_subir", targetKind: "drive_report_upload", targetId: id, city: ciudades.length === 1 ? ciudades[0]! : null,
      after: { desde: L.desde, hasta: L.hasta, filas: F.length, nuevas: n, huella: sha.slice(0, 16), ciudades }, reason: motivo });
    return { id, n };
  });
  return { ok: true, carga: r.id, nuevas: r.n, repetidas: L.filas.length - r.n, desde: L.desde, hasta: L.hasta, ciudades };
}

/* Los días y ciudades con algo de DoorDash entre dos días (entregas aceptadas o filas del reporte). */
async function diasConDrive(desde: string, hasta: string, ciudades: string[] | null): Promise<{ dia: string; ciudad: string }[]> {
  return (await db().query<{ dia: string; ciudad: string }>(
    `select distinct to_char(x.dia, 'YYYY-MM-DD') as dia, x.ciudad from (
       select (d.accepted_at at time zone 'America/New_York')::date as dia, d.city_id as ciudad from drive_deliveries d
        where d.accepted_at >= ${DIA_DESDE("$1")} and d.accepted_at < ${DIA_HASTA("$2")} and ($3::text[] is null or d.city_id = any($3::text[]))
       union
       select r.report_day, r.city_id from drive_report_rows r where r.report_day between $1::date and $2::date and ($3::text[] is null or r.city_id = any($3::text[]))) x
      order by 1, 2`, [desde, hasta, ciudades])).rows;
}

/* ── El barrido ── */
export async function conciliarDriveAyer(): Promise<string> {
  const h = (await db().query<{ hora: number; cfg: number; hoy: string; desde: string; hasta: string }>(
    `select extract(hour from now() at time zone 'America/New_York')::int as hora, cfg_int('conciliacion_hora') as cfg,
            to_char((now() at time zone 'America/New_York')::date, 'YYYY-MM-DD') as hoy,
            to_char((now() at time zone 'America/New_York')::date - ${DIAS_BARRIDO}, 'YYYY-MM-DD') as desde,
            to_char((now() at time zone 'America/New_York')::date - 1, 'YYYY-MM-DD') as hasta`)).rows[0]!;
  if (h.hora < h.cfg) return "todavía no";
  const out: string[] = [];
  // (1) El reporte de la API, una vez al día (sin acceso o sin llaves, se sigue con lo que subió el equipo).
  const modo = modoDrive();
  if (modo !== "apagado" && !(await db().query(`select 1 from drive_report_uploads where source in ('api', 'simulador') and created_at >= ${DIA_DESDE("$1")} limit 1`, [h.hoy])).rowCount) {
    const rp = await reporteDrive(h.desde, h.hasta);
    if (rp.ok) { const k = await cargarReporteDrive(rp.csv, { source: modo === "simulador" ? "simulador" : "api" }); out.push(k.ok ? `reporte: ${k.nuevas} nuevas` : `reporte: ${k.msg.es}`); }
    else out.push(`reporte: ${rp.codigo}`);
  }
  // (2) Los días que no corrieron, o con un reporte más nuevo que su última corrida.
  const L = await diasConDrive(h.desde, h.hasta, null);
  const tocan = (await db().query<{ dia: string; ciudad: string }>(
    `select x.dia, x.ciudad from unnest($1::text[], $2::text[]) as x(dia, ciudad)
      left join lateral (select r.finished_at from drive_reconciliations r where r.city_id = x.ciudad and r.day = x.dia::date order by r.id desc limit 1) r on true
      where r.finished_at is null or exists (select 1 from drive_report_uploads u where x.dia::date between u.day_from and u.day_to and u.created_at > r.finished_at)`,
    [L.map((x) => x.dia), L.map((x) => x.ciudad)])).rows;
  for (const x of tocan) {
    const r = await conciliarDriveDia(x.dia, x.ciudad);
    out.push(`${x.ciudad} ${x.dia}: ${r.estado}${r.diferencias ? ` (${r.diferencias})` : ""}`);
  }
  // (3) Un día sin reporte a los DIAS_SIN_REPORTE días: el equipo sube el CSV del portal (una alerta por día y ciudad).
  const viejos = (await db().query<{ dia: string; ciudad: string }>(
    `select to_char(r.day, 'YYYY-MM-DD') as dia, r.city_id as ciudad from drive_reconciliations r
      where r.day between (now() at time zone 'America/New_York')::date - ${DIAS_BARRIDO} and (now() at time zone 'America/New_York')::date - ${DIAS_SIN_REPORTE}
        and r.id = (select max(y.id) from drive_reconciliations y where y.city_id = r.city_id and y.day = r.day) and r.status = 'sin_reporte'`)).rows;
  const al = await import("./dinero-alertas");
  for (const v of viejos) await al.alertar("drive_recon", `drive:sin_reporte:${v.ciudad}:${v.dia}`, { monto: 0, ciudad: v.ciudad, detalle: {
    es: `No hay reporte de DoorDash del ${v.dia} y ya pasaron ${DIAS_SIN_REPORTE} días: baja el CSV de la factura en el portal de DoorDash y súbelo en Transacciones › DoorDash › Conciliación`,
    en: `There is no DoorDash report for ${v.dia} and ${DIAS_SIN_REPORTE} days have passed: download the invoice CSV from the DoorDash portal and upload it in Transactions › DoorDash › Reconciliation` } });
  return out.join(" · ") || "nada que conciliar";
}

/* ── Super Admin › Transacciones › DoorDash › Conciliación ── */
export type EstadoDia = "sin_correr" | "sin_reporte" | "cuadra" | "open" | "explained" | "closed";
export type FilaDia = { dia: string; ciudad: string; nombre: string; estado: EstadoDia; diferencias: number; abiertas: number; difCents: number; libroN: number; reporteN: number; corrio: string | null };
export type VistaConciliacion = {
  dias: FilaDia[]; mas: string | null; abiertas: number; abiertasCents: number; tope: number;
  carga: { fuente: string; cuando: string; quien: string | null; desde: string; hasta: string } | null; puede: boolean; modo: string;
};
const QUIEN = (u: string) => `coalesce(nullif(trim(coalesce(${u}.first_name, '') || ' ' || left(coalesce(${u}.last_name, ''), 1)), ''), '—')`;
const ISO = (c: string) => `to_char((${c}) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`;
export const POR_PAGINA_CONC = 20;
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
  const carga = (await db().query<{ fuente: string; cuando: string; quien: string | null; desde: string; hasta: string }>(
    `select u.source as fuente, ${ISO("u.created_at")} as cuando, case when u.created_by is null then null else ${QUIEN("p")} end as quien,
            to_char(u.day_from, 'YYYY-MM-DD') as desde, to_char(u.day_to, 'YYYY-MM-DD') as hasta
       from drive_report_uploads u left join users p on p.id = u.created_by order by u.id desc limit 1`)).rows[0] ?? null;
  const tope = Number((await db().query<{ v: number }>(`select cfg_int('drive_conciliacion_firma_cents') as v`)).rows[0]!.v);
  return { dias: dias.slice(0, POR_PAGINA_CONC), mas, abiertas: ab.n, abiertasCents: ab.c, tope, carga, puede: s.puede("tx", "aprobar"), modo: modoDrive() };
}

export type NotaDif = { accion: "explained" | "close_requested" | "closed" | "reopened"; quien: string; mia: boolean; motivo: string; cuando: string };
export type FilaDifDrive = {
  key: string; clase: ClaseDif; externo: string; numero: string | null; negocio: string | null; libro: number; reporte: number; dif: number;
  estado: "open" | "explained" | "closed"; pedidoCierre: { quien: string; mio: boolean } | null; notas: NotaDif[]; suyo: boolean; grande: boolean;
};
export type DiaDrive = {
  dia: string; ciudad: string; nombre: string; estado: EstadoDia; corrio: string | null; por: string | null; quien: string | null;
  libroN: number; reporteN: number; libroCents: number; reporteCents: number; difs: FilaDifDrive[]; tope: number; puede: boolean; cubierto: boolean;
};
export async function diaConciliacion(s: Staff, dia: string, ciudad: string): Promise<DiaDrive | null> {
  if (!s.puede("tx", "ver") || !DIA.test(dia) || !CIUDAD.test(ciudad) || !enAlcance(s, ciudad)) return null;
  const r = (await db().query<{ nombre: string; estado: EstadoDia; corrio: string | null; run: string | null; por: string | null; quien: string | null; libroN: number; reporteN: number; libroCents: number; reporteCents: number; cubierto: boolean }>(
    `select ci.name as nombre, e.estado, ${ISO("e.corrio_at")} as corrio, e.run_id::text as run, x.por, case when x.actor_id is null then null else ${QUIEN("p")} end as quien,
            e.libro_n as "libroN", e.reporte_n as "reporteN", e.libro_cents::int as "libroCents", e.reporte_cents::int as "reporteCents",
            exists (select 1 from drive_report_uploads u where $1::date between u.day_from and u.day_to) as cubierto
       from cities ci, lateral drive_conciliacion_del_dia($1::date, $2) e left join drive_reconciliations x on x.id = e.run_id left join users p on p.id = x.actor_id
      where ci.id = $2`, [dia, ciudad])).rows[0];
  if (!r) return null;
  const tope = Number((await db().query<{ v: number }>(`select cfg_int('drive_conciliacion_firma_cents') as v`)).rows[0]!.v);
  const difs = r.run ? (await db().query<Omit<FilaDifDrive, "notas" | "suyo" | "grande" | "pedidoCierre"> & { negocioId: string | null }>(
    `select d.diff_key as key, d.clase, d.external_delivery_id as externo, o.number as numero, b.name as negocio, d.business_id as "negocioId",
            d.ledger_cents::int as libro, d.report_cents::int as reporte, d.diff_cents::int as dif, drive_dif_estado(d.day, d.city_id, d.diff_key) as estado
       from drive_reconciliation_diffs d left join drive_deliveries dd on dd.id = d.delivery_id left join operations o on o.id = dd.operation_id left join businesses b on b.id = d.business_id
      where d.run_id = $1::bigint order by abs(d.diff_cents) desc, d.id limit 200`, [r.run])).rows : [];
  // «mía»: de la persona de quien mira (cuenta_que_queda de las dos, como la segunda firma de la base), no solo de la misma cuenta.
  const notas = difs.length ? (await db().query<{ key: string; accion: NotaDif["accion"]; mia: boolean; quien: string; motivo: string; cuando: string }>(
    `select n.diff_key as key, n.action as accion, coalesce(cuenta_que_queda(n.staff_id) = cuenta_que_queda($4::uuid), false) as mia, ${QUIEN("p")} as quien, n.reason as motivo, ${ISO("n.created_at")} as cuando
       from drive_reconciliation_notes n join users p on p.id = n.staff_id
      where n.city_id = $1 and n.day = $2::date and n.diff_key = any($3::text[]) order by n.id`, [ciudad, dia, difs.map((d) => d.key), s.id])).rows : [];
  const suyos = await susNegocios(db(), s.id);
  return {
    dia, ciudad, nombre: r.nombre, estado: r.estado, corrio: r.corrio, por: r.por, quien: r.quien, libroN: r.libroN, reporteN: r.reporteN, libroCents: r.libroCents, reporteCents: r.reporteCents,
    tope, puede: s.puede("tx", "aprobar") && enRol(s, ciudad), cubierto: r.cubierto,
    difs: difs.map(({ negocioId, ...d }) => {
      const N = notas.filter((n) => n.key === d.key), ult = N[N.length - 1];
      return { ...d, suyo: !!negocioId && suyos.has(negocioId), grande: Math.abs(d.dif) > tope,
        pedidoCierre: ult?.accion === "close_requested" ? { quien: ult.quien, mio: ult.mia } : null,
        notas: N.map((n) => ({ accion: n.accion, quien: n.quien, mia: n.mia, motivo: n.motivo, cuando: n.cuando })) };
    }),
  };
}

/* Explicar, cerrar (o pedir el cierre de una grande) y reabrir una diferencia. La base vuelve a exigir el orden y la segunda firma. */
export type AccionDif = "explicar" | "cerrar" | "reabrir";
export async function notaDriveDif(s: Staff, x: { dia: string; ciudad: string; key: string; accion: AccionDif; motivo: string }): Promise<{ ok: true; msg: Bi } | { ok: false; msg: Bi }> {
  if (!s.puede("tx", "aprobar")) return no("Tu rol no decide sobre dinero.", "Your role doesn't decide on money.");
  if (!DIA.test(String(x.dia)) || !CIUDAD.test(String(x.ciudad)) || !LLAVE.test(String(x.key)) || !["explicar", "cerrar", "reabrir"].includes(String(x.accion))) return no("Esa diferencia no existe.", "That difference does not exist.");
  if (!enRol(s, x.ciudad)) return no("Esa ciudad no es de tu rol.", "That city is not in your role.");
  const m = motivoDe(x.motivo);
  if (!m) return no("Escribe el motivo (de 3 a 300 letras): queda en la auditoría.", "Write the reason (3 to 300 characters): it goes in the audit log.");
  const d = (await db().query<{ negocio: string | null; dif: number }>(
    `select business_id as negocio, diff_cents::int as dif from drive_reconciliation_diffs where city_id = $1 and day = $2::date and diff_key = $3 order by run_id desc limit 1`, [x.ciudad, x.dia, x.key])).rows[0];
  if (!d) return no("Esa diferencia no existe.", "That difference does not exist.");
  if (await esSuNegocio(db(), s.id, d.negocio)) return no("Ese dinero es de un negocio tuyo: lo decide otra persona del equipo.", "That money belongs to a business of yours: another team member decides it.");
  try {
    return await tx(async (c) => {
      let accion: "explained" | "close_requested" | "closed" | "reopened" = x.accion === "explicar" ? "explained" : x.accion === "reabrir" ? "reopened" : "closed";
      if (accion === "closed") {
        // Por encima del tope: la primera persona pide el cierre; la segunda (otra) lo cierra. La base lo vuelve a exigir.
        const tope = Number((await c.query<{ v: number }>(`select cfg_int('drive_conciliacion_firma_cents') as v`)).rows[0]!.v);
        const ult = (await c.query<{ action: string; staff: string }>(`select action, staff_id::text as staff from drive_reconciliation_notes where city_id = $1 and day = $2::date and diff_key = $3 order by id desc limit 1`,
          [x.ciudad, x.dia, x.key])).rows[0];
        if (Math.abs(d.dif) > tope && ult?.action !== "close_requested") accion = "close_requested";
      }
      await c.query(`insert into drive_reconciliation_notes (day, city_id, diff_key, action, staff_id, reason) values ($1::date, $2, $3, $4, $5::uuid, $6)`, [x.dia, x.ciudad, x.key, accion, s.id, m]);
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
    if (h === "drive_nota") return no("Esa diferencia ya cambió (otra persona la movió). Mira cómo quedó.", "That difference already changed (someone else moved it). See how it stands.");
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

/* Subir el CSV del portal: se carga (validado) y se concilian los días que cubre, en las ciudades que trae. */
export async function subirReporteDrive(s: Staff, texto: string, motivo: string): Promise<{ ok: true; msg: Bi } | { ok: false; msg: Bi }> {
  if (!s.puede("tx", "aprobar")) return no("Tu rol no decide sobre dinero.", "Your role doesn't decide on money.");
  if (typeof texto !== "string") return no("Elige el archivo CSV del reporte.", "Choose the report's CSV file.");
  const k = await cargarReporteDrive(texto, { source: "csv", s, motivo });
  if (!k.ok) return k;
  const m = motivoDe(motivo)!;
  const L = await diasConDrive(k.desde, k.hasta, k.ciudades);
  let difs = 0;
  for (const x of L) difs += (await conciliarDriveDia(x.dia, x.ciudad, { por: "equipo", staffId: s.id, motivo: m })).diferencias;
  return { ok: true, msg: {
    es: `Reporte cargado: ${k.nuevas} filas nuevas${k.repetidas ? ` y ${k.repetidas} que ya estaban` : ""}, del ${k.desde} al ${k.hasta}. ${L.length} ${L.length === 1 ? "día conciliado" : "días conciliados"}: ${difs} ${difs === 1 ? "diferencia" : "diferencias"}.`,
    en: `Report loaded: ${k.nuevas} new rows${k.repetidas ? ` and ${k.repetidas} already there` : ""}, from ${k.desde} to ${k.hasta}. ${L.length} ${L.length === 1 ? "day" : "days"} reconciled: ${difs} ${difs === 1 ? "difference" : "differences"}.` } };
}
