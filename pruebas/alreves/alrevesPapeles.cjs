// Prueba al revés del bloque 9w-5 (4 dic; decisión AZ; plan repartidor-envios-mandao.md §2.2, §5.4, §5.5 y §7.2): los papeles del repartidor independiente
// (0272). Dos partes:
//   A. La BASE (y el servidor) se niegan, en una transacción que se deshace al final (pruebas/lib/papeles-prueba.cjs; la base queda como estaba):
//      pedir la verificación sin consentimiento, con el de otra persona, de un aviso viejo, vencido o ya usado, sin los documentos o con el alta apagada;
//      que una regla (o el proveedor) apruebe un «consider», que lo decida quien no es de Confianza o la propia persona; saltarse la espera de la decisión
//      adversa (o ir al final con una disputa abierta, o escribir la espera a mano); leer el documento de otra persona (o el equipo de otra ciudad); el
//      enlace vencido, alargado o cambiado; el webhook repetido, sin firma, con otra firma o con el cuerpo cambiado; un documento vencido, que no es foto
//      ni PDF, fuera de privado/docs/, aprobado por su dueño o por quien no puede, editado o borrado; lo que es solo de inserción, editado.
//   B. Cada guardián nuevo (documentoVencidoNoRecibe, antecedentesSinDatoSensible, consentimientoAntesDePedir, adversaEnDosPasos, documentoNuncaPublico,
//      antecedentesWebhookFirmado) caza SU defecto sembrado ([guardián] en la salida) y un control que no debe caer; se restaura siempre y los guardianes
//      quedan limpios.
// Uso: PRUEBAS_DB_CONT=… DATABASE_URL=… node pruebas/alreves/alrevesPapeles.cjs   (la parte A se salta en la pasada de solo textos)
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process'), { createHash, createHmac } = require('crypto');
const R = ENT.RAIZ, SOLO_TEXTOS = !!process.env.ALREVES_SOLO_TEXTOS;
let bien = 0, total = 0;
const ok = (c, m) => { total++; if (c) { bien++; console.log(`  ✓ ${m}`); } else console.log(`  ✗ ${m}`); };
const corto = (e) => (e ?? 'pasó').slice(0, 90);

