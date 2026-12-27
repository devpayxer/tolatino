// 9t (26 nov) · «Exportar sus datos» del equipo (Super Admin › Usuarios 360° › Privacidad). 23 dic (S-73): el pedido que llega por Soporte pide su caso ABIERTO de esa
// persona sobre su cuenta, y el archivo le llega a ELLA por su camino de siempre («Descargar mis datos»). Comprueba, en la pantalla de verdad:
//   1 · Ana (Admin) no lo pide sin caso, con el de otra persona, con uno cerrado ni con uno que no es de su cuenta; con el suyo, sí: queda pedido para la persona,
//       con su auditoría (motivo y caso). La pantalla del equipo no baja nada.
//   2 · El barrido lo arma, la persona recibe el aviso y lo baja con su sesión (descarga real), idéntico al guardado, y es el MISMO archivo, parte por parte, que
//       el que ella pide en Mi cuenta. Ana no puede bajarlo.
//   3 · Lucía (Solo lectura) no ve «Exportar sus datos». La ruta vieja del equipo no entrega nada a nadie más.
// Precondiciones propias: dos personas nuevas (teléfonos 555 libres); Ana es de la semilla; Beto y Lucía, equipo().
const ENT = require('../lib/entorno.cjs'); // rutas del repo, salida y secretos de la corrida (nunca en el repo)
const { chromium } = require('playwright'); const { execSync } = require('child_process'); const fs = require('fs'); const crypto = require('crypto');
const { leerZip } = require('../lib/zip.cjs');
const { entrarComo, telLibre, equipo, delAlmacen } = require('../lib/negocio-nuevo.cjs');
const B = ENT.B, OUT = ENT.OUT;
const sql = (q) => execSync(`docker exec ${ENT.DB} psql -U tolatino -d tolatino -At -c "${q.replace(/"/g, '\\"').replace(/\$/g, '\\$')}"`, { stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
const barrido = () => JSON.parse(execSync(`curl -s -X POST -H 'x-barrido-token: ${ENT.TOK}' ${B}/api/interno/barrido`).toString());
let n = 0; const ok = (x, m) => { if (!x) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
const uid = (t) => sql(`select id from users where phone = '+1${t}'`);
const texto = async (p) => (await p.innerText('body')).replace(/\s+/g, ' ');
const t = (p, x) => p.getByText(x, { exact: true }).last();
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const ADM = '5705550199', BETO = '5705550188', LUCIA = '5705550693', RUTA = '/api/admin/usuarios/archivo/';
const RUN = Date.now().toString(36), TAG = `[eq9t ${RUN}]`, AVISOS = 3000;
const ctxDesk = (b) => b.newContext({ viewport: { width: 1360, height: 900 }, acceptDownloads: true });
// POST del mismo sitio al enlace del equipo (como el formulario de la pantalla), desde la página de quien lo pide: estado, cabeceras y bytes.
const postEnlace = (p, id) => p.evaluate(async ([r, id]) => { const x = await fetch(r + id, { method: 'POST' }); return { s: x.status, cl: x.headers.get('content-length'), b: x.ok ? Array.from(new Uint8Array(await x.arrayBuffer())) : [] }; }, [RUTA, id]);
const pedir = async (p, U, caso, motivo) => {
  await p.goto(B + `/admin/usuarios/${U}?tab=privacidad`); await t(p, 'Exportar sus datos').click();
  await p.getByLabel(/CASO DE SOPORTE/).fill(caso); await p.locator('textarea').last().fill(motivo); await t(p, 'Pedir su archivo').click();
};
const caso = (U, tema = 'cuenta', estado = 'new') => sql(`insert into support_cases (number, user_id, city_id, topic, status, sla_due_at, is_test, resolved_at, resolved_by) values ('TK-' || (90000000 + floor(random() * 9999999))::bigint, '${U}', 'hzl', '${tema}', '${estado}', now() + interval '1 day', true, ${estado === 'resolved' ? `now(), 'staff'` : 'null, null'}) returning number`).split('\n')[0];

(async () => {
  equipo(BETO, LUCIA);
  const P = telLibre(), b = await chromium.launch();
  try {
    const cp = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, acceptDownloads: true }), pp = await cp.newPage();
    await entrarComo(pp, P, { nombre: 'Archivo', apellido: 'Equipo' });
    const UP = uid(P), Q = telLibre(), co = await ctxDesk(b), po = await co.newPage(); await entrarComo(po, Q, { nombre: 'Otra', apellido: 'Persona' }); const UQ = uid(Q); await co.close();
    sql(`update users set home_city_id = 'hzl', is_test = true where id in ('${UP}', '${UQ}')`);
    sql(`insert into favorites (user_id, kind, target_id) values ('${UP}', 'business', 'sabor-dominicano') on conflict do nothing`);
    sql(`insert into notifications (user_id, tpl, title, body) select '${UP}', (select key from notif_templates order by key limit 1), 'Aviso ' || g || ' ${TAG}', 'expeq9t' from generate_series(1, ${AVISOS}) g`);
    const cuantos = () => sql(`select count(*) from data_exports where user_id = '${UP}'`);

    console.log('1 · Ana lo pide con el caso de esa persona');
    const ca = await ctxDesk(b), pa = await ca.newPage(); await entrarComo(pa, ADM);
    let bajadas = 0; pa.on('download', () => bajadas++);
    for (const [que, k] of [['sin un número de caso', 'TK-0'], ['con el caso de otra persona', caso(UQ)], ['con uno cerrado', caso(UP, 'cuenta', 'resolved')], ['con uno que no es de su cuenta', caso(UP, 'pedido')]]) {
      await pedir(pa, UP, k, `Pedido ${TAG}`); await pa.waitForTimeout(1200);
      ok(cuantos() === '0', `${que}: no se pide nada`);
    }
    const TK = caso(UP); await pedir(pa, UP, TK, `Pedido de privacidad por Soporte ${TAG}`); await pa.getByText(/Le avisamos a la persona cuando esté listo/).first().waitFor();
    const E1 = sql(`select id from data_exports where user_id = '${UP}'`);
    ok(sql(`select status || '|' || (requested_by is null) from data_exports where id = '${E1}'`) === 'pendiente|true', 'con el suyo: queda pedido para la persona');
    ok(sql(`select reason || '|' || (after->>'caso') from audit_entries where actor_id = '${uid(ADM)}' and action = 'usuario.exportar' and target_id = '${UP}'`) === `Pedido de privacidad por Soporte ${TAG}|${TK}`, 'auditoría: «usuario.exportar» con su motivo y su caso');
    await pa.screenshot({ path: OUT + 'expeq9t-pedido-1360.png', fullPage: true });

    console.log('2 · Le llega a la persona');
    for (let i = 0; i < 8 && sql(`select status from data_exports where id = '${E1}'`) !== 'listo'; i++) barrido();
    ok(sql(`select count(*) from notifications where user_id = '${UP}' and tpl = 'datos_export_listo' and ref_id = '${E1}'`) === '1', 'el aviso le llega a ella');
    ok((await postEnlace(pa, E1)).s === 410, 'Ana no lo baja: la dirección vieja del equipo ya no existe (410)');
    ok((await pa.evaluate(async (id) => (await fetch(`/api/datos/archivo/${id}`, { method: 'POST' })).status, E1)) === 404, 'ni por la de la persona');
    await pp.goto(B + '/cuenta/ajustes/privacidad/datos'); await pp.getByText('Tu archivo está listo').first().waitFor();
    const dl = pp.waitForEvent('download', { timeout: 60000 }); await t(pp, 'Bajar').click(); const bajado = fs.readFileSync(await (await dl).path());
    ok(bajado.length > 0 && sha(bajado) === sql(`select sha256 from data_exports where id = '${E1}'`), `la persona lo baja, idéntico al guardado (${bajado.length} bytes)`);
    const z = leerZip(bajado), J = (k) => JSON.parse(z[`${k}.json`].toString('utf8'));
    ok(J('perfil')[0]?.phone === `+1${P}` && J('guardados').length === 1 && J('avisos').length >= AVISOS && /ES · /.test(z['LEEME.txt']) && /EN · /.test(z['LEEME.txt']), 'entero: su perfil, sus guardados, sus avisos y el LEEME');
    // El que ella pide en Mi cuenta (8 días después): las mismas partes. Lo que cambió entre los dos (el aviso, su sesión, el pedido) queda fuera de la comparación.
    sql(`set session_replication_role = replica; update data_exports set requested_at = requested_at - interval '8 days' where id = '${E1}'`);
    sql(`insert into data_exports (user_id, is_test) values ('${UP}', true)`);
    const EP = sql(`select id from data_exports where user_id = '${UP}' and id <> '${E1}'`);
    for (let i = 0; i < 8 && sql(`select status from data_exports where id = '${EP}'`) !== 'listo'; i++) barrido();
    const zp = leerZip((await delAlmacen(`/privado/exportes/${EP}.zip`)).b), CAMBIA = /^(LEEME|avisos|sesiones|perfil|cambios_de_cuenta)\b/;
    ok(Object.keys(z).sort().join() === Object.keys(zp).sort().join() && Object.keys(z).filter((k) => !CAMBIA.test(k)).every((k) => sha(zp[k]) === sha(z[k])), `es el MISMO archivo que el que pide en Mi cuenta: las mismas ${Object.keys(z).length} partes, idénticas byte a byte`);
    ok(bajadas === 0, 'la pantalla del equipo no bajó ningún archivo');

    console.log('3 · Sin permiso');
    const cl = await ctxDesk(b), pl = await cl.newPage(); await entrarComo(pl, LUCIA);
    await pl.goto(B + `/admin/usuarios/${UP}?tab=privacidad`); await pl.getByText('SUS ARCHIVOS (DESCARGAR MIS DATOS)').first().waitFor();
    ok((await texto(pl)).includes('Tu rol no exporta datos.') && !(await pl.getByText('Exportar sus datos', { exact: true }).count()), 'Lucía (Solo lectura) no ve «Exportar sus datos»');
    ok((await postEnlace(pl, EP)).s === 410 && (await postEnlace(pp, EP)).s === 404, 'la dirección vieja del equipo no entrega nada: 410 al equipo, 404 a los demás');
    const g = execSync(`curl -s -o /dev/null -w '%{http_code} %{redirect_url}' ${B}${RUTA}${EP}`).toString();
    ok(/^404 $/.test(g) && sql(`select status from data_exports where id = '${EP}'`) === 'listo', `un GET no lo gasta: ${g}`);
    await cp.close(); await ca.close(); await cl.close();
    console.log(`\n✓ expeq9t: ${n} comprobaciones`);
  } finally { await b.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
