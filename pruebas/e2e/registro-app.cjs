// 24 dic · Seguridad · S-75 · Lo que la app deja escrito de un error (guardián salidaSinValores):
//   1. la salida, con el código de verdad en otro proceso de Node y errores de verdad de pg (una fila repetida, una que no cumple, un tipo que no es, la base que no
//      contesta): queda el motivo (mensaje, stack, código, tabla y restricción) y ningún valor de la fila;   2. la salida del servidor servido, con un error de la
//   base;   3. la tabla de errores: la ruta y el texto que manda una pantalla, con lo que va detrás de una ruta con código tapado.
// Nada queda en la base: las tablas son temporales y los errores de la prueba se quitan.   Uso: node pruebas/e2e/registro-app.cjs
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync, execFileSync } = require('child_process');
const R = ENT.RAIZ, B = ENT.B, W = path.join(R, 'apps/web');
let n = 0; const ok = (x, m) => { if (!x) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -qAt`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
const espera = async (f, ms = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await f()) return true; await new Promise((r) => setTimeout(r, 200)); } return false; };
const VALORES = /Zorzal|zorzal|Mirlo|QWERTY/;

// El proceso hijo: pone la salida de lib/errores/salida.ts y anota errores de verdad como los anota Next, console.error(err).
const HIJO = `
const fs = require('fs'), path = require('path'), { createRequire } = require('module'), pide = createRequire(path.join(process.env.W, 'package.json')), ts = pide('typescript');
const carga = (f, o) => { const m = { exports: {} }; new Function('module', 'exports', 'require', ts.transpileModule(fs.readFileSync(path.join(process.env.W, 'lib', f), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText)(m, m.exports, (x) => o[x] ?? (x === 'server-only' ? {} : require(x))); return m.exports; };
const rutas = carga('errores/rutas-con-codigo.ts', {}), tapar = carga('errores/tapar.ts', { '../compa/tapar': carga('compa/tapar.ts', {}), './rutas-con-codigo': rutas });
if (process.env.CON === 'si') carga('errores/salida.ts', { './tapar': tapar }).ponerSalida();
const { Client, DatabaseError } = pide('pg');
(async () => {
  const c = new Client({ connectionString: process.env.U }); await c.connect();
  await c.query("create temp table zz_gente (id int primary key, nombre text not null, nota text check (nota <> 'no'), constraint zz_uno unique (nombre))");
  await c.query("insert into zz_gente values (1, 'Zorzal (Lina) Mirlo', 'si')");
  let k = 0; const falla = async (q, p) => { try { await c.query(q, p); } catch (e) { if (e instanceof DatabaseError) k++; console.log('== ' + e.code); console.error(e); } };
  await falla('insert into zz_gente values (2, $1, null)', ['Zorzal (Lina) Mirlo']);
  await falla('insert into zz_gente values (3, $1, $2)', ['Zorzal\\nMirlo, Calle Uno', 'no']);
  await falla('insert into zz_gente values ($1, $2, null)', ['Zorzal Mirlo', 'x']);
  await c.end(); console.log('reales: ' + k);
  const d = new Client({ connectionString: 'postgres://zz:zz@127.0.0.1:1/zz' }); console.log('== sin base'); await d.connect().catch((e) => console.error(e));
})();`;
const conSalida = (con) => { const f = path.join(ENT.S, `registro-app-${con}.log`), h = fs.openSync(f, 'w'); try { execFileSync('node', ['-e', HIJO], { env: { ...process.env, W, U: ENT.DBURL, CON: con }, stdio: ['ignore', h, h] }); } finally { fs.closeSync(h); } return fs.readFileSync(f, 'utf8'); };

(async () => {
  console.log('1 · La salida, con errores de verdad de pg');
  const t = conSalida('si'), parte = (c) => (t.split(`== ${c}\n`)[1] ?? '').split('\n== ')[0];
  ok(t.includes('reales: 3'), 'los tres son DatabaseError de pg');
  ok(!VALORES.test(t), 'ningún valor de la fila');
  const u = parte('23505'), k = parte('23514'), q = parte('22P02'), s = parte('sin base');
  ok(u.includes('duplicate key value violates unique constraint "zz_uno"') && u.includes('code: 23505') && u.includes('table: zz_gente') && u.includes('constraint: zz_uno') && /\n\s+at /.test(u), 'la fila repetida: mensaje, código, tabla, restricción y stack');
  ok(/violates check constraint/.test(k) && k.includes('code: 23514') && k.includes('constraint: zz_gente_nota_check'), 'la que no cumple: su restricción');
  ok(/invalid input syntax for type integer/.test(q) && q.includes('code: 22P02'), 'el tipo que no es: su motivo');
  ok(/ECONNREFUSED/.test(s) && s.includes('code: ECONNREFUSED') && s.includes('syscall: connect'), 'sin base: el motivo sale igual');
  ok(VALORES.test(conSalida('no')), 'control: sin la salida, los valores sí salen');

  console.log('2 · La salida del servidor');
  const L = path.join(ENT.S, 'server.log'), antes = fs.readFileSync(L, 'utf8').length;
  const r = await fetch(`${B}/api/interno/error-prueba?que=base`, { method: 'POST', headers: { 'x-barrido-token': ENT.TOK } });
  ok(r.status === 500, 'la ruta se cae (500)');
  let nuevo = ''; ok(await espera(() => (nuevo = fs.readFileSync(L, 'utf8').slice(antes)).includes('constraint: zz_uno')), 'el motivo está en la salida del servidor');
  ok(nuevo.includes('Prueba S-75: duplicate key value violates unique constraint "zz_uno"') && nuevo.includes('code: 23505') && nuevo.includes('table: zz_tabla') && /\n\s+at /.test(nuevo), '… con su código, su tabla y su stack');
  ok(!VALORES.test(nuevo) && !/ejemplo\.com/.test(nuevo), '… y sin los valores de la fila');
  ok(await espera(() => sql(`select count(*) from app_error_events where message like 'Prueba S-75:%'`) !== '0'), 'y quedó en la tabla de errores');

  console.log('3 · La tabla de errores');
  const m = await fetch(`${B}/api/errores`, { method: 'POST', headers: { 'content-type': 'application/json', origin: new URL(B).origin }, body: JSON.stringify({ tipo: 'js', nombre: 'Error', ruta: '/envio/QWERTYuiop',
    mensaje: 'Prueba S-75: no abrió /eventos/recibir/QWERTYuiop y Key (nombre)=(Zorzal) already exists.', stack: 'Error: x\n    at a (/e/QWERTY:1:2)' }) });
  ok(m.status === 204, 'la pantalla manda su error');
  let f = ''; ok(await espera(() => (f = sql(`select e.route_family || '¦' || e.message || '¦' || coalesce(e.stack, '') || '¦' || g.title from app_error_events e join app_error_groups g on g.id = e.group_id where e.message like 'Prueba S-75: no abrió%' order by e.id desc limit 1`)) !== ''), 'quedó guardado');
  ok(f.startsWith('/envio/:n¦Prueba S-75: no abrió /eventos/recibir/:token y Key (…)=(…) already exists.¦') && !VALORES.test(f), 'la ruta, el mensaje, el stack y el título, tapados');
  console.log(`\nOK registro-app · ${n} ✓`);
})().catch((e) => { console.error('✗', e.message); process.exitCode = 1; })
  .finally(() => sql(`with g as (select distinct group_id as id from app_error_events where message like 'Prueba S-75:%'), e as (delete from app_error_events where group_id in (select id from g)) select 1;
    delete from app_error_groups g where g.title like '%Prueba S-75:%' and not exists (select 1 from app_error_events e where e.group_id = g.id);`));
