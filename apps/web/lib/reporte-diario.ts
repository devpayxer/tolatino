import "server-only";
import { auditar, type Staff } from "./admin";
import { avisar } from "./avisos";
import { cfgSql } from "./config";
import { COLAS, slaCase, type Cola } from "./colas";
import { BASE_URL, encolar } from "./correo";
import { marco, type Fila } from "./correo/plantillas";
import { db, tx } from "./db";
import { dbAnalisis } from "./db-analisis";
import { gastoFotosMes, resumenFotos, type ResumenFotos } from "./fotos-resumen";
import { dosIdiomas } from "@/lib/dos-idiomas";

/* 9g · El reporte diario al fundador (HERRAMIENTAS #31, PLAN §5 guardián «Reporte diario»; fase9-apertura.md §4 9g). A las 7:30 AM de Hazleton, por
   correo y push, a los Admins activos: negocios nuevos de ayer, operaciones, dinero, errores, vueltas atrás, colas vencidas, lo que vigilan los
   guardianes en vivo y «lo que necesita de ti» (los pasos pendientes de Sistema › Apps › «Lo que te toca»). Uno por día (founder_reports, solo
   inserción: el cuerpo y a dónde salió). Si a las 8:00 no salió (o salió tarde), queda la alerta del día y un aviso a los Admins (guardián
   reporteDiarioSale). Solo cifras, nombres de negocios y los pasos del fundador: nunca una persona (guardián analiticaSinPersonas).
   La conciliación de ayer con Stripe la da conciliacion_del_dia() (0141, 9k); el último despliegue, deploy_releases (0145); las vueltas atrás de ayer las cuenta vueltas_atras_del_dia() (0145, 9o: el azul/verde las anota en
   deploy_releases). */
export const HORA_REPORTE = { h: 7, m: 30 };       // 7:30 AM de Hazleton
export const HORA_ALERTA = { h: 8, m: 0 };         // si a las 8:00 no salió, alerta
const MIN = (x: { h: number; m: number }) => x.h * 60 + x.m;
const usd = (c: number) => `$${(c / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`; /* dinero fijo: super admin */

export type CuerpoReporte = {
  dia: string; ayer: string;
  negocios: { nuevos: number; nombres: string[] };
  operaciones: { enviadas: number; aceptadas: number; hechas: number; canceladas: number };
  dinero: { bruto: number; comision: number; devuelto: number; mrr: number; conciliacion: null | { ok: boolean; diferencia: number } };
  errores: { grupos_nuevos: number; eventos: number; barrido: string[] };
  vueltas: null | { n: number };
  despliegue: null | { commit: string; result: string; entorno: string };
  colas: { cola: string; n: number }[]; soporte_vencidos: number;
  guardianes: { sobreventa: number; compa_pct: number | null; errores_vivos: number; connect_cents: number; connect_tope: number; voz_cents?: number; voz_tope?: number };
  pendientes: { paquete: string; es: string; en: string }[];
  /* R3 · Revisión automática de las fotos públicas (AJ): lo de ayer por capa, el gasto del mes de la segunda opinión y cinco publicadas por los modelos, al azar,
     para mirar. Solo números y la dirección pública de la foto; nunca quién la subió. Ausente en los reportes de antes. */
  fotos?: { totales: ResumenFotos["totales"]; porCapa: ResumenFotos["porCapa"]; gastoUsd: number; topeUsd: number; muestra: { mediaId: string; capa: string; url: string }[] } | null;
};

