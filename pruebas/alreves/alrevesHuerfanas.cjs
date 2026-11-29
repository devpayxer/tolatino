// Prueba al revés de almacenSinHuerfanas (29 nov, 0250 · LAUNCH 9b «Purga 0248: la fila de una foto se da por hecha cuando su lista de llaves está
// completa, no comprobando el almacén»): ListObjectsV2 firmado con su consulta, el barrido de huérfanas que recorre cada prefijo de fotos, decide por
// las filas (la edad primero; lo vivo gana; lo que espera su purga es de su purga; lo desconocido NUNCA se borra), por tandas contra índices, con su
// cursor, su tope y su margen de Configuración y su aviso una vez por pasada; la base de la 0250; Sistema › Salud; y sus pruebas.
// Cada caso mete el defecto y el guardián tiene que fallar con SU mensaje; después se restaura y los guardianes quedan limpios.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'almacenSinHuerfanas';
const M = 'apps/web/lib/medios.ts', A = 'apps/web/lib/almacen-huerfanas.ts', BR = 'apps/web/lib/barrido.ts', SQL = 'packages/db/migrations/0250_almacen_huerfanas.sql',
  SL = 'apps/web/lib/sistema/salud.ts', SS = 'apps/web/app/admin/SistemaSalud.tsx', RC = 'apps/web/app/api/reclamo/documento/route.ts', PS = 'apps/web/app/admin/sistema/salud/page.tsx';
