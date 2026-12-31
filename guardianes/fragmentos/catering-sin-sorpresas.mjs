// 30 dic (C-8a y C-8b, MH; plan docs/diseno/plan/comida-parte-3.md, C1 a C24) · Guardián cateringSinSorpresas: un evento con comida se paga al centavo de la propuesta que la persona vio, y lo personal
// lo lee solo quien toca (dinero, permisos y datos personales: CE, nace con su «al revés»).
//   - En la base: el total, el impuesto, el depósito y el plazo los calcula ella; solo se acepta la última propuesta vigente, por quien pidió, con su cobro exacto; «pagado» lo dicen los cobros.
//   - El resto y la propina salen solo por los cobros con tarjeta guardada, con la fila tomada, nunca sin su aviso y nunca dos; un cobro que ya no cuadra vuelve entero.
//   - Cancelar compara lo que la persona vio, y escribe la deuda en la misma transacción. Si cancela el negocio o el equipo, vuelve todo.
//   - Un chef de cada semana se cobra visita por visita, al precio aceptado; dos sin cobrar lo pausan. Quien va a una casa enseña su nombre y su foto. Sin su licencia, nadie se ofrece.
//   - La calle, solo con el evento pagado y hasta que termina; las alergias, la persona y su negocio. El equipo de To'Latino no las lee, y las millas no delatan dónde vive quien cocina.
// Lo carga cargarFragmentos (guardianes/run.mjs). Al revés: pruebas/alreves/alrevesCateringSinSorpresas.cjs. Lo que pasa de verdad: pruebas/e2e/catering-motor.cjs y chef-motor.cjs.
const G = "cateringSinSorpresas";
export const NOMBRE = G;
export function cateringSinSorpresas({ existsSync, falla, sinComent, ultimaFn }) {
  const M = "packages/db/migrations/1480_catering_base.sql", L = "apps/web/lib/", C = `${L}catering.ts`, K = `${L}catering-cobro.ts`, P = `${L}catering-panel.ts`, E = `${L}catering-equipo.ts`, V = `${L}evento-privado.ts`, B = `${L}barrido.ts`,
    A = "apps/web/app/panel/acciones-catering.ts", W = `${L}chef-semana.ts`, N = "packages/db/migrations/1485_chef_semana_quien_va_y_camion.sql", Y = "apps/web/app/(app)/evento-comida/acciones.ts";
  for (const f of [M, N, C, K, P, E, V, B, A, Y, W]) if (!existsSync(f)) return falla(G, f, 0, "falta un archivo del catering");
  const pide = (f, t, que) => { for (const [x, m] of que) if (!t.includes(x)) falla(G, f, 0, m); };
  const orden = (f, t, xs, m) => { let i = -1; for (const x of xs) { const j = t.indexOf(x, i + 1); if (j < 0) return falla(G, f, 0, `${m} (falta o está fuera de orden: ${x.slice(0, 60)})`); i = j; } };
  const fn = (n) => ultimaFn(n) ?? "", trozo = (t, a) => { const i = t.indexOf(a), j = t.indexOf("\n}", i); return i < 0 ? "" : t.slice(i, j < 0 ? undefined : j); };
  // La base
  pide(M, fn("catering_propuestas_antes"), [["if tg_op <> 'INSERT' then raise", "una propuesta se puede cambiar"], ["new.tax_cents := round(sub * t / 100.0); new.total_cents := new.subtotal_cents + new.tax_cents;", "el total no lo calcula la base"],
    ["if t is null then raise", "se propone sin saber el impuesto"], ["round(new.total_cents * a.deposito_pct / 100.0)", "el depósito no sale de los ajustes del negocio"], ["new.deposit_cents := ac.deposit_cents; new.plazo_dias := ac.plazo_dias;", "un cambio mueve el depósito o el plazo ya acordados"],
    ["if new.total_cents < ac.deposit_cents or", "un cambio baja del depósito ya pagado"], ["catering_dice_alcohol(l->'l'->>'es')", "entra una línea con alcohol"],
    ["if e.semana_id is not null then select q2.deposit_pct, q2.plazo_dias into strict new.deposit_pct, new.plazo_dias", "una visita de cada semana nace con otros términos que los acordados"], ["if new.kind <> 'change' and not flag_en_ciudad(", "se propone con el interruptor apagado"]]);
  pide(M, fn("catering_aceptaciones_antes"), [["o.user_id is distinct from new.user_id then raise", "acepta otra persona"], ["q.version <> (select max(version) from catering_propuestas where operation_id = o.id) then raise", "se acepta una propuesta vieja"], ["q.valid_until <= now() then raise", "se acepta una vencida"],
    ["p.amount_cents <> catering_paga_hoy(q.total_cents, q.deposit_cents, q.plazo_at, q.starts_at) then raise", "se confirma con otro monto cobrado"], ["p.user_id <> new.user_id", "se confirma con el pago de otra persona"], ["if q.kind <> 'change' and not flag_en_ciudad(", "se acepta con el interruptor apagado"]]);
  pide("packages/db/migrations/1492_propina_de_un_evento.sql", fn("payments_propina_catering"), [["o.status <> 'done' or o.user_id is distinct from new.user_id", "la propina de un evento la deja otra persona, o antes de terminar"], ["if new.fee_cents <> 0 or", "la propina de un evento paga comisión"]]);
  pide(M, fn("operations_catering_confirma"), [["= (new.total_cents, new.subtotal_cents, new.tax_cents, new.deposit_cents, new.scheduled_at, new.party_size)) then", "queda confirmada con otros montos"]]);
  pide(M, fn("catering_eventos_antes"), [["catering_pagado(new.operation_id) < o.total_cents then raise", "el resto queda «pagado» sin estarlo"], ["then raise exception 'catering: el resto se cierra al cancelar'", "el resto se cierra con el evento en pie"]]);
  const m = sinComent(M), lugar = m.slice(m.indexOf("create policy lee on catering_lugar")), datos = m.slice(m.indexOf("create policy lee on catering_datos"), m.indexOf("create policy lee on catering_lugar"));
  if (!lugar.includes("coalesce(o.business_id = (select acceso_negocio()), false) and o.status = 'confirmed' and o.scheduled_at + make_interval(mins => o.duration_min) + interval '12 hours' > now()") || /acceso_ve_todo/.test(lugar)) falla(G, M, 0, "la calle se lee antes de pagar, después de terminar, o la lee el equipo");
  if (!datos.includes("and (o.status in ('pending', 'change_proposed') or o.status = 'confirmed' and")) falla(G, M, 0, "el negocio sigue leyendo las alergias de una solicitud cerrada");
  if (!datos || /acceso_ve_todo/.test(datos)) falla(G, M, 0, "el equipo lee las alergias");
  for (const t of ["catering_datos", "catering_lugar"]) if (!m.includes(`alter table ${t} force row level security`)) falla(G, M, 0, `${t} sin su candado de lectura`);
  pide(M, fn("catering_permiso"), [["when 'camion' then camion_permiso(b.id, now()) else permiso_vigente(b.id, 'alimentos', now(), null) end", "se ofrece sin su licencia de alimentos"]]);
  for (const x of ["catering_propuestas_antes", "catering_aceptaciones_antes"]) pide(M, fn(x), [["if e.clase = 'camion' and catering_choca(o.business_id,", "un camión se compromete a la hora de su parada publicada"]]);
  // El chef de cada semana, quién va y «No me siento seguro»
  const w = sinComent(W), nn = sinComent(N);
  pide(N, fn("chef_semanas_antes"), [["new.total_cents := q.total_cents;", "el precio de la visita no es el de la propuesta aceptada"], ["not exists (select 1 from catering_aceptaciones a where a.propuesta_id = q.id and a.user_id = new.user_id) then raise", "un plan nace sin que la persona acepte"],
    ["and not (old.estado = 'pausa' and new.estado = 'activo' and new.autorizo_at > old.autorizo_at) then raise", "el precio cambia sin un permiso nuevo"], ["if old.estado = 'terminado' and", "un plan terminado vuelve a cobrar"], ["old.motivo = 'equipo' and old.estado = 'pausa' and new.estado <> 'terminado' and (new.estado = 'activo' or new.motivo is distinct from 'equipo')", "la persona salta la pausa del equipo"]]);
  orden(N, fn("chef_visita_nace"), ["from chef_semanas where id = p_semana for update", "s.estado <> 'activo' then return null", "cfg_int('catering_resto_aviso_h') + 24", "catering_permiso(s.business_id, 'chef')", "chef_visita_total(s.id) is distinct from s.total_cents then porque := 'precio'", "resto = 'por_cobrar'", "<> s.total_cents then raise"], "una visita nace dos veces, sin tiempo de avisar, sin permiso o a otro precio");
  pide(N, nn, [["create unique index if not exists catering_eventos_visita_uq on catering_eventos (semana_id, visita_dia)", "la misma visita puede nacer dos veces"], ["hint = 'camion_choca'", "un camión publica una parada a la hora de un evento confirmado"], ["when (new.estado = 'publicada') execute function camion_paradas_evento()", "un camión publica una parada a la hora de un evento confirmado"]]);
  pide(N, fn("catering_quien_antes"), [["m.business_id = new.business_id and m.status = 'active'", "va alguien que no es del equipo"], ["nullif(m.photo_url, '') is not null", "va alguien sin foto"]]);
  pide(N, fn("catering_seguridad"), [["p_persona = acceso_usuario()", "se pregunta por la seguridad de otra persona"], ["m.member_id = e.va_member_id", "quien va no puede pedir ayuda, o la pide quien no va"]]);
  if (/\bpasarela\b|\banotarCobro\b|\bcobrarOperacion\b|\binsert into payments\b/.test(w)) falla(G, W, 0, "el plan de cada semana mueve dinero fuera de los cobros del evento");
  orden(W, trozo(w, "export async function seguirSemanaChef("), ["tarjetaParaCobrar(userId", "w.user_id = $2::uuid for update of w", 'w.motivo === "equipo"', "montoVisto({ total: x.visto }, { total: w.total })", "x.autoriza !== true"], "seguir un plan no pide el precio que la persona vio, su permiso o que sea suyo");
  pide(W, trozo(w, "async function pasar("), [["($5::uuid is null or user_id = $5::uuid) and ($6::text is null or business_id = $6)", "se pausa o termina el plan de otro"]]);
  pide(W, trozo(w, "export async function terminarSemanaNegocio("), [["faltaCobros(", "el negocio devuelve dinero sin «Cobros»"]]);
  pide(W, w, [["negocio_se_fue(w.business_id) or not persona_recibe(w.user_id)", "un plan sigue cobrando cuando una parte se fue"]]);
  // Aceptar: todo con la fila tomada y antes de la tarjeta.
  const c = sinComent(C), k = sinComent(K), ac = trozo(c, "export async function aceptarCatering(");
  orden(C, ac, ["await leer(c, { usuario: userId }, numero, true)", "if (q.v !== x.version)", 'if (q.estado !== "sent")', "montoVisto(x.visto, { total: q.total, deposito: q.hoyPaga })", "if (falta > 0 && x.autoriza !== true)", "catering_permiso($1, $2) and flag_en_ciudad(catering_flag($2), $3)", "tarjetaParaCobrar(", "pasarela.retener({ centavos: q.hoyPaga", "gd.tomar(suya)", "registrarRetencion(c,", "insert into catering_aceptaciones", "set status = 'confirmed'", "gd.guardar()"],
    "aceptar no mira la fila, la versión, el monto que la persona vio y su permiso antes de la tarjeta, o no nace entero en una transacción");
  if ((c.match(/pasarela\s*\.(?:retener|cobrar)/g) ?? []).length !== 1 || /\banotarCobro\(/.test(c)) falla(G, C, 0, "hay otro sitio que cobra un evento con comida");
  if (/\bpasarela\b|\bretenerPedido\b/.test(k) || (k.match(/\bCF\.anotarCobro\(/g) ?? []).length !== 2) falla(G, K, 0, "el resto o la propina se cobran fuera de los cobros con tarjeta guardada");
  for (const f of [P, E]) if (/\bpasarela\b|\banotarCobro\b|\bcobrarOperacion\b/.test(sinComent(f))) falla(G, f, 0, "el panel o el equipo cobran un evento con comida");
  if (!/geo_publico/.test(c) || /\bb\.geo\b/.test(c)) falla(G, C, 0, "las millas salen del punto exacto del negocio: delatan dónde vive quien cocina en su casa");
  // El resto
  const em = trozo(k, "async function empezar(");
  orden(K, em, ['await CF.enCamino("catering", s0.id)', 'await leer(c, { sistema: "catering" }, numero, true)', 'const falta = s.total - s.pagado', "montoVisto({ total: x.visto }, { total: falta })", "e.resto_avisado_at <= now() - make_interval(hours => cfg_int('catering_resto_aviso_h'))", "if (!toca) return null;", "catering_comision($2::int) - coalesce(", "monto: falta"], "el resto se cobra sin mirar la fila, sin su aviso, por otro monto o con otra comisión");
  pide(K, trozo(k, "async function anotar("), [["s.total - s.pagado !== a.monto", "se anota un resto que ya no es lo que falta"], ["throw new NoCuadra(", "un cobro que ya no corresponde se queda"]]);
  pide(K, trozo(k, "async function terminar("), [["await CF.devolverSinAplicar(a, pi,", "un cobro que ya no corresponde no se devuelve"]]);
  pide(K, trozo(k, "async function aplicarNo("), [["not in ('sin_mandar', 'nunca_llego', 'devuelto')", "un cobro que no salió cuenta como un «no» del banco"], ["greatest(o.scheduled_at - interval '2 hours', now() + interval '1 hour')", "el segundo intento cae cuando el evento ya empezó"]]);
  pide(K, trozo(k, "export async function barrerCatering("), [["o.scheduled_at <= now() and e.resto in ('por_cobrar', 'fallo')`, (x) => cerrarCatering(x.num, { por: \"sin_pagar\" })", "un evento llega a su hora con el resto sin cobrar y nadie lo cierra"], ["e.resto in ('sin', 'pagado') and ${FIN}", "un evento termina «hecho» con el resto sin cobrar"]]);
  // Cancelar
  const ce = trozo(k, "export async function cerrarCatering(");
  orden(K, ce, ["cargoVisto(x.visto, costo)", 'await leer(c, { sistema: "catering" }, numero, true)', "from offsession_charges where kind = 'catering'", "conRegla && !nuncaSeProbo ? await pierdeAhora(c, s) : 0", "cargoVisto(x.visto, pierde)", "await seDebe(c,", "case when fallos + 1 >= 2 then 'pausa'", "await saldar(idem)"], "cancelar no compara lo que la persona vio, no espera un cobro en camino o no escribe la deuda");
  pide(K, ce, [['const conRegla = x.por === "cliente" || x.por === "sin_pagar";', "el depósito se queda aunque cancele el negocio"], ['kinds: ["deposit", "balance"]', "al cancelar no vuelve el resto"], ["seQueda: pierde", "se queda otro monto que el dicho"]]);
  pide(K, trozo(k, "export async function pierdeAhora("), [["s.aTiempo || (await negocioSeFue(c, s.biz)) ? 0 : Math.min(s.tarde, s.pagado)", "se pierde más que el depósito, o se pierde a tiempo"]]);
  if (!/calle = null, apto = null, ciudad = null, zip = null, instrucciones = null, geo = null/.test(k) || !/alergenos = null, alergia_nota = null, nota = null/.test(k)) falla(G, K, 0, "lo personal de un evento terminado no se vacía entero");
  pide(B, sinComent(B), [["barrerCatering", "nadie cobra el resto ni cierra lo vencido"], ["vaciarCatering", "nadie vacía la dirección y las alergias"]]);
  // El evento en el local no toca estas.
  if ((sinComent(V).match(/not catering_de\(/g) ?? []).length < 10) falla(G, V, 0, "el evento en el local vuelve a tocar las solicitudes de catering");
  // El equipo y los permisos
  const e = sinComent(E), eq = trozo(e, "export async function cancelarCateringEquipo(");
  orden(E, eq, ['s.puede("neg", "retirar")', 's.puede("tx", "aprobar")', "m.length < 3", "s.ciudadesRol.includes(o.city)", "esSuNegocio(", "esSuPersona(", "auditar(c,", "cerrarCatering(numero,"], "cancelar desde el equipo no pide permiso, ciudad, motivo o que no sea suyo, o no queda anotado");
  if (/catering_lugar|catering_datos|join users|first_name|customer_note/.test(trozo(e, "export async function catering360("))) falla(G, E, 0, "el Super Admin enseña quién lo pidió, la calle o las alergias");
  orden(E, trozo(e, "export async function pausaSemanaEquipo("), ['s.puede("neg", "retirar")', 's.puede("tx", "aprobar")', "m.length < 3", "s.ciudadesRol.includes(w.city)", "esSuNegocio(", "esSuPersona(", "auditar(c,"], "pausar un plan desde el equipo no pide permiso, ciudad, motivo o que no sea suyo, o no queda anotado");
  const a = sinComent(A), y = sinComent(Y);
  if (!/if \(!\(await mismoOrigen\(\)\)\) return null; return typeof id === "string" \? accesoPanel\(id, parte\) : null;/.test(a) || (a.match(/export async function /g) ?? []).length !== (a.match(/if \(!a\) return SIN_ACCESO;/g) ?? []).length || !/function cateringGuardar\([^\n]*\n\s+const a = await entrar\(id, "cat"\);/.test(a)) falla(G, A, 0, "una acción del panel no pide su permiso");
  pide(A, a, [['!!(await accesoPanel(id, "pay"))', "cancelar con dinero no mira el permiso «Cobros»"]]);
  if (!/if \(!\(await mismoOrigen\(\)\)\) return null;\s+return yo\(\);/.test(y) || (y.match(/export async function /g) ?? []).length !== (y.match(/= await quien\(\);/g) ?? []).length) falla(G, Y, 0, "una acción de la persona no mira su sesión");
}
