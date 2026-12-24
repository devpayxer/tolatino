// Prueba al revés del bloque 9w-9b (5 dic): el guardián repartoAdminPantallas caza SU defecto sembrado ([guardián] en la salida) y un control que no debe
// caer; se restaura siempre y los guardianes quedan limpios.
// Uso: node pruebas/alreves/alrevesRepartoAdmin.cjs
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
let bien = 0, total = 0;
const ok = (c, m) => { total++; if (c) { bien++; console.log(`  ✓ ${m}`); } else console.log(`  ✗ ${m}`); };

const A = 'apps/web/app/admin/acciones-reparto.ts', L = 'apps/web/lib/admin-reparto-9w.ts', V = 'apps/web/app/admin/Reparto9w.tsx', PG = 'apps/web/app/admin/transacciones/envios/page.tsx', RD = 'apps/web/lib/repartidor-dinero.ts';
const LPH = 'apps/web/lib/reparto-prohibidos.ts', LKA = 'apps/web/lib/reparto-links-admin.ts', RE = 'apps/web/lib/reparto-envios.ts';
const casos = [
  // 5 dic · sinNodeModulesEnGit: el .gitignore con «node_modules/» (con barra) deja entrar el enlace de un worktree.
  ['sinNodeModulesEnGit', 'el .gitignore vuelve a «node_modules/» con barra', '.gitignore', 'node_modules\n', 'node_modules/\n', true],
  // 5 dic (9w-11) · servirConRutaDeMentira: el servidor de pruebas sin OSRM_URL (o la ruta de mentira sin su puerto) deja la punta a punta que cotiza roja en el CI.
  ['servirConRutaDeMentira', 'servir.sh deja de pasar OSRM_URL', 'pruebas/servir/servir.sh', 'VARS+=(OSRM_URL="${OSRM_URL:-http://127.0.0.1:$P_OSRM}")', 'VARS+=(OSRM_URLX="${OSRM_URL:-http://127.0.0.1:$P_OSRM}")', true],
  ['servirConRutaDeMentira', 'puertos.cjs pierde el puerto osrm', 'pruebas/lib/puertos.cjs', '  osrm: 5611,', '  osrmx: 5611,', true],
  // 5 dic (BF) · corredorComoElCi: el corredor local sin pruebas/herramientas en NODE_PATH (tub9b rojo aquí, verde en el CI).
  ['corredorComoElCi', 'correr.mjs deja de sumar pruebas/herramientas a NODE_PATH', 'pruebas/correr.mjs', 'NODE_PATH = [NODE_PATH, HERRAMIENTAS]', 'NODE_PATH = [NODE_PATH]', true],
  ['corredorComoElCi', 'el corredor no toma el NODE_PATH que da a las suites (huella del árbol distinta)', 'pruebas/correr.mjs', '\nprocess.env.NODE_PATH = NODE_PATH;\n', '\n', true],
  ['repartoAdminPantallas', 'una acción deja de pedir su permiso', A, 'if (!s || !s.puede("tx", "aprobar")) return no(E2("Tu rol no reasigna tramos.", "Your role does not reassign legs."));', 'if (!s) return no(E2("Tu rol no reasigna tramos.", "Your role does not reassign legs."));', true],
  ['repartoAdminPantallas', 'quitar deja de preguntar el estado del tramo', A, '!PASOS_QUITABLES.has(e.estado)', 'false', true],
  ['repartoAdminPantallas', 'una acción nueva sin su llamada en la prueba', A, '/* Papeles: el enlace de 5 minutos', 'export async function accionSinPrueba(): Promise<ResAdm> { const s = await staff(); if (!s || !s.puede("tx", "ver")) return no("x"); return no("y"); }\n/* Papeles: el enlace de 5 minutos', true],
  ['repartoAdminPantallas', 'una lectura nueva sin su llamada en la prueba', L, '/* ════════════════════ Dinero de los repartidores ════════════════════ */', 'export async function lecturaSinPrueba(): Promise<number> { return 1; }\n/* ════════════════════ Dinero de los repartidores ════════════════════ */', true],
  ['repartoAdminPantallas', 'la lectura del tramo trae un teléfono', L, 'd.display_name as repartidor, d.id::text as "repartidorId"', 'd.display_name as repartidor, d.phone as telefono, d.id::text as "repartidorId"', true],
  ['repartoAdminPantallas', 'una lectura usa operations.created_at', L, 'export const POR_PAGINA_ENVIOS = 25;', 'export const POR_PAGINA_ENVIOS = 25;\nconst _x = "select o.created_at from operations o";', true],
  ['repartoAdminPantallas', 'una lectura une por leg_charges.operation_id', L, 'export const POR_PAGINA_ENVIOS = 25;', 'export const POR_PAGINA_ENVIOS = 25;\nconst _y = "select 1 from leg_charges c join operations o on o.id = c.operation_id";', true],
  ['repartoAdminPantallas', 'la pantalla llama una acción de dinero fuera de la confirmación', V, 'const money = (c: number) => usd(c);', 'const money = (c: number) => usd(c);\nconst _fuera = () => repDevolver("1", "1", "x", "k", 0);', true],
  ['repartoAdminPantallas', 'devolver manda un motivo fijo y no el que escribió la persona', V, 'hacer: (m, _x, v) => suya.mandar((llave) => conRedAdm(() => repDevolver(c.id, v, m, llave, resto)', 'hacer: (m, _x, v) => suya.mandar((llave) => conRedAdm(() => repDevolver(c.id, v, "sin motivo", llave, resto)', true],
  ['repartoAdminPantallas', 'soltar se presenta como castigo', V, 'es una línea del tramo con su motivo: no es una sanción.', 'es una línea del tramo con su motivo: es un castigo.', true],
  ['repartoAdminPantallas', 'la página del envío sin su permiso', PG, 'requerir("tx", "ver")', 'requerir("tx", "aprobar")', true],
  // 5 dic (revisión de 9w-9b, Opus) · Lo que la revisión cazó: permiso de ver para lo que mueve o decide, nota opcional, «Quitar» sin repartidor, el dinero de
  // otra ciudad o de un tramo ajeno, los Costos a un rol de una ciudad, N+1 y lo crudo en pantalla.
  ['repartoAdminPantallas', 'quitar pide solo «ver»', A, 'if (!s || !s.puede("tx", "aprobar")) return no(E2("Tu rol no reasigna tramos.", "Your role does not reassign legs."));', 'if (!s || !s.puede("tx", "ver")) return no(E2("Tu rol no reasigna tramos.", "Your role does not reassign legs."));', true],
  ['repartoAdminPantallas', 'ver el archivo de un papel con solo «ver»', A, 'if (!s || !s.puede("dlv", "aprobar")) return { ok: false, mensaje', 'if (!s || !s.puede("dlv", "ver")) return { ok: false, mensaje', true],
  ['repartoAdminPantallas', 'revisar un papel sin la nota obligatoria', A, '  if (!notaValida(motivo)) return no(E2("Escribe tu nota (de 3 a 300 letras): queda en la auditoría.", "Write your note (3 to 300 characters): it stays in the audit log."));\n  // 5 dic (9w-12d)', '  // 5 dic (9w-12d)', true],
  ['repartoAdminPantallas', '«Quitar» también buscando u ofrecido', L, 'new Set(["accepted", "at_pickup"])', 'new Set(["searching", "offered", "accepted", "at_pickup"])', true],
  ['repartoAdminPantallas', '«Quitar» sin pedir un repartidor puesto', L, 'PASOS_QUITABLES.has(l.estado) && !!l.repartidorId', 'PASOS_QUITABLES.has(l.estado)', true],
  ['repartoAdminPantallas', 'los Costos de toda la plataforma a un rol de una ciudad', L, 'if (!s.puede("tx", "ver") || (s.ciudadesRol ?? s.cities ?? []).length) return null;', 'if (!s.puede("tx", "ver")) return null;', true],
  ['repartoAdminPantallas', 'una consulta por fila (N+1)', L, 'export async function nombresCiudades(): Promise<Record<string, string>> {', 'export async function nombresCiudades(): Promise<Record<string, string>> {\n  for (const id of ["hzl"]) { await db().query(`select 1 from cities where id = $1`, [id]); }', true],
  ['repartoAdminPantallas', 'el saldo de un repartidor de otra ciudad', RD, 'if (!(await esDeSuCiudad(s, x.repartidor))) return no(', 'if (false) return no(', true],
  ['repartoAdminPantallas', 'un reclamo de un tramo que esa persona no cobró', RD, 'g.driver_user = $2::uuid', 'g.driver_user is not null', true],
  ['repartoAdminPantallas', 'un reclamo sin tope de lo ganado', RD, '-x.centavos > t.ganado - t.reclamado', 'false', true],
  ['repartoAdminPantallas', 'la lectura trae la huella del teléfono', L, 'd.display_name as repartidor, d.id::text as "repartidorId"', 'd.display_name as repartidor, u.phone_hash as h, d.id::text as "repartidorId"', true],
  ['repartoAdminPantallas', 'la lectura trae el punto del repartidor', L, 'd.display_name as repartidor, d.id::text as "repartidorId"', 'd.display_name as repartidor, d.last_geom as g, d.id::text as "repartidorId"', true],
  ['repartoAdminPantallas', 'el código del banco crudo en pantalla', V, 'falloPago(E2, p.codigo)', 'p.codigo ? p.codigo.replace(/_/g, " ") : null', true],
  ['repartoAdminPantallas', 'la ciudad por su id en pantalla', V, 's: [ciudadDe(ciu, f.ciudad), cuandoLugar(f.creado, en, f.tz)', 's: [f.ciudad, cuandoLugar(f.creado, en, f.tz)', true],
  ['repartoAdminPantallas', '«1 cuentas»', V, '${n1(c.connect.cuentas, "cuenta", "cuentas")}', '${c.connect.cuentas} cuentas', true],
  ['repartoAdminPantallas', 'control: un comentario nombra el código con «_» cambiado', V, 'const n1 = (n: number', '// antes: p.codigo.replace(/_/g, " ") y f.ciudad a secas\nconst n1 = (n: number', false],
  ['repartoAdminPantallas', 'control: un comentario nombra phone y operations.created_at', L, 'export const POR_PAGINA_ENVIOS = 25;', 'export const POR_PAGINA_ENVIOS = 25;\n// nunca phone ni o.created_at ni c.operation_id', false],
  ['repartoAdminPantallas', 'control: una acción de la pantalla con su motivo', V, 'hacer: (m, _x, v) => suya.mandar((llave) => conRedAdm(() => repDevolver(c.id, v, m, llave, resto)', 'hacer: (m, _x, v) => suya.mandar((llave) => conRedAdm(() => repDevolver(c.id, v, m.trim(), llave, resto)', false],
  // 5 dic (9w-12h3) · prohibidosYLinksDelEquipo: la lista de prohibidos y el revocar del equipo, con motivo, auditoría, candado y sin tope fijo en el código.
  ['prohibidosYLinksDelEquipo', 'la lista nueva sin pedir motivo', LPH, 'if (m.length < 3 || m.length > 200) return no("Escribe por qué cambia la lista', 'if (m.length < 0) return no("Escribe por qué cambia la lista', true],
  ['prohibidosYLinksDelEquipo', 'la lista nueva sin «Planes › aprobar»', LPH, 'if (!s.puede("plan", "aprobar")) return no("No tienes permiso para cambiar esta lista."', 'if (!s.puede("plan", "ver")) return no("No tienes permiso para cambiar esta lista."', true],
  ['prohibidosYLinksDelEquipo', 'la lista nueva sin candado', LPH, "await c.query(`select pg_advisory_xact_lock(hashtext('prohibidos'))`);", '', true],
  ['prohibidosYLinksDelEquipo', 'la lista nueva sin auditar el motivo', LPH, 'after: { lista: id, cosas: limpios.map((i) => i.k), maxCents }, reason: m });', 'after: { lista: id, cosas: limpios.map((i) => i.k), maxCents } });', true],
  ['prohibidosYLinksDelEquipo', 'el valor declarado sin techo', LPH, 'maxCents > VALOR_TECHO_CENTS', 'maxCents > 999999', true],
  ['prohibidosYLinksDelEquipo', 'otro archivo inserta una versión de la lista', LPH.replace('lib/reparto-prohibidos.ts', 'lib/reparto-tarifas.ts'), '\nexport ', '\nconst _x = `insert into shipment_prohibited_lists (items) values (1)`;\nexport ', true],
  ['prohibidosYLinksDelEquipo', 'crearEnvio vuelve al tope fijo', RE, 'if (valor > enc.max) {', 'if (valor > 10000) {', true],
  ['prohibidosYLinksDelEquipo', 'revocar sin motivo', LKA, 'if (m.length < 3 || m.length > 200) return no("Escribe por qué se revoca el link', 'if (m.length < 0) return no("Escribe por qué se revoca el link', true],
  ['prohibidosYLinksDelEquipo', 'revocar sin «Transacciones › aprobar»', LKA, 'if (!s.puede("tx", "aprobar")) return no("Tu rol no revoca links."', 'if (!s.puede("tx", "ver")) return no("Tu rol no revoca links."', true],
  ['prohibidosYLinksDelEquipo', 'revocar sin acotar a las ciudades del rol', LKA, 'or k.city_id = any($2::text[])) for update of k', 'or k.city_id is not null) for update of k', true],
  ['prohibidosYLinksDelEquipo', 'revocar sin auditar el motivo', LKA, 'after: { revocado: true }, reason: m });', 'after: { revocado: true } });', true],
  ['prohibidosYLinksDelEquipo', 'el equipo vuelve a revocar por revocarLink (sin motivo ni auditoría)', RE, 'revocarLink(quien: { userId: string; negocio?: string | null }', 'revocarLink(quien: { userId: string; negocio?: string | null; staff?: Staff | null }', true],
  // 5 dic (revisión de 9w-12h3) · ordenSinTexto también en una subconsulta: «la vigente» de la lista de prohibidos por el texto (999 antes que 1000).
  ['ordenSinTexto', 'la lista vigente por el texto de su id (subconsulta)', RE, '(select l.id::text from shipment_prohibited_lists l order by l.id desc limit 1) as lista', '(select id::text from shipment_prohibited_lists order by id desc limit 1) as lista', true],
  ['ordenSinTexto', 'control: la subconsulta con otro nombre de salida ordena el número', RE, '(select l.id::text from shipment_prohibited_lists l order by l.id desc limit 1) as lista', '(select id::text as vigente from shipment_prohibited_lists order by id desc limit 1) as lista', false],
  ['prohibidosYLinksDelEquipo', 'control: un comentario nombra el tope fijo', RE, 'export const VALOR_TECHO_CENTS', '// antes: VALOR_MAX_CENTS fijo\nexport const VALOR_TECHO_CENTS', false],
];
const correr = (G) => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${G}]`)) ?? ''; return [!!l, l]; }
};
console.log('\nCada guardián caza su defecto');
for (const [G, forma, f, a, b, debeCaer] of casos) {
  const ruta = path.join(R, f);
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ ${forma}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(G); } finally { fs.writeFileSync(ruta, orig); }
  ok(r[0] === debeCaer, `${G} ${debeCaer ? 'al revés' : 'no cae'} (${forma}, ${f.split('/').pop()})${r[1] ? ' → ' + r[1].trim().slice(0, 150) : ''}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} casos como se esperaba · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== total || !limpio) process.exit(1);
