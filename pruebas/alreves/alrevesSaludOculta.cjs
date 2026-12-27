// Prueba al revés de saludOculta (24 dic, Doctores · DO-3; guardianes/fragmentos/salud-oculta.mjs): un defecto por regla; el guardián tiene que fallar con SU mensaje; se restaura
// y al final todo queda limpio. Solo textos (sin base). Lo que pasa de verdad: pruebas/e2e/doc-ocultar.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'saludOculta', L = 'apps/web/lib/mi-cuenta.ts', O = ' and not ${OCULTO}', V = 'sin mirar OCULTO';
// [archivo, texto (una vez), defecto, mensaje que tiene que salir]
const casos = [
  [L, "(b.category_id = 'NEG-SALUD' and (select", "(b.category_id = 'NEG-HOGAR' and (select", 'la condición OCULTO mira'],
  [L, `${O} and (o.kind in ('order', 'market_order')`, " and (o.kind in ('order', 'market_order')", V],
  [L, `${O} and o.kind = 'appointment' and`, " and o.kind = 'appointment' and", V],
  [L, `${O} and t.user_unread > 0`, ' and t.user_unread > 0', V],
  [L, `${O} and o.kind in ('table', 'appointment') and (o.status = 'change_proposed'`, " and o.kind in ('table', 'appointment') and (o.status = 'change_proposed'", V],
  [L, `${O} and o.kind in ('table', 'appointment') and o.status = 'pending'`, " and o.kind in ('table', 'appointment') and o.status = 'pending'", V],
  [L, `${O} and o.kind in ('order', 'table', 'appointment') and o.status = 'done'`, " and o.kind in ('order', 'table', 'appointment') and o.status = 'done'", V],
  [L, "select 'salc', '', ''", "select 'salc', b.name, ''", 'lo oculto que espera respuesta sale sin nombre'],
  [L, "select 'salm', '', '', '/cuenta/mensajes'", "select 'salm', '', '', '/cuenta/mensajes/' || t.business_id", 'lo oculto que espera respuesta sale sin nombre'],
  ['apps/web/app/(app)/cuenta/acciones-perfil.ts', 'update users set health_hidden = $2 where id = $1`, [u.id, on === true]', 'update users set health_hidden = $2 where id <> $1`, [u.id, on === true]', 'ocultar lo cambia solo su dueño'],
  [L, `t.holder_user_id = $1${O} and`, 't.holder_user_id = $1 and', V],
  [L, `r.user_id = $1${O} and`, 'r.user_id = $1 and', V],
  ['apps/web/app/(app)/cuenta/acciones-perfil.ts', 'revalidatePath("/cuenta");', '', 'ocultar lo cambia solo su dueño'],
  ['apps/web/lib/datos/fusionar.ts', 'x.id = $1::uuid and x.health_hidden)', 'x.id = $1::uuid and false)', 'si una ocultaba, la que queda también'],
  ['packages/db/mapa-de-datos.json', ', "health_hidden": "false"', '', 'borrar la cuenta apaga'],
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
