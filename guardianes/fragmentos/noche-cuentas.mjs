// 23 dic (Noche · No-1, docs/diseno/plan/noche-completa.md §1) · Guardián nocheCuentas. Los fallos reales: el aviso decía «cobrado» sin mirar el cobro; una mesa por hora salía «Sin mínimo»;
// la que nadie marcó se cerraba como «Buena noche · se descontó»; quien era confirmado tarde ya no podía cancelar gratis; se anunciaba un depósito que el local no podía cobrar.
// Lo carga cargarFragmentos. Al revés: pruebas/alreves/alrevesNocheCuentas.cjs. Lo que pasa de verdad: pruebas/e2e/noche-cuentas.cjs.
const G = "nocheCuentas";
export const NOMBRE = G;
const L = "apps/web/lib/", N = `${L}noche-reservas.ts`, C = `${L}noche-comun.ts`, P = `${L}noche-publico.ts`, K = `${L}cobros.ts`;
const X = `${L}datos/exportar.ts`, A = "apps/web/app/admin/acciones-colas.ts", Q = "apps/web/app/admin/Colas.tsx";
const E = "apps/web/app/(app)/noche/[num]/NocheEstado.tsx", R = "apps/web/app/(app)/n/[id]/noche/Reservar.tsx";
const u = (t) => t.replace(/\s+/g, " ");

