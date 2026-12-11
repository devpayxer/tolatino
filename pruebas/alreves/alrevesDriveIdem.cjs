// Prueba al revés de driveIdempotente (9dd-3 · plan doordash-drive.md §3): «Mandar» a DoorDash es idempotente (50 a la vez → UNA entrega): el pedido
// bloqueado en una transacción, la viva devuelta, el índice único de la base con la misma lista que el despacho, nada de cotizar dentro de la transacción.
// Cada caso mete el defecto y el guardián tiene que fallar con SU mensaje; después se restaura y los guardianes quedan limpios. De punta a punta: dlv9dd3.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'driveIdempotente';
const DD = 'apps/web/lib/drive-despacho.ts', MIG = 'packages/db/migrations/0427_drive_despacho.sql';
let bien = 0, total = 0;
const caso = (ok, que, extra = '') => { total++; if (ok) bien++; console.log(`  ${ok ? '✓' : '✗'} ${que}${extra ? ' → ' + extra : ''}`); };
const casos = [
  [G, DD, '    await c.query(`select id from operations where id = $1::bigint for update`, [opId]);\n', '', 'el pedido se bloquea (for update)'],
  [G, DD, '    if (viva) return { ya: true as const, id: viva.id, status: viva.status };\n', '', 'si ya hay una entrega viva, devuelve ESA'],
  [G, DD, '  const p = await tx(async (c) => {\n    await c.query(`select id from operations', '  const p = await (async (c: PoolClient) => {\n    await c.query(`select id from operations', 'van en UNA transacción'],
  [G, DD, '    const ok = await driveSePuede(c, opId);\n', '    const ok = await driveSePuede(c, opId);\n    await cotizarDrive(null as never);\n', 'mandarDrive no cotiza dentro'],
  [G, DD, "const VIVO = `status not in ('delivered', 'returned', 'cancelled', 'quote_rejected')`;", "const VIVO = `status not in ('delivered', 'returned', 'cancelled', 'quote_rejected', 'picked_up')`;", 'VIVO del despacho'],
  [G, MIG, '-- 0427', '-- 0427\ndrop index if exists drive_deliveries_un_vivo;', 'una migración quita drive_deliveries_un_vivo'],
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
