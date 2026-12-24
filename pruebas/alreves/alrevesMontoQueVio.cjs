// Prueba al revés del guardián montoQueVio (Seguridad · S-48, 23 dic) y los casos de la cuenta común (lib/monto-visto.ts).
//  (1) La cuenta: lo que falta para, lo mayor para (cada monto por su lado), lo menor vale y se dice.
//  (2) Al revés: se inyecta el defecto, el guardián debe fallar con SU mensaje; se restaura.
const ENT = require('../lib/entorno.cjs'); // rutas del repo, salida y secretos de la corrida (nunca en el repo)
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'montoQueVio', L = 'apps/web/lib/', M = L + 'monto-visto.ts', F = 'guardianes/fragmentos/monto-que-vio.mjs';
let bien = 0, total = 0;
const ok = (c, que, x) => { total++; if (c) bien++; console.log(`  ${c ? '✓' : '✗'} ${que}${c || x === undefined ? '' : ' → ' + JSON.stringify(x).slice(0, 300)}`); };

// (1) La cuenta, la de verdad.
const { montoVisto } = require('../lib/ts-servidor.cjs').cargar(M);
const v = (a, b) => montoVisto(a, b), T = { total: 8000, deposito: 2000, cuota: 1500 };
ok(v(T, T).vale && !v(T, T).bajo, 'lo mismo que vio: vale, y no bajó');
ok(!v({ ...T, total: 7999 }, T).vale && !v({ ...T, deposito: 1999 }, T).vale && !v({ ...T, cuota: 1499 }, T).vale, 'un centavo más que lo visto, en cualquiera de los tres: para');
ok(!v({ total: 9000, deposito: 1000 }, { total: 8000, deposito: 2000 }).vale, 'el total bajó pero lo que se paga ahora subió: para');
{ const x = v({ total: 9000, deposito: 2000 }, { total: 8000, deposito: 2000 }); ok(x.vale && x.bajo, 'bajó: vale y lo dice', x); }
ok([undefined, null, 'x', 80, [], {}, { total: '8000' }, { total: 8000.5 }, { total: NaN }, { total: Infinity }, { total: null }].every((x) => !v(x, { total: 8000 }).vale), 'sin el monto, o con algo que no es un monto: para');
ok(!v({ total: 8000 }, { total: 8000, deposito: 2000 }).vale, 'la pantalla no dijo lo que se paga ahora: para');
ok(v({ total: 8000, deposito: 5 }, { total: 8000 }).vale, 'lo que el motor no cobra no se compara');
ok(!v({}, { total: 0 }).vale && v({ total: 0 }, { total: 0 }).vale, 'gratis también se dice');
{ const m = v({ total: 5000, deposito: 8000 }, { total: 123456, deposito: 8000 }).msg; ok(m.es.includes('$1,234.56') && m.es.includes('$80.00') && m.en.includes('$1,234.56') && /El precio cambió.*No se cobró nada ahora/.test(m.es) && /The price changed.*Nothing was charged/.test(m.en), 'dice lo nuevo en los dos idiomas', m); }
{ const m = v(undefined, { total: 5000 }).msg; ok(!/cambió/.test(m.es) && !/changed/.test(m.en) && m.es.includes('$50.00'), 'sin lo visto no dice que cambió', m); }
{ let n = 0; for (const x of [{ total: undefined }, { total: -1 }, { total: 1.5 }, { total: 100, deposito: NaN }]) { try { v({ total: 999, deposito: 999 }, x); } catch { n++; } } ok(n === 4, 'un vigente que no es un monto falla: nunca se cobra a ciegas', n); }

