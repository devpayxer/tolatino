// Prueba al revés de driveSimuladorAislado (9dd-1, BN · plan doordash-drive.md §3 y §6.2): DoorDash Drive tiene UN adaptador (lib/drive-proveedor.ts) y su
// simulador solo existe en las pruebas: el candado de producción, la dirección de pruebas prohibida y solo por origenDePruebas, servir.sh y su puerto, nadie
// más llama a DoorDash, las cuatro llaves en el llavero y «Probar» de las tres juntas, los datos mínimos (BO) en el cuerpo que sale, el aviso comparado
// entero y en tiempo constante, el simulador que recalcula el JWT y contesta como la API, y la prueba drv9dd1.
// Cada caso mete el defecto y el guardián tiene que fallar con SU mensaje; después se restaura y los guardianes quedan limpios.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'driveSimuladorAislado';
const DP = 'apps/web/lib/drive-proveedor.ts', PQ = 'apps/web/lib/tiendas/paquete.ts', SJ = 'infra/comun/secretos.json', SV = 'pruebas/servir/servir.sh', PU = 'pruebas/lib/puertos.cjs',
  LV = 'apps/web/lib/tiendas/llavero.ts', LP = 'apps/web/lib/llaves-probar.ts', SIM = 'scripts/proveedores-sim/sim.cjs', E2E = 'pruebas/e2e/drv9dd1.cjs', DEP = 'infra/pruebas/deploy.sh',
  NUEVO = 'apps/web/lib/zz-alreves-drive.ts';
