// 22 dic (CA-7a, porción C, C-b1; migración 0572; docs/diseno/plan/ca7a-c.md, reglas 10 a 15) · El impuesto por clase de artículo.
//   1. La cuenta entera (dinero-comun.ts), con 8.875 %: igual que round() de la base; sin tasa da null, nunca 0; lo que el equipo escribe se lee estricto.
//   2. La base, en UNA transacción que se deshace: sin clase, como la 0540 en todos los artículos y ciudades; exento; estado; la ciudad gana; la programada no cuenta todavía;
//      sin regla y plantilla en duda, sin tasa (error con su hint, y nula en la que no lanza); la clase de la plantilla; la línea guarda 8.875 sin reescribir la tabla.
//   3. La tabla: una regla no se edita ni se borra, un solo ámbito, y la app solo lee e inserta.
//   4. Super Admin › Planes › Impuestos, en teléfono y escritorio: lo que falta, poner una tasa a una ciudad y programar la del estado, con motivo y auditoría; sin permiso o con
//      otra ciudad en su rol, el servidor lo rechaza.
// Precondiciones propias: su Admin es un teléfono 555 libre. Deja la base como estaba (sus reglas se quitan con los disparadores apagados, solo en la base de pruebas).
const ENT = require('../lib/entorno.cjs');
const path = require('path'), fs = require('fs'), crypto = require('crypto'), { execSync } = require('child_process');
const { chromium } = require('playwright');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { telefonoLibre } = require('../lib/telefono-libre.cjs');
const { hidratado } = require('../lib/hidratado.cjs');
const { Client } = require(path.join(__dirname, '..', '..', 'apps/web/node_modules/pg'));
const B = ENT.B, TAG = `ipc-${crypto.randomBytes(3).toString('hex')}`;
let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const parte = (m) => console.log(`\n${m}`);
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -At -v ON_ERROR_STOP=1`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const espera = async (f, ms = 12000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await dormir(250); } return false; };

const cuenta = async (C) => {
  parte('1 · La cuenta entera');
  const D = cargarApp('apps/web/lib/dinero-comun.ts');
  const casos = []; for (const pct of ['0', '6', '6.25', '7.5', '8.875', '20']) for (const c of [0, 1, 7, 399, 400, 1000, 1999, 12345, 99999999]) casos.push([c, pct]);
  const base = (await C.query(`select round(c::numeric * p::numeric / 100)::float8 as r from unnest($1::bigint[], $2::text[]) with ordinality t(c, p, n) order by n`, [casos.map((x) => x[0]), casos.map((x) => x[1])])).rows.map((x) => x.r);
  const mal = casos.filter(([c, p], i) => D.impuestoDeLinea(c, Number(p)) !== base[i] || D.impuestoDeLinea(c, p) !== base[i]);
  ok(mal.length === 0, `${casos.length} montos y tasas dan lo mismo que la base (${mal.slice(0, 3).join(' | ') || 'ninguno distinto'})`);
  ok(D.impuestoDeLinea(1000, 8.875) === 89 && D.impuestoDeLinea(400, 8.875) === 36 && D.impuestoDeLinea(399, 8.875) === 35, '8.875 % de $10.00 es 89 ¢; de $4.00, 36 ¢ (35.5 sube); de $3.99, 35 ¢');
  ok(D.redondearImpuesto(D.impuestoExacto(333, 8.875) + D.impuestoExacto(333, 8.875)) === 59 && D.impuestoDeLinea(333, 8.875) * 2 === 60, 'sumar y redondear una vez (59) no es redondear cada línea (60): lo decide quien llama');
  ok([null, undefined, '', ' ', NaN, -1, 100.5, 8.8755, 'x'].every((p) => D.impuestoDeLinea(1000, p) === null && D.impuestoExacto(1000, p) === null), 'sin tasa, o con una que no vale, da null: nunca 0');
  ok(D.impuestoDeLinea(1000, 0) === 0, 'una tasa 0 de verdad da 0');
  ok(D.milesimasDeTexto('8.875') === 8875 && D.milesimasDeTexto('0') === 0 && D.milesimasDeTexto('6.25') === 6250 && ['-5', '5 %', '8.8755', '1e1', '8,5', '', '.5', null, 5].every((t) => D.milesimasDeTexto(t) === null), 'lo que escribe el equipo se lee estricto');
};

const base = async (C) => {
  let sp = 0;
  const q = async (t, p) => { const s = `ipc_${++sp}`; await C.query(`savepoint ${s}`); try { const r = await C.query(t, p); await C.query(`release savepoint ${s}`); return r; } catch (e) { await C.query(`rollback to savepoint ${s}`); throw e; } };
  const v1 = async (t, p) => (await q(t, p)).rows[0];
  const no = async (t, p) => { try { await q(t, p); return null; } catch (e) { return e; } };
  await C.query('begin');
  try {
    await C.query(`set local lock_timeout = '10s'`);
    parte('2 · La tasa de un artículo');
    const d = await v1(`select count(*)::int as n, count(*) filter (where tasa_articulo(i.id, c.id) is distinct from case when i.tax_pct = 0 then 0::numeric else round(c.tax_rate * 100, 2) end)::int as mal
        from items i cross join cities c left join service_templates p on p.id = i.template_id where i.tax_class is null and (p.id is null or p.module = 'svc')`);
    ok(d.n > 0 && d.mal === 0, `sin clase, igual que hoy en los ${d.n} pares de artículo y ciudad`);
    const [c1, c2] = (await q(`select a.id as a, b.id as b, a.state from cities a join cities b on b.state = a.state and b.id > a.id order by a.sort, b.sort limit 1`)).rows.map((r) => [r.a, r.b, r.state])[0] ?? [];
    const est = (await v1(`select state from cities where id = $1`, [c1])).state;
    ok(!!c1 && !!c2, `dos ciudades del mismo estado (${c1}, ${c2})`);
    // Las reglas que ya haya de ese lugar no cuentan aquí: las de la prueba son más nuevas (la última en empezar manda; a igual fecha, la última puesta).
    const regla = (x) => q(`insert into tax_class_rules (state, city_id, tax_class, rate_pct, effective_from, reason, source) values ($1, $2, $3, $4, now() + coalesce($5, '0')::interval, 'prueba', 'https://ejemplo.test/x') returning id::text`, [x.e ?? null, x.c ?? null, x.k, x.t, x.en ?? null]).then((r) => r.rows[0].id);
    const neg = (await v1(`select id from businesses where category_id = 'NEG-MERC' order by id limit 1`)).id;
    const item = async (k, tpl, tax = 6) => (await v1(`insert into items (business_id, name, module, unit, shop_kind, price_cents, sell, tax_class, template_id, tax_pct) values ($1, '{"es":"Prueba","en":"Test"}', 'shop', 'u', 'unid', 100, false, $2, $3, $4) returning id`, [neg, k, tpl ?? null, tax])).id;
    const tpl = async (k, duda) => (await v1(`insert into service_templates (subcategory_id, key, name, module, unit, shop_kind, status, tax_class, tax_class_guess) values ('NEG-MERC-01', $1, '{"es":"Prueba","en":"Test"}', 'shop', 'u', 'unid', 'off', $2, $3) returning id`, [`zz_ipc_${++sp}`, k, duda ?? null])).id;
    const tasa = async (i, c) => { const n = (await v1(`select tasa_articulo_o_nula($1, $2)::float8 as t`, [i, c])).t, e = await no(`select tasa_articulo($1, $2)`, [i, c]); if (e) return n === null && e.code === 'P0001' && e.hint === 'sin_tasa' ? 'sin_tasa' : `${n} · ${e.message}`; const t = (await v1(`select tasa_articulo($1, $2)::float8 as t`, [i, c])).t; return t === n ? t : `${t} ≠ ${n}`; };
    const debe = async (que, i, c, r) => { const t = await tasa(i, c); ok(t === r, `${que}: ${r}${t === r ? '' : ` · salió ${t}`}`); };
    // Una base con reglas de verdad: las de estas dos clases se tapan con las de la prueba; «sin regla» usa una ciudad de un estado que no tiene ninguna.
    const ropa = await item('ropa'), gen = await item('general'), exe = await item('exento');
    await debe('exento, sin ninguna regla', exe, c1, 0);
    if ((await v1(`select count(*)::int as n from tax_class_rules`)).n === 0) await debe('con clase y sin regla en ningún lado', gen, c1, 'sin_tasa');
    await regla({ e: est, k: 'general', t: 8.875 });
    await debe('la regla del estado, con tres decimales', gen, c1, 8.875);
    await regla({ c: c1, k: 'general', t: 7.125 });
    await debe('la de la ciudad gana a la del estado', gen, c1, 7.125);
    await debe('y otra ciudad del mismo estado sigue con la del estado', gen, c2, 8.875);
    await regla({ c: c1, k: 'general', t: 9, en: '1 day' }); await regla({ e: est, k: 'general', t: 10, en: '1 day' });
    await debe('una programada a futuro no cuenta todavía (ciudad)', gen, c1, 7.125);
    await debe('ni la del estado', gen, c2, 8.875);
    await regla({ c: c1, k: 'general', t: 7.5 });
    await debe('la última que ya empezó es la que vale', gen, c1, 7.5);
    await regla({ e: est, k: 'ropa', t: 0 });
    await debe('una regla de 0 es una tasa: 0', ropa, c1, 0);
    await debe('la clase manda sobre el «exento» viejo del artículo', await item('general', null, 0), c1, 7.5);
    await debe('sin clase y exento a mano, como hoy', await item(null, null, 0), c1, 0);
    await debe('de plantilla con clase: la de la plantilla', await item(null, await tpl('general')), c1, 7.5);
    await debe('la del artículo gana a la de su plantilla', await item('ropa', await tpl('general')), c1, 0);
    await debe('de plantilla en duda: sin tasa', await item(null, await tpl(null, 'general')), c1, 'sin_tasa');
    await debe('de plantilla en duda y con 0 a mano: también sin tasa', await item(null, await tpl(null), 0), c1, 'sin_tasa');
    await debe('de plantilla en duda, ya decidida en el artículo', await item('general', await tpl(null)), c1, 7.5);
    await debe('una ciudad que no existe', gen, 'zz-no', 'sin_tasa');
    ok((await v1(`select count(*)::int as n from (select tasa_articulo_o_nula(i.id, $1) from items i where i.business_id = $2) x`, [c1, neg])).n > 3, 'la que no lanza deja leer toda la carta aunque haya artículos sin tasa');

    parte('2b · La línea guarda tres decimales sin reescribir la tabla');
    const nodo = async (t) => (await v1(`select pg_relation_filenode($1::regclass)::text as n`, [t])).n;
    const linea = await v1(`select id from operation_lines order by id limit 1`);
    const m = fs.readFileSync(path.join(ENT.RAIZ, 'packages/db/migrations/0572_impuesto_por_clase.sql'), 'utf8'), bloque = /do \$\$ begin\n[\s\S]*?end \$\$;/.exec(m)[0];
    await q(`alter table operation_lines drop constraint operation_lines_tax_pct_tres`); await q(`alter table operation_lines alter column tax_pct type numeric(5, 2)`);
    await q(`alter table cities drop constraint cities_tax_rate_cinco`); await q(`alter table cities alter column tax_rate type numeric(5, 4)`);
    const antes = [await nodo('operation_lines'), await nodo('cities')]; await q(bloque); const luego = [await nodo('operation_lines'), await nodo('cities')];
    ok(antes.join() === luego.join() && antes.every(Boolean), `pasar de dos a tres decimales no reescribe operation_lines ni cities (${antes.join(', ')} → ${luego.join(', ')})`);
    ok(!!linea && Number((await v1(`update operation_lines set tax_pct = 8.875 where id = $1 returning tax_pct`, [linea.id])).tax_pct) === 8.875, 'la línea guarda 8.875 entero');
    const e4 = await no(`update operation_lines set tax_pct = 8.8755 where id = $1`, [linea.id]);
    ok(e4?.constraint === 'operation_lines_tax_pct_tres', 'con cuatro decimales se rechaza: no se redondea en silencio');

    parte('3 · Una regla no se edita ni se borra');
    const id = await regla({ e: est, k: 'comida_casa', t: 1 });
    for (const [que, t] of [['editarla', `update tax_class_rules set rate_pct = 2 where id = ${id}`], ['borrarla', `delete from tax_class_rules where id = ${id}`]]) ok(/solo de inserción/.test((await no(t))?.message ?? ''), `la base no deja ${que}`);
    for (const [que, x, r] of [['sin ámbito', { k: 'ropa', t: 1 }, 'tax_class_rules_un_ambito'], ['con los dos ámbitos', { e: est, c: c1, k: 'ropa', t: 1 }, 'tax_class_rules_un_ambito'], ['exento con tasa', { e: est, k: 'exento', t: 1 }, 'tax_class_rules_exento_cero'], ['más de 20 %', { e: est, k: 'ropa', t: 20.001 }, 'tax_class_rules_rate_pct_check'], ['otra clase', { e: est, k: 'comida', t: 1 }, 'tax_class_rules_tax_class_check']])
      { let s = 'pasó'; try { await regla(x); } catch (e) { s = e.constraint; } ok(s === r, `no entra una regla ${que}${s === r ? '' : ` · ${s}`}`); }
    ok((await no(`insert into tax_class_rules (state, tax_class, rate_pct, reason) values ($1, 'ropa', 1, 'sin origen')`, [est]))?.constraint === 'tax_class_rules_con_origen', 'ni una sin quién ni fuente');
    const pv = await v1(`select has_table_privilege('tolatino_app', 'tax_class_rules', 'select') and has_table_privilege('tolatino_app', 'tax_class_rules', 'insert') as si,
      has_table_privilege('tolatino_app', 'tax_class_rules', 'update') or has_table_privilege('tolatino_app', 'tax_class_rules', 'delete') or has_table_privilege('tolatino_app', 'tax_class_rules', 'truncate') or has_table_privilege('tolatino_lectura', 'tax_class_rules', 'insert') as de_mas`);
    ok(pv.si && !pv.de_mas, 'la app solo lee e inserta; la lectura solo lee');
  } finally { await C.query('rollback'); }
};

const pantalla = async () => {
  parte('4 · Super Admin › Planes › Impuestos');
  const TEL = telefonoLibre('5705551'), CAP = process.env.CAPTURAS_DIR || null;
  sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ('+1${TEL}', now(), 'Irene', '${TAG}', 'hzl', 'es', true) on conflict (phone) do nothing`);
  const U = sql(`select id from users where phone = '+1${TEL}'`);
  const rol = (r, c = '{}') => sql(`insert into staff_members (user_id, role, cities, status, added_by) values ('${U}', '${r}', '${c}', 'active', '${U}') on conflict (user_id) do update set role = excluded.role, cities = excluded.cities, status = 'active'`);
  const [c1, n1, est] = sql(`select id || '|' || name || '|' || state from cities order by state, sort, name limit 1`).split('|'), otra = sql(`select id from cities where id <> '${c1}' order by sort limit 1`);
  const eNom = cargarApp('apps/web/lib/estados.ts').estadoNombre(est).es;
  const reglas = () => Number(sql(`select count(*) from tax_class_rules where created_by = '${U}'`));
  const br = await chromium.launch(), err = [];
  try {
    rol('admin'); sql(`insert into staff_mfa_pruebas (phone, note) values ('+1${TEL}', 'impuesto-por-clase · Admin propio') on conflict do nothing`);
    const ctx = await br.newContext({ viewport: { width: 1360, height: 900 }, locale: 'es-US' }), p = await ctx.newPage();
    p.on('pageerror', (e) => err.push(e.message));
    const api = (u, b) => p.evaluate(async ([u, b]) => { const r = await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }); return r.json().catch(() => ({})); }, [u, b]);
    await p.goto(B + '/entrar'); const k = await api('/api/cuenta/codigo', { telefono: TEL }); await api('/api/cuenta/verificar', { telefono: TEL, codigo: k.codigoPrueba });
    const abrir = async () => { await p.goto(B + '/admin/planes?tab=tax'); await hidratado(p.getByText('Impuestos', { exact: true }).or(p.getByText('Taxes', { exact: true })).first()); };
    const dice = (t, ms) => espera(async () => { const x = (await p.innerText('body')).replace(/\s+/g, ' '); return t instanceof RegExp ? t.test(x) : x.includes(t); }, ms);
    const btn = (t) => p.locator('button:visible, [role=button]:visible').filter({ hasText: new RegExp(`^${t}$`) });
    const fila = (t) => p.getByRole('listitem').filter({ hasText: t });
    const cap = async (n) => { if (CAP) { fs.mkdirSync(CAP, { recursive: true }); await p.screenshot({ path: path.join(CAP, `${n}.png`), fullPage: true }); } };
    // Abre la hoja de una clase del ámbito elegido y la llena.
    const llenar = async (titulo, tasa, cuando, motivo) => {
      await fila(titulo).first().getByRole('button', { name: /^(Poner tasa|Programar cambio)$/ }).click();
      await dice('DESDE CUÁNDO'); await p.getByLabel(/TASA EN %/).first().fill(tasa); await p.getByText(cuando, { exact: true }).first().click();
      await p.locator('textarea:visible').last().fill(motivo);
    };
    const mandar = () => btn('Programar').last().click();

    await abrir();
    const sinRopa = Number(sql(`select count(*) from tax_class_rules where state = '${est}' and tax_class = 'general'`)) === 0;
    ok(await dice('Por clase de artículo') && await dice(`${eNom} · Productos en general`), 'salen las clases del estado, con el nombre del estado sacado de sus ciudades');
    if (sinRopa) ok(await dice(new RegExp(`Falta la tasa por clase de artículo\\. .*${eNom}: [^.]*Productos en general`)), 'y el aviso de las clases sin tasa donde hay ciudades');
    await cap('impuestos-escritorio');

    await btn(n1).last().click();
    await llenar(`${n1} · Productos en general`, '8.8755', 'Desde ahora', `Tasa de prueba ${TAG}`); await mandar();
    ok(await dice('con tres decimales como mucho') && reglas() === 0, 'cuatro decimales: no entra y lo dice');
    await p.getByLabel(/TASA EN %/).first().fill('8.875');
    await p.locator('textarea:visible').last().fill(`Tasa de prueba ${TAG} https://ejemplo.test/tasas.`);
    await cap('impuestos-hoja-escritorio'); await mandar();
    ok(await dice('Listo: 8.875 % desde ahora'), 'la regla de una ciudad entra desde ahora');
    const r1 = sql(`select city_id || '|' || coalesce(state, '-') || '|' || rate_pct || '|' || (created_by = '${U}') || '|' || source || '|' || (effective_from <= now()) from tax_class_rules where created_by = '${U}' order by id desc limit 1`);
    ok(r1 === `${c1}|-|8.875|true|https://ejemplo.test/tasas|true`, `en la base: la ciudad, 8.875, quién y la fuente del motivo (${r1})`);
    ok(sql(`select count(*) from audit_entries where action = 'plan.impuesto_clase_programar' and target_id = 'c:${c1}:general' and reason like '%${TAG}%'`) === '1', 'y en la auditoría, con su motivo');

    await p.setViewportSize({ width: 390, height: 844 }); await abrir();
    await llenar(`${eNom} · Ropa y calzado`, '0', 'Desde el 1.º de enero', `Tasa de prueba ${TAG}`); await cap('impuestos-hoja-telefono'); await mandar();
    ok(await dice('Programado: 0 % desde el'), 'en el teléfono, la del estado queda programada');
    ok(sql(`select state || '|' || to_char(effective_from at time zone (select timezone from cities where id = '${c1}'), 'MM-DD HH24:MI') || '|' || (effective_from > now()) from tax_class_rules where created_by = '${U}' order by id desc limit 1`) === `${est}|01-01 00:00|true`, 'desde la medianoche del 1.º de enero de ese lugar');
    await abrir();
    ok(await espera(async () => (await fila(`${eNom} · Ropa y calzado`).filter({ hasText: 'PROGRAMADA' }).count()) === 1), 'y la lista la enseña PROGRAMADA');
    await btn(n1).last().click();
    ok(await espera(async () => /8\.875 %/.test(await fila(`${n1} · Productos en general`).first().innerText())), 'la ciudad enseña su 8.875 %');
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'sin desbordar a lo ancho en el teléfono');
    await cap('impuestos-telefono');

    // El servidor decide: la hoja se abre con permiso y, al mandarla, la persona ya no lo tiene (o su rol es de otra ciudad).
    const n = reglas();
    for (const [que, r, c, donde, dicho] of [['con un rol sin permiso', 'lectura', '{}', 'ciudad', 'Tu rol no cambia impuestos'], ['la ciudad, con un rol de otra', 'admin', `{${otra}}`, 'ciudad', 'Esa ciudad no es de tu rol'], ['la del estado, con un rol de una ciudad', 'admin', `{${c1}}`, 'estado', 'vale para todas sus ciudades']]) {
      rol('admin'); await abrir(); if (donde === 'ciudad') await btn(n1).last().click();
      await llenar(`${donde === 'ciudad' ? n1 : eNom} · Comida para la casa`, '1', 'Desde ahora', `Tasa de prueba ${TAG}`);
      rol(r, c); await mandar();
      ok(await dice(dicho) && reglas() === n, `${que}: el servidor lo rechaza y nada entra`);
    }
    rol('admin'); await ctx.addCookies([{ name: 'tl_lang', value: 'en', url: B }]); await abrir();
    ok(await dice('By item class') && await dice('Clothing and shoes'), 'y en inglés');
    ok(err.length === 0, `sin errores en la página (${err.slice(0, 2).join(' | ')})`);
  } finally {
    await br.close();
    sql(`set session_replication_role = replica; delete from tax_class_rules where created_by = '${U}'`);
    sql(`update staff_members set status = 'removed' where user_id = '${U}'; update sessions set signed_out_at = now() where user_id = '${U}' and signed_out_at is null`);
  }
};

(async () => {
  const C = new Client({ connectionString: ENT.DBURL });
  await C.connect();
  try { await cuenta(C); await base(C); } finally { await C.end(); }
  await pantalla();
  console.log(`\nimpuesto-por-clase: ${checks - fallas}/${checks} comprobaciones`);
  if (fallas) process.exit(1);
})().catch((e) => { console.error('✗', e); process.exit(1); });
