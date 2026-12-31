// Prueba al revés de los guardianes de 9n-4 (el dinero y los flujos que faltan): 3-D Secure en todos los flujos que cobran con la persona en la app
// (quien paga, la hoja, la misma llave, «requires_payment_method» no abre la hoja, «Volver a Pro» en el panel y la vuelta desde Free), el OK por más
// del mercado y su recordatorio, liquidar sin pasar de lo retenido, el sustituto por libra, reponer a $0, la visita de garantía, «Me lo devolvieron»
// que se cierra solo, el Repartidor que ofrece solo y el recordatorio de la visita de $0 del plan. Se inyecta el defecto, el guardián debe fallar con
// SU mensaje ([nombre]); se restaura. «crear»: se crea el archivo, se corre y se borra.
// 28 nov (LAUNCH 9q «Rentas 3-D Secure: dos detalles») · También: el depósito de una intención cerrada que nadie soltó (lo toma uno, el barrido lo suelta
// pasada la gracia y nunca uno del libro) y el intento que el banco frenó en un cobro sin verificación (se suelta una vez). Con la base: din9t4 (4).
// 28 nov (LAUNCH 9q «el "cambia la tarjeta" de un cobro de renta no confirmado cuando el proceso se cortó», 0232) · Y lo de un «no» del banco al recoger
// (card_failed, el «no pasó», el aviso «cambia la tarjeta»): se debe desde el rechazo (en su misma sentencia) y se aplica una vez por pedirTarjeta, nunca a
// una renta que ya no lo espera; el barrido lo retoma. Con la base: din9t4 (5).
// 28 nov (LAUNCH 9q «"Cambia la tarjeta" (0232): un aviso que falla siempre deja la tarea en rojo sin tope», 0236) · Y su tope: cada intento que no queda
// se cuenta una vez y se reintenta pasada su espera; gastados los reintentos, la alerta ANTES y «unsent» con el intento que lo cierra; la base lo impone.
// 28 nov (0239, LAUNCH 9q «Las alertas de un aviso que no llegó…» y «si cerrar la alerta falla, solo queda en el registro») · La alerta tarjeta:<intención>
// es notice_stuck («un aviso que no llegó»), cerrarTarjeta la busca en los dos tipos con la nota del barrido, y el barrido de las alertas cierra la de una
// intención «done» (nunca la «unsent»), una vez y con esa nota.
// 29 nov (0241, LAUNCH 9q «dos detalles del "cambia la tarjeta"» y «el reintento desde el barrido le avisa al negocio aunque él tocó») · Y lo que se dice:
// no se le pide cambiar la tarjeta a quien ya la cambió (comparada con la renta tomada, anotada con «marked», el reintento y la respuesta lo dicen; el
// cambio del cliente lee card_failed con la renta tomada); todo «no» del banco al recoger dice qué se le avisa al negocio cuando no tocó; y al negocio que
// ya lo leyó en la respuesta no le llega otro en el reintento; la base lo impone. Con la base: din9t4 (5 y 6).
// 29 nov (LAUNCH 9q «3-D Secure en los demás cobros fuera de sesión», «la renovación no toma el candado», «"se termina solo en unos minutos"» y «"no se cobró
// nada" aunque el depósito no se haya podido soltar») · Y: «un día más», los días tarde y el plan del Hogar ofrecen verificar (con quien paga, la verificación
// leída antes de la pasarela, el aviso una vez, su «no» una vez y dicho como pasó, la verificación de quien no está menos que HORAS_LLAVE; la pantalla no
// vuelve a pedir otro día; Super Admin lo dice); la renovación del depósito con la renta tomada y el candado; «otro cobro en camino» según el tiempo y la
// alerta; el depósito dicho al negocio. Con la base: din9t4 (7).
// 29 nov (LAUNCH 9q «Cobros fuera de sesión 0243: lo que dejó la revisión de Fable», 0245) · Y: la verificación de quien no está se mira espaciada (la guardia,
// su marca también sin respuesta, su tope de minutos, quién pide espaciar, el barrido que toma primero lo de verdad y con tope por vuelta, TOCA_PLAN sin el
// cobro que espera al banco); la que nace tarde no va a la consulta ni alerta; el plan no cambia la tarjeta mientras espera o va en camino y su intención
// sale con la tarjeta leída bajo el candado; el panel lo dice. Con la base: din9t4 (9).
// 29 nov (LAUNCH 9q «Cobros 0245: lo que dejó la revisión de Fable» (2) y «La renovación sola de un patrocinio sigue siendo un "no"», 0247) · Y: el aviso
// con el enlace antes de su marca y con su llave, la vuelta siguiente que toma la verificación viva sin su aviso; la renovación sola de un patrocinio con la
// verificación de quien la paga (leída antes de la pasarela, espaciada, su «no» dicho como pasó, el aviso a quien paga una vez, su período que guarda el
// puesto, el barrido que no la toma, lo que la cierra en el acto, nadie compra esas fechas dos veces; la hoja, el webhook y el vencimiento la siguen; el panel,
// el del evento y el Super Admin lo dicen). Con la base: din9t4 (10).
// 29 nov (revisión de Fable de 61f4aba) · Y: el corte justo después de rechazar la renovación sin cobro (el vencimiento termina con ESE motivo, nunca otra
// intención); el porqué de dejar de esperar (apagada, dejó de estar publicado); el aviso que no queda con su turno, su tope, su alerta y lo que no se puede
// armar; la pasada de los avisos aparte y con tope; la base cuida el contador; la alerta se cierra sola; el patrocinio de un evento oculto con la renovación
// esperando no se pausa y la confirmada no es un error en cada vuelta. Con la base: din9t4 (12, 13) y sqldin9b-patrocinio (3).
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
const W = 'apps/web/', L = W + 'lib/', MIG = 'packages/db/migrations/0148_dinero2.sql';
const CI = L + 'citas.ts', NO = L + 'noche-reservas.ts', PA = L + 'pagos/pasarela.ts', SU = L + 'suscripcion.ts', ME = L + 'mercado.ts', AY = L + 'ayuda.ts',
  AC = L + 'ayuda-cita.ts', VI = L + 'visitas.ts', VG = L + 'visita-garantia.ts', RA = L + 'repartidor-auto.ts', CF = L + 'citas-flujo.ts', BA = L + 'barrido.ts',
  FI = W + 'app/(app)/n/[id]/fiesta/Booking.tsx', VS = W + 'app/(app)/n/[id]/visita/Visita.tsx', ES = W + 'app/(app)/cita/[num]/EstimadoCliente.tsx', PN = W + 'app/panel/Panel.tsx',
  RE = L + 'rentas.ts', VE = L + 'pagos/verificacion.ts', WH = L + 'stripe-eventos.ts', CO = L + 'cobro-fuera.ts', DA = L + 'dinero-alertas.ts',
  PT = L + 'patrocinio.ts', MG31 = 'packages/db/migrations/0231_deposito_de_la_intencion.sql', MG36 = 'packages/db/migrations/0236_cambia_la_tarjeta_con_tope.sql',
  MG41 = 'packages/db/migrations/0241_cambia_la_tarjeta_lo_que_ya_se_sabe.sql';
// 29 nov (LAUNCH 9q) · 3-D Secure en los demás cobros fuera de sesión, el candado de la renovación, «unos minutos» y el depósito dicho al negocio.
const PL9q = L + 'planes.ts', RR9q = L + 'renovar-retencion.ts', UI9q = W + 'app/(app)/renta/[num]/RentaEstado.tsx', M43 = 'packages/db/migrations/0243_3ds_en_los_demas_cobros_fuera.sql';
// 13 dic (9dd-10, 0434 redefine payment_actions_antes con «soltada») · El guardián tresDSecureEnTodos lee la ÚLTIMA migración que define la función y la que
// crea el disparador (ultM): sus defectos se inyectan ahí, no en 0247 (como ULTIMO_CHECK_ALERTAS de alreves9k).
const DMG9N4 = path.join(ENT.RAIZ, 'packages/db/migrations');
const ultMig = (re) => 'packages/db/migrations/' + fs.readdirSync(DMG9N4).filter((f) => /^\d{4}_.*\.sql$/.test(f)).sort()
  .filter((f) => re.test(fs.readFileSync(path.join(DMG9N4, f), 'utf8'))).pop();
