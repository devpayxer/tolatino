// 9t4 (21 nov) · «Dinero por clase, 21 nov · lo que quedó» (LAUNCH, punto 4): los cobros con tarjeta guardada fuera de sesión (plan del Hogar cada mes,
// la renta al recoger, «un día más» y los días tarde, la renovación sola de un patrocinio) anotan su intención antes de la pasarela, como el cobro de
// Pro (din9t3). Contra la base de pruebas y con una pasarela de mentira (sin servidor), con los archivos REALES de apps/web (cobro-fuera, planes,
// rentas, patrocinio, cobros, dinero-alertas), transpilados con pruebas/lib/ts-servidor.cjs. La misma armazón que din9t, din9t2 y din9t3.
//   1. Plan: sin respuesta no es rechazo (ni fallo, ni reintento, ni aviso); el siguiente paso o el barrido lo termina con la MISMA llave; un «no» del
//      banco sí cuenta y el siguiente intento es otra llave; pasadas 23 h, la alerta y ningún cobro más; cancelado en camino: el cobro queda en el libro
//      y alerta (sin aplicarse); la base no deja dos cobros del mismo período ni dos en camino.
//   2. Renta: «La recogió» sin respuesta deja la renta apartada y el depósito retenido con la llave de la intención; otro toque o el barrido terminan
//      con las mismas llaves (un depósito, una renta); un «no» suelta el depósito; «un día más» terminado a la vez por el toque y el barrido = un cobro; los días tarde quedan en
//      camino y el barrido los cobra; un cobro en camino no deja cancelar ni vencer el apartado.
//   3. Patrocinio: la renovación sola sin respuesta no termina el patrocinio ni avisa; el siguiente barrido renueva con la misma llave (un cobro, un
//      renglón en el libro); un «no» termina con su motivo; lo que nunca salió se suelta; lo que salió de un patrocinio ya terminado alerta; 23 h, alerta.
//   4. 28 nov (LAUNCH 9q «Rentas 3-D Secure: dos detalles»). (B) El depósito retenido para una intención que se cerró: si el proceso se corta entre
//      rechazar el cobro de la renta (el cliente no lo confirmó con su banco) y soltar el depósito, el barrido lo suelta pasada la gracia, una vez (antes de
//      la gracia no lo toca; con el flujo a la vez, uno solo; quien llega después no lo suelta otra vez; si quien lo tomó se cortó, lo retoma pasada la
//      gracia desde la toma); nunca suelta un depósito que está en el libro de la renta; el de una renta cobrada cuando ya no estaba apartada también,
//      con su alerta sin aplicar una vez. (C) El intento que el banco frenó en un cobro que no ofrece verificar («Un día más», los días tarde, el plan del
//      Hogar, la renovación de un patrocinio) se suelta en Stripe, una vez.
//   5. 28 nov (LAUNCH 9q «el "cambia la tarjeta" de un cobro de renta no confirmado cuando el proceso se cortó», 0232). Lo de un «no» del banco al recoger
//      (card_failed, el aviso «cambia la tarjeta», el «no pasó» en la línea de tiempo y, si no tocó él, el aviso al negocio) se debe desde el rechazo
//      (card_ask, en su misma sentencia) y se aplica UNA vez: si el proceso se corta justo después de rechazar, el barrido lo aplica pasada la gracia (antes,
//      no); si se corta entre el «no pasó» y el aviso, manda solo lo que faltaba; dos barridos, dos a la vez, el flujo que llega tarde o dos «no» a la vez
//      sobre la misma intención: nada doble; la renta que se canceló, salió u otro cobro de ella va en camino: no se toca. La base no deja «se debe» fuera
//      del rechazo ni que lo aplicado vuelva atrás.
//      28 nov (0236, LAUNCH 9q «un aviso que falla siempre deja la tarea en rojo sin tope») · Con los avisos REALES: el aviso que no quedó una vez (avisar
//      dice false) sigue «marked» con su intento contado; el barrido lo reintenta pasada su espera (no en cada vuelta) y manda solo lo que faltaba, sin
//      repetir lo que ya quedó (su marca unaVez). El que no queda nunca: cada intento contado y espaciado y, gastados los reintentos, «unsent» con UNA
//      alerta hold_stuck tarjeta:<intención>; ya nadie lo reintenta y la tarea no sale roja por él. La base: «unsent» solo con el intento que lo cierra y final,
//      los intentos de uno en uno, su hora la pone ella. (Revisión de 6efa1e5) Dos a la vez sin que el aviso quede: un intento contado, no dos. El corte entre
//      la alerta y «unsent»: sigue «marked» con su alerta; el siguiente que no queda no abre otra y cierra; el que sí queda deja «done» y la alerta se cierra sola.
//      28 nov (0239, LAUNCH 9q «Las alertas de un aviso que no llegó…» y «si cerrar la alerta falla, solo queda en el registro») · La alerta es notice_stuck
//      («un aviso que no llegó», también en el aviso al equipo), nunca hold_stuck. Si cerrarla en el acto falla, el barrido de las alertas la cierra (la
//      intención está «done»), con la misma nota y una vez; la «unsent» no. cerrarAlertaSola no anota detrás de una «resuelta» del equipo que entró
//      mientras esperaba el candado. La base: una alerta por aviso con cualquiera de los dos tipos (la app anterior escribe hold_stuck; una resuelta de antes
//      de 0239 sigue siendo la suya; dos a la vez, una) y la migración 0239 movió solo las abiertas, sin romper (kind, subject_id) y sin tocar las demás.
//      29 nov (0241) · La prueba de 0236 en dos: el negocio que tocó y lo leyó en la respuesta (card_ask_biz_told: el reintento solo al cliente) y nadie se
//      lo dijo (el barrido le manda el suyo y lo reintenta).
//   6. 29 nov (LAUNCH 9q «dos detalles del "cambia la tarjeta"» y «el reintento desde el barrido le avisa al negocio aunque él tocó», 0241). (a) El cliente
//      que ya cambió la tarjeta mientras el cobro esperaba: ni card_failed ni «cambia la tarjeta»; el negocio lee que vuelva a tocar (en el flujo, desde el
//      barrido, en su reintento y en su alerta) y el toque siguiente cobra con la nueva; con dos transacciones: el cambio del cliente a la vez que se aplica
//      el «no» (pedirTarjeta espera la fila y ve la nueva) y al revés (rentaCliente espera la fila y avisa al negocio). (b) El depósito en camino que el
//      banco rechaza al reintentarlo el barrido: el aviso al negocio (la pasarela de mentira sabe dejar sin respuesta y rechazar una retención: planRet). (2)
//      El negocio que tocó no recibe otro aviso en el reintento; el barrido lee lo anotado con la intención tomada (dos transacciones). La base de 0241 y
//      la app anterior con ella. (Revisión de 21392bd) «Ya lo sabe» va con el conteo (si el conteo falla, no queda y el barrido avisa); «marked» con la renta
//      que ya no lo espera dice «nada»; la tarjeta no se cambia mientras un cobro de la renta espera al banco o va en camino, y una intención de renta sale
//      con la tarjeta que la renta tiene bajo el candado de sus cobros (dos transacciones, en los dos sentidos).
//   7. 29 nov (LAUNCH 9q «3-D Secure en los demás cobros fuera de sesión con cobrarFuera», «la renovación del depósito no toma el candado de los cobros»,
//      «"se termina solo en unos minutos" cuando el cobro está atascado» y «"no se cobró nada" al negocio aunque el depósito no se haya podido soltar»).
//      «Un día más» con el banco que pide autenticar abre la hoja en la app (la verificación a nombre del cliente; el mismo u otro toque la vuelve a abrir
//      sin volver a la pasarela; la tarjeta no se cambia mientras espera); confirmada, el día se aplica una vez aunque lleguen la hoja y el barrido a la vez;
//      vencida, no se cobró nada, una vez, y el mismo toque lo dice así. Los días tarde y el mes del plan del Hogar mandan el aviso con el enlace (una vez,
//      la verificación vive horas), el plan no cuenta un fallo mientras espera; confirmados, cobrados una vez; vencidos, su «no» una vez y dicho como pasó
//      (plan_sin_verificar, no plan_fallo). La renovación del depósito toma la renta y el candado de los cobros: con dos transacciones, sale con la tarjeta
//      que el cliente acaba de cambiar, y el cambio que llega mientras se anota la renovación no cambia nada. Quien encuentra otro cobro de la renta en
//      camino lee «unos minutos» solo dentro de la gracia, después «todavía no contesta» y, con la alerta del equipo, «lo revisa To'Latino». Y el negocio
//      que tocó «La recogió» lee lo que pasó con el depósito (soltado, todavía en su tarjeta, ya cobrado); desde el barrido, lo anotado.
//   9. 29 nov (LAUNCH 9q «Cobros fuera de sesión 0243: lo que dejó la revisión de Fable», «plan_fallo» y «el panel no dice que el cobro del mes espera al
//      banco», 0245). Con N planes y N días tarde esperando al banco del cliente, una vuelta del barrido (planes y cobros fuera) no le pregunta a Stripe por
//      ellos mientras los miró hace menos de MIRAR_BANCO_MIN, y después UNA vez por verificación (el plan ya no dos), con su marca; el cobro de verdad en
//      camino se termina en la misma vuelta; abrir el plan o el panel tampoco pregunta; la hoja, el webhook y el vencimiento siguen al instante; lo cobrado
//      sin hoja ni webhook lo encuentra la siguiente mirada. La verificación que nace tarde (su intención pasó de 23 h) no va a la consulta ni abre
//      offsession_stuck, y al vencer la cierra su flujo. El plan no cambia la tarjeta mientras el mes espera al banco o va en camino (los textos de la renta),
//      con dos transacciones en los dos sentidos (la intención sale con la tarjeta leída bajo el candado). El «no» del banco dice el día del reintento y, al
//      tercero, la pausa y qué hacer (plan_rechazo, no plan_fallo). El panel dice que el cobro del mes espera al banco.
//  11. 29 nov (LAUNCH 9q «La misma clase del corte (1) en el plan del Hogar» y «el negocio sin cuenta de cobro», 0249). Si el proceso se corta entre
//      rechazar la intención del mes y contar el fallo, el siguiente barrido del plan lo aplica ANTES de anotar otra (nunca cobra el mes en el acto) y
//      barrerCobrosFuera, pasada la gracia, lo de todos: una vez (tres a la vez, uno), con su aviso dicho como pasó; si el cliente ya cambió la tarjeta, se
//      salta y se cobra con la nueva. Los días tarde («sin cobrar», renglón y avisos) y «un día más» (renglón), igual. La base: fail_step solo con el
//      rechazo, después solo done o skipped. El negocio sin cuenta de cobro: el plan espera sin contar un fallo, sin visitas ni cobros, con sus avisos y
//      UNA alerta al equipo por negocio; el plan, el panel y el Super Admin lo dicen; con la cuenta, sigue solo y la alerta se cierra.
//      (Revisión de Fable de 7e9b28f, 0251) El aviso sale después de decidir con el plan tomado: si el cliente cambia la tarjeta mientras se aplica, no sale;
//      cortado entre confirmar y avisar, el barrido lo manda una vez (el «no» y la espera). TOCA_PLAN toma el plan que espera solo con una cuenta del modo de
//      la pasarela (lo mismo que cuentaDe).
//  12. 29 nov (LAUNCH 9q «0249: lo que queda» (1), 0253). El aviso de un «no» (lo aplicado) o de la espera del plan que no queda ya no se reintenta en cada
//      vuelta: cada intento contado y el siguiente en su turno (1, 5, 15, 30 y después cada 30 min); fuera de su turno no lo manda nadie (el barrido, el
//      flujo que llega tarde, abrir el plan, el barrido central de los planes); dos a la vez cuentan un intento; el último turno no pasa de las 24 h y ahí la
//      alerta notice_stuck de siempre, una vez. La base: los intentos de uno en uno, con su turno, solo mientras hay avisos debidos; avisos nuevos, de cero.
// Uso: DATABASE_URL=… node pruebas/e2e/din9t4.cjs   (por defecto lee la de $PRUEBAS_SECRETOS, como las demás pruebas)
const ENT = require('../lib/entorno.cjs'), { RAIZ } = ENT;
const { cargar } = require('../lib/ts-servidor.cjs');
const { completarPasarela } = require('../lib/pasarela-mentira.cjs');
const fs = require('fs'), path = require('path');
const { hoyCiudad } = require('../lib/hoy-ciudad.cjs');
const crypto = require('crypto');
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }

let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };

// ── Los módulos reales, con lo de afuera de mentira ──
const D = cargar('apps/web/lib/db.ts');
const avisados = [];
// 28 nov (0232) · Como avisos › avisar y avisarNegocio: dicen si quedó (true) y, con unaVez, la marca <unaVez>:<quien> va con el aviso: el reintento nunca
// lo repite (avisarNegocio la pone por dueño; aquí, por negocio). Se anota también lo que se pasó (ref) para contar los avisos de cada renta.
const marcas = new Set(), primera = (o, quien) => { if (!o?.unaVez) return true; const k = `${o.unaVez}:${quien}`; if (marcas.has(k)) return false; marcas.add(k); return true; };
// 0239 · avisarMuchos anota el aviso al equipo de dinero (din_alerta: qué alerta y su detalle) para mirar cómo se nombra.
const alEquipo = [];
// 29 nov (revisión de Fable de 7e9b28f, 0251) · NO_QUEDA: a quien esté aquí, el aviso no le queda (avisar dice false, sin anotar nada), como cuando el proceso se
// corta entre confirmar y avisar (sección 11).
// 29 nov (0253) · Y cada intento que no quedó, anotado (fallidos: [quien, plantilla, llave]): para contar cuántas veces se intenta un aviso (sección 12).
const NO_QUEDA = new Set(), fallidos = [];
const avisos = { avisar: async (u, t, v, o) => { if (NO_QUEDA.has(u)) { fallidos.push([u, t, o?.unaVez]); return false; } if (primera(o, u)) avisados.push(['u', u, t, v, o]); return true; }, avisarMuchos: async (us, t, v) => { alEquipo.push([t, v]); },
  avisarNegocio: async (b, t, v, o) => { if (NO_QUEDA.has(b)) { fallidos.push([b, t, o?.unaVez]); return false; } if (primera(o, b)) avisados.push(['b', b, t, v, o]); return true; } };
