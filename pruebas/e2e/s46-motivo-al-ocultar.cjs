// S-46 (23 dic, decisión IS) · El dato del motivo al ocultar (hidden_cause, 0992), con la base real: solo acepta «seguridad» u «otra», vive mientras algo está oculto y se
// vacía solo al volver a mostrarse. Cada tabla en su transacción, que se deshace: no deja nada. Cada comprobación escribe «✓ …» o «✗ …».
// Y las acciones del equipo sin motivo elegido: ninguna oculta.
// Uso: node pruebas/e2e/s46-motivo-al-ocultar.cjs   (sin servidor)
const A = require('../lib/alt-fin.cjs');
const { db, ok } = A;
// tabla, cómo se oculta, cómo vuelve
const T = [
  ['businesses', `status = 'hidden'`, `status = 'active'`, `status = 'active'`],
  ['events', `hidden_at = now(), hidden_by = (select id from users limit 1), hidden_reason = 'Prueba'`, `hidden_at = null, hidden_by = null, hidden_reason = null`, `hidden_at is null`],
  ['items', `status = 'hidden'`, `status = 'live'`, `status = 'live'`],
  ['business_members', `hidden_by_admin = now()`, `hidden_by_admin = null`, `hidden_by_admin is null`],
  ['job_postings', `hidden_at = now(), hidden_reason = 'Prueba'`, `hidden_at = null, hidden_reason = null`, `hidden_at is null`],
];
(async () => {
  try {
    for (const [t, oculta, vuelve, sirve] of T) {
      const c = await db.connect();
      try {
        await c.query('begin');
        const id = (await c.query(`select t.id::text from ${t} t where ${sirve} order by t.id limit 1`)).rows[0]?.id;
        if (!id) { ok(false, `${t}: hace falta una fila sembrada`); continue; }
        const pon = async (s) => (await c.query(`update ${t} set ${s} where id::text = $1 returning hidden_cause as h`, [id])).rows[0].h;
        ok(await pon(`hidden_cause = 'seguridad'`) === null, `${t}: a la vista no guarda motivo`);
        ok(await pon(`${oculta}, hidden_cause = 'seguridad'`) === 'seguridad', `${t}: oculto, lo guarda`);
        if (t === 'businesses') ok(await pon(`status = 'suspended'`) === 'seguridad', `${t}: de oculto a suspendido, lo conserva`);
        ok(await pon(vuelve) === null, `${t}: al volver a mostrarse se vacía`);
        ok(await pon(`${oculta}, hidden_cause = 'cualquiera'`).then(() => '', (e) => e.code) === '23514', `${t}: otro valor no entra`);
      } finally { await c.query('rollback'); c.release(); }
    }
    // La elección: solo dos valores, nada marcado de entrada y en los dos idiomas.
    const K = A.modulo('apps/web/lib/causa-oculto.ts'), e = K.elegirCausa((es) => es), en = K.elegirCausa((_, x) => x);
    ok(K.causaOculto('seguridad') === 'seguridad' && K.causaOculto('otra') === 'otra' && ['', null, undefined, 'hidden', true].every((x) => K.causaOculto(x) === null), 'solo valen «seguridad» y «otra»');
    ok(e.items.map((x) => x.k).join() === 'seguridad,otra' && !('ini' in e) && en.items.every((x, i) => x.l !== e.items[i].l), 'la pantalla ofrece las dos, sin nada marcado, en español e inglés');
    // Las acciones reales del equipo (dobles: la sesión, el idioma, los avisos y la caché): sin motivo elegido, o con uno que no existe, ninguna oculta nada.
    const { cargar, cargarApp } = require('../lib/ts-servidor.cjs');
    const D = cargar('apps/web/lib/db.ts'), nada = async () => undefined, yo = (await db.query('select id::text from users order by id limit 1')).rows[0].id;
    const staff = { id: yo, first_name: 'Equipo', role: 'admin', roleName: 'Admin', cities: [], ciudadesRol: [], ciudadVista: null, colas: ['nuevo'], puede: () => true };
    const ST = { 'apps/web/lib/db.ts': D, 'apps/web/lib/admin.ts': { staff: async () => staff, requerir: async () => staff, auditar: nada }, 'apps/web/lib/idioma.ts': { idioma: async () => 'es' },
      'apps/web/lib/avisos.ts': new Proxy({}, { get: (_, k) => (k === 'then' ? undefined : nada) }), 'apps/web/lib/cuenta.ts': { mismoOrigen: async () => true }, 'next/cache': { revalidatePath: () => undefined, revalidateTag: () => undefined } };
    const NEG = cargarApp('apps/web/app/admin/acciones-negocios.ts', ST), COL = cargarApp('apps/web/app/admin/acciones-colas.ts', ST), EVT = cargarApp('apps/web/app/admin/acciones-eventos.ts', ST);
    const uno = async (sql) => (await db.query(sql)).rows[0] ?? { id: '1', b: '1' };
    const it = await uno(`select i.id::text, i.business_id as b from items i where i.status = 'live' order by i.id limit 1`), m = await uno(`select m.id::text, m.business_id as b from business_members m where m.status = 'active' and m.kind <> 'owner' order by m.id limit 1`);
    const v = await uno(`select j.id::text, j.business_id as b from job_postings j where j.hidden_at is null order by j.id limit 1`), ev = await uno(`select e.id::text from events e where e.hidden_at is null order by e.id limit 1`);
    const ACC = { cambiarEstado: (k) => NEG.cambiarEstado(it.b, 'hidden', 'Prueba s46', k), staffPagina: (k) => NEG.staffPagina(m.b, m.id, true, 'Prueba s46', k), platoOcultar: (k) => NEG.platoOcultar(it.b, it.id, true, 'Prueba s46', k),
      vacanteOcultar: (k) => NEG.vacanteOcultar(v.b, v.id, true, 'Prueba s46', k), propiedadOcultar: (k) => NEG.propiedadOcultar(it.b, it.id, true, 'Prueba s46', false, k), carroOcultar: (k) => NEG.carroOcultar(it.b, it.id, true, 'Prueba s46', false, k),
      decidirNuevo: (k) => COL.decidirNuevo('1', 'ocultar', 'Prueba s46', k), evtOcultar: (k) => EVT.evtOcultar(ev.id, true, 'Prueba s46', k) };
    const foto = async () => JSON.stringify((await db.query(`select (select status from businesses where id = $1) as a, (select status from items where id = $2::bigint) as b, (select hidden_by_admin from business_members where id::text = $3) as c,
      (select hidden_at from job_postings where id::text = $4) as d, (select hidden_at from events where id = $5::bigint) as e`, [it.b, it.id, m.id, v.id, ev.id])).rows[0]);
    const antes = await foto();
    for (const [n, f] of Object.entries(ACC)) {
      const R = [await f(undefined), await f('cualquiera')];
      ok(R.every((r) => r && !r.ok && r.mensaje === 'Elige si es por seguridad o por otra cosa.'), `${n}: sin motivo elegido no oculta, y lo dice`);
    }
    ok(await foto() === antes, 'después de probarlas todas, nada quedó oculto');
  } catch (e) { A.fallo(e); }
  await A.cerrar('s46-motivo-al-ocultar');
})();
