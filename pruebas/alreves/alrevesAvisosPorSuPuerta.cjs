// Prueba al revés de avisosPorSuPuerta (23 dic · Seguridad · S-78): se mete cada defecto, el guardián debe fallar en ese archivo; se restaura.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, L = 'apps/web/lib/', G = 'avisosPorSuPuerta';
const C = L + 'push/cola.ts', S = L + 'sms/index.ts', CO = L + 'sms/codigo.ts', CU = L + 'cuenta.ts', A = L + 'avisos.ts', AC = L + 'avisos-comunidad.ts', K = L + 'compa/canales.ts', H = L + 'comunidad-hilo.ts', V = L + 'vecinos.ts', M = L + 'mandao-avisos.ts',
  PF = L + 'perfil.ts', MC = L + 'mandao-cliente.ts', MP = 'apps/web/app/(app)/mandao/Mandao.tsx', MB = 'packages/db/migrations/0826_avisos_bajas_por_hora.sql';
const casos = [
  // La etiqueta.
  [C, 'col = N.map((x) => etiquetaDe({ uid: x.uid, kind: x.ref_kind, ref: x.ref_id, clara: x.clara }));', 'col = N.map((x) => `${x.ref_kind}:${x.ref_id}`);', 'la etiqueta a mano'],
  [C, 'return x.clara && CLARA.test(c) ? c :', 'return CLARA.test(c) ? c :', 'en claro sin preguntar'],
  [C, '`t${huella(`etiqueta-push:${x.uid}:${c}`).slice(0, 40)}`', '`t${Buffer.from(c).toString("hex").slice(0, 40)}`', 'una etiqueta que se puede leer'],
  [C, 'not t.push_private and exists', 'exists', 'lo privado, en claro'],
  [C, 'and not negocio_delicado(o.business_id)', '', 'lo delicado, en claro'],
  [C, '  if (f.collapse_key && !OPACA.test(f.collapse_key) && !CLARA.test(f.collapse_key)) f.collapse_key = null;\n', '', 'lo que ya estaba en la cola'],
  [C, 'u: url, tag:', 'u: url, k: f.tpl, tag:', 'otro campo al navegador'],
  [L + 'push/apns.ts', 'return JSON.stringify({ aps, u: x.url });', 'return JSON.stringify({ aps, u: x.url, c: x.hilo });', 'otro campo a Apple'],
  [L + 'push/fcm.ts', 'data: { u: x.url, n: x.n }', 'data: { u: x.url, n: x.n, c: x.colapso ?? "" }', 'otro campo a Google'],
  // STOP.
  [S, '    if (baja === null) return { id, estado: "pendiente" };\n', '', 'sin poder leer la baja, sale'],
  [S, 'if (baja === null && x.origen.kind === "codigo") return null;', 'if (baja === null) return null;', 'sin poder leer la baja, se pierde'],
  [S, '    if (baja) return { id, estado: await cortarBaja(id) };\n', '', 'el SMS a un teléfono de baja sale'],
  [S, '  if (baja) return cortarBaja(id);\n', '', 'el reintento a un teléfono de baja sale'],
  [S, 'if (o.kind === "codigo" && o.id === CODIGO_PROPIO) return false;', 'if (o.kind === "codigo") return false;', 'cualquier código se salta la baja'],
  [S, '    return true;\n  } catch { return null; }', '    if (o.kind === "aviso" && o.id === "urgente") return false;\n    return true;\n  } catch { return null; }', 'una tercera excepción'],
  [S, "c.at > now() - interval '5 minutes'", "c.at > now() - interval '5 days'", 'la confirmación, mucho después'],
  [S, ' and x.id is distinct from $4::bigint) as v`', ' and x.id = $4::bigint and false) as v`', 'dos confirmaciones del mismo STOP'],
  [S, 'esConfirmacion(x.origen) ? 1 : Math.max', 'Math.max', 'la confirmación se repite'],
  [S, " and s.error_code is distinct from 'baja')", ')', 'STOP cuenta como fallido'],
  [MB, "(a.business_id is null or a.business_id is not distinct from s.business_id)\n                      and not a.sin_hora and coalesce(a.hora, a.at) > coalesce(s.hora, s.at)", "(a.business_id is null or a.business_id is not distinct from s.business_id)\n                      and a.id > s.id", 'vale el orden, no la hora'],
  [MB, "s.channel = 'sms' and s.action = 'stop'", "s.business_id is null and s.channel = 'sms' and s.action = 'stop'", 'solo el STOP a un número'],
  [MB, "s.channel = 'sms' and s.action = 'stop'", "s.channel = 'sms' and s.action = 'stop' and s.business_id is null", 'solo el STOP al de To\'Latino'],
  [MB, "                      and (a.business_id is null or a.business_id is not distinct from s.business_id)\n", '', 'el START a otro negocio la quita'],
  ['packages/db/migrations/1368_una_sola_version.sql', ", 'codigo_baja', 'codigo_baja_total', 'dmca", ", 'dmca", 'el barrido olvida los códigos del día'],
  ['packages/db/migrations/1368_una_sola_version.sql', ", 'dmca_ip_dia', 'dmca_dia')", ')', 'el barrido olvida los avisos de derechos de autor del día'],
  [MB, "then return 'repetida'; end if;", "then null; end if;", 'la misma entrada, dos veces'],
  [MB, 'least(p_hora, clock_timestamp()), p_hora is null', 'clock_timestamp(), false', 'la hora de anotarlo, no la del mensaje'],
  [K, 'cambio === "cambia" && (canal', 'cambio !== "repetida" && (canal', 'un segundo STOP se confirma otra vez'],
  [K, '(canal !== "sms" || (await valor("canal_stop_propia")) === 1)', 'true', 'la confirmación doble (la nuestra y la de Telnyx)'],
  [K, '    return { result: k === "stop" ? "baja" : "alta" };\n  }\n  if (await enBaja())', '    if (k === "stop") await enviar({ ...base, kind: "baja", texto: LINEAS_CANAL.baja[lang0] });\n    return { result: k === "stop" ? "baja" : "alta" };\n  }\n  if (await enBaja())', 'la confirmación sale dos veces'],
  [K, 'fin = e === "baja" ? "baja" :', 'fin = e === "baja" ? "fallo" :', 'STOP queda como fallo'],
  [CO, 'para === "cuenta" ? CODIGO_PROPIO : para', 'CODIGO_PROPIO', 'todo código lleva la excepción'],
  [CU, 'proposito === "claim_call" ? "reclamo" :', 'proposito === "claim_call" ? "cuenta" :', 'el reclamo lleva la excepción'],
  [CU, 'proposito === "phone_change" ? "nuevo" : "cuenta"', '"cuenta"', 'un número nuevo lleva la excepción'],
  [CU, 'if (cabe !== "cabe") throw', 'if (cabe === null) throw', 'sin tope al día'],
  [L + 'sms/baja.ts', '(await sumarTope("codigo_baja", `${tel}:${ip ?? "sin-ip"}`, { ventanaS: DIA }))', '(await cuentaTope("codigo_baja", `${tel}:${ip ?? "sin-ip"}`, DIA))', 'el tope se lee sin sumar'],
  [L + 'sms/baja.ts', '`${tel}:${ip ?? "sin-ip"}`', 'tel', 'el tope de uno lo gasta otro'],
  [L + 'sms/baja.ts', 'return (await sumarTope("codigo_baja_total", tel, { ventanaS: DIA })) <= total ? "cabe" : "tope";', 'return "cabe";', 'sin tope entre todos'],
  [CU, 'throw cabe === "tope" ? new ErrorCuenta("demasiados"', 'throw cabe === "tope" ? new ErrorCuenta("de_baja"', 'el tope al día contesta otra cosa'],
  [CU, 'new ErrorCuenta("demasiados", undefined, TOPE_ENTRAR) : new', 'new ErrorCuenta("demasiados") : new', 'el tope al día contesta otra cosa'],
  [M, 'mirarBaja("baja_mandao"', 'mirarBaja("baja_tel"', 'una sola cuenta para los dos'],
  [K, '  if (!e.provider_at && v !== "repetida") await alertaSinHora(e, canal, accion);\n', '', 'sin hora y sin alerta'],
  [K, '?.slice(-4) ?? "----"', ' ?? "----"', 'la alerta con el número entero'],
  [PF, 'if (b !== "no") return', 'if (b === "tope") return', 'cambiar a un número de baja'],
  [PF, 'if (sms === "baja") await A.avisar', 'if (false) await A.avisar', 'la alerta del número viejo se pierde'],
  [MC, 'cot: { ...c.cot, sinSms: s.aviso }', 'cot: { ...c.cot }', 'Mandao no lo dice al cotizar'],
  [MC, 'if (b.aviso && p.sinSmsVisto !== b.aviso.es) {', 'if (false) {', 'Mandao no lo mira al pagar'],
  [MP, '            {sinSms}\n            {errPedido', '            {errPedido', 'el resumen no lo enseña'],
  // `mandar` con una variable y el código de la cuenta, desde otro archivo.
  [M, 'export async function mandarNadieSms(', 'export async function zz(p: "telnyx", t: string) { const { mandar } = await import("./compa/canales-proveedor"); return mandar(p, "", t, "x"); }\nexport async function mandarNadieSms(', 'mandar con una variable'],
  [L + 'canales/plantillas-wa.ts', 'import { crearPlantillaMeta, wabaListo }', 'import { crearPlantillaMeta, mandar as m2, wabaListo }', 'mandar con otro nombre'],
  [M, 'export async function mandarNadieSms(', 'export async function zz(t: string) { const { smsCodigo } = await import("./sms/codigo"); return smsCodigo(t, "123456", 5, "es", "cuenta"); }\nexport async function mandarNadieSms(', 'el código de la cuenta desde otro archivo'],
  [M, 'export async function mandarNadieSms(', 'export const zz = "confirma_stop:1";\nexport async function mandarNadieSms(', 'otro archivo usa la confirmación'],
  [K, "(e.kind === \"stop\" || e.kind === \"start\")) {", "e.kind === \"start\") {", 'un STOP que no se anota'],
  [M, 'origen: { kind: "telefono", id: `mandao:${opId}` }', 'origen: { kind: "codigo", id: "codigo_propio" }', 'otro archivo usa la excepción'],
  // Nadie fuera de las puertas.
  [M, 'export async function mandarNadieSms(', 'export const zz = (t: string) => fetch("https://api.telnyx.com/v2/messages", { method: "POST", body: t });\nexport async function mandarNadieSms(', 'un SMS directo al proveedor'],
  [L + 'tabla.ts', 'export async function ', 'export const zz = () => db().query(`insert into notifications (user_id) values ($1)`, []);\nexport async function ', 'una notificación a mano'],
  [L + 'tabla.ts', 'export async function ', 'export const zz = (x: never) => enviarFcm(x, x, x, x);\nexport async function ', 'un push directo'],
  // La Comunidad.
  [C, "  when ${tp}.grp = 'community' and coalesce(${u}.notif_prefs->>'compush', '') = 'false' then 'apagado'\n", '', 'en lote, sin mirar «al teléfono»'],
  [A, '(r.grp === "community" && r.prefs?.compush === false)', 'false', 'uno a uno, sin mirar «al teléfono»'],
  [H, 'await avisarCom(r.autor, "com_best", userId, {', 'await avisar(r.autor, "com_best", {', '«Me sirvió» directo'],
  [V, 'await avisarCom(target, "com_follow", userId, {', 'await avisar(target, "com_follow", {', 'el seguidor directo'],
  [AC, 'if (ub) return;', '', 'avisa con un bloqueo'],
  // Sin el nombre del negocio.
  [L + 'negocio-se-fue.ts', 'negocio_delicado(b.id) as neutro', "b.category_id = 'NEG-SALUD' as neutro", 'lo neutro, por una categoría a mano'],
  [L + 'ayuda-cita.ts', 'negocio_delicado(b.id) as delicado', 'false as delicado', 'la ayuda no pregunta'],
  [L + 'ayuda-cita.ts', 'else if (h.delicado !== false) await', 'else if (false) await', 'la ayuda nombra al negocio delicado'],
];
let bien = 0;
// El fallo tiene que ser en el archivo tocado: un rojo de otro archivo no cuenta como cazado.
const correr = (f) => { try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return ''; } catch (e) { return String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${G}] ${f}`)) ?? ''; } };
for (const [f, a, b, que] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { console.log(`  ✗ no encontré el texto en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(f); } finally { fs.writeFileSync(ruta, orig); }
  console.log(`  ${r ? '✓' : '✗'} ${G} al revés (${path.basename(f)}: ${que})${r ? ' → ' + r.trim().slice(0, 120) : ''}`); if (r) bien++;
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
