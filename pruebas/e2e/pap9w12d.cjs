// 5 dic (9w-12d; papeles, antecedentes y el admin del reparto) · De punta a punta, con los archivos REALES y todo en UNA transacción que se deshace al
// final (pruebas/lib/papeles-prueba.cjs: la base queda como estaba):
//   1. Un PDF con contenido activo (/JavaScript, también escrito /J#61vaScript) no se guarda; uno simple sí (y se entrega como descarga: ruta).
//   2. La nota de quien revisa es obligatoria y queda como motivo en la auditoría (documento y verificación).
//   3. Sin espera entre verificaciones: tras una adversa final (o cancelada con reporte) se espera antecedentes_nueva_espera_dias; nunca más de
//      antecedentes_tope_anual con reporte en 365 días (driver_background_checks_tope, 0284).
//   4. El mapa de Checkr: report.suspended y report.resumed se anotan «ignorado» y la verificación sigue en curso; el reporte que vuelve completo durante
//      la disputa la cierra (revised_result + dispute_closed_at) y Confianza decide.
//   5. Retirar: Confianza › RETIRAR (no basta aprobar; la base también), con la fila bloqueada se cancela primero en el proveedor (llave ret-<id>); si el
//      proveedor no puede, nada cambia; la persona recibe drv_antecedentes_retirada. Lo que ya terminó en el proveedor no se le pide cancelar.
//   6. El barrido: el aviso «por vencer» una vez por tramo (aviso_dias); la cuenta borrada con su verificación viva (cancelada con el proveedor, llave
//      cuenta-<id>, auditada) y su documento pendiente purgado.
//   7. Los archivos huérfanos de privado/docs/: solo el viejo, con nombre de documento y sin fila, sale (y queda en la auditoría).
//   8. El teléfono del repartidor en el 360° y la lista: entero con Usuarios › ver, enmascarado sin él.
//   9. El historial de llamadas de varios tramos en UNA consulta (hasta 50 tramos).
//  10. leerCuerpo/leerTexto: el tope con y sin content-length.
// Al revés de los guardianes: pruebas/alreves/alreves9w12d.cjs.
// Uso: node pruebas/e2e/pap9w12d.cjs   (lee la base de pruebas como las demás: pruebas/lib/entorno.cjs)
const path = require('path'), fs = require('fs'), os = require('os');
const { randomUUID } = require('crypto');
const ENT = require('../lib/entorno.cjs');
const { cargar } = require('../lib/ts-servidor.cjs');
const papeles = require('../lib/papeles-prueba.cjs');

