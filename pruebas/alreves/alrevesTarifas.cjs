// Prueba al revés del bloque 9w-1 (3 dic; decisiones AZ y BA; plan repartidor-envios-mandao.md §8 9w-1): el repartidor como persona, sus fuentes, los
// términos del fijo, las tarifas y la cotización (0268). Dos partes:
//   A. La BASE se niega (en una transacción que se deshace al final; la base queda como estaba): editar, borrar o vaciar una tarifa, una zona, una hora
//      pico, el mal tiempo o una cotización falla; una tarifa sin motivo no entra; una tarifa nueva no mueve una cotización hecha (y la siguiente sí la
//      usa); el mínimo se aplica sin la propina (la cuenta no la recibe); un fijo no ve ni responde los términos de otro, ni otro negocio los lee; un
//      independiente no aparece en el equipo de ningún negocio (ni en sus choferes), no puede tener negocio, necesita su perfil, es uno por persona y hoy
//      nadie pasa a independiente activo.
//   B. Cada guardián nuevo (repartidorSinNegocioSupuesto, tarifaSoloInsercion, tarifaConMotivo, cotizacionManda, millasDelServidor) caza SU defecto
//      sembrado ([guardián] en la salida) y un control que no debe caer; se restaura siempre y los guardianes quedan limpios.
// Uso: PRUEBAS_DB_CONT=… DATABASE_URL=… node pruebas/alreves/alrevesTarifas.cjs   (la parte A se salta en la pasada de solo textos)
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, SOLO_TEXTOS = !!process.env.ALREVES_SOLO_TEXTOS;
let bien = 0, total = 0;
const ok = (c, m) => { total++; if (c) { bien++; console.log(`  ✓ ${m}`); } else console.log(`  ✗ ${m}`); };

