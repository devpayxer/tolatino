// Al revés del guardián puertaASuHora (23 dic): cada caso le quita una comprobación a la puerta de Noche; el guardián debe fallar con SU renglón; se restaura.
const { execSync } = require('child_process');
const fs = require('fs'), path = require('path');
const R = path.resolve(__dirname, '..', '..');
const G = 'puertaASuHora';
const casos = [
  // se cierra sin mirar la hora
  ['apps/web/lib/noche-reservas.ts', '    if (!(o.nowN >= desde)) return que ===', '    if (false) return que ==='],
  // «sin identificación» deja de esperar la llegada
  ['apps/web/lib/noche-reservas.ts', '(que === "noid" ? llega : llega + guarda)', '(que === "noid" ? 0 : llega + guarda)'],
  // «no llegaron» deja de guardar la mesa
  ['apps/web/lib/noche-reservas.ts', '(que === "noid" ? llega : llega + guarda)', 'llega'],
  // se cierra una que ya entró
  ['apps/web/lib/noche-reservas.ts', '    if (yaEntro(o)) return YA_ENTRO;\n    const desde', '    const desde'],
  // el cliente cancela una mesa ya marcada como llegada
  ['apps/web/lib/noche-reservas.ts', '      if (yaEntro(o)) return no("Ya entraste', '      if (lista && yaEntro(o)) return no("Ya entraste'],
  // se borra la entrada
  ['apps/web/lib/noche-reservas.ts', '      if (!lista && k === 0 && yaEntro(o)) return YA_ENTRO;\n', ''],
  // S-70 · se cierra sin mirar la hora del lugar, o mirándola y siguiendo
  ['apps/web/lib/noche-reservas.ts', 'paso: que, que: "falto"', 'paso: que, que: "hecho"'],
  ['apps/web/lib/noche-reservas.ts', 'que: "falto", cuando: await cuandoEntra(c, o) });\n    if (!h.vale) return', 'que: "falto", cuando: await cuandoEntra(c, o) });\n    if (!h.vale) void'],
  // S-70 · una llegada deshecha se cierra como «no llegaron»: con el botón, con «Entraron 0» o porque no quedó anotada
  ['apps/web/lib/noche-reservas.ts', '    if (o.det.deshecho) return DESHECHA;\n', ''],
  ['apps/web/lib/noche-reservas.ts', '      if (!lista && k === 0 && o.det.deshecho) return DESHECHA;\n', ''],
  ['apps/web/lib/noche-reservas.ts', 'JSON.stringify({ deshecho: ', 'JSON.stringify({ otro: '],
  // se cierra sin avisar
  ['apps/web/lib/noche-reservas.ts', '    despues = async () => { await avisarCliente(numero, que === "noid"', '    void 0; const _n = async () => { await avisarCliente("", que === "noid"'],
  // el aviso no sale
  ['apps/web/lib/noche-reservas.ts', '  if (r.ok && despues) await (despues as () => Promise<void>)().catch((e) => console.error("[noche] aviso de la puerta", numero, e instanceof Error ? e.message : e));\n  return r;\n}\nconst YA_ENTRO', '  return r;\n}\nconst YA_ENTRO'],
  // restaurante: «No llegaron» sin mirar la hora
  ['apps/web/lib/reservas.ts', '    if (paso === "nollegaron" && !o.detail && !o.yaPaso) {', '    if (false) {'],
  // restaurante: sin contar lo que se guarda la mesa
  ['apps/web/lib/reservas.ts', 'coalesce(now() >= o.scheduled_at + make_interval(mins => coalesce(rs.hold_min, 15)), false) as "yaPaso"', 'true as "yaPaso"'],
  // restaurante: «Llegaron» cualquier día
  ['apps/web/lib/reservas.ts', '    if (paso === "llegaron" && !o.esDia) return', '    if (false) return'],
];
let bien = 0, total = 0;
const correr = (g) => {
  try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${g}]`)) ?? ''; return [!!l, l]; }
};
const informe = (que, [falla, out]) => { total++; console.log(`  ${falla ? '✓' : '✗'} ${G} al revés (${que})${out ? ' → ' + out.trim().slice(0, 170) : ''}`); if (falla) bien++; };
for (const [f, a, b] of casos) {
  const ruta = path.join(R, f);
  if (!fs.existsSync(ruta)) { total++; console.log(`  ✗ no existe ${f}`); continue; }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(G); } finally { fs.writeFileSync(ruta, orig); }
  informe(`${f.split('/').pop()}: ${a.slice(0, 40).replace(/\n/g, ' ')}`, r);
}
let limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
