// 25 dic · Seguridad · S-99 · Guardián inscripcionReservadaAlEquipo (vista del equipo). Qué es reservado lo dice OPERACION_DELICADA.
// Al revés: pruebas/alreves/alrevesInscripcionReservadaAlEquipo.cjs. Lo que pasa de verdad: pruebas/e2e/inscripcion-reservada-equipo.cjs.
const G = "inscripcionReservadaAlEquipo", F = "apps/web/lib/inscripciones.ts", UI = "apps/web/app/panel/Inscripciones.tsx", CN = "apps/web/lib/citas-negocio.ts", ED = "apps/web/lib/edu.ts", CB = "apps/web/lib/cobros.ts", UC = "apps/web/app/panel/Cobros.tsx", UE = "apps/web/app/panel/Edu.tsx", CP = "apps/web/lib/citas-panel.ts", AC = "apps/web/lib/panel-actividad.ts", PA = "apps/web/lib/panel.ts", UH = "apps/web/app/panel/Pedidos.tsx";
export const NOMBRE = G;
export function inscripcionReservadaAlEquipo({ falla, sinComent }) {
  const mira = (f) => { const t = sinComent(f).replace(/\s+/g, " "); return (x, m) => { if (!t.includes(x)) falla(G, f, 0, m); }; };
  const i = mira(F), u = mira(UI), c = mira(CN), e = mira(ED), cb = mira(CB), uc = mira(UC), ue = mira(UE), cp = mira(CP), ac = mira(AC), pa = mira(PA), uh = mira(UH);
  i('import { OPERACION_DELICADA } from "./operacion-delicada";', "si una inscripción es reservada lo dice OPERACION_DELICADA");
  i('as libres, ${OPERACION_DELICADA("o")} as reservada from operations o', "la lista del panel pregunta si cada inscripción es reservada");
  i("rows.map((x) => paraEquipo<FilaInsc>(x))", "cada fila de la lista pasa por paraEquipo");
  i("(soloLectura() && reservada ? { ...x, ...TAPADO, libres: null }", "en la vista del equipo, la fila reservada sale tapada y sin su marca");
  i('{ tapada: true, svc: INSC_TAPADA, grupo: null, inicio: null, para: "yo", nivel: null, equipo: null, mat: 0, pago: null }', "tapada: sin servicio, grupo, fecha, para quién, nivel, equipo ni matrícula");
  i("const lugar = soloLectura() && (await contexto(db(), negocio))?.neutro !== false; if (lugar) for (const w of espera) Object.assign(w, { tapada: true, svc:", "la lista de espera de un lugar reservado no dice qué espera cada persona");
  i('if (soloLectura() && (await db().query<{ si: boolean }>(`select ${OPERACION_DELICADA("o")} as si from operations o where o.id = $1::bigint`, [o.id])).rows[0]?.si !== false) {', "el detalle pregunta si es reservada, y ante la duda la tapa");
  i('return { ...v, ...TAPADO, k: "clase", cuando: { es: "", en: "" }, fin: null, pasos: [], precio: 0, gratis: false, matLocal: 0, monto: 0, devuelto: 0, devolucion: { camino: 0, fallida: 0 }, plan: null,', "el detalle tapado no lleva precio, plan ni dinero");
  i("if ((await contexto(db(), negocio))?.neutro !== false) return true;", "en un lugar reservado, los grupos salen tapados");
  i("where o.business_id = $1 and o.kind = 'enrollment' and ${OPERACION_DELICADA(\"o\")}) as si`", "los grupos se tapan con cualquier inscripción reservada, también una cancelada o terminada");
  i("const tapados = await gruposTapados(negocio);", "la lista de grupos pregunta si van tapados");
  e('if (soloLectura() && (await (await import("./inscripciones")).gruposTapados(negocio))) for (const g of G) Object.assign(g, { tapado: true, total: 0, fuera: 0, ocupados: 0 });', "Lo que vendes no dice cuántos hay en un grupo tapado");
  ue('...(g.tapado ? [] : [', "la ficha de un grupo tapado no enseña sus cupos ocupados");
  cb("`select ${reservada} is not false as reservada,", "Cobros lee si la operación es reservada");
  cb("const RESERVADA_PANEL = `(coalesce(o.details->>'rubro', '') = 'salud' or ${OPERACION_DELICADA(\"o\")})`;", "qué cobro es reservado lo dice OPERACION_DELICADA");
  cb("disputa: null, silla: null };", "el cobro reservado no dice su disputa ni su silla");
  cb("estado: r.estado, at: r.dia, tarjeta: null", "el cobro reservado sale con su día, sin la hora");
  cb("if (soloLectura()) L.rows.sort(", "el cobro reservado va al final de los de su día");
  cb("semana: tapada ? null : {", "con un cobro reservado, las cifras de la semana no viajan");
  cb("const tapada = await semanaTapada(negocio, arrastre);", "la semana pregunta con su propia consulta, no con la lista");
  cb("p.status in ('captured', 'partially_refunded', 'refunded') and ${RESERVADA_PANEL} is not false and ($2::boolean or p.captured_at", "la semana se tapa con cualquier cobro reservado de esa semana");
  cb("interval '26 hours' and ${RESERVADA_PANEL} is not false) as si`, [negocio])).rows[0]?.si !== false) return { cents: null, n: 0 };", "Vendido hoy no sale con algo reservado cerrado hoy");
  uh("c.vendido === null ?", "Vendido hoy, tapado, no enseña $0");
  cp("o.kind = 'appointment' and ${OPERACION_DELICADA(\"o\")} is not false) as si`, [negocio])).rows[0]?.si !== false;", "las cuentas de citas preguntan si hay una reservada, en cualquier estado");
  ac("and not $3::boolean group by 1)", "con una cita reservada, Actividad no cuenta citas por servicio");
  ac("citas: tapadas ? null : x.citas,", "con una cita reservada, Actividad no dice cuántas");
  pa("sale: m.sale != null && citasTap ? 0 : m.sale,", "con una cita reservada, Equipo no dice cuántas le quedan a quien sale");
  cb("const reservada = soloLectura() ? RESERVADA_PANEL : \"false\";", "Cobros pregunta si la operación es reservada en la vista del equipo");
  cb('if (r.reservada) return { tapada: true, num: "", tipo: "", quien: "", monto: 0, comision: 0, servicio: 0, devuelto: 0,', "el cobro reservado no dice de quién, de qué ni cuánto");
  uc("p.tapada ? { key: `r${i}`", "la fila de un cobro reservado no enseña $0 ni un número vacío");
  i("grupos: tapados ? [] : grupos, espera,", "los grupos tapados no viajan a la pantalla");
  i("nota: null, ninoPanel: null, notaPrivada: false, tutor: null,", "el detalle tapado no lleva la nota ni los datos del niño");
  i("pasos.filter((e) => PASOS_QUE_SALEN.has(e.kind)).map((e) => ({ ...e, note: null }))", "la línea de tiempo tapada: solo los pasos de la lista, sin sus frases");
  i('new Set(["insc_sent", "insc_ok", "insc_no", "insc_alt", "alt_accepted", "alt_declined", "insc_exp", "insc_cx", "insc_cx_kept", "insc_biz_cx", "insc_seg_cx", "insc_start", "insc_done", "insc_cancel_req", "insc_cancel_ok"])', "los pasos que salen no hablan del servicio ni del dinero");
  // Se tapa antes de abrir los datos del niño y las notas.
  const t = sinComent(F), a = t.indexOf("return { ...v, ...TAPADO"), b = t.indexOf("leerNino(o.id, { negocio, actor: actorId })");
  if (a < 0 || b < 0 || a > b) falla(G, F, 0, "el detalle se tapa antes de abrir los datos del niño");
  u('x.tapada ? "" : paraL(c, x.para)', "la fila tapada no dice para quién es");
  u('if (x.estado === "pending" && !x.tapada) {', "la ficha tapada no ofrece grupos ni fechas");
  u('{ type: "kv", items: x.tapada ? [{ k: E2("PERSONA", "PERSON"), v: x.cliente }] : [', "la ficha tapada no dice precio, grupo ni para quién");
  c('delicada = o.det?.rubro === "salud" || (await c.query<{ si: boolean }>(`select ${OPERACION_DELICADA("o")} as si from operations o where o.id = $1::bigint`, [o.id])).rows[0]?.si !== false;', "el aviso de otra hora de una cita reservada no nombra a quien atiende");
}
