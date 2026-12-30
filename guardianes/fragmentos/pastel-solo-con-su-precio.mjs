// 27 dic (C-7c, LK; plan docs/diseno/plan/comida-parte-2.md, M1 a M16) · Guardián pastelSoloConSuPrecio: un pastel a la medida se cobra una vez, al precio que puso el negocio y que la persona vio (dinero, permisos y datos personales: CE, nace con su «al revés»).
//   - En la base: pagado solo por medida_pagar, con el precio vigente, su clave, la misma persona, el mismo negocio, el mismo monto y el cupo del día con candado. Un precio no se edita; cambiar lo que se pide lo anula.
//   - Pagar es un solo camino: mira la fila tomada, el precio y el día antes de tocar la tarjeta, y nunca cobra un monto que la persona no vio. Lo termina el ciclo de los encargos.
//   - La idea, las alergias y las fotos: de esa persona y de ese negocio mientras está abierto. El equipo de To'Latino no las lee y el Super Admin no enseña quién es.
//   - Se entrega con su código o su identificación, y el código nunca llega al panel. Cerrar uno pide permiso, ciudad, motivo, que no sea suyo, y queda en el registro.
// Lo carga cargarFragmentos (guardianes/run.mjs). Al revés: pruebas/alreves/alrevesPastelSoloConSuPrecio.cjs. Lo que pasa de verdad: pruebas/e2e/pastel-medida.cjs.
const G = "pastelSoloConSuPrecio";
export const NOMBRE = G;
export function pastelSoloConSuPrecio({ existsSync, falla, sinComent, ultimaFn }) {
  const M = "packages/db/migrations/1431_pastel_a_la_medida.sql", L = "apps/web/lib/", F = `${L}medida.ts`, P = `${L}medida-panel.ts`, E = `${L}medida-equipo.ts`, A = "apps/web/app/panel/acciones-medida.ts", C = "apps/web/app/(app)/pastel/acciones.ts", O = `${L}pedidos.ts`, V = `${L}fotos-privadas.ts`, B = `${L}barrido.ts`;
  for (const f of [M, F, P, E, A, C, O, V, B]) if (!existsSync(f)) return falla(G, f, 0, "falta un archivo del pastel a la medida");
  const pide = (f, t, que) => { for (const [x, m] of que) if (!t.includes(x)) falla(G, f, 0, m); };
  const orden = (f, t, xs, m) => { let i = -1; for (const x of xs) { const j = t.indexOf(x, i + 1); if (j < 0) return falla(G, f, 0, m); i = j; } };
  const fn = (n) => ultimaFn(n) ?? "", trozo = (t, a) => { const i = t.indexOf(a), j = t.indexOf("\n}", i); return i < 0 ? "" : t.slice(i, j < 0 ? undefined : j); };
  const m = sinComent(M);
  pide(M, fn("medidas_antes"), [["coalesce(current_setting('tl.medida_paga', true), '') <> new.id::text then raise", "un pedido de precio pasa a pagado sin medida_pagar"], ["if old.estado = 'pagada' then raise", "lo ya pagado puede cambiar"],
    ["and new.version <> old.version + 1 then", "cambiar lo que se pide no anula el precio de antes"], ["medida_lleno(old.pastel_id, old.fecha)", "la fecha cambia con el mismo precio aunque su día no esté lleno"],
    ["if not fusion_en_curso(old.user_id, new.user_id) or", "un pedido de precio puede cambiar de persona"]]);
  if ((fn("medidas_antes").match(/perform medida_tope\(new\.user_id, new\.id\);/g) ?? []).length !== 2) falla(G, M, 0, "pedir precio, o volver a pedirlo, no mira los topes de esa persona");
  orden(M, fn("medida_tope"), ["pg_advisory_xact_lock(hashtextextended('medida:' || p_persona", ">= cfg_int('medida_abiertas_max')", ">= cfg_int('medida_dia_max')"], "los topes de una persona no se miran con su candado");
  pide(M, fn("medida_precios_antes"), [["if tg_op <> 'INSERT' then raise", "un precio se puede editar o borrar"], ["new.version <> m.version then raise", "un precio entra para lo que se pidió antes"], ["m.respond_by <= clock_timestamp()", "se pone precio después del plazo"]]);
  pide(M, fn("medida_precio_vigente"), [["order by p.id desc limit 1", "vale un precio que no es el último"], ["x.version = m.version", "vale el precio de otra versión"], ["> clock_timestamp()", "vale un precio vencido"]]);
  const pg = fn("medida_pagar");
  orden(M, pg, ["from medidas where id = p_medida for update", "v.clave <> p_clave then raise", "o.user_id is distinct from m.user_id", "o.business_id is distinct from m.business_id", "o.subtotal_cents <> v.cents", "o.pay_mode <> 'app'", "perform encargo_candado(m.business_id, m.fecha)", "medidas_del_dia(m.pastel_id, m.fecha) >=", "set estado = 'pagada'", "set idea = null", "insert into delivery_codes"],
    "pagar no comprueba el precio, la persona, el negocio, el monto o el cupo, o no vacía lo personal");
  orden(M, pg, ["perform set_config('tl.medida_paga', m.id::text, true)", "insert into operation_allergies", "perform set_config('tl.medida_paga', '', true)"], "la marca de medida_pagar no acompaña a la alergia");
  pide(M, m, [["new.answered_by is not null and medida_pagando(new.operation_id) then", "una alergia nace contestada fuera de medida_pagar"], ["m.id = nullif(current_setting('tl.medida_paga', true), '')::uuid)", "medida_pagando no mira la marca de medida_pagar"],
    ["before delete on medida_pastel_fotos for each row", "una foto de un pastel se puede borrar"]]);
  { const pn = "apps/web/app/panel/[id]/[[...r]]/page.tsx", x = sinComent(pn), mp = trozo(sinComent(P), "export async function medidasPanel("), y = mp.indexOf('if (que === "ajustes" || que === "sin") return'), z = mp.indexOf("qAcceso<FilaMedida>(");
    pide(pn, x, [['r[1] === "ajustes" && (r.length === 2 || (r.length === 3 && /^(nuevo|\\d{1,18})$/.test(r[2]!)))) ruta = { sec: "mod", sub: "pasteles"', "los ajustes de un pastel no piden el menú"], ['vista === "ajustes" || vista === "pastel" ? "ajustes" : ord ? "entrada" : "sin")', "quien lleva el menú sin «Hoy y pedidos» recibe los pedidos de precio"]]);
    if (y < 0 || z < y) falla(G, P, 0, "los ajustes leen los pedidos de precio de las personas"); }
  pide(M, fn("medida_foto_de"), [["case when m.estado in ('pidiendo', 'precio') then m.business_id end", "el negocio sigue viendo la foto de un pedido cerrado"], ["x.quitada_at is null", "se ve una foto que la persona quitó"]]);
  pide(M, fn("operations_fogon_recoge"), [["med := medida_de(new.id)", "un pastel pagado se entrega sin su código"]]);
  const per = m.slice(m.indexOf("foreach t in array array['medida_datos', 'medida_fotos']"));
  if (!per.startsWith("foreach") || /acceso_ve_todo/.test(per.slice(0, per.indexOf("end loop"))) || !per.includes("force row level security")) falla(G, M, 0, "la idea, las alergias o las fotos las lee alguien más que esa persona y ese negocio");
  const t = sinComent(F), pag = trozo(t, "export async function pagarMedida(");
  orden(F, pag, ["ponerAcceso(c, { usuario: userId })", "'pedido:'", "m.user_id = $2::uuid for update of m", 'if (m.estado === "pagada"', "v.clave !== p.clave", 'puedeVender(c, biz, "medida")', "select encargo_candado(", "select medida_lleno(", "D0?.dias[0]?.horas.includes(m.hora)", "precioVistoVale(p.visto, precio)", "retenerPedido(", "clave: v.clave", "gd.tomar(retenido)", "registrarRetencion(c,", "guardarEncargo(c,", "select medida_pagar(", "gd.guardar()"],
    "el cobro no mira antes la fila, el precio, el día y el total que la persona vio, o no nace entero en una transacción");
  pide(F, pag, [["total: K.total, subtotal: K.sub", "se retiene un monto que no es el de la cuenta"], ["terminarAceptar(r.op)", "el cobro no lo termina el ciclo de los encargos"]]);
  // Un solo sitio que mueve dinero en todo el motor.
  for (const f of [F, P, E]) { const x = sinComent(f).replace(/^import .*$/gm, ""), n = (x.match(/\bretenerPedido\b/g) ?? []).length; if (/\bpasarela\b|\bcobrarOperacion\b/.test(x) || n !== (f === F ? 1 : 0)) falla(G, f, 0, "hay otro sitio que cobra un pastel a la medida"); }
  for (const n of ["pedirOtraVez", "otraFecha", "retirar"]) if (!trozo(t, `export async function ${n}(`).includes("await tomar(c, id, userId)")) falla(G, F, 0, `${n} no toma la fila de esa persona`);
  pide(F, trozo(t, "async function guardarDatos("), [["await tomarFotoNueva(c, f, userId)", "se pone la foto de otra persona"]]);
  pide(F, trozo(t, "export async function codigoMedida("), [["o.user_id = $2::uuid", "otra persona ve el código"], ["(medida_de(o.id) or semana_de(o.id) or camion_de(o.id))`" /* C-10 y C-9 · o de la comida por semana o de un camión, que se recogen igual */, "el código sale en un pedido que no es de un pastel"]]);
  if (!/`with v as \(update medida_datos d set idea = null[\s\S]*?f as \(update medida_fotos x set quitada_at = now\(\) from v/.test(trozo(t, "export async function vaciarMedidas("))) falla(G, F, 0, "la idea se vacía en una orden y sus fotos en otra: si la segunda falla, quedan");
  pide(`${L}encargos-ciclo.ts`, sinComent(`${L}encargos-ciclo.ts`), [["await P.alNegocio(id, \"biz_med_pago\"", "si el proceso muere al pagar, el negocio no se entera"]]);
  const p = sinComent(P);
  pide(P, trozo(p, "export async function ponerPrecio("), [["if (min && x.cents < min) return no(", "se pone un precio por debajo del mínimo a domicilio del negocio"]]);
  if (/k\.cliente/.test(p)) falla(G, P, 0, "el código para recoger llega al panel");
  for (const n of ["ponerPrecio", "noPuedo", "preguntar"]) if (!/enNegocio\(negocio,|\}>\(\{ negocio \},/.test(trozo(p, `export async function ${n}(`))) falla(G, P, 0, `${n} no declara de qué negocio es`);
  const a = sinComent(A), c = sinComent(C);
  pide(A, a, [["await mismoOrigen()", "una acción del panel no mira de dónde viene"], ['parte: "ord" | "cat" = "ord") => ((await mismoOrigen()) && typeof id === "string" ? accesoPanel(id, parte) : null)', "se contesta un precio sin «Hoy y pedidos»"]]);
  if ((a.match(/export async function /g) ?? []).length !== (a.match(/await entrar\(negocio(?:, "cat")?\)/g) ?? []).length || (a.match(/export async function medida(?:Guardar|Quitar)\([^\n]*\n\s+const a = await entrar\(negocio, "cat"\);/g) ?? []).length !== 2) falla(G, A, 0, "una acción del panel no pide su permiso (lo que se ofrece, el del menú)");
  if (!/mismoOrigen\(\)/.test(c) || !/\byo\(\)/.test(c)) falla(G, C, 0, "una acción de la persona no mira su sesión");
  pide(O, sinComent(O), [["select medida_de($1::bigint) or semana_de($1::bigint) or camion_de($1::bigint) as si", "un pastel pagado se marca entregado sin pedir el código"]]);
  pide(V, sinComent(V), [["medida_foto_de(m.id) f where m.owner_kind = 'medida'", "las fotos de la idea no pasan por su permiso"]]);
  const e = sinComent(E), ce = trozo(e, "export async function cerrarMedida(");
  orden(E, ce, ['s.puede("neg", "retirar")', "m.length < 3", "city_id = any($2::text[])", "for update", "esSuNegocio(", "esSuPersona(", "set estado = 'cerrada'", "await auditar(c,", '"med_cerrada"', '"biz_med_cerrada"'], "cerrar un pedido de precio no pide permiso, ciudad, motivo o que no sea suyo, o no queda anotado ni avisa a los dos");
  if (/medida_datos|medida_fotos|join users|first_name/.test(trozo(e, "export async function medida360("))) falla(G, E, 0, "el Super Admin enseña quién lo pidió o lo que contó");
  pide(B, sinComent(B), [["barrerMedidas", "lo que se venció no se cierra"], ["vaciarMedidas", "la idea y las fotos de lo cerrado no se borran"]]);
}
