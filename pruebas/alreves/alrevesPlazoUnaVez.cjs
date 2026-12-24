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
  [A, "       from queue_items q ${UNE_TICKET} where q.status = 'open' and q.queue = any($1::text[]) and (cardinality($2::text[]) = 0 or q.city_id = any($2::text[])) and ${LEGAL(3)} and ${NO_RESERVADO(\"$4\")}`,", "       from queue_items q where q.status = 'open' and q.queue = any($1::text[]) and (cardinality($2::text[]) = 0 or q.city_id = any($2::text[])) and ${LEGAL(3)} and ${NO_RESERVADO(\"$4\")}`,", 'casosAbiertos: una consulta con SLA_UNIDO sin', 'el contador de la barra con el plazo unido pero sin la unión'],
  [A, '`select count(*)::int as n from queue_items q ${UNE_TICKET}\n', '`select count(*)::int as n from queue_items q\n', 'listaCasos: una consulta con SLA_UNIDO sin', 'el total de la lista sin la unión'],
  [A, 'const TK = "sla_tk", SLA_UNIDO = slaCase(cfgSql, TK), UNE_TICKET = uneTicket(TK);', 'const TK = "sla_tk", SLA_UNIDO = slaCase(cfgSql, TK), UNE_TICKET = uneTicket("otra");', 'con el mismo alias', 'la unión con otro alias que el plazo'],
  // Un «order by» con cfg_int por fila en cualquier consulta de la app.
  // (30 nov, 0260 · revisión de Fable, M8) «Tomar siguiente» elige los 25 más viejos en «top» (materializado) y ordena por su r: el defecto, en ese orden.
  ['apps/web/app/admin/acciones-colas.ts', 'order by r desc limit 25)', 'order by extract(epoch from now() - q.opened_at) / (${cfgSql("cola_sla_sop")} * 3600) desc limit 25)', '«order by» con un valor de Configuración por fila', '«Tomar siguiente» ordena con cfgSql(…) por fila'],
  ['apps/web/lib/ficha.ts', "status = 'visible' order by sort limit ${b.plan === \"pro\" ? cfgSql(\"pro_fotos\") : cfgSql(\"free_fotos\")}`,", "status = 'visible' order by sort < cfg_int('pro_fotos') desc, sort limit ${b.plan === \"pro\" ? cfgSql(\"pro_fotos\") : cfgSql(\"free_fotos\")}`,", '«order by» con un valor de Configuración por fila', 'un cfg_int literal en el orden de las fotos'],
  // 29 nov (LAUNCH «0257, lo que dejó la revisión de Fable» (2)): el valor de Configuración guardado en una constante e interpolado en el «order by» es el mismo
  // defecto (cada caso cambia DOS sitios del archivo: la constante y el orden).
  ['apps/web/lib/ficha.ts', [['import { cfgSql } from "./config";', 'import { cfgSql } from "./config";\nconst PLAZO_X = cfgSql("pro_fotos");'], ["status = 'visible' order by sort limit ${b.plan", "status = 'visible' order by sort < ${PLAZO_X} desc, sort limit ${b.plan"]], null, '«order by» con un valor de Configuración por fila', 'una constante con cfgSql(…) interpolada en el «order by»'],
  ['apps/web/lib/ficha.ts', [['import { cfgSql } from "./config";', 'import { cfgSql } from "./config";\nconst PLAZO_X = "cfg_int(\'pro_fotos\')";'], ["status = 'visible' order by sort limit ${b.plan", "status = 'visible' order by sort < ${PLAZO_X} desc, sort limit ${b.plan"]], null, '«order by» con un valor de Configuración por fila', 'una constante con el texto «cfg_int(…)» interpolada en el «order by»'],
  ['apps/web/lib/ficha.ts', [['import { cfgSql } from "./config";', 'import { cfgSql } from "./config";\nconst OTRO = 1, PLAZO_X = cfgSql("pro_fotos");'], ["status = 'visible' order by sort limit ${b.plan", "status = 'visible' order by ${PLAZO_X}, sort limit ${b.plan"]], null, '«order by» con un valor de Configuración por fila', 'una constante declarada junto a otra, en el «order by»'],
  ['apps/web/lib/ficha.ts', [['import { cfgSql } from "./config";', 'import { cfgSql } from "./config";\nconst PLAZO_X = `(select ${cfgSql("pro_fotos")})`;'], ["status = 'visible' order by sort limit ${b.plan", "status = 'visible' order by sort < ${PLAZO_X} desc, sort limit ${b.plan"]], null, null, 'control: la constante guarda «(select …)» (una vez por consulta)'],
  ['apps/web/lib/ficha.ts', [['import { cfgSql } from "./config";', 'import { cfgSql } from "./config";\nconst PLAZO_X = cfgSql("pro_fotos");'], ["status = 'visible' order by sort limit ${b.plan", "status = 'visible' order by sort < (select ${PLAZO_X}) desc, sort limit ${b.plan"]], null, null, 'control: la constante dentro de «(select …)» en el orden'],
  ['apps/web/lib/ficha.ts', [['import { cfgSql } from "./config";', 'import { cfgSql } from "./config";\nconst PLAZO_X = cfgSql("pro_fotos");'], ["status = 'visible' order by sort limit ${b.plan", "status = 'visible' and sort < ${PLAZO_X} order by sort limit ${b.plan"]], null, null, 'control: la constante en el «where» (no en el orden)'],
  ['apps/web/lib/ficha.ts', [['import { cfgSql } from "./config";', 'import { cfgSql } from "./config";\nconst PLAZO_X = 5;'], ["status = 'visible' order by sort limit ${b.plan", "status = 'visible' order by sort < ${PLAZO_X} desc, sort limit ${b.plan"]], null, null, 'control: una constante que no es de Configuración, en el orden'],
  // 30 nov (segunda ronda): la constante escrita como plantilla, la exención real del «(select …)» y los nombres por archivo.
  ['apps/web/lib/ficha.ts', [['import { cfgSql } from "./config";', 'import { cfgSql } from "./config";\nconst PLAZO_X = `${cfgSql("pro_fotos")} * 3600`;'], ["status = 'visible' order by sort limit ${b.plan", "status = 'visible' order by sort < ${PLAZO_X} desc, sort limit ${b.plan"]], null, '«order by» con un valor de Configuración por fila', 'una constante con plantilla `${cfgSql(…)} * 3600` en el «order by»'],
  ['apps/web/lib/ficha.ts', [['import { cfgSql } from "./config";', 'import { cfgSql } from "./config";\nconst PLAZO_X = `cfg_int(\'pro_fotos\') * 3600`;'], ["status = 'visible' order by sort limit ${b.plan", "status = 'visible' order by sort < ${PLAZO_X} desc, sort limit ${b.plan"]], null, '«order by» con un valor de Configuración por fila', 'una constante con plantilla `cfg_int(…) * 3600` en el «order by»'],
  ['apps/web/lib/ficha.ts', [['import { cfgSql } from "./config";', 'import { cfgSql } from "./config";\nconst PLAZO_X = `(select ${cfgSql("pro_fotos")}) * 3600`;'], ["status = 'visible' order by sort limit ${b.plan", "status = 'visible' order by sort < ${PLAZO_X} desc, sort limit ${b.plan"]], null, null, 'control: la plantilla lleva el valor dentro de «(select …)»'],
  ['apps/web/lib/ficha.ts', [['import { cfgSql } from "./config";', 'import { cfgSql } from "./config";\nconst PLAZO_X = "(select cfg_int(\'pro_fotos\')) * 3600";'], ["status = 'visible' order by sort limit ${b.plan", "status = 'visible' order by sort < ${PLAZO_X} desc, sort limit ${b.plan"]], null, null, 'control: el texto lleva «(select cfg_int(…))»'],
  ['apps/web/lib/ficha.ts', [['import { cfgSql } from "./config";', 'import { cfgSql } from "./config";\nconst TOPE = 50_000;'], ["status = 'visible' order by sort limit ${b.plan", "status = 'visible' order by least(sort, ${TOPE}), sort limit ${b.plan"]], null, null, 'control: un TOPE = 50_000 de este archivo (otro archivo llama TOPE a un valor de Configuración)'],
  // Controles: el valor dentro de «(select …)»; el de un limit (una vez por consulta); el de un subquery cerrado antes del orden.
  ['apps/web/lib/ficha.ts', "status = 'visible' order by sort limit ${b.plan === \"pro\" ? cfgSql(\"pro_fotos\") : cfgSql(\"free_fotos\")}`,", "status = 'visible' order by sort < (select cfg_int('pro_fotos')) desc, sort limit ${b.plan === \"pro\" ? cfgSql(\"pro_fotos\") : cfgSql(\"free_fotos\")}`,", null, 'control: el valor dentro de «(select …)» en el orden'],
  ['apps/web/lib/ficha.ts', "status = 'visible' order by sort limit ${b.plan === \"pro\" ? cfgSql(\"pro_fotos\") : cfgSql(\"free_fotos\")}`,", "status = 'visible' and sort < (select count(*) from media x order by x.sort limit 3) order by sort limit ${b.plan === \"pro\" ? cfgSql(\"pro_fotos\") : cfgSql(\"free_fotos\")}`,", null, 'control: cfgSql en el limit (se evalúa una vez) y un orden dentro de una subconsulta'],
];
for (const [f, a, b, msg, que] of casos) {
  // Un caso puede cambiar varios sitios del archivo: «a» es entonces una lista de pares [texto bueno, defecto] y «b» no se usa.
  const pares = Array.isArray(a) ? a : [[a, b]], ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8');
  const falta = pares.find(([x]) => !orig.includes(x));
  if (falta) { total++; console.log(`  ✗ ${G}: no encontré el texto a cambiar en ${f}: ${falta[0].slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, pares.reduce((t, [x, y]) => t.split(x).join(y), orig));
  let lineas; try { lineas = correr(); } finally { fs.writeFileSync(ruta, orig); }
  if (msg === null) { caso(lineas.length === 0, `${G} no cae (${que})`, lineas.length ? lineas[0].trim().slice(0, 200) : ''); continue; }
  const l = lineas.find((x) => x.includes(msg) && x.includes(f.split('/').slice(-2).join('/')));
  caso(!!l, `${G} al revés (${que})`, l ? l.trim().slice(0, 200) : lineas.length ? 'otro mensaje: ' + lineas[0].trim().slice(0, 160) : 'el guardián no falló');
}
// Los nombres van POR ARCHIVO: los que declara y los que importa del archivo que los define. Archivos nuevos (se borran al terminar).
const A1 = 'apps/web/lib/alreves-plazo-a.ts', B1 = 'apps/web/lib/alreves-plazo-b.ts';
const SQL = (e) => `export const q = \`select 1 from media order by ${e} limit 1\`;\n`;
const dos = [
  ['export const PLAZO = cfgSql("k");\n', 'import { PLAZO } from "./alreves-plazo-a";\n' + SQL('${PLAZO}'), '«order by» con un valor de Configuración por fila', 'un nombre IMPORTADO del archivo que lo define con cfgSql'],
  ['export const PLAZO = cfgSql("k");\n', 'import { PLAZO as P2 } from "./alreves-plazo-a";\n' + SQL('${P2}'), '«order by» con un valor de Configuración por fila', 'el nombre importado con otro (as P2)'],
  ['export const PLAZO = 5;\n', 'import { PLAZO } from "./alreves-plazo-a";\n' + SQL('${PLAZO}'), null, 'control: importa un nombre que NO guarda Configuración'],
  ['export const PLAZO = cfgSql("k");\n', 'const PLAZO = 5;\n' + SQL('least(1, ${PLAZO})'), null, 'control: el mismo nombre en otro archivo, sin importarlo (es un 5 aquí)'],
];
for (const [a, b, msg, que] of dos) {
  fs.writeFileSync(path.join(R, A1), 'import { cfgSql } from "./config";\n' + a);
  fs.writeFileSync(path.join(R, B1), b);
  let lineas; try { lineas = correr(); } finally { fs.rmSync(path.join(R, A1), { force: true }); fs.rmSync(path.join(R, B1), { force: true }); }
  if (msg === null) { caso(lineas.length === 0, `${G} no cae (${que})`, lineas.length ? lineas[0].trim().slice(0, 200) : ''); continue; }
  const l = lineas.find((x) => x.includes(msg) && x.includes('alreves-plazo-b.ts'));
  caso(!!l, `${G} al revés (${que})`, l ? l.trim().slice(0, 200) : lineas.length ? 'otro mensaje: ' + lineas[0].trim().slice(0, 160) : 'el guardián no falló');
}
let limpio = true;
if (!require('../lib/alreves-fin.cjs')(R, { mostrar: true })) limpio = false;
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
