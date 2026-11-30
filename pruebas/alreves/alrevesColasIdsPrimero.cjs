// Prueba al revés de colasIdsPrimero (30 nov; LAUNCH 9b «Llaves de texto…» (4)): la página de la lista de Colas pide primero sus ids (solo queue_items + uneTicket,
// con el filtro de colas visibles y de ciudades, el orden y el corte) y une negocios, personas, recomendaciones, categorías y cambios sensibles solo a esos
// ids, sin cortar de nuevo. Cada caso rompe el código real a propósito y el guardián tiene que fallar con SU mensaje (o, en el de control, NO fallar);
// después se restaura y los guardianes quedan limpios. No toca la base: solo escribe archivos y los devuelve.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'colasIdsPrimero';
let bien = 0, total = 0;
const caso = (ok, que, extra = '') => { total++; if (ok) bien++; console.log(`  ${ok ? '✓' : '✗'} ${que}${extra ? ' → ' + extra : ''}`); };
const correr = () => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return []; }
  catch (e) { return String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)); }
};
const A = 'apps/web/lib/admin-colas.ts';
const SEL = "              select q.id from queue_items q ${UNE_TICKET}\n               where q.status = 'open' and q.queue = any($1::text[]) and (cardinality($2::text[]) = 0 or q.city_id = any($2::text[]))\n                 and (not $3::boolean";
const LIM = "limit ${CASOS_POR_PAGINA} offset ${(pag - 1) * CASOS_POR_PAGINA})) with ordinality as pg(id, orden)";
const FUERA = "      order by pg.orden`,";
// [archivo, texto bueno que se cambia, el defecto, mensaje que debe salir (null = el guardián NO debe fallar), qué es]
const casos = [
  // (1) La parte que corta: solo queue_items + uneTicket, sin unir otras tablas, con su orden, su desempate y su limit.
  [A, SEL, SEL.replace('${UNE_TICKET}\n', '${UNE_TICKET} left join businesses bz on bz.id = q.business_id\n'), 'la parte que corta une otras tablas', 'une negocios antes de cortar'],
  [A, SEL, SEL.replace('${UNE_TICKET}\n', '${UNE_TICKET} left join users uz on uz.id = q.assigned_to\n'), 'la parte que corta une otras tablas', 'une personas antes de cortar'],
  [A, LIM, ')) with ordinality as pg(id, orden)', 'el corte (order by …, q.id limit', 'sin el limit dentro de los ids'],
  [A, ', q.id\n               limit ${CASOS_POR_PAGINA}', '\n               limit ${CASOS_POR_PAGINA}', 'el corte (order by …, q.id limit', 'sin el desempate q.id (el corte cae en empates distintos)'],
  [A, 'from unnest(array(\n', 'from unnest(array_cat(array[]::bigint[], array(\n', 'la página no pide primero sus ids', 'otra forma de pedir los ids'],
  // (2) El filtro de visibilidad va dentro, antes del corte.
  [A, SEL, SEL.replace("q.queue = any($1::text[]) and ", ''), 'el filtro de colas visibles', 'sin el filtro de colas visibles dentro (solo fuera)'],
  [A, SEL, SEL.replace('(cardinality($2::text[]) = 0 or q.city_id = any($2::text[]))\n                 and ', '(cardinality($2::text[]) = 0 or q.city_id is not null)\n                 and '), 'el filtro de ciudades', 'sin el filtro de ciudades dentro'],
  // (3) La parte de fuera: solo q.id = pg.id, pg.orden y sin limit.
  [A, 'join queue_items q on q.id = pg.id ${UNE_TICKET}', 'join queue_items q on q.queue = \'rec\' ${UNE_TICKET}', 'la parte de fuera une solo por q.id = pg.id', 'fuera une por otra cosa'],
  [A, FUERA, "      order by q.id`,", 'la parte de fuera une solo por q.id = pg.id', 'fuera ordena por q.id y no por pg.orden'],
  [A, FUERA, "      order by pg.orden limit 50`,", 'la parte de fuera une solo por q.id = pg.id', 'fuera lleva su propio limit'],
  // Control: otro orden de claves en la parte de dentro (la prioridad primero) no rompe nada de lo que vigila.
  [A, "               order by (q.queue = 'cuidado') desc,", "               order by (q.priority = 'alta') desc, (q.queue = 'cuidado') desc,", null, 'otra clave de orden dentro (el desempate q.id sigue)'],
];
for (const [f, a, b, msg, que] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a) || a === b) { total++; console.log(`  ✗ ${G}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.split(a).join(b));
  let lineas; try { lineas = correr(); } finally { fs.writeFileSync(ruta, orig); }
  if (msg === null) { caso(lineas.length === 0, `${G} no cae (${que})`, lineas.length ? lineas[0].trim().slice(0, 200) : ''); continue; }
  const l = lineas.find((x) => x.includes(msg));
  caso(!!l, `${G} al revés (${que})`, l ? l.trim().slice(0, 200) : lineas.length ? 'otro mensaje: ' + lineas[0].trim().slice(0, 160) : 'el guardián no falló');
}
let limpio = true;
if (!require('../lib/alreves-fin.cjs')(R, { mostrar: true })) limpio = false;
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
