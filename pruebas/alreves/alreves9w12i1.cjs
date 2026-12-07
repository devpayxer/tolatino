// Prueba al revés del encargo 9w-12i1 (5 dic; plan repartidor-envios-mandao.md §3.6; revisión de seguridad 9w-12, B1 y B6): el repartidor marca que llegó,
// que nadie recibe o que lo devolvió SOLO estando ahí (geocercaDelTramo); «Nadie recibe» y «Nadie en el origen» exigen el intento de contacto y lo de
// origen abre la incidencia del equipo sin tocar el dinero (intentoAntesDeVolver); los mensajes del viaje son frases fijas con su tope (mensajeDelViajeFijo);
// el punto y el latido tienen tope (puntoConTope); la vuelta que nadie toma avisa solo de la vuelta (vueltaQueNadieTomaSoloLaVuelta); y «Llamar» desde el
// viaje marca solo el número de To'Latino (sinTelefonoAlRepartidor). Solo textos (sin base): cada caso siembra el defecto de una clase y su guardián lo caza
// ([guardián] en la salida); los controles no caen; cada archivo se restaura siempre y los guardianes quedan limpios. De punta a punta: pruebas/e2e/rep9w12i1.cjs.
// Uso: node pruebas/alreves/alreves9w12i1.cjs
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const { archivoUltimaFn } = require('../lib/ultima-fn.cjs');
const R = ENT.RAIZ;
let bien = 0, total = 0;
const ok = (c, m) => { total++; if (c) { bien++; console.log(`  ✓ ${m}`); } else console.log(`  ✗ ${m}`); };

