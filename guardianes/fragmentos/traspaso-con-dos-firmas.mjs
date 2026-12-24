// 23 dic 2026 (decisión DE, plan cta2 parte B) · Guardián traspasoConDosFirmas: un negocio cambia de dueño con la confirmación de quien lo da, la de quien lo recibe y la
// aprobación de un Admin (dinero, permisos y datos personales: CE, nace con su «al revés»). Las reglas llevan el número del plan:
//   - T4: el código por SMS es de su propio propósito y se gasta en la transacción del pedido.
//   - T5: pedir contesta lo mismo tenga o no cuenta el teléfono, y también si el SMS no sale: ningún camino de lib/traspaso.ts mira si existe la cuenta.
//   - T8: en la base solo está la huella del código; el enlace exige el teléfono verificado de la cuenta y con otra contesta sin nombrar el negocio.
//   - T9: quien recibe está activo, verificado y sin borrado pedido, al aceptar y al aplicar.
//   - T11: aceptar no cambia el dueño; lo aplica un Admin que no es ninguna de las dos personas (payload.de, en decidirCambio y en caso_partes).
//   - T12: al aplicar, bajo los candados, el traspaso sigue aceptado por esa persona y el dueño sigue siendo quien lo pidió.
//   - T14: un solo sitio escribe el dueño (ponerDueno); la tarjeta del anterior deja de pagar y quien cobra vuelve a mirar que quien paga es el dueño o tiene el permiso de cobros.
//   - T15b: un negocio que ya cobra por la app no cambia de dueño todavía, por ningún camino.
//   - T18: ni en los 7 días de un cambio de teléfono, ni antes de 72 h desde que consta el aviso al dueño.
//   - T19: rechazar y cambiar de dueño por otro camino cierran el traspaso, su cambio y su caso en la misma transacción.
// Lo carga cargarFragmentos (guardianes/run.mjs). Al revés: pruebas/alreves/alrevesTraspaso.cjs.
const G = "traspasoConDosFirmas";
export const NOMBRE = G;

