// Carril PAÍS (DG, 23 dic; docs/diseno/plan/todo-el-pais.md, pieza 4) · El Super Admin enseña lo de un lugar en la hora de ese lugar. Con Reading en la hora del
// Pacífico, una publicación de Reading sale tres horas antes y con su sigla; la de Hazleton, igual que siempre y sin sigla. Teléfono y escritorio, ES y EN.
// Precondición propia: la zona de Reading se cambia y vuelve a la suya al final, pase lo que pase; sus dos publicaciones quedan en «deleted».
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright'); const { execFileSync } = require('child_process');
const { entrarComo } = require('../lib/negocio-nuevo.cjs');
const B = ENT.B, LA = 'America/Los_Angeles', NY = 'America/New_York';
const sql = (q) => execFileSync('docker', ['exec', ENT.DB, 'psql', '-U', 'tolatino', '-d', 'tolatino', '-qAt', '-v', 'ON_ERROR_STOP=1', '-c', q]).toString().trim();
let n = 0; const ok = (x, m) => { if (!x) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
const hora = (iso, tz, en) => new Intl.DateTimeFormat(en ? 'en-US' : 'es-US', { timeZone: tz, day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(iso)).replace(/\./g, '').toUpperCase();
const llano = (s) => s.replace(/\s+/g, ' ').toUpperCase();
const TAG = `[paisadm${Date.now().toString(36)}]`;
const post = (c) => { const [id, at] = sql(`insert into com_posts (city_id, author_kind, author_user_id, kind, topic, body, lang) select '${c}', 'user', (select id from users where phone = '+15705550433'), 'pregunta', 'otro', 'Prueba de la hora de cada ciudad ${TAG}', 'es' returning id || '|' || to_char(created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`).split('\n')[0].split('|'); return { id, at }; };

(async () => {
  const tz0 = sql(`select timezone from cities where id = 'rdg'`), rdg = post('rdg'), hzl = post('hzl');
  ok(rdg.id && hzl.id, 'una publicación de Reading y otra de Hazleton');
  const b = await chromium.launch();
  try {
    sql(`update cities set timezone = '${LA}' where id = 'rdg'`);
    for (const [tam, v] of [['teléfono', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }], ['escritorio', { viewport: { width: 1360, height: 900 } }]]) {
      const c = await b.newContext(v), p = await c.newPage();
      await entrarComo(p, '5705550199');
      for (const lang of ['es', 'en']) {
        await c.addCookies([{ name: 'tl_lang', value: lang, url: B }]);
        const ver = async (id) => { await p.goto(`${B}/admin/contenido/hilo/${id}`); await p.waitForLoadState('networkidle'); return llano(await p.innerText('body')); };
        const r = await ver(rdg.id), en = lang === 'en';
        const sig = new Intl.DateTimeFormat('en-US', { timeZone: LA, timeZoneName: 'short' }).formatToParts(new Date(rdg.at)).find((x) => x.type === 'timeZoneName').value;
        ok(r.includes(llano(`${hora(rdg.at, LA, en)} ${sig}`)), `${tam}, ${lang}: la de Reading, en la hora del Pacífico y con su sigla (${sig})`);
        ok(!r.includes(llano(hora(rdg.at, NY, en))), `${tam}, ${lang}: y no en la del Este`);
        const h = await ver(hzl.id), t = llano(hora(hzl.at, NY, en));
        ok(h.includes(t) && !h.includes(`${t} E`), `${tam}, ${lang}: la de Hazleton, igual que siempre y sin sigla`);
      }
      await c.close();
    }
  } finally { sql(`update cities set timezone = '${tz0}' where id = 'rdg'`); sql(`update com_posts set status = 'deleted', deleted_at = now() where body like '%${TAG}'`); await b.close(); }
  ok(sql(`select timezone from cities where id = 'rdg'`) === tz0, 'Reading vuelve a su zona');
  console.log(`LISTO ${n} ✓`);
})().catch((e) => { console.error('FALLO', e.message); process.exit(1); });
