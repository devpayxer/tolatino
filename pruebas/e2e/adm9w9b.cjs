// 5 dic (9w-9b) · Super Admin › lo del reparto que ya existía en el servidor y no tenía pantalla, de punta a punta con los archivos REALES
// (apps/web/lib/admin-reparto-9w.ts y app/admin/acciones-reparto.ts sobre repartidor-papeles.ts, repartidor-dinero.ts con su simulador, repartidor-ofertas.ts,
// llamada.ts; pruebas/lib/papeles-prueba.cjs, llamada-prueba.cjs y repartidor-dinero.cjs). Cada parte en UNA transacción que se deshace al final.
//   A. Papeles y antecedentes (Colas › Repartidores, Confianza, Repartidor 360°): la cola con «Ver» (enlace de 5 minutos), aprobar y rechazar con motivo (queda
//      en la auditoría), decidir «consider», sin permiso / su propia persona / otra ciudad nada; y el efecto de cada llave de Configuración: docs_rep_retener_dias,
//      antecedentes_espera_dias y antecedentes_renovar_dias.
//   B. El envío (Transacciones › Envíos y Mandao): la línea de la búsqueda, «Soltó antes de recoger» con su motivo (no es una sanción), las llamadas sin números,
//      «Quitar y reasignar»; el dinero (devolver al cliente, ajuste, reclamo, pagos fallidos, Costos de Connect y de las llamadas), siempre con motivo y sin
//      tocar lo suyo; y el efecto de cada llave de Configuración › Repartidor y › Dinero y del interruptor por ciudad reparto.independientes.
// Uso: DATABASE_URL=… node pruebas/e2e/adm9w9b.cjs   (por defecto lee la de $PRUEBAS_SECRETOS, como las demás pruebas)
const ENT = require('../lib/entorno.cjs');
const { cargarApp, cargar } = require('../lib/ts-servidor.cjs');
const PAPX = require('../lib/papeles-prueba.cjs');
const ENV = require('../lib/envios-prueba.cjs');
const LLX = require('../lib/llamada-prueba.cjs');
const RDM = require('../lib/repartidor-dinero.cjs');

