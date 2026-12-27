// Prueba al revés del guardián paseDeRepartidor (24 dic, repartidor2-6). Se inyecta el defecto, el guardián debe fallar con SU mensaje; se restaura.
const ENT = require('../lib/entorno.cjs'); // rutas del repo, salida y secretos de la corrida (nunca en el repo)
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'paseDeRepartidor';
const L = 'apps/web/lib/repartidor-pase.ts', RP = 'apps/web/lib/repartidor.ts', OF = 'apps/web/lib/repartidor-ofertas.ts', AP = 'apps/web/app/panel/acciones-repartidores.ts', Q = 'packages/db/migrations/1282_pasar_repartidor.sql';
const casos = [
  [RP, 'if (driverId !== null && o.salio && o.drv) return no(', 'if (false) return no(', 'no se asigna a otra persona de un toque'],
  ['apps/web/lib/reparto-comun.ts', " or exists (select 1 from delivery_codes dc where dc.operation_id = ${a}.id and dc.recogido_at is not null)", '', 'o lo confirmó el negocio'],
  [OF, 'if (o.salio) return no(', 'if (false) return no(', 'no se ofrece ni se toma'],
  ['apps/web/lib/repartidor-auto.ts', ' and not ${yaSalioSql("o")}', '', 'la asignación sola'],
  [L, 'where h.id = $1::bigint and d.user_id = $2::uuid and', 'where h.id = $1::bigint and $2::uuid is not null and', 'solo la persona a quien se le pidió'],
  [L, '    if (!h.vivo) return no(', '    if (false) return no(', 'solo una petición viva'],
  [L, "h.status = 'open' and h.expires_at > now() as vivo", "h.status = 'open' as vivo", 'solo una petición viva'],
  [L, '    if (q && "msg" in q) return no(', '    if (false) return no(', 'la misma vara al pedirlo'],
  [L, '  if (d.sancion) return no(', '  if (false) return no(', 'quién puede recibirlo'],
  [L, 'select repartidor_puede_alcohol($1::uuid, $2) as x', 'select true or $1::uuid is null or $2::text is null as x', 'quién puede recibirlo'],
  [L, 'where o.business_id = $1 and o.number = $2', 'where $1::text is not null and o.number = $2', 'lo pide el negocio del pedido'],
  [L, 'const t = notaLinea(dondeTxt, DONDE_MAX);', 'const t = { ok: true as const, nota: dondeTxt };', 'un lugar sin datos de nadie'],
  [L, 'where h.business_id = $1 and o.number = $2', 'where $1::text is not null and o.number = $2', 'solo lo suyo'],
  [AP, '"pedido.pasar_repartidor"', '"pedido.asignar_repartidor"', 'queda en la auditoría'],
  [Q, 'create unique index if not exists delivery_handoffs_abierta', 'create index if not exists delivery_handoffs_abierta', 'una petición a la vez'],
  [Q, " or new.status <> 'confirmed' or new.stage = 'delivered')", ')', 'la base cierra la petición'],
  [L, 'vars: { negocio: p.nombreNegocio, num: p.numero }', 'vars: { negocio: p.nombreNegocio, num: p.numero, donde: p.donde ?? "" }', 'no se escribe en un aviso'],
  [L, "calle_sin_numero(o.details->'to'->>'street') as calle", "o.details->'to'->>'street' as calle", 'hasta que lo confirma', 'direccionDelPedido'],
  [L, 'const avisos = await tx(async (c) => {', 'const avisos = await tx(async (c) => { await empezarRuta(c, x.op, x.id, "recogi");', 'se abre solo al confirmarlo', 'ubicacionSoloEntregaActiva'],
  [Q, 'new.meet := null;', '', 'el lugar se vacía'],
  [Q, "if old.status <> 'open' and (new.status <> old.status or old.told and not new.told) then raise exception", 'if false then raise exception', 'decidida no cambia'],
  ['apps/web/lib/barrido.ts', '["pasesRepartidor", async', '["pasesRepartidorX", async', 'las vence el barrido'],
  [L, "calle_sin_numero(o.details->'to'->>'street') as calle", "o.details->'to'->>'street' as calle", 'la calle sin número'],
  [OF, 'd.id = delivery_messages.driver_id', 'd.id = delivery_messages.operation_id', 'lo firma quien lo escribió'],
];
let bien = 0;
for (const [f, a, b, dice, g = G] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { console.log(`  ✗ ${G}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  let l;
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); }
  catch (e) { l = String(e.stderr).split('\n').find((x) => x.includes(`[${g}]`) && x.includes(dice)); } finally { fs.writeFileSync(ruta, orig); }
  console.log(`  ${l ? '✓' : '✗'} ${g} al revés (${f.split('/').pop()}: ${a.trim().slice(0, 50)}) → ${(l ?? 'no lo cazó').trim().slice(0, 170)}`);
  if (l) bien++;
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== casos.length || !limpio) process.exit(1);
