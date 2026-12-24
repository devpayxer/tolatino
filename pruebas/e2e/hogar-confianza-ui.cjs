// 23 dic (Hogar H-3) · Tu página › Confianza y garantía, en teléfono y computadora: escribir la garantía, declarar el seguro, dejar de declararlo, y lo que ve quien no es de Hogar.
// Capturas en docs/capturas/hogar/ (PRUEBAS_CAPTURAS cambia el destino). Al terminar, el negocio queda como estaba.
// Uso: node pruebas/e2e/hogar-confianza-ui.cjs (con el servidor de pruebas/servir/servir.sh)
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const { chromium } = require('playwright');
const B = ENT.B, DUENO = '5705550222', NEG = 'plomeria-rodriguez';
const CAP = process.env.PRUEBAS_CAPTURAS || path.join(ENT.RAIZ, 'docs', 'capturas', 'hogar'); fs.mkdirSync(CAP, { recursive: true });
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -At -v ON_ERROR_STOP=1`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql(`delete from otp_codes where phone = '+1${tel}'`); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
const espera = async (f, ms = 12000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await new Promise((r) => setTimeout(r, 200)); } return false; };
const texto = async (p) => (await p.innerText('body')).replace(/\s+/g, ' ');
const contiene = (p, t) => espera(async () => (await texto(p)).includes(t));
const limpia = () => sql(`delete from business_declarations where business_id = '${NEG}'; delete from work_warranties where business_id = '${NEG}'`);
const DISP = [['tel', { viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }], ['esc', { viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 }]];

(async () => {
  const subs = sql(`select array_to_json(subcategory_ids) from businesses where id = '${NEG}'`), nav = await chromium.launch();
  try {
    sql(`update businesses set subcategory_ids = array['NEG-HOGAR-02','NEG-HOGAR-01','NEG-HOGAR-03'] where id = '${NEG}'`);
    for (const [d, o] of DISP) {
      limpia(); const desde = sql('select coalesce(max(id), 0) from audit_entries'); // la auditoría solo se agrega: se cuenta desde aquí
      const ctx = await nav.newContext(o), p = await ctx.newPage(); const foto = (n) => p.screenshot({ path: path.join(CAP, `confianza-${d}-${n}.png`), fullPage: true });
      await entrar(p, DUENO);
      await p.goto(`${B}/panel/${NEG}`); ok(await contiene(p, 'Falta tu garantía'), `${d}: Tu página dice que falta la garantía`);
      await p.goto(`${B}/panel/${NEG}/pagina/conf`); ok(await contiene(p, 'GARANTÍA DE TU TRABAJO') && await contiene(p, 'SIN DECLARAR'), `${d}: abre Confianza y garantía`); await foto('1-vacia');
      await p.getByText('1 año', { exact: true }).click(); await p.getByText('Los materiales que puso el negocio', { exact: true }).click(); await p.getByText('Mal uso o golpes', { exact: true }).click();
      ok(await contiene(p, '1 año. Cubre la mano de obra y los materiales que puso el negocio. No cubre mal uso o golpes.'), `${d}: enseña cómo lo lee el cliente`);
      await p.getByText('Guardar garantía', { exact: true }).click(); ok(await espera(() => sql(`select months || ':' || array_to_string(covers, ',') from work_warranties where business_id = '${NEG}' and status = 'on'`) === '12:mano_obra,materiales'), `${d}: la garantía queda guardada`);
      await p.getByText('Seguro de responsabilidad civil', { exact: true }).click(); await p.getByLabel(/VENCE/).or(p.getByPlaceholder('MM/DD/AAAA')).first().fill('12312030');
      await p.getByText('Declarar que lo tengo', { exact: true }).click(); ok(await contiene(p, 'DECLARADA POR TI') && await contiene(p, 'Sale en tu página hasta el 31 dic 2030'), `${d}: el seguro sale como declarado, con su fecha`);
      ok(!(await texto(p)).includes('VERIFICADA'), `${d}: nada dice «verificada»`); await foto('2-declarado');
      ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `${d}: nada se sale del ancho`);
      ok(sql(`select count(*) from audit_entries where id > ${desde} and target_id = '${NEG}' and action in ('confianza.garantia','confianza.declarar')`) === '2', `${d}: cada cambio deja su línea de auditoría`);
      await ctx.addCookies([{ name: 'tl_lang', value: 'en', url: B }]); await p.reload();
      if (await contiene(p, 'YOUR WORK WARRANTY')) { ok(!/GARANTÍA|DECLARA /.test(await texto(p)), `${d}: en inglés, todo en inglés`); await foto('3-en'); } else throw new Error('ASSERT no cambió a inglés');
      await ctx.close();
    }
    console.log('HOGAR-CONFIANZA-UI: TODO VERDE');
  } finally { limpia(); sql(`update businesses set subcategory_ids = array(select jsonb_array_elements_text('${subs}'::jsonb)) where id = '${NEG}'`); await nav.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
