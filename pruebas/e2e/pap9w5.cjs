// 4 dic (9w-5, decisión AZ) · Los papeles del repartidor independiente, de punta a punta, con los archivos REALES (apps/web/lib/repartidor-papeles.ts,
// antecedentes-proveedor.ts y la ruta app/api/repartidor/documento/[id]; pruebas/lib/papeles-prueba.cjs). Todo en UNA transacción que se deshace al final.
//   1. Ana pasa de «solicitando» a «activa»: sube su licencia (foto), su seguro (PDF) y su registro (quedan pendientes, en privado/docs/ y sin metadatos);
//      el equipo los aprueba (Repartidores › aprobar) y queda «en revisión»; conecta su banco; lee el aviso de antecedentes y da su consentimiento; pide
//      la verificación (invitada, con su invitación); el simulador del proveedor termina con «clear» por el webhook firmado y queda ACTIVA (con su aviso).
//   2. Su documento por el enlace firmado de 5 minutos: ella y el equipo lo abren (al equipo le queda en la auditoría); sin sesión, otra persona o con el
//      enlace de otro, el mismo 404 privado.
//   3. Su seguro vence: el barrido lo vence y la PAUSA sola (papeles:insurance), con su aviso; driver_papeles_vigentes (lo que llama el despacho, 9w-4)
//      dice que no. Sube el nuevo, el equipo lo aprueba y vuelve a estar ACTIVA sola; el vencido queda reemplazado.
//   4. Los avisos a 30, 7 y 1 día (una vez cada uno) y la purga del archivo que ya no vale pasado su plazo (con su renglón de auditoría).
//   5. Una verificación «consider»: la decide una persona de Confianza; la adversa va en dos pasos (aviso previo, la espera de días hábiles, el final).
// Uso: DATABASE_URL=… node pruebas/e2e/pap9w5.cjs   (por defecto lee la de $PRUEBAS_SECRETOS, como las demás pruebas)
require('../lib/entorno.cjs');
const { preparar } = require('../lib/papeles-prueba.cjs');
const { cargarApp } = require('../lib/ts-servidor.cjs');

let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };

