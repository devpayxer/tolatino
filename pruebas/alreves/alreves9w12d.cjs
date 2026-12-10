// Prueba al revés del encargo 9w-12d (5 dic; documentos, antecedentes y el admin del reparto: LAUNCH «→ 9w-12»). Solo textos (sin base): cada caso
// siembra el defecto y su guardián lo caza ([guardián] en la salida); los controles no caen; cada archivo se restaura siempre (un archivo nuevo se borra)
// y los guardianes quedan limpios.
//   · checkrMapaDeEventos: report.suspended / report.resumed que cancelan o cierran, un evento con otro estado, el reporte en disputa que no cierra.
//   · avisoProveedorConCandado: decidir o retirar sin candado, el barrido sin volver a mirar si toca, una carta sin su llave.
//   · antecedentesEsperaYTope: sin espera, el tope de un mes, sin el trigger, el error crudo de la base.
//   · papelesBarridoAEscala: siempre los mismos 500, sin la marca, el barrido sin los avisos.
//   · cuentaBorradaPapeles: cancelar la de cualquier cuenta, los pendientes de una borrada en la cola, sin auditoría, otro archivo que la llama.
//   · cuerpoConTope: req.text() otra vez (webhook de antecedentes, push), leerCuerpo sin cortar, una aceptada sin su porqué.
//   · documentoSinHuerfanos: borrar uno con fila, sin margen, cualquier nombre, sin auditoría, el barrido sin él.
//   · pdfDelRepartidor: guardar el PDF activo, sin #xx, sin Launch, el PDF en línea, sin caja de arena.
//   · notaEnLaMismaTransaccion: la nota fuera de la auditoría, la función sin exigirla, la nota aparte (anotar).
//   · llamadasPorLote: una consulta por tramo, sin tope por tramo, el fijo del número aparte.
//   · telRepartidorConPermiso: el teléfono entero sin permiso, el 360° o la lista sin tapar, otro permiso.
//   · sinRetornoTrasEscribir (ayudantes que reciben `c`): reponerEn vuelve a devolver «no» tras escribir, un ayudante nuevo igual, reponerPedido sin
//     volver «no» lo lanzado.
//   · retirarAntecedentesConfianza (ampliado): cancelar aquí sin cancelar en el proveedor, sin el aviso a la persona.
//   · antecedentesSinDatoSensible (ampliado): el evento o el reporte entero (JSON.stringify) a una tabla, a la auditoría o al registro; el archivo del
//     adaptador real (checkr) también.
//   · devolverTramoPorSiMismo: sin la ciudad, la regla fuera de la transacción.
// Lo que pasa en la base (la espera y el tope, el candado, la cuenta borrada, los huérfanos, el PDF, la nota en la transacción, devolverTramo, retirar con
// el proveedor y su aviso) está de punta a punta en pruebas/e2e/pap9w12d.cjs.
// Uso: node pruebas/alreves/alreves9w12d.cjs
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
let bien = 0, total = 0;
const ok = (c, m) => { total++; if (c) { bien++; console.log(`  ✓ ${m}`); } else console.log(`  ✗ ${m}`); };

