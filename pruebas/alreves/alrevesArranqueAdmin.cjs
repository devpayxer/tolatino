// Prueba al revés de arranqueConHuellaDelEntorno (10 dic, LAUNCH «Código de arranque del primer Admin»): cada entorno tiene SU huella; en producción la
// del repo nunca sirve. Se inyecta cada defecto, el guardián debe fallar con SU mensaje; se restaura. Los controles NO deben hacerlo fallar.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
const AR = 'apps/web/lib/arranque.ts', AD = 'apps/web/lib/admin.ts', SJ = 'infra/comun/secretos.json', CA = 'infra/produccion/compose-app.yml', SC = 'scripts/produccion/arranque-admin.mjs';
// La huella del sandbox (pública, ya en el repo) se lee de lib/arranque.ts: así el caso no la escribe a mano.
const HS = /HUELLA_SANDBOX = "([0-9a-f]{64})"/.exec(fs.readFileSync(path.join(R, AR), 'utf8'))[1];
// [guardián, archivo, texto, defecto, qué es, debe caer]
const casos = [
  ['arranqueConHuellaDelEntorno', AR, '  if (entornoActual() === "produccion") return null;\n', '', 'en producción sirve la huella del repo (quien sepa el código del sandbox se hace Admin)', true],
  ['arranqueConHuellaDelEntorno', AR, '  if (HEX64.test(delEntorno) && delEntorno !== HUELLA_SANDBOX) return delEntorno;', '  if (delEntorno) return delEntorno;', 'cualquier texto del entorno vale como huella (o la del sandbox)', true],
  ['arranqueConHuellaDelEntorno', AR, '.replace(/[^A-Z0-9]/g, "")', '.replace(/[^A-Z0-9-]/g, "")', 'el código escrito con espacios o guiones de más no se reconoce igual', true],
  ['arranqueConHuellaDelEntorno', AD, '  if (!codigoDeArranqueValido(codigo)) { await arranqueFallido(u.id, ip, "codigo"); return "no"; }\n', '', 'arrancar no pregunta el código', true],
  ['arranqueConHuellaDelEntorno', AD, '  if (!codigoDeArranqueValido(codigo)) { await arranqueFallido(u.id, ip, "codigo"); return "no"; }', '  if (!codigoDeArranqueValido(codigo)) return "no";', 'un código malo no cuenta ni se audita', true],
  ['arranqueConHuellaDelEntorno', AD, '    await arranqueFallido(u.id, ip, "tope");\n    return "espera";\n  }\n', '  }\n', 'con el tope lleno igual se mira el código (adivinar sin freno)', true],
  ['arranqueConHuellaDelEntorno', AD, ' || (await T.cuentaTope("arranque_ip", ip, ARRANQUE_VENTANA_S)) >= ARRANQUE_TOPE_IP) {', ') {', 'sin tope por conexión (muchas cuentas desde una IP)', true],
  ['arranqueConHuellaDelEntorno', AD, '    await T.sumarTope("arranque_usuario", uid, { ventanaS: ARRANQUE_VENTANA_S }).catch(() => undefined);\n', '', 'el fallo no suma a la persona', true],
  ['arranqueConHuellaDelEntorno', AD, 'after: { motivo }, reason: "Intento fallido del código de arranque" })', 'after: { motivo, codigo: ip }, reason: "Intento fallido del código de arranque" })', 'la auditoría del fallo guarda otra cosa que el motivo', true],
  ['arranqueConHuellaDelEntorno', AD, '  if (!r) { await arranqueFallido(u.id, ip, "ya_hay_admin"); return "no"; }\n', '  if (!r) return "no";\n', 'con un Admin ya puesto, el intento no cuenta', true],
  ['arranqueConHuellaDelEntorno', AD, 'export const ARRANQUE_TOPE_USUARIO = 5, ARRANQUE_TOPE_IP = 20,', 'export const ARRANQUE_TOPE_USUARIO = 500, ARRANQUE_TOPE_IP = 20,', 'tope por persona sin sentido (500)', true],
  ['arranqueConHuellaDelEntorno', 'apps/web/lib/topes.ts', '  } catch {\n    return Number.MAX_SAFE_INTEGER;\n  }\n}', '  } catch {\n    return 0;\n  }\n}', 'sin base, el tope del arranque se abre', true],
  ['arranqueConHuellaDelEntorno', AD, 'import { codigoDeArranqueValido } from "./arranque";', `import { codigoDeArranqueValido } from "./arranque";\nconst HUELLA_ARRANQUE = "${HS}";`, 'otra copia de la huella del sandbox en admin.ts', true],
  ['arranqueConHuellaDelEntorno', SJ, '  "ADMIN_ARRANQUE_HUELLA": { "origen": "sellado", "maquina": "app", "recuperacion": false },', '  "ADMIN_ARRANQUE_HUELLA": { "origen": "config", "maquina": "app", "recuperacion": false },', 'la huella de producción en la configuración del repo', true],
  ['arranqueConHuellaDelEntorno', CA, '      ADMIN_ARRANQUE_HUELLA: ${ADMIN_ARRANQUE_HUELLA:-}\n', '', 'el compose no pasa la huella (producción sin arranque)', true],
  ['arranqueConHuellaDelEntorno', SC, '  const huella = A.huellaDeCodigo(codigo);', '  const huella = (await import("node:crypto")).createHash("sha256").update(codigo).digest("hex");', 'el script calcula la huella con una copia', true],
  ['arranqueConHuellaDelEntorno', SC, '  console.log(`\\nCódigo de arranque', '  (await import("node:fs")).writeFileSync("codigo.txt", codigo);\n  console.log(`\\nCódigo de arranque', 'el script deja el código en un archivo', true],
  ['arranqueConHuellaDelEntorno', AD, '  if (!codigoDeArranqueValido(codigo)) { await arranqueFallido(u.id, ip, "codigo"); return "no"; }\n', '  if (!codigoDeArranqueValido(codigo)) { await arranqueFallido(u.id, ip, "codigo"); return "no"; } // control\n', 'control: un comentario', false],
  ['arranqueConHuellaDelEntorno', AD, 'export const ARRANQUE_TOPE_USUARIO = 5, ARRANQUE_TOPE_IP = 20,', 'export const ARRANQUE_TOPE_USUARIO = 3, ARRANQUE_TOPE_IP = 20,', 'control: un tope más estricto', false],
];
let bien = 0, total = 0;
const correr = (g) => { try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); return [false, '']; } catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${g}]`)) ?? ''; return [!!l, l]; } };
for (const [g, f, a, b, que, cae] of casos) {
  const ruta = path.join(R, f); total++;
  if (!fs.existsSync(ruta)) { console.log(`  ✗ no existe ${f}`); continue; }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { console.log(`  ✗ no encontré el texto en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(g); } finally { fs.writeFileSync(ruta, orig); }
  const ok = r[0] === cae;
  console.log(`  ${ok ? '✓' : '✗'} ${g} ${cae ? 'al revés' : 'control'} (${f.split('/').pop()}: ${que})${r[1] ? ' → ' + r[1].trim().slice(0, 150) : ''}`); if (ok) bien++;
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
