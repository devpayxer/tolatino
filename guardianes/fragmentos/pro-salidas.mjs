/* proSalidas (23 dic, Profesionales · PR-1; dinero, permisos y datos personales) · Las cuentas y las salidas de una consulta (lib/total-escrito.ts):
   1. Una sola cuenta del total (pro-comun › totalPro): la usan el servidor y la vista previa del panel. «Solo si ganas» lo dice solo un abogado que cobra parte de lo que ganes.
   2. Contratado, un total nuevo es un cambio: pide motivo, lleva escrito lo que ya aceptó y no toca el caso; vale el aceptado hasta el OK. Ni el «no» ni que venza cierran un caso contratado.
   3. Se acepta la versión que se vio, sin vencer. Terminar exige un total aceptado y ningún cambio abierto. «Pasó la consulta», desde su hora.
   4. Todo paso toma el candado del negocio, el acceso de quien toca y la cita bloqueada, en ese orden, y es de su dueño (negocio o cliente). El barrido, cita por cita, igual.
   5. Toda salida retira el total mandado antes de cerrar. Reabrir exige que las dos partes sigan activas.
   6. El motivo y la fecha de un cierre son privados: van a op_private (la fecha, cifrada), se borran con la nota, y «No puedo tomarlo» no se le enseña al cliente.
   7. La oficina escribe primero solo sobre una consulta suya: la persona sale de la consulta.
   Al revés: pruebas/alreves/alrevesProSalidas.cjs. Lo que pasa de verdad: pruebas/e2e/pro-salidas.cjs. */
