// Prueba al revés del encargo 9w-12n2 (6 dic; restos del dinero del reparto en el Super Admin): el filtro «repartidor» ve también la gateway_review de un pago al
// repartidor, con su índice (alertasDelRepartidorPorIndice); la corrida y los «Cobrar ahora» de un rol de una ciudad usan índices por ciudad y dicen «pago/cobro»
// en singular y plural en los dos idiomas (pagosDelRolPorCiudadConIndice); «Resolver a mano» no se ofrece sobre lo propio (adminAManoNoSobreLoPropio, de 9w-12k2).
// Solo textos (sin base): cada caso siembra el defecto de una clase cazada y su guardián lo caza ([guardián] en la salida); los controles no caen; cada archivo
// se restaura siempre y los guardianes quedan limpios. De punta a punta, en pruebas/e2e/adm9w12n2.cjs.
// Uso: node pruebas/alreves/alreves9w12n2.cjs
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
let bien = 0, total = 0;
const ok = (c, m) => { total++; if (c) { bien++; console.log(`  ✓ ${m}`); } else console.log(`  ✗ ${m}`); };

const E2E = 'pruebas/e2e/adm9w12n2.cjs', DA = 'apps/web/lib/dinero-alertas.ts', MIG = 'packages/db/migrations/0303_indices_cierre_12n2.sql', L = 'apps/web/lib/admin-reparto-9w.ts', T = 'apps/web/app/admin/Reparto9w.tsx';
const casos = [
  // [guardián, qué se siembra, archivo, texto a cambiar, por qué, debe caer]
  ['alertasDelRepartidorPorIndice', 'el filtro reconoce la gateway_review del pago pero el índice no', MIG, "(kind in ('transfer_stuck', 'gateway_review') and subject_id", "(kind = 'transfer_stuck' and subject_id", true],
  ['alertasDelRepartidorPorIndice', 'el índice la reconoce pero el filtro no', DA, "(a.kind in ('transfer_stuck', 'gateway_review') and a.subject_id", "(a.kind = 'transfer_stuck' and a.subject_id", true],
  ['pagosDelRolPorCiudadConIndice', 'el índice de la corrida sin la ciudad', MIG, 'on driver_payouts (city_id, week desc) where kind', 'on driver_payouts (week desc) where kind', true],
  ['pagosDelRolPorCiudadConIndice', 'el índice de los cobros sin la ciudad', MIG, "driver_payouts (city_id, ((created_at", "driver_payouts (((created_at", true],
  ['pagosDelRolPorCiudadConIndice', 'la corrida deja de filtrar por ciudad del rol', L, "p.kind = 'weekly' and ($1::text[] is null or p.city_id = any($1::text[]))", "p.kind = 'weekly' and ($1::text[] is null or true)", true],
  ['pagosDelRolPorCiudadConIndice', 'la fila de la corrida sin plural en inglés', T, 'n1(c.pagos, "payout", "payouts")', '`${c.pagos} pagos`', true],
  ['pagosDelRolPorCiudadConIndice', 'la fila de los cobros sin traducir', T, 'n1(c.cobros, "charge", "charges")', '"cobros"', true],
  ['pagosDelRolPorCiudadConIndice', 'la prueba busca la corrida con un título que no existe (indexOf -1: pasaba sola)', E2E, `t.indexOf(en ? "EVERY MONDAY'S RUN"`, `t.indexOf(en ? "RUN OF EVERY MONDAY"`, true],
  ['pagosDelRolPorCiudadConIndice', 'control: otro comentario en la migración', MIG, 'Solo expande; nada se borra', 'Solo expande; no se borra nada', false],
];
const correr = (G) => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${G}]`)) ?? ''; return [!!l, l]; }
};
function guardianes() {
  console.log('\nCada guardián caza su defecto');
  for (const [G, forma, f, a, b, debeCaer] of casos) {
    const ruta = path.join(R, f);
    const orig = fs.readFileSync(ruta, 'utf8');
    if (!orig.includes(a)) { total++; console.log(`  ✗ ${forma}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
    fs.writeFileSync(ruta, orig.replace(a, () => b));
    let r; try { r = correr(G); } finally { fs.writeFileSync(ruta, orig); }
    ok(r[0] === debeCaer, `${G} ${debeCaer ? 'al revés' : 'no cae'} (${forma}, ${f.split('/').pop()})${r[1] ? ' → ' + r[1].trim().slice(0, 150) : ''}`);
  }
}
guardianes();
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} casos como se esperaba · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== total || !limpio) process.exit(1);
