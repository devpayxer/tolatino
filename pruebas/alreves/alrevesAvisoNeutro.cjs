// Prueba al revés de avisoNeutro (Seguridad · S-97; guardianes/fragmentos/aviso-neutro.mjs): un defecto por regla; el guardián tiene que fallar con SU mensaje; se restaura y al final
// todo queda limpio. Solo textos (sin base). Lo que pasa de verdad: pruebas/e2e/aviso-neutro.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'avisoNeutro', L = 'apps/web/lib/aviso-neutro.ts', A = 'apps/web/lib/avisos.ts', M = 'packages/db/migrations/1090_aviso_neutro.sql', ME = 'apps/web/lib/mensajes.ts', CO = 'apps/web/lib/compa/conversacion.ts';
const QUIEN = 'dice de qué negocio es', DECIDE = 'avisar() decide el neutro';
// [archivo, texto (una vez), defecto, mensaje que tiene que salir]
const casos = [
  [L, '  "NEG-SALUD",', '', 'Doctores va en la lista'],
  [L, 'compa_te_paso: { tpl: "biz_msg_neutro", sinSms: true }', 'compa_otro: { tpl: "biz_msg_neutro", sinSms: true }', 'los tres avisos de mensaje'],
  [L, 'if (!negocio) return n;', 'if (!negocio) return null;', 'sin saber de quién es'],
  [L, 'return !cat || NEUTRAS', 'return !!cat && NEUTRAS', 'sin saber de quién es'],
  [A, 'tpl = nt.tpl; v = {};', 'tpl = nt.tpl;', DECIDE],
  [A, 'const nt = await neutroDe(tpl, o.negocio);', 'const nt = null as Awaited<ReturnType<typeof neutroDe>>;', DECIDE],
  [ME, 'ref: ["chat", threadId], negocio });', 'ref: ["chat", threadId] });', QUIEN],
  [ME, 'ref: ["chat", x.tid], negocio: x.biz }', 'ref: ["chat", x.tid] }', QUIEN],
  [CO, 'ref: ["compa", conv.number], negocio: x.negocio.id }', 'ref: ["compa", conv.number] }', QUIEN],
  [ME, 'avisar(u.id, "biz_msg", v, { deNegocio: negocio, href: `/panel/${negocio}/mensajes?det=msg:${threadId}`, ref: ["chat", threadId], negocio });', 'avisar(u.id, "biz_msg", { ...v, negocio });', QUIEN],
  [M, "Tienes un mensaje en To''Latino. Contéstalo", "{cliente} te escribió. Contéstalo", 'no lleva huecos'],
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
