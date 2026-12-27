// 23 dic · Seguridad · S-78 · Guardián avisosPorSuPuerta (datos personales y regla legal): por dónde sale cada aviso.
//   (1) la etiqueta de un push la hace etiquetaDe (lib/push/cola.ts): en claro solo si la base dice que no es delicado ni privado; si no, opaca; y mandarUno
//       no manda otra forma. Lo que va al proveedor lleva solo el texto de cargaDe, la dirección /app/aviso/<n> y esa etiqueta;
//   (2) la baja (STOP) se mira dentro de lib/sms: antes de encolar y antes de cada intento, con DOS excepciones por su nombre y ninguna más: CODIGO_PROPIO (solo la
//       pone pedirCodigo para la propia cuenta, con su tope al día) y CONFIRMA_STOP (solo la pone la salida de El Compa: una, de un STOP recién recibido, y solo si
//       el ajuste dice que la mandamos nosotros). Si no se puede leer, no sale y espera en la cola. STOP y START se anotan siempre y valen por su hora (0826). Quien
//       pide algo para otro teléfono lo sabe antes: cambiar de número y Mandao, con sesión y pocos números al día;
//   (3) solo lib/push/cola.ts, lib/sms y lib/avisos.ts escriben o mandan: nadie más anota notificaciones, encola ni habla con un proveedor;
//   (4) «Avisos de la Comunidad al teléfono» lo miran las dos vías (avisar y estadoPushSql), y toda notificación nace con una de ellas;
//   (6) si un aviso va sin el nombre del negocio lo dice negocio_delicado (0805), no una categoría escrita a mano;
//   (5) lo que provoca otra persona de la Comunidad sale por avisarCom (bloqueos y silencios, en los dos sentidos).
// Lo carga cargarFragmentos (guardianes/run.mjs). Al revés: pruebas/alreves/alrevesAvisosPorSuPuerta.cjs. Prueba: pruebas/e2e/avisos-por-su-puerta.cjs.
const G = "avisosPorSuPuerta";
export const NOMBRE = G;
const una = (t) => t.replace(/\s+/g, " ");

