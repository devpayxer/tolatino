// Prueba al revés de simbolizarAparte (14 dic · Seguridad · S-14). Cada caso quita o afloja una protección de la simbolización de errores (la lista
// cerrada de los mapas de este build, el tope compartido de mapas nuevos, la caché con techo, y que la respuesta no espere a simbolizar) y el
// guardián tiene que fallar con SU mensaje; después se restaura y los guardianes quedan limpios. Contra el servidor: pruebas/e2e/beta8f.cjs (8).
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'simbolizarAparte';
const S = 'apps/web/lib/errores/simbolizar.ts', I = 'apps/web/lib/errores/ingesta.ts', RU = 'apps/web/app/api/errores/route.ts', AD = 'apps/web/lib/errores/admin.ts';
let bien = 0, total = 0;
const caso = (ok, que, extra = '') => { total++; if (ok) bien++; console.log(`  ${ok ? '✓' : '✗'} ${que}${extra ? ' → ' + extra : ''}`); };
const LISTA = 'lista cerrada: cargar()', CARPETA = 'lista cerrada: mapasDelBuild()', LEE = 'lista cerrada: solo abrir() lee', ABRE = 'lista cerrada: abrir() se llama solo',
  TOPE = 'tope de mapas nuevos: cargar() gasta', CHICO = 'tope de mapas nuevos: MAPAS_NUEVOS_POR_MINUTO', TECHO = 'tope de mapas nuevos: la caché',
  ESPERA = 'fuera de la ruta que responde: recibirError', GUARDAR = 'fuera de la ruta que responde: solo guardar()', RUTA = 'fuera de la ruta que responde: /api/errores',
  PROMESA = 'tope de mapas nuevos: cargar() guarda la promesa', LSTAT = 'lista cerrada: abrir() mira con lstat', VACIA = 'lista cerrada: mapasDelBuild() no guarda una lista vacía',
  PERMITIR = 'fuera de la ruta que responde: recibirError pasa por permitir()', PERDIDO = 'fuera de la ruta que responde: el manejador de after() cuenta',
  OTRO = 'fuera de la ruta que responde: solo lib/errores/ingesta.ts';
const casos = [
  // (a) lista cerrada
  [S, '  if (!(await mapasDelBuild()).has(rel)) return null;   // fuera de la lista cerrada: crudo, sin abrir nada\n', '', LISTA],
  [S, '.has(rel)) return null;', '.size) return null;', LISTA],
  [S, '    await rec(path.join(raiz, "static"));', '    await rec(path.join(raiz, ".."));', CARPETA],
  [S, 'delBuild ??= (async', 'delBuild = (async', CARPETA],
  [S, '  const L = m?.lineas[linea - 1];', '  const L = m?.lineas[linea - 1] ?? JSON.parse(await readFile(archivo, "utf8"));', LEE],
  [S, '  const m = await cargar(archivo);', '  const m = await cargar(archivo) ?? await abrir(archivo);', ABRE],
  // (b) tope de mapas nuevos y techo de la caché
  [S, '  if (!(await dentroDelTope("errores_mapas", "todo", MAPAS_NUEVOS_POR_MINUTO))) return null;\n', '', TOPE],
  [S, 'dentroDelTope("errores_mapas"', 'dentroDelTope("errores"', TOPE],
  [S, 'export const MAPAS_NUEVOS_POR_MINUTO = 20;', 'export const MAPAS_NUEVOS_POR_MINUTO = 5000;', CHICO],
  [S, '  if (cache.size > 12) cache.delete(', '  if (cache.size > 500) cache.delete(', TECHO],
  // promesa en la caché antes del tope, lstat, lista vacía
  [S, '  cache.set(rel, m);\n', '', PROMESA],
  [S, '  const st = await lstat(f).catch(() => null);', '  const st = await stat(f).catch(() => null);', LSTAT],
  [S, '    if (!out.size) delBuild = null;', '    if (!out.size) delBuild = delBuild;', VACIA],
  // (c) la respuesta no espera a simbolizar
  [I, '.then((r) => { if (!r.ok) return perdido(); }, () => perdido())', '.then(() => undefined, () => undefined)', PERDIDO],
  [I, '() => perdido()));', '() => undefined));', PERDIDO],
  [I, 'const perdido = () => sumarTope("errores_descartados", "perdidos")', 'const perdido = () => Promise.resolve(0)', PERDIDO],
  [I, '  if (!(await permitir(e.dev, e.ip, { global: lim.errores_por_minuto, dev: lim.errores_por_dispositivo }))) return { ok: false, por: "limite" };\n', '', PERMITIR],
  [I, '  after(() => guardar(e, b, tipo, ua, app).then((r) => { if (!r.ok) return perdido(); }, () => perdido()));', '  await guardar(e, b, tipo, ua, app);', ESPERA],
  [I, '  return { ok: true, grupo: null };', '  return guardar(e, b, tipo, ua, app);', ESPERA],
  [I, '  if (!texto(b.mensaje, 2000).trim() && !texto(b.stack, 16384).trim()) return { ok: false, por: "invalido" };', '  if (!(await simbolizar(texto(b.stack, 16384))).ok && !texto(b.mensaje, 2000).trim()) return { ok: false, por: "invalido" };', ESPERA],
  [I, '"servidor", "", null);', '"js", "", null);', GUARDAR],
  [RU, 'import { recibirError } from "@/lib/errores/ingesta";\n', 'import { recibirError } from "@/lib/errores/ingesta";\nimport { simbolizar } from "@/lib/errores/huella";\nvoid simbolizar;\n', RUTA],
  [AD, 'import { descartados, perdidos } from "./ingesta";\n', 'import { descartados, perdidos } from "./ingesta";\nimport { original } from "./simbolizar";\nexport const _o = original;\n', OTRO],
];
const correr = () => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return []; }
  catch (e) { return String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)); }
};
// Sin cambios, el guardián pasa (si no, ningún caso dice nada).
caso(correr().length === 0, `${G} pasa sobre el árbol tal como está`);
// Cada caso es único y cada texto que se cambia está UNA vez en su archivo (si no, el caso no sabe qué rompe).
{ const vistos = new Set(); for (const [f, a] of casos) { const k = `${f}|${a}`; if (vistos.has(k)) { total++; console.log(`  ✗ caso repetido en ${f}: ${a.slice(0, 70)}`); } vistos.add(k); } }
for (const [f, a] of casos) { const t = fs.readFileSync(path.join(R, f), 'utf8'); if (t.split(a).length !== 2) { total++; console.log(`  ✗ el texto a cambiar no está exactamente una vez en ${f}: ${a.slice(0, 70)}`); } }
for (const [f, a, b, msg] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let lineas; try { lineas = correr(); } finally { fs.writeFileSync(ruta, orig); }
  const l = lineas.find((x) => x.includes(msg));
  caso(!!l, `${G} al revés (${path.basename(f)}: «${a.trim().split('\n')[0].slice(0, 60)}»)`, l ? l.trim().slice(0, 200) : lineas.length ? 'otro mensaje: ' + lineas[0].trim().slice(0, 160) : 'el guardián no falló');
}
let limpio = true;
if (!require('../lib/alreves-fin.cjs')(R, { mostrar: true })) limpio = false;
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
