// PR-2a de Profesionales, C (24 dic; docs/diseno/plan/profesionales-2a.md) · Nada de fábrica se publica. Por la pantalla y las acciones REALES del servidor. En orden: 1. una oficina que no dijo nada.
// 2. decir el valor de fábrica lo publica, y «Sin decir» lo retira. 3. seguros. 4. filtros. 5. quién puede. 6. el alta empieza en no. 7. la migración: lo de muestra, lo dicho y lo callado, dos veces.
const { chromium } = require('playwright'), fs = require('fs'), { execSync } = require('child_process');
const X = require('../lib/citas-negocio-base.cjs'); // su ok() escribe cada ✓
const { sql, ok, bien, malo, accion, idDe, B, ENT } = X, CAP = ENT.S + '/cap/';
(async () => {
  const br = await chromium.launch(), err = [];
  try {
    const Dora = await X.persona(br, 'Dora'), Otra = await X.persona(br, 'Olga'), Mira = await X.persona(br, 'Mira');
    const N = X.negocio('NEG-PRO', 'zpdi', Dora), N2 = X.negocio('NEG-PRO', 'zpdi2', Otra); X.servicio(N.id, 'fijo', 5000); for (let i = 0; i < 4; i++) X.servicio(N2.id, 'fijo', 5000 + i * 100); for (let i = 0; i < 3; i++) X.servicio(N.id, 'fijo', 6000 + i * 100); X.miembro(N.id, 'Mira Sola', { uid: Mira.id, acc: 'ord' });
    for (const n of [N, N2]) sql(`insert into business_stats_cache (business_id, plan) values ('${n.id}', 'pro') on conflict (business_id) do update set plan = 'pro'`);
    const tipo = (n, v) => sql(`update businesses set subcategory_ids = array[(select id from subcategories where category_id = 'NEG-PRO' and business_type = '${v}' order by id limit 1)] where id = '${n.id}'`);
    tipo(N, 'repair'); tipo(N2, 'seg');
    const nueva = async (vp) => { const p = await br.newPage({ viewport: vp }); p.on('pageerror', (e) => err.push(e.message)); return p; };
    const m = await nueva({ width: 390, height: 844 }), d = await nueva({ width: 1360, height: 900 }), p = Dora.p; p.on('pageerror', (e) => err.push(e.message));
    const ve = (q, t) => q.getByText(t).filter({ visible: true }).first().waitFor({ timeout: 20000 }).catch(async () => { throw new Error('no se ve ' + t + ' · dice: ' + (await q.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 600)); });
    const texto = async (q, n = N) => { await q.goto(B + `/n/${n.id}`); await ve(q, 'Cómo funciona'); const r = await q.locator('body').innerText(); await q.goto(B + `/n/${n.id}?tab=svc`); if (q === m) await q.getByText('Cómo funciona').first().waitFor({ state: 'hidden', timeout: 8000 }); await ve(q, 'Servicio CN'); return r + ' ' + (await q.locator('body').innerText()); };
    const dicho = (n = N) => sql(`select array_to_string(said, ',') from pro_settings where business_id = '${n.id}'`), DE_FABRICA = /garantía|LISTO EN|GARANTÍA|El mismo día|90 días|Presupuesto antes|Te mandan|Lo revisan|plan de pagos/i;

    console.log('── 1 · Una oficina que no dijo nada');
    for (const [q, n] of [[m, 'teléfono'], [d, 'computadora']]) { const t = await texto(q); ok(!DE_FABRICA.test(t), `${n}: ni días, ni garantía, ni presupuesto` + (DE_FABRICA.test(t) ? ': ' + t.match(DE_FABRICA)[0] : '')); }
    sql(`update business_stats_cache set plan = 'free' where business_id = '${N.id}'`); await m.goto(B + `/n/${N.id}`); await ve(m, 'Cómo funciona'); const g = await m.locator('body').innerText(); ok(!DE_FABRICA.test(g), 'y con el plan gratis, igual');
    sql(`update business_stats_cache set plan = 'pro' where business_id = '${N.id}'`); await m.goto(B + `/n/${N.id}`); await ve(m, 'Cómo funciona');
    await m.screenshot({ path: CAP + 'pdi-callado-m.png' }); await d.screenshot({ path: CAP + 'pdi-callado-d.png' });
    await p.goto(B + `/panel/${N.id}/vendes/herramienta`); await ve(p, 'Sin decir: no sale en tu página.'); await p.screenshot({ path: CAP + 'pdi-panel-callado.png' }); ok(await p.getByText('Sin decir', { exact: true }).filter({ visible: true }).count() === 2, 'el panel dice «Sin decir» en los días y en la garantía');
    await p.goto(B + `/panel/${N.id}/vendes`); await ve(p, /Sin decir todavía/); ok(true, 'y en su resumen');

    console.log('── 2 · Decir el valor de fábrica lo publica');
    const llega = async (f, v, q) => { for (let i = 0; i < 40; i++) { if (f() === v) break; await new Promise((s) => setTimeout(s, 250)); } ok(f() === v, `${q} (${f()})`); }, toca = async (n) => { await p.getByRole('button', { name: n, exact: true }).filter({ visible: true }).first().click(); };
    await p.goto(B + `/panel/${N.id}/vendes/herramienta`); await ve(p, 'Listo en'); await toca('Listo en −'); await toca('Garantía −'); await p.waitForTimeout(1500); ok(!dicho(), 'con «Sin decir», el − no dice nada'); await toca('Listo en +'); await llega(dicho, 'days', 'un toque dice los días de partida'); ok(sql(`select days from pro_settings where business_id = '${N.id}'`) === '1', 'el mismo día, el de fábrica');
    await toca('Garantía +'); await llega(dicho, 'days,warr', 'y la garantía'); ok(sql(`select warranty_days from pro_settings where business_id = '${N.id}'`) === '90', 'que parte de los 90 días de su oficio, no de 0'); await p.screenshot({ path: CAP + 'pdi-panel-dicho.png' });
    let t = await texto(d); ok(/LISTO EN\s+El mismo día/.test(t) && /GARANTÍA\s+90 días/.test(t) && !/Presupuesto antes/.test(t), 'la página dice los dos, y nada más'); await d.screenshot({ path: CAP + 'pdi-dicho-d.png' });
    await p.goto(B + `/panel/${N.id}/vendes/herramienta`); await ve(p, 'Listo en'); await toca('Listo en −'); await llega(dicho, 'warr', 'por debajo del mínimo vuelve a no decir nada'); ok(!/LISTO EN/.test(await texto(d)), 'y sale de la página');
    ok(sql(`select after->>'listo_en' from audit_entries where action = 'herramienta.pro' and target_id = '${N.id}' order by id desc limit 1`) === 'sin decir', 'queda en la auditoría');

    console.log('── 3 · Seguros');
    t = await texto(m, N2); ok(!/6 compañías|COMPAÑÍAS|Comparan/.test(t) && /El precio final lo pone la compañía/.test(t), 'sin decir: ni cuántas compañías ni que compara'); ok(!/recoger|PRESUPUESTO/.test(t), 'un seguro no se recoge ni lleva presupuesto');
    const G = idDe('proGuardar', 'acciones-salud-pro'); await Otra.p.goto(B + `/panel/${N2.id}/hoy`); bien(await accion(Otra.p, G, [N2.id, { cos: 4 }]), 'dice 4'); t = await texto(m, N2); ok(/Trabajan con 4 compañías/.test(t) && !/Comparan/.test(t), 'dicho 4: «Trabajan con 4», sin decir que compara');
    bien(await accion(Otra.p, G, [N2.id, { cmp: true }]), 'compara'); ok(/Comparan 4 compañías/.test(await texto(m, N2)), 'y ahora «Comparan 4»');

    console.log('── 4 · Filtros');
    const f = () => sql(`select ('plan' = any(filter_values))::text || ('urgente' = any(filter_values))::text from businesses where id = '${N.id}'`);
    ok(f() === 'falsefalse', 'sin decir: ni «Plan de pagos» ni «Urgente»'); bien(await accion(p, G, [N.id, { plan: true }]), 'dice que sí'); ok(f() === 'truefalse', 'dicho: sale «Plan de pagos»'); bien(await accion(p, G, [N.id, { plan: false }]), 'dice que no'); ok(f() === 'falsefalse', 'y deja de salir');

    console.log('── 5 · Quién puede');
    await Mira.p.goto(B + '/'); malo(await accion(Otra.p, G, [N.id, { days: 3 }]), /./, 'otra oficina: no'); malo(await accion(Mira.p, G, [N.id, { days: 3 }]), /./, 'un miembro sin «Lo que vendes»: no'); malo(await accion(p, G, [N.id, { days: 0 }]), /1 a 90/, 'cero días: no'); malo(await accion(p, G, [N.id, {}]), /Nada que guardar/, 'nada: no');

    console.log('── 6 · El alta');
    const datos = fs.readFileSync(ENT.RAIZ + '/apps/web/lib/onb/datos.ts', 'utf8'); for (const k of ['free1', 'video']) ok(new RegExp(`k: '${k}', type: 'yn'.*def: false`).test(datos), `«${k}» empieza en no`);

    console.log('── 7 · La migración');
    const mig = fs.readFileSync(ENT.RAIZ + '/packages/db/migrations/1182_pro_dicho.sql', 'utf8').replace(/^begin;$/m, '').replace(/^commit;$/m, '');
    const corre = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -At -q -v ON_ERROR_STOP=1`, { input: q }).toString().trim();
    const r = corre(`begin; alter table pro_settings drop column said; update pro_settings set updated_by = null where business_id = '${N2.id}'; update businesses set filter_values = array['urgente', 'plan', 'sab'] where id = '${N.id}';
      ${mig}\n${mig}\n select business_id || '=' || array_to_string(said, ',') from pro_settings where business_id in ('${N.id}', '${N2.id}') order by 1; select array_to_string(filter_values, ',') from businesses where id = '${N.id}'; rollback;`).split('\n');
    ok(r.includes(`${N.id}=days,plan,warr`) && r.includes(`${N2.id}=days,warr,est,cmp,plan,urgente,cos`), 'cuenta lo que está en la auditoría; lo de muestra, entero (' + r.join(' · ') + ')'); ok(r[2] === 'plan,sab', 'el filtro que nadie dijo se quita y los demás quedan en su orden; dos veces, igual');
    ok(!err.length, 'sin errores en el navegador' + (err.length ? ': ' + err.join(' | ') : '')); console.log('OK pro-dicho');
  } finally { X.limpiar(); await br.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