/* Las cifras de ayer (día de Hazleton). Lectura por la base de análisis; nada de una persona. */
export async function armarReporte(): Promise<CuerpoReporte> {
  const sla = slaCase(cfgSql);
  const AYER = `((now() at time zone 'America/New_York')::date - 1)`;
  const [dias, neg, ops, din, mrr, err, bar, colas, sop, sv, cg, vu, con, dep, cx, vz] = await Promise.all([
    dbAnalisis().query<{ dia: string; ayer: string }>(`select (now() at time zone 'America/New_York')::date::text as dia, ${AYER}::text as ayer`),
    dbAnalisis().query<{ n: number; nombres: string[] }>(
      `select count(*)::int as n, coalesce((array_agg(b.name order by b.created_at))[1:5], '{}') as nombres from businesses b
        where (b.created_at at time zone 'America/New_York')::date = ${AYER} and b.status = 'active'`),
    dbAnalisis().query<{ enviadas: number; aceptadas: number; hechas: number; canceladas: number }>(
      `select count(*) filter (where (o.sent_at at time zone 'America/New_York')::date = ${AYER})::int as enviadas,
              count(*) filter (where (o.confirmed_at at time zone 'America/New_York')::date = ${AYER})::int as aceptadas,
              count(*) filter (where (o.done_at at time zone 'America/New_York')::date = ${AYER})::int as hechas,
              count(*) filter (where (o.cancelled_at at time zone 'America/New_York')::date = ${AYER})::int as canceladas
         from operations o where o.updated_at > now() - interval '3 days' and o.kind <> 'plan'`),   // los cobros de un plan ya contratado no son una operación nueva
    dbAnalisis().query<{ bruto: number; comision: number; devuelto: number }>(
      `select coalesce(sum(x.bruto_cents), 0)::float8 as bruto, coalesce(sum(x.comision_cents), 0)::float8 as comision, coalesce(sum(x.devuelto_cents), 0)::float8 as devuelto
         from metricas_dinero_dia x where x.dia = ${AYER}`),
    dbAnalisis().query<{ mrr: number }>(
      `select coalesce(sum(f.mrr_cents), 0)::float8 as mrr from (select distinct on (x.city_id) x.mrr_cents from metricas_pro_dia x where x.mrr_cents is not null order by x.city_id, x.dia desc) f`),
    dbAnalisis().query<{ grupos: number; eventos: number; vivos: number }>(
      `select (select count(*) from app_error_groups g where (g.first_seen at time zone 'America/New_York')::date = ${AYER})::int as grupos,
              (select count(*) from app_error_events v where (v.at at time zone 'America/New_York')::date = ${AYER} and not v.is_test)::int as eventos,
              (select count(*) from app_error_groups g where g.status = 'nuevo')::int as vivos`),
    dbAnalisis().query<{ name: string }>(`select replace(name, 'barrido.', '') as name from system_jobs where name like 'barrido.%' and last_error is not null and last_run_at > now() - interval '1 day' order by name limit 10`),
    dbAnalisis().query<{ queue: Cola; n: number }>(
      `select q.queue, count(*)::int as n from queue_items q where q.status = 'open' and q.subject_kind <> 'retencion_legal' and q.subject_kind <> 'baneo_revision' and extract(epoch from now() - q.opened_at) > (${sla}) * 3600 group by 1 order by 2 desc`),
    dbAnalisis().query<{ n: number }>(`select count(*)::int as n from support_cases c where c.status in ('new', 'in_progress', 'reopened') and c.first_reply_at is null and c.sla_due_at < now()`),
    dbAnalisis().query<{ n: number }>(`select count(*)::int as n from evt_sobreventa`),
    dbAnalisis().query<{ pct: number | null }>(
      `select case when cfg_int('compa_tope_mes_cents') > 0 then least(100, floor((coalesce(s.spent_microusd, 0) / 10000.0) / cfg_int('compa_tope_mes_cents') * 100))::int end as pct
         from (select 1) x left join compa_spend_month s on s.month = compa_mes()`),
    dbAnalisis().query<{ n: number }>(`select vueltas_atras_del_dia(${AYER}) as n`),
    // 9k · La conciliación de ayer con Stripe (conciliacion_del_dia, 0141): si corrió, si quedó alguna diferencia sin dueño y cuánto.
    dbAnalisis().query<{ corrio: boolean; sin_dueno: number; dif: string }>(`select corrio, sin_dueno, diferencia_cents::text as dif from conciliacion_del_dia(${AYER})`),
    // 9j · El último despliegue y su resultado (deploy_releases, 9o): solo sale lo que pasó el CI (tipos, guardianes, pruebas) y el deploy lo anota.
    dbAnalisis().query<{ commit: string; result: string; entorno: string }>(`select commit_sha as commit, result, entorno from deploy_releases order by finished_at desc, id desc limit 1`),
    // 9w-2 · Costos › Connect: lo estimado del mes de los pagos a repartidores (connect_costo_mes, 0269) y su aviso.
    dbAnalisis().query<{ costo: string; tope: number }>(`select c.costo_cents::text as costo, coalesce(cfg_int('connect_tope_mes_cents'), 20000) as tope from connect_costo_mes() c`),
    // 9w-6 · Costos › Llamada oculta: lo estimado del mes (llamada_costo_mes, 0273) y su tope (al llegar, «Llamar» deja de aparecer).
    dbAnalisis().query<{ costo: string; tope: number }>(`select c.costo_cents::text as costo, coalesce(cfg_int('llamada_tope_mes_cents'), 5000) as tope from llamada_costo_mes() c`),
  ]);
  // Lo que necesita del fundador: los pasos pendientes de «Lo que te toca» (Sistema › Apps). Si no se puede saber (sin red), se dice.
  let pendientes: CuerpoReporte["pendientes"] = [];
  try {
    const { loQueTeToca } = await import("./tiendas/paquete");
    pendientes = (await loQueTeToca()).flatMap((p) => p.pasos.filter((x) => x.estado !== "hecho").map((x) => ({ paquete: p.k, es: x.t.es, en: x.t.en })));
  } catch { pendientes = [{ paquete: "?", es: "No se pudo leer «Lo que te toca» (míralo en Sistema › Apps)", en: "Could not read «Your part» (see System › Apps)" }]; }
  const d = din.rows[0]!;
  // R3 · Las fotos de ayer (la revisión automática). Si no se pueden leer, el reporte sale igual, sin ese bloque.
  let fotos: CuerpoReporte["fotos"] = null;
  try {
    const [r, g] = await Promise.all([resumenFotos(1, 0), gastoFotosMes()]);
    fotos = { totales: r.totales, porCapa: r.porCapa, gastoUsd: g.gastadoUsd, topeUsd: g.topeUsd, muestra: r.muestra.map((x) => ({ mediaId: x.mediaId, capa: x.capa, url: x.url })) };
  } catch { fotos = null; }
  return {
    fotos,
    dia: dias.rows[0]!.dia, ayer: dias.rows[0]!.ayer,
    negocios: { nuevos: neg.rows[0]!.n, nombres: neg.rows[0]!.nombres ?? [] },
    operaciones: ops.rows[0]!,
    dinero: { bruto: d.bruto, comision: d.comision, devuelto: d.devuelto, mrr: mrr.rows[0]?.mrr ?? 0, conciliacion: con.rows[0]?.corrio ? { ok: con.rows[0].sin_dueno === 0 && Number(con.rows[0].dif) === 0, diferencia: Number(con.rows[0].dif) } : null },   // 9k: conciliación diaria con Stripe
    errores: { grupos_nuevos: err.rows[0]!.grupos, eventos: err.rows[0]!.eventos, barrido: bar.rows.map((x) => x.name) },
    vueltas: { n: vu.rows[0]?.n ?? 0 },
    despliegue: dep.rows[0] ? { commit: dep.rows[0].commit.slice(0, 7), result: dep.rows[0].result, entorno: dep.rows[0].entorno } : null,                                                                                     // 9o: vuelta atrás automática (deploy_releases)
    colas: colas.rows.map((x) => ({ cola: COLAS[x.queue]?.es ?? x.queue, n: x.n })), soporte_vencidos: sop.rows[0]!.n,
    guardianes: { sobreventa: sv.rows[0]!.n, compa_pct: cg.rows[0]?.pct ?? null, errores_vivos: err.rows[0]!.vivos, connect_cents: Number(cx.rows[0]?.costo ?? 0), connect_tope: cx.rows[0]?.tope ?? 0, voz_cents: Number(vz.rows[0]?.costo ?? 0), voz_tope: vz.rows[0]?.tope ?? 0 },
    pendientes,
  };
}

