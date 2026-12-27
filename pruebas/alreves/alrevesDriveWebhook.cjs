// Prueba al revés de driveWebhookConLlave, driveDineroConPermiso y driveLlaveDelEntorno (9dd-3, BN y BO · plan doordash-drive.md §3, §4.7 y §6.2): el aviso
// de DoorDash entra por tope → llave → JSON → lista blanca, una vez por aviso y sin escribir el estado; el dinero de Drive de una persona pasa por la
// puerta con permiso y ciudad; y las llaves de DoorDash llevan su modo (sandbox/producción) y solo firman en su entorno.
// Cada caso mete el defecto y el guardián tiene que fallar con SU mensaje; después se restaura y los guardianes quedan limpios.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
const W = 'driveWebhookConLlave', DN = 'driveDineroConPermiso', LL = 'driveLlaveDelEntorno';
const RO = 'apps/web/app/api/doordash/webhook/route.ts', DP = 'apps/web/lib/drive-proveedor.ts', GEN = 'apps/web/app/api/admin/llavero/doordash-avisos/route.ts', ST = 'apps/web/lib/drive-staff.ts',
  DD = 'apps/web/lib/drive-despacho.ts', LV = 'apps/web/lib/tiendas/llavero.ts', LP = 'apps/web/lib/llaves-proveedores.ts', SJ = 'infra/comun/secretos.json', RT = 'apps/web/app/api/admin/llavero/route.ts',
  NUEVO = 'apps/web/lib/zz-alreves-drive.ts', LG = 'driveLiberarDosFirmas', LI = 'apps/web/lib/drive-liberar.ts', NUEVO_APP = 'apps/web/app/admin/zz-alreves-liberar.ts';
