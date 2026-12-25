// Prueba al revés del guardián yaEsHora (Seguridad · S-70, 23 dic): se inyecta el defecto, el guardián debe fallar con SU mensaje; se restaura.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'yaEsHora', M = 'apps/web/lib/ya-es-hora.ts', F = 'apps/web/lib/citas-flujo.ts', N = 'apps/web/lib/noche-reservas.ts';
let bien = 0, total = 0;
const casos = [
  [M, 'now() >= t.desde as vale', 'true as vale', 'la hora sale de la base'],
  [M, 'else o.inicio end\n', "else o.inicio - interval '1 hour' end\n", 'nunca antes de la hora'],
  [M, 'greatest(inicio_de(o.dia, 0, o.tz), o.inicio', 'least(inicio_de(o.dia, 0, o.tz), o.inicio', 'siempre el mismo día'],
  [M, 'x.que === "hecho" && f.pedido === "accepted"', 'f.pedido === "accepted"', 'vale solo para «hecho»'],
  [M, 'and e.starts_at = t.inicio', '', 'ese paso y esa hora'],
  [M, " and e.status = 'open' and o.id", ' and o.id', 'contesta solo la persona'],
  [F, 'const h = await yaEsHora(c, { op: o.id, paso: "llego", que: "hecho" });', 'const h = { vale: true, msg: { es: "", en: "" } };', 'se marca sin mirar antes'],
  [F, 'if (!h.vale) return { ok: false, msg: { es: `${h.msg.es}', 'if (!h.vale) void { ok: false, msg: { es: `${h.msg.es}', 'se marca sin mirar antes'],
  // La noche: «Entraron n», «Llegaron» y la app Puerta, cada uno sin parar cuando no vale
  [N, '        if (!h.vale) return { ok: false, msg: h.msg };\n        if (Number(', '        if (Number(', 'marcarNoche:entraron:hecho: se marca sin mirar antes'],
  [N, '      if (!h.vale) return { ok: false, msg: h.msg };\n      if (o.det.llego', '      if (o.det.llego', 'marcarNoche:llegaron:hecho: se marca sin mirar antes'],
  [N, '    if (!h.vale) return { ok: false, msg: h.msg };\n    await c.query(`update', '    await c.query(`update', 'marcarLlegada::hecho: se marca sin mirar antes'],
  [N, 'export async function marcarLlegada(', 'export async function marcarEntrada(', 'marcarLlegada::hecho: está en la lista del guardián y no la encuentro'],
  [F, 'const h = await yaEsHora(c, { op: o.id, paso: "nollego", que: "falto" });', 'const h = { vale: true, msg: { es: "", en: "" } };', 'citaPaso:nollego:falto: se marca sin mirar'],
  [F, 'paso: "nollego", que: "falto"', 'paso: "nollego", que: "hecho"', 'citaPaso:nollego:falto: se marca sin mirar'],
  [F, 'if (paso === "llego") { if (o.detail || o.det?.rubro === "pro") return ya;', 'if (paso === "llego") { if (o.detail || o.det?.rubro === "pro") return ya; await cerrarCambio(c, o.id);', 'citaPaso:llego:hecho: se marca sin mirar'],
  [F, 'const cerrarCambio = ', 'void db().query("update early_requests set status = \'accepted\'");\nconst cerrarCambio = ', 'los escribe solo'],
];
for (const [f, a, b, dice] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'); total++;
  if (!orig.includes(a)) { console.log(`  ✗ no encontré en ${f}: ${a.slice(0, 80)}`); continue; }
  let r = [false, 'el guardián no dijo nada'];
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { const S = String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)), l = S.find((x) => x.includes(dice)); r = [!!l, l ?? `esperaba «${dice}» y salió: ${S.join(' | ') || String(e.stderr).slice(0, 200)}`]; } finally { fs.writeFileSync(ruta, orig); }
  if (r[0]) bien++; console.log(`  ${r[0] ? '✓' : '✗'} ${path.basename(f)}: ${a.trim().slice(0, 45)} → ${r[1].trim().slice(0, 200)}`);
}
console.log(`${G} al revés: ${bien}/${total}`); process.exit(bien === total ? 0 : 1);
