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
  [C, 'sent_at is null and (cobro_en_disputa(refunds.payment_id) or', 'sent_at is null and (false or', 'la que nunca se mandó no sale'],
  [L + 'encargos.ts', '        and cobro_queda(p.id) > 0\n', '        and not cobro_en_disputa(p.id) and cobro_queda(p.id) > 0\n', 'barrerEncargosSinDevolver: con una disputa la deuda se escribe igual'],
  [L + 'encargo-no-entregado.ts', '               and cobro_queda(p.id) > 0)', '               and not cobro_en_disputa(p.id) and cobro_queda(p.id) > 0)', 'barrerNoEntregados: con una disputa la deuda se escribe igual'],
  [L + 'encargo-no-entregado.ts', 'else if (q.disputa) L.push({ e: "disputada"', 'else if (q.disputa) L.push({ e: "en_camino"', 'comoVa: con una disputa no dice que va en camino'],
  [C, '  if (q.disputa) {\n', '  if (false) {\n', 'cancelar con una disputa deja la deuda'],
  [C, 'if (!f && r.disputa) { await deber();', 'if (!f && r.disputa) {', 'cancelar con una disputa deja la deuda'],
  [B, '  if (q.disputa) throw no(EN_DISPUTA.es, EN_DISPUTA.en);\n', '', 'boletos: con el cobro tomado'],
  [B, 'r.sent_at is null and (cobro_en_disputa(r.payment_id) or', 'r.sent_at is null and (false or', 'boletos: la que nunca se mandó'],
  [C, '- cobro_devuelto_al_mandar(refunds.id) <', '- cobro_devuelto(refunds.payment_id) <', 'no se cuenta dos veces'],
  [B, '- cobro_devuelto_al_mandar(r.id) <', '- cobro_devuelto(r.payment_id) <', 'no se cuenta dos veces'],
  [L + 'alcohol-entrega.ts', '"disputa" in d && d.disputa', 'false', 'alcohol: con una disputa'],
  [L + 'drive-dinero.ts', '"disputa" in d1 && d1.disputa', 'false', 'DoorDash avisa al equipo'],
  [L + 'drive-dinero.ts', 'const toca = b.banco > 0 ? Math.min(r.refund, b.cabe) : r.refund;', 'const toca = r.refund;', 'solo lo que no devolvió el banco'],
  [L + 'mercado.ts', 'cobro_queda(p.id) > 0 and not cobro_en_disputa(p.id)', 'true', 'devuelve el resto'],
  [L + 'planes.ts', 'revisar: r.que !== "sin_dar" || r.equipo, disputa', 'revisar: r.que === "duda" || r.equipo, disputa', 'le llega al equipo'],
  [L + 'alcohol-entrega.ts', 'if (b.disputa || b.banco > 0) {', 'if (false) {', 'el aviso del alcohol'],
  [M, 'if tramo_en_disputa(new.charge_id) then raise', 'if false then raise', 'la de un envío en disputa'],
  [M, " - tramo_al_banco(c.id))::integer", ")::integer", 'de un envío no cuenta'],
  [L + 'repartidor-dinero.ts', '  if (t?.disputa) return { ok: false, msg: EN_DISPUTA };\n', '', 'envíos: la disputa se mira'],
  [L + 'repartidor-dinero.ts', 't.resto = Math.max(0, t.resto - t.banco)', 't.resto = Math.max(0, t.resto)', 'envíos: la disputa se mira'],
  [C, "and (not $3::boolean or r.sent_at is null) and p.id", "and p.id", 'fallarDevolucionPago: daría por fallida'],
  [B, "and (not $3::boolean or r.sent_at is null) and p.id", "and p.id", 'fallarDevolucionBoletos: daría por fallida'],
  [L + 'repartidor-dinero.ts', " and (not $3::boolean or sent_at is null)", "", 'fallarDevolucionTramo: daría por fallida'],
  [L + 'repartidor-dinero.ts', 'r.sent_at is null and (tramo_en_disputa(c.id)', 'r.sent_at is null and (false', 'envíos: la que nunca se mandó'],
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
