import "server-only";
import { YA_ERA_DE_OTRO } from "../de-quien-sql";
import { createHash } from "node:crypto";
import { closeSync, openSync, writeSync } from "node:fs";
import { mkdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { PoolClient } from "pg";
import { TOPE_DENTRO } from "../codigos-textos";
import { db, tx } from "../db";
import { ponerAcceso, qAcceso } from "../acceso-db";
import { celda } from "../csv";
import { VE_LA_NOTA } from "../lugar-pedido";
import { AVISO_CERRADO } from "../solicitud-cerrada";
import { zipPorPartes } from "../pases/zip";
import { CASO_DELICADO, NEGOCIO_DELICADO, OPERACION_DELICADA, SOPORTE_DELICADO } from "../delicado-equipo";
import { EN_SILLA, PAGO_DE_SILLA } from "../dinero-silla";
import { banderasDeNotas, columnaInterna, columnaSale, columnasDePersona, ident, mapa, notaSale, NUNCA_SE_EXPORTA } from "./mapa";
import type { PruebaLlave } from "../llaves/llaves";
import { MOTIVO_TEXTO, motivoVisible, type MotivoRechazo } from "../fotos-decision";
import { cargosQuitadosSql } from "../reparto-comun";
import { TABLA_ESPERA } from "../salud-espera";
import { TABLA_FILA } from "../salud-fila";

/* 9d · Descargar mis datos (vecino) y Exportar los datos del negocio (panel) (fase9-apertura.md §3.7, §6 #9, §1c «Exportar mis datos»).
   - Se pide con el código de entrada otra vez (propósito data_export; como borrar la cuenta). Uno vivo a la vez y uno cada export_cada_dias (7);
     cada pedido queda anotado (account_changes «export»; el del equipo, en la auditoría).
   - Lo arma el barrido (armarPendientes), en segundo plano: un ZIP con JSON y CSV legibles de cada archivo + LEEME.txt (ES/EN), al almacén
     PRIVADO (privado/exportes/<id>.zip). Aviso «Tu archivo está listo».
   - Se baja UNA vez, durante export_vence_h (24 h), solo por la persona que lo pidió (bajarExportacion; la ruta /api/datos/archivo/<id> solo
     con POST: un GET —la vista previa de un enlace— nunca lo gasta; guardián enlaceUnUsoSinGet). Bajado o vencido, el archivo sale del almacén.
   - 22 nov · En flujo (la misma clase que los medios en flujo): el ZIP se escribe por partes a un archivo temporal y sube desde el disco
     (guardarArchivo), y se entrega del almacén a quien lo baja por partes (abrirObjeto), nunca entero en la memoria del proceso (antes: el ZIP
     entero al armarlo, y al bajarlo leerObjeto + una copia; 51,6 MB pedían ~240 MB). Guardián exportacionEnFlujo.
   - La persona: lo que el MAPA dice que se exporta (exporta), solo sus filas (la columna de la persona = su id) y sin las columnas de OTRA persona
     ni huellas, cifrados, tokens o ubicación exacta (guardián exportaSoloLoSuyo). 29 nov · Y lo de sus cuentas fusionadas en ella, cada una en su
     carpeta (cuenta-fusionada-1/…; guardián fusionSigueALaPersona).
   - El negocio: lo que su panel ya muestra (su página, catálogo, equipo, operaciones, cobros, clientes y reseñas con el nombre y la inicial),
     nunca un teléfono ni una dirección de un cliente. */

type Bi = { es: string; en: string };
export type ResExp = { ok: true; codigoPrueba?: string } | { ok: false; msg: Bi };
const no = (es: string, en: string): ResExp => ({ ok: false, msg: { es, en } });
/* 9t · Sin corte: cada archivo sale entero, en partes de PARTE filas (operaciones.csv si cabe en una; operaciones-1.csv, -2… si no). Se lee con un
   cursor de la base, de PARTE en PARTE, y cada parte se comprime al llegar: en memoria solo hay una parte cruda a la vez y lo ya comprimido.
   TOPE_PARTES es solo un freno contra un archivo desbocado (2 000 000 de filas en un archivo: ninguna cuenta real llega); si se alcanza, el LEEME
   lo dice con el número exacto que quedó fuera y el equipo lo ve en Usuarios 360° (sections). */
const PARTE = 20_000, TOPE_PARTES = 100;
/* 22 nov · Del cursor se lee de TANDA en TANDA (las partes siguen siendo de PARTE): la base no entrega 20 000 filas crudas de una vez. */
const TANDA = 2_000;
type Fila = Record<string, unknown>;
/* tabla: la de un «select *» (las notas y motivos de esa tabla salen según NOTAS de lib/datos/mapa.ts; 9u-2). siHay: la parte sale solo si trae algo
   (las de una cuenta fusionada; las de la persona salen siempre, aunque vengan vacías). */
export type Consulta = { nombre: string; sql: string; args: unknown[]; fuera: Set<string>; tabla?: string; siHay?: boolean; privado?: () => Promise<Fila[]> };
/* 29 nov · La carpeta de lo de cada cuenta fusionada en la persona, dentro del ZIP: cuenta-fusionada-1/, -2/… */
export const FUSIONADA = "cuenta-fusionada-";

/* Seguridad · S-36 · Lo que el equipo no lee al armar o mirar los datos de una persona: qué pidió en una operación delicada (también en su ayuda), lo que habló con ese negocio y lo que su reseña guarda de
   la visita (Profesionales, entero). La condición, por tabla; las columnas, juntas: solo se vacían en una fila marcada. Su seguro médico, nunca. El archivo que pide la propia persona
   lo trae todo: es suyo. Guardián inscripcionesReservadas. */
const QUE_PIDIO = new Set(["details", "customer_note", "customer_answers", "last_text", "context", "body", "items", "first_version", "facts", "answers", "insurer", "plan", "member_last4", "text", "summary", "promised_reply", "reply", "chips"]);
const SIN_DE_QUE = (k: string) => `(${k}.operation_id is null and ${k}.help_request_id is null and ${k}.business_id is null)`; // lo escrito sin decir de qué es
const DESTINO = (t: string, clase: string) => `(${t}.${clase} = 'business' and negocio_delicado(${t}.target_id))`;
const OCULTO_AL_EQUIPO: Record<string, string> = {
  operations: OPERACION_DELICADA("operations"),
  help_requests: "operacion_reservada_equipo(help_requests.operation_id)",
  chat_threads: "hilo_reservado(chat_threads.id)", // 1261 · por su negocio, y el chat que quedó reservado
  chat_messages: "hilo_reservado(chat_messages.thread_id)",
  compa_messages: "compa_conversacion_reservada_equipo(compa_messages.conversation_id)", // 1261 · las copias que guarda El Compa, igual
  compa_handoffs: "compa_conversacion_reservada_equipo(compa_handoffs.conversation_id)",
  reviews: "conversacion_reservada(reviews.business_id)",
  user_insurances: "true",
  // S-99 · Lo demás que dice con quién fue, qué era o cuánto costó: por la misma regla (lib/delicado-equipo.ts). El texto de un aviso no lo lee el equipo (S-73).
  notifications: "true",
  payments: CASO_DELICADO("payments.operation_id", "payments.business_id"),
  support_cases: `(${SOPORTE_DELICADO("support_cases")} or ${SIN_DE_QUE("support_cases")})`,
  support_messages: `coalesce((select ${SOPORTE_DELICADO("ks")} or ${SIN_DE_QUE("ks")} from support_cases ks where ks.id = support_messages.case_id), true)`,
  service_requests: "((service_requests.subcategory_id is not null and subcategoria_delicada(service_requests.subcategory_id)) or exists (select 1 from request_targets rt where rt.request_id = service_requests.id and negocio_delicado(rt.business_id)))",
  favorites: DESTINO("favorites", "kind"),
  follows: DESTINO("follows", "target_kind"),
  appointment_alerts: NEGOCIO_DELICADO("appointment_alerts.business_id"),
  waitlist_entries: CASO_DELICADO("waitlist_entries.operation_id", "waitlist_entries.business_id"),
  plan_subscriptions: CASO_DELICADO("plan_subscriptions.operation_id", "plan_subscriptions.business_id"),
};
/* S-99 · En una fila marcada solo queda esto: qué clase de cosa es, su número, su estado y sus fechas. Todo lo demás (negocio, monto, motivo, dirección) va vacío. */
const QUEDA = /^(id|user_id|number|kind|status|city_id|lang|sender|channel|stars|sort|.*_at|at)$/;
export const vaciaAlEquipo = (tabla: string | undefined, col: string): boolean => !!tabla && Object.hasOwn(OCULTO_AL_EQUIPO, tabla) && !QUEDA.test(col);
/* Iglesias, Ig-6 · Lo que el equipo no recibe ni vacío: los turnos de una ayuda y desde cuándo puede volver (ni la parte sale: su sola fila ya diría que la persona pidió ayuda), y sus
   avisos. El archivo que pide la propia persona sí los trae. Si un día la consulta de avisos cambia de forma, no sale ninguno. Guardián equipoNoVeTurno. */
/* S-99 · Tampoco su lugar en la fila o en la lista de espera de un consultorio: el equipo solo sabe cuántos hay (rls.json). */
const SOLO_DE_LA_PERSONA = new Set(["aid_turns", "aid_turn_again", TABLA_FILA, TABLA_ESPERA]);
const sinAvisosDeTurno = (q: Consulta): Consulta => {
  if (q.tabla !== "notifications") return q;
  const sql = q.sql.replace(/ from "?notifications"? where /, (m) => `${m}tpl not in ('turno_hora', 'turno_cambio') and `);
  return { ...q, sql: sql === q.sql ? q.sql.replace(/ order by /, " and false order by ") : sql };
};
/* Las mismas consultas, marcando esas filas: «limpiar» las vacía. Lo privado que escribió la persona (Ni-1: su niño, su nota) no va, ni la cuenta de cuánto hay. */
export const paraElEquipo = (todas: Consulta[]): Consulta[] => marcadas(todas.filter((q) => !q.privado));
const marcadas = (Q: Consulta[]): Consulta[] =>
  Q.map((q) => (q.tabla && Object.hasOwn(OCULTO_AL_EQUIPO, q.tabla) ? { ...q, sql: q.sql.replace(/^select \*/, `select *, ${OCULTO_AL_EQUIPO[q.tabla]} as "__delicada__"`) } : q)).filter((q) => !(q.tabla && SOLO_DE_LA_PERSONA.has(q.tabla))).map(sinAvisosDeTurno);

/* Una fila legible: fechas en ISO, sin binarios, sin lo que nunca sale ni lo de otra persona, y sin las notas internas del equipo (9u-2: una nota
   «interna» o sin clasificar no sale; una que sale solo en ciertas filas va vacía en las demás: la bandera «__sale__<col>» la pone la consulta). */
/* Noche · Mientras falta aclarar una mesa, lo que contestó el local no sale en el archivo del cliente (la pantalla tampoco lo enseña: noche-reservas › lineaDe). Después, sí. */
const DEL_LOCAL = new Set(["fue_neg", "fue_neg_at"]);
const sinLoDelLocal = (d: unknown): unknown => (d && typeof d === "object" ? Object.fromEntries(Object.entries(d).filter(([k]) => !DEL_LOCAL.has(k))) : d);
/* 31 dic · En una Ayuda ampliada, «por» (ayuda-cita › pasarANadie) es de quien contestó o resolvió: como reply_by y resolved_by, no sale, tampoco dentro de «previa». */
const sinQuien = (d: unknown): unknown => (d && typeof d === "object" && !Array.isArray(d) ? Object.fromEntries(Object.entries(d).filter(([k]) => k !== "por").map(([k, v]) => [k, k === "previa" ? sinQuien(v) : v])) : d);
function limpiar(f: Fila, fuera: Set<string>, tabla?: string): Fila {
  const o: Fila = {};
  for (const [k, v] of Object.entries(f)) {
    if (k.startsWith("__sale__") || fuera.has(k) || NUNCA_SE_EXPORTA.test(k) || Buffer.isBuffer(v)) continue;
    // 2 dic · La puerta: solo lo que «archivo» del mapa dice que sale, por tabla y columna (una columna sin clasificar, de cualquier nombre, no sale).
    if (tabla && !columnaSale(tabla, k)) continue;
    if (tabla && columnaInterna(tabla, k)) continue; // 22 nov · «internas» del mapa de datos (el nombre de búsqueda de la puerta, la ruta de la copia de revisión)
    if (f.__delicada__ === true && QUE_PIDIO.has(k)) { o[k] = null; continue; }
    if (f.__delicada__ === true && vaciaAlEquipo(tabla, k)) { o[k] = null; continue; } // S-99
    if (f.__cerrado__ === true && k === "body") { o[k] = null; continue; } // S-103 · el aviso de una solicitud que ya no es de su negocio: sin lo de la persona
    const s = tabla ? notaSale(tabla, k) : true;
    if (s === false) continue;
    if (typeof s === "string" && f[`__sale__${k}`] !== true) { o[k] = null; continue; }
    o[k] = v instanceof Date ? v.toISOString() : tabla === "help_requests" && k === "first_version" ? sinQuien(v) : tabla === "operations" && k === "details" && f.status_detail === "por_aclarar" ? sinLoDelLocal(v) : v;
  }
  // S-47 · El motivo de una foto suya, el mismo que ve en la pantalla (también en las filas de antes).
  if (tabla === "media" && typeof o.rev_motivo === "string") {
    o.rev_motivo = motivoVisible(o.rev_motivo);
    if (o.status === "removed" && (o.rev_motivo as string) in MOTIVO_TEXTO) o.removed_note = `No se publicó: ${MOTIVO_TEXTO[o.rev_motivo as MotivoRechazo].es}.`;
  }
  return o;
}
/* 22 nov · El JSON y el CSV de una parte salen fila por fila (al flujo de compresión, zipPorPartes().agregarPorPartes) y no como un solo texto: con
   una cuenta de 400 000 avisos, armar el archivo pedía ~0,8 GB más al proceso (cada parte de 20 000 filas en un JSON con sangría, su Buffer, el CSV
   como tabla y su texto, y la copia comprimida). El texto es el mismo, carácter por carácter, que JSON.stringify(filas, null, 2) y que el CSV
   de antes (cabecera = las columnas de todas las filas de la parte, en el orden en que aparecen; filas separadas por \r\n). */
function* jsonPorFilas(filas: Fila[]): Generator<string> {
  if (!filas.length) { yield "[]"; return; }
  // De a GRUPO filas: JSON.stringify de un grupo es «[\n» + sus filas con su sangría + «\n]»; sin esos bordes, los grupos unidos con «,\n» dan
  // el mismo texto que el arreglo entero.
  yield "[\n";
  for (let i = 0; i < filas.length; i += GRUPO) yield (i ? ",\n" : "") + JSON.stringify(filas.slice(i, i + GRUPO), null, 2).slice(2, -2);
  yield "\n]";
}
const GRUPO = 500;
function* csvPorFilas(filas: Fila[]): Generator<string> {
  const vistas = new Set<string>();
  for (const f of filas) for (const k of Object.keys(f)) vistas.add(k);
  const cab = [...vistas];
  yield cab.map(celda).join(",");
  for (const f of filas) yield "\r\n" + cab.map((k) => celda(f[k])).join(",");
}

/* 28 nov · Cada parte sale en un orden fijo: sin «order by», Postgres da las filas en el orden de su plan (por el índice o leyendo la tabla, según cuándo
   analizó la tabla) y dos archivos de los mismos datos no salían idénticos byte a byte. Aquí, la llave primaria de la tabla; si una tabla no la tuviera,
   la fila entera como texto (siempre el mismo orden). Guardián exportacionEnFlujo: una parte sin «order by» no pasa. */
let llaves: Map<string, string[]> | null = null;
async function ordenDe(tabla: string, c?: PoolClient): Promise<string> {
  if (!llaves) {
    const q = `select i.indrelid::regclass::text as t, array_agg(a.attname::text order by k.ord) as c from pg_index i
                 cross join lateral unnest(i.indkey::int2[]) with ordinality as k(n, ord) join pg_attribute a on a.attrelid = i.indrelid and a.attnum = k.n
                where i.indisprimary group by i.indrelid`;
    const r = (c ? await c.query<{ t: string; c: string[] }>(q) : await db().query<{ t: string; c: string[] }>(q)).rows;
    llaves = new Map(r.map((x) => [x.t.replace(/^public\./, "").replace(/"/g, ""), x.c]));
  }
  const k = llaves.get(tabla);
  return k?.length ? k.map((x) => `${ident(tabla)}.${ident(x)}`).join(", ") : `${ident(tabla)}::text`;
}

/* 29 nov (0246; LAUNCH 9b «Fusión 0244: lo que dejó la tercera revisión de Fable») · Filas que llevan el id de la persona en su columna del mapa y NO
   son suyas: el reporte que abre To'Latino solo (content_reports.by_system: el «coi» de una fusión de cuentas va a nombre de quien la aplicó, porque
   reporter_user_id no puede quedar vacía). No salen en su archivo. Cada una solo estrecha la consulta (« and …» sobre columnas de la misma fila: el
   índice por la columna de la persona sigue sirviendo). Guardián reporteDelSistema. */
export const NO_ES_SUYA: Record<string, string> = { content_reports: " and not by_system", notifications: " and aviso_vive(member_id, tpl)" }; // E-3 · lo que le llegó por trabajar en un negocio, solo mientras lo puede ver

/* El archivo de una persona, por el mapa: las consultas (nombre → SQL). Solo sus filas; sin las columnas de otra persona.
   29 nov (0244; LAUNCH 9b «Lo que se queda en la fusionada es contenido público vivo en una cuenta que ya no entra») · Y lo de sus cuentas fusionadas
   en ella, en cadena (fusionadas_en, por users_fusionadas_idx): lo que se quedó en una fusionada (la reseña a su propio negocio, lo que apuntaba a la
   cuenta que quedó, lo que no se mueve: puntos, boletos, mensajes…) es de la misma persona. Cada fusionada en su carpeta (FUSIONADA + 1, 2… por
   nivel y id), con las MISMAS consultas por persona (el índice de cada tabla por la columna de la persona: guardián archivoPorPersonaConIndice) y sin
   sus partes vacías (siHay). Guardián fusionSigueALaPersona. */
export async function datosDeCuenta(cuenta: string, c?: PoolClient): Promise<Consulta[]> {
  const M = await mapa(c), refs = await columnasDePersona(c);
  const qf = `select f.id::text from fusionadas_en($1::uuid) f order by f.nivel, f.id`;
  const fusionadas = (c ? await c.query<{ id: string }>(qf, [cuenta]) : await db().query<{ id: string }>(qf, [cuenta])).rows.map((x) => x.id);
  const out: Consulta[] = [];
  for (const [i, k] of [cuenta, ...fusionadas].entries()) {
    const pre = i ? `${FUSIONADA}${i}/` : "", siHay = i > 0;
    for (const f of M) {
      if (!f.exporta || f.rol !== "persona") continue;
      // Solo sus filas: la columna de la persona es su id. De OTRA persona no sale nada (sus columnas se quitan).
      const fuera = new Set([...(refs.get(f.tabla) ?? [])].filter((x) => x !== f.columna));
      if (f.tabla === "users") fuera.add("merged_into");
      out.push({ nombre: pre + f.exporta, sql: `select *${banderasDeNotas(f.tabla)} from ${ident(f.tabla)} where ${ident(f.columna)} = $1::uuid${NO_ES_SUYA[f.tabla] ?? ""} order by ${await ordenDe(f.tabla, c)}`, args: [k], fuera, tabla: f.tabla, siHay });
      if (f.tabla === "notifications") { const p = out[out.length - 1]!; p.sql = p.sql.replace("select *", `select *, ${AVISO_CERRADO("notifications")} as "__cerrado__"`); } // S-103 · cuáles ya no son de su negocio
    }
    out.push(privadaDe(pre, k));
    // Sus sanciones (el equipo las pone con target = su cuenta): qué, por qué y hasta cuándo; nunca quién del equipo ni sus notas.
    out.push({ nombre: pre + "sanciones", sql: `select kind as tipo, reason as motivo, starts_at as desde, ends_at as hasta, lifted_at as levantada from sanctions where target_kind = 'user' and target_id = $1::text order by starts_at, id`, args: [k], fuera: new Set(), siHay });
    // P-3 · Lo suyo que cuelga de un pedido o de un apartado (su tabla no tiene columna de persona): los datos de su negocio en cada pedido al por mayor y lo que apartó en el mercado.
    // Se leen aquí con el acceso declarado y van al archivo ya leídos. Con la conexión de quien llama («Ver como» del equipo) no van: la base no deja que el equipo las lea
    // (políticas comprador y puesto_linea), y pedir otra conexión desde dentro de su transacción se queda esperando cuando no hay libres.
    if (c) continue;
    const comp = (await qAcceso({ sistema: "exportar" }, `select o.number as pedido, k.nombre, k.giro, k.telefono, k.calle, k.ciudad, k.estado, k.zip, k.orden_compra from operation_comprador k join operations o on o.id = k.operation_id where o.user_id = $1::uuid order by o.id`, [k])).rows;
    out.push({ nombre: pre + "datos_de_tu_negocio_en_tus_pedidos", sql: `select x.pedido, x.nombre, x.giro, x.telefono, x.calle, x.ciudad, x.estado, x.zip, x.orden_compra from rows from (jsonb_to_recordset($1::jsonb) as (pedido text, nombre text, giro text, telefono text, calle text, ciudad text, estado text, zip text, orden_compra text)) with ordinality as x(pedido, nombre, giro, telefono, calle, ciudad, estado, zip, orden_compra, orden) order by x.orden`, args: [JSON.stringify(comp)], fuera: new Set(), siHay });
    const past = (await qAcceso({ sistema: "exportar" }, `select m.id::text as pedido_de_precio, d.idea, d.alergenos::text as alergias, d.alergia_nota, d.incluye as lo_que_incluye, d.mensaje, (select p.cents from medida_precios p where p.id = (select max(q.id) from medida_precios q where q.medida_id = m.id)) as precio_cents from medidas m join medida_datos d on d.medida_id = m.id where m.user_id = $1::uuid order by m.created_at, m.id`, [k])).rows;
    out.push({ nombre: pre + "lo_que_contaste_de_tus_pasteles", sql: `select x.pedido_de_precio, x.idea, x.alergias, x.alergia_nota, x.lo_que_incluye, x.mensaje, x.precio_cents from rows from (jsonb_to_recordset($1::jsonb) as (pedido_de_precio text, idea text, alergias text, alergia_nota text, lo_que_incluye text, mensaje text, precio_cents int)) with ordinality as x(pedido_de_precio, idea, alergias, alergia_nota, lo_que_incluye, mensaje, precio_cents, orden) order by x.orden`, args: [JSON.stringify(past)], fuera: new Set(), siHay });
    // C-10 · Lo que aceptó en la comida por semana, cada semana con lo que se cobró, y las alergias que puso.
    const sac = (await qAcceso({ sistema: "exportar" }, `select a.cliente_id::text as plan, a.texto->>'es' as texto, a.cents as precio_cents, a.total_cents, a.desde::text, to_char(a.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as aceptado, array_to_string(d.alergenos, ', ') as alergias, d.alergia_nota, case semana_peticion(k.id) when 'aceptada' then 'La cocina dijo que puede' when 'rechazada' then 'La cocina dijo que no puede' when 'pendiente' then 'Sin contestar' end as respuesta_de_la_cocina from semana_aceptos a join semana_clientes k on k.id = a.cliente_id left join semana_datos d on d.cliente_id = k.id where k.user_id = $1::uuid order by a.id`, [k])).rows;
    out.push({ nombre: pre + "lo_que_aceptaste_en_la_comida_por_semana", sql: `select x.plan, x.texto, x.precio_cents, x.total_cents, x.desde, x.aceptado, x.alergias, x.alergia_nota, x.respuesta_de_la_cocina from rows from (jsonb_to_recordset($1::jsonb) as (plan text, texto text, precio_cents int, total_cents int, desde text, aceptado text, alergias text, alergia_nota text, respuesta_de_la_cocina text)) with ordinality as x(plan, texto, precio_cents, total_cents, desde, aceptado, alergias, alergia_nota, respuesta_de_la_cocina, orden) order by x.orden`, args: [JSON.stringify(sac)], fuera: new Set(), siHay });
    const sca = (await qAcceso({ sistema: "exportar" }, `select x.cliente_id::text as plan, s.recoge_on::text as dia, x.estado, x.motivo, x.total_cents, o.number as pedido, (select string_agg(y.cantidad || ' ' || (p.nombre->>'es'), ', ' order by p.sort) from semana_caja_platos y join semana_platos p on p.id = y.plato_id where y.caja_id = x.id and y.cantidad > 0) as platos from semana_cajas x join semana_clientes k on k.id = x.cliente_id join semanas s on s.id = x.semana_id left join operations o on o.id = x.operation_id where k.user_id = $1::uuid order by s.recoge_on, x.id`, [k])).rows;
    out.push({ nombre: pre + "tus_semanas_de_comida", sql: `select x.plan, x.dia, x.estado, x.motivo, x.total_cents, x.pedido, x.platos from rows from (jsonb_to_recordset($1::jsonb) as (plan text, dia text, estado text, motivo text, total_cents int, pedido text, platos text)) with ordinality as x(plan, dia, estado, motivo, total_cents, pedido, platos, orden) order by x.orden`, args: [JSON.stringify(sca)], fuera: new Set(), siHay });
    // C-8a · Sus eventos con comida: dónde era, lo que contó y lo que aceptó, mientras siga guardado.
    const cat = (await qAcceso({ sistema: "exportar" }, `select o.number as evento, e.clase, e.modo, e.presupuesto_cents, concat_ws(', ', l.calle, l.apto, l.ciudad, l.zip) as lugar, l.instrucciones, array_to_string(d.alergenos, ', ') as alergias, d.alergia_nota, d.nota, e.resto as resto_del_pago, to_char(e.plazo_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as gratis_hasta, (select q.incluye->>'es' from catering_propuestas q join catering_aceptaciones a on a.propuesta_id = q.id where q.operation_id = o.id and q.version = (select max(z.version) from catering_propuestas z join catering_aceptaciones y on y.propuesta_id = z.id where z.operation_id = o.id)) as lo_acordado from catering_eventos e join operations o on o.id = e.operation_id left join catering_lugar l on l.operation_id = o.id left join catering_datos d on d.operation_id = o.id where o.user_id = $1::uuid order by o.id`, [k])).rows;
    out.push({ nombre: pre + "tus_eventos_con_comida", sql: `select x.evento, x.clase, x.modo, x.presupuesto_cents, x.lugar, x.instrucciones, x.alergias, x.alergia_nota, x.nota, x.resto_del_pago, x.gratis_hasta, x.lo_acordado from rows from (jsonb_to_recordset($1::jsonb) as (evento text, clase text, modo text, presupuesto_cents int, lugar text, instrucciones text, alergias text, alergia_nota text, nota text, resto_del_pago text, gratis_hasta text, lo_acordado text)) with ordinality as x(evento, clase, modo, presupuesto_cents, lugar, instrucciones, alergias, alergia_nota, nota, resto_del_pago, gratis_hasta, lo_acordado, orden) order by x.orden`, args: [JSON.stringify(cat)], fuera: new Set(), siHay });
    // C-11b · Lo que pidió en una mesa, con las alergias que puso mientras sigan guardadas.
    const mqr = (await qAcceso({ sistema: "exportar" }, `select b.name as negocio, mesa_nombre(q.mesa_id) as mesa, r.n as ronda, to_char(r.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as pedido, r.estado, l.qty as cantidad, l.nombre->>'es' as plato, l.nota, l.total_cents, l.quitada_porque, array_to_string(d.alergenos, ', ') as alergias, d.alergia_nota from mesa_rondas r join mesa_cuentas q on q.id = r.cuenta_id join businesses b on b.id = r.business_id join mesa_lineas l on l.ronda_id = r.id left join mesa_datos d on d.ronda_id = r.id where r.user_id = $1::uuid order by r.id, l.id`, [k])).rows;
    out.push({ nombre: pre + "lo_que_pediste_en_la_mesa", sql: `select x.negocio, x.mesa, x.ronda, x.pedido, x.estado, x.cantidad, x.plato, x.nota, x.total_cents, x.quitada_porque, x.alergias, x.alergia_nota from rows from (jsonb_to_recordset($1::jsonb) as (negocio text, mesa text, ronda int, pedido text, estado text, cantidad int, plato text, nota text, total_cents int, quitada_porque text, alergias text, alergia_nota text)) with ordinality as x(negocio, mesa, ronda, pedido, estado, cantidad, plato, nota, total_cents, quitada_porque, alergias, alergia_nota, orden) order by x.orden`, args: [JSON.stringify(mqr)], fuera: new Set(), siHay });
    // C-9 · Lo que pidió para recoger en la parada de un camión: el lugar y la hora que aceptó.
    const cam = (await qAcceso({ sistema: "exportar" }, `select o.number as pedido, q.lugar, to_char(q.hora at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as hora, to_char(q.contesto_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as aceptaste_el_cambio from camion_pedidos q join operations o on o.id = q.operation_id where o.user_id = $1::uuid order by o.id`, [k])).rows;
    out.push({ nombre: pre + "donde_recogiste_en_un_camion", sql: `select x.pedido, x.lugar, x.hora, x.aceptaste_el_cambio from rows from (jsonb_to_recordset($1::jsonb) as (pedido text, lugar text, hora text, aceptaste_el_cambio text)) with ordinality as x(pedido, lugar, hora, aceptaste_el_cambio, orden) order by x.orden`, args: [JSON.stringify(cam)], fuera: new Set(), siHay });
    const apar = (await qAcceso({ sistema: "exportar" }, `select a.numero as apartado, l.nombre as producto, l.detalle, l.por, l.price_cents, l.qty as cantidad, l.falta as ya_no_habia from puesto_apartado_lineas l join puesto_apartados a on a.id = l.apartado_id where a.user_id = $1::uuid order by a.id, l.id`, [k])).rows;
    out.push({ nombre: pre + "lo_que_apartaste_en_el_mercado", sql: `select x.apartado, x.producto, x.detalle, x.por, x.price_cents, x.cantidad, x.ya_no_habia from rows from (jsonb_to_recordset($1::jsonb) as (apartado text, producto jsonb, detalle jsonb, por text, price_cents int, cantidad int, ya_no_habia boolean)) with ordinality as x(apartado, producto, detalle, por, price_cents, cantidad, ya_no_habia, orden) order by x.orden`, args: [JSON.stringify(apar)], fuera: new Set(), siHay });
  }
  return out;
}

/* S-121 · Los importes de una cita de Doctores no van en el archivo del negocio, igual que en su panel; lo cobrado por la app sale en «cobros». */
const DE_DOCTORES = `(coalesce(o.details->>'rubro', '') = 'salud' or exists (select 1 from businesses sb where sb.id = o.business_id and sb.category_id = 'NEG-SALUD'))`;
/* El archivo de un negocio: lo que su panel ya muestra. Ningún teléfono, correo ni dirección de un cliente; el cliente con su nombre y la inicial. */
export function datosDeNegocio(negocio: string): Consulta[] {
  const L = (nombre: string, sql: string, tabla?: string, fuera: string[] = []): Consulta => ({ nombre, sql, args: [negocio], fuera: new Set(fuera), tabla });
  const cliente = `nullif(trim(coalesce(u.first_name, '') || ' ' || coalesce(left(u.last_name, 1) || '.', '')), '')`;
  // S-72 (1247) · Los boletos que vendió un dueño anterior salen (hay que recibir a esa gente) sin sus montos: ese dinero no es del de hoy.
  const SUYO = `(not (select negocio_tuvo_otro_dueno($1)) or case when o.kind = 'tickets' then evt_tramo_de_hoy(o.business_id, evt_tramo(o.business_id, o.sent_at)) else not coalesce(operacion_de_dueno_anterior(o.business_id, o.id), false) end)`, siX = (que: string, col: string) => `case when ${SUYO} then ${que} end as ${col}`, si = (col: string) => siX(`o.${col}`, col);
  const siD = (que: string, col: string) => siX(`case when ${DE_DOCTORES} then null else ${que} end`, col); // el importe de una cita de Doctores no sale
  return [
    L("negocio", `select id, name, category_id, subcategory_ids, city_id, status, operation, address, phone, whatsapp, email, instagram, facebook, languages, about, founded_year,
                         amenities, payment_modes, modules_on, created_at from businesses where id = $1`),
    L("equipo", `select display_name as nombre, kind as tipo, role as puesto, status as estado, languages as idiomas, since_year as desde, invited_at as invitado from business_members where business_id = $1 order by sort, id`),
    // 9u-2 · items: sus notas según NOTAS (el motivo de un plato oculto sale solo mientras está oculto: lo que el panel le muestra). 22 nov · Sin
    // hidden_by: quién del equipo lo ocultó (una cuenta del equipo) no sale; el Panel tampoco lo dice.
    L("catalogo", `select i.*${banderasDeNotas("items")} from items i where i.business_id = $1 order by i.id`, "items", ["hidden_by"]),
    L("operaciones", `select o.number as numero, o.kind as tipo, o.status as estado, o.mode as modo, o.sent_at as pedido, o.scheduled_at as para, o.done_at as terminado,
                             o.cancelled_at as cancelado, ${siD("case when o.mayoreo then (select x.sub from mayoreo_cuenta(o.id) x) else o.subtotal_cents end", "subtotal_cents")}, ${siX("case when o.mayoreo then (select x.envio from mayoreo_cuenta(o.id) x) else o.delivery_cents end", "delivery_cents")}, ${si("tip_cents")}, ${siD("case when o.mayoreo then (select x.tax from mayoreo_cuenta(o.id) x) else o.tax_cents end", "tax_cents")},
                             ${siD("o.discount_cents", "discount_cents")}, ${siD("case when o.mayoreo then mayoreo_debe(o.id) else o.total_cents end", "total_cents")}, ${siD(cargosQuitadosSql("o"), "cargos_que_no_se_cobraron")}, o.pay_mode as pago,
                             case when not ${YA_ERA_DE_OTRO()} and not ${OPERACION_DELICADA("o")} and ${VE_LA_NOTA("o")} then o.customer_note end as nota_del_cliente, case when not ${YA_ERA_DE_OTRO()} then ${cliente} end as cliente,
                             case when ${EN_SILLA("o", "m")} then coalesce(m.display_name, 'silla rentada') end as cobra_quien_renta_silla
                        from operations o join users u on u.id = o.user_id left join business_members m on m.id = o.member_id where o.business_id = $1 order by o.kind, o.sent_at desc, o.id`),
    // S-118 · Lo que cobró quien renta una silla está en su cuenta: no va entre los cobros del negocio ni suma en lo que gastó cada cliente; su cita dice de quién es.
    // 1147 · Lo cobrado con un dueño anterior es suyo: no va en el archivo del dueño de hoy.
    L("cobros", `select p.kind as tipo, p.method as forma, p.amount_cents, p.fee_cents, p.refunded_cents, p.status as estado, p.created_at as fecha, p.captured_at as cobrado,
                        o.number as operacion from payments p left join operations o on o.id = p.operation_id where p.business_id = $1 and not ${PAGO_DE_SILLA("p.operation_id")}
                        and (not (select negocio_tuvo_otro_dueno($1)) or not coalesce(case when p.cuenta_cobro is not null then cuenta_de_otra_persona($1, p.cuenta_cobro) else operacion_de_dueno_anterior($1, p.operation_id) end, false)) order by p.created_at desc, p.id`),
    // 1515 · Lo que reclamó, lo que se le contestó y lo que se le repuso. Lo de un dueño anterior no va.
    L("reclamos", `select o.number as pedido, i.amount_cents as devuelto_al_momento_cents, k.reason as motivo, k.created_at as fecha, k.status as estado, k.outcome as quien_la_paga, k.reply as respuesta, k.decided_at as contestado, p.amount_cents as repuesto_cents,
                          (select min(z.at) from refund_claim_payout_sends z where z.payout_id = p.id and z.outcome = 'done') as repuesto_el
                     from refund_claims k join instant_refunds i on i.id = k.instant_id join operations o on o.id = k.operation_id left join refund_claim_payouts p on p.claim_id = k.id
                    where k.business_id = $1 and not coalesce(operacion_de_dueno_anterior($1, k.operation_id), false) order by k.created_at desc, k.id`),
    L("clientes", `select ${cliente} as cliente, o.kind as tipo, count(*)::int as operaciones, max(o.sent_at) as ultima, (sum(case when ${SUYO} and not ${DE_DOCTORES} then case when o.mayoreo then mayoreo_debe(o.id) else o.total_cents end - ${cargosQuitadosSql("o")} end) filter (where (${EN_SILLA("o", "m")}) is not true))::int as total_cents
                     from operations o join users u on u.id = o.user_id left join business_members m on m.id = o.member_id where o.business_id = $1 and not ${YA_ERA_DE_OTRO()} group by u.id, u.first_name, u.last_name, o.kind order by max(o.sent_at) desc, u.id, o.kind`),
    L("resenas", `select r.stars as estrellas, case when r.status = 'visible' then r.body end as texto, r.reply as respuesta, r.created_at as fecha, r.status as estado, ${cliente} as cliente
                    from reviews r join users u on u.id = r.user_id where r.business_id = $1 order by r.created_at desc, r.id`),
  ];
}

/* 2 dic · Una consulta que trae «todas las columnas» (select *, x.*, en cualquier lugar de la lista) tiene que decir de qué tabla: sin `tabla`,
   limpiar() no tiene lista de lo que sale y pasaría cualquier columna. Falla cerrada: no se arma (ni en el archivo ni en la vista previa).
   Guardián archivoPorColumna. Solo cuenta un * o x.* que es un elemento de la lista: detrás de «select», «distinct» o una coma, y delante de una
   coma, «from» o el final (no «a * b» ni «count( * )»). */
export const TODAS_LAS_COLUMNAS = /(?:\bselect|\bdistinct|,)\s*(?:\w+\.)?\*\s*(?:,|\bfrom\b|$)/i;
export function conSuTabla(q: Consulta): Consulta {
  if (!q.tabla && TODAS_LAS_COLUMNAS.test(q.sql)) throw new Error(`exportar: «${q.nombre}» trae todas las columnas sin decir su tabla`);
  return q;
}

/* Leer una consulta de PARTE en PARTE con un cursor (dentro de la transacción de c). Cada tanda sale limpia. */
/* Ni-1 · Lo privado que la persona escribió (su niño, su nota) se abre solo en el archivo que pide ella, leído como ella (ninos-privado › privadoDe): paraElEquipo quita la parte entera y
   el archivo del negocio no la tiene. Guardián datosDeMenores. */
const privadaDe = (pre: string, cuenta: string): Consulta => ({ nombre: `${pre}datos_privados_que_escribiste`, sql: "select null where false order by 1", args: [], fuera: new Set(), siHay: true, privado: async () => (await import("../ninos-privado")).privadoDe(cuenta) });
async function* porPartes(c: PoolClient, q: Consulta, n: number, tam = PARTE): AsyncGenerator<Fila[]> {
  conSuTabla(q);
  const cur = `exp_${n}`;
  if (q.privado) { const L = await q.privado(); if (L.length) yield L; return; }
  // 28 nov · El archivo lee TODAS las filas: el plan tiene que ser el del total, no el de las primeras (un cursor, por defecto, optimiza para el 10 %).
  // Con «order by» la llave, el plan de las primeras recorría la tabla entera por su llave primaria filtrando a la persona (compa_messages, medido).
  await c.query("set local cursor_tuple_fraction = 1");
  // nosemgrep: tolatino-sql-con-texto-interpolado — q.sql sale solo de datosDeCuenta/datosDeNegocio (consultas fijas o identificadores del mapa con ident())
  await c.query(`declare ${cur} no scroll cursor for ${q.sql}`, q.args);
  try {
    for (;;) {
      // nosemgrep: tolatino-sql-con-texto-interpolado — cur = «exp_» + un número del propio bucle; tam = PARTE (número)
      const r = await c.query<Fila>(`fetch forward ${tam} from ${cur}`);
      if (r.rows.length) yield r.rows.map((x) => limpiar(x, q.fuera, q.tabla));
      if (r.rows.length < tam) break;
    }
  } finally {
    // nosemgrep: tolatino-sql-con-texto-interpolado — cur = «exp_» + un número del propio bucle
    await c.query(`close ${cur}`);
  }
}

/* Las primeras filas de cada parte del archivo de la persona y cuántas hay, sin armar el archivo (lo usan las pruebas de la exportación). Lo que ve el equipo con
   «Ver como» NO sale de aquí sino de lib/ver-como.ts (S-73; guardián verComoTapado). */
export async function vistaPrevia(consultas: Consulta[], c: PoolClient, filas = 3): Promise<{ k: string; n: number; filas: Fila[] }[]> {
  const out: { k: string; n: number; filas: Fila[] }[] = [];
  for (const q of consultas) {
    conSuTabla(q);
    // nosemgrep: tolatino-sql-con-texto-interpolado — q.sql sale solo de datosDeCuenta/datosDeNegocio
    const n = Number((await c.query<{ n: string }>(`select count(*) as n from (${q.sql}) t`, q.args)).rows[0]?.n ?? 0);
    // nosemgrep: tolatino-sql-con-texto-interpolado — q.sql sale solo de datosDeCuenta/datosDeNegocio
    if (n) out.push({ k: q.nombre, n, filas: (await c.query<Fila>(`select * from (${q.sql}) t limit ${filas}`, q.args)).rows.map((x) => limpiar(x, q.fuera, q.tabla)) });
  }
  return out;
}

/* Cuántas filas trae cada archivo y en cuántas partes (lo que dice el LEEME y lo que se guarda en data_exports.sections). */
export type Seccion = { filas: number; partes: number; fuera: number };

const LEEME = (negocio: boolean, archivos: Map<string, Seccion>) => [
  negocio ? "To'Latino · Los datos de tu negocio / Your business data" : "To'Latino · Tus datos / Your data",
  "",
  negocio
    ? "ES · Esto es lo que tu panel muestra de tu negocio: tu página, tu catálogo, tu equipo, tus operaciones, tus cobros, tus clientes (nombre e inicial) y tus reseñas. Cada parte va dos veces: .json (completo) y .csv (para Excel o Google Sheets)."
    : "ES · Esto es lo que To'Latino guarda de ti: tu perfil, tus pedidos, citas y reservas, tus pagos, tus boletos, tus reseñas, tus publicaciones, tus mensajes y lo demás que hiciste. Cada parte va dos veces: .json (completo) y .csv (para Excel o Google Sheets). Lo de otras personas no viene aquí.",
  negocio
    ? "EN · This is what your dashboard shows about your business: your page, catalog, team, operations, payouts, clients (first name and initial) and reviews. Each part comes twice: .json (complete) and .csv (for Excel or Google Sheets)."
    : "EN · This is what To'Latino keeps about you: your profile, orders, appointments and bookings, payments, tickets, reviews, posts, messages and the rest of what you did. Each part comes twice: .json (complete) and .csv (for Excel or Google Sheets). Other people's data is not included.",
  "",
  "ES · Las cantidades terminadas en _cents están en centavos de dólar. Las fechas están en UTC (ISO 8601).",
  "EN · Amounts ending in _cents are in US cents. Dates are in UTC (ISO 8601).",
  "",
  `ES · Cada parte trae hasta ${PARTE.toLocaleString("en-US")} filas: si un archivo tiene más, va en varias (operaciones-1.csv, operaciones-2.csv…), en orden.`,
  `EN · Each part holds up to ${PARTE.toLocaleString("en-US")} rows: a file with more comes in several (operaciones-1.csv, operaciones-2.csv…), in order.`,
  "",
  // 29 nov · Lo de las cuentas fusionadas en la persona, cada una en su carpeta (solo si hay alguna).
  ...([...archivos.keys()].some((k) => k.startsWith(FUSIONADA)) ? [
    `ES · ${FUSIONADA}1/, ${FUSIONADA}2/…: lo que quedó en tus otras cuentas, las que To'Latino fusionó en esta (por ejemplo, cuando cambiaste de número). Solo vienen las partes que traen algo.`,
    `EN · ${FUSIONADA}1/, ${FUSIONADA}2/…: what stayed on your other accounts, the ones To'Latino merged into this one (for example, when you changed your number). Only the parts with something in them are included.`,
    ""] : []),
  ...[...archivos].map(([k, v]) => `${k}: ${v.filas}${v.partes > 1 ? ` (${v.partes} partes / parts)` : ""}${v.fuera ? ` · ${v.fuera} más no caben: pídelas a Soporte / ${v.fuera} more did not fit: ask Support` : ""}`),
  "",
].join("\r\n");

/* El ZIP: JSON + CSV de cada parte de cada archivo, y el LEEME (con lo que de verdad salió). Todo por cursor, dentro de una transacción de solo lectura
   (una foto fija de la base: las partes no se pisan aunque lleguen filas nuevas mientras se arma).
   `salida` (22 nov): los trozos comprimidos van ahí en orden, al llegar (el barrido los escribe a disco) y `zip` vuelve vacío; sin ella, el ZIP
   entero en `zip` (solo la prueba zip9tpartes, que compara los dos; desde el 26 nov «Exportar sus datos» del equipo también va a disco:
   armarParaEquipo). */
export async function armarZip(consultas: Consulta[], negocio: boolean, c?: PoolClient, salida?: (b: Buffer) => void): Promise<{ zip: Buffer; secciones: Map<string, Seccion> }> {
  const hacer = async (c: PoolClient) => {
    const z = zipPorPartes(salida), secciones = new Map<string, Seccion>();
    const poner = async (json: string, csv: string, filas: Fila[]) => {
      await z.agregarPorPartes(json, () => jsonPorFilas(filas));
      await z.agregarPorPartes(csv, () => csvPorFilas(filas));
    };
    let i = 0;
    for (const q of consultas) {
      const s: Seccion = { filas: 0, partes: 0, fuera: 0 };
      // 22 nov · Del cursor se leen tandas de TANDA filas que se juntan en partes de PARTE (las mismas partes de siempre). La primera parte espera
      // hasta saber si hay otra (una sola parte se llama sin número: lo que bajaron siempre); en cuanto llega la primera fila de la segunda, sale
      // como «-1» y se suelta: en memoria hay una sola parte a la vez.
      let p1: Fila[] | null = null, actual: Fila[] = [];
      const cerrar = async (t: Fila[]) => {
        if (s.partes >= TOPE_PARTES) { s.fuera += t.length; return; }
        s.partes++; s.filas += t.length;
        if (s.partes === 1) { p1 = t; return; }
        await poner(`${q.nombre}-${s.partes}.json`, `${q.nombre}-${s.partes}.csv`, t);
      };
      for await (const tanda of porPartes(c, q, i++, TANDA)) {
        const espera = p1 as Fila[] | null;
        if (espera && s.partes === 1) { await poner(`${q.nombre}-1.json`, `${q.nombre}-1.csv`, espera); p1 = null; }
        for (const f of tanda) {
          actual.push(f);
          if (actual.length === PARTE) { await cerrar(actual); actual = []; }
        }
      }
      if (actual.length) await cerrar(actual);
      // 29 nov · Una parte de una cuenta fusionada sin nada: ni archivo ni línea en el LEEME (siHay).
      if (q.siHay && !s.filas && !s.fuera) { p1 = null; actual = []; continue; }
      if (s.partes <= 1) await poner(`${q.nombre}.json`, `${q.nombre}.csv`, (p1 as Fila[] | null) ?? []);
      p1 = null; actual = [];
      secciones.set(q.nombre, s);
    }
    z.agregar("LEEME.txt", Buffer.from(LEEME(negocio, secciones), "utf8"));
    return { zip: z.cerrar(), secciones };
  };
  if (c) return hacer(c);
  // E5 · El archivo lleva también lo de las tablas con RLS (papeles y antecedentes del repartidor): el armado declara quién lee.
  return tx(async (t) => { await t.query("set transaction isolation level repeatable read, read only"); await ponerAcceso(t, { sistema: "exportar" }); return hacer(t); });
}

/* ── Pedir el archivo (la persona o el dueño del negocio) ── */
export async function pedirCodigoArchivo(tel: string): Promise<ResExp> {
  const { pedirCodigo, ErrorCuenta } = await import("../cuenta");
  try { const r = await pedirCodigo(tel, "data_export"); return { ok: true, codigoPrueba: r.codigoPrueba }; }
  catch (e) {
    const k = e instanceof ErrorCuenta ? e.codigo : "";
    if (e instanceof ErrorCuenta && k === "espera" && e.detalle) return no(e.detalle.es, e.detalle.en);
    return k === "espera" ? no("Espera un momento para pedir otro código.", "Wait a moment to ask for another code.")
      : k === "demasiados" ? no(TOPE_DENTRO.es, TOPE_DENTRO.en)
      : no("No pudimos mandar el código ahora. Prueba más tarde.", "We could not send the code right now. Try later.");
  }
}
/* El día en que se puede pedir otro: en la zona de quien lo pide (la persona o su negocio). */
export const fecha = (iso: Date, en: boolean, tz: string) => new Intl.DateTimeFormat(en ? "en-US" : "es-US", { timeZone: tz, day: "numeric", month: "long" }).format(iso);
/* S-73 · ¿Este archivo de la persona lo pidió el equipo por su caso de Soporte? El pedido deja su cambio de cuenta «export» del equipo en la MISMA transacción (la misma
   hora exacta). No gasta el «uno cada export_cada_dias» de la persona; el equipo tiene su propio límite, igual (lib/datos/pedido-equipo.ts). `e`: el alias de data_exports. */
export const DEL_EQUIPO = (e: string) => `exists (select 1 from account_changes ac where ac.user_id = ${e}.user_id and ac.kind = 'export' and ac.by = 'staff' and ac.at = ${e}.requested_at)`;
/* 9t · Se confirma con el código por SMS (data_export) o con la llave de acceso: una prueba de lib/llaves/llaves.ts confirmarConLlave de ESTE
   propósito, que se gasta aquí dentro (usarConfirmacionEn; la del borrado no sirve). Guardián confirmarConLlave. */
export async function pedirArchivo(u: { id: string; phone: string }, codigo: string | PruebaLlave, negocio: string | null): Promise<ResExp> {
  const { consumirCodigo } = await import("../cuenta");
  const L = typeof codigo === "string" ? null : await import("../llaves/llaves");
  return tx(async (c): Promise<ResExp> => {
    await c.query(`select pg_advisory_xact_lock(hashtextextended($1, 0))`, [`export:${u.id}:${negocio ?? ""}`]);
    const v = typeof codigo === "string" ? await consumirCodigo(c, u.phone, "data_export", codigo) : await L!.usarConfirmacionEn(c, u, codigo, "data_export");
    if (v === "codigo_incorrecto") return no("Ese código no es. Revísalo.", "That code is not right. Check it.");
    if (v === "codigo_vencido") return no("El código venció. Pide uno nuevo.", "The code expired. Ask for a new one.");
    if (v === "demasiados") return no(TOPE_DENTRO.es, TOPE_DENTRO.en);
    if (v !== "ok") { const m = L!.mensajeConfirmar(v); return no(m.es, m.en); }
    if (negocio && !(await c.query(`select 1 from business_members where business_id = $1 and user_id = $2::uuid and kind = 'owner' and status = 'active'`, [negocio, u.id])).rowCount)
      return no("Solo el dueño exporta los datos del negocio.", "Only the owner exports the business data.");
    // 26 nov · Solo los que pidió la persona (requested_by is null): una exportación del equipo (Usuarios 360°) no le cuenta ni la bloquea.
    const viva = (await c.query(`select 1 from data_exports where user_id = $1::uuid and coalesce(business_id, '') = $2::text and status in ('pendiente', 'armando', 'listo') and requested_by is null`, [u.id, negocio ?? ""])).rowCount;
    if (viva) return no("Ya pediste un archivo: lo ves aquí cuando esté listo.", "You already requested a file: you will see it here when it is ready.");
    const ult = (await c.query<{ otro: Date | null }>(
      `select max(requested_at) + make_interval(days => cfg_int('export_cada_dias')) as otro from data_exports e
        where user_id = $1::uuid and coalesce(business_id, '') = $2::text and status <> 'fallo' and requested_by is null and not ${DEL_EQUIPO("e")}`, [u.id, negocio ?? ""])).rows[0]?.otro;
    if (ult && ult.getTime() > Date.now()) {
      const Z = await import("../zona-servidor"), tz = negocio ? await Z.zonaDeNegocio(negocio) : await Z.zonaDePersona(u.id);
      return no(`Puedes pedir otro archivo el ${fecha(ult, false, tz)}.`, `You can request another file on ${fecha(ult, true, tz)}.`);
    }
    await c.query(`insert into data_exports (user_id, business_id, is_test) values ($1::uuid, $2::text, (select is_test from users where id = $1::uuid))`, [u.id, negocio]);
    await c.query(`insert into account_changes (user_id, kind, "from", "to", by) values ($1::uuid, 'export', null, $2::text, 'user')`, [u.id, negocio ? `negocio:${negocio}` : "cuenta"]);
    return { ok: true };
  });
}

/* Lo que la pantalla muestra: el último archivo y cuándo se puede pedir otro. */
export type Exportacion = { id: string; estado: "pendiente" | "armando" | "listo" | "bajado" | "vencido" | "fallo"; pedido: string; listo: string | null; vence: string | null; bajado: string | null; bytes: number | null; otro: string | null };
export async function misArchivos(userId: string, negocio: string | null): Promise<Exportacion[]> {
  return (await db().query<Exportacion>(
    `select id::text, case when status = 'listo' and expires_at <= now() then 'vencido' else status end as estado,
            to_char(requested_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as pedido, to_char(ready_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as listo,
            to_char(expires_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as vence, to_char(downloaded_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as bajado, bytes,
            to_char(((select max(p.requested_at) from data_exports p where p.user_id = $1::uuid and coalesce(p.business_id, '') = $2::text and p.status <> 'fallo' and p.requested_by is null and not ${DEL_EQUIPO("p")})
              + make_interval(days => cfg_int('export_cada_dias'))) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as otro
       from data_exports where user_id = $1::uuid and coalesce(business_id, '') = $2::text and requested_by is null order by requested_at desc limit 5`, [userId, negocio ?? ""])).rows;
}

/* 22 nov · El ZIP se arma en un archivo temporal (<tmp>/tl-exportes/<id del pedido>.zip, solo del proceso) y sube desde el disco. Se borra en el
   finally de quien lo arma; si el proceso se cayó a mitad, el pedido vuelve a la fila (vencerExportaciones) con el MISMO id y el mismo nombre de
   archivo: se escribe encima desde cero y se borra al terminar (nada se acumula en el disco). */
const DIR_EXPORTES = () => join(tmpdir(), "tl-exportes");
/* Armar el ZIP a un archivo: cada trozo comprimido se escribe al llegar (con su sha256 y su tamaño); en memoria nunca está el ZIP entero. */
async function armarADisco(consultas: Consulta[], negocio: boolean, ruta: string): Promise<{ secciones: Map<string, Seccion>; sha256: string; bytes: number }> {
  const fd = openSync(ruta, "w", 0o600), hash = createHash("sha256");
  let bytes = 0;
  try {
    const { secciones } = await armarZip(consultas, negocio, undefined, (b) => {
      for (let o = 0; o < b.length;) o += writeSync(fd, b, o, b.length - o);
      hash.update(b); bytes += b.length;
    });
    return { secciones, sha256: hash.digest("hex"), bytes };
  } finally { closeSync(fd); }
}

/* ── El barrido: armar los pedidos y sacar del almacén lo bajado o vencido ── */
export async function armarPendientes(max = 3): Promise<number> {
  const { guardarArchivo, mediosListos } = await import("../medios");
  if (!mediosListos()) return 0; // sin almacén privado no se arma nada (el pedido espera)
  let n = 0;
  for (let i = 0; i < max; i++) {
    const e = (await db().query<{ id: string; user_id: string; business_id: string | null }>(
      `update data_exports set status = 'armando' where id = (select id from data_exports where status = 'pendiente' and requested_by is null order by requested_at limit 1 for update skip locked)
       returning id::text, user_id::text, business_id`)).rows[0];
    if (!e) break;
    let ruta: string | null = null;
    try {
      const t0 = Date.now();
      await mkdir(DIR_EXPORTES(), { recursive: true, mode: 0o700 });
      ruta = join(DIR_EXPORTES(), `${e.id}.zip`);
      const { secciones, sha256, bytes } = await armarADisco(e.business_id ? datosDeNegocio(e.business_id) : await datosDeCuenta(e.user_id), !!e.business_id, ruta);
      const clave = `privado/exportes/${e.id}.zip`;
      await guardarArchivo(clave, ruta, "application/zip", sha256);
      await db().query(
        `update data_exports set status = 'listo', media_key = $2, sha256 = $3, bytes = $4::int, sections = $5::jsonb, ready_at = now(), expires_at = now() + make_interval(hours => cfg_int('export_vence_h'))
          where id = $1::uuid and status = 'armando'`,
        // Ig-6 · Cuántos turnos traía el archivo no se anota: esta fila se queda y los turnos se borran a los 7 días.
        [e.id, clave, sha256, bytes, JSON.stringify({ ...Object.fromEntries([...secciones].filter(([k]) => !/(^|\/)(turnos_de_ayuda|ayuda_puedes_volver)$/.test(k)).map(([k, v]) => [k, v.filas])),
          ...([...secciones].some(([, v]) => v.partes > 1 || v.fuera) ? { _partes: Object.fromEntries([...secciones].filter(([, v]) => v.partes > 1 || v.fuera).map(([k, v]) => [k, v])) } : {}),
          _ms: Date.now() - t0 })]);
      const { avisar } = await import("../avisos");
      if (e.business_id) {
        const nb = (await db().query<{ name: string }>(`select name from businesses where id = $1`, [e.business_id])).rows[0]?.name ?? "";
        await avisar(e.user_id, "datos_export_negocio", { negocio: nb }, { href: `/panel/${e.business_id}/exportar`, ref: ["data_export", e.id] });
      } else await avisar(e.user_id, "datos_export_listo", {}, { href: "/cuenta/ajustes/privacidad/datos", ref: ["data_export", e.id] });
      n++;
    } catch (err) {
      await db().query(`update data_exports set status = 'fallo', error = $2 where id = $1::uuid and status = 'armando'`, [e.id, String((err as Error)?.message ?? err).slice(0, 300)]);
    } finally {
      if (ruta) await rm(ruta, { force: true }).catch(() => undefined);
    }
  }
  return n;
}
export async function vencerExportaciones(): Promise<number> {
  const { borrarObjeto, mediosListos } = await import("../medios");
  // 26 nov · Uno del equipo que se quedó «armando» (el proceso se cayó mientras lo armaba) no vuelve a la fila del barrido —el barrido avisaría a la
  // persona de un archivo que ella no pidió—: no salió (fallo), y su archivo, si llegó a subir, sale del almacén aquí abajo.
  await db().query(`update data_exports set status = 'fallo', error = 'se cortó mientras se armaba' where status = 'armando' and requested_by is not null and requested_at < now() - interval '30 minutes'`);
  // 27 nov (9t9, los barridos que no son de dinero) · Lo más viejo primero, por tandas de 50 sin repetir en la corrida lo ya visto, y cada archivo por su
  // cuenta (lib/barrido-uno.ts): uno que el almacén no deja borrar ya no detiene a los de detrás (antes quedaba primero en la tajada sin orden y, con 50
  // así, ninguno salía) ni deja sin volver a la fila a los pedidos de abajo; la tarea sale fallida diciendo cuál.
  const U = await import("../barrido-uno"), B = new U.Fallos("datosArchivosVencer");
  let n = 0;
  await U.porTandas(B, 50, async (vistos) => (await db().query<{ id: string; media_key: string }>(
    `select id::text, media_key from data_exports where media_key is not null and file_gone_at is null and (status in ('bajado', 'fallo') or expires_at <= now())
        and not (id = any($1::uuid[])) order by requested_at, data_exports.id limit 50`, [vistos])).rows, (v) => v.id, async (v) => {
    // borde: privado — el archivo de «Descargar mis datos» vive en privado/exportes/: nunca se sirve por /medios/.
    if (mediosListos()) await borrarObjeto(v.media_key);
    await db().query(`update data_exports set file_gone_at = now(), status = case when status = 'listo' then 'vencido' else status end where id = $1::uuid`, [v.id]);
    n++;
  });
  // Un pedido de la persona que se quedó «armando» (el proceso se cayó) vuelve a la fila.
  await B.uno("vuelven a la fila", () => db().query(`update data_exports set status = 'pendiente' where status = 'armando' and requested_by is null and requested_at < now() - interval '30 minutes'`));
  B.fin();
  return n;
}

/* ── Bajar el archivo (POST /api/datos/archivo/<id>): solo quien lo pidió, una vez, antes de que venza ──
   22 nov · En flujo: después del permiso se ABRE el objeto en el almacén (abrirObjeto: por partes, nunca entero en memoria) y solo si está se gasta
   el uso; quien pierde la carrera suelta el cuerpo sin leerlo (sin esperar). El cuerpo pasa tal cual a la respuesta (guardián exportacionEnFlujo). */
export type ResBajar = { ok: true; cuerpo: ReadableStream<Uint8Array>; nombre: string } | { ok: false; status: 404 | 410 };
/* `soloPersona` (S-92): con la cuenta suspendida, solo su archivo; el de un negocio no existe para ella. */
export async function bajarExportacion(id: string, userId: string, ip: string | null, soloPersona = false): Promise<ResBajar> {
  if (!/^[0-9a-f-]{36}$/.test(id)) return { ok: false, status: 404 };
  const e = (await db().query<{ media_key: string | null; status: string; vence: boolean; business_id: string | null; del_equipo: boolean }>(
    `select media_key, status, expires_at > now() as vence, business_id, requested_by is not null as del_equipo from data_exports where id = $1::uuid and user_id = $2::uuid`, [id, userId])).rows[0];
  // De otra persona (o no existe): 404, igual que si no existiera. 26 nov · Uno que armó el equipo (Usuarios 360°) tampoco existe para la persona:
  // no lo baja nadie (S-73).
  if (!e || e.del_equipo) return { ok: false, status: 404 };
  if (soloPersona && e.business_id) return { ok: false, status: 404 };
  if (e.status !== "listo" || !e.vence || !e.media_key) return { ok: false, status: 410 };
  // El negocio: quien lo pidió sigue siendo su dueño.
  if (e.business_id && !(await db().query(`select 1 from business_members where business_id = $1 and user_id = $2::uuid and kind = 'owner' and status = 'active'`, [e.business_id, userId])).rowCount)
    return { ok: false, status: 404 };
  const { abrirObjeto } = await import("../medios");
  const a = await abrirObjeto(e.media_key);
  // El archivo ya no está en el almacén: no se gasta el uso (no hay nada que bajar).
  if (!a || a.estado !== 200) return { ok: false, status: 410 };
  // Un uso: gana el primero (dos pedidos a la vez: el segundo ve 410).
  const ipHash = ip ? createHash("sha256").update(`ip:${ip}`).digest("hex") : null;
  let r: { rowCount: number | null };
  try { r = await db().query(`update data_exports set status = 'bajado', downloaded_at = now(), ip_hash = $3 where id = $1::uuid and user_id = $2::uuid and status = 'listo' and expires_at > now()`, [id, userId, ipHash]); }
  catch (err) { void a.cuerpo.cancel().catch(() => undefined); throw err; }
  if (!r.rowCount) { void a.cuerpo.cancel().catch(() => undefined); return { ok: false, status: 410 }; }
  return { ok: true, cuerpo: a.cuerpo, nombre: e.business_id ? `tolatino-negocio-${e.business_id}.zip` : "tolatino-mis-datos.zip" };
}

/* ── El archivo armado como del equipo ──
   S-73 · El que se pide por Soporte le llega a la PERSONA (lib/datos/pedido-equipo.ts) y el equipo no lo baja: ninguna pantalla, acción ni ruta usa estas dos
   funciones (guardián exportacionEnFlujo). Quedan solo porque inscripcionesReservadas (S-36) comprueba en ellas que lo del equipo se pide por paraElEquipo;
   se van cuando esa comprobación pase entera a «Ver como». */
export const EQUIPO_VENCE_MIN = 10;
/* La fila, ya «armando» (dentro de la transacción de la acción: el barrido nunca la ve «pendiente»), con la clave donde va a quedar el archivo (así,
   si el proceso se cae después de subirlo, el barrido lo encuentra y lo saca). */
export async function apartarParaEquipo(c: PoolClient, userId: string, staffId: string): Promise<string> {
  const id = (await c.query<{ id: string }>(
    `insert into data_exports (user_id, requested_by, is_test) values ($1::uuid, $2::uuid, (select is_test from users where id = $1::uuid)) returning id::text`, [userId, staffId])).rows[0]!.id;
  await c.query(`update data_exports set status = 'armando', media_key = $2 where id = $1::uuid and requested_by = $3::uuid`, [id, `privado/exportes/${id}.zip`, staffId]);
  return id;
}
/* Armarlo a disco, subirlo y dejarlo «listo» (con `alListo` en la MISMA transacción: la auditoría de la acción). Si algo falla: «fallo» y el error
   sube (el archivo, si llegó a subir, lo saca el barrido). */
export async function armarParaEquipo(id: string, userId: string, alListo: (c: PoolClient, secciones: Map<string, Seccion>) => Promise<void>): Promise<void> {
  const { guardarArchivo, mediosListos } = await import("../medios");
  let ruta: string | null = null;
  try {
    if (!mediosListos()) throw new Error("almacenamiento sin configurar");
    const t0 = Date.now();
    await mkdir(DIR_EXPORTES(), { recursive: true, mode: 0o700 });
    ruta = join(DIR_EXPORTES(), `${id}.zip`);
    const { secciones, sha256, bytes } = await armarADisco(paraElEquipo(await datosDeCuenta(userId)), false, ruta);
    const clave = `privado/exportes/${id}.zip`;
    await guardarArchivo(clave, ruta, "application/zip", sha256);
    await tx(async (c) => {
      const r = await c.query(
        `update data_exports set status = 'listo', sha256 = $2, bytes = $3::int, sections = $4::jsonb, ready_at = now(), expires_at = now() + make_interval(mins => $5::int)
          where id = $1::uuid and status = 'armando' and media_key = $6 and requested_by is not null`,
        [id, sha256, bytes, JSON.stringify({ ...Object.fromEntries([...secciones].map(([k, v]) => [k, v.filas])), _ms: Date.now() - t0 }), EQUIPO_VENCE_MIN, clave]);
      if (!r.rowCount) throw new Error("la exportación ya no está armándose");
      await alListo(c, secciones);
    });
  } catch (err) {
    await db().query(`update data_exports set status = 'fallo', error = $2 where id = $1::uuid and status = 'armando'`, [id, String((err as Error)?.message ?? err).slice(0, 300)]).catch(() => undefined);
    throw err;
  } finally {
    if (ruta) await rm(ruta, { force: true }).catch(() => undefined);
  }
}
/* ── Usuarios 360° › Privacidad: sus archivos (sin contenido) ── */
export async function archivosDe(userId: string) {
  return (await db().query<{ id: string; negocio: string | null; estado: string; pedido: string; bajado: string | null; bytes: number | null; equipo: string | null }>(
    `select e.id::text, e.business_id as negocio, case when e.status = 'listo' and e.expires_at <= now() then 'vencido' else e.status end as estado,
            to_char(e.requested_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as pedido, to_char(e.downloaded_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as bajado,
            e.bytes, nullif(trim(coalesce(s.first_name, '') || ' ' || left(coalesce(s.last_name, ''), 1)), '') as equipo
       from data_exports e left join users s on s.id = e.requested_by where e.user_id = $1::uuid order by e.requested_at desc limit 10`, [userId])).rows;
}