// (2) Al revés. [archivo, texto, defecto, lo que dice el guardián]
const casos = [
  [M, '|| (antes as number) < hoy) para = true;', ') para = true;', 'uno menor que el vigente'],
  [M, 'export type Montos', 'import x from "./x";\nexport type Montos', 'no importa nada'],
  [L + 'pedir.ts', 'if (!precioVistoVale(p.visto, precio)) {', 'if (false) {', 'crearPedido: dejó de comparar'],
  [L + 'envios.ts', 'if (t.v !== Math.round(Number(version))) {', 'if (false) {', 'aceptarPrecio: dejó de comparar'],
  [L + 'apartados-encargo.ts', 'if (!vio.vale) return { ok: false, msg: vio.msg, cambio: true };', '', 'encargar: dejó de comparar'],
  [L + 'mandao-cliente.ts', 'if (total !== p.totalVistoCents) return recotizar();', '', 'pedirMandao: dejó de comparar'],
  [L + 'mandao-cliente.ts', 'if (cargo !== cargoVistoCents) return cambio(cargo);', '', 'cancelarMandao: dejó de comparar'],
  [L + 'noche-reservas.ts', 'const k = cargoVisto(visto, cargo);', 'const k = cargoVisto(cargo, cargo);', 'nocheCliente: cancela sin comparar'],
  [L + 'noche-reservas.ts', 'if (!k.vale) { dice', 'if (false) { dice', 'nocheCliente: cancela sin comparar'],
  [L + 'noche-reservas.ts', 'const v = montoVisto(f.visto, { total: m.total', 'const v = otraCosa(f.visto, { total: m.total', 'sin pasar por montoVisto'],
  [L + 'apartados.ts', 'if (!vio.vale) return { ok: false, msg: vio.msg, cambio: true };', '', 'sin pasar por montoVisto y el tope es'],
  [L + 'apartados.ts', 'vp?.regla?.[k] !== regla[k]', 'false', 'apartar: dejó de comparar la regla'],
  [L + 'layaway.ts', 'if (cual && pagada) { await soltarVerificada(c, x, userId, cual); return', 'if (cual && pagada) { return', 'pagarCuota: dejó de mirar'],
  [L + 'layaway.ts', 'cual === s.seq ? visto!.monto : undefined', 'visto?.monto', 'pagarCuota: dejó de mirar'],
  [L + 'layaway.ts', 'const vio = cargoVisto(f.visto, cargo);', 'const vio = { vale: true };', 'cancelarPlan: cancela sin comparar'],
  [L + 'rentas.ts', 'if (!vio.vale) return { ok: false, msg: vio.msg, cambio: true };', '', 'sin pasar por montoVisto y el tope es'],
  [L + 'rentas.ts', 'if (!km.vale) return { ok: false, msg: km.msg, cambio: true };', '', 'las millas que la persona vio'],
  [L + 'evento-privado.ts', 'if (d.e === "cobrada") {\n      const otra', 'if (false) {\n      const otra', 'se pide en ese momento'],
  // S-117
  [L + 'viajes.ts', 'const v = cargoVisto(visto, cargo);', 'const v = cargoVisto(cargo, cargo);', 'viajeCliente: cancela sin comparar'],
  [L + 'viajes.ts', 'mitad: 0, d: (await saldar(llaveSalida(numero)))[0] ?? { e: "nada", monto: 0 }', 'mitad: 0, d: { e: "nada", monto: 0 }', 'viajeCliente: gratis y ya cobrado'],
  [L + 'noche-reservas.ts', 'if (!k.vale) { dice = { cargo: k.cargo }; return no(k.msg.es, k.msg.en); }', '', 'nocheCliente: cancela sin comparar'],
  [L + 'noche-reservas.ts', 'const d = vuelve ? (await saldar(llaveSalida(numero)))[0] ?? null : null;', 'const d = null as import("./devolucion-cancelar").DevCancelar | null;', 'nocheCliente: gratis y ya cobrado'],
  [L + 'reservas.ts', 'if (cargo !== null && visto !== cargo) return no(', 'if (false) return no(', 'rsvCliente: dejó de comparar'],
  [L + 'planes.ts', 'if (que !== "cancelar") await barrerPlanes({ numero });', 'await barrerPlanes({ numero });', 'cancelar no cobra antes el mes'],
  [L + 'layaway.ts', 'const cargo = v.st === "pending" ? v.cargoAlCobrar : v.siCancela.cargo;', 'const cargo = v.siCancela.cargo;', 'el cargo se compara con el que vio'],
  [L + 'apartados.ts', 'if (pl === "paid") return "paid";', '', 'un plan que ya empezó o se pagó'],
  ['apps/web/app/(app)/apartado/[num]/ApartadoEstado.tsx', 'cobrandose ? x.plan.cargoAlCobrar : 0', '0', 'no llega al motor'],
  [L + 'mercado.ts', 'function cancelarMercado(', 'function cancelarOtro(', 'no está clasificada'],
  ['apps/web/app/(app)/viaje/[num]/ViajeEstado.tsx', 'que, tarde ? mitad : 0)', 'que)', 'no llega al motor'],
  ['apps/web/app/(app)/noche/[num]/acciones.ts', 'String(numero ?? ""), que, visto)', 'String(numero ?? ""), que)', 'no llega al motor'],
  [L + 'renovar-retencion.ts', 'function renovarRetencion(', 'function otraRenovacion(', 'cambió de nombre o se fue'],
];
const correr = (dice) => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return [false, 'el guardián no dijo nada']; }
  catch (e) { const S = String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)), l = S.find((x) => x.includes(dice)); return [!!l, l ?? `esperaba «${dice}» y salió: ${S.join(' | ') || String(e.stderr).slice(0, 200)}`]; }
};
const informe = (que, [falla, out]) => { total++; console.log(`  ${falla ? '✓' : '✗'} ${G} al revés (${que}) → ${out.trim().slice(0, falla ? 170 : 400)}`); if (falla) bien++; };
for (const [f, a, b, dice] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ ${G}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(dice); } finally { fs.writeFileSync(ruta, orig); }
  informe(`${f.split('/').pop()}: ${a.trim().slice(0, 50)}`, r);
}
// S-62 · Lo que cuesta cancelar.
{ const { cargoVisto: k } = require('../lib/ts-servidor.cjs').cargar('apps/web/lib/monto-visto.ts');
  ok(k(0, 0).vale && k(2000, 2000).vale && k(2000, 1500).vale && k(2000, 1500).bajo, 'cancelar: lo mismo o menos que lo visto vale');
  ok(!k(0, 2000).vale && !k(1999, 2000).vale && k(0, 2000).cargo === 2000 && k(0, 2000).msg.es.includes('$20.00') && k(0, 2000).msg.en.includes('$20.00'), 'cancelar: era gratis y ya no: para y dice cuánto');
  ok([undefined, null, '0', NaN, -1, 0.5].every((x) => !k(x, 0).vale), 'cancelar: sin lo visto, para');
  let f = false; try { k(0, NaN); } catch { f = true; } ok(f, 'cancelar: un cargo que no es un monto falla');
  const orig = fs.readFileSync(path.join(R, F), 'utf8');
  const zz = L + 'zz-prueba-cancela.ts', ruta = path.join(R, zz), CMP = '  const k = cargoVisto(visto, 100);\n  if (!k.vale) return { ok: false, msg: k.msg };\n', UPD = '  await c.query(`update operations set status = $1`);\n';
  const fn = (b) => `import { cargoVisto } from "./monto-visto";\nexport async function cancelarNuevo(visto: unknown) {\n${b}}\n`;
  if (fs.existsSync(ruta)) throw new Error(`${zz} ya existe`);
  try {
    fs.writeFileSync(path.join(R, F), orig.replace('const CANCELA = new Set([', 'const CANCELA = new Set([ "zz-prueba-cancela.ts:cancelarNuevo",'));
    for (const [que, b] of [['cancela sin comparar', UPD], ['compara después de escribir', UPD + CMP], ['compara después de soltar', '  await soltarAsientos(c);\n' + CMP + UPD], ['compara y sigue', '  const k = cargoVisto(visto, 100);\n' + UPD],
      ['compara con un número fijo', CMP.replace('visto, 100', '0, 0') + UPD], ['se compara consigo mismo', CMP.replace('visto, 100', 'cargo, cargo') + UPD]]) { fs.writeFileSync(ruta, fn(b)); informe(que, correr('cancela sin comparar antes')); }
    fs.writeFileSync(ruta, fn(CMP + UPD)); let l = true; try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { l = String(e.stderr).slice(0, 300); } ok(l === true, 'una cancelación que compara y se para pasa', l);
    fs.writeFileSync(ruta, fn(UPD).replace('cancelarNuevo', 'otra')); informe('CANCELA: se fue', correr('cambió de nombre o se fue'));
  } finally { fs.writeFileSync(path.join(R, F), orig); fs.rmSync(ruta, { force: true }); }
}
// El número es exacto: uno de más (nadie esconde uno nuevo) y uno de menos.
{ const n = Number(/const SIN_PASAR = (\d+);/.exec(fs.readFileSync(path.join(R, F), 'utf8'))[1]), orig = fs.readFileSync(path.join(R, F), 'utf8');
  for (const [x, dice] of [[n + 1, `pon SIN_PASAR en ${n}`], ...(n ? [[n - 1, `el tope es ${n - 1}`]] : [])]) {
    try { fs.writeFileSync(path.join(R, F), orig.replace(`const SIN_PASAR = ${n};`, `const SIN_PASAR = ${x};`)); informe(`SIN_PASAR en ${x}`, correr(dice)); } finally { fs.writeFileSync(path.join(R, F), orig); }
  } }