let bien = 0, total = 0;
const caso = (ok, que, extra = '') => { total++; if (ok) bien++; console.log(`  ${ok ? '✓' : '✗'} ${que}${extra ? ' → ' + extra : ''}`); };
const casos = [
  // (2) El candado. (3) La dirección de pruebas.
  [DP, 'if (ENTORNO === "produccion" && process.env.TOLATINO_DRIVE_SIMULADOR === "1") throw new Error("CANDADO: el simulador de DoorDash Drive no puede existir en producción.");\n', '', 'falta el CANDADO'],
  [SJ, '"DOORDASH_API_BASE": { "origen": "prohibida" }', '"DOORDASH_API_BASE": { "origen": "config" }', 'DOORDASH_API_BASE tiene que estar «prohibida»'],
  [DP, 'const API_DD = () => origenDePruebas(process.env.DOORDASH_API_BASE)?.origin ?? "https://openapi.doordash.com";', 'const API_DD = () => process.env.DOORDASH_API_BASE ?? "https://openapi.doordash.com";', 'DOORDASH_API_BASE se lee sin pasar por origenDePruebas'],
  [PQ, '    doordash: !!e.DOORDASH_API_BASE,\n', '    doordash: false,\n', '«Lo que te toca» tiene que saber que DoorDash usa el simulador'],
  // (4) servir.sh y el puerto.
  [SV, 'VARS+=(DOORDASH_API_BASE=http://127.0.0.1:$P_PROVDOORDASH)\n', '', 'servir.sh le pasa DOORDASH_API_BASE'],
  [PU, '  provDoordash: 4418,', '  provDrive: 4418,', 'falta el puerto «provDoordash»'],
  // (1) y (5) Nadie más habla con DoorDash ni con su simulador.
  [NUEVO, null, 'export async function cotizarAMano() {\n  return fetch("https://openapi.doordash.com/drive/v2/quotes", { method: "POST" });\n}\n', 'nombra openapi.doordash.com'],
  [NUEVO, null, 'export const base = () => process.env.DOORDASH_API_BASE ?? "";\n', 'lee DOORDASH_API_BASE'],
  [NUEVO, null, 'export const tabla = "sim_drive";\n', 'toca sim_drive'],
  [DEP, '#!/bin/bash\n', '#!/bin/bash\n# DOORDASH_API_BASE=http://127.0.0.1:4418\n', 'la infraestructura no nombra la dirección de DoorDash'],
  [DP, 'const r = await fetch(`${API_DD()}/drive/v2/deliveries/tl-probar-0`', 'const r = await fetch(`https://openapi.doordash.com/drive/v2/deliveries/tl-probar-0`', 'toda llamada del adaptador va a API_DD()'],
  // (6) Llavero y «Probar».
  [LV, '  doordash_webhook_auth: { prov: "doordash" },\n', '', 'la llave «doordash_webhook_auth» de DoorDash no está en el llavero'],
  [LP, 'case "doordash_developer_id": case "doordash_key_id": case "doordash_signing_secret": return', 'case "doordash_developer_id": return', '«Probar» de DoorDash prueba las tres de la llave juntas'],
  // 14 dic (Seguridad · S-19) · el tope de «Probar»: sin él, después de llamar, o demasiado alto
  [LP, '  if (!(await dentroDelTope("llave_probar", grupoDe(tipo), PRUEBAS_POR_MINUTO, 60))) return { ok: false, resultado: "demasiadas" };\n', '', 'pasa antes por su tope compartido'],
  [LP, '  if (!(await dentroDelTope("llave_probar", grupoDe(tipo), PRUEBAS_POR_MINUTO, 60))) return { ok: false, resultado: "demasiadas" };\n  const r = await llamar(tipo);', '  const r = await llamar(tipo);\n  if (!(await dentroDelTope("llave_probar", grupoDe(tipo), PRUEBAS_POR_MINUTO, 60))) return { ok: false, resultado: "demasiadas" };', 'pasa antes por su tope compartido'],
  [LP, 'const PRUEBAS_POR_MINUTO = 6;', 'const PRUEBAS_POR_MINUTO = 600;', 'pasa antes por su tope compartido'],
  // (7) Datos mínimos (BO).
  [DP, '    locale: "es-US",\n', '    locale: "es-US",\n    dropoff_contact_email: p.cliente.telefono,\n', 'cuerpoEntrega manda «dropoff_contact_email» a DoorDash'],
  [DP, '    dropoff_contact_given_name: nombre,\n', '    dropoff_contact_given_name: p.cliente.nombre,\n', 'del cliente sale solo el nombre de pila'],
  [DP, '    external_delivery_id: p.idEntrega,\n', '    ...p,\n    external_delivery_id: p.idEntrega,\n', 'cuerpoEntrega no copia el pedido entero'],
  // (8) El aviso.
  [DP, '  return timingSafeEqual(a, b);\n}', '  return h === k;\n}', 'se compara entero y en tiempo constante'],
  // (9) El simulador y la prueba.
  [SIM, 'return { kid, ok: igual(firma, p[2]), cuenta: c };', 'return { kid, ok: true, cuenta: c };', 'RECALCULA la firma del JWT'],
  [SIM, "else if (e.estado !== 'quote') { est = 409; r = ddErr('duplicate_delivery_id'", "else if (false) { est = 409; r = ddErr('duplicate_delivery_id'", '409 al aceptar dos veces'],
  [E2E, "const { cargar } = require('../lib/ts-servidor.cjs');", "const { cargar } = require('./otro-doble.cjs');", 'drv9dd1 ya no prueba el adaptador real'],
];
const correr = () => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return []; }
  catch (e) { return String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)); }
};
for (const [f, a, b, msg] of casos) {
  const ruta = path.join(R, f);
  if (a === null) { // un archivo nuevo de la app: se crea, se corre el guardián y se quita
    if (fs.existsSync(ruta)) { total++; console.log(`  ✗ ${G}: ${f} ya existe`); continue; }
    fs.writeFileSync(ruta, b);
    let lineas; try { lineas = correr(); } finally { fs.rmSync(ruta, { force: true }); }
    const l = lineas.find((x) => x.includes(msg) && x.includes(f));
    caso(!!l, `${G} al revés (un archivo nuevo: ${path.basename(f)}: «${msg}»)`, l ? l.trim().slice(0, 200) : lineas.length ? 'otro mensaje: ' + lineas[0].trim().slice(0, 160) : 'el guardián no falló');
    continue;
  }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ ${G}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let lineas; try { lineas = correr(); } finally { fs.writeFileSync(ruta, orig); }
  const l = lineas.find((x) => x.includes(msg));
  caso(!!l, `${G} al revés (${path.basename(path.dirname(f))}/${path.basename(f)}: «${msg}»)`, l ? l.trim().slice(0, 200) : lineas.length ? 'otro mensaje: ' + lineas[0].trim().slice(0, 160) : 'el guardián no falló');
}
let limpio = true;
if (!require('../lib/alreves-fin.cjs')(R, { mostrar: true })) limpio = false;
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