const AC = 'apps/web/app/repartidor/acciones.ts', RP = 'apps/web/app/repartidor/Repartidor.tsx', TB = 'apps/web/app/repartidor/turno-bloques.ts';
const TR = 'apps/web/lib/repartidor-tramo.ts', O = 'apps/web/lib/repartidor-ofertas.ts';
const MV = archivoUltimaFn('tramo_mover'), HI = archivoUltimaFn('tramo_hubo_intento'), NO = archivoUltimaFn('tramo_nadie_origen'), ES = archivoUltimaFn('tramo_escribir');
const MIG = 'packages/db/migrations/0290_tramo_geocerca_intentos.sql';
const casos = [
  // [guardián, qué se siembra, archivo, texto a cambiar, por qué, debe caer]
  // (1) La geocerca.
  ['geocercaDelTramo', '«Devuelto» sin geocerca', MV, "p_to in ('at_pickup', 'at_dropoff', 'returning', 'returned') and tramo_paso_valido", "p_to in ('at_pickup', 'at_dropoff', 'returning') and tramo_paso_valido", true],
  ['geocercaDelTramo', 'el punto de un repartidor desconectado vale', MV, 'from driver_profiles pr where pr.user_id = p_actor and pr.online; end if;', 'from driver_profiles pr where pr.user_id = p_actor; end if;', true],
  ['geocercaDelTramo', 'un punto viejo vale', MV, "punto_at < now() - make_interval(secs => coalesce(cfg_int('tramo_punto_fresco_seg'), 120))", 'false', true],
  ['geocercaDelTramo', 'el radio fijo en el código (sin Configuración)', MV, "radio := coalesce(cfg_int('tramo_geocerca_m'), 200);", 'radio := 200;', true],
  ['geocercaDelTramo', 'la distancia en grados (geometry), no en metros', MV, 'not st_dwithin(punto, lugar, radio)', 'not st_dwithin(punto::geometry, lugar::geometry, radio)', true],
  ['geocercaDelTramo', '«Devuelto» mirado en la entrega (no en el origen)', MV, "case when p_to in ('at_pickup', 'returned') then l.pickup", "case when p_to in ('at_pickup') then l.pickup", true],
  ['geocercaDelTramo', 'sin lugar, el paso pasa', MV, 'if lugar is null or not st_dwithin(punto, lugar, radio) then', 'if lugar is not null and not st_dwithin(punto, lugar, radio) then', true],
  ['geocercaDelTramo', 'el radio sin límites en Configuración', MIG, "('tramo_geocerca_m', 50, 1000, 200,", "('tramo_geocerca_m', 0, 100000, 200,", true],
  ['geocercaDelTramo', 'la app no manda su punto antes del paso', RP, '      if (CON_DISTANCIA.includes(a)) await puntoAhora();\n', '', true],
  ['geocercaDelTramo', '«Nadie en el origen» sin mandar el punto', RP, '    await puntoAhora();\n    const r = await repTramoPaso(v.id, "returned", { nadieOrigen: true })', '    const r = await repTramoPaso(v.id, "returned", { nadieOrigen: true })', true],
  ['geocercaDelTramo', 'con un viaje y desconectado, el punto se manda sin conectarse antes (la base no lo guarda: atascado)', RP, 'void conectado.then(() => repPunto(x.coords.latitude, x.coords.longitude))', 'void repPunto(x.coords.latitude, x.coords.longitude)', true],
  ['geocercaDelTramo', 'el «no» de la base sin palabras', AC, 'catch (e) { const m = enPalabrasTramo(e); if (m) return esPorDistancia(e) ? { ok: false, msg: m, reintentar: true } : { ok: false, msg: m }; throw e; }', 'catch (e) { throw e; }', true],
  ['geocercaDelTramo', 'al suspendido o baneado le dice «acércate» (no «ya no puedes mover este viaje»)', MV, " and dd.status = 'active'\n                 and repartidor_sancionado(dd.user_id) is null) then", ") then", true],
  ['geocercaDelTramo', 'el punto del paso puede ser uno guardado de hace segundos', RP, '{ enableHighAccuracy: true, maximumAge: 0, timeout: 8000 }', '{ enableHighAccuracy: true, maximumAge: 10000, timeout: 8000 }', true],
  ['geocercaDelTramo', 'un «Llegué» guardado sin señal se envía con el punto de antes', RP, 'if (x.no) { resto.push(x); continue; }\n          await puntoAhora(); const r = await repTramoPaso(', 'if (x.no) { resto.push(x); continue; }\n          const r = await repTramoPaso(', true],
  // (2) El intento antes de volver y «Nadie en el origen».
  ['intentoAntesDeVolver', '«Nadie recibe» sin intento', MV, "    if not tramo_hubo_intento(l.id, l.at_dropoff_at) then raise exception 'tramo: falta un intento de contacto'; end if;\n", '', true],
  ['intentoAntesDeVolver', '«Nadie recibe» sin los 5 minutos', MV, "    if l.at_dropoff_at > now() - interval '5 minutes' then raise exception 'tramo: se espera 5 minutos antes de volver al origen'; end if;\n", '', true],
  ['intentoAntesDeVolver', 'un mensaje de antes de llegar cuenta', HI, 'c.driver_id = l.driver_id and c.at >= p_desde', 'c.driver_id = l.driver_id', true],
  ['intentoAntesDeVolver', 'la llamada de otro cuenta como del repartidor', HI, "m.caller_role = 'driver' and m.caller_user = d.user_id and ", '', true],
  ['intentoAntesDeVolver', '«Nadie en el origen» sin bloquear (dos pestañas pasan)', NO, 'declare l delivery_legs; d delivery_drivers; s shipments; num text; inc bigint;\nbegin\n  select * into l from delivery_legs where id = p_leg for update;', 'declare l delivery_legs; d delivery_drivers; s shipments; num text; inc bigint;\nbegin\n  select * into l from delivery_legs where id = p_leg;', true],
  ['intentoAntesDeVolver', '«Nadie en el origen» sin intento', NO, "  if not tramo_hubo_intento(l.id, l.status_at) then raise exception 'tramo: falta un intento de contacto'; end if;\n", '', true],
  ['intentoAntesDeVolver', '«Nadie en el origen» con un update suelto (sin foto ni geocerca)', NO, "  perform tramo_mover(p_leg, 'returned', p_user, 'driver', null, 'Nadie en el origen: se dejó en la puerta con la foto', '{\"nadie_origen\": true}'::jsonb, null, null);", "  update delivery_legs set status = 'returned' where id = p_leg;", true],
  ['intentoAntesDeVolver', '«Nadie en el origen» devuelve el dinero solo', NO, '  select * into s from shipments where operation_id = l.operation_id;\n  select o.number into num', "  update leg_charges set status = 'refunded' where leg_id = p_leg;\n  select * into s from shipments where operation_id = l.operation_id;\n  select o.number into num", true],
  ['intentoAntesDeVolver', 'ya «Devuelto», la lectura del aviso lanza (se salta la vuelta y el libro)', TR, '[legId]).catch(() => null))?.rows[0];', '[legId])).rows[0];', true],
  ['intentoAntesDeVolver', 'la incidencia sin prioridad alta', TR, 'incidenciaACola(inc, true)', 'incidenciaACola(inc)', true],
  ['intentoAntesDeVolver', '«Nadie en el origen» con cualquier paso', AC, '    if (a !== "returned") return { ok: false', '    if (false) return { ok: false', true],
  ['intentoAntesDeVolver', 'la pantalla ofrece «Nadie recibe» sin intento', TB, 'off: a.pend || a.enCola || !intento,', 'off: a.pend || a.enCola,', true],
  // (3) Los mensajes del viaje.
  ['mensajeDelViajeFijo', 'la base acepta texto libre', ES, "  if p_kind is null or p_kind not in ('afuera', 'puerta', 'direccion', 'cinco', 'nadie') then raise exception 'tramo: mensaje %', p_kind; end if;\n", '', true],
  ['mensajeDelViajeFijo', 'contar sin bloquear (dos toques pasan el tope)', ES, '  select * into l from delivery_legs x where x.id = p_leg for update;', '  select * into l from delivery_legs x where x.id = p_leg;', true],
  ['mensajeDelViajeFijo', 'sin tope de mensajes', ES, "    raise exception 'tramo: tope de mensajes';\n", '    null;\n', true],
  ['mensajeDelViajeFijo', 'el tope tapa el intento que la base exige (sin «Llamar», no puede marcar «Nadie recibe»)', ES, "  if n >= coalesce(cfg_int('tramo_mensajes_max'), 6)\n     and not (l.status in ('at_dropoff', 'returning') and not tramo_hubo_intento(l.id, case l.status when 'at_dropoff' then l.at_dropoff_at else l.status_at end)) then", "  if n >= coalesce(cfg_int('tramo_mensajes_max'), 6) then", true],
  ['mensajeDelViajeFijo', 'la pantalla apaga «Enviar» aunque quede el mensaje del intento', TR, 'const quedan = r.quedan === 0 && r.intentos === 0 && (r.estado === "at_dropoff" || r.estado === "returning") ? 1 : r.quedan;', 'const quedan = r.quedan;', true],
  ['mensajeDelViajeFijo', 'otro repartidor escribe por el viaje', ES, "  if p_user is null or d.user_id is distinct from p_user then raise exception 'tramo: ese viaje no es tuyo'; end if;\n  if l.status not in", '  if l.status not in', true],
  ['mensajeDelViajeFijo', 'los mensajes se editan', MIG, 'create trigger delivery_leg_contacts_inmutable before update or delete on delivery_leg_contacts', 'create trigger delivery_leg_contacts_inmutable before delete on delivery_leg_contacts', true],
  ['mensajeDelViajeFijo', 'la tabla guarda cualquier texto', MIG, "  kind          text not null check (kind in ('afuera', 'puerta', 'direccion', 'cinco', 'nadie')),\n", '  kind          text not null,\n', true],
  ['mensajeDelViajeFijo', 'el servidor no mira la frase antes de la base', TR, '  if (!esFrase(kind)) return no("Elige qué decirle.", "Choose what to say.");\n', '', true],
  // (4) El tope del punto y del latido.
  ['puntoConTope', 'el punto sin tope', AC, '  if (!(await dentroDelTope("ruta_pos", u.id, TOPE_PUNTO))) return MUCHOS;\n  return guardarPunto', '  return guardarPunto', true],
  ['puntoConTope', 'el latido sin tope', AC, '  if (!(await dentroDelTope("ruta_pos", u.id, TOPE_PUNTO))) return MUCHOS;\n  return darLatido', '  return darLatido', true],
  ['puntoConTope', 'un tope que no limita', AC, 'const TOPE_PUNTO = 20', 'const TOPE_PUNTO = 100000', true],
  // (5) La vuelta que nadie toma.
  ['vueltaQueNadieTomaSoloLaVuelta', 'la vuelta con el aviso de siempre («No te cobramos»)', O, 'v && ret ? "env_nadie_vuelta_retenido" : v ? "env_nadie_vuelta" : ret ? "env_nadie_retenido" : "env_nadie"', 'ret ? "env_nadie_retenido" : "env_nadie"', true],
  ['vueltaQueNadieTomaSoloLaVuelta', 'lo retenido que se suelta después no sabe si es la vuelta', O, '${ES_VUELTA("x.id")} from delivery_legs x', 'false as vuelta from delivery_legs x', true],
  ['vueltaQueNadieTomaSoloLaVuelta', '«vuelta» sin mirar que la ida se entregó', O, "p.seq < l2.seq and p.status = 'delivered'", 'p.seq < l2.seq', true],
  // (6) «Llamar» desde el viaje: el número de To'Latino.
  // 7 dic · El marcador pasó a marcar(numero) (telSinRecargaAntes): el caso pone otro número en marcar y en cada llamada a marcar.
  ['sinTelefonoAlRepartidor', '«Llamar» marca otro número', RP, 'window.location.href = `tel:${numero}`;', 'window.location.href = `tel:${otro}`;', true],
  ['sinTelefonoAlRepartidor', '«Llamar» desde el viaje marca otro número', RP, 'setPinV({ tramo: viaje.id, pin: r.pin });\n    marcar(r.numero);', 'setPinV({ tramo: viaje.id, pin: r.pin });\n    marcar(viaje.tel);', true],
  ['sinTelefonoAlRepartidor', '«Llamar al cliente» marca el número del pedido', RP, 'setPinP({ pedido: numero, pin: r.pin });\n    marcar(r.numero);', 'setPinP({ pedido: numero, pin: r.pin });\n    marcar(numero);', true],
  ['sinTelefonoAlRepartidor', 'repTramoLlamar devuelve algo más que el número de To\'Latino', AC, 'return r.ok ? { ok: true, numero: r.numero, pin: r.pin } : r;', 'return r.ok ? { ok: true, numero: r.numero, pin: r.pin, otro: r.vence } : r;', true],
  // Controles: no deben caer.
  ['geocercaDelTramo', 'control: otra ayuda del radio en Configuración', MIG, 'Más chico es más estricto;', 'Más chico es más exigente;', false],
  ['intentoAntesDeVolver', 'control: otra nota de la incidencia', NO, 'Llama a quien lo pidió y decide qué sigue', 'Llama a quien lo pidió y decide lo que sigue', false],
  ['mensajeDelViajeFijo', 'control: otra frase en la lista', TR, 'cinco: { es: "Llego en unos 5 minutos.", en: "About 5 minutes out." },', 'cinco: { es: "Llego en 5 minutos.", en: "5 minutes out." },', false],
  ['puntoConTope', 'control: otro tope razonable', AC, 'const TOPE_PUNTO = 20', 'const TOPE_PUNTO = 30', false],
  ['vueltaQueNadieTomaSoloLaVuelta', 'control: otro texto del aviso de la vuelta', MIG, 'La ida ya se entregó y se cobró; la vuelta no te la cobramos', 'La ida se entregó y se cobró; la vuelta no te la cobramos', false],
];
const correr = (G) => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${G}]`)) ?? ''; return [!!l, l]; }
};
function guardianes() {
  console.log('\nCada guardián caza su defecto');
  for (const [G, forma, f, a, b, debeCaer] of casos) {
    const ruta = path.join(R, f);
    const orig = fs.readFileSync(ruta, 'utf8');
    if (!orig.includes(a)) { total++; console.log(`  ✗ ${forma}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
    fs.writeFileSync(ruta, orig.replace(a, () => b));
    let r; try { r = correr(G); } finally { fs.writeFileSync(ruta, orig); }
    ok(r[0] === debeCaer, `${G} ${debeCaer ? 'al revés' : 'no cae'} (${forma}, ${f.split('/').pop()})${r[1] ? ' → ' + r[1].trim().slice(0, 150) : ''}`);
  }
}
guardianes();
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} casos como se esperaba · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== total || !limpio) process.exit(1);
