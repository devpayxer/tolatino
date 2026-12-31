// Prueba al revés de depositoDelBanco (Seguridad · S-133; guardianes/fragmentos/deposito-que-devolvio-el-banco.mjs): un defecto por regla; el guardián tiene que fallar con SU mensaje.
// Solo textos (sin base). Lo que pasa de verdad: pruebas/e2e/deposito-del-banco.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'depositoDelBanco', M = 'packages/db/migrations/1373_deposito_que_devolvio_el_banco.sql', E = 'apps/web/lib/estimados.ts', DB = 'apps/web/lib/cita-cuenta-db.ts';
const casos = [
  [M, '- coalesce(cita_banco(p_op), 0))::integer', ')::integer', 'cita_deposito cuenta como pagado'],
  [M, 'select sum(least(cobro_al_banco(p.id),', 'select sum(0 * p.id)', 'no mira las disputas perdidas'],
  [M, "coalesce((o.details->>'depBanco')::int, 0) else 0 end", "0 else 0 end", 'no se queda con lo anotado'],
  [M, "jsonb_build_object('depBanco', v)", "jsonb_build_object('depOtro', v)", 'al terminar no se anota'],
  [M, "new.status = 'done' and old.status", "new.status = 'done' and new.details->>'rubro' = 'auto' and old.status", 'el disparador del cierre no está'],
  [E, 'select cita_banco($1::bigint) as n', 'select 0 * $1::bigint as n', 'no pregunta a la base'],
  [E, 'n + p.amount - p.refunded, 0) - banco);', 'n + p.amount - p.refunded, 0));', 'cuentan como pagado lo que el banco'],
  [E, 'greatest(0, o.surplus_cents - ${PERDIDO})', 'greatest(0, o.surplus_cents)', 'promete devolver'],
  ['apps/web/lib/cuenta-cita.ts', 'Math.min(x.vivo,', 'Math.max(0,', 'más de lo que aprobó'],
  [DB, 'coalesce(cita_banco(o.id), 0) as banco', '0 as banco', 'no dice lo que devolvió el banco'],
  [DB, 'x.dep_cobrado - x.deposito - x.banco as despues', 'x.dep_cobrado - x.deposito as despues', 'esconde una devolución'],
  ['apps/web/lib/cita-cuenta.ts', 'if (q.banco) return `', 'if (q.despues) return `', 'por qué el depósito ya no se descuenta'],
  ['apps/web/app/(app)/cita/[num]/EstimadoCliente.tsx', '{bancoL && !cuentaTxt(es, q) && <div', '{!bancoL && <div', 'por qué el total va sin descuento'],
  ['apps/web/app/(app)/cita/[num]/limpio/Estimado.tsx', '{T.bancoL && !cuentaTxt(es, p.cuenta) && <p', '{!T.bancoL && <p', 'la hoja nueva del estimado'],
  ['apps/web/app/panel/Estimado.tsx', '...(d.banco ? [{ k: E2(', '...(d.dep ? [{ k: E2(', 'el negocio no ve en el estimado'],
  [M, "p.kind = 'deposit' and p.status in ('captured', 'partially_refunded', 'refunded')), 0)", "p.status in ('captured', 'partially_refunded', 'refunded')), 0)", 'no mira las disputas perdidas'],
  [M, 'select tolatino_privilegios();', 'drop trigger operations_dep_banco on operations;', 'apaga el disparador'],
  ['apps/web/app/(app)/cita/[num]/Estado.tsx', '!!c.dep && !(q?.banco && !q.deposito)', '!!c.dep', 'se resta un depósito'],
  ['apps/web/app/(app)/cita/[num]/Estado.tsx', '? 0 : q?.deposito ?? c.dep;', '? 0 : c.dep;', 'se resta un depósito'],
  ['apps/web/app/panel/Citas.tsx', '!porQue && !x.cuenta?.banco && (x', '!porQue && (x', 'está pagado el depósito'],
  [M, 'sum(least(cobro_al_banco(p.id), greatest(0, p.amount_cents - p.refunded_cents)))', 'sum(cobro_al_banco(p.id))', 'no mira las disputas perdidas'],
  ['apps/web/lib/admin-tx.ts', 'greatest(0, coalesce(o.surplus_cents, 0) - coalesce((select sum(cobro_al_banco(p5.id))', 'greatest(0, coalesce(o.surplus_cents, 0) - coalesce((select 0 * sum(cobro_al_banco(p5.id))', 'sobrante por volver'],
  ['apps/web/lib/admin-tx.ts', '0)::int else 0 end)::int as "sobra"', '0)::int * 0 else 0 end)::int as "sobra"', 'lo que ya había vuelto'],
  [M, '-- Vuelta atrás:', '-- Para volver atrás:', null],
];
let bien = 0;
for (const [f, a, b, msg] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'), n = orig.split(a).length - 1;
  if (n !== 1) { console.log(`  ✗ el lugar a cambiar aparece ${n} veces en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let l = [];
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { l = String(e.stderr).split('\n').filter((x) => x.includes(`[${G}]`)); } finally { fs.writeFileSync(ruta, orig); }
  const suya = msg === null ? l.length === 0 : l.some((x) => x.includes(msg)); if (suya) bien++;
  console.log(`  ${suya ? '✓' : '✗'} ${msg ?? 'control: no cae'}${suya ? '' : ` → ${l[0] ? 'otro mensaje: ' + l[0].trim().slice(0, 200) : 'el guardián no falló'}`}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
