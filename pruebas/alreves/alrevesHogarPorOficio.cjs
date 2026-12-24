// Prueba al revés de solicitudHogarPorOficio (23 dic, Hogar H-2; guardianes/fragmentos/solicitud-hogar-por-oficio.mjs): un defecto por regla; el guardián tiene que fallar con SU mensaje.
// Solo textos (sin base). Lo que pasa de verdad: pruebas/e2e/hogar-hasta-3.cjs. Los topes y los candados: alrevesC2b3.cjs (pqTopesYUnaAbierta).
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'solicitudHogarPorOficio', S = 'apps/web/lib/solicitudes.ts', SC = 'apps/web/lib/solicitudes-comun.ts', M = 'packages/db/migrations/0758_mudanza_sin_clasificar_y_renovada.sql', CO = 'infra/pruebas/contenido.sql', V = 'apps/web/lib/visitas.ts', TS = 'apps/web/lib/total-servicio.ts';
// [archivo, texto (una vez), cambio, mensaje que tiene que salir (null = control)]
const casos = [
  [SC, 'una: "especialidad", modos: "(\'pq\', \'pre\')"', 'una: "especialidad", modos: "(\'pq\')"', 'la fila de Hogar en el registro'],
  [S, '    const rubro = rubroDe(s.cat);\n', '    const rubro = s.cat === "NEG-AUTO" ? "auto" : "hogar";\n', 'el rubro sale del registro'],
  [S, " and solicitud_admitida(b.id, ${sub})\n", '\n', 'RECIBE_HOGAR'],
  [S, '${RECIBE_HOGAR("item_subcategoria(i.id)")}', "b.status = 'active'", 'miran las mismas condiciones'],
  [S, "when 'sin_punto_destino' then 'sin_punto'", "when 'sin_punto_destino' then null", 'MOTIVO_CASA'],
  [S, "array['dueno','land'] and not", "array['ninguno'] and not", 'MOTIVO_CASA'],
  [S, '(o.sub is null or coalesce(i.subcategory_id, tp.subcategory_id) = o.sub)', '(true)', 'candHogar'],
  [S, "(b.id = $1 or (coalesce(st.plan, 'free') = 'pro' and (o.sub", "(b.id = $1 or (true and (o.sub", 'candHogar'],
  [S, 'const malo = elegidos.find((x) => !x!.ok);', 'const malo = undefined as CandPq | undefined;', 'el servidor niega'],
  [S, ' and ${MOTIVO_CASA} is null', '', 'vuelve a mirar la zona'],
  [M, " and btrim(coalesce(l.number, '')) <> ''", '', 'solicitud_admitida'],
  [M, "l.status in ('review', 'valid')", "l.status <> 'withdrawn'", 'solicitud_admitida'],
  [M, " and not (p_sub is null and exists (select 1 from businesses n where n.id = p_negocio and 'NEG-HOGAR-47' = any (n.subcategory_ids)))", '', 'también si el servicio no tiene subcategoría'],
  [M, "coalesce(l.expires_on >= fecha_en_ciudad(l.city_id, now()), true)", 'true', 'solicitud_admitida'],
  [S, "x.status in ('rng', 'see', 'ten', 'con') and r.valid_until > now() and coalesce(", 'r.valid_until > now() and coalesce(', 'no ocupa lugar'],
  [S, " and r.valid_until > now() and coalesce((x.reply->>'hasta')::timestamptz > now(), true))", ' and r.valid_until > now())', 'no ocupa lugar'],
  [S, 'form = { clave: f.clave, svc: s.name, k: s.k, origen: s.id, nota, areas,', 'form = { clave: f.clave, svc: s.name, k: s.k, origen: s.id, nota, resp: f.resp, areas,', 'nunca dentro de form'],
  [CO, "el contenido de Hogar no corre aqui';\n  end if;\n", "el contenido de Hogar no corre aqui';\n  end if;\n  update service_templates set attrs = '{\"p\": 1}' where subcategory_id = 'NEG-HOGAR-47';\n", 'ninguna plantilla tocada'],
  [S, 'respuestasDe(f.resp, (await pideEm(f.ek)).preguntas)', 'respuestasDe(f.resp, [])', 'pasan por sus preguntas'],
  [S, "case when not $3::boolean and v.vivo then r.customer_answers end as resp,", 'r.customer_answers as resp,', 'nunca la vista del equipo'],
  [S, "x!.item, k++, x!.visita]);", "x!.item, k++, null]);", 'guarda la visita que enseñó la lista'],
  [S, 'if (que !== "no" && !vis.ok) return', 'if (que === "see" && !vis.ok) return', 'no pasa de la que vio la persona'],
  [SC, '{ ok: (visita ?? vista) <= vista,', '{ ok: (visita ?? vista) <= vista * 2,', 'no pasa de la que vio la persona'],
  [S, "  t.shown_visit_cents, (select ip.price_cents", "  (select ip.price_cents", 'VISITA_COT'],
  [V, 's = conVisitaCot(P.s, visitaCot);', 's = P.s;', 'cobran la visita del presupuesto'],
  [SC, '{ ...s, k: "pres", cents: visita,', '{ ...s, cents: visita,', 'es un precio cerrado'],
  [SC, ' min: undefined, mh: undefined,', '', 'es un precio cerrado'],
  [TS, ', s.visita ?? Infinity)', ', Infinity)', 'no pasa de lo que cuesta'],
  [S, 'export async function candidatosPq(', '// quién recibe en Hogar\nexport async function candidatosPq(', null],
];
let bien = 0;
for (const [f, a, b, msg] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'), n = orig.split(a).length - 1;
  if (n !== 1) { console.log(`  ✗ el lugar a cambiar aparece ${n} veces en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let l = [];
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { l = String(e.stderr).split('\n').filter((x) => x.includes(`[${G}]`)); } finally { fs.writeFileSync(ruta, orig); }
  const suya = msg === null ? l.length === 0 : l.some((x) => x.includes(msg)); if (suya) bien++;
  console.log(`  ${suya ? '✓' : '✗'} ${msg ?? 'control: no cae'}${suya ? '' : ` → ${l[0] ? 'otro mensaje: ' + l[0].trim().slice(0, 200) : 'el guardián no falló'}`}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} casos bien · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
