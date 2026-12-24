// Prueba al revés de purgaEsperaDevolucion (24 dic, S-115; guardianes/fragmentos/purga-espera-devolucion.mjs): un defecto por regla; el guardián tiene que fallar con SU mensaje; se
// restaura y al final todo queda limpio. Solo textos (sin base). De punta a punta: pruebas/e2e/purga-devolucion.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'purgaEsperaDevolucion', M = 'packages/db/migrations/1174_devolucion_antes_de_soltar_el_telefono.sql', P = 'apps/web/lib/datos/purgar.ts', C = 'apps/web/lib/cuenta.ts';
// [archivo, texto (una vez), defecto, mensaje que tiene que salir]
const casos = [
  [M, 'users_purga_devolucion() from public;', 'users_purga_devolucion() from tolatino_app;', 'sin permiso para public'],
  [M, 'then new.phone := old.phone; end if;', 'then new.phone := old.phone; new.email := old.email; end if;', 'conserva solo el teléfono'],
  [M, 'if cuenta_con_devolucion(old.id) then', 'if true then', 'solo con una devolución sin terminar'],
  [M, "when (current_setting('tl.purga', true) = 'si' and old.phone", 'when (old.phone', 'mira solo la purga'],
  [M, 'array(select f.id from fusionadas_en(p_user) f) || p_user', 'array[p_user]', 'sus cuentas fusionadas'],
  [M, 'join refund_dues d on', 'join operation_events d on', 'no mira «refund_dues»'],
  [M, 'join leg_charge_refunds r on', 'join leg_charges r on', 'no mira «leg_charge_refunds»'],
  [M, "(r.status = 'pending' or (r.status = 'failed' and not exists (select 1 from refunds g", "(r.status = 'pending' or (r.status = 'done' and not exists (select 1 from refunds g", 'fallida sin resolver cuenta'],
  [M, " and p_desde > now() - interval '90 days'", '', 'nunca guarda el teléfono para siempre'],
  ['apps/web/lib/avisos.ts', "case when u.status <> 'deleted' then u.phone end as phone", 'u.phone', 'no le salen SMS'],
  [P, ' and cuenta_con_devolucion(u.id))', ')', 'una vez al día'],
  [C, 'detalle: debe\n', 'detalle: false\n', 'se dice por qué'],
  [C, 'if (vencida) {', 'if (vencida && !["suspended", "banned"].includes(user.status)) {', 'sin ofrecer la cuenta suspendida'],
];
let bien = 0;
for (const [f, a, b, msg] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'), n = orig.split(a).length - 1;
  if (n !== 1) { console.log(`  ✗ el lugar a cambiar aparece ${n} veces en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let l = [];
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { l = String(e.stderr).split('\n').filter((x) => x.includes(`[${G}]`)); } finally { fs.writeFileSync(ruta, orig); }
  const suya = l.some((x) => x.includes(msg)); if (suya) bien++;
  console.log(`  ${suya ? '✓' : '✗'} ${msg}${suya ? '' : ` → ${l[0] ? 'otro mensaje: ' + l[0].trim().slice(0, 200) : 'el guardián no falló'}`}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
