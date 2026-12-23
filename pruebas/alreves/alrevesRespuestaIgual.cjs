// Prueba al revés del guardián respuestaIgualConOSinCuenta (Seguridad · S-45, 23 dic). Se inyecta el defecto, el guardián debe fallar con SU mensaje; se restaura.
const ENT = require('../lib/entorno.cjs'); // rutas del repo, salida y secretos de la corrida (nunca en el repo)
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'respuestaIgualConOSinCuenta';
const L = 'apps/web/lib/', A = 'apps/web/app/', P = L + 'perfil.ts', EQ = A + 'panel/acciones-equipo.ts', RA = L + 'admin-busqueda-rastro.ts';
// [archivo, texto, defecto, lo que dice el guardián]
const casos = [
  [P, '  try { const r = await pedirCodigo(tel, "phone_change");', '  await db().query(`select 1 from users where phone = $1`, [tel]);\n  try { const r = await pedirCodigo(tel, "phone_change");', 'codigoTelNuevo solo pide el código'],
  [P, '    if (v !== "ok") return v;\n    const x = await c.query(`update users set phone', '    const x = await c.query(`update users set phone', 'solo después del código correcto'],
  [P, 'if (email && !(await dentroDelTope("correo_cambiar", u.id, CORREO_TOPE, CORREO_VENTANA_S)))', 'if (!email)', 'antes de mirar ese correo'],
  [P, 'CORREO_VENTANA_S = 600', 'CORREO_VENTANA_S = 3600', 'ventana de 60 a 600 s'],
  [P, 'if ((e as { code?: string }).code === "23505") return correoUsado(); throw e;', 'throw e;', 'el mismo mensaje'],
  [EQ, '  return smsLlegaAhora(tel, a.negocio.city_id);', '  return !!(await avisarTelefono(tel, "equipo_invitado", {}));', 'enviarInvitacion devuelve smsLlegaAhora'],
  [EQ, 'return { ok: true, sms: await enviarInvitacion(a, tel, code, role) };', 'return { ok: true, sms: true };', 'equipoInvitar: el dato sms'],
  [L + 'avisos.ts', 'select timezone from cities where id = $1), \'America/New_York\')) not between 7 and 21 as noche`', 'select timezone from users where id = $1), \'America/New_York\')) not between 7 and 21 as noche`', 'smsLlegaAhora solo mira'],
  [RA, 'await auditar(db(), {', 'await auditar(c, {', 'por su propia conexión'],
  [RA, '`…${tel.slice(-4)}`', 'tel', 'nunca enteros'],
  [RA, 'if (o.alEscribir) {', 'if (false) {', 'no una por tecla'],
  [RA, 'no quedó en la auditoría (', 'de ${entrada} no quedó en la auditoría (', 'no lleva el dato buscado'],
  ...[['admin/acciones.ts', A], ['ciudades/apertura.ts', L], ['crecimiento/promotores.ts', L], ['beta.ts', L]].map(([f, d]) => [d + f, '.finally(async () => { if (sinCuenta)', '.then(async () => { if (sinCuenta)', 'al terminar la transacción']),
  ...['negocios', 'usuarios'].map((x) => [`${A}admin/acciones-${x}.ts`, 'falta.s = s; ', '', 'se marca para el rastro']),
  ...['admin-buscar', 'admin-usuarios', 'admin-negocios', 'admin-tx', 'repartidor-admin', 'boletos-admin'].map((x) => [`${L}${x}.ts`, ', { alEscribir: true })', ')', 'una vez por ventana']),
  [L + 'soporte-equipo.ts', 'u.first_name ilike $8', 'u.phone ilike $8', 'busca una cuenta por su teléfono o su correo'],
];
let bien = 0, total = 0;
const correr = (dice) => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return [false, 'el guardián no dijo nada']; }
  catch (e) { const S = String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)), l = S.find((x) => x.includes(dice)); return [!!l, l ?? `esperaba «${dice}» y salió: ${S.join(' | ') || String(e.stderr).slice(0, 200)}`]; }
};
const informe = (que, [falla, out]) => { total++; console.log(`  ${falla ? '✓' : '✗'} ${G} al revés (${que}) → ${out.trim().slice(0, falla ? 170 : 400)}`); if (falla) bien++; };
for (const [f, a, b, dice] of casos) {
  const ruta = path.join(R, f);
  if (!fs.existsSync(ruta)) { total++; console.log(`  ✗ ${G}: no existe ${f}`); continue; }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ ${G}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(dice); } finally { fs.writeFileSync(ruta, orig); }
  informe(`${f.split('/').pop()}: ${a.trim().slice(0, 50)}`, r);
}
let limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== total || !limpio) process.exit(1);