const alertas = cargar('apps/web/lib/dinero-alertas.ts', { './db': D, './avisos': avisos, './admin': { auditar: async () => undefined } });
// 28 nov (0236) · lib/avisos.ts REAL para el «cambia la tarjeta» que no quedó una vez: la marca unaVez (notif_once) y la fila del aviso (notifications) en la
// misma sentencia, de verdad. La base de verdad, salvo esa sentencia para quien esté en FALLA (la base no la anotó: avisar dice false, como cuando falla);
// sin push (ningún canal) y el SMS de mentira (lib/sms nunca lanza). Solo lo usa ese caso, y solo para su cliente y su negocio.
const FALLA = new Set();
const DF = { ...D, db: () => { const x = D.db(); return { query: (q, a) => (FALLA.has(a?.[0]) && /^\s*with k as \(insert into notif_once/.test(q) ? Promise.reject(new Error('la base no anotó el aviso')) : x.query(q, a)) }; } };
const avisosReal = cargar('apps/web/lib/avisos.ts', { './silencio': cargar('apps/web/lib/silencio.ts'), './solicitud-cerrada': cargar('apps/web/lib/solicitud-cerrada.ts', { './fotos-privadas': { DESTINO_VIVO: 'true' } }), './delicado': cargar('apps/web/lib/delicado.ts', { './db': DF }), './aviso-neutro': { neutroDe: async () => null }, './db': DF, './entorno': { MODO_SMS: 'pruebas' }, './sms': { enviarSms: async () => null },
  './push/cola': { canales: async () => [], destino: (u, app, can) => `t.user_id = ${u} and t.app = ${app} and t.provider = any(${can})`, encolar: async () => 0, estadoPushSql: () => `'no'` },
  './cifrado': { huella: (t) => crypto.createHash('sha256').update(String(t)).digest('hex'), cifrar: (t) => t }, './devolucion-cancelar': {} });
// La pasarela de mentira: una vez por llave (como Stripe con Idempotency-Key) y la cuenta de lo que salió de verdad. El plan es solo para las llaves de
// ESTA prueba (para): los barridos también terminan lo de otras corridas y no deben gastarlo.
// conf3 · Lo que esta mentira no modela lo contesta el simulador real (pruebas/lib/pasarela-mentira.cjs): el barrido recoge lo que otra prueba dejó.
const P = completarPasarela({
  modo: () => 'simulador', llamadas: 0, idems: [], plan: [], para: null, cargos: new Map(), holds: new Map(), liberados: new Set(),
  // 28 nov · Cada vez que se suelta algo (para contar «una vez») y los intentos que el banco frenó (el estado que contesta intento()).
  liberadas: [], abiertos: new Map(), ult3ds: null,
  // 28 nov (revisión) · Lo que contesta Stripe al soltar un intento que no suelta: { ok: false } (no contestó o no lo dejó) o { ok: false, cobrado } (ya lo cobró).
  noSuelta: new Map(),
  veces(pi) { return this.liberadas.filter((x) => x === pi).length; },
  paso(idem) { return this.plan.length && (!this.para || idem.startsWith(this.para)) ? this.plan.shift() : 'ok'; },
  cobro(x) {
    this.llamadas++; this.idems.push(x.idem); this.pms.push([x.idem, x.pm]);
    const paso = this.paso(x.idem);
    // 28 nov · El banco pide autenticar el cobro (como ···· 3184 en el sandbox, y Stripe en todo cobro): su intento queda esperando al banco.
    if (paso === '3ds') {
      const pi = `pi_fake_9t4a_${crypto.randomBytes(6).toString('hex')}`;
      this.abiertos.set(pi, 'requires_action'); this.ult3ds = pi;
      return { ok: false, codigo: 'authentication_required', pi, mensaje: { es: 'Tu banco pide una verificación extra. Prueba con otra tarjeta.', en: 'Your bank asks for an extra verification. Try another card.' } };
    }
    if (paso === 'red') return { ok: false, codigo: 'error', mensaje: { es: 'Tu banco no respondió.', en: 'No answer.' } };
    if (paso === 'no') return { ok: false, codigo: 'card_declined', mensaje: { es: 'Tu banco la rechazó.', en: 'Declined.' } };
    const ya = this.cargos.get(x.idem);
    if (ya && ya.n !== x.centavos) return { ok: false, codigo: 'idempotency_error', mensaje: { es: '', en: '' } };
    if (!ya) this.cargos.set(x.idem, { id: `pi_fake_9t4_${crypto.randomBytes(6).toString('hex')}`, n: x.centavos, destino: x.destino ?? null });
    if (paso === 'red-pero-hizo') return { ok: false, codigo: 'error', mensaje: { es: 'Tu banco no respondió.', en: 'No answer.' } };
    return { ok: true, id: this.cargos.get(x.idem).id, marca: 'visa', ultimos4: '4242' };
  },
  // 28 nov · Con quien paga y de qué es (la renta al recogerla), la verificación queda a su nombre como la deja pasarela › registrarAccion (payment_actions).
  // 29 nov · También de «un día más», los días tarde (kind renta, que) y el plan del Hogar (kind plan), con lo que vive (minutos; sin ellos, 15).
  async cobrarFuera(x) {
    const r = this.cobro(x);
    if (r.codigo !== 'authentication_required' || !x.usuario || !x.verif) return r;
    const kind = x.verif.kind ?? 'renta';
    const vence = (await D.db().query(`insert into payment_actions (pi, base_idem, idem, user_id, business_id, city_id, kind, amount_cents, pm, expires_at, operation_id)
      values ($1, $2, $3, $4::uuid, $5, $6, $10, $7, $8, now() + make_interval(mins => $11::int), $9::bigint) returning to_char(expires_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as vence`,
    [r.pi, x.verif.base, x.idem, x.usuario.id, x.usuario.negocio ?? null, x.usuario.ciudad ?? null, x.centavos, x.pm, x.verif.op, kind, x.verif.minutos ?? 15])).rows[0].vence;
    return { ...r, mensaje: { es: 'Tu banco pide confirmar que eres tú.', en: 'Your bank asks you to confirm it is you.' },
      verificar: { pi: r.pi, secreto: 'x', monto: x.centavos, pm: x.pm, vence, renovacion: false, ...(kind === 'renta' ? { renta: true, cobro: true } : {}), ...(x.verif.que ? { que: x.verif.que } : {}) } };
  },
  // 29 nov (0247) · La renovación sola de un patrocinio va con quien la paga (usuario y verif, kind 'patrocinio', sin operación): su verificación, como la
  // deja pasarela › cobrarDirecto (registrarAccion).
  async cobrarDirecto(x) {
    const r = this.cobro(x);
    if (r.codigo !== 'authentication_required' || !x.usuario || !x.verif) return r;
    const vence = (await D.db().query(`insert into payment_actions (pi, base_idem, idem, user_id, business_id, city_id, kind, amount_cents, pm, expires_at)
      values ($1, $2, $3, $4::uuid, $5, $6, $7, $8, $9, now() + make_interval(mins => $10::int)) returning to_char(expires_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as vence`,
    [r.pi, x.verif.base, x.idem, x.usuario.id, x.usuario.negocio ?? null, x.usuario.ciudad ?? null, x.verif.kind, x.centavos, x.pm, x.verif.minutos ?? 15])).rows[0].vence;
    return { ...r, secreto: 'x', verificar: { pi: r.pi, secreto: 'x', monto: x.centavos, pm: x.pm, vence, renovacion: false, ...(x.verif.que ? { que: x.verif.que } : {}) } };
  },
  // 29 nov (revisión de 0243 (1)) · Cada pregunta a Stripe por un intento (intentos: para contar cuántas veces se mira una verificación por vuelta).
  intentos: [],
  async intento(pi) { this.intentos.push(pi); const e = this.abiertos.get(pi); return e ? { estado: e, monto: 0, capturado: 0, secreto: null, marca: 'visa', ultimos4: '3184', huella: null } : null; },
  // 29 nov (LAUNCH 9q «dos detalles del "cambia la tarjeta"» (b)) · La retención del depósito también sabe quedar sin respuesta ('red': nada retenido, como
  // Stripe sin contestar) o recibir un «no» del banco ('no'), por su propio plan (planRet: solo las llaves de ESTA prueba, como plan); sin plan, retenida
  // como siempre. Y con qué tarjeta se pidió cada cosa (pms: [llave, tarjeta]), para ver que el toque siguiente va con la nueva.
  planRet: [], pms: [],
  async retener(x) {
    this.pms.push([x.idem, x.pm]);
    const paso = this.planRet.length && (!this.para || x.idem.startsWith(this.para)) ? this.planRet.shift() : 'ok';
    if (paso === 'red') return { ok: false, codigo: 'error', mensaje: { es: 'Tu banco no respondió.', en: 'No answer.' } };
    if (paso === 'no') return { ok: false, codigo: 'card_declined', mensaje: { es: 'Tu banco no dejó retener el depósito.', en: 'Your bank declined the deposit hold.' } };
    if (!this.holds.has(x.idem)) this.holds.set(x.idem, { pi: `pi_fake_9t4h_${crypto.randomBytes(6).toString('hex')}`, n: x.centavos });
    return { ok: true, pi: this.holds.get(x.idem).pi, estado: 'retenido', marca: 'visa', ultimos4: '4242' };
  },
  async liberar(pi) {
    this.liberadas.push(pi);
    if (this.noSuelta.has(pi)) return this.noSuelta.get(pi);
    this.liberados.add(pi); if (this.abiertos.get(pi) === 'requires_action') this.abiertos.set(pi, 'canceled'); return { ok: true };
  },
  cliente: async () => null,
  // 9t5 · La consulta a la pasarela (lo de más de 23 h): aquí no contesta; lo que hace con cada respuesta lo prueba din9t5.
  buscarCobro: async () => ({ ok: false }),
  // 28 nov · Y la de una devolución, tampoco: barrerPatrocinios le pregunta por las devoluciones de patrocinios de OTRAS corridas que pasaron de 23 h en la
  // base compartida (sin esto, «buscarDevolucion is not a function» dejaba roja la sección 3 en cuanto una cumplía las 23 h). Como din9t.
  buscarDevolucion: async () => ({ ok: false }),
  cobrosCon(pref) { return [...this.cargos.keys()].filter((k) => k.startsWith(pref)).length; },
  holdsCon(pref) { return [...this.holds.keys()].filter((k) => k.startsWith(pref)).length; },
}, D);
const MESES = {}; // el mes del plan sigue a su cobro (plan-meses › mesSegunPago): se llena al cargar planes
const cobros = cargar('apps/web/lib/cobros.ts', { './plan-meses': MESES, './correo/recibos': { reciboPedido: async () => undefined }, './pedido-sin-cobro': { decirSinCobro: async () => true }, './cobro-queda': cargar('apps/web/lib/cobro-queda.ts'), './db': D, './pagos/pasarela': { pasarela: P }, './vista-equipo': { soloLectura: () => false }, './avisos': avisos, './dinero-alertas': alertas,
  './soporte-equipo': {}, './soporte': { avisarCaso: async () => undefined } });
const PL = {}, RE = {}, PA = {}, RR = {};
const K = cargar('apps/web/lib/consulta-pasarela.ts', { './db': D, './cobros': cobros, './pagos/pasarela': { pasarela: P }, './dinero-alertas': alertas });
const CF = cargar('apps/web/lib/cobro-fuera.ts', { './db': D, './avisos': avisos, './cobros': cobros, './pagos/pasarela': { pasarela: P }, './dinero-alertas': alertas, './planes': PL, './rentas': RE, './patrocinio': PA,
  './patrocinio-evento': {}, './consulta-pasarela': K });
Object.assign(PL, cargar('apps/web/lib/planes.ts', { './plan-cobro-texto': cargar('apps/web/lib/plan-cobro-texto.ts', { './zona': cargar('apps/web/lib/zona.ts', {}) }), './cita-razones': cargar('apps/web/lib/cita-razones.ts', {}), './plan-meses': Object.assign(MESES, cargar('apps/web/lib/plan-meses.ts', { './planes': PL, './plan-parada': cargar('apps/web/lib/plan-parada.ts', {}) })), './plan-botones': { reponerCalladas: async () => [], botonesDelPlan: async () => null }, './monto-visto': cargar('apps/web/lib/monto-visto.ts'), './partes-vivas': cargar('apps/web/lib/partes-vivas.ts', { './db': D }), './visible-publico': cargar('apps/web/lib/visible-publico.ts'), './dias-especiales': { cerradoElDia: () => false, diasEspeciales: async () => [] }, './fecha-local': { hoyEn: (z, d) => hoyCiudad(z, d) },
  './db': D, './cobros': cobros, './pagos/pasarela': { pasarela: P }, './cobro-fuera': CF, './avisos': avisos, './dinero-alertas': alertas }));
// 29 nov · esCobroRenta: trasVerificacionRenta (la hoja, el webhook) la usa para saber de qué cobro es la verificación (sección 7).
Object.assign(RE, cargar('apps/web/lib/rentas.ts', { './visto-colas': cargar('apps/web/lib/visto-colas.ts'), './formas-lugar': cargar('apps/web/lib/formas-lugar.ts', { './formas-lugar-comun': cargar('apps/web/lib/formas-lugar-comun.ts'), './db': D }), './formas-lugar-comun': cargar('apps/web/lib/formas-lugar-comun.ts'), './silencio': cargar('apps/web/lib/silencio.ts'), './ya-es-hora': cargar('apps/web/lib/ya-es-hora.ts', { './db': D, './evento-privado-comun': cargar('apps/web/lib/evento-privado-comun.ts') }), './monto-visto': cargar('apps/web/lib/monto-visto.ts'), './partes-vivas': cargar('apps/web/lib/partes-vivas.ts', { './db': D }), './visible-publico': cargar('apps/web/lib/visible-publico.ts'), './dias-especiales': { diasEspeciales: async () => [], rangosDia: () => [] }, './db': D, './cobros': cobros, './pagos/pasarela': { pasarela: P, esCobroRenta: (b) => b.endsWith('-cobro') }, './pagos/verificacion': { pideVerificar: () => null },
  './cobro-fuera': CF, './avisos': avisos, './renovar-retencion': RR, './consulta-pasarela': K, './dinero-alertas': alertas }));
// 9t6 · barrerRentas renueva el depósito por lib/renovar-retencion.ts (y pregunta con lib/consulta-pasarela.ts): los módulos reales.
Object.assign(RR, cargar('apps/web/lib/renovar-retencion.ts', { './db': D, './cobros': cobros, './pagos/pasarela': { pasarela: P }, './cobro-fuera': CF, './consulta-pasarela': K, './dinero-alertas': alertas, './rentas': RE, './estimados': {} }));
Object.assign(PA, cargar('apps/web/lib/patrocinio.ts', { './monto-visto': cargar('apps/web/lib/monto-visto.ts', {}), './partes-vivas': cargar('apps/web/lib/partes-vivas.ts', { './db': D }), './config': { valores: async () => ({ patrocinio_semana_cents: 1500, patrocinio_mes_cents: 4500, patrocinio_puestos: 6, patrocinio_dias_adelante: 30 }) },
  './db': D, './cobros': cobros, './pagos/pasarela': { pasarela: P }, './categoria': {}, './dinero-alertas': alertas, './avisos': avisos, './cobro-fuera': CF, './consulta-pasarela': K }));

const db = D.db();
const q1 = async (s, v = []) => (await db.query(s, v)).rows[0];
// 21 nov · Teléfonos de prueba SIEMPRE 570-555 (el repo es público) y con sus 10 dígitos. Antes salían de la hora: números que pueden ser de
// alguien y, donde pasaban por Number(), uno de cada diez con un dígito de menos (users_phone_check; din9t4 roja en el CI 44884103116).
const { esFijo } = require('../lib/telefonos-fijos.cjs');
// 29 nov · el generador vive en telefono-libre.cjs (con el aviso al pasar del 90 % ocupado y la orden que recrea la base local).
const telNuevo = () => require('../lib/telefono-libre.cjs').telNuevo(q1);
const n1 = async (s, v = []) => Number((await q1(s, v)).n);
// Lo que la app nunca escribe así (filas «de otro día»): con los triggers apagados en ESTA conexión y vueltos a encender antes de soltarla.
async function crudo(fn) {
  const k = await db.connect();
  try { await k.query('set session_replication_role = replica'); return await fn(k); } finally { await k.query('set session_replication_role = default').catch(() => undefined); k.release(); }
}
const alertasDe = (kind, sujeto) => n1(`select count(*)::int as n from money_alerts where kind = $1 and subject_id = $2`, [kind, sujeto]);
const intenciones = (kind, ref) => db.query(`select status as st, idem_key as k, attempts::int as n, purpose as para, sent_at is not null as mandada, hold_pi as hold from offsession_charges where kind = $1 and ref_id = $2 order by id`, [kind, String(ref)]).then((r) => r.rows);
const atrasar = (kind, ref, min) => crudo((k) => k.query(`update offsession_charges set created_at = created_at - make_interval(mins => $3::int) where kind = $1 and ref_id = $2 and status = 'pending'`, [kind, String(ref), min]));
const avisosDe = (tpl) => avisados.filter((a) => a[2] === tpl);
async function datos(cat = 'NEG-HOGAR') {
  const u = (await q1(`insert into users (phone, first_name, last_name) values ($1, 'Prueba', 'Fuera') returning id::text`, [await telNuevo()])).id;
  const b = (await q1(`insert into businesses (id, city_id, category_id, name) values ($1, 'hzl', $2, 'Prueba 9t4') returning id`, [`p9w-${crypto.randomBytes(4).toString('hex')}`, cat])).id;
  await db.query(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, $2, 'enabled', true, true, true)`, [b, `acct_sim_9t4_${b}`]);
  return { u, b, pm: `pm_sim_visa_4242_${crypto.randomBytes(4).toString('hex')}` };
}
const hoy = async () => (await q1(`select (now() at time zone 'America/New_York')::date::text as h`)).h;

// Un plan del Hogar de $149 que cobra hoy (sin visitas: next_visit_on nulo).
async function plan(X) {
  const it = (await q1(`insert into items (business_id, name, price_cents, svc_kind, sell, status) values ($1, '{"es":"Plan 9t4","en":"Plan 9t4"}'::jsonb, 14900, 'plan', true, 'live') returning id::text`, [X.b])).id;
  const num = `PL-9${String(Date.now()).slice(-6)}${crypto.randomInt(100)}`;
  const op = (await q1(`insert into operations (number, kind, city_id, business_id, user_id, status, details, subtotal_cents, total_cents, pay_mode, client_key) values ($1, 'plan', 'hzl', $2, $3, 'confirmed', '{"svc":{"es":"Plan 9t4","en":"Plan 9t4"}}'::jsonb, 14900, 14900, 'app', gen_random_uuid()) returning id::text`,
    [num, X.b, X.u])).id;
  const h = await hoy();
  const id = (await q1(`insert into plan_subscriptions (operation_id, business_id, user_id, city_id, item_id, price_cents, dow, nth, window_m, charge_day, first_visit_on, next_visit_on, next_charge_on, payment_method)
                         values ($1::bigint, $2, $3, 'hzl', $4::bigint, 14900, 2, 2, 540, 5, $5::date, null, $5::date, $6) returning id::text`, [op, X.b, X.u, it, h, X.pm])).id;
  return { id, num, op, idem0: `plan-${id}-${h}-i0`, pref: `plan-${id}-` };
}
const sub = (id) => q1(`select status as st, fail_count::int as fails, retry_on::text as retry, next_charge_on::text as next, charges_ok::int as cobros from plan_subscriptions where id = $1::bigint`, [id]);
const pagosDe = (op, kind) => n1(`select count(*)::int as n from payments where operation_id = $1::bigint and ($2::text is null or kind = $2)`, [op, kind ?? null]);

// Una renta de $25 al día por 2 días ($50) con depósito de $50, apartada para hoy (o ya fuera, con su día de devolver).
async function renta(X, o = {}) {
  const it = (await q1(`insert into items (business_id, module, name, price_cents, deposit_cents, stock_mode, stock_left, sell, status) values ($1, 'renta', '{"es":"Taladro 9t4","en":"Drill 9t4"}'::jsonb, 2500, $2, 'qty', 5, true, 'live') returning id::text`,
    [X.b, o.dep ?? 5000])).id;
  const num = `T-9${String(Date.now()).slice(-6)}${crypto.randomInt(100)}`;
  const h = await hoy();
  const op = (await q1(`insert into operations (number, kind, city_id, business_id, user_id, status, details, subtotal_cents, total_cents, deposit_cents, pay_mode, client_key) values ($1, 'rental', 'hzl', $2, $3, 'confirmed', '{}'::jsonb, 5000, 5000, $4, 'app', gen_random_uuid()) returning id::text`,
    [num, X.b, X.u, o.dep ?? 5000])).id;
  const rid = (await q1(`insert into rentals (operation_id, business_id, user_id, city_id, item_id, item_name, price_cents, deposit_cents, days, rent_cents, pick_on, due_on, expires_at, payment_method, status, out_at)
                          values ($1::bigint, $2, $3, 'hzl', $4::bigint, '{"es":"Taladro 9t4","en":"Drill 9t4"}'::jsonb, 2500, $5, 2, 5000, $6::date, $6::date + $8::int, now() + interval '2 days', $7, $9, $10) returning id::text`,
    [op, X.b, X.u, it, o.dep ?? 5000, h, X.pm, o.due ?? 2, o.st ?? 'held', o.st === 'out' ? new Date().toISOString() : null])).id;
  return { rid, num, op, pref: `renta-${rid}-` };
}
const rnt = (rid) => q1(`select status as st, days::int as dias, card_failed as cf, late_cents::int as late from rentals where id = $1::bigint`, [rid]);

(async () => {
  const X = await datos();

  console.log('1 · Plan del Hogar: la intención antes de la pasarela');
  {
    // Sin respuesta (nada salió): no es un rechazo.
    const L = await plan(X);
    P.para = L.pref; P.plan = ['red'];
    await PL.barrerPlanes({ numero: L.num });
    let s = await sub(L.id), I = await intenciones('plan', L.id);
    ok(s.st === 'active' && s.fails === 0 && s.retry === null && s.cobros === 0 && I.length === 1 && I[0].st === 'pending' && I[0].n === 1 && I[0].mandada,
      `sin respuesta: el plan no cambia (sin fallo ni reintento) y la intención queda en camino (${s.st}, ${s.fails}, ${I.map((x) => x.st)})`);
    ok(![...avisosDe('plan_fallo'), ...avisosDe('plan_rechazo')].some((a) => a[1] === X.u), 'y a la persona no le llega «tu banco rechazó el cobro»');
    await PL.barrerPlanes({ numero: L.num });
    s = await sub(L.id); I = await intenciones('plan', L.id);
    ok(I.length === 1 && I[0].st === 'done' && P.cobrosCon(L.pref) === 1 && P.cargos.has(L.idem0) && s.cobros === 1 && s.next > await hoy() && await pagosDe(L.op, 'plan') === 1,
      `el siguiente paso la termina con la MISMA llave: un cobro, un pago, el período avanza (${s.next})`);
    await PL.barrerPlanes({ numero: L.num });
    ok(P.cobrosCon(L.pref) === 1 && await pagosDe(L.op, 'plan') === 1, 'mirar otra vez no cobra dos veces');
  }
  {
    // Stripe cobró pero la respuesta se perdió; lo termina el barrido de los cobros (la persona no abrió el plan).
    const L = await plan(X);
    P.para = L.pref; P.plan = ['red-pero-hizo'];
    await PL.barrerPlanes({ numero: L.num });
    ok((await sub(L.id)).cobros === 0 && await pagosDe(L.op) === 0, 'cobró pero no contestó: todavía nada en el libro ni en el plan');
    await atrasar('plan', L.id, 3);
    await CF.barrerCobrosFuera(); await CF.barrerCobrosFuera();
    const s = await sub(L.id), I = await intenciones('plan', L.id);
    ok(I.length === 1 && I[0].st === 'done' && P.cobrosCon(L.pref) === 1 && s.cobros === 1 && await pagosDe(L.op, 'plan') === 1 && avisosDe('plan_cobro').filter((a) => a[1] === X.u).length >= 1,
      `el barrido de los cobros la termina con su llave: un cobro, un pago, «cobro de tu plan» (${I.map((x) => x.st)})`);
  }
  {
    // Un «no» del banco: fallo, reintento a los 2 días; el siguiente intento es OTRA intención con otra llave.
    const L = await plan(X);
    P.para = L.pref; P.plan = ['no'];
    await PL.barrerPlanes({ numero: L.num });
    let s = await sub(L.id), I = await intenciones('plan', L.id);
    ok(s.fails === 1 && s.retry !== null && I.length === 1 && I[0].st === 'failed' && P.cobrosCon(L.pref) === 0, `el banco dice que no: fallo 1, reintento en 2 días, intención rechazada (${s.fails}, ${s.retry})`);
    await db.query(`update plan_subscriptions set retry_on = (now() at time zone 'America/New_York')::date where id = $1::bigint`, [L.id]);
    await PL.barrerPlanes({ numero: L.num });
    s = await sub(L.id); I = await intenciones('plan', L.id);
    ok(I.length === 2 && I[1].st === 'done' && I[1].k.endsWith('-i1') && I[0].k !== I[1].k && P.cobrosCon(L.pref) === 1 && s.fails === 0 && s.cobros === 1, `el reintento va con otra llave (${I.map((x) => x.k.split('-').pop())}) y cobra una vez`);
  }
  {
    // En camino y la persona cancela: el cobro que salió queda en el libro y se devuelve solo, entero y una vez (Seguridad · S-117, 25 dic); el plan sigue cancelado.
    const L = await plan(X);
    P.para = L.pref; P.plan = ['red-pero-hizo'];
    await PL.barrerPlanes({ numero: L.num });
    await db.query(`update plan_subscriptions set status = 'cancelled', cancelled_at = now(), next_charge_on = null where id = $1::bigint`, [L.id]);
    await atrasar('plan', L.id, 3);
    await CF.barrerCobrosFuera(); await CF.barrerCobrosFuera();
    const s = await sub(L.id), I = await intenciones('plan', L.id);
    ok(s.st === 'cancelled' && s.cobros === 0 && I[0].st === 'done' && P.cobrosCon(L.pref) === 1 && await pagosDe(L.op, 'plan') === 1, `cancelado en camino: el plan sigue cancelado, el cobro que salió está en el libro (${s.st}, ${I[0].st})`);
    const dv = (await db.query(`select p.amount_cents as a, p.refunded_cents as r, g.id::text as g, g.status as st, g.amount_cents as m from payments p left join refunds g on g.payment_id = p.id where p.operation_id = $1::bigint and p.kind = 'plan'`, [L.op])).rows;
    // La pasarela de esta prueba no sabe devolver: la devolución se anota sola, entera y una vez, y como no pudo salir lo sabe el equipo. La que sí sale: plan-cobro-tarde.
    ok(dv.length === 1 && dv[0].a > 0 && dv[0].m === dv[0].a && dv[0].st === 'failed' && dv[0].r === 0 && await alertasDe('refund_stuck', dv[0].g) === 1 && await alertasDe('offsession_unapplied', L.idem0) === 0, `la devolución se pide sola, entera y una vez; si no puede salir, UNA alerta refund_stuck (${JSON.stringify(dv)})`);
    // Anotada y nunca mandada, y el plan se pausó: se suelta sin preguntar a Stripe.
    const L2 = await plan(X);
    await db.query(`insert into offsession_charges (kind, ref_id, purpose, operation_id, business_id, city_id, payer_user_id, amount_cents, fee_cents, destination, pm, idem_key, detail)
                    values ('plan', $1, $2, $3::bigint, $4, 'hzl', $5::uuid, 14900, 1192, $6, $7, $8, $9::jsonb)`,
      [L2.id, `periodo-${await hoy()}`, L2.op, X.b, X.u, `acct_sim_9t4_${X.b}`, X.pm, L2.idem0, JSON.stringify({ next: await hoy(), day: 5 })]);
    await db.query(`update plan_subscriptions set status = 'paused' where id = $1::bigint`, [L2.id]);
    await atrasar('plan', L2.id, 3);
    await CF.barrerCobrosFuera();
    const I2 = await intenciones('plan', L2.id);
    ok(I2[0].st === 'failed' && !P.idems.some((k) => k.startsWith(L2.pref)) && !P.cargos.has(L2.idem0), `nunca mandada y el plan ya no la espera: se suelta sin llamar a Stripe (${I2[0].st})`);
  }
  {
    // Pasadas 23 h sin respuesta: no se cobra otra vez, alerta una vez, y el plan no se da por fallido.
    const L = await plan(X), h = await hoy();
    await crudo((k) => k.query(`insert into offsession_charges (kind, ref_id, purpose, operation_id, business_id, city_id, payer_user_id, amount_cents, fee_cents, destination, pm, idem_key, detail, status, sent_at, attempts, last_error, created_at)
                                values ('plan', $1, $2, $3::bigint, $4, 'hzl', $5::uuid, 14900, 1192, $6, $7, $8, $9::jsonb, 'pending', now() - interval '24 hours', 3, 'error', now() - interval '24 hours')`,
      [L.id, `periodo-${h}`, L.op, X.b, X.u, `acct_sim_9t4_${X.b}`, X.pm, L.idem0, JSON.stringify({ next: h, day: 5 })]));
    await PL.barrerPlanes({ numero: L.num }); await PL.barrerPlanes({ numero: L.num }); await CF.barrerCobrosFuera();
    const s = await sub(L.id);
    ok(P.cobrosCon(L.pref) === 0, 'un cobro del plan de hace 24 h sin respuesta no vuelve a Stripe (ni el barrido del plan ni el de los cobros)');
    ok(await alertasDe('offsession_stuck', L.idem0) === 1, 'el equipo de dinero recibe UNA alerta offsession_stuck');
    ok(s.st === 'active' && s.fails === 0 && s.cobros === 0, `y no cuenta como rechazo: el plan no cambia (${s.st}, ${s.fails})`);
    let dup = null;
    try { await db.query(`insert into offsession_charges (kind, ref_id, purpose, business_id, payer_user_id, amount_cents, pm, idem_key) values ('plan', $1, 'periodo-x', $2, $3::uuid, 100, $4, $5)`, [L.id, X.b, X.u, X.pm, `${L.idem0}-otra`]); } catch (e) { dup = e.message; }
    ok(!!dup && /offsession_charges_una_en_camino/.test(dup), 'la base no deja anotar otro cobro de ese plan mientras uno sigue en camino');
    const f = (await alertas.alertasDinero({ id: X.u, role: 'admin', cities: [] }, false, null, 200)).filas.find((a) => a.kind === 'offsession_stuck' && a.sujeto === L.idem0);
    ok(f && f.aMano === false && /sin respuesta de Stripe en 23 h/.test(f.detalle.es), 'la alerta es informativa y dice que no se cobra otra vez');
  }
  {
    // La base: un solo cobro hecho por plan y período.
    const L = await plan(X);
    await PL.barrerPlanes({ numero: L.num });
    const h = await hoy();
    let dup = null;
    try {
      await crudo((k) => k.query(`insert into offsession_charges (kind, ref_id, purpose, business_id, payer_user_id, amount_cents, pm, idem_key, status, stripe_pi, sent_at) values ('plan', $1, $2, $3, $4::uuid, 100, $5, $6, 'done', 'pi_x', now())`,
        [L.id, `periodo-${h}`, X.b, X.u, X.pm, `${L.idem0}-dos`]));
    } catch (e) { dup = e.message; }
    ok(!!dup && /offsession_charges_un_cobro_por_proposito/.test(dup), 'la base no deja dos cobros hechos del mismo período');
    let borra = null; try { await db.query(`delete from offsession_charges where idem_key = $1`, [L.idem0]); } catch (e) { borra = e.message; }
    ok(!!borra && /no se borra/.test(borra), 'un cobro fuera de sesión no se borra (estados)');
  }

  console.log('2 · Renta: al recoger, un día más y los días tarde');
  const R = await datos('NEG-HOGAR');
  {
    // «La recogió» sin respuesta de Stripe en la renta: sigue apartada, el depósito retenido con la llave de la intención; otro toque termina con las mismas.
    const T = await renta(R);
    P.para = T.pref; P.plan = ['red'];
    const r1 = await RE.rentaNegocio(R.b, T.num, { que: 'recogio' }, R.u, (c) => c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id) values ('user', $1, 'renta.recogio', 'business', $2)`, [R.u, T.num]));
    let x = await rnt(T.rid), I = await intenciones('renta', T.rid);
    ok(!r1.ok && /quedó en camino/.test(r1.msg.es) && /no lo repitas/.test(r1.msg.es) && /on its way/.test(r1.msg.en), `el negocio lee «quedó en camino, no lo repitas» («${r1.ok ? '' : r1.msg.es}»)`);
    ok(x.st === 'held' && !x.cf && I.length === 1 && I[0].st === 'pending' && I[0].mandada && !!I[0].hold && await pagosDe(T.op) === 0, `la renta sigue apartada (no es «la tarjeta no pasó»), la intención en camino con su depósito (${x.st}, ${x.cf})`);
    ok(await n1(`select count(*)::int as n from audit_entries where action = 'renta.recogio' and target_id = $1`, [T.num]) === 1, 'la auditoría de quien tocó entró con la intención');
    const r2 = await RE.rentaNegocio(R.b, T.num, { que: 'recogio' }, R.u, (c) => c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id) values ('user', $1, 'renta.recogio', 'business', $2)`, [R.u, T.num]));
    x = await rnt(T.rid); I = await intenciones('renta', T.rid);
    ok(r2.ok && x.st === 'out' && I.length === 1 && I[0].st === 'done' && P.cobrosCon(T.pref) === 1 && P.holdsCon(T.pref) === 1, `otro toque termina ESA intención: la tiene, una renta cobrada, un depósito (${x.st})`);
    ok(await pagosDe(T.op, 'rental') === 1 && await pagosDe(T.op, 'security') === 1 && await n1(`select count(*)::int as n from audit_entries where action = 'renta.recogio' and target_id = $1`, [T.num]) === 1,
      'en el libro: una renta y un depósito; sin otra auditoría');
  }
  {
    // Un «no» del banco en la renta: se suelta el depósito, «cambia la tarjeta»; el siguiente toque es otra intención (otra llave).
    const T = await renta(R);
    P.para = T.pref; P.plan = ['no'];
    const r1 = await RE.rentaNegocio(R.b, T.num, { que: 'recogio' }, R.u);
    let x = await rnt(T.rid), I = await intenciones('renta', T.rid);
    const hold = P.holds.get(`${I[0].k}-dep`);
    ok(!r1.ok && /no pasó: no se cobró nada/.test(r1.msg.es) && x.st === 'held' && x.cf && I[0].st === 'failed' && hold && P.liberados.has(hold.pi), `el banco dice que no: nada cobrado, el depósito se suelta, «cambia la tarjeta» (${x.cf})`);
    const r2 = await RE.rentaNegocio(R.b, T.num, { que: 'recogio' }, R.u);
    x = await rnt(T.rid); I = await intenciones('renta', T.rid);
    ok(r2.ok && x.st === 'out' && I.length === 2 && I[1].k.endsWith('-i1') && P.cobrosCon(T.pref) === 1, `el siguiente toque es otra intención con otra llave y cobra (${I.map((y) => y.st)})`);
  }
  {
    // Cobró pero no contestó y el negocio no volvió a tocar: el barrido la termina (y le avisa al negocio). Mientras va en camino no se cancela ni vence.
    const T = await renta(R);
    P.para = T.pref; P.plan = ['red-pero-hizo'];
    await RE.rentaNegocio(R.b, T.num, { que: 'recogio' }, R.u);
    const c1 = await RE.rentaCliente(R.u, T.num, 'cancelar');
    const c2 = await RE.rentaNegocio(R.b, T.num, { que: 'cancelar' }, R.u);
    await db.query(`update rentals set expires_at = now() - interval '1 minute' where id = $1::bigint`, [T.rid]);
    await RE.barrerRentas({ numero: T.num });
    ok(!c1.ok && !c2.ok && /en camino/.test(c1.msg.es) && (await rnt(T.rid)).st === 'held', `con un cobro en camino no se cancela ni vence el apartado («${c1.ok ? '' : c1.msg.es}»)`);
    await atrasar('renta', T.rid, 3);
    await CF.barrerCobrosFuera(); await CF.barrerCobrosFuera();
    const x = await rnt(T.rid), I = await intenciones('renta', T.rid);
    ok(x.st === 'out' && I[0].st === 'done' && P.cobrosCon(T.pref) === 1 && P.holdsCon(T.pref) === 1 && await pagosDe(T.op, 'rental') === 1 && await pagosDe(T.op, 'security') === 1,
      `el barrido la termina con las mismas llaves: la tiene, una renta y un depósito (${x.st})`);
    ok(avisados.some((a) => a[0] === 'b' && a[1] === R.b && a[2] === 'biz_renta' && /ya se cobró/.test(((q) => (q && typeof q === 'object' ? q.es : q) ?? '')(a[3]?.que))), 'y le avisa al negocio que ya se cobró');
  }
  {
    // «Un día más»: sin respuesta, la fecha no se mueve y la persona lee «en camino»; dos toques a la vez cobran un día, una vez.
    const T = await renta(R, { st: 'out' });
    P.para = T.pref; P.plan = ['red'];
    const r1 = await RE.rentaCliente(R.u, T.num, 'dia', undefined, crypto.randomUUID());
    let x = await rnt(T.rid);
    ok(!r1.ok && /quedó en camino/.test(r1.msg.es) && !r1.tarjeta && x.dias === 2 && P.cobrosCon(T.pref) === 0, `sin respuesta: «quedó en camino», sin pedir otra tarjeta, la fecha no se mueve (${x.dias} días)`);
    const r2 = await RE.rentaCliente(R.u, T.num, 'dia', undefined, crypto.randomUUID());
    x = await rnt(T.rid);
    const I = await intenciones('renta', T.rid);
    ok(r2.ok && x.dias === 3 && P.cobrosCon(T.pref) === 1 && I.length === 1 && I[0].st === 'done' && await pagosDe(T.op, 'rental') === 1, `tocar otra vez termina ESA intención: un día más, un cobro (${x.dias} días, ${P.cobrosCon(T.pref)} cobro)`);
    // Dos que terminan la MISMA intención a la vez (el toque y el barrido): un cobro y un día, una vez.
    const T2 = await renta(R, { st: 'out' });
    P.para = T2.pref; P.plan = ['red'];
    await RE.rentaCliente(R.u, T2.num, 'dia', undefined, crypto.randomUUID());
    const a = await CF.enCamino('renta', T2.rid);
    const [u, v] = await Promise.all([RE.terminarCobroRenta(a), RE.terminarCobroRenta(a, true)]);
    const x2 = await rnt(T2.rid);
    ok(u.ok && v.ok && x2.dias === 3 && P.cobrosCon(T2.pref) === 1 && await pagosDe(T2.op, 'rental') === 1, `dos a la vez sobre la misma intención: un día más y un cobro, una vez (${x2.dias} días)`);
  }
  {
    // Los días tarde sin depósito: la devolución anota la intención en su transacción; sin respuesta queda en camino y el barrido la cobra.
    const T = await renta(R, { st: 'out', dep: 0, due: -2 });
    P.para = T.pref; P.plan = ['red-pero-hizo'];
    const r = await RE.rentaNegocio(R.b, T.num, { que: 'devolvio' }, R.u); await RE.rentaCliente(R.u, T.num, 'tarde_ok', undefined, undefined, { total: 5000 });
    let x = await rnt(T.rid), I = await intenciones('renta', T.rid);
    ok(r.ok && x.st === 'back' && I.length === 1 && I[0].para === 'tarde' && I[0].st === 'pending' && await pagosDe(T.op) === 0, `devuelta 2 días tarde y aceptada: el cobro de $50 queda en camino (${x.st}, ${I.map((y) => y.st)})`);
    ok(!avisados.some((y) => y[2] === 'renta_devuelta' && y[4]?.ref?.[1] === T.num) && (await RE.rentaVista(R.u, T.num)).lateSt === 'accepted', 'la persona lee que se va a cobrar, no «se cobraron»');
    await atrasar('renta', T.rid, 3);
    await CF.barrerCobrosFuera(); await CF.barrerCobrosFuera();
    x = await rnt(T.rid); I = await intenciones('renta', T.rid);
    ok(x.late === 5000 && I[0].st === 'done' && P.cobrosCon(T.pref) === 1 && await pagosDe(T.op, 'rental') === 1, `el barrido la termina con su llave: $50 cobrados una vez (${x.late})`);
  }

  console.log('3 · Patrocinio: la renovación sola');
  // 29 nov · Lo que una corrida que se cortó dejó vivo en los puestos de la prueba (sus negocios p9w-, nunca de la semilla): terminado, para que esta quepa.
  await db.query(`update sponsorships set status = 'terminado', end_kind = 'admin', end_reason = 'Prueba 9t4 (otra corrida)', ended_at = now(), auto_renew = false
                   where city_id = 'hzl' and category_id = 'NEG-BELL' and status in ('activo', 'reservado') and business_id like 'p9w-%'`);
  const PB = await datos('NEG-BELL');
  await db.query(`update businesses set status = 'active' where id = $1`, [PB.b]);
  await db.query(`insert into business_members (business_id, user_id, kind, status, display_name) values ($1, $2, 'owner', 'active', 'Dueña')`, [PB.b, PB.u]);
  await db.query(`insert into payment_methods (user_id, stripe_pm_id, brand, last4, exp) values ($1, $2, 'visa', '4242', '12/30')`, [PB.u, PB.pm]);
  const vivos = [];
  async function patrocinio() {
    const id = (await crudo((k) => k.query(`insert into sponsorships (business_id, category_id, city_id, starts_at, ends_at, duration, status, price_cents, payer_user_id, card_pm, auto_renew)
                                             values ($1, 'NEG-BELL', 'hzl', now() - interval '7 days 1 minute', now() - interval '1 minute', 'week', 'activo', 1500, $2, $3, true) returning id::text`, [PB.b, PB.u, PB.pm]))).rows[0].id;
    vivos.push(id);
    return { id, idem: `pat-negocio-renov-${id}` };
  }
  const pat = (id) => q1(`select status as st, renew_note as nota from sponsorships where id = $1::bigint`, [id]);
  const nuevos = (id) => db.query(`select id::text, status as st from sponsorships where renewed_from = $1::bigint`, [id]).then((r) => r.rows);
  const libro = (idem) => n1(`select count(*)::int as n from sponsorship_payments where idem_key like $1 || '%'`, [idem]);
  {
    const S = await patrocinio();
    P.para = S.idem; P.plan = ['red-pero-hizo'];
    const n0 = avisados.length;
    await PA.barrerPatrocinios();
    let s = await pat(S.id), I = await intenciones('patrocinio_negocio', S.id);
    ok(s.st === 'activo' && !(await nuevos(S.id)).length && I.length === 1 && I[0].st === 'pending' && await libro(S.idem) === 0, `sin respuesta: el patrocinio no termina ni se renueva todavía; la intención en camino (${s.st}, ${I.map((x) => x.st)})`);
    ok(!avisados.slice(n0).some((a) => a[1] === PB.b && /patrocinio_(no_renovo|termino)/.test(a[2])), 'y al negocio no le llega «no se renovó»');
    await PA.barrerPatrocinios(); await PA.barrerPatrocinios();
    s = await pat(S.id); I = await intenciones('patrocinio_negocio', S.id);
    const N = await nuevos(S.id);
    ok(s.st === 'terminado' && N.length === 1 && N[0].st === 'activo' && I[0].st === 'done' && P.cobrosCon(S.idem) === 1 && await libro(S.idem) === 1, `el siguiente barrido renueva con la MISMA llave: un cobro, un renglón en el libro, un patrocinio nuevo (${s.st}, ${N.length})`);
    vivos.push(...N.map((x) => x.id));
    // 29 nov (0247) · El renovado termina: el de la siguiente prueba (del mismo negocio) se renovaría en sus fechas, y eso ya no se cobra (sección 10 (11)).
    await db.query(`update sponsorships set status = 'terminado', end_kind = 'admin', end_reason = 'Prueba 9t4', ended_at = now(), auto_renew = false where id = any($1::bigint[])`, [N.map((x) => x.id)]);
  }
  {
    const S = await patrocinio();
    P.para = S.idem; P.plan = ['no'];
    await PA.barrerPatrocinios();
    const s = await pat(S.id), I = await intenciones('patrocinio_negocio', S.id);
    ok(s.st === 'terminado' && /rechaz/.test(s.nota ?? '') && I[0].st === 'failed' && P.cobrosCon(S.idem) === 0 && !(await nuevos(S.id)).length, `un «no» del banco: termina con su motivo («${s.nota}»)`);
  }
  {
    // Anotada y nunca mandada; el Super Admin lo terminó mientras: se suelta sin llamar a Stripe. Mandada y Stripe cobró: alerta sin aplicar.
    const S = await patrocinio();
    await db.query(`insert into offsession_charges (kind, ref_id, purpose, business_id, city_id, payer_user_id, amount_cents, pm, idem_key) values ('patrocinio_negocio', $1, 'renovacion', $2, 'hzl', $3::uuid, 1500, $4, $5)`, [S.id, PB.b, PB.u, PB.pm, S.idem]);
    await db.query(`update sponsorships set status = 'terminado', end_kind = 'admin', end_reason = 'Prueba 9t4', ended_at = now(), auto_renew = false where id = $1::bigint`, [S.id]);
    await atrasar('patrocinio_negocio', S.id, 3);
    await CF.barrerCobrosFuera();
    ok((await intenciones('patrocinio_negocio', S.id))[0].st === 'failed' && !P.idems.includes(S.idem), 'nunca mandada y el patrocinio ya terminó: se suelta sin llamar a Stripe');
    const S2 = await patrocinio();
    await db.query(`insert into offsession_charges (kind, ref_id, purpose, business_id, city_id, payer_user_id, amount_cents, pm, idem_key) values ('patrocinio_negocio', $1, 'renovacion', $2, 'hzl', $3::uuid, 1500, $4, $5)`, [S2.id, PB.b, PB.u, PB.pm, S2.idem]);
    await db.query(`update offsession_charges set sent_at = now() where idem_key = $1`, [S2.idem]);
    P.cargos.set(S2.idem, { id: `pi_fake_9t4_${crypto.randomBytes(6).toString('hex')}`, n: 1500 });
    await db.query(`update sponsorships set status = 'terminado', end_kind = 'admin', end_reason = 'Prueba 9t4', ended_at = now(), auto_renew = false where id = $1::bigint`, [S2.id]);
    await atrasar('patrocinio_negocio', S2.id, 3);
    await CF.barrerCobrosFuera(); await CF.barrerCobrosFuera();
    ok((await intenciones('patrocinio_negocio', S2.id))[0].st === 'done' && await alertasDe('offsession_unapplied', S2.idem) === 1 && !(await nuevos(S2.id)).length,
      'mandada y Stripe cobró, con el patrocinio ya terminado: queda hecha, no renueva, y UNA alerta offsession_unapplied');
  }
  {
    // Pasadas 23 h: ni el barrido del patrocinio ni el de los cobros la mandan; una alerta; el patrocinio no cambia por eso.
    const S = await patrocinio();
    await crudo((k) => k.query(`insert into offsession_charges (kind, ref_id, purpose, business_id, city_id, payer_user_id, amount_cents, pm, idem_key, status, sent_at, attempts, last_error, created_at)
                                values ('patrocinio_negocio', $1, 'renovacion', $2, 'hzl', $3::uuid, 1500, $4, $5, 'pending', now() - interval '24 hours', 2, 'error', now() - interval '24 hours')`, [S.id, PB.b, PB.u, PB.pm, S.idem]));
    await PA.barrerPatrocinios(); await PA.barrerPatrocinios(); await CF.barrerCobrosFuera();
    ok(P.cobrosCon(S.idem) === 0 && await alertasDe('offsession_stuck', S.idem) === 1 && (await pat(S.id)).st === 'activo', 'una renovación de hace 24 h sin respuesta no vuelve a Stripe; UNA alerta; el patrocinio no cambia');
  }

  console.log('4 · Rentas 3-D Secure, dos detalles: el depósito que nadie soltó (B) y el intento que el banco frenó (C)');
  const Q = await datos('NEG-HOGAR');
  const intR = (rid) => q1(`select id::text, idem_key as k, status as st, last_error as err, hold_pi as hold, hold_end as fin, hold_claim_at is not null as tomado, closed_at is not null as cerrada
                              from offsession_charges where kind = 'renta' and ref_id = $1 order by offsession_charges.id desc limit 1`, [String(rid)]);
  const atrasarCierre = (id, min = CF.GRACIA_DEPOSITO_MIN + 1) => crudo((k) => k.query(`update offsession_charges set closed_at = closed_at - make_interval(mins => $2::int) where id = $1::bigint`, [id, min]));
  const atrasarToma = (id, min = CF.GRACIA_DEPOSITO_MIN + 1) => crudo((k) => k.query(`update offsession_charges set hold_claim_at = hold_claim_at - make_interval(mins => $2::int) where id = $1::bigint`, [id, min]));
  const alertaSuelta = (pi) => q1(`select detail->>'es' as es from money_alerts where kind = 'hold_stuck' and subject_id = $1`, [`suelta:${pi}`]);
  const soltadoEnLinea = (op) => n1(`select count(*)::int as n from operation_events where operation_id = $1::bigint and kind = 'payment_released'`, [op]);
  const CTX = { que: { es: 'Prueba 9t4', en: 'Test 9t4' }, monto: 0 };
  // 28 nov (0232) · Lo de un «no» del banco al recoger, por intención y por renta: lo que se debe (card_ask), los avisos de ESA renta y sus «no pasó».
  const tarjeta = (id) => q1(`select card_ask as ask, card_ask_at is not null as cuando, status as st, last_error as err, hold_end as fin from offsession_charges where id = $1::bigint`, [id]);
  // 29 nov (0241) · Lo que ya se sabe de la intención: si al aplicarlo la renta ya tenía otra tarjeta (cambiada) y si el negocio ya lo leyó (sabe).
  const dicho = (id) => q1(`select card_ask_changed as cambiada, card_ask_biz_told as sabe from offsession_charges where id = $1::bigint`, [id]);
  const avisosR = (num, tpl, quien = 'u') => avisados.filter((a) => a[0] === quien && a[2] === tpl && a[4]?.ref?.[1] === num).length;
  const fallosEn = (op) => n1(`select count(*)::int as n from operation_events where operation_id = $1::bigint and kind = 'payment_failed'`, [op]);
  // Una renta con depósito que el negocio entrega («La recogió»): el depósito queda retenido y el banco pide autenticar el COBRO de la renta (···· 3184).
  // El cliente no lo confirma: su verificación vence.
  async function sinConfirmar(X = Q) {
    const T = await renta(X);
    P.para = T.pref; P.plan = ['3ds'];
    const r = await RE.rentaNegocio(X.b, T.num, { que: 'recogio' }, X.u);
    const I = await intR(T.rid), PC = (await q1(`select pi from payment_actions where base_idem = $1`, [`${I.k}-cobro`]))?.pi;
    ok(!r.ok && /pide que confirme el cobro de la renta/.test(r.msg.es) && I.st === 'pending' && !!I.hold && !!PC && P.abiertos.get(PC) === 'requires_action',
      `${T.num}: el banco pide autenticar la renta; espera con el depósito retenido`);
    await db.query(`update payment_actions set expires_at = now() - interval '1 minute' where pi = $1`, [PC]);
    return { T, I, PC };
  }
  // El proceso se corta entre rechazar el cobro y soltar el depósito: nada de lo que sigue corre (lo que hace un proceso que muere ahí).
  async function seCorta(T, fn = 'soltarDepositoDe') {
    const real = CF[fn]; let e = null;
    CF[fn] = async () => { throw new Error('el proceso se cortó'); };
    try { await RE.terminarCobroRenta(await CF.enCamino('renta', T.rid)); } catch (x) { e = x.message; } finally { CF[fn] = real; }
    return e;
  }
  {
    // (B) Se corta: la intención rechazada y el depósito retenido sin nadie que lo suelte. El barrido lo suelta pasada la gracia, una vez.
    const { T, I, PC } = await sinConfirmar();
    const e = await seCorta(T);
    let J = await intR(T.rid);
    ok(e === 'el proceso se cortó' && J.st === 'failed' && J.err === 'renta_sin_verificar' && J.cerrada && P.abiertos.get(PC) === 'canceled' && P.veces(I.hold) === 0 && J.fin === null && !J.tomado,
      'se corta después de rechazar el cobro de la renta: su intento ya se soltó, el depósito sigue retenido y nadie lo tomó');
    await CF.barrerCobrosFuera();
    ok(P.veces(I.hold) === 0 && (await intR(T.rid)).fin === null, 'antes de la gracia el barrido no lo toca (quien la cerró podría estar soltándolo)');
    await atrasarCierre(I.id);
    await CF.barrerCobrosFuera(); await CF.barrerCobrosFuera();
    J = await intR(T.rid);
    ok(P.veces(I.hold) === 1 && J.fin === 'released' && J.tomado, `pasada la gracia el barrido lo suelta, una vez; otro barrido no lo vuelve a soltar (${P.veces(I.hold)} vez, ${J.fin})`);
    ok(await soltadoEnLinea(T.op) === 1 && await alertasDe('hold_stuck', `suelta:${I.hold}`) === 0, 'la línea de tiempo de la renta lo dice una vez; sin alerta (se soltó)');
    const s = await CF.soltarDepositoDe(I.id, I.hold, CTX);
    ok(s === null && P.veces(I.hold) === 1, 'quien llega después (otro toque, la hoja, el webhook) no lo suelta otra vez');
  }
  {
    // (B) Sin cortes: quien la cierra lo suelta una vez y lo anota; el barrido, pasada la gracia, no lo vuelve a soltar.
    const { T, I } = await sinConfirmar();
    const r = await RE.terminarCobroRenta(await CF.enCamino('renta', T.rid));
    const J = await intR(T.rid);
    ok(!r.ok && J.st === 'failed' && J.fin === 'released' && P.veces(I.hold) === 1 && (await rnt(T.rid)).cf, 'sin cortes: quien rechaza el cobro suelta el depósito una vez y lo anota; «cambia la tarjeta»');
    ok((await tarjeta(I.id)).ask === 'done' && avisosR(T.num, 'renta_tarjeta') === 1 && await fallosEn(T.op) === 1 && avisosR(T.num, 'biz_renta', 'b') === 0,
      '… una vez y anotado («done»): un aviso al cliente, un «no pasó»; el negocio, que tocó, lo leyó en la respuesta');
    await atrasarCierre(I.id);
    await CF.barrerCobrosFuera();
    ok(P.veces(I.hold) === 1 && await soltadoEnLinea(T.op) === 0, 'el barrido después no lo vuelve a soltar');
    ok(avisosR(T.num, 'renta_tarjeta') === 1 && await fallosEn(T.op) === 1 && avisosR(T.num, 'biz_renta', 'b') === 0, '… ni vuelve a pedir la tarjeta');
  }
  {
    // (B) El barrido y el flujo a la vez sobre el mismo depósito sin soltar: uno solo lo suelta.
    const { T, I } = await sinConfirmar();
    await seCorta(T);
    await atrasarCierre(I.id);
    const [, s] = await Promise.all([CF.barrerCobrosFuera(), CF.soltarDepositoDe(I.id, I.hold, CTX)]);
    ok(P.veces(I.hold) === 1 && (await intR(T.rid)).fin === 'released', `el barrido y el flujo a la vez: uno solo lo suelta (${s === null ? 'el barrido' : 'el flujo'})`);
  }
  {
    // (B) Quien lo tomó se cortó antes de soltarlo: el barrido espera la gracia desde la toma y lo retoma.
    const { T, I } = await sinConfirmar();
    await seCorta(T);
    await db.query(`update offsession_charges set hold_claim_at = now() where id = $1::bigint and hold_claim_at is null`, [I.id]);
    await atrasarCierre(I.id);
    await CF.barrerCobrosFuera();
    ok(P.veces(I.hold) === 0, 'tomado hace poco (quien lo tomó podría estar soltándolo): el barrido espera');
    await atrasarToma(I.id);
    await CF.barrerCobrosFuera();
    ok(P.veces(I.hold) === 1 && (await intR(T.rid)).fin === 'released', 'pasada la gracia desde la toma, el barrido lo retoma y lo suelta, una vez');
  }
  {
    // (B) La renta salió: el depósito está en el libro de la renta (lo suelta o lo cobra su cierre) y se anota «booked» en la misma transacción. El barrido
    // nunca lo suelta, tampoco si quedó sin anotar (como lo deja la app anterior durante un despliegue o una vuelta atrás).
    const T = await renta(Q);
    P.para = T.pref; P.plan = [];
    const r = await RE.rentaNegocio(Q.b, T.num, { que: 'recogio' }, Q.u);
    const I = await intR(T.rid);
    ok(r.ok && I.st === 'done' && I.fin === 'booked' && !I.tomado && await pagosDe(T.op, 'security') === 1, 'la recogió: el depósito entra al libro de la renta y queda «booked» en la misma transacción');
    await crudo((k) => k.query(`update offsession_charges set hold_end = null, hold_end_at = null where id = $1::bigint`, [I.id]));
    await atrasarCierre(I.id);
    await CF.barrerCobrosFuera(); await CF.barrerCobrosFuera();
    const p = await q1(`select status from payments where stripe_payment_intent = $1`, [I.hold]);
    ok(P.veces(I.hold) === 0 && (await intR(T.rid)).fin === 'booked' && p?.status === 'held', 'sin anotar, el barrido tampoco lo suelta: lo mira en el libro, lo anota «booked» y sigue retenido');
  }
  {
    // (B) La renta se cobró cuando ya no estaba apartada y el proceso se corta antes de soltar el depósito: el barrido lo suelta, una alerta sin aplicar.
    const T = await renta(Q);
    P.para = T.pref; P.plan = ['red-pero-hizo'];
    await RE.rentaNegocio(Q.b, T.num, { que: 'recogio' }, Q.u);
    const I = await intR(T.rid);
    await crudo((k) => k.query(`update rentals set status = 'cancelled', updated_at = now() where id = $1::bigint`, [T.rid]));
    const e = await seCorta(T, 'soltarDeposito');
    let J = await intR(T.rid);
    ok(e === 'el proceso se cortó' && J.st === 'done' && P.veces(I.hold) === 0 && await alertasDe('offsession_unapplied', I.k) === 1, 'cobrada cuando ya no estaba apartada y se corta antes de soltar el depósito: el cobro, su alerta, el depósito retenido');
    await atrasarCierre(I.id);
    await CF.barrerCobrosFuera(); await CF.barrerCobrosFuera();
    J = await intR(T.rid);
    ok(P.veces(I.hold) === 1 && J.fin === 'released' && await alertasDe('offsession_unapplied', I.k) === 1, 'el barrido lo suelta una vez; la alerta sin aplicar sigue siendo una');
  }
  {
    // (B, revisión) Dos terminan la MISMA intención: uno la cierra (la renta sale con su depósito en el libro, «booked» en esa transacción); el otro llega
    // con la intención vieja (en camino, con su depósito), lee la renta ya fuera y sigue por noAplica: nunca suelta lo que está en el libro.
    const T = await renta(Q);
    P.para = T.pref; P.plan = ['red'];
    await RE.rentaNegocio(Q.b, T.num, { que: 'recogio' }, Q.u);
    const vieja = await CF.enCamino('renta', T.rid);
    const r1 = await RE.terminarCobroRenta(vieja);
    const r2 = await RE.terminarCobroRenta(vieja, true);
    let J = await intR(T.rid);
    const libro = async (pi) => (await q1(`select status from payments where stripe_payment_intent = $1`, [pi]))?.status;
    ok(r1.ok && r2.ok && J.st === 'done' && J.fin === 'booked' && !J.tomado && await libro(vieja.hold) === 'held' && P.veces(vieja.hold) === 0 && (await rnt(T.rid)).st === 'out',
      'la renta sale con su depósito en el libro («booked» en la misma transacción); el otro, con la intención vieja, no lo suelta');
    // Sin anotar (como lo deja la app anterior): soltarDepositoDe lo mira en el libro, no lo toma ni lo suelta, y lo anota «booked».
    await crudo((k) => k.query(`update offsession_charges set hold_end = null, hold_end_at = null where id = $1::bigint`, [J.id]));
    const s = await CF.soltarDepositoDe(J.id, vieja.hold, CTX);
    J = await intR(T.rid);
    ok(s === null && J.fin === 'booked' && !J.tomado && P.veces(vieja.hold) === 0 && await libro(vieja.hold) === 'held', 'sin anotar, tampoco: lo mira en el libro, no lo suelta y lo anota «booked»');
    // A la vez sobre la misma intención: un cobro, el depósito en el libro y nadie lo suelta.
    const T2 = await renta(Q);
    P.para = T2.pref; P.plan = ['red'];
    await RE.rentaNegocio(Q.b, T2.num, { que: 'recogio' }, Q.u);
    const v2 = await CF.enCamino('renta', T2.rid);
    await Promise.all([RE.terminarCobroRenta(v2), RE.terminarCobroRenta(v2, true)]);
    ok(P.cobrosCon(T2.pref) === 1 && (await intR(T2.rid)).fin === 'booked' && await libro(v2.hold) === 'held' && P.veces(v2.hold) === 0, 'dos a la vez con la misma intención: un cobro, el depósito sigue en el libro y nadie lo suelta');
  }
  {
    // (B, revisión) Stripe no suelta el depósito cuando el flujo rechaza el cobro: su alerta suelta:<pi> al momento (nadie más lo iba a soltar), «alert», y el
    // barrido no lo vuelve a intentar.
    const { T, I } = await sinConfirmar();
    P.noSuelta.set(I.hold, { ok: false, codigo: 'red' });
    await RE.terminarCobroRenta(await CF.enCamino('renta', T.rid));
    const J = await intR(T.rid);
    ok(J.st === 'failed' && J.fin === 'alert' && P.veces(I.hold) === 1 && await alertasDe('hold_stuck', `suelta:${I.hold}`) === 1 && await soltadoEnLinea(T.op) === 0,
      'Stripe no suelta el depósito al rechazar el cobro: su alerta suelta:<pi> y queda «alert» (nunca «released»)');
    await atrasarCierre(I.id, 60); await atrasarToma(I.id, 60);
    await CF.barrerCobrosFuera();
    ok(P.veces(I.hold) === 1 && await alertasDe('hold_stuck', `suelta:${I.hold}`) === 1, 'con su alerta, el barrido no lo vuelve a intentar');
    P.noSuelta.delete(I.hold);
  }
  {
    // (B, revisión) Stripe no suelta el depósito que suelta el barrido: sin alerta antes de los 40 min (lo retoma pasada la gracia desde su toma); pasados,
    // la alerta suelta:<pi> con «deja» (ya no lo vuelve a intentar) y «alert», que no se reintenta.
    const { T, I } = await sinConfirmar();
    await seCorta(T);
    P.noSuelta.set(I.hold, { ok: false, codigo: 'red' });
    await atrasarCierre(I.id);
    await CF.barrerCobrosFuera();
    let J = await intR(T.rid);
    ok(P.veces(I.hold) === 1 && J.fin === null && J.tomado && !(await alertaSuelta(I.hold)), 'el barrido no lo logra soltar antes de los 40 min: sin alerta todavía y sin anotar');
    await CF.barrerCobrosFuera();
    ok(P.veces(I.hold) === 1, 'tomado hace poco por el barrido: no lo intenta en cada vuelta');
    await atrasarToma(I.id);
    await CF.barrerCobrosFuera();
    J = await intR(T.rid);
    ok(P.veces(I.hold) === 2 && J.fin === null && !(await alertaSuelta(I.hold)), 'pasada la gracia desde su toma lo vuelve a intentar, todavía sin alerta');
    await atrasarCierre(I.id, 30); await atrasarToma(I.id);
    await CF.barrerCobrosFuera();
    J = await intR(T.rid);
    const al = await alertaSuelta(I.hold);
    ok(P.veces(I.hold) === 3 && J.fin === 'alert' && !!al && /ya no la vuelve a intentar/.test(al.es) && await soltadoEnLinea(T.op) === 0, 'pasados los 40 min: la alerta suelta:<pi> («ya no la vuelve a intentar») y queda «alert»');
    await CF.barrerCobrosFuera();
    ok(P.veces(I.hold) === 3 && await alertasDe('hold_stuck', `suelta:${I.hold}`) === 1, '«alert» no se vuelve a intentar');
    P.noSuelta.delete(I.hold);
  }
  {
    // (B, revisión) Stripe ya lo había cobrado: su alerta al momento, nunca se da por soltado ni se dice en la línea de tiempo, y no se reintenta.
    const { T, I } = await sinConfirmar();
    await seCorta(T);
    P.noSuelta.set(I.hold, { ok: false, codigo: 'succeeded', cobrado: 5000 });
    await atrasarCierre(I.id);
    await CF.barrerCobrosFuera();
    const J = await intR(T.rid), al = await alertaSuelta(I.hold);
    ok(P.veces(I.hold) === 1 && J.fin === 'alert' && !!al && /ya la había cobrado/.test(al.es) && await soltadoEnLinea(T.op) === 0, 'Stripe ya lo había cobrado: su alerta al momento, «alert», nunca «released» ni «se soltó» en la línea de tiempo');
    await atrasarToma(I.id);
    await CF.barrerCobrosFuera();
    ok(P.veces(I.hold) === 1 && await alertasDe('hold_stuck', `suelta:${I.hold}`) === 1, 'y no se vuelve a intentar');
    P.noSuelta.delete(I.hold);
  }
  // (C) 29 nov (LAUNCH 9q «3-D Secure en los demás cobros fuera de sesión») · «Un día más», los días tarde y el plan del Hogar ya ofrecen verificar: su
  // prueba está en la sección 7. 29 nov (0247) · La renovación sola de un patrocinio también (sección 10): ya ningún cobro fuera de sesión suelta su intento
  // por «el banco pide autenticar»; aquí, que tampoco lo suelta ni termina el patrocinio (antes: terminaba con «confirmar cada cobro» y lo soltaba).
  {
    const S = await patrocinio();
    P.para = S.idem; P.plan = ['3ds'];
    await PA.barrerPatrocinios();
    const pi = P.ult3ds, s = await pat(S.id), I = await intenciones('patrocinio_negocio', S.id);
    ok(s.st === 'activo' && !s.nota && I[0].st === 'pending' && I[0].mandada && P.veces(pi) === 0, `la renovación de un patrocinio que el banco pide autenticar: no termina ni suelta su intento (espera a quien lo paga; ${s.st}, ${I[0].st})`);
    // Deja libre su puesto (cierra la espera en el acto, como «No renovar»).
    await PA.renovarSolo(PB.b, PB.u, S.id, false);
  }

  console.log('5 · Rentas: el «cambia la tarjeta» de un cobro de renta no confirmado cuando el proceso se corta (0232)');
  const queDe = (num) => ((q) => (q && typeof q === 'object' ? q.es : q) ?? '')(avisados.find((a) => a[0] === 'b' && a[2] === 'biz_renta' && a[4]?.ref?.[1] === num)?.[3]?.que);
  {
    // Se corta justo después de que noConfirmoCobro rechaza el cobro de la renta: lo que se debe entró con el rechazo; nada más.
    const { T, I } = await sinConfirmar();
    const e = await seCorta(T);
    let J = await tarjeta(I.id), x = await rnt(T.rid);
    ok(e === 'el proceso se cortó' && J.st === 'failed' && J.err === 'renta_sin_verificar' && J.ask === 'owed' && x.st === 'held' && !x.cf && avisosR(T.num, 'renta_tarjeta') === 0 && await fallosEn(T.op) === 0,
      'se corta después de rechazar el cobro: «cambia la tarjeta» queda debido con el rechazo (owed); sin card_failed, sin aviso, sin «no pasó»');
    await CF.barrerCobrosFuera();
    J = await tarjeta(I.id);
    ok(J.ask === 'owed' && avisosR(T.num, 'renta_tarjeta') === 0 && !(await rnt(T.rid)).cf && await fallosEn(T.op) === 0, 'antes de la gracia el barrido no lo aplica (quien la rechazó podría estar en eso)');
    await atrasarCierre(I.id);
    await CF.barrerCobrosFuera();
    J = await tarjeta(I.id); x = await rnt(T.rid);
    ok(J.ask === 'done' && J.cuando && x.st === 'held' && x.cf && avisosR(T.num, 'renta_tarjeta') === 1 && await fallosEn(T.op) === 1,
      'pasada la gracia, el barrido lo aplica: card_failed, un aviso «cambia la tarjeta», un «no pasó» en la línea de tiempo');
    ok(avisosR(T.num, 'biz_renta', 'b') === 1 && /no confirmó el cobro de la renta con su banco · no se cobró nada y se soltó el depósito de \$50; ya le pedimos cambiar la tarjeta/.test(queDe(T.num)),
      `y al negocio, que nadie se lo dijo, un aviso («${queDe(T.num)}»)`);
    ok(P.veces(I.hold) === 1 && J.fin === 'released' && await soltadoEnLinea(T.op) === 1, 'el depósito, suelto una vez por el barrido (0231)');
    await CF.barrerCobrosFuera(); await CF.barrerCobrosFuera();
    await RE.pedirTarjeta(I.id); await RE.pedirTarjeta(I.id, true);
    const r = await RE.terminarCobroRenta(await CF.intencion(I.id));
    ok(!r.ok && avisosR(T.num, 'renta_tarjeta') === 1 && avisosR(T.num, 'biz_renta', 'b') === 1 && await fallosEn(T.op) === 1 && P.veces(I.hold) === 1 && (await tarjeta(I.id)).ask === 'done',
      'dos barridos más, el flujo que llega tarde y otro toque con la intención vieja: nada doble');
  }
  {
    // Varios a la vez sobre lo que se debe (el barrido de dos procesos y el flujo): uno solo lo aplica.
    const { T, I } = await sinConfirmar();
    await seCorta(T);
    await Promise.all([RE.pedirTarjeta(I.id, true), RE.pedirTarjeta(I.id, true), RE.pedirTarjeta(I.id, false, { m: { es: 'x', en: 'x' }, neg: null })]);
    ok((await tarjeta(I.id)).ask === 'done' && (await rnt(T.rid)).cf && avisosR(T.num, 'renta_tarjeta') === 1 && await fallosEn(T.op) === 1, 'tres a la vez: un «no pasó», un aviso «cambia la tarjeta»');
  }
  {
    // Se corta entre el «no pasó» y el aviso: lo de la base quedó junto (marked); el barrido manda solo lo que faltaba.
    const { T, I } = await sinConfirmar();
    const real = avisos.avisar; let e = null;
    avisos.avisar = async (u, t, ...y) => { if (t === 'renta_tarjeta') throw new Error('el proceso se cortó'); return real(u, t, ...y); };
    try { await RE.terminarCobroRenta(await CF.enCamino('renta', T.rid)); } catch (z) { e = z.message; } finally { avisos.avisar = real; }
    let J = await tarjeta(I.id);
    ok(e === 'el proceso se cortó' && J.ask === 'marked' && (await rnt(T.rid)).cf && await fallosEn(T.op) === 1 && avisosR(T.num, 'renta_tarjeta') === 0 && P.veces(I.hold) === 1,
      'se corta antes del aviso: card_failed y el «no pasó» quedaron juntos (marked), el depósito suelto; falta el aviso');
    await atrasarCierre(I.id);
    await CF.barrerCobrosFuera(); await CF.barrerCobrosFuera();
    J = await tarjeta(I.id);
    ok(J.ask === 'done' && avisosR(T.num, 'renta_tarjeta') === 1 && avisosR(T.num, 'biz_renta', 'b') === 1 && await fallosEn(T.op) === 1 && P.veces(I.hold) === 1 && (await dicho(I.id)).sabe === false,
      'el barrido manda lo que faltaba, una vez; el «no pasó» sigue siendo uno; y al negocio, que tocó pero no leyó nada (se cortó antes de contestarle), también (0241)');
  }
  // 28 nov (0236) · Los intentos de los avisos que no quedaron: cuántos, cuándo el último (la base lo pone), cuándo vuelve a tocar (TARJETA_ESPERA_MIN) y si
  // ESTA intención dejó roja la tarea del barrido (el error de Fallos nombra cada una: «tarjeta <id>»; las de otras corridas no cuentan).
  const intentos = (id) => q1(`select card_ask as ask, card_ask_tries::int as n, card_ask_try_at is not null as cuando, card_ask_at is not null as fin from offsession_charges where id = $1::bigint`, [id]);
  const atrasarIntento = (id, min) => crudo((k) => k.query(`update offsession_charges set card_ask_try_at = card_ask_try_at - make_interval(mins => $2::int) where id = $1::bigint`, [id, min]));
  const barrer = async () => { try { await CF.barrerCobrosFuera(); return ''; } catch (z) { return String(z?.message ?? z); } };
  const rojaPor = (e, id) => new RegExp(`\\btarjeta ${id}(?!\\d)`).test(e);
  {
    // El aviso no quedó UNA vez (avisos › avisar dice false: la base no anotó su fila), con los avisos REALES (la marca unaVez en notif_once y la fila en
    // notifications, en la misma sentencia). Sigue «marked» con el intento contado; el barrido lo reintenta pasada su espera, no antes, y cada reintento
    // manda solo lo que faltaba: lo que ya quedó (su marca) no se repite.
    // 29 nov (0241, LAUNCH 9q «el reintento desde el barrido le avisa al negocio aunque él tocó») · En dos: (A) quien tocó fue el negocio y lo leyó en la
    // respuesta: el reintento manda solo el del cliente (antes también el del negocio: un aviso de más); (B) nadie se lo dijo al negocio (el proceso se cortó
    // después de rechazar): el barrido manda los dos y reintenta el que no quedó.
    const Q2 = await datos('NEG-HOGAR'), DUENA = (await q1(`insert into users (phone, first_name, last_name) values ($1, 'Dueña', 'Fuera') returning id::text`, [await telNuevo()])).id;
    await db.query(`insert into business_members (business_id, user_id, kind, display_name) values ($1, $2::uuid, 'owner', 'Dueña 9t4')`, [Q2.b, DUENA]);
    const enCampana = (T, uid, tpl) => n1(`select count(*)::int as n from notifications where user_id = $1::uuid and tpl = $2 and ref_kind = 'renta' and ref_id = $3`, [uid, tpl, T.num]);
    const marcasDe = (I) => n1(`select count(*)::int as n from notif_once where key in ($1, $2)`, [`renta_tarjeta:${I.id}:${Q2.u}`, `renta_tarjeta_neg:${I.id}:${DUENA}`]);
    const stub = { avisar: avisos.avisar, avisarNegocio: avisos.avisarNegocio };
    avisos.avisar = (u, ...y) => (u === Q2.u ? avisosReal.avisar(u, ...y) : stub.avisar(u, ...y));
    avisos.avisarNegocio = (b, ...y) => (b === Q2.b ? avisosReal.avisarNegocio(b, ...y) : stub.avisarNegocio(b, ...y));
    try {
      // (A) El negocio toca y el aviso al cliente no queda.
      const { T, I } = await sinConfirmar(Q2);
      FALLA.add(Q2.u);
      const r = await RE.terminarCobroRenta(await CF.enCamino('renta', T.rid));
      let J = await intentos(I.id), S = await dicho(I.id);
      ok(!r.ok && J.ask === 'marked' && J.n === 1 && J.cuando && (await rnt(T.rid)).cf && await fallosEn(T.op) === 1 && await enCampana(T, Q2.u, 'renta_tarjeta') === 0 && await marcasDe(I) === 0,
        `el aviso al cliente no quedó (la base no lo anotó): sigue «marked» con un intento contado y su hora; card_failed y el «no pasó», una vez; ni fila ni marca (${J.ask}, ${J.n})`);
      ok(/Ya le pedimos cambiarla; cuando lo haga, te avisamos/.test(r.msg.es) && S.sabe === true && S.cambiada === false && await enCampana(T, DUENA, 'biz_renta') === 0,
        `el negocio, que tocó, lo lee en la respuesta («${r.msg.es}») y queda anotado que ya lo sabe (card_ask_biz_told); sin aviso aparte`);
      // La base: no se cierra sin contar el intento, ni se cuentan dos de golpe, ni se pone a mano cuándo fue.
      const err = (sql) => db.query(sql, [I.id]).then(() => null, (z) => z.message);
      const [e1, e2, e3] = [await err(`update offsession_charges set card_ask = 'unsent' where id = $1::bigint`), await err(`update offsession_charges set card_ask_tries = card_ask_tries + 2 where id = $1::bigint`),
        await err(`update offsession_charges set card_ask_try_at = now() - interval '1 day' where id = $1::bigint`)];
      ok(/cobro_fuera_tarjeta: marked no pasa a unsent/.test(e1 ?? '') && /cobro_fuera_tarjeta: los intentos no pasan de 1 a 3/.test(e2 ?? '') && /card_ask_try_at lo pone la base/.test(e3 ?? ''),
        `la base: «unsent» solo con el intento que lo cierra, los intentos de uno en uno y su hora la pone ella (${e1} · ${e2} · ${e3})`);
      // 0241 · Y lo ya sabido: que el negocio lo sabe no vuelve atrás, y si ya tenía otra tarjeta se anota solo al aplicarlo.
      const [e4, e5] = [await err(`update offsession_charges set card_ask_biz_told = false where id = $1::bigint`), await err(`update offsession_charges set card_ask_changed = true where id = $1::bigint`)];
      ok(/que el negocio ya lo sabe se anota una vez, con el intento que no quedó, mientras espera sus avisos/.test(e4 ?? '') && /si la renta ya tenía otra tarjeta se anota una vez, al aplicarlo/.test(e5 ?? ''),
        `la base (0241): «el negocio ya lo sabe» no vuelve atrás y «ya tenía otra tarjeta» solo al aplicarlo (${e4} · ${e5})`);
      // Con el del negocio fallando: si el barrido lo intentara, no quedaría y la tarea saldría roja por esta intención.
      FALLA.delete(Q2.u); FALLA.add(DUENA);
      await atrasarCierre(I.id);
      let e = await barrer();
      J = await intentos(I.id);
      ok(J.ask === 'marked' && J.n === 1 && !rojaPor(e, I.id) && await enCampana(T, Q2.u, 'renta_tarjeta') === 0, 'pasada la gracia pero no su espera (1 min desde el intento que no quedó): el barrido no lo reintenta todavía');
      await atrasarIntento(I.id, CF.TARJETA_ESPERA_MIN[0] + 1);
      e = await barrer();
      J = await intentos(I.id);
      ok(J.ask === 'done' && J.fin && J.n === 1 && !rojaPor(e, I.id) && await enCampana(T, Q2.u, 'renta_tarjeta') === 1 && await enCampana(T, DUENA, 'biz_renta') === 0 && await marcasDe(I) === 1,
        'pasada su espera lo reintenta: al cliente le llega (su fila y su marca) y queda «done»; al negocio, que ya lo leyó en la respuesta, no se le manda otro (0241)');
      await RE.pedirTarjeta(I.id, true); await RE.pedirTarjeta(I.id);
      ok(await enCampana(T, Q2.u, 'renta_tarjeta') === 1 && await enCampana(T, DUENA, 'biz_renta') === 0 && await fallosEn(T.op) === 1 && await alertasDe('notice_stuck', `tarjeta:${I.id}`) === 0,
        'y nada más después (sin alerta: quedó)');
      FALLA.clear();
      // (B) Nadie se lo dijo al negocio: el proceso se cortó después de rechazar. El barrido manda los dos; el del negocio no queda una vez.
      const B = await sinConfirmar(Q2);
      await seCorta(B.T);
      FALLA.add(DUENA);
      await atrasarCierre(B.I.id);
      e = await barrer();
      J = await intentos(B.I.id); S = await dicho(B.I.id);
      ok(J.ask === 'marked' && J.n === 1 && rojaPor(e, B.I.id) && await enCampana(B.T, Q2.u, 'renta_tarjeta') === 1 && await enCampana(B.T, DUENA, 'biz_renta') === 0 && await marcasDe(B.I) === 1 && S.sabe === false,
        `nadie se lo dijo al negocio: el barrido le manda el suyo y no quedó (al cliente sí: su fila y su marca); un intento contado y la tarea roja diciendo cuál («${e.slice(0, 120)}»)`);
      e = await barrer();
      ok((await intentos(B.I.id)).n === 1 && !rojaPor(e, B.I.id), 'la vuelta siguiente no lo reintenta (espera 1 min desde ese intento): la tarea no sale roja en cada vuelta');
      FALLA.delete(DUENA);
      await atrasarIntento(B.I.id, CF.TARJETA_ESPERA_MIN[0] + 1);
      e = await barrer(); await barrer();
      J = await intentos(B.I.id);
      ok(J.ask === 'done' && J.fin && J.n === 1 && !rojaPor(e, B.I.id) && await enCampana(B.T, Q2.u, 'renta_tarjeta') === 1 && await enCampana(B.T, DUENA, 'biz_renta') === 1 && await marcasDe(B.I) === 2,
        'el siguiente manda solo lo que faltaba (al negocio) y queda «done»: el cliente, que ya lo tenía (su marca unaVez), no lo recibe otra vez');
      await RE.pedirTarjeta(B.I.id, true); await RE.pedirTarjeta(B.I.id);
      ok(await enCampana(B.T, Q2.u, 'renta_tarjeta') === 1 && await enCampana(B.T, DUENA, 'biz_renta') === 1 && await fallosEn(B.T.op) === 1 && await alertasDe('notice_stuck', `tarjeta:${B.I.id}`) === 0,
        'y nada más después (sin alerta: quedó)');
    } finally { Object.assign(avisos, stub); FALLA.clear(); }
  }
  {
    // El aviso que no queda NUNCA (avisos dice false siempre: la plantilla o la persona ya no están): cada intento se cuenta y se reintenta pasada su espera
    // (1, 5, 15, 30 min); el que no queda con los reintentos gastados abre UNA alerta para el equipo de dinero (tarjeta:<intención>; notice_stuck desde 0239,
    // «un aviso que no llegó», también en el aviso al equipo; nunca hold_stuck) y deja la
    // intención en «unsent» (final): el barrido ya no la reintenta ni sale rojo por ella.
    const { T, I } = await sinConfirmar();
    const stub = avisos.avisar; let veces = 0;
    avisos.avisar = async (u, t, v, o) => { if (t === 'renta_tarjeta' && o?.ref?.[1] === T.num) { veces++; return false; } return stub(u, t, v, o); };
    try {
      const r = await RE.terminarCobroRenta(await CF.enCamino('renta', T.rid));
      await atrasarCierre(I.id);
      const N = CF.TARJETA_ESPERA_MIN.length; let rojas = 0;
      for (let i = 0; i < N; i++) {
        await atrasarIntento(I.id, CF.TARJETA_ESPERA_MIN[i] + 1);
        if (rojaPor(await barrer(), I.id)) rojas++;
      }
      const J = await intentos(I.id), al = await q1(`select detail->>'es' as es, amount_cents::int as monto from money_alerts where kind = 'notice_stuck' and subject_id = $1`, [`tarjeta:${I.id}`]);
      ok(!r.ok && J.ask === 'unsent' && J.fin && J.n === N + 1 && veces === N + 1 && rojas === N - 1 && await alertasDe('notice_stuck', `tarjeta:${I.id}`) === 1
        && new RegExp(`^${T.num}: el banco no dejó cobrar al recogerla y el aviso «cambia la tarjeta» no le llegó al cliente después de ${N + 1} intentos; el barrido ya no lo manda`).test(al?.es ?? ''),
        `${N + 1} intentos que no quedaron (el del flujo y ${N} del barrido, cada uno pasada su espera; roja en ${rojas}): «unsent» con UNA alerta al equipo («${al?.es}»)`);
      // 0239 · Se nombra por lo que pasó: notice_stuck, nunca hold_stuck («una retención atascada»), y así le llega al equipo (ES/EN).
      const dijo = alEquipo.filter(([t, v]) => t === 'din_alerta' && String(v?.es?.detalle ?? '').startsWith(`${T.num}:`));
      ok(await alertasDe('hold_stuck', `tarjeta:${I.id}`) === 0 && dijo.length === 1 && dijo[0][1].es.que === 'un aviso que no llegó' && dijo[0][1].en.que === 'a notice that did not arrive',
        `la alerta es «un aviso que no llegó» (notice_stuck), no «una retención atascada», y así le llega al equipo una vez («Dinero: ${dijo[0]?.[1]?.es?.que}» · «Money: ${dijo[0]?.[1]?.en?.que}»)`);
      await atrasarIntento(I.id, 24 * 60); await atrasarCierre(I.id, 24 * 60);
      const e = await barrer(); await barrer();
      await RE.pedirTarjeta(I.id, true); await RE.pedirTarjeta(I.id);
      ok((await intentos(I.id)).ask === 'unsent' && veces === N + 1 && !rojaPor(e, I.id) && await alertasDe('notice_stuck', `tarjeta:${I.id}`) === 1 && await fallosEn(T.op) === 1,
        'después, ni el barrido ni otro toque lo reintentan: ni otro intento, ni otra alerta, ni la tarea roja por ella');
      const [e1, e2] = [await db.query(`update offsession_charges set card_ask = 'done' where id = $1::bigint`, [I.id]).then(() => null, (z) => z.message),
        await db.query(`update offsession_charges set card_ask_tries = card_ask_tries + 1 where id = $1::bigint`, [I.id]).then(() => null, (z) => z.message)];
      ok(/cobro_fuera_tarjeta: unsent no pasa a done/.test(e1 ?? '') && new RegExp(`cobro_fuera_tarjeta: los intentos no pasan de ${N + 1} a ${N + 2}`).test(e2 ?? ''), `la base: «unsent» es final (${e1} · ${e2})`);
    } finally { avisos.avisar = stub; }
  }
  {
    // (revisión de 6efa1e5) Dos a la vez sobre la misma intención y el aviso no queda en ninguno: los dos leyeron el mismo intento antes de que el otro lo
    // contara (el doble los junta en el aviso, para que se crucen de verdad); se cuenta UNO, no dos.
    const { T, I } = await sinConfirmar();
    await seCorta(T);
    const stub = avisos.avisar; let llegaron = 0, soltar = null;
    const ambos = new Promise((r) => { soltar = r; });
    avisos.avisar = async (u, t, v, o) => {
      if (t !== 'renta_tarjeta' || o?.ref?.[1] !== T.num) return stub(u, t, v, o);
      if (++llegaron >= 2) soltar();
      // Espera al otro (llega en milisegundos); el tope solo evita colgarse si el otro nunca llega (entonces llegaron = 1 y la comprobación lo dice).
      await Promise.race([ambos, new Promise((r) => setTimeout(r, 3000))]);
      return false;
    };
    let r;
    try { r = await Promise.allSettled([RE.pedirTarjeta(I.id, true), RE.pedirTarjeta(I.id, true)]); } finally { avisos.avisar = stub; }
    const J = await intentos(I.id);
    ok(llegaron === 2 && r.every((x) => x.status === 'rejected' && /no quedó/.test(String(x.reason?.message))) && J.ask === 'marked' && J.n === 1 && await fallosEn(T.op) === 1,
      `dos a la vez, el aviso no queda en ninguno: un solo intento contado (${J.n}), un «no pasó», y los dos dicen que no quedó`);
    await RE.pedirTarjeta(I.id, true);
    ok((await intentos(I.id)).ask === 'done' && avisosR(T.num, 'renta_tarjeta') === 1, 'el siguiente lo manda, una vez');
  }
  // (revisión de 6efa1e5) El proceso se corta entre la alerta tarjeta:<id> y «unsent»: hasta el último intento (el del flujo y los reintentos, directos),
  // y en ese la alerta queda anotada y el proceso muere antes de cerrar.
  const alertaT = async (id) => {
    const L = (await db.query(`select id::text from money_alerts where kind = 'notice_stuck' and subject_id = $1`, [`tarjeta:${id}`])).rows;
    const notas = L.length ? (await db.query(`select action from money_alert_notes where alert_id = $1::bigint order by at desc, id desc`, [L[0].id])).rows : [];
    return { n: L.length, ult: notas[0]?.action ?? null, notas: notas.length };
  };
  async function cortaTrasLaAlerta() {
    const { T, I } = await sinConfirmar();
    const N = CF.TARJETA_ESPERA_MIN.length, stub = avisos.avisar, falla = { si: true };
    avisos.avisar = async (u, t, v, o) => (t === 'renta_tarjeta' && o?.ref?.[1] === T.num && falla.si ? false : stub(u, t, v, o));
    await RE.terminarCobroRenta(await CF.enCamino('renta', T.rid));
    for (let i = 1; i < N; i++) await RE.pedirTarjeta(I.id, true).catch(() => undefined);
    const real = alertas.alertar, dijo = [];
    alertas.alertar = async (...y) => { const v = await real(...y); dijo.push(v); if (y[1] === `tarjeta:${I.id}`) throw new Error('el proceso se cortó'); return v; };
    let e = null;
    try { await RE.pedirTarjeta(I.id, true); } catch (z) { e = z.message; } finally { alertas.alertar = real; }
    const J = await intentos(I.id), A = await alertaT(I.id);
    ok(e === 'el proceso se cortó' && dijo[0] === true && J.ask === 'marked' && J.n === N && A.n === 1 && !A.ult,
      `se corta entre la alerta y «unsent»: sigue «marked» con ${J.n} intentos contados y su alerta abierta (${J.ask})`);
    return { T, I, N, falla, restaurar: () => { avisos.avisar = stub; } };
  }
  {
    // … y el siguiente tampoco queda: el barrido lo retoma pasada su espera, no abre otra alerta (ni otro aviso al equipo) y cierra «unsent».
    const { T, I, N, restaurar } = await cortaTrasLaAlerta();
    const real = alertas.alertar, dijo = [];
    alertas.alertar = async (...y) => { const v = await real(...y); if (y[1] === `tarjeta:${I.id}`) dijo.push(v); return v; };
    let e1, e2;
    try {
      await atrasarCierre(I.id); e1 = await barrer();
      const antes = await intentos(I.id);
      await atrasarIntento(I.id, CF.TARJETA_ESPERA_MIN[N - 1] + 1); e2 = await barrer();
      const J = await intentos(I.id), A = await alertaT(I.id);
      ok(antes.ask === 'marked' && !rojaPor(e1, I.id) && J.ask === 'unsent' && J.n === N + 1 && !rojaPor(e2, I.id) && dijo.length === 1 && dijo[0] === false && A.n === 1 && !A.ult,
        `antes de su espera no lo toca; pasada, el barrido lo retoma: no abre otra alerta (alertar dijo ${dijo[0]}: el equipo no recibe otro aviso) y queda «unsent» (${J.n} intentos)`);
    } finally { alertas.alertar = real; restaurar(); }
    ok(avisosR(T.num, 'renta_tarjeta') === 0, 'y el aviso nunca salió (la alerta sigue abierta para que el equipo se lo diga)');
    // 0239 · El barrido de las alertas no la cierra: la intención quedó «unsent» (el aviso nunca salió). Se corre hasta que no le quede nada que cerrar.
    for (let i = 0; i < 10 && (await alertas.cerrarAlertasResueltas()) > 0; i++);
    const A = await alertaT(I.id);
    ok(A.n === 1 && !A.ult && A.notas === 0, `el barrido de las alertas no cierra la de una intención «unsent» (${A.ult ?? 'abierta'})`);
  }
  {
    // … y el siguiente SÍ queda: «done» y la alerta, que decía que no llegó, se cierra sola (una vez).
    const { T, I, N, falla, restaurar } = await cortaTrasLaAlerta();
    try {
      falla.si = false;
      await atrasarCierre(I.id); await atrasarIntento(I.id, CF.TARJETA_ESPERA_MIN[N - 1] + 1);
      const e = await barrer(); await barrer();
      await RE.pedirTarjeta(I.id, true);
      const J = await intentos(I.id), A = await alertaT(I.id);
      ok(J.ask === 'done' && !rojaPor(e, I.id) && avisosR(T.num, 'renta_tarjeta') === 1 && A.n === 1 && A.ult === 'resuelta_sola' && A.notas === 1,
        `el reintento sí queda: «done», un aviso, y la alerta se cierra sola una vez (${A.ult}, ${A.notas} nota)`);
    } finally { restaurar(); }
  }
  {
    // 0239 (revisión de Fable de 80b2682) · … el siguiente SÍ queda pero cerrar la alerta en el acto falla (va al registro): la intención ya está «done» y
    // nadie la reintenta, y la alerta seguiría diciendo que no le llegó. El barrido de las alertas (cerrarAlertasResueltas) la cierra, con la misma nota que
    // pone cerrarTarjeta y una sola vez.
    const { T, I, N, falla, restaurar } = await cortaTrasLaAlerta();
    const real = alertas.cerrarAlertaSola, err = console.error, dichos = [];
    try {
      falla.si = false;
      alertas.cerrarAlertaSola = async () => { throw new Error('la base no contestó'); };
      console.error = (...x) => { dichos.push(x.join(' ')); };
      await atrasarCierre(I.id); await atrasarIntento(I.id, CF.TARJETA_ESPERA_MIN[N - 1] + 1);
      const e = await barrer();
      alertas.cerrarAlertaSola = real; console.error = err;
      const J = await intentos(I.id), A0 = await alertaT(I.id);
      ok(J.ask === 'done' && !rojaPor(e, I.id) && avisosR(T.num, 'renta_tarjeta') === 1 && A0.n === 1 && !A0.ult && dichos.some((x) => x.includes(`la alerta tarjeta:${I.id} no se cerró sola`)),
        `el reintento sí queda («done», un aviso) pero cerrar la alerta en el acto falla: sigue abierta y lo dice el registro (${A0.ult ?? 'abierta'})`);
      for (let i = 0; i < 10 && !(await alertaT(I.id)).ult; i++) await alertas.cerrarAlertasResueltas();
      const A1 = await alertaT(I.id), nota = (await q1(`select n.note from money_alert_notes n join money_alerts a on a.id = n.alert_id where a.kind = 'notice_stuck' and a.subject_id = $1
        order by n.id desc limit 1`, [`tarjeta:${I.id}`]))?.note;
      ok(A1.ult === 'resuelta_sola' && A1.notas === 1 && nota === `${alertas.CERRADA_TARJETA.es} · ${alertas.CERRADA_TARJETA.en}`,
        `el barrido de las alertas la cierra sola: una nota, la misma que pone cerrarTarjeta («${String(nota).slice(0, 70)}…»)`);
      await alertas.cerrarAlertasResueltas(); await RE.pedirTarjeta(I.id, true); await barrer();
      const A2 = await alertaT(I.id);
      ok(A2.notas === 1 && A2.ult === 'resuelta_sola' && avisosR(T.num, 'renta_tarjeta') === 1, 'otra pasada del barrido de las alertas, otro toque y el de los cobros: ninguna nota ni aviso más');
    } finally { alertas.cerrarAlertaSola = real; console.error = err; restaurar(); }
  }
  {
    // 0239 (revisión de Fable de 80b2682) · El equipo la resuelve mientras cerrarAlertaSola espera el candado de la alerta (lo tiene otra transacción): al
    // tomarlo ve esa «resuelta» y no anota «resuelta_sola» detrás (antes lo miraba quien llamaba, antes del candado).
    const { I, restaurar } = await cortaTrasLaAlerta();
    restaurar();
    const sujeto = `tarjeta:${I.id}`, k = await db.connect();
    let p = null;
    try {
      await k.query('begin');
      const al = (await k.query(`select id::text from money_alerts where kind = 'notice_stuck' and subject_id = $1 for update`, [sujeto])).rows[0].id;
      p = alertas.cerrarAlertaSola('notice_stuck', sujeto, { es: 'Cerrada sola: prueba din9t4.', en: 'Closed by itself: din9t4 test.' });
      let espera = false;
      for (let i = 0; i < 100 && !espera; i++) {
        await new Promise((r) => setTimeout(r, 50));
        espera = await n1(`select count(*)::int as n from pg_stat_activity where wait_event_type = 'Lock' and query like '%from money_alerts a where a.kind = $1 and a.subject_id = $2 for update%'`) > 0;
      }
      await k.query(`insert into money_alert_notes (alert_id, action, staff_id, note) values ($1::bigint, 'resuelta', $2::uuid, 'Prueba din9t4: ya se lo dije al cliente.')`, [al, Q.u]);
      await k.query('commit');
      const quedo = await p, A = await alertaT(I.id);
      ok(espera && quedo === false && A.ult === 'resuelta' && A.notas === 1,
        `el equipo la resolvió mientras cerrarAlertaSola esperaba su candado: no anota «resuelta_sola» detrás (esperó: ${espera}; anotó: ${quedo}; ${A.ult}, ${A.notas} nota)`);
    } finally { await k.query('rollback').catch(() => undefined); k.release(); if (p) await p.catch(() => undefined); }
  }
  {
    // 0239 · La base: una alerta por aviso con cualquiera de los dos tipos, por alertar de verdad. (a) La app anterior escribe hold_stuck en un aviso nuevo:
    // vale, y es LA alerta de ese aviso (la nueva no abre otra ni avisa otra vez al equipo). (b) Ya es notice_stuck: la app anterior no abre otra. (c) Dos a
    // la vez, una de cada tipo: una alerta y un aviso al equipo. El equipo (Admin y Finanzas de la ciudad) existe en la base de pruebas; si no, uno de esta
    // corrida (y se quita al final: estado, no se borra).
    const sid = () => `9${String(crypto.randomInt(1e9)).padStart(9, '0')}${String(crypto.randomInt(1e6)).padStart(6, '0')}`;
    const hay = await n1(`select count(*)::int as n from staff_members m where m.status = 'active' and m.role in ('admin', 'finanzas') and (cardinality(m.cities) = 0 or 'hzl' = any(m.cities))`);
    if (!hay) await db.query(`insert into staff_members (user_id, role, cities, status, added_by) values ($1::uuid, 'finanzas', '{hzl}', 'active', $1::uuid)`, [Q.u]);
    const a = `tarjeta:${sid()}`, b = `aviso:${sid()}`, c = `tarjeta:${sid()}`;
    const x = { monto: 100, negocio: Q.b, ciudad: 'hzl', detalle: { es: `Prueba din9t4 (0239) ${a}`, en: `Test din9t4 (0239) ${a}` } };
    const n0 = alEquipo.length;
    try {
      const r = [await alertas.alertar('hold_stuck', a, x), await alertas.alertar('notice_stuck', a, x), await alertas.alertar('notice_stuck', b, x), await alertas.alertar('hold_stuck', b, x)];
      const r2 = await Promise.all([alertas.alertar('notice_stuck', c, x), alertas.alertar('hold_stuck', c, x)]);
      const de = async (suj) => (await db.query(`select kind from money_alerts where subject_id = $1 order by id`, [suj])).rows.map((y) => y.kind).join();
      const alE = alEquipo.slice(n0).filter(([t, v]) => t === 'din_alerta' && v?.es?.detalle === x.detalle.es);
      ok(r.join() === 'true,false,true,false' && await de(a) === 'hold_stuck' && await de(b) === 'notice_stuck',
        `la app anterior (hold_stuck) y la nueva (notice_stuck) no abren dos alertas del mismo aviso (${r.join()} · ${await de(a)} · ${await de(b)})`);
      ok(r2.filter(Boolean).length === 1 && !(await de(c)).includes(',') && alE.length === 3,
        `dos a la vez, una de cada tipo: una alerta y un aviso al equipo por aviso (${r2.join()} · ${await de(c)} · ${alE.length} avisos al equipo)`);
    } finally {
      // No se quedan abiertas en la base compartida: el equipo las marca resueltas (como en Super Admin).
      for (const suj of [a, b, c]) for (const { id } of (await db.query(`select id::text from money_alerts where subject_id = $1`, [suj])).rows)
        await alertas.notaAlerta({ id: Q.u, cities: [] }, id, 'resuelta', 'Prueba din9t4 (0239): no es una alerta de verdad.');
      if (!hay) await db.query(`update staff_members set status = 'removed', updated_at = now() where user_id = $1::uuid`, [Q.u]);
    }
  }
  {
    // 0239 · La migración: las ABIERTAS hold_stuck de un aviso que no llegó (aviso:, tarjeta:) pasan a notice_stuck con sus notas (también con dueño o
    // reabiertas); las resueltas (por el equipo o solas) se quedan; la que ya tiene su notice_stuck no se mueve (una por tipo y objeto); las demás hold_stuck
    // no se tocan; y otra vez no mueve nada. Se corre la sentencia TAL CUAL está en la migración, dentro de una transacción que se deshace (nada queda en la
    // base compartida), con las filas «de antes de 0239» puestas sin disparadores (modo réplica, solo esa transacción).
    const mig = fs.readFileSync(path.join(RAIZ, 'packages/db/migrations/0239_aviso_que_no_llego.sql'), 'utf8');
    const mover = /\nupdate money_alerts a set kind = 'notice_stuck'\n[\s\S]*?;\n/.exec(mig)?.[0] ?? null;
    const sid = () => `9${String(crypto.randomInt(1e9)).padStart(9, '0')}${String(crypto.randomInt(1e6)).padStart(6, '0')}`;
    const S = { abierta: `tarjeta:${sid()}`, cargo: `tarjeta:${sid()}`, resuelta: `tarjeta:${sid()}`, sola: `aviso:${sid()}`, reabierta: `aviso:${sid()}`, ya: `aviso:${sid()}`, otra: `liberar:${sid()}` };
    const k = await db.connect();
    try {
      await k.query('begin'); await k.query(`set local session_replication_role = replica`); await k.query(`set local lock_timeout = '5s'`);
      const ins = async (kind, suj) => (await k.query(`insert into money_alerts (kind, subject_id, detail) values ($1, $2, '{"es":"din9t4 (0239)","en":"din9t4 (0239)"}'::jsonb) returning id::text`, [kind, suj])).rows[0].id;
      const nota = (id, accion) => k.query(`insert into money_alert_notes (alert_id, action, staff_id, note) values ($1::bigint, $2::text, case when $2::text = 'resuelta_sola' then null else $3::uuid end, 'Prueba din9t4 (0239).')`, [id, accion, Q.u]);
      const id = {};
      for (const [z, suj] of Object.entries(S)) id[z] = await ins('hold_stuck', suj);
      id.yaN = await ins('notice_stuck', S.ya);
      await nota(id.cargo, 'me_hago_cargo'); await nota(id.resuelta, 'resuelta'); await nota(id.sola, 'resuelta_sola'); await nota(id.reabierta, 'resuelta'); await nota(id.reabierta, 'reabierta');
      const r1 = mover ? await k.query(mover) : null, r2 = mover ? await k.query(mover) : null;
      const tipo = async (z) => (await k.query(`select kind from money_alerts where id = $1::bigint`, [id[z]])).rows[0].kind;
      const notasDe = async (z) => Number((await k.query(`select count(*)::int as n from money_alert_notes where alert_id = $1::bigint`, [id[z]])).rows[0].n);
      ok(!!mover && await tipo('abierta') === 'notice_stuck' && await tipo('cargo') === 'notice_stuck' && await notasDe('cargo') === 1 && await tipo('reabierta') === 'notice_stuck' && await notasDe('reabierta') === 2,
        'la migración: las abiertas de aviso: y tarjeta: (también con dueño o reabiertas) pasan a notice_stuck, con sus notas');
      ok(await tipo('resuelta') === 'hold_stuck' && await tipo('sola') === 'hold_stuck' && await tipo('ya') === 'hold_stuck' && await tipo('yaN') === 'notice_stuck' && await tipo('otra') === 'hold_stuck' && r2?.rowCount === 0,
        `… las resueltas se quedan, la que ya tenía su notice_stuck no se mueve (una por tipo y objeto), las demás hold_stuck no se tocan, y otra vez no mueve nada (${r1?.rowCount} y ${r2?.rowCount})`);
    } finally { await k.query('rollback').catch(() => undefined); k.release(); }
  }
  {
    // La cancelaron entretanto (ya no hay cobro en camino que lo impida): no se toca.
    const { T, I } = await sinConfirmar();
    await seCorta(T);
    const c = await RE.rentaCliente(Q.u, T.num, 'cancelar');
    await atrasarCierre(I.id);
    await CF.barrerCobrosFuera(); await CF.barrerCobrosFuera();
    const J = await tarjeta(I.id), x = await rnt(T.rid);
    ok(c.ok && x.st === 'cancelled' && !x.cf && J.ask === 'skipped' && J.cuando && avisosR(T.num, 'renta_tarjeta') === 0 && await fallosEn(T.op) === 0 && !/cambiar la tarjeta/.test(queDe(T.num)),
      'la cancelaron entretanto: no se toca (skipped), sin aviso ni «no pasó»');
    ok(P.veces(I.hold) === 1 && J.fin === 'released', 'el depósito sí se suelta, una vez');
  }
  {
    // La recogió entretanto (otro toque, otro cobro que pasó): la renta que salió no se toca.
    const { T, I } = await sinConfirmar();
    await seCorta(T);
    P.para = T.pref; P.plan = [];
    const r = await RE.rentaNegocio(Q.b, T.num, { que: 'recogio' }, Q.u);
    await atrasarCierre(I.id);
    await CF.barrerCobrosFuera(); await CF.barrerCobrosFuera();
    const J = await tarjeta(I.id), x = await rnt(T.rid);
    ok(r.ok && x.st === 'out' && !x.cf && J.ask === 'skipped' && avisosR(T.num, 'renta_tarjeta') === 0 && await fallosEn(T.op) === 0, 'salió entretanto (otro toque que cobró): no se toca (skipped), sin aviso ni «no pasó»');
  }
  {
    // Otro cobro de la renta va en camino (otro toque que Stripe no contestó): el «no» viejo ya no se aplica; el nuevo decide.
    const { T, I } = await sinConfirmar();
    await seCorta(T);
    P.para = T.pref; P.plan = ['red'];
    await RE.rentaNegocio(Q.b, T.num, { que: 'recogio' }, Q.u);
    await atrasarCierre(I.id);
    await CF.barrerCobrosFuera();
    const x = await rnt(T.rid);
    ok((await tarjeta(I.id)).ask === 'skipped' && x.st === 'held' && !x.cf && avisosR(T.num, 'renta_tarjeta') === 0 && await fallosEn(T.op) === 0, 'otro cobro de la renta en camino: el «no» de antes ya no se aplica (skipped)');
    P.plan = [];
  }
  {
    // Dos terminan la MISMA intención y el banco les dice que no a los dos (antes: dos «no pasó» y dos avisos): una vez.
    const T = await renta(Q);
    P.para = T.pref; P.plan = ['red'];
    await RE.rentaNegocio(Q.b, T.num, { que: 'recogio' }, Q.u);
    const a = await CF.enCamino('renta', T.rid);
    P.plan = ['no', 'no'];
    const [u, v] = await Promise.all([RE.terminarCobroRenta(a), RE.terminarCobroRenta(a, true)]);
    P.plan = [];
    const J = await tarjeta(a.id), x = await rnt(T.rid);
    ok(!u.ok && !v.ok && J.st === 'failed' && J.ask === 'done' && x.cf && avisosR(T.num, 'renta_tarjeta') === 1 && await fallosEn(T.op) === 1 && P.veces(a.hold) === 1,
      'dos «no» a la vez sobre la misma intención: un «no pasó», un aviso, el depósito suelto una vez');
    // La base: «se debe» solo entra con el rechazo de una renta, y lo aplicado no vuelve atrás.
    let e1 = null, e2 = null;
    try { await db.query(`update offsession_charges set card_ask = 'marked' where id = $1::bigint`, [a.id]); } catch (z) { e1 = z.message; }
    const T2 = await renta(Q);
    P.para = T2.pref; P.plan = ['red'];
    await RE.rentaNegocio(Q.b, T2.num, { que: 'recogio' }, Q.u);
    P.plan = [];
    const b = await CF.enCamino('renta', T2.rid);
    try { await db.query(`update offsession_charges set card_ask = 'owed' where id = $1::bigint`, [b.id]); } catch (z) { e2 = z.message; }
    ok(/cobro_fuera_tarjeta: done no pasa a marked/.test(e1 ?? '') && /cobro_fuera_tarjeta: nada no pasa a owed/.test(e2 ?? ''), `la base: lo aplicado no vuelve atrás y «se debe» solo entra con el rechazo (${e1} · ${e2})`);
  }

  console.log('6 · Rentas: dos detalles del «cambia la tarjeta» (29 nov, 0241): la tarjeta ya cambiada, el depósito que el barrido no retiene y el aviso de más al negocio');
  const otraTarjeta = () => `pm_sim_visa_4242_${crypto.randomBytes(4).toString('hex')}`;
  // Lo que se le dijo al negocio de ESTA renta ({que} de cada biz_renta) y el último «no pasó» de su línea de tiempo.
  const negDe = (num) => avisados.filter((a) => a[0] === 'b' && a[2] === 'biz_renta' && a[4]?.ref?.[1] === num).map((a) => a[3]?.que ?? {});
  const fallaTexto = (op) => q1(`select note->>'es' as es, note->>'en' as en from operation_events where operation_id = $1::bigint and kind = 'payment_failed' order by id desc limit 1`, [op]);
  // Otra transacción tiene la fila: espera hasta ver en pg_stat_activity a quien la espera (con esa sentencia).
  const esperaCandado = async (patron) => {
    for (let i = 0; i < 100; i++) {
      await new Promise((r) => setTimeout(r, 50));
      if (await n1(`select count(*)::int as n from pg_stat_activity where wait_event_type = 'Lock' and query like $1`, [patron]) > 0) return true;
    }
    return false;
  };
  {
    // (a) El banco esperaba que el cliente confirmara el cobro de la renta; vence y el negocio vuelve a tocar «La recogió». Mientras el cobro sigue en camino
    // el servidor no deja cambiar la tarjeta (revisión de 21392bd); el cliente la cambia en el instante entre el rechazo y pedirTarjeta (ya no hay nada en
    // camino: la intención está rechazada), por la acción de verdad. Antes: card_failed, «cambia la tarjeta» al cliente con la tarjeta ya cambiada y el
    // negocio leía «ya le pedimos cambiarla».
    const { T, I } = await sinConfirmar();
    const nueva = otraTarjeta();
    const c0 = await RE.rentaCliente(Q.u, T.num, 'tarjeta', nueva);
    ok(!c0.ok && c0.msg?.es === 'Hay otro cobro de esta renta en camino: se termina solo en unos minutos. Vuelve a intentarlo después.' && (await q1(`select payment_method as pm from rentals where id = $1::bigint`, [T.rid])).pm === Q.pm,
      `con el cobro todavía en camino (su verificación ya venció) el servidor no deja cambiar la tarjeta («${c0.msg?.es}»)`);
    const realSd = CF.soltarDepositoDe; let c = null;
    CF.soltarDepositoDe = async (...y) => { c = await RE.rentaCliente(Q.u, T.num, 'tarjeta', nueva); return realSd(...y); };
    let r;
    try { r = await RE.rentaNegocio(Q.b, T.num, { que: 'recogio' }, Q.u); } finally { CF.soltarDepositoDe = realSd; }
    ok(c?.ok && negDe(T.num).length === 0, 'rechazada la intención, el cliente sí puede cambiarla (la de la renta no había fallado: al negocio nada)');
    const J = await tarjeta(I.id), S = await dicho(I.id), x = await rnt(T.rid), f = await fallaTexto(T.op);
    ok(!r.ok && /^La tarjeta anterior de .+ no pasó: no se cobró nada y se soltó el depósito de \$50\. Ya la había cambiado por otra: vuelve a tocar «La recogió» para cobrar con la nueva\.$/.test(r.msg.es)
      && /^.+'s previous card did not go through: nothing was charged and the \$50 deposit was released\. They had already changed it: tap «Picked up» again to charge the new one\.$/.test(r.msg.en),
      `vence y el negocio toca otra vez: lee que la tarjeta anterior no pasó y que vuelva a tocar («${r.msg.es}»)`);
    ok(J.ask === 'done' && S.cambiada === true && S.sabe === false && !x.cf && x.st === 'held' && avisosR(T.num, 'renta_tarjeta') === 0 && negDe(T.num).length === 0,
      'sin card_failed ni «cambia la tarjeta» al cliente (ya la cambió); anotado que ya tenía otra (card_ask_changed) y «done»');
    ok(await fallosEn(T.op) === 1 && /^El banco no dejó cobrar al recoger con la tarjeta anterior \(no confirmó el cobro de la renta con su banco\); ya la había cambiado por otra$/.test(f?.es ?? '')
      && /^Declined at pickup with the previous card \(the rent charge was not confirmed with the bank\); they had already changed it$/.test(f?.en ?? ''), `la línea de tiempo: un «no pasó» que dice que fue con la anterior («${f?.es}»)`);
    ok(P.veces(I.hold) === 1 && J.fin === 'released', 'el depósito de esa intención (con la tarjeta anterior) se suelta, una vez');
    P.para = T.pref; P.plan = [];
    const r2 = await RE.rentaNegocio(Q.b, T.num, { que: 'recogio' }, Q.u);
    const K = await intR(T.rid), conNueva = P.pms.filter(([k, pm]) => k.startsWith(K.k) && pm === nueva).length;
    ok(r2.ok && (await rnt(T.rid)).st === 'out' && K.id !== I.id && conNueva === 2 && (await q1(`select pm from offsession_charges where id = $1::bigint`, [K.id])).pm === nueva,
      `vuelve a tocar «La recogió»: otra intención con la tarjeta nueva (el depósito y la renta: ${conNueva}) y la renta sale`);
  }
  {
    // (a) Lo mismo cuando lo aplica el barrido (el proceso se cortó después de rechazar): al negocio, que no tocó, su aviso dice que ya la cambió; si no
    // queda, el reintento dice lo mismo (card_ask_changed) y al cliente nada.
    const { T, I } = await sinConfirmar();
    await seCorta(T);
    ok((await RE.rentaCliente(Q.u, T.num, 'tarjeta', otraTarjeta())).ok, 'rechazada la intención (sin nada en camino), el cliente cambia la tarjeta');
    await atrasarCierre(I.id);
    const real = avisos.avisarNegocio; let veces = 0;
    avisos.avisarNegocio = async (b, t, v, o) => (t === 'biz_renta' && o?.ref?.[1] === T.num && o?.unaVez && ++veces === 1 ? false : real(b, t, v, o));
    let e;
    try {
      e = await barrer();
      let J = await intentos(I.id);
      const S = await dicho(I.id);
      ok(J.ask === 'marked' && J.n === 1 && rojaPor(e, I.id) && S.cambiada === true && !(await rnt(T.rid)).cf && avisosR(T.num, 'renta_tarjeta') === 0 && negDe(T.num).length === 0,
        'el barrido lo aplica con la tarjeta ya cambiada: ni card_failed ni aviso al cliente; el del negocio no quedó una vez (un intento, la tarea roja)');
      await atrasarIntento(I.id, CF.TARJETA_ESPERA_MIN[0] + 1);
      e = await barrer();
      J = await intentos(I.id);
      const q = negDe(T.num);
      ok(J.ask === 'done' && !rojaPor(e, I.id) && q.length === 1 && avisosR(T.num, 'renta_tarjeta') === 0
        && q[0].es === 'no confirmó el cobro de la renta con su banco · no se cobró nada y se soltó el depósito de $50; ya había cambiado la tarjeta: vuelve a tocar «La recogió» para cobrar con la nueva'
        && q[0].en === 'did not confirm the rent charge with their bank · nothing was charged and the $50 deposit was released; they had already changed the card: tap «Picked up» again to charge the new one',
        `el reintento le manda el suyo al negocio, que dice lo mismo («${q[0]?.es}»); al cliente nada`);
    } finally { avisos.avisarNegocio = real; }
  }
  {
    // (a) Y si el del negocio no llega nunca: la alerta dice lo que pasó (ya la había cambiado: que el negocio vuelva a tocar), no «la tarjeta que no pasó».
    const { T, I } = await sinConfirmar();
    await seCorta(T);
    ok((await RE.rentaCliente(Q.u, T.num, 'tarjeta', otraTarjeta())).ok, 'rechazada la intención (sin nada en camino), el cliente cambia la tarjeta');
    await atrasarCierre(I.id);
    const real = avisos.avisarNegocio, N = CF.TARJETA_ESPERA_MIN.length;
    avisos.avisarNegocio = async (b, t, v, o) => (t === 'biz_renta' && o?.ref?.[1] === T.num && o?.unaVez ? false : real(b, t, v, o));
    try {
      await barrer();
      for (let i = 0; i < N; i++) { await atrasarIntento(I.id, CF.TARJETA_ESPERA_MIN[i] + 1); await barrer(); }
    } finally { avisos.avisarNegocio = real; }
    const J = await intentos(I.id), al = await q1(`select detail->>'es' as es, detail->>'en' as en from money_alerts where kind = 'notice_stuck' and subject_id = $1`, [`tarjeta:${I.id}`]);
    ok(J.ask === 'unsent' && J.n === N + 1 && avisosR(T.num, 'renta_tarjeta') === 0
      && new RegExp(`^${T.num}: el banco no dejó cobrar al recogerla con la tarjeta anterior \\(el cliente ya la había cambiado\\) y el aviso no le llegó al negocio después de ${N + 1} intentos; el barrido ya no lo manda\\. La renta sigue apartada con la tarjeta nueva: dile al negocio que vuelva a tocar «La recogió»\\.$`).test(al?.es ?? '')
      && /: the bank declined at pickup with the previous card \(the customer had already changed it\) and the notice did not reach the business after \d+ attempts; the sweep no longer sends it\. The rental is still on hold with the new card: tell the business to tap «Picked up» again\.$/.test(al?.en ?? ''),
      `si el del negocio no llega nunca, «unsent» con su alerta que dice lo que pasó («${al?.es}»)`);
  }
  {
    // (a) A la vez: el cliente cambia la tarjeta (su sentencia tiene la fila de la renta, sin terminar) mientras se aplica el «no»: pedirTarjeta espera la
    // fila y ve la nueva.
    const { T, I } = await sinConfirmar();
    await seCorta(T);
    const k = await db.connect();
    let p = null;
    try {
      await k.query('begin');
      await k.query(`update rentals set payment_method = $2, card_failed = false, updated_at = now() where id = $1::bigint`, [T.rid, otraTarjeta()]);
      p = RE.pedirTarjeta(I.id, true);
      const espera = await esperaCandado('%card_failed as cf, payment_method as pm from rentals where id = $1::bigint for update%');
      await k.query('commit');
      const v = await p; p = null;
      const S = await dicho(I.id);
      ok(espera && v === 'cambiada' && S.cambiada === true && (await tarjeta(I.id)).ask === 'done' && !(await rnt(T.rid)).cf && avisosR(T.num, 'renta_tarjeta') === 0 && /ya había cambiado la tarjeta/.test(negDe(T.num)[0]?.es ?? ''),
        `el cliente cambia la tarjeta en otra transacción mientras se aplica el «no»: pedirTarjeta espera la fila de la renta (esperó: ${espera}) y ve la nueva (${v}): ni card_failed ni aviso al cliente`);
    } finally { await k.query('rollback').catch(() => undefined); k.release(); if (p) await p.catch(() => undefined); }
  }
  {
    // (a) Y al revés: pedirTarjeta marcó card_failed en su transacción (sin terminar) cuando el cliente cambia la tarjeta: rentaCliente espera la fila, lee
    // que no había pasado y le avisa al negocio, que leyó «cuando lo haga, te avisamos» (antes lo leía de antes, sin candado, y ese aviso no salía).
    const T = await renta(Q), k = await db.connect();
    let p = null;
    try {
      await k.query('begin');
      await k.query(`update rentals set card_failed = true, updated_at = now() where id = $1::bigint`, [T.rid]);
      p = RE.rentaCliente(Q.u, T.num, 'tarjeta', otraTarjeta());
      const espera = await esperaCandado(`%select card_failed as cf from rentals where id = $1::bigint and (status in ('held', 'out')%for update%`);
      await k.query('commit');
      const c = await p; p = null;
      const q = negDe(T.num);
      ok(espera && c.ok && !(await rnt(T.rid)).cf && q.length === 1 && q[0].es === 'cambió la tarjeta · ya puedes entregarla',
        `rentaCliente espera la fila (esperó: ${espera}), lee que la tarjeta no había pasado y el negocio recibe «${q[0]?.es}»`);
    } finally { await k.query('rollback').catch(() => undefined); k.release(); if (p) await p.catch(() => undefined); }
  }
  {
    // (b) El depósito queda en camino (Stripe no contestó: el negocio lee «te avisamos cuando se cobre») y, al reintentarlo el barrido, el banco no deja
    // retenerlo: «cambia la tarjeta» al cliente y el aviso al negocio (antes nada: seguía esperando el «te avisamos»).
    const T = await renta(Q);
    P.para = T.pref; P.plan = []; P.planRet = ['red', 'no'];
    const r = await RE.rentaNegocio(Q.b, T.num, { que: 'recogio' }, Q.u);
    const I = await intR(T.rid);
    ok(!r.ok && r.enCamino && /Te avisamos cuando se cobre/.test(r.msg.es) && I.st === 'pending' && !I.hold && P.holdsCon(T.pref) === 0, `el depósito sin respuesta: queda en camino («${r.msg.es}»)`);
    await atrasar('renta', T.rid, 3);
    await CF.barrerCobrosFuera();
    const J = await tarjeta(I.id), q = negDe(T.num);
    ok(P.planRet.length === 0 && J.st === 'failed' && J.err === 'deposito_rechazado' && J.ask === 'done' && (await rnt(T.rid)).cf && avisosR(T.num, 'renta_tarjeta') === 1 && P.cobrosCon(T.pref) === 0 && await fallosEn(T.op) === 1,
      'el barrido lo reintenta y el banco no deja retenerlo: no se cobra nada; card_failed, un «no pasó» y «cambia la tarjeta» al cliente, una vez');
    ok(q.length === 1 && q[0].es === 'el depósito que quedó en camino no quedó retenido · no se cobró nada; ya le pedimos cambiar la tarjeta'
      && q[0].en === 'the deposit that was in progress was not held · nothing was charged; we asked them to change the card', `y al negocio, que leyó «te avisamos», su aviso («${q[0]?.es}»)`);
    await CF.barrerCobrosFuera();
    ok(negDe(T.num).length === 1 && avisosR(T.num, 'renta_tarjeta') === 1, 'otro barrido no lo repite');
    P.planRet = [];
  }
  {
    // (b) Lo mismo y el proceso se corta antes de los avisos: el barrido de «cambia la tarjeta» los manda pasada la gracia, con el motivo anotado.
    const T = await renta(Q);
    P.para = T.pref; P.plan = []; P.planRet = ['red', 'no'];
    await RE.rentaNegocio(Q.b, T.num, { que: 'recogio' }, Q.u);
    const I = await intR(T.rid);
    await atrasar('renta', T.rid, 3);
    const real = avisos.avisar;
    avisos.avisar = async (u, t, v, o) => { if (t === 'renta_tarjeta' && o?.ref?.[1] === T.num) throw new Error('el proceso se cortó'); return real(u, t, v, o); };
    try { await barrer(); } finally { avisos.avisar = real; }
    let J = await tarjeta(I.id);
    ok(J.st === 'failed' && J.ask === 'marked' && negDe(T.num).length === 0 && avisosR(T.num, 'renta_tarjeta') === 0, 'se corta antes de los avisos: «marked», sin avisos todavía');
    await atrasarCierre(I.id);
    await barrer();
    J = await tarjeta(I.id);
    const q = negDe(T.num);
    ok(J.ask === 'done' && avisosR(T.num, 'renta_tarjeta') === 1 && q.length === 1 && q[0].es === 'el depósito no quedó retenido al recogerla · no se cobró nada; ya le pedimos cambiar la tarjeta'
      && q[0].en === 'the deposit was not held at pickup · nothing was charged; we asked them to change the card', `el barrido los manda, una vez (al negocio: «${q[0]?.es}»)`);
    P.planRet = [];
  }
  {
    // (2) El negocio toca «La recogió», el banco dice que no y el aviso al cliente no queda: el negocio lo lee en la respuesta y queda anotado que ya lo
    // sabe; el reintento del barrido le manda el suyo al cliente y nada al negocio (antes: «nadie más se lo dijo», un aviso de más).
    const T = await renta(Q);
    P.para = T.pref; P.plan = ['no'];
    const real = avisos.avisar; let veces = 0;
    avisos.avisar = async (u, t, v, o) => (t === 'renta_tarjeta' && o?.ref?.[1] === T.num && ++veces === 1 ? false : real(u, t, v, o));
    try {
      const r = await RE.rentaNegocio(Q.b, T.num, { que: 'recogio' }, Q.u);
      const I = await intR(T.rid);
      let J = await intentos(I.id);
      ok(!r.ok && /Ya le pedimos cambiarla; cuando lo haga, te avisamos/.test(r.msg.es) && J.ask === 'marked' && J.n === 1 && (await dicho(I.id)).sabe === true && negDe(T.num).length === 0,
        `el negocio toca y el aviso al cliente no queda: lo lee en la respuesta («${r.msg.es}») y queda anotado que ya lo sabe`);
      await atrasarCierre(I.id); await atrasarIntento(I.id, CF.TARJETA_ESPERA_MIN[0] + 1);
      const e = await barrer();
      J = await intentos(I.id);
      ok(J.ask === 'done' && !rojaPor(e, I.id) && avisosR(T.num, 'renta_tarjeta') === 1 && negDe(T.num).length === 0, 'el reintento del barrido le manda el suyo al cliente y nada al negocio');
    } finally { avisos.avisar = real; }
  }
  {
    // (2) A la vez: el flujo anota que el negocio ya lo sabe (su sentencia tiene la intención, sin terminar) mientras el reintento del barrido la toma: el
    // barrido espera la fila y lee que ya lo sabe; no le manda el suyo. (Antes de eso, se cortó antes de contestarle: sin anotar.)
    const T = await renta(Q);
    P.para = T.pref; P.plan = ['no'];
    const real = avisos.avisar;
    avisos.avisar = async (u, t, v, o) => { if (t === 'renta_tarjeta' && o?.ref?.[1] === T.num) throw new Error('el proceso se cortó'); return real(u, t, v, o); };
    let e = null;
    try { await RE.rentaNegocio(Q.b, T.num, { que: 'recogio' }, Q.u); } catch (z) { e = z.message; } finally { avisos.avisar = real; }
    const I = await intR(T.rid);
    ok(e === 'el proceso se cortó' && (await tarjeta(I.id)).ask === 'marked' && (await dicho(I.id)).sabe === false, 'se cortó antes de contestarle al negocio: «marked» y sin anotar que ya lo sabe');
    const k = await db.connect();
    let p = null;
    try {
      await k.query('begin');
      await k.query(`update offsession_charges set card_ask_tries = card_ask_tries + 1, card_ask_biz_told = true where id = $1::bigint and card_ask = 'marked' and not card_ask_biz_told`, [I.id]);
      p = RE.pedirTarjeta(I.id, true);
      const espera = await esperaCandado(`%from offsession_charges c where c.id = $1::bigint and c.kind = 'renta' for update%`);
      await k.query('commit');
      const v = await p; p = null;
      ok(espera && v === 'pedida' && (await tarjeta(I.id)).ask === 'done' && avisosR(T.num, 'renta_tarjeta') === 1 && negDe(T.num).length === 0,
        `el barrido espera la intención (esperó: ${espera}), lee que el negocio ya lo sabe y le manda el suyo solo al cliente`);
    } finally { await k.query('rollback').catch(() => undefined); k.release(); if (p) await p.catch(() => undefined); }
  }
  {
    // (2, revisión de 21392bd) Que el negocio ya lo sabe va en la MISMA sentencia que cuenta el intento: si esa sentencia falla (el flujo no llega a
    // contestarle al negocio), no queda anotado y el barrido sí le avisa. Antes iba en su propia sentencia antes de contar: quedaba «ya lo sabe» y nadie le
    // avisaba.
    const T = await renta(Q);
    P.para = T.pref; P.plan = ['no'];
    const realA = avisos.avisar, realDb = D.db; let e = null;
    avisos.avisar = async (u, t, v, o) => (t === 'renta_tarjeta' && o?.ref?.[1] === T.num ? false : realA(u, t, v, o));
    D.db = () => { const x = realDb(); return new Proxy(x, { get: (o, k) => (k === 'query' ? (q, a) => (/set card_ask_tries = card_ask_tries \+ 1/.test(String(q)) ? Promise.reject(new Error('la base no contestó')) : o.query(q, a))
      : typeof o[k] === 'function' ? o[k].bind(o) : o[k]) }); };
    try { await RE.rentaNegocio(Q.b, T.num, { que: 'recogio' }, Q.u); } catch (z) { e = z.message; } finally { avisos.avisar = realA; D.db = realDb; }
    const I = await intR(T.rid);
    let J = await intentos(I.id);
    ok(e === 'la base no contestó' && J.ask === 'marked' && J.n === 0 && (await dicho(I.id)).sabe === false && negDe(T.num).length === 0,
      `el aviso al cliente no quedó y la sentencia que cuenta el intento falla (el negocio recibe un error, no «ya le pedimos cambiarla»): sin anotar que ya lo sabe (${J.ask}, ${J.n})`);
    await atrasarCierre(I.id);
    const e2 = await barrer();
    J = await intentos(I.id);
    const q = negDe(T.num);
    ok(J.ask === 'done' && !rojaPor(e2, I.id) && avisosR(T.num, 'renta_tarjeta') === 1 && q.length === 1 && q[0].es === 'la tarjeta no pasó al recogerla · no se cobró nada y se soltó el depósito de $50; ya le pedimos cambiar la tarjeta',
      `el barrido le manda el suyo al cliente y al negocio, que no leyó nada («${q[0]?.es}»)`);
  }
  {
    // (revisión de 21392bd) Ya aplicado («marked») y la renta ya no lo espera (la cancelaron): «nada» y sin avisos (antes «pedida»: el negocio que tocó
    // leía «ya le pedimos cambiarla» de una renta que ya no estaba apartada); lo mismo una vez cerrado.
    const { T, I } = await sinConfirmar();
    const realA = avisos.avisar; let e = null;
    avisos.avisar = async (u, t, v, o) => { if (t === 'renta_tarjeta' && o?.ref?.[1] === T.num) throw new Error('el proceso se cortó'); return realA(u, t, v, o); };
    try { await RE.terminarCobroRenta(await CF.enCamino('renta', T.rid)); } catch (z) { e = z.message; } finally { avisos.avisar = realA; }
    const c = await RE.rentaCliente(Q.u, T.num, 'cancelar');
    const m = { es: 'x', en: 'x' }, v1 = await RE.pedirTarjeta(I.id, false, { m, neg: null }), v2 = await RE.pedirTarjeta(I.id, false, { m, neg: null });
    ok(e === 'el proceso se cortó' && c.ok && v1 === 'nada' && v2 === 'nada' && (await tarjeta(I.id)).ask === 'done' && avisosR(T.num, 'renta_tarjeta') === 0 && !negDe(T.num).some((q) => /tarjeta/.test(q.es ?? '')),
      `«marked» y la renta cancelada después: pedirTarjeta dice «${v1}» (y «${v2}» ya cerrado), «done» y sin aviso de tarjeta (al negocio solo el de la cancelación)`);
  }
  const pmDe = async (rid) => (await q1(`select payment_method as pm from rentals where id = $1::bigint`, [rid])).pm;
  const CAMINO_OTRO_ES = 'Hay otro cobro de esta renta en camino: se termina solo en unos minutos. Vuelve a intentarlo después.';
  {
    // (revisión de 21392bd, dinero) Mientras un cobro de la renta espera al banco la tarjeta no se cambia (la pantalla ya esconde el botón; el servidor
    // decide): ese cobro va con la tarjeta de su intención y la renta saldría pagada con la anterior. El mensaje dice qué pasa y qué hacer. Cuando ese cobro
    // termina (no lo confirmó), sí, y el negocio recibe «cambió la tarjeta».
    const T = await renta(Q);
    P.para = T.pref; P.plan = ['3ds'];
    await RE.rentaNegocio(Q.b, T.num, { que: 'recogio' }, Q.u);
    const I = await intR(T.rid), nueva = otraTarjeta();
    const c1 = await RE.rentaCliente(Q.u, T.num, 'tarjeta', nueva);
    ok(!c1.ok && c1.msg?.es === 'Tu banco está esperando que confirmes un cobro de esta renta. Confírmalo con «Confirmar con mi banco»; si no lo confirmas, no se cobra nada y después puedes cambiar la tarjeta.'
      && c1.msg?.en === 'Your bank is waiting for you to confirm a charge for this rental. Confirm it with «Confirm with my bank»; if you do not, nothing is charged and you can change the card afterwards.' && await pmDe(T.rid) === Q.pm,
      `esperando al banco: el servidor no deja cambiar la tarjeta («${c1.msg?.es}»)`);
    const PC = (await q1(`select pi from payment_actions where base_idem = $1`, [`${I.k}-cobro`]))?.pi;
    await db.query(`update payment_actions set expires_at = now() - interval '1 minute' where pi = $1`, [PC]);
    await RE.terminarCobroRenta(await CF.enCamino('renta', T.rid));
    const c2 = await RE.rentaCliente(Q.u, T.num, 'tarjeta', nueva);
    ok(c2.ok && await pmDe(T.rid) === nueva && !(await rnt(T.rid)).cf && negDe(T.num).some((q) => q.es === 'cambió la tarjeta · ya puedes entregarla'),
      'no lo confirmó (vence): «cambia la tarjeta»; ahora sí la cambia y el negocio recibe «cambió la tarjeta»');
  }
  {
    // (revisión de 21392bd, dinero) … ni mientras el cobro va en camino (Stripe no contestó): el barrido lo termina con la tarjeta de su intención y después
    // sí se puede cambiar.
    const T = await renta(Q);
    P.para = T.pref; P.plan = ['red'];
    await RE.rentaNegocio(Q.b, T.num, { que: 'recogio' }, Q.u);
    const c1 = await RE.rentaCliente(Q.u, T.num, 'tarjeta', otraTarjeta());
    ok(!c1.ok && c1.msg?.es === CAMINO_OTRO_ES && c1.msg?.en === 'Another charge for this rental is on its way: it finishes by itself in a few minutes. Try again afterwards.' && await pmDe(T.rid) === Q.pm,
      `en camino: el servidor no deja cambiar la tarjeta («${c1.msg?.es}»)`);
    P.plan = [];
    await atrasar('renta', T.rid, 3);
    await CF.barrerCobrosFuera();
    const c2 = await RE.rentaCliente(Q.u, T.num, 'tarjeta', otraTarjeta());
    ok((await rnt(T.rid)).st === 'out' && c2.ok, 'el barrido lo termina (la renta sale) y después sí se puede cambiar la tarjeta');
  }
  {
    // (revisión de 21392bd, dinero) A la vez, al revés: «La recogió» está anotando su intención (su transacción tiene el candado de los cobros de la renta y
    // la intención nueva, sin terminar) cuando el cliente cambia la tarjeta: el cambio espera ese candado, ve el cobro en camino y no cambia nada (sin el
    // candado no la vería y la renta saldría cobrada con la anterior y la nueva anotada).
    const T = await renta(Q), k = await db.connect();
    let p = null, idI = null;
    try {
      await k.query('begin');
      const a = await CF.anotarCobro({ kind: 'renta', ref: T.rid, para: 'recoger', op: T.op, negocio: Q.b, ciudad: 'hzl', payer: Q.u, monto: 5000, fee: 0, destino: `acct_sim_9t4_${Q.b}`, pm: Q.pm,
        idem: (n) => `renta-${T.rid}-renta-i${n}`, detalle: { meta: { rental: T.num, business_id: Q.b }, que: 'recoger', dep: 5000, actor: Q.u } }, k);
      idI = a.id;
      p = RE.rentaCliente(Q.u, T.num, 'tarjeta', otraTarjeta());
      const espera = await esperaCandado(`%pg_advisory_xact_lock(hashtext('cobro-fuera:renta:' || $1))%`);
      await k.query('commit');
      const c = await p; p = null;
      ok(espera && !c.ok && c.msg?.es === CAMINO_OTRO_ES && await pmDe(T.rid) === Q.pm,
        `el cambio de tarjeta espera el candado de los cobros de la renta (esperó: ${espera}), ve el cobro que se acaba de anotar y no cambia nada («${c.msg?.es ?? 'cambió'}»)`);
    } finally {
      await k.query('rollback').catch(() => undefined); k.release(); if (p) await p.catch(() => undefined);
      // La intención de esta prueba no se manda: se suelta (nada salió), para que ningún barrido la cobre.
      if (idI) await CF.soltarSinMandar(idI, 'prueba_din9t4');
    }
  }
  {
    // (revisión de 21392bd, dinero) A la vez: el cliente cambia la tarjeta (su transacción tiene la renta y el candado de los cobros de la renta, sin
    // terminar) cuando el negocio toca «La recogió»: la intención espera ese candado y sale con la tarjeta nueva (antes, con la que «La recogió» leyó de
    // antes y sin candado: la vieja).
    const T = await renta(Q), nueva = otraTarjeta(), k = await db.connect();
    P.para = T.pref; P.plan = [];
    let p = null;
    try {
      await k.query('begin');
      await k.query(`select 1 from rentals where id = $1::bigint for update`, [T.rid]);
      await k.query(`select pg_advisory_xact_lock(hashtext('cobro-fuera:renta:' || $1))`, [T.rid]);
      await k.query(`update rentals set payment_method = $2, card_failed = false, updated_at = now() where id = $1::bigint`, [T.rid, nueva]);
      p = RE.rentaNegocio(Q.b, T.num, { que: 'recogio' }, Q.u);
      const espera = await esperaCandado(`%select 1 from rentals where id = $1::bigint for update%`); // S-70 · «La recogió» toma la renta antes de anotar la intención: espera ahí
      await k.query('commit');
      const r = await p; p = null;
      const K = await intR(T.rid), pmI = (await q1(`select pm from offsession_charges where id = $1::bigint`, [K.id])).pm, conNueva = P.pms.filter(([kk, pm]) => kk.startsWith(K.k) && pm === nueva).length;
      ok(espera && r.ok && pmI === nueva && conNueva === 2 && (await rnt(T.rid)).st === 'out',
        `el cambio de tarjeta y «La recogió» a la vez: la intención espera el candado (esperó: ${espera}) y sale con la nueva (el depósito y la renta: ${conNueva})`);
    } finally { await k.query('rollback').catch(() => undefined); k.release(); if (p) await p.catch(() => undefined); }
  }
  {
    // 0241 · La base: al nacer, nada sabido (aunque se pida); y la app anterior, que pasa de «owed» a «marked» sin anotar si ya tenía otra tarjeta, sigue
    // valiendo (queda null) y la nueva lo lee como «se le pidió».
    const k = await db.connect();
    try {
      await k.query('begin');
      const n = (await k.query(`insert into offsession_charges (kind, ref_id, purpose, business_id, city_id, payer_user_id, amount_cents, fee_cents, pm, idem_key, card_ask_changed, card_ask_biz_told)
        values ('renta', $3, 'recoger', $1, 'hzl', $2::uuid, 100, 0, 'pm_din9t4', $4, true, true) returning card_ask_changed as cambiada, card_ask_biz_told as sabe`,
      [Q.b, Q.u, `9${crypto.randomInt(1e9)}`, `din9t4-0241-${crypto.randomBytes(4).toString('hex')}`])).rows[0];
      ok(n.cambiada === null && n.sabe === false, 'la base: una intención nace sin nada sabido (aunque el insert lo pida)');
    } finally { await k.query('rollback').catch(() => undefined); k.release(); }
    const { T, I } = await sinConfirmar();
    await seCorta(T);
    const e = await db.query(`update offsession_charges set card_ask = 'marked' where id = $1::bigint and card_ask = 'owed'`, [I.id]).then(() => null, (z) => z.message);
    // (revisión de 21392bd) «El negocio ya lo sabe» solo con el intento que no quedó, en su misma sentencia: sola, la base no la deja.
    const eSola = await db.query(`update offsession_charges set card_ask_biz_told = true where id = $1::bigint`, [I.id]).then(() => null, (z) => z.message);
    ok(/que el negocio ya lo sabe se anota una vez, con el intento que no quedó, mientras espera sus avisos/.test(eSola ?? ''), `la base: «el negocio ya lo sabe» sin contar el intento, no (${eSola})`);
    const S = await dicho(I.id), v = await RE.pedirTarjeta(I.id, true);
    ok(e === null && S.cambiada === null && S.sabe === false && v === 'pedida' && (await tarjeta(I.id)).ask === 'done', `la app anterior pasa a «marked» sin anotarlo (${e ?? 'vale'}; queda ${S.cambiada}) y la nueva lo lee como «se le pidió» (${v})`);
  }

  console.log('7 · 29 nov: 3-D Secure en «un día más», los días tarde y el plan del Hogar; el candado de la renovación; «unos minutos»; el depósito dicho al negocio');
  {
    const S7 = await datos('NEG-HOGAR');
    const verifDe = (pi) => q1(`select kind, status as st, base_idem as base, operation_id::text as op, expires_at > now() + interval '11 hours' as horas from payment_actions where pi = $1`, [pi]);
    const intDe = (rid, para) => q1(`select id::text, idem_key as k, status as st, last_error as err, sent_at is not null as mandada from offsession_charges where kind = 'renta' and ref_id = $1 and purpose like $2 order by offsession_charges.id desc limit 1`, [String(rid), para]);
    const confirma = async (pi) => { P.abiertos.set(pi, 'succeeded'); await db.query(`update payment_actions set status = 'verificada' where pi = $1 and status = 'pendiente'`, [pi]); };
    const vence = (pi) => db.query(`update payment_actions set expires_at = now() - interval '1 minute' where pi = $1`, [pi]);
    const eventos = (op, kind) => n1(`select count(*)::int as n from operation_events where operation_id = $1::bigint and kind = $2`, [op, kind]);
    const avisosA = (tpl, quien, num) => avisados.filter((a) => a[0] === quien && a[2] === tpl && a[4]?.ref?.[1] === num);
    const pagosRenta = (op) => n1(`select count(*)::int as n from payments where operation_id = $1::bigint and kind = 'rental'`, [op]);
    {
      // (1) «Un día más» con el banco que pide autenticar: la hoja en la app, nunca «prueba con otra tarjeta».
      const T = await renta(S7, { st: 'out' }), clave = crypto.randomUUID();
      P.para = T.pref; P.plan = ['3ds'];
      const r = await RE.rentaCliente(S7.u, T.num, 'dia', undefined, clave);
      const pi = P.ult3ds, I = await intDe(T.rid, 'dia-%'), V = await verifDe(pi), x = await rnt(T.rid);
      ok(!r.ok && !r.tarjeta && r.verificar?.pi === pi && r.verificar?.que === 'dia' && r.verificar?.renta && r.verificar?.cobro && /confirmar el día de más/.test(r.msg.es) && !/otra tarjeta/.test(r.msg.es),
        `«un día más»: el banco pide autenticar y la hoja se abre en la app («${r.msg.es}»)`);
      ok(I.st === 'pending' && I.mandada && I.err === 'authentication_required' && V?.kind === 'renta' && V.st === 'pendiente' && V.base === `${I.k}-cobro` && V.op === T.op && x.dias === 2 && P.veces(pi) === 0,
        '… la intención sigue en camino, la verificación queda a nombre del cliente (renta, base «-cobro», su operación), la fecha no se mueve y nada se suelta');
      const n0 = P.llamadas;
      const r2 = await RE.rentaCliente(S7.u, T.num, 'dia', undefined, clave), r3 = await RE.rentaCliente(S7.u, T.num, 'dia', undefined, crypto.randomUUID());
      ok(!r2.ok && r2.verificar?.pi === pi && !r3.ok && r3.verificar?.pi === pi && P.llamadas === n0, 'el mismo toque, u otro toque, vuelve a abrir la hoja con ESA verificación (sin volver a la pasarela)');
      const vista = await RE.rentaVista(S7.u, T.num), ct = await RE.rentaCliente(S7.u, T.num, 'tarjeta', `pm_sim_visa_4242_${crypto.randomBytes(4).toString('hex')}`);
      ok(vista?.banco?.que === 'dia' && vista.banco.pi === pi && !ct.ok && /Tu banco está esperando que confirmes/.test(ct.msg.es), 'la renta lo dice («un día más» espera a tu banco) y la tarjeta no se cambia mientras espera');
      await confirma(pi);
      // La hoja (o el webhook) y el barrido a la vez: un día, un cobro, un aviso.
      await Promise.all([RE.trasVerificacionRenta(pi), RE.terminarCobroRenta(await CF.intencion(I.id), true)]);
      const y = await rnt(T.rid), J = await intDe(T.rid, 'dia-%');
      ok(J.st === 'done' && y.dias === 3 && await pagosRenta(T.op) === 1 && avisosA('biz_renta', 'b', T.num).length === 1 && P.veces(pi) === 0,
        `confirmada: el día se aplica por el mismo cierre, una vez aunque lleguen la hoja y el barrido a la vez (${y.dias} días, ${await pagosRenta(T.op)} cobro)`);
      const r4 = await RE.rentaCliente(S7.u, T.num, 'dia', undefined, clave);
      ok(r4.ok && (await rnt(T.rid)).dias === 3 && await pagosRenta(T.op) === 1, 'la pantalla vuelve a enviar lo mismo con la misma clave: «listo», nunca otro día');
    }
    {
      // (2) «Un día más» que no se confirma (vence): no se cobró nada, la fecha no cambia, una vez; el mismo toque lo dice así.
      const T = await renta(S7, { st: 'out' }), clave = crypto.randomUUID();
      P.para = T.pref; P.plan = ['3ds'];
      await RE.rentaCliente(S7.u, T.num, 'dia', undefined, clave);
      const pi = P.ult3ds, I = await intDe(T.rid, 'dia-%');
      await vence(pi);
      await RE.trasVerificacionRenta(pi); await RE.trasVerificacionRenta(pi);
      const J = await intDe(T.rid, 'dia-%'), V = await verifDe(pi);
      ok(J.st === 'failed' && J.err === 'dia_sin_verificar' && V.st === 'vencida' && P.veces(pi) === 1 && P.abiertos.get(pi) === 'canceled' && (await rnt(T.rid)).dias === 2 && await eventos(T.op, 'payment_failed') === 1,
        'vencida: su intento se cancela en Stripe una vez, no se cobró nada, la fecha no cambia y la línea de tiempo lo dice una vez');
      const t = await fallaTexto(T.op), r = await RE.rentaCliente(S7.u, T.num, 'dia', undefined, clave);
      ok(/no se confirmó con el banco/.test(t.es) && !r.ok && /no confirmó el día de más/.test(r.msg.es) && !/rechazó/.test(r.msg.es), `el mismo toque dice lo que pasó («${r.msg.es}»), no «tu banco ya rechazó»`);
    }
    {
      // (3) Los días tarde con el banco que pide autenticar: el aviso con el enlace, una vez; nada «se arregla en el local» mientras espera.
      const T = await renta(S7, { st: 'out', dep: 0, due: -2 });
      P.para = T.pref; P.plan = ['3ds'];
      const r = await RE.rentaNegocio(S7.b, T.num, { que: 'devolvio' }, S7.u); await RE.rentaCliente(S7.u, T.num, 'tarde_ok', undefined, undefined, { total: 5000 });
      const pi = P.ult3ds, I = await intDe(T.rid, 'tarde'), V = await verifDe(pi), av = avisosA('renta_verify_tarde', 'u', T.num), x = await rnt(T.rid);
      ok(r.ok && x.st === 'back' && (await RE.rentaVista(S7.u, T.num)).lateSt === 'accepted' && await pagosRenta(T.op) === 0 && I.st === 'pending' && V?.kind === 'renta' && V.st === 'pendiente' && V.horas && V.base === `${I.k}-cobro` && P.veces(pi) === 0,
        'los días tarde: el banco pide autenticar; la renta vuelve, el cobro espera al cliente (su verificación vive horas, no minutos) y nada se suelta');
      ok(av.length === 1 && av[0][4].href === `/pago/verificar?pi=${encodeURIComponent(pi)}` && av[0][3].horas === '12' && avisosA('renta_devuelta', 'u', T.num).length === 0 && await eventos(T.op, 'verify_requested') === 1,
        '… el cliente recibe UN aviso con el enlace a la hoja (y no otro «devuelta» a la vez); su evento en la línea de tiempo');
      await atrasar('renta', T.rid, 3);
      const n0 = P.llamadas;
      await CF.barrerCobrosFuera();
      ok(P.llamadas === n0 && avisosA('renta_verify_tarde', 'u', T.num).length === 1 && (await intDe(T.rid, 'tarde')).st === 'pending', 'el barrido lo lee y no vuelve a la pasarela ni repite el aviso');
      ok((await RE.rentaVista(S7.u, T.num))?.banco?.que === 'tarde' && (await RE.rentaPanel(S7.b, T.num))?.banco?.que === 'tarde', 'la renta del cliente y la del negocio lo dicen');
      await confirma(pi);
      await RE.trasVerificacionRenta(pi); await RE.trasVerificacionRenta(pi);
      const J = await intDe(T.rid, 'tarde'), y = await rnt(T.rid), cl = avisosA('renta_devuelta', 'u', T.num), ng = avisosA('biz_renta', 'b', T.num).filter((z) => /^confirmó con su banco/.test(z[3].que.es));
      ok(J.st === 'done' && y.late === 5000 && await pagosRenta(T.op) === 1 && cl.length === 1 && /Confirmaste el cobro con tu banco/.test(cl[0][3].que.es) && ng.length === 1 && /confirmó con su banco el cobro de los días tarde/.test(ng[0][3].que.es),
        'confirmada: los días tarde quedan cobrados por el mismo cierre, una vez; el cliente y el negocio lo saben');
    }
    {
      // (4) Los días tarde que no se confirman: no se cobró nada y se arregla en el local, una vez, y lo saben los dos.
      const T = await renta(S7, { st: 'out', dep: 0, due: -2 });
      P.para = T.pref; P.plan = ['3ds'];
      await RE.rentaNegocio(S7.b, T.num, { que: 'devolvio' }, S7.u); await RE.rentaCliente(S7.u, T.num, 'tarde_ok', undefined, undefined, { total: 5000 });
      const pi = P.ult3ds;
      await vence(pi);
      await RE.trasVerificacionRenta(pi); await RE.trasVerificacionRenta(pi);
      const J = await intDe(T.rid, 'tarde'), cl = avisosA('renta_devuelta', 'u', T.num), ng = avisosA('biz_renta', 'b', T.num).filter((z) => /se arregla en el local/.test(z[3].que.es)), t = await fallaTexto(T.op);
      ok(J.st === 'failed' && J.err === 'tarde_sin_verificar' && (await rnt(T.rid)).late === 0 && P.veces(pi) === 1 && await eventos(T.op, 'payment_failed') === 1 && /no confirmó el cobro con su banco/.test(t.es)
        && cl.length === 1 && /no confirmó el cobro/.test(cl[0][3].que.es) && ng.length === 1 && /se arregla en el local/.test(ng[0][3].que.es),
        'vencida: su intento se cancela una vez, no se cobró nada y se arregla en el local; el cliente y el negocio lo saben, una vez');
    }
    {
      // (5) El plan del Hogar: el aviso con el enlace, una vez; el plan no cambia mientras espera; confirmado, el mes queda cobrado.
      const L = await plan(S7);
      P.para = L.pref; P.plan = ['3ds'];
      await PL.barrerPlanes({ numero: L.num });
      const pi = P.ult3ds, V = await verifDe(pi), s = await sub(L.id), I = await intenciones('plan', L.id), av = avisados.filter((a) => a[2] === 'plan_verify' && a[4]?.ref?.[1] === L.num);
      ok(s.fails === 0 && s.retry === null && s.st === 'active' && I.length === 1 && I[0].st === 'pending' && V?.kind === 'plan' && V.op === L.op && V.horas && P.veces(pi) === 0,
        'el plan del Hogar: el banco pide autenticar el mes; espera al cliente (kind plan, su operación, horas), sin contar un fallo ni soltar nada');
      ok(av.length === 1 && av[0][4].href === `/pago/verificar?pi=${encodeURIComponent(pi)}` && av[0][3].horas === '12', '… le llega UN aviso con el enlace a la hoja');
      const n0 = P.llamadas;
      await PL.barrerPlanes({ numero: L.num });
      ok(P.llamadas === n0 && avisados.filter((a) => a[2] === 'plan_verify' && a[4]?.ref?.[1] === L.num).length === 1, 'el siguiente barrido lo lee y no vuelve a la pasarela ni repite el aviso');
      await confirma(pi);
      await Promise.all([PL.trasVerificacionPlan(pi), PL.trasVerificacionPlan(pi)]);
      const z = await sub(L.id), J = await intenciones('plan', L.id);
      ok(J[0].st === 'done' && z.cobros === 1 && z.next !== s.next && await pagosDe(L.op, 'plan') === 1 && avisados.filter((a) => a[2] === 'plan_cobro' && a[4]?.ref?.[1] === L.num).length === 1,
        `confirmado: el mes queda cobrado por el mismo cierre, una vez (${z.cobros} cobro, próximo ${z.next})`);
    }
    {
      // (6) El plan que no se confirma: un cobro que no pasó (reintento), una vez, con el aviso que dice eso; nunca «tu banco rechazó».
      const L = await plan(S7);
      P.para = L.pref; P.plan = ['3ds'];
      await PL.barrerPlanes({ numero: L.num });
      const pi = P.ult3ds;
      await vence(pi);
      await PL.trasVerificacionPlan(pi); await PL.trasVerificacionPlan(pi);
      const s = await sub(L.id), I = await intenciones('plan', L.id), av = avisados.filter((a) => a[2] === 'plan_sin_verificar' && a[4]?.ref?.[1] === L.num), t = await fallaTexto(L.op);
      ok(s.fails === 1 && s.retry !== null && I[0].st === 'failed' && P.veces(pi) === 1 && av.length === 1 && /Lo intentamos otra vez el/.test(av[0][3].sigue.es) && avisados.filter((a) => (a[2] === 'plan_fallo' || a[2] === 'plan_rechazo') && a[4]?.ref?.[1] === L.num).length === 0 && /no confirmó el cobro con su banco/.test(t.es),
        `vencido: un cobro que no pasó, una vez (fallos ${s.fails}, reintento ${s.retry}); plan_sin_verificar con el reintento, no plan_rechazo ni plan_fallo`);
    }
    {
      // (7) La renovación del depósito y el cambio de tarjeta (LAUNCH 9q «la renovación no toma el candado de los cobros»).
      const hex = () => crypto.randomBytes(5).toString('hex');
      const deposito = async () => {
        const T = await renta(S7, { st: 'out' });
        const pago = await crudo(async (k) => (await k.query(`insert into payments (operation_id, user_id, business_id, city_id, kind, seq, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, held_at, simulated, payment_method)
          values ($1::bigint, $2, $3, 'hzl', 'security', 1, 'card', $4, 5000, 5000, 0, 'held', now() - interval '165 hours', true, $5) returning id::text`, [T.op, S7.u, S7.b, `pi_fake_9t4r_${hex()}`, S7.pm])).rows[0].id);
        return { ...T, pago };
      };
      const otra = () => `pm_sim_visa_4242_${hex()}`;
      {
        // Una renovación en camino (pendiente) no deja cambiar la tarjeta: «unos minutos» dentro de la gracia; después, lo que pasa de verdad.
        const T = await deposito();
        const h = (await q1(`insert into hold_renewals (payment_id, kind, operation_id, business_id, city_id, amount_cents, fee_cents, idem_key, old_held_at)
          select p.id, 'renta', p.operation_id, p.business_id, p.city_id, 5000, 0, $2, p.held_at from payments p where p.id = $1::bigint returning id::text`, [T.pago, `renta-renov-${T.pago}`])).id;
        const c1 = await RE.rentaCliente(S7.u, T.num, 'tarjeta', otra());
        ok(!c1.ok && c1.msg.es === CAMINO_OTRO_ES && await pmDe(T.rid) === S7.pm, 'la renovación del depósito en camino: la tarjeta no se cambia («se termina solo en unos minutos», dentro de la gracia)');
        await crudo((k) => k.query(`update hold_renewals set created_at = created_at - make_interval(mins => $2::int) where id = $1::bigint`, [h, RE.CAMINO_GRACIA_MIN + 1]));
        const c2 = await RE.rentaCliente(S7.u, T.num, 'tarjeta', otra());
        ok(!c2.ok && /todavía no contesta/.test(c2.msg.es) && /lo revisa To'Latino/.test(c2.msg.es) && !/unos minutos/.test(c2.msg.es) && /has not been answered by Stripe yet/.test(c2.msg.en), `pasada la gracia: «${c2.msg.es}»`);
        await alertas.alertar('hold_stuck', h, { monto: 5000, negocio: S7.b, ciudad: 'hzl', detalle: { es: 'Prueba din9t4 (7)', en: 'Test din9t4 (7)' } });
        const c3 = await RE.rentaCliente(S7.u, T.num, 'tarjeta', otra());
        ok(!c3.ok && /sin respuesta de Stripe: lo revisa To'Latino/.test(c3.msg.es) && /To'Latino reviews it/.test(c3.msg.en) && await pmDe(T.rid) === S7.pm, `con la alerta al equipo: «${c3.msg.es}»`);
        await db.query(`update hold_renewals set status = 'failed', last_error = 'prueba_din9t4' where id = $1::bigint and status = 'pending'`, [h]);
      }
      {
        // El cobro de una renta atascado (la intención de «La recogió» sin respuesta de Stripe): lo mismo al cancelar y al cambiar la tarjeta.
        const T = await renta(S7);
        P.para = T.pref; P.plan = ['red'];
        await RE.rentaNegocio(S7.b, T.num, { que: 'recogio' }, S7.u);
        const I = await intDe(T.rid, 'recoger'), a1 = await RE.rentaCliente(S7.u, T.num, 'cancelar');
        ok(!a1.ok && a1.msg.es === CAMINO_OTRO_ES, 'el cobro de la renta en camino, recién anotado: al cancelar, «unos minutos»');
        await atrasar('renta', T.rid, RE.CAMINO_GRACIA_MIN + 1);
        const a2 = await RE.rentaCliente(S7.u, T.num, 'cancelar'), a3 = await RE.rentaNegocio(S7.b, T.num, { que: 'cancelar' }, S7.u);
        ok(!a2.ok && /todavía no contesta/.test(a2.msg.es) && !a3.ok && /todavía no contesta/.test(a3.msg.es), 'pasada la gracia, el cliente y el negocio leen que Stripe todavía no contesta y se sigue intentando');
        await alertas.alertar('offsession_stuck', I.k, { monto: 5000, negocio: S7.b, ciudad: 'hzl', detalle: { es: 'Prueba din9t4 (7)', en: 'Test din9t4 (7)' } });
        const a4 = await RE.rentaCliente(S7.u, T.num, 'cancelar');
        ok(!a4.ok && /lo revisa To'Latino/.test(a4.msg.es) && !/unos minutos/.test(a4.msg.es), `con la alerta al equipo: «${a4.msg.es}»`);
        P.plan = [];
        await CF.soltarSinMandar(I.id, 'prueba_din9t4');
        await CF.barrerCobrosFuera();
      }
      {
        // Dos transacciones: el cambio de tarjeta del cliente está en curso (la renta tomada, el candado de los cobros de la renta y la tarjeta nueva, sin
        // terminar) cuando arranca la renovación: la renovación espera la renta y sale con la tarjeta nueva (antes: con la que se leyó antes, sin candado).
        const T = await deposito(), nueva = otra(), k = await db.connect();
        P.para = `renta-renov-${T.pago}`;
        const x = await RE.renovacionDeposito(T.pago);
        let p = null;
        try {
          await k.query('begin');
          await k.query(`select 1 from rentals where id = $1::bigint for update`, [T.rid]);
          await k.query(`select pg_advisory_xact_lock(hashtext('cobro-fuera:renta:' || $1))`, [T.rid]);
          await k.query(`update rentals set payment_method = $2, card_failed = false, updated_at = now() where id = $1::bigint`, [T.rid, nueva]);
          p = RR.renovarRetencion(x);
          const espera = await esperaCandado('%select payment_method as pm from rentals where id = $1::bigint for update%');
          await k.query('commit');
          const q = await p; p = null;
          const conNueva = P.pms.filter(([kk, pm]) => kk === `renta-renov-${T.pago}` && pm === nueva).length, conVieja = P.pms.filter(([kk, pm]) => kk === `renta-renov-${T.pago}` && pm === S7.pm).length;
          const nuevo = await q1(`select payment_method as pm from payments where renewed_from = $1::bigint`, [T.pago]);
          ok(espera && x.pm === S7.pm && q === 'hecha' && conNueva === 1 && conVieja === 0 && nuevo?.pm === nueva,
            `el cambio de tarjeta y la renovación a la vez: la renovación espera la renta (esperó: ${espera}) y sale con la tarjeta nueva (lo leído antes era la vieja; el libro dice la nueva)`);
        } finally { await k.query('rollback').catch(() => undefined); k.release(); if (p) await p.catch(() => undefined); }
      }
      {
        // Al revés: la renovación se está anotando (su transacción tiene la renta, el candado y la renovación nueva, sin terminar) cuando el cliente cambia la
        // tarjeta: el cambio espera, ve la renovación en camino y no cambia nada.
        const T = await deposito(), k = await db.connect();
        let p = null;
        try {
          await k.query('begin');
          await k.query(`select payment_method from rentals where id = $1::bigint for update`, [T.rid]);
          await k.query(`select pg_advisory_xact_lock(hashtext('cobro-fuera:renta:' || $1))`, [T.rid]);
          await k.query(`insert into hold_renewals (payment_id, kind, operation_id, business_id, city_id, amount_cents, fee_cents, idem_key, old_held_at)
            select p.id, 'renta', p.operation_id, p.business_id, p.city_id, 5000, 0, $2, p.held_at from payments p where p.id = $1::bigint`, [T.pago, `renta-renov-${T.pago}`]);
          p = RE.rentaCliente(S7.u, T.num, 'tarjeta', otra());
          const espera = await esperaCandado(`%select card_failed as cf from rentals where id = $1::bigint and (status in ('held', 'out')%for update%`);
          await k.query('commit');
          const c = await p; p = null;
          ok(espera && !c.ok && c.msg.es === CAMINO_OTRO_ES && await pmDe(T.rid) === S7.pm, `la renovación anotándose y el cambio de tarjeta a la vez: el cambio espera (esperó: ${espera}), ve la renovación en camino y no cambia nada`);
        } finally { await k.query('rollback').catch(() => undefined); k.release(); if (p) await p.catch(() => undefined); }
        await db.query(`update hold_renewals set status = 'failed', last_error = 'prueba_din9t4' where payment_id = $1::bigint and status = 'pending'`, [T.pago]);
      }
    }
    {
      // (8) Lo que se le dice al negocio que tocó «La recogió» cuando el cobro de la renta no se hizo: lo que pasó con el depósito, no «no se cobró nada».
      const recoge = async (noSuelta) => {
        const T = await renta(S7);
        P.para = T.pref; P.plan = ['no'];
        const orig = P.retener.bind(P);
        P.retener = async (x) => { const r = await orig(x); if (noSuelta && r.ok) P.noSuelta.set(r.pi, noSuelta); return r; };
        try { return { T, r: await RE.rentaNegocio(S7.b, T.num, { que: 'recogio' }, S7.u) }; } finally { P.retener = orig; }
      };
      const { r: r1 } = await recoge(null);
      ok(!r1.ok && /no se cobró nada y se soltó el depósito de \$50/.test(r1.msg.es) && /nothing was charged and the \$50(\.00)? deposit was released/.test(r1.msg.en), `soltado: «${r1.msg.es}»`);
      const { r: r2 } = await recoge({ ok: false, codigo: 'red' });
      ok(!r2.ok && /no se cobró la renta; el depósito de \$50(\.00)? todavía no se soltó de su tarjeta: el equipo de To'Latino ya tiene el aviso/.test(r2.msg.es) && !/no se cobró nada/.test(r2.msg.es), `no se pudo soltar: «${r2.msg.es}»`);
      const { r: r3 } = await recoge({ ok: false, codigo: 'succeeded', cobrado: 5000 });
      ok(!r3.ok && /Stripe ya lo había cobrado \(\$50(\.00)?\)/.test(r3.msg.es) && !/no se cobró nada/.test(r3.msg.es), `ya cobrado por Stripe: «${r3.msg.es}»`);
      // El que no tocó (el barrido, después de un corte): el aviso dice lo que se anotó del depósito.
      const { T, I } = await sinConfirmar(S7);
      await seCorta(T);
      await atrasarCierre(I.id);
      await CF.barrerCobrosFuera();
      const q = negDe(T.num).map((z) => z.es ?? z).join(' | ');
      ok(/no confirmó el cobro de la renta con su banco · no se cobró nada y se soltó el depósito de \$50/.test(q), `desde el barrido, el negocio lee lo que pasó con el depósito («${q}»)`);
    }
    {
      // 3 dic (0267, revisión de Fable de e59d2ad, M6) · El webhook (lib/stripe-eventos › aplicar, el REAL) con la verificación que ya está 'verificada': la hoja
      // la pasó a verificada y se cortó antes de seguirla (antes el webhook no la seguía nunca: solo quien la pasaba de 'pendiente'); el mismo evento
      // dos veces, otro evento del mismo intento y la hoja a la vez: una sola vez. Lo demás del reproceso: pruebas/e2e/webhook9t.cjs.
      const EV = cargar('apps/web/lib/stripe-eventos.ts', { '@/lib/correo/recibos': { reciboPedido: async () => undefined }, '@/lib/pedido-sin-cobro': { decirSinCobro: async () => true }, '@/lib/db': D, '@/lib/disputas': {}, '@/lib/cobros': cobros, '@/lib/dinero-alertas': alertas, '@/lib/rentas': RE, '@/lib/planes': PL,
        '@/lib/patrocinio': PA, '@/lib/suscripcion': {} });
      const evPi = (type, pi) => ({ id: `evt_fake_9t4w_${crypto.randomBytes(5).toString('hex')}`, type, data: { object: { id: pi } } });
      // (a) «Un día más»: la hoja la dejó verificada y se cortó; el webhook (dos veces) la sigue una vez.
      const T = await renta(S7, { st: 'out' });
      P.para = T.pref; P.plan = ['3ds'];
      await RE.rentaCliente(S7.u, T.num, 'dia', undefined, crypto.randomUUID());
      const pi = P.ult3ds;
      await confirma(pi);
      const e1 = evPi('payment_intent.succeeded', pi);
      await EV.aplicar(e1); await EV.aplicar(e1);
      ok((await rnt(T.rid)).dias === 3 && await pagosRenta(T.op) === 1 && avisosA('biz_renta', 'b', T.num).length === 1 && (await intDe(T.rid, 'dia-%')).st === 'done',
        `(M6) la hoja la dejó verificada y se cortó: payment_intent.succeeded (dos veces) la sigue una vez (${(await rnt(T.rid)).dias} días, ${await pagosRenta(T.op)} cobro)`);
      // (b) A la vez: la hoja, payment_intent.succeeded y amount_capturable_updated del mismo intento.
      const T2 = await renta(S7, { st: 'out' });
      P.para = T2.pref; P.plan = ['3ds'];
      await RE.rentaCliente(S7.u, T2.num, 'dia', undefined, crypto.randomUUID());
      const pi2 = P.ult3ds;
      await confirma(pi2);
      await Promise.all([RE.trasVerificacionRenta(pi2), EV.aplicar(evPi('payment_intent.succeeded', pi2)), EV.aplicar(evPi('payment_intent.amount_capturable_updated', pi2))]);
      await EV.aplicar(evPi('payment_intent.amount_capturable_updated', pi2));
      ok((await rnt(T2.rid)).dias === 3 && await pagosRenta(T2.op) === 1 && avisosA('biz_renta', 'b', T2.num).length === 1,
        `(M6) la hoja y los dos eventos a la vez (y otro después): un día, un cobro, un aviso (${(await rnt(T2.rid)).dias} días, ${await pagosRenta(T2.op)} cobro)`);
      // (c) El plan del Hogar: verificado y cortado; dos eventos y la hoja a la vez: el mes una vez.
      const L = await plan(S7);
      P.para = L.pref; P.plan = ['3ds'];
      await PL.barrerPlanes({ numero: L.num });
      const pi3 = P.ult3ds, s0 = await sub(L.id);
      await confirma(pi3);
      await Promise.all([EV.aplicar(evPi('payment_intent.succeeded', pi3)), EV.aplicar(evPi('payment_intent.succeeded', pi3)), PL.trasVerificacionPlan(pi3)]);
      const z = await sub(L.id);
      ok((await intenciones('plan', L.id))[0].st === 'done' && z.cobros === 1 && z.next !== s0.next && await pagosDe(L.op, 'plan') === 1 && avisados.filter((x) => x[2] === 'plan_cobro' && x[4]?.ref?.[1] === L.num).length === 1,
        `(M6) el plan: la hoja y dos eventos a la vez: el mes cobrado una vez (${z.cobros} cobro)`);
      // (d) Solo el webhook (la hoja no siguió): el plan también.
      const L2 = await plan(S7);
      P.para = L2.pref; P.plan = ['3ds'];
      await PL.barrerPlanes({ numero: L2.num });
      const pi4 = P.ult3ds;
      await confirma(pi4);
      const e4 = evPi('payment_intent.succeeded', pi4);
      await EV.aplicar(e4); await EV.aplicar(e4);
      ok((await intenciones('plan', L2.id))[0].st === 'done' && (await sub(L2.id)).cobros === 1 && await pagosDe(L2.op, 'plan') === 1, '(M6) el plan verificado por la hoja que se cortó: el webhook lo sigue, una vez');
    }
  }
  console.log('9 · 29 nov (revisión de 0243): las verificaciones de quien no está se miran espaciadas; la que nace tarde no alerta; el plan no cambia la tarjeta mientras espera; el «no» dice lo que sigue; el panel lo dice');
  {
    const S9 = await datos('NEG-HOGAR');
    const MIRAR = CF.MIRAR_BANCO_MIN, hex = () => crypto.randomBytes(5).toString('hex'), otra = () => `pm_sim_visa_4242_${hex()}`;
    // Cuántas veces se le preguntó a Stripe por estas verificaciones (pasarela › intento) y la marca de la última mirada.
    const miradas = (pis) => P.intentos.filter((x) => pis.includes(x)).length;
    const marca = (pi) => q1(`select status as st, stripe_checked_at is not null as marcada from payment_actions where pi = $1`, [pi]);
    // Pasaron MIRAR_BANCO_MIN desde la última mirada (o desde que nació): la marca hacia atrás (la hora de nacer no se puede cambiar: el disparador).
    const yaToca = (pis) => db.query(`update payment_actions set stripe_checked_at = now() - make_interval(mins => $2::int) where pi = any($1::text[])`, [pis, MIRAR + 1]);
    const confirma = async (pi) => { P.abiertos.set(pi, 'succeeded'); await db.query(`update payment_actions set status = 'verificada' where pi = $1 and status = 'pendiente'`, [pi]); };
    const vence = (pi) => db.query(`update payment_actions set expires_at = now() - interval '1 minute' where pi = $1`, [pi]);
    const avisosA = (tpl, quien, num) => avisados.filter((a) => a[0] === quien && a[2] === tpl && a[4]?.ref?.[1] === num);
    const intT = (rid) => q1(`select id::text, status as st, last_error as err from offsession_charges where kind = 'renta' and ref_id = $1 and purpose like 'tarde%' order by offsession_charges.id desc limit 1`, [String(rid)]);
    const pmPlan = async (id) => (await q1(`select payment_method as pm from plan_subscriptions where id = $1::bigint`, [id])).pm;
    // Una vuelta del barrido central en su orden (barrido.ts: planes antes que cobrosFuera).
    const vuelta = async () => { await PL.barrerPlanes(); await CF.barrerCobrosFuera(); };
    {
      // (1) Escala: N planes y N días tarde esperando al banco del cliente (sus verificaciones viven horas) y un cobro de verdad en camino (Stripe no contestó).
      const N = 4, pisP = [], pisT = [], planes = [], rentasT = [];
      for (let i = 0; i < N; i++) {
        const L = await plan(S9); P.para = L.pref; P.plan = ['3ds'];
        await PL.barrerPlanes({ numero: L.num }); pisP.push(P.ult3ds); planes.push(L);
        const T = await renta(S9, { st: 'out', dep: 0, due: -2 }); P.para = T.pref; P.plan = ['3ds'];
        await RE.rentaNegocio(S9.b, T.num, { que: 'devolvio' }, S9.u); await RE.rentaCliente(S9.u, T.num, 'tarde_ok', undefined, undefined, { total: 5000 }); pisT.push(P.ult3ds); rentasT.push(T);
      }
      const pis = [...pisP, ...pisT];
      const L0 = await plan(S9); P.para = L0.pref; P.plan = ['red'];
      await PL.barrerPlanes({ numero: L0.num });
      P.para = null; P.plan = [];
      for (const L of [...planes, L0]) await atrasar('plan', L.id, 3);
      for (const T of rentasT) await atrasar('renta', T.rid, 3);
      const nv = avisados.filter((a) => a[2] === 'plan_verify' || a[2] === 'renta_verify_tarde').length;
      ok(pisP.every(Boolean) && pisT.every(Boolean) && new Set(pis).size === 2 * N && miradas(pis) === 0, `${N} planes y ${N} días tarde esperan al banco del cliente; nacer no le preguntó nada más a Stripe`);
      // Lo que el barrido de los cobros le pasa a cada flujo (terminarCobroPlan / terminarCobroRenta por cobro-fuera › termina) y lo que elige el barrido
      // central de los planes (TOCA_PLAN tal cual está en lib/planes.ts, con su tope de minutos).
      const mias = new Set(), ids = new Set([...(await Promise.all(planes.map((L) => intenciones('plan', L.id)))).map((I) => I[0].k), ...(await Promise.all(rentasT.map((T) => intT(T.rid)))).map((I) => I.id)]);
      const tp = PL.terminarCobroPlan, tr = RE.terminarCobroRenta;
      PL.terminarCobroPlan = (a, ...r) => { if (ids.has(a.idem)) mias.add(a.idem); return tp(a, ...r); };
      RE.terminarCobroRenta = (a, ...r) => { if (ids.has(a.id)) mias.add(a.id); return tr(a, ...r); };
      const TOCA = PL.TOCA_PLAN;
      const toca = async () => { const L = new Set((await db.query(TOCA, [[], 'simulador'])).rows.map((x) => x.id)); return planes.filter((x) => L.has(x.id)).length; };
      try {
        const t0 = await toca();
        await vuelta();
        ok(miradas(pis) === 0 && mias.size === 0 && t0 === 0 && (await intenciones('plan', L0.id))[0].st === 'done',
          `recién nacidas, una vuelta entera no le pregunta a Stripe por ellas ni las toma (cobros fuera: ${mias.size}; TOCA_PLAN: ${t0}); el cobro de verdad en camino se termina en la misma vuelta`);
        await yaToca(pis);
        const t1 = await toca();
        ok(t1 === 0, `pasados ${MIRAR} min, TOCA_PLAN tampoco los toma (${t1}): sus miradas las hace el barrido de los cobros, después de lo de verdad y con tope`);
      } finally { PL.terminarCobroPlan = tp; RE.terminarCobroRenta = tr; }
      const m1 = miradas(pis);
      await vuelta();
      const M = await Promise.all(pis.map(marca)), una = pis.every((pi) => P.intentos.filter((x) => x === pi).length === 1);
      ok(miradas(pis) - m1 === pis.length && una && M.every((x) => x.st === 'pendiente' && x.marcada),
        `pasados ${MIRAR} min: la vuelta le pregunta a Stripe UNA vez por verificación (${miradas(pis) - m1} de ${pis.length}; el plan ya no dos veces, por barrerPlanes y por barrerCobrosFuera), siguen esperando y queda su marca`);

      ok(avisados.filter((a) => a[2] === 'plan_verify' || a[2] === 'renta_verify_tarde').length === nv, 'y no repite ningún aviso con el enlace');
      const m2 = miradas(pis);
      await vuelta(); await vuelta();
      ok(miradas(pis) === m2, `las vueltas siguientes (dentro de los ${MIRAR} min) no vuelven a preguntar`);
      const v0 = await PL.planVista(S9.u, planes[0].num), F = await PL.planesNegocio(S9.b), f0 = F.find((x) => x.numero === planes[0].num);
      ok(miradas(pis) === m2 && v0?.banco?.pi === pisP[0] && f0?.banco === true && F.filter((x) => x.banco).length >= N,
        'abrir el plan o el panel del negocio (su barrido de página) tampoco pregunta; el plan del cliente y la fila del panel dicen que el cobro del mes espera al banco');
      // Lo que confirma o vence no espera la siguiente mirada: la hoja o el webhook (la pasan a verificada) y el vencimiento.
      const m3 = miradas(pis);
      await confirma(pisP[0]); await PL.trasVerificacionPlan(pisP[0]);
      ok((await intenciones('plan', planes[0].id))[0].st === 'done' && miradas([pisP[0]]) === 2 && (await PL.planesNegocio(S9.b)).find((x) => x.numero === planes[0].num)?.banco === false,
        'confirmada por la hoja o el webhook un minuto después de mirarla: el mes se cobra al instante (se mira en Stripe) y el panel deja de decir que espera');
      await vence(pisT[0]); await RE.trasVerificacionRenta(pisT[0]);
      const J = await intT(rentasT[0].rid);
      ok(J.st === 'failed' && J.err === 'tarde_sin_verificar' && P.veces(pisT[0]) === 1, 'vencida: se cierra al instante (su intento se cancela una vez), sin esperar la siguiente mirada');
      // Confirmada fuera de la hoja y sin webhook (se perdió): la encuentra la siguiente mirada, no antes.
      P.abiertos.set(pisP[1], 'succeeded');
      await vuelta();
      ok((await intenciones('plan', planes[1].id))[0].st === 'pending' && miradas(pis) === m3 + 2, `cobrada en Stripe sin hoja ni webhook: dentro de los ${MIRAR} min nadie vuelve a mirar`);
      await yaToca([pisP[1]]);
      await vuelta();
      ok((await intenciones('plan', planes[1].id))[0].st === 'done' && (await sub(planes[1].id)).cobros === 1, '… y la siguiente mirada la encuentra cobrada: el mes queda cobrado una vez');
      // Lo que queda de esta prueba se cierra (no ocupa las vueltas de otras corridas).
      for (const pi of [...pisP.slice(2), ...pisT.slice(1)]) await vence(pi);
      for (const pi of pisP.slice(2)) await PL.trasVerificacionPlan(pi);
      for (const pi of pisT.slice(1)) await RE.trasVerificacionRenta(pi);
    }
    {
      // (1b) El tope por vuelta: más verificaciones por mirar que MIRAR_BANCO_TANDAS tandas de 50 (todas nacidas en el mismo minuto, como el día de cobro de
      // los planes): la vuelta mira las que llevan más sin mirar, hasta el tope, y deja las demás para la siguiente; las que Stripe no contesta también
      // quedan marcadas (no vuelven en cada vuelta delante de las demás). Las intenciones y sus verificaciones se escriben directo (como las deja el flujo).
      const tope = CF.MIRAR_BANCO_TANDAS * 50, M = tope + 10, h = await hoy(), L1 = [], P1 = [];
      for (let i = 0; i < M; i++) {
        const L = await plan(S9), idem = `${L.pref}${h}-i0`, pi = `pi_fake_9t4a_${hex()}`;
        const id = (await q1(`insert into offsession_charges (kind, ref_id, purpose, operation_id, business_id, city_id, payer_user_id, amount_cents, fee_cents, destination, pm, idem_key, detail, sent_at, attempts, last_error)
          values ('plan', $1, $2, $3::bigint, $4, 'hzl', $5::uuid, 14900, 1192, $6, $7, $8, $9::jsonb, now(), 1, 'authentication_required') returning id::text`,
          [L.id, `periodo-${h}`, L.op, S9.b, S9.u, `acct_sim_9t4_${S9.b}`, S9.pm, idem, JSON.stringify({ next: h, day: 5 })])).id;
        await db.query(`insert into payment_actions (pi, base_idem, idem, user_id, business_id, city_id, kind, amount_cents, pm, expires_at, operation_id) values ($1, $2, $3, $4::uuid, $5, 'hzl', 'plan', 14900, $6, now() + interval '11 hours', $7::bigint)`,
          [pi, `${idem}-cobro`, idem, S9.u, S9.b, S9.pm, L.op]);
        if (i % 2) P.abiertos.set(pi, 'requires_action'); // la mitad, Stripe no la contesta (intento sin respuesta)
        L1.push(id); P1.push(pi);
      }
      // Más de 13 h sin mirar (más que cualquier otra verificación viva de la base): las primeras en la fila. Y sus intenciones, de hace 3 minutos.
      await db.query(`update payment_actions set stripe_checked_at = now() - interval '13 hours' where pi = any($1::text[])`, [P1]);
      await crudo((k) => k.query(`update offsession_charges set created_at = now() - interval '3 minutes' where id = any($1::bigint[])`, [L1]));
      const a0 = miradas(P1);
      await CF.barrerCobrosFuera();
      const a1 = miradas(P1);
      await CF.barrerCobrosFuera();
      const a2 = miradas(P1), sinMarca = Number((await q1(`select count(*)::int as n from payment_actions where pi = any($1::text[]) and stripe_checked_at < now() - interval '1 hour'`, [P1])).n);
      ok(a1 - a0 === tope && a2 - a1 === M - tope && sinMarca === 0, `${M} por mirar a la vez: la vuelta mira ${a1 - a0} (el tope, ${tope}) y la siguiente las ${a2 - a1} que quedaban; las que Stripe no contesta también quedan marcadas`);
      await CF.barrerCobrosFuera();
      ok(miradas(P1) === a2, 'y la tercera vuelta ya no mira ninguna');
      await db.query(`update payment_actions set status = 'vencida' where pi = any($1::text[]) and status = 'pendiente'`, [P1]);
      await db.query(`update offsession_charges set status = 'failed', last_error = 'prueba_din9t4' where id = any($1::bigint[]) and status = 'pending'`, [L1]);
      // Y sus planes, cancelados: si no, el barrido central de la siguiente vuelta (o de otra prueba) los cobraría.
      await db.query(`update plan_subscriptions set status = 'cancelled', cancelled_at = now(), next_charge_on = null where id in (select ref_id::bigint from offsession_charges where id = any($1::bigint[]))`, [L1]);
    }
    {
      // (2) Una verificación de 12 h que nace tarde (Stripe tardó en contestar y su intención ya pasó de 23 h): no es «Stripe no contesta».
      const L = await plan(S9), h = await hoy(), idem = `${L.pref}${h}-i0`, pi = `pi_fake_9t4a_${hex()}`;
      const id = await crudo(async (k) => (await k.query(`insert into offsession_charges (kind, ref_id, purpose, operation_id, business_id, city_id, payer_user_id, amount_cents, fee_cents, destination, pm, idem_key, detail, status, sent_at, attempts, last_error, created_at)
        values ('plan', $1, $2, $3::bigint, $4, 'hzl', $5::uuid, 14900, 1192, $6, $7, $8, $9::jsonb, 'pending', now() - interval '24 hours', 2, 'authentication_required', now() - interval '24 hours') returning id::text`,
        [L.id, `periodo-${h}`, L.op, S9.b, S9.u, `acct_sim_9t4_${S9.b}`, S9.pm, idem, JSON.stringify({ next: h, day: 5 })])).rows[0].id);
      P.abiertos.set(pi, 'requires_action');
      await db.query(`insert into payment_actions (pi, base_idem, idem, user_id, business_id, city_id, kind, amount_cents, pm, expires_at, operation_id) values ($1, $2, $3, $4::uuid, $5, 'hzl', 'plan', 14900, $6, now() + interval '11 hours', $7::bigint)`,
        [pi, `${idem}-cobro`, idem, S9.u, S9.b, S9.pm, L.op]);
      const consultas = () => n1(`select count(*)::int as n from gateway_checks where subject_kind = 'offsession_charges' and subject_id = $1::bigint`, [id]);
      await CF.barrerCobrosFuera(); await CF.barrerCobrosFuera();
      ok(await consultas() === 0 && await alertasDe('offsession_stuck', idem) === 0 && (await intenciones('plan', L.id))[0].st === 'pending',
        'nació tarde y su intención pasó de 23 h: con la verificación viva, la consulta a Stripe no la toma y nadie abre offsession_stuck (el cliente todavía puede confirmarla)');
      await CF.resolverCobroFuera(id, { origen: 'barrido' });
      ok(await alertasDe('offsession_stuck', idem) === 0, '«Preguntar a Stripe ahora» tampoco abre la alerta mientras la verificación vive');
      await vence(pi); await PL.trasVerificacionPlan(pi);
      const s = await sub(L.id), I = await intenciones('plan', L.id);
      await CF.barrerCobrosFuera();
      ok(I[0].st === 'failed' && s.fails === 1 && P.veces(pi) === 1 && P.cobrosCon(L.pref) === 0 && await alertasDe('offsession_stuck', idem) === 0,
        'al vencer, su flujo la cierra mirando a Stripe (un cobro que no pasó, su intento cancelado una vez), nunca con su llave vieja, y la alerta no se abrió');
    }
    {
      // (3) El plan del Hogar no cambia la tarjeta mientras el cobro del mes espera al banco del cliente o va en camino (como la renta, desde 0241).
      const BANCO_ES = 'Tu banco está esperando que confirmes el cobro de tu plan. Confírmalo con «Confirmar con mi banco»; si no lo confirmas, no se cobra nada y después puedes cambiar la tarjeta.';
      const L = await plan(S9); P.para = L.pref; P.plan = ['3ds'];
      await PL.barrerPlanes({ numero: L.num });
      const pi = P.ult3ds, c1 = await PL.planCliente(S9.u, L.num, 'tarjeta', otra());
      ok(!c1.ok && c1.msg.es === BANCO_ES && /Your bank is waiting for you to confirm your plan charge/.test(c1.msg.en) && await pmPlan(L.id) === S9.pm, `espera al banco: la tarjeta no se cambia («${c1.msg.es}»)`);
      await confirma(pi); await PL.trasVerificacionPlan(pi);
      const nueva = otra(), c2 = await PL.planCliente(S9.u, L.num, 'tarjeta', nueva);
      ok(c2.ok && await pmPlan(L.id) === nueva, 'confirmada (ya nada espera): la tarjeta se cambia');
      // Cancelar con la hoja del banco abierta (pausar y saltar el mes van por el mismo camino; el plan de esta prueba no tiene visitas): el cobro que el plan
      // ya no espera se cierra en el acto (su intento se cancela en Stripe: la hoja ya no lo puede confirmar), sin esperar la siguiente mirada del barrido.
      for (const que of ['cancelar']) {
        const Lc = await plan(S9); P.para = Lc.pref; P.plan = ['3ds'];
        await PL.barrerPlanes({ numero: Lc.num });
        const pic = P.ult3ds, rc = await PL.planCliente(S9.u, Lc.num, que);
        const Ic = await intenciones('plan', Lc.id), Vc = await marca(pic), sc = await sub(Lc.id);
        ok(rc.ok && Ic[0].st === 'failed' && Vc.st !== 'pendiente' && P.veces(pic) === 1 && P.abiertos.get(pic) === 'canceled' && P.cobrosCon(Lc.pref) === 0 && await pagosDe(Lc.op, 'plan') === 0 && sc.fails === 0,
          `${que} con el mes esperando al banco: el cobro que ya no se espera se cierra en el acto (su intento cancelado en Stripe, la verificación ${Vc.st}), sin cobrar ni contar un fallo`);
      }
      const L2 = await plan(S9); P.para = L2.pref; P.plan = ['red'];
      await PL.barrerPlanes({ numero: L2.num });
      P.plan = ['red'];
      const d1 = await PL.planCliente(S9.u, L2.num, 'tarjeta', otra());
      ok(!d1.ok && /Hay un cobro de tu plan en camino: se termina solo en unos minutos/.test(d1.msg.es) && /A charge for your plan is on its way/.test(d1.msg.en) && await pmPlan(L2.id) === S9.pm, `en camino (Stripe no contestó): tampoco («${d1.msg.es}»)`);
      await atrasar('plan', L2.id, PL.PLAN_CAMINO_GRACIA_MIN + 1);
      P.plan = ['red'];
      const d2 = await PL.planCliente(S9.u, L2.num, 'tarjeta', otra());
      ok(!d2.ok && /todavía no contesta/.test(d2.msg.es) && !/unos minutos/.test(d2.msg.es) && /has not been answered by Stripe yet/.test(d2.msg.en), `pasada la gracia: «${d2.msg.es}»`);
      const I2 = (await intenciones('plan', L2.id))[0];
      await alertas.alertar('offsession_stuck', I2.k, { monto: 14900, negocio: S9.b, ciudad: 'hzl', detalle: { es: 'Prueba din9t4 (9)', en: 'Test din9t4 (9)' } });
      P.plan = ['red'];
      const d3 = await PL.planCliente(S9.u, L2.num, 'tarjeta', otra());
      ok(!d3.ok && /sin respuesta de Stripe: lo revisa To'Latino/.test(d3.msg.es) && /To'Latino reviews it/.test(d3.msg.en) && await pmPlan(L2.id) === S9.pm, `con la alerta al equipo: «${d3.msg.es}»`);
      P.plan = [];
      await PL.barrerPlanes({ numero: L2.num });
      // Dos transacciones: el cambio de tarjeta del cliente en curso (el plan tomado, el candado de los cobros del plan y la tarjeta nueva, sin terminar) cuando
      // el barrido anota la intención del mes con la tarjeta que leyó antes: la intención espera el candado y sale con la nueva.
      {
        const L3 = await plan(S9), nueva3 = otra(), k = await db.connect(), h = await hoy();
        let p = null;
        try {
          await k.query('begin');
          await k.query(`select 1 from plan_subscriptions where id = $1::bigint for update`, [L3.id]);
          await k.query(`select pg_advisory_xact_lock(hashtext('cobro-fuera:plan:' || $1))`, [L3.id]);
          await k.query(`update plan_subscriptions set payment_method = $2 where id = $1::bigint`, [L3.id, nueva3]);
          p = CF.anotarCobro({ kind: 'plan', ref: L3.id, para: `periodo-${h}`, op: L3.op, negocio: S9.b, ciudad: 'hzl', payer: S9.u, monto: 14900, fee: 1192, destino: `acct_sim_9t4_${S9.b}`, pm: S9.pm,
            idem: (n) => `${L3.pref}${h}-i${n}`, detalle: { next: h, day: 5 } });
          const espera = await esperaCandado(`%hashtext('cobro-fuera:' || $1 || ':' || $2)%`);
          await k.query('commit');
          const a = await p; p = null;
          ok(espera && a.nueva && a.pm === nueva3, `el cambio de tarjeta y la intención del mes a la vez: la intención espera el candado (esperó: ${espera}) y sale con la tarjeta nueva (la leída antes era la vieja)`);
          await CF.soltarSinMandar(a.id, 'prueba_din9t4');
        } finally { await k.query('rollback').catch(() => undefined); k.release(); if (p) await p.catch(() => undefined); }
      }
      // Al revés: la intención del mes se está anotando (su transacción tiene el candado y la intención nueva, sin terminar) cuando el cliente cambia la
      // tarjeta: el cambio espera el candado, ve el cobro en camino y no cambia nada.
      {
        const L4 = await plan(S9), k = await db.connect(), h = await hoy();
        await db.query(`update plan_subscriptions set next_charge_on = next_charge_on + 3 where id = $1::bigint`, [L4.id]);
        let p = null;
        try {
          await k.query('begin');
          await k.query(`select pg_advisory_xact_lock(hashtext('cobro-fuera:' || $1 || ':' || $2))`, ['plan', L4.id]);
          await k.query(`insert into offsession_charges (kind, ref_id, purpose, operation_id, business_id, city_id, payer_user_id, amount_cents, fee_cents, destination, pm, idem_key, detail)
                         values ('plan', $1, $2, $3::bigint, $4, 'hzl', $5::uuid, 14900, 1192, $6, $7, $8, $9::jsonb)`, [L4.id, `periodo-${h}`, L4.op, S9.b, S9.u, `acct_sim_9t4_${S9.b}`, S9.pm, `${L4.pref}${h}-i0`, JSON.stringify({ next: h, day: 5 })]);
          p = PL.planCliente(S9.u, L4.num, 'tarjeta', otra());
          const espera = await esperaCandado(`%pg_advisory_xact_lock(hashtext('cobro-fuera:plan:' || $1))%`);
          await k.query('commit');
          const c = await p; p = null;
          ok(espera && !c.ok && /Hay un cobro de tu plan en camino/.test(c.msg.es) && await pmPlan(L4.id) === S9.pm, `la intención anotándose y el cambio de tarjeta a la vez: el cambio espera (esperó: ${espera}), ve el cobro en camino y no cambia nada`);
        } finally { await k.query('rollback').catch(() => undefined); k.release(); if (p) await p.catch(() => undefined); }
        const I4 = await CF.enCamino('plan', L4.id);
        if (I4) await CF.soltarSinMandar(I4.id, 'prueba_din9t4');
      }
    }
    {
      // (4) El «no» del banco dice lo que sigue: el día del reintento las dos primeras veces; al tercero, que el plan quedó en pausa y qué hacer (plan_rechazo).
      const L = await plan(S9);
      for (let i = 1; i <= 3; i++) {
        P.para = L.pref; P.plan = ['no'];
        await PL.barrerPlanes({ numero: L.num });
        if (i < 3) await db.query(`update plan_subscriptions set retry_on = (now() at time zone 'America/New_York')::date where id = $1::bigint`, [L.id]);
      }
      P.plan = [];
      const av = avisosA('plan_rechazo', 'u', L.num), s = await sub(L.id), v = await PL.planVista(S9.u, L.num);
      ok(av.length === 3 && av.slice(0, 2).every((a) => /^Lo intentamos otra vez el \d+ (?:ene|feb|mar|abr|may|jun|jul|ago|sep|oct|nov|dic); si quieres, cambia la tarjeta en tu plan\.$/.test(a[3].sigue.es) && /^We try again on (?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d+/.test(a[3].sigue.en)) && avisosA('plan_fallo', 'u', L.num).length === 0,
        `los dos primeros «no» del banco: plan_rechazo con el día del reintento («${av[0]?.[3]?.sigue?.es}»), no plan_fallo («en 2 días»)`);
      ok(s.st === 'paused' && s.fails === 3 && s.retry === null && /quedó en pausa/.test(av[2]?.[3]?.sigue?.es ?? '') && /cambies la tarjeta en tu plan/.test(av[2][3].sigue.es) && !/otra vez/.test(av[2][3].sigue.es) && /Your plan is paused/.test(av[2][3].sigue.en)
        && v?.st === 'paused' && v.fallos === 3 && !v.sinVerificar, `el tercero: el plan queda en pausa y el aviso lo dice con qué hacer («${av[2]?.[3]?.sigue?.es}»); la pantalla del plan lo muestra en pausa por el banco`);
    }
  }
  console.log('10 · 29 nov (revisión de Fable de 0245 (2), 0247): el aviso que no salió porque el proceso se cortó sale en la siguiente vuelta; la renovación sola de un patrocinio con 3-D Secure');
  {
    const eventos = (op, kind) => n1(`select count(*)::int as n from operation_events where operation_id = $1::bigint and kind = $2`, [op, kind]);
    const avisosA = (tpl, num) => avisados.filter((a) => a[2] === tpl && a[4]?.ref?.[1] === num);
    const miradas = (pi) => P.intentos.filter((x) => x === pi).length;
    const verif = (pi) => q1(`select kind, status as st, base_idem as base, operation_id::text as op, business_id as biz, user_id::text as uid, expires_at > now() + interval '11 hours' as horas from payment_actions where pi = $1`, [pi]);
    const confirma = async (pi) => { P.abiertos.set(pi, 'succeeded'); await db.query(`update payment_actions set status = 'verificada' where pi = $1 and status = 'pendiente'`, [pi]); };
    const vence = (pi) => db.query(`update payment_actions set expires_at = now() - interval '1 minute' where pi = $1`, [pi]);
    const S10 = await datos('NEG-HOGAR');
    {
      // (1) El plan del Hogar: el proceso se corta justo después de crear la verificación (antes de verificacionNueva): ni evento ni aviso.
      const L = await plan(S10);
      P.para = L.pref; P.plan = ['3ds'];
      const vn = CF.verificacionNueva;
      CF.verificacionNueva = async () => { throw new Error('el proceso se cortó antes del aviso'); };
      try { await PL.barrerPlanes({ numero: L.num }); } catch { /* la tarea sale fallida: es lo esperado */ } finally { CF.verificacionNueva = vn; }
      P.plan = [];
      const pi = P.ult3ds, V = await verif(pi), I = await intenciones('plan', L.id);
      ok(V?.kind === 'plan' && V.st === 'pendiente' && V.horas && I[0].st === 'pending' && await eventos(L.op, 'verify_requested') === 0 && avisosA('plan_verify', L.num).length === 0,
        'plan · el proceso se corta entre crear la verificación y mandar el aviso: la verificación vive, sin evento ni aviso');
      await atrasar('plan', L.id, 3);
      const m0 = miradas(pi);
      await CF.barrerCobrosFuera();
      ok(avisosA('plan_verify', L.num).length === 1 && await eventos(L.op, 'verify_requested') === 1 && miradas(pi) === m0,
        `la siguiente vuelta del barrido de los cobros lo manda, sin esperar ${CF.MIRAR_BANCO_MIN} min y sin preguntarle a Stripe (un aviso, un evento)`);
      await CF.barrerCobrosFuera(); await PL.barrerPlanes({ numero: L.num });
      ok(avisosA('plan_verify', L.num).length === 1 && await eventos(L.op, 'verify_requested') === 1, '… y las vueltas siguientes no lo repiten');
      await vence(pi); await PL.trasVerificacionPlan(pi);
    }
    {
      // (2) Se corta DESPUÉS de mandar el aviso y antes de su evento: la siguiente vuelta pone el evento y no repite el aviso (su llave unaVez).
      const L = await plan(S10);
      P.para = L.pref; P.plan = ['3ds'];
      const av0 = avisos.avisar;
      avisos.avisar = async (u, t, v, o) => { const r = await av0(u, t, v, o); if (t === 'plan_verify') throw new Error('el proceso se cortó después del aviso'); return r; };
      try { await PL.barrerPlanes({ numero: L.num }); } catch { /* la tarea sale fallida */ } finally { avisos.avisar = av0; }
      P.plan = [];
      const pi = P.ult3ds;
      ok(avisosA('plan_verify', L.num).length === 1 && avisosA('plan_verify', L.num)[0][4].unaVez === `plan_verify:${pi}` && await eventos(L.op, 'verify_requested') === 0,
        'plan · se corta después del aviso (con su llave) y antes de su evento: el aviso salió, el evento no');
      await atrasar('plan', L.id, 3);
      await CF.barrerCobrosFuera();
      ok(avisosA('plan_verify', L.num).length === 1 && await eventos(L.op, 'verify_requested') === 1, 'la siguiente vuelta pone el evento y la llave no deja salir otra vez el aviso');
      await vence(pi); await PL.trasVerificacionPlan(pi);
    }
    {
      // (3) Los días tarde, igual (el cliente y, desde el barrido, el negocio).
      const T = await renta(S10, { st: 'out', dep: 0, due: -2 });
      P.para = T.pref; P.plan = ['3ds'];
      const vn = CF.verificacionNueva;
      CF.verificacionNueva = async () => { throw new Error('el proceso se cortó antes del aviso'); };
      try { await RE.rentaNegocio(S10.b, T.num, { que: 'devolvio' }, S10.u); await RE.rentaCliente(S10.u, T.num, 'tarde_ok', undefined, undefined, { total: 5000 }); } catch { /* se cortó */ } finally { CF.verificacionNueva = vn; }
      P.plan = [];
      const pi = P.ult3ds, op = T.op;
      ok((await verif(pi))?.st === 'pendiente' && avisados.filter((a) => a[2] === 'renta_verify_tarde' && a[4]?.ref?.[1] === T.num).length === 0, 'días tarde · se corta antes del aviso: la verificación vive, sin aviso');
      await atrasar('renta', T.rid, 3);
      await CF.barrerCobrosFuera(); await CF.barrerCobrosFuera();
      ok(avisados.filter((a) => a[2] === 'renta_verify_tarde' && a[4]?.ref?.[1] === T.num).length === 1 && await eventos(op, 'verify_requested') === 1, 'la siguiente vuelta manda el aviso con el enlace una vez');
      await vence(pi); await RE.trasVerificacionRenta(pi);
    }

    // ── La renovación sola de un patrocinio (0247) ──
    const PZ = await datos('NEG-BELL');
    await db.query(`update businesses set status = 'active' where id = $1`, [PZ.b]); await db.query(`insert into business_members (business_id, user_id, kind, status, display_name) values ($1, $2, 'owner', 'active', 'Dueña')`, [PZ.b, PZ.u]);
    await db.query(`insert into payment_methods (user_id, stripe_pm_id, brand, last4, exp) values ($1, $2, 'visa', '3184', '12/30')`, [PZ.u, PZ.pm]);
    const patZ = async () => {
      const id = (await crudo((k) => k.query(`insert into sponsorships (business_id, category_id, city_id, starts_at, ends_at, duration, status, price_cents, payer_user_id, card_pm, auto_renew)
                                               values ($1, 'NEG-BELL', 'hzl', now() - interval '7 days 1 minute', now() - interval '1 minute', 'week', 'activo', 1500, $2, $3, true) returning id::text`, [PZ.b, PZ.u, PZ.pm]))).rows[0].id;
      vivos.push(id);
      return { id, idem: `pat-negocio-renov-${id}` };
    };
    const patS = (id) => q1(`select status as st, renew_note as nota, auto_renew as ren from sponsorships where id = $1::bigint`, [id]);
    const nuevosZ = (id) => db.query(`select id::text, status as st, auto_renew as ren from sponsorships where renewed_from = $1::bigint`, [id]).then((r) => r.rows);
    const libroZ = (idem) => q1(`select count(*)::int as n, max(pi) as pi from sponsorship_payments where idem_key like $1 || '%'`, [idem]);
    const intZ = (id) => q1(`select id::text, status as st, last_error as err, stripe_pi as pi, detail from offsession_charges where kind = 'patrocinio_negocio' and ref_id = $1 order by offsession_charges.id desc limit 1`, [String(id)]);
    const aLaVez = async (id) => n1(`select patrocinio_a_la_vez('hzl', 'NEG-BELL', now(), now() + interval '1 day', null) - patrocinio_a_la_vez('hzl', 'NEG-BELL', now(), now() + interval '1 day', $1::bigint) as n`, [id]);
    const avB = (tpl, b) => avisados.filter((a) => a[2] === tpl && a[1] === b);
    const avU = (tpl, u) => avisados.filter((a) => a[0] === 'u' && a[2] === tpl && a[1] === u);
    const espera3ds = async (S) => { P.para = S.idem; P.plan = ['3ds']; await PA.barrerPatrocinios(); P.plan = []; return P.ult3ds; };
    {
      // (4) El banco pide autenticar la renovación: no termina ni cuenta como «no se renovó»; la verificación a nombre de quien la paga; UN aviso con el enlace.
      const S = await patZ(); await espera3ds(S);
      const pi = P.ult3ds, s = await patS(S.id), I = await intZ(S.id), V = await verif(pi);
      ok(s.st === 'activo' && !s.nota && I.st === 'pending' && !(await nuevosZ(S.id)).length && V?.kind === 'patrocinio' && V.st === 'pendiente' && V.base === `${S.idem}-cobro` && V.op === null && V.biz === PZ.b && V.uid === PZ.u && V.horas && P.veces(pi) === 0,
        `patrocinio · el banco pide autenticar la renovación: sigue vivo, la intención en camino, la verificación a nombre de quien lo paga (patrocinio, su negocio, ${CF.VERIFICAR_FUERA_MIN / 60} h) y nada se suelta`);
      const av = avU('biz_patrocinio_verify', PZ.u);
      ok(av.length === 1 && av[0][4].href === `/pago/verificar?pi=${encodeURIComponent(pi)}` && av[0][4].unaVez === `pat_verify:${pi}` && av[0][3].horas === '12' && av[0][3].monto === '$15' && !!av[0][3].hasta?.es && av[0][3].donde?.es
        && !avB('biz_patrocinio_no_renovo', PZ.b).length && !avB('biz_patrocinio_termino', PZ.b).length,
        `… a quien lo pagó le llega UN aviso con el enlace a la hoja (biz_patrocinio_verify: ${av[0]?.[3]?.monto}, ${av[0]?.[3]?.horas} h, hasta el ${av[0]?.[3]?.hasta?.es}); nada de «no se renovó»`);
      ok(I.detail?.desde && I.detail?.hasta && await aLaVez(S.id) === 1, 'la renovación en camino guarda su puesto en su período (patrocinio_a_la_vez la cuenta: desde y hasta en la intención)');
      ok(await n1(`select count(*)::int as n from notif_once where key = $1`, [`pat_verifica:${pi}`]) === 1 && await n1(`select count(*)::int as n from audit_entries where action = 'patrocinio.verificacion_pedida' and target_id = $1 and after->>'pi' = $2`, [PZ.b, pi]) === 1,
        'su marca (notif_once) y su renglón en la auditoría del negocio, una vez');
      // El barrido de los patrocinios ya no la toma (ni lee su verificación) y el de los cobros no le pregunta a Stripe dentro de MIRAR_BANCO_MIN.
      const vc = CF.verifCobro; let leidas = 0;
      CF.verifCobro = async (idem) => { if (idem === S.idem) leidas++; return vc(idem); };
      const n0 = P.llamadas, m0 = miradas(pi);
      try { await PA.barrerPatrocinios(); await atrasar('patrocinio_negocio', S.id, 3); await CF.barrerCobrosFuera(); } finally { CF.verifCobro = vc; }
      ok(leidas === 0 && P.llamadas === n0 && miradas(pi) === m0 && avU('biz_patrocinio_verify', PZ.u).length === 1, 'las vueltas siguientes no la toman ni le preguntan a Stripe, ni repiten el aviso');
      // Comprar otro en esas fechas sería cobrar dos veces: el servidor no deja y dice por qué.
      const cp = await PA.comprarPatrocinio(PZ.b, PZ.u, { dur: 'week', desde: 'hoy', pm: PZ.pm, renovar: false, clave: crypto.randomUUID(), visto: { total: 1500 } });
      ok(!cp.ok && cp.msg.es === PA.RENOV_BANCO_COMPRA.es && /bank is waiting/.test(cp.msg.en), `comprar otro mientras espera: «${cp.msg?.es?.slice(0, 60)}…» (no se cobra dos veces)`);
      // Lo que ve el panel (la persona que paga, y otra) y el Super Admin.
      const fila = async (uid) => (await db.query(`select ${PA.RENOV_PANEL_SQL('patrocinio_negocio', '$2::uuid')} from sponsorships s where s.id = $1::bigint`, [S.id, uid])).rows[0];
      const f1 = await fila(PZ.u), f2 = await fila(S10.u);
      ok(f1.banco?.pi === pi && f1.banco.mio === true && f1.banco.monto === 1500 && f1.banco.hasta === I.detail.hasta && f2.banco?.mio === false && f1.renovNo === null,
        'el panel: la renovación espera al banco (el enlace, cuánto, hasta cuándo sale), «tuya» solo para quien la paga');
      const A = (await PA.patrociniosAdmin([], 'hzl', 'es', null, 'vivos')).filas.find((x) => x.kind === 'negocio' && x.id === S.id);
      ok(A?.banco === 'pendiente', `Super Admin › Crecimiento › Patrocinios: «${A?.banco}»`);
      // Confirmada (la hoja y el webhook a la vez): renueva con ESE cobro, una vez.
      await confirma(pi);
      await Promise.all([PA.trasVerificacionPat(pi), PA.trasVerificacionPat(pi)]);
      const s2 = await patS(S.id), N = await nuevosZ(S.id), J = await intZ(S.id), Lb = await libroZ(S.idem);
      ok(s2.st === 'terminado' && N.length === 1 && N[0].st === 'activo' && N[0].ren === true && J.st === 'done' && J.pi === pi && Lb.n === 1 && Lb.pi === pi && avB('biz_patrocinio_renovado', PZ.b).length === 1 && P.veces(pi) === 0,
        `confirmada: se renueva con ESE cobro, una vez (un patrocinio nuevo, un renglón en el libro con ${pi.slice(0, 16)}…, un aviso «se renovó»)`);
      ok(await aLaVez(S.id) === 0, 'y la intención hecha ya no guarda un puesto aparte (lo ocupa el patrocinio nuevo)');
      vivos.push(...N.map((x) => x.id));
      await db.query(`update sponsorships set status = 'terminado', end_kind = 'admin', end_reason = 'Prueba 9t4', ended_at = now(), auto_renew = false where id = any($1::bigint[])`, [N.map((x) => x.id)]);
    }
    {
      // (5) Vencida (nadie la confirmó a tiempo): no se renueva, con el texto de lo que pasó; su intento se cancela una vez; nada en el libro.
      const S = await patZ(); const pi = await espera3ds(S);
      await vence(pi);
      await Promise.all([PA.trasVerificacionPat(pi), PA.trasVerificacionPat(pi)]);
      const s = await patS(S.id), I = await intZ(S.id), av = avB('biz_patrocinio_no_renovo', PZ.b).filter((a) => a[3].motivo?.es === PA.RENOV_VENCIDA.es);
      ok(s.st === 'terminado' && s.nota === PA.RENOV_VENCIDA.es && I.st === 'failed' && I.err === 'patrocinio_sin_verificar' && P.veces(pi) === 1 && (await libroZ(S.idem)).n === 0 && !(await nuevosZ(S.id)).length
        && av.length === 1 && av[0][3].motivo.en === PA.RENOV_VENCIDA.en && (await verif(pi)).st === 'vencida',
        `vencida: no se renueva («${PA.RENOV_VENCIDA.es}»), su intento cancelado una vez, nada en el libro, UN aviso «no se renovó» con eso`);
      const f = (await db.query(`select ${PA.RENOV_PANEL_SQL('patrocinio_negocio', '$2::uuid')} from sponsorships s where s.id = $1::bigint`, [S.id, PZ.u])).rows[0];
      const A = (await PA.patrociniosAdmin([], 'hzl', 'es', null, 'todos')).filas.find((x) => x.kind === 'negocio' && x.id === S.id);
      ok(f.banco === null && f.renovNo === 'vencida' && A?.banco === 'vencida' && await aLaVez(S.id) === 0, 'el panel y el Super Admin lo dicen («no se confirmó a tiempo») y el puesto queda libre');
    }
    {
      // (6) Su banco la rechazó en la hoja: no se renueva, dicho así.
      const S = await patZ(); const pi = await espera3ds(S);
      await db.query(`update payment_actions set status = 'fallo' where pi = $1 and status = 'pendiente'`, [pi]);
      await PA.trasVerificacionPat(pi);
      const s = await patS(S.id), I = await intZ(S.id);
      ok(s.st === 'terminado' && s.nota === PA.RENOV_BANCO_NO.es && I.err === 'patrocinio_banco_no' && P.veces(pi) === 1 && avB('biz_patrocinio_no_renovo', PZ.b).some((a) => a[3].motivo?.es === PA.RENOV_BANCO_NO.es),
        `su banco la rechazó: «${PA.RENOV_BANCO_NO.es}»`);
    }
    {
      // (7) «No renovar» mientras espera: se cierra en el acto (no a la siguiente mirada), su intento se cancela y la pantalla dice lo que pasó.
      const S = await patZ(); const pi = await espera3ds(S);
      const r = await PA.renovarSolo(PZ.b, PZ.u, S.id, false);
      const s = await patS(S.id), I = await intZ(S.id);
      ok(r.ok && /no se cobró nada/.test(r.msg?.es ?? '') && /nothing was charged/.test(r.msg?.en ?? '') && s.st === 'terminado' && s.nota === PA.RENOV_APAGADA.es && I.err === 'patrocinio_no_renueva' && P.veces(pi) === 1,
        `«No renovar» con la renovación esperando al banco: se cierra en el acto («${r.msg?.es}»)`);
    }
    {
      // (8) Confirmada ANTES de que el dueño apague «Renovar»: se renueva con ese cobro (nunca se cancela lo cobrado) y el nuevo ya no se renueva solo.
      const S = await patZ(); const pi = await espera3ds(S);
      P.abiertos.set(pi, 'succeeded');
      const r = await PA.renovarSolo(PZ.b, PZ.u, S.id, false);
      const N = await nuevosZ(S.id), I = await intZ(S.id);
      ok(r.ok && /ya había confirmado/.test(r.msg?.es ?? '') && N.length === 1 && N[0].ren === false && I.st === 'done' && I.pi === pi && P.veces(pi) === 0,
        `apagar «Renovar» cuando el banco ya lo cobró: se renueva con ese cobro y el nuevo no se renueva solo («${r.msg?.es?.slice(0, 50)}…»)`);
      vivos.push(...N.map((x) => x.id));
      await db.query(`update sponsorships set status = 'terminado', end_kind = 'admin', end_reason = 'Prueba 9t4', ended_at = now(), auto_renew = false where id = any($1::bigint[])`, [N.map((x) => x.id)]);
    }
    {
      // (9) El proceso se corta entre crear la verificación y mandar el aviso: la siguiente vuelta del barrido de los cobros lo manda, una vez.
      const S = await patZ();
      const vn = CF.verificacionNueva;
      CF.verificacionNueva = async () => { throw new Error('el proceso se cortó antes del aviso'); };
      let pi;
      try { pi = await espera3ds(S); } catch { pi = P.ult3ds; } finally { CF.verificacionNueva = vn; }
      ok((await verif(pi))?.st === 'pendiente' && avU('biz_patrocinio_verify', PZ.u).filter((a) => a[4].unaVez === `pat_verify:${pi}`).length === 0 && await n1(`select count(*)::int as n from notif_once where key = $1`, [`pat_verifica:${pi}`]) === 0,
        'patrocinio · se corta antes del aviso: la verificación vive, sin aviso ni marca');
      await atrasar('patrocinio_negocio', S.id, 3);
      const m0 = miradas(pi);
      await CF.barrerCobrosFuera(); await CF.barrerCobrosFuera();
      ok(avU('biz_patrocinio_verify', PZ.u).filter((a) => a[4].unaVez === `pat_verify:${pi}`).length === 1 && await n1(`select count(*)::int as n from notif_once where key = $1`, [`pat_verifica:${pi}`]) === 1 && miradas(pi) === m0 && (await patS(S.id)).st === 'activo',
        'la siguiente vuelta del barrido de los cobros lo manda una vez (sin preguntarle a Stripe) y el patrocinio sigue esperando');
      await PA.renovarSolo(PZ.b, PZ.u, S.id, false);
    }
    {
      // (10) El negocio deja de estar publicado mientras la renovación espera: el barrido termina el patrocinio y cierra la renovación en la MISMA vuelta.
      const PY = await datos('NEG-BELL');
      await db.query(`update businesses set status = 'active' where id = $1`, [PY.b]); await db.query(`insert into business_members (business_id, user_id, kind, status, display_name) values ($1, $2, 'owner', 'active', 'Dueña')`, [PY.b, PY.u]);
      await db.query(`insert into payment_methods (user_id, stripe_pm_id, brand, last4, exp) values ($1, $2, 'visa', '3184', '12/30')`, [PY.u, PY.pm]);
      const id = (await crudo((k) => k.query(`insert into sponsorships (business_id, category_id, city_id, starts_at, ends_at, duration, status, price_cents, payer_user_id, card_pm, auto_renew)
                                               values ($1, 'NEG-BELL', 'hzl', now() - interval '7 days 1 minute', now() - interval '1 minute', 'week', 'activo', 1500, $2, $3, true) returning id::text`, [PY.b, PY.u, PY.pm]))).rows[0].id;
      vivos.push(id);
      const pi = await espera3ds({ id, idem: `pat-negocio-renov-${id}` });
      ok((await verif(pi))?.st === 'pendiente' && (await patS(id)).st === 'activo', 'patrocinio · espera al banco');
      await db.query(`update businesses set status = 'hidden' where id = $1`, [PY.b]);
      await PA.barrerPatrocinios();
      const s = await q1(`select status as st, end_kind as ek from sponsorships where id = $1::bigint`, [id]), I = await intZ(id);
      ok(s.st === 'terminado' && s.ek === 'sin_negocio' && I.st === 'failed' && I.err === 'patrocinio_termino' && P.veces(pi) === 1 && (await verif(pi)).st !== 'pendiente',
        'el negocio deja de estar publicado: el barrido lo termina y cierra su renovación en la misma vuelta (su intento cancelado, ya no se puede confirmar)');
    }
    {
      // (11) Ya tenía el siguiente («Renovar otra semana»: su renovación, renewed_from) u otro en esas fechas: renovar sola cobraría algo que no se puede aplicar
      // (antes se cobraba; con «Renovar otra semana» el cierre fallaba en cada vuelta con el cobro hecho). No se cobra: el suyo, sin aviso; otro, con su motivo.
      const ins = async (o) => (await crudo((k) => k.query(`insert into sponsorships (business_id, category_id, city_id, starts_at, ends_at, duration, status, price_cents, payer_user_id, card_pm, auto_renew, renewed_from)
        values ($1, 'NEG-BELL', 'hzl', ${o.a}, ${o.z}, 'week', $4, 1500, $2, $3, $5, $6::bigint) returning id::text`, [PZ.b, PZ.u, PZ.pm, o.st, !!o.ren, o.de ?? null]))).rows[0].id;
      const S = await ins({ a: "now() - interval '7 days 1 minute'", z: "now() - interval '1 minute'", st: 'activo', ren: true }); vivos.push(S);
      const R = await ins({ a: "now() - interval '1 minute'", z: "now() + interval '7 days'", st: 'activo', de: S }); vivos.push(R);
      const n0 = P.llamadas, a0 = avisados.length;
      await PA.renovacionConsultada(S);
      ok((await patS(S)).st === 'terminado' && !(await patS(S)).nota && !(await intZ(S)) && P.llamadas === n0 && !avisados.slice(a0).some((a) => a[1] === PZ.b && /patrocinio_(no_renovo|termino|renovado)/.test(a[2])),
        '«Renovar otra semana» ya compró el siguiente: la renovación sola no cobra nada y termina sin aviso (el siguiente avisa al empezar)');
      await db.query(`update sponsorships set status = 'terminado', end_kind = 'admin', end_reason = 'Prueba 9t4', ended_at = now(), auto_renew = false where id = $1::bigint`, [R]);
      const S2 = await ins({ a: "now() - interval '7 days 1 minute'", z: "now() - interval '1 minute'", st: 'activo', ren: true }); vivos.push(S2);
      const O = await ins({ a: "now() + interval '1 day'", z: "now() + interval '3 days'", st: 'reservado' }); vivos.push(O);
      const a1 = avisados.length;
      await PA.renovacionConsultada(S2);
      const av = avisados.slice(a1).filter((a) => a[1] === PZ.b && a[2] === 'biz_patrocinio_no_renovo');
      ok((await patS(S2)).st === 'terminado' && (await patS(S2)).nota === PA.YA_TIENE.es && !(await intZ(S2)) && P.llamadas === n0 && av.length === 1 && av[0][3].motivo.en === PA.YA_TIENE.en,
        `otro suyo en esas fechas: no se cobra y «no se renovó: ${PA.YA_TIENE.es}» (ES/EN)`);
      await db.query(`update sponsorships set status = 'terminado', end_kind = 'admin', end_reason = 'Prueba 9t4', ended_at = now(), auto_renew = false where id = $1::bigint`, [O]);
    }
    // ── Revisión de Fable de 61f4aba (29 nov) ──
    const intsZ = (id) => n1(`select count(*)::int as n from offsession_charges where kind = 'patrocinio_negocio' and ref_id = $1`, [String(id)]);
    {
      // (12) El proceso se corta justo después de rechazar la renovación sin cobro (cerrarVerif y rechazarSinCobro van en sus propias conexiones) y antes de que el
      // vencimiento termine el patrocinio: quedaba vivo y vencido sin intención en camino, y la vuelta siguiente anotaba OTRA y la cobraba fuera de sesión (si el
      // banco esta vez no pedía autenticar, se cobraba lo que el dueño dejó vencer) y el «no se renovó» no salía. Ahora termina con ESE motivo y su aviso.
      for (const [cual, antes, err, M] of [
        ['vencida', (S, pi) => vence(pi), 'patrocinio_sin_verificar', PA.RENOV_VENCIDA],
        ['su banco no la confirmó', (S, pi) => db.query(`update payment_actions set status = 'fallo' where pi = $1 and status = 'pendiente'`, [pi]), 'patrocinio_banco_no', PA.RENOV_BANCO_NO],
        ['«No renovar»', null, 'patrocinio_no_renueva', PA.RENOV_APAGADA]]) {
        const S = await patZ(); const pi = await espera3ds(S);
        const rs = CF.rechazarSinCobro;
        CF.rechazarSinCobro = async (...a) => { const r = await rs(...a); if (a[0] && r) throw new Error('el proceso se cortó antes de terminar el patrocinio'); return r; };
        try { if (antes) { await antes(S, pi); await PA.trasVerificacionPat(pi); } else await PA.renovarSolo(PZ.b, PZ.u, S.id, false); } catch { /* se cortó */ } finally { CF.rechazarSinCobro = rs; }
        const s0 = await patS(S.id), I0 = await intZ(S.id);
        ok(s0.st === 'activo' && !s0.nota && I0.st === 'failed' && I0.err === err && await intsZ(S.id) === 1, `corte (${cual}): la renovación quedó rechazada sin cobro y el patrocinio sigue vivo y vencido (lo que deja el corte)`);
        const n0 = P.llamadas, a0 = avisados.length;
        P.para = S.idem; P.plan = ['ok', 'ok'];
        await PA.barrerPatrocinios(); await PA.barrerPatrocinios();
        P.plan = [];
        const s = await patS(S.id), av = avisados.slice(a0).filter((a) => a[1] === PZ.b && a[2] === 'biz_patrocinio_no_renovo');
        ok(s.st === 'terminado' && s.nota === M.es && P.llamadas === n0 && await intsZ(S.id) === 1 && (await libroZ(S.idem)).n === 0 && !(await nuevosZ(S.id)).length && av.length === 1 && av[0][3].motivo.es === M.es && av[0][3].motivo.en === M.en,
          `… la vuelta siguiente lo termina con ese motivo y su aviso, una vez («${M.es}»): ni otra intención ni cobro`);
      }
    }
    // Un negocio y quien lo paga para cada caso de los avisos (no se cruzan con los de arriba).
    const patNuevo = async () => {
      const X = await datos('NEG-BELL');
      await db.query(`update businesses set status = 'active' where id = $1`, [X.b]); await db.query(`insert into business_members (business_id, user_id, kind, status, display_name) values ($1, $2, 'owner', 'active', 'Dueña')`, [X.b, X.u]);
      await db.query(`insert into payment_methods (user_id, stripe_pm_id, brand, last4, exp) values ($1, $2, 'visa', '3184', '12/30')`, [X.u, X.pm]);
      const id = (await crudo((k) => k.query(`insert into sponsorships (business_id, category_id, city_id, starts_at, ends_at, duration, status, price_cents, payer_user_id, card_pm, auto_renew)
                                               values ($1, 'NEG-BELL', 'hzl', now() - interval '7 days 1 minute', now() - interval '1 minute', 'week', 'activo', 1500, $2, $3, true) returning id::text`, [X.b, X.u, X.pm]))).rows[0].id;
      vivos.push(id);
      return { ...X, id, idem: `pat-negocio-renov-${id}` };
    };
    const pa = (pi) => q1(`select notice_tries as n, notice_try_at is not null as at, notice_unsent_at is not null as fin, status as st from payment_actions where pi = $1`, [pi]);
    const turno = (pi, min) => crudo((k) => k.query(`update payment_actions set notice_try_at = notice_try_at - make_interval(mins => $2::int) where pi = $1`, [pi, min]));
    const alertaV = (pi) => q1(`select count(*)::int as n, min(detail->>'es') as es, min(detail->>'en') as en, min(id)::text as id from money_alerts where kind = 'notice_stuck' and subject_id = $1`, [`verifica:${pi}`]);
    const marca = (pi) => n1(`select count(*)::int as n from notif_once where key = $1`, [`pat_verifica:${pi}`]);
    {
      // (13) El aviso con el enlace que no queda (avisar dice false): antes volvía en cada vuelta, delante de todo, las 12 h de la verificación. Ahora cada intento se
      // cuenta, el siguiente espera su turno (AVISO_VERIF_ESPERA_MIN) y, gastados los reintentos, «ya no se manda» con UNA alerta del dinero; mientras tanto, la
      // verificación se sigue mirando en Stripe por tiempo (no se queda atrás) y el patrocinio sigue esperando.
      const X = await patNuevo();
      const av0 = avisos.avisar; let intentos = 0;
      avisos.avisar = async (u, t, v, o) => { if (u === X.u && t === 'biz_patrocinio_verify') { intentos++; return false; } return av0(u, t, v, o); };
      try {
        const pi = await espera3ds(X);
        const p1 = await pa(pi);
        ok(intentos === 1 && p1.n === 1 && p1.at && !p1.fin && await marca(pi) === 0 && (await patS(X.id)).st === 'activo', 'aviso que no queda: el intento se cuenta en la verificación (1, con su hora), sin marca; el patrocinio sigue esperando');
        await atrasar('patrocinio_negocio', X.id, 3);
        await CF.barrerCobrosFuera(); await CF.barrerCobrosFuera();
        ok(intentos === 1, `las vueltas dentro de su espera (${CF.AVISO_VERIF_ESPERA_MIN[0]} min) no lo vuelven a intentar`);
        // Le toca mirarla en Stripe por tiempo (su flujo pasa por verificacionNueva) y todavía no es su turno de aviso: se mira, el aviso no se intenta.
        const mT = miradas(pi);
        await db.query(`update payment_actions set stripe_checked_at = now() - make_interval(mins => $2::int) where pi = $1`, [pi, CF.MIRAR_BANCO_MIN + 1]);
        await CF.barrerCobrosFuera();
        ok(intentos === 1 && miradas(pi) === mT + 1 && (await pa(pi)).n === 1, 'le toca mirarla en Stripe por tiempo dentro de la espera del aviso: se mira una vez y el aviso no se intenta (verificacionNueva mira su turno)');
        const esperas = CF.AVISO_VERIF_ESPERA_MIN;
        for (let k = 0; k < esperas.length; k++) {
          await turno(pi, esperas[k] + 1);
          await CF.barrerCobrosFuera();
        }
        const p5 = await pa(pi), A = await alertaV(pi);
        ok(intentos === esperas.length + 1 && p5.n === esperas.length + 1 && p5.fin && A.n === 1 && A.es.includes(`después de ${esperas.length + 1} intentos`) && A.es.includes('díselo tú') && A.en.includes(`after ${esperas.length + 1} attempts`),
          `pasada cada espera, otro intento; el ${esperas.length + 1}.º que no queda: «ya no se manda» con UNA alerta notice_stuck verifica:<pi> (ES/EN: «${A.es?.slice(0, 70)}…»)`);
        await turno(pi, 120);
        const m0 = miradas(pi);
        await db.query(`update payment_actions set stripe_checked_at = now() - make_interval(mins => $2::int) where pi = $1`, [pi, CF.MIRAR_BANCO_MIN + 1]);
        await CF.barrerCobrosFuera(); await CF.barrerCobrosFuera();
        ok(intentos === esperas.length + 1 && (await alertaV(pi)).n === 1 && miradas(pi) === m0 + 1 && (await pa(pi)).st === 'pendiente' && (await patS(X.id)).st === 'activo',
          'después ya nadie lo intenta ni abre otra alerta; la verificación se sigue mirando en Stripe cuando le toca por tiempo (una vez) y el patrocinio sigue esperando');
        await confirma(pi); await PA.trasVerificacionPat(pi);
        const N = await nuevosZ(X.id); vivos.push(...N.map((x) => x.id));
        await alertas.cerrarAlertasResueltas();
        const nota = await q1(`select n.action, n.note from money_alert_notes n where n.alert_id = $1::bigint order by n.id desc limit 1`, [(await alertaV(pi)).id]);
        ok(N.length === 1 && nota?.action === 'resuelta_sola' && /la verificación del banco ya se cerró/.test(nota.note), `confirmada después: se renueva y la alerta se cierra sola («${nota?.note?.slice(0, 60)}…»)`);
        if (N.length) await db.query(`update sponsorships set status = 'terminado', end_kind = 'admin', end_reason = 'Prueba 9t4', ended_at = now(), auto_renew = false where id = any($1::bigint[])`, [N.map((x) => x.id)]);
      } finally { avisos.avisar = av0; }
      {
        // El que no quedó una vez y en su turno sí: UN aviso, su marca, el intento contado se queda en 1 y ninguna alerta.
        const Y = await patNuevo();
        let falla = true;
        avisos.avisar = async (u, t, v, o) => (u === Y.u && t === 'biz_patrocinio_verify' && falla ? false : av0(u, t, v, o));
        try {
          const pi = await espera3ds(Y);
          falla = false;
          await atrasar('patrocinio_negocio', Y.id, 3); await turno(pi, CF.AVISO_VERIF_ESPERA_MIN[0] + 1);
          await CF.barrerCobrosFuera(); await CF.barrerCobrosFuera();
          const p = await pa(pi);
          ok(avU('biz_patrocinio_verify', Y.u).filter((a) => a[4].unaVez === `pat_verify:${pi}`).length === 1 && await marca(pi) === 1 && p.n === 1 && !p.fin && (await alertaV(pi)).n === 0,
            'el que no quedó una vez y en su turno sí: UN aviso, su marca, el intento contado se queda en 1 y ninguna alerta');
          await PA.renovarSolo(Y.b, Y.u, Y.id, false);
        } finally { avisos.avisar = av0; }
      }
      {
        // Lo que no se puede armar (el negocio o el evento ya no existe): no es un intento; deja su marca (sin decir que se mandó) y la alerta, una vez.
        const Z = await patNuevo();
        const vn = CF.verificacionNueva;
        CF.verificacionNueva = async () => { throw new Error('el proceso se cortó antes del aviso'); };
        let pi;
        try { pi = await espera3ds(Z); } catch { pi = P.ult3ds; } finally { CF.verificacionNueva = vn; }
        const V = await q1(`select to_char(expires_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as vence from payment_actions where pi = $1`, [pi]);
        const a0 = avisados.length;
        await PA.esperaRenovacion('evento', { id: Z.id, negocio: Z.b, ciudad: 'hzl', payer: Z.u, evento: '0' }, { pi, vence: V.vence, monto: 1500, hasta: new Date(Date.now() + 7 * 864e5).toISOString() });
        await PA.esperaRenovacion('evento', { id: Z.id, negocio: Z.b, ciudad: 'hzl', payer: Z.u, evento: '0' }, { pi, vence: V.vence, monto: 1500, hasta: new Date(Date.now() + 7 * 864e5).toISOString() });
        const A = await alertaV(pi), au = await q1(`select count(*)::int as n, bool_and((after->>'sin_aviso')::boolean) as sin, min(after->>'es') as es from audit_entries where action = 'patrocinio.verificacion_pedida' and after->>'pi' = $1`, [pi]);
        ok(avisados.length === a0 && await marca(pi) === 1 && (await pa(pi)).n === 0 && A.n === 1 && A.es.includes('no se pudo armar') && A.en.includes('could not be built') && au.n === 1 && au.sin === true && /no se pudo armar/.test(au.es),
          `el aviso que no se puede armar: sin aviso, su marca y su renglón en la auditoría (que dice que no se pudo armar), UNA alerta («${A.es?.slice(0, 60)}…»), ningún intento contado`);
        await PA.renovarSolo(Z.b, Z.u, Z.id, false);
      }
      {
        // La base: los intentos de uno en uno y su hora la pone ella; «ya no se manda» solo con el intento que lo cierra y una vez; al nacer, en cero.
        const W = await patNuevo();
        const pi = `pi_fake_9t4n_${crypto.randomBytes(6).toString('hex')}`;
        const ins = await q1(`insert into payment_actions (pi, base_idem, idem, user_id, business_id, city_id, kind, amount_cents, pm, expires_at, notice_tries, notice_try_at, notice_unsent_at)
          values ($1, $2, $3, $4::uuid, $5, 'hzl', 'patrocinio', 1500, $6, now() + interval '1 hour', 3, now(), now()) returning notice_tries as n, notice_try_at as at, notice_unsent_at as fin`, [pi, `p9t4n-${W.id}-cobro`, `p9t4n-${W.id}-${pi}`, W.u, W.b, W.pm]);
        const falla = async (s) => { try { await db.query(s, [pi]); return null; } catch (e) { return String(e.message); } };
        const e1 = await falla(`update payment_actions set notice_tries = notice_tries + 2 where pi = $1`), e2 = await falla(`update payment_actions set notice_try_at = now() - interval '1 day' where pi = $1`);
        const e3 = await falla(`update payment_actions set notice_unsent_at = now() where pi = $1`);
        await db.query(`update payment_actions set notice_tries = notice_tries + 1 where pi = $1`, [pi]);
        await db.query(`update payment_actions set notice_tries = notice_tries + 1, notice_unsent_at = now() - interval '1 day' where pi = $1`, [pi]);
        const p = await q1(`select notice_tries as n, notice_unsent_at > now() - interval '1 minute' as hoy from payment_actions where pi = $1`, [pi]);
        const e4 = await falla(`update payment_actions set notice_tries = notice_tries + 1 where pi = $1`), e5 = await falla(`update payment_actions set notice_unsent_at = null where pi = $1`);
        ok(ins.n === 0 && ins.at === null && ins.fin === null && /verificacion_aviso/.test(e1 ?? '') && /verificacion_aviso/.test(e2 ?? '') && /verificacion_aviso/.test(e3 ?? '') && p.n === 2 && p.hoy && /verificacion_aviso/.test(e4 ?? '') && /verificacion_aviso/.test(e5 ?? ''),
          'la base: al nacer en cero; los intentos de uno en uno y su hora la pone ella; «ya no se manda» solo con el intento que lo cierra (con la hora de la base), una vez y final');
        await db.query(`update payment_actions set status = 'fallo' where pi = $1`, [pi]);
        await PA.renovarSolo(W.b, W.u, W.id, false);
      }
    }
  }

  console.log('11 · 29 nov (LAUNCH 9q, 0249): el «no» de un cobro fuera de sesión se aplica una vez por intención aunque el proceso se corte; el plan cuyo negocio no tiene cuenta de cobro espera sin contar un fallo');
  {
    const S11 = await datos('NEG-HOGAR');
    const avisosA = (tpl, quien, num) => avisados.filter((a) => a[0] === quien && a[2] === tpl && a[4]?.ref?.[1] === num);
    const eventos = (op, kind) => n1(`select count(*)::int as n from operation_events where operation_id = $1::bigint and kind = $2`, [op, kind]);
    const paso = async (kind, ref) => (await db.query(`select fail_step as f, fail_step_at is not null as at from offsession_charges where kind = $1 and ref_id = $2 order by id`, [kind, String(ref)])).rows;
    // Pasada la gracia del barrido (GRACIA_DEPOSITO_MIN): closed_at lo pone la base; aquí, con sus disparadores apagados en esta conexión.
    const envejecer = (id) => crudo((k) => k.query(`update offsession_charges set closed_at = now() - make_interval(mins => $2::int) where id = $1::bigint`, [id, CF.GRACIA_DEPOSITO_MIN + 1]));
    const idDe = async (kind, ref) => (await q1(`select id::text from offsession_charges where kind = $1 and ref_id = $2 order by offsession_charges.id desc limit 1`, [kind, String(ref)])).id;
    const esperaCandado11 = async (patron) => { for (let i = 0; i < 100; i++) { await new Promise((r) => setTimeout(r, 50)); if (await n1(`select count(*)::int as n from pg_stat_activity where wait_event_type = 'Lock' and query like $1`, [patron]) > 0) return true; } return false; };
    {
      // (1) El proceso se corta entre rechazar la intención del mes («no» del banco) y contar el fallo: el siguiente barrido del plan lo aplica ANTES de
      // anotar otra (una vez: el fallo, el reintento, el renglón y el aviso) y no vuelve a cobrar el mes en el acto.
      const L = await plan(S11), h = await hoy();
      const a = await CF.anotarCobro({ kind: 'plan', ref: L.id, para: `periodo-${h}`, op: L.op, negocio: S11.b, ciudad: 'hzl', payer: S11.u, monto: 14900, fee: 1192, destino: `acct_sim_9t4_${S11.b}`, pm: S11.pm,
        idem: (n) => `${L.pref}${h}-i${n}`, detalle: { meta: { plan: L.num }, next: h, day: 5 } });
      P.para = L.pref; P.plan = ['no'];
      const r = await CF.terminarCobro(a);
      let s = await sub(L.id), I = await intenciones('plan', L.id), f = await paso('plan', L.id);
      ok(!r.ok && I.length === 1 && I[0].st === 'failed' && f[0].f === 'owed' && s.fails === 0 && s.retry === null && s.st === 'active',
        `cortado justo después del «no»: la intención rechazada con su fallo debido en la misma sentencia (${f[0].f}) y el plan sin tocar (${s.st}, fallos ${s.fails})`);
      P.plan = [];
      await PL.barrerPlanes({ numero: L.num });
      s = await sub(L.id); I = await intenciones('plan', L.id); f = await paso('plan', L.id);
      const av = avisosA('plan_rechazo', 'u', L.num);
      ok(I.length === 1 && P.cobrosCon(L.pref) === 0 && s.fails === 1 && s.retry !== null && f[0].f === 'done' && f[0].at && av.length === 1 && /Lo intentamos otra vez el/.test(av[0][3].sigue.es) && await eventos(L.op, 'payment_failed') === 1,
        `el siguiente barrido del plan lo aplica antes de anotar otra: ninguna intención ni cobro de más, fallo 1, reintento ${s.retry}, un renglón y UN aviso plan_rechazo («${av[0]?.[3]?.sigue?.es}»)`);
      await PL.barrerPlanes({ numero: L.num }); await PL.barrerPlanes({ numero: L.num });
      s = await sub(L.id);
      ok(s.fails === 1 && (await intenciones('plan', L.id)).length === 1 && avisosA('plan_rechazo', 'u', L.num).length === 1 && await eventos(L.op, 'payment_failed') === 1 && P.cobrosCon(L.pref) === 0,
        'mirar otra vez no cuenta otro fallo, no repite el aviso ni el renglón, y no cobra');
    }
    {
      // (2) Lo mismo cuando el cliente no confirmó el cobro del mes con su banco (plan_sin_verificar): lo aplica barrerCobrosFuera pasada la gracia (antes, no).
      const L = await plan(S11);
      P.para = L.pref; P.plan = ['3ds'];
      await PL.barrerPlanes({ numero: L.num });
      const pi = P.ult3ds, a = await CF.enCamino('plan', L.id);
      await db.query(`update payment_actions set expires_at = now() - interval '1 minute' where pi = $1`, [pi]);
      await CF.cerrarVerif(pi, false);
      ok(await CF.rechazarSinCobro(a.id, 'plan_sin_verificar'), 'cortado después de rechazarla porque no se confirmó con su banco');
      P.plan = [];
      await CF.barrerCobrosFuera();
      let s = await sub(L.id);
      ok(s.fails === 0 && (await paso('plan', L.id))[0].f === 'owed', 'dentro de la gracia barrerCobrosFuera no lo toca (lo puede estar aplicando quien la rechazó)');
      await envejecer(a.id);
      await CF.barrerCobrosFuera(); await CF.barrerCobrosFuera();
      s = await sub(L.id);
      const av = avisosA('plan_sin_verificar', 'u', L.num);
      ok(s.fails === 1 && s.retry !== null && (await paso('plan', L.id))[0].f === 'done' && av.length === 1 && avisosA('plan_rechazo', 'u', L.num).length === 0 && await eventos(L.op, 'payment_failed') === 1 && P.cobrosCon(L.pref) === 0,
        `pasada la gracia lo aplica UNA vez, dicho como pasó (plan_sin_verificar, no plan_rechazo): fallo ${s.fails}, reintento ${s.retry}`);
    }
    {
      // (3) Dos a la vez (quien la rechazó y el barrido): un fallo, un renglón, un aviso.
      const L = await plan(S11), h = await hoy();
      P.para = L.pref; P.plan = ['no'];
      const a = await CF.anotarCobro({ kind: 'plan', ref: L.id, para: `periodo-${h}`, op: L.op, negocio: S11.b, ciudad: 'hzl', payer: S11.u, monto: 14900, fee: 1192, destino: `acct_sim_9t4_${S11.b}`, pm: S11.pm,
        idem: (n) => `${L.pref}${h}-i${n}`, detalle: { next: h, day: 5 } });
      await CF.terminarCobro(a);
      await Promise.all([PL.falloPlan(a.id), PL.falloPlan(a.id), PL.barrerPlanes({ numero: L.num })]);
      const s = await sub(L.id);
      ok(s.fails === 1 && await eventos(L.op, 'payment_failed') === 1 && avisosA('plan_rechazo', 'u', L.num).length === 1 && (await intenciones('plan', L.id)).length === 1,
        `tres a la vez sobre la misma intención: un fallo (${s.fails}), un renglón, un aviso y ninguna intención de más`);
      // El tercero de un plan: la pausa y las visitas que se quitan, en la misma transacción, una vez.
      await db.query(`update plan_subscriptions set fail_count = 2, retry_on = null where id = $1::bigint`, [L.id]);
      const cita = `C-9q${crypto.randomInt(1e8)}`;
      await db.query(`insert into operations (number, kind, city_id, business_id, user_id, status, scheduled_at, details, subtotal_cents, total_cents, pay_mode, client_key)
                      values ($1, 'appointment', 'hzl', $2, $3, 'confirmed', now() + interval '3 days', jsonb_build_object('plan', $4::text), 0, 0, 'app', gen_random_uuid())`, [cita, S11.b, S11.u, L.num]);
      P.plan = ['no'];
      await PL.barrerPlanes({ numero: L.num });
      const z = await sub(L.id), c = await q1(`select status as st, cancel_reason as por from operations where number = $1`, [cita]);
      ok(z.st === 'paused' && z.fails === 3 && c.st === 'cancelled' && c.por === 'plan_pausa' && /quedó en pausa/.test(avisosA('plan_rechazo', 'u', L.num).pop()?.[3]?.sigue?.es ?? ''),
        `al tercero: el plan en pausa, su visita quitada y el aviso con la pausa (${z.st}, ${c.st})`);
    }
    {
      // (4) Si el cliente cambió la tarjeta mientras tanto (o el plan cambió de mes, se pausó o se canceló), el «no» de la tarjeta vieja se salta: no
      // cuenta un fallo, y el barrido cobra con la nueva.
      const L = await plan(S11), h = await hoy();
      P.para = L.pref; P.plan = ['no'];
      const a = await CF.anotarCobro({ kind: 'plan', ref: L.id, para: `periodo-${h}`, op: L.op, negocio: S11.b, ciudad: 'hzl', payer: S11.u, monto: 14900, fee: 1192, destino: `acct_sim_9t4_${S11.b}`, pm: S11.pm,
        idem: (n) => `${L.pref}${h}-i${n}`, detalle: { next: h, day: 5 } });
      await CF.terminarCobro(a);
      // El cambio de tarjeta que entra entre el «no» y su aplicación (planCliente aplica antes lo debido con su barrido: aquí, a la vez, por la base).
      const nueva = `pm_sim_visa_4242_${crypto.randomBytes(4).toString('hex')}`;
      await db.query(`update plan_subscriptions set payment_method = $2, retry_on = null, fail_count = 0 where id = $1::bigint`, [L.id, nueva]);
      P.plan = [];
      await PL.barrerPlanes({ numero: L.num });
      let s = await sub(L.id);
      const f = await paso('plan', L.id);
      ok(s.fails === 0 && f[0].f === 'skipped' && avisosA('plan_rechazo', 'u', L.num).length === 0 && await eventos(L.op, 'payment_failed') === 0,
        `cortado y el cliente cambió la tarjeta: el «no» de la tarjeta vieja se salta (${f[0].f}), sin fallo ni aviso ni renglón`);
      await PL.barrerPlanes({ numero: L.num });
      s = await sub(L.id);
      const I = await intenciones('plan', L.id);
      ok(I.length === 2 && I[1].st === 'done' && s.cobros === 1 && P.pms.filter((x) => x[0].startsWith(L.pref)).pop()?.[1] === nueva, `y el mes se cobra una vez con la nueva (${I.map((x) => x.st)})`);
    }
    {
      // (5) Los días tarde: cortado después del «no» del banco, el barrido aplica «sin cobrar, se arregla en el local», su renglón y el aviso, una vez.
      const T = await renta(S11, { st: 'out', dep: 0, due: -2 });
      P.para = T.pref; P.plan = ['red'];
      await RE.rentaNegocio(S11.b, T.num, { que: 'devolvio' }, S11.u); await RE.rentaCliente(S11.u, T.num, 'tarde_ok', undefined, undefined, { total: 5000 });
      const a = await CF.enCamino('renta', T.rid);
      P.plan = ['no'];
      await CF.terminarCobro(a);
      P.plan = [];
      await db.query(`update rentals set late_cents = 5000 where id = $1::bigint`, [T.rid]);
      ok((await paso('renta', T.rid))[0].f === 'owed' && await eventos(T.op, 'payment_failed') === 0, 'los días tarde: cortado después del «no», debido y sin renglón');
      await envejecer(a.id);
      await CF.barrerCobrosFuera(); await CF.barrerCobrosFuera();
      const x = await rnt(T.rid), av = avisosA('renta_devuelta', 'u', T.num).filter((y) => /No se pudo cobrar/.test(y[3].que.es));
      ok(x.late === 0 && await eventos(T.op, 'payment_failed') === 1 && av.length === 1 && (await paso('renta', T.rid))[0].f === 'done',
        `pasada la gracia el barrido lo aplica una vez: sin cobrar (${x.late}), un renglón y un aviso al cliente («${av[0]?.[3]?.que?.es}»)`);
    }
    {
      // (6) Los días tarde que el cliente no confirmó con su banco: el renglón y los avisos al cliente y al negocio, una vez; dos a la vez, uno.
      const T = await renta(S11, { st: 'out', dep: 0, due: -2 });
      P.para = T.pref; P.plan = ['3ds'];
      await RE.rentaNegocio(S11.b, T.num, { que: 'devolvio' }, S11.u); await RE.rentaCliente(S11.u, T.num, 'tarde_ok', undefined, undefined, { total: 5000 });
      P.plan = [];
      const a = await CF.enCamino('renta', T.rid), pi = P.ult3ds;
      await CF.cerrarVerif(pi, false);
      await CF.rechazarSinCobro(a.id, 'tarde_sin_verificar');
      await Promise.all([RE.falloRenta(a.id, true), RE.falloRenta(a.id, true)]);
      const cl = avisosA('renta_devuelta', 'u', T.num).filter((y) => /no confirmó el cobro/.test(y[3].que.es)), ng = avisosA('biz_renta', 'b', T.num).filter((y) => /no confirmó con su banco/.test(y[3].que.es));
      ok(await eventos(T.op, 'payment_failed') === 1 && cl.length === 1 && ng.length === 1 && (await paso('renta', T.rid))[0].f === 'done',
        'los días tarde que no confirmó con su banco: dos a la vez, un renglón y un aviso al cliente y otro al negocio');
    }
    {
      // (7) «Un día más»: cortado después del «no», el renglón una vez.
      const T = await renta(S11, { st: 'out' });
      P.para = T.pref; P.plan = ['red'];
      await RE.rentaCliente(S11.u, T.num, 'dia', undefined, crypto.randomUUID());
      const a = await CF.enCamino('renta', T.rid);
      P.plan = ['no'];
      await CF.terminarCobro(a);
      P.plan = [];
      await envejecer(a.id);
      await CF.barrerCobrosFuera(); await CF.barrerCobrosFuera();
      ok(await eventos(T.op, 'payment_failed') === 1 && (await paso('renta', T.rid))[0].f === 'done' && (await rnt(T.rid)).dias === 2, '«un día más»: cortado después del «no», el barrido deja su renglón una vez y la fecha no se mueve');
    }
    {
      // (8) La base: fail_step solo nace con el rechazo de un plan o de los días tarde / «un día más» de una renta; después solo avanza a done o skipped;
      // su hora la pone ella; al insertar, nada. El rechazo de la renta al recogerla no debe nada aquí (va por card_ask).
      const L = await plan(S11), h = await hoy();
      const falla = async (s, v) => { try { await db.query(s, v); return null; } catch (e) { return String(e.message); } };
      const ins = await q1(`insert into offsession_charges (kind, ref_id, purpose, operation_id, business_id, city_id, payer_user_id, amount_cents, fee_cents, destination, pm, idem_key, detail, fail_step)
                            values ('plan', $1, $2, $3::bigint, $4, 'hzl', $5::uuid, 14900, 1192, $6, $7, $8, $9::jsonb, 'done') returning id::text, fail_step as f`,
        [L.id, `periodo-${h}`, L.op, S11.b, S11.u, `acct_sim_9t4_${S11.b}`, S11.pm, `${L.pref}${h}-db`, JSON.stringify({ next: h, day: 5 })]);
      const e1 = await falla(`update offsession_charges set fail_step = 'owed' where id = $1::bigint`, [ins.id]);
      await db.query(`update offsession_charges set status = 'failed', last_error = 'card_declined', fail_step = 'owed' where id = $1::bigint`, [ins.id]);
      const e2 = await falla(`update offsession_charges set fail_step_at = now() where id = $1::bigint`, [ins.id]);
      await db.query(`update offsession_charges set fail_step = 'skipped' where id = $1::bigint`, [ins.id]);
      const e3 = await falla(`update offsession_charges set fail_step = 'owed' where id = $1::bigint`, [ins.id]), e4 = await falla(`update offsession_charges set fail_step = 'done' where id = $1::bigint`, [ins.id]);
      const T = await renta(S11);
      const r0 = await q1(`insert into offsession_charges (kind, ref_id, purpose, business_id, city_id, payer_user_id, amount_cents, pm, idem_key, detail) values ('renta', $1, 'recoger', $2, 'hzl', $3::uuid, 100, $4, $5, '{"que":"recoger"}'::jsonb) returning id::text`,
        [T.rid, S11.b, S11.u, S11.pm, `${T.pref}db`]);
      await CF.rechazarSinCobro(r0.id, 'renta_sin_verificar', true);
      const e5 = await falla(`update offsession_charges set fail_step = 'owed' where id = $1::bigint`, [r0.id]);
      const fin = await q1(`select (select fail_step from offsession_charges where id = $1::bigint) as a, (select fail_step from offsession_charges where id = $2::bigint) as b`, [ins.id, r0.id]);
      ok(ins.f === null && [e1, e2, e3, e4, e5].every((e) => /cobro_fuera_fallo/.test(e ?? '')) && fin.a === 'skipped' && fin.b === null,
        'la base: al insertar, nada; «se debe» solo con el rechazo (de un plan o de los días tarde y «un día más»); después solo done o skipped, una vez; su hora la pone ella; la renta al recogerla no debe nada aquí');
    }
    {
      // (9) El negocio sin cuenta de cobro: el plan ESPERA (en pausa sin contar un fallo, sin visitas ni cobros), con el aviso al cliente y al negocio y UNA
      // alerta al equipo por negocio; nunca «tu banco rechazó». Reanudar a mano no; cambiar la tarjeta no lo saca. Con la cuenta, sigue solo.
      const SC = await datos('NEG-HOGAR');
      await db.query(`update stripe_accounts set charges_enabled = false where business_id = $1`, [SC.b]);
      const L = await plan(SC), L2 = await plan(SC);
      for (const x of [L, L2]) await db.query(`update operations set details = details || '{"svcId":"1","casa":{"dir":"Calle 9q","tenure":"own"}}'::jsonb where id = $1::bigint`, [x.op]);
      const cita = `C-9q${crypto.randomInt(1e8)}`;
      await db.query(`insert into operations (number, kind, city_id, business_id, user_id, status, scheduled_at, details, subtotal_cents, total_cents, pay_mode, client_key)
                      values ($1, 'appointment', 'hzl', $2, $3, 'confirmed', now() + interval '3 days', jsonb_build_object('plan', $4::text), 0, 0, 'app', gen_random_uuid())`, [cita, SC.b, SC.u, L.num]);
      const n0 = P.llamadas;
      await PL.barrerPlanes({ numero: L.num });
      let s = await sub(L.id);
      const w = await q1(`select account_wait_at is not null as w, paused_until from plan_subscriptions where id = $1::bigint`, [L.id]), c = await q1(`select status as st, cancel_reason as por from operations where number = $1`, [cita]);
      const al = () => n1(`select count(*)::int as n from money_alerts where kind = 'account_missing' and business_id = $1`, [SC.b]);
      ok(s.st === 'paused' && w.w && w.paused_until === null && s.fails === 0 && s.retry === null && (await intenciones('plan', L.id)).length === 0 && P.llamadas === n0 && c.st === 'cancelled' && c.por === 'plan_sin_cuenta',
        `sin cuenta de cobro del negocio: el plan espera (${s.st}) sin contar un fallo (${s.fails}), sin intención ni cobro, y su visita se quita`);
      ok(avisosA('plan_espera_negocio', 'u', L.num).length === 1 && avisosA('biz_plan_sin_cuenta', 'b', L.num).length === 1 && avisosA('biz_plan_sin_cuenta', 'b', L.num)[0][4].href === `/panel/${SC.b}/cobros`
        && avisosA('plan_rechazo', 'u', L.num).length === 0 && avisosA('plan_fallo', 'u', L.num).length === 0 && await al() === 1 && await eventos(L.op, 'plan_on_hold') === 1,
        'al cliente «tu plan está en espera» (nunca «tu banco rechazó»), al negocio «conecta tu cuenta de cobro» con el enlace a Cobros, UNA alerta al equipo y su renglón');
      await PL.barrerPlanes({ numero: L.num }); await PL.barrerPlanes({ numero: L2.num });
      ok(avisosA('plan_espera_negocio', 'u', L.num).length === 1 && await eventos(L.op, 'plan_on_hold') === 1 && (await sub(L2.id)).st === 'paused' && avisosA('plan_espera_negocio', 'u', L2.num).length === 1 && await al() === 1,
        'mirar otra vez no repite nada; el segundo plan del mismo negocio también espera, con sus avisos, sin otra alerta al equipo');
      const v = await PL.planVista(SC.u, L.num), F = await PL.planesNegocio(SC.b), fila = F.find((x) => x.numero === L.num);
      const AT = cargar('apps/web/lib/admin-tx.ts', { './reparto-comun': cargar('apps/web/lib/reparto-comun.ts'), './devolver-equipo': cargar('apps/web/lib/devolver-equipo.ts'), './pro-camino': cargar('apps/web/lib/pro-camino.ts'), './cobros': cobros, './ayuda-etapa': require('../lib/ts-servidor.cjs').cargarApp('apps/web/lib/ayuda-etapa.ts'), './nombre-equipo': cargar('apps/web/lib/nombre-equipo.ts'), './operacion-delicada': cargar('apps/web/lib/operacion-delicada.ts'), './encargo-no-entregado-comun': cargar('apps/web/lib/encargo-no-entregado-comun.ts'), './merc-opciones': cargar('apps/web/lib/merc-opciones.ts'), './total-sql': cargar('apps/web/lib/total-sql.ts'), './db': D, './oficios-texto': cargar('apps/web/lib/oficios-texto.ts') });
      const tx1 = (await AT.listaTx({ id: '00000000-0000-4000-8000-000000000001', cities: [], colas: [], puede: () => true }, { tab: 'plan', q: L.num, st: [], pag: 1 })).filas.find((x) => x.num === L.num);
      ok(v?.st === 'paused' && v.espera && v.proximas.length === 0 && fila?.espera && fila.st === 'paused' && tx1?.banco === 'plan:sin_cuenta',
        `el plan del cliente (espera, sin próximas visitas), la fila del panel y el Super Admin (${tx1?.banco}) lo dicen`);
      const r1 = await PL.planCliente(SC.u, L.num, 'reanudar'), r2 = await PL.planCliente(SC.u, L.num, 'tarjeta', `pm_sim_visa_4242_${crypto.randomBytes(4).toString('hex')}`);
      ok(!r1.ok && /espera a que el negocio conecte su cuenta de cobro/.test(r1.msg.es) && r2.ok && (await sub(L.id)).st === 'paused', '«Reanudar» no lo saca (lo dice) y cambiar la tarjeta tampoco: no es su tarjeta');
      // El negocio conecta su cuenta: el barrido central lo toma (TOCA_PLAN) y el plan sigue solo, como «Reanudar»; la alerta se cierra sola.
      await db.query(`update stripe_accounts set charges_enabled = true where business_id = $1`, [SC.b]);
      const TOCA = PL.TOCA_PLAN;
      const toca = new Set((await db.query(TOCA, [[], 'simulador'])).rows.map((x) => x.id));
      ok(toca.has(L.id) && toca.has(L2.id), 'con la cuenta conectada, el barrido central los toma');
      await PL.barrerPlanes({ negocio: SC.b });
      s = await sub(L.id);
      const w2 = await q1(`select account_wait_at is null as nada, next_visit_on::text as vis from plan_subscriptions where id = $1::bigint`, [L.id]);
      const vis = await n1(`select count(*)::int as n from operations where kind = 'appointment' and details->>'plan' = $1 and status = 'confirmed' and (scheduled_at at time zone 'America/New_York')::date = $2::date`, [L.num, w2.vis]);
      const sg = avisosA('plan_sigue', 'u', L.num);
      ok(s.st === 'active' && w2.nada && w2.vis > await hoy() && s.next === w2.vis && vis === 1 && sg.length === 1 && s.fails === 0 && (await sub(L2.id)).st === 'active' && await eventos(L.op, 'plan_resumed') === 1,
        `con la cuenta, sigue solo: activo, próxima visita ${w2.vis} (creada) y ese día se cobra; «tu plan sigue» una vez`);
      await PL.barrerPlanes({ negocio: SC.b });
      await alertas.cerrarAlertasResueltas();
      const nota = await q1(`select (select n.action from money_alert_notes n where n.alert_id = a.id order by n.at desc, n.id desc limit 1) as ult from money_alerts a where a.kind = 'account_missing' and a.business_id = $1`, [SC.b]);
      ok(avisosA('plan_sigue', 'u', L.num).length === 1 && nota?.ult === 'resuelta_sola' && alEquipo.some((x) => x[0] === 'din_alerta' && /sin su cuenta de cobro/.test(x[1].es.que)),
        'mirar otra vez no repite «tu plan sigue»; la alerta del equipo («un negocio con planes y sin su cuenta de cobro») se cierra sola cuando ningún plan espera');
      for (const x of [L, L2]) await db.query(`update plan_subscriptions set status = 'cancelled', cancelled_at = now(), next_charge_on = null where id = $1::bigint`, [x.id]);
    }
    {
      // (9b) E2 (10 dic, LAUNCH 9q «0249: lo que queda» (6) y (7)) · Dos planes del mismo negocio sin cuenta que empiezan a esperar A LA VEZ: UNA alerta al
      // equipo (el candado del negocio en avisosPlan; antes, «¿hay una abierta?» y anotarla iban separados y abrían dos). Y un plan cancelado con avisos
      // debidos los pierde en la misma sentencia (0381).
      const SC = await datos('NEG-HOGAR');
      await db.query(`update stripe_accounts set charges_enabled = false where business_id = $1`, [SC.b]);
      const abiertas = () => n1(`select count(*)::int as n from money_alerts a where a.kind = 'account_missing' and a.business_id = $1
                                   and coalesce((select m.action from money_alert_notes m where m.alert_id = a.id order by m.at desc, m.id desc limit 1), '') not in ('resuelta_sola', 'resuelta', 'resuelta_a_mano')`, [SC.b]);
      const L3 = await plan(SC), L4 = await plan(SC), equipo0 = alEquipo.length;
      for (const x of [L3, L4]) await db.query(`update operations set details = details || '{"svcId":"1","casa":{"dir":"Calle 9q","tenure":"own"}}'::jsonb where id = $1::bigint`, [x.op]);
      // El otro plan, a medio anotar: su transacción tiene el candado del negocio y su alerta escrita sin confirmar. El barrido de L3 espera el candado y,
      // al soltarse, ve la abierta (sin candado no esperaba, no la veía y abría la suya: dos).
      const k = await db.connect();
      await k.query('begin');
      await k.query(`select pg_advisory_xact_lock(hashtextextended('account_missing:' || $1::text, 0))`, [SC.b]);
      await k.query(`insert into money_alerts (kind, subject_id, business_id, city_id, amount_cents, detail) values ('account_missing', $1, $2, 'hzl', 14900, '{"es":"otro plan","en":"other plan"}'::jsonb)`, [`cuenta:${SC.b}:${L4.id}:9b`, SC.b]);
      const va = PL.barrerPlanes({ numero: L3.num });
      await new Promise((r) => setTimeout(r, 800));
      const esperaba = await n1(`select count(*)::int as n from pg_locks where locktype = 'advisory' and not granted`);
      await k.query('commit'); k.release();
      await va;
      const nAl = await abiertas(), nEq = alEquipo.slice(equipo0).filter((x) => x[0] === 'din_alerta' && /sin su cuenta de cobro/.test(x[1].es.que)).length;
      ok((await sub(L3.id)).st === 'paused' && esperaba >= 1 && nAl === 1 && nEq === 0,
        `dos planes del mismo negocio empiezan a esperar a la vez: el segundo espera el candado del negocio (${esperaba}) y no abre otra alerta (${nAl}) ni avisa otra vez (${nEq})`);
      await PL.barrerPlanes({ numero: L4.num });
      ok((await sub(L4.id)).st === 'paused' && await abiertas() === 1, 'y el otro plan, después, tampoco');
      await db.query(`update plan_subscriptions set notice_owed = '{"avisos":[],"desde":"2026-12-10T00:00:00Z"}'::jsonb where id = $1::bigint`, [L3.id]);
      await db.query(`update plan_subscriptions set status = 'cancelled', cancelled_at = now(), next_charge_on = null where id = $1::bigint`, [L3.id]);
      const c3 = await q1(`select notice_owed is null as nada, notice_tries as t, notice_next_at is null as sin from plan_subscriptions where id = $1::bigint`, [L3.id]);
      ok(c3.nada && c3.t === 0 && c3.sin, 'el plan que se cancela con avisos debidos los pierde (y su turno) en la misma sentencia: la base (0381)');
      await db.query(`update stripe_accounts set charges_enabled = true where business_id = $1`, [SC.b]);
      await db.query(`update plan_subscriptions set status = 'cancelled', cancelled_at = now(), next_charge_on = null where id = $1::bigint`, [L4.id]);
      await alertas.cerrarAlertasResueltas();
    }
    {
      // (10) Revisión de Fable de 7e9b28f (0251) · El aviso sale DESPUÉS de decidir, con el plan tomado. El cliente cambia la tarjeta mientras el «no» se
      // está aplicando (su transacción tiene el plan): falloPlan espera el candado, ve la tarjeta nueva y se salta; el aviso no sale (antes salía primero,
      // con lo leído sin candado, y prometía un reintento que no se aplicaba).
      const L = await plan(S11), h = await hoy();
      P.para = L.pref; P.plan = ['no'];
      const a = await CF.anotarCobro({ kind: 'plan', ref: L.id, para: `periodo-${h}`, op: L.op, negocio: S11.b, ciudad: 'hzl', payer: S11.u, monto: 14900, fee: 1192, destino: `acct_sim_9t4_${S11.b}`, pm: S11.pm,
        idem: (n) => `${L.pref}${h}-i${n}`, detalle: { next: h, day: 5 } });
      await CF.terminarCobro(a);
      P.plan = [];
      const k = await db.connect(), nueva = `pm_sim_visa_4242_${crypto.randomBytes(4).toString('hex')}`;
      let p = null;
      try {
        await k.query('begin');
        await k.query(`select 1 from plan_subscriptions where id = $1::bigint for update`, [L.id]);
        p = PL.falloPlan(a.id);
        const espera = await esperaCandado11(`%from plan_subscriptions where id = $1::bigint for update%`);
        ok(espera && avisosA('plan_rechazo', 'u', L.num).length === 0, `falloPlan espera el plan tomado (esperó: ${espera}) y no avisa nada antes de decidir`);
        await k.query(`update plan_subscriptions set payment_method = $2, retry_on = null, fail_count = 0 where id = $1::bigint`, [L.id, nueva]);
        await k.query('commit');
        await p; p = null;
      } finally { await k.query('rollback').catch(() => undefined); k.release(); if (p) await p.catch(() => undefined); }
      const s = await sub(L.id);
      ok(s.fails === 0 && (await paso('plan', L.id))[0].f === 'skipped' && avisosA('plan_rechazo', 'u', L.num).length === 0 && await eventos(L.op, 'payment_failed') === 0,
        'el cliente cambió la tarjeta mientras se aplicaba el «no»: se salta y el aviso no sale (ni fallo ni renglón)');
    }
    {
      // (11) Cortado entre confirmar y avisar (el aviso no quedó): lo aplicado queda 'applied' con su aviso anotado; barrerCobrosFuera lo manda en la vuelta
      // siguiente pasada la gracia, una sola vez, y deja 'done'.
      const S = await datos('NEG-HOGAR');
      const L = await plan(S);
      P.para = L.pref; P.plan = ['no'];
      NO_QUEDA.add(S.u);
      await PL.barrerPlanes({ numero: L.num });
      NO_QUEDA.delete(S.u);
      P.plan = [];
      const id = await idDe('plan', L.id);
      let s = await sub(L.id);
      const f0 = await q1(`select fail_step as f, fail_notice->0->>'tpl' as tpl, fail_notice->0->>'unaVez' as llave from offsession_charges where id = $1::bigint`, [id]);
      ok(s.fails === 1 && f0.f === 'applied' && f0.tpl === 'plan_rechazo' && f0.llave === `plan_fallo:${id}` && avisosA('plan_rechazo', 'u', L.num).length === 0,
        `confirmado y sin aviso: el fallo contado y su aviso anotado en la misma transacción (${f0.f}, ${f0.tpl})`);
      await CF.barrerCobrosFuera();
      ok(avisosA('plan_rechazo', 'u', L.num).length === 0, 'dentro de la gracia el barrido no lo manda (puede estar mandándolo quien lo aplicó)');
      // Pasa el tiempo: la gracia y (0253) el turno del intento que no quedó (todo lo que mide el barrido, atrasado lo mismo).
      await crudo((k) => k.query(`update offsession_charges set closed_at = now() - make_interval(mins => $2::int), fail_step_at = now() - make_interval(mins => $2::int),
                                         fail_notice_next_at = fail_notice_next_at - make_interval(mins => $2::int) where id = $1::bigint`, [id, CF.GRACIA_DEPOSITO_MIN + 1]));
      await CF.barrerCobrosFuera(); await CF.barrerCobrosFuera();
      s = await sub(L.id);
      const av = avisosA('plan_rechazo', 'u', L.num);
      ok(av.length === 1 && /Lo intentamos otra vez el/.test(av[0][3].sigue.es) && (await paso('plan', L.id))[0].f === 'done' && s.fails === 1 && await eventos(L.op, 'payment_failed') === 1,
        `la vuelta siguiente manda el aviso una sola vez, con lo que se aplicó («${av[0]?.[3]?.sigue?.es}»), y deja 'done' sin contar otro fallo`);
      // Lo mismo en la espera por la cuenta del negocio: decidida y sin avisos, los manda el barrido del plan una vez.
      await db.query(`update stripe_accounts set charges_enabled = false where business_id = $1`, [S.b]);
      const L2 = await plan(S);
      NO_QUEDA.add(S.u);
      await PL.barrerPlanes({ numero: L2.num });
      NO_QUEDA.delete(S.u);
      const w = await q1(`select status as st, notice_owed is not null as debe from plan_subscriptions where id = $1::bigint`, [L2.id]);
      ok(w.st === 'paused' && w.debe && avisosA('plan_espera_negocio', 'u', L2.num).length === 0 && avisosA('biz_plan_sin_cuenta', 'b', L2.num).length === 1,
        'la espera decidida y el aviso al cliente sin quedar: quedan debidos en el plan (notice_owed); el del negocio sí salió');
      const TOCA = PL.TOCA_PLAN;
      // 0253 · El intento que no quedó espera su turno: el barrido central no lo toma antes, ni abrir el plan lo manda.
      const tomaL2 = async () => new Set((await db.query(TOCA, [[], 'simulador'])).rows.map((x) => x.id)).has(L2.id);
      const antes = await tomaL2();
      await PL.barrerPlanes({ numero: L2.num });
      ok(!antes && avisosA('plan_espera_negocio', 'u', L2.num).length === 0, 'dentro del turno del intento que no quedó, el barrido central no toma el plan y abrirlo no manda nada');
      await crudo((k) => k.query(`update plan_subscriptions set notice_next_at = now() - interval '1 second' where id = $1::bigint`, [L2.id]));
      ok(await tomaL2(), 'llegado su turno, el barrido central toma el plan con avisos debidos');
      await PL.barrerPlanes({ numero: L2.num }); await PL.barrerPlanes({ numero: L2.num });
      ok(avisosA('plan_espera_negocio', 'u', L2.num).length === 1 && avisosA('biz_plan_sin_cuenta', 'b', L2.num).length === 1 && (await q1(`select notice_owed is null as vacio from plan_subscriptions where id = $1::bigint`, [L2.id])).vacio,
        'y los manda una vez cada uno (el del negocio no se repite) y los vacía');
      await db.query(`update plan_subscriptions set status = 'cancelled', cancelled_at = now(), next_charge_on = null where id = any($1::bigint[])`, [[L.id, L2.id]]);
    }
    {
      // (12) «Ya tiene su cuenta» es lo mismo que mira cuentaDe: con una cuenta de otro modo (no simulada en el simulador) o con la tarjeta de la plataforma
      // apagada, el barrido central no toma el plan que espera (antes entraba en cada vuelta sin hacer nada).
      const S = await datos('NEG-HOGAR');
      await db.query(`update stripe_accounts set charges_enabled = false where business_id = $1`, [S.b]);
      const L = await plan(S);
      await PL.barrerPlanes({ numero: L.num });
      await db.query(`update stripe_accounts set charges_enabled = true, stripe_account_id = $2 where business_id = $1`, [S.b, `acct_live9q_${S.b}`]);
      const TOCA = PL.TOCA_PLAN;
      const toma = async (modo) => new Set((await db.query(TOCA, [[], modo])).rows.map((x) => x.id)).has(L.id);
      const [sim, real, apagado] = [await toma('simulador'), await toma('stripe'), await toma('apagado')];
      await PL.barrerPlanes({ numero: L.num });
      ok((await sub(L.id)).st === 'paused' && !sim && real && !apagado,
        `el plan que espera con una cuenta de otro modo: en el simulador no lo toma (${sim}); con Stripe sí (${real}); con la tarjeta apagada no (${apagado}); y sigue esperando`);
      await db.query(`update plan_subscriptions set status = 'cancelled', cancelled_at = now(), next_charge_on = null where id = $1::bigint`, [L.id]);
    }
  }

  console.log('12 · 29 nov (LAUNCH 9q «0249: lo que queda» (1), 0253): el aviso de un «no» o de la espera del plan que no queda espera su turno, cada vez más espaciado, hasta la alerta de las 24 h');
  {
    const S12 = await datos('NEG-HOGAR');
    const idDe = async (kind, ref) => (await q1(`select id::text from offsession_charges where kind = $1 and ref_id = $2 order by offsession_charges.id desc limit 1`, [kind, String(ref)])).id;
    const intentosDe = (quien, tpl) => fallidos.filter((x) => x[0] === quien && x[1] === tpl).length;
    const avisosA = (tpl, quien, num) => avisados.filter((a) => a[0] === quien && a[2] === tpl && a[4]?.ref?.[1] === num);
    // Lo aplicado de un «no»: su paso, los intentos contados, en cuántos segundos le toca (null: ya) y cuánto le falta a su tope (las 24 h desde que se aplicó).
    const aviso = (id) => q1(`select fail_step as f, fail_notice_tries::int as n, extract(epoch from fail_notice_next_at - now())::int as en,
                                     extract(epoch from (fail_step_at + make_interval(hours => $2::int)) - fail_notice_next_at)::int as tope
                                from offsession_charges where id = $1::bigint`, [id, CF.AVISO_FALLO_HORAS]);
    // Pasa el tiempo: todo lo que mide el barrido (la gracia, las 24 h y el turno), atrasado lo mismo.
    const pasa = (id, min) => crudo((k) => k.query(`update offsession_charges set closed_at = closed_at - make_interval(mins => $2::int), fail_step_at = fail_step_at - make_interval(mins => $2::int),
                                                           fail_notice_next_at = fail_notice_next_at - make_interval(mins => $2::int) where id = $1::bigint`, [id, min]));
    const cerca = (s, min) => s !== null && s !== undefined && Math.abs(s - min * 60) <= 15;
    const TOCA = PL.TOCA_PLAN;
    const toma = async (id) => new Set((await db.query(TOCA, [[], 'simulador'])).rows.map((x) => x.id)).has(id);
    {
      // (1) El aviso del «no» del plan no queda nunca: cada intento contado y espaciado (1, 5, 15, 30 y después cada 30 min); fuera de su turno nadie lo
      // manda (el barrido, el flujo que llega tarde); el último turno no pasa de las 24 h y ahí, la alerta de siempre (una vez) y 'done'.
      const L = await plan(S12);
      P.para = L.pref; P.plan = ['no'];
      NO_QUEDA.add(S12.u);
      try {
        await PL.barrerPlanes({ numero: L.num });
        P.plan = [];
        const id = await idDe('plan', L.id);
        let a = await aviso(id);
        ok(a.f === 'applied' && a.n === 1 && cerca(a.en, 1) && intentosDe(S12.u, 'plan_rechazo') === 1,
          `el aviso del «no» no quedó en el flujo: un intento contado (${a.n}) y su turno en ${a.en} s (1 min)`);
        await pasa(id, CF.GRACIA_DEPOSITO_MIN + 1);
        await CF.barrerCobrosFuera();
        a = await aviso(id);
        ok(a.n === 2 && cerca(a.en, 5) && intentosDe(S12.u, 'plan_rechazo') === 2, `pasada la gracia y su turno, el barrido lo intenta (${a.n}) y el siguiente espera 5 min (${a.en} s)`);
        await CF.barrerCobrosFuera(); await PL.falloPlan(id); await CF.avisarFallo(id); await PL.barrerPlanes({ numero: L.num });
        a = await aviso(id);
        ok(a.n === 2 && intentosDe(S12.u, 'plan_rechazo') === 2, 'la vuelta siguiente no lo reintenta, ni el flujo que llega tarde, ni abrir el plan (antes: cada minuto)');
        const turnos = [];
        for (const [min, sig] of [[5, 15], [15, 30], [30, 30], [30, 30]]) {
          await CF.barrerCobrosFuera();
          const b = await aviso(id);
          await pasa(id, min);
          await CF.barrerCobrosFuera();
          a = await aviso(id);
          turnos.push(`${b.n}→${a.n} en ${Math.round(a.en / 60)} min`);
          ok(b.n === a.n - 1 && cerca(a.en, sig), `pasados ${min} min: un intento más (${b.n} → ${a.n}) y el siguiente en ${sig} min (${a.en} s)`);
        }
        ok(intentosDe(S12.u, 'plan_rechazo') === 6 && a.f === 'applied' && await alertasDe('notice_stuck', `fallo:${id}`) === 0, `seis intentos, todos contados (${turnos.join('; ')}), y todavía sin alerta`);
        // A 2 min de las 24 h: el turno siguiente es a las 24 h justas (no 30 min después).
        await crudo((k) => k.query(`update offsession_charges set fail_step_at = now() - make_interval(hours => $2::int) + interval '2 minutes', fail_notice_next_at = now() - interval '1 second' where id = $1::bigint`, [id, CF.AVISO_FALLO_HORAS]));
        await CF.barrerCobrosFuera();
        a = await aviso(id);
        ok(a.n === 7 && Math.abs(a.tope) <= 1 && cerca(a.en, 2), `a 2 min de las ${CF.AVISO_FALLO_HORAS} h, el turno siguiente es a las ${CF.AVISO_FALLO_HORAS} h justas (en ${a.en} s), no 30 min después`);
        await pasa(id, 3);
        await CF.barrerCobrosFuera(); await CF.barrerCobrosFuera();
        a = await aviso(id);
        ok(a.f === 'done' && await alertasDe('notice_stuck', `fallo:${id}`) === 1 && intentosDe(S12.u, 'plan_rechazo') === 8,
          `a las ${CF.AVISO_FALLO_HORAS} h, el último intento y la alerta notice_stuck fallo:<intención> una vez, como antes; lo aplicado queda 'done' y ya nadie lo intenta`);
      } finally { NO_QUEDA.delete(S12.u); P.plan = []; }
      await db.query(`update plan_subscriptions set status = 'cancelled', cancelled_at = now(), next_charge_on = null where id = $1::bigint`, [L.id]);
    }
    {
      // (2) Dos a la vez sin que el aviso quede (el flujo que llega tarde y el barrido): un intento contado, no dos. Y cuando le toca y sí queda: una vez, 'done'.
      const S = await datos('NEG-HOGAR');
      const L = await plan(S);
      P.para = L.pref; P.plan = ['no'];
      NO_QUEDA.add(S.u);
      let id;
      try {
        await PL.barrerPlanes({ numero: L.num });
        P.plan = [];
        id = await idDe('plan', L.id);
        await pasa(id, CF.GRACIA_DEPOSITO_MIN + 1);
        await Promise.all([CF.avisarFallo(id), CF.avisarFallo(id), CF.barrerCobrosFuera()]);
      } finally { NO_QUEDA.delete(S.u); P.plan = []; }
      let a = await aviso(id);
      ok(a.n === 2 && cerca(a.en, 5), `tres a la vez sin que quede: un intento más contado (${a.n}), no tres; el siguiente en 5 min`);
      await CF.barrerCobrosFuera();
      ok(avisosA('plan_rechazo', 'u', L.num).length === 0, 'el aviso que ya quedaría no sale antes de su turno');
      await pasa(id, 5);
      await CF.barrerCobrosFuera(); await CF.barrerCobrosFuera();
      a = await aviso(id);
      ok(a.f === 'done' && avisosA('plan_rechazo', 'u', L.num).length === 1 && await alertasDe('notice_stuck', `fallo:${id}`) === 0, 'llegado su turno sale una vez y queda \'done\', sin alerta');
      await db.query(`update plan_subscriptions set status = 'cancelled', cancelled_at = now(), next_charge_on = null where id = $1::bigint`, [L.id]);
    }
    {
      // (3) Los avisos de la espera del plan (la cuenta de cobro del negocio): el que no queda espera su turno (el barrido central no toma el plan, abrirlo no lo
      // manda); en su turno, un intento más y el siguiente más lejos; el último turno no pasa de las 24 h y ahí la alerta espera:<plan> y se vacían.
      const S = await datos('NEG-HOGAR');
      await db.query(`update stripe_accounts set charges_enabled = false where business_id = $1`, [S.b]);
      const L = await plan(S);
      const pa = () => q1(`select notice_owed is not null as debe, notice_tries::int as n, extract(epoch from notice_next_at - now())::int as en,
                                  extract(epoch from ((notice_owed->>'desde')::timestamptz + make_interval(hours => $2::int)) - notice_next_at)::int as tope
                             from plan_subscriptions where id = $1::bigint`, [L.id, CF.AVISO_FALLO_HORAS]);
      NO_QUEDA.add(S.u);
      try {
        await PL.barrerPlanes({ numero: L.num });
        let p = await pa();
        ok(p.debe && p.n === 1 && cerca(p.en, 1) && intentosDe(S.u, 'plan_espera_negocio') === 1 && avisosA('biz_plan_sin_cuenta', 'b', L.num).length === 1,
          `la espera decidida y el aviso al cliente sin quedar: un intento contado (${p.n}), su turno en ${p.en} s; el del negocio salió`);
        await PL.barrerPlanes({ numero: L.num });
        ok(!(await toma(L.id)) && intentosDe(S.u, 'plan_espera_negocio') === 1, 'dentro de su turno, el barrido central no toma el plan y abrirlo no lo manda');
        await crudo((k) => k.query(`update plan_subscriptions set notice_next_at = now() - interval '1 second' where id = $1::bigint`, [L.id]));
        ok(await toma(L.id), 'llegado su turno, el barrido central lo toma');
        await PL.barrerPlanes({ numero: L.num }); await PL.barrerPlanes({ numero: L.num });
        p = await pa();
        ok(p.n === 2 && cerca(p.en, 5) && intentosDe(S.u, 'plan_espera_negocio') === 2 && avisosA('biz_plan_sin_cuenta', 'b', L.num).length === 1,
          `un intento más (${p.n}), el siguiente en 5 min (${p.en} s), y el del negocio no se repite`);
        // A 2 min de las 24 h: el turno siguiente es a las 24 h justas.
        await crudo((k) => k.query(`update plan_subscriptions set notice_owed = jsonb_set(notice_owed, '{desde}', to_jsonb(to_char((now() - make_interval(hours => $2::int) + interval '2 minutes') at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))),
                                           notice_tries = 4, notice_next_at = now() - interval '1 second' where id = $1::bigint`, [L.id, CF.AVISO_FALLO_HORAS]));
        await PL.barrerPlanes({ numero: L.num });
        p = await pa();
        ok(p.n === 5 && Math.abs(p.tope) <= 1 && cerca(p.en, 2), `a 2 min de las ${CF.AVISO_FALLO_HORAS} h, el turno siguiente es a las ${CF.AVISO_FALLO_HORAS} h justas (en ${p.en} s), no 30 min después`);
        await crudo((k) => k.query(`update plan_subscriptions set notice_owed = jsonb_set(notice_owed, '{desde}', to_jsonb(to_char((now() - make_interval(hours => $2::int) - interval '1 minute') at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))),
                                           notice_next_at = now() - interval '1 second' where id = $1::bigint`, [L.id, CF.AVISO_FALLO_HORAS]));
        await PL.barrerPlanes({ numero: L.num }); await PL.barrerPlanes({ numero: L.num });
        p = await pa();
        const al = await n1(`select count(*)::int as n from money_alerts where kind = 'notice_stuck' and subject_id like $1`, [`espera:${L.id}:%`]);
        ok(!p.debe && p.n === 0 && p.en === null && al === 1 && intentosDe(S.u, 'plan_espera_negocio') === 4,
          `a las ${CF.AVISO_FALLO_HORAS} h, el último intento y la alerta notice_stuck espera:<plan> una vez; los avisos se vacían (y la base deja los intentos en cero)`);
      } finally { NO_QUEDA.delete(S.u); }
      await db.query(`update plan_subscriptions set status = 'cancelled', cancelled_at = now(), next_charge_on = null where id = $1::bigint`, [L.id]);
    }
    {
      // (4) La base (0253): los intentos de los avisos de lo aplicado solo suben de uno en uno, mientras está 'applied' y con su turno; el turno no cambia sin
      // un intento; al insertar, nada. En el plan: solo con avisos debidos; avisos nuevos (o vaciados) dejan los intentos en cero.
      const L = await plan(S12), h = await hoy();
      const falla = async (s, v) => { try { await db.query(s, v); return null; } catch (e) { return String(e.message); } };
      const ins = await q1(`insert into offsession_charges (kind, ref_id, purpose, operation_id, business_id, city_id, payer_user_id, amount_cents, fee_cents, destination, pm, idem_key, detail, fail_notice_tries, fail_notice_next_at)
                            values ('plan', $1, $2, $3::bigint, $4, 'hzl', $5::uuid, 14900, 1192, $6, $7, $8, $9::jsonb, 3, now()) returning id::text, fail_notice_tries::int as n, fail_notice_next_at as at`,
        [L.id, `periodo-${h}`, L.op, S12.b, S12.u, `acct_sim_9t4_${S12.b}`, S12.pm, `${L.pref}${h}-db12`, JSON.stringify({ next: h, day: 5 })]);
      await db.query(`update offsession_charges set status = 'failed', last_error = 'card_declined', fail_step = 'owed' where id = $1::bigint`, [ins.id]);
      const e1 = await falla(`update offsession_charges set fail_notice_tries = 1, fail_notice_next_at = now() + interval '1 minute' where id = $1::bigint`, [ins.id]);
      await db.query(`update offsession_charges set fail_step = 'applied', fail_notice = '[]'::jsonb where id = $1::bigint`, [ins.id]);
      const e2 = await falla(`update offsession_charges set fail_notice_next_at = now() + interval '1 hour' where id = $1::bigint`, [ins.id]);
      const e3 = await falla(`update offsession_charges set fail_notice_tries = 2, fail_notice_next_at = now() + interval '1 minute' where id = $1::bigint`, [ins.id]);
      const e4 = await falla(`update offsession_charges set fail_notice_tries = 1 where id = $1::bigint`, [ins.id]);
      const b1 = await falla(`update offsession_charges set fail_notice_tries = 1, fail_notice_next_at = now() + interval '1 minute' where id = $1::bigint`, [ins.id]);
      await db.query(`update offsession_charges set fail_step = 'done' where id = $1::bigint`, [ins.id]);
      const e5 = await falla(`update offsession_charges set fail_notice_tries = 2, fail_notice_next_at = now() + interval '5 minutes' where id = $1::bigint`, [ins.id]);
      ok(ins.n === 0 && ins.at === null && [e1, e2, e3, e4, e5].every((e) => /cobro_fuera_fallo/.test(e ?? '')) && b1 === null,
        'la base, lo aplicado: al insertar, sin intentos; un intento solo mientras está \'applied\', de uno en uno y con su turno; el turno no cambia solo; después de \'done\', nada');
      const p1 = await falla(`update plan_subscriptions set notice_tries = 1, notice_next_at = now() + interval '1 minute' where id = $1::bigint`, [L.id]);
      await db.query(`update plan_subscriptions set notice_owed = $2::jsonb where id = $1::bigint`, [L.id, JSON.stringify({ avisos: [], desde: new Date().toISOString() })]);
      const p2 = await falla(`update plan_subscriptions set notice_next_at = now() + interval '1 hour' where id = $1::bigint`, [L.id]);
      const p3 = await falla(`update plan_subscriptions set notice_tries = 2, notice_next_at = now() + interval '1 minute' where id = $1::bigint`, [L.id]);
      const b2 = await falla(`update plan_subscriptions set notice_tries = 1, notice_next_at = now() + interval '1 minute' where id = $1::bigint`, [L.id]);
      const t1 = await q1(`select notice_tries::int as n from plan_subscriptions where id = $1::bigint`, [L.id]);
      await db.query(`update plan_subscriptions set notice_owed = $2::jsonb where id = $1::bigint`, [L.id, JSON.stringify({ avisos: [], desde: new Date(Date.now() + 1000).toISOString() })]);
      const t2 = await q1(`select notice_tries::int as n, notice_next_at as at from plan_subscriptions where id = $1::bigint`, [L.id]);
      await db.query(`update plan_subscriptions set notice_owed = null where id = $1::bigint`, [L.id]);
      ok([p1, p2, p3].every((e) => /plan_aviso/.test(e ?? '')) && b2 === null && t1.n === 1 && t2.n === 0 && t2.at === null,
        'la base, el plan: un intento solo con avisos debidos, de uno en uno y con su turno; el turno no cambia solo; avisos nuevos empiezan de cero');
      await db.query(`update plan_subscriptions set status = 'cancelled', cancelled_at = now(), next_charge_on = null where id = $1::bigint`, [L.id]);
    }
  }

  // Los patrocinios de esta corrida dejan libre su puesto (la siguiente corrida cabe).
  await db.query(`update sponsorships set status = 'terminado', end_kind = 'admin', end_reason = 'Prueba 9t4', ended_at = coalesce(ended_at, now()), auto_renew = false where id = any($1::bigint[]) and status in ('activo', 'reservado')`, [vivos]);

  await db.end();
  console.log(`\n${checks - fallas}/${checks} · ${fallas ? 'FALLA' : 'bien'}`);
  process.exit(fallas ? 1 : 0);
})().catch(async (e) => { console.error('✗', e); try { await D.db().end(); } catch { /* */ } process.exit(1); });
