// Prueba al revés del guardián camionSinPerderPedidos (27 dic, C-9: el camión y sus paradas).
// Se inyecta el defecto, el guardián debe fallar con SU mensaje; se restaura.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'camionSinPerderPedidos';
const { archivoUltimaFn: U } = require('../lib/ultima-fn.cjs');
const M = 'packages/db/migrations/1433_camion_y_sus_paradas.sql';
const casos = [
  [M, "('comida.camion', false,", "('comida.camion', true,"],
  [M, "create policy lee on camion_pedidos for select to tolatino_app using ((select acceso_ve_todo()) or", "create policy lee on camion_pedidos for select to tolatino_app using (true or"],
  [M, "for insert to tolatino_app with check (exists (select 1 from operations o where o.id = operation_id and o.user_id = (select acceso_usuario())));", "for insert to tolatino_app with check (true);"],
  [M, "create policy cambia on camion_paradas for update to tolatino_app using ((select acceso_ve_todo()) or", "create policy cambia on camion_paradas for update to tolatino_app using (true or"],
  [M, "  -- Solo nace con el pedido de la persona.", "  create policy cambia on camion_pedidos for update to tolatino_app using (true);\n  -- Solo nace con el pedido de la persona."],
  [M, "  se_fue_at    timestamptz,", "  se_fue_at    timestamptz, ultimo geography(Point, 4326),"],
  [U('camion_paradas_antes'), "where id = new.business_id for update;", "where id = new.business_id;"],
  [U('camion_paradas_antes'), "not flag_en_ciudad('comida.camion', n.city_id) or n.modules_off", "n.modules_off"],
  [U('camion_paradas_antes'), "not camion_permiso(n.id, new.desde)", "false"],
  [U('camion_paradas_antes'), "(tg_op = 'INSERT' or mueve) and not camion_en_ciudad", "tg_op = 'INSERT' and not camion_en_ciudad"],
  [U('camion_paradas_antes'), "p.desde < new.hasta and p.hasta > new.desde", "p.desde = new.desde"],
  [U('camion_paradas_antes'), "camion_faltan(old.id) > 0", "false"],
  [U('camion_paradas_antes'), " and not camion_irse(old.id)", " and false"],
  [M, "('comida.camion_irse', false,", "('comida.camion_irse', true,"],
  [M, "p_hora + interval '30 minutes' > p_se_va", "p_hora > p_se_va"],
  [M, "flag_en_ciudad('comida.camion_irse', p.city_id)", "true"],
  [U('camion_por_devolver'), " or p.estado = 'terminada' and p.se_fue_at < p.hasta and camion_le_toca(q.hora, p.se_fue_at, q.vez >= p.vez)", ""],
  [U('camion_espera'), " or p.estado = 'terminada' and p.se_fue_at < p.hasta and camion_le_toca(q.hora, p.se_fue_at, true)", ""],
  ['apps/web/lib/camion-panel.ts', " and ($4::boolean or $3::int = 0)", ""],
  ['apps/web/lib/camion-panel.ts', "camion_vuelven(id) = $3::int and", ""],
  ['apps/web/app/panel/acciones-camion.ts', 'vio, !!(await accesoPanel(a.negocio.id, "pay"))', 'vio, true'],
  [U('camion_paradas_antes'), "not sis or old.estado <> 'publicada' or clock_timestamp() < old.hasta", "old.estado <> 'publicada'"],
  [U('camion_paradas_antes'), "or new.vez <> old.vez + 1", ""],
  [U('camion_en_ciudad'), ", c.state) = c.state", ", c.state) is not null"],
  [U('camion_permiso'), " and licencia_vale(l.id, p_at)", ""],
  [U('camion_pedidos_antes'), "where id = new.parada_id for update;", "where id = new.parada_id;"],
  [U('camion_pedidos_antes'), "or o.pay_mode is distinct from 'app'", ""],
  [U('camion_pedidos_antes'), "clock_timestamp() >= p.hasta - interval '30 minutes'", "clock_timestamp() >= p.hasta"],
  [U('camion_pedidos_antes'), "camion_en_hora(p.id, new.hora) >= p.cupo", "false"],
  [U('camion_pedidos_antes'), "new.lugar := p.lugar; ", ""],
  [M, "deferrable initially deferred for each row when (new.clase = 'parada')", "deferrable initially deferred for each row when (new.clase = 'nada')"],
  [U('camion_pedidos_antes'), " or not camion_recibe(p.id)", ""],
  [U('camion_acepta'), "perform 1 from operations where id = p_op for update;", ""],
  [U('camion_inventario_vuelve'), "i.stock_left + l.cant", "i.stock_left"],
  [U('camion_inventario_vuelve'), " and p.dia = (new.sent_at at time zone zona_ciudad(p.city_id) - interval '6 hours')::date", ""],
  [M, "create trigger operations_camion_vuelve after update of status on operations for each row\n  when (new.kind = 'order' and new.status in ('cancelled', 'declined', 'expired')", "create trigger operations_camion_vuelve after update of status on operations for each row\n  when (new.kind = 'order' and new.status in ('cancelled')"],
  [U('camion_recibe'), " and camion_permiso(p.business_id, greatest(p.desde, now()))", ""],
  [U('camion_recibe'), "s.pause_until > now()", "false"],
  [M, "camion_permiso(p.business_id, greatest(p.desde, now())) and camion_encendido(p.business_id)", "camion_permiso(p.business_id, greatest(p.desde, now()))"],
  ['apps/web/lib/camion-panel.ts', 'for update`, [id, negocio]); return c.query', '`, [id, negocio]); return c.query'],
  [M, "greatest(new.desde, clock_timestamp() + interval '30 minutes')", "new.desde"],
  [M, "when (new.vez > old.vez) execute function camion_paradas_despues()", "when (false) execute function camion_paradas_despues()"],
  [M, "p_punto geography) returns integer language plpgsql set search_path", "p_punto geography) returns integer language plpgsql security definer set search_path"],
  ['apps/web/lib/camion-panel.ts', " and ($4::boolean or camion_faltan(id) = 0)", ""],
  ['apps/web/app/panel/acciones-camion.ts', '!!(await accesoPanel(a.negocio.id, "pay"))', 'true'],
  ['apps/web/lib/camion-equipo.ts', 'if (await esSuPersona(c, s.id, ...U)) return no(', 'if (false) return no('],
  [U('camion_acepta'), "perform acceso_exigir_persona((select o.user_id from operations o where o.id = p_op), 'camion_acepta');", ""],
  [U('camion_acepta'), "or q.contesta_hasta <= clock_timestamp()", ""],
  [U('camion_pedidos_antes'), "new.hora > p.hasta - interval '30 minutes'", "new.hora >= p.hasta"],
  [U('camion_espera'), "p.estado not in ('aqui', 'terminada') or q.vez < p.vez", "q.vez < p.vez"],
  [U('camion_cancela'), "p.estado = 'publicada' and p.tarde_at is not null or ", ""],
  [U('camion_cancela'), "p.estado in ('publicada', 'aqui') and q.vez < p.vez", "false"],
  [U('camion_por_devolver'), "perform acceso_exigir_sistema('camion_por_devolver');", ""],
  [U('camion_por_devolver'), "('cancelada', 'no_llego') or", "('cancelada') or"],
];
let bien = 0, total = 0;
const correr = () => { try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return [false, '']; } catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${G}]`)) ?? ''; return [!!l, l]; } };
for (const [f, a, b] of casos) {
  total++;
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { console.log(`  ✗ no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replaceAll(a, () => b));
  let r; try { r = correr(); } finally { fs.writeFileSync(ruta, orig); }
  if (r[0]) bien++; console.log(`  ${r[0] ? '✓' : '✗'} al revés (${f.split('/').pop()}: ${a.slice(0, 50)})${r[1] ? ' → ' + r[1].trim().slice(0, 150) : ''}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== total || !limpio) process.exit(1);