export function traspasoConDosFirmas({ readFileSync, existsSync, falla, sinComent, ultimaFn, archivos }) {
  const TR = "apps/web/lib/traspaso.ts", NC = "apps/web/lib/negocio-cambios.ts", AC = "apps/web/app/admin/acciones-colas.ts", SU = "apps/web/lib/suscripcion.ts", PA = "apps/web/lib/patrocinio.ts", PE = "apps/web/lib/patrocinio-evento.ts", M = "packages/db/migrations/1124_traspaso_de_negocio.sql";
  for (const f of [TR, NC, AC, SU, PA, PE, M]) if (!existsSync(f)) return falla(G, f, 0, "falta un archivo del traspaso de un negocio");
  const no = (f, t) => falla(G, f, 0, t), sql = readFileSync(M, "utf8").replace(/^\s*--.*$/gm, "");
  const fn = (f, n) => { const t = sinComent(f), i = t.search(new RegExp(`(?:async )?function ${n}\\(`)); if (i < 0) { no(f, `${n}: esa función no existe (el guardián nombra la de verdad)`); return ""; } return t.slice(i, t.indexOf("\n}", i)); };
  const antes = (t, a, b) => t.includes(a) && t.includes(b) && t.indexOf(a) < t.indexOf(b);
  const ped = fn(TR, "pedirTraspaso"), fre = fn(TR, "freno"), enl = fn(TR, "delEnlace"), ace = fn(TR, "aceptarTraspaso"), apl = fn(NC, "aplicarTransferencia"), pon = fn(NC, "ponerDueno"), cer = fn(NC, "cerrarTraspaso"), dec = fn(AC, "decidirCambio"), rec = fn(AC, "decidirReclamo");

  // T4
  if (!/consumirCodigo\(c, b\.tel, "biz_transfer", /.test(ped) || !antes(ped, "consumirCodigo(c,", "insert into negocio_traspasos") || !/if \(v !== "ok"\) return/.test(ped)) no(TR, "T4 · el pedido gasta su propio código (biz_transfer) en su transacción, antes de anotarse");
  if (!/pedirCodigo\(r\.b\.tel, "biz_transfer", r\.b\.name\)/.test(fn(TR, "pedirCodigoTraspaso"))) no(TR, "T4 · el código se pide con su propósito y el nombre del negocio, al teléfono del dueño");
  // T5
  if (/from users where phone|u\.phone = \$|avisarTelefono/.test(sinComent(TR))) no(TR, "T5 · nada del traspaso busca una cuenta por el teléfono invitado: la respuesta y los pasos son los mismos");
  if (!/smsTraspaso\(r\.tel, `\/traspaso\/\$\{k\}`, lang\)\.catch\(/.test(ped)) no(TR, "T5 · si el SMS a quien recibe no sale, la respuesta no cambia");
  // T8
  if (!/huella\(k\)\]/.test(ped) || /cifrar\(k\)|JSON\.stringify\([^)]*\bk\b/.test(ped) || !/code_hash\s+text check \(code_hash ~/.test(sql) || /\bcode\s+text|invite_code/.test(sql.slice(0, sql.indexOf("create or replace function caso_partes")))) no(TR, "T8 · en la base solo está la huella del código del enlace");
  if (!/where code_hash = \$1 and to_phone_hash = \$2 and \(to_user is null or to_user = \$3::uuid\)/.test(enl) || !/phone_verified_at is not null/.test(enl) || !/if \(!m\) \{ await anotarMalo\(userId\); return NO_SIRVE\(\); \}/.test(enl) || !/>= TOPE_MALOS\) return MUCHOS\(\)/.test(enl)) no(TR, "T8 · el enlace exige el teléfono verificado de la cuenta; con otra suma un intento y contesta lo mismo que si no existe");
  for (const n of ["verTraspaso", "aceptarTraspaso", "rechazarTraspaso"]) if (!/= await delEnlace\(userId, code\);\s+if \(!\w\.ok\) return \w;/.test(fn(TR, n))) no(TR, `T8 · ${n} empieza por delEnlace`);
  if (!/huella\(u\.tel\) !== t\.tel\) return NO_SIRVE\(\)/.test(ace)) no(TR, "T8 · al aceptar, con la cuenta bloqueada, se vuelve a mirar el teléfono");
  // T9
  if (!/if \(u\.status !== "active" \|\| !u\.ok \|\| u\.borrandose\) return/.test(ace)) no(TR, "T9 · acepta solo una cuenta activa, verificada y sin borrado pedido");
  if (!/if \(!u \|\| u\.status !== "active" \|\| !u\.ok \|\| u\.borrandose\) return/.test(apl) || !/delete_at is not null as borrandose from users where id = \$1 for update/.test(apl)) no(NC, "T9 · al aplicar se vuelve a mirar la cuenta de quien recibe, bloqueada");
  // T11
  if (/ponerDueno|aplicarTransferencia|update businesses|update business_members/.test(sinComent(TR))) no(TR, "T11 · aceptar no cambia el dueño: solo encola el cambio");
  if (!/JSON\.stringify\(\{ to: userId, traspaso: e\.m\.id, de: t\.de \}\)/.test(ace)) no(TR, "T11 · el cambio lleva a las dos personas y su traspaso");
  if (!/\|\| array\[payload->>'de'\]/.test(dec) || !/uuid_o_nulo\(x\.payload->>'de'\)/.test(ultimaFn("caso_partes"))) no(AC, "T11 · quien lo pidió también es parte del caso: no lo decide");
  if (!antes(dec, 'if (sc.type === "transferOwner" && s.role !== "admin" && p.traspaso) return', "NC.aplicarTransferencia(")) no(AC, "T11 · un traspaso lo aplica solo un Admin");
  // T12
  if (!/aplicarTransferencia\(c, \{ id: sc\.target_id, a: p\.to, de: p\.de, traspaso: p\.traspaso, aprobo: s\.id \}\)/.test(dec)) no(AC, "T12 · aplicarTransferencia recibe quién lo pidió y su traspaso");
  if (!/if \(!t \|\| t\.st !== "accepted" \|\| t\.a !== x\.a\) return/.test(apl) || !/if \(b\.owner !== t\.de \|\| x\.de !== t\.de\) return/.test(apl) || !antes(apl, "from negocio_traspasos where id = $1::bigint and business_id = $2 for update", "await ponerDueno(")) no(NC, "T12 · al aplicar, el traspaso sigue aceptado por esa persona y el dueño sigue siendo quien lo pidió");
  // T14
  for (const f of archivos.filter((x) => /^apps\/web\/(lib|app)\/.+\.tsx?$/.test(x) && x !== NC)) if (/set owner_user_id = \$/.test(sinComent(f))) no(f, "T14 · un solo sitio cambia el dueño de un negocio: ponerDueno (lib/negocio-cambios.ts)");
  if (!/update subscriptions set card_pm = null, payer_user_id = null/.test(pon) || !/soltarTarjetaDelAnterior\(c, bid\)/.test(pon) || !/soltarTarjetaDelAnteriorEvento\(c, bid\)/.test(pon)
    || !/update sponsorships set auto_renew = false, card_pm = null/.test(fn(PA, "soltarTarjetaDelAnterior")) || !/update event_sponsorships set auto_renew = false, card_pm = null/.test(fn(PE, "soltarTarjetaDelAnteriorEvento"))) no(NC, "T14 · al cambiar el dueño, la tarjeta del anterior deja de pagar Pro y los patrocinios no se renuevan");
  if (!/insert into payout_holds [^`]*'traspaso'/.test(pon)) no(NC, "T15 · al cambiar el dueño, los envíos al banco esperan a que confirme la cuenta de cobro");
  if (!/NC\.ponerDueno\(c, q\.business_id!, cl\.user_id, "claim", s\.id\)/.test(rec)) no(AC, "T14 · un reclamo aprobado cambia el dueño por ponerDueno");
  const anota = fn(SU, "anotarCobro");
  if (!antes(anota, "'sub-cobro:'", "for share") || !antes(anota, "for share", "PAGA_HOY, [s.business_id, s.payer_user_id]") || !antes(anota, "PAGA_HOY, [s.business_id, s.payer_user_id]", "insert into subscription_charges")) no(SU, "T14 · un cobro nuevo de Pro mira, bajo su candado, que quien paga todavía puede pagar ese negocio");
  if (!antes(fn(SU, "terminarCobro"), "PAGA_HOY, [s.business_id, a.payer]", "pasarela.cobrarDirecto(") || !antes(fn(SU, "terminarCobro"), "return cerrarDelAnterior(s, a);", "if (a.vieja) return terminarViejo(s, a);")) no(SU, "T14 · un cobro de Pro que nunca salió no sale si quien paga ya no puede pagar ese negocio");
  // T18
  if (!/kind = 'phone' and at > now\(\) - make_interval\(days => \$2::int\)/.test(fre) || !/DIAS_TELEFONO = 7\b/.test(sinComent(TR)) || !/const f = await freno\(c, b, userId\);\s+if \(f\) return f;/.test(ped)) no(TR, "T18 · no se pide en los 7 días siguientes a cambiar el teléfono de la cuenta");
  if (!/export const HORAS_AVISO = 72;/.test(sinComent(NC)) || !/if \(t\.faltan === null\) return/.test(apl) || !/if \(t\.faltan > 0\) return/.test(apl) || !/if \(v === true\) await qAcceso\(SISTEMA, `update negocio_traspasos t set owner_notified_at = now\(\)[^`]*from notifications n [^`]*n\.sms_status in \('pruebas', 'pendiente', 'enviado', 'respaldo'\) or n\.push_status in \('pruebas', 'pendiente', 'enviado'\)/.test(fn(TR, "avisarAlDueno"))) no(NC, "T18 · no se aplica antes de 72 h desde que consta un aviso al dueño que salió por SMS o al teléfono");
  // T19
  if (!/update sensitive_changes set status = 'rejected'/.test(cer) || !/update queue_items set status = 'decided', decision = 'canceled'/.test(cer) || !/insert into audit_entries/.test(cer)) no(NC, "T19 · cerrar un traspaso cierra su cambio y su caso, con auditoría");
  if (!/await cerrarVivos\(c, bid, aprobo, avisos\);/.test(pon)) no(NC, "T19 · un cambio de dueño por otro camino cierra el traspaso vivo");
  if (!/set status = 'applied', ended_at = now\(\)/.test(apl) || !/estado: "rejected", actor: \{ kind: "staff", id: s\.id \}/.test(dec) || !/tpl: "traspaso_rechazado"/.test(dec)) no(AC, "T19 · aplicar o rechazar termina el traspaso en la misma transacción y lo saben las dos personas");
  // Uno vivo por negocio, solo avanza y su tabla es del sistema.
  if (!/create unique index if not exists negocio_traspasos_vivo_uq on negocio_traspasos \(business_id\) where status in \('offered', 'accepted'\)/.test(sql) || !/force row level security/.test(sql)) no(M, "un traspaso vivo por negocio, con RLS forzada");
  if (!/if new\.status not in \('offered', 'accepted'\) then new\.to_phone_enc := null; new\.to_phone_hash := null; new\.code_hash := null; end if;/.test(ultimaFn("negocio_traspasos_fija"))) no(M, "lo terminado suelta el teléfono completo y las huellas");

  // Lo que pidió la revisión del 23 dic (R1–R12): dinero, candados y avisos alrededor del cambio de dueño.
  const VE = "apps/web/lib/pagos/verificacion.ts", CF = "apps/web/lib/cobro-fuera.ts", AD = "apps/web/app/admin/acciones-dinero.ts", PB = "apps/web/lib/pagos-banco.ts", BA = "apps/web/lib/barrido.ts", CO = "apps/web/lib/sms/codigo.ts", PU = "apps/web/lib/datos/purgar.ts";
  for (const f of [VE, CF, AD, PB, BA, CO, PU]) if (!existsSync(f)) return no(f, "falta una pieza del cambio de dueño");
  // R1 · Lo que esperaba al banco del anterior se suelta; lo que Stripe ya cobró se devuelve, nunca se aplica.
  const des = fn(AC, "despuesDeCambiarDueno"), comp = fn(SU, "completarRenovacion"), dda = fn(SU, "devolverDelAnterior"), cob = fn(SU, "cobrarPeriodo");
  if (!/soltarVerificacionesDelAnterior\(negocio, dueno\)\.catch\(/.test(des) || !/if \(duenoCambiado\) await despuesDeCambiarDueno\(duenoCambiado, avisosNeg\)/.test(dec) || !/await despuesDeCambiarDueno\(/.test(rec)) no(AC, "R1 · después de cambiar el dueño (reclamo, traspaso o fusión) se suelta lo que esperaba al banco del anterior");
  if (!/soltarVerificaciones\(negocio, dueno\)/.test(fn(SU, "soltarVerificacionesDelAnterior")) || !/soltarRenovDelAnterior\(negocio\)/.test(fn(SU, "soltarVerificacionesDelAnterior")) || !/\["verificacionesDelAnterior", /.test(sinComent(BA))) no(SU, "R1 · se sueltan las de Pro y las de los patrocinios, y el barrido repite lo que falle");
  if (!antes(comp, "PAGA_HOY, [negocio, paga]", "insert into subscription_events") && !antes(comp, "PAGA_HOY, [negocio, paga]", "ev.rowCount")) no(SU, "R1 · un cobro confirmado por quien ya no puede pagar ese negocio no se aplica");
  if (!/if \(ajena\) await devolverDelAnterior\(negocio, pi\)/.test(comp) || !antes(dda, "for update", "anotarDevolucionSinAplicar(c,") || !antes(dda, "anotarDevolucionSinAplicar(c,", "ejecutarDevolucionSobra(") || !/await sinAplicar\(/.test(dda)) no(SU, "R1 · se devuelve una vez, anotado antes de la pasarela, y el equipo de dinero lo sabe (charge_unapplied)");
  if (!/if \(await aplicada\(x\.idem\)\) \{ cobrado = true; return; \}/.test(fn(SU, "soltarVerificaciones")) || (sinComent(SU).match(/\bcobrado = true/g) ?? []).length !== 1) no(SU, "R1 · cuenta como cobrado solo lo que quedó aplicado al plan");
  if (!antes(cob, "await soltarVerificaciones(s.business_id)", "!s.card_pm || !s.payer_user_id")) no(SU, "R1 · un plan sin tarjeta también mira lo que esperaba al banco");
  if (["verificacionDe", "confirmarVerificacion", "simularBanco"].some((n) => !/!\(await aunPuede\(a, userId\)\)/.test(fn(VE, n))) || !/a\.kind !== "renovacion" \|\| \([^;]*puedeConfirmarPro\(a\.business_id, userId\)/.test(sinComent(VE))) no(VE, "R1 · la verificación de una renovación de Pro es solo de quien todavía puede pagar ese negocio");
  if (!/if \(q\.e === "hecho" && sinDueno\) \{\s*await CF\.devolverSinAplicar\(a, q\.pi\);\s*return \{ ok: false/.test(sinComent(PA)) || !/const cobro: Cobro = \{ sinDueno: !s\.card_pm, /.test(fn(PA, "vencerUno")) || !/const cobro: Cobro = \{ sinDueno: !s\.card_pm, /.test(fn(PE, "vencerUnoEvt")) || !antes(fn(CF, "devolverSinAplicar"), "anotarDevolucionSinAplicar(c,", "ejecutarDevolucionSobra(")) no(PA, "R1 · la renovación de un patrocinio que confirmó el dueño anterior se devuelve, no se aplica");
  // R1b · Un cobro que ya salió y no contestó, de quien ya no puede pagar: se pregunta, nunca se vuelve a mandar ni se aplica.
  const CP = "apps/web/lib/consulta-pasarela.ts", pda = fn(CP, "preguntarDelAnterior"), rp = fn(SU, "registrarPeriodo"), cda = fn(SU, "cerrarDelAnterior"), cdf = fn(CF, "cerrarDelAnterior"), cobP = fn(PA, "cobrar"), sue = fn(PA, "terminarRenovacionSuelta");
  if (/cobrarDirecto|cobrarFuera/.test(pda + cda + cdf) || !/preguntarDelAnterior\("subscription_charges"/.test(cda) || !/preguntarDelAnterior\("offsession_charges"/.test(cdf) || !/if \(q\.e === "hecho"\) \{ await devolverSinAplicar\(a, q\.pi\)/.test(cdf)) no(CF, "R1b · lo que ya salió a nombre de quien ya no puede pagar se pregunta a Stripe; no se vuelve a mandar y lo cobrado se devuelve");
  if (!antes(rp, "for share", "PAGA_HOY, [s.business_id, a.payer]") || !antes(rp, "PAGA_HOY, [s.business_id, a.payer]", "set status = 'done'") || !/last_error = 'devuelto'/.test(rp) || !/anotarDevolucionSinAplicar\(c,/.test(rp)) no(SU, "R1b · aplicar un período mira, con el negocio bloqueado, que quien pagó todavía puede pagarlo; si no, se devuelve");
  if (!/const sinDueno = x\.sinDueno \|\| !\(await puedePagarNegocio\(a\.negocio, a\.payer\)\);/.test(cobP) || !antes(cobP, "if (sinDueno && a.st === \"pending\") {", "CF.terminarCobro(a, undefined") || !antes(sue, "!(await puedePagarNegocio(a.negocio, a.payer))", "CF.noAplica(")) no(PA, "R1b · la renovación en camino de quien ya no puede pagar no se vuelve a mandar");
  if (!/a\.user_id <> \$2::uuid and not \$\{PUEDE_PAGAR\("a\.business_id", "a\.user_id"\)\}/.test(fn(SU, "soltarVerificaciones")) || !/and not \$\{PUEDE_PAGAR\("a\.business_id", "a\.user_id"\)\}/.test(fn(SU, "barrerVerificacionesDelAnterior")) || /payer_user_id is null/.test(fn(SU, "barrerVerificacionesDelAnterior"))) no(SU, "R1c · al cambiar el dueño se sueltan solo las verificaciones de quien ya no puede pagar");
  // R2 · La pausa por cambio de dueño tiene salida del equipo.
  const qui = fn(AD, "pausaTraspasoQuitar");
  if (!antes(qui, 's.puede("tx", "aprobar")', 'F.quitarPausa(c, s, id, "traspaso", m, igualA, E2)') || !antes(qui, "m.length < 3", 'F.quitarPausa(c, s, id, "traspaso", m, igualA, E2)') || !antes(qui, "esSuNegocio(db(), s.id, id)", 'F.quitarPausa(c, s, id, "traspaso", m, igualA, E2)') || !/if \(p\.err !== null\) return \{ otras: null, err: p\.err/.test(qui) || !/F\.loQueFaltaba\(p\.debe\)/.test(qui) || !/await auditar\(c, /.test(qui) || !/reason: m/.test(qui)) no(AD, "R2 · quitar la pausa por cambio de dueño pide permiso, motivo, que no sea su negocio y auditoría");
  if (!/SIGUEN\(a\.causas\)/.test(fn(AD, "pagosPausar"))) no(AD, "R2 · el mensaje nombra la causa verdadera de la pausa");
  // R3 · Las sillas no se pausan por el cambio de dueño.
  if (!/silla := exists \([^;]*s\.cause <> 'traspaso'\)/.test(ultimaFn("payout_holds_aplicar")) || !/select m\.id, silla or silla_congelada\(m\.id\) as p from business_members m where m\.business_id = p_negocio\) z\s+where/.test(ultimaFn("payout_holds_aplicar")) || !/tg_table_name = 'stripe_accounts' or s\.cause <> 'traspaso'/.test(ultimaFn("cuenta_nace_con_pausa")) || !/h\.released_at is null and h\.cause <> 'traspaso'/.test(ultimaFn("business_members_congela"))) no(M, "R3 · la causa 'traspaso' pausa la cuenta del negocio, no las de las sillas");
  // R4 · Paga el dueño o alguien activo con el permiso de cobros; con otro dueño la tarjeta se suelta sin mirar de quién era.
  const PV = "apps/web/lib/partes-vivas.ts";
  if (!/pb\.owner_user_id = \$\{uid\}/.test(sinComent(PV)) || !/or equipo_hoy_puede\(\$\{neg\}, \$\{uid\}, array\['pay'\]\)\)`/.test(sinComent(PV))) no(PV, "R4 · Pro lo paga el dueño o alguien activo de su equipo con el permiso de cobros");
  if (!/if \(b\.owner !== uid\) \{\s*await c\.query\(`update subscriptions set card_pm = null, payer_user_id = null/.test(pon) || /payer_user_id is distinct from|payer_user_id <> \$/.test(pon + fn(PA, "soltarTarjetaDelAnterior") + fn(PE, "soltarTarjetaDelAnteriorEvento"))) no(NC, "R4 · al cambiar el dueño la tarjeta se suelta siempre, sea de quien sea");
  // R5
  if (!/e\.cause <> 'suspension' and e\.released_at is null\) as otra/.test(sinComent(PB))) no(PB, "R5 · cualquier causa distinta de la suspensión cuenta: con ella abierta no se avisa «reanudados»");
  // R6 · R7
  const tom = fn(NC, "tomarTraspasos");
  if (!/if \(\(await cambiosVivos\(c, negocios\)\)\.some\(\(x\) => !T\.includes\(x\)\)\) throw new TraspasoCambio\(\)/.test(tom) || !antes(tom, "from businesses", "throw new TraspasoCambio()")) no(NC, "R6 · con el negocio bloqueado se vuelven a leer los cambios vivos; si nació uno, se deshace");
  for (const [f, t] of [[AC, dec], [AC, rec], [TR, fn(TR, "cancelarTraspaso")], [TR, fn(TR, "barrerTraspasos")], [PU, fn(PU, "purgarCuenta").replace("const r = await conTraspasos(vuelta)", "conTraspasos(() => tx(")]]) if (!/conTraspasos\(\(\) => tx(?:Acceso)?\(/.test(t)) no(f, "R6 · quien toma los candados del traspaso vuelve a empezar si nació un cambio (conTraspasos)");
  for (const [n, t] of [["ponerDueno", pon], ["tomarTraspasos", tom], ["cerrarTraspaso", cer], ["aplicarTransferencia", apl]]) if (!antes(t, "await accesoPuesto(c)", "await volverAcceso(c, ")) no(NC, `R7 · ${n} le devuelve a la transacción la declaración de quien llama`);
  // R9
  if (!/estado: "expired"/.test(fn(TR, "barrerTraspasos")) || !/\["traspasos", /.test(sinComent(BA)) || !/t\.status = 'offered' and t\.to_phone_hash = \$1/.test(sinComent(PU))) no(TR, "R9 · lo ofrecido que nadie aceptó vence en el barrido y al purgar la cuenta de ese teléfono");
  // R10
  if (!antes(fn(CO, "smsTraspaso"), "enBajaSms(tel)) return;", "await enviarSms(")) no(CO, "R10 · el SMS a quien recibe respeta STOP");
  // R11
  if (!/motivo: dicho \}/.test(dec) || /tpl: "traspaso_rechazado"[^}]*motivo: m\b/.test(dec)) no(AC, "R11 · a las dos personas les llega un motivo de la lista fija; el texto del equipo queda en la auditoría");
  // R13 · Lo que ve cada quien: los nombres del equipo solo al aceptar; quien ya lo dio, solo lo terminado; la ficha 360, con su permiso y sin teléfono.
  const ter = fn(TR, "terminadoDe"), f36 = fn(TR, "traspasosDelNegocio");
  if (!/gente: suyo \? v\.gente : \[\]/.test(fn(TR, "verTraspaso")) || !/de: suyo \? de : corto/.test(fn(TR, "verTraspaso"))) no(TR, "R13 · antes de aceptar, cuántas personas y el dueño con su inicial, sin nombres");
  if (!/t\.from_user = \$2::uuid and t\.status = 'applied' and t\.ended_at > now\(\) - make_interval\(days => \$3::int\)/.test(ter)) no(TR, "R13 · lo terminado lo ve solo quien lo dio, y unos días");
  if (!/if \(!s\.puede\("neg", "ver"\)/.test(f36) || !/b\.city_id = any\(\$2::text\[\]\)/.test(f36) || /phone|last4/.test(f36)) no(TR, "R13 · la ficha 360 pide ver Negocios y la ciudad, y no lleva teléfonos");
  // T15b · Un negocio que ya cobra por la app no cambia de dueño todavía (decisión KB): lo mira, con el negocio bloqueado y antes de tocar nada, cada camino que cambia el dueño.
  const AN = "apps/web/app/admin/acciones-negocios.ts", ptr = fn(AN, "pedirTransferencia"), fus = fn(NC, "aplicarFusion");
  if (!/select 1 from stripe_accounts where business_id = \$1`, \[negocio\]/.test(fn(NC, "cobraPorLaApp")) || !antes(fn(NC, "cobraPorLaApp"), 'ponerAcceso(c, { sistema: "traspaso" })', "from stripe_accounts") || !antes(fn(NC, "cobraPorLaApp"), "from stripe_accounts", "volverAcceso(c, antes)")) no(NC, "T15b · cobra por la app quien tiene cuenta de cobro, esté como esté, y la mira el sistema");
  if (!/if \(await cobraPorLaApp\(c, b\.id\)\) return COBRA\(\);/.test(fre)) no(TR, "T15b · no se pide el traspaso de un negocio que ya cobra por la app");
  if (!/if \(await cobraPorLaApp\(c, e\.m\.negocio\)\) return COBRA\(\);/.test(ace) || !antes(ace, "cobraPorLaApp(c, e.m.negocio)", "insert into sensitive_changes")) no(TR, "T15b · ni se acepta");
  if (!/if \(await cobraPorLaApp\(c, x\.id\)\) return/.test(apl) || !antes(apl, "for update", "cobraPorLaApp(c, x.id)") || !antes(apl, "cobraPorLaApp(c, x.id)", "await ponerDueno(")) no(NC, "T15b · ni se aplica");
  if (!/if \(!q\.owner && d\.owner && await cobraPorLaApp\(c, q\.id\)\) return/.test(fus) || !antes(fus, "cobraPorLaApp(c, q.id)", "update reviews")) no(NC, "T15b · una fusión que pasa el dueño lo mira antes de mover nada");
  if (!/if \(aprobar && b\.owner !== cl\.user_id && await NC\.cobraPorLaApp\(c, q\.business_id!\)\) return/.test(rec) || !antes(rec, "NC.cobraPorLaApp(", "NC.ponerDueno(")) no(AC, "T15b · un reclamo aprobado tampoco cambia el dueño");
  if (!/if \(await NC\.cobraPorLaApp\(c, b\.id\)\) return/.test(ptr) || !antes(ptr, "NC.cobraPorLaApp(", "await encolarCambio(")) no(AN, "T15b · el equipo no pide la transferencia de un negocio que ya cobra por la app");
  const CB = "apps/web/app/panel/acciones-cobros.ts", con = fn(CB, "cobrosConectar");
  if (!antes(con, "select 1 from businesses where id = $1 for update", 'PUEDE_PAGAR("$1::text", "$2::uuid")') || !/PUEDE_PAGAR\([^)]*\)\}`, \[a\.negocio\.id, a\.yo\.id\]\)\)\.rowCount\) return null;/.test(con) || !antes(con, "PUEDE_PAGAR(", "insert into stripe_accounts")) no(CB, "T15b · la cuenta de cobro nace con el negocio bloqueado y mirando otra vez quién maneja sus cobros");
  for (const f of archivos.filter((x) => /^apps\/web\/(lib|app)\/.+\.tsx?$/.test(x) && x !== CB)) if (/insert into stripe_accounts/.test(sinComent(f))) no(f, "T15b · la cuenta de cobro de un negocio nace en un solo sitio (cobrosConectar)");
  for (const f of archivos.filter((x) => /^apps\/web\/(lib|app)\/.+\.tsx?$/.test(x) && x !== NC && x !== AC)) if (/\bponerDueno\(/.test(sinComent(f))) no(f, "T15b · quien llama a ponerDueno mira antes si el negocio cobra por la app: camino nuevo sin regla");
  if ((sinComent(NC).match(/\bponerDueno\(/g) ?? []).length !== 3 || (sinComent(AC).match(/\bponerDueno\(/g) ?? []).length !== 1) no(NC, "T15b · otro camino llama a ponerDueno: añade aquí su regla");
  // R12
  if (!/!\(await daActiva\(c, t\.de\)\)/.test(ace) || !antes(apl, "!(await daActiva(c, t.de))", "await ponerDueno(") || !/not in \('suspended', 'banned', 'deleted', 'merged'\)/.test(fn(NC, "daActiva"))) no(NC, "R12 · con la cuenta de quien lo da suspendida o baneada ni se acepta ni se aplica");
}
