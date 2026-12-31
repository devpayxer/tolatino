// Prueba al revés de avisoNegocioSeFue (23 dic, Hogar H-1b; guardianes/fragmentos/aviso-negocio-se-fue.mjs): un defecto por regla; el guardián tiene que fallar con SU mensaje; se restaura y al
// final todo queda limpio. Solo textos (sin base). Lo que pasa de verdad en el servidor: pruebas/e2e/negocio-se-fue.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'avisoNegocioSeFue', L = 'apps/web/lib/', F = L + 'negocio-se-fue.ts', A = 'apps/web/app/(app)/', U = A + 'NegocioSeFue.tsx', M = 'packages/db/migrations/0591_negocio_se_fue_aviso.sql', N = 'apps/web/app/admin/acciones-negocios.ts';
// [archivo, texto (una vez), defecto, mensaje que tiene que salir]
const casos = [
  [F, ', unaVez: `negocio_se_fue:${x.b}:${x.marca}`', '', 'un aviso por persona y negocio'],
  [F, 'from cosas group by b, u)', 'from cosas group by b, u, numero)', 'un aviso por persona y negocio'],
  [F, ' and a.created_at >= g.ultima)', ' and false)', 'no se repite por lo mismo'],
  [F, '    if ((await db().query<{ v: boolean }>(`select negocio_se_fue($1::text) as v`, [x.b])).rows[0]?.v !== true) return;\n', '', 'se vuelve a mirar si el negocio ya volvió'],
  [M, '"es":"{negocio} no está recibiendo nada nuevo por ahora.', '"es":"{negocio} está suspendido por ahora.', 'el aviso no dice el motivo'],
  [F, '{ negocio: x.nombre }, {', '{ negocio: x.nombre, porque: x.kind }, {', 'solo le llega el nombre del negocio'],
  [F, 'x.neutro ? "sal_negocio_se_fue" : "negocio_se_fue"', '"negocio_se_fue"', 'y al neutro nada'],
  [F, 'negocio_delicado(b.id) as neutro', 'false as neutro', 'sale la versión neutra'],
  [F, 'negocio_delicado(b.id) as neutro', "b.category_id = 'NEG-SALUD' as neutro", 'sale la versión neutra'],
  [F, " or coalesce(o.details->>'neutro' = 'true', false) as neutro", ' as neutro', 'sale la versión neutra'],
  [M, '"es":"Quien te atiende no está', '"es":"{negocio} no está', 'la versión neutra del aviso'],
  [M, "('sal_negocio_se_fue', 'tx', null, false, 'nunca', true, true,", "('sal_negocio_se_fue', 'tx', null, false, 'nunca', true, false,", 'la versión neutra del aviso'],
  [A + 'n/[id]/page.tsx', '  if (!vistaEquipo) {\n    const ido = ', '  if (!f) {\n    const ido = ', 'sigue abierta para los demás'],
  [A + 'plan/[num]/page.tsx', 'franja={<FranjaSeFue ', 'x={<FranjaSeFue ', 'la página de lo pedido enseña la franja'],
  [U, 'E2("Si prefieres no esperar, puedes pedir ayuda."', 'E2("Lo suspendimos. Puedes pedir ayuda."', 'la franja no dice el motivo'],
  [A + 'pre/[num]/Solicitud.tsx', 'E2("No se cobró nada. Puedes mandárselo a otro negocio.", ', 'E2("Lo suspendimos. Puedes mandárselo a otro negocio.", ', 'la solicitud no dice el motivo'],
  [F, '    avisados++;', '    await db().query(`update operations set status = \'cancelled\' where number = $1`, [x.numero]);\n    avisados++;', 'no cancela, no cobra'],
  [L + 'rentas.ts', "from rentals where status = 'held') z where negocio_se_fue(z.id))", "from rentals where status = 'held') z where true)", 'solo si el negocio se fue'],
  [F, 'and ${VIVA} and negocio_se_fue(o.business_id)`', 'and ${VIVA}`', 'la franja sale solo a su dueño'],
  [F, "(o.user_id = $2::uuid or (o.kind = 'tickets'", "(true or o.user_id = $2::uuid or (o.kind = 'tickets'", 'la franja sale solo a su dueño'],
  [F, 'where o.user_id = $1::uuid and o.business_id = b.id and ${VIVA}', 'where o.business_id = b.id and ${VIVA}', 'solo a quien tiene algo vivo con él'],
  [A + 'cita/[num]/page.tsx', 'franja={<FranjaSeFue ', 'x={<FranjaSeFue ', 'la página de lo pedido enseña la franja'],
  [L + 'barrido.ts', '["negociosIdos", async () => (await import("./negocio-se-fue")).barrerNegociosIdos()],', '', 'el barrido manda el aviso'],
  [L + 'solicitudes.ts', " and status = 'expired' and not negocio_se_fue(business_id)`", " and status = 'expired'`", 'no vuelve a un negocio que se fue'],
  [N, 'if (accion === "expired" || accion === "revoked") avisa =', 'if (accion === "expired") avisa =', 'la licencia vencida o retirada desde el 360'],
  [N, ' : LIC_RETIRADA }, {', ' : { es: String(motivo), en: String(motivo) } }, {', 'sin la nota interna'],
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
