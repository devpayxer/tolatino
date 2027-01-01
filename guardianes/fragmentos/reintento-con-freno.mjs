// 24 dic (Seguridad · S-130) · Guardián reintentoConFreno: todo reintento de cobro lleva el mismo freno. Lo que la pasarela ya no deja cobrar (CAPTURA_TERMINAL) avisa al equipo una vez
// (cobrar:<cobro>), deja de reintentarse solo con esa alerta anotada y no ocupa el sitio de los demás cobros del negocio.
//   (1) quien llama a pasarela.cobrar está en la lista, con el barrido que lo reintenta: uno nuevo no entra sin su freno;  (2) al fallar, anota el código y alerta;  (3) su barrido lo excluye;  (4) una cuota del layaway avisa antes de soltarse.
// Lo carga cargarFragmentos. Al revés: pruebas/alreves/alrevesReintentoConFreno.cjs. Lo que pasa de verdad: pruebas/e2e/reintento-con-freno.cjs.
const G = "reintentoConFreno";
export const NOMBRE = G;
const L = "apps/web/lib/", CF = L + "cobro-freno.ts", DC = L + "deposito-comun.ts"; // la lista de códigos vive en deposito-comun y cobros la reexporta
// [archivo, quien cobra, el barrido que lo reintenta]
const COBRAN = [["cobros", "cobrarOperacion", "repararPagos"], ["apartados", "cobrarApartado", "repararApartados"], ["estimados", "cobrarLiquidacion", "repararEstimados"], ["mercado", "liquidarMercado", "repararMercado"], ["layaway", "liquidarCuota", "repararPlanes"], ["rentas", "liquidarDeposito", "barrerRentas"], ["propina-despues", "cobrarPropina", "barrerPropinas"]];
// Siempre negado: «not (… y ya no se cobra)».
const FRENO = /and\s+not \((?:(?!\n {6}order by)[\s\S]){0,330}?and (?:exists \(select 1 from payments p where p\.operation_id = o\.id and p\.status = 'held' and )?\$\{YA_NO_SE_COBRA\}\)|not \(o\.status in \('confirmed', 'done'\) (?:and o\.pay_mode is distinct from 'local' )?and coalesce\(p\.failure_code, ''\) = any\(\$2::text\[\]\)\s*and exists \(select 1 from money_alerts a where a\.kind = 'hold_stuck' and a\.subject_id = 'cobrar:' \|\| p\.id::text\)/;

export function reintentoConFreno({ existsSync, falla, sinComent, archivos }) {
  const fn = (t, n) => { const i = t.search(new RegExp(`(?:export )?async function ${n}\\(`)); return i < 0 ? "" : t.slice(i, t.indexOf("\n}", i)); };
  const codigos = (x) => [...(x ?? "").matchAll(/["'](\w+)["']/g)].map((m) => m[1]).sort().join(), ter = codigos(/export const CAPTURA_TERMINAL = new Set\(\[([^\]]*)\]\)/.exec(sinComent(DC))?.[1]);
  const fr = /export const YA_NO_SE_COBRA = `\(coalesce\(p\.failure_code, ''\) in \(([^)]*)\) and exists \(select 1 from money_alerts a where a\.kind = 'hold_stuck' and a\.subject_id = 'cobrar:' \|\| p\.id::text\)\)`;/.exec(existsSync(CF) ? sinComent(CF) : "");
  if (!fr) falla(G, CF, 0, "YA_NO_SE_COBRA: solo lo que la pasarela ya no deja cobrar y con su alerta anotada");
  else if (!ter || codigos(fr[1]) !== ter) falla(G, CF, 0, "los códigos del freno no son los de CAPTURA_TERMINAL");
  // (1)
  const vistos = new Map(COBRAN.map(([a]) => [`${L}${a}.ts`, 0]));
  for (const f of archivos.filter((x) => /^(apps\/web|packages|services)\/.*\.(tsx?|mjs|js)$/.test(x) && existsSync(x))) {
    const n = (sinComent(f).match(/pasarela\.cobrar\(/g) ?? []).length; if (!n) continue;
    if (!vistos.has(f)) falla(G, f, 0, "un cobro de lo retenido fuera de la lista: necesita su barrido con el freno (YA_NO_SE_COBRA) y su línea aquí");
    else if (n !== 1) falla(G, f, 0, "más de un pasarela.cobrar en el archivo: cada uno necesita su freno y su línea aquí");
  }
  for (const [a, cobra, barre] of COBRAN) {
    const f = `${L}${a}.ts`, t = existsSync(f) ? sinComent(f) : "", c = fn(t, cobra), i = c.indexOf("pasarela.cobrar("), d = c.slice(i), b = fn(t, barre);
    if (i < 0) { falla(G, f, 0, `${cobra} ya no cobra con pasarela.cobrar: poner al día la lista`); continue; }
    // (2)
    const no = d.slice(0, d.indexOf("captured_at = now()"));
    if (!/set failure_code = \$2/.test(no) || !/CAPTURA_TERMINAL\.has\([^\n]*\)[^\n]*\)\s*(?:await |\{\s*if \(!nadie\) await )(?:cob\.)?alertarNoSeCobra\(/.test(no)) falla(G, f, 0, `${cobra}: lo que la pasarela ya no deja cobrar no se anota o no avisa al equipo`);
    // (3)
    if (!FRENO.test(b)) falla(G, f, 0, `${barre} reintenta sin fin lo que la pasarela ya no deja cobrar, y tapa a los demás cobros del negocio`);
  }
  // (4) 25 dic · La alerta estaba escrita, pero la cuota se soltaba y se salía antes de llegar a ella: primero la alerta, después soltar; y a la suelta sin su alerta se la repone el barrido.
  const Y = sinComent(L + "layaway.ts"), lc = fn(Y, "liquidarCuota"), al = lc.indexOf("alertarNoSeCobra("), ce = lc.indexOf("cerrarCuotaMuerta(");
  if (al < 0 || (ce >= 0 && ce < al)) falla(G, L + "layaway.ts", 0, "liquidarCuota suelta la cuota que no se dejó cobrar antes de avisar al equipo: la alerta no sale nunca");
  // (5) La cierra quien la paga y no el barrido solo; la que falta o se cerró sola vuelve (nunca la que cerró el equipo a mano), aunque el negocio no tenga nada más.
  const cs = /const CUOTA_SIN_ALERTA = `([^`]*)`;/.exec(Y)?.[1] ?? "";
  if (!/p\.status = 'released' and p\.failure_code in \$\{CAPTURA_TERMINAL_SQL\}\s+and not exists \(select 1 from money_alerts a where a\.kind = 'hold_stuck'/.test(cs) || !/\(\{ negocio \}, CUOTA_SIN_ALERTA, \[negocio, 20\]\)\)\.rows;\s*await B\.cada\(N,[^\n]*alertarNoSeCobra\(/.test(fn(Y, "repararPlanes"))) falla(G, L + "layaway.ts", 0, "repararPlanes no repone la alerta de una cuota ya suelta que no se dejó cobrar");
  if (!/or \(z\.status = 'released' and z\.kind = 'balance' and z\.failure_code in \$\{CAPTURA_TERMINAL_SQL\}[^\n]*lp\.status in \('active', 'late'\) and y\.status in \('due', 'late'\)\)\)(?:\s+or [^\n]*)* then 'pending'/.test(fn(sinComent(L + "dinero-alertas.ts"), "cerrarAlertasResueltas"))) falla(G, L + "dinero-alertas.ts", 0, "la alerta de una cuota que no se dejó cobrar se cierra sola aunque se siga debiendo");
  if (!/order by n\.at desc, n\.id desc limit 1\), ''\) <> 'resuelta_sola'\)\s+and p\.business_id is not null and \(\$1::text is null or p\.business_id = \$1\) order by/.test(cs)) falla(G, L + "layaway.ts", 0, "la alerta de una cuota que se cerró sola antes de tiempo no vuelve, o vuelve la que el equipo cerró a mano");
  if (!/CUOTA_SIN_ALERTA, \[null, 1000\]/.test(fn(Y, "negociosConCuotaSinAlerta")) || !/\.negociosConCuotaSinAlerta\(\)/.test(fn(sinComent(L + "barrido.ts"), "negociosConRetenido"))) falla(G, L + "barrido.ts", 0, "el barrido no va al negocio que solo tiene una cuota que no se dejó cobrar y sin su alerta");
  if (!/const cerrarAlertaCuota = [^\n]*cerrarAlertaSola\("hold_stuck", `cobrar:\$\{pid\}`/.test(Y) || !/if \(hecho\?\.vivo\) await cerrarAlertaCuota\(p\.id\);/.test(lc) || !/if \(muerta\) await cerrarAlertaCuota\(muerta\);/.test(fn(Y, "pagoEnTienda"))) falla(G, L + "layaway.ts", 0, "se paga la cuota que no se dejó cobrar y la alerta del equipo se queda abierta");
  if (!/HORAS_RENOVAR\}\) and not \$\{YA_NO_SE_COBRA\}/.test(fn(sinComent(L + "rentas.ts"), "barrerRentas"))) falla(G, L + "rentas.ts", 0, "se vuelve a retener un depósito que el equipo ya resuelve a mano");
  const E = sinComent(L + "estimados.ts");
  if (!/p\.capture_target_cents is not null and not \(p\.capture_target_cents > 0 and \$\{YA_NO_SE_COBRA\}\)`/.test(fn(E, "cobrarLiquidacion"))) falla(G, L + "estimados.ts", 0, "otra retención de la misma cita vuelve a intentar la que ya no se deja cobrar");
}
