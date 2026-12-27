// Al revés del guardián altaConDestino (23 dic, alta): se inyecta cada defecto en la config, el destino o el servidor y el guardián tiene que caer con SU mensaje.
const ENT = require('../lib/entorno.cjs'), fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'altaConDestino';
const F = 'docs/diseno/pantallas/datos/onb-neg-flow.js', D = 'apps/web/lib/onb/destinos.ts', A = 'apps/web/lib/onb/alta-respuestas.ts', P = 'apps/web/app/(app)/publica/acciones.ts';
const casos = [
  // Una pregunta nueva sin destino (lo que pide el encargo).
  [F, "        { k: 'ccis', type: 'yn',", "        { k: 'nueva', type: 'yn', t: ['Tienes patio', 'You have a yard'], def: false },\n        { k: 'ccis', type: 'yn',", 'la pregunta NEG-NINOS.nueva no tiene destino'],
  [D, 'g1: d("items.svc_attrs"', 'g2: d("items.svc_attrs"', 'NEG-DEPORTE.g2 tiene destino y ya no se pregunta'],
  [D, 'guard: d("insc_settings.childcare"', 'guard: d("insc_settings.guarderia_no"', 'insc_settings.guarderia_no no existe'],
  [D, 'R + "autoTaller"', 'R + "autoNada"', 'autoNada no existe'],
  [A, 'if (r.ccis !== undefined) van(await guardarNinos(c, id, { ccis: r.ccis === true }, yo));', 'van(await guardarNinos(c, id, { ccis: true }, yo));', 'ninos() no lee r.ccis'],
  // La respuesta de fábrica vuelve (el cover de $10, los 21 años).
  [F, "min: 0, max: 60, step: 5, def: null }", "min: 0, max: 60, step: 5, def: 10 }", 'NEG-NOCHE.cover trae 10 de fábrica'],
  // Lo que vendes vuelve a salir marcado o con precio, o con carros de muestra.
  [F, 'let on = 0, p = 0, u = it.u;', 'let on = it.on, p = it.p, u = it.u;', 'sale marcado o con precio sin que el dueño lo diga'],
  [P, 'await aplicarRespuestas(c, {', 'if (false) await otra(c, {', 'aplica las respuestas (aplicarRespuestas) dentro de su transacción'],
  [P, 'd.own = d.cat ? limpiasC1(d) : {};', '', 'antes de validar los pasos'],
  [A, "'review', 'publica'", "'valid', 'publica'", 'nunca escribe una licencia verificada'],
  [A, "select 'lic', 'license', id::text", "select 'nuevo', 'license', id::text", 'con su caso en la cola Licencias'],
];
let bien = 0;
for (const [f, a, b, msg] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'), n = orig.split(a).length - 1;
  if (n !== 1) { console.log(`  ✗ el lugar a cambiar aparece ${n} veces en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let l = [];
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { l = String(e.stderr).split('\n').filter((x) => x.includes(`[${G}]`)); } finally { fs.writeFileSync(ruta, orig); }
  const suya = l.some((x) => x.includes(msg)); if (suya) bien++;
  console.log(`  ${suya ? '✓' : '✗'} ${msg}${suya ? '' : ` → ${l[0] ? 'otro mensaje: ' + l[0].trim().slice(0, 200) : 'el guardián no falló'}`}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
