// 14 dic (Seguridad · S-14) · Guardián simbolizarAparte: simbolizar las pilas de error que llegan del navegador tiene un costo con techo fijo y no
// compite con lo que atiende a la gente (como Sentry: la simbolización va aparte, con tope de costo, y una pila que no se puede simbolizar queda cruda).
// Tres protecciones, cada una con su mensaje:
//   (a) lista cerrada: lib/errores/simbolizar.ts solo abre los mapas de ESTE build (la carpeta de mapas del build, listada una vez por proceso);
//       un archivo fuera de la lista queda crudo antes de tocar la caché o el disco, y solo abrir() lee un mapa (llamado solo desde cargar());
//   (b) tope compartido de mapas NUEVOS por minuto (rate_counters «errores_mapas», aparte del tope de pedidos), mirado antes de abrir y después de
//       la caché (lo ya abierto no gasta el tope), con un número chico; la caché por proceso con techo;
//   (c) fuera de la ruta que responde: recibirError deja tapar, simbolizar y guardar para after() (no espera a guardar ni simboliza), la ruta
//       /api/errores no simboliza, y solo lib/errores/ingesta.ts (en guardar) llama a simbolizar; solo huella.ts usa simbolizar.ts.
// Corre solo: «node guardianes/fragmentos/simbolizar-aparte.mjs». Al revés: pruebas/alreves/alrevesSimbolizarAparte.cjs.
const G = "simbolizarAparte";
export const NOMBRE = G;

const S = "apps/web/lib/errores/simbolizar.ts", I = "apps/web/lib/errores/ingesta.ts", H = "apps/web/lib/errores/huella.ts", R = "apps/web/app/api/errores/route.ts";

// El cuerpo de una función de primer nivel (hasta la primera «}» al comienzo de una línea), como cuerpoFn de guardianes/run.mjs.
const cuerpo = (t, nombre) => {
  const i = t.search(new RegExp(`\\n(?:export )?(?:async )?function ${nombre}\\(`));
  if (i < 0) return "";
  const j = t.indexOf("\n}", i + 1);
  return t.slice(i, j < 0 ? undefined : j + 2);
};