/* R3 · El bloque «Fotos» del reporte: lo de ayer (publicadas · retenidas · rechazadas · ocultas), por capa, y el gasto del mes de la segunda opinión. */
const CAPA_REPORTE = (E2: (a: string, b: string) => string): Record<string, string> => ({ c1: E2("Capa 1 · modelo propio", "Layer 1 · own model"), c2: E2("Capa 2 · segunda opinión", "Layer 2 · second opinion"), c3: E2("Capa 3 · reportes", "Layer 3 · reports"), c4: E2("Capa 4 · confianza", "Layer 4 · trust"), memoria: E2("Memoria de contenido", "Content memory"), persona: E2("Una persona del equipo", "A team member") });
function fotosFilas(f: NonNullable<CuerpoReporte["fotos"]>, E: (x: string, y: string) => string): Fila[] {
  const t = f.totales, usd2 = (n: number) => `$${n.toFixed(2)}`; /* dinero fijo: super admin */
  return [
    [E("Fotos de ayer (pub. · ret. · rech. · ocultas)", "Yesterday’s photos (pub. · held · rej. · hidden)"), `${t.publicadas} · ${t.retenidas} · ${t.rechazadas} · ${t.ocultadas}`, true],
    ...f.porCapa.map((x): Fila => { return [`   ${CAPA_REPORTE(E)[x.capa] ?? x.capa}`, `${x.publicadas} · ${x.retenidas} · ${x.rechazadas} · ${x.ocultadas}`]; }),
    [E("Fotos · segunda opinión, gasto del mes", "Photos · second opinion, spend this month"), f.topeUsd > 0 ? `${usd2(f.gastoUsd)} ${E("de", "of")} ${usd2(f.topeUsd)}` : E("apagada (tope en $0.00)", "off (cap at $0.00)")], /* dinero fijo: super admin */
  ];
}
/* Las cinco fotos al azar del reporte, como miniaturas con su enlace (el correo) en el idioma de quien lo recibe. */
function miniaturasReporte(b: CuerpoReporte, es: boolean) {
  const f = b.fotos?.muestra ?? [];
  if (!f.length) return undefined;
  const base = BASE_URL();
  return { t: es ? "Para mirar: cinco fotos publicadas por los modelos, al azar" : "To look at: five photos published by the models, at random",
    fotos: f.map((x, i) => ({ l: `${es ? "Foto" : "Photo"} ${i + 1} · ${(CAPA_REPORTE((a, b) => dosIdiomas(es, a, b))[x.capa] ?? x.capa)}`, href: `${base}${x.url}`, src: `${base}${x.url.replace(".jpg", ".w320.webp")}` })) };
}

