// 24 dic · Seguridad · S-118 · Una cocina de casa que se muda a un local: su calle no se ve hasta que el DUEÑO confirma cuál es la del local. Las acciones reales; la del equipo, con una sesión real de su
// administrador. Sin servidor.
globalThis.AsyncLocalStorage = require('async_hooks').AsyncLocalStorage; // lo pide next para revalidatePath
const { panelAcciones } = require('../lib/panel-acciones.cjs'), { cargarApp } = require('../lib/ts-servidor.cjs');
let n = 0, mal = 0; const ok = (x, m) => { n++; if (!x) mal++; console.log(`  ${x ? '✓' : '✗'} ${m}`); };
(async () => {
  const P = panelAcciones(), { db, q1 } = P, PIN = [40.95873, -75.97461], LOCAL = [40.9551, -75.9752];
  const eq = (await q1(`select m.user_id::text as u from staff_members m join users u on u.id = m.user_id join staff_mfa_pruebas x on x.phone = u.phone where m.status = 'active' and m.role = 'admin' and cardinality(m.cities) = 0 order by u.phone limit 1`)).u, ADM = P.accion('app/admin/acciones-negocios');
  // 25 dic · Un administrador de las pruebas, con sus dos pasos: «el primero» podía ser uno que dejó otra prueba, sin ellos, y el Super Admin lo echa.
  const PET = require(require.resolve('next/dist/server/app-render/work-async-storage.external', { paths: [require('path').join(__dirname, '../../apps/web')] })).workAsyncStorage; // revalidatePath pide estar dentro de una petición
  const NEG = { cocinaCambiar: async (...a) => { const antes = P.jar.tl_s; await P.sesion(eq); try { return await PET.run({ route: '/admin', incrementalCache: {}, pendingRevalidatedTags: [], pathWasRevalidated: false }, () => ADM.cocinaCambiar(...a)); } finally { P.jar.tl_s = antes; } } }; // el equipo, con su sesión real
  const DIR = P.accion('app/panel/acciones-direccion'), ficha = cargarApp('apps/web/lib/direccion-negocio.ts');
  let b;
  try {
    const due = await P.persona('Dueña'), enc = await P.persona('Encargada'); b = (await P.negocio('NEG-FOOD', due, 'Cocina SC')).id; await P.equipoCon(b, enc, ['all']);
    await db.query(`update businesses set works_from_home = true, address = '10 W Broad St, 18201', geo = st_setsrid(st_point($2, $3), 4326)::geography where id = $1`, [b, PIN[1], PIN[0]]);
    const ve = () => q1(`select address as dir, works_from_home as casa, admin_edits->'cocina' ? 'espera' as espera, geo = geo_publico as exacto from businesses where id = $1`, [b]), oculta = async () => { const x = await ve(); return x.casa && !x.exacto; };
    const guarda = (x) => DIR.direccionGuardar(b, { calle: '20 N Wyoming St', zip: '18201', pin: LOCAL, ...x });
    await P.sesion(due); let r = await guarda({ local: true }); ok(!r.ok && await oculta() && (await ve()).dir === '10 W Broad St, 18201', `sin que el equipo lo anote, la dueña no la muestra sola (${r.mensaje?.es})`);
    r = await NEG.cocinaCambiar(b, 'local', 'Se mudó a un local y lo comprobamos'); ok(r.ok && await oculta() && (await ve()).espera, `el equipo anota «en un local»: la calle sigue sin verse (${r.mensaje?.es ?? 'ok'})`);
    ok((await ficha.direccionNegocio(b)).espera === true, 'y su panel lo pide'); ok(!(await NEG.cocinaCambiar(b, 'local', 'Otra vez lo mismo')).ok, 'repetirlo no la salta');
    const a = (await db.query(`select body, href from notifications where user_id = $1 order by id desc limit 1`, [due])).rows[0]; ok(/Confirma su dirección/.test(a?.body ?? '') && a.href.endsWith('/pagina/dir'), 'el aviso abre esa pantalla');
    await P.sesion(enc); r = await guarda({ local: true }); ok(!r.ok && await oculta(), `la encargada, con todo el panel, tampoco (${r.mensaje?.es})`); r = await guarda({}); ok(r.ok && await oculta() && (await ve()).espera, 'puede escribir la dirección, que sigue sin verse');
    await P.sesion(due); r = await guarda({ local: true }); let x = await ve(); ok(r.ok && !x.casa && !x.espera && x.exacto && x.dir === '20 N Wyoming St, 18201', 'la dueña confirma: sale la del local');
    ok(!!(await q1(`select 1 from audit_entries where target_id = $1 and action = 'negocio.direccion' and after->>'local' = 'confirmado' and actor_id = $2`, [b, due])), 'y queda quién lo confirmó'); ok(!(await guarda({ local: true })).ok, 'una segunda vez ya no hay nada que confirmar');
    r = await NEG.cocinaCambiar(b, 'casa', 'Volvió a cocinar en su casa'); ok(r.ok && await oculta(), 'de vuelta a su casa: se deja de ver al momento');
    await NEG.cocinaCambiar(b, 'local', 'Se mudó otra vez'); r = await NEG.cocinaCambiar(b, 'casa', 'Nos equivocamos'); ok(r.ok && !(await ve()).espera && !(await guarda({ local: true })).ok && await oculta(), 'si el equipo se corrige, la dueña ya no puede confirmarla');
  } catch (e) { mal++; console.log('  ✗ error:', e.stack.slice(0, 400)); }
  if (b) await db.query(`update businesses set status = 'closed' where id = $1`, [b]).catch(() => undefined);
  await P.cerrarSesiones(); console.log(mal ? `✗ cocina-a-local: ${mal} de ${n}` : `✓ cocina-a-local: ${n}/${n}`); process.exit(mal ? 1 : 0);
})();
