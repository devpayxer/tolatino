// Prueba al revés del guardián cateringSinSorpresas (30 dic, C-8a y C-8b: un evento con comida).
// Se inyecta el defecto, el guardián debe fallar con SU mensaje; se restaura.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'cateringSinSorpresas';
const { archivoUltimaFn: U } = require('../lib/ultima-fn.cjs');
const L = 'apps/web/lib/', C = L + 'catering.ts', K = L + 'catering-cobro.ts', P = L + 'catering-panel.ts', E = L + 'catering-equipo.ts', A = 'apps/web/app/panel/acciones-catering.ts', Y = 'apps/web/app/(app)/evento-comida/acciones.ts', M = 'packages/db/migrations/1480_catering_base.sql';
const W = L + 'chef-semana.ts', N = 'packages/db/migrations/1485_chef_semana_quien_va_y_camion.sql';
const casos = [
  [C, ' and flag_en_ciudad(catering_flag($2), $3) as si', ' as si'],
  [U('payments_propina_catering'), "o.status <> 'done' or o.user_id is distinct from new.user_id", 'false'],
  [U('payments_propina_catering'), 'if new.fee_cents <> 0 or', 'if false or'],
  [U('catering_propuestas_antes'), 'if e.semana_id is not null then select', 'if false then select'],
  [U('catering_propuestas_antes'), "if new.kind <> 'change' and not flag_en_ciudad(", 'if false and not flag_en_ciudad('],
  [U('catering_aceptaciones_antes'), "if q.kind <> 'change' and not flag_en_ciudad(", 'if false and not flag_en_ciudad('],
  [M, "and (o.status in ('pending', 'change_proposed') or o.status = 'confirmed' and", "and (true or o.status = 'confirmed' and"],
  [K, "coalesce(last_error, '') not in ('sin_mandar', 'nunca_llego', 'devuelto')`, [intento]", "true`, [intento]"],
  [K, "greatest(o.scheduled_at - interval '2 hours', now() + interval '1 hour')", 'o.scheduled_at'],
  [K, "o.scheduled_at <= now() and e.resto in ('por_cobrar', 'fallo')`", 'false`'],
  [K, "e.resto in ('sin', 'pagado') and ${FIN}", '${FIN}'],
  [U('catering_permiso'), "else permiso_vigente(b.id, 'alimentos', now(), null) end)", 'else true end)'],
  [U('catering_aceptaciones_antes'), "if e.clase = 'camion' and catering_choca(o.business_id, q.starts_at", "if false and catering_choca(o.business_id, q.starts_at"],
  [U('chef_semanas_antes'), 'new.total_cents := q.total_cents;', ''],
  [U('chef_semanas_antes'), ' and new.autorizo_at > old.autorizo_at)', ')'],
  [U('chef_semanas_antes'), "if old.motivo = 'equipo' and", 'if false and'],
  [U('chef_visita_nace'), 'from chef_semanas where id = p_semana for update', 'from chef_semanas where id = p_semana'],
  [U('chef_visita_nace'), "elsif chef_visita_total(s.id) is distinct from s.total_cents then porque := 'precio';", 'elsif false then null;'],
  [U('chef_visita_nace'), " + 24);\n  end loop", ");\n  end loop"],
  [N, 'create unique index if not exists catering_eventos_visita_uq', 'create index if not exists catering_eventos_visita_uq'],
  [N, "hint = 'camion_choca'", "hint = 'nada'"],
  [U('catering_quien_antes'), " and nullif(m.photo_url, '') is not null", ''],
  [U('catering_quien_antes'), 'm.business_id = new.business_id and', ''],
  [U('catering_seguridad'), "and (p_persona = acceso_usuario() or", 'and (true or'],
  [W, 'const v = montoVisto({ total: x.visto }, { total: w.total });', 'const v = montoVisto({ total: w.total }, { total: w.total });'],
  [W, '($5::uuid is null or user_id = $5::uuid)', '($5::uuid is null or true)'],
  [W, 'export async function misSemanasChef(', 'export const cobra = (x: string) => cobrarOperacion(x);\nexport async function misSemanasChef('],
  [W, "(negocio_se_fue(w.business_id) or not persona_recibe(w.user_id))", 'false'],
  [K, "estado = case when fallos + 1 >= 2 then 'pausa' else estado end", 'estado = estado'],
  [E, '!s.ciudadesRol.includes(w.city)', 'false'],
  [U('catering_propuestas_antes'), 'new.total_cents := new.subtotal_cents + new.tax_cents;', ''],
  [U('catering_propuestas_antes'), 'if t is null then raise', 'if false then raise'],
  [U('catering_propuestas_antes'), 'if new.total_cents < ac.deposit_cents or', 'if false or'],
  [U('catering_propuestas_antes'), "if catering_dice_alcohol(l->'l'->>'es') or", 'if'],
  [U('catering_aceptaciones_antes'), 'if o.user_id is distinct from new.user_id then raise exception \'catering: solo acepta', 'if false then raise exception \'catering: solo acepta'],
  [U('catering_aceptaciones_antes'), 'if q.version <> (select max(version) from catering_propuestas where operation_id = o.id) then', 'if false then'],
  [U('catering_aceptaciones_antes'), 'if q.valid_until <= now() then', 'if false then'],
  [U('catering_aceptaciones_antes'), 'p.amount_cents <> catering_paga_hoy(', 'p.amount_cents < catering_paga_hoy('],
  [U('operations_catering_confirma'), 'new.deposit_cents, new.scheduled_at, new.party_size)) then', 'q.deposit_cents, new.scheduled_at, new.party_size)) then'],
  [U('catering_eventos_antes'), 'and catering_pagado(new.operation_id) < o.total_cents then', 'and false then'],
  [M, " and o.status = 'confirmed' and o.scheduled_at + make_interval(mins => o.duration_min) + interval '12 hours' > now()", ''],
  [M, "create policy lee on catering_datos for select to tolatino_app using (", 'create policy lee on catering_datos for select to tolatino_app using ((select acceso_ve_todo()) or '],
  [C, 'const v = montoVisto(x.visto, { total: q.total, deposito: q.hoyPaga });', 'const v = montoVisto({ total: q.total, deposito: q.hoyPaga }, { total: q.total, deposito: q.hoyPaga });'],
  [C, 'if (q.v !== x.version)', 'if (false)'],
  [C, 'if (falta > 0 && x.autoriza !== true)', 'if (false)'],
  [C, 'centavos: q.hoyPaga', 'centavos: x.visto.total'],
  [C, 'b.geo_publico', 'b.geo'],
  [K, "e.resto_avisado_at <= now() - make_interval(hours => cfg_int('catering_resto_aviso_h')) else", 'true else'],
  [K, 'montoVisto({ total: x.visto }, { total: falta })', 'montoVisto({ total: falta }, { total: falta })'],
  [K, 'catering_comision($2::int) - coalesce(', 'catering_comision($2::int) + coalesce('],
  [K, '|| s.total - s.pagado !== a.monto', ''],
  [K, 'await CF.devolverSinAplicar(a, pi,', 'void (a, pi,'],
  [K, 'conRegla && !nuncaSeProbo ? await pierdeAhora(c, s) : 0', 'await pierdeAhora(c, s)'],
  [K, 'const w = cargoVisto(x.visto, pierde);', 'const w = cargoVisto(pierde, pierde);'],
  [K, 'kinds: ["deposit", "balance"]', 'kinds: ["deposit"]'],
  [K, 'Math.min(s.tarde, s.pagado)', 's.pagado'],
  [K, 'zip = null, instrucciones = null, geo = null', 'zip = null, instrucciones = null'],
  [P, 'export async function noPuedoCatering(', 'export async function cobrarYa(x: string) { return cobrarOperacion(x); }\nexport async function noPuedoCatering('],
  [L + 'evento-privado.ts', "o.kind = 'private_event' and not catering_de(o.id) and o.status = 'pending'", "o.kind = 'private_event' and o.status = 'pending'"],
  [L + 'barrido.ts', '.vaciarCatering()', '.nadaCatering()'],
  [E, '!s.puede("tx", "aprobar")', 'false'],
  [E, 'if (await esSuPersona(c, s.id, o.uid)) return SUYO;', ''],
  [E, 'from catering_eventos e join operations o on o.id = e.operation_id', 'from catering_eventos e join catering_lugar l using (operation_id) join operations o on o.id = e.operation_id'],
  [A, 'const a = await entrar(id, "cat");', 'const a = await entrar(id, "ord");'],
  [A, '!!(await accesoPanel(id, "pay"))', 'true'],
  [Y, 'if (!(await mismoOrigen())) return null;', ''],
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
