// Seguridad · S-97 · El aviso de un mensaje en una categoría con aviso neutro (lib/aviso-neutro.ts): a los dos lados, en los dos idiomas, y lo que sale al teléfono. Con otra
// categoría, el aviso sigue como siempre.   Uso: node pruebas/e2e/aviso-neutro.cjs   (base y app arriba). Con personas propias, que se quitan al final.
const ENT = require('../lib/entorno.cjs');
const { cargar } = require('../lib/ts-servidor.cjs');
const { chromium, devices } = require('playwright'); const { execSync } = require('child_process');
const B = ENT.B, S = 'centro-medico-quisqueya', { telLibre } = require('../lib/negocio-nuevo.cjs'), DUENO = '5705550244', DICE = 'zapato verde';
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -qAt -v ON_ERROR_STOP=1`, { input: q }).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql('delete from otp_codes'); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const visE = async (l) => { for (let i = 0; i < 60; i++) { const n = await l.count(); for (let k = 0; k < n; k++) if (await l.nth(k).isVisible()) return l.nth(k); await new Promise((r) => setTimeout(r, 250)); } throw new Error('no visible: ' + l); };
const espera = async (f, ms = 12000) => { const t = Date.now(); while (Date.now() - t < ms) { const x = await f(); if (x) return x; await new Promise((r) => setTimeout(r, 250)); } return ''; };

(async () => {
  const tel = telLibre(), U = sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ('+1${tel}', now(), 'Zoraida', 'Prueba', 'hzl', 'en', true) returning id`);
  const OTRO = sql(`select b.id from businesses b join business_members m on m.business_id = b.id and m.kind = 'owner' and m.status = 'active' where b.category_id = 'NEG-HOGAR' and b.city_id = 'hzl' and b.status = 'active' order by b.id limit 1`);
  const C0 = sql(`select coalesce(string_agg(business_id, ','), '') from compa_business_settings where enabled and business_id in ('${S}', '${OTRO}')`).split(',').filter(Boolean);
  sql(`update compa_business_settings set enabled = false where business_id in ('${S}', '${OTRO}')`);
  const hilo = (n) => sql(`select id from chat_threads where user_id = '${U}' and business_id = '${n}'`);
  const ultimo = (n, para) => sql(`select tpl || '|' || title || '|' || body from notifications where ref_kind = 'chat' and ref_id = '${hilo(n)}' and user_id ${para === 'ella' ? '=' : '<>'} '${U}' order by id desc limit 1`);
  const b = await chromium.launch(), err = [], abre = async (t, o) => { const p = await (await b.newContext(o)).newPage(); await entrar(p, t); p.on('pageerror', (e) => err.push(e.message)); return p; };
  try {
    const m = await abre(tel, { ...devices['iPhone 13'], viewport: { width: 390, height: 844 } });
    const escribe = async (n) => { await m.goto(B + `/cuenta/mensajes/${n}`); await (await visE(m.getByPlaceholder(/^(Escribe a|Write to) /))).fill(`Hola, ${DICE}`); await (await visE(m.getByRole('button', { name: /^(Enviar|Send)$/ }))).click(); await visE(m.getByText(`Hola, ${DICE}`)); };
    const limpio = (t) => /To['’]Latino/.test(t) && !new RegExp(`${DICE}|Zoraida|Quisqueya|m[eé]dic|\\{`, 'i').test(t);
    console.log('A · Al negocio');
    await escribe(S); let a = await espera(() => ultimo(S, 'negocio')); console.log('   ', a);
    ok(/^biz_(msg_neutro|sal_msg)\|/.test(a) && limpio(a), 'el aviso del negocio es el neutro');
    console.log('B · A la persona');
    const d = await abre(DUENO, { viewport: { width: 1440, height: 900 } }); await d.goto(B + `/panel/${S}/mensajes?det=msg:${hilo(S)}`); await visE(d.getByText(`Hola, ${DICE}`));
    await (await visE(d.locator('textarea, input[placeholder]:not([type=search])').last())).fill(`Claro, ${DICE}`); await (await visE(d.getByRole('button', { name: 'Enviar', exact: true }))).click();
    a = await espera(() => ultimo(S, 'ella')); console.log('   ', a);
    ok(/^(msg_user_neutro|sal_msg)\|/.test(a) && limpio(a) && /You have a (new )?message/.test(a), 'el de la persona es el neutro, en su idioma');
    ok(await espera(() => sql(`select 1 from chat_messages where thread_id = ${hilo(S)} and body = 'Claro, ${DICE}'`)) === '1', 'y el mensaje llega igual a la conversación');
    console.log('C · Otra categoría');
    await escribe(OTRO); a = await espera(() => ultimo(OTRO, 'negocio')); ok(a.startsWith('biz_msg|') && a.includes(DICE) && a.includes('Zoraida'), 'sigue diciendo quién y qué');
    console.log('D · La regla');
    const N = async (q) => cargar('apps/web/lib/aviso-neutro.ts', { './db': { db: () => ({ query: q }) } });
    let r = await N(async () => ({ rows: [{ c: 'NEG-SALUD' }] })); const t = await r.neutroDe('compa_te_paso', S); ok(t?.tpl === 'biz_msg_neutro' && t.sinSms === true, 'lo que El Compa le pasa al negocio, también, y sin SMS');
    r = await N(async () => { throw new Error('sin base'); }); ok((await r.neutroDe('biz_msg', S))?.tpl === 'biz_msg_neutro' && (await r.neutroDe('msg_user', null))?.tpl === 'msg_user_neutro', 'si no se sabe de quién es, el neutro');
    ok(await r.neutroDe('pro_d20', null) === null, 'los demás avisos no cambian');
    ok(err.length === 0, `sin errores en la página: ${err.join(' | ')}`);
    console.log('OK');
  } catch (e) { console.error(String(e.stack || e).slice(0, 900)); process.exitCode = 1; } finally {
    await b.close(); const H = `(select id from chat_threads where user_id = '${U}')`;
    sql(`set session_replication_role = replica; delete from notifications where ref_kind = 'chat' and ref_id in (select id::text from chat_threads where user_id = '${U}'); delete from chat_messages where thread_id in ${H}; delete from chat_threads where user_id = '${U}'; set session_replication_role = origin;
      ${C0.length ? `update compa_business_settings set enabled = true where business_id in ('${C0.join("','")}');` : ''}`);
  }
})();
