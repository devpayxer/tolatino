// Prueba al revés de tarjetaDepende (23 dic, POR-2, dinero; guardianes/fragmentos/tarjeta-depende.mjs): un defecto por regla; el guardián tiene que fallar con SU mensaje; se
// restaura y al final todo queda limpio. Solo textos (sin base). Lo que pasa de verdad: pruebas/e2e/tarjeta-depende.cjs y tarjeta-depende-pantalla.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'tarjetaDepende', L = 'apps/web/lib/', T = L + 'tarjeta-depende.ts', A = 'apps/web/app/(app)/pago/acciones.ts', M = 'packages/db/migrations/';
// [archivo, texto (una vez), defecto, mensaje que tiene que salir]
const casos = [
  [M + '1176_mandao_semana_tarjeta.sql', null, '\nalter table layaways add column if not exists card_pm text;\n', 'layaways.card_pm guarda una tarjeta y no está clasificada'],
  [M + '1177_tarjeta_desligar.sql', null, '\ncreate table if not exists zz_alreves (\n  id bigint primary key,\n  payment_method text\n);\n', 'zz_alreves.payment_method guarda una tarjeta y no está clasificada'],
  [T, "s.card_pm = $2 and s.status in ('trial', 'active', 'canceling', 'past_due') order by", "s.card_pm = $2 and s.status in ('active') order by", 'queDependeDe no mira subscriptions.card_pm'],
  [T, "s.payment_method = $2 and s.status in ('active', 'paused')", "s.payment_method = $2 and s.status = 'active'", 'queDependeDe no mira plan_subscriptions.payment_method'],
  [T, 'coalesce(r.pm, m.pm) = $2', 'r.pm = $2', 'queDependeDe no mira mandao_recurrences.pm'],
  [T, 'from subscription_charges k where k.pm = $2', 'from subscription_charges k where false', 'queDependeDe no mira subscription_charges.pm'],
  [T, "m.status = 'active' order by m.id for update`", "m.status = 'active'`", 'en ese orden'],
  [T, 'if (queda && !T.some((x) => x.pm === queda)) return { ok: false, msg: OTRA_YA_NO };', '', 'en ese orden'],
  [T, 'await quitarLaTarjeta(uid, de, a);', 'await quitarLaTarjeta(uid, de);', 'la elegida tiene que seguir guardada'],
  [T, 'if (depende.length) return { ok: false', 'if (depende.length > 99) return { ok: false', 'en ese orden'],
  [T, "detach_due_at = case when $2::boolean then now() + interval '2 minutes' end, ", '', 'queda anotada al marcarla'],
  [L + 'barrido.ts', 'barrerDesligues()', 'Promise.resolve()', 'lo retoma el barrido'],
  [A, 'return quitarLaTarjeta(u.id, pm);', 'await qAcceso({ usuario: u.id }, `update payment_methods set is_default = false where stripe_pm_id = $1`, [pm]); return { ok: true };', 'quitarTarjeta quita por lib/tarjeta-depende.ts'],
  [A, 'return quitarLaTarjeta(u.id, pm);', "await qAcceso({ usuario: u.id }, `update payment_methods set status = 'removed' where stripe_pm_id = $1`, [pm]); return quitarLaTarjeta(u.id, pm);", 'solo quitarLaTarjeta'],
  [L + 'planes.ts', 'const fj = await fijarTarjeta(c, userId, f.pm);', 'const fj = await tarjetaParaCobrar(userId, f.pm);', 'empezarPlan guarda una tarjeta para cobrarla después sin tomarla antes'],
  [L + 'mandao-cliente.ts', 'if (!fj.ok) throw new TarjetaFuera', 'if (!fj.ok) console.error("x"); if (false) throw new TarjetaFuera', 'tomarTarjeta deshace el Mandao'],
  [L + 'tarjeta-viva.ts', 'for share`', '`', 'fijarTarjeta toma la fila'],
  [T, 'planCliente(uid, d.ref, "tarjeta", a, true)', 'planCliente(uid, d.ref, "tarjeta", a)', 'no lo reanuda ni cobra hoy'],
  [L + 'suscripcion.ts', 'update subscriptions set card_pm = $2, updated_at = now() where business_id = $1`', "update subscriptions set card_pm = $2, status = 'active', updated_at = now() where business_id = $1`", 'no decide seguir'],
  [L + 'planes.ts', 'unaVez = u.pausa ? `plan_sin_tarjeta:${y.ref}:pausa:${id}` : ', 'unaVez = ', 'avisa ese día a las dos partes'],
  [L + 'planes.ts', 'sigue: u.pausa ? SIGUE_PAUSA : SIGUE_SIN_TARJETA', 'sigue: SIGUE_SIN_TARJETA', 'avisa ese día a las dos partes'],
  [L + 'planes.ts', 'tpl: u.pausa ? "biz_plan_sin_tarjeta_pausa" : "biz_plan_sin_tarjeta"', 'tpl: "biz_plan_sin_tarjeta"', 'avisa ese día a las dos partes'],
];
let bien = 0;
for (const [f, a, b, msg] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'), n = a === null ? 1 : orig.split(a).length - 1;
  if (n !== 1) { console.log(`  ✗ el lugar a cambiar aparece ${n} veces en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, a === null ? orig + b : orig.replace(a, () => b));
  let l = [];
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { l = String(e.stderr).split('\n').filter((x) => x.includes(`[${G}]`)); } finally { fs.writeFileSync(ruta, orig); }
  const suya = l.some((x) => x.includes(msg)); if (suya) bien++;
  console.log(`  ${suya ? '✓' : '✗'} ${msg}${suya ? '' : ` → ${l[0] ? 'otro mensaje: ' + l[0].trim().slice(0, 220) : 'el guardián no falló'}`}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
