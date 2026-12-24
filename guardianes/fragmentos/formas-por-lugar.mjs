// 23 dic (carril PAÍS, decisión DI; docs/diseno/plan/interruptores-por-estado.md; migración 0787) · Guardián formasPorLugar (dinero y permisos: CE, nace con su «al revés»).
// Seis formas de vender (la sexta, el depósito de Fiestas, en la 0789) se abren o se cierran por estado y ciudad. Reglas:
//   - Cada puerta por la que NACE una pregunta forma_exigir, con la conexión de su transacción, y antes de retener dinero.
//   - Lo que ya está en curso termina: ninguna función de las que lo siguen (confirmar, cobrar, devolver, cancelar) pregunta.
//   - Sin fila, cerrada. Manda el estado del negocio (estado_negocio, 0782); la fila de la ciudad, solo si es de ese estado.
//   - La fila la escribe solo el Super Admin (lib/formas-lugar-admin.ts), con permiso, motivo y auditoría.
// Lo carga cargarFragmentos (guardianes/run.mjs). Al revés: pruebas/alreves/alrevesFormasPorLugar.cjs.
const G = "formasPorLugar";
export const NOMBRE = G;
const L = "apps/web/lib/", P = "apps/web/app/panel/", M = "packages/db/migrations/0787_formas_por_lugar.sql", AD = `${L}formas-lugar-admin.ts`, AC = "apps/web/app/admin/acciones-sistema.ts";
// [archivo, función, forma, condición exacta que lleva la pregunta, lo que tiene que venir DESPUÉS (la retención o lo que se guarda)]
const cuerpoFn = (t, nombre) => { const i = t.search(new RegExp(`\\n(?:export )?(?:async )?function ${nombre}\\(`)); if (i < 0) return ""; const j = t.indexOf("\n}", i + 1); return t.slice(i, j < 0 ? undefined : j + 2); };
export const PUERTAS = [
  [`${L}rentas.ts`, "apartarRenta", "renta_deposito", "if (it.dep > 0 && !(await formaExigir(c, \"renta_deposito\", f.negocio))) return", "insert into rentals"],
  [`${P}acciones-rentas.ts`, null, "renta_deposito", "if (dep > 0 && !(await formaExigir(c, \"renta_deposito\", a.negocio.id))) return", "insert into items"],
  [`${P}acciones-rentas.ts`, null, "renta_deposito", "if (dep > it.dep && !(await formaExigir(c, \"renta_deposito\", a.negocio.id))) return", "update items set name"],
  [`${P}acciones-rentas.ts`, "articuloRentaVisible", "renta_deposito", ".rowCount && !(await formaExigir(c, \"renta_deposito\", a.negocio.id)))", "update items set sell"],
  [`${L}visitas-inm.ts`, "pedirVisita", "auto_financiamiento", "if (it.que === \"precal\" && x.rubro === \"dealer\" && !(await formaExigir(c, \"auto_financiamiento\", x.id))) {", "insert into operations"],
  [`${L}autos.ts`, "guardarHerramientaAutos", "auto_financiamiento", "if (financia && !(await formaExigir(c, \"auto_financiamiento\", negocio))) return", "if (p.fin !== undefined)"],
  [`${L}noche-reservas.ts`, "reservarNoche", "mesa_deposito", "if (dep > 0 && !(await formaExigir(c, \"mesa_deposito\", negocio))) {", "pasarela.retener("],
  [`${L}evento-privado.ts`, "pedirEvp", "mesa_deposito", "if (!(await formaExigir(c, \"mesa_deposito\", negocio))) return", "insert into operations"],
  [`${L}evento-privado.ts`, "guardarAjustesEvp", "mesa_deposito", "if (on && !a0.on && !(await formaExigir(c, \"mesa_deposito\", negocio))) return", "insert into private_event_settings"],
  [`${L}citas-pro.ts`, "enviarCitaPro", "cita_video", "if (modo === \"video\" && !(await formaExigir(c, \"cita_video\", negocio))) {", "insert into operations"],
  [`${L}fiestas-reservas.ts`, "pedirFecha", "fiesta_deposito", "if (!vis && x.cuenta && aj.dep > 0 && !(await formaExigir(c, \"fiesta_deposito\", negocio))) aj.dep = 0;", "pasarela.retener("],
  // La de la cita de salud a distancia (lib/citas-salud.ts) la pone el carril de Doctores, con su fila aquí.
  [`${L}apartados.ts`, null, "apartado_abonos", "if (conPlan && !(await formaExigir(c, \"apartado_abonos\", f.negocio))) return", "cob.retenerPedido("],
  [`${P}acciones-retail.ts`, "tiendaGuardar", "apartado_abonos", "if (p?.lay && !h0.lay && !(await formaExigir(c, \"apartado_abonos\", a.negocio.id))) return", "insert into retail_settings"],
];
// Donde se enseña: [archivo, texto que tiene que estar].
const ENSENA = [
  [`${L}rentas.ts`, "forma_abierta('renta_deposito'"], [`${L}noche-publico.ts`, "formaAbierta(\"mesa_deposito\", negocio)"], [`${L}noche-reservas.ts`, "if (dep > 0 && !(await formaAbierta(\"mesa_deposito\", negocio))) return null;"],
  [`${L}evento-privado.ts`, "if (!aj.on || !x.cuenta || !(await formaAbierta(\"mesa_deposito\", negocio))) return null;"], [`${L}evento-privado.ts`, "where s.is_on and forma_abierta('mesa_deposito', b.id)"], [`${L}reservas.ts`, "is_on and forma_abierta('mesa_deposito', business_id)"],
  [`${L}autos-publico.ts`, "forma_abierta('auto_financiamiento', b.id) as financia"], [`${L}autos-publico.ts`, "(b.financia ? x : { ...x, ep: null, bt: null })"], [`${L}pro-publico.ts`, "formaAbierta(\"cita_video\", negocio)"],
  [`${L}salud-publico.ts`, "(i.svc_kind is distinct from 'tele' or forma_abierta('cita_video', $1))"], [`${L}layaway.ts`, "r.layaway and forma_abierta('apartado_abonos', b.id)"],
  [`${L}fiestas-reservas.ts`, "if (aj.dep > 0 && !(await formaAbierta(\"fiesta_deposito\", negocio))) aj.dep = 0;"], [`${L}fiestas-publico.ts`, "if (s && s.dep > 0 && !(await formaAbierta(\"fiesta_deposito\", negocio))) s.dep = 0;"],
  [`${L}categoria.ts`, "${FILTROS_A_LA_VISTA(\"b\")} as tags"], [`${L}visible-publico.ts`, "`formas_a_la_vista(${b}.id, ${b}.category_id, (case when"], [`${L}visible-publico.ts`, "and ${FILTROS_A_LA_VISTA(b)} ${op} ${ks}::text[])`"],
];
export function formasPorLugar({ readFileSync, existsSync, falla, ultimaFn, sinComent, codigo }) {
  for (const f of [M, AD, AC, `${L}formas-lugar.ts`]) if (!existsSync(f)) return falla(G, f, 0, "falta un archivo de las formas por estado");
  const T = {}, txt = (f) => (T[f] ??= sinComent(f));
  for (const [f, fn, forma, cond, luego] of PUERTAS) {
    const t = fn ? cuerpoFn(txt(f), fn) ?? "" : txt(f), i = t.indexOf(cond);
    if (i < 0) falla(G, f, 0, `${fn ?? "la puerta"} no pregunta si «${forma}» está abierta en el estado del negocio (${cond.slice(0, 80)}…)`);
    else if (t.indexOf(luego, i) < 0) falla(G, f, 0, `${fn ?? "la puerta"}: «${forma}» se pregunta después de «${luego}» y tiene que ir antes`);
    else if (/\bretener\w*\(/.test(t.slice(0, i)) && fn) falla(G, f, 0, `${fn}: «${forma}» se pregunta después de retener dinero`);
  }
  // Cada pregunta del código es una de las puertas: una de más puede dejar sin terminar algo que ya está en curso.
  const espera = {}; for (const [f] of PUERTAS) espera[f] = (espera[f] ?? 0) + 1;
  for (const f of codigo) {
    if (!/^(apps|services)\/.*\.tsx?$/.test(f) || f === `${L}formas-lugar.ts` || !/formaExigir|forma_exigir/.test(readFileSync(f, "utf8"))) continue;
    const n = (txt(f).match(/\bformaExigir\(|\bforma_exigir\(/g) ?? []).length;
    if (n > (espera[f] ?? 0)) falla(G, f, 0, `pregunta ${n} veces y tiene ${espera[f] ?? 0} puerta(s): lo que ya está en curso termina y no pregunta; una puerta nueva se añade a PUERTAS con lo que corta`);
    if (/\bforma_exigir\(/.test(txt(f))) falla(G, f, 0, "la puerta se pregunta con formaExigir (lib/formas-lugar.ts)");
  }
  for (const [f, x] of ENSENA) if (!txt(f).includes(x)) falla(G, f, 0, `ya no deja de enseñar lo que está cerrado en ese estado: falta «${x.slice(0, 90)}»`);
  if (!/p_cat = 'NEG-FIESTA' and p_fv && array\['deposit'\] and not forma_abierta\('fiesta_deposito', p_business\) then array_remove\(p_fv, 'deposit'\)/.test(ultimaFn("formas_a_la_vista"))) falla(G, M, 0, "formas_a_la_vista: «aparta con depósito» ya no se quita donde está cerrado");
  const FI = txt(`${L}fiestas-reservas.ts`), fa = FI.search(/if \(dep === 0\) \{\s*await ponerAcceso\(c, \{ usuario: userId \}\);\s*if \(!\(await soltarSinDeposito\(c, userId, x, f\.clave\)\)\)/); if (fa < 0 || fa > FI.indexOf("pasarela.retener(")) falla(G, `${L}fiestas-reservas.ts`, 0, "una fiesta que ya no pide depósito suelta la verificación del banco que dejó su envío");
  const u = (n) => ultimaFn(n).replace(/\s+/g, " ").toLowerCase();
  const ab = u("forma_abierta"), ex = u("forma_exigir"), ca = u("formas_por_lugar_candado");
  if (!ab.includes("f.state = coalesce(b.state, c.state) and (f.city_id is null or (f.city_id = b.city_id and c.state = f.state))") || !/order by \(f\.city_id is not null\) desc limit 1\), false\)/.test(ab)) falla(G, M, 0, "forma_abierta: manda el estado del negocio; la ciudad, solo si es de ese estado; sin fila, cerrada");
  if (!/pg_advisory_xact_lock_shared\(hashtext\('forma:' \|\| p_forma \|\| ':' \|\| coalesce\(estado_negocio\(p_business\), ''\)\)\); return forma_abierta\(p_forma, p_business\)/.test(ex.replace(/--[^;]*?(?=return)/g, ""))) falla(G, M, 0, "forma_exigir: toma el candado compartido y lee después");
  if (!ca.includes("pg_advisory_xact_lock(hashtext('forma:' || new.forma || ':' || new.state))")) falla(G, M, 0, "cambiar una fila ya no espera a quien pasó la puerta");
  if (!readFileSync(M, "utf8").includes("revoke delete, truncate on formas_por_lugar from tolatino_app;")) falla(G, M, 0, "la app podría borrar una fila: se cierra, no se borra");
  for (const f of codigo) if (/^(apps|services|scripts)\/.*\.(tsx?|mjs|cjs|js)$/.test(f) && f !== AD && /(insert\s+into|update|delete\s+from)\s+formas_por_lugar/i.test(readFileSync(f, "utf8"))) falla(G, f, 0, "formas_por_lugar la escribe solo el Super Admin (lib/formas-lugar-admin.ts)");
  const ad = txt(AD), ac = cuerpoFn(txt(AC), "formaLugarGuardar") ?? "";
  if (!ac.includes('await requerir("sys", "editar")')) falla(G, AC, 0, "cambiar una forma pide el permiso de sistema");
  if (!ad.includes("const C = !ciudad && !abierta ? (await c.query") || !ad.includes("and city_id is not null and abierta returning city_id as city`")) falla(G, AD, 0, "cerrar un estado cierra también sus ciudades con decisión propia");
  if (!ad.includes("if (ciudad && abierta && s.ciudadesRol.length && !F.find((f) => !f.city)?.abierta) return")) falla(G, AD, 0, "quien tiene solo unas ciudades no abre una por encima de su estado cerrado");
  if (!/await auditar\(c, /.test(cuerpoFn(ad, "formaCambiar") ?? "")) falla(G, AD, 0, "cambiar una forma queda en la auditoría, en la misma transacción");
}