let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const t0 = Date.now(); let tParte = Date.now();
const parte = (m) => { const s = ((Date.now() - tParte) / 1000).toFixed(1); if (checks) console.log(`  (${s} s)`); tParte = Date.now(); console.log(`\n${m}`); };
const auditar = async (c, a) => c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after, reason) values ('staff', $1, $2, $3, $4, $5, $6, $7, $8)`,
  [a.actor, a.action, a.targetKind, a.targetId ?? null, a.city ?? null, a.before === undefined ? null : JSON.stringify(a.before), a.after === undefined ? null : JSON.stringify(a.after), a.reason ?? null]);
const msg = (r) => (r.ok ? 'ok' : r.msg.es);

(async () => {
  let X = null;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tl-9w12d-'));
  try {
    if (!ENT.DBURL) throw new Error('falta DATABASE_URL');
    X = await papeles.preparar();
    const { B, PAP, P, M, almacen, avisos, suelta, falla, v1, atrasar, ana, bea, rafa, sole } = X;
    // El proveedor espía: anota cada llamada (y puede fallar a pedido); lo demás, el simulador real.
    const espia = { llamadas: [], falla: false };
    const Pesp = Object.assign({}, P, {
      cancelarVerificacion: async (x, llave) => { espia.llamadas.push(['cancelar', llave]); return espia.falla ? { ok: false } : P.cancelarVerificacion(x, llave); },
      avisoFinal: async (r, llave) => { espia.llamadas.push(['final', llave]); return P.avisoFinal(r, llave); },
    });
    const avisar = async (u, tpl, vars, o) => { avisos.push({ u, tpl, vars, unaVez: o?.unaVez ?? null }); return true; };
    const PE = cargar('apps/web/lib/repartidor-papeles.ts', { './db': B, './admin': { auditar }, './medios': M, './antecedentes-proveedor': Pesp, './avisos': { avisar } });
    const intentar = async (u) => { const av = await PE.avisoAntecedentes(); const c = await PE.consentirAntecedentes(u, av.version); return c.ok ? PE.pedirAntecedentes(u, c.consentimiento) : c; };
    const auditoria = async (accion, target) => (await suelta(`select reason, after from audit_entries where action = $1 and target_id = $2 order by id desc`, [accion, target])).rows;

    parte('1. Un PDF con contenido activo no se guarda; uno simple sí');
    const eva = await X.repartidor('Eva');
    {
      const pdf = (cuerpo) => { const ruta = path.join(dir, randomUUID()); fs.writeFileSync(ruta, Buffer.from(cuerpo, 'latin1')); return { ruta, bytes: fs.statSync(ruta).size }; };
      const js = await PE.guardarDocumento(eva, { tipo: 'license', vence: X.fecha(200), ...pdf('%PDF-1.4\n1 0 obj << /Type /Catalog /OpenAction << /S /JavaScript /JS (app.alert(1)) >> >> endobj\n%%EOF\n') });
      ok(!js.ok && /contenido que no aceptamos/.test(msg(js)), `con /JavaScript: «${msg(js)}»`);
      const hx = await PE.guardarDocumento(eva, { tipo: 'license', vence: X.fecha(200), ...pdf('%PDF-1.4\n1 0 obj << /OpenAction << /S /J#61vaScript /J#53 (x) >> >> endobj\n%%EOF\n') });
      ok(!hx.ok && /contenido que no aceptamos/.test(msg(hx)), `con /J#61vaScript (el nombre escrito con #xx): «${msg(hx)}»`);
      const ad = await PE.guardarDocumento(eva, { tipo: 'license', vence: X.fecha(200), ...pdf('%PDF-1.4\n1 0 obj << /Names << /EmbeddedFiles 2 0 R >> >> endobj\n%%EOF\n') });
      ok(!ad.ok, `con un archivo adjunto (/EmbeddedFiles): «${msg(ad)}»`);
      ok(PE.pdfActivo(Buffer.from('/Launch')) && PE.pdfActivo(Buffer.from('/XFA')) && !PE.pdfActivo(Buffer.from('/Type /Catalog /Pages 2 0 R /Font /Helvetica')), 'pdfActivo: /Launch y /XFA sí; un catálogo con su fuente no');
      ok(![...almacen.keys()].some((k) => k.endsWith('.pdf')), 'ninguno de los rechazados llegó al almacén');
      const bien = await X.subir(eva, 'license', X.fecha(200), 'pdf');
      const d = bien.ok ? await v1(`select content_type as t, object_key as k from driver_documents where id = $1::bigint`, [bien.id]) : null;
      ok(bien.ok && d?.t === 'application/pdf' && almacen.has(d.k), `un PDF simple sí se guarda (${d?.k ?? msg(bien)})`);
      const ruta = fs.readFileSync(path.join(ENT.RAIZ, 'apps/web/app/api/repartidor/documento/[id]/route.ts'), 'utf8');
      ok(/attachment; filename="documento\.pdf"/.test(ruta) && /content-security-policy": "sandbox/.test(ruta), 'la ruta lo entrega como descarga y con «Content-Security-Policy: sandbox»');
      X.docEva = bien.id;
    }

    parte('2. La nota de quien revisa: obligatoria y en la auditoría');
    {
      const sin = await PE.revisarDocumento(rafa, X.docEva, { aprobar: true, nota: '  ' });
      ok(!sin.ok && /Escribe tu nota/.test(msg(sin)), `sin nota: «${msg(sin)}»`);
      ok((await v1(`select status from driver_documents where id = $1::bigint`, [X.docEva])).status === 'pending', 'y el documento sigue pendiente');
      const con = await PE.revisarDocumento(rafa, X.docEva, { aprobar: false, motivo: 'ilegible', nota: 'La foto no se lee, pedir otra' });
      const a = (await auditoria('repartidor.documento.rechazar', eva))[0];
      ok(con.ok && a?.reason === 'La foto no se lee, pedir otra', `con nota: «${msg(con)}», la nota es el motivo de la auditoría`);
      const dsin = await PE.decidirAntecedentes(rafa, '1', 'approve', '');
      ok(!dsin.ok && /Escribe tu nota/.test(msg(dsin)), `decidir una verificación sin nota: «${msg(dsin)}»`);
    }

    parte('3. Espera tras una que terminó mal y tope del año (la base al insertar)');
    let anaK, beaK;
    {
      await X.papelesListos(ana); await X.papelesListos(bea);
      const p1 = await X.pedir(ana);
      await atrasar(`update driver_background_checks set status = 'adverse_final', report_ref = 'rep_sim_0000000000000000000000a1', result = 'consider', decision = 'adverse',
        decided_by = $2::uuid, decided_at = now() - interval '10 days', pre_adverse_at = now() - interval '10 days', adverse_wait_until = now() - interval '3 days', final_adverse_at = now(),
        updated_at = now() where id = $1::bigint`, [p1.verificacion, rafa.id]);
      const r1 = await intentar(ana);
      ok(!r1.ok && /Todavía no puedes pedir otra/.test(msg(r1)), `tras una adversa final de hoy: «${msg(r1)}»`);
      await atrasar(`update driver_background_checks set updated_at = now() - interval '31 days' where id = $1::bigint`, [p1.verificacion]);
      const r2 = await intentar(ana);
      ok(r2.ok, `pasados 31 días (la espera de fábrica es 30): «${msg(r2)}»`);
      anaK = r2.verificacion;
      // El tope: 3 con reporte en el año (expiradas: no esperan, pero cuestan).
      const b1 = await X.pedir(bea);
      await atrasar(`update driver_background_checks set status = 'expired', report_ref = 'rep_sim_0000000000000000000000b1' where id = $1::bigint`, [b1.verificacion]);
      const version = (await PE.avisoAntecedentes()).version;
      for (const n of ['b2', 'b3']) await atrasar(`insert into driver_background_checks (user_id, city_id, consent_id, provider, package, status, report_ref, created_at, updated_at)
        values ($1::uuid, 'hzl', $2::bigint, 'simulador', 'driver_pro', 'expired', $3, now() - interval '20 days', now() - interval '20 days')`, [bea, (await PE.consentirAntecedentes(bea, version)).consentimiento, `rep_sim_00000000000000000000000${n}`]);
      const r3 = await intentar(bea);
      ok(!r3.ok && /tope de verificaciones/.test(msg(r3)), `con 3 con reporte en el año: «${msg(r3)}»`);
      await atrasar(`update driver_background_checks set created_at = now() - interval '400 days' where id = $1::bigint`, [b1.verificacion]);
      const r4 = await intentar(bea);
      ok(r4.ok, `una de ellas fuera del año: «${msg(r4)}»`);
      beaK = r4.verificacion;
      // La base, sin la app: una cancelada CON reporte también hace esperar (se devuelve como estaba).
      await atrasar(`update driver_background_checks set status = 'cancelled', report_ref = 'rep_sim_0000000000000000000000a2', updated_at = now() where id = $1::bigint`, [anaK]);
      const e = await falla(`insert into driver_background_checks (user_id, city_id, consent_id, provider, package) select user_id, city_id, consent_id, provider, package from driver_background_checks where id = $1::bigint`, [anaK]);
      await atrasar(`update driver_background_checks set status = 'invited', report_ref = null where id = $1::bigint`, [anaK]);
      ok(/espera entre verificaciones/.test(e ?? ''), `la base también: una cancelada CON reporte hace esperar («${e}»)`);
    }

    parte('4. El mapa de Checkr: suspended y resumed no cambian nada; el reporte completo cierra la disputa');
    {
      const k = await v1(`select invitation_ref as i, candidate_ref as c from driver_background_checks where id = $1::bigint`, [anaK]);
      const evs = P.eventosSimulados({ invitacion: k.i, candidato: k.c, resultado: 'consider' });
      ok(await PE.recibirEvento(evs[0].cuerpo, evs[0].firma) === 'ok' && await PE.recibirEvento(evs[1].cuerpo, evs[1].firma) === 'ok', 'invitación completada y reporte creado');
      const rep = (await X.verif(anaK)).report_ref;
      const suelto = async (type, extra = {}) => { const e = P.eventoSimulado(type, { id: rep, object: 'report', candidate_id: k.c, invitation_id: k.i, ...extra }); const r = await PE.recibirEvento(e.cuerpo, e.firma);
        const o = await v1(`select outcome from driver_background_events where event_id = $1`, [JSON.parse(e.cuerpo).id]); return { r, o: o?.outcome }; };
      const s1 = await suelto('report.suspended', { status: 'suspended' });
      ok(s1.r === 'ok' && s1.o === 'ignorado' && (await X.verif(anaK)).status === 'pending', `report.suspended: «${s1.o}», sigue en curso (antes: cancelada)`);
      const s2 = await suelto('report.resumed', { status: 'pending' });
      ok(s2.o === 'ignorado' && (await X.verif(anaK)).status === 'pending', `report.resumed: «${s2.o}», sigue en curso`);
      await PE.recibirEvento(evs[2].cuerpo, evs[2].firma);
      ok((await X.verif(anaK)).status === 'consider', 'el reporte completo con «consider»: por decidir');
      const ad = await PE.decidirAntecedentes(rafa, anaK, 'adverse', 'Prueba: aviso previo');
      ok(ad.ok && (await X.verif(anaK)).status === 'adverse_pending', `aviso previo: «${msg(ad)}»`);
      const di = await suelto('report.disputed', { status: 'dispute' });
      ok(di.o === 'aplicado' && !!(await X.verif(anaK)).disputed_at, 'la persona disputa');
      const fin1 = await PE.decidirAntecedentes(rafa, anaK, 'adverse_final', 'Prueba: final con la disputa abierta');
      ok(!fin1.ok && /disputa sigue abierta/.test(msg(fin1)), `adversa final con la disputa abierta: «${msg(fin1)}»`);
      const cc = await suelto('report.completed', { status: 'complete', result: 'clear' });
      const v = await v1(`select status, revised_result, dispute_closed_at is not null as cerrada from driver_background_checks where id = $1::bigint`, [anaK]);
      ok(cc.o === 'aplicado' && v.status === 'adverse_pending' && v.revised_result === 'clear' && v.cerrada, `el reporte vuelve completo: corregido «${v.revised_result}», disputa cerrada, sigue por decidir (${v.status})`);
      const ap = await PE.decidirAntecedentes(rafa, anaK, 'approve', 'Prueba: el reporte corregido sale limpio');
      ok(ap.ok && (await X.verif(anaK)).status === 'clear', `Confianza aprueba: «${msg(ap)}»`);
    }

    parte('5. Retirar: Confianza › retirar, el proveedor primero (con la fila bloqueada), el aviso');
    {
      // Un rol con Confianza › aprobar SIN retirar (en esta transacción): ni la función ni la base lo dejan.
      await suelta(`update role_permissions set allowed = false where role = 'moderador' and section = 'conf' and action = 'retirar'`);
      const mod = await X.equipo('Mora', 'moderador');
      const modS = { ...mod, puede: (s, a) => (s === 'conf' && a === 'retirar' ? false : mod.puede(s, a)) };
      ok(modS.puede('conf', 'aprobar'), 'Mora (moderadora) decide verificaciones (Confianza › aprobar)');
      const rm = await PE.retirarAntecedentes(modS, beaK, 'Prueba: la pidió por error');
      ok(!rm.ok && /permiso/.test(msg(rm)), `pero no retira: «${msg(rm)}»`);
      ok(/persona de Confianza/.test(await falla(`select antecedentes_retirar($1::bigint, $2::uuid)`, [beaK, mod.id]) ?? ''), 'la base tampoco (equipo_puede conf:retirar)');
      const rs = await PE.retirarAntecedentes(sole, beaK, 'Prueba: la pidió por error');
      ok(!rs.ok && /permiso/.test(msg(rs)), `Sole (soporte): «${msg(rs)}»`);
      espia.falla = true; espia.llamadas.length = 0;
      const rf = await PE.retirarAntecedentes(rafa, beaK, 'Prueba: la pidió por error');
      ok(!rf.ok && /proveedor no pudo cancelar/.test(msg(rf)), `el proveedor no puede: «${msg(rf)}»`);
      ok((await X.verif(beaK)).status === 'invited' && !(await auditoria('repartidor.antecedentes.retirar', bea)).length && !avisos.some((a) => a.tpl === 'drv_antecedentes_retirada'),
        'y nada cambió: sigue invitada, sin renglón de auditoría ni aviso');
      espia.falla = false; espia.llamadas.length = 0;
      const rb = await PE.retirarAntecedentes(rafa, beaK, 'Prueba: la pidió por error');
      ok(rb.ok && (await X.verif(beaK)).status === 'cancelled', `con el proveedor: «${msg(rb)}», cancelada`);
      ok(espia.llamadas.length === 1 && espia.llamadas[0][1] === `ret-${beaK}`, `el proveedor la canceló primero, una vez, con la llave ${espia.llamadas[0]?.[1]}`);
      ok((await auditoria('repartidor.antecedentes.retirar', bea))[0]?.reason === 'Prueba: la pidió por error', 'su renglón de auditoría con el motivo');
      ok(avisos.some((a) => a.u === bea && a.tpl === 'drv_antecedentes_retirada' && a.unaVez === `bgc-retirada:${beaK}`), 'Bea recibe su aviso (drv_antecedentes_retirada, una vez)');
      const tpl = await v1(`select title->>'es' as es, title->>'en' as en from notif_templates where key = 'drv_antecedentes_retirada'`);
      ok(!!tpl?.es && !!tpl?.en, `la plantilla existe en ES/EN («${tpl?.es}» / «${tpl?.en}»)`);
      espia.llamadas.length = 0;
      const ra = await PE.retirarAntecedentes(rafa, anaK, 'Prueba: retirar una aprobada');
      ok(ra.ok && espia.llamadas.length === 0, `una aprobada (ya terminó en el proveedor): se retira sin pedirle cancelar nada («${msg(ra)}»)`);
      const r5 = await intentar(ana);
      ok(!r5.ok && /Todavía no puedes/.test(msg(r5)), `y como tenía reporte, Ana espera para pedir otra: «${msg(r5)}»`);
    }

    parte('6. El barrido: el aviso «por vencer» por tramo; la cuenta borrada');
    {
      const seg = (await v1(`select id::text from driver_documents where user_id = $1::uuid and kind = 'insurance' and status = 'approved'`, [ana])).id;
      const deEse = () => avisos.filter((a) => a.unaVez?.startsWith(`doc-vence:${seg}:`)).map((a) => a.unaVez);
      await atrasar(`update driver_documents set expires_on = hoy_en_ciudad('hzl') + 20, aviso_dias = null where id = $1::bigint`, [seg]);
      await PE.barrerPapeles();
      ok(deEse().join() === `doc-vence:${seg}:30` && (await v1(`select aviso_dias from driver_documents where id = $1::bigint`, [seg])).aviso_dias === 30, `a 20 días: el aviso del tramo 30 y la marca (${deEse().join()})`);
      await PE.barrerPapeles();
      ok(deEse().length === 1, 'el barrido siguiente no lo vuelve a tomar');
      await atrasar(`update driver_documents set expires_on = hoy_en_ciudad('hzl') + 5 where id = $1::bigint`, [seg]);
      await PE.barrerPapeles();
      ok(deEse().join() === `doc-vence:${seg}:30,doc-vence:${seg}:7`, `a 5 días: el del tramo 7 (${deEse().join()})`);

      // La cuenta borrada: su verificación viva y un documento pendiente.
      const dora = await X.repartidor('Dora');
      await X.papelesListos(dora);
      const pd = await X.pedir(dora);
      const nuevo = await X.subir(dora, 'registration');
      const clave = (await v1(`select object_key as k from driver_documents where id = $1::bigint`, [nuevo.id])).k;
      ok(/solo se cancela sola/.test(await falla(`select antecedentes_cuenta_borrada($1::bigint)`, [pd.verificacion]) ?? ''), 'antecedentes_cuenta_borrada con la cuenta viva se niega');
      await atrasar(`update users set status = 'deleted', purged_at = now() where id = $1::uuid`, [dora]);
      espia.llamadas.length = 0;
      const b = await PE.barrerPapeles();
      ok((await X.verif(pd.verificacion)).status === 'cancelled' && b.cancelados >= 1, `la verificación viva: cancelada (cancelados ${b.cancelados})`);
      ok(espia.llamadas.some((l) => l[0] === 'cancelar' && l[1] === `cuenta-${pd.verificacion}`), 'primero con el proveedor (llave cuenta-<id>)');
      ok((await auditoria('repartidor.antecedentes.cuenta_borrada', dora)).length === 1, 'y su renglón de auditoría (system)');
      ok((await v1(`select status from driver_documents where id = $1::bigint`, [nuevo.id])).status === 'purged' && !almacen.has(clave), 'el documento pendiente sale de la cola (purgado) y su archivo del almacén');
      const otra = await PE.barrerPapeles();
      ok(!espia.llamadas.slice(1).some((l) => l[1] === `cuenta-${pd.verificacion}`) && otra.cancelados === 0, 'el barrido siguiente no la vuelve a cancelar');
    }

    parte('7. Los archivos huérfanos de privado/docs/');
    {
      await suelta(`update papeles_barrido_marca set ultimo = null, siguiente = null where k = 'docs_huerfanos'`);
      const hace = (min) => new Date(Date.now() - min * 60_000);
      const viejo = `privado/docs/${randomUUID()}.jpg`, reciente = `privado/docs/${randomUUID()}.pdf`, ajeno = 'privado/docs/notas-del-equipo.txt';
      almacen.set(viejo, { cuerpo: Buffer.from('x'), tipo: 'image/jpeg', fecha: hace(120) });
      almacen.set(reciente, { cuerpo: Buffer.from('x'), tipo: 'application/pdf', fecha: hace(5) });
      almacen.set(ajeno, { cuerpo: Buffer.from('x'), tipo: 'text/plain', fecha: hace(600) });
      const conFila = [...almacen.keys()].filter((k) => k.startsWith('privado/docs/') && k !== viejo && k !== reciente && k !== ajeno);
      for (const k of conFila) almacen.get(k).fecha = hace(600);
      const uno = { uno: async (_id, f) => f() };
      const n = await PE.huerfanosDeDocumentos(uno);
      ok(n === 1 && !almacen.has(viejo), `el viejo sin fila sale (${n})`);
      ok(almacen.has(reciente) && almacen.has(ajeno) && conFila.every((k) => almacen.has(k)), `quedan: el reciente (una subida a medias), el que no es de un documento y los ${conFila.length} con su fila`);
      const a = await v1(`select actor_kind, after->>'bytes' as b from audit_entries where action = 'repartidor.documento.huerfano' and target_id = $1`, [viejo]);
      ok(a?.actor_kind === 'system' && a.b === '1', 'su renglón de auditoría (system, con los bytes)');
      const m = await v1(`select ultimo, siguiente > now() as luego from papeles_barrido_marca where k = 'docs_huerfanos'`);
      ok(m.ultimo === null && m.luego, 'llegó al final: la pasada siguiente empieza en una hora');
      ok(await PE.huerfanosDeDocumentos(uno) === 0, 'y antes de esa hora no vuelve a listar');
    }

    parte('8. El teléfono del repartidor: entero con Usuarios › ver, enmascarado sin él');
    {
      const RA = cargar('apps/web/lib/repartidor-admin.ts', { './db': B, './admin': { auditar }, './reclamos': cargar('apps/web/lib/reclamos.ts', { './db': B, './visible-publico': cargar('apps/web/lib/visible-publico.ts') }), './reparto-comun': cargar('apps/web/lib/reparto-comun.ts'), './avisos': { avisar: async () => true, avisarNegocio: async () => true } });
      const r = await v1(`select d.user_id::text as u, u.phone from delivery_drivers d left join businesses b on b.id = d.business_id join users u on u.id = d.user_id
        where d.user_id is not null and coalesce(b.city_id, d.city_id) = 'hzl' and u.phone ~ '^\\+1[0-9]{10}$' order by d.id limit 1`);
      const sinUsr = { ...rafa, puede: (s, a) => (s === 'usr' ? false : rafa.puede(s, a)) };
      ok(rafa.puede('dlv', 'ver') && rafa.puede('usr', 'ver') && sinUsr.puede('dlv', 'ver'), 'Rafa ve Repartidores y Usuarios; su doble solo Repartidores');
      const con = await RA.rep360(rafa, r.u), sin = await RA.rep360(sinUsr, r.u);
      ok(con?.tel === r.phone, `con Usuarios › ver: el número entero (${con?.tel})`);
      ok(!!sin && sin.tel !== r.phone && sin.tel.includes('••') && sin.tel.endsWith(r.phone.slice(-2)), `sin él: enmascarado (${sin?.tel})`);
      const L = await RA.listaRepartidores(sinUsr, { q: '', est: '', antes: null });
      ok(L.filas.length > 0 && L.filas.every((f) => !f.tel || f.tel.includes('••')), `la lista también (${L.filas.length} filas, ninguna con el número entero)`);
    }

    parte('9. El historial de llamadas de varios tramos, en UNA consulta');
    {
      let consultas = 0;
      const Bc = { ...B, db: () => ({ query: (...a) => { consultas++; return B.db().query(...a); } }) };
      const LL = cargar('apps/web/lib/llamada.ts', { './cifrado': { huella: () => '' }, './db': Bc, './llamada-puente': { numeroParaPuentear: async () => null }, './voz-proveedor': {} });
      const ids = Array.from({ length: 60 }, (_x, i) => String(9_000_000 + i));
      const m = await LL.llamadasDeTramos(rafa, ids);
      ok(consultas === 1 && m instanceof Map, `60 tramos: ${consultas} consulta (hasta 50 tramos por vez)`);
      consultas = 0;
      const m2 = await LL.llamadasDeTramos({ ...rafa, puede: () => false }, ids);
      ok(consultas === 0 && m2.size === 0, 'sin Transacciones › ver: ninguna consulta, nada');
    }

    parte('10. Leer el cuerpo con tope (webhooks y JSON de pantalla)');
    {
      const CT = cargar('apps/web/lib/cuerpo-con-tope.ts', {});
      const flujo = (partes) => new ReadableStream({ start(c) { for (const p of partes) c.enqueue(Buffer.from(p)); c.close(); } });
      const pide = (cuerpo, h = {}) => new Request('http://x/', { method: 'POST', body: cuerpo, headers: h, duplex: 'half' });
      ok(await CT.leerTexto(pide('hola'), 10) === 'hola', 'chico: llega entero');
      ok(await CT.leerTexto(pide('x'.repeat(11)), 10) === null, 'más grande que el tope: null (la ruta contesta 413)');
      let leidas = 0;
      const largo = new ReadableStream({ pull(c) { leidas++; if (leidas > 1000) c.close(); else c.enqueue(Buffer.alloc(4096)); } });
      ok(await CT.leerCuerpo(pide(largo), 10_000) === null && leidas < 10, `sin content-length (por partes): se corta al pasar el tope (${leidas} partes leídas de 1000)`);
      ok((await CT.leerCuerpo(pide(flujo(['ab', 'cd'])), 4))?.toString() === 'abcd', 'por partes, justo en el tope: llega entero');
      ok((await CT.leerCuerpo(new Request('http://x/'), 10))?.length === 0, 'sin cuerpo: vacío');
    }
  } catch (e) {
    fallas++;
    console.log(`  ✗ ERROR: ${e?.stack ?? e}`);
  } finally {
    if (X) await X.cerrar();
    fs.rmSync(dir, { recursive: true, force: true });
  }
  console.log(`  (${((Date.now() - tParte) / 1000).toFixed(1)} s)`);
  console.log(`\npap9w12d: ${checks - fallas}/${checks} en ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  process.exit(fallas ? 1 : 0);
})();
