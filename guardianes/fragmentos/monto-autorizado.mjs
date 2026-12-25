// 24 dic (Seguridad · S-100) · Guardián montoAutorizado: lo que se da por retenido o cobrado es lo que el banco autorizó. La pasarela compara el monto, suelta las otras verificaciones del mismo
// pago antes de retener, y el simulador rechaza lo que Stripe rechaza (la misma llave con otro monto, capturar de más). Lo carga cargarFragmentos.
// Al revés: pruebas/alreves/alrevesMontoAutorizado.cjs. De punta a punta: pruebas/e2e/monto-autorizado.cjs.
const G = "montoAutorizado";
export const NOMBRE = G;

export function montoAutorizado({ falla, sinComent, codigo }) {
  const L = "apps/web/lib/", P = `${L}pagos/pasarela.ts`, E = `${L}estimados.ts`, lee = (f) => sinComent(f).replace(/\s+/g, " ");
  const p = lee(P), e = lee(E), pide = (f, x, m) => { if (!x) falla(G, f, 0, m); };
  const veces = (re) => (p.match(re) ?? []).length;
  // Una función de la pasarela, de su cabecera a la siguiente.
  const fn = (n) => { const a = p.search(new RegExp(`async ${n}\\(`)), r = a < 0 ? "" : p.slice(a), b = r.slice(10).search(/ async \w+\(/); return b < 0 ? r : r.slice(0, b + 10); };
  pide(P, /if \(s && s\.monto !== centavos && \(s\.estado === "requires_capture" \|\| s\.estado === "requires_action"\)\) return \{ r: OTRO_MONTO \};.*if \(s\?\.estado === "requires_capture"\) return/.test(fn("verificacionPrevia")), "una verificación del banco se da por retenida sin comparar el monto con lo que dice el banco");
  pide(P, /const OTRO_MONTO = \{ ok: false as const, codigo: "otro_monto", otraLlave: true as const/.test(p), "«otro monto» no se dice como un «no» con otra llave");
  for (const n of ["retener", "retenerPlataforma"]) {
    const t = fn(n), a = t.indexOf("if (x.usuario && !x.fuera && !(await soltarOtrasDelPago(x, x.usuario.id))) return"), b = t.indexOf("this.verificacionPrevia(x.idem, !!x.usuario, x.centavos)"), c = t.indexOf("empezarIntento(");
    pide(P, a > 0 && b > a && c > b, `${n}: antes de retener no se sueltan las otras verificaciones del mismo pago, o la verificación previa no lleva el monto`);
    pide(P, /if \(pi\.amount !== undefined && pi\.amount !== x\.centavos\) return OTRO_MONTO; if \(pi\.status === "requires_capture"\)/.test(t), `${n}: no compara el monto que devuelve Stripe con el pedido`);
  }
  for (const n of ["retener", "retenerPlataforma", "cobrarDirecto", "cobrarFuera"]) pide(P, /if \(ya && ya\.monto !== x\.centavos\) return \{ ok: false, codigo: "idempotency_error"/.test(fn(n)), `${n}: el simulador acepta la misma llave con otro monto (Stripe no)`);
  pide(P, /if \(s\?\.status === "requires_capture" && centavos > s\.monto\) return CAPTURA_DE_MAS;.*update sim_intents set status = 'succeeded'/.test(fn("cobrar")), "cobrar: el simulador captura más de lo autorizado (Stripe no)");
  pide(P, /if \(de\?\.status === "requires_capture" && centavos > de\.monto\) return CAPTURA_DE_MAS;.*update sim_intents set status = 'succeeded'/.test(fn("capturarPlataforma")), "capturarPlataforma: el simulador captura más de lo autorizado (Stripe no)");
  pide(P, veces(/set status = 'succeeded', captured_cents = \$2/g) === 2, "hay otra captura del simulador: que tampoco pase de lo autorizado, y sumarla aquí");
  // Las otras del mismo pago: las de esa persona, vivas, sin compra guardada; una que no se suelta detiene la retención.
  const o = p.slice(p.indexOf("async function soltarOtrasDelPago"), p.indexOf("const OTRO_MONTO"));
  pide(P, /a\.user_id = \$1::uuid and a\.kind = 'en_sesion' and a\.status in \('pendiente', 'verificada'\)/.test(o) && /not exists \(select 1 from payments p where p\.stripe_payment_intent = a\.pi\) and not exists \(select 1 from sponsorship_payments s where s\.pi = a\.pi\)/.test(o), "se soltaría la verificación de otra persona, o la que ya respalda una compra");
  pide(P, /if \(!\(await soltarIntento\(a\.pi, \{ monto: a\.monto, persona \}\)\)\) return false;/.test(o), "una verificación que no se pudo soltar no detiene la siguiente retención");
  pide(P, /if \(pago\.length < 8 \|\| !x\.idem\.startsWith\(pago\)\) return true;/.test(o), "un principio de llave corto o ajeno alcanzaría a otros pagos");
  // Cada retención cuya llave lleva el monto dice de qué pago es (`pago`): sin eso, la verificación del otro monto queda viva.
  pide(E, /pago: `\$\{kind\}-\$\{o\.id\}-`, idem: `\$\{kind\}-\$\{o\.id\}-\$\{linea\}-\$\{pm\.slice\(-24\)\}`/.test(e), "la llave del estimado no dice de qué línea es");
  pide(E, /retenerFalta\(c, o, "extra", seq, `l\$\{l\.id\}`, pm, falta, alRetener\)/.test(e) && /retenerFalta\(c, o, "estimate", e\.v, `v\$\{e\.v\}`, pm, falta, alRetener\)/.test(e), "dos preguntas distintas de «Algo más» comparten llave");
  pide(E, /catch \(e\) \{ const r = retenida as Retenida \| null; if \(r\) await soltarSuelta\(r\.pi, r\); throw e; \}/.test(e) && (e.match(/await txConRetencion\(async \(c, alRetener\)/g) ?? []).length === 2 && /alRetener\(\{ pi: r\.pi,.{0,400}insert into payments/.test(e), "si algo falla después de retener lo del estimado, esa retención queda viva sin que nadie lo sepa");
  const I = `${L}pagos/intento-tarjeta.ts`; pide(I, /\? `\$\{pago\}\*` : idem\.replace\(cola, "\*"\)\) : null/.test(lee(I)) && /grupoDe\(x\.idem, x\.pm, x\.pago\)/.test(lee(I)), "un intento sin respuesta por otro monto u otra pregunta no se averigua antes del siguiente");
  pide(`${L}citas.ts`, /pago: `cita-\$\{f\.clave\}-`, idem: `cita-\$\{f\.clave\}-/.test(lee(`${L}citas.ts`)), "la retención de la cita no dice de qué pago es: lo verificado antes con otra tarjeta o por otro depósito queda vivo");
  pide(`${L}visitas.ts`, /pago: `visita-\$\{f\.clave\}-`, idem: `visita-\$\{f\.clave\}-/.test(lee(`${L}visitas.ts`)), "la retención de la visita no dice de qué pago es: lo verificado antes con otra tarjeta o por otro depósito queda vivo");
  // Un solo número: el botón, la retención y el cobro del estimado y de «Algo más» (S-108); y se responde la versión que se vio (HGR-9).
  const T = `${L}cuenta-cita.ts`, S = "apps/web/app/(app)/cita/[num]/EstimadoCliente.tsx", t = lee(T), s = lee(S);
  const fnT = (n, args) => { const c = new RegExp(`export function ${n}\\(x: \\{[^}]*\\}\\): \\{[^}]*\\} \\{ (.*?) \\} *(?:export|$)`).exec(`${t} `)?.[1]; try { return c ? new Function("x", c.replace(/\((n): number\)/g, "($1)"))(args) : null; } catch { return null; } };
  const CIERRE = [[{ falta: 15100, vivo: 10600, local: 4500, bajaLocal: 0 }, 10600, 4500], [{ falta: 12500, vivo: 10600, local: 4500, bajaLocal: 0 }, 8000, 4500], [{ falta: 10600, vivo: 10600, local: 0, bajaLocal: 0 }, 10600, 0], [{ falta: 15100, vivo: 15100, local: 0, bajaLocal: 0 }, 15100, 0],
    [{ falta: 35600, vivo: 10600, local: 30000, bajaLocal: 5000 }, 10600, 25000], [{ falta: 4500, vivo: 0, local: 4500, bajaLocal: 0 }, 0, 4500], [{ falta: 3000, vivo: 10600, local: 4500, bajaLocal: 0 }, 0, 3000]];
  for (const [x, tar, loc] of CIERRE) { const r = fnT("repartoAlCerrar", x); if (r?.tarjeta !== tar || r?.local !== loc) { falla(G, T, 0, `repartoAlCerrar(${JSON.stringify(x)}) no da ${tar} a la tarjeta y ${loc} en persona`); break; } }
  const EXTRA = [[{ antes: 4500, despues: 15100, pagado: 0, tope: 15100 }, 10600, 10600], [{ antes: 4500, despues: 15100, pagado: 2000, tope: 13100 }, 10600, 10600], [{ antes: 4500, despues: 15100, pagado: 6000, tope: 9100 }, 10600, 9100], [{ antes: 4500, despues: 15100, pagado: 6000, tope: 20000 }, 10600, 9100], [{ antes: 8900, despues: 8900, pagado: 0, tope: 0 }, 0, 0], [{ antes: 30000, despues: 40600, pagado: 0, tope: 5000 }, 10600, 5000]];
  for (const [x, sube, ret] of EXTRA) { const r = fnT("retenerPorExtra", x); if (r?.sube !== sube || r?.retiene !== ret) { falla(G, T, 0, `retenerPorExtra(${JSON.stringify(x)}) no da ${sube} y ${ret}: lo del local pasaría a la tarjeta`); break; } }
  pide(E, /const falta = si \? \(await estadoEstimado\(c, o\.id\)\)\.mas\?\.retiene \?\? 0 : 0; if \(si && vio\.retiene != null && vio\.retiene !== falta\) return OTRO_NUMERO;/.test(e), "«Algo más» retiene otro número que el del botón");
  pide(E, /if \(vio\.retiene != null && vio\.retiene !== falta\) \{ await c\.query\("rollback"\); return OTRO_NUMERO; \} const h = await retenerFalta\(c, o, "estimate"/.test(e), "el estimado retiene otro número que el del botón");
  pide(E, /let resto = d\.cierre\.tarjeta;/.test(e) && /const cierre = repartoAlCerrar\(\{ falta, vivo, local: Math\.max\(0, objetivo - vivo - cobrado\), bajaLocal: bajo\(false\) \+ bajo\(true\) \}\);/.test(e), "al cerrar se cobra a la tarjeta lo que se paga en persona");
  pide(E, /if \(vio\.v == null \? !sel\.length && e\.v > 1 : vio\.v !== e\.v\) return VERSION_NUEVA;/.test(e), "se responde una versión del estimado que no se vio");
  pide(E, /if \(vio !== n\) return no\(/.test(e) && /set counter_cents = \$2, counter_how = \$3/.test(e) && (e.match(/counter_cents = /g) ?? []).length === 1, "lo pagado en persona se anota sin comparar el monto que vio el negocio, o en otro sitio");
  pide(S, /alSi = conTarjeta \? mas\.retiene : sube;/.test(s) && /extraDecidir\(c\.numero, true, pm, \{ linea: xt\.id, \.\.\.\(conTarjeta \? \{ retiene: mas\.retiene \} : \{\}\) \}\)/.test(s) && /\$\{dinero\(alSi\)\}` : sube \?/.test(s), "el botón de «Algo más» no dice lo que se retiene");
  pide(S, /if \(est && est\.v !== vSel\) \{ setVSel\(est\.v\); setSel\(/.test(s), "al llegar otra versión queda marcado lo de la anterior");
  pide(P, codigo.includes(P), "la pasarela no está entre los archivos que se revisan");
}
