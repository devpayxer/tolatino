// Seguridad · S-45 (23 dic) · Guardián respuestaIgualConOSinCuenta (permisos y datos personales: CE, nace con su «al revés»). Lo que se le contesta a una persona responde
// igual tenga o no cuenta el teléfono que escribió, y lo que sí puede preguntar tiene tope o deja rastro:
//   1. lib/perfil.ts › codigoTelNuevo: solo pide el código; que el número ya tiene cuenta lo dice cambiarTelefono, después del código correcto.
//   2. lib/perfil.ts › guardarPerfilTodo: el tope por persona va antes de mirar el correo (ventana ≤ 600 s: topes_purgar) y el choque de la columna única da el mismo mensaje.
//   3. app/panel/acciones-equipo.ts: el dato `sms` sale de smsLlegaAhora (el número y la hora de la ciudad), nunca de lo que pasó con el aviso.
//   4. Super Admin: toda búsqueda de una cuenta por teléfono o correo exacto sin resultado pasa por lib/admin-busqueda-rastro.ts, con el dato tapado.
// Al revés: pruebas/alreves/alrevesRespuestaIgual.cjs. De punta a punta: pruebas/e2e/s45-respuestas.cjs.
export const NOMBRE = "respuestaIgualConOSinCuenta";

export function respuestaIgualConOSinCuenta({ falla, sinComent, archivos, existsSync }) {
  const G = NOMBRE, W = "apps/web/", P = `${W}lib/perfil.ts`, AV = `${W}lib/avisos.ts`, EQ = `${W}app/panel/acciones-equipo.ts`, R = `${W}lib/admin-busqueda-rastro.ts`;
  const lee = (f) => { if (existsSync(f)) return sinComent(f); falla(G, f, 0, "falta (respuesta igual con o sin cuenta)"); return ""; };
  const fn = (f, s, n) => { const i = s.search(new RegExp(`(?:^|\\n)(?:export )?async function ${n}\\(`)); if (i < 0) { if (s) falla(G, f, 0, `no encuentro ${n}(): el guardián no está mirando donde debe`); return null; } return s.slice(i, s.indexOf("\n}", i)); };

  // 1 y 2 · Mi cuenta
  const p = lee(P), cod = fn(P, p, "codigoTelNuevo"), cam = fn(P, p, "cambiarTelefono"), gua = fn(P, p, "guardarPerfilTodo");
  if (cod !== null && (/\bquery\b|\bdb\(|\btx\(/.test(cod) || !/pedirCodigo\(tel, "phone_change"\)/.test(cod))) falla(G, P, 0, "codigoTelNuevo solo pide el código: no consulta la base (responde igual tenga o no cuenta)");
  if (cam !== null) {
    const a = cam.search(/await consumirCodigo\(/), b = cam.search(/if \(v !== "ok"\) return v;/), c = cam.search(/from users where phone/);
    if (a < 0 || b < a || c < b) falla(G, P, 0, "cambiarTelefono mira si el número tiene cuenta solo después del código correcto");
  }
  if (gua !== null) {
    const t = gua.search(/if \(email && !\(await dentroDelTope\("correo_cambiar", u\.id, CORREO_TOPE, CORREO_VENTANA_S\)\)\) return no\(/), m = gua.search(/from users where email/);
    if (t < 0 || m < t) falla(G, P, 0, "guardarPerfilTodo cuenta el cambio de correo en el tope de la persona antes de mirar ese correo");
    const v = Number(/\bCORREO_VENTANA_S = (\d+)\b/.exec(p)?.[1]), n = Number(/\bCORREO_TOPE = (\d+)\b/.exec(p)?.[1]);
    if (!(v >= 60 && v <= 600) || !(n >= 1 && n <= 10)) falla(G, P, 0, "el tope de cambios de correo es de 1 a 10 en una ventana de 60 a 600 s (topes_purgar borra a los 10 min)");
    if (!/if \(usado\) return correoUsado\(\);/.test(gua) || !/code === "23505"\) return correoUsado\(\)/.test(gua)) falla(G, P, 0, "un correo ya usado da el mismo mensaje si lo ve la consulta o el choque de la columna única (23505)");
  }

  // 3 · Invitar y reenviar al equipo
  const e = lee(EQ), env = fn(EQ, e, "enviarInvitacion"), lle = fn(AV, lee(AV), "smsLlegaAhora");
  if (env !== null && (/\bquery\b|\bdb\(/.test(env) || !/\n\s*await avisarTelefono\(/.test(env) || (env.match(/avisarTelefono\(/g) ?? []).length !== 1 || !/\n\s*return smsLlegaAhora\(tel, a\.negocio\.city_id\);/.test(env)))
    falla(G, EQ, 0, "enviarInvitacion devuelve smsLlegaAhora, no lo que pasó con el aviso (responde igual tenga o no cuenta)");
  for (const n of ["equipoInvitar", "equipoReenviar"]) { const x = fn(EQ, e, n); if (x !== null && !/return \{ ok: true, sms: await enviarInvitacion\(/.test(x)) falla(G, EQ, 0, `${n}: el dato sms sale de enviarInvitacion`); }
  if (lle !== null && /\b(?:from|join) (?!cities\b)[a-z_]+|avisarTelefono|avisar\(/.test(lle.replace(/extract\(hour from now\(\)/g, ""))) falla(G, AV, 0, "smsLlegaAhora solo mira el STOP del número y la hora de la ciudad");

  // 4 · Super Admin: la puerta única y quién la usa
  const r = lee(R), ras = fn(R, r, "rastroSinResultado");
  if (ras !== null) {
    if (!/await auditar\(db\(\), \{ actor: s\.id, action: "busqueda\.sin_resultado", targetKind: "search", targetId: donde,/.test(ras)) falla(G, R, 0, "el rastro dice quién y dónde, y se escribe por su propia conexión (sobrevive si la transacción se deshace)");
    if (!/const after = tel \? \{ telefono: `…\$\{tel\.slice\(-4\)\}` \} : \{ correo: `\$\{q\.slice\(0, 1\)\}\*\*\*@\$\{q\.slice\(arroba \+ 1\)\}` \};/.test(ras) || !/targetId: donde, city: [^{}]*, after \}\);/.test(ras)) falla(G, R, 0, "el teléfono va «…1234» y el correo tapado: nunca enteros");
    if (!/console\.error\(`(?:(?!\bq\b|\btel\b|entrada)[^\n])*\n/.test(ras + "\n")) falla(G, R, 0, "el registro del servidor no lleva el dato buscado");
    if (!/if \(o\.alEscribir\) \{[\s\S]*sumarTope\("admin_busqueda"/.test(ras)) falla(G, R, 0, "una caja que busca al escribir se anota una vez por ventana, no una por tecla");
  }
  const SITIOS = {
    "app/admin/acciones.ts": "sistema.equipo", "app/admin/acciones-negocios.ts": "negocios.transferir", "app/admin/acciones-usuarios.ts": "usuarios.fusion",
    "lib/crecimiento/promotores.ts": "crecimiento.promotor", "lib/beta.ts": "sistema.beta", "lib/ciudades/apertura.ts": "ciudades.beta",
  }, CAJAS = {
    "lib/admin-buscar.ts": "buscador", "lib/admin-usuarios.ts": "usuarios.lista", "lib/admin-negocios.ts": "negocios.lista", "lib/admin-tx.ts": "transacciones.lista",
    "lib/repartidor-admin.ts": "repartidores.lista", "lib/boletos-admin.ts": "eventos.boletos",
  };
  for (const [f, d] of Object.entries(SITIOS)) {
    const s = lee(W + f), x = d.replace(".", "\\.");
    if (!new RegExp(`\\}\\)?[^\\n]*\\)\\.finally\\(async \\(\\) => \\{ if \\((?:sinCuenta|falta\\.s)\\) await \\(await import\\("[^"]*admin-busqueda-rastro"\\)\\)\\.rastroSinResultado\\([^\\n]*"${x}"`).test(s)) falla(G, W + f, 0, `la búsqueda sin resultado de «${d}» deja su rastro al terminar la transacción (.finally)`);
    if (!/if \(!(?:u|h|u\.rows\[0\])(?: \|\| u\.status !== "active")?\) \{ (?:sinCuenta = true|falta\.s = s);/.test(s)) falla(G, W + f, 0, `«${d}»: cuando no hay cuenta se marca para el rastro`);
  }
  for (const [f, d] of Object.entries(CAJAS)) if (!new RegExp(`rastroSinResultado\\(s, (?:f\\.)?q, "${d.replace(".", "\\.")}", \\{ alEscribir: true \\}\\)`).test(lee(W + f))) falla(G, W + f, 0, `la búsqueda sin resultado de «${d}» deja su rastro, una vez por ventana`);
  // Por clase: cualquier otro archivo del Super Admin que busque una cuenta por su teléfono o su correo.
  let n = 0;
  const BUSCA = /\bfrom users(?: u)?(?: left join[^`]*)? where (?:u\.)?(?:phone|email)(?:::text)? = \$|\bu\.phone (?:i?like|=) |regexp_replace\(u\.phone|lower\(coalesce\(u\.email::text, ''\)\) like/;
  const NO_ES_BUSQUEDA = [`${W}lib/compa/canales.ts`]; // la cuenta de quien escribe por SMS o WhatsApp (el teléfono viene del mensaje): nadie del equipo la busca
  for (const f of archivos.filter((x) => /^apps\/web\/(?:lib|app)\/.*\.tsx?$/.test(x) && !NO_ES_BUSQUEDA.includes(x))) {
    const s = sinComent(f);
    if (!(f.startsWith(`${W}app/admin/`) || /\btype Staff\b|import type \{[^}]*\bStaff\b/.test(s)) || !BUSCA.test(s)) continue;
    n++;
    if (!/\.rastroSinResultado\(/.test(s)) falla(G, f, 0, "busca una cuenta por su teléfono o su correo en el Super Admin: sin resultado, deja su rastro (rastroSinResultado)");
  }
  if (n < 11) falla(G, R, 0, `solo encontré ${n} archivos del Super Admin que buscan una cuenta: el guardián no está mirando donde debe`);
}
