// Prueba al revés de ayudaSinNotasInternas (23 dic; guardianes/fragmentos/ayuda-sin-notas-internas.mjs): un defecto por regla, en español y en inglés; el guardián
// tiene que fallar con SU mensaje; se restaura y al final todo queda limpio. Solo textos (sin base).
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'ayudaSinNotasInternas', V = 'docs/ayuda/mi-cuenta.md', N = 'docs/ayuda/panel-cobros.md';
const CLAVE = 'una clave de configuración o de base', COD = 'un código interno', DOC = 'un documento o archivo del repo', PRU = 'el ambiente de pruebas';
const EQ = 'el panel del equipo contado como lugar', MARCA = 'un marcador sin llenar', RUTA = 'una ruta técnica con marcador';
// [archivo, idioma, línea que se agrega, mensaje que tiene que salir]
const casos = [
  [V, 'es', 'El plazo es `bol_cancelar_h`.', CLAVE], [V, 'en', 'The deadline is `espera_oferta_min`.', CLAVE],
  [V, 'es', 'Le llegó el link a quien entrega (9w-12m2).', COD], [V, 'en', 'Tickets are not sold at the door (decision D1).', COD],
  [V, 'es', 'Está en la orden (LAUNCH-CHECKLIST).', DOC], [V, 'en', 'See `panel-cobros.md`.', DOC], [V, 'es', 'Sale de `apps/web/lib/soporte.ts`.', DOC],
  [V, 'es', 'En el sandbox el código sale en la pantalla.', PRU], [V, 'en', 'The card 4242 4242 4242 4242 approves.', PRU],
  [V, 'es', 'Se ve en Super Admin › Notificaciones.', EQ], [V, 'en', 'Changed in Configuration › Events.', EQ], [V, 'es', '**(Equipo) ¿Dónde lo veo?**', EQ], [V, 'en', 'The time (Configuration).', EQ],
  [V, 'es', 'Te guarda boletos **{N} minutos**.', MARCA], [V, 'en', 'You see «{business} replied».', MARCA],
  [V, 'es', 'Sigues tu cita en /cita/{n}.', RUTA], [V, 'en', 'Open `/pre/{number}`.', RUTA],
  [N, 'es', 'La hoja está en `docs/ayuda/soporte`.', DOC],
];
let bien = 0;
for (const [f, lang, linea, msg] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'), n = orig.split('\n## English\n').length - 1;
  if (n !== 1) { console.log(`  ✗ «## English» aparece ${n} veces en ${f}`); continue; }
  // En español, justo antes de «## English»; en inglés, al comienzo de esa parte (antes de cualquier sección solo-equipo).
  fs.writeFileSync(ruta, orig.replace('\n## English\n', () => (lang === 'es' ? `\n## Prueba\n${linea}\n\n## English\n` : `\n## English\n\n### Test\n${linea}\n`)));
  let l = [];
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { l = String(e.stderr).split('\n').filter((x) => x.includes(`[${G}]`)); } finally { fs.writeFileSync(ruta, orig); }
  const suya = l.some((x) => x.includes(msg) && x.includes(f)); if (suya) bien++;
  console.log(`  ${suya ? '✓' : '✗'} ${lang} · ${msg}${suya ? '' : ` → ${l[0] ? 'otro mensaje: ' + l[0].trim().slice(0, 200) : 'el guardián no falló'}`}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
