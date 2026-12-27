// Prueba al revés de cuentaSuspendidaSoloLoSuyo (24 dic, S-92; guardianes/fragmentos/cuenta-suspendida.mjs): un defecto por regla; el guardián tiene que fallar con SU mensaje; se
// restaura y al final todo queda limpio. Solo textos (sin base). De punta a punta: pruebas/e2e/cuenta-suspendida.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'cuentaSuspendidaSoloLoSuyo', L = 'apps/web/lib/cuenta-suspendida.ts', C = 'apps/web/lib/cuenta.ts', D = 'apps/web/app/entrar/suspendida/', A = D + 'acciones.ts';
// [archivo, texto (una vez), defecto, mensaje que tiene que salir]
const casos = [
  [C, "and s.expires_at > now() and cuenta_estado(u.status, u.status_until) in ('active', 'muted')\n      returning", "and s.expires_at > now() and cuenta_estado(u.status, u.status_until) in ('active', 'muted', 'suspended')\n      returning", 'yo() es solo para'],
  [L, '`cuenta-suspendida:${cuerpo}:${dev}`', '`cuenta-suspendida:${cuerpo}`', 'firmada con su marca y su dispositivo'],
  [L, ' || Number(m[2]) * 1000 < Date.now()) return null;', ') return null;', 'y vence'],
  [L, 'path: RUTA_SUSPENDIDA, maxAge', 'path: "/", maxAge', 'solo viaja bajo'],
  [L, "in ('suspended', 'banned') and (u.delete_at", "is not null and (u.delete_at", 'cada uso mira la base'],
  [L, '\n        and not exists (select 1 from blocked_devices d where d.device = $2::uuid and d.lifted_at is null)', '', 'cada uso mira la base'],
  [L, 'where o.user_id = $1::uuid) x', 'where $1::uuid is not null) x', 'solo lo de esa persona'],
  [C, 'if ("sancion" in res && res.sancion) await (await import("./cuenta-suspendida"))', 'if ("sancion" in res && res.sancion?.uid) await (await import("./cuenta-suspendida"))', 'la da solo verificarCodigo'],
  ['apps/web/lib/menu.ts', 'import "server-only";', 'import "server-only";\nexport { yoSuspendido } from "./cuenta-suspendida";', 'nada más abre con la cuenta suspendida'],
  ['apps/web/lib/menu.ts', 'import "server-only";', 'import "server-only";\nexport const zz = "tl_sp";', 'se lee solo en'],
  [A, 'export async function suspSalir()', 'export async function suspPublicar(): Promise<R> { return FUERA; }\nexport async function suspSalir()', 'es cerrada'],
  [A, '(u.baneada ? SOPORTE : borrarCuenta(u, String(codigo ?? ""), "otra"))', 'borrarCuenta(u, String(codigo ?? ""), "otra")', 'suspBorrar: primero quién es'],
  [C, 'await (await import("./cuenta-suspendida")).cerrarSuspendida();', '', 'cierra la cuenta suspendida'],
  [L, "f.status = 'pending' and f.manual_at is null", "f.status = 'pending'", 'resuelto a mano'],
  [L, 'qAcceso<EnCurso>({ usuario: uid },', 'qAcceso<EnCurso>({ sistema: "x" },', 'solo lo de esa persona'],
  [A, 'return u ? cancelarBorrado(u.id) : FUERA;', 'return cancelarBorrado(u?.id ?? "");', 'suspNoBorrar: primero quién es'],
  [A, '(await mismoOrigen()) ? yoSuspendido() : null', 'yoSuspendido()', 'quién es lo dice yoSuspendido'],
  [A, 'import { apelar } from "@/lib/apelaciones";', 'import { apelar } from "@/lib/apelaciones";\nimport "@/lib/pedir";', 'es una lista cerrada'],
  [D + 'page.tsx', 'if (!u) redirect("/entrar");', 'if (!u) return null;', 'sin la ficha, a entrar'],
  [D + 'archivo/[id]/route.ts', 'await ipCliente(), true)', 'await ipCliente())', 'nunca el de un negocio'],
  ['apps/web/lib/datos/exportar.ts', '  if (soloPersona && e.business_id) return { ok: false, status: 404 };\n', '', 'no se baja el archivo de un negocio'],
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
