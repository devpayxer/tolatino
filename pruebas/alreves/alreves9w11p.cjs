// Prueba al revés de compaSoloPrellena, linkSinSesion, sinComponenteAnidado y mandaoPantallaFiel (9w-11p). Se inyecta cada defecto, el guardián debe fallar con SU mensaje; se restaura.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
const C = 'apps/web/lib/mandao-compa.ts', P = 'apps/web/app/(app)/mandao/Mandao.tsx', D = 'apps/web/app/envio/[token]';
const casos = [
  ['compaSoloPrellena', C, 'export type GenteCompa', 'import { mPedir } from "@/app/(app)/mandao/acciones";\nexport type GenteCompa', 'El Compa importa algo'],
  ['compaSoloPrellena', C, 'if (t.length < 3) return null;', 'if (t.length < 3) return null; void fetch("/x");', 'El Compa llama a la red'],
  ['compaSoloPrellena', P, 'x.paso = b.paso; x.vuelta = b.vuelta;', 'x.paso = b.paso; x.vuelta = b.vuelta; void mPedir(x as never);', 'El Compa pide el Mandao'],
  ['linkSinSesion', `${D}/acciones.ts`, 'import { dispositivo } from "@/lib/cuenta";', 'import { dispositivo, yo } from "@/lib/cuenta";\nvoid yo();', 'las acciones del link usan la sesión'],
  ['linkSinSesion', `${D}/page.tsx`, 'dispositivo(', 'mismoOrigen(); dispositivo(', 'la página del link usa el origen de cuentas'],
  ['linkSinSesion', `${D}/page.tsx`, 'no-referrer', 'origin', 'el link manda referrer'],
  ['linkSinSesion', `${D}/EnvioLink.tsx`, '{v.soyQuienPaga && tramo.precioCents != null ?', '{tramo.precioCents != null ?', 'el precio se pinta aunque no le toque pagar'],
  // Revisión cruzada (5 dic): el seguimiento con estado como componente anidado (el aviso de la propina se borraba) y un campo anidado (perdía el foco).
  ['sinComponenteAnidado', P, '  const seguirVista = (s: Seguimiento) => {', '  const Seguir = ({ s }: { s: Seguimiento }) => { const [n] = useState(0); return <div>{n}{seguirVista(s)}</div>; };\n  void (<Seguir s={seguir!} />);\n  const seguirVista = (s: Seguimiento) => {', 'el seguimiento con estado, anidado'],
  ['sinComponenteAnidado', P, '  const listas = () => (', '  const Campo = () => <input aria-label="x" />;\n  void (<Campo />);\n  const listas = () => (', 'un campo en un componente anidado'],
  ['mandaoPantallaFiel', P, 'categoria: string; que: string; tamano:', 'categoria: string; que: string; detalle: string; tamano:', 'un dato del asistente que no llega al servidor'],
  ['mandaoPantallaFiel', P, '${diaLargo(w.dia, es)}', '${w.dia}', 'el día programado en crudo'],
  ['mandaoPantallaFiel', 'apps/web/lib/mandao-vista.ts', '{ es: "tu casa", en: "your place" }', '"tu casa"', 'un lugar del seguimiento solo en español'],
  ['mandaoPantallaFiel', 'apps/web/app/(app)/mandao/tipos.ts', 'deDonde: Bi;', 'deDonde: string;', 'el tipo del seguimiento sin los dos idiomas'],
  ['mandaoPantallaFiel', P, 's.tipo === "fetch" || s.paraTi ?', 's.tipo === "fetch" || pq === "Tú" ?', 'la pantalla compara con «Tú»'],
  ['mandaoPantallaFiel', P, 'if (r.ok && r.aviso) setAvisoProp(es ? r.aviso.es : r.aviso.en); ', '', 'el aviso de la propina no se guarda'],
];
let bien = 0, total = 0;
const correr = (g) => { try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); return [false, '']; } catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${g}]`)) ?? ''; return [!!l, l]; } };
for (const [g, f, a, b, que] of casos) {
  const ruta = path.join(R, f); total++;
  if (!fs.existsSync(ruta)) { console.log(`  ✗ no existe ${f}`); continue; }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { console.log(`  ✗ no encontré el texto en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(g); } finally { fs.writeFileSync(ruta, orig); }
  const ok = r[0];
  console.log(`  ${ok ? '✓' : '✗'} ${g} al revés (${f.split('/').pop()}: ${que})${r[1] ? ' → ' + r[1].trim().slice(0, 150) : ''}`); if (ok) bien++;
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
