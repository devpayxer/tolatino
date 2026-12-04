// 4 dic (9w-7b, revisión de Fable) · Deshacer lo que una prueba CONFIRMÓ en la base (la que se guarda: dlv9w7 y prepararGuardado de envios-prueba.cjs).
// El servidor solo ve lo confirmado, así que la prueba confirma; al terminar —bien o mal— la base tiene que quedar como estaba: sin sus filas, sin sus
// interruptores y sin nada que el servidor escribió mientras tanto. Cómo:
// - foto(url): antes de empezar, una conexión aparte en REPEATABLE READ que se queda con la foto de la base de ANTES (no escribe nada; solo lee al
//   final) y el número de transacción donde termina esa foto (x0 = el xmax de SU instantánea: todo lo confirmado antes está en la foto, todo lo que
//   venga después tiene xmin >= x0).
// - deshacer(C, f): en una transacción con los triggers apagados (session_replication_role = replica; solo en la base de pruebas), por cada tabla: las
//   filas escritas desde x0 (age(xmin)) que no existían en la foto se borran; las que existían y cambiaron vuelven a su valor de la foto; las que la
//   prueba quitó vuelven. Después compara TODAS las tablas con la foto (cuántas filas y su huella md5): si alguna difiere, lo dice.
// Una tabla sin llave primaria: sus filas nuevas se borran, las de la foto que falten se reponen por su contenido y se compara igual. No toca el
// esquema (las funciones las devuelve quien las cambió), ni las secuencias, ni las vistas materializadas, ni una tabla creada después de la foto.
// Solo pruebas, solo la base de la corrida (ENT.DBURL). Guardián pruebaConfirmaSoloEnSuBase; al revés: alrevesDeshacer (con base) y alreves9w7.
//
// ⚠ LA BASE TIENE QUE SER SOLO DE ESTA PRUEBA MIENTRAS DURA. El deshacer no distingue quién escribió: borra o devuelve TODO lo escrito desde la foto
//   (de la prueba, del servidor y de cualquier otro). En el CI lo es (una base por parte, una prueba a la vez). No lo es con «correr.mjs --paralelo»
//   sobre una base (el carril al revés también la usa), con dos corridas a la vez o con alguien usando el servidor de desarrollo de esa base. Lo que
//   se puede ver, se niega ANTES de confirmar nada: foto() toma un candado de la base (otra prueba que se deshace a la vez no arranca) y no empieza si
//   en el instante exacto de la foto hay una transacción que escribe abierta (las que la instantánea ve en curso: sus filas quedarían fuera de la
//   foto Y fuera de la ventana); deshacer() lo vuelve a mirar y lo dice (res.ajenas). Lo que no se puede ver (otro que escribe y confirma entre
//   medias) no lo impide nadie: por eso el aviso.
// Con los triggers apagados la base no avisa al servidor de que los interruptores y la configuración volvieron (los disparadores *_avisa de 0133 y
// 0139): el deshacer manda él mismo NOTIFY tl_config y ciudades al confirmar (lo que escucha lib/cambios-config.ts), para que cada proceso olvide su
// copia al momento y la prueba siguiente no vea «reparto.*» encendido 15-60 s más.
//
// 4 dic (segunda revisión de Fable) · Los valores van y vuelven como TEXTO, columna por columna (col::text → $n::tipo), no por jsonb: así una geometría
// o un número vuelven idénticos. La llave no se toca al devolver (ya es igual) ni ninguna columna de identidad ALWAYS (Postgres no deja: «can only be
// updated to DEFAULT»); al reponer una fila quitada se insertan sus columnas con «overriding system value» (278 tablas tienen id «generated always as
// identity»); las columnas generadas (stored) no se escriben nunca: se recalculan solas. Antes, la primera fila previa cambiada o borrada en una de
// esas tablas (dlv9w7 borra otp_codes) hacía fallar el deshacer entero y la base se quedaba con todo lo confirmado.
const { Client } = require(require('path').join(__dirname, '..', '..', 'apps/web/node_modules/pg'));

const TABLAS = `select n.nspname as s, c.relname as t,
    (select array_agg(a.attname::text order by k.i) from pg_index x cross join lateral unnest(x.indkey) with ordinality k(n, i)
       join pg_attribute a on a.attrelid = x.indrelid and a.attnum = k.n where x.indrelid = c.oid and x.indisprimary) as pk
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
 where c.relkind = 'r' and n.nspname not in ('pg_catalog', 'information_schema', 'pg_toast') and n.nspname not like 'pg_temp%' and n.nspname not like 'pg_toast_temp%'
   and not exists (select 1 from pg_depend d where d.objid = c.oid and d.deptype = 'e')
 order by 1, 2`;