export function simbolizarAparte({ existsSync, falla, sinComent, codigo }) {
  for (const f of [S, I, H, R]) if (!existsSync(f)) return falla(G, f, 0, "falta una pieza de la simbolización de errores");
  const s = sinComent(S), i = sinComent(I), r = sinComent(R);

  // (a) Lista cerrada
  const cargar = cuerpo(s, "cargar"), lista = cuerpo(s, "mapasDelBuild"), abrir = cuerpo(s, "abrir");
  const iLista = cargar.indexOf("if (!(await mapasDelBuild()).has(rel)) return null;"), iCache = cargar.indexOf("cache.get(rel)"), iAbrir = cargar.indexOf("abrir(rel)");
  if (iLista < 0 || iCache < 0 || iAbrir < 0 || iLista > iCache || iLista > iAbrir)
    falla(G, S, 0, "lista cerrada: cargar() mira que el archivo esté entre los mapas de este build (mapasDelBuild) antes de la caché y de abrir");
  if (!/delBuild \?\?= /.test(lista) || !/path\.join\(raiz, "static"\)/.test(lista) || !/\.endsWith\("\.js\.map"\)/.test(lista) || !/const raiz = RAIZ\(\)/.test(lista))
    falla(G, S, 0, "lista cerrada: mapasDelBuild() sale de la carpeta de mapas de este build (RAIZ()/static, los .js.map), una vez por proceso");
  const fuera = s.replace(abrir, "");
  if (!abrir || /\breadFile(?:Sync)?\(|createReadStream\(|\bopen(?:Sync)?\(/.test(fuera))
    falla(G, S, 0, "lista cerrada: solo abrir() lee un mapa del disco");
  if ((s.match(/\babrir\(/g) ?? []).length !== 2 || !/\babrir\(/.test(cargar))
    falla(G, S, 0, "lista cerrada: abrir() se llama solo desde cargar() (después de la lista y del tope)");

  // (b) Tope de mapas nuevos
  const iTope = cargar.indexOf('if (!(await dentroDelTope("errores_mapas", "todo", MAPAS_NUEVOS_POR_MINUTO))) return null;');
  if (iTope < 0 || iTope < iLista || iTope < iCache || iTope > iAbrir)
    falla(G, S, 0, "tope de mapas nuevos: cargar() gasta el tope compartido «errores_mapas» antes de abrir un mapa (después de la lista y de la caché)");
  const tope = Number(/^export const MAPAS_NUEVOS_POR_MINUTO = (\d+);$/m.exec(s)?.[1] ?? 0);
  if (!(tope >= 1 && tope <= 60)) falla(G, S, 0, "tope de mapas nuevos: MAPAS_NUEVOS_POR_MINUTO es un número chico (1 a 60)");
  if (!/const m = \(async \(\)[^\n]*=> \{\n\s*if \(!\(await dentroDelTope\("errores_mapas"[^\n]*\n\s*return abrir\(rel\);\n\s*\}\)\(\);\n\s*cache\.set\(rel, m\);/.test(cargar))
    falla(G, S, 0, "tope de mapas nuevos: cargar() guarda la promesa en la caché ANTES de esperar el tope (dos pedidos a la vez del mismo mapa se abren una sola vez)");
  if (!/\blstat\(/.test(abrir) || /\bstat\(/.test(s.replace(/\blstat\(/g, "")) || !/isFile\(\)/.test(abrir))
    falla(G, S, 0, "lista cerrada: abrir() mira con lstat que sea un archivo (no sigue enlaces simbólicos)");
  if (!/if \(!out\.size\) delBuild = null;/.test(lista))
    falla(G, S, 0, "lista cerrada: mapasDelBuild() no guarda una lista vacía (si la carpeta aún no existe, se vuelve a mirar)");
  const techo = Number(/if \(cache\.size > (\d+)\) cache\.delete\(/.exec(cargar)?.[1] ?? 0);
  if (!(techo >= 1 && techo <= 12)) falla(G, S, 0, "tope de mapas nuevos: la caché de mapas abiertos por proceso tiene techo (≤ 12)");

  // (c) Fuera de la ruta que responde
  const recibir = cuerpo(i, "recibirError"), servidor = cuerpo(i, "recibirErrorServidor"), guardar = cuerpo(i, "guardar");
  if (!/after\(\(\) => guardar\(/.test(recibir) || /await guardar\(|return guardar\(|simbolizar\(|original\(/.test(recibir) || !/import \{ after \} from "next\/server";/.test(i))
    falla(G, I, 0, "fuera de la ruta que responde: recibirError deja tapar, simbolizar y guardar para after() y no los espera");
  const iPermitir = recibir.indexOf("await permitir("), iAfter = recibir.indexOf("after(");
  if (iPermitir < 0 || iAfter < 0 || iPermitir > iAfter)
    falla(G, I, 0, "fuera de la ruta que responde: recibirError pasa por permitir() (los topes) antes de after(): lo descartado no gasta trabajo");
  if (!/after\(\(\) => guardar\([^\n]*\.then\(\(r\) => \{ if \(!r\.ok\) return perdido\(\); \}, \(\) => perdido\(\)\)\);/.test(recibir)
      || !/const perdido = \(\) => sumarTope\("errores_descartados", "perdidos"\)\.then\(\(\) => undefined, \(\) => undefined\);/.test(i))
    falla(G, I, 0, "fuera de la ruta que responde: el manejador de after() cuenta lo que no se guardó (guardar lanza u ok:false → perdido(), contado con sumarTope) y no lo pierde en silencio");
  if ((i.match(/\bsimbolizar\(/g) ?? []).length !== 1 || !/\bsimbolizar\(crudo\)/.test(guardar) || (i.match(/\bguardar\(/g) ?? []).length !== 3 || !/guardar\([^\n]*"servidor"/.test(servidor))
    falla(G, I, 0, "fuera de la ruta que responde: solo guardar() simboliza, y guardar() se llama desde after() o para los errores del servidor (sin simbolizar)");
  if (/errores\/(?:huella|simbolizar)"|\bsimbolizar\(|\boriginal\(/.test(r) || !/recibirError\(/.test(r))
    falla(G, R, 0, "fuera de la ruta que responde: /api/errores no simboliza (pasa por recibirError)");
  for (const f of codigo) {
    if (!/^apps\/.*\.(tsx?|mjs|cjs)$/.test(f) || f === H || f === I || f === S) continue;
    const t = sinComent(f);
    if (/from "(?:\.|@\/lib\/errores|\.\.?\/[^"]*errores)\/(?:simbolizar|huella)"/.test(t) && /\b(?:simbolizar|original)\b/.test(t))
      falla(G, f, 0, "fuera de la ruta que responde: solo lib/errores/ingesta.ts (en guardar, después de responder) simboliza");
  }
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const fs = await import("node:fs");
  const fallos = [];
  const falla = (g, f, l, msg) => fallos.push(`[${g}] ${f}${l ? ":" + l : ""} — ${msg}`);
  const sinComent = (f) => fs.readFileSync(f, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  simbolizarAparte({ existsSync: fs.existsSync, falla, sinComent, codigo: [] });
  if (fallos.length) { console.error(`\n✗ ${fallos.length} fallo(s) de guardianes:\n` + fallos.map((x) => "  " + x).join("\n") + "\n"); process.exit(1); }
  console.log(`✓ guardianes: ${NOMBRE} (simbolizar con lista cerrada, tope de mapas nuevos y fuera de la ruta que responde) — sin fallos`);
}
