// Prueba al revés del guardián dineroDeLaSilla (24 dic, S-105: el depósito de una silla rentada es de quien la renta).
// Se inyecta el defecto, el guardián debe fallar con SU mensaje ([dineroDeLaSilla]); se restaura.
const ENT = require('../lib/entorno.cjs'); // rutas del repo, salida y secretos de la corrida (nunca en el repo)
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'dineroDeLaSilla', L = 'apps/web/lib/', P = 'apps/web/app/panel/', M = 'packages/db/migrations/0624_aviso_disputa_de_cita.sql';
const casos = [
  [G, L + 'dinero-silla.ts', "case when ${m}.kind = 'renter' then 'silla' end, ", ''],
  [G, L + 'dinero-silla.ts', "jsonb_build_object('nombre',", "jsonb_build_object('uid', ${m}.user_id, 'nombre',"],
  [G, L + 'cobros.ts', '>= w.ini and p.transfer_group is null and not ${PAGO_DE_SILLA("p.operation_id")}', '>= w.ini and p.transfer_group is null'],
  [G, L + 'cobros.ts', ' and p.transfer_group is null and not ${PAGO_DE_SILLA("p.operation_id")}\n', ' and p.transfer_group is null\n'],
  [G, L + 'cobros.ts', 'comision: ajena ? 0 : r.comision', 'comision: r.comision'],
  [G, L + 'cobros.ts', 'tarjeta: !ajena && r.brand', 'tarjeta: r.brand'],
  [G, L + 'cobros.ts', 'disputa: ajena ? null : r.disputa', 'disputa: r.disputa'],
  [G, P + '[id]/[[...r]]/page.tsx', 'cobrosPanel(d.id, acc.yo.id)', 'cobrosPanel(d.id)'],
  [G, P + 'Cobros.tsx', 'appointment: { t: ["Cita", "Booking"], det: "cita" }', 'appointment: { t: ["Cita", "Booking"], det: "ped" }'],
  [G, P + 'Cobros.tsx', 'p.silla && !p.silla.mia ?', 'false ?'],
  [G, L + 'citas-panel.ts', 'dep: r.dep, silla: r.silla,', 'dep: r.dep, silla: null,'],
  [G, P + 'Citas.tsx', '    ...notaSilla(c, x),\n', ''],
  [G, P + 'Citas.tsx', 't: deOtra(x) ? E2(`Si no llega,', 't: false ? E2(`Si no llega,'],
  [G, L + 'disputas.ts', 'if (!x.silla) return A.avisarNegocio(', 'if (x) return A.avisarNegocio('],
  [G, L + 'disputas.ts', 'left join business_members m on m.id = coalesce(o.member_id, (select z.de_member from cita_relevos z where z.operation_id = o.id order by z.id desc limit 1))', 'left join business_members m on m.id = o.member_id'],
  [G, L + 'disputas.ts', 'const tpl = x.neutro ? neutro : siempre', 'const tpl = siempre'],
  [G, L + 'disputas.ts', 'hoy?det=cita:${x.num}`', 'hoy?det=ped:${x.num}`'],
  [G, L + 'disputas.ts', 'CITA_FIN, { resultado }, `disputa-fin-', 'CITA_ABRE, { resultado }, `disputa-fin-'],
  [G, M, 'el cobro de la cita #{num}', 'el cobro del pedido #{num}'],
  [G, M, 'Hay un cobro en disputa con el banco.', 'Hay un cobro de {monto} en disputa con el banco.'],
  [G, L + 'admin-dinero.ts', "created_at > now() - interval '90 days' and not ${PAGO_DE_SILLA(\"p.operation_id\")}`", "created_at > now() - interval '90 days'`"],
  [G, L + 'admin-dinero.ts', "interval '50 days' and not ${PAGO_DE_SILLA(\"p.operation_id\")}", "interval '50 days'"],
  [G, L + 'admin-dinero.ts', "case when ${EN_SILLA(\"o\", \"m\")} then coalesce(m.display_name, '—') end as silla", 'null as silla'],
  [G, L + 'datos/exportar.ts', ' and not ${PAGO_DE_SILLA("p.operation_id")}', ''],
  [G, L + 'datos/exportar.ts', ' filter (where (${EN_SILLA("o", "m")}) is not true)', ''],
  [G, L + 'datos/exportar.ts', 'end as cobra_quien_renta_silla', 'end as otra'],
];
let bien = 0, total = 0;
const correr = (g) => {
  try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${g}]`)) ?? ''; return [!!l, l]; }
};
const informe = (g, que, [falla, out]) => { total++; console.log(`  ${falla ? '✓' : '✗'} ${g} al revés (${que})${out ? ' → ' + out.trim().slice(0, 170) : ''}`); if (falla) bien++; };
for (const [g, f, a, b] of casos) {
  const ruta = path.join(R, f);
  if (!fs.existsSync(ruta)) { total++; console.log(`  ✗ ${g}: no existe ${f}`); continue; }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ ${g}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(g); } finally { fs.writeFileSync(ruta, orig); }
  informe(g, `${f.split('/').pop()}: ${a.trim().slice(0, 50)}`, r);
}
let limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== total || !limpio) process.exit(1);
