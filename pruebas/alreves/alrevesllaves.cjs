// Prueba al revés de las llaves de los proveedores en el llavero (23 nov; docs/REVISION.md «Cómo llegan las llaves de terceros al servidor»): un solo
// lector (llaveProveedorUnSoloLector), el valor nunca sale (llaveProveedorSinFuga), la lista cerrada dice «llavero» (secretoConDueno) y la contraparte de «Probar»
// vive solo en las pruebas (proveedoresSimuladorAislado). Se inyecta el
// defecto, el guardián debe fallar con SU mensaje ([nombre]); se restaura. «crear»: se crea el archivo, se corre y se borra.
const ENT = require('../lib/entorno.cjs'); // rutas del repo, salida y secretos de la corrida (nunca en el repo)
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
const LP = 'apps/web/lib/llaves-proveedores.ts', LV = 'apps/web/lib/tiendas/llavero.ts', ST = 'apps/web/lib/pagos/stripe.ts', CP = 'apps/web/lib/compa/canales-proveedor.ts',
  WH = 'apps/web/app/api/stripe/webhook/route.ts', MC = 'apps/web/lib/compa/modelo-claude.ts', SES = 'apps/web/lib/correo/ses.ts', RT = 'apps/web/app/api/admin/llavero/route.ts',
  UIF = 'apps/web/app/admin/IntegracionesProveedores.tsx', PG = 'apps/web/app/admin/sistema/integraciones/page.tsx', BQ = 'packages/ui/src/panel/Bloques.tsx',
  SV = 'pruebas/servir/servir.sh', PU = 'pruebas/lib/puertos.cjs', SIM = 'scripts/proveedores-sim/sim.cjs', E2E = 'pruebas/e2e/prov9v.cjs',
  INS = 'apps/web/instrumentation.ts', OP = 'apps/web/lib/origen-pruebas.ts', MIG = 'packages/db/migrations/0213_llavero_proveedores.sql', SJ = 'infra/comun/secretos.json', PQ = 'apps/web/lib/tiendas/paquete.ts',
  DD = 'apps/web/lib/drive-proveedor.ts';
