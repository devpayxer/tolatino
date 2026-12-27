// 23 dic (Br-2) · En el navegador: Super Admin › Colas › Vivienda justa con textos ya publicados: «Quitar» y «Se queda», uno por uno, y el caso que no se cierra con textos sin decidir.
// Uso: node pruebas/e2e/br2-cola.cjs (con la app servida). Nada se borra: lo de la prueba se retira al terminar.
const ENT = require('../lib/entorno.cjs');
const { hidratado } = require('../lib/hidratado.cjs');
const { chromium } = require('playwright'); const { execSync } = require('child_process');
const B = ENT.B, OUT = ENT.S + '/cap/', NEG = 'rentas-hazleton-latino', STAFF = '5705550199';
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -At`, { input: q }).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); if (!a.codigoPrueba) throw new Error('no llegó el código de ' + tel + ' (¿otra prueba lo pidió hace un momento?): ' + JSON.stringify(a)); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const texto = async (p) => (await p.locator('body').innerText()).replace(/\s+/g, ' ');
const tocar = async (l) => (await hidratado(l.first())).click();
const antes = sql(`select coalesce(about::text, '') from businesses where id = '${NEG}'`);
const retirar = () => sql(`update businesses set about = ${antes ? `$x$${antes}$x$::jsonb` : 'null'} where id = '${NEG}';
  update items set removed_at = now(), sell = false where business_id = '${NEG}' and name->>'es' like 'Prueba br2c%' and removed_at is null;
  update queue_items set status = 'decided', decision = 'revisado', reason = 'Prueba br2-cola', decided_at = now() where queue = 'vivienda' and subject_kind = 'business' and subject_id = '${NEG}' and status = 'open';`);
(async () => {
  retirar();
  const br = await chromium.launch();
  try {
    sql(`update businesses set about = '{"es":"Cuartos limpios ${Date.now()}. Perfecto para estudiantes tranquilos.","en":"Clean rooms."}' where id = '${NEG}';
      insert into items (business_id, module, name, descr, price_cents, svc_kind, sort) values ('${NEG}', 'svc', '{"es":"Prueba br2c estudio","en":""}', '{"es":"Con patio. No aceptamos familias.","en":""}', 90000, 'renta', 99);`);
    execSync(`curl -s -X POST -H 'x-barrido-token: ${ENT.TOK}' ${B}/api/interno/barrido`);
    for (let i = 0; i < 100 && sql(`select count(*) from fair_housing_texts where business_id = '${NEG}' and checked_at is null`) !== '0'; i++) await new Promise((r) => setTimeout(r, 1000)); // el barrido pasa cada minuto
    const caso = sql(`select id from queue_items where queue = 'vivienda' and subject_kind = 'business' and subject_id = '${NEG}' and status = 'open'`);
    ok(caso, 'el barrido abrió el caso del negocio');
    let sesion; // una sola entrada: el código no se pide dos veces seguidas
    for (const [n, vp] of [['tel', { width: 390, height: 844 }], ['pc', { width: 1360, height: 900 }]]) {
      const cx = await br.newContext({ viewport: vp, locale: 'es-US', storageState: sesion }), p = await cx.newPage(), errs = []; p.on('pageerror', (e) => errs.push(String(e)));
      if (!sesion) { await entrar(p, STAFF); sesion = await cx.storageState(); }
      const abrir = async () => { await p.goto(`${B}/admin/colas?cola=vivienda&caso=${caso}`); await p.getByText('PUBLICADO, POR REVISAR').first().waitFor(); };
      await abrir(); const t = await texto(p);
      ok(/No aceptamos familias/.test(t) && /prefiere o excluye/.test(t) && /Perfecto para estudiantes/i.test(t) && /dudoso/.test(t), `${n}: el caso enseña cada texto publicado, su frase y si excluye o es dudoso`);
      ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${n}: nada se sale de lado`);
      await p.screenshot({ path: `${OUT}br2-cola-${n}.png`, fullPage: true });
      if (n === 'pc') {
        await tocar(p.getByRole('button', { name: 'Revisado, sin acción' })); await tocar(p.getByText('La frase no buscaba excluir a nadie.')); await tocar(p.getByRole('button', { name: 'Cerrar el caso' }));
        await p.getByText('Faltan textos publicados por decidir en este caso.').first().waitFor(); ok(true, 'el caso no se cierra con textos sin decidir');
        await abrir();
        await tocar(p.getByRole('button', { name: 'Quitar', exact: true })); await tocar(p.getByText('Prefiere o excluye a personas por quién son.')); await p.getByRole('button', { name: 'Quitar', exact: true }).last().click();
        await p.getByText('Quitado de su página. El negocio recibe el aviso.').first().waitFor();
        ok(sql(`select status || '|' || hidden_reason from items where business_id = '${NEG}' and name->>'es' = 'Prueba br2c estudio' and removed_at is null`).startsWith('hidden|Vivienda justa:'), '«Quitar» lo saca de su página con el motivo');
        await abrir();
        await tocar(p.getByRole('button', { name: 'Se queda', exact: true })); await tocar(p.getByText('No prefiere ni excluye a nadie.')); await p.getByRole('button', { name: 'Se queda', exact: true }).last().click();
        await p.getByText('Se queda. No vuelve a la cola mientras no cambie.').first().waitFor();
        ok(Number(sql(`select count(*) from audit_entries where action in ('vivienda.texto.quitar', 'vivienda.texto.queda') and target_id = '${NEG}' and at > now() - interval '5 minutes'`)) >= 2, 'las dos decisiones quedan en la auditoría');
      }
      ok(!errs.length, `${n}: sin errores (${errs.join(' · ').slice(0, 200)})`); await cx.close();
    }
    console.log('OK br2-cola');
  } finally { retirar(); await br.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
