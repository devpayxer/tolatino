// Prueba al revés de devolverConDisputa (24 dic, Seguridad · S-98; guardianes/fragmentos/devolver-con-disputa.mjs): un defecto por regla; el guardián tiene que fallar con SU mensaje; se
// restaura y al final todo queda limpio. Solo textos (sin base). Lo que pasa de verdad: pruebas/e2e/devolver-con-disputa.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'devolverConDisputa', L = 'apps/web/lib/', A = 'apps/web/app/', M = 'packages/db/migrations/0617_devolver_con_disputa.sql', C = L + 'cobros.ts', B = L + 'boletos-despues.ts';
// [archivo, texto (una vez), defecto, mensaje que tiene que salir]
const casos = [
  [M, "d.payment_id = p.id and d.status in ('needs_response', 'under_review')", "d.payment_id = p.id and d.status in ('needs_response')", 'abierta es needs_response o under_review'],
  [M, "d.payment_id = p.id and d.status in ('lost', 'accepted')", "d.payment_id = p.id and d.status in ('lost')", 'lo perdido y lo aceptado'],
  [M, '- cobro_devuelto(p.id) - cobro_al_banco(p.id))', '- cobro_devuelto(p.id))', 'no cuenta lo que ya devolvió el banco'],
  [M, 'if cobro_en_disputa(p.id) then raise', 'if false then raise', 'con el cobro tomado'],
  [M, '> p.amount_cents - banco then', '> p.amount_cents then', 'con el cobro tomado'],
  [C, '  if (q0.disputa) return { ok: false, msg: EN_DISPUTA, disputa: true };\n', '', 'la puerta común mira la disputa'],
  [C, 'refunded: q0.devuelto + q0.banco }', 'refunded: q0.devuelto }', 'descuenta lo que ya devolvió el banco'],
  [C, 'and (sent_at is not null or not (${DEL_BANCO_AHORA}))', '', 'la que nunca se mandó no sale'],
  [C, '  if (q.disputa) {\n', '  if (false) {\n', 'cancelar con una disputa deja la deuda'],
  [C, 'if (!f && r.disputa) { await deber();', 'if (!f && r.disputa) {', 'cancelar con una disputa deja la deuda'],
  [B, '  if (q.disputa) throw no(EN_DISPUTA.es, EN_DISPUTA.en);\n', '', 'boletos: con el cobro tomado'],
  [B, 'r.sent_at is null and (cobro_en_disputa(r.payment_id) or', 'r.sent_at is null and (false or', 'boletos: la que nunca se mandó'],
  [L + 'alcohol-entrega.ts', '"disputa" in d && d.disputa', 'false', 'alcohol: con una disputa'],
  [L + 'drive-dinero.ts', '"disputa" in d1 && d1.disputa', 'false', 'DoorDash avisa al equipo'],
  [L + 'mercado.ts', 'else if (p.disputa) suma("disputada"', 'else if (p.disputa) suma("cobrada"', 'Mercados dice que espera'],
  [L + 'ayuda-cita.ts', 'if (h.offer && bancoDice(p) === "disputa")', 'if (false)', 'la Ayuda no ofrece ni acepta'],
  [A + 'admin/SoporteAdmin.tsx', 'pago && !pago.disputa ? pago.queda : 0', 'pago ? pago.queda : 0', 'Soporte enseña la disputa'],
  [L + 'admin-colas.ts', 'case when cobro_en_disputa(p.id) then 0 else', 'case when false then 0 else', 'Colas › Ayuda enseña'],
  [A + 'admin/acciones-colas.ts', 'if (disputa) return E2(EN_DISPUTA', 'if (false) return E2(EN_DISPUTA', 'no promete devolver'],
  [A + 'admin/acciones-tx.ts', 'and cobro_en_disputa(p.id)`', 'and false`', 'Transacciones no devuelve'],
  [A + 'panel/Pedidos.tsx', 'enCobro && !pg!.disputa && pgMax > 0', 'enCobro', 'el panel del negocio no ofrece'],
  [A + '(app)/cita/[num]/Estado.tsx', 'pendT, bancoT]', 'pendT]', 'la persona lee'],
  [L + 'citas-no-atendida.ts', 'import "server-only";', 'import "server-only";\nexport const suelta = `insert into refunds (payment_id) values ($1)`;', 'por su cuenta'],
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
