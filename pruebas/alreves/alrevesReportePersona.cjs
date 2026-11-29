// Prueba al revés de reporteAPersonaQueExiste (29 nov; LAUNCH 9b «Llaves de texto 0255: lo que dejó la revisión de Fable», (1)): un reporte a una
// persona se guarda solo después de comprobar que la persona existe (si no, la llave foránea de user_stats_cache, por el disparador de las cifras, tumba
// el insert con un error en vez del mensaje). Cada caso rompe el código real a propósito y el guardián tiene que fallar con SU mensaje (o, en los de
// control, NO fallar); después se restaura y los guardianes quedan limpios. No toca la base: solo escribe archivos y los devuelve.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'reporteAPersonaQueExiste';
let bien = 0, total = 0;
const caso = (ok, que, extra = '') => { total++; if (ok) bien++; console.log(`  ${ok ? '✓' : '✗'} ${que}${extra ? ' → ' + extra : ''}`); };
const correr = () => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return []; }
  catch (e) { return String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)); }
};
const M = 'apps/web/lib/moderacion.ts', BUSCA = 'reportar busca a la persona', OTRO = 'content_reports';
// [archivo, texto bueno que se cambia, el defecto, mensaje que debe salir (null = el guardián NO debe fallar), qué es]
const casos = [
  // reportar: sin el «no está», con el «no está» solo para lo que no es una persona, o sin buscar a la persona.
  [M, '    if (!t) return no("Eso ya no está.", "That is gone.");\n', '', BUSCA, 'sin «Eso ya no está.» cuando la persona no existe'],
  [M, '    if (!t) return no("Eso ya no está.", "That is gone.");\n', '    if (!t && que !== "user") return no("Eso ya no está.", "That is gone.");\n', BUSCA, 'el «no está» solo para publicaciones y comentarios'],
  [M, 'where u.id = $2 and ${sinBloqueo("u.id", "$1")}`, [viewer, id])).rows[0];', 'where u.id::text = lower($2) and ${sinBloqueo("u.id", "$1")}`, [viewer, id])).rows[0];', BUSCA, 'busca a la persona de otra forma (no por su llave)'],
  // La forma del id: un uuid en mayúsculas pasaría (no casa con sus cifras ni con su nombre en Colas).
  [M, 'UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;', 'UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;', 'UUID valida la forma exacta de id::text', 'UUID sin distinguir mayúsculas'],
  [M, 'if (que === "user" ? !UUID.test(id) : !ID.test(id)) return no("Eso ya no está.", "That is gone.");', 'if (que !== "user" && !ID.test(id)) return no("Eso ya no está.", "That is gone.");', 'reportar valida el id antes de nada', 'sin validar la forma del id de una persona'],
  // Otro sitio que reporta a una persona, o que recibe el tipo de fuera sin validarlo.
  ['apps/web/lib/mensajes-vecinos.ts', "insert into content_reports (target_kind, target_id, city_id, reporter_user_id, by_business, reason, note, priority, device) values ('dm', $1,", "insert into content_reports (target_kind, target_id, city_id, reporter_user_id, by_business, reason, note, priority, device) values ('user', $1,", 'un reporte a una persona fuera de lib/moderacion.ts', 'Mensajes reporta a la persona (sin comprobarla)'],
  ['apps/web/lib/mensajes.ts', "insert into content_reports (target_kind, target_id, business_id, city_id, reporter_user_id, by_business, reason, note) values ('chat', $1,", "insert into content_reports (target_kind, target_id, business_id, city_id, reporter_user_id, by_business, reason, note) values ($9, $1,", OTRO, 'el chat recibe el tipo de fuera'],
  ['apps/web/app/(app)/n/[id]/acciones-reportar.ts', '  if (kind !== "post" && kind !== "job") return', '  if (!kind) return', OTRO, 'la acción de vacantes y novedades deja pasar cualquier tipo'],
  // Control: un comentario con el defecto no es el defecto.
  ['apps/web/lib/mensajes.ts', "insert into content_reports (target_kind, target_id, business_id, city_id, reporter_user_id, by_business, reason, note) values ('chat', $1,", "insert into content_reports (target_kind, target_id, business_id, city_id, reporter_user_id, by_business, reason, note) /* antes: values ('user', … */ values ('chat', $1,", null, 'control: un comentario que dice el defecto'],
];
for (const [f, a, b, msg, que] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ ${G}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.split(a).join(b));
  let lineas; try { lineas = correr(); } finally { fs.writeFileSync(ruta, orig); }
  if (msg === null) { caso(lineas.length === 0, `${G} no cae (${que})`, lineas.length ? lineas[0].trim().slice(0, 200) : ''); continue; }
  const donde = f.includes('acciones-reportar') ? 'lib/reportar-contenido.ts' : f.split('/').slice(-2).join('/');
  const l = lineas.find((x) => x.includes(msg) && x.includes(donde));
  caso(!!l, `${G} al revés (${que})`, l ? l.trim().slice(0, 200) : lineas.length ? 'otro mensaje: ' + lineas[0].trim().slice(0, 160) : 'el guardián no falló');
}
let limpio = true;
if (!require('../lib/alreves-fin.cjs')(R, { mostrar: true })) limpio = false;
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