/* El correo (y el texto del push) en el idioma de quien lo recibe. */
export function textoReporte(b: CuerpoReporte, es: boolean) {
  const E = (x: string, y: string) => (es ? x : y);
  const filas: Fila[] = [
    [E("Negocios nuevos", "New businesses"), `${b.negocios.nuevos}${b.negocios.nombres.length ? ` · ${b.negocios.nombres.join(", ")}` : ""}`, true],
    [E("Operaciones enviadas", "Transactions sent"), String(b.operaciones.enviadas)], [E("Aceptadas · hechas · canceladas", "Accepted · done · cancelled"), `${b.operaciones.aceptadas} · ${b.operaciones.hechas} · ${b.operaciones.canceladas}`],
    [E("Vendido en línea", "Sold online"), usd(b.dinero.bruto), true], [E("Comisión", "Commission"), usd(b.dinero.comision)], [E("Devuelto", "Refunded"), usd(b.dinero.devuelto)], ["MRR", usd(b.dinero.mrr)],
    [E("Conciliación con Stripe", "Stripe reconciliation"), b.dinero.conciliacion ? (b.dinero.conciliacion.ok ? E("cuadra", "matches") : `${E("no cuadra", "does not match")} · ${usd(b.dinero.conciliacion.diferencia)}`) : E("no corrió ayer", "did not run yesterday")],
    [E("Errores nuevos · eventos", "New errors · events"), `${b.errores.grupos_nuevos} · ${b.errores.eventos}`],
    [E("Tareas del barrido con error", "Sweep tasks with errors"), b.errores.barrido.length ? b.errores.barrido.join(", ") : E("ninguna", "none")],
    [E("Vueltas atrás", "Rollbacks"), b.vueltas ? String(b.vueltas.n) : E("sin dato", "no data")],
    [E("Último despliegue", "Last deploy"), b.despliegue ? `${b.despliegue.commit} · ${b.despliegue.result === "ok" ? E("sirvió", "served") : b.despliegue.result === "vuelta_atras" ? E("volvió atrás", "rolled back") : E("no salió", "failed")} · ${b.despliegue.entorno}` : E("ninguno anotado", "none recorded")],
    [E("Colas vencidas", "Overdue queues"), b.colas.length ? b.colas.map((x) => `${x.cola} ${x.n}`).join(" · ") : E("ninguna", "none")], [E("Soporte fuera de plazo", "Support past deadline"), String(b.soporte_vencidos)],
    ...(b.fotos ? fotosFilas(b.fotos, E) : []),
    [E("Guardianes en vivo", "Live guardians"), E(`sobreventa ${b.guardianes.sobreventa} · errores sin revisar ${b.guardianes.errores_vivos} · El Compa ${b.guardianes.compa_pct ?? "—"} % del tope · Connect del mes ${usd(b.guardianes.connect_cents)} de ${usd(b.guardianes.connect_tope)} · Llamadas del mes ${usd(b.guardianes.voz_cents ?? 0)} de ${usd(b.guardianes.voz_tope ?? 0)}`,
      `overselling ${b.guardianes.sobreventa} · unreviewed errors ${b.guardianes.errores_vivos} · El Compa ${b.guardianes.compa_pct ?? "—"} % of the cap · Connect this month ${usd(b.guardianes.connect_cents)} of ${usd(b.guardianes.connect_tope)} · Calls this month ${usd(b.guardianes.voz_cents ?? 0)} of ${usd(b.guardianes.voz_tope ?? 0)}`)],
  ];
  const pend = b.pendientes.length ? b.pendientes.map((p) => `${p.paquete} · ${es ? p.es : p.en}`) : [E("Nada por ahora.", "Nothing for now.")];
  return { filas, pend, resumen: E(`Ayer: ${b.negocios.nuevos} negocios nuevos, ${b.operaciones.enviadas} operaciones, ${usd(b.dinero.bruto)} vendido.`, `Yesterday: ${b.negocios.nuevos} new businesses, ${b.operaciones.enviadas} transactions, ${usd(b.dinero.bruto)} sold.`) };
}

