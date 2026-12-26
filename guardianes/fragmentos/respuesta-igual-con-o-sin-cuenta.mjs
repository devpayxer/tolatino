// Seguridad · S-45 (23 dic) · Guardián respuestaIgualConOSinCuenta (permisos y datos personales: CE, nace con su «al revés»). Lo que se le contesta a una persona responde
// igual tenga o no cuenta el teléfono que escribió, y lo que sí puede preguntar tiene tope o deja rastro:
//   1. lib/perfil.ts › codigoTelNuevo: solo pide el código; que el número ya tiene cuenta lo dice cambiarTelefono, después del código correcto.
//   2. lib/perfil.ts › guardarPerfilTodo: el tope por persona va antes de mirar el correo (ventana ≤ 600 s: topes_purgar) y el choque de la columna única da el mismo mensaje.
//      Además hay un tope al día, y dos personas a la vez con el mismo número reciben el mismo mensaje.
//   3. app/panel/acciones-equipo.ts: el dato `sms` sale de smsLlegaAhora (el envío, el número y la hora de la ciudad), nunca de lo que pasó con el aviso; y el aviso de
//      lo que se manda a un teléfono escrito a mano sale después de responder (lib/tras-responder.ts).
//   4. Super Admin: toda búsqueda de una cuenta por teléfono o correo sin resultado pasa por lib/admin-busqueda-rastro.ts con lo mismo que buscó su consulta, y tapado.
//      Se mira consulta por consulta, no por archivo.
// Al revés: pruebas/alreves/alrevesRespuestaIgual.cjs. De punta a punta: pruebas/e2e/s45-respuestas.cjs.
export const NOMBRE = "respuestaIgualConOSinCuenta";