// ── A. La base ──
async function base() {
  if (SOLO_TEXTOS) return;
  if (!process.env.DATABASE_URL) { ok(false, 'falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); return; }
  console.log(`base: ${ENT.DB}`);
  const { cargar } = require('../lib/ts-servidor.cjs');
  const { Client } = require(path.join(R, 'apps/web/node_modules/pg'));
  const C = new Client({ connectionString: process.env.DATABASE_URL });
  await C.connect();
  await C.query('begin');
  let sp = 0;
  const conSp = async (f) => { const n = `s${++sp}`; await C.query(`savepoint ${n}`); try { const r = await f(); await C.query(`release savepoint ${n}`); return r; } catch (e) { await C.query(`rollback to savepoint ${n}`); throw e; } };
  const suelta = (...a) => conSp(() => C.query(...a));
  const B = { db: () => ({ query: suelta }), tx: (f) => conSp(() => f(C)) };
  // ¿Falla? → el mensaje de la base (o null si no falló).
  const falla = async (q, p = []) => { try { await suelta(q, p); return null; } catch (e) { return String(e.message); } };
  const v1 = async (q, p = []) => (await suelta(q, p)).rows[0];
  try {
    const t = await v1(`select id from delivery_rates where city_id = 'hzl' and effective_from <= now() order by effective_from desc, id desc limit 1`);
    if (!t) throw new Error('Hazleton no tiene tarifa: falta la semilla de pruebas (infra/pruebas/semilla/0066_tarifas.sql)');
    console.log('\nA1. Editar, borrar o vaciar falla');
    for (const [tb, q] of [
      ['delivery_rates', `update delivery_rates set per_mile_cents = 1 where id = ${t.id}`], ['delivery_rates', `delete from delivery_rates where id = ${t.id}`], ['delivery_rates', 'truncate delivery_rates cascade'],
      ['delivery_rate_zones', `update delivery_rate_zones set extra_cents = 0 where rate_id = ${t.id}`], ['delivery_rate_zones', `delete from delivery_rate_zones where rate_id = ${t.id}`],
      ['delivery_rate_peaks', `update delivery_rate_peaks set starts = '00:00' where rate_id = ${t.id}`], ['delivery_rate_peaks', `delete from delivery_rate_peaks where rate_id = ${t.id}`],
    ]) { const e = await falla(q); ok(e && /solo de inserción/.test(e), `${q.split(' ')[0]} en ${tb}: «${(e ?? 'pasó').slice(0, 70)}»`); }
    ok(/reason/.test((await falla(`insert into delivery_rates (city_id, base_cents, per_mile_cents, floor_cents, fee_cents, fee_miles, fee_extra_cents, service_bp, service_min_cents, max_miles, accept_seconds, envio_fee_cents, mandao_fee_cents, reason) values ('hzl', 250, 75, 400, 399, 3, 75, 1000, 150, 8, 40, 199, 249, '  ')`)) ?? ''), 'una tarifa con motivo en blanco no entra');
    ok(/reason/.test((await falla(`insert into delivery_rates (city_id, base_cents, per_mile_cents, floor_cents, fee_cents, fee_miles, fee_extra_cents, service_bp, service_min_cents, max_miles, accept_seconds, envio_fee_cents, mandao_fee_cents) values ('hzl', 250, 75, 400, 399, 3, 75, 1000, 150, 8, 40, 199, 249)`)) ?? ''), 'una tarifa sin motivo no entra');
    ok(/fin|check/.test((await falla(`insert into delivery_rate_weather (city_id, is_on, reason) values ('hzl', true, 'Nieve sin hora de fin')`)) ?? ''), 'mal tiempo sin hora de fin no entra');
    const w = await v1(`insert into delivery_rate_weather (city_id, is_on, ends_at, reason) values ('hzl', false, null, 'Prueba al revés') returning id`);
    ok(/solo de inserción/.test((await falla(`update delivery_rate_weather set is_on = true where id = ${w.id}`)) ?? ''), 'el mal tiempo no se edita');

    console.log('\nA2. Una tarifa nueva no mueve una cotización hecha');
    const COT = (m) => `select (q).* from (select cotizar_tramo('hzl', 'mandao', st_setsrid(st_makepoint(-75.979, 40.970), 4326)::geography, st_setsrid(st_makepoint(-75.995, 40.953), 4326)::geography, null, ${m}, ${m}, 300, 0, now(), null) as q) x`;
    const q1 = await v1(COT(3219));
    ok(q1 && Number(q1.miles) === 2 && q1.driver_pay_cents === 400, `cotización hecha: 2.0 mi → $4.00 al repartidor (mínimo) (${q1?.driver_pay_cents})`);
    const nueva = await v1(`insert into delivery_rates (city_id, base_cents, per_mile_cents, floor_cents, fee_cents, fee_miles, fee_extra_cents, service_bp, service_min_cents, max_miles, accept_seconds, envio_fee_cents, mandao_fee_cents, reason)
      values ('hzl', 300, 100, 400, 399, 3, 75, 1000, 150, 8, 40, 199, 249, 'Prueba al revés: tarifa nueva') returning id`);
    const q2 = await v1(COT(3219));
    const otra = await v1(`select * from delivery_quotes where id = $1`, [q1.id]);
    ok(q2.rate_id === nueva.id && q2.driver_pay_cents === 500, `la siguiente usa la tarifa nueva ($3.00 + 2 × $1.00 = ${q2.driver_pay_cents})`);
    ok(otra.rate_id === q1.rate_id && otra.driver_pay_cents === q1.driver_pay_cents && otra.customer_price_cents === q1.customer_price_cents && JSON.stringify(otra.lines) === JSON.stringify(q1.lines), 'la hecha sigue igual (tarifa, pago, precio, líneas)');
    ok(/solo de inserción/.test((await falla(`update delivery_quotes set driver_pay_cents = 1 where id = ${q1.id}`)) ?? ''), 'una cotización no se edita');
    ok(/solo de inserción/.test((await falla(`delete from delivery_quotes where id = ${q1.id}`)) ?? ''), 'ni se borra');
    ok((await falla(`update delivery_quotes set leg_id = 77 where id = ${q1.id}`)) === null, 'atar su tramo, una vez, sí');
    ok(/solo de inserción/.test((await falla(`update delivery_quotes set leg_id = 78 where id = ${q1.id}`)) ?? ''), 'pero no dos');
    ok(/solo de inserción/.test((await falla(`update delivery_quotes set leg_id = 77, driver_pay_cents = 1 where id = ${q2.id}`)) ?? ''), 'ni atarlo cambiando otra cosa');
    ok(/sin ruta/.test((await falla(`select cotizar_tramo('hzl', 'mandao', st_setsrid(st_makepoint(-75.979, 40.970), 4326)::geography, st_setsrid(st_makepoint(-75.995, 40.953), 4326)::geography, null, null, null, null, 0, now(), null)`)) ?? ''), 'sin la ruta del servidor no hay cotización');

    console.log('\nA3. El mínimo se aplica sin la propina');
    const args = await v1(`select string_agg(pg_get_function_arguments(p.oid), ' | ') as a from pg_proc p where p.proname in ('cotizacion_calcular', 'cotizar_tramo')`);
    ok(!/tip|propina/i.test(args.a), `ni cotizacion_calcular ni cotizar_tramo reciben propina (${args.a.length} letras de argumentos)`);
    const corta = (await v1(`select cotizacion_calcular(r, 0.4, 5, false, null, false, 0) as q from delivery_rates r where r.id = ${t.id}`)).q;
    const suma = corta.lines.filter((l) => l.k !== 'floor').reduce((a, l) => a + l.cents, 0);
    ok(corta.total === 400 && corta.lines.find((l) => l.k === 'floor')?.cents === 400 - suma, `viaje corto: «para llegar al mínimo» = $4.00 − ${suma} (la propina no cuenta)`);

    console.log('\nA4. Términos: un fijo no ve los de otro');
    const tel = require('../lib/telefono-libre.cjs');
    const nuevoUsuario = async (n) => (await v1(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, is_test) values ($1, now(), $2, 'Prueba', 'hzl', true) returning id`, [await tel.telNuevo((q, p) => v1(q, p)), n])).id;
    const ua = await nuevoUsuario('Ana'), ub = await nuevoUsuario('Beto'), uc = await nuevoUsuario('Ciro');
    const NEG = (await v1(`select id from businesses where id = 'sabor-dominicano'`))?.id ?? (await v1(`select id from businesses where city_id = 'hzl' order by id limit 1`)).id;
    const OTRO = (await v1(`select id from businesses where id <> $1 order by id limit 1`, [NEG])).id;
    const fijo = async (u, n) => (await v1(`insert into delivery_drivers (business_id, user_id, display_name, phone, status, accepted_at) values ($1, $2, $3, null, 'active', now()) returning id::text, city_id, kind`, [NEG, u, n]));
    const da = await fijo(ua, 'Ana Prueba'), db = await fijo(ub, 'Beto Prueba');
    ok(da.kind === 'fixed' && !!da.city_id, `una fila de fijo nace kind 'fixed' con la ciudad del negocio (${da.city_id})`);
    const T = cargar('apps/web/lib/repartidor-terminos.ts', { './db': B });
    const pa = await T.proponerTerminos(NEG, ua, da.id, { turno: 'Lunes a viernes 5–10 PM', pagoCents: 500, periodo: 'weekly' });
    const pb = await T.proponerTerminos(NEG, ub, db.id, { turno: 'Sábados', pagoCents: 650, periodo: 'biweekly' });
    ok(pa.ok && pb.ok, 'el negocio propone términos a cada uno');
    const ma = await T.misTerminos(ua), mb = await T.misTerminos(ub);
    ok(ma.length === 1 && ma[0].id === pa.id && mb.length === 1 && mb[0].id === pb.id, 'cada repartidor ve SOLO los suyos');
    const r1 = await T.responderTerminos(ub, pa.id, true);
    ok(!r1.ok && /ya no está/.test(r1.msg.es) && !!r1.msg.en, 'Beto no puede aceptar los de Ana (ES/EN)');
    ok((await T.terminosDeRepartidor(OTRO, da.id)) === null, 'otro negocio no lee los términos de Ana');
    ok((await T.terminosDeRepartidor(NEG, da.id))?.length === 1, 'su negocio sí');
    const r2 = await T.responderTerminos(ua, pa.id, true);
    ok(r2.ok && (await T.misTerminos(ua))[0].estado === 'vigente', 'Ana acepta los suyos: vigentes');
    ok(/no se edita/.test((await falla(`update driver_terms set pay_per_delivery_cents = 1 where id = $1`, [pa.id])) ?? ''), 'lo acordado no se edita');
    ok(/nada se borra/.test((await falla(`delete from driver_terms where id = $1`, [pa.id])) ?? ''), 'ni se borra');
    const pa2 = await T.proponerTerminos(NEG, ua, da.id, { turno: 'Lunes a viernes 5–10 PM', pagoCents: 550, periodo: 'weekly' });
    await T.responderTerminos(ua, pa2.id, true);
    const est = (await T.misTerminos(ua)).map((x) => x.estado).join(',');
    ok(est === 'vigente,terminada', `cambiar = otra fila que se acepta; la anterior queda terminada (${est})`);

    console.log('\nA5. Un independiente no es de ningún negocio');
    await suelta(`insert into driver_profiles (user_id, city_id, display_name) values ($1, 'hzl', 'Ciro Prueba')`, [uc]);
    ok(/fuente|check/.test((await falla(`insert into delivery_drivers (kind, business_id, user_id, display_name, status) values ('independent', $1, $2, 'Ciro', 'active')`, [NEG, uc])) ?? ''), 'un independiente con negocio no entra');
    ok(/perfil/.test((await falla(`insert into delivery_drivers (kind, user_id, display_name, status) values ('independent', $1, 'Ana', 'active')`, [ua])) ?? ''), 'un independiente sin perfil no entra');
    ok(/fuente|check/.test((await falla(`insert into delivery_drivers (kind, user_id, display_name, status) values ('fixed', $1, 'Ciro', 'active')`, [uc])) ?? ''), 'un fijo sin negocio no entra');
    const di = await v1(`insert into delivery_drivers (kind, user_id, display_name, status) values ('independent', $1, 'Ciro Prueba', 'active') returning id::text, city_id`, [uc]);
    ok(di && di.city_id === 'hzl', 'el independiente nace con la ciudad de su perfil');
    ok(/un_indep|duplicate/.test((await falla(`insert into delivery_drivers (kind, user_id, display_name, status) values ('independent', $1, 'Ciro Otra', 'active')`, [uc])) ?? ''), 'uno vivo por persona');
    ok(/no cumple/.test((await falla(`update driver_profiles set indep_status = 'active' where user_id = $1`, [uc])) ?? ''), 'hoy nadie pasa a independiente activo (faltan papeles, antecedentes y pagos: 9w-2 y 9w-5)');
    ok(/no pasa a independiente/.test((await falla(`update delivery_drivers set kind = 'independent', business_id = null where id = $1::bigint`, [da.id])) ?? ''), 'un fijo no se vuelve independiente');
    ok(/nada se borra/.test((await falla(`delete from delivery_drivers where id = $1::bigint`, [di.id])) ?? ''), 'una fuente no se borra (status = removed)');
    ok(!(await T.proponerTerminos(NEG, ua, di.id, { turno: 'Siempre', pagoCents: 1, periodo: 'weekly' })).ok, 'a un independiente no se le proponen términos de negocio');
    ok(/fijo de ese negocio/.test((await falla(`insert into driver_terms (driver_id, business_id, city_id, shift, pay_per_delivery_cents, pay_period, proposed_by) values ($1::bigint, $2, 'hzl', 'Siempre', 1, 'weekly', $3)`, [di.id, NEG, ua])) ?? ''), 'ni por la base');
    const REP = cargar('apps/web/lib/repartidor.ts', { './db': B, './cobros': {}, './config': {}, './ruta': {}, './dinero-comun': { usd: (n) => `$${n}` }, './reparto-comun': cargar('apps/web/lib/reparto-comun.ts') });
    const CH = cargar('apps/web/lib/chofer.ts', { './db': B, './viajes': {}, './transporte-comun': {} });
    const negocios = (await suelta(`select id from businesses order by id`)).rows.map((x) => x.id);
    let aparece = 0;
    for (const n of negocios) { const eq = await REP.repartidoresDe(n), ch = await CH.choferesDe(n); if (eq.some((x) => x.id === di.id) || ch.some((x) => x.id === di.id)) aparece++; }
    ok(aparece === 0, `Ciro no aparece en el equipo ni en los choferes de ninguno de los ${negocios.length} negocios`);
    ok((await REP.repartidoresDe(NEG)).some((x) => x.id === da.id), 'control: Ana sí aparece en el equipo de su negocio');
    // En línea: la fila independiente sigue al perfil y a «Pedidos independientes».
    await suelta(`update driver_profiles set online = true where user_id = $1`, [uc]);
    ok(!(await v1(`select online from delivery_drivers where id = $1::bigint`, [di.id])).online, 'en línea sin «Pedidos independientes»: la fila independiente no queda en línea');
    await suelta(`update driver_profiles set indep_receiving = true where user_id = $1`, [uc]);
    ok((await v1(`select online from delivery_drivers where id = $1::bigint`, [di.id])).online, 'con «Pedidos independientes»: en línea');
    await suelta(`update delivery_drivers set online = false where id = $1::bigint`, [di.id]);
    ok((await v1(`select online from delivery_drivers where id = $1::bigint`, [di.id])).online, 'el interruptor por fila no la apaga a escondidas: manda el perfil');
    await suelta(`update driver_profiles set online = false where user_id = $1`, [uc]);
    const pf = await v1(`select online, last_geom from driver_profiles where user_id = $1`, [uc]);
    ok(!pf.online && pf.last_geom === null && !(await v1(`select online from delivery_drivers where id = $1::bigint`, [di.id])).online, 'desconectado: fuera de línea y sin punto');
  } catch (e) {
    ok(false, `la parte A se cortó: ${e.stack || e.message}`);
  } finally {
    await C.query('rollback').catch(() => {});
    await C.end().catch(() => {});
  }
}

// ── B. Los guardianes ──
const MIG = 'packages/db/migrations/0268_repartidor_tarifas_cotizacion.sql', LT = 'apps/web/lib/reparto-tarifas.ts', LR = 'apps/web/lib/ruta-servidor.ts', TE = 'apps/web/lib/repartidor-terminos.ts', RP = 'apps/web/lib/repartidor.ts', FO = 'apps/web/app/api/repartidor/foto/route.ts';
const ANCLA_TE = 'const no = (es: string, en: string) => ({ ok: false as const, msg: { es, en } });';
const extra = (q) => `${ANCLA_TE}\nexport const sembrado = () => \`${q}\`;`;
// [guardián, forma, archivo, texto a cambiar, defecto, debe caer]
const casos = [
  ['repartidorSinNegocioSupuesto', 'proponer términos sin acotar a un fijo', TE, "from delivery_drivers d where d.id = $1::bigint and d.kind = 'fixed' returning id::text`", 'from delivery_drivers d where d.id = $1::bigint returning id::text`', true],
  ['repartidorSinNegocioSupuesto', 'salir del equipo sin acotar a un fijo', RP, "and status = 'active' and kind = 'fixed'`", "and status = 'active'`", true],
  ['repartidorSinNegocioSupuesto', 'una consulta nueva por persona que da por hecho el negocio', TE, ANCLA_TE, extra("select business_id from delivery_drivers where user_id = $1 and status = 'active'"), true],
  ['repartidorSinNegocioSupuesto', 'la base sin la regla fijo/independiente', MIG, "add constraint delivery_drivers_fuente check ((kind = 'independent') = (business_id is null));", "add constraint delivery_drivers_fuente check (kind in ('fixed', 'independent'));", true],
  ['repartidorSinNegocioSupuesto', 'la base sin «uno vivo por persona»', MIG, "create unique index if not exists delivery_drivers_un_indep on delivery_drivers (user_id) where kind = 'independent' and status <> 'removed';", "create index if not exists delivery_drivers_un_indep on delivery_drivers (user_id);", true],
  ['repartidorSinNegocioSupuesto', 'una decisión de SITIOS que ya no encuentra su texto', FO, 'select o.id::text from operations o join delivery_drivers d on d.id = o.driver_id', 'select o.id::text as op from operations o join delivery_drivers d on d.id = o.driver_id', true],
  ['repartidorSinNegocioSupuesto', 'control: una consulta nueva acotada al negocio', TE, ANCLA_TE, extra("select id from delivery_drivers where business_id = $1 and status = 'active'"), false],
  ['tarifaSoloInsercion', 'el código edita una tarifa', TE, ANCLA_TE, extra('update delivery_rates set reason = $2 where id = $1'), true],
  ['tarifaSoloInsercion', 'el código borra una cotización', TE, ANCLA_TE, extra('delete from delivery_quotes where id = $1'), true],
  ['tarifaSoloInsercion', 'el trigger de las tarifas sin «update»', MIG, 'create trigger delivery_rates_inmutable before update or delete on delivery_rates', 'create trigger delivery_rates_inmutable before delete on delivery_rates', true],
  ['tarifaSoloInsercion', 'la cotización que deja cambiar algo más que el tramo', MIG, "and (to_jsonb(new) - 'leg_id') = (to_jsonb(old) - 'leg_id') then return new; end if;", 'then return new; end if;', true],
  ['tarifaSoloInsercion', 'las zonas sin su trigger', MIG, 'create trigger delivery_rate_zones_inmutable before update or delete on delivery_rate_zones for each row execute function reparto_solo_insercion();', '', true],
  ['tarifaSoloInsercion', 'control: el código lee una tarifa', TE, ANCLA_TE, extra('select id from delivery_rates where city_id = $1'), false],
  ['tarifaConMotivo', 'el motivo de la tarifa opcional', MIG, '  reason                  text not null check (char_length(btrim(reason)) between 3 and 200),\n  created_at              timestamptz not null default now()\n);\ncreate index if not exists delivery_rates_vigente', '  reason                  text,\n  created_at              timestamptz not null default now()\n);\ncreate index if not exists delivery_rates_vigente', true],
  ['tarifaConMotivo', 'la auditoría de la tarifa sin motivo', LT, 'desde: desde?.toISOString() ?? null }, reason: m });', 'desde: desde?.toISOString() ?? null }, reason: null });', true],
  ['tarifaConMotivo', 'el mal tiempo sin pedir motivo', LT, '  if (m.length < 3 || m.length > 200) return no("Escribe el motivo (de 3 a 200 letras).", "Write the reason (3 to 200 characters).");\n', '', true],
  ['tarifaConMotivo', 'otro archivo inserta una tarifa', TE, ANCLA_TE, extra("insert into delivery_rates (city_id, reason) values ($1, 'x')"), true],
  ['tarifaConMotivo', 'la tarifa sin permiso de Planes', LT, '  if (!s.puede("plan", "aprobar")) return no("No tienes permiso para cambiar tarifas.", "You don\'t have permission to change rates.");\n  if (s.cities.length && !s.cities.includes(ciudad)) return no("Esa ciudad no es tuya.", "That city isn\'t yours.");\n  const m = String(motivo ?? "").replace(/\\s+/g, " ").trim();\n  if (m.length < 3 || m.length > 200) return no("Escribe por qué', '  const m = String(motivo ?? "").replace(/\\s+/g, " ").trim();\n  if (m.length < 3 || m.length > 200) return no("Escribe por qué', true],
  ['cotizacionManda', 'cotizar_tramo con su propia cuenta', MIG, '  q := cotizacion_calcular(r, mi, mins,', '  q := jsonb_build_object(\'total\', r.base_cents) || cotizacion_calcular(r, mi, mins,', true],
  ['cotizacionManda', 'la propina en la cuenta', MIG, '  if t < r.floor_cents then l := l ||', '  if t - coalesce(tip_cents, 0) < r.floor_cents then l := l ||', true],
  ['cotizacionManda', 'otro archivo calcula con la tarifa', TE, ANCLA_TE, extra('select base_cents + per_mile_cents * $2 from delivery_rates where id = $1'), true],
  ['cotizacionManda', 'otro archivo guarda una cotización', TE, ANCLA_TE, extra('insert into delivery_quotes (city_id) values ($1)'), true],
  ['cotizacionManda', 'control: otro archivo lee la cotización guardada', TE, ANCLA_TE, extra('select driver_pay_cents from delivery_quotes where id = $1'), false],
  ['millasDelServidor', 'cotizar() que recibe millas', LT, 'export async function cotizar(a: { ciudad: string; tipo: TipoCotizacion;', 'export async function cotizar(a: { ciudad: string; tipo: TipoCotizacion; millas?: number;', true],
  ['millasDelServidor', 'la cotización con la distancia del cliente', LT, '        ruta.metros, ruta.viajeMetros, ruta.viajeSegundos,', '        (a as unknown as { metros: number }).metros, ruta.viajeMetros, ruta.viajeSegundos,', true],
  ['millasDelServidor', 'la ruta con una línea recta de respaldo', LR, '  } catch {\n    return null;\n  }', '  } catch {\n    return { metros: Math.round(Math.asin(1)), viajeMetros: 0, viajeSegundos: 0 };\n  }', true],
  ['millasDelServidor', 'otro archivo llama a cotizar_tramo', TE, ANCLA_TE, extra('select cotizar_tramo($1, $2)'), true],
  ['millasDelServidor', 'la base mide una línea recta', MIG, '  viaje := round(p_trip_meters / 1609.344, 1);', '  viaje := round(st_distance(p_pickup, p_dropoff)::numeric / 1609.344, 1);', true],
  ['millasDelServidor', 'control: otro archivo lee una cotización por su id', TE, ANCLA_TE, extra('select miles from delivery_quotes where id = $1'), false],
];
const correr = (G) => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${G}]`)) ?? ''; return [!!l, l]; }
};
function guardianes() {
  console.log('\nB. Cada guardián caza su defecto');
  for (const [G, forma, f, a, b, debeCaer] of casos) {
    const ruta = path.join(R, f);
    const orig = fs.readFileSync(ruta, 'utf8');
    if (!orig.includes(a)) { total++; console.log(`  ✗ ${forma}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
    fs.writeFileSync(ruta, orig.replace(a, () => b));
    let r; try { r = correr(G); } finally { fs.writeFileSync(ruta, orig); }
    ok(r[0] === debeCaer, `${G} ${debeCaer ? 'al revés' : 'no cae'} (${forma}, ${f.split('/').pop()})${r[1] ? ' → ' + r[1].trim().slice(0, 150) : ''}`);
  }
}

(async () => {
  await base();
  guardianes();
  const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
  console.log(`\n${bien}/${total} casos como se esperaba · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
  if (bien !== total || !limpio) process.exit(1);
})();
