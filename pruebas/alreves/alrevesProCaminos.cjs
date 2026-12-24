// Prueba al revés de proCaminos y proAlta (24 dic, Profesionales · PR-2a D y F; guardianes/fragmentos/pro-caminos.mjs y pro-alta.mjs): un defecto por regla; el guardián tiene que fallar con SU mensaje; se restaura y al
// final todo queda limpio. Solo textos (sin base). Lo que pasa de verdad: pruebas/e2e/pro-caminos.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'proCaminos', K = 'apps/web/lib/pro-camino.ts', C = 'apps/web/lib/citas-pro.ts', T = 'apps/web/lib/total-escrito.ts', M = 'packages/db/migrations/1183_pro_camino.sql';
const ALTA = 'packages/db/migrations/1185_pro_alta_sin_decidir.sql', AY = 'apps/web/lib/ayuda-cita.ts';
// [archivo, texto (una vez), defecto, mensaje que tiene que salir, guardián (proCaminos si no se dice)]
const casos = [
  [K, " = 'fijo'", " <> 'pct'", "falta «coalesce(${i}.svc_kind, '') = 'fijo'»"],
  [K, " and ck.catalog_on", "", 'and ck.catalog_on»'],
  ['apps/web/app/panel/Citas.tsx', 'if (p.una) {', 'if ((p as { camino?: string }).camino === "una_vez") {', 'el camino se pregunta con lib/pro-camino.ts'],
  [C, 'const A = await attrs(negocio, String(f.svc), c),', 'const A = A0,', 'se leen dentro de la transacción'],
  [C, ' || Number(V.gov) !== A.gov', '', 'solo al precio que la persona vio'],
  [C, 's.k === "walk" || A.una ?', 's.k === "walk" ?', 'guarda su precio completo'],
  [T, 'if (una && paso !== "hecha" && paso !== "sipaso") return ES_UNA;', '', 'los pasos del caso rechazan'],
  [T, 'if (esUna(o.det)) return ES_UNA;\n    // Contratado', '// Contratado', 'los pasos del caso rechazan'],
  [T, 'if (!una || !conf || (d', 'if (!conf || (d', '«Ya se hizo» es solo de una cita de una vez'],
  [T, 'await terminarUna(c, o.id, { disputa: true });', 'await reabrir(c, o.id, "consulted", { disputa: true });', 'terminan una cita de una vez'],
  [T, 'if (esUna(o.det)) return ES_UNA;\n    const cambio', 'const cambio', 'ni aceptar un total ni el barrido'],
  [T, ` and not ${'$'}{ES_UNA_SQL("o")}`, '', 'ni aceptar un total ni el barrido'],
  [M, "elsif new.path is not null then raise exception", "elsif false then raise exception", 'el camino es solo de Profesionales'],
  ['apps/web/lib/admin-analitica.ts', ' and not ${ES_UNA_SQL("o")}', '', 'no entra en el embudo de contratos'],
  ['apps/web/lib/resenas.ts', 'case when ${ES_UNA_SQL("o")} then o.total_cents else ${TOTAL_VIGENTE_SQL} end as tot', '${TOTAL_VIGENTE_SQL} as tot', 'enseña el precio reservado'],
  [ALTA, `else '{"alta":true}'::jsonb end, false,`, `else '{"alta":true}'::jsonb end, true,`, 'sin vender', 'proAlta'],
  [ALTA, " or exists (select 1 from items i where i.business_id = bid and i.module = 'svc')", '', 'solo si la oficina no tiene', 'proAlta'],
  [ALTA, "coalesce(p.path, 'caso') <> 'una_vez'", 'true', 'nunca hereda el camino', 'proAlta'],
  ['apps/web/app/(app)/publica/acciones.ts', 'if (deAlta) {', 'if (false) {', 'crea servicios de verdad', 'proAlta'],
  ['apps/web/lib/onb/alta-catalogo.ts', ' && !i.sell && i.alta && !sin.includes(i)', ' && false', 'faltan por poner', 'proAlta'],
  [AY, `b.category_id = 'NEG-PRO' and not ${'$'}{ES_UNA_SQL("o")})`, "b.category_id = 'NEG-PRO')", 'los meses de Configuración', 'proAlta'],
  [AY, 'make_interval(months => ${cfgSql("pro_ayuda_meses")})', "interval '12 months'", 'los meses de Configuración', 'proAlta'],
  ['apps/web/lib/pro-camino.ts', " or exists (select 1 from service_templates tg where tg.id = ${i}.template_id and 'gobierno' = any(tg.marks))", '', 'o si su sugerido trae la marca'],
  [C, '...(O.gx ? { gx: true } : {}), ', '', 'la cita guarda que la tarifa'],
  ['apps/web/app/(app)/n/[id]/Pro.tsx', '{s.gx && <Nota ic="law"', '{false && <Nota ic="law"', 'se dice que la tarifa del gobierno va aparte'],
  ['apps/web/lib/citas-pro.ts', 'if (R.v?.some((z) => CASO_R.test(z.a)))', 'if (false)', 'pasan los filtros de la nota', 'proRespuestas'],
  ['apps/web/lib/citas-pro.ts', 'R.v ? cifrar(JSON.stringify(R.v)) : null', 'R.v ? Buffer.from(JSON.stringify(R.v)) : null', 'se guardan cifradas', 'proRespuestas'],
  ['apps/web/lib/citas-panel.ts', 'resp: priv ? respuestasPro', 'resp: true ? respuestasPro', 'la vista del equipo no abre', 'proRespuestas'],
  ['apps/web/lib/citas-flujo.ts', 'answers_enc = null, ', '', 'se borran con la nota', 'proRespuestas'],
  ['packages/db/mapa-de-datos.json', '"answers_enc": "null", ', '', 'al borrar la cuenta', 'proRespuestas'],
  ['apps/web/lib/admin-tx.ts', 'import "server-only";', 'import "server-only"; // answers_enc', 'no se leen desde aquí', 'proRespuestas'],
  ['apps/web/app/(app)/n/[id]/Resenas.tsx', '${F.sinGob ? " más la tarifa del gobierno" :', '${F.sinGob ? "" :', 'el aviso y la reseña', 'proRespuestas'],
  ['apps/web/lib/total-escrito.ts', '{ total: g.es ?', '{ total: false ?', 'el aviso y la reseña', 'proRespuestas'],
  ['apps/web/lib/resenas.ts', '...gobHecho(gobDe(o.gob ??', '...gobHecho(gobDe(null ??', 'el aviso y la reseña', 'proRespuestas'],
  ['apps/web/lib/pro-camino.ts', 't.como === "aparte" || lleva ? "aparte"', 't.como === "aparte" ? "aparte"', 'sale de gobDe', 'proRespuestas'],
  ['apps/web/lib/total-escrito.ts', 'if (gov > 0 && dijo && dijo !== "aparte") return no(', 'if (false) return no(', 'se suma solo si va aparte', 'proRespuestas'],
  ['apps/web/lib/total-escrito.ts', 'if (gobPuso > fee) return no(', 'if (false) return no(', 'se suma solo si va aparte', 'proRespuestas'],
  ['apps/web/app/(app)/cita/[num]/Estado.tsx', 'prof.total ? gobDe(prof.total, prof.gx) : null', 'null', 'dicen lo mismo que se guardó', 'proRespuestas'],
  ['apps/web/app/(app)/cita/[num]/CasoPro.tsx', 'const g = gobDe(z, p.gx)', 'const g = gobDe(z, false)', 'donde se ve el precio se dice'],
  ['apps/web/app/panel/Citas.tsx', ': gobDe(z, p.gx).k === "aparte" ? [{ icon: "law"', ': false ? [{ icon: "law"', 'donde se ve el precio se dice'],
  ['apps/web/app/panel/Citas.tsx', 'gobIn: como === "incluida" ? n : 0', 'gobIn: 0', 'dicen lo mismo que se guardó', 'proRespuestas'],
  ['apps/web/lib/citas-pro.ts', 'if (O.ol.length && !vioLoMismo(O, V?.opc))', 'if (false)', 'se comparan con lo que vio', 'proOpciones'],
  ['apps/web/lib/citas-pro.ts', 'const dur = O.dur;', 'const dur = s.dur;', 'los minutos de esa cuenta', 'proOpciones'],
  ['apps/web/lib/citas-pro.ts', 'honorario: O.cents, gov: O.gov', 'honorario: s.cents, gov: A.gov', 'los minutos de esa cuenta', 'proOpciones'],
  ['apps/web/lib/citas-salud.ts', 'dur = O?.dur ??', 'dur =', 'del tiempo elegido', 'proOpciones'],
  ['apps/web/lib/pro-opciones.ts', 'gov: aparte ? 0 : s.gov', 'gov: s.gov', 'va aparte si cambia', 'proOpciones'],
  ['apps/web/app/panel/acciones-servicios.ts', 'rub === "pro" && k !== "fijo" && opts.some(', 'false && opts.some(', 'no guarda una opción con precio', 'proOpciones'],
];
let bien = 0;
for (const [f, a, b, msg, g = G] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'), n = orig.split(a).length - 1;
  if (n !== 1) { console.log(`  ✗ el lugar a cambiar aparece ${n} veces en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let l = [];
  try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); } catch (e) { l = String(e.stderr).split('\n').filter((x) => x.includes(`[${g}]`)); } finally { fs.writeFileSync(ruta, orig); }
  const suya = l.some((x) => x.includes(msg)); if (suya) bien++;
  console.log(`  ${suya ? '✓' : '✗'} ${msg}${suya ? '' : ` → ${l[0] ? 'otro mensaje: ' + l[0].trim().slice(0, 200) : 'el guardián no falló'}`}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
