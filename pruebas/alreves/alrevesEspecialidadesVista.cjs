// Prueba al revés de especialidadesALaVista (24 dic, S-106; guardianes/fragmentos/especialidades-a-la-vista.mjs): un defecto por regla; el guardián tiene que fallar
// con SU mensaje; se restaura y al final todo queda limpio. Un caso con texto original null crea el archivo y después lo quita.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'especialidadesALaVista', L = 'apps/web/lib/', VP = L + 'visible-publico.ts', M = 'packages/db/migrations/1207_especialidades_a_la_vista.sql', M0 = 'packages/db/migrations/1330_articulo_permitido_una_sola.sql';
const TAL = 'tal cual (', ETQ = 'sin mirar sus especialidades', REGLA = 'ya no es la regla de los artículos';
// [archivo, texto a cambiar (una vez) o null, por qué, qué defecto, mensaje que tiene que salir]
const casos = [
  [L + 'alreves-lector.ts', null, 'import { db } from "./db";\nexport const x = (n: string) => db().query(`select b.subcategory_ids from businesses b where b.id = $1`, [n]);\n', 'un lector nuevo con la columna tal cual', TAL],
  [L + 'reclamos.ts', 'any(${SUBS_A_LA_VISTA("b")})', 'any(b.subcategory_ids)', 'reclamar enseña la columna', TAL],
  [L + 'categoria.ts', '${SUBS_A_LA_VISTA("b")} as subs', 'b.subcategory_ids as subs', 'la tarjeta de la categoría', TAL],
  [L + 'categoria-vista.ts', 'TIENE_SUB_A_LA_VISTA("b", add(ids))', '`b.subcategory_ids && ${add(ids)}::text[]`', 'el filtro de la categoría', TAL],
  ['apps/web/app/api/buscar/route.ts', '${TIENE_SUB_A_LA_VISTA("b", "array[s.sub]")}', 's.sub = any(b.subcategory_ids)', 'la vista previa de Buscar', TAL],
  [L + 'buscar.ts', '`${DOC_A_LA_VISTA("b")} @@ to_tsquery(', '`b.search_doc @@ to_tsquery(', 'Buscar mira solo el documento guardado', 'sin DOC_A_LA_VISTA'],
  [L + 'fe-publico.ts', 'subs: h.subsVista, otra', 'subs: h.subs, otra', 'la ficha de Iglesias con las del panel', 'usa subsVista'],
  [VP, 'then subcategorias_a_la_vista(${b}.id) else', 'then ${b}.subcategory_ids else', 'la puerta no pregunta a la base', 'SUBS_A_LA_VISTA ya no'],
  [VP, 'and ${SUBS_A_LA_VISTA(b)} && ${ids}::text[])', ')', 'el filtro mira solo la columna', 'TIENE_SUB_A_LA_VISTA ya no'],
  [VP, 'then documento_a_la_vista(${b}.id) else', 'then ${b}.search_doc else', 'el documento tal cual', 'DOC_A_LA_VISTA ya no'],
  [M, "elsif r.control = 'permiso' and permiso_vigente(", 'elsif permiso_vigente(', 'abogado se cumple con una licencia', REGLA],
  [M, 'and (k.control_grace_until is null or now() < k.control_grace_until) as plazo', 'as plazo', 'el plazo no termina', REGLA],
  [M, 'order by u.n\n', '\n', 'pierde el orden', REGLA],
  [M0, "and (p.control = 'abogado' or not permiso_vigente(p_business, p.license_need, now(), p_state))", 'and not permiso_vigente(p_business, p.license_need, now(), p_state)', 'cambia la regla de los artículos y no esta', 'articulo_permitido cambió'],
  ['packages/db/migrations/1360_documento_a_la_vista_igual.sql', "ts_filter(b.search_doc, '{a,c,d}')", 'b.search_doc', 'el documento conserva las demás', 'documento_a_la_vista ya no'],
  [L + 'alreves-lector.ts', null, 'import { db } from "./db";\nexport const x = (n: string) => db().query(`select b.filter_values from businesses b where b.id = $1`, [n]);\n', 'un lector nuevo con las etiquetas tal cual', ETQ],
  [L + 'categoria.ts', '${FILTROS_A_LA_VISTA("b")} as tags', 'b.filter_values as tags', 'las etiquetas de la tarjeta', ETQ],
  [L + 'categoria-vista.ts', '${CON_FILTRO("b", "@>", "array[\'domicilio\']")}', "b.filter_values @> array['domicilio']", 'el filtro «a domicilio» mira solo la columna', ETQ],
  [L + 'ficha.ts', '${FILTROS_A_LA_VISTA("o")} as tags', 'o.filter_values as tags', 'las etiquetas de los relacionados', ETQ],
  [L + 'fe-publico.ts', 'repatria: h.repatriaVista', 'repatria: h.repatria', 'la repatriación del panel en la ficha', 'usa repatriaVista'],
  [L + 'autos.ts', 'h.subs.includes("Sin crédito")) F.add("sincredito")', 'h.subs.includes("Sin crédito")) F.add("otra")', 'una etiqueta nueva que da la especialidad', 'entra en DE_ESPECIALIDAD y en'],
  [L + 'autos.ts', 'if (bhph && h.reporta) F.add("reporta")', 'if (bhph && h.reporta) F.add("otra")', 'una etiqueta nueva que da el tipo del negocio', 'el tipo del negocio da la etiqueta'],
  [L + 'deporte.ts', 'if (h.memb && !h.contrato) F.add("sincontrato")', 'if (h.memb && !h.contrato) F.add("otra")', 'una etiqueta nueva que da la membresía', 'el tipo del negocio da la etiqueta'],
  [L + 'noche-comun.ts', '= ["dj", "promo", "salon"]', '= ["dj", "promo"]', 'la app cambia los tipos y la base no', 'la lista de tipos cambió'],
  [M, "quita := quita || 'comprar'::text;", 'null;', 'una etiqueta del tipo que se deja de quitar', 'filtros_a_la_vista ya no'],
  [VP, 'then filtros_a_la_vista(${b}.id) else', 'then ${b}.filter_values else', 'las etiquetas no preguntan a la base', 'FILTROS_A_LA_VISTA ya no'],
  [M, 'b.subcategory_ids := vista;', '', 'las etiquetas se calculan con todas', 'filtros_a_la_vista ya no'],
  [M, '  new.subcategory_since := old.subcategory_since;\n', '', 'la fecha se escribe a mano', 'lo pone la base'],
];
const correr = () => { try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return []; } catch (e) { return String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)); } };
let bien = 0;
for (const [f, a, b, que, msg] of casos) {
  const ruta = path.join(R, f), orig = a === null ? null : fs.readFileSync(ruta, 'utf8');
  if (a !== null && orig.split(a).length !== 2) { console.log(`  ✗ «${que}»: el texto a cambiar aparece ${orig.split(a).length - 1} veces en ${f}`); continue; }
  let l; fs.writeFileSync(ruta, a === null ? b : orig.replace(a, () => b));
  try { l = correr(); } finally { if (a === null) fs.rmSync(ruta); else fs.writeFileSync(ruta, orig); }
  const suya = l.find((x) => x.includes(msg));
  if (suya) bien++;
  console.log(`  ${suya ? '✓' : '✗'} ${que}${suya ? '' : ` → ${l[0] ? 'otro mensaje: ' + l[0].trim().slice(0, 200) : 'el guardián no falló'}`}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