const PR = 'apps/web/lib/antecedentes-proveedor.ts', L = 'apps/web/lib/repartidor-papeles.ts', M84 = 'packages/db/migrations/0284_papeles_antecedentes_cierre.sql';
const M91 = 'packages/db/migrations/0391_rls_tablas_delicadas.sql'; // E5 · su última definición (exige quién pide al empezar; el resto igual)
const RA = 'apps/web/lib/repartidor-admin.ts', AR = 'apps/web/lib/admin-reparto-9w.ts', LL = 'apps/web/lib/llamada.ts', A = 'apps/web/app/admin/acciones-reparto.ts';
const W = 'apps/web/app/api/repartidor/antecedentes/webhook/route.ts', PU = 'apps/web/app/api/push/renovar/route.ts', C = 'apps/web/lib/cuerpo-con-tope.ts';
const RT = 'apps/web/app/api/repartidor/documento/[id]/route.ts', AY = 'apps/web/lib/ayuda.ts', GU = 'guardianes/run.mjs', D = 'apps/web/lib/repartidor-dinero.ts';
const NUEVO_CHECKR = 'apps/web/lib/antecedentes/checkr-sembrado.ts';
const ANCLA_RA = 'const ciudades = (s: Staff) =>';
const sembrar = (x) => `${x}\n${ANCLA_RA}`;
// [guardián, forma, archivo, texto a cambiar (null = archivo nuevo), defecto, debe caer]
const casos = [
  // ── checkrMapaDeEventos ──
  ['checkrMapaDeEventos', 'report.suspended vuelve a cancelar', PR, 'case "invitation.deleted": case "report.canceled": return', 'case "invitation.deleted": case "report.canceled": case "report.suspended": return', true],
  ['checkrMapaDeEventos', 'report.resumed vuelve a cerrar la disputa', PR, '    case "report.disputed": return { estado: "dispute", resultado: null };',
    '    case "report.disputed": return { estado: "dispute", resultado: null };\n    case "report.resumed": return { estado: "dispute_closed", resultado: null };', true],
  ['checkrMapaDeEventos', 'la invitación vencida como cancelada', PR, 'case "invitation.expired": return { estado: "expired"', 'case "invitation.expired": return { estado: "cancelled"', true],
  ['checkrMapaDeEventos', 'el reporte que vuelve en la disputa no la cierra', M91, 'revised_at = now(), dispute_closed_at = coalesce(dispute_closed_at, now()),', 'revised_at = now(),', true],
  ['checkrMapaDeEventos', 'control: un comentario en estadoDe', PR, '    default: return null;', '    // report.suspended: sigue en curso\n    default: return null;', false],
  // ── avisoProveedorConCandado ──
  ['avisoProveedorConCandado', 'decidir sin candado', L, 'coalesce(adverse_wait_until <= now(), false) as espera\n           from driver_background_checks where id = $1::bigint for update`',
    'coalesce(adverse_wait_until <= now(), false) as espera\n           from driver_background_checks where id = $1::bigint`', true],
  ['avisoProveedorConCandado', 'retirar sin candado', L, '`select status, invitation_ref, report_ref from driver_background_checks where id = $1::bigint for update`',
    '`select status, invitation_ref, report_ref from driver_background_checks where id = $1::bigint`', true],
  ['avisoProveedorConCandado', 'el barrido sin volver a mirar si toca', L, '      if (!f?.toca) return false;\n', '', true],
  ['avisoProveedorConCandado', 'el aviso previo sin su llave', L, 'P.avisoPrevio(v.report_ref, `pre-${checkId}`)', 'P.avisoPrevio(v.report_ref, String(Date.now()))', true],
  ['avisoProveedorConCandado', 'control: un comentario nombra al proveedor', L, '/* Lo que sigue abierto en el proveedor (se cancela allá)', '// P.avisoPrevio( en un comentario\n/* Lo que sigue abierto en el proveedor (se cancela allá)', false],
  // ── antecedentesEsperaYTope ──
  ['antecedentesEsperaYTope', 'sin espera tras una adversa final', M84, 'and ult.updated_at > now() - make_interval(days => espera) then', 'and false then', true],
  ['antecedentesEsperaYTope', 'el tope cuenta solo el mes', M84, "c.created_at > now() - interval '365 days' and c.report_ref is not null;", "c.created_at > now() - interval '30 days' and c.report_ref is not null;", true],
  ['antecedentesEsperaYTope', 'sin el trigger', M84, 'create trigger driver_background_checks_tope before insert on driver_background_checks for each row execute function driver_background_checks_tope();', '', true],
  ['antecedentesEsperaYTope', 'el error crudo de la base', L, '  if (/espera entre verificaciones/.test(m)) return', '  if (/espera entre/.test(m)) return', true],
  ['antecedentesEsperaYTope', 'control: otro texto de ayuda', M84, 'Renovar una aprobada no espera.","en"', 'Renovar una aprobada no tiene espera.","en"', false],
  // ── papelesBarridoAEscala ──
  ['papelesBarridoAEscala', 'siempre los mismos 500', L, '      where x.aviso_dias is null or x.aviso_dias > x.tramo\n', '', true],
  ['papelesBarridoAEscala', 'sin la marca del tramo', L, "    await qAcceso(BARRIDO, `update driver_documents set aviso_dias = $2 where id = $1::bigint and status in ('approved', 'expired') and (aviso_dias is null or aviso_dias > $2)`, [d.id, d.tramo]);\n", '', true],
  ['papelesBarridoAEscala', 'el barrido sin los avisos', L, '  avisos += await avisosPorVencer(B);\n', '', true],
  // ── cuentaBorradaPapeles ──
  ['cuentaBorradaPapeles', 'cancela la de cualquier cuenta', M91, "  if not exists (select 1 from users u where u.id = k.user_id and u.status = 'deleted') then", '  if false then', true],
  ['cuentaBorradaPapeles', 'los pendientes de una borrada siguen en la cola', L,
    "       union all\n       (select d.id::text, d.object_key from driver_documents d join users u on u.id = d.user_id\n         where d.status = 'pending' and u.status = 'deleted' and not (d.id = any($1::bigint[])) order by d.id limit 200)", '', true],
  ['cuentaBorradaPapeles', 'sin auditoría', L, "'repartidor.antecedentes.cuenta_borrada'", "'repartidor.antecedentes.otra'", true],
  ['cuentaBorradaPapeles', 'otro archivo la llama', RA, ANCLA_RA, sembrar('export const _sembrado = "select antecedentes_cuenta_borrada($1)";'), true],
  // ── cuerpoConTope ──
  ['cuerpoConTope', 'el webhook de antecedentes vuelve a req.text()', W, 'const cuerpo = await leerTexto(req, MAX);', 'const cuerpo = await req.text();', true],
  ['cuerpoConTope', 'push/renovar vuelve a req.text()', PU, 'const crudo = await leerTexto(req, 8192);', 'const crudo = await req.text();', true],
  ['cuerpoConTope', 'leerCuerpo sin cortar', C, '    if (n > tope) { await r.cancel().catch(() => undefined); return null; }\n', '', true],
  // 5 dic (9w-12h1) · ACEPTADAS quedó vacía (el webhook de Stripe ya lee con tope): el caso mete una aceptada con un porqué corto.
  ['cuerpoConTope', 'una aceptada sin su porqué', GU, 'const ACEPTADAS = new Map([]);', 'const ACEPTADAS = new Map([["apps/web/app/api/push/renovar/route.ts", "x"]]);', true],
  ['cuerpoConTope', 'control: un comentario nombra req.text()', PU, 'export const dynamic = "force-dynamic";', '// antes: req.text() (sin tope)\nexport const dynamic = "force-dynamic";', false],
  // ── documentoSinHuerfanos ──
  ['documentoSinHuerfanos', 'borra uno con fila', L, '    if (conFila.has(o.clave)) continue;\n', '', true],
  ['documentoSinHuerfanos', 'sin margen (una subida en curso)', L, 'export const HUERFANO_MARGEN_MS = 60 * 60_000;', 'export const HUERFANO_MARGEN_MS = 1 * 60_000;', true],
  ['documentoSinHuerfanos', 'borra cualquier nombre', L, 'ARCHIVO_DOC.test(o.clave) && ahora', 'true && ahora', true],
  ['documentoSinHuerfanos', 'sin auditoría', L, 'await borrarObjeto(o.clave); await anotarHuerfano(o.clave, o.bytes); n++;', 'await borrarObjeto(o.clave); n++;', true],
  ['documentoSinHuerfanos', 'el barrido sin él', L, '    await B.uno("huerfanos", async () => { huerfanos = await huerfanosDeDocumentos(B); });\n', '', true],
  // ── pdfDelRepartidor ──
  ['pdfDelRepartidor', 'se guarda el PDF activo', L, '  if (pdf && pdfActivo(pdf)) return no(', '  if (false) return no(', true],
  ['pdfDelRepartidor', 'sin los nombres con #xx', L, '.replace(/#([0-9A-Fa-f]{2})/g, (_x, h: string) => String.fromCharCode(parseInt(h, 16)))', '', true],
  ['pdfDelRepartidor', 'sin Launch', L, '"JS", "Launch", ', '"JS", ', true],
  ['pdfDelRepartidor', 'el PDF en línea', RT, `"content-disposition": pdf ? 'attachment; filename="documento.pdf"' : "inline"`, '"content-disposition": "inline"', true],
  ['pdfDelRepartidor', 'sin caja de arena', RT, '"content-security-policy": "sandbox; default-src', '"content-security-policy": "default-src', true],
  // ── notaEnLaMismaTransaccion ──
  ['notaEnLaMismaTransaccion', 'decidir sin la nota en la auditoría', L, 'ref: { verificacion: checkId, estado: x } }, reason: m });', 'ref: { verificacion: checkId, estado: x } } });', true],
  ['notaEnLaMismaTransaccion', 'revisar sin exigir la nota', L, '  if (!nota) return no(', '  if (false) return no(', true],
  ['notaEnLaMismaTransaccion', 'la nota aparte otra vez', A, '  listo();\n  return { ok: true, mensaje: E2("Decidido. Quedó en la auditoría."', '  await anotar(s, "x");\n  listo();\n  return { ok: true, mensaje: E2("Decidido. Quedó en la auditoría."', true],
  // ── llamadasPorLote ──
  ['llamadasPorLote', 'una consulta por tramo', AR, '    llamadasDeTramos(s, ids),', '    Promise.all(L.map((l) => llamadasDeTramos(s, [l.id]))),', true],
  ['llamadasPorLote', 'sin tope por tramo', LL, '      where x.n <= 100 order by x.tramo, x.id', '      order by x.tramo, x.id', true],
  ['llamadasPorLote', 'el fijo del número aparte', AR, '  const [connect, llamadas] = await Promise.all([costoConnect(), costoLlamadas()]);',
    "  const [connect, llamadas] = await Promise.all([costoConnect(), costoLlamadas()]);\n  void db().query(\"select cfg_int('llamada_numero_mes_cents')\");", true],
  // ── telRepartidorConPermiso ──
  ['telRepartidorConPermiso', 'el teléfono entero sin permiso', RA, 's.puede("usr", "ver") ? (p ?? "") : (enmascarar(p) ?? "")', 'true ? (p ?? "") : (enmascarar(p) ?? "")', true],
  ['telRepartidorConPermiso', 'el 360° sin tapar', RA, 'return { ...u, tel: telDe(s, u.tel), equipos', 'return { ...u, equipos', true],
  ['telRepartidorConPermiso', 'la lista sin tapar', RA, '({ ...x, tel: telDe(s, x.tel), cursor:', '({ ...x, cursor:', true],
  ['telRepartidorConPermiso', 'otro permiso', RA, 's.puede("usr", "ver") ? (p', 's.puede("dlv", "ver") ? (p', true],
  ['telRepartidorConPermiso', 'control: un comentario', RA, ANCLA_RA, sembrar('// el teléfono sale tapado'), false],
  // ── sinRetornoTrasEscribir (ayudantes que reciben c) ──
  ['sinRetornoTrasEscribir', 'reponerEn vuelve a devolver «no» tras escribir', AY,
    '  if (!u.rowCount) throw new NoReponerTarde({ es: "Esta solicitud ya cambió. Actualiza la pantalla.", en: "This request already changed. Refresh the screen." });',
    '  if (!u.rowCount) return no("Esta solicitud ya cambió. Actualiza la pantalla.", "This request already changed. Refresh the screen.") as NoA;', true],
  ['sinRetornoTrasEscribir', 'un ayudante nuevo con c que devuelve «no» tras escribir', RA, ANCLA_RA,
    sembrar('export async function _sembrado(c: PoolClient) { await c.query(`update users set status = \'x\' where id = $1`, ["x"]); return no("x", "y"); }'), true],
  ['sinRetornoTrasEscribir', 'reponerPedido sin volver «no» lo lanzado', AY, '\n    .catch((e: unknown) => { if (e instanceof NoReponerTarde) return { ok: false as const, msg: e.msg }; throw e; });', ';', true],
  ['sinRetornoTrasEscribir', 'control: un ayudante con c que dice «no» ANTES de escribir', RA, ANCLA_RA,
    sembrar('export async function _sembrado(c: PoolClient) { if (!c) return no("x", "y"); await c.query(`update users set status = \'x\' where id = $1`, ["x"]); return null; }'), false],
  // ── retirarAntecedentesConfianza (ampliado) ──
  ['retirarAntecedentesConfianza', 'cancelar aquí sin cancelar en el proveedor', L,
    '      if (VIVA_EN_PROVEEDOR.has(v.status) && !(await P.cancelarVerificacion({ invitacion: v.invitation_ref, reporte: v.report_ref }, `ret-${checkId}`)).ok)\n        return no("El proveedor no pudo cancelar la verificación. Intenta otra vez.", "The provider could not cancel the check. Try again.");\n', '', true],
  ['retirarAntecedentesConfianza', 'sin el aviso a la persona', L, '    if (r.ok) await avisarA(k.user_id, "drv_antecedentes_retirada", {}, `bgc-retirada:${checkId}`);\n', '', true],
  // ── antecedentesSinDatoSensible (ampliado) ──
  ['antecedentesSinDatoSensible', 'el evento entero a una tabla', PR, 'export const PAQUETE = "driver_pro";', 'export const PAQUETE = "driver_pro";\nexport const _sembrado = (crudo: unknown) => ["insert into x values ($1)", JSON.stringify(crudo)];', true],
  ['antecedentesSinDatoSensible', 'el reporte entero a la auditoría', L, 'export const MAX_DOC = 10 * 1024 * 1024;', 'export const MAX_DOC = 10 * 1024 * 1024;\nexport const _sembrado = (reporte: unknown) => ({ after: reporte });', true],
  ['antecedentesSinDatoSensible', 'el evento al registro del servidor', PR, 'export const PAQUETE = "driver_pro";', 'export const PAQUETE = "driver_pro";\nexport const _sembrado = (evento: unknown) => console.warn("checkr", evento);', true],
  ['antecedentesSinDatoSensible', 'el archivo del adaptador real (checkr) también', NUEVO_CHECKR, null, 'export const _sembrado = (report: unknown) => JSON.stringify(report);\n', true],
  ['antecedentesSinDatoSensible', 'control: solo el id del evento', PR, 'export const PAQUETE = "driver_pro";', 'export const PAQUETE = "driver_pro";\nexport const _sembrado = (e: { id: string }) => JSON.stringify({ id: e.id });', false],
  // ── devolverTramoPorSiMismo ──
  ['devolverTramoPorSiMismo', 'sin la ciudad del rol', D, 'if (!t || (s.cities.length && !s.cities.includes(t.ciudad))) return no(', 'if (!t) return no(', true],
  ['devolverTramoPorSiMismo', 'el cobro sin candado', D, 'where c.id = $1::bigint for update of c`', 'where c.id = $1::bigint`', true],
];
const correr = (G) => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${G}]`)) ?? ''; return [!!l, l]; }
};
console.log('\nCada guardián caza su defecto');
for (const [G, forma, f, a, b, debeCaer] of casos) {
  const ruta = path.join(R, f);
  if (a === null) {
    if (fs.existsSync(ruta)) { total++; console.log(`  ✗ ${forma}: ${f} ya existe (el caso lo crea y lo borra)`); continue; }
    fs.mkdirSync(path.dirname(ruta), { recursive: true });
    fs.writeFileSync(ruta, b);
    let r; try { r = correr(G); } finally { fs.rmSync(ruta); try { fs.rmdirSync(path.dirname(ruta)); } catch { /* la carpeta tenía otros */ } }
    ok(r[0] === debeCaer, `${G} ${debeCaer ? 'al revés' : 'no cae'} (${forma}, archivo nuevo ${f.split('/').pop()})${r[1] ? ' → ' + r[1].trim().slice(0, 150) : ''}`);
    continue;
  }
  const orig = fs.readFileSync(ruta, 'utf8');
  const n = orig.split(a).length - 1;
  if (n !== 1) { total++; console.log(`  ✗ ${forma}: el texto a cambiar está ${n} veces en ${f} (tiene que estar una): ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(G); } finally { fs.writeFileSync(ruta, orig); }
  ok(r[0] === debeCaer, `${G} ${debeCaer ? 'al revés' : 'no cae'} (${forma}, ${f.split('/').pop()})${r[1] ? ' → ' + r[1].trim().slice(0, 150) : ''}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} casos como se esperaba · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== total || !limpio) process.exit(1);
