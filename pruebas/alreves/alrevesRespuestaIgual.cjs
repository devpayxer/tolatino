// Prueba al revés del guardián respuestaIgualConOSinCuenta (Seguridad · S-45, 23 dic). Se inyecta el defecto, el guardián debe fallar con SU mensaje; se restaura.
const ENT = require('../lib/entorno.cjs'); // rutas del repo, salida y secretos de la corrida (nunca en el repo)
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'respuestaIgualConOSinCuenta';
const L = 'apps/web/lib/', A = 'apps/web/app/', P = L + 'perfil.ts', EQ = A + 'panel/acciones-equipo.ts', RA = L + 'admin-busqueda-rastro.ts';
// [archivo, texto, defecto, lo que dice el guardián]
const casos = [
  [P, '  try { const r = await pedirCodigo(tel, "phone_change");', '  await db().query(`select 1 from users where phone = $1`, [tel]);\n  try { const r = await pedirCodigo(tel, "phone_change");', 'codigoTelNuevo solo pide el código'],
  [P, '    if (v !== "ok") return v;\n    await c.query("savepoint cambio");\n    const x = await c.query(`update users set phone', '    const x = await c.query(`update users set phone', 'solo después del código correcto'],
  [P, 'if (email && !(await dentroDelTope("correo_cambiar", u.id, CORREO_TOPE, CORREO_VENTANA_S)))', 'if (!email)', 'antes de mirar ese correo'],
  [P, 'CORREO_VENTANA_S = 600', 'CORREO_VENTANA_S = 3600', 'ventana de 60 a 600 s'],
  [P, 'if ((e as { code?: string }).code === "23505") return correoUsado(); throw e;', 'throw e;', 'el mismo mensaje'],
  // El tope del día, el choque y la clave por persona
  [P, 'dentroDelTope("correo_cambiar", u.id,', 'dentroDelTope("correo_cambiar", email,', 'antes de mirar ese correo'],
  [P, 'if (email && !(await correoCabeHoy(u.id)))', 'if (!email)', 'en el tope del día antes de mirar'],
  [P, 'if (n >= CORREO_DIA) return false;', 'if (false) return false;', 'el tope del día es por persona'],
  [P, 'CORREO_DIA = 10;', 'CORREO_DIA = 1000;', 'el tope del día es por persona'],
  [P, 'return "usado" as const; throw e;', 'throw e;', 'a la vez: la segunda recibe el mismo mensaje'],
  [P, '  if (tel === u.phone) return no("Es el mismo', '  if (tel.endsWith("0")) return no("No.", "No.");\n  if (tel === u.phone) return no("Es el mismo', 'solo revisa la forma del número'],
  // S-78 · Lo único que mira además: si el número pidió STOP, con su tope por persona, y sin saber de cuentas
  [P, 'if (b !== "no") return', 'if (b !== "no" || tel.endsWith("0")) return', 'solo revisa la forma del número'],
  [P, '.mirarBaja("baja_tel", u.id, tel, NUMEROS_DIA)', '.mirarBaja("baja_tel", tel, tel, NUMEROS_DIA)', 'con el tope por persona'],
  [L + 'sms/baja.ts', '[huella(tel)])).rows[0]?.v ?? null; }', '[huella(tel)])).rows[0]?.v ?? (await db().query(`select 1 from users where phone = $1`, [tel])).rowCount! > 0; }', 'no mira cuentas'],
  // Invitar: lo que se contesta y cuándo sale el aviso
  [EQ, '  return smsLlegaAhora(tel, a.negocio.city_id);', '  return !!tel;', 'enviarInvitacion devuelve smsLlegaAhora'],
  [EQ, 'return { ok: true, sms: await enviarInvitacion(a, tel, code, role) };', 'return { ok: true, sms: true };', 'equipoInvitar: el dato sms'],
  [EQ, 'return { ok: true, sms: await enviarInvitacion(a, tel, code, role) };', 'return { ok: true, sms: await enviarInvitacion(a, tel, code, role), cuenta: true } as ResEq;', 'no se devuelve nada más'],
  [EQ, '  const code = randomBytes(6).toString("base64url");\n  try {', '  const code = randomBytes(6).toString("base64url"); await db().query(`select 1 from users where phone = $1`, [tel]);\n  try {', 'no mira las cuentas'],
  [L + 'avisos.ts', 'select timezone from cities where id = $1), \'America/New_York\')) not between 7 and 21 as noche`', 'select timezone from users where id = $1), \'America/New_York\')) not between 7 and 21 as noche`', 'smsLlegaAhora solo mira'],
  [L + 'avisos.ts', '    if (!hayEnvioSms()) return false;\n', '', 'si hay envío de SMS'],
  [L + 'sms/index.ts', 'hayEnvioSms = (): boolean => proveedor() === "sim" ||', 'hayEnvioSms = (): boolean => true ||', 'hayEnvioSms mira el proveedor'],
  ...[[EQ, 'equipo_invitado'], [L + 'boletos-despues.ts', 'bol_transfer_in'], [L + 'boletos-despues.ts', 'bol_cortesia'], [L + 'puerta-equipo.ts', 'puerta_invitado']]
    .map(([f, k]) => [f, `trasResponder("aviso ${k}", () => avisarTelefono(`, `trasResponder("aviso ${k}", async () => undefined); await (avisarTelefono(`, `«${k}» sale después de responder`]),
  [L + 'tras-responder.ts', 'try { after(hacer); }', 'try { await hacer(); }', 'cuando la respuesta ya salió'],
  // El rastro
  [RA, 'auditar(db(), {', 'auditar(c, {', 'por su propia conexión'],
  [RA, '`…${dig.slice(-4)}`', 'dig', 'nunca enteros'],
  [RA, '***@***${fin', '***@${q.slice(i + 1)}${fin', 'nunca enteros'],
  [RA, 'la búsqueda sin resultado no quedó', '${b.tel} no quedó', 'no lleva el dato buscado'],
  [RA, 'if (!o.alEscribir) return await anotar();', 'if (false) return await anotar();', 'cambió qué búsqueda se anota'],
  [RA, '    const dato = hayCorreo', '    if (s.cities.length) return;\n    const dato = hayCorreo', 'cambió qué búsqueda se anota'],
  [RA, '<= 1) await anotar();', '<= 1) return;', 'cambió qué búsqueda se anota'],
  [RA, 'MIN_DIGITOS = 7', 'MIN_DIGITOS = 10', 'desde 7 dígitos'],
  [RA, 'q.includes("@")', '/@.+\\..+/.test(q)', 'todo lo que lleva «@»'],
  [RA, '`${s.id}|${donde}|${x}`', '`${donde}|${x}`', 'por persona, sitio y dato'],
  ...[['admin/acciones.ts', A], ['ciudades/apertura.ts', L], ['crecimiento/promotores.ts', L], ['beta.ts', L]].map(([f, d]) => [d + f, '.finally(async () => { if (sinCuenta)', '.finally(async () => { if (false)', 'al terminar la transacción']),
  [A + 'admin/acciones-usuarios.ts', 'falta.tel = tel;', 'falta.tel = String(telefono);', 'con el dato que se buscó'],
  [L + 'beta.ts', 'rastroSinResultado(s, { tel }, "sistema.beta")', 'rastroSinResultado(s, { tel: x.telefono }, "sistema.beta")', 'con el dato que se buscó'],
  ...['negocios', 'usuarios'].map((x) => [`${A}admin/acciones-${x}.ts`, 'falta.s = s; ', '', 'se marca para el rastro']),
  ...['admin-buscar', 'admin-usuarios', 'admin-negocios', 'admin-tx', 'repartidor-admin', 'boletos-admin'].map((x) => [`${L}${x}.ts`, ', { alEscribir: true })', ')', 'con lo mismo que buscó la consulta']),
  [L + 'repartidor-admin.ts', 'if (f.q && !r.rows.length) await', 'if (f.q && !f.antes && !r.rows.length) await', 'con lo mismo que buscó la consulta'],
  // Por consulta: un archivo que ya deja rastro no tapa otra búsqueda suya
  [L + 'soporte-equipo.ts', 'u.first_name ilike $8', 'u.phone ilike $8', 'busca una cuenta por su teléfono o su correo'],
  [L + 'admin-buscar.ts', 'export async function buscarTodo(', 'export async function otra(t: string) {\n  return db().query(`select id from users where phone = $1`, [t]);\n}\nexport async function buscarTodo(', 'otra: busca una cuenta'],
  [L + 'beta.ts', '    if (!u) { sinCuenta = true;', '    await c.query(`select id from users where email = $1`, [correo]);\n    if (!u) { sinCuenta = true;', 'invitar: busca una cuenta'],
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
