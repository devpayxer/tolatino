// Prueba al revés del encargo 9w-con (parte 3, 9 dic): el chat del cliente con su repartidor es solo del cliente de ese pedido, con la entrega activa y el interruptor
// (chatClienteSoloSuyoYVivo). Solo textos (sin base): cada caso siembra el defecto y el guardián lo caza ([guardián] en la salida); los controles no caen; cada
// archivo se restaura siempre y los guardianes quedan limpios. Lo que pasa de punta a punta, en pruebas/e2e/con9w3.cjs.
// Uso: node pruebas/alreves/alrevesConChat3.cjs
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
let bien = 0, total = 0;
const ok = (c, m) => { total++; if (c) { bien++; console.log(`  ✓ ${m}`); } else console.log(`  ✗ ${m}`); };
const MG = 'packages/db/migrations/0315_chat_cliente_repartidor_9wcon.sql', LB = 'apps/web/lib/chat-cliente.ts', FR = 'apps/web/lib/chat-cliente-frases.ts', AC = 'apps/web/app/_llamada/acciones.ts', PP = 'apps/web/app/(app)/pedido/[num]/page.tsx', RO = 'apps/web/lib/repartidor-ofertas.ts';
const G0 = 'chatClienteSoloSuyoYVivo';
const casos = [
  [G0, 'el disparador no mira que la entrega esté activa', MG, "if o.status is distinct from 'confirmed' or o.driver_id is distinct from new.driver_id then", "if o.driver_id is distinct from new.driver_id then", true],
  [G0, 'el disparador no mira el interruptor', MG, "if not flag_en_ciudad('reparto.chat_cliente', new.city_id) then", "if false then", true],
  [G0, 'el chat nace encendido', MG, "('reparto.chat_cliente', false,", "('reparto.chat_cliente', true,", true],
  [G0, 'el texto libre sube a 500', MG, 'check (char_length(body) <= 160) not valid;', 'check (char_length(body) <= 500) not valid;', true],
  [G0, 'el texto no se limpia', LB, 'textoClienteLimpio(texto)', 'String(texto)', true],
  [G0, 'el envío no pide que el pedido sea del cliente', LB, "where o.number = $2 and o.user_id = $1::uuid and ${repartoSql(\"o\")} and o.status = 'confirmed'", "where o.number = $2 and $1::uuid is not null and ${repartoSql(\"o\")} and o.status = 'confirmed'", true],
  [G0, 'el tope cuenta también los del repartidor', LB, "where operation_id = $1::bigint and sender = 'client'`, [o.id]", "where operation_id = $1::bigint`, [o.id]", true],
  [G0, 'la acción toma la persona del teléfono', AC, 'return (await import("@/lib/chat-cliente")).escribirAlRepartidor(u.id,', 'return (await import("@/lib/chat-cliente")).escribirAlRepartidor(String((arguments as any)[3] ?? u.id),', true],
  [G0, 'la página monta el chat sin mirar el interruptor', PP, '(await hiloDelCliente(u.id, num)) ? (p.repartidor.nombre ?? "") : null', 'true ? (p.repartidor.nombre ?? "") : null', true],
  [G0, 'el tope del repartidor cuenta los del cliente', RO, "from delivery_messages where operation_id = $1::bigint and sender = 'driver'`, [o.id]", "from delivery_messages where operation_id = $1::bigint`, [o.id]", true],
  [G0, 'vuelve mensajesDelCliente sin dueño', LB, 'export async function chatClienteEncendido(', 'export async function mensajesDelCliente(opId: string) { return [opId]; }\nexport async function chatClienteEncendido(', true],
  // Controles: no deben caer.
  [G0, 'control: un comentario más en la acción', AC, 'export async function chatHilo(', '// nota\nexport async function chatHilo(', false],
];
const correr = (G) => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${G}]`)) ?? ''; return [!!l, l]; }
};
console.log('\nCada guardián caza su defecto');
for (const [G, forma, f, a, b, debeCaer] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ ${forma}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(G); } finally { fs.writeFileSync(ruta, orig); }
  ok(r[0] === debeCaer, `${G} ${debeCaer ? 'al revés' : 'no cae'} (${forma}, ${f.split('/').pop()})${r[1] ? ' → ' + r[1].trim().slice(0, 150) : ''}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} casos como se esperaba · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== total || !limpio) process.exit(1);
