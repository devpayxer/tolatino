// Seguridad · S-36 · Guardián delicadoReservado: la lista de qué es delicado y dónde puede leer El Compa está solo en la base (0805), y lo que cambia por ella, en un solo sitio (lib/delicado.ts).
//   (1) la base: las dos columnas nacen sin valor y eso cuenta como lo más reservado (delicada; El Compa no lee), por subcategoría y por negocio; ningún código lee las columnas sueltas;
//   (2) El Compa en Mensajes: un solo freno, frenoMensajes (lib/compa/interruptores.ts), con su caso «reservado». Cada puerta (respuesta automática, el turno, borrador, WhatsApp y SMS,
//       «Pruébalo», encenderlo, el botón, el panel) pregunta antes de leer, de guardar o de llamar al modelo, y ante la duda es que no;
//       Lo que lee lo decide el SERVICIO (1261): con lo delicado en la principal, nada; en una secundaria, solo la conversación que se sabe que nace de otro servicio y no quedó marcada.
//       Sin decir de qué conversación se habla (WhatsApp, SMS), una especialidad delicada basta para que no. La marca la pone la base, con un candado, y no se quita; el turno y el borrador
//       vuelven a mirar con el hilo tomado antes de guardar lo que escribió, antes de llamar al modelo y antes de contestar;
//   (3) los avisos de esta clase: quien los manda dice de qué negocio son (deNegocio), y avisar() y avisarMuchos() eligen con eso su plantilla antes de leerla;
//   (4) un aviso que lleve {negocio} o {cliente} junto a un texto libre ({texto}, {titulo}, {que}) y salga de estos archivos entra en AVISOS_DELICADOS;
//   (5) las plantillas: las de Doctores e Iglesias, sin ninguna variable y privadas; las demás, sin el texto; ninguna migración posterior se lo devuelve;
//   (6) la respuesta fija de una iglesia lleva su horario de misas o cultos leído de su herramienta, sin los grupos y sin mirar el mensaje.
// Lo carga cargarFragmentos. Al revés: pruebas/alreves/alrevesDelicadoReservado.cjs. Lo que pasa de verdad: pruebas/e2e/compa-confidencial-s36.cjs.
const G = "delicadoReservado";
export const NOMBRE = G;
const D = "apps/web/lib/delicado.ts", A = "apps/web/lib/avisos.ts", K = "apps/web/lib/compa/conversacion.ts", I = "apps/web/lib/compa/interruptores.ts", CA = "apps/web/lib/compa/canales.ts", R = "apps/web/lib/compa/respuesta-auto.ts", PN = "apps/web/app/panel/CompaPanel.tsx",
  ME = "apps/web/app/panel/MensajesPanel.tsx", PA = "apps/web/app/panel/Panel.tsx", MS = "apps/web/lib/mensajes.ts", FH = "apps/web/lib/fe-horario.ts", M = "packages/db/migrations/0805_subcategorias_delicadas.sql", T = "pruebas/e2e/compa-confidencial-s36.cjs", N1 = "packages/db/migrations/1261_compa_por_especialidad.sql", T2 = "pruebas/e2e/compa-especialidad.cjs";
// Archivos que mandan avisos con lo que alguien escribió, publicó o buscó en un negocio.
const MANDAN = [MS, "apps/web/lib/novedades.ts", "apps/web/lib/hoy.ts", "apps/web/lib/canales/barrido.ts", K];

