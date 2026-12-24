// 24 dic (S-93, datos personales) · «Panel del dueño» (?equipo=1): la nota que el cliente dejó al negocio. Se mira lo SERVIDO (el HTML con sus datos) en un pedido, una cita, una
// mesa, un evento privado y una solicitud: el negocio la lee; el equipo ve «Hay una nota para el negocio», sin el texto. Con motivo se lee y queda en la auditoría; quien no trabaja
// las ayudas no la abre; una sin nota no dice nada. Teléfono y computadora. Crea sus filas y al terminar las cierra. Guardián notaDelNegocio; los papeles, en ver-como-tapado.cjs.
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright'); const crypto = require('crypto'); const { execSync } = require('child_process');
const { telefonoLibre } = require('../lib/telefono-libre.cjs');
const B = ENT.B, OUT = ENT.S + '/cap/', S = 'sabor-dominicano', BB = 'barberia-el-primo', T = `nota${crypto.randomBytes(4).toString('hex')}`;
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -At -v ON_ERROR_STOP=1`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql(`delete from otp_codes where phone = '+1${tel}'`); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
let n = 0, mal = 0; const ok = (x, m) => { n++; if (!x) mal++; console.log(`  ${x ? '✓' : '✗'} ${m}`); };

(async () => {
  const tels = [telefonoLibre('5705553'), telefonoLibre('5705556'), telefonoLibre('5705557')];
  const nueva = (t, a, b) => sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ('+1${t}', now(), '${a}', '${b}', 'hzl', 'es', true) returning id`).split('\n')[0];
  const U = nueva(tels[0], 'Rosa', 'Clienta'), E = nueva(tels[1], 'Ana', 'Equipo'), V = nueva(tels[2], 'Luis', 'Ventas');
  // Un papel que ve negocios y no trabaja las ayudas (role_permissions y queue_roles deciden, no esta prueba).
  const rol = sql(`select r.role from role_permissions r where r.section = 'neg' and r.action = 'ver' and r.allowed and not exists (select 1 from queue_roles q where q.role = r.role and q.queue = 'sop' and q.allowed) order by 1 limit 1`);
  for (const [u, t, r] of [[E, tels[1], 'admin'], [V, tels[2], rol]]) if (r) sql(`insert into staff_members (user_id, role, cities, status, added_by) values ('${u}', '${r}', '{}', 'active', '${E}'); insert into staff_mfa_pruebas (phone, note) values ('+1${t}', 'nota-del-equipo') on conflict do nothing`);
  const op = (neg, kind, num, nota, mas = '{}') => { sql(`insert into operations (number, kind, city_id, business_id, user_id, status, mode, scheduled_at, duration_min, party_size, details, customer_note, subtotal_cents, total_cents, deposit_cents, pay_mode, client_key, is_test, respond_by, confirmed_at)
    values ('${num}', '${kind}', 'hzl', '${neg}', '${U}', 'confirmed', ${kind === 'order' ? "'pickup'" : 'null'}, now() + interval '3 days', 60, 4, '${mas}'::jsonb, ${nota ? `'${nota}'` : 'null'}, 2500, 2500, 0, 'local', gen_random_uuid(), true, now() + interval '1 day', now())`); return num; };
  const r = () => String(700000 + crypto.randomInt(200000));
  const P1 = op(S, 'order', r(), `Sin cebolla, por favor ${T}`), P2 = op(S, 'order', r(), null), R1 = op(S, 'table', `R-${r()}`, `Es aniversario ${T}`), EP = op(S, 'private_event', `EP-${r()}`, `Somos veinte ${T}`, '{"tipo":"cumple","package":{"es":"Paquete","en":"Package"}}'), C1 = op(BB, 'appointment', `C-${r()}`, `Corte bajo ${T}`, '{"rubro":"belleza","svc":{"es":"Corte","en":"Cut"}}');
  const br = await chromium.launch(), err = [];
  try {
    const abre = async (t) => { const p = await (await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'es-US' })).newPage(); p.on('pageerror', (e) => err.push(e.message)); await entrar(p, t); return p; };
    const due = (neg) => abre(sql(`select right(u.phone, 10) from business_members m join users u on u.id = m.user_id where m.business_id = '${neg}' and m.kind = 'owner' and m.status = 'active' limit 1`));
    const eq = await abre(tels[1]), dS = await due(S), dB = await due(BB), servido = (p, u) => p.evaluate(async (u) => { const x = await fetch(u); return x.status + '\n' + (await x.text()); }, B + u);
    console.log('1 · Lo que se sirve');
    for (const [neg, d, det, que] of [[S, dS, `ped:${P1}`, 'pedido'], [S, dS, `rsv:${R1}`, 'mesa'], [S, dS, `evp:${EP}`, 'evento privado'], [BB, dB, `cita:${C1}`, 'cita']]) {
      const suyo = await servido(d, `/panel/${neg}/hoy?det=${det}`), h = await servido(eq, `/panel/${neg}/hoy?det=${det}&equipo=1`), hoy = await servido(eq, `/panel/${neg}/hoy?equipo=1`);
      ok(suyo.startsWith('200') && suyo.includes(T) && !/HAY UNA NOTA PARA EL NEGOCIO/.test(suyo), `${que}: el negocio la lee como siempre`);
      ok(h.startsWith('200') && !h.includes(T) && !hoy.includes(T) && h.includes('HAY UNA NOTA PARA EL NEGOCIO'), `${que}: el equipo sabe que la hay; el texto no viaja`);
    }
    ok(!(await servido(eq, `/panel/${S}/hoy?det=ped:${P2}&equipo=1`)).includes('HAY UNA NOTA PARA EL NEGOCIO'), 'sin nota, no dice nada');
    console.log('2 · Con motivo');
    const ir = async (p) => { await p.goto(`${B}/panel/${S}/hoy?det=ped:${P1}&equipo=1`); await p.getByText('HAY UNA NOTA PARA EL NEGOCIO').waitFor(); };
    await ir(eq); await eq.screenshot({ path: OUT + 'nota-equipo-tapada-390.png' }); await eq.setViewportSize({ width: 1440, height: 900 }); await eq.waitForTimeout(400); await eq.screenshot({ path: OUT + 'nota-equipo-tapada-1440.png' });
    await eq.setViewportSize({ width: 390, height: 844 }); await eq.getByRole('button', { name: 'Leer con motivo' }).click(); const leer = eq.getByRole('button', { name: 'Leer la nota' }); await leer.waitFor(); await eq.screenshot({ path: OUT + 'nota-equipo-motivo-390.png' });
    await eq.getByText('El cliente escribió a Soporte por este pedido.').click(); await leer.click();
    ok(await eq.getByText(T).waitFor({ timeout: 15000 }).then(() => true, () => false), 'se lee'); await eq.screenshot({ path: OUT + 'nota-equipo-leida-390.png' });
    ok(sql(`select count(*) || '|' || coalesce(bool_or(coalesce(after::text, '') || coalesce(reason, '') like '%${T}%')::text, '') from audit_entries where action = 'nota.negocio.leer' and actor_id = '${E}'`) === '1|false', 'queda en la auditoría, sin el texto');
    await ir(eq); ok(!(await eq.content()).includes(T), 'al volver a entrar, otra vez tapada');
    if (rol) { const ve = await abre(tels[2]); await ir(ve); await ve.getByRole('button', { name: 'Leer con motivo' }).click(); await ve.getByText('El cliente escribió a Soporte por este pedido.').click(); await ve.getByRole('button', { name: 'Leer la nota' }).click();
      ok(await ve.getByText('Tu rol no lee las notas de los clientes en esa ciudad.').waitFor({ timeout: 15000 }).then(() => true, () => false) && !(await ve.content()).includes(T), `con el papel «${rol}», que no trabaja las ayudas: no se abre`); }
    ok(!err.length, `sin errores en el navegador${err.length ? ': ' + err[0] : ''}`);
  } finally { sql(`update operations set status = 'cancelled', cancelled_at = now(), cancelled_by = 'system' where user_id = '${U}'; update staff_members set status = 'removed' where user_id in ('${E}', '${V}')`); await br.close(); }
  console.log(`${n - mal}/${n}`); if (mal) process.exit(1); console.log('OK nota-del-equipo');
})().catch((e) => { console.error(e); process.exit(1); });
