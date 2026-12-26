// Prueba al revés de boletosDineroJusto (23 dic; guardianes/fragmentos/boletos-dinero-justo.mjs): un defecto por regla; el guardián tiene que fallar con SU mensaje; se restaura y al final todo
// queda limpio. Solo textos (sin base). Lo que pasa de verdad en el servidor: pruebas/e2e/evt-equipo-dinero.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'boletosDineroJusto', L = 'apps/web/lib/', A = 'apps/web/app/', MG = 'packages/db/migrations/', LIQ = require('../lib/ultima-fn.cjs').archivoUltimaFn('evt_tramo_calc');
// [archivo, texto (una vez), defecto, mensaje que tiene que salir]
const casos = [
  [L + 'boletos.ts', '    if (p) await (await import("./cobros")).dejarPredeterminada(c, p.uid, p.pm);', '', 'queda predeterminada'], // el fallo real (EVT-11)
  [L + 'boletos.ts', '    if (p) await (await import("./cobros")).dejarPredeterminada(c, p.uid, p.pm);', '    if (p) await c.query(`update payment_methods set is_default = (stripe_pm_id = $2) where user_id = $1`, [p.uid, p.pm]);', 'una sola copia'],
  [L + 'boletos-admin.ts', 'count(o.id)::int as ordenes', 'coalesce(sum(p.fee_cents), 0)::int as otra, count(o.id)::int as ordenes', 'sale del libro'], // el fallo real (EVT-8)
  [LIQ, 'where v.payment_id = p.id and not v.keep_transfer and v.lines_of is null', 'where v.payment_id = p.id and v.lines_of is null', "y no la cortesía de To'Latino"],
  [LIQ, 'exists (select 1 from viva v where v.id = r.id or v.lines_of = r.id)', 'exists (select 1 from viva v where v.id = r.id)', 'también con su devolución de otra vez'],
  [LIQ, 'least(case when sobra then amt else sin_saldo end, amt - dev0 - lost2)', '0', 'anulados sin saldo'],
  [LIQ, 'case when lost > 0 then lost + nuestro else 0 end', 'lost', 'con una disputa perdida'],
  [LIQ, "t.status in ('valid', 'used') and d.status = 'cancelled' and (p_tramo", "t.status in ('valid', 'used') and (d.status = 'cancelled' or e.status = 'cancelled') and (p_tramo", 'la FECHA cancelada, no el evento'],
  [LIQ, "d.id = fid and d.status = 'cancelled') as cx", "d.id = fid and d.status <> 'live') as cx", 'la FECHA cancelada, no el evento'],
  [L + 'boletos-devolucion-equipo.ts', 'p.st === "confirmed" && !p.disp && !p.duda && p.resto > 0', 'p.st === "confirmed" && p.resto > 0', 'no puede estar en disputa'],
  [L + 'boletos-devolucion-equipo.ts', '  if (mios.length > 1 && mios.some((p) => p.disp)) return { planes: [], aviso: NADA_DISPUTA };\n', '', 'no puede estar en disputa'],
  [L + 'boletos-devolucion-equipo.ts', 'greatest(0, ${QUEDA_EQUIPO} - ${POR_FUERA})::int as resto', '(p.amount_cents - p.refunded_cents)::int as resto', 'la misma cuenta'],
  [L + 'boletos-devolucion-equipo.ts', 'greatest(0, ${QUEDA_EQUIPO} - ${POR_FUERA})::int as resto', '${QUEDA_EQUIPO} as resto', 'la misma cuenta'], // lo pagado por fuera no se ofrece otra vez
  [L + 'boletos-despues.ts', 'x.por === "admin" ? EN_CAMINO : DEVUELTO_EN_DUDA', 'EN_CAMINO', 'que Stripe pudo hacer ya'],
  [L + 'boletos-ventana.ts', '`(cobro_en_duda(p.id) is not null)`', '`false`', 'que Stripe pudo hacer ya'],
  [L + 'boletos-ventana.ts', '`cobro_tope_equipo(p.id)`', '`p.amount_cents`', 'que Stripe pudo hacer ya'],
  [L + 'boletos-despues.ts', '    if (o.pid) await c.query(\n      `insert into ticket_refund_lines', '    if (o.pid) void (\n      `insert into refund_lines', 'su línea en $0'],
  [L + 'boletos-devolucion-equipo.ts', "where r.id = $1::bigint and r.status = 'done' limit 1", 'where r.id = $1::bigint limit 1', 'solo cuando el dinero salió'],
  [L + 'cobros.ts', '  if (h.caso && !equipo) await', '  if (h.caso) await', 'se avisa una vez'],
  [L + 'cobros.ts', "stripe_pm_id = $2 and status = 'active')`, [userId, pm]", 'stripe_pm_id = $2)`, [userId, pm]', 'solo una tarjeta viva'],
  [MG + '0818_boletos_quien_paga_la_devolucion.sql', "if new.initiated_by <> 'admin' or new.actor_id is null then", 'if new.actor_id is null then', 'solo la pide una persona del equipo'],
  [L + 'boletos-devolucion-equipo.ts', 'await mirar(c, opId, true)', 'await mirar(c, opId, false)', 'con las órdenes y sus cobros bloqueados'],
  [L + 'boletos-devolucion-equipo.ts', 'p.k === e.modo && p.huella === e.huella', 'p.k === e.modo', 'con las órdenes y sus cobros bloqueados'],
  [L + 'boletos-devolucion-equipo.ts', 'conservar: plan.k === "cortesia"', 'conservar: plan.k !== "normal"', "solo la cortesía la paga"],
  [L + 'boletos-devolucion-equipo.ts', ' || centavos > plan.monto', '', 'no pasa de lo que queda cobrado'],
  [L + 'boletos-devolucion-equipo.ts', 'if (!rep || rep.iguales) {', 'if (mios.length) {', 'es el repetido'],
  [L + 'boletos-devolucion-equipo.ts', 'num: o.num, que }, { href: `/panel', 'num: o.num, que: "" }, { href: `/panel', 'la misma frase'],
  [L + 'boletos-devolucion-equipo.ts', 'num: o.num, que }, { href: "/soporte"', 'num: o.num, que: "" }, { href: "/soporte"', 'la misma frase'],
  [A + 'admin/acciones-colas.ts', '    if (q.k === "tickets") {', '    if (q.k === "tickets" && elec) {', 'Colas: una orden de boletos'], // el fallo real (el dinero del organizador, sin mirar)
  [L + 'soporte-equipo.ts', '        if (deBoletos && !elec) return', '        if (deBoletos && cents < 0) return', 'Soporte: una orden de boletos'],
  [L + 'boletos-ventana.ts', 'coalesce(min(z.starts_at), d.starts_at)', 'coalesce(max(z.starts_at), d.starts_at)', 'el primero de SUS días'],
  [L + 'boletos-despues.ts', 'const CANCELAR_HASTA = `${INICIO_BOLETO} - ', 'const CANCELAR_HASTA = `d.starts_at - ', 'desde la fecha de la orden'], // el fallo real (S-61)
  [L + 'boletos-despues.ts', '      if (tarde) throw no(', '      if (tarde && !sel.length) throw no(', 'el plazo de CADA boleto elegido'],
  [L + 'boletos-despues.ts', '$9, ${TRANSFERIR_HASTA} from tickets t', '$9, d.starts_at from tickets t', 'transferir mira el plazo del boleto'],
  [L + 'boletos-ventana.ts', "`(cobro_en_duda(p.id) is not distinct from 'camino')`", '`false`', 'que Stripe pudo hacer ya'], // qué es estar en duda lo cuida unaSolaCuentaDeLoDevuelto (0612)
  [L + 'boletos-despues.ts', '  if (cobro?.duda && !cobro.disp', '  if (false && cobro?.duda && !cobro.disp', 'que Stripe pudo hacer ya'], // el fallo real: se contaba dos veces y a la persona le volvía de menos
  [L + 'boletos-devolucion-equipo.ts', '  if (L.some((p) => p.op === opId && p.duda && !p.disp)) return { planes: [], aviso: EN_DUDA };\n', '', 'que Stripe pudo hacer ya'],
  [L + 'cobros.ts', 'return !!(await qAcceso({ sistema: "cobros" }, `select 1 from refunds r join payments p', 'return !!(await db().query(`select 1 from refunds r join payments p', 'declarando quién'], // el fallo real: con el rol de la app siempre decía que no
  [L + 'boletos-devolucion-equipo.ts', 'const vale = (p: Cobro) => p.st === "confirmed" && p.validos > 0;', 'const vale = (p: Cobro) => p.resto > 0;', 'sigue valiendo'],
  [L + 'boletos-devolucion-equipo.ts', '${vale(p) ? " y el boleto sigue valiendo" : ""}', ' y el boleto sigue valiendo', 'sigue valiendo'],
  [A + 'admin/Colas.tsx', ', c.elegir?.items.find((x) => x.k === elegido)?.dice].filter', '].filter', 'antes de confirmar'],
  // (5) 24 dic · lo que faltaba por devolver
  [L + 'disputas.ts', 'if (boletos) await (await import("./boletos-deuda")).anotarVueltaDisputa(d.id)', 'if (boletos) await Promise.resolve(d.id)', 'al ganar una disputa de una fecha cancelada'], // el fallo real: nadie la devolvía
  [L + 'boletos-deuda.ts', 'if (!v || v.ya || v.duda || !(v.monto > 0)) return null;', 'if (!v || v.ya || !(v.monto > 0)) return null;', 'nunca en duda'],
  [L + 'boletos-deuda.ts', 'idem: v.llave,', 'idem: `evtdsp-${crypto.randomUUID()}`,', 'con su llave'],
  [L + 'boletos-ventana.ts', 'QUEDA_COBRO = `cobro_queda(p.id)`', 'QUEDA_COBRO = `greatest(0, p.amount_cents - p.refunded_cents)`', 'sale de la misma cuenta'],
  [L + 'boletos-deuda.ts', '    if (!v || v.duda) return null;', '    if (!v) return null;', 'el segundo cobro de una orden cancelada'],
  [MG + '1366_boletos_resto_tras_el_banco.sql', "and d.payment_id = new.payment_id and d.status = 'won'", "and d.payment_id = new.payment_id", 'el sistema solo hace otra vez'],
  [L + 'barrido.ts', '(await import("./boletos-deuda")).barrerDeudas()', '0', 'lo termina el barrido'],
  [L + 'evt-cambios.ts', 'await barrerElecciones(B)', '0', 'lo termina el barrido'],
  [L + 'disputas.ts', '  if (deQuien) return decir(', '  if (false) return decir(', 'no se le dice que se queda'],
  [L + 'boletos-despues.ts', 'if (k.total > 0) topar(k, await restoDe(c, o.pid));', '', 'después de una cortesía'], // el fallo real: recibía un «no»
  [L + 'evt-cambios.ts', '({ negocio }, POR_DEVOLVER, [eventoId, todas])', '({ negocio }, `select id::text, 0 as monto from event_dates where event_id = $1::bigint`, [eventoId])', 'el panel dice lo que se va a devolver'],
  [L + 'evt-cambios.ts', 'filter (where z.vuelve > 0)::int as ordenes', '::int as ordenes', 'el panel dice lo que se va a devolver'], // el fallo real (EVT-31)
  [L + 'boletos-devolucion-equipo.ts', "la paga To'Latino.`, en:", "la paga To'Latino. ${x.vale ? \"El boleto sigue valiendo.\" : \"\"}`, en:", 'es solo lo que se hizo'], // el fallo real (EVT-32)
  [L + 'boletos-ventana.ts', "d.status <> 'cancelled' and e.status <> 'cancelled') then null", "d.status <> 'skipped') then null", 'se decide con el estado de ahora'],
  [L + 'boletos-despues.ts', '${NOTA_EQUIPO} as que', "(select v.note from operation_events v where v.operation_id = p.operation_id and v.kind = 'team_refund' limit 1) as que", 'se lee con NOTA_EQUIPO'],
  [MG + '0822_lo_que_falta_por_devolver.sql', 'create trigger refunds_a_mano_en_duda before update', 'create trigger refunds_a_mano_en_duda before insert', 'no se marca a mano'],
  [A + '(app)/eventos/orden/[num]/Orden.tsx', 'ev.dias.flatMap(', '[ev].flatMap(', 'SU día'],
  [A + 'admin/Colas.tsx', 'if (k.devBoletos?.aviso && !k.devBoletos.opciones.length) cuerpoB', 'if (false) cuerpoB', 'Colas dice por qué'], // el fallo real: el botón desaparecía sin explicación
  // (7) S-123
  [L + 'disputas.ts', 'boletos = o?.k === "tickets";', 'boletos = st === "won" && o?.k === "tickets";', 'al cerrarse como sea'], // el fallo real
  [L + 'boletos-deuda.ts', "const CERRADA = `x.status in ('won', 'lost', 'accepted')`", "const CERRADA = `x.status = 'won'`", 'solo lo que falta después'], // el fallo real
  [L + 'boletos-ventana.ts', "w.status in ('needs_response', 'under_review') and (", "w.status in ('under_review') and (", 'se espera al banco'],
  [L + 'boletos-ventana.ts', 'p.amount_cents - ${DEVUELTO_COBRO} - ${DEL_BANCO}))`', 'p.amount_cents - ${DEVUELTO_COBRO}))`', 'solo lo que falta después'],
  [L + 'boletos-deuda.ts', "|| case when ${DEL_BANCO} > 0 then '-parte' else '' end", '', 'con su llave'],
  [MG + '1366_boletos_resto_tras_el_banco.sql', ' and new.amount_cents <= f.amount_cents - refunds_banco_libre(new.payment_id)', '', 'nunca pasa de lo que el banco no dio'],
  [MG + '1366_boletos_resto_tras_el_banco.sql', '  usado := greatest(usado, tope - refunds_banco_libre(pid));\n', '', 'no da por pagado también'],
  [MG + '1366_boletos_resto_tras_el_banco.sql', "raise exception 'por_fuera: el banco ya devolvió una parte; solo se devuelve lo que falta';", 'null;', 'no se paga entera por fuera'],
  [L + 'boletos-deuda.ts', "exists (select 1 from refunds h where h.id = coalesce(r.lines_of, r.id) and h.initiated_by in ('event_cancelled', 'event_moved'))", "r.initiated_by in ('event_cancelled', 'event_moved')", 'decide la primera de su cadena'], // el fallo real
  [MG + '1366_boletos_resto_tras_el_banco.sql', "exists (select 1 from refunds h where h.id = coalesce(old.lines_of, old.id) and h.initiated_by in ('event_cancelled', 'event_moved'))", "old.initiated_by in ('event_cancelled', 'event_moved')", 'decide la primera de su cadena'], // el fallo real
  [MG + '1366_boletos_resto_tras_el_banco.sql', 'if cobro_tras_banco(pid) = 0 and not exists', 'if false and not exists', 'no retiene la liquidación para siempre'],
  [L + 'boletos-devolucion-equipo.ts', '  : p.solo ? { es:', '  : p.cxf ? { es:', 'solo dice que sale solo si'], // el fallo real
  [L + 'boletos-devolucion-equipo.ts', 'if (p.op === opId && p.disp && p.deOtro && !solo.has(p.id) && p.validos + p.usados === 0) p.disp = false;', '', 'solo dice que sale solo si'], // el fallo real
  [MG + '1366_boletos_resto_tras_el_banco.sql', ' or cobro_sin_boletos(old.payment_id))', ')', 'por fuera tampoco se paga entera'], // el fallo real
  // (6) S-69
  [A + 'panel/[id]/[[...r]]/page.tsx', 'const cobra = puedeParte(acc.partes, "pay");', 'const cobra = true;', 'se piden solo con la parte'],
  [A + 'panel/[id]/[[...r]]/page.tsx', 'cobra ? (await import("@/lib/evt-liquidacion")).liquidacionesPanel(d.id, eid) : null', '(await import("@/lib/evt-liquidacion")).liquidacionesPanel(d.id, eid)', 'se piden solo con la parte'],
  [L + 'boletos.ts', 'devuelto: cobra ? x.devuelto : null', 'devuelto: x.devuelto', 'ningún monto sale del servidor'],
  [L + 'evt-cambios.ts', 'monto: cobra ? g?.monto ?? 0 : null', 'monto: g?.monto ?? 0', 'ningún monto sale del servidor'],
  [A + 'panel/acciones-eventos.ts', '  if (!a || !(await accesoPanel(a.negocio.id, "pay"))) return [];', '  if (!a) return [];', 'la hoja de devolver'],
];
let bien = 0;
for (const [f, a, b, msg] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'), n = orig.split(a).length - 1;
  if (n !== 1) { console.log(`  ✗ el lugar a cambiar aparece ${n} veces en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let l = [];
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { l = String(e.stderr).split('\n').filter((x) => x.includes(`[${G}]`)); } finally { fs.writeFileSync(ruta, orig); }
  const suya = l.some((x) => x.includes(msg)); if (suya) bien++;
  console.log(`  ${suya ? '✓' : '✗'} ${msg}${suya ? '' : ` → ${l[0] ? 'otro mensaje: ' + l[0].trim().slice(0, 200) : 'el guardián no falló'}`}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
