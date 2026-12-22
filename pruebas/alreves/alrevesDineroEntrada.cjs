// Prueba al revés de dineroEntradaEstricta (11 dic, QA6): lo que escribe una persona al MOVER dinero (el monto y el motivo) se lee con la regla única de
// lib/dinero-comun.ts. Se siembra cada defecto que el hallazgo encontró (y sus primos de la misma clase) y el guardián lo caza ([dineroEntradaEstricta]
// en la salida); los controles no deben caer. Se restaura siempre y los guardianes quedan limpios.
// Uso: node pruebas/alreves/alrevesDineroEntrada.cjs
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
let bien = 0, total = 0;
const ok = (c, m) => { total++; if (c) { bien++; console.log(`  ✓ ${m}`); } else console.log(`  ✗ ${m}`); };

const G = 'dineroEntradaEstricta';
const H = 'apps/web/lib/dinero-comun.ts', TX = 'apps/web/app/admin/acciones-tx.ts', PAN = 'apps/web/app/panel/acciones-pedidos.ts';
const SOP = 'apps/web/lib/soporte-equipo.ts', ALE = 'apps/web/lib/dinero-alertas.ts', COL = 'apps/web/app/admin/acciones-colas.ts', CIT = 'apps/web/lib/ayuda-cita.ts';
const SUELTO = 'Math.round((parseFloat(String(monto ?? "").replace(/[^0-9.]/g, "")) || 0) * 100)';
const casos = [
  // ── El hallazgo: devolverTx sin la regla ──
  ['devolverTx lee el monto quitando el signo (la de antes: «-5» devuelve $5)', TX, 'const cents = centavosDeTexto(monto);', `const cents = ${SUELTO};`, true],
  ['devolverTx sin motivo obligatorio (la de antes: el vacío pasa)', TX, 'const mo = motivoDinero(motivo, { max: MOTIVO_DEVOLUCION_MAX });', 'const mo = { ok: true as const, m: String(motivo ?? "").trim(), msg: MONTO_MAL };', true],
  ['devolverTx mira la base antes de leer el monto', TX, '  const cents = centavosDeTexto(monto);\n  if (cents === null) return { ok: false, mensaje: E2(MONTO_MAL.es, MONTO_MAL.en) };\n', '  const _x = await db().query("select 1");\n  const cents = centavosDeTexto(monto);\n  if (cents === null) return { ok: false, mensaje: E2(MONTO_MAL.es, MONTO_MAL.en) };\n', true],
  // ── La regla misma ──
  ['centavosDeTexto acepta un signo menos', H, '/^(\\d{1,3}(?:,', '/^-?(\\d{1,3}(?:,', true],
  ['centavosDeTexto quita lo que no es número', H, 'const x = String(t).trim().replace(/^\\$\\s*/, "");', 'const x = String(t).trim().replace(/[^0-9.]/g, "");', true],
  ['centavosDeTexto deja pasar el cero', H, 'return Number.isSafeInteger(c) && c > 0 && c <= MONTO_MAX_CENTAVOS ? c : null;', 'return Number.isSafeInteger(c) && c >= 0 && c <= MONTO_MAX_CENTAVOS ? c : null;', true],
  ['motivoDinero recorta en silencio en vez de rechazar', H, 'm = typeof t === "string" ? sinControl(t) : "", nota', 'm = typeof t === "string" ? sinControl(t).slice(0, 500) : "", nota', true],
  ['motivoDinero deja de quitar los caracteres de control', H, 'm = typeof t === "string" ? sinControl(t) : "", nota', 'm = typeof t === "string" ? t.trim() : "", nota', true],
  // ── Los primos de la clase ──
  ['Colas › Ayuda (decidirSop) vuelve a quitar el signo', COL, 'const cents = !String(monto ?? "").trim() || esCeroTexto(monto) ? 0 : centavosDeTexto(monto);', 'const cents = monto ? Math.round((parseFloat(String(monto).replace(/[^0-9.]/g, "")) || 0) * 100) : 0;', true],
  ['Soporte (resolverYDevolver) vuelve a quitar el signo', SOP, 'const cents = String(monto ?? "").trim() ? centavosDeTexto(monto) : 0;', `const cents = ${SUELTO};`, true],
  ['el panel (pedidoDevolver) redondea los centavos que llegan', PAN, 'cents = centavosEnteros(centavos);', 'cents = Math.round(Number(centavos));', true],
  ['el panel (pedidoDevolver) lee el motivo a su modo', PAN, 'const mo = motivoDinero(motivo, { min: 3, max: MOTIVO_DEVOLUCION_MAX });', 'const mo = { ok: true as const, m: String(motivo ?? "").trim(), msg: MONTO_MAL };', true],
  ['«Devolver otra vez» recorta la nota en silencio', ALE, 'const nm = motivoDinero(nota, { min: 4, max: MOTIVO_DEVOLUCION_MAX, etiqueta: "nota" });', 'const nm = { ok: true as const, m: nota.trim().slice(0, 300), msg: { es: "", en: "" } };', true],
  ['el negocio responde la ayuda de una cita con el monto suelto', CIT, 'const pedido = x?.monto == null || String(x.monto).trim() === "" ? null : centavosDeTexto(x.monto);', 'const pedido = x.monto == null || x.monto === "" ? null : Math.round((parseFloat(String(x.monto).replace(/[^0-9.]/g, "")) || 0) * 100);', true],
  ['una acción nueva del panel devuelve dinero sin la regla', PAN, '/* Devolver dinero de un pedido pagado con tarjeta', 'export async function pedidoDevolverOtra(id: string, numero: string, monto: string, motivo: string): Promise<Res> {\n  const { devolverPago } = await import("@/lib/cobros");\n  await devolverPago({ paymentId: String(id), centavos: Number(monto), por: "business", actorId: null, motivo, idem: String(numero) });\n  return { ok: true };\n}\n\n/* Devolver dinero de un pedido pagado con tarjeta', true],
  // ── Controles: no deben caer ──
  ['control: un comentario nombra el replace suelto en devolverTx', TX, 'const cents = centavosDeTexto(monto);', 'const cents = centavosDeTexto(monto); // antes: .replace(/[^0-9.]/g, "") quitaba el signo', false],
  ['control: un archivo que no mueve dinero lee un precio a su modo', 'apps/web/app/panel/acciones-menu.ts', '"use server";', '"use server";\nexport const _precio = (t: string) => Number(String(t).replace(/[^0-9.]/g, ""));', false],
];
const correr = () => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${G}]`)) ?? ''; return [!!l, l]; }
};
console.log(`\n${G} caza cada defecto sembrado`);
const [sucio] = correr();
ok(!sucio, 'el árbol de partida está limpio para el guardián');
for (const [forma, f, a, b, debeCaer] of casos) {
  const ruta = path.join(R, f);
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ ${forma}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(); } finally { fs.writeFileSync(ruta, orig); }
  ok(r[0] === debeCaer, `${debeCaer ? 'al revés' : 'no cae'}: ${forma} (${f.split('/').pop()})${r[1] ? ' → ' + r[1].trim().slice(0, 160) : ''}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} casos como se esperaba · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== total || !limpio) process.exit(1);