const CHK = require('../lib/ultima-fn.cjs').archivoUltimaRestriccion('store_secrets_kind_check');
// [guardián, archivo, [[buscar, poner], …]]
const casos = [
  // llaveProveedorUnSoloLector: process.env a mano; el entorno ya no manda; la copia sin releer; el arranque no las carga; store_secrets sin aviso; el
  // lector consulta la base por su cuenta; el estado en una variable del módulo
  ['llaveProveedorUnSoloLector', ST, [['  const key = await llave("STRIPE_SECRET_KEY");\n  if (!key) throw new ErrorStripe("config", null, null, "Falta STRIPE_SECRET_KEY", 0);\n  const base = API();', '  const key = process.env.STRIPE_SECRET_KEY;\n  if (!key) throw new ErrorStripe("config", null, null, "Falta STRIPE_SECRET_KEY", 0);\n  const base = API();']]],
  ['llaveProveedorUnSoloLector', CP, [['  const n = llaveYa("TELNYX_FROM") ?? "";', '  const n = process.env["TELNYX_FROM"] ?? "";']]],
  ['llaveProveedorUnSoloLector', LP, [['  const v = delEntorno(n);\n  if (v) return v;\n  if (!sinBase() && (E.cargada', '  if (!sinBase() && (E.cargada']]],
  ['llaveProveedorUnSoloLector', LP, [['    releer: true,\n', '']]],
  ['llaveProveedorUnSoloLector', LP, [['const E: Estado = (G.__tlLlavesProveedor ??= {', 'let E: Estado = (G.__tlLlavesProveedor ??= {']]],
  ['llaveProveedorUnSoloLector', LP, [['const sinBase = () =>', 'import { db } from "./db";\nconst sinBase = () =>']]],
  ['llaveProveedorUnSoloLector', INS, [['Promise.all([edicionesE2(), prepararLlaves()])', 'Promise.all([edicionesE2()])']]],
  ['llaveProveedorUnSoloLector', MIG, [['create trigger store_secrets_avisa after insert or update on store_secrets for each statement execute function config_avisar();', '-- sin aviso']]],
  // llaveProveedorSinFuga: al registro, a un error, a un mensaje, a la respuesta; meta con algo de la llave; un mensaje que la repite; el lector que escribe;
  // origenes() con el valor; el campo que se ve; lo pegado que se queda; la página que pasa todo; el campo «oculto» que no es de contraseña
  ['llaveProveedorSinFuga', CP, [['      const key = await llaveDe("TELNYX_API_KEY");\n      if (!key) return { ok: false, error: "sin_llave" };', '      const key = await llaveDe("TELNYX_API_KEY");\n      console.log("telnyx", key);\n      if (!key) return { ok: false, error: "sin_llave" };']]],
  ['llaveProveedorSinFuga', MC, [['    if (!clave) throw new ErrorModelo("error", false, "sin clave");', '    if (!clave || clave.length < 20) throw new ErrorModelo("error", false, `clave rara ${clave}`);']]],
  ['llaveProveedorSinFuga', SES, [['  if (!key || !secret) return { ok: false, error: "sin_llave" };\n  const f = firmarV4({ method: "POST"', '  if (!key || !secret) return { ok: false, error: `sin_llave ${secret}` };\n  const f = firmarV4({ method: "POST"']]],
  ['llaveProveedorSinFuga', WH, [['  if (!conPlataforma && !conConnect) return new NextResponse("firma", { status: 400 });', '  if (!conPlataforma && !conConnect) return NextResponse.json({ ok: false, esperado: connect }, { status: 400 });']]],
  ['llaveProveedorSinFuga', RT, [['  return NextResponse.json({ ok: true, huella: r.huella, version: r.version, msg: `${TIPOS[tipo].es}: versión ${r.version} guardada.`, en:', '  return NextResponse.json({ ok: true, valor: rev.valor, huella: r.huella, version: r.version, msg: `${TIPOS[tipo].es}: versión ${r.version} guardada.`, en:']]],
  ['llaveProveedorSinFuga', LV, [['    meta.modo = m[2] === "live" ? "real" : "prueba";', '    meta.modo = m[2] === "live" ? "real" : "prueba";\n    meta.ultimos = v.slice(-4);']]],
  ['llaveProveedorSinFuga', LV, [['e = mal("No es un token de Meta (empieza con EA).",', 'e = mal(`No es un token de Meta: ${v}`,']]],
  ['llaveProveedorSinFuga', LP, [['export function olvidarLlaves(): void {', 'export function olvidarLlaves(): void { console.info("llaves olvidadas");']]],
  ['llaveProveedorSinFuga', LP, [['      huella: env ? createHash', '      valor: env ?? ll?.valor ?? null,\n      huella: env ? createHash']]],
  ['llaveProveedorSinFuga', UIF, [['max: 4096, oculto: true,', 'max: 4096,']]],
  ['llaveProveedorSinFuga', UIF, [['    setValor("");\n', '']]],
  ['llaveProveedorSinFuga', PG, [['origenes={orig.map((o) => ({ tipo: o.tipo, origen: o.origen, huella: o.huella, sombra: o.sombra }))}', 'origenes={orig}']]],
  ['llaveProveedorSinFuga', BQ, [['b.oculto ? { type: "password", autoComplete: "off"', 'b.oculto ? { type: "text", autoComplete: "off"']]],
  // secretoConDueno (ampliado): una llave que el lector busca en el llavero y la lista no lo dice; «llavero» fuera de «sellado»; el tipo equivocado; la base
  // que no acepta un tipo
  ['secretoConDueno', SJ, [[', "llavero": "telnyx_api_key" }', ' }']]],
  ['secretoConDueno', SJ, [['"WHATSAPP_WABA_ID": { "origen": "sellado", "maquina": "app", "recuperacion": false, "llavero": "whatsapp_waba_id" }', '"WHATSAPP_WABA_ID": { "origen": "config", "llavero": "whatsapp_waba_id" }']]],
  ['secretoConDueno', SJ, [['"llavero": "ses_secret_access_key"', '"llavero": "ses_secret_key"']]],
  // 4 dic · El check de store_secrets se siembra en la migración que lo crea por ÚLTIMA vez (la 0273 lo rehízo y el de la 0213 ya no se cazaba).
  ['secretoConDueno', CHK, [["'correo_sns_tema', 'anthropic_api_key'))", "'correo_sns_tema'))"]]],
  // proveedoresSimuladorAislado (la contraparte de «Probar»): servir.sh sin una de las tres direcciones; una dirección que ya no está «prohibida» en producción; un puerto que
  // falta en la tabla; el simulador que escucha en todas las interfaces, que lee el entorno o que anota el valor de la llave en vez de su huella; prov9v que ya no lo usa
  ['proveedoresSimuladorAislado', SV, [['TELNYX_API_BASE=http://127.0.0.1:$P_PROVTELNYX ', '']]],
  ['proveedoresSimuladorAislado', SV, [[' WHATSAPP_API_BASE=http://127.0.0.1:$P_PROVMETA', '']]],
  ['proveedoresSimuladorAislado', SV, [['STRIPE_API_BASE=http://127.0.0.1:$P_PROVSTRIPE', 'STRIPE_API_BASE=http://127.0.0.1:$PUERTO_FIJO']]],
  ['proveedoresSimuladorAislado', SJ, [['"WHATSAPP_API_BASE": { "origen": "prohibida" }', '"WHATSAPP_API_BASE": { "origen": "config" }']]],
  ['proveedoresSimuladorAislado', SJ, [['"STRIPE_API_BASE": { "origen": "prohibida" },\n', '']]],
  ['proveedoresSimuladorAislado', PU, [['provTelnyx: 4411, ', '']]],
  ['proveedoresSimuladorAislado', SIM, [["host = '127.0.0.1'", "host = '0.0.0.0'"]]],
  ['proveedoresSimuladorAislado', SIM, [["async function iniciar(puertos, host", "const raiz = process.env.HOME;\nasync function iniciar(puertos, host"]]],
  ['proveedoresSimuladorAislado', SIM, [['huella: h ? huella(h) : null, estado }', 'huella: h, estado }']]],
  ['proveedoresSimuladorAislado', E2E, [["require('../../scripts/proveedores-sim/sim.cjs')", "require('../../scripts/contrato-tiendas/prueba.cjs')"]]],
  // proveedoresSimuladorAislado, SES y el modelo (SES_API_BASE, ANTHROPIC_API_BASE): servir.sh sin una o con un puerto fijo; una sin prohibir o «config»; su puerto
  // fuera de la tabla; con efecto fuera de pruebas (sin la regla del entorno, o con la regla al revés); una dirección que no es local o que trae ruta; tomar la
  // dirección entera (cambia la ruta) en vez de su origen; firmar SES para otro host; una llamada con la dirección fija; «Lo que te toca» que no sabe del
  // simulador; el simulador de SES que acepta cualquier firma; el del modelo que acepta cualquier llave o que simula los mensajes
  ['proveedoresSimuladorAislado', SV, [['SES_API_BASE=http://127.0.0.1:$P_PROVSES ', '']]],
  ['proveedoresSimuladorAislado', SV, [['ANTHROPIC_API_BASE=http://127.0.0.1:$P_PROVANTHROPIC', 'ANTHROPIC_API_BASE=http://127.0.0.1:4414']]],
  ['proveedoresSimuladorAislado', SJ, [['  "SES_API_BASE": { "origen": "prohibida" },\n', '']]],
  ['proveedoresSimuladorAislado', SJ, [['"ANTHROPIC_API_BASE": { "origen": "prohibida" }', '"ANTHROPIC_API_BASE": { "origen": "config" }']]],
  ['proveedoresSimuladorAislado', PU, [['provSes: 4413, ', '']]],
  // 23 nov (2) · LA regla vive en UN archivo (lib/origen-pruebas.ts) para las seis direcciones: sin la regla del entorno, al revés, sin «local», sin la ruta,
  // con una importación.
  ['proveedoresSimuladorAislado', OP, [['  if (process.env.TOLATINO_ENTORNO !== "pruebas" || !v) return null;', '  if (!v) return null;']]],
  ['proveedoresSimuladorAislado', OP, [['  if (process.env.TOLATINO_ENTORNO !== "pruebas" || !v) return null;', '  if (process.env.TOLATINO_ENTORNO === "local" || !v) return null;']]],
  ['proveedoresSimuladorAislado', OP, [['!["127.0.0.1", "localhost"].includes(u.hostname) || ', '']]],
  ['proveedoresSimuladorAislado', OP, [[' || u.pathname !== "/"', '']]],
  ['proveedoresSimuladorAislado', OP, [['import "server-only";\n', 'import "server-only";\nimport { db } from "./db";\nexport const sinUso = db;\n']]],
  // Las cuatro viejas (Stripe, Telnyx, WhatsApp): leídas tal cual (sin la regla), la ruta entera en vez del origen, una dirección a mano, sin importar la regla.
  ['proveedoresSimuladorAislado', ST, [['const API = () => origenDePruebas(process.env.STRIPE_API_BASE)?.origin ?? "https://api.stripe.com";', 'const API = () => (process.env.STRIPE_API_BASE || "https://api.stripe.com").replace(/\\/$/, "");']]],
  ['proveedoresSimuladorAislado', ST, [['(origenDePruebas(process.env.STRIPE_FILES_BASE) ?? origenDePruebas(process.env.STRIPE_API_BASE))?.origin', '(process.env.STRIPE_FILES_BASE ? new URL(process.env.STRIPE_FILES_BASE) : origenDePruebas(process.env.STRIPE_API_BASE))?.origin']]],
  ['proveedoresSimuladorAislado', ST, [['  const base = API();\n  try {', '  const base = "https://api.stripe.com";\n  try {']]],
  ['proveedoresSimuladorAislado', ST, [['try { r = await fetch(`${base}/v1/files`', 'try { r = await fetch(`https://files.example.com/v1/files`']]],
  ['proveedoresSimuladorAislado', CP, [['const API_TELNYX = () => origenDePruebas(process.env.TELNYX_API_BASE)?.origin ?? "https://api.telnyx.com";', 'const API_TELNYX = () => (process.env.TELNYX_API_BASE || "https://api.telnyx.com").replace(/\\/$/, "");']]],
  ['proveedoresSimuladorAislado', CP, [['origenDePruebas(process.env.WHATSAPP_API_BASE)?.origin ?? "https://graph.facebook.com"', 'origenDePruebas(process.env.WHATSAPP_API_BASE)?.href.replace(/\\/$/, "") ?? "https://graph.facebook.com"']]],
  ['proveedoresSimuladorAislado', CP, [['leerCon(`${API_TELNYX()}/v2/balance`, key)', 'leerCon(`https://api.telnyx.com/v2/balance`, key)']]],
  ['proveedoresSimuladorAislado', CP, [['import { origenDePruebas } from "../origen-pruebas";\n', 'function origenDePruebas(v: string | undefined): URL | null { return v ? new URL(v) : null; }\n']]],
  ['proveedoresSimuladorAislado', SJ, [['"STRIPE_FILES_BASE": { "origen": "prohibida" }', '"STRIPE_FILES_BASE": { "origen": "config" }']]],
  ['proveedoresSimuladorAislado', MC, [['(origenDePruebas(process.env.ANTHROPIC_API_BASE)?.origin ?? API.origin) + ruta', '(origenDePruebas(process.env.ANTHROPIC_API_BASE)?.href.replace(/\\/$/, "") ?? API.origin) + ruta']]],
  ['proveedoresSimuladorAislado', SES, [['return p ? { origen: p.origin, host: p.host }', 'return p ? { origen: p.href.replace(/\\/$/, ""), host: p.host }']]],
  ['proveedoresSimuladorAislado', SES, [['firmarV4({ method: "GET", host: d.host,', 'firmarV4({ method: "GET", host: `email.${region}.amazonaws.com`,']]],
  ['proveedoresSimuladorAislado', SES, [['fetch(`${d.origen}${path}`, { method: "POST"', 'fetch(`https://email.${region}.amazonaws.com${path}`, { method: "POST"']]],
  ['proveedoresSimuladorAislado', MC, [['fetch(direccionApi(RUTA_MODELOS),', 'fetch(URL_API.replace(/\\/messages$/, "/models?limit=1"),']]],
  ['proveedoresSimuladorAislado', PQ, [['anthropic: !!e.ANTHROPIC_API_BASE,', 'anthropic: false,']]],
  ['proveedoresSimuladorAislado', SIM, [['&& igual(firmaSigV4(req, u, cuerpo, f, ses.get(huella(f.id))), f.firma)', '&& f.firma.length === 64']]],
  ['proveedoresSimuladorAislado', SIM, [[" && f.firmados === [...new Set(firmados)].sort().join(';')", '']]],
  ['proveedoresSimuladorAislado', SIM, [['else if (!k || !buenas.anthropic.has(huella(k))) { est = 401;', 'else if (!k) { est = 401;']]],
  ['proveedoresSimuladorAislado', SIM, [["u.pathname !== '/v1/models') { est = 404;", "!['/v1/models', '/v1/messages'].includes(u.pathname)) { est = 404;"]]],
  // accionDeLlavePorFila (4 dic, CI 47420164396): la acción de una llave por su posición en la lista (nth/first/last) en vez de en su fila; la lista crece
  ['accionDeLlavePorFila', E2E, [["await enFila(pa, 'Stripe · llave pública', 'Poner la llave').click();", "await pa.getByText('Poner la llave', { exact: true }).nth(4).click();"]]],
  ['accionDeLlavePorFila', 'pruebas/e2e/app8a.cjs', [["await enFila(pa, APNS, 'Retirar').click();", "await pa.getByText('Retirar', { exact: true }).first().click();"]]],
  ['accionDeLlavePorFila', E2E, [["await enFila(pa, 'Telnyx · llave de la API', 'Probar').click();", "await pa.getByText(\"Probar\").last().click();"]]],
  // 11 dic · DoorDash Drive (9dd-1): sus cuatro llaves siguen las mismas reglas que las de los demás proveedores; su dirección de pruebas la guarda
  // driveSimuladorAislado (el guardián propio del simulador de Drive), que cae igual que proveedoresSimuladorAislado con las demás.
  ['llaveProveedorUnSoloLector', DD, [['sec = await llave("DOORDASH_SIGNING_SECRET");\n  if (!dev', 'sec = process.env.DOORDASH_SIGNING_SECRET;\n  if (!dev']]],
  ['llaveProveedorSinFuga', DD, [['  const k = await llave("DOORDASH_WEBHOOK_AUTH");\n  if (!k || !h) return false;', '  const k = await llave("DOORDASH_WEBHOOK_AUTH");\n  console.log("doordash", k);\n  if (!k || !h) return false;']]],
  ['secretoConDueno', SJ, [[', "llavero": "doordash_signing_secret" }', ' }']]],
  ['secretoConDueno', CHK, [["'doordash_signing_secret', 'doordash_webhook_auth',", "'doordash_signing_secret',"]]],
  ['driveSimuladorAislado', SV, [['VARS+=(DOORDASH_API_BASE=http://127.0.0.1:$P_PROVDOORDASH)', '']]],
  ['driveSimuladorAislado', SJ, [['"DOORDASH_API_BASE": { "origen": "prohibida" }', '"DOORDASH_API_BASE": { "origen": "config" }']]],
  ['driveSimuladorAislado', PQ, [['doordash: !!e.DOORDASH_API_BASE,', 'doordash: false,']]],
];
const crear = [
  // proveedoresSimuladorAislado: la app nombrando el simulador de las pruebas
  ['proveedoresSimuladorAislado', 'apps/web/lib/zzsim1.ts', 'import "server-only";\n// ver scripts/proveedores-sim/sim.cjs\nexport const s = 1;\n', /proveedores-sim/],
  // proveedoresSimuladorAislado: otro archivo de la app que lee la dirección de pruebas del modelo (sin la regla del entorno)
  ['proveedoresSimuladorAislado', 'apps/web/lib/zzsim2.ts', 'import "server-only";\nexport const base = () => process.env.ANTHROPIC_API_BASE ?? "";\n', /lee ANTHROPIC_API_BASE/],
  // 23 nov (2) · otro archivo que lee una de las viejas (aunque sea por la regla); otra copia de la regla
  ['proveedoresSimuladorAislado', 'apps/web/lib/zzsim3.ts', 'import "server-only";\nimport { origenDePruebas } from "./origen-pruebas";\nexport const t = () => origenDePruebas(process.env.TELNYX_API_BASE)?.origin ?? "";\n', /lee TELNYX_API_BASE/],
  ['proveedoresSimuladorAislado', 'apps/web/lib/zzsim4.ts', 'import "server-only";\nexport function origenDePruebas(v: string | undefined): URL | null { return v ? new URL(v) : null; }\n', /otra copia de origenDePruebas/],
  // llaveProveedorUnSoloLector: desestructurar de process.env; un alias de process.env; abrir las llaves fuera del lector
  ['llaveProveedorUnSoloLector', 'apps/web/lib/zzllaves1.ts', 'import "server-only";\nconst { TELNYX_API_KEY } = process.env;\nexport const x = TELNYX_API_KEY ?? "";\n', /desestructura/],
  ['llaveProveedorUnSoloLector', 'apps/web/lib/zzllaves2.ts', 'import "server-only";\nconst e = process.env;\nexport const y = () => e.SES_SECRET_ACCESS_KEY ?? "";\n', /alias de process\.env/],
  ['llaveProveedorUnSoloLector', 'apps/web/lib/zzllaves3.ts', 'import "server-only";\nimport { leerProveedores } from "./tiendas/llavero";\nexport const z = () => leerProveedores(new Set());\n', /leerProveedores/],
  // llaveProveedorSinFuga: una llave a la auditoría, desde un archivo nuevo
  ['llaveProveedorSinFuga', 'apps/web/lib/zzllaves4.ts', 'import "server-only";\nimport { llave } from "./llaves-proveedores";\nimport { auditar } from "./admin";\nexport async function w(c: never) { const k = await llave("WHATSAPP_TOKEN"); await auditar(c, { actor: "x", action: "y", targetKind: "z", after: { k } }); }\n', /\(k\)/],
];
let bien = 0, total = 0;
const correr = (g, debe = null) => {
  try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${g}]`) && (!debe || debe.test(x))) ?? ''; return [!!l, l]; }
};
const informe = (g, que, [falla, out]) => { total++; console.log(`  ${falla ? '✓' : '✗'} ${g} al revés (${que})${out ? ' → ' + out.trim().slice(0, 170) : ''}`); if (falla) bien++; };
const ok = (x, m) => { total++; if (x) bien++; console.log(`  ${x ? '✓' : '✗'} ${m}`); };

// Antes de inyectar: los tres guardianes pasan limpios (si no, «falla» no probaría nada).
for (const g of ['llaveProveedorUnSoloLector', 'llaveProveedorSinFuga', 'secretoConDueno', 'proveedoresSimuladorAislado', 'driveSimuladorAislado', 'accionDeLlavePorFila']) ok(!correr(g)[0], `${g} pasa limpio antes de inyectar`);

for (const [g, f, cambios] of casos) {
  const ruta = path.join(R, f);
  if (!fs.existsSync(ruta)) { total++; console.log(`  ✗ ${g}: no existe ${f}`); continue; }
  const orig = fs.readFileSync(ruta, 'utf8');
  const falta = cambios.find(([a]) => !orig.includes(a));
  if (falta) { total++; console.log(`  ✗ ${g}: no encontré el texto a cambiar en ${f}: ${falta[0].slice(0, 70)}`); continue; }
  let t = orig; for (const [a, b] of cambios) t = t.replace(a, () => b);
  fs.writeFileSync(ruta, t);
  let r; try { r = correr(g); } finally { fs.writeFileSync(ruta, orig); }
  informe(g, f.split('/').pop(), r);
}
// Controles que NO deben caer: tocar por posición algo que no es la acción de una llave (la confirmación de «Retirar» ya abierta, una plantilla).
const controles = [
  ['accionDeLlavePorFila', E2E, [["await pa.getByText('Ya no se usa', { exact: true }).first().click();", "await pa.getByText('Ya no se usa', { exact: true }).nth(0).click();"]]],
];
for (const [g, f, cambios] of controles) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8');
  if (cambios.some(([a]) => !orig.includes(a))) { ok(false, `control de ${g}: no encontré el texto a cambiar en ${f}`); continue; }
  let t = orig; for (const [a, b] of cambios) t = t.replace(a, () => b);
  fs.writeFileSync(ruta, t);
  let r; try { r = correr(g); } finally { fs.writeFileSync(ruta, orig); }
  ok(!r[0], `${g} control (${f.split('/').pop()}): no cae${r[1] ? ' · CAYÓ: ' + r[1].trim().slice(0, 150) : ''}`);
}
for (const [g, f, c, debe] of crear) {
  const ruta = path.join(R, f);
  fs.writeFileSync(ruta, c);
  let r; try { r = correr(g, debe); } finally { fs.unlinkSync(ruta); }
  informe(g, `crear ${f.split('/').pop()}`, r);
}

console.log(`\nalrevesllaves: ${bien}/${total}`);
if (bien !== total) process.exit(1);