/* El correo del reporte: las cifras y, en su propio bloque, «lo que necesita de ti». */
function correoReporte(b: CuerpoReporte, es: boolean) {
  const t = textoReporte(b, es), subject = es ? `Tu reporte de hoy · ${b.dia}` : `Your report for today · ${b.dia}`;
  const { html, text } = marco({ es, pre: t.resumen, titulo: subject, intro: t.resumen, filas: t.filas, miniaturas: miniaturasReporte(b, es),
    nota: `${es ? "Lo que necesita de ti" : "What needs you"}: ${t.pend.join(" · ")}`, cta: { l: es ? "Abrir el Super Admin" : "Open the Super Admin", href: `${BASE_URL()}/admin/analitica?tab=rep` } });
  return { subject, html, text };
}

/* «Mándamelo ahora» (Analítica › Reportes, solo Admins): el de hoy, armado en este momento, a quien lo pide (correo y push). Es una copia: no cuenta
   como el reporte del día (founder_reports no cambia) y queda en la auditoría. */
export async function mandarmeElReporte(s: Staff): Promise<{ ok: boolean; mensaje: { es: string; en: string } }> {
  if (s.role !== "admin") return { ok: false, mensaje: { es: "El reporte diario es de los Admins.", en: "The daily report is for Admins." } };
  const u = (await db().query<{ email: string | null; lang: string }>(`select email::text as email, coalesce(lang, 'es') as lang from users where id = $1`, [s.id])).rows[0];
  if (!u?.email) return { ok: false, mensaje: { es: "Agrega tu correo en Mi cuenta › Perfil para recibirlo.", en: "Add your email in My account › Profile to get it." } };
  const b = await armarReporte(), es = u.lang !== "en", t = textoReporte(b, es);
  await encolar({ userId: s.id, to: u.email, tpl: "founder_daily", ...correoReporte(b, es), ref: ["founder_report_copy", b.dia], idem: `fundador-copia-${b.dia}-${s.id}-${Date.now()}` });
  await avisar(s.id, "reporte_diario", { resumen: t.resumen, pendientes: String(b.pendientes.length) }, { href: "/admin/analitica?tab=rep", ref: ["founder_report_copy", b.dia] });
  await tx((c) => auditar(c, { actor: s.id, action: "analitica.reporte_ahora", targetKind: "report", targetId: b.dia, after: { "Reporte diario": "copia a mi correo y push" }, reason: "Mándamelo ahora (Analítica › Reportes)" }));
  return { ok: true, mensaje: { es: "Te lo mandamos a tu correo y como aviso.", en: "We sent it to your email and as a notification." } };
}

