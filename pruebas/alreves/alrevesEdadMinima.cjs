// Prueba al revés de edadMinimaServidor (22 dic, S-1 Belleza; guardianes/fragmentos/edad-minima-servidor.mjs): un defecto por regla; el guardián tiene que fallar
// con SU mensaje; se restaura y al final todo queda limpio. Solo textos (sin base). Lo que pasa de verdad en el servidor: pruebas/e2e/belleza-catalogo.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'edadMinimaServidor', CS = 'apps/web/lib/catalogo-sub.ts', CT = 'apps/web/lib/citas.ts', M = 'packages/db/migrations/0600_belleza_formas_y_edad.sql', J = 'packages/db/catalogo/belleza.json';
// [archivo, texto (una vez), defecto, mensaje que tiene que salir]
const casos = [
  [CS, 'greatest(t.age_min, case when', 'greatest(0, case when', 'no lee la edad del perfil'], // S-2 · la edad del sugerido no cuenta
  [CS, 'then max(sp.min_age) else min(sp.min_age) end', 'then min(sp.min_age) else min(sp.min_age) end', 'no lee la edad del perfil'],
  [CS, 'join businesses n on n.id = i.business_id join categories k on k.id = n.category_id and k.catalog_on\n            left join service_templates t on t.id = i.template_id\n      where i.id = any($1::bigint[])', 'join businesses n on n.id = i.business_id\n            left join service_templates t on t.id = i.template_id\n      where i.id = any($1::bigint[])', 'con la categoría apagada'],
  [CT, 'edadMinima(negocio, [P.s.id, ...calc.al.map((a) => a.id)], c)', 'edadMinima(negocio, [P.s.id], c)', 'del servicio y de sus extras'], // una perforación como extra de un corte de niño
  ['apps/web/lib/citas-panel.ts', ' || r.resp?.length', '', 'el negocio no ve en la cita'],
  [CT, 'if (edadMin && para === "kid")', 'if (false && para === "kid")', 'la cita de un niño'],
  [CT, 'if (edadMin && f.mayor !== true)', 'if (edadMin && f.mayor === false)', 'no exige confirmar la edad'],
  [CT, 'if (!R.ok) { await c.query("rollback"); return { ok: false, msg: R.msg }; }', '', 'no revisa las respuestas'],
  [CT, 'if (A?.ask.fotos === "req" && !fotos.length)', 'if (A?.ask.fotos === "x" && !fotos.length)', 'no exige la foto obligatoria'],
  [CT, '...(edadMin ? { mayor: edadMin } : {})', '', 'no guarda qué edad'],
  [CT, 'R.v ? JSON.stringify(R.v) : null]', 'null]', 'no guarda las respuestas'],
  [M, 'check (min_age in (0, 18, 21))', 'check (min_age >= 0)', 'admite cualquier edad'],
  [J, '"edad_min": 18', '"edad_min": 0', 'sin su edad mínima de 18', true], // la primera de las dos
  [J, '¿Traes foto del diseño que quieres?', '¿Tienes alergia a algo?', 'pregunta por la salud del cliente', true],
  [J, '"aviso": {', '"avisox": {', 'perdió su aviso de salud', true],
  [CS, 'then t.notice end as aviso', 'then null end as aviso', 'no lee el aviso fijo'],
];
let bien = 0;
for (const [f, a, b, msg, varias] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'), n = orig.split(a).length - 1;
  if (n !== 1 && !(varias && n > 0)) { console.log(`  ✗ el lugar a cambiar aparece ${n} veces en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let l = [];
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { l = String(e.stderr).split('\n').filter((x) => x.includes(`[${G}]`)); } finally { fs.writeFileSync(ruta, orig); }
  const suya = l.some((x) => x.includes(msg)); if (suya) bien++;
  console.log(`  ${suya ? '✓' : '✗'} ${msg}${suya ? '' : ` → ${l[0] ? 'otro mensaje: ' + l[0].trim().slice(0, 200) : 'el guardián no falló'}`}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