// Un motor nuevo: sin comparar, comparando y siguiendo, comparando después, o como flecha detrás de uno que sí compara. Y el que compara y se para, pasa.
{
  const f = L + 'zz-prueba-monto.ts', ruta = path.join(R, f);
  if (fs.existsSync(ruta)) throw new Error(`${f} ya existe`);
  const V = '  const v = montoVisto(x.visto, { total: 100 });\n', PARA = '  if (!v.vale) return { ok: false, msg: v.msg };\n', RET = '  return pasarela.retener({ centavos: 100 });\n';
  const fn = (c) => `export async function motorNuevo(x: { visto?: unknown }) {\n${c}}\n`, imp = 'import { montoVisto } from "./monto-visto";\n';
  try {
    for (const [que, c] of [
      ['un motor nuevo no compara', fn(RET)], ['un motor nuevo compara y sigue', fn(V + '  if (!v.vale) console.log(v.msg);\n' + RET)], ['un motor nuevo compara después de retener', fn('  await pasarela.retener({ centavos: 100 });\n' + V + PARA)],
      ['una flecha detrás de uno que compara', fn(V + PARA + RET) + `export const otroMotor = async (x: { y: number }) => {\n${RET}};\n`], ['un cobro fuera de sesión', fn('  return CF.anotarCobro({ monto: 100 });\n')],
    ]) { fs.writeFileSync(ruta, imp + c); informe(que, correr('sin pasar por montoVisto y el tope es')); }
    fs.writeFileSync(ruta, imp + fn(V + PARA + RET));
    let limpia = true; try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { limpia = String(e.stderr).slice(0, 300); }
    ok(limpia === true, 'un motor nuevo que compara y se para pasa', limpia);
  } finally { fs.unlinkSync(ruta); }
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== total || !limpio) process.exit(1);
