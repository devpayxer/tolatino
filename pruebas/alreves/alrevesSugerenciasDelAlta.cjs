// Al revés del guardián sugerenciasDelAlta (23 dic, VI): se inyecta cada defecto y el guardián tiene que caer con SU mensaje.
const ENT = require('../lib/entorno.cjs'), fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'sugerenciasDelAlta', L = 'apps/web/lib/onb/', P = 'apps/web/app/(app)/publica/';
const casos = [
  // El fallo visto: la lista vieja sugiere algo sin mirar el catálogo.
  [L + 'datos.ts', "P('Defensa en corte'", "P('Asilo y refugio'", 'sin artículo en su lista aprobada'],
  [L + 'sugerencias-control.json', '["NEG-PRO-02", "llenado_del_formulario_n_400_con_tus_dat", 1]', '["NEG-PRO-02", "llenado_del_formulario_n_400_con_tus_dat", 0]', 'no es el que sale de los catálogos aprobados'],
  ['docs/diseno/plan/carga/tres-grupos.md', '| Vida Activa y Deporte | NEG-DEPORTE-01 | Membresía familiar | ABOGADO', '| Vida Activa y Deporte | NEG-DEPORTE-01 | Membresía familiar | NORMAL', 'no es el que sale de los catálogos aprobados'],
  [L + 'sugerencias-comun.ts', 'if (ids.length && !vivas.length) return true;', '', 'y su catálogo lo tiene retenido'],
  [L + 'sugerencias-comun.ts', 'if (vivas.some((s) => x[0].includes(s))) return true;', 'if (vivas.length) return false;', 'y su catálogo lo tiene retenido'],
  [L + 'sugerencias-comun.ts', 'if (!c) return true;', 'if (!c) return false;', 'sin saber el control, no se sugiere'],
  [P + 'logica.ts', '.filter((it: Fila) => !retenida(C, d.subs || [], it.n[0])).map(', '.map(', 'no pasa por la regla (retenida)'],
  [P + 'acciones.ts', 'd.control = d.cat ? (await controlAlta([d.cat]))[d.cat] : undefined;', '', 'tiene que poner él el control'],
  [L + 'sugerencias.ts', "or 'licencia' = any(t.marks)", '', 'ya no se lee la marca de licencia'],
  [L + 'sugerencias.ts', 'from subcategory_controls k', 'from subcategorias_controladas k', 'también con el catálogo apagado'],
  // Lo que cazó la revisión: la base trae en «normal» el artículo de una subcategoría retenida entera, y publicar() podría olvidar que venía retenido.
  [L + 'sugerencias-comun.ts', 'ret: enteras.has(sub) || (vivo', 'ret: (vivo', '(base cargada)'],
  [L + 'sugerencias-comun.ts', 'return !x[2] && !vivas', 'return !vivas', 'y nada lo retiene'],
  [L + 'sugerencias.ts', 'return arma(cats, D, {', 'return arma(cats, { ...D, enteras: {} }, {', 'el control se arma en otro lado'],
  [P + 'acciones.ts', '({ ...it, ret: true })', '({ ...it })', 'se guarda, y oculto'],
  [L + 'alta-lista.ts', '...(it.ret ? { sell: false } : {})', '...{}', 'se guarda, y oculto'],
];
let bien = 0;
for (const [f, a, b, msg] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'), i = orig.indexOf(a);
  if (i < 0) { console.log(`  ✗ no está en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, orig.split(a).join(b));
  let l = [];
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { l = String(e.stderr).split('\n').filter((x) => x.includes(`[${G}]`)); } finally { fs.writeFileSync(ruta, orig); }
  const suya = l.some((x) => x.includes(msg)); if (suya) bien++;
  console.log(`  ${suya ? '✓' : '✗'} ${msg}${suya ? '' : ` → ${l[0] ? 'otro mensaje: ' + l[0].trim().slice(0, 200) : 'el guardián no falló'}`}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
