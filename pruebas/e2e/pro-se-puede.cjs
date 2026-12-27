// PR-2a de Profesionales, A y B (24 dic; docs/diseno/plan/profesionales-2a.md) · Se pide solo lo que alguien puede tomar, y las pantallas no se contradicen. Por las acciones REALES del servidor y las
// pantallas del cliente y del panel, en teléfono y computadora, ES y EN. En orden: 1. nadie toma citas. 2. un servicio marcado a quien no recibe. 3. con licencia, solo quien la tiene. 4. la licencia
// dice lo mismo. 5. quien repara no habla de trámites. 6. un total nuevo mientras lo miras. 7. «No puedo».
const { chromium } = require('playwright');
const X = require('../lib/citas-negocio-base.cjs'); // su ok() escribe cada ✓
const { sql, ok, bien, malo, accion, idDe, cita, B, ENT } = X, CAP = ENT.S + '/cap/', { randomUUID } = require('crypto');
(async () => {
  const br = await chromium.launch(), err = [];
  try {
    const Ana = await X.persona(br, 'Ana'), Dora = await X.persona(br, 'Dora');
    const N = X.negocio('NEG-PRO', 'zpsp', Dora); sql(`insert into business_stats_cache (business_id) values ('${N.id}') on conflict do nothing`);
    sql(`update businesses set phone = '+15705550188', subcategory_ids = array[(select id from subcategories where category_id = 'NEG-PRO' and business_type = 'repair' order by id limit 1)] where id = '${N.id}'`);
    const S1 = X.servicio(N.id, 'fijo', 5000), S2 = X.servicio(N.id, 'cons', 0); sql(`update items set is_free = true, name = '{"es":"Consulta CN","en":"Consultation CN"}' where id = ${S2}`);
    const nueva = async (vp) => { const p = await br.newPage({ viewport: vp }); p.on('pageerror', (e) => err.push(e.message)); return p; };
    const m = await nueva({ width: 390, height: 844 }), d = await nueva({ width: 1360, height: 900 }), a = Ana.p; a.on('pageerror', (e) => err.push(e.message));
    const ve = (p, t) => p.getByText(t).filter({ visible: true }).first().waitFor({ timeout: 20000 }).catch(async () => { throw new Error('no se ve ' + t + ' en ' + p.url() + ' · dice: ' + (await p.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 700)); }), hay = (p, t) => p.getByText(t).filter({ visible: true }).count(), bot = (p, n) => p.getByRole('button', { name: n, exact: true }).filter({ visible: true });
    const ficha = (p) => p.goto(B + `/n/${N.id}?tab=svc`), hoja = async (p, n) => { await ficha(p); await p.getByText(n, { exact: true }).filter({ visible: true }).first().click(); const h = p.getByRole('dialog', { name: n }); await h.waitFor(); return h; };
    const ingles = (p, en) => p.context().addCookies([{ name: 'tl_lang', value: en ? 'en' : 'es', url: B }]);
    await a.goto(B + '/'); const PEDIR = idDe('pedirTramite', 'tramite/acciones');
    const pide = (svc, con = 'any') => accion(a, PEDIR, [N.id, { svc: String(svc), vistoGratis: String(svc) === String(S2), con, i: 2, m: 600, modo: 'oficina', sit: null, nota: '', sms: true, clave: randomUUID() }]);
    const recibe = (id, si) => sql(`update business_members set takes_bookings = ${si} where id = '${id}'`);

    console.log('── 1 · Nadie toma citas');
    recibe(N.dueno, false);
    for (const [p, n] of [[m, 'teléfono'], [d, 'computadora']]) { await ficha(p); await ve(p, 'Servicio CN'); ok(!(await bot(p, 'Booking').count()) && (await bot(p, 'Llamar').count()) > 0 && !(await hay(p, /Booking es una solicitud/)), `${n}: no ofrece Booking, ofrece llamar`); }
    await m.screenshot({ path: CAP + 'psp-nadie-m.png' }); await d.screenshot({ path: CAP + 'psp-nadie-d.png' });
    ok(await (await hoja(m, 'Servicio CN')).getByRole('button', { name: 'Llama para tu consulta' }).count() === 1, 'la hoja dice que llame');
    await m.goto(B + `/n/${N.id}/tramite?s=${S1}`); await m.waitForURL(/tab=svc/); ok(true, 'la página de pedir vuelve a la ficha');
    malo(await pide(S1), /no se pide en línea/, 'y el servidor lo rechaza');
    await Dora.p.goto(B + `/panel/${N.id}/vendes/citas`); await ve(Dora.p, /Nadie toma citas todavía/); await Dora.p.screenshot({ path: CAP + 'psp-panel.png' });
    await bot(Dora.p, 'Ver mi equipo').first().click(); await Dora.p.waitForURL(/equipo/); ok(true, 'el panel lo dice y lleva a su equipo');

    // El tope del mes del plan gratis: tampoco se ofrece lo que al enviar se rechaza.
    recibe(N.dueno, true); const tope = X.configurar('free_ops_cap', 0);
    try { await ficha(m); await ve(m, 'Servicio CN'); ok(!(await bot(m, 'Booking').count()), 'con el tope del mes lleno no ofrece Booking'); malo(await pide(S1), /este mes/, 'y el servidor dice lo mismo'); } finally { tope(); }

    console.log('── 2 · Un servicio marcado a quien no recibe');
    recibe(N.dueno, true); const Eva = X.miembro(N.id, 'Eva Sola', { recibe: false }); X.hace(S1, Eva);
    ok(await (await hoja(m, 'Servicio CN')).getByRole('button', { name: 'Llama para tu consulta' }).count() === 1, 'ese servicio: se llama');
    malo(await pide(S1), /no se pide en línea/, 'y no se le da a otra persona');
    ok(await (await hoja(m, 'Consulta CN')).getByRole('button', { name: 'Elegir hora' }).count() === 1, 'el otro sí se pide');
    await Dora.p.goto(B + `/panel/${N.id}/vendes/citas`); await ve(Dora.p, /Nadie puede tomar: Servicio CN\./); ok(!(await hay(Dora.p, /Consulta CN\./)), 'el panel nombra solo ese');
    bien(await pide(S2), 'la consulta se pide');

    console.log('── 3 · Con licencia, solo quien la tiene');
    recibe(Eva, true); sql(`delete from staff_services where item_id = ${S1}`);
    const k = sql(`select key from license_kinds where key = 'abogado'`), lic = sql(`insert into licenses (business_id, member_id, kind, title, status, city_id, next_review, checked_at, expires_on) values ('${N.id}', '${Eva}', '${k}', '{"es":"Abogada de Pensilvania","en":"Pennsylvania attorney"}', 'valid', 'hzl', current_date + 90, now(), current_date + 300) returning id`).split('\n')[0];
    let h = await hoja(m, 'Servicio CN'); ok(await h.getByText('Eva Sola').count() === 1 && !(await h.getByText('Dora Peña').count()), 'la hoja ofrece solo a Eva');
    malo(await pide(S1, N.dueno), /no se pide en línea/, 'pedir con Dora a mano: no');
    X.hace(S1, N.dueno); ok(await (await hoja(m, 'Servicio CN')).getByRole('button', { name: 'Llama para tu consulta' }).count() === 1, 'marcado solo a quien no tiene licencia: se llama');
    sql(`delete from staff_services where item_id = ${S1}`);

    sql(`update business_members set takes_bookings = false where id = '${Eva}'`); await ficha(m); await ve(m, /Pennsylvania attorney|Abogada de Pensilvania|Servicio CN/); ok(!(await bot(m, 'Booking').count()), 'quien tiene la licencia no recibe: nadie');
    sql(`update business_members set takes_bookings = true where id = '${Eva}'`); X.hace(S1, N.dueno); X.hace(S2, Eva); h = await hoja(m, 'Consulta CN'); await h.getByText('Eva Sola').click(); await h.getByRole('button', { name: 'Cerrar' }).click();
    await m.goto(B + `/n/${N.id}/tramite?s=${S2}&c=${N.dueno}`); await m.getByRole('button', { name: 'En la oficina' }).filter({ visible: true }).first().waitFor(); ok(true, 'una persona que no lo toma en la dirección: cae en «Cualquiera»');
    sql(`delete from staff_services where item_id in (${S1}, ${S2})`);

    console.log('── 4 · La licencia dice lo mismo');
    const tipo = (v) => sql(`update businesses set subcategory_ids = array[(select id from subcategories where category_id = 'NEG-PRO' and business_type = '${v}' order by id limit 1)] where id = '${N.id}'`);
    tipo('law');
    const dice = async (t, es = true) => { await ingles(m, !es); await m.goto(B + `/n/${N.id}`); await ve(m, t); await m.goto(B + `/n/${N.id}/tramite?s=${S1}`); await ve(m, t); };
    await dice(/Abogada de Pensilvania · verificada/); await dice(/Pennsylvania attorney · verified/, false); ok(true, 'verificada: igual en la ficha y al pedir, ES y EN');
    recibe(Eva, false); await m.goto(B + `/n/${N.id}`); await ingles(m, false); await m.reload(); await ve(m, /Abogada de Pensilvania · verificada/); ok(true, 'verificada aunque esa persona no reciba citas'); recibe(Eva, true);
    sql(`update licenses set status = 'review' where id = ${lic}`); await dice(/En revisión: To’Latino todavía no la confirma/); await dice(/Under review: To’Latino has not confirmed it yet/, false); ok(true, 'en revisión: igual en las dos, y no dice «no declaró»');
    sql(`update licenses set status = 'withdrawn' where id = ${lic}`); await dice(/No declaró licencia/); ok(true, 'sin licencia: igual en las dos');

    console.log('── 5 · Quien repara no habla de trámites');
    tipo('repair'); await m.goto(B + `/n/${N.id}/tramite?s=${S1}`); await ve(m, 'Lo que necesitas'); ok(!(await hay(m, /trámite|A-number/i)), 'el primer paso no dice trámite ni A-number'); await m.screenshot({ path: CAP + 'psp-repara-m.png' });
    await ficha(m); await ve(m, 'Servicio CN'); ok(await hay(m, '60 MIN · PRECIO FIJO') === 1, 'el servicio dice «60 MIN · PRECIO FIJO», una vez cada cosa');
    const det = (o) => ({ det: { modo: 'oficina', k: 'cons', gov: 0, svc: { es: 'Servicio CN', en: 'Service CN' }, precio: { es: '$50', en: '$50' }, ...o } });
    const r = cita(N.id, Ana, 'pro', -60, { paso: 'hired', total: 5000, ...det({ legal: false }) }); await a.goto(B + `/cita/${r}`); await ve(a, /Tu trabajo está en manos de/); await a.getByRole('button', { name: 'Cerrar mi trabajo' }).first().click(); await ve(a, '¿Cerrar tu trabajo?'); ok(!(await hay(a, /trámite|expediente/i)), 'Tu cita habla de trabajo, sin trámite ni expediente');
    const l = cita(N.id, Ana, 'pro', -60, { paso: 'hired', total: 5000, ...det({ legal: true }) }); await a.goto(B + `/cita/${l}`); await ve(a, /Tu trámite está en manos de/); ok(true, 'y la de una oficina legal, de trámite');

    console.log('── 6 · Un total nuevo mientras lo miras');
    const TOT = idDe('totalMandar', 'acciones-total'), q = cita(N.id, Ana, 'pro', -60, { paso: 'consulted', total: 5000, ...det({ legal: true }) }), manda = (fee, ex) => accion(Dora.p, TOT, [N.id, q, { fee, gov: 0, hours: null, extras: ex }]);
    bien(await manda(10000, [{ es: 'Copia', cents: 1000 }]), 'manda V1'); await a.goto(B + `/cita/${q}`); await a.getByLabel('Copia').first().check(); await ve(a, '$110');
    await a.route('**/api/**', (z) => z.abort()); // sin señal en vivo: el toque es el que se entera
    bien(await manda(20000, [{ es: 'Traducción', cents: 7000 }]), 'manda V2'); await bot(a, 'Aceptar y contratar').first().click();
    await a.getByLabel('Traducción').first().waitFor(); ok(!(await a.getByLabel('Traducción').first().isChecked()) && (await hay(a, '$200')) > 0, 'se ve el nuevo sin recargar, y lo que marcó en el viejo no se marca en el nuevo');
    ok(sql(`select count(*) from written_totals w join operations o on o.id = w.operation_id where o.number = '${q}' and w.status = 'accepted'`) === '0', 'nada quedó aceptado'); await a.unroute('**/api/**');

    console.log('── 7 · «No puedo»');
    const np = cita(N.id, Ana, 'pro', 2880, { status: 'pending', ...det({ legal: true }) }); bien(await accion(Dora.p, idDe('citaResponder', 'acciones-citas'), [N.id, np, 'nopuedo', null, null]), 'no puedo');
    await a.goto(B + `/cita/${np}`); await ve(a, /no pudo tomar tu cita/); ok(!(await hay(a, /no tiene otra hora/)), 'dice que no pudo, sin afirmar que no hay otra hora');
    ok(!err.length, 'sin errores en el navegador' + (err.length ? ': ' + err.join(' | ') : '')); console.log('OK pro-se-puede');
  } finally { X.limpiar(); await br.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
