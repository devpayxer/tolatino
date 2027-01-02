// S-46 (23 dic, decisión IY) · Guardián frenarPorSeguridad: un evento que el equipo oculta por seguridad se cancela con su devolución total y congela los pagos de
// eventos del organizador en la MISMA transacción; mientras estén congelados la base no paga, y solo los suelta una persona del equipo con su motivo.
// Al revés: pruebas/alreves/alrevesFrenarPorSeguridad.cjs. Pruebas: pruebas/e2e/s46-evento.cjs, s46-iglesia.cjs y s46-negocio.cjs.
const G = "frenarPorSeguridad";
export const NOMBRE = G;

export function frenarPorSeguridad({ existsSync, falla, sinComent, codigo, ultimaFn }) {
  const una = (f) => (existsSync(f) ? sinComent(f).replace(/\s+/g, " ") : "");
  const fn = (f, n) => una(f).split(`export async function ${n}(`)[1]?.split(" export ")[0] ?? "";
  const ER = "apps/web/lib/evt-revision.ts", CX = "apps/web/lib/evt-cambios.ts", FR = "apps/web/lib/frenar.ts", LQ = "apps/web/lib/evt-liquidacion.ts", AC = "apps/web/app/admin/acciones-eventos.ts", M = "packages/db/migrations";
  const pide = (texto, reglas, f) => { for (const [re, msg] of reglas) if (!re.test(texto)) falla(G, f, 0, msg); };

  pide(fn(ER, "ocultarEvento"), [
    [/const seguridad = ocultar && causa === "seguridad";/, "ocultarEvento: solo «seguridad» frena; «otra» no cancela ni congela nada"],
    [/if \(seguridad\) await \(await import\("\.\/frenar"\)\)\.congelarPagosEvt\(c, \{ negocio: e\.business_id/, "ocultarEvento: los pagos se congelan con la misma conexión que oculta (la misma transacción)"],
    [/if \(seguridad && \(await \(await import\("\.\/frenar"\)\)\.tieneSinEmpezar\(id\)\)\) \{.*cancelarEvento\(\{ tipo: "admin", userId: s\.id, cities: s\.cities \}, id, "event", null, "admin", "", async \(c, g\) => \{ x = await hacer\(c, g\.porDevolver\); if \(x\.err\) throw new NoSePuede\(\); \}, true\)/, "ocultarEvento: lo que no ha empezado se cancela por cancelarEvento, con ocultar y congelar dentro, y si no se puede ocultar tampoco se cancela"],
  ], ER);
  pide(fn(CX, "cancelarEvento"), [
    [/\(not \$2::boolean or starts_at > now\(\)\) order by starts_at for update`, \[eventoId, porSeguridad\]/, "cancelarEvento: por seguridad, una fecha que ya empezó no se cancela sola"],
  ], CX);
  const t = una(FR);
  if (/insert into refunds|update refunds|pasarela\./.test(t)) falla(G, FR, 0, "las devoluciones van por la vía de siempre de cada motor (una sola llave), nunca desde aquí");
  pide(fn(FR, "previoEvento"), [
    [/not exists \(select 1 from disputes x where x\.payment_id = p\.id and x\.status in \('needs_response', 'under_review', 'lost', 'accepted'\)\)/, "previoEvento: un cobro en disputa no se cuenta como devolución"],
    [/r\.status in \('pending', 'done'\)/, "previoEvento: lo ya devuelto no se cuenta otra vez"],
  ], FR);
  pide(fn(FR, "congelarPagosEvt"), [[/insert into queue_items .*'evtpago', 'business'/, "congelar deja el caso en la cola del equipo"]], FR);
  pide(fn(FR, "soltarPagosEvt"), [
    [/for update`, \[negocio, s\.cities\]\).*pg_advisory_xact_lock\(hashtext\('evt-liq:' \|\| \$1\)\).*await quitarPausa\(c, s, negocio, .*update event_organizers set pay_frozen_at = null/, "con algo de sus clientes por cancelar o devolver no se suelta, y se cuenta con el negocio y sus liquidaciones bloqueados"],
    [/if \(m\.length < 4\) return/, "soltar los pagos pide el motivo"], [/auditar\(c, \{ actor: s\.id, action: "evento\.pagos\.soltar"/, "soltar los pagos queda en la auditoría, en su transacción"],
  ], FR);
  for (const f of codigo) if (f !== FR && f.startsWith("apps/") && /event_organizers[^`]*pay_frozen_at = (?:null|now)|pay_frozen_at = null/.test(una(f))) falla(G, f, 0, "los pagos se congelan y se sueltan solo en lib/frenar.ts");
  pide(fn(AC, "evtPagosCongelados"), [[/await requerir\("tx", "aprobar"\)/, "soltar o mantener los pagos congelados pide tx:aprobar"]], AC);
  pide(fn(AC, "evtPrevioOcultar"), [[/await requerir\("evt", "retirar"\)/, "lo que se devolvería lo lee solo quien puede ocultar"]], AC);

  // La base y el pago.
  const dis = ultimaFn("event_settlements_congelados").replace(/\s+/g, " ");
  pide(dis, [
    [/new\.status = 'paying' and old\.status is distinct from 'paying'/, "event_settlements_congelados: mira el paso a 'paying'"],
    [/select o\.pay_frozen_at into f from event_organizers o where o\.business_id = new\.business_id for share;/, "event_settlements_congelados: lee al organizador con «for share» (quien congela a la vez no se cuela)"],
    [/if f is not null then raise exception 'evt_liq_congelada:/, "event_settlements_congelados: congelado, no se paga"],
  ], M);
  const li = fn(LQ, "liquidar");
  if ((li.match(/case when x\.seg then 'seguridad'/g) ?? []).length !== 2 || !/evt_liq_congelado\(s\.business_id\) as seg/.test(li) || !/\(not x\.seg and /.test(li) || !/const hold = s\.seg \? "seguridad"/.test(li)) falla(G, LQ, 0, "liquidar: un organizador congelado se retiene por 'seguridad' antes que por nada y no se paga");
  // Una ya en camino: nunca mandada, vuelve a retenida; y antes de marcarla como mandada se mira otra vez, con el candado que toma quien congela.
  const pu = fn(LQ, "pagarUna");
  if (!/if \(s\.nueva\) \{ const vuelta = await tx\(async \(c\) => \{ if \(!\(await sigueCongelado\(c, id\)\)\) return false; .*hold_kind = 'seguridad'/.test(pu) || !/const m = await tx\(async \(c\) => \(await sigueCongelado\(c, id\)\) \? undefined :/.test(pu)) falla(G, LQ, 0, "pagarUna: con los pagos congelados no se transfiere, tampoco lo que ya estaba en camino");
  for (const [f, t] of [[LQ, una(LQ).split("async function sigueCongelado(")[1]?.split("const VIEJA_LLAVE")[0] ?? ""], [FR, fn(FR, "congelarPagosEvt")]]) if (!/pg_advisory_xact_lock\(hashtext\('evt-liq:' \|\| \$1\)\)/.test(t)) falla(G, f, 0, "congelar y pagar toman el candado de las liquidaciones del negocio");
  pide(fn(LQ, "soltarLiquidacion"), [[/if \(x\.hk === "seguridad"\) return `congelados:\$\{x\.biz\}`;.*evt_liq_congelado\(\$1\)/, "soltarLiquidacion: con los pagos congelados no se suelta una liquidación suelta"]], LQ);
  if (!/e\.hidden_cause is distinct from 'seguridad'/.test(una("apps/web/lib/evt-avisos.ts"))) falla(G, "apps/web/lib/evt-avisos.ts", 0, "un evento oculto por seguridad no manda recordatorios");

  // Iglesias e inscripciones: un reporte frena los recordatorios; confirmado, lo pendiente se cancela en la transacción de quien decide y su aviso lo termina el barrido.
  const IN = "apps/web/lib/inscripciones.ts", ES = "apps/web/lib/ayuda-estafa.ts", ti = una(IN);
  if (!/and not \$\{EN_REVISION\} and not exists \(select 1 from operation_events e where e\.operation_id = o\.id and e\.kind = 'insc_remind'\)/.test(ti)) falla(G, IN, 0, "con la iglesia en revisión no sale «Es mañana»");
  if (!/if \(!w\.length\) n \+= \(await esperarRevision\(\)\.catch\(falloSeg\)\) \+ \(await terminarInscSeguridad\(\)\.catch\(falloSeg\)\);/.test(ti)) falla(G, IN, 0, "el barrido avisa a quien espera y termina lo cancelado por seguridad");
  if ((ti.match(/and not \$\{EN_REVISION\} and not \$\{EN_ESPERA\}\$\{y\} returning/g) ?? []).length < 2) falla(G, IN, 0, "lo que está en revisión o en espera no empieza ni termina solo");
  if (!/if \(d\.e === "cobrada"\) throw [^;]+;[^]{0,200}?if \(\(await avisarCliente\(x\.num, [^;]*`isg:\$\{x\.num\}`\)\) === false\) throw [^;]+; n \+= \(await db\(\)\.query\(`update operations set details = details \|\| jsonb_build_object\('segAt', now\(\)\)/.test(ti) || !/idem: `isg-\$\{x\.num\}`, por: "admin"/.test(ti)) falla(G, IN, 0, "lo cancelado por seguridad se devuelve con una sola llave, se avisa una vez y solo entonces se da por terminado");
  if (!/\)\)\.rowCount\) \{ canceladas = await \(await import\("\.\/inscripciones"\)\)\.cortarInscSeguridad\(c, h\.business_id, staffId\); \}/.test(una(ES))) falla(G, ES, 0, "sancionar cancela lo pendiente en la misma transacción");

  // Dos pausas a la vez (lib/pausas.ts): la revisión manda y guarda debajo la que había; al levantar una, la otra sigue; 360° no levanta la de una revisión abierta.
  const PZ = "apps/web/lib/pausas.ts", AN0 = "apps/web/app/admin/acciones-negocios.ts";
  pide(fn(PZ, "revisarModulo"), [[/'antes', modules_off->\$2::text\)\)\)/, "la revisión guarda debajo la pausa que había"]], PZ);
  pide(fn(PZ, "levantarModulo"), [[/x\.p\?\.antes \?\? null; if \(q\?\.ciudad === true && !x\.ciudad\) q = q\.antes \?\? null; if \(!q && x\.ciudad\) q = \{/, "al levantar una, la otra sigue, y la de la ciudad se mira ahora"]], PZ);
  pide(fn(PZ, "revisarArticulo"), [[/set hidden_prev = case when status = 'hidden' then jsonb_strip_nulls\(/, "la revisión guarda debajo por qué estaba oculto"]], PZ);
  pide(fn(PZ, "levantarArticulo"), [[/set status = case when hidden_prev is null then 'live' else 'hidden' end/, "al levantar la revisión, si había otra sigue oculto"]], PZ);
  pide(fn(PZ, "enRevision"), [[/unpaused_at is null and status <> 'resolved'/, "solo cuenta la revisión abierta"]], PZ);
  for (const n of ["reanudarPausa", "sancionarPorAyuda"]) pide(fn(ES, n), [[/if \(h\.kind === "item"(?: && h\.ref)?\) await \(await import\("\.\/visitas-inm"\)\)\.cerrarAnuncio\(c, h\.business_id, h\.ref\);/, `${n}: el negocio y el artículo primero, como al pausar`]], ES);
  pide(fn(ES, "reanudarPausa"), [[/const queda = await quitarRevision\(c, .*?\); await c\.query\(`insert into audit_entries/, "levantar la revisión deja rastro siempre"]], ES);
  pide(fn(ES, "pausarPorAyuda"), [[/\.revisarModulo\(c, h\.business_id, "svc", motivo\); kind = "svc";/, "la denuncia se anota aunque ya estuviera en pausa"], [/\.revisarArticulo\(c, h\.business_id, o\.item, motivo\); if \(r\) \{ kind = "item";/, "la denuncia se anota aunque ya estuviera oculto"]], ES);
  pide(una(AN0).split("async function otraPausa(")[1]?.split(" export ")[0] ?? "", [[/if \(rev && !ocultar\) return \{ err:/, "360° no vuelve a mostrar lo que está en revisión"]], AN0);
  for (const n of ["platoOcultar", "propiedadOcultar", "carroOcultar"]) pide(fn(AN0, n), [[/await otraPausa\(c, s, b, String\(itemId\), ocultar, m, k, E2\); if \(otra\) \{.*update items set status/, "mira si hay otra pausa antes de cambiarlo"]], AN0);
  pide(fn(AN0, "moduloPausar"), [[/if \(!pausar && modulo === "svc" && await P\.enRevision\(c, "svc", b\.id\)\) return/, "360° no levanta la pausa de una revisión abierta"]], AN0);
  pide(fn(AN0, "vacanteOcultar"), [[/update job_postings set hidden_at.*if \(k === "seguridad"\) cortadas = await .*\.cortarVacantes\(c, b\.id, String\(job\)\)/, "una vacante oculta por seguridad cierra sus solicitudes en la misma transacción"]], AN0);

  // El negocio entero y una persona de su equipo (24 dic): pagos congelados en la transacción que decide, y lo no recibido cancelado con su devolución por cobro.
  const FN = "apps/web/lib/frenar-negocio.ts", AN = "apps/web/app/admin/acciones-negocios.ts", CO = "apps/web/app/admin/acciones-colas.ts", PL = "apps/web/lib/planes.ts", tn = una(FN);
  pide(fn(AN, "cambiarEstado"), [
    [/if \(!k\) return no\(FALTA_CAUSA\(E2\)\);/, "ocultar, suspender y cerrar piden por qué"],
    [/if \(seguridad\) await \(await import\("@\/lib\/frenar-negocio"\)\)\.frenarNegocio\(c, .*update businesses set status = \$2/, "los pagos se congelan en la misma transacción y antes de cambiar el estado"],
    [/if \(r\.ok && seguridad\) await \(await import\("@\/lib\/frenar-negocio"\)\)\.despuesDeFrenar\(/, "por seguridad se cancela y se devuelve al guardar"],
  ], AN);
  pide(fn(CO, "decidirNuevo"), [[/if \(k === "seguridad" && !s\.puede\("neg", "retirar"\)\) return no\(/, "decidirNuevo: por seguridad pide el mismo permiso que ocultar"], [/k === "seguridad"\) \{ await \(await import\("@\/lib\/frenar-negocio"\)\)\.frenarNegocio\(c, /, "decidirNuevo: congela en su transacción"], [/if \(frenado\) await \(await import\("@\/lib\/frenar-negocio"\)\)\.despuesDeFrenar\(/, "decidirNuevo: cancela y devuelve al guardar"]], CO);
  pide(fn(AN, "staffPagina"), [[/if \(k === "seguridad"\) await \(await import\("@\/lib\/frenar-negocio"\)\)\.frenarPersona\(c, /, "quitar a una persona por seguridad congela su cuenta en la misma transacción"], [/despuesDeFrenarPersona\(id, memberId\)/, "y cancela lo suyo al guardar"]], AN);
  pide(fn(AN, "previoFrenar"), [[/if \(!s\.puede\("neg", "retirar"\)\) return "permiso";/, "lo que se devolvería lo lee solo quien puede ocultar"]], AN);
  pide(fn(FN, "cortarUna"), [
    [/from payments where operation_id = \$1::bigint order by payments\.id for update.*from operations where id = \$1::bigint for update.*\$\{SIN_RECIBIR\} and \$\{FRENADO\} as ok/, "cada una se vuelve a mirar ya bloqueada: si se recibió, o el negocio volvió, no se toca"],
    [/await M\?\.candado\?\.\(c, o0\)/, "con el candado de su motor"], [/set status = 'cancelled'.*await seDebe\(c, deudaDe\(id\)\);.* return o; \}\);/, "lo que se debe devolver se escribe en la transacción que cancela"],
  ], FN);
  pide(fn(FN, "sinTerminar"), [
    [/\$\{SIN_RECIBIR\} and \$\{FRENADO\}/, "cuenta lo que aún no se ha cancelado"], [/o\.cancel_reason = '\$\{RAZON\}' and not \(o\.details \? 'segAt'\)/, "cuenta lo cancelado sin terminar"], [/from plan_subscriptions s/, "cuenta los planes"], [/\$\{SEG_VIVAS\}/, "cuenta las inscripciones"], [/\$\{SIN_EMPEZAR\}/, "cuenta los eventos"],
  ], FN);
  pide(fn(PL, "terminarPlanSeguridad"), [[/else \{ cerrado = true;.*alertar\("refund_stuck"/, "si la devolución de un plan ya no se puede pedir, el plan termina o lo mira el equipo"]], PL);
  pide(fn(FN, "cerrarDinero"), [
    [/cobro_queda\(p\.id\) - coalesce\(\(select sum\(f\.amount_cents\) from refunds f .*f\.manual_at is not null or f\.outside_at is not null.*as falta/, "lo que el equipo resolvió por fuera no se vuelve a pedir"],
    [/await seDebe\(c, deudaDe\(id\)\); \}\); let L = await saldar\(llaveOp\(id\)\);/, "su dinero es una deuda (lib/devolucion-sola.ts), también en las de antes"],
    [/p\.disputa \|\| p\.duda \|\| p\.falta <= 0 \|\| \(await pasoDevolucion\(p\.id, k\(p\.id\)\)\) !== "repite"\) continue;.*const q = await quedaDe\(c, p\.id\);.*f\.status = 'failed' and \(f\.manual_at is not null or f\.outside_at is not null\).*const falta = q\.queda - fuera;.*q\.duda \|\| falta <= 0 \? null : cob\.anotarDevolucionPago\(c, \{ paymentId: p\.id, centavos: falta,.*idem: k\(p\.id\)/, "la rechazada se vuelve a pedir con la llave de su deuda y por lo que queda con el cobro tomado; en disputa, en duda o devuelta, no"],
    [/p\.st === "held" \|\| \(await enCaminoDev\(p\.id\)\)\) return false;.*\(await fallos\(p\.id, k\(p\.id\)\)\)\.n >= INTENTOS\) continue;/, "una que falla se reintenta con tope"], [/await dicho\(llaveOp\(id\)\);/, "el barrido de las deudas no repite el aviso"], [/unaVez: `seg:\$\{id\}`/, "un aviso por operación"], [/if \(q === false && x\.vueltas < VUELTAS_AVISO\) throw .*'segAt'/, "sin su aviso no se da por terminada"],
  ], FN);
  if (!/const llaveOp = \(op: string\) => `seg-op-\$\{op\}`, llave = \(op: string, pid: string\) => `\$\{llaveOp\(op\)\}-p\$\{pid\}`/.test(tn)) falla(G, FN, 0, "una sola llave por cobro, la de su deuda");
  if (/insert into refunds|update refunds|pasarela\./.test(tn)) falla(G, FN, 0, "las devoluciones van por anotarDevolucionPago, nunca a mano");
  if (!/\["frenados", async \(\) => \(await import\("\.\/frenar-negocio"\)\)\.barrerFrenados\(\)\]/.test(una("apps/web/lib/barrido.ts"))) falla(G, "apps/web/lib/barrido.ts", 0, "el barrido sigue lo que falte de un negocio frenado");
  pide(fn(PL, "cancelarPlanSeguridad"), [[/b\.hidden_cause = 'seguridad' for update of s/, "el plan se cancela solo con el negocio frenado"], [/idem: idem!/, "la visita pagada vuelve con la llave de siempre"]], PL);
  pide(ultimaFn("payout_holds_aplicar").replace(/\s+/g, " "), [[/silla or silla_congelada\(m\.id\) as p/, "la cuenta de una persona congelada sigue en pausa aunque el negocio no tenga causa"]], M);
  pide(ultimaFn("negocio_se_fue").replace(/\s+/g, " "), [[/b\.status = 'hidden' and b\.hidden_cause = 'seguridad'/, "uno oculto por seguridad no cobra cuotas ni renovaciones"]], M);
  if (!/MOTIVO_NEUTRO, x\.staff\]/.test(fn(FN, "frenarNegocio"))) falla(G, FN, 0, "la causa de la pausa guarda un texto neutro: la pantalla de Cobros lo enseña");
  for (const f of codigo) if (!["apps/web/lib/frenar.ts", FN].includes(f) && /(?:cause = 'seguridad' and released_at is null`|set pay_frozen_at)/.test(una(f)) && /update (?:payout_holds|business_members) set (?:released_at|pay_frozen_at)[^`]*(?:'seguridad'|pay_frozen_at)/.test(una(f))) falla(G, f, 0, "los pagos congelados se sueltan solo en lib/frenar.ts");
  // Lo pagado que ya iba en camino y el anuncio suelto (1002): una persona decide con plazo, el cliente lo sabe, y congelar es solo del equipo o del sistema.
  const RV = "apps/web/lib/pago-en-revision.ts", tr = una(RV);
  if (!/export const PLAZO_H = 24;/.test(tr)) falla(G, RV, 0, "el pago en revisión se decide en 24 horas");
  if (/insert into refunds|update refunds|anotarDevolucionPago|pasarela\./.test(tr)) falla(G, RV, 0, "desde la revisión no se mueve dinero: se devuelve en Transacciones");
  for (const n of ["terminarFreno", "terminarFrenoPersona"]) pide(fn(FN, n), [[/porTandas\(.*\.abrirRevisiones\(/, `${n}: lo pagado que ya había empezado queda en revisión, después de cancelar lo demás`]], FN);
  pide(fn(FN, "barrerFrenados"), [[/\.seguirRevisiones\(\)/, "el barrido sigue las revisiones"], [/from items i where \$\{POR_SEG\}.*terminarFrenoAnuncio\(x\.id\)/, "el barrido sigue los anuncios sueltos"]], FN);
  pide(fn(RV, "abrirRevisiones"), [[/f\.at is not null.*not coalesce\(case .*\$\{SIN_RECIBIR\} end, false\) and \$\{RESTO\} > 0 and not \$\{EN_BANCO\}/, "solo lo pagado, ya empezado, de un negocio frenado y sin disputa"], [/await avisarRevisiones\(negocio\)/, "la persona sabe que se revisa"]], RV);
  pide(fn(RV, "seguirRevisiones"), [[/\(\$\{RESTO\} = 0 and not \$\{EN_CAMINO\}\)/, "una devolución que no ha salido no cierra la revisión"], [/v\.alerted_at is null and v\.due_at <= now\(\).*alertar\("refund_stuck", `seg-plazo:\$\{x\.id\}`.*set alerted_at = now\(\)/, "vencido el plazo, alerta de dinero"]], RV);
  pide(fn(RV, "dejarPago"), [[/if \(m\.length < 4\) return err\(/, "dejarlo como está pide motivo"], [/for update of v.*if \(await esSuNegocio\(c, s\.id, negocio\)\) return err\(.*if \(x\.hecho \|\| x\.resto <= 0\) return err\(.*auditar\(c, /, "se decide una vez, con la fila tomada, nunca en lo suyo, y queda en la auditoría"], [/if \(r\.x\) await avisarIgual\(/, "la persona recibe la respuesta"]], RV);
  pide(fn(AC, "pagoRevisionDejar"), [[/await requerir\("tx", "aprobar"\)/, "decidir un pago en revisión pide tx:aprobar"]], AC);
  pide(fn(FR, "mantenerPagosEvt"), [[/from payment_reviews where business_id = \$1 and decided_at is null.*if \(faltan\) return \{ err:.*decision = 'retener'/, "el caso no se cierra con pagos por decidir"]], FR);
  pide(fn(FR, "soltarPagosEvt"), [[/set pay_frozen_at = null.*\.cerrarAlSoltar\(c, negocio, s\.id, m\)/, "soltar los pagos contesta las que dependían de ellos"]], FR);
  pide(fn(FN, "terminarFrenoAnuncio"), [[/alertar\("refund_stuck", `seg-anuncio-op:/, "lo pagado por el anuncio que ya había empezado lo mira el equipo de dinero"], [/\$\{SIN_RECIBIR\} and \$\{DE_ANUNCIO\}.*cortarUna\(x\.id, null\).*"anuncio_fuera".*unaVez: `seg-anuncio:\$\{item\}`/, "lo pagado por el anuncio vuelve, y a quien pidió verlo se le avisa una vez"]], FN);
  if (!/i\.status = 'hidden' and i\.hidden_cause = 'seguridad'/.test(tn) || !/l\.status = 'ok' and \(\$\{POR_SEG\}\) is not true/.test(tn)) falla(G, FN, 0, "por un anuncio suelto solo se cancela lo que es solo de él, y solo si se ocultó por seguridad");
  if (!/revisionDeSuPago\(persona, numero\)/.test(una("apps/web/app/(app)/FranjaSeFue.tsx"))) falla(G, "apps/web/app/(app)/FranjaSeFue.tsx", 0, "la página de lo suyo dice para cuándo se le contesta");
  pide(ultimaFn("business_members_congelar_quien").replace(/\s+/g, " "), [[/coalesce\(acceso_es_dueno\(\) or acceso_ve_todo\(\), false\) then return new;.*pay_frozen_at is null and new\.pay_frozen_by is null.*is not distinct from \(old\.pay_frozen_at, old\.pay_frozen_by\).*errcode = '42501'/, "los pagos de una persona del equipo los congela y los suelta solo el equipo o el sistema"]], M);
  pide(ultimaFn("businesses_pausa_pagos").replace(/\s+/g, " "), [[/case when new\.hidden_cause = 'seguridad' then neutro else left\(new\.status_reason, 500\) end/, "la suspensión por seguridad lleva el texto neutro"]], M);
  for (const [f, n] of [[AN, "pedirFusion"], [AN, "pedirTransferencia"], [CO, "decidirCambio"]]) if (!/frenaElCambio\(c, /.test(fn(f, n))) falla(G, f, 0, `${n}: con pagos congelados no se fusiona ni cambia de dueño`);

  // Seguridad · S-96 · Con devoluciones a clientes sin terminar no se sueltan; solo un Admin, en dos pasos, con sus cifras leídas, su motivo escrito y la auditoría.
  // Una sola función para toda causa de pausa: nadie más quita una, y restaurar un suspendido con devoluciones sin terminar lo deja en pausa.
  const DI = "apps/web/app/admin/acciones-dinero.ts", QUITA = /update payout_holds set\b/g;
  pide(fn(FR, "quitarPausa"), [
    [/const faltan = await FN\.sinTerminar\(c, negocio\); if \(faltan\) return \{ err: .*const debe = await FN\.porDevolver\(c, negocio\); if \(debe\.n && !\(s\.role === "admin" && igual === debe\.clave\)\) \{ .*? return s\.role === "admin" \? \{ err: .*?, confirma: debe \} : \{ err: .*? \}; \} if \(debe\.n && \(m\.match\(\/\\p\{L\}\/gu\) \?\? \[\]\)\.length < MOTIVO_IGUAL\) return \{ err: .*update payout_holds set released_at = .*and cause = \$3 and released_at is null`/, "con devoluciones sin terminar solo suelta un Admin que confirmó esas mismas, con motivo escrito"],
  ], FR);
  for (const f of codigo) if (/^apps\/.*\.tsx?$/.test(f) && (una(f).match(QUITA) ?? []).length !== (f === FR ? 1 : 0)) falla(G, f, 0, "una causa de pausa se quita solo en lib/frenar.ts › quitarPausa");
  for (const f of codigo) if (/^apps\/.*\.tsx?$/.test(f) && /update (?:stripe_accounts|member_payout_accounts) set [^`]*\bpayouts_paused = [^`]* where/.test(una(f)) ) falla(G, f, 0, "la app no escribe la pausa en la cuenta: va por su causa (payout_holds)");
  pide(fn(FR, "soltarPagosEvt"), [[/for update`.*esSuNegocio\(c, s\.id, negocio\).*const p = await quitarPausa\(c, s, negocio, N \? "seguridad" : null, m, igual, E2\); if \(p\.err !== null\) return p;.*update event_organizers set pay_frozen_at = null.*\.\.\.loQueFaltaba\(debe\)/, "soltar lo congelado pasa por quitarPausa antes de tocar nada, y su auditoría dice lo que faltaba"]], FR);
  pide(fn(DI, "pagosPausar"), [[/esSuNegocio\(db\(\), s\.id, id\).*from businesses where id = \$1 for update`.*F\.quitarPausa\(c, s, id, "equipo", m, igualA, E2\).*if \(q && q\.err !== null\) return \{ hecho: false, err: q\.err, confirma: q\.confirma \};.*F\.loQueFaltaba\(q\.debe\)/, "reanudar una pausa del equipo pasa por el mismo control, y su auditoría dice lo que faltaba"]], DI);
  if (!/con_devoluciones_sin_terminar: d\.n, por_devolver: d\.centavos, no_salieron: d\.fallidas, clave: d\.clave, confirmado_dos_veces/.test(una(FR))) falla(G, FR, 0, "la auditoría dice cuántas devoluciones faltaban y cuánto");
  pide(fn(FR, "pausaAlRestaurar"), [[/h\[0\] !== "suspension"\) return null;.*FN\.sinTerminar\(c, negocio\), debe = await FN\.porDevolver\(c, negocio\);.*if \(!faltan && !debe\.n\) return null;.*insert into payout_holds .*'equipo', \$2, \$3::uuid\).*FN\.MOTIVO_NEUTRO.*alertarEnTx\(c, /, "al restaurar con devoluciones sin terminar, los pagos siguen en pausa"]], FR);
  for (const f of codigo) if (/^apps\/.*\.tsx?$/.test(f)) for (const x of una(f).split(/(?= async function )/)) if (/update businesses set status = 'active'/.test(x) && !/pausaAlRestaurar\(c, s, b\.id, E2\).*update businesses set status = 'active'/.test(x)) falla(G, f, 0, "restaurar un negocio mira antes sus devoluciones (pausaAlRestaurar)");
  if (!/const MOTIVO_IGUAL = 10;/.test(una(FR))) falla(G, FR, 0, "el motivo de soltar igual se escribe: 10 letras o más");
  pide(fn(FN, "porDevolver"), [[/from refund_dues d join operations o .*d\.status <> 'done'.*rows between unbounded preceding and 1 preceding.*n: r\.n \+ d\.n/, "lo que se debe y aún no se ha pedido también cuenta"], [/ponerAcceso\(c, \{ sistema: "frenar" \}\).*count\(\*\) filter \(where r\.status = 'failed'\).*string_agg\(r\.id \|\| ':' \|\| r\.status \|\| ':' \|\| r\.amount_cents.*from refunds r join payments p on p\.id = r\.payment_id where \(p\.business_id = \$1 or exists \(select 1 from operations o where o\.id = p\.operation_id and o\.business_id = \$1\)\) and \$\{SIN_RESOLVER\}/, "porDevolver cuenta todas las del negocio y su clave cambia con ellas"]], FN);
  if (!/const SIN_RESOLVER = `r\.manual_at is null and r\.outside_at is null and r\.chargeback_at is null and \(r\.status = 'pending' or \(r\.status = 'failed' and p\.status in \('captured', 'partially_refunded'\) and p\.refunded_cents < p\.amount_cents and not exists \(select 1 from refunds y where y\.retry_of = r\.id\)/.test(una(FN))) falla(G, FN, 0, "una devolución en camino, o fallida que nadie resolvió, cuenta como sin terminar");
  if (!/const CON_DEUDA = `.*?p\.status = 'held'\) and not exists \(select 1 from payments p where p\.operation_id = o\.id and p\.status in \('captured', 'partially_refunded'\).*?and p\.amount_cents > coalesce\(\(select sum\(r\.amount_cents\) from refunds r where r\.payment_id = p\.id/.test(una(FN))) falla(G, FN, 0, "lo cancelado con dinero todavía sin anotar sigue contando como por terminar");
  if (!/\.soltarPagosEvt\(s, r\.slice\(11\), m\);/.test(fn(LQ, "soltarLiquidacion"))) falla(G, LQ, 0, "desde Liquidaciones no se confirma soltar con devoluciones sin terminar");
  const PV = "apps/web/app/admin/previo-negocio.ts", seg = /if \(d\) setConf\(\{ .*?hacer: \(m2\) => paso\(m2, d\.clave\) \}\);/.exec(una(PV))?.[0] ?? "";
  if (!seg || /plantillas/.test(seg) || !/return \(m: string\) => paso\(m, null\);/.test(una(PV))) falla(G, PV, 0, "la segunda confirmación es otra hoja, con las cifras y sin motivos puestos");
  for (const f of codigo) if (f.startsWith("apps/web/app/") && f !== PV && /(?:evtPagosCongelados\([^()]*, true, |pagosPausar\([^()]*, false, )/.test(una(f))) falla(G, f, 0, "soltar o reanudar pasa por soltarPagos y reanudarPagos (previo-negocio.ts), que trae el segundo paso");

  // El motivo que lee el negocio por seguridad es una frase fija; lo que escribe el equipo queda interno.
  const MS = "apps/web/lib/motivo-seguridad.ts", tm = una(MS), L = "apps/web/lib/";
  if (!/causa === "seguridad" \|\| deRevision\(motivo\) \? MOTIVO\[q\]\[lang\] : motivo;/.test(tm) || !/case when \$\{causa\} = 'seguridad' or \$\{motivo\} like 'Pausa por revisión de To''Latino%' or \$\{motivo\} like 'Retirado por To''Latino%' then '\$\{frase\}' else \$\{motivo\} end/.test(tm)) falla(G, MS, 0, "por seguridad el negocio lee la frase fija, nunca el motivo del equipo");
  if (/report|denunc|queja|complain|estafa|scam|fraud/i.test(/const ANUNCIO_ES.*?(?=const MARCAS)/.exec(tm)?.[0] ?? "report")) falla(G, MS, 0, "la frase fija no dice cuántos reportes hay ni de dónde vienen");
  for (const f of ["inmuebles", "servicios", "autos", "oficios", "menu", "jobs"]) {
    const x = una(`${L}${f}.ts`), n = (x.match(/\b[ij]\.hidden_reason\b/g) ?? []).length, m = (x.match(/motivoNegocioSql\("[ij]\.hidden_reason", "[ij]\.hidden_cause", lang === "en" \? (?:ANUNCIO_EN : ANUNCIO_ES|VACANTE_EN : VACANTE_ES)\)/g) ?? []).length;
    if (!m || n !== m) falla(G, `${L}${f}.ts`, 0, "el motivo de lo oculto le llega al negocio por motivoNegocioSql");
  }
  if (!/motivoParaNegocio\("anuncio", off\.svc\.reason \?\? "", null, lang\)/.test(una(`${L}servicios.ts`))) falla(G, `${L}servicios.ts`, 0, "la pausa de una revisión no enseña su número ni su motivo");
  const pn = una(`${L}panel.ts`), ev = una(`${L}evt.ts`);
  if (!/reason: motivoParaNegocio\("pagina", b\.status_reason, b\.causa, lang\)/.test(pn) || !/motivoParaNegocio\("persona", m\.hidden_reason \?\? "", m\.hidden_cause, lang\)/.test(pn)) falla(G, `${L}panel.ts`, 0, "el Panel enseña la frase fija de la página y de la persona");
  if (!/hidden: motivoParaNegocio\("evento", e\.hidden_reason, e\.hidden_cause, /.test(ev) || !/coalesce\(\$\{motivoNegocioSql\("e\.hidden_reason", "e\.hidden_cause", frase\)\}/.test(ev)) falla(G, `${L}evt.ts`, 0, "el organizador lee la frase fija en su evento y en su lista");
  if (!/coalesce\(\$\{motivoNegocioSql\("e\.hidden_reason", "e\.hidden_cause", frase\)\}/.test(una(`${L}apelaciones.ts`))) falla(G, `${L}apelaciones.ts`, 0, "y también al apelar");
  if (!/motivo: MOTIVO\.evento/.test(fn(ER, "avisarEvtFrenado")) || !/motivo: punto\(FRASE_PAGINA\)/.test(fn(FN, "despuesDeFrenar")) || !/motivo: punto\(MOTIVO\.persona\)/.test(fn(FN, "despuesDeFrenarPersona"))) falla(G, FN, 0, "los avisos de un freno llevan la frase fija");
  if (/"biz_help_(?:sancion|reanuda)", \{[^}]*(?:motivo|num):/.test(una(CO)) || /"biz_help_pausa", \{[^}]*num:/.test(una(`${L}ayuda-cita.ts`))) falla(G, CO, 0, "el aviso de una revisión no lleva el motivo del equipo ni el número de la solicitud");
  // Un reporte de seguridad: el negocio no lee motivo, palabras, fotos ni quién; todas las visitas del anuncio dicen lo mismo.
  const AY = `${L}ayuda-cita.ts`, EF = `${L}ayuda-estafa.ts`, FP = `${L}fotos-privadas.ts`, FO = "apps/web/app/api/ayuda/foto/[id]/route.ts", CI = "apps/web/app/panel/Citas.tsx";
  if (!/esReservada = \(reason: string, rubro: string\) => esEstafa\(reason, rubro\) \|\| reason === "inseguro" \|\| reason === "cuidado";/.test(una(EF))) falla(G, EF, 0, "qué reporte no lee el negocio");
  if (!/RESERVADA_SQL = `\(h\.reason in \('ver', 'mudar', 'inseguro', 'cuidado'\) or \(h\.reason = 'cobro' and exists \(select 1 from businesses bz join operations oz on oz\.id = h\.operation_id where bz\.id = h\.business_id and bz\.category_id = 'NEG-FE' and oz\.kind in \('visit', 'enrollment'\)\)\)\)`/.test(una(FP)) || !/FOTO_AYUDA_NEGOCIO = `not \$\{RESERVADA_SQL\} and \(/.test(una(FP))) falla(G, FP, 0, "las fotos de un reporte de seguridad no las ve el negocio");
  if (!/coalesce\(\$\{RESERVADA_SQL\}, false\) as reservada/.test(una(FO)) || !/if \(!ok && m\.biz && !m\.reservada && m\.deHoy\) ok = !!\(await accesoPanel\(/.test(una(FO))) falla(G, FO, 0, "ni por su dirección");
  if (!/if \(esReservada\(r\.reason, rub\) \|\| \(r\.antes && esReservada\(r\.antes\.reason, rub\)\)\) return null;/.test(fn(AY, "ayudaCitaPanel"))) falla(G, AY, 0, "un reporte de seguridad no llega al panel del negocio");
  if (!/if \(rubro !== "evt" && !esReservada\(reason, rubro\)\) await avisarAyudaCita\(/.test(una(AY))) falla(G, AY, 0, "un reporte de seguridad no le avisa al negocio quién lo hizo");
  if (!/x\.details->>'item_id' = o\.details->>'item_id'/.test(fn(EF, "enRevisionDelEquipo")) || !/b\.category_id = 'NEG-FE' and o\.kind in \('visit', 'enrollment'\)/.test(fn(EF, "enRevisionDelEquipo"))) falla(G, EF, 0, "la revisión se dice igual en todas las visitas del anuncio");
  const rv = /const rev: Bloque\[\] = c\.citas\?\.revisa \? .*?: \[\];/.exec(una(CI))?.[0] ?? "";
  if (!/revisa esta visita\. En la app no se cobró nada/.test(rv) || /estafa|scam|report|cliente|persona|\$\{/i.test(rv)) falla(G, CI, 0, "la ficha dice que se revisa y qué pasa con el dinero, sin motivo ni persona");
  for (const f of codigo) if (/^apps\/web\/app\/panel\//.test(f) && /posible estafa|possible scam/i.test(una(f))) falla(G, f, 0, "el panel del negocio no dice «posible estafa»");
}
