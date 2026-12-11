// Prueba al revés del guardián evtPagoPorNoche (OP1 · A, 11 dic): el día de pago de una fecha de evento cuenta por su NOCHE (antes de las 6 a. m. es la
// noche anterior, evt_noche_de de 0396). Cada caso pone el defecto (la base o el panel vuelven al día del fin a secas, o el corte deja de ser a las 6);
// el guardián debe fallar con SU renglón; se restaura.
const { execSync } = require('child_process');
const fs = require('fs'), path = require('path');
const R = path.resolve(__dirname, '..', '..');
const G = 'evtPagoPorNoche';
const M = 'packages/db/migrations/0396_evt_pago_por_noche.sql';
const casos = [
  // la base vuelve a poner pay_on con el día del fin (la migración deja la línea vieja)
  [M, "execute replace(f, 'new.pay_on := evt_pago_dia((d.ends_at at time zone tz)::date);', 'new.pay_on := evt_pago_dia(evt_noche_de(d.ends_at, tz));');",
      "execute replace(f, 'new.pay_on := evt_pago_dia(evt_noche_de(d.ends_at, tz));', 'new.pay_on := evt_pago_dia((d.ends_at at time zone tz)::date);');"],
  // el corte de la noche ya no es a las 6 a. m.
  [M, "select ((fin at time zone tz) - interval '6 hours')::date", "select (fin at time zone tz)::date"],
  // una migración posterior escribe la línea de pay_on sin la noche
  ['packages/db/migrations/0399_zz_alreves.sql', null, "create or replace function x() returns trigger language plpgsql as $$ begin new.pay_on := evt_pago_dia((d.ends_at at time zone tz)::date); return new; end $$;\n"],
  // el panel (Eventos y Cobros) muestra el día de pago con el día del fin a secas
  ['apps/web/lib/evt-liquidacion.ts', 'coalesce(s.pay_on, evt_pago_dia(evt_noche_de(d.ends_at, ci.timezone)))', 'coalesce(s.pay_on, evt_pago_dia((d.ends_at at time zone ci.timezone)::date))'],
];
let bien = 0, total = 0;
const correr = (g) => {
  try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${g}]`)) ?? ''; return [!!l, l]; }
};
const informe = (que, [falla, out]) => { total++; console.log(`  ${falla ? '✓' : '✗'} ${G} al revés (${que})${out ? ' → ' + out.trim().slice(0, 170) : ''}`); if (falla) bien++; };
for (const [f, a, b] of casos) {
  const ruta = path.join(R, f);
  if (a === null) {
    // Un archivo NUEVO (una migración posterior): se crea y se quita.
    if (fs.existsSync(ruta)) { total++; console.log(`  ✗ ya existe ${f}`); continue; }
    fs.writeFileSync(ruta, b);
    let r; try { r = correr(G); } finally { fs.unlinkSync(ruta); }
    informe(`${f.split('/').pop()}: nueva`, r);
    continue;
  }
  if (!fs.existsSync(ruta)) { total++; console.log(`  ✗ no existe ${f}`); continue; }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(G); } finally { fs.writeFileSync(ruta, orig); }
  informe(`${f.split('/').pop()}: ${a.slice(0, 40).replace(/\n/g, ' ')}`, r);
}
let limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
