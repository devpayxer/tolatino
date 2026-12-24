// Prueba al revés del guardián parteQueSeVa (22 dic, decisión DE: lo que está en curso cuando una de las partes se va).
// Se inyecta el defecto, el guardián debe fallar con SU mensaje ([parteQueSeVa]); se restaura.
const ENT = require('../lib/entorno.cjs'); // rutas del repo, salida y secretos de la corrida (nunca en el repo)
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'parteQueSeVa';
const M = 'packages/db/migrations/0555_partes_vivas.sql', M6 = 'packages/db/migrations/0556_lo_vivo_con_tope.sql', L = 'apps/web/lib/';
const PV = L + 'partes-vivas.ts', LA = L + 'layaway.ts', ES = L + 'estimados.ts', SU = L + 'suscripcion.ts', PA = L + 'patrocinio.ts', PE = L + 'patrocinio-evento.ts', ME = L + 'mercado.ts', PU = L + 'datos/purgar.ts', PC = L + 'partes-cierre.ts', M70 = 'packages/db/migrations/0700_pausa_de_pagos_por_causa.sql';
const casos = [
  // El disparador: fuera, sin mirar lo ya aceptado, otra excepción, una excepción sin datos, el interruptor encendido.
  [G, M, 'create trigger operations_partes before insert on operations', 'create trigger operations_partes before insert on operation_lines'],
  [G, M, "old.confirmed_at is null and old.status <> 'confirmed'", "new.confirmed_at is null and old.status <> 'confirmed'"],
  [G, M, "  if not negocio_recibe(new.business_id) then raise", "  if new.kind = 'visit' then return new; end if;\n  if not negocio_recibe(new.business_id) then raise"],
  [G, M, "new.kind = 'shipment' or (", "new.kind in ('shipment', 'rental') or ("],
  [G, M, 'and p.user_id = new.user_id', ''],
  [G, M, '< s.next_charge_on) then', '< s.next_charge_on + 30) then'],
  [G, M, "('operaciones.partes_vivas', false,", "('operaciones.partes_vivas', true,"],
  [G, M, 'p_negocio is null or exists', 'exists'],
  [G, M, "b.status in ('suspended', 'closed', 'merged')", "b.status in ('closed', 'merged')"],
  [G, M, "or u.status in ('deleted_pending', 'deleted')", ''],
  [G, M, 'negocio_recibe(p_negocio text) returns boolean language sql stable security definer', 'negocio_recibe(p_negocio text) returns boolean language sql stable'],
  [G, M, 'puerta_sigue(bigint), operations_partes() from public', 'puerta_sigue(bigint) from public'],
  // La puerta.
  [G, M, "where d.id = fid and puerta_sigue(d.id) and", "where d.id = fid and"],
  [G, M, "b.status not in ('draft', 'merged')\n       and (", "b.status not in ('draft', 'merged')\n       or ("],
  [G, L + 'puerta.ts', "where puerta_sigue(d.id) and", "where b.status = 'active' and"],
  // Un cobro nuevo que no pregunta; uno de lo aceptado que sí; responder sí sin saber.
  [G, LA, 'await puedeCobrarNuevo({ negocio: x.biz }, c)', '{ ok: true } as { ok: true } | { ok: false; parte: "negocio" }'],
  [G, ME, 'await puedeCobrarNuevo({ negocio: p.biz, persona: userId }, c)', '{ ok: true } as { ok: true } | { ok: false; parte: "negocio" }'],
  [G, SU, 'await puedeCobrarNuevo({ negocio: s.business_id, persona: s.payer_user_id })', '{ ok: true } as { ok: true } | { ok: false; parte: "negocio" }'],
  [G, SU, 'if (fuera === "negocio") return aFree(', 'if (false) return aFree('],
  [G, PA, "b.status = 'active' and not negocio_se_fue(b.id) and persona_recibe(s.payer_user_id) as b_on", "b.status = 'active' as b_on"],
  [G, PE, 'not negocio_se_fue(s.business_id) and persona_recibe(s.payer_user_id) as b_on', 'not negocio_se_fue(s.business_id) as b_on'],
  [G, PE, 'const e = s.b_on ? await eventoPat(c, s.event_id, s.business_id) : null;', 'const e = await eventoPat(c, s.event_id, s.business_id);'],
  [G, PE, 'await puedeEmpezarNuevo({ negocio, persona: quien })', '{ ok: true } as { ok: true } | { ok: false; parte: "negocio" }'],
  [G, PA, 'await puedeEmpezarNuevo({ negocio, persona: quien })', '{ ok: true } as { ok: true } | { ok: false; parte: "negocio" }'],
  // Lo que ya está en curso mirando si el negocio recibe (una página oculta dejaría de cobrar), y lo que empieza mirando solo si se fue.
  [G, PV, 'select not negocio_se_fue($1::text) as n', 'select negocio_recibe($1::text) as n'],
  [G, PV, 'select negocio_recibe($1::text) as n', 'select not negocio_se_fue($1::text) as n'],
  [G, LA, 'select not negocio_se_fue(o.business_id) from operations o', 'select negocio_recibe(o.business_id) from operations o'],
  [G, LA, "tiendas where negocio_se_fue(business_id)", "tiendas where not negocio_recibe(business_id)"],
  [G, ES, 'if (sel.length) { const pn = await puedeCobrarNuevo(', 'if (false) { const pn = await puedeCobrarNuevo('],
  [G, L + 'reparto-envios.ts', 'await puedeCobrarNuevo({ negocio: quien.negocio }, c)', '{ ok: true } as { ok: true } | { ok: false; parte: "negocio" }'],
  [G, L + 'cobro-fuera.ts', 'export async function anotarCobro(', 'const puedeCobrarNuevo = 1;\nexport async function anotarCobro('],
  [G, PV, 'if (r?.n !== true) return', 'if (r?.n === false) return'],
  [G, PV, 'pause_reason = $2, updated_at', 'updated_at'],
  // El plan de pagos: un cargo, un atraso o una devolución en disputa.
  [G, LA, 'const cargo = p.sigue ? Math.round((pagado * p.cargo) / 100) : 0', 'const cargo = Math.round((pagado * p.cargo) / 100)'],
  [G, LA, "where business_id in (select business_id from siguen)", ''],
  [G, LA, 'if (x.disputa) continue;', ''],
  // Los textos.
  [G, PV, 'es: "Esta persona ya no está; no se puede aceptar. No se le cobró nada."', 'es: "Ese cliente está borrando su cuenta."'],
  [G, PV, 'es: "Este negocio no está recibiendo pedidos ni nada nuevo ahora.', 'es: "Este negocio está suspendido.'],
  [G, L + 'pedidos.ts', 'textoParteFuera(e, "negocio")', 'textoParteFuera(e, "cliente")'],
  // Un motor que no traduce, o que contesta antes de soltar lo retenido.
  [G, L + 'pedir.ts', 'const fuera = textoParteFuera(e, "cliente"); if (fuera)', 'const fuera = null as { es: string; en: string } | null; if (fuera)'],
  [G, L + 'reservas.ts', '}).catch(sinParte("negocio"));', '});'],
  [G, L + 'citas-flujo.ts', '}).catch(sinParte("cliente"));', '});'],
  [G, L + 'planes.ts', 'crearVisita(c, numero, fecha, entorno); } catch (e) { if (!parteFuera(e)) throw e;', 'crearVisita(c, numero, fecha, entorno); } catch (e) { throw e;'],
  [G, L + 'envios.ts', '    if (retenido) await soltarSuelta(retenido.pi, retenido);\n    const fuera = textoParteFuera(err, "cliente"); if (fuera) return { ok: false, msg: fuera };', '    const fuera = textoParteFuera(err, "cliente"); if (fuera) return { ok: false, msg: fuera };\n    if (retenido) await soltarSuelta(retenido.pi, retenido);'],
  [G, PV, "::boolean and b.status not in ('draft', 'merged')))`;", '::boolean))`;'],
  [G, L + 'citas.ts', '${ESTADO_NEGOCIO("$3")} and b.category_id', "b.status <> 'merged' and b.category_id"],
  // El plan del Hogar: cobra sin preguntar, no vuelve, vuelve antes, la tarjeta lo despierta, quita lo pagado. La renta y el precio de una solicitud.
  [G, L + 'planes.ts', 'const freno = await frenarPlan(x.id);', 'const freno = null as Awaited<ReturnType<typeof frenarPlan>>;'],
  [G, L + 'planes.ts', 'await puedeCobrarNuevo({ negocio: s.biz, persona: s.uid })', '{ ok: true } as { ok: boolean }'],
  [G, L + 'planes.ts', 'await puedeCobrarNuevo({ negocio: s.biz, persona: userId }, c)', '{ ok: true } as { ok: true } | { ok: false; parte: "negocio" }'],
  [G, L + 'planes.ts', "s.pause_reason = 'negocio' and s.business_id in (select business_id from vuelven)", "s.pause_reason = 'negocio'"],
  [G, L + 'planes.ts', '      if (s.parado) {', '      if (false) {'],
  [G, L + 'planes.ts', 's.charges_ok = 0 or (v.scheduled_at at time zone ci.timezone)::date >= s.next_charge_on', 'true'],
  [G, L + 'rentas.ts', 'if (await noRecogida(x)) return', 'if (false) return'],
  [G, L + 'solicitudes.ts', 'await puedeEmpezarNuevo({ negocio, persona: t.uid }, c)', '{ ok: true } as { ok: true } | { ok: false; parte: "negocio" }'],
  // El interruptor que también apaga los cobros; una nota que no dice qué gobierna; un nombre que no existe en el guardián.
  [G, PV, 'export async function puedeCobrarNuevo(', "const INTERRUPTOR = 'operaciones.partes_vivas';\nexport async function puedeCobrarNuevo("],
  [G, M, 'rige siempre, también apagado', 'se apaga con él'],
  [G, L + 'boletos.ts', 'function pagarBoletos(', 'function pagarBoletosDos('],
  // La cuota de quien borra su cuenta; una pausa por la cuenta que pasa a «negocio»; un cobro nunca enviado que sale igual; un «Voy» que no pregunta.
  [G, LA, 'await puedeCobrarNuevo({ negocio: x.biz }, c)', 'await puedeCobrarNuevo({ negocio: x.biz, persona: userId }, c)'],
  [G, PV, "(status = 'paused' and pause_reason is distinct from 'cuenta' and $2 = 'cuenta')", "(status = 'paused' and pause_reason is distinct from $2 and pause_reason is not null)"],
  [G, L + 'planes.ts', ' && (a.enviada || (await puedeCobrarNuevo({ negocio: a.negocio, persona: a.payer })).ok);', ';'],
  [G, L + 'rsvp.ts', 'await puedeEmpezarNuevo({ negocio: neg, persona: userId }, c)', '{ ok: true } as { ok: true } | { ok: false; parte: "negocio" }'],
  [G, L + 'reparto-envios.ts', '}), quien.negocio ? "negocio" : "cliente");', '}));'],
  // Cancelar el plan del Hogar: con el negocio vivo, una visita ya hecha, otra llave, después de las citas; el aviso de las cuotas con lo que tocaba.
  [G, L + 'planes.ts', 's.next_visit_on < s.next_charge_on and negocio_se_fue(s.business_id))', 's.next_visit_on < s.next_charge_on)'],
  [G, L + 'planes.ts', 'return r && (r.que === "sin_dar" || r.que === "duda") ?', 'return r ?'],
  [G, L + 'planes.ts', 'const idem = llaveVisita({ sub: s.id, pid: sd.pid });', 'const idem = `visita-${Date.now()}`;'],
  [G, L + 'planes.ts', 'const sd = await visitaSinDar(c, s.id);', 'const sd = null as Awaited<ReturnType<typeof visitaSinDar>>;'],
  [G, LA, 'es: `Te devuelven ${money(dev.devuelto)}', 'es: `Te devuelven ${money(dev.objetivo)}'],
  // Un barrido que pregunta por cada plan.
  [G, L + 'planes.ts', 'select business_id from parados where not negocio_se_fue(business_id)', 'select business_id from parados'],
  [G, M6, 'create index if not exists plan_subs_parado_negocio_idx on plan_subscriptions (business_id)', 'create index if not exists plan_subs_parado_negocio_idx on plan_subscriptions (updated_at)'],
  // La purga: una rama sin tope, sin tope total, contado desde el día 30, sin esperar, una tabla fuera, sin aviso.
  [G, M6, "+ interval '2 days' > now())", '> t.created_at)'],
  [G, M6, 'select operacion_en_curso(p_op) and not coalesce((select vivo_tope_cumplido(o.user_id) from operations o where o.id = p_op), false)', 'select operacion_en_curso(p_op)'],
  [G, M6, 'u.purged_at is not null or ', ''],
  [G, M6, "u.delete_at - interval '30 days' + make_interval", 'u.delete_at + make_interval'],
  [G, M6, 'and not vivo_tope_cumplido(o.user_id)) $$;', ') $$;'],
  [G, M6, 'if operacion_viva((to_jsonb(old)->>tg_argv[0])::bigint) then return null; end if;', ''],
  [G, M6, "('op_private', '''operation_id'''),", ''],
  [G, PU, 'and cuenta_con_vivo(u.id))', ')'],
  [G, PU, 'await B.uno(`tope ${x.id}`, () => avisarAlTope(x.id));', ''],
  // Subida 2 · Un tipo sin cierre; uno que no suelta; un cambio sobre algo aceptado; sin releer; otra llave; una disputa; nadie lo llama; un aviso que dice por qué.
  [G, PC, '  table: {},\n', ''],
  [G, PC, 'devolverInventarioMercado(c, o.id)', 'devolverInventarioMercado'],
  [G, PC, "('pending', 'change_proposed') and o.confirmed_at is null`", "('pending', 'change_proposed')`"],
  [G, PC, ' and (negocio_se_fue(o.business_id) or not persona_recibe(o.user_id)) as ok', ' as ok'],
  [G, PC, 'const llave = (pid: string) => `cierre-${pid}`;', 'const llave = (pid: string) => `cierre-${pid}-${Date.now()}`;'],
  [G, PC, " and not exists (select 1 from disputes d where d.payment_id = p.id and d.status in ('needs_response', 'under_review', 'lost', 'accepted'))", ''],
  [G, PC, 'if (!x.ido) await A.avisarNegocio', 'await A.avisarNegocio'],
  [G, 'apps/web/app/admin/acciones-negocios.ts', 'cerrarLoNoAceptado({ negocio: id })', 'barrerCierres()'],
  [G, 'apps/web/app/admin/acciones-colas.ts', 'if (borrada) await', 'if (false) await'],
  [G, L + 'perfil.ts', 'cerrarLoNoAceptado({ persona: u.id })', 'barrerCierres()'],
  [G, L + 'barrido.ts', '["partesCierre"', '["partesCierreNo"'],
  [G, 'packages/db/migrations/0701_lo_que_nadie_acepto.sql', 'no está dando servicio por ahora', 'está suspendido'],
  // Los pagos al banco: las sillas fuera, sin causa única, suspender no pausa, la app escribe la columna, Stripe no se entera.
  [G, M70, 'update member_payout_accounts', 'update member_payout_accounts_no'],
  [G, M70, 'create unique index if not exists payout_holds_abierta_uq', 'create index if not exists payout_holds_abierta_uq'],
  [G, M70, 'create trigger businesses_pausa_pagos after update of status on businesses', 'create trigger businesses_pausa_pagos after update of name on businesses'],
  [G, L + 'pagos-banco.ts', 'pasarela.cuentaPagos(x.acct, x.paused)', 'pasarela.cuentaPagos(x.acct, false)'],
  [G, 'apps/web/app/admin/acciones-dinero.ts', "and cause = 'equipo' and released_at is null`", 'and released_at is null`'],
  // Quién la pone y quién la quita: suspender y restaurar sin decir quién, sin mandarla a Stripe, la silla, la cuenta que nace, la app anterior, la causa fija; la prueba con el dueño de la base.
  [G, 'apps/web/app/admin/acciones-negocios.ts', "    await ponerAcceso(c, { equipo: s.id }); // el estado mueve", '    // el estado mueve'],
  [G, 'apps/web/app/admin/acciones-negocios.ts', "    await ponerAcceso(c, { equipo: s.id }); // como cambiarEstado", ''],
  [G, 'apps/web/app/admin/acciones-negocios.ts', 'if (estado === "suspended") await (await import("@/lib/pagos-banco")).pausaPorEstado(id)', 'if (estado === "suspended") await Promise.resolve()'],
  [G, 'apps/web/app/admin/acciones-negocios.ts', 'const p = await (await import("@/lib/pagos-banco")).pausaPorEstado(id)', 'const p = await Promise.resolve({ pausados: false })'],
  [G, M70, "  if coalesce(acceso_es_dueno() or acceso_ve_todo(), false) then return new; end if;", '  return new;'],
  [G, M70, 'create trigger member_payout_accounts_quien before update on', 'create trigger member_payout_accounts_quien before insert on'],
  [G, M70, 'before insert or update of business_id on member_payout_accounts', 'before insert on member_payout_accounts'],
  [G, M70, 'then new.payouts_paused := true; new.payouts_sync_at := now();', 'then new.payouts_sync_at := now();'],
  [G, M70, "where business_id = new.business_id and cause = 'equipo' and released_at is null;", 'where business_id = new.business_id and released_at is null;'],
  [G, M70, 'before update or delete on payout_holds', 'before update on payout_holds'],
  [G, M70, 'new.held_at, new.reason, new.held_by)', 'new.held_at, old.reason, old.held_by)'],
  [G, M70, 'paused_reason = left(h.reason, 300), paused_at = h.held_at', 'paused_at = h.held_at'],
  [G, 'pruebas/e2e/vivo-cierre.cjs', "ENT.sec('DATABASE_URL_APP')", 'ENT.DBURL'],
  [G, 'packages/db/migrations/0701_lo_que_nadie_acepto.sql', 'notif_templates', 'notif_plantillas'],
  // El depósito de un negocio que se fue, por motor.
  [G, L + 'citas-salidas.ts', '(!o.ido && aDom(o.det)', '(aDom(o.det)'],
  [G, L + 'citas-salidas.ts', 'o.ido ? "a_tiempo"', 'false ? "a_tiempo"'],
  ...['fiestas-reservas', 'noche-reservas', 'viajes', 'inscripciones', 'evento-privado'].map((f) => [G, `${L}${f}.ts`, 'await negocioSeFue(c, o.biz)', 'false']),
  // El plan de quien pide borrarse; la visita que nadie marcó: sin releer, sin plazo, lo empezado, otra llave, una visita gratis, cerrada como hecha.
  [G, PV, 'if (mia.ok && s.st === "paused" && !s.razon) return null;', ''],
  [G, L + 'planes.ts', "s.status <> 'cancelled' and s.pause_reason is distinct from 'cuenta'", "s.status = 'active'"],
  [G, L + 'planes.ts', ' and ${FIN_VISITA} < now() and negocio_se_fue(v.business_id)`, [id])).rows[0]', ' and ${FIN_VISITA} < now()`, [id])).rows[0]'],
  [G, L + 'planes.ts', ' and ${FIN_VISITA} < now() and negocio_se_fue(v.business_id)`, [id, como])', '`, [id, como])'],
  [G, L + 'planes.ts', 'if (!v.vence) return { que: "espera" };', ''],
  [G, L + 'planes.ts', 'if (v.empezo || x.que !== "duda"', 'if (x.que !== "duda"'],
  [G, L + 'planes.ts', 'idem: llaveVisita(x)', 'idem: `eb-${x.pid}`'],
  [G, L + 'planes.ts', 'when $2::boolean then least(s.next_charge_on,', 'when $2::boolean then greatest(s.next_charge_on,'],
  [G, L + 'planes.ts', '[x.sub, x.ultimo]', '[x.sub, true]'],
  [G, L + 'planes.ts', 'await fin("equipo");', ''],
  [G, L + 'planes.ts', "and not (v.details ? 'sinMarcarFin')", ''],
  [G, L + 'planes.ts', "and not v.repuesta and v.dia >= p.desde", 'and v.dia >= p.desde'],
  [G, L + 'planes.ts', "v.details ? 'repuestaPor' as repuesta", 'false as repuesta'],
  [G, L + 'planes.ts', '    if ((await cobroDeVisita(c, id))?.pid !== p.pid) return { que: "nada" };\n', ''],
  [G, L + 'planes.ts', "    await c.query(`select 1 from operations where id = $1::bigint for update`, [id]);\n    await c.query(`select 1 from plan_subscriptions s join payments x", "    await c.query(`select 1 from payments where id = $1::bigint for update`, [p.pid]);\n    await c.query(`select 1 from plan_subscriptions s join payments x"],
  [G, L + 'planes.ts', "v.details ? 'sinMarcarFin') and not negocio_se_fue(v.business_id)", "v.details ? 'sinMarcarFin')"],
  [G, L + 'planes.ts', 'r.hecha ? "hecha" : r.disputa ? "disputa" :', 'r.hecha ? "hecha" :'],
  [G, L + 'citas-salidas.ts', "        and not (coalesce(o.details->>'plan', '') <> '' and negocio_se_fue(o.business_id)) --", '        --'],
  // Subida 2, pantallas · Una operación que nace en una pantalla o en una flecha, el motivo fuera del equipo, la hoja con la política normal y los números sin permiso.
  [G, 'apps/web/app/admin/acciones-previo.ts', 'type EF =', 'export const suelta = (c: { query: (t: string) => unknown }) => c.query(`insert into operations (number) values (1)`);\ntype EF ='],
  [G, L + 'reservas.ts', 'export async function ', 'const suelta = (c: { query: (t: string) => unknown }) => c.query(`insert into operations (number) values (1)`);\nexport async function '],
  [G, 'apps/web/app/admin/acciones-colas.ts', '.textoParteEquipo(', '.textoOtro('],
  [G, L + 'pedidos.ts', 'const msg = textoParteFuera(e, "negocio");', 'const msg = textoParteFuera(e, "negocio"); void (await import("./partes-vivas")).textoParteEquipo;'],
  [G, L + 'noche-reservas.ts', 'ido: await negocioSeFue(db(), o.biz)', 'ido: false'],
  [G, 'apps/web/app/(app)/viaje/[num]/ViajeEstado.tsx', 'x.ido ? nm(alCancelarIdo(x.pago, dinero))\n    : ', ''],
  [G, 'apps/web/app/(app)/cita/[num]/Estado.tsx', ': c.ido ?', ': c.noshow ?'],
  [G, 'apps/web/app/admin/acciones-previo.ts', '  if (await esSuNegocio(db(), s.id, b.id)) return NO(E2);\n', ''],
  [G, 'apps/web/app/admin/N360.tsx', 'previo: () => previoNegocio(n.id, "suspended"), ', ''],
  // Revisión · El «no» que se ignora, la cola, el negocio del que se borra, las restas, los tramos, la renta con cobro en camino, confirmar a ciegas, y nacer o aceptar con otro nombre de la tabla.
  [G, 'apps/web/app/admin/acciones-previo.ts', 'if (await esSuNegocio(db(), s.id, b.id)) return NO(E2);', 'if (await esSuNegocio(db(), s.id, b.id)) void NO(E2);'],
  [G, 'apps/web/app/admin/acciones-previo.ts', ' || !colasVisibles(s).includes("cambio")', ''],
  [G, 'apps/web/app/admin/acciones-previo.ts', ', ...k.negocios, ...u.suyos', ', ...k.negocios'],
  [G, L + 'partes-cierre.ts', "from leg_charge_refunds r where r.charge_id = k.id and r.status = 'pending'", "from leg_charge_refunds r where r.charge_id = k.id and r.status = 'done'"],
  [G, L + 'partes-cierre.ts', "greatest(0, p.amount_cents - p.refunded_cents - coalesce((select sum(r.amount_cents) from refunds r where r.payment_id = p.id and r.status = 'pending'), 0))", 'greatest(0, p.amount_cents - p.refunded_cents)'],
  [G, L + 'partes-cierre.ts', 'where cae and not disputa and not tramo', 'where cae and not tramo'],
  [G, L + 'partes-cierre.ts', 'join leg_charges k on k.leg_id = l.id', 'join leg_charges k on false'],
  [G, L + 'partes-cierre.ts', "q.kind = 'renta' and q.ref_id = r.id::text and q.status = 'pending'", 'false'],
  [G, 'apps/web/app/admin/Colas.tsx', '(!!c.previo && !previo?.ok && !(c.sinPrevio && previo?.fallo)) ||', ''],
  [G, 'apps/web/app/admin/Colas.tsx', 'if (n) { setPrevio(n); setOtro(true); return; }', ''],
  [G, 'apps/web/app/admin/N360.tsx', 'previoNegocio(n.id, "closed"),', 'previoNegocio(n.id, "closed"), sinPrevio: true,'],
  [G, L + 'reservas.ts', 'export async function ', 'const suelta = (c: { query: (t: string) => unknown }) => c.query(`insert into public.operations (number) values (1)`);\nexport async function '],
  [G, L + 'reservas.ts', 'export async function ', 'const suelta = (c: { query: (t: string) => unknown }) => c.query(`insert into operations as o (number) values (1)`);\nexport async function '],
  [G, 'apps/web/app/admin/acciones-previo.ts', 'type EF =', "export const suelta = (c: { query: (t: string) => unknown }) => c.query(`update public.operations o set status = 'confirmed' where id = 1`);\ntype EF ="],
  // La hoja que dijo «no te cuesta nada» y el negocio que volvió, en las seis.
  ...['fiestas-reservas', 'noche-reservas', 'viajes', 'inscripciones', 'evento-privado'].map((f) => [G, `${L}${f}.ts`, 'if (vioIdo && !ido) return VOLVIO;', '']),
  [G, L + 'citas-flujo.ts', 'if (vioIdo && !o.ido) return VOLVIO;', ''],
  [G, L + 'viajes.ts', 'o.hours_to >= 24 || ido;', 'o.hours_to >= 24 || (await negocioSeFue(c, o.biz));'],
  [G, 'apps/web/app/(app)/noche/[num]/acciones.ts', ', vioIdo === true', ''],
  [G, 'apps/web/app/(app)/fiesta/[num]/FiestaEstado.tsx', ', que === "cancelar" && x.ido', ''],
  [G, L + 'admin-dinero.ts', 'pausasDe(negocio)', 'Promise.resolve([])'],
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
  informe(g, `${f.split('/').pop()}: ${a.trim().slice(0, 50)}`, r);
}
let limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== total || !limpio) process.exit(1);