const PA_FN = ultMig(/create or replace function payment_actions_antes\(/), PA_TG = ultMig(/create trigger payment_actions_antes /);
const casos = [
  // tresDSecureEnTodos: el depósito de la cita sin quien paga (la verificación no queda a su nombre)
  ['tresDSecureEnTodos', CI, 'usuario: { id: userId, negocio: P.x.id, ciudad: P.x.city }, ', ''],
  // … la mesa de noche vuelve a soltar el cobro y pedir otra tarjeta
  ['tresDSecureEnTodos', NO, 'await c.query("rollback"); return bancoPide(ret, suya); }', 'await c.query("rollback"); await pasarela.liberar(ret.pi); return no("Prueba con otra tarjeta.", "Try another card.", { tarjeta: true }); }'],
  // … «requires_payment_method» (tarjeta rechazada) vuelve a abrir la hoja
  ['tresDSecureEnTodos', PA, 'a.viva && s?.estado === "requires_action")', 'a.viva && (s?.estado === "requires_action" || s?.estado === "requires_payment_method"))'],
  // … la fiesta no abre la hoja
  ['tresDSecureEnTodos', FI, '      {V.hoja}\n', ''],
  // … la visita cambia la clave antes de la hoja (al confirmar sería otro cobro)
  ['tresDSecureEnTodos', VS, '    if (V.pide(r, () => { void enviar(); })) { setOcupado(false); return; }', '    clave.current = uuid();\n    if (V.pide(r, () => { void enviar(); })) { setOcupado(false); return; }'],
  // … el estimado no mira la verificación
  ['tresDSecureEnTodos', ES, '    if (!r.ok && V.pide(r, () => { void correr(f, ok); })) return;\n', ''],
  // … «Volver a Pro» vuelve a cobrar al confirmar la hoja
  ['tresDSecureEnTodos', PN, 'V.pide(r, () => { refrescar(router); })', 'V.pide(r, () => { void planSeguir(d.id, t.pm, ciclo); })'],
  // … en sesión manda además el aviso con el enlace
  ['tresDSecureEnTodos', SU, 'if (!enSesion && pide) await', 'if (pide) await'],
  // … la verificación de «Volver a Pro» desde Free no deja Pro activo (el banco cobra y el plan sigue en Free)
  ['tresDSecureEnTodos', SU, '["past_due", "active", "trial", "canceling", "ended"].includes(s.status)', '["past_due", "active", "trial", "canceling"].includes(s.status)'],
  // 27 nov (LAUNCH 9q) · Rentas: 3-D Secure al recogerlas. El depósito al recoger sin quien paga (la verificación no queda a nombre del cliente)
  ['tresDSecureEnTodos', RE, ', fuera: true,\n          usuario: { id: x.uid, negocio: x.biz, ciudad: x.city }, verif: { kind: "renta", op: x.op } })', ', fuera: true })'],
  // … el banco pide verificar y la renta vuelve a soltar el depósito y pedir otra tarjeta (sin el aviso)
  ['tresDSecureEnTodos', RE, 'if (pv) return esperaBanco(x, a, pv.verificar, true, desdeBarrido);',
    'if (pv) { await soltarSuelta(dep.pi, depSuelto(x, d.dep!, { es: "el banco pidió verificar fuera de sesión", en: "the bank asked to verify off-session" })); return falloRecoger(x, a, { es: "pide verificación", en: "needs verification" }); }'],
  // … otro toque o el barrido vuelven a la pasarela sin leer la verificación de ESTE depósito (otro depósito, otro aviso)
  ['tresDSecureEnTodos', RE, 'const V = await verifDeposito(`${a.idem}-dep`);', 'const V = null as Awaited<ReturnType<typeof verifDeposito>>;'],
  // … el aviso sin el enlace a la hoja
  ['tresDSecureEnTodos', RE, '{ href: `/pago/verificar?pi=${encodeURIComponent(v.pi)}`, ref: ["renta", x.numero], unaVez: `renta_verify:${v.pi}` }', '{ href: `/renta/${x.numero}`, ref: ["renta", x.numero], unaVez: `renta_verify:${v.pi}` }'],
  // … el aviso en cada toque (sin su evento ni su candado: fuera de verificacionNueva), o sin su llave (29 nov: si se corta después del aviso, lo repite)
  ['tresDSecureEnTodos', RE, 'await CF.verificacionNueva(x.op, v.pi, cobro ?', 'void CF.verificacionNueva; ((..._x: unknown[]) => undefined)(x.op, v.pi, cobro ?'],
  ['tresDSecureEnTodos', RE, ', ref: ["renta", x.numero], unaVez: `renta_verify:${v.pi}` })', ', ref: ["renta", x.numero] })'],
  ['tresDSecureEnTodos', RE, '{ ...hrefNeg(x), unaVez: `renta_verify_neg:${v.pi}` }) : true;', 'hrefNeg(x)) : true;'],
  // … confirmar la verificación no sigue la renta
  ['tresDSecureEnTodos', VE, '    if (u.rowCount && a.kind === "renta") await sigueRenta(pi);\n', ''],
  // … la verificación vencida no aplica el fallo de la renta (se queda apartada esperando para siempre)
  ['tresDSecureEnTodos', VE, '    if (u.rowCount && x.kind === "renta") await sigueRenta(x.pi);\n', ''],
  // … el webhook que confirma la verificación no sigue la renta (28 nov: el del depósito, amount_capturable_updated; el del cobro va abajo)
  ['tresDSecureEnTodos', WH, "kind in ('en_sesion', 'renta') limit 1`, [String(o.id)])).rows[0];\n      if (a?.kind === \"renta\") await (await import(\"@/lib/rentas\")).trasVerificacionRenta(String(o.id));\n",
    "kind in ('en_sesion', 'renta') limit 1`, [String(o.id)])).rows[0];\n"],
  // 28 nov (LAUNCH 9q «3-D Secure en el cobro de la RENTA al recoger») · El defecto de antes: el banco pide autenticar el COBRO de la renta y cuenta como un
  // «no» (falloRecoger, y el depósito verificado se suelta). La renta sin quien paga ni su verificación (el banco que pide es un «no»)
  ['tresDSecureEnTodos', RE, ', { verif: { usuario: { id: x.uid, negocio: x.biz, ciudad: x.city }, op: x.op, base: `${a.idem}-cobro` } });', ');'],
  // … verificar → se suelta el depósito y falloRecoger (sin esperar ni el aviso)
  ['tresDSecureEnTodos', RE, 'if (!r.ok && !r.enCamino && r.verificar) return esperaBanco(x, a, r.verificar, true, desdeBarrido, "renta");',
    'if (!r.ok && !r.enCamino && r.verificar) { if (hold) await soltarSuelta(hold.pi, depSuelto(x, Number(a.detalle.dep ?? 0), { es: "el banco pidió autenticar la renta", en: "the bank asked to authenticate the rent" })); return falloRecoger(x, a, r.msg); }'],
  // … la intención se marca rechazada aunque la verificación quedó a nombre de quien paga
  ['tresDSecureEnTodos', CO, 'if ("verificar" in r && r.verificar && r.pi) {', 'if (false) {'],
  // … el sandbox vuelve a no pedir 3-D Secure en el cobro fuera de sesión (como antes: la prueba no lo ensaya)
  ['tresDSecureEnTodos', PA, 'pide = !r && m[2] === SIM_3DS', 'pide = false'],
  // … con Stripe de verdad, el authentication_required del cobro fuera de sesión vuelve a ser un «no» a secas
  ['tresDSecureEnTodos', PA, '      if ((err?.codigo === "authentication_required" || err?.rechazo === "authentication_required") && err.intento?.id) return pideBanco(err.intento.id, err.intento.client_secret ?? "");\n', ''],
  // … otro toque o el barrido vuelven a la pasarela sin leer la verificación del cobro de ESTA renta
  ['tresDSecureEnTodos', RE, 'const VC = await verifCobro(a.idem);', 'const VC = null as VerifC | null;'],
  // … se da por «no» sin mirar en Stripe si el cliente ya lo confirmó (cobrado a última hora)
  ['tresDSecureEnTodos', CO, '  if (s.estado === "succeeded") return { e: "hecho", pi: V.pi, marca: s.marca, l4: s.ultimos4 };\n', ''],
  // … el depósito se suelta (y falloRecoger) en cada llegada, no una vez
  ['tresDSecureEnTodos', RE, 'if (!(await CF.rechazarSinCobro(a.id, "renta_sin_verificar", true))) return no("Ya no espera la confirmación del banco.", "It is no longer waiting for the bank confirmation.");', 'await CF.rechazarSinCobro(a.id, "renta_sin_verificar", true);'],
  // … el aviso del cobro sin el enlace a la hoja
  ['tresDSecureEnTodos', RE, '"renta_verify_cobro", { articulo: x.n, negocio: x.bname, monto: money(a.monto), min: String(min) }, { href: `/pago/verificar?pi=${encodeURIComponent(v.pi)}`', '"renta_verify_cobro", { articulo: x.n, negocio: x.bname, monto: money(a.monto), min: String(min) }, { href: `/renta/${x.numero}`'],
  // … la verificación vencida del cobro se suelta a ciegas como la del depósito (sin mirar si ya se cobró ni aplicar el fallo de la renta)
  ['tresDSecureEnTodos', VE, '    if (x.cobro) { await sigueRenta(x.pi); if ((await fila(x.pi))?.status !== "pendiente") n++; return; }\n', ''],
  // … el webhook que confirma el cobro de la renta (payment_intent.succeeded) no la sigue
  ['tresDSecureEnTodos', WH, "kind in ('renovacion', 'renta', 'plan', 'patrocinio') returning business_id as biz, kind", "kind = 'renovacion' returning business_id as biz, kind"],
  // 28 nov (LAUNCH 9q «Rentas 3-D Secure: dos detalles», (B)) · Como estaba: el cobro de la renta se marca rechazado y DESPUÉS se suelta el depósito a secas
  // (si el proceso se corta entre los dos, nadie lo vuelve a soltar)
  ['tresDSecureEnTodos', RE, 'const sd = a.hold ? await CF.soltarDepositoDe(a.id, a.hold, depSuelto(', 'const sd = a.hold ? await soltarSuelta(a.hold, depSuelto('],
  // … lo mismo en el «no» del banco al recoger
  ['tresDSecureEnTodos', RE, 'const sd = hold ? await CF.soltarDepositoDe(a.id, hold.pi, depSuelto(x, dep, { es: "la renta no se cobró"', 'const sd = hold ? await soltarSuelta(hold.pi, depSuelto(x, dep, { es: "la renta no se cobró"'],
  // … el barrido no suelta los depósitos que nadie soltó
  ['tresDSecureEnTodos', CO, '(x) => `deposito ${x.id}`, (x) => depositoSinSoltar(x.id), { clave: (x) => x.id });', '(x) => `deposito ${x.id}`, async () => undefined, { clave: (x) => x.id });'],
  // … el barrido lo toma sin respetar la toma de otro (quien lo tomó podría estar soltándolo)
  ['tresDSecureEnTodos', CO, 'and (c.hold_claim_at is null or c.hold_claim_at < now() - make_interval(mins => $2::int))', 'and true'],
  // … el barrido no espera la gracia desde que se cerró (le gana al flujo que lo está soltando)
  ['tresDSecureEnTodos', CO, 'c.hold_end is null and c.closed_at < now() - make_interval(mins => $2::int)', 'c.hold_end is null and c.closed_at is not null'],
  // … el barrido suelta un depósito que está en el libro de la renta
  ['tresDSecureEnTodos', CO, "  if (t.libro) { await db().query(`update offsession_charges set hold_end = 'booked' where id = $1::bigint and hold_end is null`, [id]); return false; }\n", ''],
  // … quien llega segundo lo vuelve a soltar (sin mirar que otro ya lo tomó)
  ['tresDSecureEnTodos', CO, '    if ((await db().query(`select 1 from offsession_charges where id = $1::bigint and hold_pi = $2::text`, [id, pi])).rowCount) return null;\n', ''],
  // … (revisión, 28 nov) quien lo toma no mira el libro: otro terminarCobroRenta con la intención vieja suelta el depósito de una renta que ya salió
  ['tresDSecureEnTodos', CO, '\n                                        and not exists (select 1 from payments p where p.stripe_payment_intent = c.hold_pi)`, [id, pi])).rowCount;', '`, [id, pi])).rowCount;'],
  // … lo que está en el libro sin anotar se suelta (no se anota «booked» ni se vuelve antes de soltar)
  ['tresDSecureEnTodos', CO, '    if ((await qAcceso({ sistema: "cobro-fuera" }, `select 1 from payments where stripe_payment_intent = $1::text`, [pi])).rowCount) {', '    if (false) {'],
  // … cierreRecoger pone el depósito en el libro sin anotarlo «booked» (queda para que alguien lo tome)
  ['tresDSecureEnTodos', RE, "    if (hold) await c.query(`update offsession_charges set hold_end = 'booked' where id = $1::bigint and hold_pi = $2::text and hold_end is null`, [a.id, hold.pi]);\n", ''],
  // … se anota soltado sin que Stripe lo haya soltado
  ['tresDSecureEnTodos', CO, '  if (s.e === "liberada") await db().query(`update offsession_charges set hold_end = \'released\'', '  if (s.e !== "cobrada") await db().query(`update offsession_charges set hold_end = \'released\''],
  // … la base ya no dice cuándo se cerró la intención (el barrido no sabría cuándo pasó la gracia)
  ['tresDSecureEnTodos', MG31, "if old.status = 'pending' and new.status <> 'pending' then new.closed_at := now();", "if old.status = 'pending' and new.status <> 'pending' then null;"],
  // 28 nov (LAUNCH 9q, 0232) · Como estaba: el cobro de la renta se rechaza SIN lo que se debe (si el proceso se corta antes de falloRecoger, nadie le
  // pide cambiar la tarjeta: la renta sigue apartada sin decir nada)
  ['tresDSecureEnTodos', CO, "set status = 'failed', last_error = left($2, 120), card_ask = case when $3::boolean then 'owed' end,", "set status = 'failed', last_error = left($2, 120),"],
  // … el «no» del banco en terminarCobro, sin lo que se debe
  ['tresDSecureEnTodos', CO, "attempts = least(10000, attempts + 1), last_error = left($2, 120), card_ask = case when $3::boolean then 'owed' end,", "attempts = least(10000, attempts + 1), last_error = left($2, 120),"],
  // … lo que la consulta a Stripe dijo que se rechazó (pasado el día), sin lo que se debe
  ['tresDSecureEnTodos', CO, '[a.id, motivo, motivo === "consulta_fallido" && pideTarjeta(a), ', '[a.id, motivo, false, '],
  // … el cliente no confirmó el cobro de la renta y se rechaza sin decir que se debe
  ['tresDSecureEnTodos', RE, 'CF.rechazarSinCobro(a.id, "renta_sin_verificar", true)', 'CF.rechazarSinCobro(a.id, "renta_sin_verificar")'],
  // … ni el depósito que no confirmó
  ['tresDSecureEnTodos', RE, 'CF.soltarSinMandar(a.id, "deposito_sin_verificar", true)', 'CF.soltarSinMandar(a.id, "deposito_sin_verificar")'],
  // … falloRecoger otra vez directo (sin marca: dos que llegan con el mismo «no» lo aplican dos veces, y un corte lo pierde)
  ['tresDSecureEnTodos', RE, '  const v = await pedirTarjeta(a.id, false, { m, neg });\n',
    '  await db().query(`update rentals set card_failed = true, updated_at = now() where id = $1::bigint`, [x.rid]);\n  await (await import("./avisos")).avisar(x.uid, "renta_tarjeta", { articulo: x.n, negocio: x.bname }, { href: `/renta/${x.numero}`, ref: ["renta", x.numero] });\n  const v = "pedida" as Pedida;\n'],
  // … sin tomar la intención (dos a la vez aplican dos «no pasó»)
  ['tresDSecureEnTodos', RE, "from offsession_charges c where c.id = $1::bigint and c.kind = 'renta' for update`", "from offsession_charges c where c.id = $1::bigint and c.kind = 'renta'`"],
  // … a una renta que ya no lo espera (se canceló, salió, o hubo otro cobro después)
  ['tresDSecureEnTodos', RE, 'const espera = !!r && r.st === "held" && !y.otro;', 'const espera = !!r;'],
  // … el aviso sin su llave (el reintento del barrido lo repetiría)
  ['tresDSecureEnTodos', RE, ', unaVez: `renta_tarjeta:${id}` }', ' }'],
  // … «done» aunque el aviso no quedó (nadie lo reintenta)
  ['tresDSecureEnTodos', RE, '  if (falta.length) {\n', '  if (false) {\n'],
  // … el barrido no aplica lo que se debe
  ['tresDSecureEnTodos', CO, 'async (x) => (await import("./rentas")).pedirTarjeta(x.id, true)', 'async () => undefined'],
  // … el barrido no espera la gracia (le gana al flujo que lo está aplicando)
  ['tresDSecureEnTodos', CO, "where card_ask in ('owed', 'marked') and closed_at < now() - make_interval(mins => $1::int)", "where card_ask in ('owed', 'marked') and closed_at is not null and $1::int > 0"],
  // … la base deja «se debe» fuera del rechazo de una renta (en la ÚLTIMA definición del disparador: la 0236)
  ['tresDSecureEnTodos', MG36, "old.card_ask is null and new.card_ask = 'owed' and old.status = 'pending' and new.status = 'failed' and new.kind = 'renta'", "old.card_ask is null and new.card_ask = 'owed'"],
  // 28 nov (0236) · Como estaba: sin tope (un aviso que no queda nunca deja la intención «marked» y la tarea roja en cada vuelta, para siempre)
  ['tresDSecureEnTodos', RE, 'ult = k.n >= ESPERA.length;', 'ult = false;'],
  // … gastados los reintentos, se cierra sin la alerta (nadie del equipo se entera)
  ['tresDSecureEnTodos', RE, '    if (ult) await alertarTarjeta(x, id, k.monto, k.n + 1, falta, k.cambiada);\n', ''],
  // … la alerta DESPUÉS de cerrar (si se corta en medio, queda «unsent» sin alerta)
  ['tresDSecureEnTodos', RE, "    if (ult) await alertarTarjeta(x, id, k.monto, k.n + 1, falta, k.cambiada);\n    await db().query(`update offsession_charges set card_ask_tries = card_ask_tries + 1, card_ask = case when $3::boolean then 'unsent' else card_ask end, card_ask_biz_told = card_ask_biz_told or $4::boolean\n                       where id = $1::bigint and card_ask = 'marked' and card_ask_tries = $2::int`, [id, k.n, ult, lee]);\n",
    "    await db().query(`update offsession_charges set card_ask_tries = card_ask_tries + 1, card_ask = case when $3::boolean then 'unsent' else card_ask end, card_ask_biz_told = card_ask_biz_told or $4::boolean\n                       where id = $1::bigint and card_ask = 'marked' and card_ask_tries = $2::int`, [id, k.n, ult, lee]);\n    if (ult) await alertarTarjeta(x, id, k.monto, k.n + 1, falta, k.cambiada);\n"],
  // … el intento se cuenta aunque otro ya lo contó (dos a la vez gastan dos reintentos con uno)
  ['tresDSecureEnTodos', RE, " and card_ask_tries = $2::int`, [id, k.n, ult, lee]", "`, [id, k.n, ult, lee]"],
  // … la tarea sigue roja también con el último (la alerta ya lo dice)
  ['tresDSecureEnTodos', RE, 'if (barrido && !ult) throw new Error(', 'if (barrido) throw new Error('],
  // … la alerta sin su sujeto de la intención (otra renta de la misma intención no se distingue; dos alertas para la misma)
  ['tresDSecureEnTodos', RE, 'alertar("notice_stuck", `tarjeta:${id}`', 'alertar("notice_stuck", `tarjeta:${x.numero}:${n}`'],
  // 0239 · … la alerta vuelve a decir «una retención atascada» (hold_stuck)
  ['tresDSecureEnTodos', RE, 'alertar("notice_stuck", `tarjeta:${id}`', 'alertar("hold_stuck", `tarjeta:${id}`'],
  // … el barrido reintenta en cada vuelta (sin la espera)
  ['tresDSecureEnTodos', CO, "        and (card_ask_try_at is null or card_ask_try_at < now() - make_interval(mins => coalesce(($3::int[])[card_ask_tries], 0)))\n", ''],
  // … la base deja cerrar sin contar el intento que lo cierra
  ['tresDSecureEnTodos', MG36, "or (old.card_ask = 'marked' and new.card_ask = 'unsent' and new.card_ask_tries = old.card_ask_tries + 1)", "or (old.card_ask = 'marked' and new.card_ask = 'unsent')"],
  // … los intentos saltan (o bajan) de golpe
  ['tresDSecureEnTodos', MG36, "or new.card_ask_tries is distinct from old.card_ask_tries + 1 then", "or new.card_ask_tries < old.card_ask_tries then"],
  // … «unsent» sin cuándo
  ['tresDSecureEnTodos', MG36, "if new.card_ask in ('done', 'skipped', 'unsent') and new.card_ask is distinct from old.card_ask then", "if new.card_ask in ('done', 'skipped') and new.card_ask is distinct from old.card_ask then"],
  // (revisión de 6efa1e5) … se cortó entre la alerta y «unsent», el reintento sí quedó y la alerta sigue diciendo que no llegó
  ['tresDSecureEnTodos', RE, '  if (u.rowCount && k.n > 0) await cerrarTarjeta(id)', '  if (false) await cerrarTarjeta(id)'],
  // … o la cierra aunque el equipo ya la resolvió (pisa su nota)
  ['tresDSecureEnTodos', RE, "not in ('resuelta_sola', 'resuelta', 'resuelta_a_mano')\n      order by a.id desc limit 1`, [sujeto])", "not in ('resuelta_sola')\n      order by a.id desc limit 1`, [sujeto])"],
  // 0239 · … la busca solo como hold_stuck (la notice_stuck se quedaría abierta diciendo que no llegó)
  ['tresDSecureEnTodos', RE, "select a.kind from money_alerts a where a.kind in ('notice_stuck', 'hold_stuck') and a.subject_id = $1", "select a.kind from money_alerts a where a.kind = 'hold_stuck' and a.subject_id = $1"],
  // … con otra nota que la del barrido (la misma alerta diría dos cosas según quién la cerró)
  ['tresDSecureEnTodos', RE, 'await A.cerrarAlertaSola(k, sujeto, A.CERRADA_TARJETA);', 'await A.cerrarAlertaSola(k, sujeto, { es: "Cerrada sola.", en: "Closed by itself." });'],
  // (revisión de Fable de 80b2682) … si cerrarla en el acto falla, nadie más la cierra: el barrido de las alertas no mira tarjeta:
  ['tresDSecureEnTodos', DA, "union all select case when z.card_ask = 'done' then 'tarjeta_hecha' else 'pending' end", "union all select case when false then 'tarjeta_hecha' else 'pending' end"],
  // … o cierra también la «unsent» (el aviso nunca salió: el equipo tiene que decírselo)
  ['tresDSecureEnTodos', DA, "z.card_ask = 'done' then 'tarjeta_hecha'", "z.card_ask in ('done', 'unsent') then 'tarjeta_hecha'"],
  // … o la de otro cobro que no es de una renta
  ['tresDSecureEnTodos', DA, "z.id = split_part(a.subject_id, ':', 2)::bigint and z.kind = 'renta'\n", "z.id = split_part(a.subject_id, ':', 2)::bigint\n"],
  // … el barrido no toma las notice_stuck
  ['tresDSecureEnTodos', DA, "'transfer_reversal_stuck', 'refund_failed', 'webhook_stuck', 'notice_stuck', 'account_missing')\n        and o.st", "'transfer_reversal_stuck', 'refund_failed', 'webhook_stuck', 'account_missing')\n        and o.st"],
  // … con otra nota que la de cerrarTarjeta
  ['tresDSecureEnTodos', DA, '  tarjeta_hecha: CERRADA_TARJETA,', '  tarjeta_hecha: { es: "Cerrada sola: el aviso salió.", en: "Closed by itself: the notice went out." },'],
  // 29 nov (0241, LAUNCH 9q «dos detalles del "cambia la tarjeta"» (a)) · Como estaba: se le pide cambiar la tarjeta aunque ya la cambió (sin comparar)
  ['tresDSecureEnTodos', RE, 'const cambiada = !!r.pm && r.pm !== y.pm;', 'const cambiada = false;'],
  // … card_failed aunque la tarjeta de la renta ya es otra
  ['tresDSecureEnTodos', RE, "if (!cambiada) await c.query(`update rentals set card_failed = true", "await c.query(`update rentals set card_failed = true"],
  // … la tarjeta de la renta leída sin tomarla (el cambio del cliente a la vez no se ve)
  ['tresDSecureEnTodos', RE, 'select status as st, card_failed as cf, payment_method as pm from rentals where id = $1::bigint for update', 'select status as st, card_failed as cf, payment_method as pm from rentals where id = $1::bigint'],
  // … sin anotarlo con «marked» (el reintento del barrido le dice al negocio «ya le pedimos cambiarla»)
  ['tresDSecureEnTodos', RE, "set card_ask = 'marked', card_ask_changed = $2::boolean where id = $1::bigint and card_ask = 'owed'`, [id, cambiada]", "set card_ask = 'marked', card_ask_changed = false where id = $1::bigint and card_ask = 'owed'`, [id]"],
  // … el reintento no mira lo anotado (al cliente «cambia la tarjeta»; al negocio nada)
  ['tresDSecureEnTodos', RE, 'cliente: espera && !cambiada && !!r?.cf, negocio: espera && (cambiada || !!r?.cf)', 'cliente: espera && !!r?.cf, negocio: espera && !!r?.cf'],
  // … el negocio lee «ya le pedimos cambiarla» aunque ya la había cambiado
  ['tresDSecureEnTodos', RE, 'if (v === "cambiada") return no(', 'if (false) return no('],
  // … el cambio de tarjeta del cliente lee card_failed de antes, sin tomar la renta (el «cambió la tarjeta» prometido no sale)
  ['tresDSecureEnTodos', RE, 'if (antes) await av.avisarNegocio(', 'if (x.cardFailed) await av.avisarNegocio('],
  // (b) Como estaba: el depósito que el barrido no logra retener, sin aviso al negocio (había leído «te avisamos cuando se cobre»)
  ['tresDSecureEnTodos', RE, 'dep.mensaje,\n          desdeBarrido ? {', 'dep.mensaje,\n          false ? {'],
  // … o sin el cuarto argumento
  ['tresDSecureEnTodos', RE, 'return falloRecoger(x, a, r.msg, desdeBarrido ? {', 'return falloRecoger(x, a, r.msg); void (desdeBarrido ? {'],
  // (c) Como estaba: el reintento del barrido le avisa al negocio aunque ya lo leyó en la respuesta de su toque
  ['tresDSecureEnTodos', RE, 'lee || k.sabe ? null', 'lee ? null'],
  // … no se anota que ya lo sabe
  ['tresDSecureEnTodos', RE, ", card_ask_biz_told = card_ask_biz_told or $4::boolean\n", "\n"],
  // (revisión de 21392bd) … o se anota en su propia sentencia ANTES de contar (si el conteo lanza, queda «ya lo sabe» y nadie le avisa)
  ['tresDSecureEnTodos', RE, '    const ESPERA = (await import("./cobro-fuera")).TARJETA_ESPERA_MIN, ult = k.n >= ESPERA.length;\n',
    "    if (lee) await db().query(`update offsession_charges set card_ask_biz_told = true where id = $1::bigint and card_ask = 'marked'`, [id]);\n    const ESPERA = (await import(\"./cobro-fuera\")).TARJETA_ESPERA_MIN, ult = k.n >= ESPERA.length;\n"],
  // … o se anota también desde el barrido (nadie se lo dijo y ya no le llegaría)
  ['tresDSecureEnTodos', RE, 'const lee = !barrido && !o.neg,', 'const lee = !o.neg,'],
  // … la base deja volver atrás «el negocio ya lo sabe» (o anotarlo cuando no espera sus avisos)
  ['tresDSecureEnTodos', MG41, "and not (old.card_ask_biz_told = false and new.card_ask_biz_told = true and old.card_ask = 'marked' and new.card_ask_tries = old.card_ask_tries + 1) then", "and not (old.card_ask = 'marked') then"],
  // (revisión de 21392bd) … o deja anotarlo sin el intento que no quedó (sola, antes del conteo)
  ['tresDSecureEnTodos', MG41, " and old.card_ask = 'marked' and new.card_ask_tries = old.card_ask_tries + 1) then", " and old.card_ask = 'marked') then"],
  // … o cambiar «ya tenía otra tarjeta» después de aplicarlo
  ['tresDSecureEnTodos', MG41, "and not (old.card_ask_changed is null and new.card_ask_changed is not null and old.card_ask = 'owed' and new.card_ask = 'marked') then", "and not (new.card_ask_changed is not null) then"],
  // … o una intención nace con algo «sabido»
  ['tresDSecureEnTodos', MG41, "if tg_op = 'INSERT' then new.card_ask_changed := null; new.card_ask_biz_told := false; return new; end if;", "if tg_op = 'INSERT' then return new; end if;"],
  // (revisión de 21392bd) Como estaba: «marked» que llega tarde a una renta que ya no lo espera dice «pedida» (el negocio lee «ya le pedimos cambiarla»)
  ['tresDSecureEnTodos', RE, 'hecho: Pedida = !k.espera ? "nada" : k.cambiada ? "cambiada" : "pedida";', 'hecho: Pedida = k.cambiada ? "cambiada" : "pedida";'],
  // … o ya cerrado por otro
  ['tresDSecureEnTodos', RE, 'return !espera ? "nada" : y.cambiada ? "cambiada" : "pedida";', 'return y.cambiada ? "cambiada" : "pedida";'],
  // … el lado del barrido sin aviso de verdad (desdeBarrido ? null : null)
  ['tresDSecureEnTodos', RE, 'desdeBarrido ? { es: "el depósito que quedó en camino no quedó retenido · no se cobró nada", en: "the deposit that was in progress was not held · nothing was charged" } : null', 'desdeBarrido ? null : null'],
  // … o al revés (el barrido toma el null)
  ['tresDSecureEnTodos', RE, 'en: "the rent charge was not confirmed with the bank" }, !desdeBarrido ? null', 'en: "the rent charge was not confirmed with the bank" }, desdeBarrido ? null'],
  // … el cambio de tarjeta fuera de la transacción que lee si no había pasado
  ['tresDSecureEnTodos', RE, "      await c.query(`update rentals set payment_method = $2, card_failed = false, updated_at = now() where id = $1::bigint`, [x.rid, pm]);\n      return r.cf;\n    });\n",
    "      return r.cf;\n    });\n    await db().query(`update rentals set payment_method = $2, card_failed = false, updated_at = now() where id = $1::bigint`, [x.rid, pm]);\n"],
  // (revisión de 21392bd, dinero) Como estaba: se cambia la tarjeta con un cobro de la renta en camino (sale con la anterior)
  ['tresDSecureEnTodos', RE, '      if (s.camino) return "camino";\n', ''],
  // … o esperando al banco
  ['tresDSecureEnTodos', RE, '      if (s.banco) return "banco";\n', ''],
  // … sin el candado de los cobros de la renta (una intención nueva y el cambio se cruzan)
  ['tresDSecureEnTodos', RE, "      await c.query(`select pg_advisory_xact_lock(hashtext('cobro-fuera:renta:' || $1))`, [x.rid]);\n", ''],
  // … sin mirar la renovación del depósito en camino
  ['tresDSecureEnTodos', RE, "\n                  or exists (select 1 from hold_renewals h join payments p on p.id = h.payment_id where p.operation_id = r.operation_id and h.status = 'pending') as camino", " as camino"],
  // … la intención de una renta con la tarjeta que quien llama leyó antes (la que el cliente ya cambió)
  ['tresDSecureEnTodos', 'apps/web/lib/cobro-fuera.ts', 'x.destino, pm, x.idem(n)', 'x.destino, x.pm, x.idem(n)'],
  // (C) Como estaba: el intento que el banco frenó en un cobro que no ofrece verificar (plan del Hogar, un día más, días tarde) queda abierto en Stripe
  ['tresDSecureEnTodos', CO, '    if (u.rowCount && codigo === "authentication_required" && r.pi) await soltarSuelta(r.pi, {', '    if (false) await soltarSuelta(r.pi, {'],
  // … lo suelta cualquiera que llegue, no solo quien marcó la intención rechazada
  ['tresDSecureEnTodos', CO, 'if (u.rowCount && codigo === "authentication_required" && r.pi)', 'if (codigo === "authentication_required" && r.pi)'],
  // … la renovación del patrocinio lo vuelve a soltar aparte (dos veces)
  ['tresDSecureEnTodos', PT, '    if (r.codigo === "authentication_required" && r.pi) return { ok: false, msg:',
    '    if (r.codigo === "authentication_required" && r.pi) await (await import("./cobros")).soltarSuelta(r.pi, { que: { es: "x", en: "x" }, monto: 0 });\n    if (r.codigo === "authentication_required" && r.pi) return { ok: false, msg:'],
  // okPorMas: se manda el peso que pasa lo retenido sin pedir el OK
  ['okPorMas', ME, 'if (pide && paso !== "mas") return no(', 'if (false && pide && paso !== "mas") return no('],
  // … se marca listo sin el OK por lo que pasa
  ['okPorMas', ME, 'if (t.mas > 0) return falta(', 'if (t.mas > 1e9) return falta('],
  // … «Está bien, cobrar» cobra sin retener lo que falta
  ['okPorMas', ME, 'r = await retenerMas(userId, m.id, numero, mas);', 'r = { ok: true as const };'],
  // … el OK por más suelta el cobro en vez de abrir la hoja
  ['okPorMas', ME, 'await c.query("rollback"); return bancoPide(ret, demas); }', 'await c.query("rollback"); return no("Prueba con otra tarjeta.", "Try another card."); }'],
  // … lo retenido ya no cuenta el OK por más
  ['okPorMas', ME, "p.kind in ('full', 'extra') and p.status <> 'released') as ret,", "p.kind in ('full', 'extra')) as ret,"],
  // … el recordatorio de los 10 min sale en cada barrido
  ['okPorMas', ME, "and not (o.details ? 'rec10') and (o.details->>'weighed_at')", "and (o.details->>'weighed_at')"],
  // … la base deja cobrar de un cobro más de lo retenido
  ['okPorMas', MIG, 'check (held_cents is null or amount_cents <= held_cents) not valid', 'check (true) not valid'],
  // capturaMercado (ampliado): de una retención se cobra más de lo suyo
  ['capturaMercado', ME, 'const monto = p.cobra ? Math.min(resto, p.held) : 0;', 'const monto = p.cobra ? resto : 0;'],
  // sustitutoPorLibra: el sustituto por libra otra vez prohibido
  ['sustitutoPorLibra', ME, '      // 9n-4 · Por libra:', '      if (s.k === "peso") return no("Por ahora el sustituto tiene que ser por unidad (con precio del estante).", "x");\n      // 9n-4 · Por libra:'],
  // … aceptado entra por unidad (sin pesarse)
  ['sustitutoPorLibra', ME, 'cp.p.tax, cp.line, cp.p.lb ?? null]);', 'cp.p.tax, cp.line, null]);'],
  // reponerSinCosto: la reposición se paga en la app
  ['reponerSinCosto', AY, "$7, 0, 0, 0, 'none', now()", "$7, 0, 0, 0, 'app', now()"],
  // … los platos repuestos con su precio
  ['reponerSinCosto', AY, 'values ($1::bigint, $2, $3::jsonb, $4, 0, 0, 0, $5::jsonb, $6, $7::numeric)', 'values ($1::bigint, $2, $3::jsonb, $4, 450, 450, 0, $5::jsonb, $6, $7::numeric)'],
  // … reponer toca un cobro
  ['reponerSinCosto', AY, "  const num = (await c.query<{ n: string }>(`select nextval('operations_order_seq')", "  await c.query(`select 1 from payments where operation_id = $1::bigint`, [h.op]);\n  const num = (await c.query<{ n: string }>(`select nextval('operations_order_seq')"],
  // … la base deja reponer dos veces la misma solicitud
  ['reponerSinCosto', MIG, 'create unique index if not exists help_requests_repone_uno', 'create index if not exists help_requests_repone_uno'],
  // garantiaSinCargo: la garantía sin que el negocio la aceptara
  ['garantiaSinCargo', VG, "and h.wants = 'reponer' and h.decision = 'ok'", "and h.wants = 'reponer'"],
  // … la visita de garantía con depósito
  ['garantiaSinCargo', VG, "$12::jsonb, 0, 0, 0, 'none',", "$12::jsonb, 0, 0, 1000, 'deposit',"],
  // … la visita de garantía con su precio
  ['garantiaSinCargo', VG, "$3::jsonb, 1, 0, 0, 0, $4::jsonb)", "$3::jsonb, 1, 100, 100, 0, $4::jsonb)"],
  // … la base deja dos garantías por solicitud
  ['garantiaSinCargo', MIG, 'create unique index if not exists help_requests_garantia_una', 'create index if not exists help_requests_garantia_una'],
  // garantiaSinCargo (23 dic): la base deja cambiar la garantía de una visita en pie, o la que canceló la persona; y la app no la deja reservar otra vez
  ['garantiaSinCargo', 'packages/db/migrations/0586_citas_negocio.sql', 'new.warranty_op_id is null or not garantia_perdida(old.warranty_op_id)', 'new.warranty_op_id is null'],
  ['garantiaSinCargo', 'packages/db/migrations/0586_citas_negocio.sql', "o.cancelled_by in ('business', 'system')", "o.cancelled_by in ('business', 'system', 'user')"],
  ['garantiaSinCargo', VG, '(warranty_op_id is null or garantia_perdida(warranty_op_id))', 'warranty_op_id is null'],
  ['garantiaSinCargo', VG, 'if (r.usada && !r.perdida) return', 'if (false) return'],
  // garantiaSinCargo (24 dic): entra más de lo que cubre, se cobra por la lista de hoy, o la visita no pasa por la puerta
  ['garantiaSinCargo', VG, 'if (fuera) return await mal(fuera);', 'void fuera;'],
  ['garantiaSinCargo', VG, 'if (f.svc && String(f.svc) !== (g.svcId ?? ""))', 'if (false)'],
  ['garantiaSinCargo', VG, 'if (sel.some(([k, v]) => suyas[k] !== v))', 'if (false)'],
  ['garantiaSinCargo', VG, 'if (pide.some((k) => !hoy[k] || !g.adds.some((a) => igual(a, hoy[k]!.n))))', 'if (false)'],
  ['garantiaSinCargo', VG, '{ negocio, bloquear: true }', '{ negocio }'],
  ['garantiaSinCargo', VG, 'adds: g.adds.map((name) => ({ name, cents: 0 }))', 'adds: f.adds'],
  ['garantiaSinCargo', VI, 'if (f?.warr) return (await import("./visita-garantia")).enviarGarantia(', 'if (false) return (await import("./visita-garantia")).enviarGarantia('],
  // devueltoSeCierra: el plazo fijo en el código
  ['devueltoSeCierra', AC, 'const dias = `${cfgSql("ayuda_devuelto_dias")}`;', 'const dias = "14";'],
  // … el recordatorio en cada barrido
  ['devueltoSeCierra', AC, ' and h.outside_reminded_at is null', ''],
  // … se cierran también las que esperan a To'Latino
  ['devueltoSeCierra', AC, "where o.id = h.operation_id and h.status = 'answered' and h.outside_refund = 'pending' and h.outside_pending_at <= now() - make_interval(days",
    "where o.id = h.operation_id and h.status in ('answered', 'escalated') and h.outside_pending_at <= now() - make_interval(days"],
  // … el aviso dice el lugar
  ['devueltoSeCierra', AC, '{ num: x.hnum, dias: String(x.dias) }', '{ num: x.hnum, dias: String(x.dias), negocio: "b.name" }'],
  // … no corre en el barrido
  ['devueltoSeCierra', BA, '["ayudaDevuelto", async () => (await import("./ayuda-cita")).cerrarDevueltosSinRespuesta()], ', ''],
  // … desde cuándo espera ya no lo pone la base
  ['devueltoSeCierra', MIG, 'then new.outside_pending_at := now(); end if;', 'then null; end if;'],
  // repartoSolo: ofrece solo aunque el negocio no lo encendió
  ['repartoSolo', RA, "where d.auto_offer and coalesce(d.who, 'team') <> 'external'", "where coalesce(d.who, 'team') <> 'external'"],
  // … sin tope de ofertas
  ['repartoSolo', RA, 'if (x.n >= intentos) { await nadie(', 'if (x.n >= 999) { await nadie('],
  // … el recordatorio del programado en cada barrido
  ['repartoSolo', RA, "and not (o.details ? 'rec_prog') ", ''],
  // … ofrece un pedido que ya tiene repartidor
  ['repartoSolo', RA, 'and o.driver_id is null and ', 'and '],
  // … no corre en el barrido
  ['repartoSolo', BA, ', ["repartoSolo", async () => (await import("./repartidor-auto")).asignarSolos()]', ''],
  // recordatorioVisitaPlan: la visita del plan ya no dice su franja
  ['recordatorioVisitaPlan', CF, 'if (k === "rec24" && !x.hoy && x.plan && x.h1) await avisarCliente(x.number, "plan_visita", { franja: { es: `${x.h1} y las ${x.h2}`, en: `${x.h1} and ${x.h2}` } });', 'if (false) await avisarCliente(x.number, "plan_visita2", {});'],
  // … el recordatorio deja fuera las citas de $0
  ['recordatorioVisitaPlan', CF, "and not (o.details ? '${k}') and o.scheduled_at", "and o.total_cents > 0 and not (o.details ? '${k}') and o.scheduled_at"],
  // 29 nov (LAUNCH 9q «3-D Secure en los demás cobros fuera de sesión con cobrarFuera») · Como estaba: «un día más», los días tarde y el plan del Hogar
  // cuentan el banco que pide autenticar como un «no». Con la base: din9t4 (7).
  // … «un día más» sin la verificación a nombre del cliente (vuelve a «prueba con otra tarjeta»)
  ['tresDSecureEnTodos', RE, 'r = await CF.terminarCobro(a, cierre, { verif: { usuario: { id: x.uid, negocio: x.biz, ciudad: x.city }, op: x.op, base: `${a.idem}-cobro`, que: "dia" } });', 'r = await CF.terminarCobro(a, cierre);'],
  // … otro toque, la hoja o el barrido vuelven a la pasarela sin leer la verificación de «un día más»
  ['tresDSecureEnTodos', RE, 'const VC = await verifCobro(a.idem);\n    let r: import("./cobro-fuera").Cobrado;', 'const VC = null as VerifC | null;\n    let r: import("./cobro-fuera").Cobrado;'],
  // … el «no confirmó» de «un día más» se aplica en cada llegada (dos renglones «no se confirmó»)
  ['tresDSecureEnTodos', RE, 'if (!(await CF.rechazarSinCobro(a.id, "dia_sin_verificar"))) return no("Ya no espera la confirmación del banco.", "It is no longer waiting for the bank confirmation.");', 'await CF.rechazarSinCobro(a.id, "dia_sin_verificar");'],
  // … la hoja de «un día más» no dice de qué es (la pantalla la abriría como el cobro de la renta)
  ['tresDSecureEnTodos', RE, 'renta: true, cobro: true, que: "dia" } };', 'renta: true, cobro: true } };'],
  // … los días tarde con la verificación de minutos (nadie está mirando: vencería antes de que vea el aviso)
  ['tresDSecureEnTodos', RE, 'que: "tarde", minutos: CF.VERIFICAR_FUERA_MIN } });', 'que: "tarde" } });'],
  // … el aviso de los días tarde sin el enlace a la hoja
  ['tresDSecureEnTodos', RE, '"renta_verify_tarde", { articulo: x.n, negocio: x.bname, monto: money(a.monto), horas: CF.horasDe(v.vence) }, { href: `/pago/verificar?pi=${encodeURIComponent(v.pi)}`', '"renta_verify_tarde", { articulo: x.n, negocio: x.bname, monto: money(a.monto), horas: CF.horasDe(v.vence) }, { href: `/renta/${x.numero}`'],
  // … el aviso de los días tarde fuera de verificacionNueva (en cada vuelta del barrido, sin su evento ni su candado)
  ['tresDSecureEnTodos', RE, 'await CF.verificacionNueva(x.op, v.pi, {', 'void CF.verificacionNueva; ((..._x: unknown[]) => undefined)(x.op, v.pi, {'],
  // 29 nov (revisión de Fable de 0245 (2)) · … o sin su llave (si se corta después del aviso, la siguiente vuelta lo repite)
  ['tresDSecureEnTodos', RE, ', ref: ["renta", x.numero], unaVez: `renta_verify_tarde:${v.pi}` });', ', ref: ["renta", x.numero] });'],
  ['tresDSecureEnTodos', RE, '{ ...hrefNeg(x), unaVez: `renta_verify_tarde_neg:${v.pi}` }', 'hrefNeg(x)'],
  ['tresDSecureEnTodos', PL9q, ', ref: ["plan", p.num], unaVez: `plan_verify:${v.pi}` }));', ', ref: ["plan", p.num] }));'],
  // … el «no confirmó» de los días tarde en cada llegada
  ['tresDSecureEnTodos', RE, 'if (!(await CF.rechazarSinCobro(a.id, "tarde_sin_verificar"))) return no("Ya no espera la confirmación del banco.", "It is no longer waiting for the bank confirmation.");', 'await CF.rechazarSinCobro(a.id, "tarde_sin_verificar");'],
  // … el plan del Hogar sin la verificación a nombre de quien paga
  ['tresDSecureEnTodos', PL9q, '{ verif: { usuario: { id: a.payer, negocio: a.negocio, ciudad: a.ciudad }, op: a.op!, base: `${a.idem}-cobro`, kind: "plan", que: "plan", minutos: CF.VERIFICAR_FUERA_MIN } }', '{}'],
  // … el «no confirmó» del plan cuenta en cada llegada (dos intentos por uno)
  ['tresDSecureEnTodos', PL9q, 'await CF.rechazarSinCobro(a.id, "plan_sin_verificar");\n      await falloPlan(a.id);', 'await CF.rechazarSinCobro(a.id, "plan_sin_verificar");'],
  // … y dice «tu banco rechazó» (plan_fallo) cuando lo que pasó es que no se confirmó
  ['tresDSecureEnTodos', PL9q, 'tpl: sinVerificar ? "plan_sin_verificar" : "plan_rechazo", v: { plan, sigue }', 'tpl: sinVerificar ? "plan_fallo" : "plan_rechazo", v: { plan, sigue }'],
  // … el aviso del plan sin el enlace a la hoja
  ['tresDSecureEnTodos', PL9q, '"plan_verify", { plan: p.plan, monto: money(a.monto), horas: CF.horasDe(v.vence) }, { href: `/pago/verificar?pi=${encodeURIComponent(v.pi)}`', '"plan_verify", { plan: p.plan, monto: money(a.monto), horas: CF.horasDe(v.vence) }, { href: `/plan/${p.num}`'],
  // … la hoja que confirma el cobro del plan no lo sigue
  ['tresDSecureEnTodos', VE, '    if (u.rowCount && a.kind === "plan") await siguePlan(pi);\n', ''],
  // … ni su vencimiento (quedaría en camino para siempre)
  ['tresDSecureEnTodos', VE, '    if (x.kind === "plan") { await siguePlan(x.pi); if ((await fila(x.pi))?.status !== "pendiente") n++; return; }\n', ''],
  // … el webhook que confirma el cobro del plan no lo sigue
  ['tresDSecureEnTodos', WH, '        if (a?.kind === "plan") await (await import("@/lib/planes")).trasVerificacionPlan(String(o.id));\n', ''],
  // … la verificación de quien no está vive más que la llave de Stripe (la consulta la tomaría por «no contesta» y alertaría)
  ['tresDSecureEnTodos', CO, 'export const VERIFICAR_FUERA_MIN = 12 * 60;', 'export const VERIFICAR_FUERA_MIN = 2 * 1440;'],
  // … la base sin la clase 'plan' de verificación
  ['tresDSecureEnTodos', M43, "check (kind in ('en_sesion', 'renovacion', 'renta', 'plan'))", "check (kind in ('en_sesion', 'renovacion', 'renta'))"],
  // … la renta no abre la hoja con «un día más» (vuelve a mostrar «prueba con otra tarjeta»)
  ['tresDSecureEnTodos', UI9q, 'const pide = !x.ok && que === "dia" && V.pide(x, () => { setFlash(', 'const pide = false && V.pide(x, () => { setFlash('],
  // … o, al confirmar, vuelve a pedir «un día más» (con otra clave sería otro día cobrado)
  ['tresDSecureEnTodos', UI9q, 'setTimeout(() => setFlash(null), 3200); refrescar(router); });\n    if (que === "dia" && !red)', 'void hacer("dia", ok); });\n    if (que === "dia" && !red)'],
  // … o «Confirmar con mi banco» de «un día más» pide otro día en vez de abrir la hoja de ESA verificación
  ['tresDSecureEnTodos', UI9q, '(r.st === "out" && r.banco?.que === "dia") || ', ''],
  // … Super Admin › Transacciones no muestra la verificación del plan del Hogar
  ['tresDSecureEnTodos', W + 'app/admin/Transacciones.tsx', '"plan:pendiente": E2(', '"plan_pendiente": E2('],
  // … ni distingue «un día más» y los días tarde del cobro de la renta al recoger
  ['tresDSecureEnTodos', L + 'admin-tx.ts', "q.detail->>'que' in ('dia', 'tarde')), 'cobro') || ':'", "'x'), 'cobro') || ':'"],
  // 29 nov (LAUNCH 9q «La renovación del depósito de una renta no toma el candado de los cobros») · Como estaba: sin el candado de los cobros de la renta
  ['tresDSecureEnTodos', RR9q, "      await c.query(`select pg_advisory_xact_lock(hashtext('cobro-fuera:renta:' || $1))`, [x.renta]);\n", ''],
  // … o con la tarjeta que el flujo leyó antes (sin candado)
  ['tresDSecureEnTodos', RR9q, 'pm: pm!, cliente', 'pm: x.pm!, cliente'],
  // … o sin la renta tomada (el cambio de tarjeta y la renovación se cruzan)
  ['tresDSecureEnTodos', RR9q, 'select payment_method as pm from rentals where id = $1::bigint for update', 'select payment_method as pm from rentals where id = $1::bigint'],
  // … o sin decir de qué renta es (nunca toma el candado)
  ['tresDSecureEnTodos', RE, 'idem: `renta-renov-${p.id}`, renta: p.rid,', 'idem: `renta-renov-${p.id}`,'],
  // 29 nov (LAUNCH 9q «"Se termina solo en unos minutos" cuando el cobro de la renta está atascado») · Como estaba: la misma cadena siempre
  ['tresDSecureEnTodos', RE, 'if (antes === "camino") return caminoOtro(x.rid);', 'if (antes === "camino") return no(CAMINO_OTRO.es, CAMINO_OTRO.en);'],
  // … o «unos minutos» aunque el equipo ya tenga la alerta
  ['tresDSecureEnTodos', RE, 'const m = s?.revisa ? CAMINO_REVISA : s?.lento ? CAMINO_LENTO : CAMINO_OTRO;', 'const m = s?.lento ? CAMINO_LENTO : CAMINO_OTRO;'],
  // … o sin mirar la renovación del depósito atascada
  ['tresDSecureEnTodos', RE, "m.kind = 'hold_stuck' and m.subject_id = h.id::text", "false"],
  // 29 nov (LAUNCH 9q «Rentas: "no se cobró nada" al negocio que tocó aunque el depósito no se haya podido soltar») · Como estaba: «no se cobró nada» a ciegas
  ['tresDSecureEnTodos', RE, '  const n = nadaDe(dep);\n', '  const n = { es: "no se cobró nada", en: "nothing was charged" };\n'],
  // … trasRecoger sin decir lo que contestó Stripe al soltar el depósito
  ['tresDSecureEnTodos', RE, ' : null, dp);', ' : null);'],
  // … noConfirmoCobro tampoco
  ['tresDSecureEnTodos', RE, 'en: `did not confirm the rent charge with their bank · ${n.en}` }, dep);', 'en: `did not confirm the rent charge with their bank · ${n.en}` });'],
  // … nadaDe sin la retención que Stripe ya había cobrado
  ['tresDSecureEnTodos', RE, '  if (s.e === "cobrada") return {', '  if (s.e === "cobrada_no") return {'],
  // … ni con la que se devuelve sola (S-82)
  ['tresDSecureEnTodos', RE, '  if (s.e === "cobrada" && s.sola) return {', '  if (s.e === "cobrada_no" && s.sola) return {'],
  // … el aviso del barrido sin lo anotado del depósito
  ['tresDSecureEnTodos', RE, "case when c.hold_pi is not null then jsonb_build_object('fin', c.hold_end,", "case when false then jsonb_build_object('fin', c.hold_end,"],
  // 29 nov (LAUNCH 9q «Cobros fuera de sesión 0243: lo que dejó la revisión de Fable», 0245) · Como estaba: la verificación de quien no está se le pregunta a
  // Stripe en cada vuelta (sin la guardia de la mirada)
  ['tresDSecureEnTodos', CO, '  if (espaciada && V.mirada) return { e: "espera", secreto: null };\n', ''],
  // … o la marca solo cuando Stripe contesta que espera (la que no contesta vuelve en cada vuelta delante de las demás)
  ['tresDSecureEnTodos', CO, "  if (espaciada) await db().query(`update payment_actions set stripe_checked_at = now()", "  if (espaciada && s && ESPERA_BANCO.has(s.estado)) await db().query(`update payment_actions set stripe_checked_at = now()"],
  // … o la mirada sin su tope de minutos (verifCobro)
  ['tresDSecureEnTodos', CO, "coalesce(stripe_checked_at, created_at) > now() - make_interval(mins => $3::int) as mirada", "true as mirada"],
  // … el plan y los días tarde sin pedir que se espacie
  ['tresDSecureEnTodos', PL9q, '} }, !espera, true);', '} }, !espera);'],
  ['tresDSecureEnTodos', RE, '} }, forzar, que === "tarde");', '} }, forzar);'],
  // … barrerCobrosFuera toma las verificaciones vivas con lo de verdad (delante de los reintentos)
  ['tresDSecureEnTodos', CO, "        and not (${ESPERA_LARGA_SQL} and exists (select 1 from payment_actions pa where pa.base_idem = c.idem_key || '-cobro' and pa.status = 'pendiente' and pa.expires_at > now()))\n", ''],
  // … o las mira sin tope por vuelta
  ['tresDSecureEnTodos', CO, '{ clave: (x) => x.id, tandas: MIRAR_BANCO_TANDAS }', '{ clave: (x) => x.id }'],
  // … TOCA_PLAN vuelve a tomar el cobro de un plan que espera al banco
  ['tresDSecureEnTodos', PL9q, "and pa.status = 'pendiente' and pa.expires_at > now()))))", "and pa.status = 'pendiente' and false))))"],
  // … la que nace tarde va a la consulta y abre offsession_stuck con la verificación viva
  ['tresDSecureEnTodos', CO, ' and not ${VERIF_VIVA_SQL}\n', '\n'],
  ['tresDSecureEnTodos', CO, '  if (await verifViva(a.id)) return;\n', ''],
  // … el plan cambia la tarjeta sin el candado de sus cobros, o mientras espera al banco, o con un cobro en camino
  ['tresDSecureEnTodos', PL9q, "      await c.query(`select pg_advisory_xact_lock(hashtext('cobro-fuera:plan:' || $1))`, [s.id]);\n", ''],
  ['tresDSecureEnTodos', PL9q, '      if (ya.banco) return no(PLAN_BANCO.es, PLAN_BANCO.en);\n', ''],
  ['tresDSecureEnTodos', PL9q, '      if (ya.camino) { const m = ya.revisa ? PLAN_CAMINO_REVISA : ya.lento ? PLAN_CAMINO_LENTO : PLAN_CAMINO; return no(m.es, m.en); }\n', ''],
  // … la intención del plan sale con la tarjeta que cobrarPeriodo leyó antes, sin candado
  ['tresDSecureEnTodos', CO, '      : x.kind === "plan" ? (await k.query<{ pm: string | null }>(`select payment_method as pm from plan_subscriptions where id = $1::bigint`, [x.ref])).rows[0]?.pm ?? x.pm : x.pm;', '      : x.pm;'],
  // … el panel no dice que el cobro del mes espera al banco
  ['tresDSecureEnTodos', PL9q, "            exists (select 1 from payment_actions pa where pa.operation_id = s.operation_id and pa.kind = 'plan' and pa.status = 'pendiente' and pa.expires_at > now()) as banco", '            false as banco'],
  ['tresDSecureEnTodos', W + 'app/panel/Citas.tsx', 'x.banco ? E2("COBRO · ESPERA SU BANCO", "CHARGE · AWAITING THEIR BANK") : ', ''],
  // … cancelar el plan con el mes esperando al banco deja el intento abierto hasta la siguiente mirada (el cliente lo puede confirmar)
  ['tresDSecureEnTodos', PL9q, '    if (a) await terminarCobroPlan(a);\n', ''],
  // 29 nov (LAUNCH 9q «Cobros 0245: lo que dejó la revisión de Fable» (2)) · Como estaba: la marca de verificacionNueva antes del aviso (si se cortaba en medio,
  // el aviso no salía nunca), o sin mirar la marca (cada vuelta lo vuelve a intentar), o la segunda pasada sin las vivas que siguen sin su aviso (tardaba 15 min)
  ['tresDSecureEnTodos', CO, '    if (r === false) {\n', '    if (false) {\n'],
  ['tresDSecureEnTodos', CO, '      : (await c.query(`select 1 from notif_once where key = $1::text`, [marca])).rowCount) return false;', '      : (await c.query(`select 1 from notif_once where key = $1::text`, [marca])).rowCount) void 0;'],
  ['tresDSecureEnTodos', CO, '\n          and not ${AVISADA_SQL}\n', '\n'],
  ['tresDSecureEnTodos', CO, "else exists (select 1 from operation_events e where e.operation_id = c.operation_id and e.kind = 'verify_requested' and e.note->>'pi' = v.pi) end)`;", "else true end)`;"],
  // 29 nov (LAUNCH 9q «La renovación sola de un patrocinio», 0247) · Como estaba: la renovación sola de un patrocinio sin verificación (el banco que pide
  // autenticar es un «no» y el patrocinio termina)
  ['tresDSecureEnTodos', PT, 'const r = await CF.terminarCobro(a, undefined, { verif: { usuario: { id: x.payer, negocio: x.negocio, ciudad: x.ciudad }, base: `${a.idem}-cobro`, kind: "patrocinio", que: "patrocinio", minutos: CF.VERIFICAR_FUERA_MIN } });', 'const r = await CF.terminarCobro(a);'],
  ['tresDSecureEnTodos', CO, '        ...(o.verif && vk === "patrocinio" ? { usuario: o.verif.usuario, verif: { kind: vk, base: o.verif.base, que: o.verif.que, minutos: o.verif.minutos } } : {}) }).catch(() => caida);', ' }).catch(() => caida);'],
  ['tresDSecureEnTodos', PA, '      if (ya) return ya.status === "succeeded" ? { ok: true, id } : ya.status === "requires_action" ? pideBanco(id, secretoSim(id))', '      if (ya) return ya.status === "succeeded" ? { ok: true, id } : ya.status === "requires_action" ? { ok: false, codigo: "authentication_required", mensaje: VERIFICAR_MSG, pi: id, secreto: secretoSim(id) }'],
  // … o vuelve a la pasarela sin leer la verificación de la renovación, o le pregunta a Stripe en cada vuelta, o dice «no se confirmó a tiempo» de todo
  ['tresDSecureEnTodos', PT, '  const VC = await CF.verifCobro(a.idem);\n  if (VC) {', '  const VC = null as import("./cobro-fuera").VerifC | null;\n  if (VC) {'],
  ['tresDSecureEnTodos', PT, '}, !!x.forzar, true);', '}, !!x.forzar);'],
  ['tresDSecureEnTodos', PT, 'await CF.rechazarSinCobro(a.id, x.forzar === "no_sigue" ? "patrocinio_no_sigue" : x.forzar ? "patrocinio_no_renueva" : VC.st === "fallo" ? "patrocinio_banco_no" : "patrocinio_sin_verificar");', 'await CF.rechazarSinCobro(a.id, "patrocinio_sin_verificar");'],
  ['tresDSecureEnTodos', CO, " or c.kind in ('patrocinio_negocio', 'patrocinio_evento'))`;", ")`;"],
  ['tresDSecureEnTodos', CO, "kind in ('renta', 'plan', 'patrocinio') order by created_at desc limit 1", "kind in ('renta', 'plan') order by created_at desc limit 1"],
  // … la intención sin su período (la renovación en camino no guarda su puesto), o los puestos que no la cuentan
  ['tresDSecureEnTodos', PT, '...(x.periodo ? { desde: x.periodo.desde, hasta: x.periodo.hasta } : {})', '...{}'],
  ['tresDSecureEnTodos', 'packages/db/migrations/0247_patrocinio_renovacion_3ds.sql', "join public.offsession_charges q on q.kind = 'patrocinio_negocio'", "join public.offsession_charges q on q.kind = 'nada'"],
  ['tresDSecureEnTodos', 'packages/db/migrations/0247_patrocinio_renovacion_3ds.sql', "check (kind in ('en_sesion', 'renovacion', 'renta', 'plan', 'patrocinio'))", "check (kind in ('en_sesion', 'renovacion', 'renta', 'plan'))"],
  // … el aviso a otra persona que la que paga, o sin su llave
  ['tresDSecureEnTodos', PT, 'avisar(x.payer, kind === "evento"', 'avisar(x.negocio, kind === "evento"'],
  ['tresDSecureEnTodos', PT, ', unaVez: `pat_verify:${e.pi}` });', ' });'],
  // … el vencimiento termina el patrocinio cuando el banco pide confirmar (sin esperar con el aviso), o sin su período
  ['tresDSecureEnTodos', PT, '      if (!p.ok && p.espera) { await esperaRenovacion("negocio", { id, negocio: s.business_id, ciudad: s.city_id, payer: s.payer_user_id }, { ...p.espera, hasta: f.b }); return null; }\n', ''],
  ['tresDSecureEnTodos', L + 'patrocinio-evento.ts', 'const p = await cobrar({ ...cobro, periodo: { desde: f.a, hasta: f.b }, forzar: !s.auto_renew ? "apagada" : !e || !vivoEvt(e) ? "no_sigue" : false });', 'const p = await cobrar(cobro);'],
  // … la renovación sola cobra aunque el mismo ya tenga otro en esas fechas (cobrado y sin aplicar), o lo que la base no deja aplicar es un error en cada vuelta
  ['tresDSecureEnTodos', PT, '    if (otro?.n) motivo = YA_TIENE;\n', ''],
  ['tresDSecureEnTodos', L + 'patrocinio-evento.ts', '          if (!noCabe(er)) throw er;', '          if (!errorDePuestos(er)) throw er;'],
  // … el barrido de los patrocinios vuelve a tomar los que esperan al banco
  ['tresDSecureEnTodos', PT, ' and not ${RENOV_BANCO_SQL("patrocinio_negocio", "sponsorships")}', ''],
  // … o la de un patrocinio que terminó por tandas (negocio sin publicar) se queda esperando hasta la siguiente mirada
  ['tresDSecureEnTodos', PT, '    await B.cada(await renovSueltasEnEspera("patrocinio_negocio"), (x) => `renovación ${x.id}`, async (x) => { const a = await CF.intencion(x.id); if (a?.st === "pending") await terminarRenovacionSuelta(a); }); }', '    void 0; }'],
  // … la renovación que espera de un patrocinio vivo no la sigue nadie (el barrido de los cobros la toma y no hace nada)
  ['tresDSecureEnTodos', PT, '    if (ev) await (await import("./patrocinio-evento")).renovacionConsultadaEvt(a.ref); else await renovacionConsultada(a.ref);\n', ''],
  // … apagar «Renovar» o terminar el patrocinio la deja esperando (todavía la podrían confirmar)
  ['tresDSecureEnTodos', PT, '  if (!on) return { ok: true, ...(await renovEnEsperaDice(await cerrarRenovEnEspera("negocio", id))) };\n', ''],
  ['tresDSecureEnTodos', L + 'patrocinio-evento.ts', '  await cerrarRenovEnEspera("evento", id);\n', ''],
  // … se compra otro en las fechas que ya cubre la renovación en camino (dos cobros)
  ['tresDSecureEnTodos', PT, '      if (ren) return ren.banco ? no(RENOV_BANCO_COMPRA.es, RENOV_BANCO_COMPRA.en) : no(RENOV_CAMINO_COMPRA.es, RENOV_CAMINO_COMPRA.en);\n', ''],
  // … la hoja, el webhook o el vencimiento no la siguen
  ['tresDSecureEnTodos', VE, '    if (u.rowCount && a.kind === "patrocinio") await siguePat(pi);\n', ''],
  ['tresDSecureEnTodos', VE, '    if (x.kind === "patrocinio") { await siguePat(x.pi); if ((await fila(x.pi))?.status !== "pendiente") n++; return; }\n', ''],
  ['tresDSecureEnTodos', WH, '        if (a?.kind === "patrocinio") await (await import("@/lib/patrocinio")).trasVerificacionPat(String(o.id));\n', ''],
  // … el panel no lo dice (o «Confirmar con mi banco» no abre la hoja de ESA verificación), ni el del evento, ni el Super Admin
  ['tresDSecureEnTodos', W + 'app/panel/Patrocinio.tsx', 'onClick: () => c.nav(`/pago/verificar?pi=${encodeURIComponent(b.pi)}`)', 'onClick: () => c.go("pay", "patrocinio")'],
  ['tresDSecureEnTodos', W + 'app/panel/PatrocinioEvento.tsx', '      out.push(...renovBanco(c, { id: v.id, banco: v.banco }, tz, () => pevRenovarSolo(d.id, eventoId, v.id, false)));\n', ''],
  // 29 nov (revisión de Fable de 61f4aba (1)) · Como estaba: si el proceso se cortaba justo después de rechazar la renovación sin cobro, el vencimiento anotaba
  // otra intención y la cobraba (de negocio y de evento); o la última renovación rechazada no dice su motivo
  ['tresDSecureEnTodos', PT, '    const rechazo = camino ? null : await renovRechazada(c, "negocio", id);\n', '    const rechazo = null as Bi | null;\n'],
  ['tresDSecureEnTodos', L + 'patrocinio-evento.ts', '    const rechazo = camino ? null : await renovRechazada(c, "evento", id);\n', '    const rechazo = null as Bi | null;\n'],
  ['tresDSecureEnTodos', PT, 'return u?.st === "failed" ? motivoRechazo(u.err, kind) : null;', 'return null;'],
  ['tresDSecureEnTodos', PT, ' : err === "patrocinio_no_sigue" ? (kind === "evento" ? RENOV_EVT_NO_SIGUE : RENOV_NEG_NO_SIGUE) : null;', ' : null;'],
  // … el negocio o el evento que dejó de estar publicado dice «apagaste la renovación»
  ['tresDSecureEnTodos', PT, 'forzar: !s.auto_renew ? "apagada" : !s.b_on ? "no_sigue" : false });', 'forzar: !s.auto_renew || !s.b_on ? "apagada" : false });'],
  ['tresDSecureEnTodos', PT, 'return { ok: false, sinVerificar: true, msg: motivoRechazo(b?.err, x.kind) ?? RENOV_VENCIDA };', 'return { ok: false, sinVerificar: true, msg: RENOV_VENCIDA };'],
  // (2) … el aviso que no queda vuelve en cada vuelta (sin su turno), sin tope ni alerta, o sin contar el intento
  ['tresDSecureEnTodos', CO, 'if (t && (t.fin || !t.turno)) return false;', 'if (t && t.fin) return false;'],
  ['tresDSecureEnTodos', CO, '      if (ultimo) await alertaAviso(pi, t, false);\n', ''],
  ['tresDSecureEnTodos', CO, '${ultimo ? ", notice_unsent_at = now()" : ""}', ''],
  ['tresDSecureEnTodos', CO, 'notice_try_at is null or notice_try_at < now() - make_interval(mins => coalesce(($2::int[])[notice_tries], 0)) as turno', 'true as turno'],
  ['tresDSecureEnTodos', CO, '    if (sinObjeto && t) await alertaAviso(pi, t, true);\n', ''],
  ['tresDSecureEnTodos', PT, 'if (!d) return "sin_objeto" as const;', 'if (!d) return false;'],
  // … la pasada de los avisos sin su turno, sin tope, o delante de las que tocan por tiempo sin límite
  ['tresDSecureEnTodos', CO, "          and v.notice_unsent_at is null and (v.notice_try_at is null or v.notice_try_at < now() - make_interval(mins => coalesce(($2::int[])[v.notice_tries], 0)))\n", ''],
  ['tresDSecureEnTodos', CO, '(x) => `aviso ${x.kind} ${x.id}`, uno, { clave: (x) => x.id, tandas: 1 });', '(x) => `aviso ${x.kind} ${x.id}`, uno, { clave: (x) => x.id });'],
  ['tresDSecureEnTodos', CO, '  const restan = MIRAR_BANCO_TANDAS * 50 - avisadas;\n', '  const restan = MIRAR_BANCO_TANDAS * 50;\n'],
  ['tresDSecureEnTodos', CO, '      order by v.ult, c.id limit $3::int`', '      order by ${AVISADA_SQL}, v.ult, c.id limit $3::int`'],
  // … la base deja el contador a mano (sin su hora, de dos en dos, al nacer con intentos) o el disparador no mira al insertar
  ['tresDSecureEnTodos', PA_FN, "  if tg_op = 'INSERT' then new.notice_tries := 0; new.notice_try_at := null; new.notice_unsent_at := null; return new; end if;\n", "  if tg_op = 'INSERT' then return new; end if;\n"],
  ['tresDSecureEnTodos', PA_FN, '    if old.notice_unsent_at is not null or new.notice_tries is distinct from old.notice_tries + 1 then\n', '    if false then\n'],
  ['tresDSecureEnTodos', PA_TG, 'create trigger payment_actions_antes before insert or update or delete on payment_actions', 'create trigger payment_actions_antes before update or delete on payment_actions'],
  // … la alerta del aviso que no llegó no se cierra al cerrarse la verificación
  ['tresDSecureEnTodos', DA, "from payment_actions z where a.kind = 'notice_stuck' and left(a.subject_id, 9) = 'verifica:' and z.pi = substr(a.subject_id, 10)", "from payment_actions z where false"],
  // (3) … el barrido pausa un patrocinio de evento ya vencido con su renovación en camino, o la confirmada con el evento oculto es un error en cada vuelta
  ['tresDSecureEnTodos', L + 'patrocinio-evento.ts', "        and not exists (select 1 from offsession_charges q where q.kind = 'patrocinio_evento' and q.ref_id = s.id::text and q.status = 'pending')\n", ''],
  ['tresDSecureEnTodos', PT, '/_una_renovacion|patrocinio_evt_evento/', '/_una_renovacion/'],
  ['tresDSecureEnTodos', W + 'app/admin/Crecimiento.tsx', 'pendiente: E2("renovación del patrocinio: espera que quien lo pagó la confirme con su banco', 'pendiente: E2("renovación pendiente'],
];
const crear = [
  // (revisión de 21392bd) tresDSecureEnTodos: una migración posterior quita el disparador de 0241
  ['tresDSecureEnTodos', 'packages/db/migrations/0999_zz9n4_dicho.sql', 'begin;\ndrop trigger if exists offsession_charges_tarjeta_dicho on offsession_charges;\ncommit;\n'],
  // … o lo apaga sin encenderlo
  ['tresDSecureEnTodos', 'packages/db/migrations/0999_zz9n4_dicho.sql', 'begin;\nalter table offsession_charges disable trigger offsession_charges_tarjeta_dicho;\ncommit;\n'],
  // … o los apaga todos
  ['tresDSecureEnTodos', 'packages/db/migrations/0999_zz9n4_dicho.sql', 'begin;\nalter table offsession_charges disable trigger all;\nupdate offsession_charges set card_ask_biz_told = true;\ncommit;\n'],
  // tresDSecureEnTodos: un cobro nuevo con la persona en la app sin quien paga
  ['tresDSecureEnTodos', 'apps/web/lib/zz9n4.ts', 'import { pasarela } from "./pagos/pasarela";\nexport const x = () => pasarela.retener({ centavos: 100, comision: 0, destino: "acct_x", pm: "pm_x", idem: "zz9n4-x", meta: {} });\n'],
  // … un flujo nuevo que suelta el cobro cuando el banco pide verificar
  ['tresDSecureEnTodos', 'apps/web/lib/zz9n4b.ts', 'import { pasarela } from "./pagos/pasarela";\nexport async function x(ret: { estado: string; pi: string }) {\n  if (ret.estado === "accion") { await pasarela.liberar(ret.pi); return "otra tarjeta"; }\n}\n'],
];
let bien = 0, total = 0;
const correr = (g) => {
  try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${g}]`)) ?? ''; return [!!l, l]; }
};
const informe = (g, que, [falla, out]) => { total++; console.log(`  ${falla ? '✓' : '✗'} ${g} al revés (${que})${out ? ' → ' + out.trim().slice(0, 170) : ''}`); if (falla) bien++; };
for (const [g, f, a, b] of casos) {
  const ruta = path.join(R, f);
  if (!fs.existsSync(ruta)) { total++; console.log(`  ✗ ${g}: no existe ${f}`); continue; }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ ${g}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(g); } finally { fs.writeFileSync(ruta, orig); }
  informe(g, f.split('/').pop(), r);
}
for (const [g, f, c] of crear) {
  const ruta = path.join(R, f);
  fs.writeFileSync(ruta, c);
  let r; try { r = correr(g); } finally { fs.unlinkSync(ruta); }
  informe(g, `crear ${f.split('/').slice(-2).join('/')}`, r);
}
let limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