// ── A. La base ──
async function base() {
  if (SOLO_TEXTOS) return;
  if (!ENT.DBURL) { ok(false, 'falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); return; }
  console.log(`base: ${ENT.DB}`);
  let X = null;
  try {
    X = await require('../lib/papeles-prueba.cjs').preparar();
    const { PAP, P, almacen, suelta, falla, v1, atrasar, ana, bea, rafa, sole, cris, equipo, repartidor, subir, aprobar, banco, papelesListos, pedir, verif, fecha, estado } = X;
    const conMarca = (q, p = []) => falla(`select set_config('tl.antecedentes', '1', true), set_config('tl.antecedentes_equipo', '1', true); ${q}`, p);
    const evento = (type, object) => P.eventoSimulado(type, object);

    console.log('\nA1. Sin consentimiento no hay verificación');
    const sinDocs = await repartidor('Lalo');
    const avv = await PAP.avisoAntecedentes();
    const cLalo = await PAP.consentirAntecedentes(sinDocs, avv.version);
    let r = await PAP.pedirAntecedentes(sinDocs, cLalo.consentimiento);
    ok(!r.ok && /documentos aprobados/.test(r.msg.es), `sin los documentos aprobados no se pide (${r.ok ? 'pasó' : r.msg.es})`);
    await papelesListos(ana);
    r = await PAP.pedirAntecedentes(ana, null);
    ok(!r.ok, 'sin consentimiento: el servidor no pide');
    let e = await falla(`insert into driver_background_checks (user_id, city_id, consent_id, provider, package) values ($1, null, 999999999, 'simulador', 'driver_pro')`, [ana]);
    ok(!!e && /consentimiento/.test(e), `la base: con un consentimiento que no existe (${corto(e)})`);
    e = await falla(`insert into driver_background_checks (user_id, city_id, consent_id, provider, package) values ($1, null, $2, 'simulador', 'driver_pro')`, [ana, cLalo.consentimiento]);
    ok(!!e && /sin el consentimiento de esta persona/.test(e), `la base: con el consentimiento de OTRA persona (${corto(e)})`);
    const cViejo = await PAP.consentirAntecedentes(ana, avv.version);
    await atrasar(`update driver_background_consents set accepted_at = now() - interval '31 days' where id = $1::bigint`, [cViejo.consentimiento]);
    r = await PAP.pedirAntecedentes(ana, cViejo.consentimiento);
    ok(!r.ok && /consentimiento/.test(r.msg.es), `un consentimiento de hace 31 días no vale (${r.ok ? 'pasó' : r.msg.es})`);
    e = await falla(`insert into driver_background_checks (user_id, city_id, consent_id, provider, package, status, result) values ($1, null, $2, 'simulador', 'driver_pro', 'clear', 'clear')`, [ana, (await PAP.consentirAntecedentes(ana, avv.version)).consentimiento]);
    ok(!!e && /nace invitada/.test(e), `una verificación que nace aprobada (${corto(e)})`);
    e = await falla(`insert into driver_background_consents (user_id, city_id, disclosure_version) values ($1, null, 'no-existe')`, [ana]);
    ok(!!e, `consentir un aviso que no es el vigente (${corto(e)})`);
    // Un aviso nuevo (el abogado cambia el texto): el consentimiento de la versión anterior ya no vale.
    const cAntes = await PAP.consentirAntecedentes(ana, avv.version);
    await suelta(`insert into driver_background_disclosures (version, body, created_at) values ('fcra-prueba-nueva', (select body from driver_background_disclosures where version = $1), now() + interval '1 second')`, [avv.version]);
    r = await PAP.pedirAntecedentes(ana, cAntes.consentimiento);
    ok(!r.ok && /consentimiento/.test(r.msg.es), `con el aviso cambiado, el consentimiento anterior no vale (${r.ok ? 'pasó' : r.msg.es})`);
    r = await PAP.consentirAntecedentes(ana, avv.version);
    ok(!r.ok && /aviso cambió/.test(r.msg.es), 'consentir la versión anterior: «El aviso cambió. Léelo otra vez.»');
    const cBueno = await PAP.consentirAntecedentes(ana, 'fcra-prueba-nueva');
    await suelta(`update feature_flags set enabled = false where key = 'reparto.independientes'`);
    r = await PAP.pedirAntecedentes(ana, cBueno.consentimiento);
    ok(!r.ok && /no está disponible/.test(r.msg.es), `con el alta de independientes apagada no se pide (${r.ok ? 'pasó' : r.msg.es})`);
    await suelta(`update feature_flags set enabled = true where key = 'reparto.independientes'`);
    const pa = await PAP.pedirAntecedentes(ana, cBueno.consentimiento);
    ok(pa.ok, 'con su consentimiento vigente sí se pide');
    await suelta(`select antecedentes_retirar($1::bigint, $2::uuid)`, [pa.verificacion, rafa.id]); // 0275: retirarla es de una persona de Confianza
    e = await falla(`insert into driver_background_checks (user_id, city_id, consent_id, provider, package) values ($1, null, $2, 'simulador', 'driver_pro')`, [ana, cBueno.consentimiento]);
    ok(!!e, `un consentimiento vale para UNA verificación (${corto(e)})`);

    console.log('\nA2. «consider» lo decide una persona de Confianza, nunca una regla');
    const pc = await pedir(ana);
    await PAP.simCompletarAntecedentes(ana, pc.inv, 'consider');
    ok((await verif(pc.verificacion)).status === 'consider', 'el proveedor dice «consider»');
    const x = (await v1(`select antecedentes_aplicar($1::bigint, 'clear', 'clear', null) as x`, [pc.verificacion])).x;
    ok(x === 'ignorado' && (await verif(pc.verificacion)).status === 'consider', 'un «clear» tardío del proveedor sobre un «consider» se ignora');
    const rep = (await verif(pc.verificacion)).report_ref;
    const ev1 = evento('report.completed', { id: rep, object: 'report', status: 'complete', result: 'clear' });
    ok(await PAP.recibirEvento(ev1.cuerpo, ev1.firma) === 'ok' && (await verif(pc.verificacion)).status === 'consider', 'por el webhook, igual: sigue «consider»');
    e = await falla(`update driver_background_checks set status = 'clear' where id = $1::bigint`, [pc.verificacion]);
    ok(!!e && /sus funciones/.test(e), `cambiar el estado a mano (${corto(e)})`);
    e = await falla(`select set_config('tl.antecedentes', '1', true); update driver_background_checks set status = 'clear' where id = ${Number(pc.verificacion)}`);
    ok(!!e && /lo decide una persona/.test(e), `una regla (con la marca de las funciones, sin persona) aprueba un «consider» (${corto(e)})`);
    e = await conMarca(`update driver_background_checks set status = 'clear', decided_by = '${sole.id}' where id = ${Number(pc.verificacion)}`);
    ok(!!e && /lo decide una persona/.test(e), `lo aprueba alguien sin Confianza › aprobar (${corto(e)})`);
    r = await PAP.decidirAntecedentes(sole, pc.verificacion, 'approve', 'Nota de la prueba');
    ok(!r.ok && /permiso/.test(r.msg.es), 'el servidor: soporte no decide');
    r = await PAP.decidirAntecedentes(cris, pc.verificacion, 'approve', 'Nota de la prueba');
    ok(!r.ok, 'el servidor: el equipo de otra ciudad no la ve');
    // Una persona del equipo que también reparte: su verificación la decide otra persona.
    const dora = await equipo('Dora', 'admin');
    await suelta(`insert into driver_profiles (user_id, city_id, display_name) values ($1, 'hzl', 'Dora Prueba')`, [dora.id]);
    const dLic = await subir(dora.id, 'license');
    r = await PAP.revisarDocumento(dora, dLic.id, { aprobar: true, nota: 'Nota de la prueba' });
    ok(!r.ok && /tuyo/.test(r.msg.es), `nadie aprueba su propio documento (${r.ok ? 'pasó' : r.msg.es})`);
    e = await falla(`update driver_documents set status = 'approved', reviewed_by = $2::uuid where id = $1::bigint`, [dLic.id, dora.id]);
    ok(!!e && /su propio/.test(e), `la base, igual (${corto(e)})`);
    await papelesListos(dora.id);
    const pd = await pedir(dora.id);
    await PAP.simCompletarAntecedentes(dora.id, pd.inv, 'consider');
    r = await PAP.decidirAntecedentes(dora, pd.verificacion, 'approve', 'Nota de la prueba');
    ok(!r.ok && /tuya/.test(r.msg.es), `nadie decide su propia verificación (${r.ok ? 'pasó' : r.msg.es})`);
    e = await falla(`select antecedentes_decidir($1::bigint, $2::uuid, 'approve')`, [pd.verificacion, dora.id]);
    ok(!!e && /lo decide una persona/.test(e), `la base, igual (${corto(e)})`);
    ok((await estado(ana)).s !== 'active', 'con «consider» sin decidir, Ana no se activa');

    console.log('\nA3. La decisión adversa no se salta la espera');
    e = await conMarca(`update driver_background_checks set status = 'adverse_final' where id = ${Number(pc.verificacion)}`);
    ok(!!e && /paso inválido/.test(e), `de «consider» al aviso final, sin el previo (${corto(e)})`);
    r = await PAP.decidirAntecedentes(rafa, pc.verificacion, 'adverse', 'Nota de la prueba');
    ok(r.ok && r.estado === 'adverse_pending', 'paso 1 por Confianza: el aviso previo');
    e = await falla(`select antecedentes_adversa_final($1::bigint)`, [pc.verificacion]);
    ok(!!e && /espera/.test(e), `el aviso final antes de la espera (${corto(e)})`);
    e = await conMarca(`update driver_background_checks set status = 'adverse_final', adverse_wait_until = now() - interval '1 day' where id = ${Number(pc.verificacion)}`);
    ok(!!e && /espera/.test(e), `escribir la espera a mano junto con el final (la base la ignora) (${corto(e)})`);
    e = await falla(`update driver_background_checks set adverse_wait_until = now() where id = $1::bigint`, [pc.verificacion]);
    ok(!!e && /no se edita/.test(e), `acortar la espera sin cambiar el estado (${corto(e)})`);
    ok((await PAP.barrerPapeles()).finales === 0, 'el barrido no manda el final antes de tiempo');
    const disp = evento('report.disputed', { id: rep, object: 'report', status: 'dispute' });
    ok(await PAP.recibirEvento(disp.cuerpo, disp.firma) === 'ok', 'la persona disputa con el proveedor (webhook)');
    await atrasar(`update driver_background_checks set pre_adverse_at = now() - interval '12 days', adverse_wait_until = now() - interval '1 hour' where id = $1::bigint`, [pc.verificacion]);
    ok((await v1(`select antecedentes_adversa_final($1::bigint) as x`, [pc.verificacion])).x === 'adverse_pending', 'pasada la espera, con la disputa abierta, la función del barrido no cierra');
    e = await falla(`select set_config('tl.antecedentes', '1', true); update driver_background_checks set status = 'adverse_final' where id = ${Number(pc.verificacion)}`);
    ok(!!e && /disputa abierta/.test(e), `ni a mano con la marca de las funciones (${corto(e)})`);
    ok((await PAP.barrerPapeles()).finales === 0 && (await verif(pc.verificacion)).status === 'adverse_pending', 'y el barrido tampoco lo manda');
    r = await PAP.decidirAntecedentes(rafa, pc.verificacion, 'adverse_final', 'Nota de la prueba');
    ok(!r.ok && /sigue abierta/.test(r.msg.es), `ni Confianza con la disputa abierta (${r.ok ? 'pasó' : r.msg.es})`);
    // 5 dic (9w-12d; el mapa de Checkr) · «report.resumed» sigue a una PAUSA del reporte, no cierra la disputa: se anota «ignorado» y la disputa sigue abierta.
    const res = evento('report.resumed', { id: rep, object: 'report', status: 'complete' });
    ok(await PAP.recibirEvento(res.cuerpo, res.firma) === 'ok' && (await v1(`select outcome from driver_background_events where event_id = $1`, [JSON.parse(res.cuerpo).id])).outcome === 'ignorado', 'report.resumed se anota «ignorado» (no es el cierre de la disputa)');
    r = await PAP.decidirAntecedentes(rafa, pc.verificacion, 'adverse_final', 'Nota de la prueba');
    ok(!r.ok && /sigue abierta/.test(r.msg.es), `con report.resumed la disputa SIGUE abierta para Confianza (${r.ok ? 'pasó' : r.msg.es})`);
    // La disputa la cierra el reporte que vuelve completo (report.completed durante la disputa): la señal (revisado) y el cierre, juntos.
    const corr = evento('report.completed', { id: rep, object: 'report', status: 'complete', result: 'clear' });
    ok(await PAP.recibirEvento(corr.cuerpo, corr.firma) === 'ok', 'el proveedor corrige el reporte tras la disputa («clear»): eso la cierra');
    const vc = await verif(pc.verificacion);
    ok(vc.status === 'adverse_pending' && vc.revised_result === 'clear' && (await v1(`select dispute_closed_at is not null as x from driver_background_checks where id = $1::bigint`, [pc.verificacion])).x, `queda la señal para Confianza (revisado: ${vc.revised_result}), la disputa cerrada y nada se decide solo (${vc.status})`);
    ok((await PAP.barrerPapeles()).finales === 0 && (await verif(pc.verificacion)).status === 'adverse_pending', 'cerrada la disputa, el barrido SIGUE sin mandar el final: tras una disputa decide una persona');
    ok((await v1(`select antecedentes_adversa_final($1::bigint) as x`, [pc.verificacion])).x === 'adverse_pending', 'la función del barrido tampoco lo cierra (hubo disputa)');
    ok((await PAP.barrerPapeles()).finales === 0 && (await verif(pc.verificacion)).status === 'adverse_pending', 'con el reporte corregido, el barrido no manda el final');
    e = await falla(`select set_config('tl.antecedentes', '1', true); update driver_background_checks set status = 'adverse_final' where id = ${Number(pc.verificacion)}`);
    ok(!!e && /persona de Confianza/.test(e), `tras la disputa, el final por una regla (la marca de las funciones, sin persona) (${corto(e)})`);
    e = await falla(`select antecedentes_decidir($1::bigint, $2::uuid, 'adverse_final')`, [pc.verificacion, sole.id]);
    ok(!!e && /persona de Confianza/.test(e), `ni por alguien sin Confianza › aprobar (${corto(e)})`);
    e = await falla(`update driver_background_checks set revised_result = 'consider', revised_at = now() where id = $1::bigint`, [pc.verificacion]);
    ok(!!e && /los anota el proveedor/.test(e), `la señal del reporte corregido, escrita a mano (${corto(e)})`);
    r = await PAP.decidirAntecedentes(rafa, pc.verificacion, 'adverse_final', 'Nota de la prueba');
    const vf = await verif(pc.verificacion);
    ok(r.ok && vf.status === 'adverse_final' && vf.decided_by === rafa.id, `el aviso final tras la disputa lo decide una persona de Confianza (${r.ok ? vf.status : r.msg.es})`);
    e = await conMarca(`update driver_background_checks set status = 'clear', decided_by = '${rafa.id}' where id = ${Number(pc.verificacion)}`);
    ok(!!e && /paso inválido/.test(e), `una decisión final no se deshace (${corto(e)})`);

    console.log('\nA4. El documento de otra persona');
    const dAna = (await v1(`select id::text from driver_documents where user_id = $1 and kind = 'insurance' and status = 'approved'`, [ana])).id;
    ok((await PAP.enlaceDocumento(bea, dAna)) === null, 'Bea no pide el enlace del documento de Ana');
    ok((await PAP.enlaceDocumento(cris.id, dAna, cris)) === null, 'el equipo de otra ciudad, tampoco');
    ok((await PAP.enlaceDocumento(rafa.id, dAna, null)) === null, 'alguien del equipo sin su fila del equipo (como cualquier cuenta), tampoco');
    ok((await PAP.enlaceDocumento(sole.id, dAna, sole)) === null, 'soporte (Repartidores › ver, sin aprobar) no abre la foto de la licencia: mínimo privilegio');
    {
      const Ss = createHash('sha256').update(`tl-documentos-repartidor:${process.env.AUTH_SECRET}`).digest('hex'), h = Math.floor(Date.now() / 1000) + 60;
      ok(!(await PAP.documentoParaEntregar(dAna, { h: String(h), f: createHmac('sha256', Ss).update(`${dAna}.${sole.id}.${h}`).digest('hex') }, sole.id, sole)).ok, 'ni con un enlace bien firmado para ella: la ruta vuelve a mirar el permiso');
      const dq = await subir(await repartidor('Quique'), 'license');
      ok((await PAP.documentosPorRevisar(sole)).filas.some((f) => f.id === dq.id), 'soporte sí ve la cola (sin el archivo)');
      ok((await PAP.enlaceDocumento(rafa.id, dAna, rafa)) !== null, 'control: quien revisa (Repartidores › aprobar) sí lo abre');
    }
    const eAna = await PAP.enlaceDocumento(ana, dAna);
    const q = Object.fromEntries(new URL(eAna.url, 'http://x').searchParams);
    ok(!(await PAP.documentoParaEntregar(dAna, q, bea, null)).ok, 'el enlace de Ana abierto con la sesión de Bea: no');
    ok(!(await PAP.documentoParaEntregar(dAna, q, sole.id, sole)).ok, 'ni con la de alguien del equipo (el enlace es de quien lo pidió)');
    const otroDoc = (await v1(`select id::text from driver_documents where user_id = $1 and kind = 'license' and status = 'approved'`, [ana])).id;
    ok(!(await PAP.documentoParaEntregar(otroDoc, q, ana, null)).ok, 'la firma de un documento no abre otro');
    ok((await PAP.documentoParaEntregar(dAna, q, ana, null)).ok, 'control: Ana con su enlace sí');
    const docs = await PAP.documentosPorRevisar(cris);
    ok(docs.filas.every((f) => f.ciudad === 'alw'), 'la cola de otra ciudad no trae los de Hazleton');
    ok((await PAP.documentosPorRevisar(sole)).filas.every((f) => !('object_key' in f)) && !JSON.stringify(await PAP.misPapeles(ana)).includes('privado/'), 'ni la cola ni Cuenta › Documentos traen la llave del archivo');

    console.log('\nA5. El enlace vencido, alargado o cambiado');
    const ahora = Date.now();
    ok(!(await PAP.documentoParaEntregar(dAna, q, ana, null, ahora + 301e3)).ok, 'a los 5 minutos y un segundo ya no abre');
    ok(!(await PAP.documentoParaEntregar(dAna, { h: String(Number(q.h) + 60), f: q.f }, ana, null)).ok, 'alargado a mano (otra hora con la misma firma): no');
    ok(!(await PAP.documentoParaEntregar(dAna, { h: q.h, f: q.f.replace(/^./, (c) => (c === 'a' ? 'b' : 'a')) }, ana, null)).ok, 'con la firma cambiada: no');
    const S = createHash('sha256').update(`tl-documentos-repartidor:${process.env.AUTH_SECRET}`).digest('hex');
    const lejos = Math.floor(ahora / 1000) + 3600;
    ok(!(await PAP.documentoParaEntregar(dAna, { h: String(lejos), f: createHmac('sha256', S).update(`${dAna}.${ana}.${lejos}`).digest('hex') }, ana, null)).ok, 'bien firmado pero por una hora (más de 5 minutos): no');
    ok(!(await PAP.documentoParaEntregar(dAna, { h: q.h, f: null }, ana, null)).ok && !(await PAP.documentoParaEntregar(dAna, { h: null, f: q.f }, ana, null)).ok, 'sin la hora o sin la firma: no');

    console.log('\nA6. El webhook: firmado y una vez');
    const nuevo = await repartidor('Nico'); await papelesListos(nuevo);
    const pn = await pedir(nuevo);
    const cand = (await v1(`select candidate_ref from driver_background_checks where id = $1::bigint`, [pn.verificacion])).candidate_ref;
    const ok1 = evento('invitation.completed', { id: pn.inv, object: 'invitation', status: 'completed', candidate_id: cand, report_id: 'rep_prueba_9w5', ssn: '123-45-6789', dob: '1990-01-02', first_name: 'Nico' });
    ok(await PAP.recibirEvento(ok1.cuerpo, null) === 'firma', 'sin firma: no entra');
    ok(await PAP.recibirEvento(ok1.cuerpo, 'f'.repeat(64)) === 'firma', 'con otra firma: no entra');
    ok(await PAP.recibirEvento(ok1.cuerpo, createHmac('sha256', 'otro-secreto').update(ok1.cuerpo).digest('hex')) === 'firma', 'firmado con otro secreto: no entra');
    ok(await PAP.recibirEvento(ok1.cuerpo.replace('completed', 'expired'), ok1.firma) === 'firma', 'con el cuerpo cambiado: no entra');
    ok((await verif(pn.verificacion)).status === 'invited', 'nada de eso movió la verificación');
    ok(await PAP.recibirEvento(ok1.cuerpo, ok1.firma) === 'ok' && (await verif(pn.verificacion)).status === 'pending', 'el bueno entra una vez');
    ok(await PAP.recibirEvento(ok1.cuerpo, ok1.firma) === 'repetido', 'el mismo evento otra vez: repetido');
    const id1 = JSON.parse(ok1.cuerpo).id;
    ok((await v1(`select count(*)::int as n from driver_background_events where event_id = $1`, [id1])).n === 1, 'y queda anotado UNA vez');
    const fila = await v1(`select to_jsonb(e)::text as t from driver_background_events e where event_id = $1`, [id1]);
    ok(!/123-45-6789|1990-01-02|Nico/.test(fila.t), 'del evento no queda el SSN, la fecha de nacimiento ni el nombre que traía el cuerpo');
    const noJson = '{"id":', firmaNoJson = createHmac('sha256', P.secretoWebhook()).update(noJson).digest('hex');
    ok(await PAP.recibirEvento(noJson, firmaNoJson) === 'json', 'firmado pero roto: no entra');
    e = await falla(`update driver_background_events set outcome = 'ignorado' where event_id = $1`, [id1]);
    ok(!!e, `los eventos son solo de inserción (${corto(e)})`);

    console.log('\nA7. Los documentos');
    const antesV = almacen.size;
    r = await subir(bea, 'license', fecha(-1));
    ok(!r.ok && /venc/.test(r.msg.es), `un documento ya vencido no se sube (${r.ok ? 'pasó' : r.msg.es})`);
    ok(almacen.size === antesV && (await v1(`select count(*)::int as n from driver_documents where user_id = $1`, [bea])).n === 0, 'y su archivo no queda en el almacén (ni la fila)');
    const antes = almacen.size;
    r = await subir(bea, 'license', fecha(100), 'texto');
    ok(!r.ok && /foto ni un PDF/.test(r.msg.es) && almacen.size === antes, 'lo que no es foto ni PDF no se guarda');
    r = await PAP.guardarDocumento(bea, { tipo: 'pasaporte', vence: fecha(100), ...(await X.archivo()) });
    ok(!r.ok, 'un tipo que no existe');
    e = await falla(`insert into driver_documents (user_id, city_id, kind, object_key, content_type, bytes, expires_on) values ($1, null, 'license', 'publico/x.jpg', 'image/jpeg', 10, current_date + 100)`, [bea]);
    ok(!!e, `un documento fuera de privado/docs/ (${corto(e)})`);
    const dB0 = await subir(bea, 'license');
    const dB = await subir(bea, 'license');
    ok(dB0.ok && dB.ok && (await v1(`select status from driver_documents where id = $1::bigint`, [dB0.id])).status === 'replaced', 'subir otra vez el mismo tipo mientras está pendiente: el anterior queda reemplazado (uno pendiente por tipo)');
    r = await PAP.revisarDocumento(sole, dB.id, { aprobar: true, nota: 'Nota de la prueba' });
    ok(!r.ok && /permiso/.test(r.msg.es), 'soporte (sin Repartidores › aprobar) no aprueba');
    e = await falla(`update driver_documents set status = 'approved', reviewed_by = $2::uuid where id = $1::bigint`, [dB.id, sole.id]);
    ok(!!e && /persona del equipo con permiso/.test(e), `la base, igual (${corto(e)})`);
    e = await falla(`update driver_documents set status = 'approved' where id = $1::bigint`, [dB.id]);
    ok(!!e, `aprobado sin persona (una regla) (${corto(e)})`);
    r = await PAP.revisarDocumento(rafa, dB.id, { aprobar: false, nota: 'Nota de la prueba' });
    ok(!r.ok && /motivo/.test(r.msg.es), 'rechazar sin el motivo de la lista');
    e = await falla(`update driver_documents set expires_on = expires_on + 365 where id = $1::bigint`, [dB.id]);
    ok(!!e, `alargar el vencimiento de un documento (${corto(e)})`);
    e = await falla(`update driver_documents set object_key = null where id = $1::bigint`, [dB.id]);
    ok(!!e, `quitar el archivo sin purgar (${corto(e)})`);
    e = await falla(`delete from driver_documents where id = $1::bigint`, [dB.id]);
    ok(!!e && /nada se borra/.test(e), `borrar un documento (${corto(e)})`);
    await atrasar(`update driver_documents set expires_on = hoy_en_ciudad(city_id) - 1 where id = $1::bigint`, [dB.id]);
    r = await aprobar(rafa, dB.id);
    ok(!r.ok && /venc/.test(r.msg.es), `aprobar un documento que ya venció (${r.ok ? 'pasó' : r.msg.es})`);
    for (const t of ['driver_background_consents', 'driver_background_disclosures']) {
      e = await falla(`delete from ${t} where ${t === 'driver_background_consents' ? 'user_id' : 'version'} = $1`, [t === 'driver_background_consents' ? ana : avv.version]);
      ok(!!e && /solo de inserción/.test(e), `${t} es solo de inserción (${corto(e)})`);
    }
    await suelta(`update feature_flags set enabled = false where key = 'reparto.independientes'`);
    r = await subir(bea, 'insurance');
    ok(!r.ok && /no está disponible/.test(r.msg.es), 'con el alta apagada no se sube');
    await suelta(`update feature_flags set enabled = true where key = 'reparto.independientes'`);

    console.log('\nA8. Vencido no recibe');
    await papelesListos(bea);
    const pbea = await pedir(bea);
    await PAP.simCompletarAntecedentes(bea, pbea.inv, 'clear');
    ok((await estado(bea)).s === 'active', 'Bea activa');
    await atrasar(`update driver_documents set expires_on = hoy_en_ciudad(city_id) - 1 where user_id = $1::uuid and kind = 'registration' and status = 'approved'`, [bea]);
    ok(!(await v1(`select driver_papeles_vigentes($1::uuid) as x`, [bea])).x && !(await v1(`select driver_indep_requisitos($1::uuid) as x`, [bea])).x, 'con el registro vencido (aún sin barrer), ni driver_papeles_vigentes ni driver_indep_requisitos');
    e = await falla(`update driver_profiles set indep_status = 'paused' where user_id = '${bea}'; update driver_profiles set indep_status = 'active' where user_id = '${bea}'`);
    ok(!!e && /no cumple/.test(e), `nadie la vuelve a activar a mano (${corto(e)})`);
    await atrasar(`update driver_background_checks set renew_due = hoy_en_ciudad(city_id) - 1 where id = $1::bigint`, [pbea.verificacion]);
    await atrasar(`update driver_documents set expires_on = hoy_en_ciudad(city_id) + 100 where user_id = $1::uuid and kind = 'registration' and status = 'approved'`, [bea]);
    await PAP.barrerPapeles();
    const eb = await estado(bea);
    ok((await verif(pbea.verificacion)).status === 'expired' && eb.s === 'paused' && eb.r === 'antecedentes', `la verificación que tocaba renovar vence y la pausa (${eb.s}, ${eb.r})`);

    console.log('\nA9. Fuera de orden, la cuenta de pagos al final y la renovación');
    const olga = await repartidor('Olga'); await papelesListos(olga);
    const po = await pedir(olga);
    const co = (await v1(`select candidate_ref from driver_background_checks where id = $1::bigint`, [po.verificacion])).candidate_ref;
    const disp0 = evento('report.disputed', { id: 'rep_olga_9w5', object: 'report', status: 'dispute', candidate_id: co, invitation_id: po.inv });
    let lanzo = await PAP.recibirEvento(disp0.cuerpo, disp0.firma).then(() => null, (x) => String(x.message));
    ok(!!lanzo && /antes que el reporte/.test(lanzo), `una disputa antes del reporte no se anota: se lanza (500) y el proveedor reintenta (${corto(lanzo)})`);
    ok((await v1(`select count(*)::int as n from driver_background_events where event_id = $1`, [JSON.parse(disp0.cuerpo).id])).n === 0, 'y el evento no queda como procesado');
    const rc = evento('report.completed', { id: 'rep_olga_9w5', object: 'report', status: 'complete', result: 'clear', candidate_id: co, invitation_id: po.inv });
    ok(await PAP.recibirEvento(rc.cuerpo, rc.firma) === 'ok', 'el reporte llega ANTES que la invitación completada');
    ok((await verif(po.verificacion)).status === 'clear' && (await estado(olga)).s === 'active', `y se aplica igual (en curso y después «clear»): ${(await verif(po.verificacion)).status}, ${(await estado(olga)).s}`);
    const ic = evento('invitation.completed', { id: po.inv, object: 'invitation', status: 'completed', candidate_id: co, report_id: 'rep_olga_9w5' });
    ok(await PAP.recibirEvento(ic.cuerpo, ic.firma) === 'ok' && (await verif(po.verificacion)).status === 'clear', 'la invitación completada que llega después no la mueve');
    // 5 dic (9w-12d) · report.resumed (la vuelta de una pausa) sin disputa: no es un cierre, se anota «ignorado» y nada cambia.
    const res0 = evento('report.resumed', { id: 'rep_olga_9w5', object: 'report', status: 'complete' });
    ok(await PAP.recibirEvento(res0.cuerpo, res0.firma) === 'ok' && (await verif(po.verificacion)).status === 'clear', 'report.resumed sin disputa: ignorado, la verificación no se mueve');
    // La cuenta de pagos es lo último en arreglarse: el barrido activa.
    const pia = await repartidor('Pia'); await papelesListos(pia);
    const pp = await pedir(pia);
    await atrasar(`update driver_stripe_accounts set payouts_enabled = false where user_id = $1::uuid`, [pia]);
    await PAP.simCompletarAntecedentes(pia, pp.inv, 'clear');
    ok((await verif(pp.verificacion)).status === 'clear' && (await estado(pia)).s === 'review', `con los pagos caídos, el «clear» no la activa (${(await estado(pia)).s})`);
    await atrasar(`update driver_stripe_accounts set payouts_enabled = true where user_id = $1::uuid`, [pia]);
    ok((await estado(pia)).s === 'review', 'Stripe vuelve: nada la dispara en la base');
    X.avisos.length = 0;
    await PAP.barrerPapeles();
    ok((await estado(pia)).s === 'active', `el barrido la activa (${(await estado(pia)).s})`);
    ok(X.avisos.some((a) => a.u === pia && a.tpl === 'drv_indep_activo'), 'y le avisa que ya puede recibir');
    // La renovación con la «clear» todavía al día no la pausa; un «consider» nuevo sí.
    const pr2 = await pedir(pia);
    ok((await estado(pia)).s === 'active' && (await v1(`select driver_papeles_vigentes($1::uuid) as x`, [pia])).x, 'pedir la renovación con la «clear» al día: sigue activa');
    await PAP.barrerPapeles();
    ok((await estado(pia)).s === 'active', 'y el barrido no la pausa');
    await PAP.simCompletarAntecedentes(pia, pr2.inv, 'consider');
    const ep = await estado(pia);
    ok(ep.s === 'paused' && ep.r === 'antecedentes', `la renovación sale «consider»: manda la más nueva con resultado, en pausa (${ep.s}, ${ep.r})`);
  } catch (e) {
    ok(false, `la parte A se cortó: ${e.stack || e.message}`);
  } finally {
    if (X) await X.cerrar();
  }
}

// ── B. Los guardianes ──
const M91 = 'packages/db/migrations/0391_rls_tablas_delicadas.sql'; // E5 · su última definición (exige quién pide al empezar; el resto igual)
const M32 = 'packages/db/migrations/1132_papeles_vuelven_a_revision.sql'; // la última driver_documentos_vigentes
const M49 = 'packages/db/migrations/0449_papeles_lecturas_exigen_quien.sql'; // 14 dic · Seguridad · S-20: driver_documentos_vigentes y driver_antecedentes_vigentes, su última definición
const M84 = 'packages/db/migrations/0284_papeles_antecedentes_cierre.sql'; // 5 dic (9w-12d): papeles_barrido y antecedentes_aplicar, su última definición
const MIG = 'packages/db/migrations/0272_repartidor_papeles.sql', L = 'apps/web/lib/repartidor-papeles.ts', PR = 'apps/web/lib/antecedentes-proveedor.ts',
  RT = 'apps/web/app/api/repartidor/documento/[id]/route.ts', W = 'apps/web/app/api/repartidor/antecedentes/webhook/route.ts', TE = 'apps/web/lib/repartidor-terminos.ts', BA = 'apps/web/lib/barrido.ts';
const ANCLA = 'export const MAX_DOC = 10 * 1024 * 1024;';
const extra = (x) => `${ANCLA}\n${x}`;
const ANCLA_TE = 'const no = (es: string, en: string) => ({ ok: false as const, msg: { es, en } });';
const extraTE = (q) => `${ANCLA_TE}\nexport const sembrado = () => \`${q}\`;`;
const FIN_MIG = 'on conflict (key) do nothing;\n\ncommit;';
const alFinalMig = (x) => `on conflict (key) do nothing;\n\n${x}\n\ncommit;`;
// Seguridad · S-02 (0466) · driver_indep_requisitos y driver_puede_recibir_indep las redefine 0466 (exigen quién pide; la lógica, la de 0271 y 0272):
// sus casos siembran en la última definición, y la que se añade va al final de ese archivo (después de la suya).
const ULT = require('../lib/ultima-fn.cjs').archivoUltimaFn;
const REQ = ULT('driver_indep_requisitos'), PRI = ULT('driver_puede_recibir_indep');
const FIN_PRI = '\n\ncommit;';
const alFinalPri = (x) => `\n\n${x}\n\ncommit;`;
// [guardián, forma, archivo, texto a cambiar, defecto, debe caer]
const casos = [
  ['documentoVencidoNoRecibe', 'el vencimiento con current_date (no la fecha de la ciudad)', M32, "d.kind in ('license', 'insurance', 'registration') and d.expires_on >= hoy_en_ciudad(d.city_id)\n             and", "d.kind in ('license', 'insurance', 'registration') and d.expires_on >= current_date\n             and", true],
  ['documentoVencidoNoRecibe', 'los papeles sin los antecedentes', MIG, 'select driver_documentos_vigentes(u) and driver_antecedentes_vigentes(u)', 'select driver_documentos_vigentes(u)', true],
  ['documentoVencidoNoRecibe', 'lo que exige ser activo, sin los papeles', REQ, '  return driver_papeles_vigentes(u)\n     and exists', '  return true\n     and exists', true],
  ['documentoVencidoNoRecibe', 'al vencer no se pausa', M91, "    update driver_profiles set indep_status = 'paused', indep_status_reason = falta where user_id = u;\n    return 'paused';", "    return 'paused';", true],
  ['documentoVencidoNoRecibe', 'el barrido sin la red de seguridad', M91, "    if not driver_papeles_vigentes(u) then perform driver_indep_al_dia(u); np := np + 1; end if;", "    if not driver_papeles_vigentes(u) then np := np + 1; end if;", true],
  ['documentoVencidoNoRecibe', 'la red de seguridad sin tope (todos cada minuto)', M91, "tanda integer := least(greatest(coalesce(lim, 500), 1), 200);", "tanda integer := 1000000;", true],
  ['documentoVencidoNoRecibe', 'la red de seguridad sin su cursor (siempre los mismos)', M91, "  update papeles_barrido_marca set ultimo = case when n < tanda then null else ult::text end where k = 'activos';\n", '', true],
  ['documentoVencidoNoRecibe', 'el despacho (9w-4) sin mirar los papeles', PRI, FIN_PRI, alFinalPri("create or replace function driver_puede_recibir_indep(u uuid) returns boolean language sql stable as $$\n  select exists (select 1 from driver_profiles p where p.user_id = u and p.indep_status = 'active')\n$$;"), true],
  ['documentoVencidoNoRecibe', 'pedir la renovación pausa al activo', M49, 'where c.user_id = u and c.completed_at is not null order by c.id desc limit 1', 'where c.user_id = u order by c.id desc limit 1', true],
  ['documentoVencidoNoRecibe', 'el barrido no activa a quien ya cumple', M91, "    if driver_indep_requisitos(u) and driver_indep_al_dia(u) = 'active' then act := act || u; end if;", "    if false then act := act || u; end if;", true],
  ['documentoVencidoNoRecibe', 'el código activa a mano', L, ANCLA, extra("export const sembrado = () => `update driver_profiles set indep_status = 'active' where user_id = $1`;"), true],
  ['documentoVencidoNoRecibe', 'el barrido central sin los papeles', BA, '        ["papeles", async () => (await import("./repartidor-papeles")).barrerPapeles()],\n', '', true],
  ['documentoVencidoNoRecibe', 'control: el despacho que llama a driver_papeles_vigentes', PRI, FIN_PRI, alFinalPri("create or replace function driver_puede_recibir_indep(u uuid) returns boolean language sql stable as $$\n  select driver_papeles_vigentes(u) and exists (select 1 from driver_profiles p where p.user_id = u and p.indep_status = 'active')\n$$;"), false],
  ['antecedentesSinDatoSensible', 'una columna con el SSN', MIG, '  package            text not null check', '  ssn_last4          text,\n  package            text not null check', true],
  ['antecedentesSinDatoSensible', 'la fecha de nacimiento', MIG, '  package            text not null check', '  date_of_birth      date,\n  package            text not null check', true],
  ['antecedentesSinDatoSensible', 'el evento guarda su cuerpo', MIG, "  outcome     text not null check (outcome in ('aplicado', 'ignorado', 'sin_verificacion')),", "  payload     jsonb,\n  outcome     text not null check (outcome in ('aplicado', 'ignorado', 'sin_verificacion')),", true],
  ['antecedentesSinDatoSensible', 'el reporte en una columna añadida', MIG, FIN_MIG, alFinalMig('alter table driver_background_checks add column if not exists report_body jsonb;'), true],
  ['antecedentesSinDatoSensible', 'leerEvento copia el cuerpo entero', PR, '    id: e.id, tipo: e.type, objeto: ref(o.id),', '    ...o, id: e.id, tipo: e.type, objeto: ref(o.id),', true],
  ['antecedentesSinDatoSensible', 'el servidor lee el SSN', L, ANCLA, extra('export const sembrado = (x: { ssn: string }) => x.ssn;'), true],
  ['antecedentesSinDatoSensible', 'el cuerpo del evento a un log', L, '  let crudo: unknown;\n', '  console.log("evento", cuerpo);\n  let crudo: unknown;\n', true],
  ['antecedentesSinDatoSensible', 'control: el servidor lee el estado', L, ANCLA, extra('export const sembrado = (x: { estado: string }) => x.estado;'), false],
  ['consentimientoAntesDePedir', 'el consentimiento de cualquiera', MIG, 'if c.id is null or c.user_id is distinct from new.user_id then raise', 'if c.id is null then raise', true],
  ['consentimientoAntesDePedir', 'el consentimiento de un aviso viejo', MIG, "    if c.disclosure_version is distinct from vigente then raise exception 'driver_background_checks: el consentimiento es de un aviso que ya no está vigente'; end if;\n", '', true],
  ['consentimientoAntesDePedir', 'el consentimiento no vence', MIG, "c.accepted_at < now() - interval '30 days'", "c.accepted_at < now() - interval '3650 days'", true],
  ['consentimientoAntesDePedir', 'la verificación sin consentimiento', MIG, '  consent_id         bigint not null unique references', '  consent_id         bigint references', true],
  ['consentimientoAntesDePedir', 'el consentimiento editable', MIG, 'create trigger driver_background_consents_inmutable before update or delete on driver_background_consents for each row execute function papeles_solo_insercion();', '', true],
  ['consentimientoAntesDePedir', 'pedir al proveedor antes de la fila', L, '  let id: string;\n', '  await P.crearInvitacion("bgc-antes");\n  let id: string;\n', true],
  ['consentimientoAntesDePedir', 'otro archivo crea verificaciones', TE, ANCLA_TE, extraTE('insert into driver_background_checks (user_id, consent_id) values ($1, $2)'), true],
  ['consentimientoAntesDePedir', 'la fecha del consentimiento desde el código', TE, ANCLA_TE, extraTE('insert into driver_background_consents (user_id, disclosure_version, accepted_at) values ($1, $2, $3)'), true],
  ['consentimientoAntesDePedir', 'control: otro archivo lee los consentimientos', TE, ANCLA_TE, extraTE('select id from driver_background_consents where user_id = $1'), false],
  ['adversaEnDosPasos', 'el aviso final sin la espera', MIG, "    if old.adverse_wait_until is null or now() < old.adverse_wait_until then raise exception 'driver_background_checks: la espera de la decisión adversa no ha terminado'; end if;\n", '', true],
  ['adversaEnDosPasos', 'el aviso final con la disputa abierta', MIG, "    if old.disputed_at is not null and old.dispute_closed_at is null then raise exception 'driver_background_checks: hay una disputa abierta con el proveedor'; end if;\n", '', true],
  ['adversaEnDosPasos', 'de «consider» al final, sin el previo', MIG, "(old.status = 'consider' and new.status in ('clear', 'adverse_pending', 'cancelled'))", "(old.status = 'consider' and new.status in ('clear', 'adverse_pending', 'adverse_final', 'cancelled'))", true],
  ['adversaEnDosPasos', '«consider» aprobado por una regla', MIG, "if not equipo or quien is null or not equipo_puede(quien, 'conf', 'aprobar') or cuenta_que_queda(quien) = cuenta_que_queda(new.user_id) then\n      raise exception 'driver_background_checks: «consider»", "if quien is not null and not equipo_puede(quien, 'conf', 'aprobar') then\n      raise exception 'driver_background_checks: «consider»", true],
  ['adversaEnDosPasos', 'tras la disputa, el final sin persona', MIG, "    if old.disputed_at is not null then\n      if not equipo", "    if false then\n      if not equipo", true],
  ['adversaEnDosPasos', 'el barrido manda el final tras la disputa', L, 'and k.disputed_at is null order by k.adverse_wait_until', 'and (k.disputed_at is null or k.dispute_closed_at is not null) order by k.adverse_wait_until', true],
  ['adversaEnDosPasos', 'la función del barrido cierra con disputa', M91, "status = 'adverse_pending' and disputed_at is null;", "status = 'adverse_pending';", true],
  ['adversaEnDosPasos', 'el reporte corregido mueve el estado', M91, 'update driver_background_checks set revised_result = p_status, revised_at = now()', 'update driver_background_checks set status = p_status, revised_at = now()', true],
  ['adversaEnDosPasos', 'Confianza manda el final con la disputa abierta', L, '        if (!v.cerrada) return no(', '        if (false) return no(', true],
  ['adversaEnDosPasos', 'el proveedor aprueba un «consider»', M91, "  if p_status = 'clear' and k.status <> 'pending' then return 'ignorado'; end if;", "  if p_status = 'clear' and k.status not in ('pending', 'consider') then return 'ignorado'; end if;", true],
  ['adversaEnDosPasos', 'la espera la escribe quien llama', MIG, 'new.pre_adverse_at := old.pre_adverse_at; new.adverse_wait_until := old.adverse_wait_until; ', '', true],
  ['adversaEnDosPasos', 'una espera de 2 días', MIG, "('antecedentes_espera_dias', 5, 30, 7,", "('antecedentes_espera_dias', 1, 30, 2,", true],
  ['adversaEnDosPasos', 'la decisión adversa sin el aviso previo del proveedor', L, 'const av = await P.avisoPrevio(v.report_ref, `pre-${checkId}`);', 'const av = { ok: true };', true],
  ['adversaEnDosPasos', 'el código enciende la marca', TE, ANCLA_TE, extraTE("select set_config('tl.antecedentes', '1', true)"), true],
  ['adversaEnDosPasos', 'el código mueve el estado a mano', TE, ANCLA_TE, extraTE("update driver_background_checks set status = 'clear' where id = $1"), true],
  ['adversaEnDosPasos', 'control: el código anota los ids del proveedor', TE, ANCLA_TE, extraTE("update driver_background_checks set candidate_ref = $2 where id = $1 and status = 'invited'"), false],
  ['documentoNuncaPublico', 'el archivo fuera de privado/', MIG, "object_key ~ '^privado/docs/", "object_key ~ '^docs/", true],
  ['documentoNuncaPublico', 'un enlace de una hora', L, 'export const ENLACE_SEG = 300;', 'export const ENLACE_SEG = 3600;', true],
  ['documentoNuncaPublico', 'la firma sin quien lo abre', L, 'update(`${doc}.${quien}.${hasta}`)', 'update(`${doc}.${hasta}`)', true],
  ['documentoNuncaPublico', 'el enlace vencido abre', L, 'if (hasta < Math.floor(ahora / 1000) || hasta > Math.floor(ahora / 1000) + ENLACE_SEG) return NO;', 'if (hasta > Math.floor(ahora / 1000) + ENLACE_SEG) return NO;', true],
  ['documentoNuncaPublico', 'Repartidores › ver abre el archivo', L, 'equipo.puede("dlv", "aprobar") && (!equipo.cities', 'equipo.puede("dlv", "ver") && (!equipo.cities', true],
  ['documentoNuncaPublico', 'el equipo de cualquier ciudad', L, ' && (!equipo.cities.length || equipo.cities.includes(doc.city_id)))', ')', true],
  ['documentoNuncaPublico', 'la llave en lo que ve la persona', L, "json_build_object('id', n.id::text, 'tipo', n.kind,", "json_build_object('id', n.id::text, 'llave', n.object_key, 'tipo', n.kind,", true],
  ['documentoNuncaPublico', 'la ruta sin mirar la sesión', RT, '  if (!me) return no();\n', '', true],
  ['documentoNuncaPublico', 'otro archivo lee la llave', TE, ANCLA_TE, extraTE('select object_key from driver_documents where id = $1'), true],
  ['documentoNuncaPublico', 'un enlace directo al archivo', TE, ANCLA_TE, `${ANCLA_TE}\nexport const sembrado = (k: string) => \`/medios/privado/docs/\${k}\`;`, true],
  ['documentoNuncaPublico', 'control: otro archivo lee el estado de un documento', TE, ANCLA_TE, extraTE('select status from driver_documents where user_id = $1'), false],
  ['antecedentesWebhookFirmado', 'la firma sin tiempo constante', PR, 'return a.length === b.length && timingSafeEqual(a, b);', 'return a.length === b.length && a.equals(b);', true],
  ['antecedentesWebhookFirmado', 'sin secreto, vale', PR, 'if (!secreto || !firma || !/^[a-f0-9]{64}$/.test(firma.trim())) return false;', 'if (!secreto) return true;\n  if (!firma || !/^[a-f0-9]{64}$/.test(firma.trim())) return false;', true],
  ['antecedentesWebhookFirmado', 'el JSON antes de la firma', L, '  if (!P.firmaValida(cuerpo, firma, P.secretoWebhook())) return "firma";\n  let crudo: unknown;\n  try { crudo = JSON.parse(cuerpo); } catch { return "json"; }', '  let crudo: unknown;\n  try { crudo = JSON.parse(cuerpo); } catch { return "json"; }\n  if (!P.firmaValida(cuerpo, firma, P.secretoWebhook())) return "firma";', true],
  ['antecedentesWebhookFirmado', 'el evento repetido se vuelve a aplicar', L, '    if ((await c.query(`select 1 from driver_background_events where provider = $1 and event_id = $2`, [prov, e.id])).rowCount) return { r: "repetido" as const };\n', '', true],
  ['antecedentesWebhookFirmado', 'sin el índice único del evento', MIG, 'create unique index if not exists driver_background_events_una_vez', 'create index if not exists driver_background_events_una_vez', true],
  ['antecedentesWebhookFirmado', 'el simulador en producción', PR, 'return ENTORNO === "produccion" ? "apagado" : "simulador";', 'return "simulador";', true],
  ['antecedentesWebhookFirmado', 'el webhook lee el JSON', W, 'const cuerpo = await leerTexto(req, MAX);', 'const cuerpo = JSON.stringify(await req.json());', true],
  ['antecedentesWebhookFirmado', 'otro archivo aplica eventos', TE, ANCLA_TE, extraTE('select antecedentes_aplicar($1, $2, $3, $4)'), true],
  ['antecedentesWebhookFirmado', 'control: otro archivo lee los eventos', TE, ANCLA_TE, extraTE('select outcome from driver_background_events where check_id = $1'), false],
];
const correr = (G) => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${G}]`)) ?? ''; return [!!l, l]; }
};
function guardianes() {
  console.log('\nB. Cada guardián caza su defecto');
  for (const [G, forma, f, a, b, debeCaer] of casos) {
    const ruta = path.join(R, f);
    const orig = fs.readFileSync(ruta, 'utf8');
    const n = orig.split(a).length - 1;
    if (n !== 1) { total++; console.log(`  ✗ ${forma}: el texto a cambiar está ${n} veces en ${f} (tiene que estar una): ${a.slice(0, 70)}`); continue; }
    fs.writeFileSync(ruta, orig.replace(a, () => b));
    let r; try { r = correr(G); } finally { fs.writeFileSync(ruta, orig); }
    ok(r[0] === debeCaer, `${G} ${debeCaer ? 'al revés' : 'no cae'} (${forma}, ${f.split('/').pop()})${r[1] ? ' → ' + r[1].trim().slice(0, 150) : ''}`);
  }
}

(async () => {
  await base();
  guardianes();
  const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
  console.log(`\n${bien}/${total} casos como se esperaba · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
  if (bien !== total || !limpio) process.exit(1);
})();
