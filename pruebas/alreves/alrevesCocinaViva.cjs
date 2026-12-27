// Prueba al revés del guardián cocinaViva (24 dic, C-4a · K1). Se inyecta el defecto, el guardián debe fallar con SU mensaje; se restaura.
const ENT = require('../lib/entorno.cjs');
const { archivoUltimaFn } = require('../lib/ultima-fn.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'cocinaViva', L = 'apps/web/lib/', S = archivoUltimaFn('operations_promesa'), S0 = 'packages/db/migrations/0705_validar_minutos.sql', PM = L + 'pedido-minutos.ts', PE = L + 'pedir.ts', APAGA = ['disable', 'trigger'].join(' '), IX = 'packages/db/migrations/0706_operations_sin_contestar_idx.sql', UNO = '-- migrar: sin transaccion, indice concurrente\n';
const casos = [
  [S, 'if new.promised_at is distinct from old.promised_at then', 'if false then', 'no deja reescribir'],
  [S, 'new.promised_at := null;', '', 'la calcula la base'],
  [S0, 'before update of promised_at on operations', 'before update of stage on operations', 'los dos disparadores'],
  ['packages/db/migrations/0706_operations_sin_contestar_idx.sql', '-- migrar: sin transaccion, indice concurrente\n', '-- migrar: sin transaccion, indice concurrente\ndrop trigger operations_promesa_fija on operations;\n', 'quita el disparador'],
  [IX, UNO, UNO + 'alter table operations ' + APAGA + ' user;\n', 'quita el disparador'],
  [IX, UNO, UNO + 'alter table public.operations ' + APAGA + ' all;\n', 'quita el disparador'],
  [IX, UNO, UNO + 'alter table operations ' + APAGA + ' operations_promesa_nace;\n', 'quita el disparador'],
  [IX, UNO, UNO + 'drop function if exists operations_promesa() cascade;\n', 'borra la función'],
  [IX, UNO, UNO + 'create or replace trigger operations_promesa_fija before update of stage on operations for each row execute function operations_promesa();\n', 'el disparador operations_promesa_fija solo puede ser'],
  [PE, '=> b.auto_accept && b.open && !b.pause_until;', '=> b.auto_accept && b.open;', 'enciendeAuto: solo con'],
  [PE, 'cents: b.auto_max_cents });', 'cents: 1e9 });', 'topeAuto: el monto'],
  [PE, 'auto ? "confirmed" : "pending"', 'ret ? "confirmed" : "pending"', 'nace aceptado solo si'],
  [PE, 'if (ret?.ok && auto) await cobrarOperacion(opId);', 'if (ret?.ok) await cobrarOperacion(opId);', 'se cobra solo lo que se aceptó solo'],
  [PM, 'set extra_min = o.extra_min + $2::int,', 'set extra_min = o.extra_min + $2::int, promised_at = o.ready_at,', 'la app no escribe'],
  [L + 'aceptar-solo.ts', ' || x.sub > x.tope.cents', '', 'un pedido grande'],
  [L + 'aceptar-solo.ts', 'q > x.tope.platos', 'q > 99', 'un pedido grande'],
  [PE, 'const solo = decideAceptarSolo({ enciende: enciendeAuto(b),', 'const solo = decideAceptarSolo({ enciende: b.auto_accept,', 'crearPedido usa'],
  [L + 'pedidos.ts', '    // C-6 · La petición de alergia se contesta con el pedido', '    const yaVa = o.x.auto_accept && o.x.open;\n    // C-6 · La petición de alergia se contesta con el pedido', 'lo decide lib/aceptar-solo.ts'],
  [PM, 'const PROMETE = VIGENTE_SQL;', 'const PROMETE = `o.ready_at`;', 'un botón a la vez'],
  ['apps/web/app/panel/Pedidos.tsx', 'off: c.pending || !h.m || !tOk, onClick: () => { cerrar(); paso(', 'off: c.pending, onClick: () => { cerrar(); paso(', 'no deja rechazar sin motivo'],
  ['apps/web/app/(app)/n/[id]/pagar/Pagar.tsx', 'const auto = decideAceptarSolo(', 'const auto = !!m.estado.auto || !!(', 'la pantalla de pagar'],
  [PM, 'and not o.mayoreo for update`', 'and not o.mayoreo`', 'el candado en su sentencia'],
  [PM, 'if (o.extra + x.min > o.tope) return', 'if (o.extra > o.tope) return', 'el candado en su sentencia'],
  [PM, 'if (!o.aTiempo) return no(', 'if (false) return no(', 'el candado en su sentencia'],
  [PM, 'and ${NO_ENCARGO} and ${A_TIEMPO}`', 'and ${NO_ENCARGO}`', 'no ofrece más minutos'],
  [PM, 'if (r.ok) await avisarMinutos(', 'await avisarMinutos(', 'un aviso por cambio'],
  ['apps/web/app/panel/acciones-pedidos.ts', 'if (mo && !mo.ok) return { ok: false, mensaje: mo.msg };', '', 'el motivo al rechazar es de la lista'],
  [L + 'mercado.ts', 'if (!mo.ok) return mo;', '', 'Mercados: sin un motivo'],
  [L + 'cerrar-hoy.ts', "await c.query(`select pg_advisory_xact_lock(hashtext('pedido:' || $1))`, [negocio]);", '', 'toma el candado'],
  ['apps/web/app/panel/acciones.ts', 'await ponerCierreDeHoy(c, a.negocio.id, !!cerrar);', '', 'usa ponerCierreDeHoy'],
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
