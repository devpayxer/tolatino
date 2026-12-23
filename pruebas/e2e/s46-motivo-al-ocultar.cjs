// S-46 (23 dic, decisión IS) · El dato del motivo al ocultar (hidden_cause, 0992), con la base real: solo acepta «seguridad» u «otra», vive mientras algo está oculto y se
// vacía solo al volver a mostrarse. Cada tabla en su transacción, que se deshace: no deja nada. Cada comprobación escribe «✓ …» o «✗ …».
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
        const id = (await c.query(`select id::text from ${t} where ${sirve} order by id limit 1`)).rows[0]?.id;
        if (!id) { ok(false, `${t}: hace falta una fila sembrada`); continue; }
        const pon = async (s) => (await c.query(`update ${t} set ${s} where id::text = $1 returning hidden_cause as h`, [id])).rows[0].h;
        ok(await pon(`hidden_cause = 'seguridad'`) === null, `${t}: a la vista no guarda motivo`);
        ok(await pon(`${oculta}, hidden_cause = 'seguridad'`) === 'seguridad', `${t}: oculto, lo guarda`);
        if (t === 'businesses') ok(await pon(`status = 'suspended'`) === 'seguridad', `${t}: de oculto a suspendido, lo conserva`);
        ok(await pon(vuelve) === null, `${t}: al volver a mostrarse se vacía`);
        ok(await pon(`${oculta}, hidden_cause = 'cualquiera'`).then(() => '', (e) => e.code) === '23514', `${t}: otro valor no entra`);
      } finally { await c.query('rollback'); c.release(); }
    }
  } catch (e) { A.fallo(e); }
  await A.cerrar('s46-motivo-al-ocultar');
})();