export function delicadoReservado({ existsSync, readFileSync, falla, sinComent, ultimaFn, codigo, archivos }) {
  for (const f of [D, A, K, I, CA, R, FH, PN, ME, PA, M, N1, T, T2, ...MANDAN]) if (!existsSync(f)) return falla(G, f, 0, "falta una pieza de lo delicado");
  const fn = (t, n) => { const i = t.search(new RegExp(`(?:export )?(?:async )?function ${n}\\b`)); return i < 0 ? "" : t.slice(i, t.indexOf("\n}", i)); };
  const d = sinComent(D), a = sinComent(A), k = sinComent(K), r = sinComent(R), m = readFileSync(M, "utf8"), base = (n) => String(ultimaFn(n) ?? "");
  // (1)
  if (!/add column if not exists delicada boolean;/.test(m) || !/add column if not exists compa_lee boolean;/.test(m)) falla(G, M, 0, "las dos columnas nacen sin valor");
  if (!/coalesce\(\(select s\.delicada from subcategories s where s\.id = p_subcategoria\), true\)/.test(base("subcategoria_delicada"))) falla(G, M, 0, "una subcategoría sin valor, o que no existe, cuenta como delicada");
  if (!/coalesce\(\(select s\.compa_lee from subcategories s where s\.id = p_subcategoria\), false\)/.test(base("subcategoria_compa_lee"))) falla(G, M, 0, "en una subcategoría sin valor, o que no existe, El Compa no lee");
  const nd = base("negocio_delicado"), nc = base("negocio_compa_lee");
  if (!/b\.category_id in \('NEG-SALUD', 'NEG-FE'\)\s+or/.test(nd) || !/b\.category_id = 'NEG-PRO' and cardinality\(b\.subcategory_ids\) = 0/.test(nd) || !/where subcategoria_delicada\(x\.id\)\)/.test(nd) || !/where b\.id = p_negocio\), true\)/.test(nd))
    falla(G, M, 0, "un negocio es delicado: Doctores e Iglesias siempre, los demás por cualquiera de sus subcategorías, y ante la duda sí");
  if (!/b\.category_id not in \('NEG-SALUD', 'NEG-FE'\)\s+and/.test(nc) || !/not \(b\.category_id = 'NEG-PRO' and cardinality\(b\.subcategory_ids\) = 0\)/.test(nc) || !/not exists \(select 1 from unnest\(b\.subcategory_ids\) x \(id\) where not subcategoria_compa_lee\(x\.id\)\)/.test(nc) || !/where b\.id = p_negocio\), false\)/.test(nc))
    falla(G, M, 0, "El Compa lee en un negocio solo si puede en todas sus subcategorías; en Doctores e Iglesias nunca, y ante la duda no");
  for (const f of codigo) if (/^(apps|services|packages)\//.test(f) && /\.(ts|tsx|mjs|js)$/.test(f) && existsSync(f) && /delicada|compa_lee/.test(readFileSync(f, "utf8")) && /\b(?:s|sc|sub|subcategories)\.(?:delicada|compa_lee)\b/.test(sinComent(f)))
    falla(G, f, 0, "se lee por las funciones de la 0805, no la columna suelta");
  // (2)
  const fi = sinComent(I), fm = fn(fi, "frenoMensajes");
  const PRIN = "when negocio_compa_principal(${b}.id) is not true then 'reservado'";
  for (const q of ["casoSql = (b: string, sin: string, solo: string) => casoDe(b, sin, solo, `when negocio_compa_lee(${b}.id) is not true then 'reservado'`);", `casoAjustesSql = (b: string, sin: string, solo: string) => casoDe(b, sin, solo, \`${PRIN}\`);`, `casoHiloSql = (b: string, sin: string, solo: string, hilo: string) => casoDe(b, sin, solo, \`${PRIN} when hilo_compa_lee(\${hilo}::bigint, \${b}.id) is not true then 'chat'\`);`, "then 'abogados' ${lee} when"])
    if (!fi.includes(q)) falla(G, I, 0, "casoSql pregunta a la base si El Compa puede leer (caso «reservado»)");
  if (!/let caso: CasoMensajes \| null = "reservado";\s*try \{/.test(fm) || !/if \(r\) caso = r\.caso;\s*\} catch \{\s*\}/.test(fm)) falla(G, I, 0, "frenoMensajes: ante la duda, El Compa no entra");
  if (!/return borrador && caso === "profesionales" \? null : caso;/.test(fm)) falla(G, I, 0, "donde es reservado no hay ni borrador");
  if (!fm.includes('donde: Donde = null, c?: PoolClient') || !fm.includes('donde === null ? `select ${casoSql("b", "$2", "$3")} as caso') || !fm.includes('donde === "ajustes" ? `select ${casoAjustesSql("b", "$2", "$3")} as caso') || !fm.includes(': `select ${casoHiloSql("b", "$2", "$3", "$4")} as caso')) falla(G, I, 0, "frenoMensajes: sin decir de qué conversación se habla, basta una especialidad delicada");
  const fc = fn(fi, "frenoConCandado"), iU = fc.indexOf("from chat_threads where id = $1::bigint for update"), iF = fc.indexOf("return frenoMensajes(negocio, borrador, hilo, c);");
  if (iU < 0 || iF < iU || !fc.includes('.rowCount) return "reservado";')) falla(G, I, 0, "frenoConCandado: primero toma el hilo y después pregunta, en la misma transacción");
  // (2b) La base: qué servicio, qué conversación, y la marca que no se quita.
  const np = base("negocio_compa_principal"), hl = base("hilo_compa_lee"), oc = base("operacion_compa_lee"), or = base("operacion_reservada_equipo"), cr = base("compa_conversacion_reservada_equipo"), ov = base("compa_origen_vale"), hp = base("compa_hilo_puerta"), oe = base("operacion_especialidades"), hg = base("compa_hilo_guarda"), hm = base("compa_hilo_operacion"), hq = base("compa_hilo_solicitud"), hd = base("compa_hilo_desde"), n1 = readFileSync(N1, "utf8");
  if (!/b\.category_id not in \('NEG-SALUD', 'NEG-FE'\)\s+and/.test(np) || !/not \(b\.category_id = 'NEG-PRO' and cardinality\(b\.subcategory_ids\) = 0\)/.test(np) || !/or subcategoria_compa_lee\(b\.subcategory_ids\[1\]\)/.test(np) || !/where b\.id = p_negocio\), false\)/.test(np))
    falla(G, N1, 0, "con lo delicado en la categoría o en la especialidad principal (la primera), El Compa no entra en ningún mensaje");
  if (!hl.includes("select t.compa_reservado_at is null and negocio_compa_principal(t.business_id)") || !hl.includes("and (negocio_compa_lee(t.business_id) or compa_origen_vale(t.compa_origen_at, t.compa_origen_op, t.compa_origen_srv_at))") || !hl.includes("and not compa_trato_reservado(t.user_id, t.business_id)") || !/t\.business_id = p_negocio\), false\)/.test(hl))
    falla(G, N1, 0, "una conversación marcada no se lee; con una especialidad delicada, solo la que se sabe de qué servicio nace, y ante la duda no");
  if (!/not subcategoria_compa_lee\(x\.id\)/.test(oc) || !/negocio_compa_lee\(o\.business_id\) or not exists \(select 1 from unnest\(e\.l\) x \(id\) where x\.id is null\)/.test(oc) || !/where o\.id = p_operacion\), false\)/.test(oc) || !/array\[null\]::text\[\]\)/.test(oe) || !oe.includes("o.details->>'item' ~ '^\\d{1,18}$'"))
    falla(G, N1, 0, "la operación se lee solo si se puede en todos sus servicios; uno sin especialidad, en un negocio con una delicada, es que no");
  if (!/coalesce\(o\.details->>'neutro', ''\) = 'true' or negocio_delicado\(o\.business_id\) from operations o where o\.id = p_operacion\), true\)/.test(or))
    falla(G, N1, 0, "lo que no ve el equipo va por la regla ancha: cualquier especialidad delicada del negocio, y ante la duda sí");
  if (!cr.includes("(c.business_id is not null and conversacion_reservada(c.business_id))") || !cr.includes("t.compa_reservado_at is not null or conversacion_reservada(t.business_id) or compa_trato_reservado(t.user_id, t.business_id)") || !/where c\.id = p_conversacion\), true\)/.test(cr)) falla(G, N1, 0, "la copia que guarda El Compa se tapa igual que la conversación, y también la de un chat que quedó reservado");
  const hr = base("hilo_reservado"); if (!/select h\.compa_reservado_at is not null or conversacion_reservada\(h\.business_id\) from chat_threads h where h\.id = p_hilo\), true\)/.test(hr) || !n1.includes("function hilo_reservado(p_hilo bigint) returns boolean language sql stable security definer set search_path = public, pg_temp")) falla(G, N1, 0, "los mensajes de un chat que quedó reservado también se tapan al equipo");
  if (!/p_srv > now\(\) - interval '7 days'/.test(ov) || !/then coalesce\(o\.scheduled_at, now\(\)\)/.test(ov) || !/(?:when 'done'|o\.status = 'done') then o\.done_at/.test(ov) || !/end > now\(\) - interval '7 days'/.test(ov) || !/end, false\)/.test(ov)) falla(G, N1, 0, "de dónde nace una conversación vale mientras siga abierto y hasta 7 días después");
  if (!hp.includes("perform acceso_exigir_persona(") || !hp.includes("elsif de is null and p_seguir is not true then\n    update chat_threads set compa_origen_at = null, compa_origen_op = null, compa_origen_srv_at = null")) falla(G, N1, 0, "«Escribir», sin decir de qué servicio, borra de dónde nacía la conversación");
  for (const [n, b] of [["compa_hilo_operacion", hm], ["compa_hilo_solicitud", hq]]) if (!/update chat_threads set compa_reservado_at = now\(\) where id in \([\s\S]*for update skip locked\);/.test(b) || /pg_advisory|update chat_threads set compa_reservado_at = now\(\) where user_id/.test(b)) falla(G, N1, 0, `${n}: quien cierra una operación no espera por la conversación (una cita no falla por un mensaje)`);
  if (!/not operacion_compa_lee\(o\.id\) then/.test(hm) || !/not solicitud_compa_lee\(new\.id\) then/.test(hq) || !/tg_op = 'INSERT' then\s+if new\.compa_reservado_at is null and compa_trato_reservado\(new\.user_id, new\.business_id\)/.test(hg)) falla(G, N1, 0, "la conversación se marca al nacer y al cerrarse una operación o una solicitud que El Compa no lee");
  if (!/elsif old\.compa_reservado_at is not null then\s+new\.compa_reservado_at := old\.compa_reservado_at;/.test(hg)) falla(G, N1, 0, "la marca de una conversación no se quita");
  if (!/if not operacion_compa_lee\(new\.operation_id\) then new\.compa_reservado_at := now\(\);/.test(hg) || !/when s is null then negocio_compa_lee\(h\.business_id\) else subcategoria_compa_lee\(s\) end/.test(hp) || !/lee is false or compa_trato_reservado/.test(hp)) falla(G, N1, 0, "ligar la conversación a una operación o a un servicio que no se lee la marca");
  for (const t of ["compa_hilo_operacion after insert or update of details, user_id, business_id on operations", "compa_hilo_linea after insert or update of item_id on operation_lines", "compa_hilo_solicitud after insert on request_targets"])
    if (!n1.includes(`create constraint trigger ${t} deferrable initially deferred for each row`)) falla(G, N1, 0, "la base marca la conversación al cerrar cada operación, línea o solicitud");
  if (!/coalesce\(t\.compa_origen_at, '-infinity'\) from chat_threads t where t\.id = p_hilo\), 'infinity'\)/.test(hd)) falla(G, N1, 0, "de una conversación que no se ve no va nada al modelo; de la que nace de un servicio, lo de desde entonces");
  // (2c) Volver a mirar con el hilo tomado, en el turno, el borrador y lo que se manda.
  const ur = fn(k, "unaRespuestaAuto"), MIRA = "if (await frenoConCandado(c, t.negocio, false, t.id)) return null;", p1 = ur.indexOf(MIRA), p2 = ur.indexOf(MIRA, p1 + 1);
  if (p1 < 0 || p1 > ur.indexOf("insert into compa_conversations") || p2 < 0 || p2 < ur.indexOf("await respuestaAuto(") || p2 > ur.indexOf("insert into chat_messages") || !ur.includes('if (!conv) return comoAntes(t, "ya_no");') || !ur.includes('if (otra === null) return comoAntes(t, "ya_no");') || !ur.includes("lang, donde: t.id, ultimo, historial, ctx });"))
    falla(G, K, 0, "el turno vuelve a mirar, con el hilo tomado, antes de guardar lo que escribió y antes de contestar");
  const co = k.slice(k.lastIndexOf("async function consultar(")), pS = co.indexOf("if (x.sigue && !(await x.sigue().catch(() => false))) {");
  if (pS < 0 || pS < co.indexOf("await gastar(") || pS > co.indexOf("m.responder(entrada)") || !fn(k, "respuestaAuto").includes("sigue: async () => !(x.donde && x.donde !== \"ajustes\" ? await txAcceso({ sistema: \"compa-auto\" }, (c) => frenoConCandado(c, x.negocio.id, x.borrador, x.donde!)) : await frenoMensajes(x.negocio.id, x.borrador, x.donde ?? null))"))
    falla(G, K, 0, "justo antes de llamar al modelo se vuelve a mirar, con el hilo tomado");
  const bn = fn(k, "borradorNegocio"), pB = bn.indexOf("(c) => frenoConCandado(c, negocio, true, b.hilo!));");
  if (pB < bn.indexOf("await respuestaAuto(") || pB > bn.lastIndexOf("insert into compa_messages") || !bn.includes("if (cambio) return { ok: false, msg: TXT_FRENO[cambio] };") || !bn.includes("lang, donde: b.hilo, ultimo, historial, ctx, crisis });")) falla(G, K, 0, "el borrador vuelve a mirar antes de guardarse y de entregarse");
  const ms = sinComent(MS), pL = ms.indexOf("const lee = (crisis || !!compa) && (await compaLee(b.id, t.id, c));");
  if (!fn(sinComent(R), "compaLee").includes("const lee = !(await frenoMensajes(negocio, false, hilo, c));") || !fn(sinComent(R), "compaLee").includes("catch { await c.query(`rollback to savepoint compa_lee`); return false; }")) falla(G, R, 0, "compaLee pregunta con el mismo freno, y si falla El Compa no entra");
  if (pL < 0 || pL < ms.indexOf("operation_id = coalesce($3, operation_id)") || pL < ms.indexOf("compa_hilo_puerta($1::bigint, $2::bigint, $3::bigint, $4, true)") || !ms.includes("if (crisis && lee) await") || !ms.includes('if (lee && compa === "ahora") await') || !ms.includes('if (lee && compa === "espera") await')) falla(G, MS, 0, "el mensaje entra en la cola de El Compa solo si lee ESA conversación, ya ligada a su servicio");
  // (2d) Las puertas: la ficha dice de qué servicio; la lista y los avisos, que sigue la que tenía; lo demás es «Escribir» y el servidor lo trata como tal.
  if (!ms.includes("select compa_hilo_puerta($1::bigint, $2::bigint, $3::bigint, $4, false)`, [t.id, deOp?.op ?? null, servicioDe(srv), seguir]") || !ms.includes("[t.id, ctx?.op ?? null, servicioDe(srv), seguir]") || (ms.match(/seguir = false\): Promise/g) ?? []).length !== 2) falla(G, MS, 0, "abrir y escribir dicen la puerta, y sin decirla es «Escribir»");
  const FN = "apps/web/app/(app)/n/[id]/", lee9 = (f) => (existsSync(FN + f) ? sinComent(FN + f) : "");
  for (const f of ["Ficha.tsx", "FichaNueva.tsx"]) if (!lee9(f).includes('router.push(`/cuenta/mensajes/${f.id}${srv ? `?srv=${encodeURIComponent(srv)}` : ""}`)') || /onClick=\{escribir\}|de=msj/.test(lee9(f))) falla(G, FN + f, 0, "«Escribir» desde la hoja de un servicio lleva cuál (?srv=); el del negocio, nada");
  for (const [f, q] of [["Dealer.tsx", "v.acc.escribir((x ?? s)!.id)"], ["Inmueble.tsx", "v.acc.escribir(s?.id)"], ["Insc.tsx", "v.acc.escribir(s.id)"], ["Noche.tsx", "acc.escribir(id)"]]) if (!lee9(f).includes(q)) falla(G, FN + f, 0, "«Escribir» desde la hoja de un servicio lleva cuál (?srv=); el del negocio, nada");
  for (const f of codigo) if (/^apps\/web\/.*\.tsx?$/.test(f) && f !== I && f !== MS && existsSync(f) && /hilo_compa_lee|compa_reservado_at|compa_origen_at/.test(sinComent(f))) falla(G, f, 0, "si El Compa lee una conversación lo dice frenoMensajes (y la marca del panel, lib/mensajes.ts)");
  for (const f of codigo) if (/^apps\/web\/.*\.tsx?$/.test(f) && f !== I && existsSync(f) && /negocio_compa_lee|negocio_compa_principal|compaSinMensajes/.test(readFileSync(f, "utf8")) && /negocio_compa_lee|negocio_compa_principal|compaSinMensajes/.test(sinComent(f))) falla(G, f, 0, "otro freno de El Compa en los mensajes: hay uno solo, frenoMensajes (o casoSql en una lista)");
  const antes = (cuerpo, puerta, ...despues) => { const i = cuerpo.search(puerta); return i >= 0 && despues.every((x) => { const j = cuerpo.search(x); return j < 0 || i < j; }); };
  const SALE = String.raw`;\s*if \(freno\) return \{ ok: false, msg: TXT_FRENO\[freno\] \};`;
  for (const [n, puerta, ...tras] of [
    ["debeContestarAuto", /if \(await frenoMensajes\(negocio, false, donde\)\) return false;/, /disponible\(/],
    ["unaRespuestaAuto", /if \(await frenoMensajes\(t\.negocio, false, t\.id\)\) return comoAntes\(t, "ya_no"\);/, /await (?!frenoMensajes)/],
    ["respuestaAuto", /const freno = await frenoMensajes\(x\.negocio\.id, x\.borrador, x\.donde \?\? null\);\s*if \(freno\) return \{ off: true, porque: freno \};/, /await (?!frenoMensajes)/],
    ["respuestaAutoCanal", /if \(await frenoMensajes\(x\.negocio\.id\)\) return null;/, /await (?!frenoMensajes)/],
    ["probarAuto", new RegExp(String.raw`const freno = await frenoMensajes\(String\(x\.negocio\), false, "ajustes"\)` + SALE), /insert into/, /esCrisisCompa\(/, /respuestaAuto\(/],
    ["borradorNegocio", new RegExp(String.raw`const freno = await frenoMensajes\(negocio, true, b\.hilo\)` + SALE), /from chat_messages/, /insert into/, /respuestaAuto\(/],
  ]) if (!antes(fn(k, n), puerta, ...tras)) falla(G, K, 0, `${n}: donde El Compa no puede leer, se detiene antes de leer, guardar o contestar`);
  if (!antes(sinComent(CA), /if \(negocio && \(await frenoMensajes\(negocio\)\)\) return \{ result: await avisoFijo\(e, n, tel\) \};/, /esCrisisCompa\(texto\)/)) falla(G, CA, 0, "WhatsApp y SMS: el aviso fijo sale antes de mirar lo que se escribió");
  if (!new RegExp(String.raw`const freno = x\.enabled === true \? await frenoMensajes\(negocio, false, "ajustes"\) : null` + SALE).test(fn(r, "guardarAuto"))) falla(G, R, 0, "guardarAuto: donde El Compa no puede leer no se enciende, y dice por qué");
  if (!/disponible\(\{ uso: "owner", canal: "app", ciudad: r\.ciudad, negocio, mensajes: true, donde: hilo \}\)/.test(fn(r, "sugerirDisponible")) || !/return d\.ok && !tope;/.test(fn(r, "sugerirDisponible"))) falla(G, R, 0, "sugerirDisponible: donde El Compa no puede leer el botón no se ofrece");
  if (!/const caso = await frenoMensajes\(negocio, false, "ajustes"\), unos = !caso && !!\(await frenoMensajes\(negocio\)\),/.test(fn(r, "ajustesAuto")) || !/on: !caso && enabled/.test(fn(r, "ajustesAuto")) || !/return \{ [^}]*\bcaso, [^}]*on: !caso && /.test(fn(r, "estadoAutoMensajes"))) falla(G, R, 0, "el panel recibe que está apagado y por qué");
  if (!r.includes('coalesce(s.enabled, false) and (${casoAjustesSql("b", "$3", "$4")}) is null as enabled')) falla(G, R, 0, "el Super Admin no lo ve encendido donde no puede leer");
  const pn = sinComent(PN), iR = pn.indexOf("if (a.caso) {"), iP = pn.indexOf("if (!a.pro) {"), me = sinComent(ME);
  const TXT = "En tu tipo de negocio El Compa no lee ni contesta mensajes: lo que te escriben es confidencial. Contestas tú o tu equipo, y tu respuesta fuera de horario sigue igual.";
  if (iR < 0 || iP < iR || !pn.slice(iR, iP).includes(`a.caso === "reservado" ? E2("${TXT}"`) || !fi.includes(`reservado: { es: "${TXT}"`) || !/d\.compaCaso \? E2\(/.test(pn) || !/caso === "reservado" \? \[\{ [^\n]*El Compa no contesta aquí/.test(me) || !/d\.compaCaso \? E2\(/.test(sinComent(PA))) falla(G, PN, 0, "el panel dice por qué está apagado y no lo ofrece en Pro");
  if (!/if \(a\.unos\) out\.push\(\{ type: "note"/.test(pn) || !/unos && c\.msj\.compa\.pro\) out\.push\(\{ type: "note"/.test(me) || !/if \(x\.sinCompa && [^\n]*En este chat El Compa no lee ni contesta/.test(me) || !/unos && x\.sinCompa \? E2\(" · SIN EL COMPA"/.test(me)) falla(G, ME, 0, "Mensajes dice en qué chats calla El Compa y por qué");
  // (3)
  const mapa = [...(/AVISOS_DELICADOS[^=]*= \{([\s\S]*?)\n\};/.exec(d)?.[1] ?? "").matchAll(/^\s*([a-z_]+): \["([a-z_]+)", "([a-z_]+)"\]/gm)].map((x) => x.slice(1));
  for (const x of ["msg_user", "biz_msg", "compa_te_paso", "nov_seguidores", "nov_oferta_seguidores", "hoy_guardado", "busqueda_hay", "rec_publico"]) if (!mapa.some((y) => y[0] === x)) falla(G, D, 0, `${x} tiene su versión reservada (AVISOS_DELICADOS)`);
  for (const n of ["avisar", "avisarMuchos"]) if (!antes(fn(a, n), /tpl = await avisoDe\(tpl, o\.deNegocio\);/, /plantilla\(|notif_templates/)) falla(G, A, 0, `${n} elige la plantilla (avisoDe) antes de leerla`);
  const de = fn(d, "avisoDe");
  if (!/if \(!b \|\| b\.cat === "NEG-SALUD" \|\| b\.cat === "NEG-FE"\) return p\[0\];/.test(de) || !/return b\.cat === "NEG-PRO" \|\| b\.delicado !== false \? p\[1\] : tpl;/.test(de)) falla(G, D, 0, "Doctores, Iglesias o sin saber de quién es, el neutro; Profesionales y los delicados, sin el texto; los demás, el de siempre");
  const claves = new Set(mapa.map((x) => x[0]));
  // Los del equipo del negocio (avisarNegocio y avisarHilo) ya dicen de qué negocio son: es su primer dato, y avisarNegocio lo pasa siempre.
  if (!/const mas = \{ \.\.\.resto, [^;]*deNegocio: negocio \};/.test(fn(a, "avisarNegocio")) || !/avisar\(u\.id, laDe\(u\.id, u\.cobros\), u\.cobros \? v : sinCobros\(v\), \{ \.\.\.mas, equipo: /.test(fn(a, "avisarNegocio")) || !/await avisar\(tambien, tpl, sinCobros\(v\), mas\)/.test(fn(a, "avisarNegocio")) || !/return avisarNegocio\(negocio, tpl, v, /.test(fn(a, "avisarHilo"))) falla(G, A, 0, "el aviso al equipo del negocio dice de qué negocio es (deNegocio)");
  for (const f of codigo) {
    if (!/^apps\/web\/(lib|app)\/.+\.tsx?$/.test(f) || f === D || !existsSync(f)) continue;
    const t = readFileSync(f, "utf8");
    if (![...claves].some((c) => t.includes(`"${c}"`))) continue;
    for (const x of sinComent(f).matchAll(/\bavisar\w*\([^;]*?"([a-z]+_[a-z0-9_]+)"[^;]*;/g)) if (claves.has(x[1]) && !/^avisar(?:Negocio|Hilo)\(/.test(x[0]) && !/\bdeNegocio: /.test(x[0])) falla(G, f, 0, `el aviso ${x[1]} dice de qué negocio es (deNegocio)`);
  }
  if (!/n\.tpl in \('sal_oferta', 'del_oferta'\) and n\.created_at > now\(\) - interval '1 day'/.test(readFileSync("apps/web/lib/novedades.ts", "utf8"))) falla(G, "apps/web/lib/novedades.ts", 0, "la oferta reservada también cuenta para el tope de una al día");
  // (4) y (5): el texto de cada plantilla, con todas las migraciones.
  const filas = new Map(), nuevas = new Set(mapa.flatMap((x) => [x[1], x[2]]).filter((x) => x !== "rec_publico"));
  for (const f of archivos.filter((x) => /^packages\/db\/migrations\/\d{4}_.*\.sql$/.test(x)).sort()) {
    const s = readFileSync(f, "utf8");
    if (!s.includes("notif_templates")) continue;
    for (const x of s.matchAll(/^\s*\('([a-z0-9_]+)',\s*'[a-z]+',[^\n]*/gm)) if (!filas.has(x[1])) filas.set(x[1], { f, l: x[0] });
    for (const x of s.matchAll(/update notif_templates\b[^;]*;/g)) for (const c of nuevas) if (x[0].includes(`'${c}'`)) falla(G, f, 0, `${c}: su texto y su privacidad son los de la 0805; ninguna migración los cambia`);
  }
  for (const [de0, neutro, sin] of mapa) {
    const x = filas.get(neutro), y = filas.get(sin);
    if (!x || !/^(sal_|biz_sal_)/.test(neutro) || /\{[a-z_]+\}/.test(x.l) || !/, '(?:nunca|sin_push)', (?:true|false), true, /.test(x.l)) falla(G, x?.f ?? M, 0, `${de0} → ${neutro}: sin ninguna variable y privada en la pantalla bloqueada`);
    if (!y || /\{(texto|titulo|que|servicio)\}/.test(y.l)) falla(G, y?.f ?? M, 0, `${de0} → ${sin}: puede decir el negocio, nunca el texto`);
  }
  for (const f of MANDAN) for (const x of sinComent(f).matchAll(/\bavisar\w*\([^;]*?"([a-z]+_[a-z0-9_]+)"/g)) {
    const p = filas.get(x[1]);
    if (p && !claves.has(x[1]) && /\{(negocio|cliente)\}/.test(p.l) && /\{(texto|titulo|que)\}/.test(p.l)) falla(G, f, 0, `${x[1]} lleva un nombre y un texto: entra en AVISOS_DELICADOS (lib/delicado.ts)`);
  }
  // (6)
  const fija = fn(sinComent(MS), "ponerRespuestaFija"), hh = fn(sinComent(FH), "horarioHabitualFe");
  if (!/fe \? await horarioHabitualFe\(c, fe\.id\) : \[\]/.test(fija) || /worship_times/.test(fija) || !/b\.category_id = 'NEG-FE'/.test(hh) || !/w\.removed_at is null and w\.kind in \('misa', 'culto', 'oracion'\)/.test(hh) || /from chat_messages|last_text\b(?! = \$2)/.test(fija)) falla(G, MS, 0, "la respuesta fija de una iglesia: su horario de misas o cultos, sin los grupos y sin leer el mensaje");
  if (/\b(?:hoy|today|now\(\)|new Date|Date\.now)\b/i.test(sinComent(FH))) falla(G, FH, 0, "habla del horario de siempre, nunca de hoy ni de una fecha");
}
