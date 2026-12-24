// Prueba al revés de avisosPorSuPuerta (23 dic · Seguridad · S-78): se mete cada defecto, el guardián debe fallar en ese archivo; se restaura.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, L = 'apps/web/lib/', G = 'avisosPorSuPuerta';
const C = L + 'push/cola.ts', S = L + 'sms/index.ts', CO = L + 'sms/codigo.ts', CU = L + 'cuenta.ts', A = L + 'avisos.ts', AC = L + 'avisos-comunidad.ts', K = L + 'compa/canales.ts', H = L + 'comunidad-hilo.ts', V = L + 'vecinos.ts', M = L + 'mandao-avisos.ts';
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
  [S, '    if (baja === null) return null;\n', '', 'sin poder leer la baja, sale'],
  [S, '    if (baja) return { id, estado: await cortarBaja(id) };\n', '', 'el SMS a un teléfono de baja sale'],
  [S, '  if (baja) return cortarBaja(id);\n', '', 'el reintento a un teléfono de baja sale'],
  [S, 'if (o.kind === "codigo" && o.id === CODIGO_PROPIO) return false;', 'if (o.kind === "codigo") return false;', 'cualquier código se salta la baja'],
  [S, "s.phone_hash = ${hash} and s.channel = 'sms'", "s.phone_hash = ${hash} and s.business_id is null and s.channel = 'sms'", 'solo el STOP a un número'],
  [S, "and a.id > s.id\n", "\n", 'un START viejo la quita'],
  [CO, 'para === "cuenta" ? CODIGO_PROPIO : "reclamo"', 'CODIGO_PROPIO', 'todo código lleva la excepción'],
  [CU, 'await langPantalla(), "reclamo")', 'await langPantalla(), "cuenta")', 'el reclamo lleva la excepción'],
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
