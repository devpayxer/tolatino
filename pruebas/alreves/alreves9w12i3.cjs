// Prueba al revés de compartirConTope, compartirEnseniaPoco, linkValidaAntesDeContar, direccionCompletaConAuditoria, llamadaNegocioConPanel y
// ajusteConSegundaFirma (9w-12i3: seguridad de links, llamadas y saldos; revisión de seguridad 9w-12, B2, B3, B4, B7 y B9). Se inyecta cada defecto, el
// guardián debe fallar con SU mensaje; se restaura. Los dos controles (un cambio inocente) NO deben hacerlo fallar.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
const RE = 'apps/web/lib/reparto-envios.ts', EL = 'apps/web/app/envio/[token]/EnvioLink.tsx', LK = 'apps/web/app/envio/[token]/acciones.ts', LL = 'apps/web/lib/llamada.ts',
  RT = 'apps/web/app/api/llamada/route.ts', RD = 'apps/web/lib/repartidor-dinero.ts', MIG = 'packages/db/migrations/0292_links_y_ajustes_con_tope.sql', QES = require('../lib/ultima-fn.cjs').archivoUltimaFn('llamada_quien_es'), MC = 'apps/web/lib/mandao-cliente.ts';
// [guardián, archivo, texto, defecto, qué es, debe caer]
const casos = [
  // B2 · «Compartir» con tope.
  ['compartirConTope', RE, '      if (f.n >= f.tope) return no(', '      if (false) return no(', '«Compartir» no mira el tope', true],
  ['compartirConTope', RE, "and role = 'follow' and created_at > now() - interval '24 hours'`, [s.op])).rows[0]!;", "and role = 'follow' and created_at > now() - interval '24 days'`, [s.op])).rows[0]!;", 'cuenta otra ventana que 24 horas', true],
  ['compartirConTope', RE, "        where o.number = $1 and (case when $4::text is null then s.business_id is null and s.requested_by = $2::uuid else s.business_id = $4 end) for update of s`,", "        where o.number = $1 and (case when $4::text is null then s.business_id is null and s.requested_by = $2::uuid else s.business_id = $4 end)`,", 'dos toques a la vez cuentan lo mismo (sin el envío bloqueado)', true],
  ['compartirConTope', RE, '    [/^envio: tope de links para seguir/,', '    [/^envio: otro tope/,', 'lo que dice la base sale sin palabras', true],
  ['compartirConTope', MIG, "  if n >= cfg_int('envio_compartir_dia') then raise exception 'envio: tope de links para seguir'; end if;\n", '', 'la base deja nacer el link con el tope lleno', true],
  ['compartirConTope', MIG, "  perform pg_advisory_xact_lock(hashtextextended('envio-seguir:' || new.operation_id::text, 0));\n", '', 'la base sin el candado del envío', true],
  ['compartirConTope', MIG, "create trigger shipment_links_seguir_cupo before insert on shipment_links", "create trigger shipment_links_seguir_cupo after update on shipment_links", 'el trigger no corre al nacer el link', true],
  ['compartirConTope', MIG, "('envio_compartir_dia', 1, 30, 10,", "('envio_compartir_dia', 1, 100000, 10,", 'el tope de Configuración sin límite', true],
  // B7 · El link de «Compartir» enseña poco; y sus palabras.
  ['compartirEnseniaPoco', RE, '  if (papel === "follow") return vistaSeguir(c, linkId);\n', '', 'el link de «Compartir» sale por la vista completa', true],
  ['compartirEnseniaPoco', RE, "      where k.id = $1::bigint and k.role <> 'follow'`, [linkId])).rows[0] ?? null;", "      where k.id = $1::bigint`, [linkId])).rows[0] ?? null;", 'la consulta de siempre sirve a «follow»', true],
  ['compartirEnseniaPoco', RE, "            '' as paga, null::jsonb as cobro, o.status as estado,", "            '' as paga, case when s.charge_cents > 0 then jsonb_build_object('cents', s.charge_cents, 'rotulo', s.charge_label) end as cobro, o.status as estado,", 'el link de «Compartir» enseña el cobro', true],
  ['compartirEnseniaPoco', RE, "    `select '' as numero, s.service as servicio, s.type as tipo, s.back as vuelta, '' as que,", "    `select o.number as numero, s.service as servicio, s.type as tipo, s.back as vuelta, s.what as que,", 'enseña qué va y el número', true],
  ['compartirEnseniaPoco', RE, "  else (select jsonb_build_object('quien', case p.role when 'requester' then 'tu' when 'origin' then 'origen' else 'otra' end, 'nombre', null, 'calle', null, 'completa', null)", "  else (select jsonb_build_object('quien', case p.role when 'requester' then 'tu' when 'origin' then 'origen' else 'otra' end, 'nombre', null, 'calle', ${CALLE(\"p.street\")}, 'completa', null)", 'enseña la calle de una parte', true],
  ['compartirEnseniaPoco', RE, "    'codigo', null, 'precioCents', null, 'millas', null,", "    'codigo', null, 'precioCents', null, 'millas', null, 'x', (select k.code from delivery_leg_codes k where k.leg_id = l.id),", 'enseña el código de quien recibe', true],
  ['compartirEnseniaPoco', RE, "${CORTO(\"coalesce(dp.display_name, d.display_name)\")}, 'vehiculo', null)", "${CORTO(\"coalesce(dp.display_name, d.display_name)\")}, 'vehiculo', dp.vehicle_model)", 'enseña el carro del repartidor', true],
  ['compartirEnseniaPoco', EL, '  const mio = (l: typeof tramo.recogida) => !sigo && (', '  const mio = (l: typeof tramo.recogida) => (', 'quien solo sigue cuenta como quien recibe', true],
  ['compartirEnseniaPoco', EL, '  const [titulo, sub] = (sigo ? SIGUE[e] : T[e])', '  const [titulo, sub] = (T[e])', 'quien solo sigue lee «sale para tu casa»', true],
  ['compartirEnseniaPoco', EL, 'E2("Después lo lleva a la entrega.", "Then takes it to the drop-off.")', 'E2("Después sale para tu casa.", "Then it heads to your place.")', '«tu casa» en las palabras de quien solo sigue', true],
  ['compartirEnseniaPoco', EL, '  const filas = sigo ? [["clock", E2("Cuándo", "When"), cuandoVa]] :', '  const filas = sigo ? [["clock", E2("Cuándo", "When"), cuandoVa], ["bag", E2("Qué va", "What\'s inside"), v.que]] :', 'a quien solo sigue le sale «Qué va»', true],
  // El tope de «Confirmar» cuenta solo links vivos.
  // 9w-12j3 · El «no es suyo» de lkConfirmar suma además el intento fallido de su conexión (lib/link-ip.ts): el mismo defecto con la línea de hoy.
  ['linkValidaAntesDeContar', LK, '  if ((await mirarLink(String(token), disp)) !== "suyo") { await conexionFallo(ip); return FIN; }\n  if (!(await dentroDelTope(', '  if (!(await dentroDelTope(', 'un token inventado cuenta en el tope', true],
  ['linkValidaAntesDeContar', LK, '  if ((await mirarLink(String(token), disp)) !== "suyo") { await conexionFallo(ip); return FIN; }\n  if (!(await dentroDelTope("link_confirmar", `link:${token}`, CONFIRMAR_MIN))) return no("Muchos intentos seguidos. Espera un minuto.", "Too many tries in a row. Wait a minute.");\n',
    '  if (!(await dentroDelTope("link_confirmar", `link:${token}`, CONFIRMAR_MIN))) return no("Muchos intentos seguidos. Espera un minuto.", "Too many tries in a row. Wait a minute.");\n  if ((await mirarLink(String(token), disp)) !== "suyo") { await conexionFallo(ip); return FIN; }\n', 'cuenta antes de validar', true],
  // B4 · La dirección completa de nadie sin auditoría.
  ['direccionCompletaConAuditoria', RE, '            ${TRAMOS("false", "false", "true")} as tramos,', '            ${TRAMOS("true", "false", "true")} as tramos,', 'envioAdmin vuelve a dar las direcciones completas', true],
  ['direccionCompletaConAuditoria', RE, '            ${TRAMOS("false", "false", "true")} as tramos,', '            ${TRAMOS("s.city_id is not null", "false", "true")} as tramos,', 'el equipo ve la dirección completa con otra condición, sin auditoría', true],
  ['direccionCompletaConAuditoria', MC, 'import { cambiarRepeticion,', 'export const sembrado = () => `${LUGAR("l.pickup_kind", "l.pickup_party_id", "true")}`;\nimport { cambiarRepeticion,', 'otro archivo arma un lugar con la dirección completa', true],
  ['direccionCompletaConAuditoria', RE, '            ${TRAMOS("false", "false", "true")} as tramos,', '            ${TRAMOS("false", "true", "true")} as tramos,', 'control: el código no es la dirección', false],
  // B3 · Del negocio llama quien lleva su panel.
  ['llamadaNegocioConPanel', LL, "equipo_hoy_puede(s.business_id, $2::uuid, array['ord', 'dlv']) as neg", "equipo_hoy_puede(s.business_id, $2::uuid, array['ord', 'dlv', 'msg', 'cat', 'page', 'evt', 'pay']) as neg", 'papelDe deja llamar a cualquier miembro activo', true],
  ['llamadaNegocioConPanel', QES, "equipo_hoy_puede(s.business_id, p_user, array['ord', 'dlv'])", "exists (select 1 from business_members m where m.business_id = s.business_id and m.user_id = p_user and m.status = 'active')", 'la base deja llamar a cualquier miembro activo', true],
  ['llamadaNegocioConPanel', QES, "equipo_hoy_puede(s.business_id, p_user, array['ord', 'dlv'])", "equipo_hoy_puede(s.business_id, p_user, array['ord', 'dlv', 'msg'])", 'la base deja llamar con solo «Mensajes»', true],
  ['llamadaNegocioConPanel', RT, '  const a = (await accesoPanel(negocio, "ord")) ?? (await accesoPanel(negocio, "dlv"));', '  const a = await accesoPanel(negocio);', 'la ruta acepta a cualquier miembro', true],
  ['llamadaNegocioConPanel', RT, '  return a && a.yo.id === yoId ? a.negocio.id : false;', '  return a ? a.negocio.id : false;', 'la ruta no compara la sesión', true],
  ['llamadaNegocioConPanel', RT, '  const r = await pedirLlamada({ userId: me.id, negocio }, ', '  const r = await pedirLlamada({ userId: me.id, negocio: typeof b?.negocio === "string" ? b.negocio : null }, ', 'el POST pasa el negocio que mandó el cliente', true],
  ['llamadaNegocioConPanel', RT, '  if (negocio === false) return NextResponse.json({ ok: true, a: [] });\n', '', 'el GET sigue sin el panel', true],
  // B9 · Ajustes con tope y segunda firma.
  ['ajusteConSegundaFirma', RD, '        await c.query(`select pg_advisory_xact_lock(hashtextextended($1, 0))`, [LLAVE_AJUSTE_EQUIPO(s.id)]);\n', '', 'dos ajustes a la vez pasan el tope (sin candado)', true],
  ['ajusteConSegundaFirma', RD, '        if (!t.repetido && t.usado + x.centavos > t.tope) {', '        if (false) {', 'el ajuste no mira el tope del día', true],
  ['ajusteConSegundaFirma', MIG, "and created_at > now() - interval '24 hours' and idempotency_key not like 'aprobado:%'\n", "and created_at > now() - interval '24 hours'\n", 'los aprobados por otra persona cuentan en el tope de quien pidió', true],
  ['ajusteConSegundaFirma', MIG, '  usado := ajuste_equipo_usado(new.created_by);\n', '  usado := 0;\n', 'el libro no cuenta lo ya sumado', true],
  ['ajusteConSegundaFirma', RD, '          `select ajuste_equipo_usado($1::uuid)::int as usado,', '          `select 0 as usado,', 'el servidor no cuenta lo ya sumado', true],
  ['ajusteConSegundaFirma', RD, '      if (await esSuPersona(c, s.id, p.pidio)) return "propio" as const;\n', '', 'quien pidió el ajuste lo aprueba', true],
  ['ajusteConSegundaFirma', RD, '      if (await esSuPersona(c, s.id, p.u)) return "suyo" as const;\n', '', 'alguien aprueba un ajuste a su propia cuenta', true],
  ['ajusteConSegundaFirma', RD, "export const LLAVE_AJUSTE_EQUIPO = (persona: string) => `ajuste-equipo:${persona}`;", "export const LLAVE_AJUSTE_EQUIPO = (persona: string) => `ajuste:${persona}`;", 'el candado de la app no es el de la base', true],
  ['ajusteConSegundaFirma', MIG, "  if usado + new.amount_cents > cfg_int('reparto_ajuste_dia_cents') then raise exception 'ajuste: pasa el tope del día'; end if;\n", '', 'la base deja pasar el tope', true],
  ['ajusteConSegundaFirma', MIG, '       or r.decided_by is distinct from new.created_by or r.decided_by = r.requested_by then', '       then', 'la base acepta un aprobado sin otra persona', true],
  ['ajusteConSegundaFirma', MIG, '  constraint driver_adjust_requests_otra_persona check (decided_by is null or decided_by <> requested_by),\n', '', 'el pedido sin «otra persona»', true],
  ['ajusteConSegundaFirma', MIG, "('reparto_ajuste_dia_cents', 0, 500000, 20000,", "('reparto_ajuste_dia_cents', 0, 99999999, 20000,", 'el tope de Configuración sin límite', true],
  ['ajusteConSegundaFirma', MIG, '  if exists (select 1 from driver_ledger where idempotency_key = new.idempotency_key) then return new; end if;\n', '', 'un reintento con la misma llave sale como «pasa el tope»', true],
  ['ajusteConSegundaFirma', RD, '    if (r === "decidido") return no("Ese ajuste ya se decidió.", "That adjustment was already decided.");', '    if (r === "decidido") return no("Ese ajuste ya se decidió (otra vez).", "That adjustment was already decided.");', 'control: otras palabras', false],
];
let bien = 0, total = 0;
const correr = (g) => { try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); return [false, '']; } catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${g}]`)) ?? ''; return [!!l, l]; } };
for (const [g, f, a, b, que, cae] of casos) {
  const ruta = path.join(R, f); total++;
  if (!fs.existsSync(ruta)) { console.log(`  ✗ no existe ${f}`); continue; }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { console.log(`  ✗ no encontré el texto en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(g); } finally { fs.writeFileSync(ruta, orig); }
  const ok = r[0] === cae;
  console.log(`  ${ok ? '✓' : '✗'} ${g} ${cae ? 'al revés' : 'control'} (${f.split('/').pop()}: ${que})${r[1] ? ' → ' + r[1].trim().slice(0, 150) : ''}`); if (ok) bien++;
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