let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const auditar = async (c, a) => c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, after, reason) values ('staff', $1, $2, $3, $4, $5, $6, $7)`,
  [a.actor, a.action, a.targetKind ?? null, a.targetId ?? null, a.city ?? null, JSON.stringify(a.after ?? null), a.reason ?? null]);
const config = (suelta, k, n) => suelta(`insert into platform_config (key, value) values ($1, to_jsonb($2::int)) on conflict (key) do update set value = excluded.value`, [k, n]);

// Las acciones del Super Admin y las lecturas de las pantallas, los archivos reales, con la sesión que ponga la prueba (SES.staff).
function cargarReparto(B, SES, o) {
  const stubs = {
    'next/cache': { revalidatePath() {} }, 'apps/web/lib/db.ts': B, 'apps/web/lib/admin.ts': { auditar, staff: async () => SES.staff },
    'apps/web/lib/idioma.ts': { idioma: async () => SES.lang ?? 'es' },
    'apps/web/lib/llamada.ts': o.L ?? { llamadasDeTramos: async () => new Map(), costoLlamadas: async () => ({ llamadas: 0, costo: 0, tope: 0, numero: 100 }) },
    'apps/web/lib/repartidor-dinero.ts': o.RD ?? { costoConnect: async () => ({ cuentas: 0, pagos: 0, instante: 0, costo: 0, tope: 0 }) },
    'apps/web/lib/repartidor-ofertas.ts': o.D ?? {},
    'apps/web/lib/repartidor-papeles.ts': o.PAP ?? {},
  };
  return { ACC: cargarApp('apps/web/app/admin/acciones-reparto.ts', stubs), LIB: cargarApp('apps/web/lib/admin-reparto-9w.ts', stubs) };
}

async function parteA() {
  console.log('A. Papeles y antecedentes');
  const X = await PAPX.preparar();
  try {
    const { PAP, B, suelta, v1, atrasar, ana, bea, rafa, sole, cris, subir, papelesListos, pedir, verif, repartidor, avisos } = X;
    const SES = { staff: rafa };
    const { ACC, LIB } = cargarReparto(B, SES, { PAP });
    const como = (s) => { SES.staff = s; };
    const doc = async (id) => v1(`select status, reject_code, reviewed_by::text from driver_documents where id = $1::bigint`, [id]);
    const nota = async (accion, u) => (await suelta(`select reason from audit_entries where action = $1 and target_id = $2 order by audit_entries.id desc limit 1`, [accion, u])).rows[0]?.reason ?? null;

    console.log('\n1. La cola de papeles y «Ver»');
    const lic = await subir(ana, 'license'), seg = await subir(ana, 'insurance'), reg = await subir(ana, 'registration'), lib = await subir(bea, 'license');
    const cola = await PAP.documentosPorRevisar(rafa);
    ok([lic, seg, reg, lib].every((d) => d.ok && cola.filas.some((f) => f.id === d.id)), 'los cuatro documentos subidos esperan en la cola del equipo');
    ok(!JSON.stringify(cola).includes('privado/'), 'la cola nunca lleva la llave del archivo');
    como(rafa);
    const e1 = await ACC.papelEnlace(lic.id);
    ok(e1.ok && /^\/api\/repartidor\/documento\/\d+\?h=\d+&f=[a-f0-9]{64}$/.test(e1.url), `«Ver»: un enlace firmado de 5 minutos (${e1.ok ? e1.url.slice(0, 40) : e1.mensaje}…)`);
    como(cris);
    ok(!(await ACC.papelEnlace(lic.id)).ok, '«Ver» desde otra ciudad: no hay enlace');
    ok((await PAP.documentosPorRevisar(cris)).filas.every((f) => f.ciudad === 'alw'), 'la cola de otra ciudad no trae lo de Hazleton');
    // 5 dic (revisión 9w-9b) · Con solo «ver» se ve la cola, no el archivo: «Ver» lo dice así (no «ya no está») y no hay enlace.
    como(sole);
    const e0 = await ACC.papelEnlace(lic.id);
    ok(sole.puede('dlv', 'ver') && !sole.puede('dlv', 'aprobar') && !e0.ok && /no abre los documentos/.test(e0.mensaje), `«Ver» con solo «Repartidores › ver»: no hay enlace y se dice por qué («${e0.ok ? 'hubo enlace' : e0.mensaje}»)`);
    const nPap = await LIB.papelesPorRevisarN(rafa);
    ok(nPap >= 4 && (await LIB.papelesPorRevisarN(cris)) === (await PAP.documentosPorRevisar(cris)).filas.length && (await LIB.papelesPorRevisarN({ ...rafa, puede: () => false })) === null, `el conteo de la pestaña de Colas: los pendientes de sus ciudades (${nPap}), sin permiso ninguno`);
    ok((await LIB.nombresCiudades()).hzl === 'Hazleton', 'las pantallas muestran el nombre de la ciudad, no su id');

    console.log('\n2. Aprobar y rechazar, siempre con su nota');
    como(rafa);
    const sinNota = await ACC.papelRevisar(lic.id, true, null, '  ');
    ok(!sinNota.ok && (await doc(lic.id)).status === 'pending', `sin la nota de quien revisa no se aprueba nada (${sinNota.ok ? 'aprobó' : sinNota.mensaje})`);
    const a1 = await ACC.papelRevisar(lic.id, true, null, 'Se lee bien y está vigente');
    ok(a1.ok && (await doc(lic.id)).status === 'approved' && (await doc(lic.id)).reviewed_by === rafa.id, 'aprobar: queda aprobado y con quién lo revisó');
    ok((await nota('repartidor.documento.aprobar', ana)) === 'Se lee bien y está vigente', 'la nota de quien aprueba queda en la auditoría (el reason de la decisión, en su misma transacción: 9w-12d)');
    const a2 = await ACC.papelRevisar(seg.id, false, 'ilegible', 'Foto borrosa en el borde');
    const ds = await doc(seg.id);
    ok(a2.ok && ds.status === 'rejected' && ds.reject_code === 'ilegible', `rechazar: queda rechazado con su motivo de la lista (${ds.reject_code})`);
    ok((await nota('repartidor.documento.rechazar', ana)) === 'Foto borrosa en el borde', 'la nota de quien rechaza queda en la auditoría (el reason de la decisión)');
    ok(avisos.some((a) => a.u === ana && a.tpl === 'drv_doc_revisado'), 'a la persona le llega el aviso con el motivo');
    const a3 = await ACC.papelRevisar(reg.id, false, 'inventado', 'x');
    ok((await doc(reg.id)).status !== 'approved', `un motivo que no está en la lista no aprueba nada (${a3.ok ? 'rechazado sin motivo' : a3.mensaje})`);
    como(sole);
    ok(!sole.puede('dlv', 'aprobar') && !(await ACC.papelRevisar(lib.id, true, null, 'Intento')).ok && (await doc(lib.id)).status === 'pending', 'soporte (solo ver) no revisa: queda pendiente');
    como(cris);
    ok(!(await ACC.papelRevisar(lib.id, true, null, 'Otra ciudad')).ok && (await doc(lib.id)).status === 'pending', 'otra ciudad no revisa lo de Hazleton');
    como({ ...rafa, id: bea });
    ok(!(await ACC.papelRevisar(lib.id, true, null, 'Mi propio papel')).ok && (await doc(lib.id)).status === 'pending', 'el equipo no revisa los papeles de su propia persona');

    console.log('\n3. Antecedentes: lo decide Confianza');
    await papelesListos(bea);
    const pb = await pedir(bea);
    await PAP.simCompletarAntecedentes(bea, pb.inv, 'consider');
    como(rafa);
    const lista = (await LIB.antecedentesPorDecidir(rafa)).filas;
    const fila = lista.find((x) => x.id === pb.verificacion);
    ok(!!fila && fila.personaId === bea && fila.estado === 'consider' && fila.suya === false, 'la verificación «consider» espera su decisión');
    ok(!/report|reporte_|ref/i.test(Object.keys(fila ?? {}).join(',')) && !JSON.stringify(fila).includes('rep_sim_'), 'solo estado y fechas: nunca el reporte');
    ok((await LIB.antecedentesPorDecidir({ ...rafa, id: bea })).filas.find((x) => x.id === pb.verificacion)?.suya === true, 'si la persona es la suya, la fila lo dice (no puede decidirla)');
    ok((await LIB.antecedentesPorDecidir(cris)).filas.every((x) => x.ciudad === 'alw'), 'otra ciudad no ve las de Hazleton');
    ok(!sole.puede('conf', 'ver') ? (await LIB.antecedentesPorDecidir(sole)).filas.length === 0 : true, 'sin «Confianza › ver» no hay nada');
    const iFila = lista.findIndex((x) => x.id === pb.verificacion);
    ok(!(await LIB.antecedentesPorDecidir(rafa, lista[iFila].cursor)).filas.some((x) => x.id === pb.verificacion) && (iFila === 0 || (await LIB.antecedentesPorDecidir(rafa, lista[iFila - 1].cursor)).filas[0]?.id === pb.verificacion), 'por cursor: después de una fila sigue la que viene, nunca ella misma');
    ok(!(await ACC.antDecidir(pb.verificacion, 'approve', 'ab')).ok && (await verif(pb.verificacion)).status === 'consider', 'sin la nota de quien decide (o de dos letras) no se decide');
    como({ ...rafa, id: bea });
    ok(!(await ACC.antDecidir(pb.verificacion, 'approve', 'Mi propia verificación')).ok && (await verif(pb.verificacion)).status === 'consider', 'el equipo no decide la verificación de su propia persona');
    como(cris);
    ok(!(await ACC.antDecidir(pb.verificacion, 'approve', 'Otra ciudad')).ok && (await verif(pb.verificacion)).status === 'consider', 'otra ciudad no la decide');
    como(rafa);
    ok(!(await ACC.antDecidir(pb.verificacion, 'inventada', 'Rara')).ok && (await verif(pb.verificacion)).status === 'consider', 'una decisión que no existe no cambia nada');
    const d1 = await ACC.antDecidir(pb.verificacion, 'adverse', 'Revisamos el reporte con la persona');
    const w = await verif(pb.verificacion);
    ok(d1.ok && w.status === 'adverse_pending' && w.decided_by === rafa.id, 'paso 1 de la decisión adversa: el aviso previo y la espera');
    ok((await nota('repartidor.antecedentes.adversa_previo', bea)) === 'Revisamos el reporte con la persona', 'la nota de quien decide queda en la auditoría (el reason de la decisión)');
    ok(!(await LIB.antecedentesPorDecidir(rafa)).filas.some((x) => x.id === pb.verificacion && x.estado === 'consider'), 'ya no espera la primera decisión');

    console.log('\n4. Cada llave de Configuración tiene su efecto');
    // antecedentes_espera_dias: los días HÁBILES entre el aviso previo y el final los pone la base con esta llave.
    const espera = async (u, dias) => {
      await config(suelta, 'antecedentes_espera_dias', dias);
      await papelesListos(u);
      const p = await pedir(u);
      await PAP.simCompletarAntecedentes(u, p.inv, 'consider');
      const r = await ACC.antDecidir(p.verificacion, 'adverse', 'Prueba de la espera');
      const v = await verif(p.verificacion);
      const igual = (await v1(`select dias_habiles_despues($1::timestamptz, $2::int, 'hzl') = $3::timestamptz as x`, [v.pre_adverse_at, dias, v.adverse_wait_until])).x;
      return { r, v, igual };
    };
    const ceci = await repartidor('Ceci'), dino = await repartidor('Dino');
    const c12 = await espera(ceci, 12), c5 = await espera(dino, 5);
    ok(c12.r.ok && c5.r.ok && c12.igual && c5.igual && new Date(c12.v.adverse_wait_until) > new Date(c5.v.adverse_wait_until), 'antecedentes_espera_dias: 12 días hábiles esperan más que 5, y la base cuenta justo los que dice la llave');
    // antecedentes_renovar_dias: cuándo vuelve a pedirse la verificación de quien salió «clear».
    const renueva = async (u, dias) => {
      await config(suelta, 'antecedentes_renovar_dias', dias);
      await papelesListos(u);
      const p = await pedir(u);
      await PAP.simCompletarAntecedentes(u, p.inv, 'clear');
      return (await v1(`select (renew_due - hoy_en_ciudad('hzl')) as d from driver_background_checks where id = $1::bigint`, [p.verificacion])).d;
    };
    const eli = await repartidor('Eli'), fer = await repartidor('Fer');
    const r200 = await renueva(eli, 200), r500 = await renueva(fer, 500);
    ok(r200 === 200 && r500 === 500, `antecedentes_renovar_dias: la renovación cae a los días de la llave (${r200} y ${r500})`);
    // docs_rep_retener_dias: cuánto se guarda el archivo de un documento que ya no vale.
    await atrasar(`update driver_documents set updated_at = now() - interval '40 days' where id = $1::bigint`, [seg.id]);
    await config(suelta, 'docs_rep_retener_dias', 90);
    await PAP.barrerPapeles();
    const g90 = (await doc(seg.id)).status;
    await config(suelta, 'docs_rep_retener_dias', 30);
    await PAP.barrerPapeles();
    const g30 = (await doc(seg.id)).status;
    ok(g90 === 'rejected' && g30 === 'purged', `docs_rep_retener_dias: con 90 días el rechazado de hace 40 se guarda (${g90}); con 30 se purga (${g30})`);

    // 10 dic (W4) · «Retirar la verificación» (Confianza › retirar): la nota antes de nada, sin permiso / su propia persona / otra ciudad nada, y la auditoría con el motivo.
    console.log('\n5. Retirar la verificación (Confianza › retirar)');
    const gus = await repartidor('Gus');
    await papelesListos(gus);
    const pg = await pedir(gus);
    await PAP.simCompletarAntecedentes(gus, pg.inv, 'consider');
    como(rafa);
    ok(!(await ACC.antRetirar(pg.verificacion, 'ab')).ok && (await verif(pg.verificacion)).status === 'consider', 'sin la nota (o de dos letras) no se retira');
    como(sole);
    ok(!sole.puede('conf', 'retirar') && !(await ACC.antRetirar(pg.verificacion, 'Sin permiso de Confianza')).ok && (await verif(pg.verificacion)).status === 'consider', 'sin «Confianza › retirar» no se retira');
    como(cris);
    ok(!(await ACC.antRetirar(pg.verificacion, 'Otra ciudad')).ok && (await verif(pg.verificacion)).status === 'consider', 'otra ciudad no la retira');
    como({ ...rafa, id: gus });
    ok(!(await ACC.antRetirar(pg.verificacion, 'Mi propia verificación')).ok && (await verif(pg.verificacion)).status === 'consider', 'el equipo no retira la verificación de su propia persona');
    como(rafa);
    ok(!(await ACC.antRetirar('abc', 'Un id que no existe')).ok && !(await ACC.antRetirar('999999999', 'Una que no existe')).ok, 'una verificación que no existe no se retira');
    const rr = await ACC.antRetirar(pg.verificacion, 'Se cargó a la persona equivocada');
    ok(rr.ok && (await verif(pg.verificacion)).status === 'cancelled', 'con la nota y el permiso, la verificación queda cancelada');
    ok((await nota('repartidor.antecedentes.retirar', gus)) === 'Se cargó a la persona equivocada', 'la nota de quien retira queda en la auditoría (su reason, en la misma transacción)');
    ok(!(await ACC.antRetirar(pg.verificacion, 'Otra vez la misma')).ok, 'una verificación que ya terminó no se retira otra vez');
  } finally { await X.cerrar(); }
}

async function parteB() {
  console.log('\nB. El envío, el dinero y el despacho');
  if (!process.env.AUTH_SECRET || process.env.AUTH_SECRET.length < 32) process.env.AUTH_SECRET = `prueba-9w9b-${require('crypto').randomBytes(24).toString('hex')}`;
  const X = await ENV.preparar();
  try {
    await X.suelta(`update feature_flags set enabled = true, scope = 'all' where key = 'reparto.llamada_oculta'`);
    const { L } = LLX.montarLlamada(X);
    const { B, suelta, v1, atrasar, E, D, nuevo, tramos, abrir, asignar, estado, recorrer, pide, indep, uIndep, otroRep, uOtroRep, admin, P, lugar, conPapeles, punto, usuario, retener, falla } = X;
    const M = RDM.montar(B);
    await RDM.encender(v1);
    const S = { id: admin, role: 'admin', cities: [], puede: () => true };
    const SOLO_VER = { ...S, puede: (s, a) => s === 'tx' && a === 'ver' };
    const SES = { staff: S };
    // La función de siempre, contada: «Quitar» sin nadie que quitar no debe ni llamarla (contestaba «bien» y auditaba algo que no pasó).
    let nReasignar = 0;
    const { ACC, LIB } = cargarReparto(B, SES, { L, RD: M.RD, D: { ...D, reasignarTramo: async (...a) => { nReasignar++; return D.reasignarTramo(...a); } } });
    const como = (s) => { SES.staff = s; };
    const nota = async (accion, id) => (await suelta(`select reason from audit_entries where action = $1 and target_id = $2 order by audit_entries.id desc limit 1`, [accion, id])).rows[0]?.reason ?? null;
    // Un independiente más (con sus papeles y su punto) y un Mandao aceptado por quien se elija: cada repartidor lleva uno a la vez.
    const nuevoIndep = async (n, pt) => {
      const u = await usuario(n);
      await suelta(`insert into driver_profiles (user_id, city_id, display_name, vehicle_make, vehicle_model, vehicle_color, online, last_geom)
        values ($1, 'hzl', $2, 'Toyota', 'Corolla', 'Gris', true, st_setsrid(st_makepoint($3, $4), 4326)::geography)`, [u, `${n} Prueba`, pt.lng, pt.lat]);
      const d = (await v1(`insert into delivery_drivers (kind, user_id, display_name, status) values ('independent', $1, $2, 'active') returning id::text`, [u, `${n} Prueba`])).id;
      await conPapeles(u); await punto(u, pt);
      return { u, d };
    };
    const mandaoCon = async (rep) => {
      const x = await nuevo({ userId: pide }, { ciudad: 'hzl', tipo: 'fetch', miLugar: lugar(P.sur, '300 S Church St') });
      if (!x.ok) throw new Error(`mandao: ${x.msg.es}`);
      const [l] = await tramos(x.id);
      const c = await abrir(x.id, l.id); if (!c.ok) throw new Error(`abrir: ${c.msg.es}`);
      const a = await asignar(l.id, rep); if (!a.ok) throw new Error(`asignar: ${a.msg.es}`);
      return { op: x.id, numero: x.numero, leg: l.id };
    };
    const tomas = await nuevoIndep('Tomás', P.centro);

    console.log('\n1. El detalle del envío');
    const m = await mandaoCon(indep);
    const e = await LIB.envioDe(S, m.numero);
    const t = e?.tramos[0];
    ok(!!e && e.tramos.length === 1 && t.estado === 'accepted' && t.repartidor === 'Inés Prueba', `el envío con su tramo aceptado por Inés (${t?.estado})`);
    ok(t.busquedas.length >= 1 && t.busquedas[0].ofrecidos.some((o) => o.repartidor === 'Inés Prueba' && o.resultado === 'accepted'), 'la línea de la búsqueda: a quién se le ofreció y que lo aceptó');
    ok(!/\+?1?\d{10}|caller|callee|hash|\b570\d{7}\b/.test(JSON.stringify(e)), 'el detalle nunca lleva un teléfono, una huella ni una dirección');
    ok(e.puede.devolver && e.puede.quitar && e.puede.llamadas && t.puedeQuitar && !e.suyo, 'con «Transacciones › aprobar» puede devolver, quitar y mirar las llamadas');
    como(SOLO_VER);
    const v = await LIB.envioDe(SOLO_VER, m.numero);
    ok(!!v && !v.puede.devolver && !v.puede.quitar && !v.tramos[0].puedeQuitar, 'con solo «ver», el detalle se lee y nada se puede cambiar');
    ok((await LIB.envioDe({ ...S, puede: () => false }, m.numero)) === null && (await LIB.envioDe({ ...S, cities: ['alw'] }, m.numero)) === null && (await LIB.envioDe(S, 'nada; drop')) === null, 'sin permiso, de otra ciudad o con un número raro: no hay detalle');
    ok((await LIB.envioDe({ ...S, id: pide }, m.numero)).suyo === true && (await LIB.envioDe({ ...S, id: pide }, m.numero)).puede.quitar === false, 'si el envío lo pidió su propia persona, el detalle lo dice y no deja cambiarlo');
    const lista = await LIB.listaEnvios(S, null, null);
    ok(lista.filas.some((f) => f.numero === m.numero && f.servicio === 'mandao'), 'la lista de Envíos y Mandao trae el envío');
    ok((await LIB.listaEnvios(S, m.numero, null)).filas.length === 1 && (await LIB.listaEnvios({ ...S, cities: ['alw'] }, m.numero, null)).filas.length === 0, 'buscarlo por su número da uno, y de otra ciudad ninguno');
    ok((await LIB.listaEnvios({ ...S, puede: () => false }, null, null)).filas.length === 0, 'sin «Transacciones › ver», la lista está vacía');
    ok((await LIB.conteoEnvios({ ...S, puede: () => false })).nadie === 0 && typeof (await LIB.conteoEnvios(S)).buscando === 'number', 'el conteo de la cabecera (adm9w12q2 lo prueba a fondo) es 0 sin «Transacciones › ver»');
    ok((await LIB.conteoCodigosBloqueados({ ...S, puede: () => false })) === 0 && typeof (await LIB.conteoCodigosBloqueados(S)) === 'number', 'el conteo de «Código bloqueado» (mdo9w12cod lo prueba a fondo) es 0 sin «Transacciones › ver»');
    ok((await LIB.nombreDelFiltro({ ...S, puede: () => false }, '0a0f0000-0000-4000-8000-000000000001')) === null && (await LIB.nombreDelFiltro(S, 'no-es-uuid')) === null, 'el nombre de la ficha del filtro por repartidor (adm9w12r2 lo prueba a fondo) es null sin «Transacciones › ver» y con un id que no es uuid');
    ok(Array.isArray((await LIB.listaCadaSemana(S, null, null)).filas) && (await LIB.listaCadaSemana({ ...S, puede: () => false }, null, null)).filas.length === 0, 'la lista de «Cada semana» (9w-12l2): sin «Transacciones › ver», vacía (el resto, en adm9w12l2)');

    console.log('\n2. Las llamadas, sin números');
    como(S);
    const p = await L.pedirLlamada({ userId: uIndep }, m.leg, 'requester');
    const e2 = await LIB.envioDe(S, m.numero);
    const ll = e2.tramos[0].llamadas;
    ok(p.ok && ll.length === 1 && ll[0].de === 'driver' && ll[0].a === 'requester' && Object.keys(ll[0]).sort().join(',') === 'a,costoCents,creada,de,duracion,estado,motivo', 'la llamada del repartidor a quien pidió: quién llamó a quién, cuándo, estado y costo, sin números');
    ok((await LIB.envioDe(SOLO_VER, m.numero)).tramos[0].llamadas.length === 1 && (await LIB.envioDe({ ...S, puede: (s, a) => s === 'plan' }, m.numero)) === null, 'las ve quien ve Transacciones; quien no, ni el envío');

    console.log('\n3. «Soltó antes de recoger» (no es una sanción)');
    const s1 = await D.soltarTramo(uIndep, m.leg, 'Se me ponchó la goma');
    const e3 = await LIB.envioDe(S, m.numero);
    const ev = e3.tramos[0].eventos.find((x) => x.suelta);
    ok(s1.ok && !!ev && ev.nota === 'Se me ponchó la goma' && ev.papel === 'driver', 'el evento de soltar sale marcado y con el motivo que escribió');
    ok(e3.tramos[0].eventos.filter((x) => x.suelta).length === 1 && !e3.tramos[0].eventos.some((x) => x.suelta && x.papel !== 'driver'), 'solo lo que el repartidor devolvió a «buscando» desde aceptado o la recogida es «soltó»');
    ok((await v1(`select repartidor_sancionado($1::uuid) as s`, [uIndep])).s === null, 'soltar antes de recoger no deja ninguna sanción');

    console.log('\n4. Quitar y reasignar');
    const m3 = await mandaoCon(indep);
    como(SOLO_VER);
    ok(!(await ACC.tramoQuitar(m3.leg, 'Sin permiso')).ok && await estado(m3.leg) === 'accepted', 'sin «Transacciones › aprobar» no se quita');
    // 9w-12n1 · «Revertir lo que sobra» (el pago con varias transferencias en Stripe): el permiso y la entrada, antes de tocar nada (lo demás, din9w12n1).
    ok(!(await ACC.repRevertirVarios('1', 'Sin permiso de dinero')).ok, 'sin «Transacciones › aprobar» no se revierte lo que sobra de un pago');
    como(S);
    ok(/ya no está/.test((await ACC.repRevertirVarios('1 or 1=1', 'Entrada rara')).mensaje ?? ''), '«Revertir lo que sobra» con un id raro no llega al servidor de dinero');
    // 9w-12r1 · Aprobar o rechazar una devolución por aprobar (segunda firma): el permiso y la entrada, antes de tocar nada (lo demás, din9w12r1).
    ok(/ya no está/.test((await ACC.repDevolucionDecidir('1 or 1=1', true, 'Entrada rara')).mensaje ?? ''), 'la segunda firma de una devolución con un id raro no llega al servidor de dinero');
    como(SOLO_VER);
    ok(/no devuelve dinero/.test((await ACC.repDevolucionDecidir('1', true, 'Sin permiso de dinero')).mensaje ?? ''), 'sin «Transacciones › aprobar» no se aprueba una devolución por aprobar');
    como({ ...S, cities: ['alw'] });
    ok(!(await ACC.tramoQuitar(m3.leg, 'Otra ciudad')).ok && await estado(m3.leg) === 'accepted', 'otra ciudad no lo quita');
    como({ ...S, id: pide });
    ok(!(await ACC.tramoQuitar(m3.leg, 'Es mi envío')).ok && await estado(m3.leg) === 'accepted', 'el equipo no quita ni reasigna lo que pidió su propia persona');
    como(S);
    ok(!(await ACC.tramoQuitar(m3.leg, '')).ok && await estado(m3.leg) === 'accepted', 'sin motivo no se quita');
    const q1 = await ACC.tramoQuitar(m3.leg, 'El repartidor no contesta');
    ok(q1.ok && ['searching', 'offered'].includes(await estado(m3.leg)), `quitar: el tramo vuelve a buscar (${await estado(m3.leg)})`);
    ok((await v1(`select count(*)::int as n from delivery_leg_events where leg_id = $1::bigint and actor_role = 'admin' and to_status = 'searching' and note = 'El repartidor no contesta'`, [m3.leg])).n === 1, 'el motivo queda en el historial del tramo (y la función real lo audita)');
    const e4 = await LIB.envioDe(S, m3.numero);
    // 5 dic (revisión 9w-9b) · Sin repartidor no hay a quién quitar: la pantalla no lo ofrece y la acción no hace nada ni deja una auditoría de algo que no pasó.
    const ev0 = async () => (await v1(`select count(*)::int as n from delivery_leg_events where leg_id = $1::bigint`, [m3.leg])).n;
    const r0 = nReasignar, n0 = await ev0(), q2 = await ACC.tramoQuitar(m3.leg, 'Otra vez sin repartidor');
    ok(e4.tramos[0].repartidor === null && e4.tramos[0].puedeQuitar === false && !q2.ok && nReasignar === r0 && r0 >= 1 && (await ev0()) === n0, `el detalle ya no muestra al repartidor y ya no hay nada que quitar (${q2.ok ? 'contestó bien' : q2.mensaje}; la función se llamó ${nReasignar - r0} veces más)`);
    const m4 = await mandaoCon(tomas.d);
    await X.enElLugar(tomas.u, m4.leg, 'pickup');   // 9w-12i1 · la geocerca (0290)
    await E.moverTramo({ userId: tomas.u, papel: 'driver' }, m4.leg, 'at_pickup');
    const f1 = await E.pruebaTramo(tomas.u, m4.leg, 'recogida', await X.foto(tomas.u, { leg: m4.leg }));
    await E.moverTramo({ userId: tomas.u, papel: 'driver' }, m4.leg, 'picked_up', { bolsa: { revisados: 3, total: 3 } });
    const pu = (await LIB.envioDe(S, m4.numero)).tramos[0].puedeQuitar, qt = await ACC.tramoQuitar(m4.leg, 'Tarde');
    ok(f1.ok && pu === false && !qt.ok && await estado(m4.leg) === 'picked_up', `después de recoger ya no se quita (foto ${f1.ok}, puedeQuitar ${pu}, quitar «${qt.mensaje}», ${await estado(m4.leg)})`);

    console.log('\n4b. (9w-12h3) La evidencia, los links y los términos del fijo');
    como(S);
    const eP = await LIB.envioDe(S, m4.numero), pr5 = eP.tramos[0].pruebas;
    ok(pr5.length === 1 && pr5[0].tipo === 'recogida' && /^[0-9a-f-]{36}$/.test(pr5[0].foto) && pr5[0].purgada === false && eP.puede.fotos === true && pr5[0].repartidor === 'Tomás Prueba', 'la evidencia del tramo: la foto al recoger por su id (se abre por la ruta privada), de quién y cuándo');
    ok(!/privado\//.test(JSON.stringify(eP)), 'el detalle nunca lleva la llave del archivo en el almacén');
    await atrasar(`update media set purged_at = now() where id = $1::uuid`, [pr5[0].foto]);
    ok((await LIB.envioDe(S, m4.numero)).tramos[0].pruebas[0].purgada === true, 'si el barrido ya quitó la foto, el detalle lo dice (no se ofrece abrirla)');
    const lk = await E.nuevoLink({ userId: pide }, m4.numero, 'follow');
    const eL = await LIB.envioDe(S, m4.numero), l0 = eL.links.find((x) => x.rol === 'follow');
    ok(lk.ok && !!l0 && l0.vivo === true && l0.revocado === null && eL.puede.revocar === true && !JSON.stringify(eL).includes(lk.token), 'los links del envío: el de «Compartir» sale vivo, y nunca su token ni su huella');
    como(SOLO_VER);
    ok(!(await ACC.lkRevocar(l0.id, 'Sin permiso')).ok && (await E.mirarLink(lk.token, null)) !== 'no', 'sin «Transacciones › aprobar» no se revoca');
    como({ ...S, cities: ['alw'] });
    ok(!(await ACC.lkRevocar(l0.id, 'Otra ciudad')).ok && (await E.mirarLink(lk.token, null)) !== 'no', 'otra ciudad no lo revoca');
    como({ ...S, id: pide });
    ok(!(await ACC.lkRevocar(l0.id, 'Es mi envío')).ok && (await E.mirarLink(lk.token, null)) !== 'no', 'el equipo no revoca el link de lo que pidió su propia persona');
    como(S);
    ok(!(await ACC.lkRevocar(l0.id, '  ')).ok && !(await ACC.lkRevocar('nada', 'Motivo')).ok && (await E.mirarLink(lk.token, null)) !== 'no', 'sin motivo, o con un link que no existe, no se revoca');
    const rv = await ACC.lkRevocar(l0.id, 'Se compartió por error');
    ok(rv.ok && (await E.mirarLink(lk.token, null)) === 'no' && (await LIB.envioDe(S, m4.numero)).links.find((x) => x.id === l0.id).revocado !== null, 'revocar con motivo: el link ya no abre y el detalle lo dice');
    ok((await nota('reparto.link.revocar', l0.id)) === 'Se compartió por error', 'y queda en la auditoría con su motivo');
    ok(!(await ACC.lkRevocar(l0.id, 'Otra vez')).ok, 'un link ya revocado no se revoca de nuevo');
    // Los términos del fijo, solo lectura: la propuesta, la vigente y lo terminado.
    const TE = cargar('apps/web/lib/repartidor-terminos.ts', { './db': B });
    const dFijo = X.fijo;
    const t1 = await TE.proponerTerminos(X.NEG, admin, dFijo, { turno: 'Cena de lunes a viernes', pagoCents: 300, periodo: 'weekly' });
    const tp = (await LIB.terminosDe(S, X.uFijo)).filas;
    ok(t1.ok && tp.length === 1 && tp[0].estado === 'propuesta' && tp[0].pagoCents === 300 && tp[0].periodo === 'weekly' && tp[0].turno === 'Cena de lunes a viernes' && tp[0].negocio.length > 0, 'los términos propuestos por el negocio salen como «propuesta», con turno, pago y cada cuánto');
    await TE.responderTerminos(X.uFijo, t1.id, true);
    const t2 = await TE.proponerTerminos(X.NEG, admin, dFijo, { turno: 'Fines de semana', pagoCents: 450, periodo: 'biweekly' });
    await TE.responderTerminos(X.uFijo, t2.id, true);
    const tv = (await LIB.terminosDe(S, X.uFijo)).filas;
    ok(tv.length === 2 && tv[0].estado === 'vigente' && tv[0].pagoCents === 450 && tv[1].estado === 'terminada' && tv[1].motivo === 'cambiaron' && tv[1].termino !== null, 'la vigente y la que terminó cuando el fijo aceptó otra (con su motivo)');
    ok((await LIB.terminosDe({ ...S, puede: (a, b) => a === 'dlv' }, X.uFijo)) === null && (await LIB.terminosDe({ ...S, puede: (a, b) => a === 'tx' }, X.uFijo)) === null && (await LIB.terminosDe({ ...S, cities: ['alw'] }, X.uFijo)).filas.length === 0 && (await LIB.terminosDe(S, 'no-es-uuid')) === null,
      'solo con «Repartidores › ver» Y «Transacciones › ver»; de otra ciudad, nada; un id raro, nada');
    ok((await LIB.terminosDe(S, uIndep)).filas.length === 0, 'un independiente no tiene términos (no es de ningún negocio)');

    console.log('\n5. El dinero: devolver al cliente, ajuste y reclamo');
    // Un tramo entregado y cobrado de verdad (retenido por el simulador, cobrado al entregar): la devolución sale por la pasarela del simulador.
    const mm = await nuevo({ userId: pide }, { ciudad: 'hzl', tipo: 'fetch', miLugar: lugar(P.sur, '300 S Church St') });
    const [t0] = await tramos(mm.id);
    const cot = await E.cotizarTramos(mm.id);
    const qid = (await tramos(mm.id))[0].q;
    const ret = await M.RD.retenerTramo({ tramo: t0.id, clase: 'leg', quien: pide, pm: RDM.PM, llave: `adm9b-${t0.id}`, cotizacion: qid });
    ok(cot.ok && ret.ok, `el tramo retiene el cobro del cliente en el simulador (${ret.ok ? ret.estado : JSON.stringify(ret.msg)})`);
    const ab = await abrir(mm.id, t0.id);
    const pasos = await recorrer(t0.id, otroRep, uOtroRep);
    const cb = await M.RD.cobrarTramo(ret.cobro, uOtroRep);
    ok(ab.ok && pasos.at(-1) === 'delivered' && cb.ok, `entregado y cobrado (${cb.ok ? 'captured' : JSON.stringify(cb.msg)})`);
    const cobro = async () => v1(`select status, amount_cents::int as monto, refunded_cents::int as dev from leg_charges where id = $1::bigint`, [ret.cobro]);
    const resto = async () => { const k = await cobro(); return k.monto - k.dev; }; // lo que la pantalla muestra por devolver
    const libro = async () => (await v1(`select coalesce(sum(amount_cents), 0)::int as s from driver_ledger where user_id = $1::uuid`, [uOtroRep])).s;
    const e5 = await LIB.envioDe(S, mm.numero);
    ok(e5.tramos[0].cobros.length === 1 && e5.tramos[0].cobros[0].estado === 'captured' && e5.tramos[0].cobros[0].devuelto === 0 && !!e5.tramos[0].cobros[0].repartidor, 'el detalle muestra el cobro cobrado, con su repartidor y lo devuelto');
    const L0 = await libro();
    como(SOLO_VER);
    ok(!(await ACC.repDevolver(ret.cobro, '1.00', 'Sin permiso', 'a-1', await resto())).ok && (await cobro()).dev === 0, 'devolver: sin «Transacciones › aprobar» no sale nada');
    como({ ...S, cities: ['alw'] });
    ok(!(await ACC.repDevolver(ret.cobro, '1.00', 'Otra ciudad', 'a-2', await resto())).ok && (await cobro()).dev === 0, 'devolver: otra ciudad no ve ese cobro');
    como({ ...S, id: pide });
    ok(!(await ACC.repDevolver(ret.cobro, '1.00', 'Lo pedí yo', 'a-3', await resto())).ok && (await cobro()).dev === 0, 'devolver: el equipo no devuelve lo que pidió su propia persona');
    como({ ...S, id: uOtroRep });
    ok(!(await ACC.repDevolver(ret.cobro, '1.00', 'Lo llevé yo', 'a-4', await resto())).ok && (await cobro()).dev === 0, 'devolver: ni lo que lleva su propia cuenta');
    como(S);
    ok(!(await ACC.repDevolver(ret.cobro, '1.00', '', 'a-5', await resto())).ok && !(await ACC.repDevolver(ret.cobro, '1.00', 'ab', 'a-5', await resto())).ok && (await cobro()).dev === 0, 'devolver: sin motivo (o de dos letras) no sale nada');
    ok(!(await ACC.repDevolver(ret.cobro, '0', 'Monto cero', 'a-6', await resto())).ok && !(await ACC.repDevolver(ret.cobro, '99999', 'Más de lo cobrado', 'a-7', await resto())).ok && !(await ACC.repDevolver('abc', '1', 'Cobro raro', 'a-8', await resto())).ok && (await cobro()).dev === 0, 'devolver: monto cero, de más o un cobro inventado, nada');
    const d1 = await ACC.repDevolver(ret.cobro, '1.50', 'El cliente reclamó la tardanza', 'b-1', await resto());
    const c1 = await cobro();
    ok(d1.ok && c1.dev === 150 && c1.status === 'partially_refunded', `devolver 1.50 con motivo: sale por la pasarela (${c1.status}, ${c1.dev})`);
    ok((await nota('repartidor.devolver_tramo', ret.cobro)) === 'El cliente reclamó la tardanza', 'el motivo queda en la auditoría');
    await ACC.repDevolver(ret.cobro, '1.50', 'El cliente reclamó la tardanza', 'b-1', await resto());
    ok((await cobro()).dev === 150, 'repetir el mismo toque (la misma llave) no devuelve dos veces');
    ok(!(await ACC.repDevolver(ret.cobro, '1.50', 'El cliente reclamó la tardanza', 'b-1b', (await resto()) + 150)).ok && (await cobro()).dev === 150, 'la hoja reabierta que veía lo de antes no devuelve otra vez');
    ok((await libro()) === L0, 'devolver al cliente no le quita nada al repartidor (To’Latino lo absorbe)');
    const e6 = await LIB.envioDe(S, mm.numero);
    ok(e6.tramos[0].cobros[0].devuelto === 150, 'el detalle ya muestra lo devuelto');

    como(SOLO_VER);
    ok(!(await ACC.repAjuste(uOtroRep, '5', 'Sin permiso', 'c-1', await libro())).ok && (await libro()) === L0, 'ajuste: sin «Transacciones › aprobar» no mueve el libro');
    como({ ...S, id: uOtroRep });
    ok(!(await ACC.repAjuste(uOtroRep, '5', 'Mi propia cuenta', 'c-2', await libro())).ok && (await libro()) === L0, 'ajuste: el equipo no ajusta su propia cuenta');
    como(S);
    ok(!(await ACC.repAjuste(uOtroRep, '5', '', 'c-3', await libro())).ok && !(await ACC.repAjuste(uOtroRep, '0', 'Cero', 'c-3', await libro())).ok && !(await ACC.repAjuste('no-es-una-cuenta', '5', 'Cuenta rara', 'c-3', await libro())).ok && (await libro()) === L0, 'ajuste: sin nota, en cero o a una cuenta inventada, nada');
    const j1 = await ACC.repAjuste(uOtroRep, '5.00', 'Bono por esperar en el negocio', 'd-1', await libro());
    ok(j1.ok && (await libro()) === L0 + 500 && (await nota('repartidor.ajuste', uOtroRep)) === 'Bono por esperar en el negocio', 'ajuste de +5.00 con nota: el libro sube y queda en la auditoría');
    await ACC.repAjuste(uOtroRep, '5.00', 'Bono por esperar en el negocio', 'd-1', await libro());
    ok((await libro()) === L0 + 500, 'el mismo toque no ajusta dos veces');
    const rj1 = await ACC.repAjuste(uOtroRep, '5.00', 'Bono por esperar en el negocio', 'd-1b', await libro()), rj2 = await ACC.repAjuste(uOtroRep, '5.00', 'Otro bono', 'd-1c', L0);
    ok(!rj1.ok && !rj2.ok && (await libro()) === L0 + 500, 'la hoja reabierta: uno igual con otra llave no entra, ni uno con el saldo de antes', { rj1, rj2 });
    ok(!(await ACC.repAjuste(uOtroRep, '-900', 'Más de lo que tiene', 'd-2', await libro())).ok && (await libro()) === L0 + 500, 'un ajuste que dejaría el saldo bajo cero no se hace');
    const k1 = await ACC.repReclamo(uOtroRep, t0.id, '1.00', 'Entregó sin la bolsa completa', 'e-1', await libro());
    ok(k1.ok && (await libro()) === L0 + 400 && (await v1(`select count(*)::int as n from driver_ledger where user_id = $1::uuid and kind = 'clawback' and leg_id = $2::bigint and amount_cents = -100`, [uOtroRep, t0.id])).n === 1, 'reclamo de 1.00 de ese tramo: baja el libro, siempre negativo y atado al tramo');
    ok((await nota('repartidor.reclamo', uOtroRep)) === 'Entregó sin la bolsa completa', 'la nota del reclamo queda en la auditoría');
    ok(!(await ACC.repReclamo(uOtroRep, 'no', '1.00', 'Sin tramo', 'e-2', await libro())).ok && !(await ACC.repReclamo(uOtroRep, t0.id, '1.00', '', 'e-3', await libro())).ok && (await libro()) === L0 + 400, 'reclamo: sin tramo o sin nota, nada');
    como({ ...S, id: uOtroRep });
    ok(!(await ACC.repReclamo(uOtroRep, t0.id, '1.00', 'Mi propia cuenta', 'e-4', await libro())).ok && (await libro()) === L0 + 400, 'reclamo: el equipo no reclama a su propia cuenta');
    // 5 dic (revisión 9w-9b) · El dinero de un repartidor solo lo mueve el equipo de SU ciudad; un reclamo, solo de un tramo que esa persona cobró y hasta lo que ganó.
    como({ ...S, cities: ['alw'] });
    ok(!(await ACC.repAjuste(uOtroRep, '5', 'Otra ciudad', 'f-1', await libro())).ok && !(await ACC.repReclamo(uOtroRep, t0.id, '1.00', 'Otra ciudad', 'f-2', await libro())).ok && (await libro()) === L0 + 400, 'ajuste y reclamo: otra ciudad no mueve el saldo de un repartidor de Hazleton');
    como(S);
    const libroDe = async (u) => (await v1(`select coalesce(sum(amount_cents), 0)::int as s from driver_ledger where user_id = $1::uuid`, [u])).s;
    const LI = await libroDe(uIndep), ajena = await ACC.repReclamo(uIndep, t0.id, '0.50', 'Un tramo que no llevó', 'f-3', LI);
    ok(!ajena.ok && /no lo cobró/.test(ajena.mensaje) && (await libroDe(uIndep)) === LI, `reclamo: de un tramo que esa persona no cobró, nada («${ajena.ok ? 'pasó' : ajena.mensaje}»)`);
    const ganado = (await v1(`select coalesce(sum(driver_cents), 0)::int as g from leg_charges where leg_id = $1::bigint and driver_user = $2::uuid`, [t0.id, uOtroRep])).g;
    const tope = await ACC.repReclamo(uOtroRep, t0.id, ((ganado - 100 + 1) / 100).toFixed(2), 'Más de lo que ganó en el tramo', 'f-4', await libro());
    ok(ganado > 100 && !tope.ok && /hasta/.test(tope.mensaje) && (await libro()) === L0 + 400, `reclamo: nunca más de lo que ganó en ese tramo menos lo ya reclamado (ganó ${ganado}; «${tope.ok ? 'pasó' : tope.mensaje}»)`);
    // 9w-12i3 (B9) · Un ajuste que pasa el tope del día de quien lo pide no entra al libro: queda por aprobar y lo aprueba OTRA persona del equipo, una vez.
    await config(suelta, 'reparto_ajuste_dia_cents', 1000);
    const pa = await ACC.repAjuste(uOtroRep, '6.00', 'Bono por la tormenta de nieve', 'g-1', await libro());
    const ped = (await v1(`select id::text as id, status from driver_adjust_requests where idempotency_key = 'equipo:adm-g-1'`));
    ok(pa.ok && /por aprobar/.test(pa.mensaje) && ped?.status === 'pending' && (await libro()) === L0 + 400, `ajuste que pasa el tope del día: queda por aprobar y el libro no se mueve («${pa.mensaje}»)`);
    ok(!(await ACC.repAjusteDecidir(ped.id, true, 'Lo apruebo yo mismo')).ok && (await libro()) === L0 + 400, 'aprobar: quien lo pidió no lo aprueba');
    como(SOLO_VER);
    ok(!(await ACC.repAjusteDecidir(ped.id, true, 'Sin permiso')).ok && (await libro()) === L0 + 400, 'aprobar: sin «Transacciones › aprobar», nada');
    como({ ...S, id: pide });
    ok(!(await ACC.repAjusteDecidir(ped.id, true, '')).ok && !(await ACC.repAjusteDecidir('abc', true, 'Pedido raro')).ok && (await libro()) === L0 + 400, 'aprobar: sin nota o un pedido inventado, nada');
    const ap = await ACC.repAjusteDecidir(ped.id, true, 'Revisé la tormenta y está bien');
    ok(ap.ok && (await libro()) === L0 + 1000 && (await nota('repartidor.ajuste_aprobado', uOtroRep)) === 'Revisé la tormenta y está bien', 'otra persona del equipo lo aprueba: entra al libro una vez y queda en la auditoría');
    ok(!(await ACC.repAjusteDecidir(ped.id, true, 'Otra vez')).ok && !(await ACC.repAjusteDecidir(ped.id, false, 'Ahora no')).ok && (await libro()) === L0 + 1000, 'un pedido decidido no se decide otra vez');
    como(S);
    await config(suelta, 'reparto_ajuste_dia_cents', 20000);
    const tr = await LIB.tramosDeRepartidor(S, uOtroRep);
    ok(tr.some((x) => x.id === t0.id && x.numero === mm.numero) && (await LIB.tramosDeRepartidor({ ...S, puede: () => false }, uOtroRep)).length === 0 && (await LIB.tramosDeRepartidor({ ...S, cities: ['alw'] }, uOtroRep)).length === 0, 'los tramos para elegir el del reclamo: los suyos, y solo con permiso y de su ciudad');

    console.log('\n6. Pagos fallidos y Costos');
    const sufijo = Date.now();
    const pago = async (u, clase, monto, estado, n) => {
      const semana = clase === 'weekly' ? '2099-W01' : null;
      return atrasar(`insert into driver_payouts (user_id, city_id, kind, week, amount_cents, stripe_account_id, transfer_id, payout_id, status, idempotency_key, simulated, transferred_at, failed_at, failure_code)
        values ($1, 'hzl', $2, $3, $4, $5, $6, $7, $8, $9, true, now(), $10, $11) returning id::text`,
        [u, clase, semana, monto, `acct_sim_9b-${sufijo}`, `tr_sim_9b-${sufijo}-${n}`, `po_sim_9b-${sufijo}-${n}`, estado, semana ? `weekly:${u}:${semana}` : `adm9b-${sufijo}-${n}`, estado === 'failed' ? new Date() : null, estado === 'failed' ? 'account_closed' : null]);
    };
    const antes = await LIB.pagosFallidos(S);
    const pf = (await pago(uIndep, 'weekly', 4000, 'failed', 1)).rows[0].id;
    await pago(uOtroRep, 'instant', 1000, 'in_transit', 2);
    const des = await LIB.pagosFallidos(S);
    const fx = des.filas.find((x) => x.id === pf);
    ok(!!fx && fx.estado === 'failed' && fx.codigo === 'account_closed' && fx.monto === 4000 && fx.repartidor.startsWith('Inés') && des.enCamino === antes.enCamino + 1, 'pagos fallidos: el que el banco devolvió, con su código; y cuántos van en camino');
    ok((await LIB.pagosFallidos({ ...S, cities: ['alw'] })).filas.every((x) => x.ciudad === 'alw') && (await LIB.pagosFallidos({ ...S, puede: () => false })).filas.length === 0, 'por ciudad del rol y solo con «Transacciones › ver»');
    // 9w-12h3 · La corrida de cada lunes y los «Cobrar ahora» por día: solo sumas, por ciudad del rol y con «Transacciones › ver».
    await pago(uOtroRep, 'weekly', 2500, 'paid', 3);
    const cc = await LIB.corridasYCobros(S), sem = cc.corridas.find((x) => x.semana === '2099-W01');
    ok(!!sem && sem.pagos === 2 && sem.montoCents === 6500 && sem.pagados === 1 && sem.fallidos === 1 && sem.enCamino === 0, `la corrida de la semana: 2 pagos, $65.00, 1 pagado y 1 fallido (${JSON.stringify(sem)})`);
    const hoyEste = cc.cobros[0];
    ok(!!hoyEste && hoyEste.cobros >= 1 && hoyEste.montoCents >= 1000 && Object.keys(hoyEste).sort().join(',') === 'cargoCents,cobros,dia,fallidos,montoCents', 'los «Cobrar ahora» por día: cuántos y cuánto, sin una persona');
    ok(!/[0-9a-f]{8}-[0-9a-f]{4}/.test(JSON.stringify(cc)) && (await LIB.corridasYCobros({ ...S, puede: () => false })) === null && (await LIB.corridasYCobros({ ...S, cities: ['alw'] })).corridas.every((x) => x.semana !== '2099-W01'), 'sin ningún id de persona; sin «Transacciones › ver» nada; de otra ciudad no entra lo de Hazleton');
    const iF = des.filas.findIndex((x) => x.id === pf);
    ok(!(await LIB.pagosFallidos(S, fx.cursor)).filas.some((x) => x.id === pf) && (iF === 0 || (await LIB.pagosFallidos(S, des.filas[iF - 1].cursor)).filas[0]?.id === pf), 'pagos fallidos por cursor: después de uno sigue el que viene, nunca él mismo');
    // Costos › Connect: cada llave cambia la cuenta; la fórmula la pone la base.
    const costo = async () => (await LIB.costosDelMes(S)).connect;
    // BJ (0317) · cada pago al momento cuesta su % con el mínimo de Stripe (50 ¢), no un % de la suma: la fórmula va pago por pago (los del mes de Costos).
    // Uno grande ($100, sobre el mínimo con cualquier %) para que subir connect_instant_bp se vea en el costo; el de $10 se queda en el mínimo.
    await pago(uOtroRep, 'instant', 10000, 'paid', 4);
    const instantes = (await suelta(`select x.amount_cents as m from driver_payouts x where x.payout_id is not null and x.kind = 'instant'
        and x.created_at >= (date_trunc('month', now() at time zone 'America/New_York')::date::timestamp at time zone 'America/New_York')
        and x.created_at < ((date_trunc('month', now() at time zone 'America/New_York')::date + interval '1 month')::timestamp at time zone 'America/New_York')`)).rows.map((x) => Number(x.m));
    const formula = (c, cuenta, pg, bp) => c.cuentas * cuenta + c.pagos * pg + instantes.reduce((a, m) => a + Math.max(50, Math.ceil((m * bp) / 10000)), 0);
    await config(suelta, 'connect_cuenta_mes_cents', 200); await config(suelta, 'connect_pago_cents', 25); await config(suelta, 'connect_instant_bp', 150);
    const c0 = await costo();
    ok(c0.cuentas >= 2 && c0.pagos >= 2 && c0.instante >= 1000 && c0.instante === instantes.reduce((a, m) => a + m, 0) && instantes.some((m) => Math.ceil((m * 150) / 10000) < 50) && c0.costo === formula(c0, 200, 25, 150), `Costos › Connect: ${c0.cuentas} cuentas, ${c0.pagos} pagos, ${c0.instante} al instante: el costo sale de la fórmula (${c0.costo})`);
    await config(suelta, 'connect_cuenta_mes_cents', 300);
    const c1b = await costo();
    ok(c1b.costo - c0.costo === c0.cuentas * 100 && c1b.costo === formula(c1b, 300, 25, 150), 'connect_cuenta_mes_cents: subir 100 sube el costo por cada cuenta');
    // BJ (0317) · Subir connect_pago_cents o connect_instant_bp dejaría la tarifa de fábrica de Hazleton bajo el piso de «Cobrar ahora» (la base no lo deja):
    // aquí se BAJAN, y la cuenta se mide igual en la otra dirección. Subirlos con la tarifa ya subida lo prueba din9wcobro.
    await config(suelta, 'connect_pago_cents', 15);
    const c2 = await costo();
    ok(c1b.costo - c2.costo === c0.pagos * 10 && c2.costo === formula(c2, 300, 15, 150), 'connect_pago_cents: bajar 10 baja el costo por cada pago');
    await config(suelta, 'connect_instant_bp', 100);
    const c3 = await costo();
    ok(c3.costo < c2.costo && c3.costo === formula(c3, 300, 15, 100), 'connect_instant_bp: menos puntos base, menos costo de lo que salió al instante (el de $100; el de $10 sigue en el mínimo de 50 ¢)');
    await config(suelta, 'connect_tope_mes_cents', 12345);
    ok((await costo()).tope === 12345 && (await LIB.costosDelMes(S)).connect.costo === c3.costo, 'connect_tope_mes_cents: la pantalla muestra el aviso que dice la llave');
    // BJ (0317) · connect_instant_bp también es el piso de las tarifas: vuelve a la de fábrica para que las pruebas que vienen después guarden tarifas.
    await config(suelta, 'connect_instant_bp', 150); await config(suelta, 'connect_pago_cents', 25);
    ok((await LIB.costosDelMes({ ...S, puede: () => false })) === null, 'sin «Transacciones › ver» no hay Costos');
    // 5 dic (revisión 9w-9b) · Son de toda la plataforma: un rol de una ciudad no los ve; uno de todas que mira una ciudad (la vista), sí.
    ok((await LIB.costosDelMes({ ...S, cities: ['alw'], ciudadesRol: ['alw'] })) === null && (await LIB.costosDelMes({ ...S, cities: ['hzl'], ciudadesRol: [] })) !== null, 'Costos: un rol de una ciudad no ve los de toda la plataforma');
    await config(suelta, 'llamada_tope_mes_cents', 7777);
    const cl = (await LIB.costosDelMes(S)).llamadas, cm = await v1(`select llamadas, costo_cents::int as costo from llamada_costo_mes()`);
    await config(suelta, 'llamada_numero_mes_cents', 135);
    const cn = (await LIB.costosDelMes(S)).llamadas, cmn = await v1(`select costo_cents::int as costo from llamada_costo_mes()`);
    ok(cn.numero === 135 && cn.costo === cmn.costo && cn.costo >= cn.numero, `Costos › Llamadas: lo fijo del número (llamada_numero_mes_cents, ${cn.numero}) va dentro del costo y la pantalla lo dice (${cn.costo})`);
    ok(cl.llamadas === cm.llamadas && cl.costo === cm.costo && cl.tope === 7777, `Costos › Llamadas: lo que dice la base del mes (${cl.llamadas} llamadas, ${cl.costo}) y el tope de la llave (${cl.tope})`);

    console.log('\n7. Configuración › Repartidor');
    const uno = async (leg) => (await suelta(`select user_id::text as u from despacho_candidatos($1::bigint, 'uno')`, [leg])).rows.map((x) => x.u);
    const mandao = async () => { const x = await nuevo({ userId: pide }, { ciudad: 'hzl', tipo: 'fetch', miLugar: lugar(P.sur, '300 S Church St') }); if (!x.ok) throw new Error(`mandao: ${x.msg.es}`); const [l] = await tramos(x.id); return { ...x, leg: l.id }; };
    const abrirConDinero = async (x) => { await abrir(x.id, x.leg); await retener(x.leg); };
    // despacho_punto_seg: cuánto vale el último punto de un independiente para ser candidato.
    const mp = await mandao();
    await abrirConDinero(mp);
    ok((await uno(mp.leg)).length >= 1, 'un independiente con su punto fresco es candidato');
    await atrasar(`update driver_profiles set last_point_at = now() - interval '100 seconds' where user_id = any($1::uuid[])`, [[uIndep, uOtroRep]]);
    await config(suelta, 'despacho_punto_seg', 600);
    const l600 = (await uno(mp.leg)).length;
    await config(suelta, 'despacho_punto_seg', 60);
    const l60 = (await uno(mp.leg)).length;
    ok(l600 >= 1 && l60 === 0, `despacho_punto_seg: un punto de hace 100 s vale con 600 (${l600} candidatos) y no con 60 (${l60})`);
    await config(suelta, 'despacho_punto_seg', 120);
    await punto(uIndep, P.sur); await punto(uOtroRep, P.norte);
    // despacho_programado_min: cuántos minutos antes de la ventana empieza a buscar un programado.
    const pr = await mandao();
    await E.cotizarTramos(pr.id);
    await atrasar(`update shipments set when_mode = 'later', window_start = now() + interval '60 minutes', window_end = now() + interval '90 minutes' where operation_id = $1::bigint`, [pr.id]);
    await atrasar(`update delivery_legs set status = 'scheduled' where id = $1::bigint`, [pr.leg]);
    const programados = async () => (await suelta(`select leg_id::text as l from despacho_programados()`)).rows.map((x) => x.l);
    await config(suelta, 'despacho_programado_min', 20);
    const p20 = (await programados()).includes(pr.leg);
    const e20 = await estado(pr.leg);
    await config(suelta, 'despacho_programado_min', 90);
    const p90 = (await programados()).includes(pr.leg);
    ok(!p20 && e20 === 'scheduled' && p90 && await estado(pr.leg) === 'searching', `despacho_programado_min: con 20 minutos el de dentro de una hora espera (${e20}); con 90 empieza a buscar (${await estado(pr.leg)})`);
    // despacho_ronda_n: a cuántos a la vez cuando la ronda se abre a varios. Un tercer independiente para que haya más candidatos que la llave.
    await nuevoIndep('Uma', P.norte);
    const hastaTres = async (x) => {
      await abrirConDinero(x);
      await D.ronda(x.leg);
      for (let i = 0; i < 8; i++) {
        const o = await v1(`select id::text, phase from delivery_offers where leg_id = $1::bigint and status = 'open'`, [x.leg]);
        if (!o) return null;
        if (o.phase === 'tres') return (await suelta(`select count(*)::int as n from delivery_offer_targets where offer_id = $1::bigint`, [o.id])).rows[0].n;
        await atrasar(`update delivery_offers set expires_at = now() - interval '1 second' where id = $1::bigint`, [o.id]);
        await D.barrerDespacho();
      }
      return null;
    };
    await config(suelta, 'despacho_ronda_n', 2);
    const r2 = await hastaTres(await mandao());
    await config(suelta, 'despacho_ronda_n', 3);
    const r3 = await hastaTres(await mandao());
    ok(r2 === 2 && r3 === 3, `despacho_ronda_n: con 2 la ronda a varios sale a ${r2}; con 3, a ${r3}`);
    // despacho_vencidas_desconectan: lo prueba pruebas/alreves/alrevesDespacho.cjs (A7: con la llave en 2, la segunda vencida seguida desconecta y rechazar corta la racha).
    const cfgV = (await v1(`select cfg_int('despacho_vencidas_desconectan') as n`)).n;
    ok(cfgV >= 2 && cfgV <= 10, `despacho_vencidas_desconectan: la llave existe con su rango y su efecto lo prueba alrevesDespacho (hoy ${cfgV})`);

    console.log('\n8. El interruptor por ciudad reparto.independientes');
    const mi = await mandao();
    await abrirConDinero(mi);
    const permitido = async () => (await v1(`select despacho_indep_permitido($1::bigint) as x`, [mi.leg])).x;
    await suelta(`update feature_flags set enabled = true, scope = 'city', cities = array['alw'] where key = 'reparto.independientes'`);
    const soloOtra = await permitido();
    await suelta(`update feature_flags set enabled = true, scope = 'city', cities = array['hzl'] where key = 'reparto.independientes'`);
    const soloHzl = await permitido();
    await suelta(`update feature_flags set enabled = false where key = 'reparto.independientes'`);
    const apagado = await permitido();
    ok(soloOtra === false && soloHzl === true && apagado === false, `reparto.independientes: prendido solo en Allentown no deja ofrecer en Hazleton (${soloOtra}); solo en Hazleton, sí (${soloHzl}); apagado, no (${apagado})`);
    const sin = await falla(`insert into driver_documents (user_id, city_id, kind, object_key, content_type, bytes, expires_on, status) values ($1, 'hzl', 'license', $2, 'image/jpeg', 10, current_date + 100, 'pending')`, [uIndep, `privado/docs/${require('crypto').randomUUID()}.jpg`]);
    ok(/reparto\.independientes/.test(sin ?? ''), 'con el interruptor apagado en la ciudad, la base no deja subir documentos de independiente');
  } finally { await X.cerrar(); }
}

// La pantalla servida: lo que ve de verdad el equipo en el teléfono y en la computadora, con datos guardados de verdad (prepararGuardado: lo confirmado se deshace al
// final y la base queda como estaba). Capturas en $ADM9W9B_CAPTURAS (por defecto, la carpeta de salida de las pruebas).
async function parteC() {
  console.log('\nC. Las pantallas servidas (1440 y 390, a doble resolución)');
  const { chromium } = require('playwright');
  const { execSync } = require('child_process');
  const OUT = process.env.ADM9W9B_CAPTURAS ? `${process.env.ADM9W9B_CAPTURAS.replace(/\/$/, '')}/` : ENT.OUT;
  require('fs').mkdirSync(OUT, { recursive: true });
  if (!process.env.AUTH_SECRET || process.env.AUTH_SECRET.length < 32) process.env.AUTH_SECRET = `prueba-9w9b-${require('crypto').randomBytes(24).toString('hex')}`;
  const X = await ENV.prepararGuardado();
  let br = null;
  try {
    const { B: DB, suelta, v1, atrasar, E, D, nuevo, tramos, abrir, asignar, recorrer, pide, indep, uIndep, otroRep, uOtroRep, admin, P, lugar, usuario, conPapeles, punto } = X;
    await X.suelta(`update feature_flags set enabled = true, scope = 'all' where key = 'reparto.llamada_oculta'`);
    const { L } = LLX.montarLlamada(X);
    const M = RDM.montar(DB);
    await RDM.encender(v1);
    const mandaoCon = async (rep) => {
      const x = await nuevo({ userId: pide }, { ciudad: 'hzl', tipo: 'fetch', miLugar: lugar(P.sur, '300 S Church St') });
      if (!x.ok) throw new Error(`mandao: ${x.msg.es}`);
      const [l] = await tramos(x.id);
      const c = await abrir(x.id, l.id); if (!c.ok) throw new Error(`abrir: ${c.msg.es}`);
      const a = await asignar(l.id, rep); if (!a.ok) throw new Error(`asignar: ${a.msg.es}`);
      return { op: x.id, numero: x.numero, leg: l.id };
    };
    // Un viaje aceptado por Inés, con su llamada; otro que Omar soltó antes de recoger; uno entregado y cobrado, con una devolución parcial.
    const a1 = await mandaoCon(indep);
    await L.pedirLlamada({ userId: uIndep }, a1.leg, 'requester');
    const a2 = await mandaoCon(otroRep);
    await D.soltarTramo(uOtroRep, a2.leg, 'Se me ponchó la goma');
    const tomas = await usuario('Tomás');
    await suelta(`insert into driver_profiles (user_id, city_id, display_name, vehicle_make, vehicle_model, vehicle_color, online, last_geom)
      values ($1, 'hzl', 'Tomás Prueba', 'Toyota', 'Corolla', 'Gris', true, st_setsrid(st_makepoint($2, $3), 4326)::geography)`, [tomas, P.centro.lng, P.centro.lat]);
    const dT = (await v1(`insert into delivery_drivers (kind, user_id, display_name, status) values ('independent', $1, 'Tomás Prueba', 'active') returning id::text`, [tomas])).id;
    await conPapeles(tomas); await punto(tomas, P.centro);
    const a3x = await nuevo({ userId: pide }, { ciudad: 'hzl', tipo: 'fetch', miLugar: lugar(P.sur, '300 S Church St') });
    const [l3] = await tramos(a3x.id);
    await E.cotizarTramos(a3x.id);
    const ret = await M.RD.retenerTramo({ tramo: l3.id, clase: 'leg', quien: pide, pm: RDM.PM, llave: `adm9bc-${l3.id}`, cotizacion: (await tramos(a3x.id))[0].q });
    await abrir(a3x.id, l3.id);
    await recorrer(l3.id, dT, tomas);
    await M.RD.cobrarTramo(ret.cobro, tomas);
    await M.RD.devolverTramo({ id: admin, puede: () => true, cities: [] }, ret.cobro, 150, 'Prueba: el cliente reclamó la tardanza', 'sembrado-1');
    // Un pago que el banco devolvió y otro en camino.
    const suf = Date.now();
    await atrasar(`insert into driver_payouts (user_id, city_id, kind, week, amount_cents, stripe_account_id, transfer_id, payout_id, status, idempotency_key, simulated, transferred_at, failed_at, failure_code)
      values ($1, 'hzl', 'weekly', '2099-W01', 4250, $2, $3, $4, 'failed', $5, true, now(), now(), 'account_closed')`, [uIndep, `acct_sim_9bc-${suf}`, `tr_sim_9bc-${suf}`, `po_sim_9bc-${suf}`, `weekly:${uIndep}:2099-W01`]);
    // Una persona nueva con dos papeles por revisar y una verificación «consider» por decidir.
    const rita = await usuario('Rita');
    await suelta(`insert into driver_profiles (user_id, city_id, display_name) values ($1, 'hzl', 'Rita Prueba')`, [rita]);
    for (const k of ['license', 'insurance']) await atrasar(`insert into driver_documents (user_id, city_id, kind, object_key, content_type, bytes, expires_on, status) values ($1, 'hzl', $2, $3, 'image/jpeg', 2048, current_date + 200, 'pending')`, [rita, k, `privado/docs/${require('crypto').randomUUID()}.jpg`]);
    const cons = (await atrasar(`insert into driver_background_consents (user_id, city_id, disclosure_version) select $1, 'hzl', version from driver_background_disclosures order by created_at desc limit 1 returning id::text`, [rita])).rows[0];
    await atrasar(`insert into driver_background_checks (user_id, city_id, consent_id, provider, package, status, result, completed_at, report_ref) values ($1, 'hzl', $2::bigint, 'simulador', 'basico', 'consider', 'consider', now(), 'rep_sim_${require('crypto').randomUUID().replace(/-/g, '')}')`, [rita, cons.id]);
    await X.publicar();

    const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -At -v ON_ERROR_STOP=1`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
    const api = (pg, u, b) => pg.evaluate(async ([u, b]) => { const r = await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b ?? {}) }); return { st: r.status, ...(await r.json().catch(() => ({}))) }; }, [u, b]);
    const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
    const espera = async (f, ms = 20000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await f().catch(() => false)) return true; await dormir(250); } return false; };
    br = await chromium.launch();
    for (const [nom, corto, o] of [['teléfono', 'tel', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'es-US' }], ['computadora', 'esc', { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, locale: 'es-US' }]]) {
      console.log(`\n  ${nom}`);
      const ctx = await br.newContext(o), pg = await ctx.newPage();
      sql(`delete from otp_codes`);
      await pg.goto(ENT.B + '/entrar');
      const ac = await api(pg, '/api/cuenta/codigo', { telefono: '5705550199' });
      await api(pg, '/api/cuenta/verificar', { telefono: '5705550199', codigo: ac.codigoPrueba });
      const txt = async () => (await pg.locator('body').innerText()).replace(/\s+/g, ' ');
      const ver = async (ruta, cond, nombre) => { await pg.goto(ENT.B + ruta); const r = await espera(async () => cond(await txt())); await pg.screenshot({ path: `${OUT}${nombre}-${corto}.png`, fullPage: true }); return r; };
      const sinTelefonos = async () => !/\+1\s?\d{3}|\b570555\d{4}\b|\(\d{3}\)\s?\d{3}-\d{4}/.test(await txt());
      const sinScroll = async () => pg.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);

      ok(await ver('/admin/transacciones/envios', (x) => x.includes(a1.numero.replace(/^#/, '')) || x.includes('Envíos y Mandao'), 'envios-lista'), 'la lista de Envíos y Mandao carga');
      ok((await txt()).includes('Mandao') && await sinScroll(), 'la lista trae los Mandao de la ciudad y cabe en la pantalla');
      ok(await ver(`/admin/transacciones/envio/${a1.numero.replace(/^#/, '')}`, (x) => /LA BÚSQUEDA/.test(x) && /LLAMADAS/.test(x), 'envio-aceptado'), 'el detalle del envío aceptado: tramo, búsqueda, llamadas');
      const t1 = await txt();
      ok(/Inés/.test(t1) && /Repartidor a quien pidió|Repartidor a /i.test(t1) && /Quitar y reasignar/.test(t1), 'dice quién lo lleva, la llamada por papeles y ofrece «Quitar y reasignar»');
      ok(await sinTelefonos() && await sinScroll(), 'ningún teléfono en la pantalla y sin scroll horizontal');
      ok(await ver(`/admin/transacciones/envio/${a2.numero.replace(/^#/, '')}`, (x) => /SOLTÓ ANTES DE RECOGER/.test(x), 'envio-solto'), 'el que soltó Omar: la línea «Soltó antes de recoger»');
      const t2 = await txt();
      ok(/Se me ponchó la goma/.test(t2) && /no es una sanción/.test(t2) && !/sancionad|penaliz|castig/i.test(t2), 'con su motivo y dicho que no es una sanción');
      ok(await ver(`/admin/transacciones/envio/${a3x.numero.replace(/^#/, '')}`, (x) => /COBROS/.test(x) && /Devolver al cliente/.test(x), 'envio-cobrado'), 'el entregado y cobrado: el cobro con lo devuelto y «Devolver al cliente»');
      ok(/devuelto \$1\.50/.test(await txt()), 'muestra lo ya devuelto ($1.50)');
      ok(await ver('/admin/colas/repartidores', (x) => /Licencia|License/i.test(x) && /Rita/.test(x), 'colas-repartidores'), 'Colas › Repartidores: los papeles por revisar');
      ok(await sinTelefonos() && await sinScroll() && !/privado\//.test(await txt()), 'sin teléfonos, sin llaves de archivo y sin scroll horizontal');
      ok(!/· hzl\b|\bhzl ·|\d{4}-\d\d-\d\d/.test(await txt()), 'la ciudad por su nombre y la fecha de vencimiento en palabras (no «hzl» ni «2027-06-22»)');
      ok(await ver('/admin/confianza/antecedentes', (x) => /Rita/.test(x) && /Aprobar|Approve/.test(x), 'confianza-antecedentes'), 'Confianza › Antecedentes: la verificación por decidir');
      ok(await ver('/admin/repartidores/pagos', (x) => /Pagos y costos/.test(x) && /COSTOS DEL MES/.test(x), 'pagos-costos'), 'Repartidores › Pagos y costos: costos del mes y pagos fallidos');
      // 5 dic (revisión 9w-9b) · Nada crudo: el código del banco en palabras, la ciudad por su nombre, «1 cuenta» y el costo fijo del número dicho.
      const tp = await txt();
      ok(/Inés/.test(tp) && /la cuenta del banco está cerrada/.test(tp) && !/account.closed/i.test(tp) && await sinScroll(), 'el pago que el banco devolvió, con su motivo en palabras (no «account closed»)');
      ok(!/\b1 (cuentas|pagos|llamadas)\b/.test(tp) && /incluye el número, \$\d+(\.\d\d)? al mes/.test(tp) && !/· hzl\b|\bhzl ·/.test(tp) && /Hazleton/.test(tp), 'los costos con su singular, el número de To’Latino dicho en la tarjeta de llamadas y la ciudad por su nombre');
      ok(await ver(`/admin/repartidores/${uIndep}`, (x) => /Ajuste|Adjustment/.test(x) && /ANTECEDENTES|Antecedentes/.test(x), 'repartidor-360'), 'el 360° del repartidor: Ajuste, Reclamo y el bloque de antecedentes');
      // Configuración es una página larga: la captura es la de la pantalla en las llaves del despacho (no la página entera de 90 000 px).
      await pg.goto(ENT.B + '/admin/sistema/configuracion');
      const llave = pg.getByText('Independiente · cuánto vale su último punto', { exact: false }).first();
      ok(await espera(async () => (await llave.count()) > 0), 'Configuración carga con las llaves del despacho');
      await llave.scrollIntoViewIfNeeded().catch(() => undefined);
      await pg.evaluate(() => window.scrollBy(0, -120));
      await pg.screenshot({ path: `${OUT}configuracion-${corto}.png` });
      if (corto === 'esc') {
        // Los dos caminos de la acción: sin motivo no se hace; con motivo, queda hecho y auditado.
        await pg.goto(`${ENT.B}/admin/transacciones/envio/${a3x.numero.replace(/^#/, '')}`);
        ok(await espera(async () => /Devolver al cliente/.test(await txt())), 'esperaba ver «Devolver al cliente»');
        await pg.getByRole('button', { name: /Devolver al cliente/ }).first().click();
        ok(await espera(async () => /MONTO EN DÓLARES/i.test(await txt())), 'esperaba ver «MONTO EN DÓLARES»');
        const cta = pg.getByRole('button', { name: /^Devolver$/ }).last();
        ok(await espera(async () => await cta.isDisabled()), 'devolver: sin motivo, el botón está apagado');
        await pg.screenshot({ path: `${OUT}devolver-motivo-${corto}.png`, fullPage: true });
        await pg.getByRole('button', { name: 'Cobro duplicado' }).click();
        const antes = Number(sql(`select refunded_cents from leg_charges where id = ${ret.cobro}`));
        await cta.click();
        ok(await espera(async () => Number(sql(`select refunded_cents from leg_charges where id = ${ret.cobro}`)) > antes, 25000), 'devolver con motivo: sale por la pasarela y queda en el cobro');
        ok(sql(`select count(*) from audit_entries where action = 'repartidor.devolver_tramo' and target_id = '${ret.cobro}' and reason = 'Cobro duplicado'`) === '1', 'y en la auditoría, con su motivo');
        await pg.goto(`${ENT.B}/admin/transacciones/envio/${a1.numero.replace(/^#/, '')}`);
        ok(await espera(async () => /Quitar y reasignar/.test(await txt())), 'esperaba ver «Quitar y reasignar»');
        await pg.getByRole('button', { name: /Quitar y reasignar/ }).first().click();
        ok(await espera(async () => /Quitar y buscar otro/.test(await txt())), 'esperaba ver «Quitar y buscar otro»');
        await pg.screenshot({ path: `${OUT}quitar-motivo-${corto}.png`, fullPage: true });
        const q = pg.getByRole('button', { name: /^Quitar y buscar otro$/ }).last();
        ok(await q.isDisabled(), 'quitar: sin motivo, el botón está apagado');
        await pg.getByRole('button', { name: 'El repartidor pidió que lo cambiemos' }).click();
        await q.click();
        ok(await espera(async () => ['searching', 'offered'].includes(sql(`select status from delivery_legs where id = ${a1.leg}`)), 25000), 'quitar con motivo: el tramo vuelve a buscar');
        ok(sql(`select count(*) from audit_entries where action = 'reparto.reasignar' and target_id = '${a1.leg}' and reason = 'El repartidor pidió que lo cambiemos'`) === '1', 'y en la auditoría, con su motivo');
      }
      await ctx.close();
    }
  } finally { if (br) await br.close(); await X.cerrar(); }
}

(async () => {
  if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
  const t0 = Date.now();
  try { await parteA(); await parteB(); if (!process.env.ADM9W9B_SIN_PANTALLAS) await parteC(); }
  catch (e) { fallas++; console.log(`  ✗ la prueba se cayó: ${e?.stack ?? e}`); }
  console.log(`\n${checks - fallas}/${checks} comprobaciones · ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  process.exit(fallas ? 1 : 0);
})();
