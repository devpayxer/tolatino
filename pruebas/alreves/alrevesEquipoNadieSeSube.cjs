// Prueba al revés del guardián equipoNadieSeSubeSolo (Equipo E-2): cada caso quita una de las reglas de quién puede dar qué, y el guardián tiene que decirlo con SU mensaje.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const RZ = ENT.RAIZ, G = 'equipoNadieSeSubeSolo';
const P = 'apps/web/lib/equipo-partes.ts', R = 'apps/web/lib/equipo-permisos.ts', A = 'apps/web/app/panel/acciones-equipo.ts', I = 'apps/web/lib/equipo-invitacion.ts';
const casos = [
  [P, 'export type Parte = "ord"', 'export type Parte = "all" | "ord"', 'no trae «all»'],
  [P, 'partes: ["ord", "msg", "cat", "page", "dlv", "evt"]', 'partes: ["ord", "msg", "cat", "page", "dlv", "evt", "pay"]', 'ningún puesto trae «pay»'],
  [R, '!x.every(esParte)) return null;', 'false) return null;', 'una desconocida se rechaza'],
  [R, 'yo.includes("all") || x.every((k) => yo.includes(k));', 'yo.length > 0;', 'solo da lo que él tiene (cabe)'],
  [R, 'select partes from equipo_hoy where', 'select panel_access as partes from business_members where', 'sale de equipo_hoy'],
  [R, 'p.includes("team")) ? p', 'p.includes("page")) ? p', 'solo maneja el equipo'],
  [R, '  if (m.kind === "owner") return no(', '  if (m.kind === "x") return no(', 'al dueño nadie le cambia el acceso'],
  [R, '  if (m.user_id === a.yo.id) return no(', '  if (!m) return no(', 'nadie cambia lo suyo'],
  [R, '  if (!cabe(yo, m.partes)) return no(', '  if (!yo) return no(', 'una parte que a él le falta'],
  [R, '  if (partes && !cabe(yo, partes)) return no(', '  if (!yo) return no(', 'no da una parte que no tiene'],
  [R, 'return !yo ? SIN : cabe(yo, partes) ? null :', 'return !yo ? SIN : yo ? null :', 'al invitar tampoco'],
  [R, "where id = $1::uuid and kind <> 'owner'`, [miembro, partes, dicho, quien]", 'where id = $1::uuid`, [miembro, partes, dicho, quien]', 'al dueño no se le escriben partes'],
  [R, 'cabe(yo, m.partes) ? m.partes : []', 'yo ? m.partes : []', 'entra sin partes'],
  [A, 'accesoPanel(id, "team") : null;', 'accesoPanel(id, "page") : null;', 'piden «team»'],
  [A, 'const falta = await puedeInvitar(c, a, partes); if (falta) throw new NoToca(falta);', '', 'pasa por puedeInvitar'],
  [A, 'exige(await puedeTocar(c, a, mid, partes, ["active", "invited"]));', 'exige(await puedeTocar(c, a, mid, undefined, ["active", "invited"]));', 'con las partes que da'],
  [A, '{ antes, partes }', '{ partes }', 'el antes y el después'],
  [A, '    if (!propio) exige(await puedeTocar(c, a, m.id));\n', '', 'equipoGuardar: pasa por puedeTocar'],
  [A, "    exige(await puedeTocar(c, a, m.id));\n    await c.query(`update business_members set status = 'removed', removed_reason = 'owner'", "    await c.query(`update business_members set status = 'removed', removed_reason = 'owner'", 'equipoQuitar: pasa por puedeTocar'],
  [A, 'await ponerPartes(c, m.id, partes);\n    await auditar', 'await c.query(`update business_members set panel_access = $2 where id = $1`, [m.id, partes]);\n    await auditar', 'las partes se escriben con ponerPartes'],
  [R, '!estado.includes(m.status)', 'm.status === "removed"', 'sigue en el momento que se espera'],
  [R, 'coalesce($4::uuid, invited_by) else', 'invited_by else', 'queda como quien las dio'],
  [A, 'puedeTocar(c, a, m.id, undefined, ["requested"])', 'puedeTocar(c, a, m.id, undefined, ["requested", "active"])', 'equipoResponder: pasa por puedeTocar'],
  [I, 'if (bid) await candadoEquipo(c, bid);', '', 'el candado del equipo antes que la fila'],
  [I, 'await partesAlAceptar(c, m.id)', '[] as string[]', 'pasa por partesAlAceptar'],
];
let bien = 0;
const correr = () => { try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: RZ, stdio: 'pipe' }); return []; } catch (e) { return String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)); } };
for (const [f, a, b, msg] of casos) {
  const ruta = path.join(RZ, f), orig = fs.readFileSync(ruta, 'utf8');
  if (orig.split(a).length !== 2) { console.log(`  ✗ el texto a cambiar tiene que estar una vez en ${f}: ${a.slice(0, 80)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let L; try { L = correr(); } finally { fs.writeFileSync(ruta, orig); }
  const l = L.find((x) => x.includes(msg)); if (l) bien++;
  console.log(`  ${l ? '✓' : '✗'} ${G} al revés (${path.basename(f)}: «${msg}»)${l ? ' → ' + l.trim().slice(0, 170) : ' → ' + (L[0] ?? 'el guardián no falló').trim().slice(0, 170)}`);
}
const limpio = require('../lib/alreves-fin.cjs')(RZ, { mostrar: true });
console.log(`\n${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
