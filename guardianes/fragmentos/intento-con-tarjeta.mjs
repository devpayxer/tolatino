// 24 dic (ADM-50, VII) · Guardián intentoConTarjeta: tras un «no» del banco el siguiente intento estrena llave (Stripe repite el «no» a la misma), y un doble toque, un corte de red o la
// verificación del banco es el mismo intento, con la suya. Una sola función para todos los motores (lib/pagos/intento-tarjeta.ts, dentro de la pasarela). Lo carga cargarFragmentos.
// Al revés: pruebas/alreves/alrevesIntentoConTarjeta.cjs. De punta a punta: pruebas/e2e/intento-nuevo.cjs y tarjeta-y-llave.cjs.
const G = "intentoConTarjeta";
export const NOMBRE = G;

export function intentoConTarjeta({ falla, sinComent, codigo, readFileSync }) {
  const L = "apps/web/lib/", I = `${L}pagos/intento-tarjeta.ts`, P = `${L}pagos/pasarela.ts`;
  const lee = (f) => sinComent(f).replace(/\s+/g, " "), pide = (f, t, re, m) => { if (!re.test(t)) falla(G, f, 0, m); };
  const i = lee(I), p = lee(P);
  pide(I, i, /if \(!f \|\| CERRADO\.has\(f\.st\)\) \{ await db\(\)\.query\(`insert into card_attempts/, "tras un intento cerrado no nace otro");
  pide(I, i, /const CERRADO = new Set\(\["no", "soltado"\]\)/, "solo un «no» o lo soltado cierra un intento: lo que no contestó sigue siendo el mismo");
  pide(I, i, /idem: f\.n \? `\$\{llave\}-r\$\{f\.n\}` : llave,/, "el intento nuevo no lleva su propia llave");
  pide(I, i, /on conflict \(base_idem, n\) do nothing/, "dos toques a la vez abren dos intentos");
  pide(I, i, /else if \(r\.definitivo \|\| NADA_SALIO\.has\(r\.codigo\)\) await cerrar\(i\.id, "no", null\);/, "un intento se cierra sin un «no» definitivo");
  pide(I, i, /for \(const o of abiertos\) if \(!\(await resolver\(o, x\.usuario!\.id, m\)\)\) return espera;.*insert into card_attempts/, "se abre otro intento sin preguntar qué pasó con el que nadie contestó");
  pide(I, i, /if \(!q\.ok\) return false;/, "si la pasarela no contesta la pregunta, se da por no cobrado");
  pide(I, i, /compras = await conCompra\(vivos\.map\(\(h\) => h\.id\)\); for \(const h of vivos\) if \(!compras\.includes\(h\.id\) && !\(await m\.soltar\(h\.id, \{ monto: h\.centavos, persona \}\)\)\) return false;.{0,40}if \(compras\.length\) return /, "lo retenido por el intento anterior no se suelta antes del siguiente (también cuando otra retención del mismo intento ya respalda una compra)");
  pide(I, i, /const HORAS_LLAVE = 23;/, "una llave que Stripe ya olvidó se vuelve a mandar sin preguntar");
  pide(I, i, /meta: \{ \.\.\.f\.meta, tl_intencion: `card_attempts:\$\{f\.id\}` \}/, "el reintento no manda los mismos datos, o va sin el dato con que se le pregunta a Stripe");
  pide(P, p, /\(e\.tipo === "card_error" \|\| e\.tipo === "invalid_request_error"\) && !\[401, 403, 409, 429\]\.includes\(e\.estado\) \? \{ definitivo: true \}/, "un corte, una llave de acceso mala o una llave en uso cuenta como un «no» del banco");
  pide(P, p, /e\.tipo === "idempotency_error" \|\| e\.estado >= 500\) \? \{ otraLlave: true \}/, "una caída de Stripe deja la tarjeta atascada en la misma llave");
  pide(P, p, /qAcceso\(\{ sistema: "cobros" \}, `select 1 from payments where stripe_payment_intent = \$1::text union all select 1 from sponsorship_payments where pi = \$1::text limit 1`, \[pi\]\)\)\.rowCount\) return false/, "se puede soltar lo que respalda una compra guardada");
  pide(P, p, /=> soltarIntento\(pi, x\), simulada/, "el intento suelta sin mirar si hay una compra guardada");
  pide(P, p, /a\.monto === centavos \|\| .{0,90}return true; return soltarIntento\(a\.pi, \{ monto: a\.monto, persona \}\);/, "una verificación del banco por un monto sirve para otro");
  if ((p.match(/if \(x\.usuario && !x\.fuera && !\(await soltarPrevioDeOtroMonto\(x\.idem, x\.centavos, x\.usuario\.id\)\)\) return/g) ?? []).length + (p.match(/if \(x\.usuario && !\(await soltarPrevioDeOtroMonto/g) ?? []).length !== 2) falla(G, P, 0, "retener y retenerPlataforma no miran si la verificación era por otro monto");
  // 24 dic (con S-65) · Con otra tarjeta, y al cambiar de llave: lo retenido o verificándose de antes no se queda vivo al lado del nuevo.
  pide(P, p, /return \(await C\.soltarVerificacion\(pi, k\)\)\.e === "liberada";/, "al soltar un intento, la verificación del banco sigue viva: aprobarla después retendría otra vez");
  pide(I, i, /status in \('retenido', 'accion'\) and base_idem <> \$2\s+and not exists \(select 1 from payments p where p\.stripe_payment_intent = card_attempts\.payment_intent\) and not exists \(select 1 from sponsorship_payments s where s\.pi = card_attempts\.payment_intent\) order by.{0,120}for \(const o of otras\) \{ const st = o\.pi \? \(await m\.intento\(o\.pi\)\)\?\.estado : null; if \(!st \|\| \(st !== "canceled" && st !== "failed" && !\(await m\.soltar\(o\.pi!, \{ monto: o\.monto, persona: x\.usuario!\.id \}\)\)\)\) return espera;.*insert into card_attempts/, "con otra tarjeta queda viva la retención (o la verificación) de la anterior, o se suelta la que ya respalda una compra");
  const LL = `${L}llave-servidor.ts`, ll = lee(LL);
  pide(LL, ll, /const conElBanco = .{0,400}union all select 1 from card_attempts where user_id = \$1::uuid and status not in \('no', 'soltado'\) and position\(lower\(\$2::text\) in lower\(base_idem\)\) > 0/, "se cambia la llave de un pago con un intento sin terminar: el siguiente no pregunta por él y se retiene dos veces");
  pide(LL, ll, /&& !\(await conElBanco\(c, persona, como\.no\)\)\) await c\.query\(`update action_keys set status = 'no'/, "la llave se cambia sin mirar qué hay con el banco");
  pide(I, i, /if \(!st\) return espera;/, "una retención que no se pudo mirar se da por buena");
  pide(I, i, /if \(f && f\.uid !== x\.usuario!\.id\) return espera;/, "se usa el intento de otra persona");
  // 24 dic · El contrato con Stripe compila la pasarela aparte: una pieza nueva de lib/pagos/ que no se copia lo deja sin correr.
  const K = "scripts/contrato-stripe/correr.sh", k = readFileSync(K, "utf8");
  for (const m of p.matchAll(/from "\.\/([\w-]+)"/g)) if (!k.includes(`"$RAIZ/apps/web/lib/pagos/${m[1]}.ts"`)) falla(G, K, 0, `el contrato de Stripe no copia lib/pagos/${m[1]}.ts, que la pasarela importa`);
  for (const fn of ["retener", "retenerPlataforma"]) {
    const a = p.search(new RegExp(`async ${fn}\\(x: `)), b = a < 0 ? "" : p.slice(a, p.indexOf(" async ", a + 20) + 1 || undefined), t = p.slice(a, a + 9000);
    const e = t.indexOf("await empezarIntento("), s = t.indexOf('stripe<'), k = t.indexOf("const idem = I.i.idem; x = { ...x, meta: I.i.meta }; return cerrarIntento(I.i,");
    if (a < 0 || !b || e < 0 || k < e || s < k) falla(G, P, 0, `${fn}: la llave del intento se decide antes de ir a Stripe y su resultado se anota (empezarIntento, cerrarIntento)`);
  }
  // Cada retención con la persona en la app lleva la tarjeta en su llave: sin ella no se sabe qué intentos son del mismo pago con otra tarjeta.
  let vistos = 0;
  for (const f of codigo.filter((x) => /^apps\/web\/lib\/.*\.ts$/.test(x) && !x.endsWith("pagos/pasarela.ts"))) {
    const t = lee(f);
    for (const m of t.matchAll(/pasarela\.(?:retener|retenerPlataforma)\(\{/g)) {
      const x = t.slice(m.index, m.index + 700), fin = x.search(/\}\)(?:;|\.)/), y = fin < 0 ? x : x.slice(0, fin);
      if (/fuera: true/.test(y) || /tl_intencion/.test(y)) continue;
      if (!/usuario: \{/.test(y)) { falla(G, f, 0, "una retención sin decir de quién es (usuario) no lleva la cuenta de sus intentos"); continue; }
      vistos++;
      const con = /idem: `[^`]*\$\{(?:\w+\.)?(?:pm|pmOk|p)\.slice\(-24\)\}[^`]*`/.test(y);
      if (!con) falla(G, f, 0, "una retención con la persona en la app sin la tarjeta en su llave (…-${pm.slice(-24)})");
      // 24 dic · Los intentos del mismo pago se reconocen por su llave: con el monto o la versión del precio dentro, al cambiar el precio nadie suelta lo que el banco verificaba de antes.
      for (const [, v] of (/idem: `([^`]*)`/.exec(y)?.[1] ?? "").matchAll(/\$\{([^}]*)\}/g))
        if (/(?:^|\.)(?:v|version|cents|centavos|monto|mas|total|dep|falta)$/.test(v) || (/^q\.id$|^seq$/.test(v))) falla(G, f, 0, `la llave de una retención lleva el monto o la versión de lo que se paga (${v}): al cambiar, la anterior queda viva`);
    }
  }
  if (vistos < 13) falla(G, L, 0, `solo se vieron ${vistos} retenciones con la persona en la app: la búsqueda del guardián se quedó corta`);
  for (const f of [`${L}patrocinio.ts`, `${L}patrocinio-evento.ts`]) pide(f, lee(f), /, idem = `pat-(?:negocio|evento)-\$\{\w+\}-\$\{x\.clave\}`;.{0,260}from sponsorship_payments where idem_key = \$1`, \[idem\]/, "un patrocinio ya pagado con otra tarjeta se cobraría otra vez (el libro va por la clave, sin la tarjeta)");
  // La pantalla no estrena clave tras un «no»: la clave dice de qué pago es (si no, sin respuesta y con clave nueva, se retiene dos veces).
  for (const f of codigo.filter((x) => /^apps\/web\/app\/.*\.tsx$/.test(x))) if (/(?:setDeclinada\([^)]*\)|setError\([^;{}]*\)|fallo\(r\)); clave\.current = uuid\(\)/.test(lee(f))) falla(G, f, 0, "la pantalla estrena clave tras un fallo del pago: los intentos los cuenta el servidor");
}
