// Prueba al revés del guardián parteQueSeVa (22 dic, decisión DE: lo que está en curso cuando una de las partes se va).
// Se inyecta el defecto, el guardián debe fallar con SU mensaje ([parteQueSeVa]); se restaura.
const ENT = require('../lib/entorno.cjs'); // rutas del repo, salida y secretos de la corrida (nunca en el repo)
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'parteQueSeVa';
const M = 'packages/db/migrations/0555_partes_vivas.sql', M6 = 'packages/db/migrations/0556_lo_vivo_con_tope.sql', M71 = 'packages/db/migrations/1271_plan_meses_partes.sql', L = 'apps/web/lib/';
const PV = L + 'partes-vivas.ts', LA = L + 'layaway.ts', ES = L + 'estimados.ts', SU = L + 'suscripcion.ts', PA = L + 'patrocinio.ts', PE = L + 'patrocinio-evento.ts', ME = L + 'mercado.ts', PU = L + 'datos/purgar.ts';
const casos = [
  // El disparador: fuera, sin mirar lo ya aceptado, otra excepción, una excepción sin datos, el interruptor encendido.
  [G, M, 'create trigger operations_partes before insert on operations', 'create trigger operations_partes before insert on operation_lines'],
  [G, M, "old.confirmed_at is null and old.status <> 'confirmed'", "new.confirmed_at is null and old.status <> 'confirmed'"],
  [G, M71, "  if not negocio_recibe(new.business_id) then raise", "  if new.kind = 'visit' then return new; end if;\n  if not negocio_recibe(new.business_id) then raise"],
  [G, M71, "new.kind = 'shipment' or (", "new.kind in ('shipment', 'rental') or ("],
  [G, M71, 'and p.user_id = new.user_id', ''],
  [G, M71, 'c.timezone)::date < s.next_charge_on)', 'c.timezone)::date < s.next_charge_on + 30)'],
  [G, M71, 'and not negocio_se_fue(new.business_id) and persona_recibe(new.user_id)', 'and persona_recibe(new.user_id)'],
  [G, M, "('operaciones.partes_vivas', false,", "('operaciones.partes_vivas', true,"],
  [G, M, 'p_negocio is null or exists', 'exists'],
  [G, M, "b.status in ('suspended', 'closed', 'merged')", "b.status in ('closed', 'merged')"],
  [G, M, "or u.status in ('deleted_pending', 'deleted')", ''],
  [G, M, 'negocio_recibe(p_negocio text) returns boolean language sql stable security definer', 'negocio_recibe(p_negocio text) returns boolean language sql stable'],
  [G, M, 'puerta_sigue(bigint), operations_partes() from public', 'puerta_sigue(bigint) from public'],
  // La puerta.
  [G, 'packages/db/migrations/0994_evento_frenado_por_seguridad.sql', "where d.id = fid and puerta_sigue(d.id) and", "where d.id = fid and"],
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
  [G, PV, 'es: "Ese cliente ya no está disponible. No se le cobró nada."', 'es: "Ese cliente está borrando su cuenta."'],
  [G, PV, 'es: "Este negocio no está recibiendo nada nuevo por ahora.', 'es: "Este negocio está suspendido.'],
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
  [G, L + 'planes.ts', "(s.pause_reason = 'servicio' or not ${PAGADA})", 'true'],
  [G, L + 'rentas.ts', 'if (await noRecogida(x)) return', 'if (false) return'],
  [G, L + 'solicitudes.ts', 'await puedeEmpezarNuevo({ negocio, persona: t.uid }, c)', '{ ok: true } as { ok: true } | { ok: false; parte: "negocio" }'],
  // El interruptor que también apaga los cobros; una nota que no dice qué gobierna; un nombre que no existe en el guardián.
  [G, PV, 'export async function puedeCobrarNuevo(', "const INTERRUPTOR = 'operaciones.partes_vivas';\nexport async function puedeCobrarNuevo("],
  [G, M, 'rige siempre, también apagado', 'se apaga con él'],
  [G, L + 'boletos.ts', 'function pagarBoletos(', 'function pagarBoletosDos('],
  // La cuota de quien borra su cuenta; una pausa por la cuenta que pasa a «negocio»; un cobro nunca enviado que sale igual; un «Voy» que no pregunta.
  [G, LA, 'await puedeCobrarNuevo({ negocio: x.biz }, c)', 'await puedeCobrarNuevo({ negocio: x.biz, persona: userId }, c)'],
  [G, PV, "(status = 'paused' and pause_reason = 'negocio' and $2 = 'cuenta')", "(status = 'paused' and pause_reason is distinct from $2 and pause_reason is not null)"],
  [G, L + 'planes.ts', ' && (a.enviada || (await puedeCobrarNuevo({ negocio: a.negocio, persona: a.payer })).ok);', ';'],
  [G, L + 'rsvp.ts', 'await puedeEmpezarNuevo({ negocio: neg, persona: userId }, c)', '{ ok: true } as { ok: true } | { ok: false; parte: "negocio" }'],
  [G, L + 'reparto-envios.ts', '}), quien.negocio ? "negocio" : "cliente");', '}));'],
  // Cancelar el plan del Hogar: con el negocio vivo, una visita ya hecha, otra llave, después de las citas; el aviso de las cuotas con lo que tocaba.
  [G, L + 'planes.ts', "m.payment_id is not null))\n                   and negocio_se_fue(s.business_id))", "m.payment_id is not null)))"],
  [G, L + 'planes.ts', "(w.details ? 'repone' or (w.scheduled_at at time zone ci.timezone)::date < s.next_charge_on)", "w.details ? 'repone'"],
  [G, L + 'planes.ts', 'return r && !r.hecha ?', 'return r ?'],
  [G, L + 'planes.ts', 'const idem = `plan-cx-${s.id}-${sd.pid}`;', 'const idem = `plan-cx-${Date.now()}`;'],
  [G, L + 'planes.ts', 'const sd = await visitaSinDar(c, s.id);', 'const sd = null as Awaited<ReturnType<typeof visitaSinDar>>;'],
  [G, LA, 'es: `Te devuelven ${money(dev.devuelto)}', 'es: `Te devuelven ${money(dev.objetivo)}'],
  // Un barrido que pregunta por cada plan.
  [G, L + 'planes.ts', 'select business_id from parados where not negocio_se_fue(business_id)', 'select business_id from parados'],
  [G, M6, 'create index if not exists plan_subs_parado_negocio_idx on plan_subscriptions (business_id)', 'create index if not exists plan_subs_parado_negocio_idx on plan_subscriptions (updated_at)'],
  // La purga: una rama sin tope, sin tope total, contado desde el día 30, sin esperar, una tabla fuera, sin aviso.
  [G, M71, "+ interval '2 days' > now())", '> t.created_at)'],
  [G, M6, 'select operacion_en_curso(p_op) and not coalesce((select vivo_tope_cumplido(o.user_id) from operations o where o.id = p_op), false)', 'select operacion_en_curso(p_op)'],
  [G, M6, 'u.purged_at is not null or ', ''],
  [G, M6, "u.delete_at - interval '30 days' + make_interval", 'u.delete_at + make_interval'],
  [G, M6, 'and not vivo_tope_cumplido(o.user_id)) $$;', ') $$;'],
  [G, M6, 'if operacion_viva((to_jsonb(old)->>tg_argv[0])::bigint) then return null; end if;', ''],
  [G, M6, "('op_private', '''operation_id'''),", ''],
  [G, PU, 'and cuenta_con_vivo(u.id))', ')'],
  [G, PU, 'await B.uno(`tope ${x.id}`, () => avisarAlTope(x.id));', ''],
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
