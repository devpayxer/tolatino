// Prueba al revés de purgaEsperaDevolucion (24 dic, S-115; guardianes/fragmentos/purga-espera-devolucion.mjs): un defecto por regla; el guardián tiene que fallar con SU mensaje; se
// restaura y al final todo queda limpio. Solo textos (sin base). De punta a punta: pruebas/e2e/purga-devolucion.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'purgaEsperaDevolucion', M = 'packages/db/migrations/1174_devolucion_antes_de_soltar_el_telefono.sql', M2 = 'packages/db/migrations/1343_dinero_por_pagar_espera.sql', P = 'apps/web/lib/datos/purgar.ts', C = 'apps/web/lib/cuenta.ts';
// [archivo, texto (una vez), defecto, mensaje que tiene que salir]
const casos = [
  [M, 'users_purga_devolucion() from public;', 'users_purga_devolucion() from tolatino_app;', 'sin permiso para public'],
  [M2, 'then new.phone := old.phone; end if;', 'then new.phone := old.phone; new.email := old.email; end if;', 'conserva solo el teléfono'],
  [M2, 'if cuenta_con_dinero(old.id) then', 'if true then', 'solo con un dinero sin terminar'],
  [M2, 'cuenta_por_pagar(uuid), cuenta_con_dinero(uuid), users', 'cuenta_con_dinero(uuid), users', 'lo que espera por pagar corre como su dueño'],
  [M2, ' and cuenta_por_pagar(p_user) > 0)', ' and false)', 'por lo que se le va a pagar'],
  [M2, 'array(select f.id from fusionadas_en(p_user) f) || p_user', 'array[p_user]', 'por pagar: cuenta también lo de sus cuentas fusionadas'],
  [M2, 'from driver_payouts y where', 'from (select * from driver_payouts where false) y where', 'no mira «driver_payouts»'],
  [M2, 'from business_referrals r where', 'from business_referrals r join users u on true where', 'no mira «business_referrals»'],
  [M2, " in ('resuelta', 'resuelta_a_mano'))", " in ('ninguna'))", 'el equipo puede cerrar la espera de un pago'],
  [P, 'await B.uno("porPagar", () => avisarPorPagar());', '', 'a los 14 días de esperar un pago'],
  [M, "a.kind = 'extra_refund_stuck' and p_tabla", "a.kind = 'refund_stuck' and p_tabla", 'mira su propia alerta (extra_refund_stuck)'],
  [M, '|revisada:|', '|', 'la alerta «revisada:» no está en dinero_alerta_de'],
  [M, '|tope|alc-vuelta)', '|alc-vuelta)', 'la alerta «tope:» no está en dinero_alerta_de'],
  [M, "a.subject_id = 'deuda:' || d.id and not", "a.subject_id = 'deuda:' || d.id and", 'una deuda que el equipo cerró'],
  [P, ' and cuenta_por_pagar(u.id) > 0', '', 'filtra lo que se debe antes de cortar'],
  [M, '\n      or devolucion_solo_en_alerta(ids);', ';', 'solo quedó en una alerta abierta también cuenta'],
  [M, "g.amount_cents >= r.amount_cents and g.status in ('pending', 'done')", "g.status in ('pending', 'done')", 'si es por lo mismo o más'],
  [M, "when (current_setting('tl.purga', true) = 'si' and old.phone", 'when (old.phone', 'mira solo la purga'],
  [M, 'array(select f.id from fusionadas_en(p_user) f) || p_user', 'array[p_user]', 'sus cuentas fusionadas'],
  [M, 'join refund_dues d on', 'join operation_events d on', 'no mira «refund_dues»'],
  [M, 'join leg_charge_refunds r on', 'join leg_charges r on', 'no mira «leg_charge_refunds»'],
  [M, "(r.status = 'pending' or (r.status = 'failed' and not exists (select 1 from refunds g", "(r.status = 'pending' or (r.status = 'done' and not exists (select 1 from refunds g", 'fallida sin resolver cuenta'],
  [M, " and p_desde > now() - interval '90 days'", '', 'nunca guarda el teléfono para siempre'],
  ['apps/web/lib/avisos.ts', "case when u.status <> 'deleted' then u.phone end as phone", 'u.phone', 'no le salen SMS'],
  [P, ' and cuenta_con_dinero(u.id))', ')', 'una vez al día'],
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
