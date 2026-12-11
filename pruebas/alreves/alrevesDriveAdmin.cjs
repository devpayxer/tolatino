// Prueba al revés del encargo 9dd-8 (11 dic; plan docs/diseno/plan/doordash-drive.md §1.5 y §9): lo que el Super Admin cambia de DoorDash lleva SIEMPRE motivo,
// permiso de dinero (o «editar Sistema» para el interruptor), la ciudad dentro de las del rol y no es de su propio negocio. Cada caso siembra un defecto de la
// clase y su guardián lo caza ([guardián] en la salida); los controles no caen; cada archivo se restaura siempre y los guardianes quedan limpios.
// Las familias que pidió el encargo:
//   · CAMBIAR UN LÍMITE SIN MOTIVO: la acción pone un motivo ella misma, o llama a otra cosa que no es nuevosLimitesDrive.
//   · OTRA CIUDAD: pausar, el interruptor y el pedido sin mirar la ciudad del rol; las lecturas sin acotar a lo que ve quien mira.
//   · SU PROPIO NEGOCIO: pausar, cancelar, volver a pedir o recobrar un pedido de un negocio suyo.
//   · SIN PERMISO O SIN AUDITORÍA: pausar sin el permiso de dinero, el interruptor sin «editar Sistema», sin dejar la auditoría, o escribiendo las tablas sin la puerta.
// Lo que pasa de verdad, con la base y los simuladores: pruebas/e2e/adm9dd8.cjs (sección 3: sin motivo y otra ciudad; 4 y 5: el interruptor y la pausa).
// Uso: node pruebas/alreves/alrevesDriveAdmin.cjs
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
let bien = 0, total = 0;
const ok = (c, m) => { total++; if (c) { bien++; console.log(`  ✓ ${m}`); } else console.log(`  ✗ ${m}`); };

