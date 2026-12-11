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
  NUEVO = 'apps/web/lib/zz-alreves-drive.ts';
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
  [DN, NUEVO, null, 'import { creditoDoorDash } from "./drive-dinero";\nexport async function POST() { return Response.json(await creditoDoorDash({ entrega: "1", centavos: 100, ref: "x", actorId: null })); }\n', 'importa creditoDoorDash de drive-dinero'],
  [DN, ST, 'async function puede(s: Staff, entrega: string): Promise<{ ok: true; ciudad: string } | { ok: false; msg: Bi }> {\n  if (!s.puede("tx", "aprobar")) return no(', 'async function puede(s: Staff, entrega: string): Promise<{ ok: true; ciudad: string } | { ok: false; msg: Bi }> {\n  if (!s.puede("negocios", "ver")) return no(', 'la puerta exige el permiso de dinero (tx:aprobar)'],
  [DN, ST, '  if (!c) return no("Esa entrega no existe.", "That delivery does not exist.");\n  if (s.ciudadesRol.length && !s.ciudadesRol.includes(c.ciudad)) return no(', '  if (!c) return no("Esa entrega no existe.", "That delivery does not exist.");\n  if (false) return no(', 'la ciudad de la entrega sea de su rol'],
  [DN, ST, '  const p = await puede(s, x.entrega);\n  if (!p.ok) return p;\n  const r = await creditoDoorDash(', '  const r = await creditoDoorDash(', 'creditoDoorDashStaff: primero el permiso y la ciudad'],
  [DN, DD, 'export async function driveVivo(', 'export async function devolverDosVeces() { const { devolverAlCancelar } = await import("./cobros") as never as { devolverAlCancelar: () => void }; devolverAlCancelar(); }\nexport async function driveVivo(', 'nunca además devolverAlCancelar'],
  // Revisión de 9dd-3 · Las del despacho con una persona detrás, solo por la puerta; «Avanzar entrega» por la puerta.
  [DN, NUEVO, null, 'import { cancelarEntregaDrive } from "./drive-despacho";\nexport const x = () => cancelarEntregaDrive({ opId: "1", por: "tolatino", actorId: "a", cancelaPedido: true, motivo: "m" });\n', 'importa cancelarEntregaDrive de drive-despacho'],
  [DN, NUEVO, null, 'export const x = async () => (await import("./drive-despacho")).recobrosDe("1");\n', 'llama mandarDrive, cancelarEntregaDrive o recobrosDe del despacho por import dinámico'],
  [DN, DD, 'return mandarDrive(opId, "a_mano"); }\n', 'return mandarDrive(opId, "a_mano", "persona"); }\n', 'dentro del despacho, mandarDrive va sin persona'],
  [DN, DD, 'export async function driveVivo(', 'export const sembradoRecobros = (op: string) => recobrosDe(op);\nexport async function driveVivo(', 'el despacho no llama recobrosDe por su cuenta'],
  [DN, DD, 'import { anotarAceptada, cerrarDrive,', 'import { anotarAceptada, cerrarDrive, creditoDoorDash,', 'importa creditoDoorDash de drive-dinero'],
  [DN, ST, '  const p = await puedePedido(s, x.opId);\n  if (!p.ok) return p;\n  const r = await mandarDrive(', '  const r = await mandarDrive(', 'mandarDriveStaff: primero el permiso y la ciudad'],
  [DN, ST, '  if (!/^\\d{1,18}$/.test(String(opId))) return no("Ese pedido no existe.", "That order does not exist.");\n  const c = (await db().query<{ ciudad: string }>(`select city_id as ciudad from operations where id = $1::bigint and kind in (\'order\', \'market_order\')`, [opId])).rows[0];\n  if (!c) return no("Ese pedido no existe.", "That order does not exist.");\n  if (s.ciudadesRol.length && !s.ciudadesRol.includes(c.ciudad)) return no(', '  if (!/^\\d{1,18}$/.test(String(opId))) return no("Ese pedido no existe.", "That order does not exist.");\n  const c = (await db().query<{ ciudad: string }>(`select city_id as ciudad from operations where id = $1::bigint and kind in (\'order\', \'market_order\')`, [opId])).rows[0];\n  if (!c) return no("Ese pedido no existe.", "That order does not exist.");\n  if (false) return no(', 'la puerta de un pedido (puedePedido) exige'],
  [DN, 'apps/web/app/api/admin/drive/avanzar/route.ts', '  const p = await (await import("@/lib/drive-staff")).puedeDrive(s, entrega);\n  if (!p.ok) return no(p.msg.es, p.msg.en, 403);\n', '', '«Avanzar entrega» pasa por la puerta del dinero de Drive'],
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
