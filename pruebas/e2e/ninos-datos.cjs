// 24 dic (Niños y Deporte · Ni-1; docs/diseno/plan/ninos-1-datos.md) · Los datos de un menor, de punta a punta: la app servida (navegador) y el servidor real cargado aparte sobre la base local.
//   1. la cita para un niño: el tutor lo confirma, sus datos van cifrados y no a la operación; el cliente y el negocio la ven igual; cambiar la hora no los toca;
//   2. las citas de antes pasan a su sitio; el borrado a su plazo; la que nadie cerró; «borrar ya»;   3. «¿Sigue viniendo?»: pregunta una vez, el «sí», el cierre y su cupo, carreras;
//   4. su copia: la suya lo trae, la del equipo no;   5. quién miró: queda en la auditoría antes de enseñarlo y se ve en Sistema;   6. la reseña no lleva su nombre.
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright');
const { cargarApp } = require('../lib/ts-servidor.cjs'); const { sql, telLibre, entrarComo } = require('../lib/negocio-nuevo.cjs');
process.env.DATABASE_URL = ENT.DBURL; process.env.AUTH_SECRET = process.env.AUTH_SECRET || ENT.AUTH_SECRET || 'solo-pruebas-solo-pruebas-solo-pruebas';
const B = ENT.B, OUT = ENT.S + '/cap/', BAR = 'barberia-el-primo', DUENO = '5705550166', NIN = 'guarderia-mis-angelitos', AFT = 'after-school-estrellas', ADM = '5705550199';
let mal = 0; const ok = (c, m) => { if (!c) mal++; console.log(c ? '  ✓' : '  ✗ ASSERT', m); };
const uno = (q) => sql(q).split('\n')[0], uid = (t) => uno(`select id from users where phone = '+1${t}'`);
const espera = async (f, ms = 12000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await new Promise((r) => setTimeout(r, 250)); } return false; };
const vis = async (l) => { const n = await l.count(); for (let i = 0; i < n; i++) if (await l.nth(i).isVisible()) return l.nth(i); return null; };
const clic = async (l) => { let x; await espera(async () => (x = await vis(l))); if (!x) throw new Error('no visible: ' + l); await x.click(); };
const texto = async (p) => (await p.locator('body').innerText()).replace(/\s+/g, ' ');
const dice = (p, re) => espera(async () => re.test(await texto(p)));
let equipoMira = false; const VISTA = { soloLectura: () => equipoMira, marcarSoloLectura: () => { equipoMira = true; } };
const APP = (rel) => cargarApp(rel, { './vista-equipo': VISTA, 'apps/web/lib/vista-equipo.ts': VISTA });
const det = (n) => JSON.parse(uno(`select details from operations where number = '${n}'`)), nota = (n) => uno(`select coalesce(customer_note, '') from operations where number = '${n}'`);
const cif = (n) => uno(`select (p.note_enc is not null)::text from op_private p join operations o on o.id = p.operation_id where o.number = '${n}' and p.reason = 'nino'`);