const AC = 'apps/web/app/admin/acciones-drive.ts', LB = 'apps/web/lib/drive-admin.ts', P1 = 'apps/web/app/admin/repartidores/doordash/page.tsx', P2 = 'apps/web/app/admin/transacciones/doordash/page.tsx';
const G = 'driveAdminConMotivo', N = 'equipoNoActuaSobreSuNegocio', A = 'accionesConAcceso';
const casos = [
  // [guardián, qué se siembra, archivo, texto a cambiar, por qué, debe caer]
  // Un límite sin motivo.
  [G, 'el límite se guarda con un motivo puesto por la acción (el que escribió no llega)', AC, 'v, String(motivo ?? ""),', 'v, "Cambio de límites",', true],
  [G, 'el interruptor de cocinas de casa con un motivo puesto por la acción', AC, 'permitir === true, String(motivo ?? ""))', 'permitir === true, "Cambio")', true],
  [G, 'pausar con un motivo puesto por la acción', AC, 'pausarDriveNegocio(s, String(negocio ?? ""), String(motivo ?? ""))', 'pausarDriveNegocio(s, String(negocio ?? ""), "Pausa")', true],
  [G, 'reanudar con un motivo puesto por la acción', AC, 'reanudarDriveNegocio(s, String(negocio ?? ""), String(motivo ?? ""))', 'reanudarDriveNegocio(s, String(negocio ?? ""), "Reanuda")', true],
  [G, 'la acción de límites ya no va por nuevosLimitesDrive (escribe ella)', AC, 'const r = await nuevosLimitesDrive(', "const r = await (async (...a: unknown[]) => { void a; return { ok: true as const, id: \"0\" }; })(", true],
  [G, 'el motivo vale con 0 letras (motivoDe)', LB, 'return m.length >= 3 && m.length <= 200 ? m : null;', 'return m.length >= 0 && m.length <= 200 ? m : null;', true],
  [G, 'pausar escribe antes de pedir el motivo', LB, "  const m = motivoDe(motivo);\n  if (!m) return no(\"Escribe por qué se pausa (de 3 a 200 letras).\", \"Write why it is paused (3 to 200 characters).\");\n  const r = (await db().query<ReglaFila>(", "  const m = motivoDe(motivo) ?? \"\";\n  const r = (await db().query<ReglaFila>(", true],
  [G, 'cancelar sin pedir el motivo', AC, '  if (m.length < 3) return { ok: false, mensaje: E2("Escribe el motivo.", "Write the reason.") };\n  const ajeno = await pedidoDeSuNegocio(s, op);\n  if (ajeno) return { ok: false, mensaje: E2(ajeno.es, ajeno.en) };\n  const r = await cancelarEntregaDriveStaff', '  const ajeno = await pedidoDeSuNegocio(s, op);\n  if (ajeno) return { ok: false, mensaje: E2(ajeno.es, ajeno.en) };\n  const r = await cancelarEntregaDriveStaff', true],
  // Otra ciudad.
  [G, 'pausar sin mirar la ciudad del rol', LB, "  if (!enRol(s, b.ciudad)) return no(\"Esa ciudad no es de tu rol.\", \"That city isn't in your role.\");\n  // Nadie del equipo", "  // Nadie del equipo", true],
  [G, 'el interruptor de cocinas sin mirar la ciudad del rol', LB, "  if (!enRol(s, ciudad)) return no(\"Esa ciudad no es de tu rol.\", \"That city isn't in your role.\");\n  const m = motivoDe(motivo);", "  const m = motivoDe(motivo);", true],
  [G, 'Negocio 360 › Dinero lee un negocio de una ciudad que no ve quien mira', LB, '!b || !enAlcance(s, b.ciudad) ||', '!b ||', true],
  [G, 'el libro de DoorDash lee todas las ciudades', LB, 'const cs = f.ciudad ? (enAlcance(s, f.ciudad) ? [f.ciudad] : []) : s.cities;\n  if (f.ciudad && !cs.length) return null;\n  const despues = f.despues && ID.test(f.despues) ? f.despues : null, N = POR_PAGINA_DRIVE + 1;', 'const cs: string[] = [];\n  const despues = f.despues && ID.test(f.despues) ? f.despues : null, N = POR_PAGINA_DRIVE + 1;', true],
  // Su propio negocio.
  [N, 'pausar el negocio de quien pausa', LB, '  if (await esSuNegocio(db(), s.id, negocio)) return no("Ese negocio es tuyo: lo cambia otra persona del equipo.", "That business is yours: someone else on the team changes it.");\n', '', true],
  [N, 'cancelar en DoorDash un pedido de un negocio suyo', AC, '  const ajeno = await pedidoDeSuNegocio(s, op);\n  if (ajeno) return { ok: false, mensaje: E2(ajeno.es, ajeno.en) };\n  const r = await cancelarEntregaDriveStaff', '  const r = await cancelarEntregaDriveStaff', true],
  [N, 'volver a pedir Dasher de un pedido de un negocio suyo', AC, '  const ajeno = await pedidoDeSuNegocio(s, op);\n  if (ajeno) return { ok: false, mensaje: E2(ajeno.es, ajeno.en) };\n  const r = await mandarDriveStaff', '  const r = await mandarDriveStaff', true],
  [N, 'reintentar el recobro de un pedido de un negocio suyo', AC, '  const ajeno = await pedidoDeSuNegocio(s, op);\n  if (ajeno) return { ok: false, mensaje: E2(ajeno.es, ajeno.en) };\n  const r = await recobrosDeStaff', '  const r = await recobrosDeStaff', true],
  [N, 'la pregunta por su negocio se hace con otra cuenta', LB, 'if (await esSuNegocio(db(), s.id, negocio)) return { es: "Ese pedido es de un negocio tuyo', 'if (await esSuNegocio(db(), negocio, s.id)) return { es: "Ese pedido es de un negocio tuyo', true],
  [N, 'liberar una entrega de un negocio suyo (dos firmas)', AC, '  const ajeno = await entregaDeSuNegocio(s, ent);\n  if (ajeno) return { ok: false, mensaje: E2(ajeno.es, ajeno.en) };\n', '', true],
  ['driveLiberarDosFirmas', 'liberar con una cuenta que llega de la pantalla en vez de la persona de la sesión', AC, 'actorId: s.id, motivo: String(motivo ?? \"\"), segundaFirmaId', 'actorId: String(segundaId ?? \"\"), motivo: String(motivo ?? \"\"), segundaFirmaId', true],
  // Sin permiso o sin auditoría.
  [G, 'pausar sin el permiso de dinero', LB, '  if (!s.puede("tx", "aprobar")) return no("No tienes permiso para pausar DoorDash (es el permiso de dinero).", "You don\'t have permission to pause DoorDash (it\'s the money permission).");\n', '', true],
  [G, 'el interruptor de cocinas sin «editar Sistema»', LB, '  if (!s.puede("sys", "editar")) return no("Tu rol no cambia los interruptores.", "Your role cannot change flags.");\n', '', true],
  [G, 'pausar sin dejar la auditoría con su motivo', LB, ', reason: m }));\n  return g.ok ? { ok: true } : g;\n}\n\nexport async function reanudarDriveNegocio', ' }));\n  return g.ok ? { ok: true } : g;\n}\n\nexport async function reanudarDriveNegocio', true],
  [G, 'pausar escribe la regla del negocio sin pasar por guardarReglaDrive', LB, 'export async function pausarDriveNegocio(s: Staff, negocio: string, motivo: string): Promise<{ ok: true } | { ok: false; msg: Bi }> {', "const saltar = (n: string) => db().query(`insert into business_drive_rules (business_id, city_id, drive_mode) select id, city_id, 'off' from businesses where id = $1`, [n]);\nexport async function pausarDriveNegocio(s: Staff, negocio: string, motivo: string): Promise<{ ok: true } | { ok: false; msg: Bi }> {", true],
  [G, 'los límites se escriben desde la pantalla, sin su puerta', LB, 'export const POR_PAGINA_DRIVE = 30;', "export const POR_PAGINA_DRIVE = 30;\nexport const limitesRapido = (c: string) => db().query(`insert into drive_city_rules (city_id) values ($1)`, [c]);", true],
  [A, 'una acción nueva que toca la base sin pedir la sesión del equipo', AC, 'export async function driveRecobros(', "export async function driveSinSesion(c: string) { const { db } = await import(\"@/lib/db\"); await db().query(`select 1`, [c]); return { ok: true as const }; }\nexport async function driveRecobros(", true],
  [G, 'la pantalla de límites sin pedir permiso', P1, 'requerir("plan", "ver")', 'true', true],
  [G, 'la pantalla de Dinero › DoorDash sin pedir permiso', P2, 'requerir("tx", "ver")', 'true', true],
  // Controles: no deben caer.
  [G, 'control: otro texto en el «no» de pausar', LB, 'Este negocio no tiene DoorDash encendido: no hay qué pausar.', 'Este negocio no tiene DoorDash encendido; no hay nada que pausar.', false],
  [N, 'control: otro texto en el «no» del pedido suyo', LB, 'Ese pedido es de un negocio tuyo: lo cambia otra persona del equipo.', 'Ese pedido es de un negocio tuyo: lo cambia otra persona del equipo; pídeselo.', false],
  [G, 'control: otro texto en el mensaje de límites guardados', AC, 'Límites guardados. Ya rigen para los pedidos nuevos. Quedó en el historial.', 'Límites guardados: ya rigen para los pedidos nuevos y quedaron en el historial.', false],
];
const correr = (g) => {
  try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${g}]`)) ?? ''; return [!!l, l]; }
};
console.log('\nCada guardián caza su defecto');
for (const [g, forma, f, a, b, debeCaer] of casos) {
  const ruta = path.join(R, f);
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ ${forma}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(g); } finally { fs.writeFileSync(ruta, orig); }
  ok(r[0] === debeCaer, `${g} ${debeCaer ? 'al revés' : 'no cae'} (${forma}, ${f.split('/').pop()})${r[1] ? ' → ' + r[1].trim().slice(0, 150) : ''}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} casos como se esperaba · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== total || !limpio) process.exit(1);