/* Arma y manda el de hoy: correo a cada Admin con correo y push a cada Admin. Queda en founder_reports con a dónde salió (por número, nunca a quién). */
export async function enviarReporteDiario(): Promise<{ id: string; created_at: string } | null> {
  const b = await armarReporte();
  // Seguridad · S-36 · A quién le llega se lee por la conexión de la app; por la de análisis van solo las cifras.
  const admins = (await db().query<{ id: string; email: string | null; lang: string }>(
    `select u.id::text, u.email::text as email, coalesce(u.lang, 'es') as lang from staff_members m join users u on u.id = m.user_id where m.role = 'admin' and m.status = 'active' order by u.id`)).rows;
  const correos: string[] = [];
  let push = 0;
  for (const a of admins) {
    const es = a.lang !== "en", t = textoReporte(b, es);
    if (a.email) {
      const r = await encolar({ userId: a.id, to: a.email, tpl: "founder_daily", ...correoReporte(b, es), ref: ["founder_report", b.dia], idem: `fundador-${b.dia}-${a.id}` });
      if (r) correos.push(r.id);
    }
    // Un push por persona y día (si el barrido se cayó a la mitad, el que ya salió no se repite).
    const ya = (await db().query(`select 1 from notifications where user_id = $1 and tpl = 'reporte_diario' and ref_kind = 'founder_report' and ref_id = $2 limit 1`, [a.id, b.dia])).rowCount;
    if (!ya) { await avisar(a.id, "reporte_diario", { resumen: t.resumen, pendientes: String(b.pendientes.length) }, { href: "/admin/analitica?tab=rep", ref: ["founder_report", b.dia] }); push++; }
  }
  return (await db().query<{ id: string; created_at: string }>(
    `insert into founder_reports (dia, kind, cifras, destinos) values ($1::date, 'diario', $2::jsonb, $3::jsonb) on conflict (kind, dia) do nothing
     returning id::text, to_char(created_at at time zone 'America/New_York', 'HH24:MI') as created_at`,
    [b.dia, JSON.stringify(b), JSON.stringify([{ canal: "correo", n: correos.length, ids: correos }, { canal: "push", n: push }])])).rows[0] ?? null;
}

/* El barrido: desde las 7:30 manda el de hoy si no salió; desde las 8:00, si no salió antes de las 8:00, deja la alerta del día (una vez) y avisa a los
   Admins. Si no salió, la tarea queda con error en system_jobs (Sistema lo ve). */
export async function barrerReporteDiario(): Promise<string> {
  // Lo que decide (¿ya salió?) se lee de la principal: la réplica puede ir unos segundos atrás.
  const f = (await db().query<{ on: boolean; min: number; dia: string; hecho: string | null }>(
    `select coalesce((select enabled from feature_flags where key = 'reporte.diario'), false) as on,
            (extract(hour from now() at time zone 'America/New_York') * 60 + extract(minute from now() at time zone 'America/New_York'))::int as min,
            (now() at time zone 'America/New_York')::date::text as dia,
            (select to_char(created_at at time zone 'America/New_York', 'HH24:MI') from founder_reports where kind = 'diario' and dia = (now() at time zone 'America/New_York')::date) as hecho`)).rows[0]!;
  if (!f.on || f.min < MIN(HORA_REPORTE)) return "fuera de hora";
  let hecho = f.hecho, error: string | null = null;
  if (!hecho) {
    try { hecho = (await enviarReporteDiario())?.created_at ?? null; } catch (e) { error = String((e as Error)?.message ?? e).slice(0, 200); }
  }
  const [hh, mm] = (hecho ?? "99:99").split(":").map(Number);
  if (f.min >= MIN(HORA_ALERTA) && (!hecho || hh! * 60 + mm! >= MIN(HORA_ALERTA))) await alertar(f.dia, hecho ? "tarde" : "no_salio", error);
  if (!hecho) throw new Error(`el reporte diario no salió${error ? `: ${error}` : ""}`);
  return hecho;
}

async function alertar(dia: string, motivo: "tarde" | "no_salio", error: string | null) {
  const r = await db().query(`insert into founder_reports (dia, kind, cifras) values ($1::date, 'alerta', $2::jsonb) on conflict (kind, dia) do nothing returning id`,
    [dia, JSON.stringify({ motivo, error, hora: HORA_ALERTA })]);
  if (!r.rowCount) return;
  const admins = (await dbAnalisis().query<{ id: string }>(`select m.user_id::text as id from staff_members m where m.role = 'admin' and m.status = 'active'`)).rows;
  for (const a of admins) await avisar(a.id, "reporte_no_salio", {}, { href: "/admin/analitica?tab=rep", ref: ["founder_report_alert", dia] });
}

/* Analítica › Reportes: los últimos 14 (con su alerta, si hubo). */
export async function reportesDiarios() {
  return (await dbAnalisis().query<{ dia: string; kind: "diario" | "alerta"; hora: string; cifras: CuerpoReporte & { motivo?: string }; destinos: { canal: string; n: number }[] }>(
    `select dia::text, kind, to_char(created_at at time zone 'America/New_York', 'HH24:MI') as hora, cifras, destinos from founder_reports
      where founder_reports.dia > (now() at time zone 'America/New_York')::date - 14 order by founder_reports.dia desc, founder_reports.kind desc`)).rows;
}

