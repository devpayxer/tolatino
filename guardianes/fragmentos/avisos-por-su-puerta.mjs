// 23 dic · Seguridad · S-78 · Guardián avisosPorSuPuerta (datos personales y regla legal): por dónde sale cada aviso.
//   (1) la etiqueta de un push la hace etiquetaDe (lib/push/cola.ts): en claro solo si la base dice que no es delicado ni privado; si no, opaca; y mandarUno
//       no manda otra forma. Lo que va al proveedor lleva solo el texto de cargaDe, la dirección /app/aviso/<n> y esa etiqueta;
//   (2) la baja (STOP) se mira dentro de lib/sms: antes de encolar y antes de cada intento, con una sola excepción (CODIGO_PROPIO, que solo pone el código de
//       la propia cuenta); si no se puede leer, no sale; STOP y START por SMS se anotan siempre;
//   (3) solo lib/push/cola.ts, lib/sms y lib/avisos.ts escriben o mandan: nadie más anota notificaciones, encola ni habla con un proveedor;
//   (4) «Avisos de la Comunidad al teléfono» lo miran las dos vías (avisar y estadoPushSql), y toda notificación nace con una de ellas;
//   (6) si un aviso va sin el nombre del negocio lo dice negocio_delicado (0805), no una categoría escrita a mano;
//   (5) lo que provoca otra persona de la Comunidad sale por avisarCom (bloqueos y silencios, en los dos sentidos).
// Lo carga cargarFragmentos (guardianes/run.mjs). Al revés: pruebas/alreves/alrevesAvisosPorSuPuerta.cjs. Prueba: pruebas/e2e/avisos-por-su-puerta.cjs.
const G = "avisosPorSuPuerta";
export const NOMBRE = G;
const una = (t) => t.replace(/\s+/g, " ");

export function avisosPorSuPuerta({ existsSync, codigo, falla, sinComent }) {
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
    ["if (o.kind === \"codigo\" && o.id === CODIGO_PROPIO) return false;", "la única excepción es el código de la propia cuenta"],
    ["as v`, [hash])).rows[0]?.v ?? null; } catch { return null; }", "si la baja no se puede leer, no se sabe (null)"],
    ["select to_hash as h, origin_kind as kind, origin_id as id from sms_outbox where id = $1::bigint`, [id])).rows[0]; return f ? await hashEnBaja(f.h, f) : null;", "la fila de la cola vuelve a mirar la baja, con la misma excepción"],
    ["s.phone_hash = ${hash} and s.channel = 'sms' and s.action = 'stop'", "la baja es por teléfono, a cualquiera de los números"],
    ["a.action = 'start' and a.id > s.id and (a.business_id is null or a.business_id is not distinct from s.business_id)", "la quita un START posterior a ese número o al de To'Latino"],
  ]);
  const orden = (t, xs) => xs.every((x, i) => t.indexOf(x) >= 0 && (!i || t.indexOf(x) > t.indexOf(xs[i - 1])));
  const cuerpo = (n) => { const i = s.indexOf(`async function ${n}(`), j = s.indexOf("async function ", i + 20); return i < 0 ? "" : s.slice(i, j < 0 ? undefined : j); };
  if (!orden(cuerpo("enviarSms"), ["const baja = await hashEnBaja(huella(tel), x.origen); if (baja === null) return null;", "insert into sms_outbox", "if (baja) return { id, estado: await cortarBaja(id) };", "await intentar(id)"])) falla(G, S, 0, "enviarSms mira la baja antes de encolar y no intenta el de un teléfono de baja; si no la puede leer, no encola");
  if (!orden(cuerpo("intentar"), ["const baja = await filaEnBaja(id); if (baja === null) return \"pendiente\"; if (baja) return cortarBaja(id);", "update sms_outbox set attempts = attempts + 1", "mandar(\"telnyx\""])) falla(G, S, 0, "intentar mira la baja antes de cada intento; si no la puede leer, no manda");
  pide(CO, [["origen: { kind: \"codigo\", id: para === \"cuenta\" ? CODIGO_PROPIO : \"reclamo\" }", "solo el código de la propia cuenta lleva la excepción"]]);
  const cu = lee(CU);
  if ((cu.match(/smsCodigo\([^;]*"cuenta"\)/g) ?? []).length !== 1 || !/async function pedirCodigo\((?:(?!async function ).)*smsCodigo\([^;]*"cuenta"\)/.test(cu)) falla(G, CU, 0, "la excepción es solo de pedirCodigo (el código que la persona pide para su cuenta)");
  pide(K, [["if ((!n || !tel) && e.channel === \"sms\" && (e.kind === \"stop\" || e.kind === \"start\")) { await db().query(`insert into compa_canal_consent", "STOP y START por SMS se anotan aunque el número no esté en la lista"]]);

  // (3), (4) y (5) · Todo el código.
  const PUERTAS = new Set([C, S, A]);
  let com = 0, notis = 0;
  for (const f of codigo) {
    if (!/^(apps\/web|services|packages)\/.*\.(?:tsx?|mjs|cjs|js)$/.test(f) || /node_modules/.test(f) || !existsSync(f)) continue;
    const t = lee(f);
    if (/\bCODIGO_PROPIO\b|["'`]codigo_propio["'`]/.test(t) && f !== S && f !== CO) falla(G, f, 0, "la excepción de la baja solo la usan lib/sms/index.ts y lib/sms/codigo.ts");
    if (/insert into (?:notifications|push_outbox|sms_outbox)\b/i.test(t) && !PUERTAS.has(f)) falla(G, f, 0, "un aviso, un push o un SMS solo se anota en su puerta (lib/avisos.ts, lib/push/cola.ts, lib/sms/index.ts)");
    if (/\b(?:enviarWebPush|enviarApns|enviarFcm|cuerpoApns|mensajeFcm)\(/.test(t) && !/^apps\/web\/lib\/push\/(?:cola|webpush|apns|fcm)\.ts$/.test(f)) falla(G, f, 0, "un push solo sale por lib/push/cola.ts");
    if (/api\.telnyx\.com\/v2\/messages|\bmandar\( ?["']telnyx["']/.test(t) && f !== S) falla(G, f, 0, "un SMS solo sale por enviarSms (lib/sms/index.ts)");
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
