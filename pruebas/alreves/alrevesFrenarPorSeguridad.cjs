// Prueba al revés de frenarPorSeguridad (S-46, 23 dic). Se mete cada defecto y el guardián debe fallar. Después se restaura
// y todo queda limpio. Lo que hace la base se prueba en pruebas/e2e/s46-evento.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { spawnSync } = require('child_process');
const R = ENT.RAIZ, G = 'frenarPorSeguridad';
const ER = 'apps/web/lib/evt-revision.ts', CX = 'apps/web/lib/evt-cambios.ts', FR = 'apps/web/lib/frenar.ts', LQ = 'apps/web/lib/evt-liquidacion.ts', AC = 'apps/web/app/admin/acciones-eventos.ts';
const IN = 'apps/web/lib/inscripciones.ts';
const PZ = 'apps/web/lib/pausas.ts', FN = 'apps/web/lib/frenar-negocio.ts', AN = 'apps/web/app/admin/acciones-negocios.ts', CO = 'apps/web/app/admin/acciones-colas.ts', PL = 'apps/web/lib/planes.ts', MN = 'packages/db/migrations/0998_negocio_frenado_por_seguridad.sql';
const RV = 'apps/web/lib/pago-en-revision.ts', MR = 'packages/db/migrations/1002_pagos_en_revision.sql';
const MG = 'packages/db/migrations/0994_evento_frenado_por_seguridad.sql';
const casos = [
  [ER, 'const seguridad = ocultar && causa === "seguridad";', 'const seguridad = ocultar;', '«otra cosa» también cancela'],
  [ER, 'congelarPagosEvt(c, {', 'congelarPagosEvt(db(), {', 'se congela fuera de la transacción que oculta'],
  [ER, 'if (x.err) throw new NoSePuede();', '', 'se cancela aunque no se pudo ocultar'],
  [ER, '      }, true);', '      });', 'se cancela también lo que ya empezó'],
  [CX, '(not $2::boolean or starts_at > now())', '(true or $2::boolean)', 'por seguridad se cancela una fecha empezada'],
  [FR, "and x.status in ('needs_response', 'under_review', 'lost', 'accepted')", "and x.status in ('lost')", 'lo que está en disputa se cuenta como devolución'],
  [FR, "values ('evtpago', 'business', $1, $1, $2, 'alta')", "values ('evtcx', 'business', $1, $1, $2, 'alta')", 'el caso no llega a su cola'],
  [FR, 'action: "evento.pagos.soltar"', 'action: "evento.x"', 'soltar no queda en la auditoría'],
  [AC, 'const s = await requerir("tx", "aprobar");\n  const F = await import("@/lib/frenar");', 'const s = await requerir("evt", "editar");\n  const F = await import("@/lib/frenar");', 'suelta quien no es del equipo de dinero'],
  [MG, 'if f is not null then', 'if false then', 'la base deja pagar congelado'],
  [MG, 'where o.business_id = new.business_id for share;', 'where o.business_id = new.business_id;', 'la carrera con quien congela'],
  [LQ, '(not x.seg and not x.nuevo', '(not x.nuevo', 'el barrido paga a un congelado'],
  [LQ, 'if (x.hk === "seguridad") return `congelados:${x.biz}`;', '', 'se suelta una sola liquidación congelada'],
  [LQ, 'const m = await tx(async (c) => (await sigueCongelado(c, id)) ? undefined :', 'const m = await tx(async (c) => false ? undefined :', 'transfiere una congelada en ese segundo'],
  [LQ, 'if (!(await sigueCongelado(c, id))) return false;', 'if (true) return false;', 'una en camino nunca mandada no vuelve a retenida'],
  [FR, "await c.query(`select pg_advisory_xact_lock(hashtext('evt-liq:' || $1))`, [x.negocio]);", '', 'congelar no espera al pago que está saliendo'],
  [IN, "::date + 1 and not ${EN_REVISION} and not exists", '::date + 1 and not exists', 'con la iglesia en revisión sale «Es mañana»'],
  [IN, ' + (await terminarInscSeguridad().catch(falloSeg))', '', 'el barrido no termina lo cancelado'],
  [IN, 'if (d.e === "cobrada") throw', 'if (d.e === "nunca") throw', 'una cobrada a la vez se da por terminada'],
  [IN, "+ 1) <= (now() at time zone c.timezone)::date and not ${EN_REVISION} and not ${EN_ESPERA}", '+ 1) <= (now() at time zone c.timezone)::date', 'lo que está en espera termina solo'],
  ['apps/web/lib/ayuda-estafa.ts', 'cortarInscSeguridad(c, h.business_id, staffId)', 'personasInscSeguridad(c, h.business_id)', 'sancionar no cancela lo pendiente'],
  ['apps/web/lib/evt-avisos.ts', "and e.hidden_cause is distinct from 'seguridad'`", '`', 'siguen los recordatorios de un evento oculto por seguridad'],
  [AN, 'if (!k) return no(FALTA_CAUSA(E2));\n  let nombre', 'let nombre', 'suspender sin decir por qué'],
  [AN, 'frenarNegocio(c, { negocio: b.id', 'frenarNegocio(db(), { negocio: b.id', 'el negocio se congela fuera de la transacción'],
  [AN, 'if (r.ok && seguridad) await', 'if (r.ok && false) await', 'por seguridad no se cancela nada'],
  [AN, '.frenarPersona(c, ', '.frenarPersona(db(), ', 'la persona se congela fuera de la transacción'],
  [CO, 'if (k === "seguridad" && !s.puede("neg", "retirar")) return', 'if (false) return', 'desde Colas frena quien solo revisa'],
  [FR, 'if (faltan) return { err: E2(`Todavía', 'if (false) return', 'se suelta con devoluciones por salir'],
  [FR, "const faltan = await FN.sinTerminar(c, negocio);", "const faltan = await FN.sinTerminar(db(), negocio);", 'lo que falta se cuenta fuera de la transacción que suelta'],
  [FN, "and ${SIN_RECIBIR} and ${FRENADO})\n", "and false)\n", 'se suelta antes de cancelar lo pendiente'],
  [PL, 'cerrado = true;', '', 'el plan de una visita ya devuelta a mano no termina nunca'],
  ['apps/web/lib/ayuda-estafa.ts', 'if (h.kind === "item") await (await import("./visitas-inm")).cerrarAnuncio(c, h.business_id, h.ref);', '', 'reanudar toma el anuncio antes que el negocio'],
  ['apps/web/lib/ayuda-estafa.ts', '  const queda = await quitarRevision(c, helpId, { ...h, kind: h.kind, ref: h.ref });', '  const queda = await quitarRevision(c, helpId, { ...h, kind: h.kind, ref: h.ref }); if (queda) return null;', 'levantar una revisión sin rastro'],
  [CO, 'if (frenado) await', 'if (false) await', 'desde Colas no se cancela'],
  [FN, 'select ${SIN_RECIBIR} and ${FRENADO} as ok', 'select ${SIN_RECIBIR} as ok', 'no se vuelve a mirar si el negocio sigue frenado'],
  [FN, 'p.disputa || p.duda || p.falta <= 0 ||', 'p.falta <= 0 ||', 'se devuelve lo que está en disputa'],
  [FN, 'idem: k(p.id)', 'idem: `${Date.now()}`', 'una devolución repetida con otra llave'],
  [FN, ' || (await pasoDevolucion(p.id, k(p.id))) !== "repite") continue;', ') continue;', 'una que falla se pide cada minuto'],
  [FN, ' rows between unbounded preceding and 1 preceding), 0)))', '), 0)))', 'lo que se queda el negocio se resta mal'],
  [FN, "(f.manual_at is not null or f.outside_at is not null)), 0))::int as falta /*", "false), 0))::int as falta /*", 'lo resuelto por fuera se vuelve a pedir'],
  [FN, 'n: r.n + d.n,', 'n: r.n,', 'se reanuda sin contar lo que se debe y no se ha pedido'],
  [FN, '    await seDebe(c, deudaDe(id)); // todo', '    // todo', 'cancela sin escribir lo que se debe'],
  [FN, 'const q = await quedaDe(c, p.id);', 'const q = { duda: null, queda: p.falta };', 'el importe se mira sin el cobro tomado'],
  [FN, 'if (q === false && x.vueltas < VUELTAS_AVISO) throw new Error("el aviso no quedó");', '', 'se da por terminada sin avisar'],
  [FN, '[x.negocio, MOTIVO_NEUTRO, x.staff]', '[x.negocio, x.motivo, x.staff]', 'el motivo del equipo sale en Cobros'],
  ['apps/web/lib/barrido.ts', '.barrerFrenados()', '.barrerNada()', 'el barrido no sigue lo que falta'],
  [PL, "and b.hidden_cause = 'seguridad' for update of s", 'for update of s', 'se cancela el plan de un negocio oculto por otra cosa'],
  [require('../lib/ultima-fn.cjs').archivoUltimaFn('payout_holds_aplicar'), 'silla or silla_congelada(m.id) as p', 'silla as p', 'restaurar el negocio suelta la cuenta de la persona'],
  [MN, " or (b.status = 'hidden' and b.hidden_cause = 'seguridad')", '', 'oculto por seguridad sigue cobrando cuotas'],
  [PZ, "'by', 'ayuda', 'antes', modules_off->$2::text", "'by', 'ayuda'", 'la revisión borra la pausa que había'],
  [PZ, 'if (!q && x.ciudad) q = {', 'if (false) q = {', 'la ciudad apagada durante la revisión se pierde'],
  [PZ, "when status = 'hidden' then jsonb_strip_nulls(", "when false then jsonb_strip_nulls(", 'la revisión borra por qué estaba oculto'],
  [PZ, "case when hidden_prev is null then 'live' else 'hidden' end,", "'live',", 'al levantar la revisión se ve lo que otro ocultó'],
  [PZ, "unpaused_at is null and status <> 'resolved'", 'unpaused_at is null', 'una sanción vieja sostiene la revisión nueva'],
  ['apps/web/lib/ayuda-estafa.ts', 'kind = "svc"; ref = h.business_id;', 'if (false) { kind = "svc"; ref = h.business_id; }', 'la denuncia no se anota'],
  [AN, 'if (rev && !ocultar) return { err:', 'if (false) return { err:', '360° muestra lo que está en revisión'],
  [AN, '&& await P.enRevision(c, "svc", b.id))', '&& false)', '360° levanta la revisión'],
  [AN, 'if (k === "seguridad") cortadas = await', 'if (false) cortadas = await', 'la vacante por seguridad deja vivas sus solicitudes'],
  [RV, 'PLAZO_H = 24', 'PLAZO_H = 240', 'el plazo crece'],
  [FN, 'await B.uno(`pagos en revisión ${negocio}`, async () => (await import("./pago-en-revision")).abrirRevisiones(negocio));', '', 'lo que iba en camino no queda en revisión'],
  [FN, '.abrirRevisiones(m.biz, miembro)', '.nada(m.biz, miembro)', 'ni lo de una persona del equipo'],
  [FN, '(await import("./pago-en-revision")).seguirRevisiones()', 'undefined', 'nadie mira el plazo'],
  [FN, '(x) => terminarFrenoAnuncio(x.id)', '() => undefined', 'el anuncio suelto no avisa ni devuelve'],
  [RV, 'and ${RESTO} > 0 and not ${EN_BANCO}', 'and ${RESTO} > 0', 'entra lo que está en disputa'],
  [RV, 'alertar("refund_stuck", `seg-plazo:', 'nada("refund_stuck", `seg-plazo:', 'vence sin alerta'],
  [RV, 'if (await esSuNegocio(c, s.id, negocio)) return err(', 'if (false) return err(', 'lo decide quien es del negocio'],
  [RV, ' and not ${EN_CAMINO}', '', 'una devolución en camino cierra la revisión'],
  [FN, 'A.alertar("refund_stuck", `seg-anuncio-op:', 'A.nada("refund_stuck", `seg-anuncio-op:', 'lo del anuncio que ya iba en camino no lo mira nadie'],
  [RV, 'if (r.x) await avisarIgual([r.x]);', '', 'la persona no recibe la respuesta'],
  [AC, 'const s = await requerir("tx", "aprobar");\n  const r = await (await import("@/lib/pago-en-revision"))', 'const s = await requerir("evt", "editar");\n  const r = await (await import("@/lib/pago-en-revision"))', 'lo decide quien no es del equipo de dinero'],
  [FR, 'from payment_reviews where business_id = $1 and decided_at is null', 'from payment_reviews where false', 'el caso se cierra con pagos por decidir'],
  [FR, '.cerrarAlSoltar(c, negocio, s.id, m)', '.nada(c, negocio, s.id, m)', 'soltar no contesta a nadie'],
  [FN, "and (${POR_SEG}) is not true", 'and false', 'un pedido con otro artículo también se cancela'],
  [FN, 'unaVez: `seg-anuncio:${item}`', 'sinSms: true', 'el aviso del anuncio se repite'],
  ['apps/web/app/(app)/FranjaSeFue.tsx', 'revisionDeSuPago(persona, numero)', 'Promise.resolve(null)', 'su página no lo dice'],
  [MR, "if coalesce(acceso_es_dueno() or acceso_ve_todo(), false) then return new; end if;\n  if tg_op = 'INSERT'", "return new;\n  if tg_op = 'INSERT'", 'cualquiera congela o suelta'],
  [MR, "case when new.hidden_cause = 'seguridad' then neutro else left(new.status_reason, 500) end", 'left(new.status_reason, 500)', 'el dueño lee el motivo del equipo'],
  [CO, 'frenaElCambio(c, [sc.target_id, p.dup])', 'nada(c, [sc.target_id, p.dup])', 'se fusiona con los pagos congelados'],
  [FR, 'if (debe.n && !(s.role === "admin" && igual === debe.clave)) {', 'if (debe.n && s.role !== "admin") {', 'sin la segunda confirmación'],
  [FR, 'if (debe.n && !(s.role === "admin" && igual === debe.clave)) {', 'if (debe.n && igual !== debe.clave) {', 'lo confirma quien no es Admin'],
  [FR, 'MOTIVO_IGUAL = 10', 'MOTIVO_IGUAL = 0', 'sin motivo escrito'],
  [FR, 'con_devoluciones_sin_terminar: d.n, ', '', 'no queda en el registro'],
  [FN, "(r.status = 'pending' or (r.status = 'failed'", "(false or (r.status = 'failed'", 'una en camino no cuenta'],
  [FN, "where (p.business_id = $1 or exists", "where false and (p.business_id = $1 or exists", 'no cuenta ninguna'],
  [FN, 'and p.amount_cents > coalesce((select sum(r.amount_cents) from refunds r where r.payment_id = p.id and (r.status in', 'and 0 > coalesce((select sum(r.amount_cents) from refunds r where r.payment_id = p.id and (r.status in', 'lo que falta por anotar no cuenta'],
  ['apps/web/lib/evt-liquidacion.ts', '.soltarPagosEvt(s, r.slice(11), m)', '.soltarPagosEvt(s, r.slice(11), m, "negocio", "x")', 'Liquidaciones confirma por su cuenta'],
  ['apps/web/app/admin/previo-negocio.ts', 'hacer: (m2) => paso(m2, d.clave)', 'plantillas: p2, hacer: (m2) => paso(m2, d.clave)', 'el motivo viene puesto'],
  ['apps/web/lib/motivo-seguridad.ts', 'causa === "seguridad" || deRevision(motivo) ? MOTIVO[q][lang] : motivo;', 'motivo;', 'el negocio lee el motivo del equipo'],
  ['apps/web/lib/motivo-seguridad.ts', 'EVENTO_ES = "Estamos revisando tu evento por seguridad"', 'EVENTO_ES = "Recibimos 3 reportes de tu evento"', 'dice cuántos reportes hay'],
  ['apps/web/lib/menu.ts', '${motivoNegocioSql("i.hidden_reason", "i.hidden_cause", lang === "en" ? ANUNCIO_EN : ANUNCIO_ES)} as "hiddenReason"', 'i.hidden_reason as "hiddenReason"', 'un plato enseña el motivo'],
  ['apps/web/lib/panel.ts', 'motivoParaNegocio("pagina", b.status_reason, b.causa, lang)', 'b.status_reason', 'la página enseña el motivo'],
  ['apps/web/lib/evt-revision.ts', 'motivo: MOTIVO.evento', 'motivo: evento', 'el aviso del evento deja la frase'],
  [FR, 'const p = await quitarPausa(c, s, negocio, N ? "seguridad" : null, m, igual, E2);', 'const p = { err: null, quitadas: 1, debe: { n: 0, centavos: 0, fallidas: 0, clave: "" } };', 'soltar lo congelado sin el control'],
  ['apps/web/app/admin/acciones-dinero.ts', 'const q = F ? await F.quitarPausa(c, s, id, "equipo", m, igualA, E2) : null;', "if (F) await c.query(`update payout_holds set released_at = now() where business_id = $1 and cause = 'equipo'`, [id]);\n      const q: any = null;", 'reanudar a mano por fuera de la función'],
  ['apps/web/app/admin/acciones-dinero.ts', '...(F && q ? F.loQueFaltaba(q.debe) : {})', '', 'reanudar no deja sus cifras'],
  ['apps/web/app/admin/acciones-negocios.ts', 'p96.x = await F.pausaAlRestaurar(c, s, b.id, E2);', '', 'restaurar no mira las devoluciones'],
  [FR, 'if (!faltan && !debe.n) return null;', 'if (!debe.n) return null;', 'restaurar olvida lo que falta por cancelar'],
  ['apps/web/app/admin/N360Dinero.tsx', 'hacer: reanudarPagos(E2, id, nombre, setConf)', 'hacer: (m) => pagosPausar(id, false, m)', 'la hoja de reanudar sin segundo paso'],
  ['apps/web/lib/ayuda-cita.ts', 'if (esReservada(r.reason, rub) || (r.antes && esReservada(r.antes.reason, rub))) return null;', '', 'el reporte llega al panel'],
  ['apps/web/lib/ayuda-cita.ts', 'rubro !== "evt" && !esReservada(reason, rubro)', 'rubro !== "evt"', 'el aviso dice quién lo hizo'],
  ['apps/web/app/api/ayuda/foto/[id]/route.ts', 'm.biz && !m.reservada', 'm.biz', 'la foto se abre por su dirección'],
  ['apps/web/lib/fotos-privadas.ts', "in ('ver', 'mudar', 'inseguro', 'cuidado')", "in ('ver', 'mudar')", 'las dos listas dejan de ser la misma'],
  ['apps/web/lib/ayuda-estafa.ts', "and x.details->>'item_id' = o.details->>'item_id'", 'and x.id = o.id', 'solo lo dice la visita de quien pidió ayuda'],
  ['apps/web/app/panel/Citas.tsx', 'To’Latino revisa esta visita. En la app', 'To’Latino revisa esta visita (posible estafa). En la app', 'la ficha dice el motivo'],
];
const guardian = () => { const r = spawnSync('node', ['guardianes/run.mjs', '--solo', G], { cwd: R, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }); return `${r.stdout || ''}${r.stderr || ''}`; };
let bien = 0;
for (const [f, a, b, que] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8');
  if (orig.split(a).length !== 2) { console.log(`  ✗ el texto a cambiar no está una sola vez en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let g; try { g = guardian(); } finally { fs.writeFileSync(ruta, orig); }
  const v = g.includes(`[${G}]`); if (v) bien++;
  console.log(`  ${v ? '✓' : '✗'} al revés (${que}): guardián ${v ? 'falla' : 'NO falló'}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${casos.length} defectos cazados · con el código restaurado: guardián ${limpio ? 'limpio' : 'ROJO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