(async () => {
  let X = null;
  try {
    X = await preparar();
    const { PAP, almacen, avisos, suelta, v1, atrasar, ana, bea, rafa, cris, subir, aprobar, estado, banco, pedir, verif, fecha, B, P } = X;
    const vigentes = async (u) => (await v1(`select driver_papeles_vigentes($1::uuid) as x`, [u])).x;
    const doc = async (id) => v1(`select status, object_key, content_type, bytes, reviewed_by::text, reject_code from driver_documents where id = $1::bigint`, [id]);

    console.log('\n1. De «solicitando» a «activa»');
    ok((await estado(ana)).s === 'none', 'Ana empieza sin el alta de independiente');
    const lic = await subir(ana, 'license', fecha(400), 'foto');
    ok(lic.ok, `sube su licencia (foto) (${lic.ok ? lic.id : lic.msg.es})`);
    const dl = await doc(lic.id);
    ok(dl.status === 'pending' && /^privado\/docs\/[0-9a-f-]{36}\.jpg$/.test(dl.object_key) && dl.content_type === 'image/jpeg', `pendiente, en privado/docs/ como JPEG (${dl.object_key})`);
    const guardada = almacen.get(dl.object_key);
    const sharp = require(require('path').join(require('../lib/entorno.cjs').RAIZ, 'apps/web/node_modules/sharp'));
    const meta = await sharp(guardada.cuerpo).metadata();
    ok(meta.format === 'jpeg' && !meta.exif && !meta.icc && guardada.cuerpo.length === Number(dl.bytes), 'la foto se volvió a codificar: JPEG sin metadatos (sin el GPS de la cámara), con su tamaño real');
    ok((await estado(ana)).s === 'applying', 'al subir el primero queda «solicitando»');
    const seg = await subir(ana, 'insurance', fecha(200), 'pdf');
    const ds = await doc(seg.id);
    ok(seg.ok && ds.content_type === 'application/pdf' && /\.pdf$/.test(ds.object_key) && almacen.get(ds.object_key)?.cuerpo.subarray(0, 5).toString() === '%PDF-', 'sube su seguro en PDF: se guarda tal cual, del disco al almacén');
    const reg = await subir(ana, 'registration', fecha(300));
    ok(reg.ok, 'sube su registro del vehículo');
    ok((await estado(ana)).s === 'review', 'con los tres subidos queda «en revisión»');
    for (const [n, d] of [['licencia', lic], ['seguro', seg], ['registro', reg]]) {
      const r = await aprobar(rafa, d.id);
      ok(r.ok && r.estado === 'approved', `el equipo aprueba su ${n} (Repartidores › aprobar)`);
    }
    ok((await doc(lic.id)).reviewed_by === rafa.id, 'cada revisión guarda quién la hizo');
    ok(avisos.filter((a) => a.u === ana && a.tpl === 'drv_doc_revisado').length === 3, 'un aviso por cada documento revisado');
    const au = await v1(`select count(*)::int as n, bool_and(after ? 'ref') as r from audit_entries where action = 'repartidor.documento.aprobar' and target_id = $1`, [ana]);
    ok(au.n === 3 && au.r, 'cada aprobación queda en la auditoría (legible; el id del documento en ref)');
    ok((await estado(ana)).s === 'review' && !(await vigentes(ana)), 'con los documentos y sin antecedentes: sigue «en revisión» y no recibe');
    const mp = await PAP.misPapeles(ana);
    ok(mp?.falta?.codigo === 'antecedentes' && mp.documentos.length === 3 && !JSON.stringify(mp).includes('privado/'), `Cuenta › Documentos: le falta la verificación («${mp?.falta?.es}»), sin la llave de ningún archivo`);
    await banco(ana);
    const av = await PAP.avisoAntecedentes();
    ok(av && av.texto.es.length > 200 && av.texto.en.length > 200, `el aviso de antecedentes, por separado y en ES/EN (${av?.version})`);
    const p = await pedir(ana);
    ok(/^inv_sim_[a-f0-9]{24}$/.test(p.inv) && (await verif(p.verificacion)).status === 'invited', 'con su consentimiento pide la verificación: invitada, con la página del proveedor');
    const sim = await PAP.simCompletarAntecedentes(ana, p.inv, 'clear');
    const v = await verif(p.verificacion);
    ok(sim && v.status === 'clear' && v.result === 'clear' && /^rep_sim_/.test(v.report_ref) && !!v.renew_due, `el simulador termina por el webhook firmado: «clear», con su reporte (solo el id) y su renovación (${v.renew_due})`);
    const ev = (await suelta(`select event_type, outcome from driver_background_events where check_id = $1::bigint order by id`, [p.verificacion])).rows;
    ok(ev.map((e) => `${e.event_type}:${e.outcome}`).join(',') === 'invitation.completed:aplicado,report.created:ignorado,report.completed:aplicado', `cada evento del proveedor anotado una vez (${ev.map((e) => e.event_type).join(', ')})`);
    ok((await estado(ana)).s === 'active' && await vigentes(ana), 'Ana queda ACTIVA y sus papeles valen (driver_papeles_vigentes, lo que llama el despacho)');
    ok(avisos.some((a) => a.u === ana && a.tpl === 'drv_indep_activo'), 'y le llega «ya puedes recibir»');
    ok((await PAP.misPapeles(ana)).falta === null, 'Cuenta › Documentos: no le falta nada');

    console.log('\n2. El documento por su enlace firmado (5 minutos)');
    const SES = { yo: null, staff: null };
    const R = cargarApp('apps/web/app/api/repartidor/documento/[id]/route.ts', {
      '@/lib/cuenta': { yo: async () => SES.yo }, '@/lib/admin': { staff: async () => SES.staff, auditar: async (c, a) => c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, after) values ('staff', $1, $2, $3, $4, $5, $6)`, [a.actor, a.action, a.targetKind, a.targetId, a.city, JSON.stringify(a.after)]) },
      '@/lib/db': { tx: B.tx }, '@/lib/repartidor-papeles': PAP,
      'apps/web/lib/medios.ts': { abrirObjeto: async (k) => { const o = almacen.get(k); return o ? { estado: 200, etag: '"x"', cuerpo: new Blob([o.cuerpo]).stream() } : null; } },
    });
    const abrir = async (url, yo, staff) => { SES.yo = yo ? { id: yo } : null; SES.staff = staff; const u = new URL(url, 'http://localhost'); const { NextRequest } = require(require('path').join(require('../lib/entorno.cjs').RAIZ, 'apps/web/node_modules/next/server'));
      return R.GET(new NextRequest(u), { params: Promise.resolve({ id: u.pathname.split('/').pop() }) }); };
    const e1 = await PAP.enlaceDocumento(ana, seg.id);
    ok(e1 && /^\/api\/repartidor\/documento\/\d+\?h=\d+&f=[a-f0-9]{64}$/.test(e1.url) && e1.vence - Math.floor(Date.now() / 1000) <= 300, 'Ana pide el enlace de su seguro: firmado, vence en 5 minutos');
    const r1 = await abrir(e1.url, ana, null);
    const cuerpo1 = Buffer.from(await r1.arrayBuffer());
    ok(r1.status === 200 && r1.headers.get('content-type') === 'application/pdf' && r1.headers.get('cache-control') === 'private, no-store' && cuerpo1.subarray(0, 5).toString() === '%PDF-', 'lo abre: 200, su PDF, «private, no-store»');
    const r2 = await abrir(e1.url, null, null);
    ok(r2.status === 404 && r2.headers.get('cache-control') === 'private, no-store', 'sin sesión: 404 privado');
    const r3 = await abrir(e1.url, bea, null);
    ok(r3.status === 404, 'Bea con el enlace de Ana: 404 (el enlace es de ESA sesión)');
    ok((await PAP.enlaceDocumento(bea, seg.id)) === null, 'Bea no puede pedir el enlace del seguro de Ana');
    const e2 = await PAP.enlaceDocumento(rafa.id, seg.id, rafa);
    const r4 = await abrir(e2.url, rafa.id, rafa);
    ok(r4.status === 200, 'el equipo (Repartidores › ver) lo abre con su propio enlace');
    ok((await v1(`select count(*)::int as n from audit_entries where action = 'repartidor.documento.ver' and actor_id = $1 and target_id = $2`, [rafa.id, ana])).n === 1, 'y queda en la auditoría que el equipo lo vio');
    ok((await PAP.enlaceDocumento(cris.id, seg.id, cris)) === null, 'alguien del equipo de otra ciudad no lo ve');

    console.log('\n3. El seguro vence: pausa sola y vuelve sola');
    await atrasar(`update driver_documents set expires_on = hoy_en_ciudad(city_id) - 1 where id = $1::bigint`, [seg.id]);
    ok(!(await vigentes(ana)), 'con el seguro vencido (aún sin barrer) sus papeles ya no valen: el despacho no le manda nada');
    const b1 = await PAP.barrerPapeles();
    ok(b1.vencidos >= 1 && (await doc(seg.id)).status === 'expired', `el barrido lo vence (${b1.vencidos})`);
    const e = await estado(ana);
    ok(e.s === 'paused' && e.r === 'papeles:insurance', `Ana queda en PAUSA por su seguro (${e.s}, ${e.r})`);
    ok(avisos.some((a) => a.u === ana && a.tpl === 'drv_doc_vencido' && a.unaVez === `doc-vencido:${seg.id}`), 'le llega el aviso de documento vencido (una vez)');
    ok((await PAP.misPapeles(ana)).falta?.codigo === 'papeles:insurance', 'Cuenta › Documentos le dice que suba su seguro');
    const seg2 = await subir(ana, 'insurance', fecha(365), 'foto');
    ok(seg2.ok && (await estado(ana)).s === 'paused', 'sube el nuevo: queda pendiente y sigue en pausa hasta que lo aprueben');
    const n0 = avisos.filter((a) => a.tpl === 'drv_indep_activo' && a.u === ana).length;
    ok((await aprobar(rafa, seg2.id)).ok, 'el equipo aprueba el nuevo');
    ok((await estado(ana)).s === 'active' && await vigentes(ana), 'Ana vuelve a estar ACTIVA sola');
    ok((await doc(seg.id)).status === 'replaced', 'el seguro vencido queda reemplazado');
    ok(avisos.filter((a) => a.tpl === 'drv_indep_activo' && a.u === ana).length === n0 + 1, 'y le llega que ya puede recibir otra vez');

    console.log('\n4. Los avisos de vencimiento y la purga');
    await atrasar(`update driver_documents set expires_on = hoy_en_ciudad(city_id) + 6 where id = $1::bigint`, [reg.id]);
    await PAP.barrerPapeles(); await PAP.barrerPapeles();
    const a7 = avisos.filter((a) => a.tpl === 'drv_doc_vence' && a.u === ana);
    ok(a7.some((a) => a.unaVez === `doc-vence:${reg.id}:7`) && a7.some((a) => a.unaVez === `doc-vence:${lic.id}:30`) === false, `el registro que vence en 6 días: su aviso de 7 días, con su llave de una vez (${a7.map((a) => a.unaVez).join(', ')})`);
    ok(a7.every((a) => typeof a.vars.fecha === 'string' && typeof a.vars.fecha_en === 'string'), 'el aviso lleva la fecha en ES y en EN');
    const llave = (await doc(seg.id)).object_key;
    await atrasar(`update driver_documents set updated_at = now() - interval '91 days' where id = $1::bigint`, [seg.id]);
    const b2 = await PAP.barrerPapeles();
    const dp = await doc(seg.id);
    ok(b2.purgados >= 1 && dp.status === 'purged' && dp.object_key === null && !almacen.has(llave), 'pasados 90 días, el archivo del reemplazado sale del almacén y la fila queda «purged» (sin llave)');
    ok((await v1(`select count(*)::int as n from audit_entries where action = 'repartidor.documento.purgar' and target_id = $1`, [ana])).n === 1, 'la purga deja su renglón de auditoría');
    ok((await PAP.enlaceDocumento(ana, seg.id)) === null, 'del purgado ya no hay enlace');

    console.log('\n5. «consider»: lo decide Confianza; la adversa en dos pasos');
    await X.papelesListos(bea);
    const pb = await pedir(bea);
    await PAP.simCompletarAntecedentes(bea, pb.inv, 'consider');
    ok((await verif(pb.verificacion)).status === 'consider' && (await estado(bea)).s === 'review', '«consider» del proveedor: queda a revisar, Bea no se activa');
    const d1 = await PAP.decidirAntecedentes(rafa, pb.verificacion, 'adverse', 'Nota de la prueba');
    const w = await verif(pb.verificacion);
    const dias = (new Date(w.adverse_wait_until) - new Date(w.pre_adverse_at)) / 864e5;
    ok(d1.ok && w.status === 'adverse_pending' && w.decided_by === rafa.id && dias >= 7, `paso 1: el aviso previo y la espera que pone la base (${dias.toFixed(1)} días corridos para 7 hábiles)`);
    ok(avisos.some((a) => a.u === bea && a.tpl === 'drv_antecedentes_aviso'), 'a Bea le llega que revise el aviso del proveedor');
    const b3 = await PAP.barrerPapeles();
    ok(b3.finales === 0 && (await verif(pb.verificacion)).status === 'adverse_pending', 'antes de la espera, el barrido no manda el aviso final');
    await atrasar(`update driver_background_checks set pre_adverse_at = now() - interval '12 days', adverse_wait_until = now() - interval '1 hour' where id = $1::bigint`, [pb.verificacion]);
    const b4 = await PAP.barrerPapeles();
    ok(b4.finales === 1 && (await verif(pb.verificacion)).status === 'adverse_final', 'pasada la espera: paso 2, el aviso final');
    ok((await v1(`select count(*)::int as n from audit_entries where action = 'repartidor.antecedentes.adversa_final' and target_id = $1`, [bea])).n === 1, 'el aviso final queda en la auditoría');
    ok(!(await vigentes(bea)) && (await estado(bea)).s !== 'active', 'Bea no recibe');
  } catch (e) {
    ok(false, `se cortó: ${e.stack || e.message}`);
  } finally {
    if (X) await X.cerrar();
  }
  console.log(`\n${checks - fallas}/${checks} comprobaciones`);
  process.exit(fallas ? 1 : 0);
})();
