// Comida · Un reporte de salud sobre un pedido (comida-ayuda-motor.md, S1 a S3; 1516): va directo al equipo, el primero de la lista; el negocio no lo ve; se abre con motivo y se contesta una vez.
// Archivos REALES contra la base, con el rol de la app. Uso: node pruebas/e2e/ayuda-salud.cjs
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ' → ' + JSON.stringify(d).slice(0, 700)}`); } };
(async () => {
  const FL = ['comida.ayuda_por_plato'], K = await require('../lib/comida-local.cjs')('aysal', 'Cocina de la salud', FL), { B, DU, q, q1, persona, pide, crypto } = K;
  const SA = K.L('salud-pedido'), PED = K.L('pedidos'), AD = K.L('acceso-db'), VI = K.L('sistema/vidrio'), FP = K.L('fotos-privadas'), DBL = K.L('db'), CO = K.L('colas');
  const espera = async (fn, n = 20) => { for (let i = 0; i < n; i++) { const r = await fn(); if (r) return r; await new Promise((z) => setTimeout(z, 100)); } return null; };
  const TX = 'Me salieron ronchas a los diez minutos', RES = 'Hablamos contigo por teléfono y lo vemos con el negocio';
  try {
    await K.flag(FL[0], ['hzl']); const taco = await K.plato('Taco', 'Taco', 500);
    const jefe = await persona('Jefe'), soporte = await persona('Soporte'), equipo = (id, x = {}) => ({ id, role: 'admin', cities: [], colas: ['salud'], ve: () => true, puede: () => true, ...x }), J = equipo(jefe);
    await q(`insert into staff_members (user_id, role, cities) values ($1::uuid, 'admin', '{}'), ($2::uuid, 'soporte', '{}')`, [jefe, soporte]);
    const vende = async (u, listo = true) => { const r = await pide(u, [{ item: taco, ch: {}, q: 2 }]); if (!r.ok) throw new Error(JSON.stringify(r)); const a = await PED.cambiarPaso(B, r.numero, 'aceptar', DU); if (!a.ok) throw new Error(JSON.stringify(a.msg));
      const o = await q1(`select id::text from operations where number = $1`, [r.numero]); if (listo) await K.mueve(o.id, `update operations set status = 'done', stage = 'picked_up', done_at = now() where id = $1::bigint`); return { ...o, num: r.numero }; };
    const foto = async (u) => { const id = crypto.randomUUID(); await q(`insert into media (id, owner_kind, owner_id, url, uploaded_by, status, private, sha256) values ($1::uuid, 'user', $2::text, '/api/medios/privada/' || $1::text, $2::uuid, 'visible', true, $3)`, [id, u, crypto.randomBytes(32).toString('hex')]); return id; };
    const cola = (o) => q1(`select c.id::text, c.queue, c.priority, c.status, c.reason, h.id::text as h, h.kind, h.body, h.status as st, h.photo_id::text as foto from health_reports h join queue_items c on c.subject_kind = 'health_report' and c.subject_id = h.id::text where h.operation_id = $1::bigint order by h.id desc limit 1`, [o.id]);

    console.log('Mandarlo');
    const ana = await persona('Ana'), beto = await persona('Beto'), o = await vende(ana), f = await foto(ana);
    { const crudo = await vende(ana, false), R = [await SA.reportarSalud(beto, o.num, { que: 'alergia', texto: TX }), await SA.reportarSalud(ana, o.num, { que: 'otra', texto: TX }), await SA.reportarSalud(ana, o.num, { que: 'alergia', texto: ' ' }), await SA.reportarSalud(ana, o.num, { que: 'alergia', texto: 'x'.repeat(301) }), await SA.reportarSalud(ana, o.num, { que: 'alergia', texto: TX, foto: await foto(beto) }), await SA.reportarSalud(ana, crudo.num, { que: 'alergia', texto: TX })];
      ok(R.every((x) => !x.ok), 'ni de otra persona, ni sin qué o sin texto, ni con una foto ajena, ni antes de que esté listo', R); ok(/911/.test(R[5].msg.es) && /911/.test(R[5].msg.en), 'y quien no puede por aquí también lee «llama al 911»', R[5]); }
    { const D = await Promise.all([1, 2, 3].map(() => SA.reportarSalud(ana, o.num, { que: 'alergia', texto: TX, foto: f }))), c = await cola(o), n = await q1(`select count(*)::int as n from health_reports where operation_id = $1::bigint`, [o.id]);
      ok(D.filter((x) => x.ok).length === 1 && /911/.test(D.find((x) => x.ok).emergencia.es) && n.n === 1 && c.queue === 'salud' && c.priority === 'alta' && CO.ORDEN_COLAS[0] === 'salud', 'tres toques a la vez: un reporte, en la primera cola y con prioridad alta', { D, c }); }
    { const A = await q(`select tpl from notifications where user_id = $1::uuid and href like $2 and created_at > now() - interval '1 minute' and tpl like '%help%'`, [DU, `%${o.num}%`]), n = async (x) => (await AD.qAcceso(x, `select count(*)::int as n from health_reports`)).rows[0].n; ok(A.length === 0 && (await n({ negocio: B })) === 0 && (await n({ usuario: beto })) === 0 && (await n({ usuario: ana })) === 1, 'el negocio ni lo lee ni recibe aviso; solo quien lo mandó', A); }

    console.log('El equipo, con motivo');
    const c = await cola(o), ver = (s) => FP.permisoFotoPrivada(DBL.db(), f, { userId: s.id, equipo: async () => ({ id: s.id, colas: s.colas, ciudades: s.cities }) });
    { const r = [await SA.casoSalud(jefe, c.h), await SA.contestarSalud(J, c.id, RES), await ver(J)]; ok(r[0] === null && !r[1].ok && !r[2].ok, 'sin abrirlo no ve el texto ni la foto, ni lo contesta', r); }
    { const R = [await VI.abrirCaso(equipo(jefe, { colas: ['rep'] }), 'health_report', c.h, 'Lo voy a llamar ahora'), await VI.abrirCaso(equipo(jefe, { cities: ['alt'] }), 'health_report', c.h, 'Lo voy a llamar ahora'), await VI.abrirCaso(J, 'health_report', c.h, 'ya')], si = await VI.abrirCaso(J, 'health_report', c.h, 'Lo voy a llamar ahora'), v = await SA.casoSalud(jefe, c.h);
      ok(R.every((x) => !x.ok) && si.ok && v.texto === TX && v.persona === 'Ana' && v.telefono && v.platos[0].q === 2 && v.otros === 0 && (await ver(J)).ok && !(await ver(equipo(soporte))).ok && (await SA.casoSalud(soporte, c.h)) === null, 'lo abre quien lleva la cola, con motivo, y solo para sí', { R, si, v });
      ok((await q(`select 1 from audit_entries where action = 'caso.abrir' and target_kind = 'health_report' and target_id = $1`, [c.h])).length === 1, 'y queda en la auditoría'); }
    { const otra = await SA.contestarSalud(equipo(ana), c.id, RES), lejos = await SA.contestarSalud(equipo(jefe, { cities: ['alt'] }), c.id, RES), D = await Promise.all([1, 2].map(() => SA.contestarSalud(J, c.id, RES))), d = await cola(o), mia = await SA.saludDelCliente(ana, o.num), ajena = await SA.saludDelCliente(beto, o.num);
      ok(!otra.ok && !lejos.ok && D.filter((x) => x.ok).length === 1 && d.st === 'answered' && d.status === 'decided' && mia.length === 1 && mia[0].respuesta === RES && ajena.length === 0, 'se contesta una vez, nunca lo suyo ni fuera de su ciudad; la persona lee la respuesta', { otra, lejos, D, mia });
      const a = await q1(`select after::text as a, reason from audit_entries where action = 'salud.contestar' and target_id = $1`, [c.h]), av = await espera(() => q1(`select title, body from notifications where user_id = $1::uuid and tpl = 'help_equipo'`, [ana])); ok(a && !/ronchas|teléfono|alergia/i.test(JSON.stringify([a, d.reason])) && av && !/alergia|salud|ronchas|ayuda/i.test(JSON.stringify(av)), 'ni la auditoría, ni el caso, ni el aviso dicen de qué se trata', { a, av }); }

    console.log('La base');
    { const E = []; for (const [a, s] of [[{ sistema: 'prueba' }, `update health_reports set body = 'otra cosa' where id = ${c.h}`], [{ sistema: 'prueba' }, `update health_reports set status = 'open', reply = null, answered_by = null, answered_at = null where id = ${c.h}`]]) E.push(await AD.qAcceso(a, s).then(() => null, (e) => e.hint ?? e.code));
      const o2 = await vende(ana); await SA.reportarSalud(ana, o2.num, { que: 'malestar', texto: TX }); const c2 = await cola(o2); E.push(await AD.qAcceso({ usuario: ana }, `update health_reports set status = 'answered', reply = 'yo misma', answered_by = '${ana}', answered_at = now() where id = ${c2.h}`).then(() => null, (e) => e.hint ?? e.code));
      ok(E.every(Boolean), 'lo mandado no se cambia, y la persona no se contesta sola', E); }
    { await K.flag(FL[0], []); const o3 = await vende(ana), r = await SA.reportarSalud(ana, o3.num, { que: 'malestar', texto: TX }); ok(!r.ok && /911/.test(r.msg.es) && !(await cola(o3)), 'apagado: no se abre nada, y lo dice con el 911', r); }
  } catch (e) { fallas++; console.log('✗ se cortó:', e); }
  await K.fin(fallas); console.log(`${checks - fallas}/${checks}`); process.exit(fallas ? 1 : 0);
})();
