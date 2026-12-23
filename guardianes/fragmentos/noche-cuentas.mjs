// 23 dic (Noche · No-1, docs/diseno/plan/noche-completa.md §1) · Guardián nocheCuentas. Los fallos reales: el aviso decía «cobrado» sin mirar el cobro; una mesa por hora salía «Sin mínimo»;
// la que nadie marcó se cerraba como «Buena noche · se descontó»; quien era confirmado tarde ya no podía cancelar gratis; se anunciaba un depósito que el local no podía cobrar.
// Lo carga cargarFragmentos. Al revés: pruebas/alreves/alrevesNocheCuentas.cjs. Lo que pasa de verdad: pruebas/e2e/noche-cuentas.cjs.
const G = "nocheCuentas";
export const NOMBRE = G;
const L = "apps/web/lib/", N = `${L}noche-reservas.ts`, C = `${L}noche-comun.ts`, P = `${L}noche-publico.ts`;
const E = "apps/web/app/(app)/noche/[num]/NocheEstado.tsx", R = "apps/web/app/(app)/n/[id]/noche/Reservar.tsx";
const u = (t) => t.replace(/\s+/g, " ");

export function nocheCuentas({ existsSync, falla, sinComent }) {
  for (const f of [N, C, P, E, R]) if (!existsSync(f)) return falla(G, f, 0, "falta una pieza de las cuentas de la noche");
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
  if (!/from help_requests h/.test(ce) || !/from disputes d/.test(ce) || !/, true, !!x\?\.ayuda\)/.test(ce)) falla(G, N, 0, "al vencer el plazo, con una Ayuda o una disputa abierta nada se mueve solo");
  if (!/idem: `nduda-\$\{numero\}`/.test(fn(n, "devolverNadieDijo"))) falla(G, N, 0, "la devolución de la que nadie aclaró va con su llave (nduda-…)");
  if (!/dijo\(o\.det\[yo\]\) !== null\) return no\(/.test(ac) || !/o\.detail !== "por_aclarar"\) return no\(/.test(ac) || (ac.match(/, true\)/g) ?? []).length < 2) falla(G, N, 0, "aclararNoche: con la fila bloqueada, solo por aclarar y una respuesta por parte");
  if (!/x\.detalle === "por_aclarar" \?/.test(e) || !/x\.detalle === "sin_marcar" \?/.test(e) || e.indexOf('x.detalle === "sin_marcar"') > e.indexOf('"BUENA NOCHE"')) falla(G, E, 0, "una noche sin marcar no dice «Buena noche»");
  // D5 · 15 minutos para arrepentirse
  if ((n.match(/corteAlConfirmar\(/g) ?? []).length !== 2 || !/Math\.max\(corte, Math\.min\(ahora \+ ARREPENTIRSE_MIN \+ 1, llega\)\)/.test(c)) falla(G, N, 0, "al confirmar y al aceptar la otra hora queda el mínimo para cancelar gratis (corteAlConfirmar)");
  // D6 · el depósito se anuncia solo si el local puede cobrarlo
  if (!/b\.cobra && !s\.gratis \? s : \{ \.\.\.s, dep: 0 \}/.test(p) || !/= 'pro' and exists \(select 1 from negocio_cuenta_cobro\(b\.id\) k where k\.cobra\)/.test(p)) falla(G, P, 0, "la página anuncia un depósito solo si el local puede cobrarlo");
  // D7 y D8
  if (!/no incluye impuesto ni propina/.test(c) || !/cuentaNoche\(mesa, dep\)/.test(r)) falla(G, R, 0, "antes de enviar se ve el total aproximado y que faltan impuesto y propina");
  if (!/payK = dep \? E2\("HOY SE RETIENE", "HELD TODAY"\)/.test(r) || !/totalLabel: payK/.test(r)) falla(G, R, 0, "con depósito, hoy se retiene: no dice «hoy pagas»");
}
