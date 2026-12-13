// Prueba al revés de 9u · La hoja de confirmar dice a quién le llega la nota y no repite el título (guardián notaDiceAQuien). Cada caso rompe el código a
// propósito y el guardián tiene que fallar con SU mensaje (el texto de cada caso abajo); después se restaura y los guardianes quedan limpios:
//   el tipo Confirmar sin `nota` obligatorio · una confirmación sin `nota:` · una nota con un valor que no es persona/interna/banco · ConfirmarMotivo con el
//   mismo texto de ayuda para todas (el de siempre) · ConfirmarMotivo sin el texto de la nota interna · la cabecera de Planes con `conf.titulo` y la hoja con
//   el mismo título · lo mismo en Colas (ajustes) y en Liquidaciones · las cuatro acciones cuyo texto lee alguien de fuera, marcadas «interna».
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'notaDiceAQuien';
const CM = 'apps/web/app/admin/Colas.tsx', CAT = 'apps/web/app/admin/Catalogo.tsx', PL = 'apps/web/app/admin/Planes.tsx', LQ = 'apps/web/app/admin/Liquidaciones.tsx';
const casos = [
  [CM, 'nota: NotaPara; sub?: string;', 'nota?: NotaPara; sub?: string;', 'el tipo Confirmar no pide `nota: NotaPara`'],
  [CAT, 'nota: alApagar, hacer: (m) => hacerlo(false, m)', 'hacer: (m) => hacerlo(false, m)', 'una confirmación sin `nota:`'],
  // Las cuatro que una revisión aparte cazó como «interna» cuando alguien de fuera sí las lee (21 nov).
  ['apps/web/app/admin/U360.tsx', 'nota: "persona", hacer: (m) => quitarFotoPerfil(u.id, m)', 'nota: "interna", hacer: (m) => quitarFotoPerfil(u.id, m)', 'la persona lo lee en su Perfil'],
  ['apps/web/app/admin/ColasEventos.tsx', 'nota: "persona", hacer: (m) => evtDecidir(e.id, "aprobar", null, m)', 'nota: "interna", hacer: (m) => evtDecidir(e.id, "aprobar", null, m)', 'el negocio lo lee en el historial de revisión de su evento'],
  ['apps/web/app/admin/ElCompaAdmin.tsx', 'nota: "persona", hacer: (m, e, v) => compaPausarEn("business"', 'nota: "interna", hacer: (m, e, v) => compaPausarEn("business"', 'el negocio lo lee en su panel de El Compa'],
  // «Asignar a…» reventaba el servidor: un campo de JSON tras `||` sin paréntesis (guardián jsonTrasConcatenar).
  ['apps/web/app/admin/acciones-colas.ts', "|| ' · ' || (r.name->>'es') as nombre", "|| ' · ' || r.name->>'es' as nombre", 'un campo de JSON justo después de `||` sin paréntesis', 'jsonTrasConcatenar'],
  // Una nota que se pide y nadie guarda.
  [CM, 'hacer: async (m, e) => { const r = await asignarCaso(ids, e, m);', 'hacer: async (_m, e) => { const r = await asignarCaso(ids, e);', 'la hoja pide una nota y la acción la descarta'],
  ['apps/web/app/admin/Transacciones.tsx', 'hacer: (m) => disputaSimularResultado(x.pid!, true, m)', 'hacer: () => disputaSimularResultado(x.pid!, true)', 'la hoja pide una nota y la acción la descarta'],
  [CAT, '(encender, mo) => modCiudad(m.key, x.id, encender, mo), "persona")', '(encender, mo) => modCiudad(m.key, x.id, encender, mo))', 'cada negocio ve el motivo en su panel'],
  [CAT, 'nota: "interna", hacer: (m) => hacerlo(true, m)', 'nota: "nadie", hacer: (m) => hacerlo(true, m)', 'no es persona, interna ni banco'],
  [CM, 'placeholder={c.nota === "persona" ? E2("Escríbelo como se lo dirías a la persona.", "Write it the way you would say it to the person.")', 'placeholder={E2("Escríbelo como se lo dirías a la persona.", "Write it.")} data-x={c.nota === "persona" ? E2("Escríbelo como se lo dirías a la persona.", "Write it the way you would say it to the person.")', 'no pasa el texto de ayuda de la nota según a quién le llega'],
  [CM, 'E2("Queda en la auditoría con tu nombre.", "It stays in the audit log under your name.")', 'E2("Escribe el motivo.", "Write the reason.")', 'no pasa el texto de ayuda de la nota según a quién le llega'],
  [PL, '      <ConfirmarMotivo c={conf} desk={desk} onBack={() => setConf(null)} onDone={hecho} />', '      <PanelBloques bloques={[{ type: "head", eye: "X", t: conf.titulo, onBack: () => setConf(null), h1: desk ? 26 : 22 }]} />\\n      <ConfirmarMotivo c={conf} desk={desk} onBack={() => setConf(null)} onDone={hecho} />', 'sale dos veces'],
  [CM, '      <ConfirmarMotivo c={conf} desk={desk} onBack={() => setConf(null)} onDone={hecho} />', '      <PanelBloques bloques={[{ type: "head", eye: "X", t: conf.titulo, onBack: () => setConf(null), h1: desk ? 26 : 22 }]} />\\n      <ConfirmarMotivo c={conf} desk={desk} onBack={() => setConf(null)} onDone={hecho} />', 'sale dos veces'],
  [LQ, 'gap: 14 }}><ConfirmarMotivo c={conf}', 'gap: 14 }}><PanelBloques bloques={[{ type: "head", eye: "X", t: conf.titulo, onBack: () => setConf(null), h1: desk ? 26 : 22 }]} /><ConfirmarMotivo c={conf}', 'sale dos veces'],
];
const soloTextos = !!process.env.ALREVES_SOLO_TEXTOS;
let bien = 0, total = 0;
const correr = (g = G) => {
  try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); return []; }
  catch (e) { return String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${g}]`)); }
};
const informe = (que, msg, lineas) => {
  total++;
  const l = soloTextos ? lineas[0] : lineas.find((x) => x.includes(msg));
  console.log(`  ${l ? '✓' : '✗'} ${G} al revés (${que}: «${msg}»)${l ? ' → ' + l.trim().slice(0, 200) : lineas.length ? ' → otro mensaje: ' + lineas[0].trim().slice(0, 160) : ' → el guardián no falló'}`);
  if (l) bien++;
};
for (const [f, a, b, msg, g = G] of casos) {
  const ruta = path.join(R, f);
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ ${G}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  try { informe(path.basename(f), msg, correr(g)); } finally { fs.writeFileSync(ruta, orig); }
}
let limpio = true;
if (!require('../lib/alreves-fin.cjs')(R)) limpio = false;
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
