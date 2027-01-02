// Prueba al revés del guardián encargoConFecha (22 dic, Productos P-2: los encargos con fecha).
// Se inyecta el defecto, el guardián debe fallar con SU mensaje ([encargoConFecha]); se restaura.
const ENT = require('../lib/entorno.cjs'); // rutas del repo, salida y secretos de la corrida (nunca en el repo)
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'encargoConFecha';
const E = 'apps/web/lib/encargos.ts', F = 'apps/web/lib/fotos-privadas.ts', B = 'apps/web/lib/barrido.ts', U = 'apps/web/lib/datos/purgar.ts', M = 'packages/db/migrations/0543_encargos_con_fecha.sql', MD = 'packages/db/mapa-de-datos.json';
const PD = 'apps/web/lib/pedir.ts', PS = 'apps/web/lib/pedidos.ts', CI = 'apps/web/lib/encargos-ciclo.ts', CN = 'apps/web/lib/pedido-cancelar.ts', AP = 'apps/web/app/panel/acciones-pedidos.ts', AE = 'apps/web/app/panel/acciones-encargos.ts', M4 = 'packages/db/migrations/0544_encargos_avisos.sql';
const PA = 'apps/web/app/panel/acciones-apartados.ts', MV = 'packages/db/migrations/0551_encargo_vivo_con_fecha.sql';
const NE = 'apps/web/lib/encargo-no-entregado.ts', NC = 'apps/web/lib/encargo-no-entregado-comun.ts', NA = 'apps/web/lib/nadie-abre.ts', MC = 'apps/web/lib/mercado.ts', AM = 'apps/web/app/panel/acciones-mercado.ts', AP2 = 'apps/web/app/panel/acciones-pedidos.ts', AC2 = 'apps/web/lib/ayuda-cita.ts';
const RC = 'apps/web/lib/reparto-comun.ts', RP = 'apps/web/lib/repartidor.ts', RO = 'apps/web/lib/repartidor-ofertas.ts', RA = 'apps/web/lib/repartidor-auto.ts', RT = 'apps/web/lib/ruta.ts', AY = 'apps/web/lib/ayuda.ts', RS = 'apps/web/lib/resenas.ts', MS = 'packages/db/migrations/0552_encargos_entrega.sql';
const TA = 'apps/web/lib/apartados.ts', TE = 'apps/web/lib/apartados-encargo.ts', TP = 'apps/web/lib/encargos-panel.ts', CO = 'apps/web/app/admin/Colas.tsx', M9 = 'packages/db/migrations/0549_encargos_tiendas_codigo.sql';
const MA = require('../lib/ultima-fn.cjs').archivoUltimaFn('operation_encargos_antes'); // la 1390 (F-1) volvió a definirla
const casos = [
  // El cobro y los plazos: un anticipo; cambiar lo guardado; contestar más tarde de lo que dura la retención.
  [G, M, 'check (cobro_pct = 100)', 'check (cobro_pct between 1 and 100)'],
  [G, MA, 'new.modo, new.cobro_pct, new.clase) is distinct from', 'new.modo, new.clase) is distinct from'],
  [G, E, 'Math.min(24, x.responderH)', 'x.responderH'],
  [G, E, '${PLAZO_HORAS("$6::text", "$5", "p.prep")} as resp', '${PLAZO_HORAS("$6::text", "$5", "null::timestamptz")} as resp'],
  // Cancelar: sin candado, el de otro, sin mirar el plazo, fuera de la transacción, otra llave, sin releer; el barrido repite, toca otros pedidos o no corre.
  [G, E, 'where e.operation_id = o.id) for update of o`', 'where e.operation_id = o.id)`'],
  [G, E, 'o.user_id = $2::uuid and exists (select 1 from operation_encargos e where e.operation_id = o.id) for update', '$2::uuid is not null and exists (select 1 from operation_encargos e where e.operation_id = o.id) for update'],
  [G, E, 'if (!p?.puede) return', 'if (!p) return'],
  [G, E, 'clock_timestamp() < e.cancel_until', 'true'],
  [G, E, 'motivo: MOTIVO, por: "policy", actorId: userId });', 'motivo: MOTIVO, por: "policy", actorId: userId, seQueda: 500 });'],
  [G, E, 'await deber(c, { opId, idem: llave,', 'await deber(c, { opId, idem: `otra-${opId}`,'],
  [G, E, 'const llave = `ccx-${opId}`;', 'const llave = `ccx-${opId}-${Date.now()}`;'],
  [G, E, 'const d: DevCancelar = L[0] ??', 'const d: DevCancelar = { e: "liberada", monto: 0 } ??'],
  [G, E, "in ('ccx-' || o.id, 'pcx-' || o.id)", "in ('ccx-' || o.id)"],
  [G, E, "\n        and cobro_queda(p.id) > 0", ''],
  [G, B, '(await import("./encargos")).barrerEncargosSinDevolver()', '0'],
  // El cupo: contar sin candado (motor y base), un candado que se suelta antes, no mirar lleno ni la hora.
  [G, E, 'await c.query(`select encargo_candado($1, $2::date)`, [x.negocio, x.fecha]);', ''],
  [G, MA, 'perform encargo_candado(new.business_id, new.fecha);', ''],
  [G, M, 'pg_advisory_xact_lock(', 'pg_try_advisory_lock('],
  [G, E, 'if (d?.lleno) return no(', 'if (false) return no('],
  [G, E, 'if (!d || !d.horas.includes(x.hora)) return no(', 'if (!d) return no('],
  // Quién ve el texto y la foto: el equipo por la base, por el panel o por la ruta; otro negocio; la foto para siempre; la foto de otra persona.
  [G, M, "using (coalesce((select acceso_texto()) like 'sistema:%', false)", 'using (coalesce((select acceso_ve_todo()), false)'],
  [G, M, 'alter table operation_line_encargo force row level security;', ''],
  [G, E, 'if (neg && soloLectura()) return [];', ''],
  [G, E, 'then o.business_id = $2 else', 'then true else'],
  [G, E, 'select not $3::boolean or encargo_foto_negocio(o.id) as ve', 'select true or $3::boolean as ve'],
  [G, MV, "<= now() - interval '30 days'", "<= now() - interval '3000 days'"],
  // Revisión de P-2: cancelar lo cobrado sin «Cobros»; un encargo sin cerrar vivo para siempre (la foto y la cuenta borrada); la foto de daño de una renta.
  [G, PA, 'if ((a.que === "cancelarEncargo" || a.que === "cancelarPlan") &&', 'if (a.que === "cancelarPlan" &&'],
  [G, 'packages/db/migrations/0556_lo_vivo_con_tope.sql', "and e.fecha >= (now() - interval '30 days')::date", ''],
  [G, MV, "then e.fecha < (now() - interval '30 days')::date", 'then false'],
  [G, E, 'and not exists (select 1 from rentals r where r.damage_photo = media.id or r.said_photo = media.id)', ''],
  [G, F, 'case when encargo_foto_negocio(o.id) then o.business_id end', 'o.business_id'],
  [G, F, 'case when not exists (select 1 from operation_encargos e where e.operation_id = o.id) then o.id end', 'o.id'],
  [G, E, "uploaded_by = $2::uuid and owner_kind = 'user' and private and status = 'visible' and purged_at is null and url", "$2::uuid is not null and owner_kind = 'user' and private and status = 'visible' and purged_at is null and url"],
  [G, M, "and m.status = 'visible' and m.uploaded_by = o.user_id)", "and m.status = 'visible')"],
  // La cuenta borrada: se vacía lo que el negocio está haciendo, o no se vacía nunca. Alcohol por encargo.
  [G, M, "if current_setting('tl.purga', true) = 'si' and encargo_vivo(old.operation_id) then return null; end if;", ''],
  [G, U, "\n        and not (x.owner_kind = 'line' and exists (select 1 from operation_line_encargo_fotos_vivas(x.id)))", ''],
  [G, MD, '"set": { "texto": "null", "media_id": "null" }', '"set": { "media_id": "null" }'],
  [G, M, 'if alc then raise exception', 'if false then raise exception'],
  [G, E, 'if (x.alcohol) return no(', 'if (false) return no('],
  // Pieza 2 (Comida) · Entra «para hoy»; sin reservar antes de retener; efectivo apagado; se acepta solo; toca el inventario.
  [G, PD, 'const deEncargo = !!p.encargo || !!(await', 'const deEncargo = !!p.encargo && !!(await'],
  [G, PD, 'await reservarEncargo(c,', 'await reservarDespues(c,'],
  [G, PD, 'if (E) await guardarEncargo(c,', 'if (E) await guardarLuego(c,'],
  [G, PD, 'if (!conTarjeta && !E.efectivo)', 'if (false)'],
  [G, PD, ': !E && solo.auto', ': solo.auto'],
  [G, PD, 'if (deHoy) for (const [id, q] of cuenta)', 'for (const [id, q] of cuenta)'],
  // A la cocina hoy; «Listo» o «Entregado» antes de su día; aceptado sin cobro; cancelar por el camino de siempre; inventario de más; copiar sin personalizar.
  [G, PS, '${o.enc ? "accepted" : "preparing"}', 'preparing'],
  [G, PS, 'if (o.enc && paso === "listo" && !o.enc.listo) return', 'if (false) return'],
  [G, PS, 'if (o.enc && paso === "entregado" && !o.enc.dia) return', 'if (false) return'],
  [G, PS, 'if (e === "rechazada") return { ok: false', 'if (false) return { ok: false'],
  [G, PS, '.cancelarEncargoCliente(userId, numero', '.otraCancelacion(userId, numero'],
  [G, PS, 'if ((await c.query(`select 1 from operation_encargos where operation_id = $1::bigint`, [opId])).rowCount) return;', ''],
  [G, PS, 'and not ${POR_ENCARGO} order by l.id`', 'order by l.id`'],
  // El cobro: deshacer sin respuesta clara o ya cobrado; dos veces a la cocina; el barrido apagado; lo personal en un aviso.
  [G, CI, 'if (r && !r.ok && TARJETA_NO.has(r.codigo))', 'if (r && !r.ok)'],
  [G, CI, 'const r = enPie ? await cobrarOperacion(opId) : null;', 'const r = await cobrarOperacion(opId);'],
  [G, CI, '"card_declined", "insufficient_funds"', '"apagado", "card_declined", "insufficient_funds"'],
  [G, PS, 'if (o.enc && paso === "entregado" && await', 'if (false && await'],
  [G, CI, 'if (p?.st !== "held") return false;', ''],
  [G, CI, "and o.stage = 'accepted'", ''],
  [G, M4, 'hizo el encargo #{num}', 'hizo el encargo #{num} ({texto})'],
  [G, B, '(await import("./encargos-ciclo")).barrerEncargos()', '0'],
  // El negocio: cancela sin mirar si resultó cobrado; devuelve todo uno vivo; guarda sin permiso o con más datos de la cuenta.
  [G, CN, 'if (o.encargo && y.st === "held") return', 'if (false) return'],
  [G, AP, 'if (p.vivo && cents >= p.queda) return no(', 'if (false) return no('],
  [G, AE, 'accesoPanel(id, "cat")', 'accesoPanel(id, "ord")'],
  [G, AE, 'if (C.length > CAMPOS_MAX) return no(', 'if (false) return no('],
  // Pieza 4 (Tiendas) · Entra por el camino de siempre; retiene antes de reservar o sin mirar la clave; no suelta; otro total; alcohol; toca existencias.
  [G, TA, 'if (porEncargo) {', 'if (false) {'],
  [G, TA, 'if (f?.encargo) return', 'if (false) return'],
  [G, TE, "await c.query(`select pg_advisory_xact_lock(hashtextextended('encargar:' || $1::text, 0))`, [userId]);", ''],
  [G, TE, 'await reservarEncargo(c,', 'await reservarDespues(c,'],
  [G, TE, '      await gd.tomar(suya);\n', ''],
  [G, TE, 'if (!vio.vale) return { ok: false, msg: vio.msg, cambio: true };', ''],
  [G, TE, ' and age_min = 0 and not ${esAlcoholSql("items")}', ''],
  // Contesta sin candado; aceptado sin cobro; entregado otro día, sin cobrar, sin código, sin tope de intentos o con identificación antes de su hora.
  [G, TE, '${ES_ENCARGO} for update of o`', '${ES_ENCARGO}`'],
  [G, TE, 'if (e === "rechazada") return no(', 'if (false) return no('],
  [G, TE, 'if (!o.dia) return no(', 'if (false) return no('],
  [G, TE, 'if (pg?.st === "held") return no(', 'if (false) return no('],
  [G, TE, 'if (codigo !== k.cliente)', 'if (false)'],
  [G, TE, 'if (!k || k.n >= max) return', 'if (!k) return'],
  [G, TE, 'if (!o.hora) return no(', 'if (false) return no('],
  // La tienda cancela el de otra o con otra llave; los barridos lo vencen, lo cobran o lo dejan con el dinero; sin código; entregar sin cobrar en la agenda.
  [G, E, 'o.number = $1 and o.business_id = $2 and exists (select 1 from operation_encargos e where e.operation_id = o.id) for update of o', 'o.number = $1 and $2::text is not null and exists (select 1 from operation_encargos e where e.operation_id = o.id) for update of o'],
  [G, E, 'idem: `ccx-${id}`, motivo: { es: `${x.equipo', 'idem: `ncx-${id}`, motivo: { es: `${x.equipo'],
  [G, TA, "o.stage is distinct from 'on_the_way' and not exists (select 1 from operation_encargos e where e.operation_id = o.id)", "o.stage is distinct from 'on_the_way'"],
  [G, TA, 'if (x.enc) { await (await import("./apartados-encargo")).soltarSinRespuesta(x.op); return; }', ''],
  [G, TA, "p.status = 'held' and not exists (select 1 from operation_encargos e where e.operation_id = o.id)", "p.status = 'held'"],
  [G, TA, 'if (x.enc) { await (await import("./encargos")).devolverEncargo(x.op, null); return; }', ''],
  [G, TA, 'if (x.encargo) return (await import("./apartados-encargo")).encargoNegocio(', 'if (false) return (await import("./apartados-encargo")).encargoNegocio('],
  [G, M9, "new.details->>'como' = 'encargo' and new.pay_mode = 'app' and new.status = 'confirmed'", "new.details->>'como' = 'encargo' and new.pay_mode = 'app'"],
  [G, TP, ' && !(x.apt && x.pst === "held")', ''],
  // P-2b (entrega) · Tiendas con entrega; un producto que no se entrega; con cualquiera; en efectivo; en la puerta; con la regla de DoorDash.
  [G, E, 'if (modo !== "pickup" && !ent) return no(', 'if (false) return no('],
  [G, E, 'if (!x.canal) return no(', 'if (false) return no('],
  [G, PD, 'b.who !== "team" || !b.pay_card', '!b.pay_card'],
  [G, PD, "<> 'always' and", "<> 'nunca' and"],
  [G, PD, '(modo === "delivery" ? await sinEntregaEncargo(c, b) : null)', 'null'],
  [G, PD, 'if (!conTarjeta && modo === "delivery")', 'if (false)'],
  [G, PD, 'p.entrega.drop === "puerta") { await', 'false) { await'],
  [G, PD, 'let R0 = E ? null : await', 'let R0 = await'],
  // Sale antes de su día o sin «Listo»: la regla, y cada sitio que la usa; el cobro al ofrecer, tomar y asignar.
  [G, RC, " and (clock_timestamp() at time zone ec.timezone)::date >= ee.fecha", ''],
  [G, RC, "in ('ready', 'on_the_way')", "in ('accepted', 'ready', 'on_the_way')"],
  [G, RP, " and o.status = 'confirmed' and ${encargoEnSuDiaSql(\"o\")}) as activos", " and o.status = 'confirmed') as activos"],
  [G, RO, ' and ${encargoEnSuDiaSql("o")}\n', '\n'],
  [G, RA, ' and ${encargoEnSuDiaSql("o")}', ''],
  [G, RT, ' and ${encargoEnSuDiaSql("o")}', ''],
  [G, RO, 'if (sale) return { ok: false, msg: sale };', ''],
  [G, RP, 'if (sale) return { ok: false, msg: sale } as const;', ''],
  // Los pasos: el repartidor o el panel sin las puertas; sin código ni foto.
  [G, RP, 'if (o.enc && paso !== "llegue") {', 'if (false) {'],
  [G, RP, 'if (o.enc && !probada) return', 'if (false) return'],
  [G, PS, 'if (o.enc && o.mode === "delivery" && (paso === "encamino" || paso === "entregado")) {', 'if (false) {'],
  // La dirección antes de aceptar: en el pedido y en la agenda.
  [G, PS, 'o.details?.to?.street && !recorta ?', 'o.details?.to?.street ?'],
  [G, PS, 'case when ${VT} then u.phone end as phone', 'u.phone'],
  [G, TP, "o.details->'to'->>'zip' as zip", "o.details->'to'->>'street' as zip"],
  // La base: sin día, sin «Listo», sin cobro, sin prueba, en efectivo, en la puerta, la cuenta borrada.
  [G, MS, "::date < e.fecha then 'dia'", "::date < e.fecha - 30 then 'dia'"],
  [G, MS, "not in ('ready', 'on_the_way') then 'listo'", "not in ('accepted', 'ready', 'on_the_way') then 'listo'"],
  [G, MS, "p.status in ('captured', 'partially_refunded')", "p.status in ('held', 'captured', 'partially_refunded')"],
  [G, 'packages/db/migrations/0858_dd_decidido.sql', 'if m is not null then raise exception', 'if false then raise exception'],
  [G, 'packages/db/migrations/0858_dd_decidido.sql', "if new.status = 'done' and not exists (", "if false and not exists ("],
  [G, MS, "and o.pay_mode = 'app' ", ''],
  [G, MS, "'drop', '') = 'mano'", "'drop', '') <> ''"],
  [G, MS, "if current_setting('tl.purga', true) = 'si' and encargo_vivo(old.id) then return null; end if;", ''],
  // La ayuda y la reseña.
  [G, AY, 'if (wants === "reponer" && o.encargo) return no(', 'if (false) return no('],
  [G, AY, 'if (h.enc) return no(', 'if (false) return no('],
  [G, AY, 'o.nollego && reason === "nollego"', 'o.nollego'],
  // La foto de lo que llegó mal: en cualquier pedido, ajena, usada, sin candado, a medias; el negocio y el equipo de más; avisos, repartidor, Colas y purga.
  [G, AY, '!o.encargo || !CON_FOTO.includes(reason)', '!CON_FOTO.includes(reason)'],
  [G, AY, "uploaded_by = $2::uuid and owner_kind = 'user' and private", "$2::uuid is not null and owner_kind = 'user' and private"],
  [G, AY, "uploaded_by = $2::uuid and owner_kind = 'user' and private", 'uploaded_by = $2::uuid and private'],
  [G, AY, 'r.said_photo = media.id) for update`', 'r.said_photo = media.id)`'],
  [G, AY, 'if (!m.rowCount) throw new Error("ayuda', 'if (false) throw new Error("ayuda'],
  [G, AY, 'case when not $3::boolean and ${FOTO_AYUDA_NEGOCIO} then', 'case when $3::boolean is not null then'],
  [G, F, 'case when ${FOTO_AYUDA_NEGOCIO} and ${AYUDA_DE_HOY()} then h.business_id end', 'h.business_id'],
  [G, F, "h.reply_at end, now()) > now() - interval '30 days'", "h.reply_at end, now()) > now() - interval '300 days'"],
  [G, AY, 'h.number as hnum, b.name as negocio', 'h.number as hnum, ${FOTO()} as adjunta, b.name as negocio'],
  [G, RP, 'const encargo = franjaRep(x.enc_franja)', 'const _p = "leerPersonalizado"; const encargo = franjaRep(x.enc_franja)'],
  [G, CO, 'h.encargo ? E2("Hablamos', 'false ? E2("Hablamos'],
  [G, MD, "'com_post', 'help', 'support'", "'com_post', 'support'"],
  [G, RS, 'then o.scheduled_at + interval', 'then o.sent_at + interval'],
  // «No se pudo entregar»: de más, de menos, sin candado o al revés, antes de su franja, sin mirar el monto ni la disputa, otra llave, sin anotar, sin quién lo
  // dice, el barrido que devuelve el resto y sin permiso.
  [G, NC, 'queda - x.envio - x.propina', 'queda - x.envio'],
  [G, NC, 'm === "enc_no_llevado" ? queda', 'm === "enc_no_llevado" ? x.cobrado'],
  [G, NE, 'y.devuelto += q.devuelto;', 'y.devuelto += p.ref;'],
  [G, NE, 'const p = await cuentaDe(c, o0.id, true);', 'const p = await cuentaDe(c, o0.id, false);'],
  [G, NE, 'from operations o where o.id = $1::bigint for update of o`', 'from operations o where o.id = $1::bigint`'],
  [G, NE, 'if (m === "enc_nadie" && !o.empezo) return no(', 'if (false) return no('],
  [G, NE, 'if (Number(x.visto) !== monto) return', 'if (false) return'],
  [G, NE, 'from disputes where payment_id', 'from refunds where payment_id'],
  [G, NE, '`pcx-${op}`', '`nent-${op}-${Date.now()}`'],
  [G, NE, 'if (!an.ok) throw new Alto(an.msg);', 'if (!an.ok) return null;'],
  [G, NE, 'Lo dice ${q', 'Cerrado ${q'],
  [G, E, "        and coalesce(o.cancel_reason, '') not in ${NO_ENTREGA_SQL}\n", ''],
  [G, AP2, 'if (a.kind !== "owner" && !a.partes.includes("all") && !a.partes.includes("pay")) return no("Cerrar un encargo', 'if (false) return no("Cerrar un encargo'],
  // A-1 · Lo que no es un encargo: devolver o cobrar de más, sin pruebas (o las de otro), Tiendas, alcohol, DoorDash, el candado de lo de más y los permisos.
  [G, NC, 'if (m === "enc_nadie" && regla === "normal") return 0;', ''],
  [G, NC, 'ESPERA_NADIE_MIN = 5', 'ESPERA_NADIE_MIN = 0'],
  [G, NE, 'if (pruebas.faltan.length)', 'if (false)'],
  [G, NE, 'if (o0.kind === "hold") return no(', 'if (false) return no('],
  [G, NE, 'if (o.alcohol) return no(', 'if (false) return no('],
  [G, NE, ' or dd.picked_up_at is not null', ''],
  [G, NE, "where operation_id = $1::bigint and kind in ('full', 'extra') order by payments.id for update", "where operation_id = $1::bigint and kind = 'full' order by payments.id for update"],
  [G, NE, 'const deLoCobrado = Math.min(monto, Math.max(0, p.cobrado - p.devuelto));', 'const deLoCobrado = monto;'],
  [G, NE, 'if (z.m !== "enc_no_llevado" ||', 'if ('],
  [G, NA, "e.actor_id = r.uid::text and e.at >= r.desde", 'e.at >= r.desde'],
  [G, NA, 'k.caller_user = l.uid and k.created_at >= l.at', 'k.caller_user = l.uid'],
  [G, NA, "m.uploaded_by = l.uid and m.private and m.status = 'visible'", "m.private and m.status = 'visible'"],
  [G, MC, 'nadie ? soloElViaje(T0, o.viaje) : T0', 'T0'],
  [G, MC, 'let queda = NADIE_ABRIO(o) ? o.viaje : 0;', 'let queda = 0;'],
  [G, AM, 'if (a.kind !== "owner" && !a.partes.includes("all") && !a.partes.includes("pay")) return { ok: false, mensaje: { es: "Cerrar un pedido', 'if (false) return { ok: false, mensaje: { es: "Cerrar un pedido'],
  // La foto de la ayuda a su plazo.
  [G, AC2, " or (m.url = '/api/medios/privada/' || m.id::text and ${AYUDA_DE_ENCARGO})", ''],
  [G, AC2, "'/api/medios/privada/' || m.id::text and ${AYUDA_DE_ENCARGO})", "'/api/medios/privada/' || m.id::text)"],
  [G, AC2, "d.status in ('needs_response', 'under_review')", "d.status in ('needs_response')"],
  [G, AC2, "ec.operation_id = h.operation_id and oc.kind = 'order'", 'ec.operation_id = h.operation_id'],
  [G, AC2, 'if (!llave || (await fotoAyudaEnUso(m.id, m.url))) return;', 'if (!llave) return;'],
  [G, AC2, 'where l.media_id = $1::uuid', 'where false and $1::uuid is null'],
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
