// 24 dic (Seguridad · S-95) · Guardián unaSolaCuentaDeLoDevuelto: cuánto queda por devolver de un cobro lo dice UNA función (cobro_devuelto, cobro_queda y cobro_en_duda, 0612; en la app,
// lib/cobro-queda.ts).
//   (1) nadie junta por su cuenta lo devuelto del cobro (refunded_cents) con la suma de las devoluciones en camino, ni en una consulta ni en TypeScript;
//   (2) las tres funciones son las de la 0612 y ninguna migración posterior las afloja;
//   (3) quien anota una devolución pregunta con el cobro ya tomado y, en duda, no manda;
//   (4) lo que se fija una vez (la sobra al cerrar, la rebaja) no se fija en duda, y el barrido lo termina;
//   (5) lo que no puede salir ahora queda como deuda, y lo que nadie puede saber solo llega al equipo.
// Lo carga cargarFragmentos. Al revés: pruebas/alreves/alrevesUnaSolaCuentaDeLoDevuelto.cjs. Lo que pasa de verdad: pruebas/e2e/devolver-lo-justo.cjs.
const G = "unaSolaCuentaDeLoDevuelto";
export const NOMBRE = G;
const L = "apps/web/lib/", M = "packages/db/migrations/0612_lo_que_queda.sql", C = L + "cobros.ts";
// Enseña las dos cifras por separado (no las resta): «devuelto» y «en camino».
const APARTE = new Set([L + "como-se-pago.ts"]);
export function unaSolaCuentaDeLoDevuelto({ existsSync, falla, sinComent, archivos, readFileSync }) {
  const usa = [C, L + "ayuda-acuerdo.ts", L + "deposito-sobra.ts", L + "devolucion-sola.ts", L + "cobro-queda.ts", L + "cobro-queda-alertas.ts", L + "barrido.ts", L + "pedido-cancelar.ts", L + "encargo-no-entregado.ts", L + "mercado.ts", L + "ayuda-cita.ts"];
  for (const f of [M, ...usa]) if (!existsSync(f)) return falla(G, f, 0, "falta un archivo de la cuenta de lo devuelto");
  const t = Object.fromEntries(usa.map((f) => [f, sinComent(f)])), sqlDe = (f) => readFileSync(f, "utf8").replace(/--[^\n]*/g, "");
  const junta = (x, f) => {
    for (const m of x.matchAll(/sum\((?:\w+\.)?amount_cents\)[^`;]{0,200}?status = 'pending'/g))
      if (/refunded_cents|\bref\b/.test(x.slice(Math.max(0, m.index - 260), m.index + m[0].length + 160))) falla(G, f, x.slice(0, m.index).split("\n").length, "junta lo devuelto con lo que va en camino por su cuenta: usa cobro_devuelto, cobro_queda o quedaDe");
    for (const m of x.matchAll(/\b(?:ref|refunded|devuelto)\b\s*[-+]\s*(?:\w+\.)?pend\w*\b|\bpend\w*\b\s*[-+]\s*(?:\w+\.)?(?:ref|refunded|devuelto)\b/g)) falla(G, f, x.slice(0, m.index).split("\n").length, "junta lo devuelto con lo que va en camino por su cuenta: usa cobro_devuelto, cobro_queda o quedaDe");
  };
  // (1)
  for (const f of archivos.filter((x) => /^(apps\/web|services|packages\/(?!db))\/.*\.(tsx?|mjs|js)$/.test(x) && existsSync(x) && !APARTE.has(x))) { const x = readFileSync(f, "utf8"); if (/'pending'|pend/.test(x)) junta(sinComent(f), f); }
  const mig = archivos.filter((x) => /^packages\/db\/migrations\/\d{4}_.*\.sql$/.test(x) && existsSync(x) && x > M).sort();
  for (const f of mig) junta(sqlDe(f), f);
  // (2)
  const ultima = (n) => [M, ...mig].filter((f) => new RegExp(`function ${n}\\(`).test(sqlDe(f)) && new RegExp(`create or replace function ${n}\\(`).test(sqlDe(f))).at(-1) ?? M;
  const cuerpo = (n) => { const f = ultima(n), x = sqlDe(f).replace(/\s+/g, " "), i = x.indexOf(`create or replace function ${n}(`); return [f, i < 0 ? "" : x.slice(i, x.indexOf("$$;", i))]; };
  const pide = (n, re, q) => { const [f, x] = cuerpo(n); if (!re.test(x)) falla(G, f, 0, `${n}: ${q}`); };
  pide("cobro_devuelto", /select \(greatest\(coalesce\(p\.refunded_cents, 0\), coalesce\(sum\(r\.amount_cents\) filter \(where r\.status = 'done'\), 0\)\) \+ coalesce\(sum\(r\.amount_cents\) filter \(where r\.status = 'pending'\), 0\)\)::integer/, "lo que ya volvió y lo que va de vuelta");
  pide("cobro_queda", /select greatest\(0, p\.amount_cents - cobro_devuelto\(p\.id\) - cobro_al_banco\(p\.id\)\)::integer/, "lo cobrado menos cobro_devuelto y lo que devolvió el banco (0617), nunca menos de cero");
  pide("cobro_en_duda", /then 'camino' else 'mano' end .*r\.status = 'pending' and \(r\.sent_at is not null or r\.manual_at is not null\) left join lateral \(.*a\.subject_id = 'mano:' \|\| r\.id\) m on true where p\.id = p_pago and p\.refunded_cents < p\.amount_cents and case when m\.ult = 'resuelta' then false when m\.ult is not null then true else r\.amount_cents <= x\.sin_cerrar end having count\(\*\) > 0/, "la duda se dice entera");
  pide("cobro_tope_equipo", /case when cobro_en_duda\(p\.id\) = 'mano' then greatest\(0, p\.amount_cents - greatest\(p\.refunded_cents, .*else cobro_queda\(p\.id\) end/, "solo con una resuelta a mano el equipo tiene otro tope");
  pide("cita_sobra", /case when bool_or\(cobro_en_duda\(p\.id\) is not null\) then null else/, "en duda la sobra no se fija");
  pide("operations_sobra", /if new\.surplus_cents is null then new\.details := new\.details \|\| '\{"sobraEspera": true\}'::jsonb; end if;/, "la que no se fija queda esperando");
  pide("cita_sobra_fijar", /perform acceso_exigir_sistema\('cita_sobra_fijar'\);.*from payments where operation_id = p_op order by id for update;.*from operations where id = p_op for update;.*v := cita_sobra\(p_op, o\.total_cents\);/, "la fija el sistema, con los cobros tomados antes que la cita");
  // (3)
  const fn = (f, n) => { const i = t[f].search(new RegExp(`(?:export )?async function ${n}\\(`)); return i < 0 ? "" : t[f].slice(i, t[f].indexOf("\n}", i)); };
  const orden = (x, ...p) => { let i = -1; for (const y of p) { i = x.indexOf(y, i + 1); if (i < 0) return false; } return true; };
  if (!orden(fn(C, "anotarDevolucionPago"), "for update`", "await quedaDe(c, p0.id)", 'q0.duda === "mano" && x.por === "admin"', "else if (q0.duda) return { ok: false", "insert into refunds")) falla(G, C, 0, "anotarDevolucionPago pregunta con el cobro tomado y, en duda, no anota nada");
  for (const n of ["devolverOperacion", "anotarDevolucionOperacion"]) if (!/if \(falta > libre && duda\) return \{ ok: false, msg: msgDuda\(duda\) \};/.test(fn(C, n))) falla(G, C, 0, `${n}: en duda dice que espere, no un tope`);
  if (!/p\.mia \|\| p\.duda\) continue;/.test(t[L + "devolucion-sola.ts"]) || !/p\.st === "held" \|\| p\.espera \|\| p\.duda\)/.test(t[L + "devolucion-sola.ts"])) falla(G, L + "devolucion-sola.ts", 0, "una deuda en duda ni manda ni se da por saldada");
  if (!/if \(d\.keep > 0 && P\.some\(\(p\) => p\.espera \|\| p\.duda\)\) return;/.test(t[L + "devolucion-sola.ts"]) || !/if \(r\.duda && queda > 0\) break;/.test(t[L + "mercado.ts"])) falla(G, L + "devolucion-sola.ts", 0, "lo que se queda el negocio se cuenta una sola vez");
  if (!/!r\.duda && falta > 0/.test(t[L + "mercado.ts"])) falla(G, L + "mercado.ts", 0, "Mercados espera a que se sepa cuánto queda");
  if (!/if \(p\.duda === "camino"[^\n]*return no\(EN_DUDA/.test(t[L + "encargo-no-entregado.ts"]) || !/\|\| p\.duda \|\| p\.cobrado - p\.devuelto <= 0/.test(t[L + "encargo-no-entregado.ts"])) falla(G, L + "encargo-no-entregado.ts", 0, "lo no entregado no se cierra con una cuenta en duda");
  if ((t[L + "ayuda-cita.ts"].match(/if \(p\?\.duda && [^\n]*msgDuda\(p\.duda\)/g) ?? []).length !== 2) falla(G, L + "ayuda-cita.ts", 0, "la Ayuda no acepta ni responde un monto en duda");
  if (!orden(fn(C, "devolverAlCancelar"), "if (q.duda) {", "await deber();", "const r = await devolverPago(")) falla(G, C, 0, "en duda, cancelar no manda nada: lo deja como deuda");
  // (4)
  if (!/not exists \(select 1 from payments p where p\.operation_id = o\.id and p\.kind in \('deposit', 'estimate', 'extra'\) and cobro_en_duda\(p\.id\) is not null\)/.test(fn(L + "ayuda-acuerdo.ts", "aplicarRebaja"))) falla(G, L + "ayuda-acuerdo.ts", 0, "la rebaja no se aplica en duda");
  if (!/details \? 'sobraEspera'/.test(fn(L + "deposito-sobra.ts", "barrerSobras")) || !/select cita_sobra_fijar\(/.test(fn(L + "deposito-sobra.ts", "barrerSobras"))) falla(G, L + "deposito-sobra.ts", 0, "el barrido fija la sobra que esperaba");
  // (5)
  if (!/if \(!f && q\.camino\) \{\s*await deber\(\);/.test(fn(C, "devolverAlCancelar")) || !/if \(pg\?\.espera\) await deberResto\(/.test(t[L + "pedido-cancelar.ts"])) falla(G, C, 0, "lo que no puede salir ahora queda como deuda");
  if (!/\["cuentasDeCobro", async \(\) => \(await import\("\.\/cobro-queda-alertas"\)\)\.revisarCuentas\(\)\]/.test(t[L + "barrido.ts"])) falla(G, L + "barrido.ts", 0, "el barrido avisa al equipo de la cuenta que no se aclara");
  if (/devolverPago|devolverOperacion|anotarDevolucion|ejecutarDevolucion/.test(t[L + "cobro-queda-alertas.ts"])) falla(G, L + "cobro-queda-alertas.ts", 0, "la revisión solo avisa: no devuelve nada");
}
