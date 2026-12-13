// Prueba al revés del encargo 9dd-9 (13 dic; BN; plan docs/diseno/plan/doordash-drive.md §4.9): LA CONCILIACIÓN DIARIA con DoorDash Drive. Cada caso siembra
// un defecto de la clase y el guardián driveConciliado lo caza ([driveConciliado] en la salida); los controles no caen; cada archivo se restaura siempre y los
// guardianes quedan limpios. Las familias:
//   · LO CONCILIADO SE PUEDE CAMBIAR: una tabla de la conciliación editable, sin truncate, filas del reporte duplicables, la corrida sin su cuenta.
//   · LA SEGUNDA FIRMA SE SALTA: la misma persona cierra la grande, el tope fijo, sin candado.
//   · LA DIFERENCIA SE PIERDE: sin la entrega del reporte sin libro, sin la del libro sin reporte, el recobro sin la propina, la entregada sin su cierre,
//     sin la alerta, sin el cierre solo, la corrida fuera del barrido.
//   · ALGUIEN MÁS ESCRIBE O HABLA: otro archivo escribe las diferencias, otro habla con la Reporting API, el reporte se carga sin validar, sin permiso,
//     fuera de su rol o sin motivo.
// Lo que pasa de punta a punta (con la base y el simulador de verdad): pruebas/e2e/din9dd9.cjs.
// Uso: node pruebas/alreves/alrevesDriveConciliacion.cjs
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
let bien = 0, total = 0;
const ok = (c, m) => { total++; if (c) { bien++; console.log(`  ✓ ${m}`); } else console.log(`  ✗ ${m}`); };

const M = 'packages/db/migrations/0425_drive_conciliacion.sql', C = 'apps/web/lib/drive-conciliacion.ts', K = 'apps/web/lib/drive-conciliacion-calculo.ts';
const B = 'apps/web/lib/barrido.ts', A = 'apps/web/app/admin/acciones-drive.ts', DA = 'apps/web/lib/drive-admin.ts';
const G = 'driveConciliado';
const casos = [
  // [qué se siembra, archivo, texto a cambiar, por qué, debe caer]
  // Lo conciliado se puede cambiar.
  ['las diferencias se pueden editar', M, 'create trigger drive_reconciliation_diffs_inmutable before update or delete on drive_reconciliation_diffs', 'create trigger drive_reconciliation_diffs_inmutable before delete on drive_reconciliation_diffs', true],
  ['las filas del reporte se pueden vaciar (truncate)', M, 'create trigger drive_report_rows_sin_truncate before truncate on drive_report_rows for each statement', 'create trigger drive_report_rows_sin_truncate before insert on drive_report_rows for each statement', true],
  ['cargar dos veces duplica (sin la llave del id de DoorDash)', M, '  unique (dd_id, line_type)', '  check (dd_id <> \'\')', true],
  ['la corrida no dice cuántas diferencias tiene (sin revisarlo la base)', M, 'create constraint trigger drive_reconciliations_cuadra after insert on drive_reconciliations deferrable initially deferred', 'create constraint trigger drive_reconciliations_cuadra after insert on drive_reconciliations deferrable initially immediate', true],
  ['un CSV sin quién ni por qué', M, "check ((source = 'csv') = (created_by is not null and reason is not null))", "check (source = 'csv' or created_by is null)", true],
  // La segunda firma.
  ['la misma persona cierra la grande', M, "or cuenta_que_queda(ult.staff_id) = cuenta_que_queda(new.staff_id)) then", 'or false) then', true],
  ['la segunda firma compara la cuenta y no la persona', M, "or cuenta_que_queda(ult.staff_id) = cuenta_que_queda(new.staff_id)) then", 'or ult.staff_id = new.staff_id) then', true],
  ['el tope de la segunda firma fijo en el código', M, "tope := cfg_int('drive_conciliacion_firma_cents');", 'tope := 2500;', true],
  // La diferencia se pierde.
  ['la entrega del reporte sin libro no se ve', K, '    if (r && !en) d("falta_en_libro", 0, nr);', '    if (r && !en && nr > 100000) d("falta_en_libro", 0, nr);', true],
  ['la del libro sin reporte no se ve', K, 'if (o.cubierto && nl !== 0) d("falta_en_reporte", nl, 0);', 'if (o.cubierto && nl < 0) d("falta_en_reporte", nl, 0);', true],
  ['el recobro sin la propina', K, 'const debe = en.costoAceptado + en.propinaAceptada;', 'const debe = en.costoAceptado;', true],
  ['la entregada sin su cierre no se ve', K, 'if (en.cierre !== "delivered" || en.recobro !== debe) d("recobro", en.recobro, debe);', 'if (en.recobro > debe) d("recobro", en.recobro, debe);', true],
  ['la diferencia sin su alerta (quitada)', C, 'await al.alertar("drive_recon", `drive:${llaveDif(d)}`', 'await Promise.resolve(`drive:${llaveDif(d)}`', true],
  ['la que ya no se ve no se cierra sola', C, 'await al.cerrarAlertaSola("drive_recon", `drive:${key}`', 'await Promise.resolve(`drive:${key}`', true],
  ['la conciliación fuera del barrido', B, '["driveConciliacion", async () => (await import("./drive-conciliacion")).conciliarDriveAyer()],', '', true],
  // Alguien más escribe o habla.
  ['otro archivo escribe las diferencias', DA, 'export async function ciudadesDrive(', "export const marcar = (id: string) => db().query(`update drive_reconciliation_diffs set diff_cents = 0 where id = $1`, [id]);\nexport async function ciudadesDrive(", true],
  ['otro archivo habla con la Reporting API', DA, 'export async function ciudadesDrive(', 'export const URL_REPORTES = "/dataexchange/v1/reports";\nexport async function ciudadesDrive(', true],
  ['el reporte se carga sin validar', C, '  const L = leerReporteDrive(texto, {', '  const L = leerSinValidar(texto, {', true],
  ['explicar sin «Transacciones › aprobar»', C, '  if (!s.puede("tx", "aprobar")) return no("Tu rol no decide sobre dinero.", "Your role doesn\'t decide on money.");\n  if (!DIA.test(String(x.dia))', '  if (!DIA.test(String(x.dia))', true],
  ['conciliar otra vez fuera de su rol', C, '  if (!enRol(s, ciudad)) return no("Esa ciudad no es de tu rol.", "That city is not in your role.");\n  const hoy', '  const hoy', true],
  ['subir el CSV con entregas de otra ciudad', C, '    if (fuera.length) return no(', '    if (fuera.length > 99) return no(', true],
  ['la acción no pasa por el servidor del dinero', A, 'const r = await subirReporteDrive(s, texto, String(motivo ?? ""));', 'const r = { ok: true as const, msg: { es: texto.slice(0, 1), en: "" } };', true],
  // Controles: no deben caer.
  ['control: otra palabra en un mensaje al equipo', C, '"Esa diferencia no existe."', '"Esa diferencia ya no existe."', false],
  ['control: otra palabra en el error de la base', M, "'drive: solo se explica una diferencia abierta'", "'drive: solo se puede explicar una diferencia abierta'", false],
  ['control: otro texto en la clase', K, '"Costo distinto al del libro"', '"El costo no es el del libro"', false],
];
const correr = (g) => {
  try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${g}]`)) ?? ''; return [!!l, l]; }
};
console.log('\nEl guardián driveConciliado caza cada defecto');
for (const [forma, f, a, b, debeCaer] of casos) {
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
