// Prueba al revés de plazoUnaVezPorConsulta (29 nov; LAUNCH 9b «Llaves de texto, lo que quedó fuera del punto (2)» (a)): el plazo de Colas lee cada
// valor de Configuración UNA vez por consulta («(select cfg_int(…))») y la cola «ticket» mide por la unión con su caso de Soporte (una vez por fila),
// y ningún «order by» lleva cfg_int por fila (la lista de Colas tardaba 100–158 ms con 3 400 abiertos; el contador de la barra, 42 ms). Cada caso
// rompe el código real a propósito y el guardián tiene que fallar con SU mensaje (o, en los de control, NO fallar); después se restaura y los
// guardianes quedan limpios. No toca la base: solo escribe archivos y los devuelve.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'plazoUnaVezPorConsulta';
let bien = 0, total = 0;
const caso = (ok, que, extra = '') => { total++; if (ok) bien++; console.log(`  ${ok ? '✓' : '✗'} ${que}${extra ? ' → ' + extra : ''}`); };
const correr = () => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return []; }
  catch (e) { return String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)); }
};
const C = 'apps/web/lib/colas.ts', A = 'apps/web/lib/admin-colas.ts';
// [archivo, texto bueno que se cambia, el defecto, mensaje que debe salir (null = el guardián NO debe fallar), qué es]
const casos = [
  // slaCase: el valor de Configuración por fila; la cola «ticket» sin la unión.
  [C, '(v.slaCfg ? `(select ${cfg(v.slaCfg)})` : v.sla)', '(v.slaCfg ? cfg(v.slaCfg) : v.sla)', 'pone cada valor de Configuración dentro de «(select …)»', 'slaCase con cfg_int por fila (lo de antes)'],
  [C, '(v.slaCfg ? `(select ${cfg(v.slaCfg)})` : v.sla)', '(v.slaCfg ? (k === "sop" ? cfg(v.slaCfg) : `(select ${cfg(v.slaCfg)})`) : v.sla)', 'pone cada valor de Configuración dentro de «(select …)»', 'slaCase con UNA cola por fila'],
  [C, 'k === "ticket" && unido ? `${unido}.h` : ', '', 'la cola «ticket» mide contra la columna h de la unión', 'slaCase sin el plazo unido de «ticket»'],
  // uneTicket: busca en cada caso abierto (sin la cola), o se deja aplanar (sin limit), o mide otra cosa.
  [C, "where q.queue = 'ticket' and sct.id = entero_o_nulo(q.subject_id) limit 1", 'where sct.id = entero_o_nulo(q.subject_id) limit 1', 'uneTicket une el caso de Soporte', 'uneTicket busca en cada caso abierto (sin «q.queue = \'ticket\'»)'],
  [C, "where q.queue = 'ticket' and sct.id = entero_o_nulo(q.subject_id) limit 1) ${a} on true", "where q.queue = 'ticket' and sct.id = entero_o_nulo(q.subject_id)) ${a} on true", 'uneTicket une el caso de Soporte', 'uneTicket sin «limit 1» (se puede aplanar en una unión por hash)'],
  [C, 'greatest(extract(epoch from sct.sla_due_at - q.opened_at) / 3600.0, 0.1) as h', 'greatest(extract(epoch from sct.created_at - q.opened_at) / 3600.0, 0.1) as h', 'uneTicket une el caso de Soporte', 'uneTicket mide contra otra fecha (no sla_due_at)'],
  // La lista y el contador: SLA_SQL (la subconsulta por fila y sitio) o el plazo unido sin su unión.
  [A, "extract(epoch from now() - q.opened_at) / (${SLA_UNIDO} * 3600) desc, q.id", "extract(epoch from now() - q.opened_at) / (${SLA_SQL} * 3600) desc, q.id", 'listaCasos usa SLA_SQL', 'el orden de la lista con SLA_SQL'],
  [A, "       from queue_items q ${UNE_TICKET} where q.status = 'open' and q.queue = any($1::text[]) and (cardinality($2::text[]) = 0 or q.city_id = any($2::text[]))`,", "       from queue_items q where q.status = 'open' and q.queue = any($1::text[]) and (cardinality($2::text[]) = 0 or q.city_id = any($2::text[]))`,", 'casosAbiertos: una consulta con SLA_UNIDO sin', 'el contador de la barra con el plazo unido pero sin la unión'],
  [A, '`select count(*)::int as n from queue_items q ${UNE_TICKET}\n', '`select count(*)::int as n from queue_items q\n', 'listaCasos: una consulta con SLA_UNIDO sin', 'el total de la lista sin la unión'],
  [A, 'const TK = "sla_tk", SLA_UNIDO = slaCase(cfgSql, TK), UNE_TICKET = uneTicket(TK);', 'const TK = "sla_tk", SLA_UNIDO = slaCase(cfgSql, TK), UNE_TICKET = uneTicket("otra");', 'con el mismo alias', 'la unión con otro alias que el plazo'],
  // Un «order by» con cfg_int por fila en cualquier consulta de la app.
  ['apps/web/app/admin/acciones-colas.ts', 'order by extract(epoch from now() - q.opened_at) / (${sla} * 3600) desc limit 1', 'order by extract(epoch from now() - q.opened_at) / (${cfgSql("cola_sla_sop")} * 3600) desc limit 1', '«order by» con un valor de Configuración por fila', '«Tomar siguiente» ordena con cfgSql(…) por fila'],
  ['apps/web/lib/ficha.ts', "status = 'visible' order by sort limit ${b.plan === \"pro\" ? cfgSql(\"pro_fotos\") : cfgSql(\"free_fotos\")}`,", "status = 'visible' order by sort < cfg_int('pro_fotos') desc, sort limit ${b.plan === \"pro\" ? cfgSql(\"pro_fotos\") : cfgSql(\"free_fotos\")}`,", '«order by» con un valor de Configuración por fila', 'un cfg_int literal en el orden de las fotos'],
  // Controles: el valor dentro de «(select …)»; el de un limit (una vez por consulta); el de un subquery cerrado antes del orden.
  ['apps/web/lib/ficha.ts', "status = 'visible' order by sort limit ${b.plan === \"pro\" ? cfgSql(\"pro_fotos\") : cfgSql(\"free_fotos\")}`,", "status = 'visible' order by sort < (select cfg_int('pro_fotos')) desc, sort limit ${b.plan === \"pro\" ? cfgSql(\"pro_fotos\") : cfgSql(\"free_fotos\")}`,", null, 'control: el valor dentro de «(select …)» en el orden'],
  ['apps/web/lib/ficha.ts', "status = 'visible' order by sort limit ${b.plan === \"pro\" ? cfgSql(\"pro_fotos\") : cfgSql(\"free_fotos\")}`,", "status = 'visible' and sort < (select count(*) from media x order by x.sort limit 3) order by sort limit ${b.plan === \"pro\" ? cfgSql(\"pro_fotos\") : cfgSql(\"free_fotos\")}`,", null, 'control: cfgSql en el limit (se evalúa una vez) y un orden dentro de una subconsulta'],
];
for (const [f, a, b, msg, que] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ ${G}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.split(a).join(b));
  let lineas; try { lineas = correr(); } finally { fs.writeFileSync(ruta, orig); }
  if (msg === null) { caso(lineas.length === 0, `${G} no cae (${que})`, lineas.length ? lineas[0].trim().slice(0, 200) : ''); continue; }
  const l = lineas.find((x) => x.includes(msg) && x.includes(f.split('/').slice(-2).join('/')));
  caso(!!l, `${G} al revés (${que})`, l ? l.trim().slice(0, 200) : lineas.length ? 'otro mensaje: ' + lineas[0].trim().slice(0, 160) : 'el guardián no falló');
}
let limpio = true;
if (!require('../lib/alreves-fin.cjs')(R, { mostrar: true })) limpio = false;
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
