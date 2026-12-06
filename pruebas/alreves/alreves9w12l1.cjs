// Prueba al revés de mandaoLinkSiempre, mandaoNadieALaOtra, mandaoOtraVezConTope, mandaoDireccionesEnLaCiudad, linkSinDireccionDelOtro, linkFotoRecogida e
// ipSoloDeNginx (9w-12l1: el link siempre, «nadie lo tomó» a la otra persona, el tope de «otra vez», las direcciones en la ciudad, el link sin la dirección
// del otro y con la foto de la recogida, la IP solo de nginx). Se inyecta cada defecto, el guardián debe fallar con SU mensaje; se restaura.
const ENT = require('../lib/entorno.cjs');
const { archivoUltimaFn } = require('../lib/ultima-fn.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
const MC = 'apps/web/lib/mandao-cliente.ts', AV = 'apps/web/lib/mandao-avisos.ts', RE = 'apps/web/lib/reparto-envios.ts', RO = 'apps/web/lib/repartidor-ofertas.ts';
const AC = 'apps/web/app/(app)/mandao/acciones.ts', EL = 'apps/web/app/envio/[token]/EnvioLink.tsx', FO = 'apps/web/app/envio/[token]/foto/route.ts';
const CU = 'apps/web/lib/cuenta.ts', VJ = 'apps/web/app/(app)/viaje/[num]/acciones.ts', QR = 'apps/web/app/q/[code]/route.ts';
const MIG = 'packages/db/migrations/0299_mandao_link_siempre_y_otra_vez_tope.sql';
const CUPO = archivoUltimaFn('shipment_links_cupo'), MLC = archivoUltimaFn('mandao_link_cupo'), ANOTAR = archivoUltimaFn('mandao_otra_vez_anotar');
const REIN = archivoUltimaFn('mandao_reintentar'), PROG = archivoUltimaFn('mandao_programar');
const casos = [
  // B-1 · El link sale siempre, a la otra persona y a quien entrega.
  ['mandaoLinkSiempre', MC, '  if (ya) return conLinks(userId, ya.numero, await seguir(', '  if (ya) return (await seguir(', 'la misma clave (vuelta del banco) no manda el link que faltaba'],
  ['mandaoLinkSiempre', MC, "and p.role in ('counterpart', 'origin')\n        and not exists", "and p.role in ('counterpart')\n        and not exists", 'a quien entrega no le llega su link'],
  ['mandaoLinkSiempre', MC, "l.status not in ('delivered', 'returned', 'cancelled')) as vivo,", "l.status = 'waiting_counterpart') as vivo,", '«Reenviar link» solo mientras espera'],
  ['mandaoLinkSiempre', RE, '  if (!(h.pone === "counterpart" && !h.geo) && !(h.cuando === "counterpart" && !h.ventana)) return no(', '  if (false) return no(', 'el link sin nada que poner cotiza y actúa'],
  ['mandaoLinkSiempre', RE, "k.role = 'counterpart' and k.acted_at is null and o.status = 'confirmed'\n", "k.acted_at is null and o.status = 'confirmed'\n", 'el link enseña «Confirmar» sin nada que poner'],
  ['mandaoLinkSiempre', CUPO, "  if new.role not in ('counterpart', 'origin') then return new; end if;", "  if new.role <> 'counterpart' then return new; end if;", 'el link de quien entrega no pasa por el tope de SMS'],
  ['mandaoLinkSiempre', MLC, "   where p.phone_hash = p_hash and k.role in ('counterpart', 'origin')", "   where p.phone_hash = p_hash and k.role = 'counterpart'", 'el tope por número no cuenta los links de quien entrega'],
  ['mandaoLinkSiempre', MC, '  if (r.origen) { const m = await (await import("./mandao-avisos")).cupoParaDos(userId); if (m) return { ok: false, msg: m }; }\n', '', '«entre dos» nace con el segundo link sin lugar en el tope'],
  ['mandaoLinkSiempre', AV, 'return r && r.n + 2 > r.tope ? TOPE.persona! : null;', 'return r && r.n + 1 > r.tope ? TOPE.persona! : null;', 'el tope de «entre dos» cuenta un solo SMS'],
  // B-3 · «Nadie lo tomó» también a la otra persona.
  ['mandaoNadieALaOtra', RO, '    if (!x.biz && /^MD-/.test(x.num)) await import("./mandao-cliente").then((m) => m.avisarNadieALaOtra(x.leg))', '    if (false) await import("./mandao-cliente").then((m) => m.avisarNadieALaOtra(x.leg))', 'el despacho no avisa a la otra persona'],
  ['mandaoNadieALaOtra', MC, '          and exists (select 1 from shipment_links k where k.operation_id = s.operation_id and k.party_id = p.id and k.role = p.role)\n', '', 'el SMS de «nadie» sale a quien nunca recibió su link'],
  ['mandaoNadieALaOtra', MC, "and e.to_status = 'searching'), l.created_at))", "), l.created_at))", 'el SMS de «nadie» sale una sola vez en la vida del Mandao (o en cada barrido)'],
  ['mandaoNadieALaOtra', AV, '    if (!tel || !destinoEEUU(tel)) return false;\n    const t = (await db().query<{ body: { es: string; en: string } }>(`select body from notif_templates where key = \'mandao_nadie\'`)', '    if (!tel) return false;\n    const t = (await db().query<{ body: { es: string; en: string } }>(`select body from notif_templates where key = \'mandao_nadie\'`)', 'el SMS de «nadie» sale fuera de EE. UU.'],
  ['mandaoNadieALaOtra', MIG, "('mandao_nadie', 'tx', null, true, 'siempre', false,", "('mandao_nadie_x', 'tx', null, true, 'siempre', false,", 'sin la plantilla en Super Admin › Notificaciones'],
  // C-3/C-9 · «Intentar de nuevo» y «Programarlo», con tope.
  ['mandaoOtraVezConTope', ANOTAR, "  perform pg_advisory_xact_lock(hashtextextended('mdo-otra-u:' || p_user::text, 0));\n", '', 'dos intentos a la vez ven la misma cuenta'],
  ['mandaoOtraVezConTope', ANOTAR, "  if n_persona >= cfg_int('mandao_otra_vez_persona_dia') then raise exception 'mandao: tope de intentos (persona)'; end if;\n", '', 'sin tope por persona (probar tarjetas en varios Mandaos)'],
  ['mandaoOtraVezConTope', REIN, "  perform mandao_otra_vez_anotar(l, p_user, 'retry');\n", '', '«Intentar de nuevo» no cuenta el intento'],
  ['mandaoOtraVezConTope', PROG, "  perform mandao_otra_vez_anotar(l, p_user, 'schedule');\n", '', '«Programarlo» no cuenta el intento'],
  ['mandaoOtraVezConTope', MIG, 'create trigger mandao_otra_vez_inmutable before update or delete on mandao_otra_vez', 'create trigger mandao_otra_vez_inmutable before update on mandao_otra_vez', 'los intentos se pueden borrar'],
  ['mandaoOtraVezConTope', MC, '  if (nuevo && x.topePedido) return TOPE_OTRA_PEDIDO();\n', '', 'la app ofrece otro intento con el tope lleno'],
  ['mandaoOtraVezConTope', MC, '  [/^mandao: tope de intentos \\(persona\\)/, TOPE_OTRA_PERSONA().msg.es, TOPE_OTRA_PERSONA().msg.en],\n', '', 'el tope de la base sale como «no se pudo»'],
  ['mandaoOtraVezConTope', AC, '  if (!u) return SIN;\n  if (!(await cabe(u.id))) return MUCHAS;\n  if (!NUM.test(String(numero))) return no("Ese Mandao no existe.", "That Mandao doesn\'t exist.");\n  const r = await cancelarMandao(', '  if (!u) return SIN;\n  if (!NUM.test(String(numero))) return no("Ese Mandao no existe.", "That Mandao doesn\'t exist.");\n  const r = await cancelarMandao(', 'cancelar sin tope por minuto'],
  // C-2 · Las direcciones, en la ciudad.
  ['mandaoDireccionesEnLaCiudad', MC, '  if (await fueraDeLaCiudad(ciudad, [...(miLugar ? [miLugar.zip] : []), ...(lugar ? [lugar.zip] : []), ...(origen?.lugar ? [origen.lugar.zip] : [])]))', '  if (await fueraDeLaCiudad(ciudad, [...(miLugar ? [miLugar.zip] : [])]))', 'la dirección de la otra persona puede ser de otra ciudad'],
  ['mandaoDireccionesEnLaCiudad', MC, 'select coalesce((select $2::text[] <@ c.zips from cities c where c.id = $1), false) as ok', 'select coalesce((select $2::text[] && c.zips from cities c where c.id = $1), true) as ok', 'basta con que UNA dirección caiga en la ciudad'],
  ['mandaoDireccionesEnLaCiudad', RE, '    if (h.servicio === "mandao" && !(await db().query<{ ok: boolean }>(', '    if (false && !(await db().query<{ ok: boolean }>(', 'el link guarda una dirección de otra ciudad'],
  ['mandaoDireccionesEnLaCiudad', MC, '  if (zips.some((x) => typeof x !== "string" || !/^\\d{5}$/.test(x))) return true;\n', '', 'una dirección sin código postal pasa como de la ciudad'],
  // Revisión de 9w-12l1 · El link de quien entrega tiene camino de vuelta.
  ['mandaoLinkNoSalio', MC, '    if (!l?.ok) falla ??= f.papel === "origin" ? DE_QUIEN_ENTREGA(l?.msg ?? LINK_NO_SALIO) : (l?.msg ?? LINK_NO_SALIO);', '    if (!l?.ok) return { ...s, linkNo: l?.msg ?? LINK_NO_SALIO };', 'el primer link que falla corta el de quien entrega'],
  ['mandaoLinkNoSalio', MC, "x.origin_id = 'mandao-origen:' || s.operation_id and x.tpl = 'mandao_link' order by x.id desc limit 1) as \"smsOrigen\"", "x.origin_id = 'mandao:' || s.operation_id and x.tpl = 'mandao_link' order by x.id desc limit 1) as \"smsOrigen\"", 'el seguimiento mira el SMS de la otra persona como si fuera el de quien entrega'],
  ['mandaoLinkNoSalio', MC, '  const reenviar = linkNo ? "counterpart" as const : noOrigen ? "origin" as const : null;', '  const reenviar = linkNo ? "counterpart" as const : null;', '«Reenviar link» nunca va a quien entrega'],
  ['mandaoLinkNoSalio', AC, '  return reenviarLink(u.id, numero);', '  return mandarLink(u.id, numero);', '«Reenviar link» siempre a la otra persona (revoca su link aunque falló el de quien entrega)'],
  // C-6 · El link no enseña la dirección del otro.
  ['linkSinDireccionDelOtro', RE, "               'calle', case when p.id = k.party_id then ${CALLE(\"p.street\")} end,", "               'calle', ${CALLE(\"p.street\")},", 'el link enseña la calle de la otra parte'],
  ['linkSinDireccionDelOtro', RE, '${TRAMOS_LINK("l.dropoff_party_id = k.party_id", "k.role = \'counterpart\' and s.payer = \'counterpart\'")} as tramos', '${TRAMOS("l.dropoff_party_id = k.party_id", "k.role = \'counterpart\' and s.payer = \'counterpart\'")} as tramos', 'el link vuelve a los lugares completos'],
  // C-7 · La foto de la recogida, solo a la parte del link.
  ['linkFotoRecogida', RE, "      where k.token_hash = $1 and k.device_hash = $2 and k.role in ('counterpart', 'origin') and k.revoked_at is null", "      where k.token_hash = $1 and k.revoked_at is null", 'la foto se ve desde otro teléfono o con el link de «Compartir»'],
  ['linkFotoRecogida', RE, "'follow' as papel, '[]'::jsonb as fotos,", "'follow' as papel, (select coalesce(jsonb_agg(l.seq), '[]'::jsonb) from delivery_legs l where l.operation_id = k.operation_id) as fotos,", 'el link de «Compartir» enseña la foto'],
  ['linkFotoRecogida', FO, '  if ((await conexionPasa(ip, false)) !== "ok") return no();\n', '', 'la ruta de la foto sin el tope de la conexión'],
  ['linkFotoRecogida', EL, '!sigo && !esperando && (v.fotos ?? []).includes(tramo.seq)', '!esperando && (v.fotos ?? []).includes(tramo.seq)', 'el link de seguir enseña la foto'],
  // LAUNCH 6246/6247 · La IP, solo de nginx.
  ['ipSoloDeNginx', CU, '  if (isIP(ip)) return ip;\n  return process.env.TOLATINO_ENTORNO === "produccion" ? SIN_IP : null;', '  if (isIP(ip)) return ip;\n  return (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() || null;', 'ipCliente vuelve a caer a X-Forwarded-For'],
  ['ipSoloDeNginx', CU, '  if (isIP(ip)) return ip;\n  return process.env.TOLATINO_ENTORNO === "produccion" ? SIN_IP : null;', '  if (ip) return ip;\n  return null;', 'ipCliente acepta cualquier texto y en producción da null (sin tope)'],
  ['ipSoloDeNginx', VJ, '  const ip = await ipCliente();', '  const ip = null as string | null;', 'la IP de aceptación del viaje no sale de X-Real-IP'],
  ['ipSoloDeNginx', QR, '  const ip = (req.headers.get("x-real-ip") || "")', '  const ip = (req.headers.get("x-forwarded-for") || "")', 'una ruta lee X-Forwarded-For'],
];
let bien = 0, total = 0;
const correr = (g) => { try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); return [false, '']; } catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${g}]`)) ?? ''; return [!!l, l]; } };
for (const [g, f, a, b, que] of casos) {
  const ruta = path.join(R, f); total++;
  if (!fs.existsSync(ruta)) { console.log(`  ✗ no existe ${f}`); continue; }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { console.log(`  ✗ no encontré el texto en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(g); } finally { fs.writeFileSync(ruta, orig); }
  const ok = r[0];
  console.log(`  ${ok ? '✓' : '✗'} ${g} al revés (${f.split('/').pop()}: ${que})${r[1] ? ' → ' + r[1].trim().slice(0, 150) : ''}`); if (ok) bien++;
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
