// Seguridad · S-47 · Prueba al revés del guardián videoEnSuSitio (un video está en su dirección pública mientras se ve en la página): se quita cada pieza de la
// regla, el guardián debe fallar con SU nombre y nombrar el archivo de la regla; se restaura.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'videoEnSuSitio', W = 'apps/web', L = `${W}/lib`;
const A = `${L}/video-archivo.ts`, M = 'packages/db/migrations/1128_video_en_su_sitio.sql', S = `${W}/app/api/negocio/video/route.ts`, V = `${L}/video-negocio.ts`, MD = `${L}/medios.ts`, RU = `${W}/app/api/medios/video/[id]/[archivo]/route.ts`,
  AC = `${W}/app/admin/acciones-colas.ts`, AN = `${W}/app/admin/acciones-negocios.ts`, BO = `${L}/borde.ts`, NP = 'infra/pruebas/nginx-pruebas.conf', NQ = 'infra/produccion/nginx-produccion.conf';
const casos = [
  [G, S, 'cv = claveOriginal(id, "mp4")', 'cv = `v/${id}.mp4`', 'la subida escribe en v/'],
  [G, S, 'id: fila.id, segundos: p.segundos }', 'id: fila.id, segundos: p.segundos, src: urlPublica(`v/${id}.mp4`) }', 'la respuesta trae la dirección'],
  [G, S, ', huella: true }', ' }', 'la subida no guarda la huella de lo que llegó'],
  [G, A, 'if (!(await copiar(claveOriginal(uuid, "jpg"), cp, TIPO.jpg)) || !(await copiar(claveOriginal(uuid, "mp4"), cv, TIPO.mp4))) return nada("sin_copia");', '', 'publica sin comprobar la copia'],
  [G, A, 'const R = await tomarFilas(c, url);', 'const R = F;', 'publica sin volver a mirar con las filas tomadas'],
  [G, A, '  if (!o?.bytes) return copiar(pub, priv, TIPO[e]);\n', '  if (!o?.bytes) return true;\n', 'saca sin guardar antes el único que hay'],
  [G, A, 'return !!x && copiar(pub, `${ORIGINAL_VIDEO}${uuid}.${x.slice(0, 16)}.${e}`, TIPO[e]);', 'return true;', 'saca el distinto sin guardarlo aparte'],
  [G, A, 'if (ia.etag && ia.etag === ib.etag) return true;', 'return true;', 'la copia se compara solo por tamaño'],
  [G, A, '    await borrarObjeto(cp);\n', '', 'la portada se queda'],
  [G, A, "v.status in ('revision', 'aprobado', 'oculto')`", "v.status <> 'quitado'`", 'da el video de uno no aprobado'],
  [G, A, 'duenoLoVe: v.status !== "oculto"', 'duenoLoVe: true', 'el dueño ve el que ocultó el equipo'],
  [G, MD, 'if (esOriginalVideo(clave)) {', 'if (false) {', 'borrarObjeto acepta un original'],
  [G, `${L}/comunidad.ts`, 'export const UUID =', 'export const zz = (k: string) => borrarObjeto(`privado/v/${k}.mp4`);\nexport const UUID =', 'otro archivo borra en privado/v/'],
  [G, `${L}/comunidad.ts`, 'export const UUID =', 'export const zz = (k: string) => guardarObjeto(`v/${k}.mp4`, Buffer.alloc(1), "video/mp4");\nexport const UUID =', 'otro archivo escribe en v/'],
  [G, `${L}/comunidad.ts`, 'export const UUID =', 'export const zz = (k: string) => copiarObjeto(k, k, "video/mp4");\nexport const UUID =', 'otro archivo copia dentro del almacén'],
  [G, AC, 'conciliarYa(video)', 'conciliarYa()', 'aprobar no concilia'],
  [G, AN, '  if (r.ok) await (await import("@/lib/video-archivo")).conciliarNegocio(id); // S-47 · su video sale con él y vuelve con él\n  // Decisión DE', '  // Decisión DE', 'suspender un negocio no concilia'],
  [G, AN, '    await auditar(c, { actor: s.id, action: ocultar ? "negocio.video.ocultar"', '    if (ocultar) await auditar(c, { actor: s.id, action: ocultar ? "negocio.video.ocultar"', 'restaurar no queda en la auditoría'],
  [G, AN, 'after: { estado: ocultar ? "oculto" : "visible" }, reason: m });\n    nombre', 'after: { estado: ocultar ? "oculto" : "visible" } });\n    nombre', 'la auditoría sin el motivo'],
  [G, AN, '"Restored. It’s back on their page if the business is active and Pro."));', '"Restored. It’s back on their page if the business is active and Pro."), true);', 'ocultar y restaurar sin motivo'],
  [G, `${L}/suscripcion.ts`, 'conciliarPronto(negocio)', 'videosAdmin()', 'cambiar el plan no concilia'],
  [G, `${L}/barrido.ts`, '["videos", async () => (await import("./video-archivo")).barrerVideos()],', '', 'el barrido no corre'],
  [G, RU, 'const v = await videoGuardado(id);', 'const rango = req.headers.get("range"); void rango;\n  const v = await videoGuardado(id);', 'la ruta mira Range antes que el permiso'],
  [G, RU, 'if (!s || !(s.puede("neg", "ver") || colasVisibles(s).includes("medios"))) return no();', 'if (!s) return no();', 'la ruta sin el permiso del equipo'],
  [G, RU, 'if (s.cities.length && !s.cities.includes(v.ciudad)) return no();', '', 'la ruta sin mirar la ciudad'],
  [G, RU, 'if (await esSuNegocio(db(), s.id, v.negocio)) return no();', '', 'la ruta con el de su negocio'],
  [G, RU, 'const cab = { "cache-control": "private, no-store"', 'const cab = { "cache-control": "public, max-age=60"', 'la ruta deja guardar el video'],
  [G, V, 'select id::text, status, seconds, reject_reason, motivo_codigo', 'select id::text, poster_url, status, seconds, reject_reason, motivo_codigo', 'el panel usa la dirección pública'],
  [G, M, 'and not video_se_ve(v.id) order by', 'order by', 'el barrido no pregunta si se ve'],
  [G, NP, 'proxy_pass http://127.0.0.1:3902/v/;', 'proxy_pass http://127.0.0.1:3902/;', 'nginx de pruebas sin su ubicación'],
  [G, NQ, 'location /medios/v/ {', 'location /medios/zz/ {', 'nginx de producción sin su ubicación'],
  ['videoSoloAprobado', V, 'and v.publico_at is not null ', '', 'la página muestra uno sin su copia puesta'],
  ['bordeSueltaLoBorrado', BO, '|v/${UUID}\\\\.(?:mp4|jpg)', '', 'v/ fuera del borde'],
];
const lineas = (g) => { try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe', maxBuffer: 64 << 20 }); return []; } catch (e) { return String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${g}]`)); } };
const ANTES = {}; for (const g of new Set(casos.map((x) => x[0]))) { ANTES[g] = new Set(lineas(g)); if (ANTES[g].size) console.log(`  ✗ el guardián no está limpio al empezar: ${[...ANTES[g]][0]}`); }
let bien = 0, total = 0;
for (const [g, f, a, b, que] of casos) {
  total++;
  const ruta = path.join(R, f);
  if (!fs.existsSync(ruta)) { console.log(`  ✗ no existe ${f}`); continue; }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { console.log(`  ✗ no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let l; try { l = lineas(g).filter((x) => !ANTES[g].has(x) && x.includes(f)); } finally { fs.writeFileSync(ruta, orig); }
  if (l.length) bien++;
  console.log(`  ${l.length ? '✓' : '✗'} ${g} al revés (${f.split('/').pop()}: ${que})${l[0] ? ' → ' + l[0].trim().slice(0, 150) : ''}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio && !Object.values(ANTES).some((x) => x.size) ? 0 : 1);
