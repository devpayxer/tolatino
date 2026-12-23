// Prueba al revés de compaFueraDeSalud (23 dic): un defecto por regla; el guardián tiene que fallar con SU mensaje; se restaura y al final todo queda limpio.
// Solo textos (sin base). Lo que pasa de verdad: pruebas/e2e/compa-salud.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'compaFueraDeSalud', L = 'apps/web/lib/compa/', I = L + 'interruptores.ts', C = L + 'conversacion.ts', A = L + 'respuesta-auto.ts';
// [guardián, archivo, texto, defecto, mensaje que tiene que salir, varias]
const casos = [
  [G, I, 'SIN_COMPA_EN_MENSAJES = ["NEG-SALUD"]', 'SIN_COMPA_EN_MENSAJES = ["NEG-OTRA"]', 'lleva Doctores y Medicina'],
  [G, I, 'category_id = any ($2::text[])`', 'id = any ($2::text[])`', 'lee la categoría del negocio en la base'],
  [G, I, '(x.uso === "auto_reply" || x.mensajes) && x.negocio', 'x.mensajes && x.negocio', 'antes de mirar los interruptores'],
  [G, C, 'if (await sinCompaEnMensajes(x.negocio.id)) return { off: true, porque: "salud" };', '', 'respuestaAuto() empieza por mirar'],
  [G, C, '!esCrisisCompa(texto) || (await sinCompaEnMensajes(negocio))', '!esCrisisCompa(texto)', 'tampoco entra en el hilo de un consultorio'],
  [G, L + 'canales.ts', ' || (await sinCompaEnMensajes(negocio))', '', 'por WhatsApp o SMS'],
  [G, C, 'ciudad, negocio, mensajes: true });', 'ciudad, negocio });', 'dice que lee los mensajes'],
  [G, A, 'ciudad: r.ciudad, negocio, mensajes: true })', 'ciudad: r.ciudad, negocio })', 'no se ofrece a un consultorio'],
  [G, A, 'if (x.enabled === true && (await sinCompaEnMensajes(negocio)))', 'if (false)', 'se rechaza en el servidor'],
  [G, 'apps/web/app/panel/CompaPanel.tsx', 'if (a.salud) {', 'if (false) {', 'el panel del consultorio dice'],
  [G, 'apps/web/app/admin/N360.tsx', 'if (a.salud) return [', 'if (false) return [', 'el Super Admin ve'],
  [G, L + 'noticias.ts', 'import "server-only";', 'import "server-only";\nexport const X = "select body from chat_messages";', 'lee los mensajes con un negocio y habla con el modelo'],
];
let bien = 0;
for (const [g, f, a, b, msg, varias] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'), n = orig.split(a).length - 1;
  if (n !== 1 && !(varias && n > 0)) { console.log(`  ✗ el lugar a cambiar aparece ${n} veces en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, varias ? orig.split(a).join(b) : orig.replace(a, () => b));
  let l = [];
  try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); } catch (e) { l = String(e.stderr).split('\n').filter((x) => x.includes(`[${g}]`)); } finally { fs.writeFileSync(ruta, orig); }
  const suya = l.some((x) => x.includes(msg)); if (suya) bien++;
  console.log(`  ${suya ? '✓' : '✗'} ${g} · ${msg}${suya ? '' : ` → ${l[0] ? 'otro mensaje: ' + l[0].trim().slice(0, 200) : 'el guardián no falló'}`}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
