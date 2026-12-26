// Prueba al revés de puertaPorSuClave (23 dic; guardianes/fragmentos/puerta-por-su-clave.mjs): un defecto por regla; el guardián tiene que fallar con SU mensaje; se restaura y al final todo
// queda limpio. Solo textos (sin base). Lo que pasa de verdad en el servidor: pruebas/e2e/evt-equipo-dinero.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'puertaPorSuClave', L = 'apps/web/lib/', A = 'apps/web/app/', MG = 'packages/db/migrations/';
// [archivo, texto (una vez), defecto, mensaje que tiene que salir]
const casos = [
  [L + 'puerta-comun.ts', '{ id: "Terraza", l: { es: "Terraza", en: "Terrace" } }', '{ id: "Terraza", l: { es: "Terraza", en: "Patio" } }', 'puerta_clave no da la clave de «Patio»'], // el fallo real: un texto que la base no une
  [MG + '0817_puerta_una_sola_clave.sql', "when 'main' then 'Principal'", "when 'main' then 'Main'", 'puerta_clave no da la clave de «Main»'],
  [MG + '0817_puerta_una_sola_clave.sql', 'begin new.door_name := puerta_clave(new.door_name); return new; end', 'begin return new; end', 'la sesión de la puerta con su clave'],
  [MG + '0817_puerta_una_sola_clave.sql', 'create trigger events_a_caps_clave before insert or update of door_caps on events', 'create trigger events_a_caps_clave before insert on events', 'el aforo por puerta con su clave'],
  [MG + '0817_puerta_una_sola_clave.sql', "where event_date_id = sc.event_date_id and door_name = puerta_clave(sc.door_name);", 'where event_date_id = sc.event_date_id and door_name = sc.door_name;', 'mueve el contador de su puerta'],
  [L + 'puerta-flujo.ts', 'puerta_clave(x.door_name) = $4)', 'x.door_name = $4)', 'se busca por su clave'],
  [A + '(puerta)/puerta/Inicio.tsx', 'puertaAbrir(sel.fecha, puertaClave(pn), sel.staff)', 'puertaAbrir(sel.fecha, pn, sel.staff)', 'la pantalla abre la puerta por su clave'],
  [L + 'puerta.ts', 'const p = puertaClave(nombrePuerta);', 'const p = String(nombrePuerta ?? "");', 'abrirPuerta guarda la clave'],
  [L + 'puerta-equipo.ts', 'const p = puertaClave(r.cap.puerta)', 'const p = String(r.cap.puerta)', 'el aforo de una puerta se guarda por su clave'],
];
let bien = 0;
for (const [f, a, b, msg] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'), n = orig.split(a).length - 1;
  if (n !== 1) { console.log(`  ✗ el lugar a cambiar aparece ${n} veces en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let l = [];
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { l = String(e.stderr).split('\n').filter((x) => x.includes(`[${G}]`)); } finally { fs.writeFileSync(ruta, orig); }
  const suya = l.some((x) => x.includes(msg)); if (suya) bien++;
  console.log(`  ${suya ? '✓' : '✗'} ${msg}${suya ? '' : ` → ${l[0] ? 'otro mensaje: ' + l[0].trim().slice(0, 200) : 'el guardián no falló'}`}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