let bien = 0, total = 0;
const caso = (ok, que, extra = '') => { total++; if (ok) bien++; console.log(`  ${ok ? '✓' : '✗'} ${que}${extra ? ' → ' + extra : ''}`); };
const casos = [
  // El aviso: sin llave, sin tope, en otro orden, repetido, el estado escrito por el aviso.
  [W, RO, '  if (!(await autorizacionDrive(req.headers.get("authorization")))) return new NextResponse("llave", { status: 401 });\n', '', 'sin la llave del aviso (autorizacionDrive) es 401'],
  [W, RO, '  const cuerpo = await leerTexto(req, MAX);\n  if (cuerpo === null) return new NextResponse("grande", { status: 413 });\n', '  const cuerpo = await req.text();\n', 'el cuerpo se lee con tope por partes'],
  [W, RO, '  if (!(await autorizacionDrive(req.headers.get("authorization")))) return new NextResponse("llave", { status: 401 });\n  let crudo: unknown;\n  try { crudo = JSON.parse(cuerpo); } catch { return new NextResponse("evento", { status: 400 }); }\n',
    '  let crudo: unknown;\n  try { crudo = JSON.parse(cuerpo); } catch { return new NextResponse("evento", { status: 400 }); }\n  if (!(await autorizacionDrive(req.headers.get("authorization")))) return new NextResponse("llave", { status: 401 });\n', 'el orden es tope → llave → JSON'],
  [W, RO, '     on conflict (idem_key) do nothing returning id`', '     returning id`', 'una vez por aviso'],
  [W, RO, '  if (!d) return NextResponse.json({ ok: true, desconocida: true });\n', '  if (!d) return NextResponse.json({ ok: true, desconocida: true });\n  await db().query(`update drive_deliveries set status = \'delivered\' where id = $1::bigint`, [d.id]);\n', 'el aviso nunca escribe el estado de la entrega'],
  [W, DP, '  if (!k || !h) return false;\n', '  if (!h) return false;\n', 'autorizacionDrive: la clave del llavero, entera y en tiempo constante'],
  [W, DP, '  return timingSafeEqual(a, b);\n}', '  return h === k;\n}', 'autorizacionDrive: la clave del llavero, entera y en tiempo constante'],
  [W, GEN, 'const nueva = randomBytes(36).toString("base64url");', 'const nueva = Date.now().toString(36);', '«Generar» la clave de los avisos'],
  // El dinero de Drive: una ruta que llama la función cruda; la puerta sin permiso, sin ciudad, en otro orden; el despacho que devuelve dos veces.
  [DN, NUEVO, null, 'import { creditoDoorDash } from "./drive-dinero";\nexport async function POST() { return Response.json(await creditoDoorDash({ entrega: "1", centavos: 100, ref: "x", actorId: null })); }\n', 'usa de drive-dinero creditoDoorDash (import {…} from)'],
  [DN, ST, 'async function puede(s: Staff, entrega: string): Promise<{ ok: true; ciudad: string } | { ok: false; msg: Bi }> {\n  if (!s.puede("tx", "aprobar")) return no(', 'async function puede(s: Staff, entrega: string): Promise<{ ok: true; ciudad: string } | { ok: false; msg: Bi }> {\n  if (!s.puede("negocios", "ver")) return no(', 'la puerta exige el permiso de dinero (tx:aprobar)'],
  [DN, ST, '  if (!c) return no("Esa entrega no existe.", "That delivery does not exist.");\n  if (s.ciudadesRol.length && !s.ciudadesRol.includes(c.ciudad)) return no(', '  if (!c) return no("Esa entrega no existe.", "That delivery does not exist.");\n  if (false) return no(', 'la ciudad de la entrega sea de su rol'],
  [DN, ST, '  const p = await puede(s, x.entrega);\n  if (!p.ok) return p;\n  const k = await puedeCulpa(s, x.entrega);\n  if (!k.ok) return k;\n  const r = await creditoDoorDash(', '  const r = await creditoDoorDash(', 'creditoDoorDashStaff: primero el permiso y la ciudad'],
  [DN, DD, 'export async function driveVivo(', 'export async function devolverDosVeces() { const { devolverAlCancelar } = await import("./cobros") as never as { devolverAlCancelar: () => void }; devolverAlCancelar(); }\nexport async function driveVivo(', 'nunca además devolverAlCancelar'],
  // Revisión de 9dd-3 · Las del despacho con una persona detrás, solo por la puerta; «Avanzar entrega» por la puerta.
  [DN, NUEVO, null, 'import { cancelarEntregaDrive } from "./drive-despacho";\nexport const x = () => cancelarEntregaDrive({ opId: "1", por: "tolatino", actorId: "a", cancelaPedido: true, motivo: "m" });\n', 'usa del despacho cancelarEntregaDrive (import {…} from)'],
  [DN, NUEVO, null, 'export const x = async () => (await import("./drive-despacho")).recobrosDe("1");\n', 'usa del despacho recobrosDe (import dinámico)'],
  [DN, DD, '? mandarDrive(opId, "a_mano") : yaNoPide(entrega);\n  // Revisión 6', '? mandarDrive(opId, "a_mano", "persona") : yaNoPide(entrega);\n  // Revisión 6', 'dentro del despacho, mandarDrive va sin persona'],
  [DN, DD, 'export async function driveVivo(', 'export const sembradoRecobros = (op: string) => recobrosDe(op);\nexport async function driveVivo(', 'el despacho no llama recobrosDe por su cuenta'],
  [DN, DD, 'import { anotarAceptada, cerrarDrive,', 'import { anotarAceptada, cerrarDrive, creditoDoorDash,', 'usa de drive-dinero creditoDoorDash (import {…} from)'],
  [DN, ST, '  const p = await puedePedido(s, x.opId);\n  if (!p.ok) return p;\n  const r = await mandarDrive(', '  const r = await mandarDrive(', 'mandarDriveStaff: primero el permiso y la ciudad'],
  [DN, ST, '  if (!/^\\d{1,18}$/.test(String(opId))) return no("Ese pedido no existe.", "That order does not exist.");\n  const c = (await db().query<{ ciudad: string }>(`select city_id as ciudad from operations where id = $1::bigint and kind in (\'order\', \'market_order\')`, [opId])).rows[0];\n  if (!c) return no("Ese pedido no existe.", "That order does not exist.");\n  if (s.ciudadesRol.length && !s.ciudadesRol.includes(c.ciudad)) return no(', '  if (!/^\\d{1,18}$/.test(String(opId))) return no("Ese pedido no existe.", "That order does not exist.");\n  const c = (await db().query<{ ciudad: string }>(`select city_id as ciudad from operations where id = $1::bigint and kind in (\'order\', \'market_order\')`, [opId])).rows[0];\n  if (!c) return no("Ese pedido no existe.", "That order does not exist.");\n  if (false) return no(', 'la puerta de un pedido (puedePedido) exige'],
  [DN, 'apps/web/app/api/admin/drive/avanzar/route.ts', '  const p = await (await import("@/lib/drive-staff")).puedeDrive(s, entrega);\n  if (!p.ok) return no(p.msg.es, p.msg.en, 403);\n', '', '«Avanzar entrega» pasa por la puerta del dinero de Drive'],
  // Revisión 2 de 9dd-3 · Las otras formas de llegar a las funciones de dinero, mandarDrive con paréntesis, las crudas del libro, las puertas mutadas,
  // y cancelar en DoorDash sin mirar el resultado.
  [DN, NUEVO, null, 'import * as D from "./drive-despacho";\nexport const x = () => D.driveVivo;\n', 'el módulo entero (import * / export *)'],
  [DN, NUEVO, null, 'export { cancelarEntregaDrive } from "./drive-despacho";\n', 'cancelarEntregaDrive (export {…} from)'],
  [DN, NUEVO, null, 'export async function x() {\n  const m = await import("./drive-dinero");\n  const n = 1;\n  void n; void n; void n; void n; void n; void n; void n; void n; void n; void n; void n; void n; void n; void n; void n; void n; void n; void n; void n; void n; void n; void n;\n  return m.creditoDoorDash({ entrega: "1", centavos: 1, ref: "r", actorId: null });\n}\n', 'import dinámico guardado en una variable'],
  [DN, NUEVO, null, 'import { anotarAceptada } from "./drive-dinero";\nexport const x = anotarAceptada;\n', 'anotarAceptada (import {…} from)'],
  [DN, NUEVO, null, 'export const x = async () => (await import("./drive-dinero")).ejecutarRecobrosDrive("1");\n', 'ejecutarRecobrosDrive (import dinámico)'],
  [DN, DD, '? mandarDrive(opId, "a_mano") : yaNoPide(entrega);\n  // Revisión 6', '? mandarDrive(opId, String("a_mano") as "a_mano", String(actorDe(opId))) : yaNoPide(entrega);\n  // Revisión 6', 'dentro del despacho, mandarDrive va sin persona'],
  [DN, ST, 'async function puedePedido(s: Staff, opId: string): Promise<{ ok: true; ciudad: string } | { ok: false; msg: Bi }> {\n  if (!s.puede("tx", "aprobar")) return no(', 'async function puedePedido(s: Staff, opId: string): Promise<{ ok: true; ciudad: string } | { ok: false; msg: Bi }> {\n  if (!s.puede("negocios", "ver")) return no(', 'la puerta de un pedido (puedePedido) exige'],
  [DN, ST, 'export const puedeDrive = (s: Staff, entrega: string) => puede(s, entrega);', 'export const puedeDrive = async (s: Staff, entrega: string) => ({ ok: true as const, ciudad: String(s.id).slice(0, 0) + entrega.slice(0, 0) });', 'puedeDrive es la misma puerta'],
  [DN, DD, '  const c = await cancelarDrive(ext).catch(RED);\n  if (c.ok) return { es: "libre" };', '  const c = await cancelarDrive(ext).catch(() => undefined);\n  if (c) return { es: "libre" };', 'el resultado de cancelarDrive no se tira'],
  [DN, DD, '    return "soporte";\n  }\n  const c = await db().query(`update drive_deliveries set status = \'cancelled\'', '  }\n  const c = await db().query(`update drive_deliveries set status = \'cancelled\'', 'deshacerAceptada: si DoorDash no canceló'],
  [DN, DD, '  if ("rechazo" in antes) return (await deshacerAceptada(entrega, d0.op, d0.ext, antes.rechazo)) === "cancelada" ? "cancelled" : d0.status;', '  if ("rechazo" in antes) { await alPanel(d0.op); return "cancelled"; }', 'sincronizarDrive: lo que la base no deja anotar se deshace'],
  // Revisión de 9dd-3 (BLOQUEA) · Cancelar desde el panel una que pide y está en SOPORTE: el defecto tal como se halló (no mira support_at), sin el «no» de
  // DoorDash, sin la condición en el update; rechazar que la suelta; el barrido sin el aviso del soporte atascado o avisando cada minuto.
  [DN, DD, '    if (d.soporte) {\n', '    if (false) {\n', 'cancelarEntregaDrive: una que pide (requesting/quote) en SOPORTE mira support_at'],
  [DN, DD, '        return { ok: false, soporte: true, msg: NO.soporte! };\n', '', 'cancelarEntregaDrive: una que pide (requesting/quote) en SOPORTE mira support_at'],
  [DN, DD, " and (support_at is null or $3)\n", "\n", 'cancelarEntregaDrive: una que pide (requesting/quote) en SOPORTE mira support_at'],
  [DN, DD, "where id = $1::bigint and status in ('requesting', 'quote') and support_at is null`, [entrega, motivo]", "where id = $1::bigint and status in ('requesting', 'quote')`, [entrega, motivo]", 'rechazar: una en SOPORTE no se suelta'],
  [DN, DD, '  await avisarSoporteAtascado().catch(() => undefined);\n', '', 'barridoDrive: la que pasa de SOPORTE_HORAS en soporte avisa al equipo'],
  [DN, DD, "        and not exists (select 1 from notifications n where n.ref_kind = (case when d.support_reason like 'huerfana:%' then 'drive_huerfana' else 'drive_soporte' end) and n.ref_id = d.id::text)\n", '', 'barridoDrive: la que pasa de SOPORTE_HORAS en soporte avisa al equipo'],
  // Revisión 5 · La huérfana con la marca de las 24 h (la misma ref: una tapa a la otra).
  [DN, DD, 'ref: [x.huerfana ? "drive_huerfana" : "drive_soporte", x.id]', 'ref: ["drive_soporte", x.id]', 'barridoDrive: la que pasa de SOPORTE_HORAS en soporte avisa al equipo'],
  // Revisión 4 de 9dd-3 · El aviso del soporte: a cualquier rol, a cualquier ciudad, sin .catch en el barrido.
  [DN, DD, "where m.status = 'active' and m.role in ('admin', 'finanzas')", "where m.status = 'active' and m.role is not null", 'avisarSoporteAtascado: los destinatarios son el equipo de dinero'],
  [DN, DD, "and (cardinality(coalesce(m.cities, '{}'::text[])) = 0 or $1::text = any(m.cities))`, [x.ciudad]", "and $1::text is not null`, [x.ciudad]", 'avisarSoporteAtascado: los destinatarios son el equipo de dinero'],
  [DN, DD, "and (cardinality(coalesce(m.cities, '{}'::text[])) = 0 or $1::text = any(m.cities))`, [x.ciudad]", "and (cardinality(coalesce(m.cities, '{}'::text[])) >= 0 or $1::text = any(m.cities))`, [x.ciudad]", 'avisarSoporteAtascado: los destinatarios son el equipo de dinero'],
  [DN, DD, '  await avisarSoporteAtascado().catch(() => undefined);\n', '  await avisarSoporteAtascado();\n', 'con su .catch'],
  // Revisión 4 de 9dd-3 · La carrera «cancelar desde el panel mientras DoorDash acepta»: el defecto tal como se halló (el soporte sobre una ya cancelada, sin
  // rastro ni aviso) y cada pieza del arreglo quitada.
  [DN, DD, 'synced_at = now() where id = $1::bigint and ${VIVO}`,\n      [entrega,', 'synced_at = now() where id = $1::bigint`,\n      [entrega,', 'deshacerAceptada: el soporte solo sobre una VIVA'],
  [DN, DD, '    if (!s.rowCount) { await huerfana(entrega, opId, motivo, r); return "huerfana"; }\n', '', 'deshacerAceptada: el soporte solo sobre una VIVA'],
  [DN, DD, '  if (!c.rowCount) { await huerfana(entrega, opId, motivo, r); return "huerfana"; }\n', '', 'deshacerAceptada: el soporte solo sobre una VIVA'],
  [DN, DD, '  if (!cotizada.rowCount) return falla("cancelada", false);\n', '', 'cotizarYAceptar: una que dejó de pedir'],
  [DN, DD, '      if (await terminada(entrega)) { await deshacerAceptada(entrega, opId, P.idEntrega, "aceptada_tras_terminar"); return falla("cancelada", false); }\n', '', 'un 409 al aceptar sobre una que aquí ya terminó'],
  [DN, DD, '    if (d.aceptando && !d.soporte) return { ok: false, soporte: false, msg: ACEPTANDO };\n', '', 'con el «aceptar» en vuelo'],
  [DN, DD, "\n                                  and ($3 or status = 'requesting' or quoted_at is null or quoted_at <= now() - make_interval(secs => $4::int))`", '`', 'con el «aceptar» en vuelo'],
  [DN, DD, 'export const ACEPTANDO_S = Math.ceil((INTENTOS * ESPERA_MS + (INTENTOS - 1) * 5_000) / 1000) + 30;', 'export const ACEPTANDO_S = 10;', 'ACEPTANDO_S cubre todos los intentos'],
  [DN, DD, '    } else if (d.status === "quote") {', '    } else if (false) {', 'una cotización vieja se pregunta primero a DoorDash'],
  [DN, DD, '        if (r.es === "sin_respuesta") return { ok: false, soporte: false, msg: SIN_RESPUESTA };\n', '', 'una cotización vieja se pregunta primero a DoorDash'],
  [DN, DD, '  await ev("drive_huerfana", false);\n', '', 'huerfana: rastro en el pedido'],
  [DN, DD, '  await avisarSoporteAtascado(entrega).catch(() => undefined);\n', '', 'huerfana: rastro en el pedido'],
  [DN, DD, "\n             or d.support_reason like 'huerfana:%'\n", '\n', 'la huérfana avisa sin esperar'],
  [DN, DD, '  n += await reintentarHuerfanas().catch(() => 0);\n', '', 'reintentarHuerfanas'],
  // Revisión 5 de 9dd-3 · CAPA 3. A: el defecto tal como se halló (cualquier 404 al cancelar = «nunca la aceptó») y un 404 sin su código; B: un 4xx
  // que se lee como «libre»; C: aceptada() sin guarda de estado; D: la atascada del barrido y el 404 de la lectura sin preguntar; E: «ya cancelada» como
  // fallo; F: la entrega que canceló el negocio se vuelve a mandar sola.
  [DN, DD, '      const r = await soltarEnDrive(d.ext);\n      if (r.es !== "libre") {\n        if (r.es === "sin_respuesta")', '      const r0 = await cancelarDrive(d.ext).catch(RED);\n      const r = r0.ok || r0.estado === 404 ? { es: "libre" as const } : { es: r0.estado === 409 ? "viva" as const : "sin_respuesta" as const, codigo: r0.codigo, motivo: r0.motivo };\n      if (r.es !== "libre") {\n        if (r.es === "sin_respuesta")', 'una cotización vieja se pregunta primero a DoorDash'],
  [DN, DD, '  if (g.estado === 404 && g.codigo === "unknown_delivery_id") {', '  if (g.estado === 404) {', 'preguntarDrive: «libre» solo si'],
  [DN, DD, '  if (g.estado === 404 && g.codigo === "unknown_delivery_id") {', '  if (g.estado >= 400 && g.estado < 500 && g.estado !== 429) {', 'preguntarDrive: «libre» solo si'],
  [DN, DD, '  if (g.ok) return g.dato.estado === "quote" || g.dato.estado === "cancelled" ? { es: "libre" } : { es: "viva", estado: g.dato.estado };', '  if (g.ok) return { es: "libre" };', 'preguntarDrive: «libre» solo si'],
  [DN, DD, '  const codigo = c.estado === 409 ? "cancel_not_allowed" : c.codigo;\n', '  const codigo = c.estado === 409 ? "cancel_not_allowed" : c.codigo;\n  if (c.estado === 400) return { es: "libre" };\n', 'soltarEnDrive: «libre» solo con'],
  [DN, DD, ' where id = $1::bigint and status in (\'requesting\', \'quote\')`, [entrega, e.estado === "quote" ? "created" : e.estado,', ' where id = $1::bigint`, [entrega, e.estado === "quote" ? "created" : e.estado,', 'aceptada: solo anota sobre una que sigue pidiendo'],
  [DN, DD, '      if (!u.rowCount) return false;\n', '', 'aceptada: solo anota sobre una que sigue pidiendo'],
  [DN, DD, '    if (x.viejo) { await soltarAtascada(x.id, x.op, x.ext).catch(() => undefined); n++; continue; }', '    if (x.viejo) { await rechazar(x.id, "sin_respuesta"); await alPanel(x.op); n++; continue; }', 'la atascada pidiendo se LEE en DoorDash'],
  [DN, DD, '  if (g.es === "viva") { await sincronizarDrive(entrega, "sweep"); return; }\n', '', 'la atascada pidiendo se LEE en DoorDash'],
  [DN, DD, 'else if (r.estado === 404 && r.codigo === "unknown_delivery_id" && ANTES_DEL_DASHER', 'else if (r.estado === 404 && ANTES_DEL_DASHER', 'sincronizarDrive: un 404 solo suelta'],
  [DN, DD, "(status = 'quote' and (quoted_at is null or quoted_at <= now() - make_interval(secs => $2::int))))`, [entrega, ACEPTANDO_S]", "status = 'quote')`, [entrega]", 'sincronizarDrive: un 404 solo suelta'],
  [DN, DD, '    const r = await soltarEnDrive(x.ext);\n    if (r.es !== "libre") { await db().query(`update drive_deliveries set synced_at = now() where id = $1::bigint`, [x.id]); continue; }', '    const r = await cancelarDrive(x.ext).catch(RED);\n    if (!r.ok) { await db().query(`update drive_deliveries set synced_at = now() where id = $1::bigint`, [x.id]); continue; }', 'reintentarHuerfanas: lo que pudo aceptarse se pregunta'],
  [DN, DD, " or (d.status = 'cancelled' and d.cancelled_by = 'business')))", "))", 'una entrega que canceló el NEGOCIO no se vuelve a mandar sola'],
  [DN, DD, '    if (razon !== "a_mano" && (await c.query(', '    if (false && (await c.query(', 'una entrega que canceló el NEGOCIO no se vuelve a mandar sola'],
  // Revisión 6 de 9dd-3 · (3, BLOQUEA) la atascada sin respuesta reintentada sin tope y sin aviso, el barrido apagado que sale sin mirarlas, el aviso que
  // espera 24 h; (2) rechazar + alPanel sin mirar si tocó la fila; (1) el 404 de otra cuenta como «libre» y la cuenta sin anotar.
  [DN, DD, '    await aSoporteSinRespuesta(entrega);\n    return;', '    return;', 'la atascada pidiendo se LEE en DoorDash'],
  [DN, DD, '  for (const x of L) await avisarSoporteAtascado(x.id).catch(() => undefined);\n  return L.length;', '  return L.length;', 'aSoporteSinRespuesta: la atascada sin respuesta pasa a soporte'],
  [DN, DD, 'export const SIN_RESPUESTA_MIN = 30;', 'export const SIN_RESPUESTA_MIN = 600;', 'aSoporteSinRespuesta: la atascada sin respuesta pasa a soporte'],
  [DN, DD, '  if (modoDrive() === "apagado") return (await aSoporteSinRespuesta(null).catch(() => 0)) + (await reintentarRecobrosDrive());', '  if (modoDrive() === "apagado") return reintentarRecobrosDrive();', 'también apagado (sin llaves)'],
  [DN, DD, "where status in ('requesting', 'quote') and (support_at is null or support_reason = 'sin_respuesta') and updated_at", "where status in ('requesting', 'quote') and support_at is null and updated_at", 'también apagado (sin llaves)'],
  [DN, DD, "\n             or (d.support_reason in ('sin_respuesta', 'otra_cuenta') and ${VIVO.replace(\"status\", \"d.status\")}))", ')', 'la «sin_respuesta» y la de «otra_cuenta» avisan'],
  [DN, DD, '  if (u.rowCount) await alPanel(opId);\n}', '  await alPanel(opId);\n}', 'la atascada pidiendo se LEE en DoorDash'],
  [DN, DD, '  if (!P) return alPanelSiRechazo(entrega, opId, "datos", "datos");', '  if (!P) { await rechazar(entrega, "datos"); await alPanel(opId); return falla("datos", true); }', 'rechazar devuelve si tocó la fila'],
  [DN, DD, '  if (!(await rechazar(entrega, motivo))) return yaNoPide(entrega);\n', '  await rechazar(entrega, motivo);\n', 'rechazar devuelve si tocó la fila'],
  [DN, DD, '    if (await otraCuenta(ext)) { await soporteOtraCuenta(ext); return { es: "viva", estado: null }; }\n', '', 'preguntarDrive: «libre» solo si'],
  [DN, DD, '  await anotarCuenta(entrega);\n', '', 'la cuenta de DoorDash se anota antes de aceptar'],
  [DN, DD, '    if (r.estado === 404 && r.codigo === "unknown_delivery_id" && (await otraCuenta(d0.ext))) await soporteOtraCuenta(d0.ext);\n    else if', '    if', 'la cuenta de DoorDash se anota antes de aceptar'],
  [DN, DD, "and ($2::text is null or body->>'cuenta' is distinct from $2) limit 1", "and $2::text is null limit 1", 'la cuenta de DoorDash se anota antes de aceptar'],
  // 9dd-3 · Liberar una entrega en SOPORTE con dos firmas (lib/drive-liberar.ts): la misma persona dos veces, sin normalizar, sin motivo, la puerta de una
  // sola firma o sin permiso/ciudad, sin candado, fuera de soporte, sin la firma de la otra persona, sin auditoría, sin mirar a DoorDash, con otro cierre;
  // drive-liberar con otra función cruda del dinero; y una pantalla que pasa la persona que llega del cliente.
  [LG, LI, '  if (x.actorId === x.segundaFirmaId) return no(', '  if (false) return no(', 'la segunda firma es de OTRA persona'],
  [LG, LI, '  x = { ...x, actorId: x.actorId.toLowerCase(), segundaFirmaId: x.segundaFirmaId.toLowerCase() };\n', '', 'las dos personas se comparan normalizadas'],
  [LG, LI, 'export const MOTIVO_MIN = 10;', 'export const MOTIVO_MIN = 3;', 'motivo obligatorio'],
  [LG, LI, '      return { r: "ya", op: d.op, aceptada: d.aceptada, cierra: mismas };', '      return { r: "ya", op: d.op, aceptada: d.aceptada, cierra: true };', '«ya» completa el cierre solo con las dos personas que liberaron'],
  [LG, LI, '  if (r.aceptada && r.cierra && !(await db()', '  if (r.aceptada && !(await db()', '«ya» completa el cierre solo con las dos personas que liberaron'],
  [LG, LI, "p.section = 'tx' and p.action = 'aprobar' and p.allowed", 'p.allowed', 'firmante: del equipo activo'],
  [LG, LI, "(cardinality(coalesce(m.cities, '{}'::text[])) = 0 or $2::text = any(m.cities))", '$2::text is not null', 'firmante: del equipo activo'],
  [LG, LI, '    for (const p of [x.actorId, x.segundaFirmaId]) {', '    for (const p of [x.actorId]) {', 'las DOS firmas pasan la puerta'],
  [LG, LI, ' where d.id = $1::bigint for update of d`', ' where d.id = $1::bigint`', 'las DOS firmas pasan la puerta'],
  [LG, LI, '      if (await esSuNegocio(c, p, d.negocio)) return', '      if (false) return', 'las DOS firmas pasan la puerta'],
  [LG, LI, '    if (!d.soporte) return { r: "no",', '    if (false) return { r: "no",', 'solo filas EN SOPORTE'],
  [LG, LI, "where id = $1::bigint and status in ('requesting', 'quote') and support_at is not null`", "where id = $1::bigint and status in ('requesting', 'quote')`", 'solo filas EN SOPORTE'],
  [LG, LI, '[x.entrega, x.segundaFirmaId, x.actorId, d.soporte, FIRMA_HORAS]', '[x.entrega, x.actorId, x.segundaFirmaId, d.soporte, FIRMA_HORAS]', 'libera solo la firma de la OTRA persona'],
  [LG, LI, '    if (!otra) {', '    if (false) {', 'libera solo la firma de la OTRA persona'],
  [LG, LI, '    await auditar(c, { actor: x.actorId, action: "drive.soltar_soporte", targetKind', '    void ({ actor: x.actorId, action: "drive.soltar_soporte", targetKind', 'la auditoría con las dos firmas'],
  [LG, LI, '      if (!ya.rowCount) await auditar(c, { actor: x.actorId, action: "drive.soltar_soporte_firma"', '      if (!ya.rowCount) void ({ actor: x.actorId, action: "drive.soltar_soporte_firma"', 'la primera firma queda en la auditoría'],
  [LG, LI, '    if (g?.ok && g.dato.estado !== "quote" && g.dato.estado !== "cancelled")', '    if (false)', 'si la lectura de DoorDash la muestra viva'],
  [LG, LI, 'cierre: "cancela_doordash", cobroDoorDash: 0, cancelaPedido: false', 'cierre: "cancela_tolatino", cobroDoorDash: 0, cancelaPedido: true', 'el cierre de una liberada'],
  [DN, LI, 'import { cerrarDrive } from "./drive-dinero";', 'import { cerrarDrive, creditoDoorDash } from "./drive-dinero";', 'usa de drive-dinero creditoDoorDash (import {…} from)'],
  // Revisión de 91c762ea · dos cuentas de la misma persona; alPanel después del commit (el barrido la vuelve a mandar sola); la marca fuera; el cierre que
  // falla en silencio; ids del equipo en el rastro del pedido; actorId de otra variable o desde app/api y lib/.
  [LG, LI, '    if (await esSuPersona(c, x.actorId, x.segundaFirmaId)) return', '    if (false) return', 'dos cuentas de la misma persona no firman dos veces'],
  [LG, LI, '  if (r.panel) await avisarAlPanel(r.panel.biz, r.panel.numero);', '  await alPanel(r.op);', 'al panel: la marca rep_nadie en la MISMA transacción'],
  [LG, LI, "set details = details || jsonb_build_object('rep_nadie', now())", "set details = details || jsonb_build_object('rep_otro', now())", 'al panel: la marca rep_nadie en la MISMA transacción'],
  [LG, LI, '    if (!k.ok) {', '    if (false) {', 'el cierre de una liberada que falla deja su rastro'],
  [LG, LI, '[d.op, JSON.stringify({\n      es: "DoorDash confirmó', '[d.op, JSON.stringify({ quien: x.actorId,\n      es: "DoorDash confirmó', 'el rastro del pedido (drive_liberada) no lleva ids del equipo'],
  [LG, 'apps/web/app/api/admin/zz-alreves-liberar.ts', null, 'import { requerir } from "@/lib/admin";\nimport { liberarSoporteDrive } from "@/lib/drive-liberar";\nexport async function POST(req: Request) {\n  const s = await requerir("tx", "aprobar");\n  const otro = (await req.json()) as { id: string; b: string };\n  void s;\n  return Response.json(await liberarSoporteDrive({ entrega: "1", actorId: otro.id, motivo: "DoorDash dijo que no", segundaFirmaId: otro.b }));\n}\n', 'liberarSoporteDrive desde app/ o lib/'],
  [LG, 'apps/web/lib/zz-alreves-liberar.ts', null, 'import { liberarSoporteDrive } from "./drive-liberar";\nexport const x = (a: { entrega: string; actorId: string; motivo: string; segundaFirmaId: string }) => liberarSoporteDrive(a);\n', 'liberarSoporteDrive desde app/ o lib/'],
  [LG, NUEVO_APP, null, 'import { liberarSoporteDrive } from "@/lib/drive-liberar";\nexport async function x(f: { a: string; b: string }) { return liberarSoporteDrive({ entrega: "1", actorId: f.a, motivo: "DoorDash dijo que no", segundaFirmaId: f.b }); }\n', 'liberarSoporteDrive desde app/'],
  // Las llaves de DoorDash y su modo.
  [LL, LV, '    if (!esModoDoordash(modoDoordash)) return mal(', '    if (false) return mal(', 'revisarTexto: las llaves de DoorDash exigen su modo'],
  [LL, LV, '    if (prod && modoDoordash !== "produccion") return mal(', '    if (false) return mal(', 'revisarTexto: las llaves de DoorDash exigen su modo'],
  [LL, RT, 'const rev = revisarTexto(tipo, crudo, ENTORNO, modo);', 'const rev = revisarTexto(tipo, crudo, ENTORNO, "sandbox");', 'la ruta del llavero pasa el modo'],
  [LL, LP, '    return m === "produccion" ? "real" : m === "sandbox" ? "prueba" : null;', '    return m === "produccion" ? "real" : "prueba";', 'modoLlave: del entorno, DOORDASH_LLAVES_MODO'],
  [LL, SJ, '"DOORDASH_LLAVES_MODO": { "origen": "config" }', '"DOORDASH_LLAVES_MODO": { "origen": "opcional" }', 'DOORDASH_LLAVES_MODO va en la lista cerrada'],
  [LL, DP, 'export const MODO_LLAVE_ENTORNO: "real" | "prueba" = ENTORNO === "produccion" ? "real" : "prueba";', 'export const MODO_LLAVE_ENTORNO: "real" | "prueba" = "prueba";', 'MODO_LLAVE_ENTORNO'],
  [LL, DP, '  if (!dev || !kid || !sec || !llavesDelEntorno()) return null;', '  if (!dev || !kid || !sec) return null;', 'jwt: con llaves de otro entorno no se firma nada'],
  [LL, DP, '  return TRIO.every((n) => llaveYa(n)) && llavesDelEntorno() ? "drive" : "apagado";', '  return TRIO.every((n) => llaveYa(n)) ? "drive" : "apagado";', 'modoDrive: sin las llaves de este entorno, apagado'],
  [LL, DP, '  if (!(await dentroDelTope("drive_probar", "doordash", PRUEBAS_POR_MINUTO, 60))) return { ok: false, resultado: "demasiadas" };\n', '', 'probarDoordash: otro_entorno, su tope propio'],
  [LL, DP, '    if (r.status === 429) { await resultadoCorte("doordash", false, 1); return { ok: false, resultado: "demasiadas" }; }', '    if (r.status === 429) return { ok: false, resultado: "demasiadas" };', 'probarDoordash: otro_entorno, su tope propio'],
];
const correr = (g) => {
  try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); return []; }
  catch (e) { return String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${g}]`)); }
};
for (const [g, f, a, b, msg] of casos) {
  const ruta = path.join(R, f);
  if (a === null) { // un archivo nuevo de la app: se crea, se corre el guardián y se quita
    if (fs.existsSync(ruta)) { total++; console.log(`  ✗ ${g}: ${f} ya existe`); continue; }
    fs.writeFileSync(ruta, b);
    let lineas; try { lineas = correr(g); } finally { fs.rmSync(ruta, { force: true }); }
    const l = lineas.find((x) => x.includes(msg) && x.includes(f));
    caso(!!l, `${g} al revés (un archivo nuevo: ${path.basename(f)}: «${msg}»)`, l ? l.trim().slice(0, 200) : lineas.length ? 'otro mensaje: ' + lineas[0].trim().slice(0, 160) : 'el guardián no falló');
    continue;
  }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ ${g}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let lineas; try { lineas = correr(g); } finally { fs.writeFileSync(ruta, orig); }
  const l = lineas.find((x) => x.includes(msg));
  caso(!!l, `${g} al revés (${path.basename(path.dirname(f))}/${path.basename(f)}: «${msg}»)`, l ? l.trim().slice(0, 200) : lineas.length ? 'otro mensaje: ' + lineas[0].trim().slice(0, 160) : 'el guardián no falló');
}
let limpio = true;
if (!require('../lib/alreves-fin.cjs')(R, { mostrar: true })) limpio = false;
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
