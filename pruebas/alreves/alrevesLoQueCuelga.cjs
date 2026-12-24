// Seguridad · S-36 · Prueba al revés de loQueCuelgaClasificado. El guardián se corre aquí mismo con sus dependencias y el defecto se siembra SOLO en lo que
// lee (una migración o un mapa de mentira encima del árbol): ningún archivo del repo se toca. Cada defecto cae por lo suyo y cada control pasa.
// Contra la base de la corrida: las tablas con llave a operations, com_posts o shipments son las que ve el guardián.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { spawnSync } = require('child_process');
const R = ENT.RAIZ, J = 'packages/db/mapa-de-datos.json', D = 'packages/db/migrations', G = 'loQueCuelgaClasificado';
(async () => {
  const { loQueCuelgaClasificado } = await import(path.join(R, 'guardianes/fragmentos/lo-que-cuelga-clasificado.mjs'));
  const migs = fs.readdirSync(path.join(R, D)).filter((x) => x.endsWith('.sql')).map((x) => `${D}/${x}`), mapa = JSON.parse(fs.readFileSync(path.join(R, J), 'utf8'));
  const corre = (sql, cambia) => {
    const m = structuredClone(mapa); cambia?.(m);
    const extra = `${D}/9999_zz_alreves.sql`, fallos = [];
    loQueCuelgaClasificado({ existsSync: (f) => f === extra || fs.existsSync(path.join(R, f)), archivos: sql ? [...migs, extra] : migs,
      readFileSync: (f) => (f === extra ? sql : f === J ? JSON.stringify(m) : fs.readFileSync(path.join(R, f), 'utf8')), falla: (g, f, l, msg) => fallos.push(`[${g}] ${f} — ${msg}`) });
    return fallos;
  };
  let bien = 0, total = 0;
  const di = (ok, que, extra = '') => { total++; if (ok) bien++; console.log(`  ${ok ? '✓' : '✗'} ${G} ${que}${ok ? '' : ' → ' + String(extra).slice(0, 260)}`); };
  const base = corre();
  di(!base.length, 'en verde sobre el árbol sin tocar', base.join(' | '));
  const cae = (que, sql, re, cambia) => { const f = corre(sql, cambia).filter((x) => !base.includes(x)); di(f.length > 0 && f.every((x) => re.test(x)), `al revés: ${que}`, f.join(' | ') || 'no cayó'); };
  const pasa = (que, sql, cambia) => { const f = corre(sql, cambia).filter((x) => !base.includes(x)); di(!f.length, `control: ${que}`, f.join(' | ')); };
  const ZZ = /zz_cuelga/, dice = (es, en) => (m) => { m.sinPersona.zz_cuelga = { es, en }; };
  cae('una tabla nueva que cuelga de una operación', 'create table if not exists zz_cuelga (id bigint primary key, operation_id bigint not null references operations(id), nota text);', /zz_cuelga\.operation_id cuelga de operations/);
  cae('de una publicación, en mayúsculas y con comillas', 'CREATE TABLE "zz_cuelga" (id bigint, "post" bigint REFERENCES public."com_posts" (id));', /zz_cuelga\.post cuelga de com_posts/);
  cae('de un envío, con la llave aparte', 'create table zz_cuelga (id bigint, envio bigint, constraint zz foreign key (envio) references shipments(operation_id));', /zz_cuelga\.envio cuelga de shipments/);
  cae('por una columna agregada después', 'create table zz_cuelga (id bigint); alter table zz_cuelga add column if not exists operacion bigint references operations(id);', ZZ);
  cae('por una llave agregada después', 'create table zz_cuelga (id bigint, op bigint); alter table only zz_cuelga add constraint zz_fk foreign key (op) references operations (id);', ZZ);
  cae('sin llave, por el nombre de la columna', 'create table zz_cuelga (id bigint, operation_id bigint not null);', ZZ);
  cae('con otro nombre después', 'create table zz_vieja (id bigint, operation_id bigint references operations(id)); alter table zz_vieja rename to zz_cuelga;', ZZ);
  cae('clasificada sin su porqué', 'create table zz_cuelga (operation_id bigint references operations(id));', ZZ, dice('', ''));
  cae('una que sale del mapa', '', /op_private/, (m) => { delete m.tablas.op_private; });
  pasa('clasificada con su porqué', 'create table zz_cuelga (operation_id bigint references operations(id));', dice('Una tabla de prueba, sin ninguna persona.', 'A test table, without any person at all.'));
  pasa('una tabla que ya no existe', 'create table zz_cuelga (operation_id bigint references operations(id)); drop table zz_cuelga;');
  pasa('un comentario y un texto', "-- create table zz_cuelga (operation_id bigint references operations(id));\nselect 'create table zz_cuelga (operation_id bigint references operations(id))';");
  // Contra la base: con el mapa vacío, el guardián nombra todas las que ve.
  let cont = null; try { cont = ENT.DB; } catch { cont = null; }
  if (!cont) di(false, 'contra la base', 'sin base de la corrida (PRUEBAS_DB_CONT)');
  else {
    const ve = new Set(corre('', (m) => { m.tablas = {}; m.sinPersona = {}; }).map((x) => / — (\w+)\./.exec(x)?.[1]));
    const q = spawnSync('docker', ['exec', '-i', cont, 'psql', '-U', 'tolatino', '-d', 'tolatino', '-qAt'], { encoding: 'utf8', input: "select distinct conrelid::regclass::text from pg_constraint where contype = 'f' and confrelid in ('operations'::regclass, 'com_posts'::regclass, 'shipments'::regclass);" });
    const hay = String(q.stdout).trim().split('\n').filter(Boolean), faltan = hay.filter((t) => !ve.has(t));
    di(q.status === 0 && hay.length >= 60 && !faltan.length, `base: el guardián ve las ${hay.length} tablas con llave a una operación, una publicación o un envío`, faltan.join(', ') || q.stderr);
  }
  const limpio = require('../lib/alreves-fin.cjs')(R);
  console.log(`\n${bien}/${total} al revés · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
  process.exit(bien === total && limpio ? 0 : 1);
})();
