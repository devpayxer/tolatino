// 22 dic (CA-7a, porción P; plan docs/diseno/plan/ca7a.md, comprobaciones 1 y 2) · Lo que pide permiso, en la PANTALLA: la ficha, el enlace directo y la pantalla que se quedó abierta.
//   Con la licencia vigente el servicio sale y se reserva (la cita queda confirmada). Al pasar su fecha, sin que nadie toque nada más, deja de salir en la ficha, el enlace
//   directo a reservar devuelve a la ficha, y enviar desde una pantalla abierta antes lo rechaza el servidor. La cita confirmada sigue. Con la licencia al día vuelve a salir.
// La base queda como estaba (la regla, la licencia y el sugerido de la prueba se quitan al final). Uno por uno, sin pantalla: control-permisos-base.
// Uso: PRUEBAS_DB_CONT=… node pruebas/e2e/control-permisos.cjs (con el servidor de pruebas/servir/servir.sh)
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const { chromium } = require('playwright');
const B = ENT.B, BIZ = 'barberia-el-primo', CLIENTA = '5705550122', KIND = 'pa_prueba_epa', CLASE = 'certificacion_epa_608';
const CAP = process.env.PRUEBAS_CAPTURAS || path.join(ENT.S, 'cap'); fs.mkdirSync(CAP, { recursive: true });
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -At -v ON_ERROR_STOP=1`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const YO = `(select id from users where phone = '+1${CLIENTA}')`, KEL = `(select id from business_members where business_id = '${BIZ}' and display_name = 'Kelvin Rosario')`;
const FADE = `(select id from items where business_id = '${BIZ}' and module = 'svc' and name->>'es' = 'Fade' and removed_at is null)`;
const TP = `(select id from service_templates where control = 'permiso' and license_need = '${CLASE}' order by id limit 1)`;
const libera = () => sql(`update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now() where user_id = ${YO} and business_id = '${BIZ}' and status in ('pending', 'change_proposed', 'confirmed')`);
const quita = () => { libera(); sql(`update items set template_id = null where id = ${FADE}; update service_templates set status = 'off' where id = ${TP}; delete from license_rules where kind = '${KIND}'; delete from licenses where kind = '${KIND}'; delete from license_kind_categories where kind = '${KIND}'; delete from license_kinds where key = '${KIND}'`); };

(async () => {
  quita();
  const silla = sql(`select chair_auto || '|' || chair_deposit_cents from business_members where id = ${KEL}`).split('|');
  const b = await chromium.launch(); const err = [];
  try {
    sql(`update business_members set chair_auto = true, chair_deposit_cents = 0 where id = ${KEL}`);
    sql(`insert into license_kinds select (jsonb_populate_record(null::license_kinds, to_jsonb(k) || '{"key":"${KIND}","category_id":"NEG-BELL"}')).* from license_kinds k where not k.alcohol order by k.key limit 1;
      insert into license_rules (license_class, scope, kind) values ('${CLASE}', 'PA', '${KIND}'); update service_templates set status = 'on' where id = ${TP}; update items set template_id = ${TP} where id = ${FADE};
      insert into licenses (business_id, kind, title, number, status, checked_at, city_id, expires_on) select id, '${KIND}', '{"es":"Prueba","en":"Test"}', 'P-1', 'valid', now(), city_id, fecha_en_ciudad(city_id, now()) + 20 from businesses where id = '${BIZ}'`);
    const ctx = await b.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }), m = await ctx.newPage();
    m.on('pageerror', (e) => err.push(e.message));
    await m.goto(B + '/entrar'); sql(`delete from otp_codes where phone = '+1${CLIENTA}'`);
    const a = await api(m, '/api/cuenta/codigo', { telefono: CLIENTA }); await api(m, '/api/cuenta/verificar', { telefono: CLIENTA, codigo: a.codigoPrueba });
    const id = sql(`select ${FADE}`), kel = sql(`select ${KEL}`), enlace = `${B}/n/${BIZ}/cita?s=${id}&con=${kel}`;
    const bk = (p) => p.locator('[data-screen-label="APP-NEG-BOOKING · móvil"]'), barra = (p) => p.locator('[data-screen-label="Booking · barra"]');
    const ficha = async (p) => { await p.goto(`${B}/n/${BIZ}?tab=svc`); const t = p.locator('[data-screen-label="Ficha · servicios"]'); await t.waitFor(); return (await t.innerText()).split('\n').some((x) => x.trim() === 'Fade'); };
    // Hasta «Revisa y envía», en la primera hora libre de un día.
    const hastaEnviar = async (p, dia) => {
      await p.goto(enlace); await bk(p).getByText('DÍA', { exact: true }).waitFor();
      const hora = bk(p).getByRole('radio', { name: /^\d{1,2}:\d{2} [AP]M$/, disabled: false }); let hay = false;
      for (let d = dia; d < dia + 5 && !hay; d++) { await bk(p).getByRole('radio', { name: /^(LUN|MAR|MIÉ|JUE|VIE|SÁB|DOM) / }).nth(d).click(); hay = await hora.first().waitFor({ timeout: 4000 }).then(() => true, () => false); }
      await hora.first().click(); await barra(p).getByRole('button', { name: 'Continuar' }).click(); await bk(p).getByText('¿PARA QUIÉN ES?').waitFor();
      await barra(p).getByRole('button', { name: 'Continuar' }).click(); await bk(p).getByText('ANTES DE ENVIAR').waitFor();
    };
    const mandar = (p) => barra(p).getByRole('button', { name: /^(Enviar|Confirmar|Reservar)/ }).click();

    ok(await ficha(m), 'con la licencia vigente, el servicio sale en la ficha'); await m.screenshot({ path: path.join(CAP, 'control-1-con-permiso.png') });
    await hastaEnviar(m, 1); await mandar(m); await m.waitForURL(/\/cita\/C-\d+$/);
    const num = m.url().split('/').pop();
    ok(sql(`select status from operations where number = '${num}'`) === 'confirmed', `y se reserva: ${num} queda confirmada`);
    // Otra pantalla queda abierta en «Revisa y envía» mientras la licencia todavía vale.
    const vieja = await ctx.newPage(); await hastaEnviar(vieja, 3);
    const citas = () => Number(sql(`select count(*) from operations where user_id = ${YO} and business_id = '${BIZ}'`)), antes = citas();

    // Pasa la fecha: la licencia sigue «valid», nadie corre nada ni toca el artículo.
    sql(`update licenses set expires_on = fecha_en_ciudad(city_id, now()) - 1, checked_at = now() where kind = '${KIND}'`);
    ok(!(await ficha(m)), 'pasada la fecha, deja de salir en la ficha'); await m.screenshot({ path: path.join(CAP, 'control-2-sin-permiso.png') });
    await m.goto(enlace); await m.waitForURL((u) => !u.pathname.endsWith('/cita'));
    ok(new URL(m.url()).pathname === `/n/${BIZ}`, 'el enlace directo a reservar devuelve a la ficha');
    await mandar(vieja); const no = bk(vieja).getByRole('alert').filter({ hasText: /\S/ }).first(); await no.waitFor({ timeout: 15000 }); const dijo = (await no.innerText()).trim(); await no.scrollIntoViewIfNeeded();
    ok(!/\/cita\/C-/.test(vieja.url()) && citas() === antes, `enviar desde la pantalla abierta antes: el servidor lo rechaza y no hay cita (${dijo})`);
    await vieja.screenshot({ path: path.join(CAP, 'control-3-rechazo.png') });
    await m.goto(`${B}/cita/${num}`); await m.getByText('Fade').first().waitFor();
    ok(sql(`select status from operations where number = '${num}'`) === 'confirmed', 'la cita confirmada sigue, y el cliente la ve'); await m.screenshot({ path: path.join(CAP, 'control-4-cita-sigue.png') });

    // El equipo verifica la renovada: vuelve a salir sola.
    sql(`update licenses set expires_on = fecha_en_ciudad(city_id, now()) + 365, checked_at = now() + interval '1 second' where kind = '${KIND}'`);
    ok(await ficha(m), 'con la renovada, vuelve a salir sin tocar el artículo');
    ok(!err.length, `sin errores de página${err.length ? `: ${err[0]}` : ''}`);
    console.log('CONTROL-PERMISOS en verde');
  } finally { quita(); sql(`update business_members set chair_auto = ${silla[0] === 'true'}, chair_deposit_cents = ${Number(silla[1]) || 0} where id = ${KEL}`); await b.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