(async () => {
  const P = APP('apps/web/lib/ninos-privado.ts'), S = APP('apps/web/lib/ninos-sigue.ts'), X = APP('apps/web/lib/datos/exportar.ts'), CI = APP('apps/web/lib/citas.ts'), CP = APP('apps/web/lib/citas-panel.ts');
  const b = await chromium.launch(), err = [];
  const ctx = async (w = 390, lang) => { const c = await b.newContext({ viewport: { width: w, height: w > 600 ? 900 : 844 }, deviceScaleFactor: 2 }); if (lang) await c.addCookies([{ name: 'tl_lang', value: lang, url: B }]); const p = await c.newPage(); p.on('pageerror', (e) => err.push(e.message)); return p; };
  const hechas = []; // lo que creó la prueba, para cerrarlo al final
  const TEL = telLibre(), cli = await ctx(); await entrarComo(cli, TEL, { nombre: 'Marisol' }); const U = uid(TEL), OTRA = uno(`insert into users (phone, phone_verified_at, first_name, home_city_id, is_test) values ('+1${telLibre()}', now(), 'Otra', 'hzl', true) returning id`);
  const con = uno(`select id from business_members where business_id = '${BAR}' and kind = 'renter' and status = 'active' order by display_name limit 1`), SV = uno(`select id from items where business_id = '${BAR}' and name->>'es' = 'Corte clásico' and removed_at is null`);
  const G = uno(`select id from class_groups where business_id = '${AFT}' order by id limit 1`), cupo0 = uno(`select seats_booked from class_groups where id = ${G}`);
  try {
    console.log('1 · La cita para un niño');
    await cli.goto(`${B}/n/${BAR}/cita?s=${SV}&con=${con}`);
    const bk = cli.locator('[data-screen-label="APP-NEG-BOOKING · móvil"]'), barra = cli.locator('[data-screen-label="Booking · barra"]'), hora = bk.getByRole('radio', { name: /^\d{1,2}:\d\d/, disabled: false }), dias = bk.getByRole('radio', { name: /^(LUN|MAR|MIÉ|JUE|VIE|SÁB|DOM) / });
    await dias.first().waitFor(); for (let i = 2; i < 9 && !(await hora.count()); i++) { await dias.nth(i).click(); await cli.waitForTimeout(900); }
    await hora.last().click(); await barra.getByRole('button', { name: 'Continuar' }).click();
    await clic(bk.getByRole('radio', { name: /Para un niño, niña o adolescente/ })); ok(/18 años o más · tú recibes los avisos/i.test(await texto(cli)), '«otra persona» dice que es de 18 o más');
    await (await vis(cli.locator('#cita-nombre'))).fill('Tobías'); await clic(bk.getByText('13–17 años')); await (await vis(cli.locator('#cita-nota'))).fill('Corto a los lados');
    ok(await barra.getByRole('button', { name: 'Continuar' }).isDisabled(), 'sin la casilla no se puede seguir'); await clic(bk.getByRole('checkbox', { name: /mamá, papá o tutor legal/ }));
    await cli.screenshot({ path: OUT + 'nd-cita-tutor-m.png', fullPage: true });
    await barra.getByRole('button', { name: 'Continuar' }).click(); await clic(barra.getByRole('button', { name: /Enviar solicitud|Confirmar cita/ })); await cli.waitForURL(/\/cita\/C-\d+/, { timeout: 20000 });
    const C1 = cli.url().match(/C-\d+/)[0]; hechas.push(C1); const d1 = det(C1);
    ok(!/Tobías|13–17|Corto a los lados/.test(JSON.stringify(d1) + nota(C1)) && !('nombre' in d1) && !('edad' in d1), `${C1}: la operación no lleva nombre, edad ni nota`); ok(cif(C1) === 'true' && d1.guardian_v === '1' && !!d1.guardian_at, 'van cifrados aparte y queda quién lo declaró y cuándo');
    ok(await dice(cli, /Tobías · 13–17 años/), 'el cliente ve su cita con el nombre y la edad'); await cli.screenshot({ path: OUT + 'nd-cita-cliente-m.png', fullPage: true });
    // Lo que nunca entra, dicho por el servidor.
    const base = { svc: SV, opts: {}, adds: [], con, i: 5, m: 600, para: 'kid', nombre: 'Tobías', edad: '8–12', tutor: true, tutorV: '1', pm: null }, pide = (o) => CI.enviarCita(U, BAR, { ...base, clave: crypto.randomUUID(), ...o }, 'local');
    for (const [o, re, que] of [[{ tutor: undefined, tutorV: undefined }, /tutor legal/, 'sin la casilla del tutor'], [{ tutorV: '0' }, /recarga/, 'con otra versión del texto'], [{ edad: '30' }, /edad/, 'sin una edad de la lista'], [{ nombre: 'Tobías 7' }, /nombre de pila/, 'con algo más que el nombre de pila'], [{ nota: 'nació el 12/03/2019' }, /fechas de nacimiento/, 'con la fecha de nacimiento']]) {
      const r = await pide(o); ok(!r.ok && re.test(r.msg.es), `${que}: no (${r.ok ? 'entró ' + r.numero : r.msg.es})`); if (r.ok) hechas.push(r.numero); }
    // 5 · Quién miró: la fila queda antes de enseñar nada.
    const D = uid(DUENO), vistas = (n) => Number(uno(`select count(*) from audit_entries where target_id = '${n}' and action in ('cita.ver_nino', 'insc.ver_nino') and actor_id = '${D}'`));
    const neg = await ctx(1360); await entrarComo(neg, DUENO); await neg.goto(`${B}/panel/${BAR}/hoy?det=cita:${C1}`); ok(await dice(neg, /Tobías · 13–17 años \(la pidió Marisol P\.\)/) && /Corto a los lados/.test(await texto(neg)), 'el negocio la ve completa en su detalle'); await neg.screenshot({ path: OUT + 'nd-panel-d.png' });
    const v0 = vistas(C1); ok(v0 >= 1, `y queda quién la vio (${v0})`);
    await CP.citaPanel(BAR, C1, D); ok(vistas(C1) === v0 + 1, 'una vista, una fila'); equipoMira = true; const vm = await CP.citaPanel(BAR, C1, D); equipoMira = false; ok(!vm.nombre && !/Corto/.test(vm.nota ?? '') && vistas(C1) === v0 + 1, 'en «Ver como» del equipo no se abre ni se anota como vista del negocio');
    let cayo = false; try { await P.leerNino(uno(`select id from operations where number = '${C1}'`), { get negocio() { return BAR; }, get actor() { throw new Error('auditoría caída'); } }); } catch { cayo = true; } ok(cayo, 'si no se pudo anotar, no se enseña');
    ok(/ninguna|null/.test(String(await P.leerNino(uno(`select id from operations where number = '${C1}'`), { negocio: 'salon-glamour', actor: D }))), 'otro negocio no la lee'); ok(await P.leerNino(uno(`select id from operations where number = '${C1}'`), { usuario: OTRA }) === null, 'otra persona tampoco');
    // Cambiar la hora no vuelve a pedir los datos ni los toca.
    const e0 = uno(`select encode(note_enc, 'hex') from op_private p join operations o on o.id = p.operation_id where o.number = '${C1}'`), libre = await CI.enviarCita(U, BAR, { ...base, nombre: '', tutor: undefined, tutorV: undefined, i: det(C1).i ?? 6, m: 660, clave: crypto.randomUUID(), cambiar: C1 }, 'local');
    ok(libre.ok || !/nombre|tutor/i.test(libre.msg.es), `cambiar la hora no pide otra vez sus datos (${libre.ok ? 'cambiada' : libre.msg.es})`); ok(uno(`select encode(note_enc, 'hex') from op_private p join operations o on o.id = p.operation_id where o.number = '${C1}'`) === e0, 'y siguen iguales');

    console.log('2 · Las de antes, el borrado y «borrar ya»');
    const cita = (o) => { const n = uno(`insert into operations (number, kind, city_id, business_id, user_id, status, scheduled_at, duration_min, details, customer_note, customer_answers, subtotal_cents, total_cents, deposit_cents, pay_mode, client_key, is_test, sent_at, confirmed_at, done_at, updated_at)
      values ('C-' || nextval('operations_appt_seq'), 'appointment', 'hzl', '${BAR}', '${U}', '${o.st}', now() - interval '${o.hace} days', 30, '${JSON.stringify({ svc: { es: 'Corte', en: 'Cut' }, para: 'kid', nombre: 'Tobías', edad: '4–7' })}'::jsonb, 'nota vieja', '[{"q":{"es":"¿Algo que sepamos?","en":"Anything?"},"a":"Tobías es alérgico"}]'::jsonb, 0, 0, 0, 'local', gen_random_uuid(), true, now() - interval '${o.hace + 1} days', now() - interval '${o.hace + 1} days', ${o.st === 'done' ? `now() - interval '${o.hace} days'` : 'null'}, now() - interval '${o.hace} days') returning number`); hechas.push(n); return n; };
    const V = { viva: cita({ st: 'confirmed', hace: -3 }), r29: cita({ st: 'done', hace: 29 }), r31: cita({ st: 'done', hace: 31 }), n59: cita({ st: 'confirmed', hace: 59 }), n61: cita({ st: 'confirmed', hace: 61 }) };
    for (const _ of [1, 2]) { await P.cifrarCitasDeNinos(); await P.purgarNinos(); }
    for (const [k, n] of Object.entries(V)) ok(!/Tobías|4–7/.test(JSON.stringify(det(n))) && nota(n) === '' && uno(`select (customer_answers is null)::text from operations where number = '${n}'`) === 'true', `${k}: ya no lleva nada en claro`);
    ok(cif(V.viva) === 'true' && cif(V.r29) === 'true' && cif(V.n59) === 'true', 'la viva, la de hace 29 días y la sin cerrar de hace 59 conservan lo suyo cifrado'); ok(cif(V.r31) !== 'true' && cif(V.n61) === 'false', 'la terminada hace 31 días y la que nadie cerró en 61 quedan vacías');
    const n29 = await P.leerNino(uno(`select id from operations where number = '${V.r29}'`), { usuario: U }); ok(n29?.nombre === 'Tobías' && n29.rango === '4–7' && n29.nota === 'nota vieja' && n29.resp?.[0]?.a === 'Tobías es alérgico', 'lo que se movió no perdió nada');
    ok(!(await P.borrarNinoYa(U, V.viva)).ok, 'borrar ya: una viva, no'); ok(!(await P.borrarNinoYa(OTRA, V.r29)).ok && cif(V.r29) === 'true', 'borrar ya: la de otra persona, no');
    await cli.goto(`${B}/cita/${V.r29}`); await clic(cli.getByRole('button', { name: 'Borrar los datos de mi niño' })); await cli.screenshot({ path: OUT + 'nd-borrar-m.png', fullPage: true }); await clic(cli.getByRole('button', { name: 'Sí, borrar' }));
    ok(await espera(async () => cif(V.r29) === 'false'), 'desde Tu cita se borra'); ok(await espera(async () => !(await vis(cli.locator('[data-pieza="borrar-nino"]')))) && /Tu hijo o hija/.test(await texto(cli)), 'y la cita ya no dice su nombre ni ofrece borrarlo');

    console.log('3 · «¿Sigue viniendo?»');
    const enc = async (n, nombre) => { const { cifrar } = APP('apps/web/lib/cifrado.ts'); sql(`insert into op_private (operation_id, reason, note_enc) select id, 'nino', decode('${cifrar(JSON.stringify({ nombre, edad: 7, grado: null, escuela: null, nota: null })).toString('hex')}', 'hex') from operations where number = '${n}'`); };
    const insc = async (hace, extra = {}, st = 'started') => { const n = uno(`insert into operations (number, kind, city_id, business_id, user_id, status, status_detail, details, subtotal_cents, total_cents, deposit_cents, pay_mode, client_key, is_test, sent_at, confirmed_at)
      values ('I-' || nextval('insc_seq'), 'enrollment', 'hzl', '${AFT}', '${U}', 'confirmed', '${st}', '${JSON.stringify({ rubro: 'ninos', k: 'mes', for: 'hijo', svc: { es: 'After school', en: 'After school' }, group: { es: 'Tarde', en: 'Afternoon' }, group_id: Number(G), price_cents: 9000, mat_cents: 0, dows: [], ...extra })}'::jsonb, 0, 0, 0, 'local', gen_random_uuid(), true, now() - interval '${hace + 1} days', now() - interval '${hace} days') returning number`); hechas.push(n); await enc(n, 'Tobías'); return n; };
    const f = (dias) => uno(`select (current_date - ${dias})::text`), q = (n) => !!det(n).sigue_q, avisos = (t) => Number(uno(`select count(*) from notifications where user_id = '${U}' and title = '${t}'`));
    const I = { toca: await insc(91), no89: await insc(89), empezoTarde: await insc(91, { starts_on: f(10) }), contrato: await insc(91, { contract_m: 6 }), baja: await insc(91, {}, 'cancel_req'), semanaFin: await insc(91, { k: 'semana', ends_on: f(-20) }), semana: await insc(91, { k: 'semana' }), adulto: await insc(91, { for: 'yo' }) };
    sql(`update class_groups set seats_booked = 5 where id = ${G}`); const cupos = () => Number(uno(`select seats_booked from class_groups where id = ${G}`)), a0 = avisos('¿Sigue tu inscripción?');
    await Promise.all([S.barrerSigue(), S.barrerSigue()]); await S.barrerSigue();
    ok(q(I.toca) && q(I.semana), 'a los 90 días se pregunta (mensual y semana sin fin)'); ok(!q(I.no89) && !q(I.empezoTarde) && !q(I.contrato) && !q(I.baja) && !q(I.semanaFin) && !q(I.adulto), 'no se pregunta: a los 89, si empezó hace poco, con contrato, con la baja pedida, con fecha de fin ni a un adulto');
    ok(avisos('¿Sigue tu inscripción?') - a0 === 2, `tres pasadas, un aviso por inscripción (${avisos('¿Sigue tu inscripción?') - a0})`); ok(!/Tobías|After|Estrellas|niñ/i.test(uno(`select string_agg(title || body, ' ') from notifications where user_id = '${U}' and title = '¿Sigue tu inscripción?'`)), 'el aviso no dice de quién ni de qué');
    await cli.goto(`${B}/insc/${I.toca}`); ok(await dice(cli, /¿Sigue viniendo\? Si nadie contesta antes del/), 'la familia lo ve en su inscripción'); await cli.screenshot({ path: OUT + 'nd-sigue-m.png', fullPage: true });
    ok(!(await S.sigueViniendo({ usuario: OTRA }, I.toca)).ok && !(await S.sigueViniendo({ negocio: NIN, actor: D }, I.toca)).ok && q(I.toca), 'ni otra persona ni otro lugar contestan por ella');
    await clic(cli.getByRole('button', { name: 'Sí, sigue viniendo' })); ok(await espera(async () => !q(I.toca)) && !!det(I.toca).sigue_at, 'un toque y cuenta de nuevo'); await S.barrerSigue(); ok(!q(I.toca), 'y no se vuelve a preguntar');
    ok(!(await S.sigueViniendo({ usuario: U }, I.toca)).ok, 'el segundo «sí» no hace nada'); ok((await S.sigueViniendo({ negocio: AFT, actor: D }, I.semana)).ok, 'el lugar también contesta');
    const del = await insc(200, { neutro: true }), nNeg = (n) => Number(uno(`select count(*) from notifications where title like '%solicitud ${n}%'`)); sql(`update operations set business_id = '${NIN}' where number = '${del}'`); await S.barrerSigue(); ok(q(del) && await espera(async () => nNeg(del) > 0), `una inscripción delicada también avisa al lugar, en su forma neutra (${nNeg(del)})`);
    const vence = await insc(200); await S.barrerSigue(); sql(`update operations set details = details || jsonb_build_object('sigue_q', now() - interval '31 days') where number = '${vence}'`); const c0 = cupos();
    await Promise.all([S.barrerSigue(), S.barrerSigue(), S.barrerSigue()]); ok(uno(`select status || '|' || status_detail || '|' || (done_at is not null)::text from operations where number = '${vence}'`) === 'done|no_respondio|true', 'sin respuesta en 30 días se cierra sola'); ok(cupos() === c0 - 1, `y devuelve un cupo, no más (${c0} → ${cupos()})`);
    ok(cif(vence) === 'true' && avisos('Tu inscripción se cerró') === 1, 'avisa una vez; sus datos se borran a su plazo'); await cli.goto(`${B}/insc/${vence}`); ok(await dice(cli, /Se cerró sola/), 'la familia ve por qué se cerró'); await cli.screenshot({ path: OUT + 'nd-cerrada-m.png', fullPage: true });
    const carr = await insc(200); await S.barrerSigue(); sql(`update operations set details = details || jsonb_build_object('sigue_q', now() - interval '31 days') where number = '${carr}'`); const c1 = cupos(), [si] = await Promise.all([S.sigueViniendo({ usuario: U }, carr), S.barrerSigue()]), fin = uno(`select status from operations where number = '${carr}'`);
    ok(si.ok ? fin === 'confirmed' && cupos() === c1 : fin === 'done' && cupos() === c1 - 1, `el «sí» y el cierre a la vez: gana uno solo (${fin})`);

    console.log('4 · Su copia');
    const Q = await X.datosDeCuenta(U), E = X.paraElEquipo(Q), pr = Q.find((z) => z.nombre === 'datos_privados_que_escribiste');
    ok(!!pr && !E.some((z) => z.nombre === pr.nombre), 'la suya trae lo privado; la que arma el equipo, ni la parte');
    const zip = async (Z) => { const { zip } = await X.armarZip(Z, false); return Object.entries(require('../lib/zip.cjs').leerZip(zip)).map(([k, v]) => `${k}\n${v}`).join('\n'); }, mio = await zip(Q), suyo = await zip(E);
    ok(/datos_privados_que_escribiste/.test(mio) && /Tobías/.test(mio) && /13–17/.test(mio), 'abierto y legible en su archivo'); ok(!/Tobías|datos_privados/.test(suyo), 'y nada en el que arma el equipo');
    ok((await P.privadoDe(OTRA)).length === 0, 'ni en el de otra persona');

    console.log('6 · La reseña'); sql(`update operations set status = 'done', done_at = now() where number = '${C1}'`);
    const R = APP('apps/web/lib/resenas.ts'), r = await R.guardarResena(U, { negocio: BAR, stars: 5, estrellas: 5, body: 'A Tobías le quedó muy bien el corte, gracias.', texto: 'A Tobías le quedó muy bien el corte, gracias.', numero: C1, pedido: C1, lang: 'es' }).catch((e) => ({ ok: false, msg: { es: String(e) } })); ok(!r.ok && /nombre de tu niño/.test(r.msg.es), `no lleva su nombre (${r.ok ? 'entró' : r.msg.es})`);

    console.log('5 · Sistema › Quién vio datos de un menor');
    for (const [w, lang, x] of [[390, null, 'm'], [1360, 'en', 'd']]) { const a = await ctx(w, lang); await entrarComo(a, ADM); await a.goto(`${B}/admin/sistema`); const z = a.locator('[data-pieza="vistas-menores"]'); await z.waitFor({ timeout: 20000 }); const t = await z.innerText(); ok(t.includes(C1) && (lang ? /Saw the data in an appointment/i : /Vio los datos en una cita/i).test(t) && !/Tobías/.test(t), `${x}: dice quién y qué cita, nada del niño`); await z.scrollIntoViewIfNeeded(); await a.screenshot({ path: OUT + `nd-sistema-${x}.png` }); }
    ok(!err.length, `sin errores de página ${err.join(' · ').slice(0, 200)}`);
  } finally {
    await b.close(); sql(`update class_groups set seats_booked = ${cupo0} where id = ${G}`);
    if (hechas.length) sql(`update op_private set note_enc = null, purge_at = now() where operation_id in (select id from operations where number in (${hechas.map((n) => `'${n}'`).join(',')})); update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now() where number in (${hechas.map((n) => `'${n}'`).join(',')}) and status in ('pending', 'confirmed', 'change_proposed')`);
  }
  console.log(mal ? `✗ ${mal} mal` : '✓ ninos-datos'); process.exit(mal ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
