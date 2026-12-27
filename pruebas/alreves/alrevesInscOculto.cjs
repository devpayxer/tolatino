// Al revés del guardián inscOculto (23 dic, S-46): cada caso rompe una parte; el guardián debe fallar con SU renglón; se restaura.
const { execSync } = require('child_process');
const fs = require('fs'), path = require('path');
const R = path.resolve(__dirname, '..', '..'), G = 'inscOculto';
const I = 'apps/web/lib/inscripciones.ts', E = 'apps/web/lib/ayuda-estafa.ts';
const casos = [
  [I, 'if (!x || x.off.svc || !(await servicio(c, negocio, w.item))) return no(', 'if (!x) return no(', 'ofrecerCupo: no ofrece'],
  [I, 'from businesses where id = $1 for share`', 'from businesses where id = $1`', 'con su fila tomada'],
  [I, 'i?.st === "hidden" || pausaPorEstafa(b.pausa) ? "servicio" : null', 'null', 'con su fila tomada'], // solo mira el negocio
  [I, 'const oculto = paso !== "nohay" ? await ocultoPorElEquipo(c, negocio, numero) : null;', 'const oculto = false;', 'responderInsc: mira si está oculto'],
  [I, 'const oculto = que !== "cancelar" && que !== "nogracias" ? await ocultoPorElEquipo(c, o0.biz, numero) : null;', 'const oculto = false;', 'inscCliente: mira si está oculto'],
  [I, 'if (oculto) return oculto === "negocio" ? { ok: false, msg: textoParte("negocio", "cliente")', 'if (false) return oculto === "negocio" ? { ok: false, msg: textoParte("negocio", "cliente")', 'inscCliente: el «no»'],
  [I, 'if (oculto) return oculto === "negocio" ? { ok: false, msg: textoParte("negocio", "negocio")', 'if (false) return oculto === "negocio" ? { ok: false, msg: textoParte("negocio", "negocio")', 'responderInsc: el «no»'],
  [I, ' || pausaPorEstafa(b.pausa)', '', 'con su fila tomada'], // no mira la pausa por estafa
  [I, "modules_off->'svc'->>'reason' as pausa", "null::text as pausa", 'lee la pausa por posible estafa'],
  [E, 'const razon = `${MARCA_RETIRO} (', "const razon = `Fuera de To'Latino (", 'por la misma marca'],
  [E, ' || motivo.startsWith(MARCA_RETIRO)', '', 'por la misma marca'], // solo la de revisión
];
let bien = 0, total = 0;
const correr = () => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return ''; }
  catch (e) { return String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)).join('\n'); }
};
for (const [f, a, b, dice] of casos) {
  total++;
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8');
  if (a !== null && !orig.includes(a)) { console.log(`  ✗ no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, a === null ? orig + b : orig.replace(a, () => b));
  let r; try { r = correr(); } finally { fs.writeFileSync(ruta, orig); }
  const caza = r.includes(dice);
  console.log(`  ${caza ? '✓' : '✗'} ${G} al revés (${dice})${r ? ' → ' + r.trim().split('\n')[0].slice(0, 190) : ''}`);
  if (caza) bien++;
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