export function respuestaIgualConOSinCuenta({ falla, sinComent, archivos, existsSync }) {
  const G = NOMBRE, W = "apps/web/", P = `${W}lib/perfil.ts`, AV = `${W}lib/avisos.ts`, EQ = `${W}app/panel/acciones-equipo.ts`, R = `${W}lib/admin-busqueda-rastro.ts`, BJ = `${W}lib/sms/baja.ts`;
  const lee = (f) => { if (existsSync(f)) return sinComent(f); falla(G, f, 0, "falta (respuesta igual con o sin cuenta)"); return ""; };
  const fn = (f, s, n) => { const i = s.search(new RegExp(`(?:^|\\n)(?:export )?async function ${n}\\(`)); if (i < 0) { if (s) falla(G, f, 0, `no encuentro ${n}(): el guardián no está mirando donde debe`); return null; } return s.slice(i, s.indexOf("\n}", i)); };

  // Las condiciones y las salidas de una función, tal cual: una de más (o una que nunca se cumple) cambia la lista.
  const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b), salidas = (s) => (s.match(/\breturn\b[^;]*/g) ?? []).map((x) => x.replace(/\s+/g, " "));
  const sies = (s) => [...s.matchAll(/\bif \(/g)].map((m) => { let i = m.index + 3, n = 0, j = i; do { if (s[j] === "(") n++; else if (s[j] === ")") n--; j++; } while (n && j < s.length); return s.slice(i + 1, j - 1); });

  // 1 y 2 · Mi cuenta
  const p = lee(P), cod = fn(P, p, "codigoTelNuevo"), cam = fn(P, p, "cambiarTelefono"), gua = fn(P, p, "guardarPerfilTodo");
  // 24 dic (S-78) · y si el número pidió STOP: igual tenga o no cuenta, porque lib/sms/baja.ts no sabe de cuentas y cuenta sus intentos por persona.
  if (cod !== null && !igual(sies(cod), ["!tel", "tel === u.phone", 'b !== "no"'])) falla(G, P, 0, "codigoTelNuevo solo revisa la forma del número y que no sea el de la persona");
  if (cod !== null && !/const b = await \(await import\("\.\/sms\/baja"\)\)\.mirarBaja\("baja_tel", u\.id, tel, NUMEROS_DIA\);\s*if \(b !== "no"\)/.test(cod)) falla(G, P, 0, "codigoTelNuevo: lo único que mira además es si el número pidió STOP, con el tope por persona");
  if (/\busers\b|phone_verified|sessions/.test(lee(BJ))) falla(G, BJ, 0, "mirar si un número pidió STOP no mira cuentas (responde igual tenga o no)");
  if (cod !== null && (/\bquery\b|\bdb\(|\btx\(/.test(cod) || !/pedirCodigo\(tel, "phone_change"\)/.test(cod))) falla(G, P, 0, "codigoTelNuevo solo pide el código: no consulta la base (responde igual tenga o no cuenta)");
  if (cam !== null) {
    const a = cam.search(/await consumirCodigo\(/), b = cam.search(/if \(v !== "ok"\) return v;/), c = cam.search(/from users where phone/);
    if (a < 0 || b < a || c < b) falla(G, P, 0, "cambiarTelefono mira si el número tiene cuenta solo después del código correcto");
    if (!/\}\)\.catch\(\(e\) => \{ if \(\(e as \{ code\?: string \}\)\?\.code === "23505"\) return "usado" as const; throw e; \}\);/.test(cam)) falla(G, P, 0, "dos cuentas que confirman el mismo número a la vez: la segunda recibe el mismo mensaje (23505)");
  }
  if (gua !== null) {
    const t = gua.search(/if \(email && !\(await dentroDelTope\("correo_cambiar", u\.id, CORREO_TOPE, CORREO_VENTANA_S\)\)\) return no\(/), m = gua.search(/from users where email/);
    if (t < 0 || m < t) falla(G, P, 0, "guardarPerfilTodo cuenta el cambio de correo en el tope de la persona antes de mirar ese correo");
    const h = gua.search(/if \(email && !\(await correoCabeHoy\(u\.id\)\)\) return no\(/), dia = fn(P, p, "correoCabeHoy");
    if (h < t || m < h) falla(G, P, 0, "guardarPerfilTodo cuenta el cambio de correo en el tope del día antes de mirar ese correo");
    if (dia !== null && (!igual(sies(dia), ["n >= CORREO_DIA"]) || !/pg_advisory_xact_lock\(hashtext\('correo_dia:' \|\| \$1\)\)`, \[userId\]\)[\s\S]*actor_id = \$1 and action = 'cuenta\.correo_intento' and at > now\(\) - interval '1 day'`, \[userId\]\)[\s\S]*return false;[\s\S]*insert into audit_entries[^`]*'cuenta\.correo_intento'[^`]*`, \[userId\]\)[\s\S]*catch \{ return false; \}/.test(dia) || !/\bCORREO_DIA = (?:[1-9]|10)\b/.test(p)))
      falla(G, P, 0, "el tope del día es por persona, de 10 o menos, de uno en uno y cuenta cada intento");
    const v = Number(/\bCORREO_VENTANA_S = (\d+)\b/.exec(p)?.[1]), n = Number(/\bCORREO_TOPE = (\d+)\b/.exec(p)?.[1]);
    if (!(v >= 60 && v <= 600) || !(n >= 1 && n <= 10)) falla(G, P, 0, "el tope de cambios de correo es de 1 a 10 en una ventana de 60 a 600 s (topes_purgar borra a los 10 min)");
    if (!/if \(usado\) return correoUsado\(\);/.test(gua) || !/code === "23505"\) return correoUsado\(\)/.test(gua)) falla(G, P, 0, "un correo ya usado da el mismo mensaje si lo ve la consulta o el choque de la columna única (23505)");
  }

  // 3 · Invitar y reenviar al equipo
  const e = lee(EQ), env = fn(EQ, e, "enviarInvitacion"), lle = fn(AV, lee(AV), "smsLlegaAhora");
  if (env !== null && (/\bquery\b|\bdb\(/.test(env) || !igual(salidas(env), ["return false", "return smsLlegaAhora(tel, a.negocio.city_id)"]) || (env.match(/avisarTelefono\(/g) ?? []).length !== 1 || !/\n\s*return smsLlegaAhora\(tel, a\.negocio\.city_id\);/.test(env)))
    falla(G, EQ, 0, "enviarInvitacion devuelve smsLlegaAhora, no lo que pasó con el aviso (responde igual tenga o no cuenta)");
  for (const n of ["equipoInvitar", "equipoReenviar"]) {
    const x = fn(EQ, e, n); if (x === null) continue;
    if (!/return \{ ok: true, sms: await enviarInvitacion\([^;]*\) \};\s*$/.test(x) || salidas(x).some((y) => !/^return (?:SIN_ACCESO$|no\(["`]|\{ ok: true, sms: await enviarInvitacion\([^{}]*\) \}$)/.test(y))) falla(G, EQ, 0, `${n}: el dato sms sale de enviarInvitacion y no se devuelve nada más`);
    if (/\busers\b|\bnotifications\b|\bphone_messages\b/.test(x)) falla(G, EQ, 0, `${n} no mira las cuentas ni los avisos`);
  }
  const TR = `${W}lib/tras-responder.ts`, tr = fn(TR, lee(TR), "trasResponder");
  if (tr !== null && (!/try \{ after\(hacer\); \} catch \{ ahi = true; \}\s*if \(ahi\) await hacer\(\);\s*$/.test(tr) || !igual(sies(tr), ["ahi"]))) falla(G, TR, 0, "trasResponder hace el trabajo cuando la respuesta ya salió; solo sin petición lo hace ahí mismo");
  for (const [f, n, tpl] of [["app/panel/acciones-equipo.ts", "enviarInvitacion", "equipo_invitado"], ["lib/boletos-despues.ts", "transferir", "bol_transfer_in"], ["lib/boletos-despues.ts", "darCortesia", "bol_cortesia"], ["lib/puerta-equipo.ts", "avisarInvitacion", "puerta_invitado"]]) {
    const x = fn(W + f, lee(W + f), n); if (x === null) continue;
    if (!new RegExp(`\\.trasResponder\\("aviso ${tpl}", \\(\\) => avisarTelefono\\(tel, "${tpl}", `).test(x) || (x.match(/\bavisar\w*\(/g) ?? []).filter((y) => y !== `${n}(`).length !== 1) falla(G, W + f, 0, `${n}: el aviso «${tpl}» sale después de responder (trasResponder)`);
  }
  if (lle !== null && !igual(sies(lle), ["!hayEnvioSms()"])) falla(G, AV, 0, "smsLlegaAhora mira primero si hay envío de SMS (hayEnvioSms)");
  if (!/export const hayEnvioSms = \(\): boolean => proveedor\(\) === "sim" \|\| \(hayLlaves\("telnyx"\) && !!numeroSms\(\)\);/.test(lee(`${W}lib/sms/index.ts`))) falla(G, `${W}lib/sms/index.ts`, 0, "hayEnvioSms mira el proveedor con su llave y su número, no a quién");
  if (lle !== null && /\b(?:from|join) (?!cities\b)[a-z_]+|avisarTelefono|avisar\(/.test(lle.replace(/extract\(hour from now\(\)/g, ""))) falla(G, AV, 0, "smsLlegaAhora solo mira el STOP del número y la hora de la ciudad");

  // 4 · Super Admin: la puerta única y quién la usa
  const r = lee(R), ras = fn(R, r, "rastroSinResultado");
  if (ras !== null) {
    if (!/const anotar = \(\) => auditar\(db\(\), \{ actor: s\.id, action: "busqueda\.sin_resultado", targetKind: "search", targetId: donde, city: [^{}]*, after \}\);/.test(ras)) falla(G, R, 0, "el rastro dice quién y dónde, y se escribe por su propia conexión (sobrevive si la transacción se deshace)");
    if (!/const after = \{ \.\.\.\(hayTel \? \{ telefono: `…\$\{dig\.slice\(-4\)\}` \} : \{\}\), \.\.\.\(hayCorreo \? \{ correo: correoTapado\(q\) \} : \{\}\) \};/.test(ras) || !/return `\$\{i > 0 \? q\.slice\(0, 1\) : ""\}\*\*\*@\*\*\*\$\{fin \? `\.\$\{fin\}` : ""\}`;/.test(r)) falla(G, R, 0, "el teléfono va «…1234» y el correo con su primera letra y la terminación: nunca enteros");
    if (!/const falla = \(e: unknown\) => console\.error\(`\[admin\] \$\{donde\}: [^`$]*\$\{\(e as \{ code\?: string \}\)\?\.code \?\? "error"\}\)`\);/.test(ras)) falla(G, R, 0, "el registro del servidor no lleva el dato buscado");
    // Qué se anota y qué no, condición por condición: ninguna de más, ninguna salida de más.
    if (!igual(sies(ras), ["!hayTel && !hayCorreo", "!o.alEscribir", '(await sumarTope("admin_busqueda", clave(dato), { ventanaS: VENTANA_BUSQUEDA_S }).catch(() => 1)) <= 1', '!hayCorreo && dig.replace(/^1/, "").length >= 10', '(await cuentaTope("admin_busqueda_sigue", clave(dato), VENTANA_BUSQUEDA_S)) > antes'])
      || !igual(salidas(ras), ["return", "return await anotar()", "return await unaVez()", "return"]) || !/<= 1\) await anotar\(\); \};/.test(ras) || !/> antes\) return;\s*await unaVez\(\);/.test(ras)) falla(G, R, 0, "cambió qué búsqueda se anota: una acción siempre; una caja, una vez por ventana, y lo de a medio escribir al terminar");
    if (!/hayTel = dig\.length >= MIN_DIGITOS, hayCorreo = q\.includes\("@"\);/.test(ras) || !/\bMIN_DIGITOS = 7\b/.test(r)) falla(G, R, 0, "se anota desde 7 dígitos y todo lo que lleva «@»");
    if (!/clave = \(x: string\) => `\$\{s\.id\}\|\$\{donde\}\|\$\{x\}`;/.test(ras) || !/dato = hayCorreo \? q : dig,/.test(ras)) falla(G, R, 0, "la ventana es por persona, sitio y dato");
  }
  // Cada acción: el dato con que se buscó (el $1 de su consulta) es el que va al rastro, y va siempre que la respuesta es «no hay cuenta».
  const SITIOS = {
    "app/admin/acciones.ts": ["agregarMiembro", "sistema.equipo"], "app/admin/acciones-negocios.ts": ["pedirTransferencia", "negocios.transferir"], "app/admin/acciones-usuarios.ts": ["pedirFusion", "usuarios.fusion"],
    "lib/crecimiento/promotores.ts": ["nombrarPromotor", "crecimiento.promotor"], "lib/beta.ts": ["invitar", "sistema.beta"], "lib/ciudades/apertura.ts": ["invitarBeta", "ciudades.beta"],
  }, CAJAS = {
    "lib/admin-buscar.ts": ["buscarTodo", 'if ((neg || usr) && !neg?.rows.length && !usr?.rows.length) await (await import("./admin-busqueda-rastro")).rastroSinResultado(s, { tel: dig, texto: q }, "buscador", { alEscribir: true });'],
    "lib/admin-usuarios.ts": ["listaUsuarios", 'if (f.q && total?.rows[0]?.n === 0) await (await import("./admin-busqueda-rastro")).rastroSinResultado(s, { tel: f.q.replace(/\\D/g, ""), texto: f.q }, "usuarios.lista", { alEscribir: true });'],
    "lib/admin-negocios.ts": ["listaNegocios", 'if (f.q && total.rows[0]?.n === 0) await (await import("./admin-busqueda-rastro")).rastroSinResultado(s, { tel: f.q.replace(/\\D/g, ""), texto: f.q }, "negocios.lista", { alEscribir: true });'],
    "lib/admin-tx.ts": ["listaTx", 'if (f.q && n.rows[0]?.n === 0) await (await import("./admin-busqueda-rastro")).rastroSinResultado(s, { tel: /^\\+?\\d+$/.test(f.q) ? f.q : null, texto: f.q }, "transacciones.lista", { alEscribir: true });'],
    "lib/repartidor-admin.ts": ["listaRepartidores", 'if (f.q && !r.rows.length) await (await import("./admin-busqueda-rastro")).rastroSinResultado(s, { tel: dig, texto: f.q }, "repartidores.lista", { alEscribir: true });'],
    "lib/boletos-admin.ts": ["buscarBoletosAdmin", 'if (!filas.length) await (await import("./admin-busqueda-rastro")).rastroSinResultado(s, { tel, texto: q }, "eventos.boletos", { alEscribir: true });'],
  };
  for (const [f, [n, d]] of Object.entries(SITIOS)) {
    const x = fn(W + f, lee(W + f), n); if (x === null) continue;
    const dato = /\bwhere (?:u\.)?phone = \$1[^`"]*[`"], \[(\w+)\]\)/.exec(x)?.[1], falta = /\bfalta\.s = s;/.test(x);
    if (!dato || !new RegExp(`\\)\\.finally\\(async \\(\\) => \\{ if \\(${falta ? "falta\\.s" : "sinCuenta"}\\) await \\(await import\\("[^"]*admin-busqueda-rastro"\\)\\)\\.rastroSinResultado\\(${falta ? "falta\\.s" : "s"}, \\{ (?:${dato}|tel: falta\\.${dato}) \\}, "${d.replace(".", "\\.")}"[^\\n]*\\); \\}\\);`).test(x) || (/tel: falta\./.test(x) && !new RegExp(`falta\\.${dato} = ${dato};`).test(x)))
      falla(G, W + f, 0, `la búsqueda sin resultado de «${d}» deja su rastro al terminar la transacción (.finally), con el dato que se buscó`);
    if (!/if \(!(?:u|h|u\.rows\[0\])(?: \|\| u\.status !== "active")?\) \{ (?:sinCuenta = true|falta\.s = s);/.test(x)) falla(G, W + f, 0, `«${d}»: cuando no hay cuenta se marca para el rastro`);
  }
  for (const [f, [n, linea]] of Object.entries(CAJAS)) { const x = fn(W + f, lee(W + f), n); if (x !== null && !x.includes(`\n  ${linea}`)) falla(G, W + f, 0, `${n}: la búsqueda sin resultado deja su rastro, una vez por ventana, con lo mismo que buscó la consulta`); }
  // Por clase, consulta por consulta: cada una del Super Admin que busca una cuenta por su teléfono o su correo tiene su rastro en la misma función.
  let n = 0;
  const BUSCA = /\bfrom users\b[^`]{0,300}?\b(?:u\.)?(?:phone|email)(?:::text)? ?(?:=|i?like|~|in) ?(?:any)?[('$]|\bu\.(?:phone|email)(?:::text)? (?:i?like|=|~) ['$]|regexp_replace\(u\.phone|lower\(coalesce\(u\.email::text, ''\)\) like/g;
  const NO_ES_BUSQUEDA = [`${W}lib/compa/canales.ts`]; // la cuenta de quien escribe por SMS o WhatsApp (el teléfono viene del mensaje): nadie del equipo la busca
  const ARMA = { "lib/admin-tx.ts:donde": "listaTx" }; // arma las condiciones de la lista: el rastro lo deja quien la corre
  for (const f of archivos.filter((x) => /^apps\/web\/(?:lib|app)\/.*\.tsx?$/.test(x) && !NO_ES_BUSQUEDA.includes(x))) {
    const s = sinComent(f);
    if (!(f.startsWith(`${W}app/admin/`) || /\btype Staff\b|import type \{[^}]*\bStaff\b/.test(s))) continue;
    const cabezas = [...s.matchAll(/(?:^|\n)(?:export )?(?:(?:async )?function (\w+)|(?:const|let) (\w+))/g)], por = new Map();
    let fin = -1;
    for (const m of s.matchAll(BUSCA)) {
      const nueva = fin < 0 || /\bquery\b|\badd\(|\.push\(/.test(s.slice(fin, m.index)); fin = m.index + m[0].length;
      if (!nueva) continue;
      const c = cabezas.filter((x) => x.index <= m.index).at(-1), nom = c?.[1] ?? c?.[2] ?? "?"; n++;
      por.set(nom, (por.get(nom) ?? 0) + 1);
    }
    for (const [nom, k] of por) {
      const quien = ARMA[`${f.slice(W.length)}:${nom}`] ?? nom, i = cabezas.findIndex((x) => (x[1] ?? x[2]) === quien), x = i < 0 ? "" : s.slice(cabezas[i].index, cabezas[i + 1]?.index);
      if ((x.match(/\.rastroSinResultado\(/g) ?? []).length < k) falla(G, f, 0, `${nom}: busca una cuenta por su teléfono o su correo en el Super Admin (${k} consulta(s)): cada una, sin resultado, deja su rastro (rastroSinResultado)`);
    }
  }
  if (n < 11) falla(G, R, 0, `solo encontré ${n} consultas del Super Admin que buscan una cuenta: el guardián no está mirando donde debe`);
}
