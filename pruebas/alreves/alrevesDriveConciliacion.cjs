// Prueba al revés del encargo 9dd-9 (13 dic; BN; plan docs/diseno/plan/doordash-drive.md §4.9): LA CONCILIACIÓN DIARIA con DoorDash Drive. Cada caso siembra
// un defecto de la clase y el guardián driveConciliado lo caza ([driveConciliado] en la salida); los controles no caen; cada archivo se restaura siempre y los
// guardianes quedan limpios. Las familias:
//   · LO CONCILIADO SE PUEDE CAMBIAR: una tabla de la conciliación editable, sin truncate, filas del reporte duplicables, la corrida sin su cuenta.
//   · LA SEGUNDA FIRMA SE SALTA: la misma persona cierra la grande, el tope fijo, sin candado.
//   · LA DIFERENCIA SE PIERDE: sin la entrega del reporte sin libro, sin la del libro sin reporte, el recobro sin la propina, la entregada sin su cierre,
//     sin la alerta, sin el cierre solo, la corrida fuera del barrido.
//   · (Revisión de Fable) LO QUE CAMBIA SE PIERDE: la cerrada que cambia de monto no se reabre (ni su alerta), la firma no mira el monto vigente, una sola
//     clase por entrega, el ajuste del libro no cuenta, el reporte corregido se descarta, el CSV tapa a la API, lo anulado cuenta, un CSV cierra lo grande,
//     una carga no vuelve a correr el día de aceptación, el barrido no mira los asientos nuevos, la Reporting API sin su corte, sin retomar ni esperar.
//   · (Re-revisión) UN CSV ENCOGE LO GRANDE, lo solo-CSV pesa sobre la API, la versión vigente mira solo el día, otro día cuenta como corrección, un día
//     que falla detiene a los demás, la API rechaza a un día de lo pedido, sin índice ni segunda vuelta del reporte.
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
const DAL = 'apps/web/lib/dinero-alertas.ts', DP = 'apps/web/lib/drive-proveedor.ts';
const G = 'driveConciliado';
const casos = [
  // [qué se siembra, archivo, texto a cambiar, por qué, debe caer]
  // Lo conciliado se puede cambiar.
  ['las diferencias se pueden editar', M, 'create trigger drive_reconciliation_diffs_inmutable before update or delete on drive_reconciliation_diffs', 'create trigger drive_reconciliation_diffs_inmutable before delete on drive_reconciliation_diffs', true],
  ['las filas del reporte se pueden vaciar (truncate)', M, 'create trigger drive_report_rows_sin_truncate before truncate on drive_report_rows for each statement', 'create trigger drive_report_rows_sin_truncate before insert on drive_report_rows for each statement', true],
  ['cargar dos veces duplica (sin la llave del contenido)', M, '  unique (dd_id, line_type, external_delivery_id, report_day, fee_cents, tip_cents, refund_cents, adjustment_cents)', '  check (dd_id <> \'\')', true],
  ['los enlaces de las cargas se pueden borrar', M, 'create trigger drive_report_links_inmutable before update or delete on drive_report_links', 'create trigger drive_report_links_inmutable before update on drive_report_links', true],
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
  ['la diferencia sin su alerta (quitada)', C, 'await al.driveReconAbiertaEnTx(c, `drive:${llaveDif(d)}`', 'await Promise.resolve(`drive:${llaveDif(d)}`', true],
  ['la que ya no se ve no se cierra sola', C, 'await al.driveReconSolaEnTx(c, `drive:${key}`', 'await Promise.resolve(`drive:${key}`', true],
  // A1 · una cerrada que cambia de monto sigue cerrada.
  ['la corrida no reabre la que cambió de monto', C, 'where drive_dif_reabrir_sola($1::date, $2, x.k)', 'where x.k is not null', true],
  ['reabrir sola aunque el monto no cambió (o nunca)', M, 'or ult.diff_cents = dif then return false; end if;', 'or true then return false; end if;', true],
  ['la alerta resuelta no se reabre (solo on conflict do nothing)', DAL, 'if (ult !== "resuelta_sola" && ult !== "resuelta") return null;', 'if (ult !== "resuelta_sola") return null;', true],
  ['la segunda firma no mira el monto vigente', M, 'or ult.diff_cents is distinct from dif or cuenta_que_queda', 'or cuenta_que_queda', true],
  ['una nota firma cualquier monto', M, 'elsif new.diff_cents is distinct from dif then', 'elsif false then', true],
  ['una nota sin persona de cualquiera', M, "check ((action = 'reopened_auto') = (staff_id is null))", "check (action <> 'explained' or staff_id is not null)", true],
  // A2 · una sola clase por entrega.
  ['la cadena else-if: una sola clase por entrega', K, 'if (en.propina !== r.tip) d("tip", en.propina, r.tip);\n      if (en.costo - en.credito', 'if (en.propina !== r.tip) d("tip", en.propina, r.tip);\n      else if (en.costo - en.credito', true],
  ['el ajuste no es su componente', K, '      if (en.ajuste !== r.ajuste) d("ajuste", en.ajuste, r.ajuste);\n', '', true],
  ['el ajuste del libro no cuenta en el neto', K, 'l.costo + l.propina - l.credito + l.ajuste;', 'l.costo + l.propina - l.credito;', true],
  // A3 · el reporte corregido se pierde.
  ['una fila corregida se descarta en silencio', M, '  -- La entrega la pone la base (nunca quien carga)', '  if exists (select 1 from drive_report_rows x where x.dd_id = new.dd_id and x.line_type = new.line_type) then return null; end if;\n  -- La entrega la pone la base (nunca quien carga)', true],
  ['sin la diferencia del reporte corregido', K, 'if (r && r.corregidas > 0) d("reporte_corregido", r.antes, r.ahora);', '', true],
  ['el CSV tapa a la API', C, 'order by v.cuenta desc, v.api desc, v.ult desc, v.id desc', 'order by v.cuenta desc, v.ult desc, v.id desc', true],
  ['lo de una carga anulada sigue contando', C, 'where k.row_id = r.id and not drive_carga_anulada(u.id)) x', 'where k.row_id = r.id) x', true],
  ['el id de la entrega como id de la transacción', K, 'id: ["transaction_id", "transaction_uuid"],', 'id: ["transaction_id", "delivery_uuid"],', true],
  // A4 · un CSV cierra lo grande con una firma.
  ['un CSV hace desaparecer una grande sin arrastrarla', C, 'if (p.carried || (t && t > prev.fin) || fuera.has(p.externo)) {', 'if (p.carried || fuera.has(p.externo)) {', true],
  ['la misma persona anula el CSV', M, "elsif new.action = 'annulled' and cuenta_que_queda(ult.staff_id) = cuenta_que_queda(new.staff_id) then", "elsif new.action = 'annulled' and false then", true],
  // A5 · la ventana.
  ['la carga no vuelve a correr el día de aceptación', C, '...(await diasConDrive(k.desde, k.hasta, k.ciudades)), ...k.tocados]', '...(await diasConDrive(k.desde, k.hasta, k.ciudades))]', true],
  ['el barrido no mira los asientos nuevos del libro', C, "from drive_ledger l join drive_deliveries d on d.id = l.delivery_id", "from drive_deliveries d join drive_ledger l on false", true],
  // A6 · la Reporting API.
  ['los reportes por el corte del despacho', DP, '}, { corte: "doordash_reportes" });\n  if (!p.ok) return p;', '});\n  if (!p.ok) return p;', true],
  ['un pedido nuevo cada vuelta (sin retomar su report_id)', C, 'let rid = p.rid;', 'let rid: string | null = null;', true],
  ['sin espera creciente', C, 'power(2, least(attempts, 10))', '1', true],
  ['el reporte se baja sin tope', DP, 'if (n > REPORTE_MAX_BYTES) {', 'if (n < 0) {', true],
  // Re-revisión de Fable (N1-N5 y el borde de A3).
  ['N1 · un CSV encoge una grande y no se arrastra (basta con que siga)', C, '        if (cur && Math.abs(p.dif) - Math.abs(cur.dif) <= tope) continue;', '        if (cur) continue;', true],
  ['N1 · la encogida se arrastra pero queda también la de ahora', C, '          if (cur) quitar.add(p.key);', '', true],
  ['N1 · con la API cubriendo el día, lo solo-CSV cuenta igual', C, '     select y.e as externo, count(*) filter (where y.n = 1 and y.cuenta)::int as filas,', '     select y.e as externo, count(*) filter (where y.n = 1)::int as filas,', true],
  // H1 · lo solo-CSV en un día de la API no se descarta en silencio, y lo que desaparece con ello se arrastra.
  ['H1 · lo solo-CSV se descarta sin diferencia', K, '    if (sc !== undefined && sc !== 0) d("solo_en_csv", 0, sc);', '', true],
  ['H1 · la entrega fuera del libro con solo CSV no se ve', K, '  for (const ext of [...new Set([...L.keys(), ...R.keys(), ...S.keys()])].sort()) {', '  for (const ext of [...new Set([...L.keys(), ...R.keys()])].sort()) {', true],
  ['H1 · la base no admite la clase', M, "'reporte_corregido', 'solo_en_csv')", "'reporte_corregido')", true],
  ['H1 · lo que desaparece al llegar la API no se arrastra', C, 'if (p.carried || (t && t > prev.fin) || fuera.has(p.externo)) {', 'if (p.carried || (t && t > prev.fin)) {', true],
  ['H1 · no se cuentan las filas de CSV que dejaron de contar', C, 'count(*) filter (where not y.cuenta)::int as "csvFuera"', '0::int as "csvFuera"', true],
  ['A3 · la versión vigente solo entre las filas del día', C, 'from drive_report_rows w where w.external_delivery_id = any($1::text[])),', 'from drive_report_rows w where w.external_delivery_id = any($1::text[]) and w.report_day = $2::date),', true],
  ['N2 · otro día con los mismos montos cuenta como corregido', C, 'min(o.n) filter (where (o.f, o.t, o.rf, o.a) is distinct from (o.f1, o.t1, o.rf1, o.a1))', 'min(o.n) filter (where o.n > 1)', true],
  ['N3 · un día que falla detiene el barrido', C, '  await B.cada(tocan, (x) => `${x.ciudad} ${x.dia}`, async (x) => {', '  await (async (_l: Tocado[], _k: unknown, f: (x: Tocado) => Promise<void>) => { for (const x of tocan) await f(x); })(tocan, 0, async (x) => {', true],
  ['N3 · el barrido no dice cuáles fallaron', C, '  B.fin();\n  return out.join', '  return out.join', true],
  ['N3 · un día que falla detiene la subida', C, '    try { difs += (await conciliarDriveDia(x.dia, x.ciudad, quien)).diferencias; } catch (e) {\n      fallidos.push(`${x.ciudad} ${x.dia}`);', '    try { difs += (await conciliarDriveDia(x.dia, x.ciudad, quien)).diferencias; } catch (e) {\n      throw e;', true],
  ['N4 · la API rechaza una fila a un día de lo pedido', K, 'dia < masDias(o.rango.desde, -1) || dia > masDias(o.rango.hasta, 1)', 'dia < o.rango.desde || dia > o.rango.hasta', true],
  ['N4 · la base rechaza la fila de la API a un día de lo pedido', M, "  if not exists (select 1 from drive_report_uploads u where u.id = new.upload_id\n                   and new.report_day between u.day_from - (u.source <> 'csv')::int and u.day_to + (u.source <> 'csv')::int) then", "  if not exists (select 1 from drive_report_uploads u where u.id = new.upload_id\n                   and new.report_day between u.day_from and u.day_to) then", true],
  ['N5 · los enlaces sin índice por fecha', M, 'create index if not exists drive_report_links_creado on drive_report_links (created_at);', '', true],
  ['N5 · un día listo nunca se vuelve a pedir', C, "where report_day = $1::date and status = 'lista' and rounds = 1 and updated_at < now() - interval '48 hours'", "where report_day = $1::date and status = 'lista' and rounds = 1 and false", true],
  ['la conciliación fuera del barrido', B, '["driveConciliacion", async () => (await import("./drive-conciliacion")).conciliarDriveAyer()],', '', true],
  // Alguien más escribe o habla.
  ['otro archivo escribe las diferencias', DA, 'export async function ciudadesDrive(', "export const marcar = (id: string) => db().query(`update drive_reconciliation_diffs set diff_cents = 0 where id = $1`, [id]);\nexport async function ciudadesDrive(", true],
  ['otro archivo habla con la Reporting API', DA, 'export async function ciudadesDrive(', 'export const URL_REPORTES = "/dataexchange/v1/reports";\nexport async function ciudadesDrive(', true],
  ['el reporte se carga sin validar', C, '  const L = leerReporteDrive(texto, ', '  const L = leerSinValidar(texto, ', true],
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
