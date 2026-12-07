// Prueba al revés de hojaConfirmarConIdioma, enviosPorRepartidor y planPagosSobreTablaReal (9w-12r2: la hoja «Confirmar» en el idioma de la persona; la lista de Envíos
// y Mandao por repartidor; el plan de los pagos sobre una tabla del tamaño real). Se inyecta cada defecto, el guardián debe fallar con SU mensaje; se restaura.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
const IA = 'apps/web/app/admin/idioma-admin.tsx', CO = 'apps/web/app/admin/Colas.tsx', UI = 'apps/web/app/admin/ui.tsx', DA = 'apps/web/lib/dinero-alertas.ts', AC = 'apps/web/app/admin/acciones-conciliacion.ts', AT = 'apps/web/app/admin/acciones-tx.ts';
const L = 'apps/web/lib/admin-reparto-9w.ts', R3 = 'apps/web/app/admin/Repartidor360.tsx', PG = 'apps/web/app/admin/repartidores/[id]/page.tsx', PE = 'apps/web/app/admin/transacciones/envios/page.tsx', RE = 'apps/web/app/admin/Reparto9w.tsx', T = 'pruebas/e2e/rep9w12j4.cjs';
const H = 'hojaConfirmarConIdioma', E = 'enviosPorRepartidor', P = 'planPagosSobreTablaReal';
const casos = [
  [IA, 'templatesLabel: E2("PLANTILLAS", "TEMPLATES")', 'templatesLabel: "PLANTILLAS"', 'PLANTILLAS queda en español en inglés', H],
  [IA, 'reasonLabel: E2("MOTIVO", "REASON")', 'reasonLabel: E2("MOTIVO", "MOTIVO")', 'MOTIVO no se traduce', H],
  [CO, '<A.ReasonConfirm {...hojaEt(E2)} desk={desk} title={c.titulo}', '<A.ReasonConfirm desk={desk} title={c.titulo}', 'la hoja de ConfirmarMotivo sin los rótulos del idioma', H],
  [UI, '      <A.ReasonConfirm\n        {...hojaEt(E2)}\n', '      <A.ReasonConfirm\n', 'la hoja de ConMotivo sin los rótulos del idioma', H],
  [UI, 'cta={pendiente ? E2("Guardando…", "Saving…") : cta}', 'cta={pendiente ? "Guardando…" : cta}', '«Guardando…» a secas en español', H],
  [DA, 'if (n.length < 4) return { ok: false, msg: E2("Escribe la nota (mínimo 4 letras).", "Write the note (at least 4 letters).") };\n  if (!/^\\d{1,18}$/.test(id)) return { ok: false, msg: E2("Esa alerta no existe.", "That alert doesn’t exist.") };\n  const a = (await db().query<{ kind: TipoAlerta; sk',
   'if (n.length < 4) return { ok: false, msg: "Escribe la nota (mínimo 4 letras)." };\n  if (!/^\\d{1,18}$/.test(id)) return { ok: false, msg: E2("Esa alerta no existe.", "That alert doesn’t exist.") };\n  const a = (await db().query<{ kind: TipoAlerta; sk', 'preguntarPorAlerta con un mensaje fijo en español', H],
  [DA, 'msg: E2("El cobro tiene una disputa con el banco: el dinero va por el banco, no se devuelve desde aquí.", "The charge has a dispute with the bank: the money goes through the bank, it isn’t refunded from here.") };', 'msg: "El cobro tiene una disputa con el banco: el dinero va por el banco, no se devuelve desde aquí." };', 'devolverOtraVez con un mensaje fijo en español', H],
  [DA, 'export async function preguntarPorAlerta(s: Staff, id: string, nota: string, E2: (a: string, b: string) => string = (a) => a)', 'export async function preguntarPorAlerta(s: Staff, id: string, nota: string)', 'preguntarPorAlerta sin recibir E2', H],
  [AC, '.preguntarPorAlerta(s, String(id ?? ""), String(nota ?? ""), E2)', '.preguntarPorAlerta(s, String(id ?? ""), String(nota ?? ""))', 'la acción no le pasa su E2 a preguntarPorAlerta', H],
  [AT, '.devolverOtraVez(s, String(alerta ?? ""), String(nota ?? ""), E2)', '.devolverOtraVez(s, String(alerta ?? ""), String(nota ?? ""))', 'la acción no le pasa su E2 a devolverOtraVez', H],
  [L, 'repartidor: UUID.test(String(sp.repartidor ?? "")) ? String(sp.repartidor).toLowerCase() : "" };', 'repartidor: String(sp.repartidor ?? "") };', 'la URL deja pasar cualquier texto como repartidor', E],
  [L, 'where d.user_id = $8::uuid))`;', 'where d.user_id = \'${f.repartidor}\'))`;', 'el repartidor se pega al texto de la consulta', E],
  [L, 'const rep = f.repartidor && UUID.test(f.repartidor) ? f.repartidor.toLowerCase() : null;', 'const rep = f.repartidor || null;', 'listaEnvios no vuelve a validar el uuid', E],
  [L, 'const DEL_REPARTIDOR = `l.driver_id = any(array(select d.id from delivery_drivers d where d.user_id = $8::uuid))`;', 'const DEL_REPARTIDOR = `true`;', 'el filtro por repartidor no filtra', E],
  [L, 'export const SQL_ENVIOS_POR_REPARTIDOR = `${POR_ESTADO(DEL_REPARTIDOR)}`;', 'export const SQL_ENVIOS_POR_REPARTIDOR = `${SELECT_ENVIOS} from shipments sh join operations o on o.id = sh.operation_id left join businesses b on b.id = sh.business_id where ${DEL_REPARTIDOR} limit $7`;', 'por repartidor sin las ciudades del rol ni el cursor', E],
  [L, '  if (!s.puede("tx", "ver") || !UUID.test(String(id))) return null;\n  return (await db().query<{ n: string }>', '  if (!UUID.test(String(id))) return null;\n  return (await db().query<{ n: string }>', 'el nombre de la ficha sin Transacciones › ver', E],
  [L, "($2::text[] is null or coalesce(b.city_id, d.city_id) = any($2::text[]))) limit 1", "true) limit 1", 'el nombre de la ficha de cualquier ciudad', E],
  [R3, '...(puede.envios ? [{ l: E2("Ver sus envíos"', '...(true ? [{ l: E2("Ver sus envíos"', '«Ver sus envíos» sin el permiso', E],
  [R3, '/admin/transacciones/envios?repartidor=${encodeURIComponent(r.id)}', '/admin/transacciones/envios', '«Ver sus envíos» no lleva el filtro', E],
  [PG, 'envios: s.puede("tx", "ver") }}', 'envios: true }}', 'el 360° pasa el permiso de envíos sin mirarlo', E],
  [PE, 'f.repartidor ? nombreDelFiltro(s, f.repartidor) : null', 'null', 'la lista no dice de quién es el filtro', E],
  [RE, 'repartidor: fl.repartidor || null, ...p }', '...p }', 'cambiar otro filtro suelta el del repartidor', E],
  [T, 'generate_series(1, 30000)', 'generate_series(1, 30)', 'rep9w12j4 siembra 30 cobros en vez de 30000', P],
  [T, "await suelta(`analyze driver_payouts`);\n    ok(Number((await v1(`select count(*)::int as n from driver_payouts where kind = 'instant'`)).n) >= 30000", "ok(Number((await v1(`select count(*)::int as n from driver_payouts where kind = 'instant'`)).n) >= 30000", 'rep9w12j4 no corre ANALYZE antes del plan', P],
  [T, "ok(plan.includes(cual) && !/Seq Scan[^}]*driver_payouts/.test(plan),", "ok(true,", 'rep9w12j4 afloja la comprobación del plan', P],
  [T, "await atrasar(`delete from driver_payouts where stripe_account_id = $1`, [MARCA]);", "", 'rep9w12j4 deja lo sembrado en la base', P],
];
let bien = 0, total = 0;
const correr = (g) => { try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); return [false, '']; } catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${g}]`)) ?? ''; return [!!l, l]; } };
for (const [f, a, b, que, g] of casos) {
  const ruta = path.join(R, f); total++;
  if (!fs.existsSync(ruta)) { console.log(`  ✗ no existe ${f}`); continue; }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (orig.split(a).length !== 2) { console.log(`  ✗ el texto no está una sola vez en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(g); } finally { fs.writeFileSync(ruta, orig); }
  console.log(`  ${r[0] ? '✓' : '✗'} ${g} al revés (${f.split('/').pop()}: ${que})${r[1] ? ' → ' + r[1].trim().slice(0, 150) : ''}`); if (r[0]) bien++;
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
