// Prueba al revés de comentarioSoloAFavor y unicaFotoLaQuitaElEquipo (23 dic): un defecto por regla; el guardián tiene que fallar con SU mensaje; se restaura
// y al final todo queda limpio. Solo textos (sin base). Lo que pasa de verdad: pruebas/e2e/votos-y-foto.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, V = 'comentarioSoloAFavor', F = 'unicaFotoLaQuitaElEquipo', AD = 'apps/web/app/admin';
const A = 'apps/web/app/(app)/comunidad/acciones.ts', H = 'apps/web/lib/comunidad-hilo.ts', M = 'packages/db/migrations/1232_comentarios_solo_a_favor.sql', AN = `${AD}/acciones-negocios.ts`, AC = `${AD}/acciones-colas.ts`;
// [guardián, archivo, texto, defecto, mensaje que tiene que salir]
const casos = [
  [V, A, 'if (v !== 1) return', 'if (false) return', 'no rechaza lo que no sea'],
  [V, H, 'if (kind === "comment" && v !== 1) return', 'if (false) return', 'deja pasar un voto en contra'],
  [V, M, "check (target_kind <> 'comment' or v = 1)", 'check (true)', 'acepta un voto en contra'],
  [V, M, "delete from com_votes where target_kind = 'comment' and v = -1;", '', 'siguen contando'],
  [F, AN, 'temp_closed_until from businesses where id = $1 and (cardinality($2::text[]) = 0 or city_id = any($2::text[])) for no key update`', 'temp_closed_until from businesses where id = $1 and (cardinality($2::text[]) = 0 or city_id = any($2::text[]))`', 'sin el negocio bloqueado'],
  [F, AC, 'q.business_id) await c.query(`select 1 from businesses where id = $1 for update`', 'q.business_id) await c.query(`select 1 from businesses where id = $1`', 'no bloquea el negocio'],
  [F, AN, 'if (res.ok && v) await avisarNegocio(id, "biz_sin_fotos"', 'if (res.ok && v) void (id, "biz_sin_fotos"', 'no se avisa al dueño'],
  [F, AC, 'await avisarNegocio(id, "biz_sin_fotos"', 'void (id, "biz_sin_fotos"', 'no se avisa al dueño'],
  [F, AN, '    if (quitar) {\n      const r = await', '    if (quitar) {\n      const n = 1; if (n <= 1) return "no";\n      const r = await', 'vuelve a impedir'],
  [F, AC, 'if (quitada && ', 'if (accion === "quitar" && ', 'dos quitas, dos avisos'],
  [F, `${AD}/N360.tsx`, '(f.status === "visible" ? [{', '(f.status === "visible" ? vis.length > 1 ? [] : [{', 'esconde «Quitar»'],
  [F, `${AD}/Colas.tsx`, 'v: "danger", icon: "trash", onClick: () => setConf({ titulo: E2("¿Por qué se quita?"', 'v: "danger", icon: "trash", off: unica, onClick: () => setConf({ titulo: E2("¿Por qué se quita?"', 'se apaga en la única foto'],
];
let bien = 0;
for (const [g, f, a, b, msg] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'), n = orig.split(a).length - 1;
  if (n !== 1) { console.log(`  ✗ el lugar a cambiar aparece ${n} veces en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let l = [];
  try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); } catch (e) { l = String(e.stderr).split('\n').filter((x) => x.includes(`[${g}]`)); } finally { fs.writeFileSync(ruta, orig); }
  const suya = l.some((x) => x.includes(msg)); if (suya) bien++;
  console.log(`  ${suya ? '✓' : '✗'} ${g} · ${msg}${suya ? '' : ` → ${l[0] ? 'otro mensaje: ' + l[0].trim().slice(0, 200) : 'el guardián no falló'}`}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
