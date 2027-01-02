// Prueba al revés de unPedidoPorEnvio (23 dic; guardianes/fragmentos/un-pedido-por-envio.mjs): un defecto por regla; el guardián tiene que fallar con SU mensaje; se
// restaura y al final todo queda limpio. Solo textos (sin base). Lo que pasa de verdad: pruebas/e2e/din9dd10.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'unPedidoPorEnvio', L = 'apps/web/lib/', N = 'apps/web/app/(app)/n/[id]/', P = `${N}pagar/Pagar.tsx`, M = `${N}mercado/PedidoMercado.tsx`;
const MIRA = 'await pedidoDeOtroIntento(c, userId, p.clave, p.anteriores);';
// [archivo, texto (una vez), defecto, mensaje que tiene que salir]
const casos = [
  [`${L}pedir.ts`, MIRA, 'null as string | null;', 'no mira, con el candado puesto'],
  [`${L}mercado.ts`, MIRA, 'null as string | null;', 'no mira, con el candado puesto'],
  [P, ' ...(anteriores.length ? { anteriores } : {}),', '', 'no manda las claves'],
  [M, ' ...(anteriores.length ? { anteriores } : {}),', '', 'no manda las claves'],
  [M, '.then((x) => { sinRespuesta.current = []; if (x.ok || !("verificar" in x && x.verificar)) olvidarIntento("mercado", o.negocio.id); return x; })', '.finally(() => { sinRespuesta.current = []; })', 'olvida una clave'],
  [`${L}cobros.ts`, 'where user_id = $1::uuid and client_key = any($2::uuid[])', 'where $1::uuid is not null and client_key = any($2::uuid[])', 'no se limita a los pedidos'],
  [`${L}pedir.ts`, 'numero: ya.rows[0].number, ya: new Date(ya.rows[0].cuando).toISOString() }', 'numero: ya.rows[0].number }', 'vuelve como si fuera nuevo'],
  [`${L}pedir.ts`, 'numero: antes, ya: new Date(f.rows[0]!.cuando).toISOString() }', 'numero: antes }', 'no mira, con el candado puesto'],
  [P, 'if (r.ok && r.ya && !(antes.length && antes.every((x) => x === lleva)))', 'if (r.ok && r.ya && !antes.length)', 'sin comparar lo que llevaba'],
  [P, 'enviados.current = [...antes, lleva];', 'enviados.current = [lleva];', 'sin comparar lo que llevaba'],
  [`${L}llave-pantalla.ts`, 'yaEstaba: (h: Hecho) => { hecho = h; alHecho(h); },', 'yaEstaba: (h: Hecho) => { alHecho(h); },', 'no se queda enseñado'],
  [`${L}intento-guardado.ts`, 'edad: _d, ...lo } = p;', 'edad: _d, recibe: _q, ...lo } = p;', 'deja fuera algo que la persona decide'],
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