export function nocheCuentas({ existsSync, falla, sinComent }) {
  for (const f of [N, C, P, K, E, R, X, A, Q]) if (!existsSync(f)) return falla(G, f, 0, "falta una pieza de las cuentas de la noche");
  const n = u(sinComent(N)), c = u(sinComent(C)), e = u(sinComent(E)), r = u(sinComent(R)), p = u(sinComent(P));
  const fn = (t, x) => { const i = t.search(new RegExp(`(async )?function ${x}\\(`)); if (i < 0) return ""; const j = t.slice(i + 10).search(/ (export )?(async )?function \w+\(/); return t.slice(i, j < 0 ? undefined : i + 10 + j); };
  // D4 · «cobrado» solo con el cobro leído como captured
  const co = fn(n, "cobroDicho");
  if (!/if \(p\?\.st === "captured"\) return \{ cobro: "cobrado"/.test(co) || (n.match(/cobrado; se descuenta de tu cuenta/g) ?? []).length !== 1 || (n.match(/await cobroDicho\(o\)/g) ?? []).length !== 2)
    falla(G, N, 0, "«Depósito cobrado» sale solo de lo que dice el cobro después de intentarlo (cobroDicho), al confirmar y al aceptar la otra hora");
  // D1 · la mesa por hora guarda su precio, y una sola función lo dice
  if (!/s\.hr \? \{ hr_cents: s\.cents \} : \{\}/.test(n) || !/return mesaPuertaL\(mesaDe\(det, 1\), es\)/.test(n) || !/: mesaPuertaL\(mesa, es\)/.test(r) || !/const base = m\.hr \? \(m\.cents \?/.test(c))
    falla(G, N, 0, "una mesa por hora guarda su precio al enviar y se dice con mesaPuertaL en todas partes, nunca «Sin mínimo»");
  // D2 · con depósito y sin marcar, se pregunta; nadie da el dinero por ganado
  if (!/when \$\{DUDA_SQL\} then 'por_aclarar' else 'sin_marcar' end/.test(n)) falla(G, N, 0, "una mesa con depósito que nadie marcó queda por aclarar, no se cierra sola");
  const ce = fn(n, "cerrarDudas"), ac = fn(n, "aclararNoche");
  const pe = (n.match(/const PENDE_SQL = `[^`]*`/) ?? [""])[0], de = fn(n, "devolverNadieDijo"), an = fn(n, "anotarFinDuda");
  if (!/h\.status in \('open', 'answered', 'escalated'\)/.test(pe) || !/d\.status in \('needs_response', 'under_review'\)/.test(pe) || !/\$\{PENDE_SQL\}/.test(ce) || !/, true, x\.ayuda, /.test(ce) || !/\$\{PENDE_SQL\}/.test(de)) falla(G, N, 0, "al vencer el plazo y al devolver, con una Ayuda sin resolver o una disputa abierta nada se mueve solo");
  if (!/on conflict \(operation_id\) do update set status = 'escalated'/.test(an) || !/insert into queue_items/.test(an) || /if \(h\)/.test(an)) falla(G, N, 0, "un caso en revisión siempre queda en la cola del equipo");
  if (!/status_detail = 'resuelta'/.test(ce)) falla(G, N, 0, "resuelta la Ayuda, la reserva deja de estar en revisión");
  // Lo retenido: repararPagos no cobra lo que falta aclarar ni lo que vuelve al cliente, y la devolución no se da por hecha si no salió
  const rp = fn(u(sinComent(K)), "repararPagos");
  if (!/in \('por_aclarar', 'en_ayuda'\)\)/.test(rp) || !/= 'nadie_dijo' or coalesce\(o\.details->>'a_favor', ''\) = 'cliente'\)\) as suelta/.test(rp) || !/if \(!x\.suelta && \(x\.st === "confirmed" \|\| x\.st === "done"\)\) await cobrarOperacion/.test(rp)) falla(G, K, 0, "repararPagos no cobra una mesa que falta aclarar ni la que vuelve al cliente");
  if (!/if \(d\.e === "retenida" \|\| d\.e === "cobrada"\) return;/.test(de)) falla(G, N, 0, "lo que no se soltó o resultó cobrado no se da por devuelto");
  // Mientras falta aclarar, ninguna parte recibe la respuesta de la otra
  if (!/detalle === "por_aclarar" \? oculto : null/.test(n) || !/lineaDe\(o\.id, o\.detail, "night_biz_said"\)/.test(fn(n, "nocheVista")) || !/lineaDe\(o\.id, o\.detail, "night_said"\)/.test(fn(n, "nochePanel")) || /fue_cli/.test(fn(n, "nochePanel") + fn(n, "nocheHoy"))) falla(G, N, 0, "mientras falta aclarar, ninguna parte recibe la respuesta de la otra");
  // S-83
  const NL = fn(n, "avisarNoLlego"), LS = (n.match(/const LLEGO_SQL = `[^`]*`/) ?? [""])[0], NO = (n.match(/const NO_SQL = `[^`]*`/) ?? [""])[0];
  if (!/enAyuda = false, avisado = false\)/.test(c) || !/if \(enAyuda \|\| \(cliente === null && local === false && !avisado\)\) return "en_ayuda"/.test(c)) falla(G, C, 0, "S-83: decidirDuda");
  if (!/x\.ayuda, x\.llego && o\.det\.neg_aviso_at != null\)/.test(ce) || !/if \(!x\?\.vencio\) return null; const fin = decidirDuda\(/.test(ce) || !/when \$\{NO_SQL\} and o\.details->>'neg_aviso_at' is null then \(o\.details->>'fue_neg_at'\)/.test(ce)) falla(G, N, 0, "S-83: cerrarDudas");
  if (!/details->>'fue_neg' = 'false' and o\.details->>'fue_cli' is null/.test(NO) || !/n\.tpl = 'noche_duda_no'/.test(LS) || !/n\.push_status in \('enviado', 'pruebas'\) or n\.sms_status in \('enviado', 'entregado', 'pruebas', 'ahorrado'\)/.test(LS)) falla(G, N, 0, "S-83: LLEGO_SQL");
  if (!/if \(!x\?\.llego\) return; await tx\(/.test(NL) || !/'neg_aviso_at', now\(\), 'duda_vence', now\(\) \+ make_interval\(hours => \$\{cfgSql\("noche_aclarar_h"\)\}\)/.test(NL) || !/"noche_duda_no", \{ dinero: await dineroSiCalla\(o\) \}/.test(NL)) falla(G, N, 0, "S-83: avisarNoLlego");
  if (!/espera = !cli && !fue && dijo\(o\.det\.fue_cli\) === null;/.test(ac) || !/espera \? "\(details - 'duda_vence'\)"/.test(ac) || !/if \(r\.ok && espera\) await avisarNoLlego\(numero\)/.test(ac) || !/if \(!cli && !\(await c\.query<\{ si: boolean \}>\(`select \(details->>'duda_vence'\)::timestamptz > now\(\)/.test(ac)) falla(G, N, 0, "S-83: aclararNoche");
  if (!/x\.detalle === "por_aclarar" && noL \?/.test(e) || !/\{noL \? E2\("Si estuviste, dilo/.test(e) || !/no: dijo\(d\.fue_neg\) === false && dijo\(d\.fue_cli\) === null \?/.test(n)) falla(G, E, 0, "S-83: la pantalla");
  // D7 · el cover que el local no declaró no se dice ni se suma
  if (!/aparte = m\.cov === false \? c \* m\.pax : 0/.test(c) || !/if \(m\.cov === undefined\) return base/.test(c) || !/\(i\.svc_attrs->>'cov'\)::boolean as cov/.test(n)) falla(G, C, 0, "si el local no dijo si el cover va aparte o incluido, no se dice nada");
  // S-46
  const vi = fn(n, "sinVigencia"), ord = (f, r) => { const a = f.indexOf("await sinVigencia("), b = f.indexOf("[negocio, numero], true)") < 0 ? f.indexOf("[userId, numero], true)") : f.indexOf("[negocio, numero], true)"), d = f.indexOf(r), e = f.indexOf("status = 'confirmed'"); return a > 0 && a < b && b < d && d < e; };
  if (!/from businesses where id = \$1 and status = 'active' for share.*await servicio\(c, negocio, item, op, true\)\) \? null : "articulo"/.test(vi) || !/i\.removed_at is null and \(i\.sell or \$4::boolean\) and i\.status = 'live'.*bloquea \? `\$\{sql\} for share of i` : sql, \[negocio, id, op, bloquea\]/.test(fn(n, "servicio")) || !ord(fn(n, "responderMesa"), "if (falta) return no(") || !ord(fn(n, "nocheCliente"), "if (falta) return no(") || !/paso === "nohay" \? null : await sinVigencia/.test(n) || !/que === "aceptar" \? await sinVigencia/.test(n) || !/if \(lista && \(await sinVigencia\(/.test(n))
    falla(G, N, 0, "S-46");
  if (!/idem: `nduda-\$\{numero\}`/.test(fn(n, "devolverNadieDijo"))) falla(G, N, 0, "la devolución de la que nadie aclaró va con su llave (nduda-…)");
  if (!/dijo\(o\.det\[yo\]\) !== null\) return no\(/.test(ac) || !/o\.detail !== "por_aclarar"\) return no\(/.test(ac) || (ac.match(/, true\)/g) ?? []).length < 2) falla(G, N, 0, "aclararNoche: con la fila bloqueada, solo por aclarar y una respuesta por parte");
  if (!/x\.detalle === "por_aclarar" \?/.test(e) || !/x\.detalle === "sin_marcar" \?/.test(e) || e.indexOf('x.detalle === "sin_marcar"') > e.indexOf('"BUENA NOCHE"')) falla(G, E, 0, "una noche sin marcar no dice «Buena noche»");
  // D5 · 15 minutos para arrepentirse
  if ((n.match(/corteAlConfirmar\(/g) ?? []).length !== 2 || !/Math\.max\(corte, Math\.min\(ahora \+ ARREPENTIRSE_MIN \+ 1, llega\)\)/.test(c)) falla(G, N, 0, "al confirmar y al aceptar la otra hora queda el mínimo para cancelar gratis (corteAlConfirmar)");
  // D6 · el depósito se anuncia solo si el local puede cobrarlo
  if (!/b\.cobra && !s\.gratis \? s : \{ \.\.\.s, dep: 0 \}/.test(p) || !/= 'pro' and exists \(select 1 from negocio_cuenta_cobro\(b\.id\) k where k\.cobra\)/.test(p)) falla(G, P, 0, "la página anuncia un depósito solo si el local puede cobrarlo");
  // S-48 y S-62 (montoQueVio mira que se compare antes; aquí, que la pantalla mande lo que enseña y que sea la misma cuenta)
  const rs = fn(n, "reservarNoche"), nc = fn(n, "nocheCliente");
  if (!/if \(!w\.vale \|\| otra\) \{/.test(rs) || !/= montoVisto\(\{ total: f\.visto\?\.cover \}, \{ total: m\.cover \}\)/.test(rs) || rs.indexOf("client_key = $2") > rs.indexOf("montoVisto(") || !/visto: montosNoche\(mesa, dep, lista/.test(r)) falla(G, N, 0, "S-48: pedir la mesa");
  if (!/if \(!v\.vale \|\| !w\.vale \|\| f\.m !== p\.m\) \{/.test(nc) || !/"Done: table confirmed"\), alt\)/.test(e) || !/nm\(alt\.puerta\)/.test(e)) falla(G, N, 0, "S-48: aceptar la otra hora");
  if (!/const cargo = pierdeAlCancelar\(/.test(nc) || !/const cargo = costo \?\? pierdeAlCancelar\(/.test(e) || !/"Done: cancelled"\), cargo\)/.test(e)) falla(G, E, 0, "S-62");
  // Las reservas en pausa por el equipo: una sola pregunta, también al confirmar
  if ((n.match(/enPausa\((?:x|b)\.off\)/g) ?? []).length !== 3 || !/if \(enPausa\(b\.off\)\) return "articulo"/.test(vi) || /x\.off\.rsv/.test(n)) falla(G, N, 0, "S-46: la pausa");
  // El depósito retenido de una mesa en revisión: con permiso, eligiendo y auditado como dinero
  const a = u(sinComent(A)), so = a.slice(a.indexOf("export async function decidirSop(")), i1 = so.indexOf('if (!s.puede("tx", "aprobar")) return E2("El depósito de esta mesa'), i2 = so.indexOf('if (destino !== "cliente" && destino !== "local") return E2('), i3 = so.indexOf("a_favor: destino, a_favor_caso: String(id)"), i4 = so.indexOf('destino === "cliente" ? "transacciones.devolver" : "transacciones.cobrar"');
  if (!(i1 > 0 && i1 < i2 && i2 < i3 && i3 < i4) || i4 > so.indexOf("if (!(cents > 0)) return { rf: null, estado: null }")) falla(G, A, 0, "resolver una mesa con el depósito retenido mueve dinero: pide su permiso, que se elija a quién va, y se audita");
  if (!/decidido && mesa\.favor !== destino\) return E2\(/.test(so) || !/mesa\.det === "resuelta" && mesa\.caso === String\(id\)/.test(so)) falla(G, A, 0, "lo decidido se puede terminar si se cortó, y no se cambia a mitad");
  const ca = u(sinComent(Q)), bo = ca.slice(ca.indexOf("else if (h.mesa) acts = ["), ca.indexOf("else if (h.mesa) acts = [") + 2600);
  if (!/^else if \(h\.mesa\) acts = \[ \.\.\.\(dinero \?/.test(bo) || !/elegir: \{ label: E2\("EL DEPÓSITO", "THE DEPOSIT"\), items: \[[^\]]*\]\.filter\([^)]*\) \}/.test(bo.replace(/\(z\) =>/, "z =>"))) falla(G, Q, 0, "a quién va el depósito se elige, sin nada marcado de fábrica, y solo con el permiso de dinero");
  // Una retención en revisión a punto de caducar sube en la cola; y el archivo del cliente no trae la respuesta del local
  if (!/set priority = 'alta' from help_requests h.*p\.held_at < now\(\) - make_interval\(hours => \$4::int\).*HORAS_VIVE - 48\]\)/.test(ce)) falla(G, N, 0, "una mesa en revisión con la retención a punto de caducar sube en la cola del equipo");
  if (!/new Set\(\["fue_neg", "fue_neg_at"\]\)/.test(u(sinComent(X))) || !/f\.status_detail === "por_aclarar" \? sinLoDelLocal\(v\) : v/.test(u(sinComent(X)))) falla(G, X, 0, "mientras falta aclarar, el archivo del cliente no trae la respuesta del local");
  // D7 y D8
  const om = n.search(/if \(!\(await soltarOtroMonto\(c, \{ base: idem, monto: dep, [^\n]*\) \{ await c\.query\("rollback"\); return no\(/), rt = n.search(/ret = await pasarela\.retener\(\{ centavos: dep, [^\n]*, idem: `noche-\$\{f\.clave\}-\$\{pm\.slice\(-24\)\}`, /);
  if (om < 0 || rt < om) falla(G, N, 0, "S-48: si el depósito cambió mientras el banco verificaba, lo verificado se suelta antes de retener lo de ahora");
  if (!/no incluye impuesto ni propina/.test(c) || !/cuentaNoche\(mesa, dep\)/.test(r)) falla(G, R, 0, "antes de enviar se ve el total aproximado y que faltan impuesto y propina");
  if (!/payK = dep \? E2\("HOY SE RETIENE", "HELD TODAY"\)/.test(r) || !/totalLabel: payK/.test(r)) falla(G, R, 0, "con depósito, hoy se retiene: no dice «hoy pagas»");
}