let bien = 0, total = 0;
const caso = (ok, que, extra = '') => { total++; if (ok) bien++; console.log(`  ${ok ? '✓' : '✗'} ${que}${extra ? ' → ' + extra : ''}`); };
const casos = [
  // (1) ListObjectsV2 firmado con su consulta.
  [M, '  const canon = [metodo, u.pathname, q, ', '  const canon = [metodo, u.pathname, "", ', 'firmar: la consulta va en la petición canónica de SigV4'],
  [M, '  if (q) u.search = q;', '  if (q) u.search = new URLSearchParams(consulta).toString();', 'firmar: la consulta va en la petición canónica de SigV4'],
  [M, "encodeURIComponent(s).replace(/[!'()*]/g, ", "encodeURIComponent(s).replace(/[!']/g, ", 'consultaCanonica codifica cada par como pide RFC 3986'],
  [M, '  if (!/<\\/ListBucketResult>\\s*$/.test(texto) || !/<IsTruncated>(?:true|false)<\\/IsTruncated>/.test(texto)) throw new Error("almacenamiento: la lista llegó cortada (sin su cierre)");\n', '', 'listarObjetos lanza si la lista llegó cortada'],
  [M, '  if (o.token) { if (o.token.length > 1024 || /[\\u0000-\\u001f\\u007f]/.test(o.token)) throw new Error("token inválido"); q["continuation-token"] = o.token; }',
    '  if (o.token) { q["marker"] = o.token; }', 'listarObjetos: ListObjectsV2 (list-type=2)'],
  // (2) Cada prefijo de fotos: uno que falta, o una ruta nueva que guarda fotos donde el barrido no mira.
  [A, '"privado/m/", "privado/e/", "privado/r/"', '"privado/m/", "privado/r/"', 'PREFIJOS no recorre «privado/e/»'],
  [A, '["n/", PRIVADA_O, "privado/a/"', '["n/", "privado/a/"', 'PREFIJOS no recorre «privado/o/»'],
  [RC, 'clave = `privado/r/${id}.jpg`', 'clave = `privado/x/${id}.jpg`', 'una foto se guarda bajo «privado/x/»'],
  // decidir: la edad primero; lo vivo gana (también la copia); lo que espera su purga; lo desconocido nunca se saca.
  [A, '  if (ahora - o.fecha.getTime() < margenMs) return { d: "nueva" };\n  const f = deLaFoto(o.clave);', '  const f = deLaFoto(o.clave);\n  if (ahora - o.fecha.getTime() < margenMs) return { d: "nueva" };', 'decidir mira la edad ANTES que nada'],
  [A, '  if (suyas.some((r) => !r.purgada && apunta(r) && (f.fam !== "n" || !ocultaPorRevision(r)))) return { d: "viva" };', '  if (suyas.some((r) => r.id === f.uuid && !r.purgada && apunta(r) && (f.fam !== "n" || !ocultaPorRevision(r)))) return { d: "viva" };', 'decidir: una foto viva'],
  // Revisión de Fable de 415550c · Una retenida u oculta no hace viva su copia pública; sacarOculta, bajo candado y con su copia privada.
  [A, '  if (suyas.some((r) => !r.purgada && apunta(r) && (f.fam !== "n" || !ocultaPorRevision(r)))) return { d: "viva" };', '  if (suyas.some((r) => !r.purgada && apunta(r))) return { d: "viva" };', 'decidir: una foto viva'],
  [A, '  if (f.fam === "n" && suyas.some((r) => !r.purgada && apunta(r))) return { d: "oculta" };\n', '', 'es «oculta» (sigue descargable) y la saca sacarOculta'],
  [A, '      if (!t || esperado == null || t !== esperado) return "sin_copia";\n', '', 'sacarOculta saca la copia pública solo si su copia privada mide lo que su maestra'],
  [A, ' || t !== esperado) return "sin_copia";', ') return "sin_copia";', 'sacarOculta saca la copia pública solo si su copia privada mide lo que su maestra'],
  [A, 'from media where id = $1::uuid for update skip locked`', 'from media where id = $1::uuid for update`', 'sacarOculta toma el candado de TODAS sus filas sin esperar ninguna'],
  [A, '    if (a.length + b.length < todas) return "cambio";\n', '', 'sacarOculta toma el candado de TODAS sus filas sin esperar ninguna'],
  [A, '  if (deLaCola.some((d) => !d.hecha)) return { d: "en_purga" };\n', '', 'decidir: lo que espera su purga'],
  [A, '  return { d: "sin_explicar", motivo: suyas.length ? "otra_llave" : "sin_fila" };', '  return { d: "sacar", motivo: "purgada" };', 'decidir: lo que ninguna fila explica'],
  [A, '  if (!f) return { d: "sin_explicar", motivo: "no_es_foto" };', '  if (!f) return { d: "sacar", motivo: "purgada" };', 'decidir: lo que ninguna fila explica'],
  // barrerHuerfanas: solo saca lo que decidir dio por «sacar»; por tandas; su cursor; Configuración; el código del error; el aviso.
  [A, 'else if (dec.d === "sin_explicar") { sin.push(', 'else if (dec.d === "sin_explicar") { await borrarObjeto(x.clave); sin.push(', 'barrerHuerfanas saca del almacén solo lo que decidir dio por «sacar»'],
  [A, '      const antes = yaAnotadas.get(x.clave);', '      const antes = (await db().query<{ state: string }>(`select state from media_orphans where key = $1`, [x.clave])).rows[0]?.state;', 'barrerHuerfanas decide cada página por tandas'],
  [A, " and url like '/medios/%' and strpos(url, id::text) = 0`, [publicas]", '`, [publicas]', 'filasDe: las filas por tandas contra índices'],
  [A, 'listarObjetos({ prefijo: p.prefix, despuesDe: p.after_key, ', 'listarObjetos({ prefijo: p.prefix, despuesDe: null, ', 'el cursor (el prefijo y la última llave decidida)'],
  [A, "      where not exists (select 1 from (select started_at from media_orphan_passes order by id desc limit 1) q where q.started_at > now() - make_interval(mins => $2::int))\n", '', 'una pasada nueva empieza como mucho cada PASADA_CADA_MIN'],
  [A, 'await valores("huerfanas_tope_vuelta", "huerfanas_margen_min")', '{ huerfanas_tope_vuelta: 1000, huerfanas_margen_min: 60 }', 'el tope por vuelta y el margen salen de Configuración'],
  [A, 'ok ? null : `${codigo}: se reintenta al volver a verlo`', 'ok ? null : String(codigo)', 'lo anotado de un archivo que el almacén no dejó sacar es solo el código del error'],
  [A, 'unaVez: `almacen_sin_explicar:${x.id}`', 'unaVez: undefined', 'el aviso a los Admins por lo sin explicar'],
  [A, '    if (malos) throw new Error(', '    if (malos) console.error(', 'el aviso a los Admins por lo sin explicar'],
  // Solo desde el barrido central.
  [PS, '  const s = await requerir("sys", "ver");', '  const s = await requerir("sys", "ver"); await (await import("@/lib/almacen-huerfanas")).barrerHuerfanas();', 'barrerHuerfanas corre solo desde el barrido central'],
  [BR, '        ["almacenHuerfanas", async () => (await import("./almacen-huerfanas")).barrerHuerfanas()],\n', '', 'el barrido central no corre el barrido de huérfanas'],
  // (3) La base.
  [SQL, "where url like '/medios/%' and strpos(url, id::text) = 0;", "where url like '/medios/%';", 'media: el índice de las copias por su url'],
  [SQL, '  key           text not null unique', '  user_id       uuid references users (id),\n  key           text not null unique', 'media_orphans: un registro por llave del almacén, sin nada que apunte a una persona'],
  [SQL, "create unique index if not exists media_orphan_passes_abierta_idx on media_orphan_passes ((true)) where finished_at is null;", "create index if not exists media_orphan_passes_abierta_idx on media_orphan_passes (finished_at);", 'media_orphan_passes: la pasada con su cursor'],
  [SQL, "create index if not exists media_deletions_media_idx on media_deletions (media_id) where media_id is not null;\n", '', 'media_deletions: los índices por media_id y por url'],
  [SQL, "('huerfanas_margen_min', 60, 10080, 60,", "('huerfanas_margen_min', 1, 10080, 60,", 'Configuración › Retención: huerfanas_tope_vuelta y huerfanas_margen_min'],
  [SQL, "('almacen_sin_explicar', 'mod', null, false, 'nunca',", "('almacen_sin_explicar', 'mod', null, true, 'siempre',", 'la plantilla del aviso al equipo (almacen_sin_explicar), sin SMS'],
  // (4) Sistema › Salud.
  [SL, '    huerfanas: hu,\n', '    huerfanas: hu ?? null,\n', 'saludAdmin lee el barrido de huérfanas'],
  [SS, 'key: "huerf-sin", ', 'key: "huerf-otra", ', 'Sistema › Salud muestra el barrido de huérfanas'],
  // (5) Las pruebas dejan de mirarlo.
  ['pruebas/e2e/huerf9b.cjs', "'caso (a): la variante del ancho de la maestra", "'caso (a): la variante de la maestra", 'no comprueba «caso (a): la variante del ancho'],
  ['pruebas/e2e/huerf9b.cjs', '`por tandas contra índices: una vuelta', '`una vuelta', 'no comprueba «por tandas contra índices: una vuelta con 200 archivos vivos'],
  ['pruebas/e2e/datos9d.cjs', "'Sistema › Salud: el barrido de huérfanas del almacén (", "'Sistema › Salud: el barrido (", 'no comprueba «Sistema › Salud: el barrido de huérfanas del almacén'],
];
const correr = () => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return []; }
  catch (e) { return String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)); }
};
for (const [f, a, b, msg] of casos) {
  const ruta = path.join(R, f);
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ ${G}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let lineas; try { lineas = correr(); } finally { fs.writeFileSync(ruta, orig); }
  const l = lineas.find((x) => x.includes(msg));
  caso(!!l, `${G} al revés (${path.basename(path.dirname(f))}/${path.basename(f)}: «${msg}»)`, l ? l.trim().slice(0, 200) : lineas.length ? 'otro mensaje: ' + lineas[0].trim().slice(0, 160) : 'el guardián no falló');
}
let limpio = true;
if (!require('../lib/alreves-fin.cjs')(R, { mostrar: true })) limpio = false;
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
