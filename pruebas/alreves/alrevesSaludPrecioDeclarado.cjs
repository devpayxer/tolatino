// Prueba al revés de saludPrecioDeclarado (23 dic, Doctores · DO-1; guardianes/fragmentos/salud-precio-declarado.mjs): un defecto por regla; el guardián tiene
// que fallar con SU mensaje; se restaura y al final todo queda limpio. Solo textos (sin base). Lo que pasa de verdad: pruebas/e2e/doc-precios.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'saludPrecioDeclarado', PRO = 'apps/web/lib/salud-pro.ts', CO = 'apps/web/lib/salud-compat.ts', CI = 'apps/web/lib/citas-salud.ts', ON = 'apps/web/lib/onb/datos.ts', M = 'packages/db/migrations/1070_salud_precio_declarado.sql';
// [archivo, texto (una vez), defecto, mensaje que tiene que salir]
const casos = [
  [PRO, 'cash: cashValido(Number(b.attrs?.cash) * 100),', 'cash: Number(b.attrs?.cash ?? 85) * 100,', 'no tiene un valor de reserva'], // la línea del fallo real
  [PRO, 'cash: cashValido(Number(b.attrs?.cash) * 100),', 'cash: Number(b.attrs?.cash) * 100,', 'sin herramienta guardada'],
  [M, 'alter column cash_cents drop not null, alter column cash_cents drop default', 'alter column cash_cents drop not null', 'puede faltar y no tiene valor de fábrica'],
  [M, 'commit;', 'alter table health_settings alter column cash_cents set default 8500;\ncommit;', 'no vuelve a tener valor de fábrica'],
  [ON, "k: 'ins', type: 'chips', t: ['MARCA LOS QUE ACEPTAS', 'PICK THE ONES YOU TAKE'], def: []", "k: 'ins', type: 'chips', t: ['MARCA LOS QUE ACEPTAS', 'PICK THE ONES YOU TAKE'], def: ['medicaid', 'medicare']", 'no trae seguros marcados'],
  [ON, 'step: 5, desde: 20, def: 0 }', 'step: 5, desde: 20, def: 85 }', 'no trae seguros marcados'],
  [CO, 'E2(" · pregunta tu copago", " · ask about your copay")', 'E2(" · no pagas la consulta", " · you pay nothing")', 'no promete lo que cubre un seguro'],
  [CO, 'if (it.gratis) return { l: E2("Gratis", "Free"), s: "" };', 'if (it.gratis || !it.cents) return { l: E2("Gratis", "Free"), s: "" };', '«Gratis» sale solo'],
  ['apps/web/lib/servicios.ts', 'const trae = traeValido(x.trae);', 'const trae = (x.trae as string[]) ?? [];', 'solo guarda lo de la lista cerrada'],
  ['apps/web/lib/citas-flujo.ts', 'async function olvidarNoLlego() {', 'export const enAviso = (traeTxt: (v: unknown, es: boolean) => string[]) => traeTxt([], true);\nasync function olvidarNoLlego() {', 'nunca sale en un aviso'],
  [CI, 'if (!acc && !H.sin) {', 'if (!acc && !H.sin && seg.kind === "none") {', 'rechaza un seguro que no aceptan'],
  [CI, 'if (pagoSin && f.pagoSin !== true) {', 'if (false && f.pagoSin !== true) {', 'pide elegir el precio sin seguro'],
  ['apps/web/lib/citas-flujo.ts', 'where business_id = $1 and uninsured`, [o.biz])', 'where business_id = $1`, [o.biz])', 'solo se puede donde atienden sin seguro'],
  [CI, 'const auto = x.pol.auto && !acc,', 'const auto = x.pol.auto,', 'no se confirma sola'],
  [CI, 'const dur = Math.max(15, s.dur);\n    const lic', 'const cap = "free_ops_cap"; const dur = Math.max(15, s.dur);\n    const lic', 'no tienen tope al mes'],
  ['apps/web/app/(app)/publica/acciones.ts', 'if (d.cat === "NEG-SALUD") await nacerSalud(', 'if (d.cat === "NEG-X") await nacerSalud(', 'publicar un consultorio guarda'],
  [M, `update notif_templates set body = '{"es":"Tu cita es {cuando} a las {hora}. Detalles en la app."`, `update notif_templates set body = '{"es":"Tu cita es {cuando} a las {hora}. Lleva tu tarjeta del seguro."`, 'el recordatorio de Doctores'],
  ['apps/web/app/(app)/n/[id]/consulta/Consulta.tsx', '{precioSePregunta(s, P) && <div', '{false && <div', 'dice antes de confirmar'],
  [CO, '!P.declarado && sinSeguroDe(it) == null;', '!P.declarado && it.k === "cotiza";', 'dice antes de confirmar'],
  [CI, "$12, $12, 0, 'local'", "$12, $12, 0, 'app'", 'no lleva depósito ni cobro'],
  ['apps/web/lib/servicios.ts', 'if (!fasesCuadran(F, cents, k, a.esc === true))', 'if (false)', 'o no se guarda'],
  [CO, 'return !sinPrecio && fasesCuadran(L, cents, k, esc) ? L', 'return !sinPrecio ? L', 'salen sin precio'],
  ['apps/web/app/panel/acciones-salud-pro.ts', 'if (p?.ins !== undefined) await c.query(`update items i', 'if (false) await c.query(`update items i', 'al dejar de aceptar un seguro'],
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