export function avisosPorSuPuerta({ existsSync, codigo, falla, sinComent, ultimaFn }) {
  const L = "apps/web/lib/", C = `${L}push/cola.ts`, S = `${L}sms/index.ts`, CO = `${L}sms/codigo.ts`, CU = `${L}cuenta.ts`, A = `${L}avisos.ts`, AC = `${L}avisos-comunidad.ts`,
    K = `${L}compa/canales.ts`, MV = `${L}mensajes-vecinos.ts`;
  for (const f of [C, S, CO, CU, A, AC, K, MV]) if (!existsSync(f)) return falla(G, f, 0, "falta una de las puertas de los avisos");
  const lee = (f) => una(sinComent(f)), pide = (f, trozos) => { const t = lee(f); for (const [x, msg] of trozos) if (!t.includes(x)) falla(G, f, 0, msg); return t; };

  // (1) La etiqueta.
  const c = pide(C, [
    ["const OPACA = /^t[a-f0-9]{40}$/, CLARA = /^(?:order|table):[A-Za-z0-9-]{1,40}$/;", "las dos formas de una etiqueta: la opaca y la de un pedido o una mesa"],
    ["return x.clara && CLARA.test(c) ? c : `t${huella(`etiqueta-push:${x.uid}:${c}`).slice(0, 40)}`;", "ante la duda, opaca: la huella con la llave del servidor, de esa persona"],
    ["not t.push_private and exists (select 1 from operations o where o.number = n.ref_id and not negocio_delicado(o.business_id)) as clara", "en claro solo lo que la base dice que no es privado ni delicado"],
    ["col = N.map((x) => etiquetaDe({ uid: x.uid, kind: x.ref_kind, ref: x.ref_id, clara: x.clara }));", "encolar hace la etiqueta con etiquetaDe"],
    ["if (f.collapse_key && !OPACA.test(f.collapse_key) && !CLARA.test(f.collapse_key)) f.collapse_key = null;", "mandarUno no manda una etiqueta con otra forma"],
    ["url = `/app/aviso/${f.nid}?v=push`", "el push lleva la dirección neutra; a dónde va lo dice el servidor con la sesión"],
    ["JSON.stringify({ t: c.t, b: c.b, u: url, tag: f.collapse_key ?? `n${f.nid}`, n: f.nid })", "al navegador, solo el texto, la dirección neutra y la etiqueta"],
    ["cuerpoApns({ titulo: c.t, texto: c.b, url, urgente, hilo: f.collapse_key })", "a Apple, solo el texto, la dirección neutra y la etiqueta"],
    ["mensajeFcm({ token, titulo: c.t, texto: c.b, url, urgente: alta, ttlS: f.ttl_s, colapso: f.collapse_key, n: f.nid })", "a Google, solo el texto, la dirección neutra y la etiqueta"],
  ]);
  if ((c.match(/\.ref_kind/g) ?? []).length !== 2) falla(G, C, 0, "de qué es el aviso (ref_kind) solo lo toca la llamada a etiquetaDe");
  pide(`${L}push/apns.ts`, [["const aps: Record<string, unknown> = { alert: { title: x.titulo, body: x.texto }, sound: \"default\", \"interruption-level\": x.urgente ? \"time-sensitive\" : \"active\" };", "el cuerpo de Apple no lleva categoría, sonido propio ni otro campo"], ["return JSON.stringify({ aps, u: x.url });", "fuera de aps, solo la dirección"]]);
  pide(`${L}push/fcm.ts`, [["data: { u: x.url, n: x.n }, android }", "data de Google lleva solo la dirección y el número del aviso"]]);

  // (2) STOP.
  const s = pide(S, [
    ["if (v !== true) return v; if (o.kind === \"codigo\" && o.id === CODIGO_PROPIO) return false; if (esConfirmacion(o)) return !(await confirmaEsteStop(hash, String(o.id), fila)); return true; } catch { return null; }", "las dos excepciones de la baja, por su nombre, y ninguna más; si no se puede leer, no se sabe (null)"],
    ["(`select sms_en_baja($1) as v`, [hash])).rows[0]?.v ?? null;", "la baja la dice la base (sms_en_baja)"],
    ["o.kind === \"compa\" && !!o.id?.startsWith(`${CONFIRMA_STOP}:`)", "la confirmación de un STOP lleva su nombre"],
    ["c.phone_hash = $1 and c.channel = 'sms' and c.action = 'stop' and c.inbound_id = $2::bigint and c.at > now() - interval '5 minutes') and not exists (select 1 from sms_outbox x where x.origin_kind = 'compa' and x.origin_id = $3 and x.id is distinct from $4::bigint)", "la confirmación es de un STOP de ese teléfono recién recibido, y una sola"],
    ["esConfirmacion(x.origen) ? 1 : Math.max(1, cfg.sms_reintentos)", "la confirmación de un STOP tiene un solo intento"],
    ["select to_hash as h, origin_kind as kind, origin_id as id from sms_outbox where id = $1::bigint`, [id])).rows[0]; return f ? await hashEnBaja(f.h, f, id) : null;", "la fila de la cola vuelve a mirar la baja, con la misma excepción"],
    ["s.status in ('fallo', 'vencido') and s.error_code is distinct from 'baja'", "lo que no salió por STOP no cuenta como fallido"],
  ]);
  const orden = (t, xs) => xs.every((x, i) => t.indexOf(x) >= 0 && (!i || t.indexOf(x) > t.indexOf(xs[i - 1])));
  const cuerpo = (n) => { const i = s.indexOf(`async function ${n}(`), j = s.indexOf("async function ", i + 20); return i < 0 ? "" : s.slice(i, j < 0 ? undefined : j); };
  if (!orden(cuerpo("enviarSms"), ["const baja = await hashEnBaja(huella(tel), x.origen); if (baja === null && x.origen.kind === \"codigo\") return null;", "insert into sms_outbox", "if (baja) return { id, estado: await cortarBaja(id) };", "if (baja === null) return { id, estado: \"pendiente\" };", "await intentar(id)"])) falla(G, S, 0, "enviarSms mira la baja antes de encolar y no intenta el de un teléfono de baja; si no la puede leer, no lo intenta: queda en la cola (un código, no)");
  if (!orden(cuerpo("intentar"), ["const baja = await filaEnBaja(id); if (baja === null) return \"pendiente\"; if (baja) return cortarBaja(id);", "update sms_outbox set attempts = attempts + 1", "mandar(\"telnyx\""])) falla(G, S, 0, "intentar mira la baja antes de cada intento; si no la puede leer, no manda");
  pide(CO, [["tpl: negocio ? \"traspaso_codigo\" : \"cuenta_codigo\"", "el código para pasar un negocio va al teléfono de quien lo pide"], ["origen: { kind: \"codigo\", id: para === \"cuenta\" ? CODIGO_PROPIO : para }", "solo el código de la propia cuenta lleva la excepción"]]);
  const PC = "smsCodigo(tel, codigo, CODIGO_MIN, await langPantalla(), para, proposito === \"biz_transfer\" ? negocio : undefined)";
  const cu = lee(CU), pc = cu.slice(cu.indexOf("async function pedirCodigo("), cu.indexOf("async function langPantalla("));
  if (!orden(pc, ["const para = proposito === \"claim_call\" ? \"reclamo\" : proposito === \"phone_change\" ? \"nuevo\" : \"cuenta\"; const cabe = para === \"reclamo\" ? \"cabe\" : await (await import(\"./sms/baja\")).cabeCodigo(tel, ip); if (cabe !== \"cabe\") throw cabe === \"tope\" ? new ErrorCuenta(\"demasiados\", undefined, TOPE_ENTRAR) : new ErrorCuenta(\"sin_proveedor\");", "emitirCodigo({ tel, fin: proposito", PC, "if (sms?.estado === \"baja\") throw new ErrorCuenta(\"de_baja\");"])) falla(G, CU, 0, "pedirCodigo: el tope al día de un teléfono de baja antes de crear el código, y la excepción solo para la propia cuenta (nunca para un número nuevo ni para reclamar un negocio)");
  pide(CU, [["return pedirCodigo(telNegocio, \"claim_call\");", "el código de un reclamo a un teléfono de baja lo dice"]]);
  pide(`${L}sms/baja.ts`, [
    ["if ((await sumarTope(\"codigo_baja\", `${tel}:${ip ?? \"sin-ip\"}`, { ventanaS: DIA })) > CODIGOS_BAJA_DIA) return \"tope\";", "el tope al día es por número y por quien lo pide, y se suma y se lee en una sola sentencia de la base"],
    ["`select cfg_int('codigos_stop_dia') as t`)).rows[0]!.t; return (await sumarTope(\"codigo_baja_total\", tel, { ventanaS: DIA })) <= total ? \"cabe\" : \"tope\";", "y entre todos, el de Configuración por número"],
    ["CODIGOS_BAJA_DIA = 5;", "cinco códigos al día a un teléfono de baja"],
    ["if ((await sumarTope(para, userId, { ventanaS: DIA })) > tope) return \"tope\";", "de cuántos números distintos se dice la baja al día, con tope por persona"],
  ]);
  const pf = lee(`${L}perfil.ts`);
  if (!orden(pf, ["mirarBaja(\"baja_tel\", u.id, tel, NUMEROS_DIA); if (b !== \"no\") return", "pedirCodigo(tel, \"phone_change\")"])) falla(G, `${L}perfil.ts`, 0, "cambiar de teléfono a un número de baja no manda el código: lo dice, con tope");
  if (!pf.includes("if (sms === \"baja\") await A.avisar(u.id, \"cuenta_tel_cambio\"")) falla(G, `${L}perfil.ts`, 0, "si el número viejo está de baja, la alerta del cambio queda en la campana");
  if (!lee(`${L}mandao-avisos.ts`).includes("mirarBaja(\"baja_mandao\", userId, p.telefono, tope)")) falla(G, `${L}mandao-avisos.ts`, 0, "Mandao cuenta aparte los números que mira");
  // STOP y START: una puerta que los anota, por su hora; la confirmación, una y solo si la mandamos nosotros.
  const k = pide(K, [
    ["if ((!n || !tel) && e.channel === \"sms\" && (e.kind === \"stop\" || e.kind === \"start\")) { await anotar(e, \"sms\", n?.business_id ?? null, e.kind);", "STOP y START por SMS se anotan aunque el número no esté en la lista"],
    ["select compa_canal_anotar($1, $2, $3, $4, $5, $6::bigint, $7::timestamptz) as v`, [e.from_hash, canal, negocio, accion, e.provider === \"sim\" ? \"simulador\" : \"mensaje\", e.id, e.provider_at]", "se anotan con la hora que trae el mensaje"],
    ["if (k === \"start\" ? cambio !== \"repetida\" : cambio === \"cambia\" && (canal !== \"sms\" || (await valor(\"canal_stop_propia\")) === 1)) await enviar(", "la confirmación de un STOP: una sola, si ese mensaje cambió algo y el ajuste dice que la mandamos nosotros"],
    ["if (!e.provider_at && v !== \"repetida\") await alertaSinHora(e, canal, accion);", "un STOP o START sin hora deja su alerta al equipo"],
    ["?.slice(-4) ?? \"----\" };", "la alerta lleva solo los últimos cuatro del teléfono"],
    ["const conf = o.kind === \"baja\" && !!o.inboundId;", "solo la confirmación de una entrada lleva la excepción"],
    ["fin = e === \"baja\" ? \"baja\" :", "lo que no salió por STOP queda «baja», no «fallo»"],
  ]);
  if ((k.match(/kind: k === "stop" \? "baja" : "alta"/g) ?? []).length !== 1 || /kind: ?["']baja["']/.test(k)) falla(G, K, 0, "la confirmación de un STOP sale de un solo sitio");
  const an = una(ultimaFn("compa_canal_anotar")), eb = una(ultimaFn("sms_en_baja"));
  const MB = "packages/db/migrations/0826_avisos_bajas_por_hora.sql";
  if (!orden(an, ["pg_advisory_xact_lock(", "inbound_id = p_entrada) then return 'repetida';", "insert into compa_canal_consent", "least(p_hora, clock_timestamp()), p_hora is null"])) falla(G, MB, 0, "compa_canal_anotar: con candado, una vez por entrada y con su hora");
  if (!eb.includes("from compa_canal_consent s where s.phone_hash = p_hash and s.channel = 'sms' and s.action = 'stop' and not exists (")) falla(G, MB, 0, "sms_en_baja: la baja es por teléfono, a cualquiera de los números");
  if (!eb.includes("where a.phone_hash = p_hash and a.channel = 'sms' and a.action = 'start' and (a.business_id is null or a.business_id is not distinct from s.business_id) and not a.sin_hora")) falla(G, MB, 0, "sms_en_baja: la quita un START posterior a ese número o al de To'Latino");
  if (!/coalesce\(a\.hora, a\.at\) > coalesce\(s\.hora, s\.at\)\)\)? ?\)? ?(?:\$\$|$)/.test(eb.trim())) falla(G, MB, 0, "sms_en_baja: nada más después de comparar las horas");
  if (!eb.includes("not a.sin_hora and coalesce(a.hora, a.at) > coalesce(s.hora, s.at)")) falla(G, MB, 0, "sms_en_baja: vale la hora del mensaje; con empate o sin hora, gana STOP");
  // 25 dic · El barrido guarda el día entero de cada tope diario (S-78) y de los avisos de derechos de autor: la 0826 y la 1229 se pisaban (1368).
  const tp = una(ultimaFn("topes_purgar")), dia25 = /when scope in \(([^)]*)\) then interval '25 hours'/.exec(tp)?.[1] ?? "";
  for (const k of ["errores_descartados", "baja_tel", "baja_mandao", "codigo_baja", "codigo_baja_total", "dmca_ip_dia", "dmca_dia"]) if (!dia25.includes(`'${k}'`)) falla(G, "packages/db/migrations/1368_una_sola_version.sql", 0, `topes_purgar borra antes de un día la cuenta diaria ${k}`);
  // Mandao: se dice antes de pagar y se vuelve a mirar al pagar.
  const mc = lee(`${L}mandao-cliente.ts`), pm = mc.slice(mc.indexOf("export async function pedirMandao("), mc.indexOf("async function conLinks("));
  if (!mc.includes("return { ok: true, cot: { ...c.cot, sinSms: s.aviso } };")) falla(G, `${L}mandao-cliente.ts`, 0, "la cotización dice si a la otra persona no le llegan los mensajes");
  if (!orden(pm, ["const b = await sinMensajes(userId, r); if (\"no\" in b) return { ok: false, msg: b.no };", "if (b.aviso && p.sinSmsVisto !== b.aviso.es) {", "await crearEnvio("])) falla(G, `${L}mandao-cliente.ts`, 0, "al pagar se vuelve a mirar, antes de crear y de cobrar");
  if ((lee("apps/web/app/(app)/mandao/Mandao.tsx").match(/\{sinSms\}/g) ?? []).length !== 2) falla(G, "apps/web/app/(app)/mandao/Mandao.tsx", 0, "el aviso se enseña donde se elige a la persona y en el resumen antes de pagar");

  // (3), (4) y (5) · Todo el código.
  const PUERTAS = new Set([C, S, A]);
  let com = 0, notis = 0;
  for (const f of codigo) {
    if (!/^(apps\/web|services|packages)\/.*\.(?:tsx?|mjs|cjs|js)$/.test(f) || /node_modules/.test(f) || !existsSync(f)) continue;
    const t = lee(f);
    if (/\bCODIGO_PROPIO\b|["'`]codigo_propio["'`]/.test(t) && f !== S && f !== CO) falla(G, f, 0, "la excepción de la baja solo la usan lib/sms/index.ts y lib/sms/codigo.ts");
    if (/\bCONFIRMA_STOP\b|["'`]confirma_stop\b/.test(t) && f !== S && f !== K) falla(G, f, 0, "la confirmación de un STOP solo la ponen lib/sms/index.ts y lib/compa/canales.ts");
    if (/\bsmsCodigo\(/.test(t) && f !== CO && f !== CU) falla(G, f, 0, "el código por SMS solo lo pide lib/cuenta.ts (con sus topes)");
    if (f === CU && t.replace(PC, "").match(/smsCodigo\([^;]*(?:"cuenta"|'cuenta'|`cuenta`)/)) falla(G, f, 0, "la excepción de la baja es solo de pedirCodigo");
    if (/insert into compa_canal_consent\b/i.test(t)) falla(G, f, 0, "un STOP o un START se anota con compa_canal_anotar (una vez por entrada y con su hora)");
    if (/insert into (?:notifications|push_outbox|sms_outbox)\b/i.test(t) && !PUERTAS.has(f)) falla(G, f, 0, "un aviso, un push o un SMS solo se anota en su puerta (lib/avisos.ts, lib/push/cola.ts, lib/sms/index.ts)");
    if (/\b(?:enviarWebPush|enviarApns|enviarFcm|cuerpoApns|mensajeFcm)\(/.test(t) && !/^apps\/web\/lib\/push\/(?:cola|webpush|apns|fcm)\.ts$/.test(f)) falla(G, f, 0, "un push solo sale por lib/push/cola.ts");
    if (/api\.telnyx\.com\/v2\/messages/.test(t) && f !== S || /\bmandar\( ?["'`]telnyx["'`]/.test(t) && f !== S) falla(G, f, 0, "un SMS solo sale por enviarSms (lib/sms/index.ts)");
    // `mandar` habla con el proveedor que se le diga: con una variable también saldría un SMS. Lo usan lib/sms y la salida de El Compa (que a Telnyx va por enviarSms).
    if (/import \* as \w+ from ["'][^"']*canales-proveedor["']|import(?: type)? \{[^}]*\bmandar\b[^}]*\} from ["'][^"']*canales-proveedor["']|canales-proveedor["']\)\)?\.mandar\b|\{[^}]*\bmandar\b[^}]*\} = await import\(["'][^"']*canales-proveedor["']\)/.test(t) && f !== S && f !== K) falla(G, f, 0, "`mandar` habla con el proveedor: un SMS solo sale por enviarSms (lib/sms/index.ts)");
    if (f === K && ((t.match(/\bmandar\(/g) ?? []).length !== 1 || !t.includes("if (st === \"pendiente\" && o.n.provider === \"telnyx\") { "))) falla(G, f, 0, "la salida de El Compa: por Telnyx, enviarSms; `mandar`, una sola vez y para lo demás");
    // (5) Un aviso de la Comunidad escrito a mano con quien lo provoca. dm_message pregunta lo suyo (mensajes-vecinos.ts).
    for (const m of t.matchAll(/\bavisar(Muchos)?\(((?:[^()]|\((?:[^()]|\([^()]*\))*\))*)\)/g)) {
      const tpl = /["'](com_[a-z0-9_]+|dm_message)["']/.exec(m[2])?.[1];
      if (!tpl) continue;
      com++;
      if (!/\bactor:/.test(m[2]) || f === AC || (tpl === "dm_message" && f === MV) || (m[1] && tpl === "com_poll_closed")) continue;
      falla(G, f, 0, `«${tpl}» lo provoca otra persona: sale por avisarCom (lib/avisos-comunidad.ts), que mira bloqueos y silencios`);
    }
    if (/\bavisar\([^,;]+, ?["']com_(?:best|follow|comment|reply|mention|react)["']/.test(t) && f !== AC) falla(G, f, 0, "comentario, mención, Me gusta, «Me sirvió» y seguidor salen por avisarCom");
  }
  if (com < 3) falla(G, AC, 0, `solo ${com} avisos de la Comunidad: el guardián no los está viendo`);
  // (4) La Comunidad al teléfono.
  pide(C, [["when ${tp}.grp = 'community' and coalesce(${u}.notif_prefs->>'compush', '') = 'false' then 'apagado'", "estadoPushSql respeta «Avisos de la Comunidad al teléfono»"]]);
  const a = pide(A, [["(r.grp === \"community\" && r.prefs?.compush === false) ? \"apagado\"", "avisar respeta «Avisos de la Comunidad al teléfono»"]]);
  for (const m of a.matchAll(/insert into notifications \(([^)]*)\)/g)) { notis++; const q = a.slice(m.index, m.index + 900); if (!/push_status/.test(m[1]) || !(q.includes("${estadoPushSql(") || q.includes("pst, llave"))) falla(G, A, 0, "una notificación nace con el estado de push de avisar o de estadoPushSql"); }
  if (notis < 3) falla(G, A, 0, `solo ${notis} notificaciones en lib/avisos.ts: el guardián no las está viendo`);
  // (6)
  for (const f of codigo) if (/^apps\/web\/.*\.tsx?$/.test(f) && existsSync(f) && /category_id (?:=|in) \(?'NEG-[A-Z]+'[^,;`]*\) ?as (?:neutro|delicado)\b|category_id = 'NEG-[A-Z]+' as (?:neutro|delicado)\b/.test(lee(f))) falla(G, f, 0, "si un negocio es delicado lo dice negocio_delicado (0805), no su categoría");
  pide(`${L}negocio-se-fue.ts`, [["negocio_delicado(b.id) as neutro", "el aviso de un negocio delicado va sin su nombre"]]);
  pide(`${L}ayuda-cita.ts`, [["negocio_delicado(b.id) as delicado", "la ayuda pregunta si el negocio es delicado"], ["else if (h.delicado !== false) await avisar(h.uid, tpl === \"help_reply\" ? \"sal_help_reply\" : \"sal_help_done\", { num: h.hnum },", "la respuesta a una ayuda de un negocio delicado va sin su nombre"]]);
  pide(AC, [["if (ub) return;", "avisarCom no avisa con un bloqueo o un silencio"]]);
}
