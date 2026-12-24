// Prueba al revés de mercadoSinSorpresas (24 dic, MER-0b; guardianes/fragmentos/mercado-sin-sorpresas.mjs): un defecto por regla; el guardián tiene que fallar con SU mensaje; se
// restaura y al final todo queda limpio. Solo textos (sin base). Lo que pasa de verdad en el servidor: pruebas/e2e/mer0-envio-servidor.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'mercadoSinSorpresas', M = 'apps/web/lib/mercado.ts', PM = 'apps/web/app/(app)/n/[id]/mercado/PedidoMercado.tsx';
// [archivo, texto (una vez), defecto, mensaje que tiene que salir]
const casos = [
  [M, "'ok_mas_no', now(), 'ok_mas_vencio', now()", "'approved_at', now()", 'vale como «no» y no cobra nada'],
  [M, "and not (o.details ? 'ok_mas_no') and not (o.details ? 'approved_at') and not (o.details ? 'settled_at')`", "and not (o.details ? 'settled_at')`", 'solo vence un «OK por más» que nadie contestó'],
  [M, 'if (o.det.sub === "no") return no(', 'if (o.det.sub === "nunca") return no(', 'no se le propone un sustituto'],
  [M, 'const nd = await sustitutoSinDrive(c, o.id, negocio, linea, {', 'const nd = await Promise.resolve(null as Bi | null); void ({', 'un sustituto que DoorDash no lleva'],
  [M, 'if (!reglaDriveVistaVale(p.reglaEntrega, RD ? claveDrive(RD) : null)) {', 'if (false) {', 'la regla que la persona vio'],
  [M, 'if (RD && p.avisosDrive !== true) {', 'if (RD && false) {', 'sin los avisos de DoorDash'],
  [M, 'libras: L.reduce(', 'libros: L.reduce(', 'el peso del carrito'],
  [PM, 'reglaEntrega: OD?.clave ?? null, avisosDrive: !!OD && avisosDD,', 'reglaEntrega: OD?.clave ?? null, avisosDrive: true,', 'la pantalla manda la regla y los avisos'],
  [PM, 'OD && !avisosDD ?', 'OD && false ?', 'no deja enviar sin aceptar'],
  [M, '${llegoSql("o", "d.user_id")} as llego', "exists (select 1 from operation_events e where e.operation_id = o.id and e.kind = 'driver_arrived') as llego", 'son de quien lo lleva ahora'],
  ['apps/web/app/(app)/mercado/[num]/MercadoEstado.tsx', '{m.de ? `${m.de}: ` : ""}', '{rep ? `${rep}: ` : ""}', 'lo firma quien lo escribió'],
  ['packages/db/migrations/0711_drive_peso_mercado.sql', "when coalesce(p_lb, 0) > cfg_int('drive_peso_max_lb') then jsonb_build_object('motivo', 'peso', 'clase', null, 'es', null, 'en', null, 'max', cfg_int('drive_peso_max_lb')) end", "when coalesce(p_lb, 0) > 500 then jsonb_build_object('motivo', 'peso') end", 'sale de Configuración'],
  ['apps/web/app/panel/acciones-pedidos.ts', 'select 1 from stripe_accounts where business_id = $1 and charges_enabled`, [a.negocio.id])).rowCount) return', 'select 1 from stripe_accounts where business_id = $1`, [a.negocio.id])).rowCount) return', 'pide la cuenta de cobro activa'],
  ['packages/db/migrations/0712_ebt_solo_comida.sql', "not in ('comida_casa', 'bebida_azucarada') then new.ebt := false; end if;", "not in ('comida_casa', 'bebida_azucarada', 'general') then new.ebt := false; end if;", 'la marca EBT se quita sola'],
  [M, 'tarjeta: conTarjeta && !!T?.on, punto: b.lat != null });', 'tarjeta: true, punto: b.lat != null });', 'al enviar se mira la misma regla del envío'],
  [M, 'if (falta) { await c.query("rollback"); return ', 'if (falta === "tarjeta") { await c.query("rollback"); return ', 'un mercado sin su punto en el mapa no acepta un envío'],
  [M, 'if (!conTarjeta && modo === "delivery") return no(', 'if (!conTarjeta && modo !== "delivery" && false) return no(', 'un envío sin tarjeta se rechaza'],
  [M, 'sinEnvioMerc({ delivery: b.delivery || b.sin_punto, tarjeta: T.on, punto: b.lat != null });', 'sinEnvioMerc({ delivery: b.delivery || b.sin_punto, tarjeta: true, punto: b.lat != null });', 'las opciones al pedir usan la misma regla'],
  ['apps/web/lib/merc-publico.ts', 'h.env = h.env && !sinEnvioMerc({ delivery: h.env, tarjeta: T.on, punto: b.punto });', 'h.env = h.env && b.punto;', 'la ficha usa la misma regla'],
  ['apps/web/lib/merc-publico.ts', 'return r ? sinEnvioMerc(r) : null;', 'return r && !r.punto ? "punto" : null;', 'el panel dice por qué'],
  ['apps/web/lib/pide-en-app.ts', 'env: env && !sinEnvioMerc({', 'env: env || !sinEnvioMerc({', 'las listas usan la misma regla'],
  [M, "(o.details->>'weighed_at')::timestamptz + ${PLAZO_OK} <= now()`;", "(o.details->>'weighed_at')::timestamptz + ${PLAZO_OK} >= now()`;", 'vence solo cuando ya pasó su plazo'],
  [M, `const PLAZO_OK = "interval '10 minutes'";`, `const PLAZO_OK = "interval '0'";`, 'vence solo cuando ya pasó su plazo'],
  [M, " and (o.details->>'weighed_at')::timestamptz + ${PLAZO_OK} > now()\n", '\n', 'el recordatorio no sale'],
  [M, 'if (!p) return cerro;', 'if (!p) void cerro;', 'se cobra solo si el pedido quedó cerrado'],
  [M, "cp.status = 'open' and cp.respond_by > now() and cp.line_id", "cp.status = 'accepted' and cp.respond_by > now() and cp.line_id", 'junto con los otros que esperan respuesta'],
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
