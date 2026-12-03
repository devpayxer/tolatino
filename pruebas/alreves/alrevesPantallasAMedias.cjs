// Prueba al revés (3 dic) de las dos formas nuevas de sinEnConstruccion (LAUNCH · «Ninguna pantalla Pronto alcanzable en los builds de tienda», Apple 2.1):
//   (a) una promesa en el texto de una pantalla de la app («Pronto: …», «Próximamente», «Coming soon», «Muy pronto», «Disponible pronto») que no esté
//       escondida dentro de las apps con c.compraPro; solo la ciudad que aún no abre (CiudadPronto, CiudadSelector) puede decirlo;
//   (b) un botón muerto (onClick que no hace nada, href="#").
// Cada caso inyecta el defecto, el guardián debe fallar con SU mensaje ([sinEnConstruccion]) y se restaura. «crear» pone un archivo, corre y lo borra.
// «pasan» son las formas legítimas: la opción ya elegida de un grupo, el texto escondido con c.compraPro y la ciudad próxima. No toca la base.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'sinEnConstruccion', PANEL = 'apps/web/app/panel/Panel.tsx';
const ES = 'apps/web/app/(app)/zz9u';
const caso = (cuerpo) => `export default function P() { return <main>{${cuerpo}}</main>; }\n`;
const casos = [
  // El defecto real que se cerró: la fila de Instagram sin su cerrojo.
  [PANEL, '...(c.compraPro ? [{ icon: "share", t: E2("Tus historias de Instagram"', '...(true ? [{ icon: "share", t: E2("Tus historias de Instagram"', 'Panel.tsx sin c.compraPro'],
];
const crear = [
  ['(a) «Pronto:» en una pantalla', `${ES}/page.tsx`, caso('E2("Pronto: conecta tu cuenta", "Soon")')],
  ['(a) «Próximamente»', `${ES}/page.tsx`, caso('"Próximamente"')],
  ['(a) «PRÓXIMAMENTE» en mayúsculas', `${ES}/page.tsx`, caso('"PRÓXIMAMENTE"')],
  ['(a) «Coming soon»', `${ES}/page.tsx`, caso('"Coming soon: reviews"')],
  ['(a) «COMING SOON»', `${ES}/page.tsx`, caso('"COMING SOON"')],
  ['(a) «Muy pronto»', `${ES}/page.tsx`, caso('"Muy pronto en tu zona"')],
  ['(a) «Disponible pronto»', `${ES}/page.tsx`, caso('"Disponible pronto"')],
  ['(a) «Available soon»', `${ES}/page.tsx`, caso('"Available soon"')],
  ['(a) el permiso de la ciudad no es de cualquier carpeta', 'apps/web/app/panel/CiudadPronto.tsx', caso('"PRÓXIMAMENTE"')],
  ['(a) ni de otra carpeta con el mismo nombre', `${ES}/CiudadSelector.tsx`, caso('"COMING SOON"')],
  ['(b) onClick que no hace nada (undefined)', `${ES}/page.tsx`, caso('{ l: "Ir", onClick: () => undefined }')],
  ['(b) onClick que no hace nada ({})', `${ES}/page.tsx`, caso('{ l: "Ir", onClick: () => {} }')],
  ['(b) onClick de JSX vacío', `${ES}/page.tsx`, 'export default function P() { return <button onClick={() => {}}>Ir</button>; }\n'],
  ['(b) onClick de JSX con undefined', `${ES}/page.tsx`, 'export default function P() { return <button onClick={() => undefined}>Ir</button>; }\n'],
  ['(b) enlace a «#»', `${ES}/page.tsx`, 'export default function P() { return <a href="#">Ir</a>; }\n'],
];
const pasan = [
  ['la opción ya elegida de un grupo (v: "selected")', `${ES}/page.tsx`, caso('{ l: "5 mi", v: "selected", onClick: () => undefined }')],
  ['la promesa escondida con c.compraPro', `${ES}/page.tsx`, caso('...(c.compraPro ? [{ s: E2("Pronto: algo", "Coming soon: x") }] : [])')],
  ['la pantalla de la ciudad que aún no abre, tal como está', 'apps/web/app/(app)/CiudadPronto.tsx', null],
  ['«pronto» como tiempo, no como promesa', `${ES}/page.tsx`, caso('"Vencen pronto · Due soon"')],
  ['un onClick que sí hace algo', `${ES}/page.tsx`, caso('{ l: "Ir", onClick: () => go("x") }')],
];
let bien = 0, total = 0;
const correr = () => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${G}]`)) ?? ''; return [!!l, l]; } // un fallo de verdad, no el aviso «⚠»
};
const informe = (que, esperaFalla, [falla, out]) => { total++; const ok = falla === esperaFalla; console.log(`  ${ok ? '✓' : '✗'} ${G} ${esperaFalla ? 'al revés' : 'limpio'} (${que})${out ? ' → ' + out.trim().slice(0, 150) : ''}`); if (ok) bien++; };
const poner = (f, c, fn) => {
  const ruta = path.join(R, f), dir = path.dirname(ruta), nuevo = !fs.existsSync(dir);
  fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(ruta, c);
  try { return fn(); } finally { fs.unlinkSync(ruta); if (nuevo) try { fs.rmdirSync(dir); } catch { /* no vacía */ } }
};
for (const [f, a, b, que] of casos) {
  const ruta = path.join(R, f);
  if (!fs.existsSync(ruta)) { total++; console.log(`  ✗ no existe ${f}`); continue; }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(); } finally { fs.writeFileSync(ruta, orig); }
  informe(que, true, r);
}
for (const [que, f, c] of crear) informe(que, true, poner(f, c, correr));
for (const [que, f, c] of pasan) {
  if (c === null) { informe(que, false, correr()); continue; } // el archivo real de la repo, tal cual
  informe(que, false, poner(f, c, correr));
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} casos · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
