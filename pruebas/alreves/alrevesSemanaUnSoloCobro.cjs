// Prueba al revés del guardián semanaUnSoloCobro (27 dic, C-10: la comida por semana).
// Se inyecta el defecto, el guardián debe fallar con SU mensaje; se restaura.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'semanaUnSoloCobro';
const { archivoUltimaFn: U } = require('../lib/ultima-fn.cjs');
const M = 'packages/db/migrations/1432_comida_por_semana.sql', C = 'apps/web/lib/semana-cobro.ts', S = 'apps/web/lib/semana.ts', E = 'apps/web/lib/semana-equipo.ts';
const casos = [
  [M, 'constraint semana_cajas_una unique (cliente_id, semana_id)', 'constraint semana_cajas_una check (true)'],
  [M, 'operation_id bigint unique references', 'operation_id bigint references'],
  [M, "('comida.semana', false,", "('comida.semana', true,"],
  [U('semana_tomar'), "perform acceso_exigir_sistema('semana_tomar');", ''],
  [U('semana_tomar'), 'if s.corte > clock_timestamp() then return; end if;', ''],
  [U('semana_tomar'), "or s.estado <> 'publicada' then return; end if; -- cancelada", 'then return; end if; -- cancelada'],
  [U('semana_tomar'), "x.aviso_at is null then f := 'sin_aviso'", "false then f := 'sin_aviso'"],
  [U('semana_mandada'), 'or p_total > coalesce((select a.total_cents', 'or false and p_total > coalesce((select a.total_cent'],
  [U('semana_mandada'), 'x.clave is distinct from p_clave or x.estado', 'x.estado'],
  [U('semana_cobrada'), "x.clave is distinct from p_clave then raise exception 'semana: esa clave", "false then raise exception 'semana: esa clave"],
  [U('semana_cobrada'), 'and o.total_cents = x.total_cents', ''],
  [U('semana_cobrada'), 'and o.user_id = k.user_id', ''],
  [U('semana_cobrada'), "if x.estado <> 'por_cobrar' then return false; end if;", ''],
  [U('semana_fallo'), 'or x.fallo_de >= p_intento then return null', 'then return null'],
  [U('semana_fallo'), "i.status in ('pending', 'done')) then return null; end if;", "i.status = 'nada') then return null; end if;"],
  [U('semana_cerrar'), "i.status in ('pending', 'done')", "i.status in ('done')"],
  [U('semana_cajas_antes'), "if old.estado in ('cobrada', 'no_paso') then raise", 'if false then raise'],
  [U('semana_cajas_antes'), "or new.estado not in ('abierta', 'saltada') or old.estado not in ('abierta', 'saltada') then", 'then'],
  [U('semana_cajas_antes'), 'if s.corte <= clock_timestamp() then raise', 'if false then raise'],
  [U('semana_cajas_antes'), 'new.dias := k.dias; new.cents := a.cents;', 'new.dias := k.dias;'],
  [U('semana_cajas_antes'), 'and new.cents is distinct from a.cents then raise', 'and false then raise'],
  [U('semana_aceptos_antes'), 'and new.cents is distinct from (select x.cents from semana_acepto(k.id, hoy) x) then raise', 'and not (new.cents = (select x.cents from semana_acepto(k.id, hoy) x)) then raise'],
  [U('semana_aceptos_antes'), 'acceso_usuario() is not distinct from k.user_id) and not (', 'true) and not ('],
  [U('semana_aceptos_antes'), 'and new.total_cents <= a.total_cents) then raise', ') then raise'],
  [U('semana_clientes_antes'), 'if new.pm is distinct from old.pm and not suya then raise', 'if false then raise'],
  [U('semana_clientes_antes'), "if not suya then raise exception 'semana: seguir lo dice la persona'", "if false then raise exception 'semana: seguir lo dice la persona'"],
  [U('semana_caja_platos_antes'), 'where id = new.caja_id for update;', 'where id = new.caja_id;'],
  [M, "with check ((select acceso_ve_todo()) or %s)', t, mia, mia);", "with check ((select acceso_ve_todo()) or %s)', t, suyo, suyo);"],
  [M, "create policy lee on semana_datos for select to tolatino_app using ((select acceso_texto()) like 'sistema:%%' or", 'create policy lee on semana_datos for select to tolatino_app using ((select acceso_ve_todo()) or'],
  [C, 'if (K.total > t.tope) return cerrar("monto");', ''],
  [C, 'semana-${t.clave}-${i}', 'semana-${caja}-${i}'],
  [C, 'if (!k.on || !T.on ||', 'if (!T.on ||'],
  [C, '(u.delete_at is not null or', '('],
  [S, 'if (i.acepto !== true) return no(', 'if (false) return no('],
  [S, 'if (K.total !== i.total) return no(', 'if (false) return no('],
  [C, 'await CF.devolverSinAplicar(a, pi,', 'await nada(a, pi,'],
  [C, ' and negocio_recibe(viva.id)', ''],
  [C, "interval '12 hours'", "interval '1 minute'"],
  [C, ' and ${VIVA("s.business_id", "s.city_id")}', ''],
  [S, 'if (!(await guardada(c, uid, a))) return SIN_GUARDAR;', ''],
  [M, 'execute function semana_planes_retira();', 'execute function semana_nada();'],
  ['apps/web/lib/semana-panel.ts', 'if (tarde && !cobros) return no(', 'if (false) return no('],
  ['apps/web/lib/semana-panel.ts', 'await alergiasEnCocina(negocio, persona,', 'await todas(negocio, persona,'],
  // (7) La alergia: nadie la acepta por la cocina, y sin su «sí» no hay cobro ni pedido.
  [U('semana_tomar'), "elsif pet = 'pendiente' then f := 'peticion_sin';", ''],
  [U('semana_tomar'), 'd.contesto_at > s.corte', 'false'],
  [C, 'if (!k.entra) return cerrar("cuenta");', ''],
  ['apps/web/lib/semana-equipo.ts', "case when x.motivo like 'peticion%' or x.motivo = 'escoger' then 'cocina' else x.motivo end as motivo", 'x.motivo'],
  [U('semana_tomar'), "elsif pet = 'rechazada' then f := 'peticion_no';", ''],
  [U('semana_tomar'), "perform pg_advisory_xact_lock_shared(hashtextextended('semana_alergia:'", "perform (hashtextextended('semana_alergia:'"],
  [U('semana_peticion'), 'select d.respuesta from semana_datos d', "select 'aceptada' from semana_datos d"],
  [U('semana_cobrada'), "if d.respuesta <> 'aceptada' then raise", 'if false then raise'],
  [U('semana_cobrada'), 'd.alergia_nota, d.respuesta, d.contesto_por, d.contesto_at);', "d.alergia_nota, 'aceptada', s.publicada_por, now());"],
  [U('semana_cerrando'), 'and (d.contesto_por, d.contesto_at) = (p.answered_by, p.answered_at)', ''],
  [U('semana_datos_antes'), "new.respuesta := 'pendiente'; new.contesto_por := null; new.contesto_at := null;", ''],
  [U('semana_datos_antes'), 'and atiende_pedidos(k.business_id, new.contesto_por)', ''],
  [U('semana_datos_antes'), 'acceso_usuario() is distinct from new.contesto_por or', ''],
  [U('semana_contesta'), "perform acceso_exigir_persona(p_persona, 'semana_contesta');", ''],
  [U('semana_contesta'), 'and k.business_id = p_negocio', ''],
  [U('semana_datos_antes'), "x.estado = 'por_cobrar') then", 'false) then'],
  [U('semana_datos_antes'), "if old.respuesta <> 'pendiente' or", 'if'],
  [U('semana_contesta'), 'and d.alergia_v = p_v and', 'and'],
  [M, "-- ── Los avisos ──", "update semana_datos set respuesta = 'aceptada', contesto_por = null;\n-- ── Los avisos ──"],
  [C, 'async function decirDetenido(', 'const _x = "select semana_contesta($1, $2, $3, $4, true)";\nasync function decirDetenido('],
  ['apps/web/lib/semana-panel.ts', 'soloLectura() || !uuidONulo(persona) ? []', '!uuidONulo(persona) ? []'],
  ['apps/web/lib/semana-panel.ts', ' and atiende_pedidos(k.business_id, $3::uuid)', ''],
  ['apps/web/lib/semana-panel.ts', 'null, { version: x.v });', 'null, { version: x.v, si: x.si });'],
  [E, 'export async function semana360(', 'const quien = "u.first_name";\nexport async function semana360('],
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