const id = (x) => '"' + String(x).replace(/"/g, '""') + '"';
const dormir = (ms) => new Promise((ok) => setTimeout(ok, ms));
// Otra conexión de cliente a ESTA base con una transacción que ya escribió (tiene número de transacción) y sigue abierta.
const AJENAS = `select pid::text || ' ' || coalesce(nullif(application_name, ''), 'sin nombre') || ' (' || coalesce(state, '?') || '): ' || left(regexp_replace(query, '\\s+', ' ', 'g'), 70) as quien
  from pg_stat_activity where datname = current_database() and pid <> pg_backend_pid() and backend_type = 'client backend' and backend_xid is not null`;
async function ajenas(K, esperaMs) {
  for (const fin = Date.now() + esperaMs; ;) {
    const r = (await K.query(AJENAS)).rows.map((x) => x.quien);
    if (!r.length || Date.now() >= fin) return r;
    await dormir(250);
  }
}

// o.solo: ['esquema.tabla', …] deja la foto (y el deshacer) en esas tablas nada más (alrevesDeshacer: no toca el resto de la base). o.esperaMs: cuánto
// se espera a que otra conexión cierre su transacción antes de negarse (15 s).
async function foto(url, o = {}) {
  const C0 = new Client({ connectionString: url });
  await C0.connect();
  try {
    // El candado de «esta base se está deshaciendo»: de sesión (se suelta al cerrar C0, también si el proceso muere).
    if (!(await C0.query(`select pg_try_advisory_lock(hashtext('tolatino.deshacer-base')) as ok`)).rows[0].ok)
      throw new Error('otra prueba que se deshace (deshacer-base.cjs) ya está usando esta base: no es solo de esta corrida. Espera a que termine o usa otra base.');
    // La foto, y con ella la comprobación: si alguien está escribiendo justo en ese instante, se suelta, se espera y se vuelve a tomar; al vencer la
    // espera, si es otra conexión a esta base, no se empieza (lo demás que vea la instantánea —un autovacuum— no toca filas).
    let x0 = null;
    for (const fin = Date.now() + (o.esperaMs ?? 15000); ;) {
      await C0.query('begin isolation level repeatable read read only');
      const s = (await C0.query(`select pg_snapshot_xmax(s)::text as x, (select count(*)::int from pg_snapshot_xip(s)) as n from pg_current_snapshot() s`)).rows[0];   // la primera consulta fija la foto
      x0 = s.x;
      // Dos cosas, las dos DESPUÉS de fijar la foto: las transacciones que la instantánea ve en curso (xip: confirmarían con xmin < x0, fuera de la
      // ventana) y las de otra conexión a esta base que ya escribieron (las de xid >= x0 no salen en xip, pero son de otro: la base no es solo suya).
      const otras = (await C0.query(AJENAS)).rows.map((r) => r.quien);
      if (!s.n && !otras.length) break;
      if (Date.now() >= fin) {
        if (otras.length) throw new Error(`la base no es solo de esta prueba: otra conexión tiene una transacción que escribe abierta (${otras.slice(0, 3).join(' · ')}). El deshacer borraría o devolvería también lo suyo: no se empieza.`);
        break;
      }
      await C0.query('rollback'); await dormir(250);
    }
    let tablas = (await C0.query(TABLAS)).rows;
    if (o.solo) tablas = tablas.filter((x) => o.solo.includes(`${x.s}.${x.t}`));
    return { C0, x0: BigInt(x0), tablas };
  } catch (e) { await C0.end().catch(() => {}); throw e; }
}

// La huella de una tabla (cuántas filas y md5 de su contenido, ordenado), en la conexión que se le pase.
const huella = async (K, q) => (await K.query(`select count(*)::int as n, coalesce(md5(string_agg(x::text, E'\\n' order by x::text)), '') as h from ${q} x`)).rows[0];

// Las columnas de una tabla, en orden: su tipo (para volver del texto), si es generada (no se escribe) y si es de identidad ALWAYS (no se puede cambiar).
const colsCache = new Map();
async function columnas(C, s, t) {
  const k = `${s}.${t}`;
  if (!colsCache.has(k)) colsCache.set(k, (await C.query(`select attname::text as c, format_type(atttypid, atttypmod) as tipo, attgenerated <> '' as gen, attidentity = 'a' as siempre
    from pg_attribute where attrelid = $1::regclass and attnum > 0 and not attisdropped order by attnum`, [`${id(s)}.${id(t)}`])).rows);
  return colsCache.get(k);
}

async function deshacer(C, f, o = {}) {
  const res = { borradas: 0, devueltas: 0, repuestas: 0, distintas: [], ajenas: [] };
  // ¿Alguien más está escribiendo ahora mismo? Se espera un poco y se dice (lo confirmado hay que deshacerlo igual: no se deja la base a medias).
  res.ajenas = await ajenas(C, o.esperaMs ?? 5000);
  await C.query('begin');
  await C.query('set local session_replication_role = replica');
  await C.query(`set local lock_timeout = '30s'`);   // una fila bloqueada por otro: error con su motivo, no una espera sin fin
  const x1 = BigInt((await C.query('select txid_current()::text as x')).rows[0].x), d = String(x1 - f.x0);
  for (const { s, t, pk } of f.tablas) {
    const q = `${id(s)}.${id(t)}`;
    const cols = (await columnas(C, s, t)).filter((c) => !c.gen);   // las generadas (stored) se recalculan solas
    // Una fila como texto, columna por columna, y de vuelta a su tipo: lo que se lee de la foto se escribe idéntico.
    const V = `array[${cols.map((c) => `${id(c.c)}::text`).join(', ')}]::text[]`;
    const deTexto = (i, p) => `(${p}::text[])[${i + 1}]::${cols[i].tipo}`;
    const reponer = (v) => C.query(`insert into ${q} (${cols.map((c) => id(c.c)).join(', ')}) overriding system value values (${cols.map((_, i) => deTexto(i, '$1')).join(', ')})`, [v]);
    if (!pk) {
      // Sin llave: lo escrito desde x0 se borra (lo nuevo y la versión nueva de lo cambiado) y lo de la foto que falte vuelve, por su contenido.
      res.borradas += (await C.query(`delete from ${q} where age(xmin) <= $1::int`, [d])).rowCount ?? 0;
      const cuenta = `select ${V} as v, count(*)::int as n from ${q} group by 1`;
      const hoy = new Map((await C.query(cuenta)).rows.map((r) => [JSON.stringify(r.v), r.n]));
      for (const r of (await f.C0.query(cuenta)).rows) for (let i = hoy.get(JSON.stringify(r.v)) ?? 0; i < r.n; i++) res.repuestas += (await reponer(r.v)).rowCount ?? 0;
      continue;
    }
    const K = `json_build_array(${pk.map(id).join(', ')})::text`;
    // Las escritas desde x0: las que no estaban en la foto se borran; las que estaban vuelven a su valor de la foto.
    const nuevas = (await C.query(`select ${K} as k from ${q} where age(xmin) <= $1::int`, [d])).rows.map((r) => r.k);
    if (nuevas.length) {
      const antes = new Map((await f.C0.query(`select ${K} as k, ${V} as v from ${q} where ${K} = any($1::text[])`, [nuevas])).rows.map((r) => [r.k, r.v]));
      const borrar = nuevas.filter((k) => !antes.has(k));
      if (borrar.length) res.borradas += (await C.query(`delete from ${q} where ${K} = any($1::text[])`, [borrar])).rowCount ?? 0;
      // Por la llave (usa su índice: los valores de la llave van en la misma fila de texto).
      const porLlave = cols.map((c, i) => (pk.includes(c.c) ? `${id(c.c)} = ${deTexto(i, '$1')}` : null)).filter(Boolean).join(' and ');
      // Ni la llave (ya es igual) ni una identidad ALWAYS (no se puede cambiar; si otra cosa la cambió, la comparación lo dice).
      const poner = cols.map((c, i) => (pk.includes(c.c) || c.siempre ? null : `${id(c.c)} = ${deTexto(i, '$1')}`)).filter(Boolean);
      for (const v of antes.values()) {
        if (poner.length) res.devueltas += (await C.query(`update ${q} set ${poner.join(', ')} where ${porLlave}`, [v])).rowCount ?? 0;
      }
    }
    // Las que la prueba quitó (estaban en la foto y ya no están): vuelven, con su misma llave.
    if ((await f.C0.query(`select count(*)::int as n from ${q}`)).rows[0].n > (await C.query(`select count(*)::int as n from ${q}`)).rows[0].n) {
      const hoy = new Set((await C.query(`select ${K} as k from ${q}`)).rows.map((r) => r.k));
      for (const r of (await f.C0.query(`select ${K} as k, ${V} as v from ${q}`)).rows) {
        if (!hoy.has(r.k)) res.repuestas += (await reponer(r.v)).rowCount ?? 0;
      }
    }
  }
  // Los disparadores están apagados: el aviso de «cambió la configuración» (interruptores, ciudades…) lo manda el deshacer; llega al confirmar.
  await C.query(`select pg_notify('tl_config', 'deshacer'), pg_notify('ciudades', 'deshacer')`);
  await C.query('commit');
  res.distintas = await comparar(C, f);
  return res;
}
// La base, igual que en la foto: cada tabla, mismas filas y misma huella. Devuelve las que difieren («esquema.tabla (filas antes → ahora)»).
async function comparar(C, f) {
  const distintas = [];
  for (const { s, t } of f.tablas) {
    const q = `${id(s)}.${id(t)}`;
    const [a, b] = [await huella(f.C0, q), await huella(C, q)];
    if (a.n !== b.n || a.h !== b.h) distintas.push(`${s}.${t} (${a.n} → ${b.n})`);
  }
  return distintas;
}
const soltar = async (f) => { await f.C0.query('rollback').catch(() => {}); await f.C0.end().catch(() => {}); };

module.exports = { foto, deshacer, comparar, soltar };
