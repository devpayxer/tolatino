// 4 dic (9w-7b, revisión de Fable) · Deshacer lo que una prueba CONFIRMÓ en la base (la que se guarda: dlv9w7 y prepararGuardado de envios-prueba.cjs).
// El servidor solo ve lo confirmado, así que la prueba confirma; al terminar —bien o mal— la base tiene que quedar como estaba: sin sus filas, sin sus
// interruptores y sin nada que el servidor escribió mientras tanto. Cómo:
// - foto(url): antes de empezar, el número de transacción de ese momento (x0) y una conexión aparte en REPEATABLE READ que se queda con la foto de la
//   base de ANTES (no escribe nada; solo lee al final).
// - deshacer(C, f): en una transacción con los triggers apagados (session_replication_role = replica; solo en la base de pruebas), por cada tabla: las
//   filas escritas desde x0 (age(xmin)) que no existían en la foto se borran; las que existían y cambiaron vuelven a su valor de la foto; las que la
//   prueba quitó vuelven. Después compara TODAS las tablas con la foto (cuántas filas y su huella md5): si alguna difiere, lo dice.
// Una tabla sin llave primaria: sus filas nuevas se borran y se compara igual. No toca el esquema (las funciones las devuelve quien las cambió).
// Solo pruebas, solo la base de la corrida (ENT.DBURL). Guardián pruebaConfirmaSoloEnSuBase.
const { Client } = require(require('path').join(__dirname, '..', '..', 'apps/web/node_modules/pg'));

const TABLAS = `select n.nspname as s, c.relname as t,
    (select array_agg(a.attname::text order by k.i) from pg_index x cross join lateral unnest(x.indkey) with ordinality k(n, i)
       join pg_attribute a on a.attrelid = x.indrelid and a.attnum = k.n where x.indrelid = c.oid and x.indisprimary) as pk
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
 where c.relkind = 'r' and n.nspname not in ('pg_catalog', 'information_schema', 'pg_toast') and n.nspname not like 'pg_temp%' and n.nspname not like 'pg_toast_temp%'
   and not exists (select 1 from pg_depend d where d.objid = c.oid and d.deptype = 'e')
 order by 1, 2`;
const id = (x) => '"' + String(x).replace(/"/g, '""') + '"';

async function foto(url) {
  const C0 = new Client({ connectionString: url });
  await C0.connect();
  const x0 = (await C0.query('select txid_current()::text as x')).rows[0].x;
  await C0.query('begin isolation level repeatable read read only');
  const tablas = (await C0.query(TABLAS)).rows;   // la primera consulta fija la foto
  return { C0, x0: BigInt(x0), tablas };
}

// La huella de una tabla (cuántas filas y md5 de su contenido, ordenado), en la conexión que se le pase.
const huella = async (K, q) => (await K.query(`select count(*)::int as n, coalesce(md5(string_agg(x::text, E'\\n' order by x::text)), '') as h from ${q} x`)).rows[0];

async function deshacer(C, f) {
  const res = { borradas: 0, devueltas: 0, repuestas: 0, distintas: [] };
  await C.query('begin');
  await C.query('set local session_replication_role = replica');
  const x1 = BigInt((await C.query('select txid_current()::text as x')).rows[0].x), d = String(x1 - f.x0);
  for (const { s, t, pk } of f.tablas) {
    const q = `${id(s)}.${id(t)}`;
    if (!pk) { res.borradas += (await C.query(`delete from ${q} where age(xmin) <= $1::int`, [d])).rowCount ?? 0; continue; }
    const K = `json_build_array(${pk.map(id).join(', ')})::text`;
    // Las escritas desde x0: las que no estaban en la foto se borran; las que estaban vuelven a su valor de la foto.
    const nuevas = (await C.query(`select ${K} as k from ${q} where age(xmin) <= $1::int`, [d])).rows.map((r) => r.k);
    if (nuevas.length) {
      const antes = new Map((await f.C0.query(`select ${K} as k, to_jsonb(x) as fila from ${q} x where ${K} = any($1::text[])`, [nuevas])).rows.map((r) => [r.k, r.fila]));
      const borrar = nuevas.filter((k) => !antes.has(k));
      if (borrar.length) res.borradas += (await C.query(`delete from ${q} where ${K} = any($1::text[])`, [borrar])).rowCount ?? 0;
      if (antes.size) {
        const cs = await columnas(C, s, t);
        for (const [k, fila] of antes) {
          res.devueltas += (await C.query(`update ${q} set (${cs.map(id).join(', ')}) = (select ${cs.map((c) => `r.${id(c)}`).join(', ')} from jsonb_populate_record(null::${q}, $2::jsonb) r) where ${K} = $1`, [k, fila])).rowCount ?? 0;
        }
      }
    }
    // Las que la prueba quitó (estaban en la foto y ya no están): vuelven.
    if ((await f.C0.query(`select count(*)::int as n from ${q}`)).rows[0].n > (await C.query(`select count(*)::int as n from ${q}`)).rows[0].n) {
      const hoy = new Set((await C.query(`select ${K} as k from ${q}`)).rows.map((r) => r.k));
      for (const r of (await f.C0.query(`select ${K} as k, to_jsonb(x) as fila from ${q} x`)).rows) {
        if (!hoy.has(r.k)) res.repuestas += (await C.query(`insert into ${q} select * from jsonb_populate_record(null::${q}, $1::jsonb)`, [r.fila])).rowCount ?? 0;
      }
    }
  }
  await C.query('commit');
  // La base, igual que en la foto: cada tabla, mismas filas y misma huella.
  for (const { s, t } of f.tablas) {
    const q = `${id(s)}.${id(t)}`;
    const [a, b] = [await huella(f.C0, q), await huella(C, q)];
    if (a.n !== b.n || a.h !== b.h) res.distintas.push(`${s}.${t} (${a.n} → ${b.n})`);
  }
  return res;
}
// Las columnas que se pueden escribir (sin las generadas), en orden.
const colsCache = new Map();
async function columnas(C, s, t) {
  const k = `${s}.${t}`;
  if (!colsCache.has(k)) colsCache.set(k, (await C.query(`select attname::text as c from pg_attribute where attrelid = $1::regclass and attnum > 0 and not attisdropped and attgenerated = '' order by attnum`, [`${id(s)}.${id(t)}`])).rows.map((r) => r.c));
  return colsCache.get(k);
}
const soltar = async (f) => { await f.C0.query('rollback').catch(() => {}); await f.C0.end().catch(() => {}); };

module.exports = { foto, deshacer, soltar };