export const NOMBRE = "proSalidas";
export function proSalidas({ existsSync, falla, sinComent }) {
  const lee = (f) => (existsSync(f) ? sinComent(f).replace(/\s+/g, " ") : "");
  const L = "apps/web/lib/", F = `${L}total-escrito.ts`, P = `${L}pro-comun.ts`, V = `${L}citas-pro.ts`, M = `${L}mensajes.ts`, FL = `${L}citas-flujo.ts`, PA = "apps/web/app/panel/Citas.tsx";
  const T = lee(F), mal = (f, m) => falla(NOMBRE, f, 0, m);
  const de = (X, n) => { const i = X.search(new RegExp(`(?:function|const) ${n}\\b`)); if (i < 0) return ""; const r = X.slice(i + 9), j = r.search(/(?:export )?(?:async )?function \w+/); return j < 0 ? r : r.slice(0, j); };
  const orden = (X, ...Y) => { let k = -1; return Y.every((y) => { const n = X.indexOf(y, k + 1); if (n < 0) return false; k = n; return true; }); };
  const A = de(T, "abrir"), LE = de(T, "leer"), PS = de(T, "pasoPro"), CC = de(T, "casoCliente"), MT = de(T, "mandarTotal"), DT = de(T, "decidirTotal"), BP = de(T, "barrerPro"), VP = de(T, "vistaPro");
  if (![A, LE, PS, CC, MT, DT, BP, VP].every(Boolean)) return mal(F, "faltan las salidas de una consulta de Profesionales");

  if (!lee(P).includes("return { credit, total: fee - credit + gov }")) mal(P, "el total por escrito es honorario − consulta que se descuenta + gobierno (totalPro)");
  if (!MT.includes("= totalPro(o.det, fee, gov)") || !lee(PA).includes("totalPro(p.det, fee, gov)")) mal(F, "el total sale de una sola cuenta (totalPro), en el servidor y en la vista previa del panel");
  if (!/s\.k === "pct" && s\.unit === "caso" && !!kind && ABOGADO\.includes\(kind\)/.test(lee(P))) mal(P, "«solo si ganas» lo dice solo un abogado que cobra parte de lo que ganes");

  if (!MT.includes('if (!Object.hasOwn(MOT_CAMBIO, String(f?.motivo ?? ""))) return no(') || !MT.includes("t.extras.filter((_, k) => t.ok.includes(k))") || !MT.includes("JSON.stringify([...kept, ...extras])")) mal(F, "un cambio de precio pide motivo y lleva escrito lo que el cliente ya aceptó");
  if (!MT.includes("else if (!cambia) await c.query(`update operations set status_detail = 'quote'")) mal(F, "mandar un cambio no toca un caso contratado");
  if (!orden(DT, 'await retirarMandado(c, o.id, "declined"); if (cambio) {', "return { ok: true }; }", 'await cerrar(c, o.id, "nohire"')) mal(F, "decir que no a un cambio deja el caso con el total de antes");
  if (!orden(BP, 'if (o.detail === "hired") {', "return async () =>", 'if (o.detail !== "quote") return null;', 'await cerrar(c, o.id, "nohire"')) mal(F, "un cambio que vence no cierra un caso contratado");
  if (!DT.includes("i < t.kept ||")) mal(F, "lo que ya había aceptado sigue aceptado en la versión nueva");

  if (!orden(DT, "if (t.version !== Math.round(Number(version))) return no(", "if (t.vencido) return no(", "status = 'accepted'")) mal(F, "se acepta la versión que se vio y sin vencer");
  if (!orden(PS, 'if (!conf || d !== "hired") return', 'if (paso !== "terminado") return YA;', "if (cambio) return no(", "status_detail = 'done'")) mal(F, "terminar exige un total aceptado y ningún cambio abierto");
  if (!orden(PS.slice(PS.indexOf('if (paso === "consulta")')), "if (!o.paso_hora) return no(", "status_detail = 'consulted'")) mal(F, "«Pasó la consulta» sale desde su hora");

  if (!orden(A, "o.details->>'rubro' = 'pro'", "pg_advisory_xact_lock(hashtext('cita:' || $1))", "await ponerAcceso(c, quien)", "return leer(c, z.id)") || !/\["business_id", quien\.negocio\] : \["user_id::text", quien\.usuario\]/.test(A) || !LE.includes("for update")) mal(F, "toda acción toma el candado del negocio, el acceso y la cita bloqueada, y solo sobre una consulta propia");
  for (const [n, X, q] of [["pasoPro", PS, "{ negocio }"], ["mandarTotal", MT, "{ negocio }"], ["casoCliente", CC, "{ usuario: userId }"], ["decidirTotal", DT, "{ usuario: userId }"]]) if (!orden(X, `await abrir(c, ${q}, numero)`, "if (!o) return NO_ES;")) mal(F, `${n} abre la consulta con el candado y como quien toca`);
  if (!orden(BP, "pg_advisory_xact_lock(hashtext('cita:' || $1))", "await ponerAcceso(c,", "await leer(c, id)")) mal(F, "el barrido trabaja cita por cita, con el mismo candado");

  for (const [n, X, k] of [["cerrar sin total", PS, '"sintotal", { por'], ["no puedo seguir", PS, '"sinterminar", { por'], ["cierra el cliente", CC, 'd === "hired" ? "sinterminar" : "nohire", { por']]) { const i = X.indexOf(`await cerrar(c, o.id, ${k}`), j = X.lastIndexOf("await retirarMandado(c, o.id", i); if (i < 0 || j < 0 || i - j > 90) mal(F, `«${n}» retira el total mandado antes de cerrar`); }
  if (!orden(PS, "if (!o.si_paso) return", "if (!o.partes) return NO_PARTE;", "await reabrir(") || !orden(CC, "if (!o.si_estuve) return", "if (!o.partes) return NO_PARTE;", "await reabrir(") || !MT.includes("if (o.renueva && !o.partes) return NO_PARTE;")) mal(F, "reabrir exige su plazo y que la oficina y el cliente sigan activos");

  if (!/insert into op_private \(operation_id, close_code, near_enc\)/.test(lee(V)) || !/x\.fecha \? cifrar\(x\.fecha\) : null|fecha \? cifrar\(/.test(lee(V))) mal(V, "el motivo y la fecha de un cierre van a op_private, la fecha cifrada");
  if (/jsonb_build_object\('cierre'[^)]*(?:close|motivo|fecha)/.test(T) || !/export type Cierre = \{ por: [^;]+; copia\?: boolean \};/.test(T)) mal(F, "la cita no guarda el motivo ni la fecha del cierre");
  if (!lee(`${L}resenas.ts`).includes("and not (o.details->>'disputa' is not distinct from 'true' and not exists (select 1 from written_totals t where t.operation_id = o.id))")) mal(`${L}resenas.ts`, "un «No llegó» que el cliente niega no da reseña verificada si la oficina no mandó un total");
  if (!VP.includes('"usuario" in quien && p.m === "notomar" ? null : p.m')) mal(F, "«No puedo tomarlo» no se le enseña al cliente");
  if (!lee(FL).includes("set note_enc = null, answers_enc = null, near_enc = null, close_code = null")) mal(FL, "el motivo y la fecha del cierre se borran con la nota");
  // Un cierre guardado después de una purga vuelve a contar (purge_at = null): el barrido busca lo que no se ha purgado.
  if (!/near_enc = excluded\.near_enc, purge_at = null`/.test(lee("apps/web/lib/citas-pro.ts"))) mal("apps/web/lib/citas-pro.ts", "guardar un cierre lo deja otra vez por purgar");
  if (!/or p\.purge_at is null or coalesce\(p\.reason, 'destinatario'\) <> 'destinatario'\)\s+and coalesce\(p\.reason, ''\) not in \('nino', 'fe', 'casa', 'otro'\)/.test(lee(FL))) mal(FL, "lo privado se borra en su plazo aunque el cliente no haya marcado su situación");
  if (!PS.includes("!Object.hasOwn(MOT_OFICINA, String(x.m))") || !CC.includes("!Object.hasOwn(MOT_CLIENTE, m)")) mal(F, "los motivos son solo los de la lista");

  const ES = lee(M), HC = de(ES, "hiloDeConsulta");
  if (!/ESCRIBE_SQL = `o\.kind = 'appointment' and o\.details->>'rubro' = 'pro' and persona_recibe\(o\.user_id\) and negocio_recibe\(o\.business_id\) and/.test(ES) || !HC.includes("select o.user_id, o.business_id") || !HC.includes("where o.business_id = $1 and o.number = $2 and ${ESCRIBE_SQL}") || !HC.includes("where chat_threads.blocked_at is null")) mal(M, "la oficina escribe primero solo sobre una consulta suya viva, y la persona sale de la consulta");
}
