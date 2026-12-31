// 23 dic (Hogar) · Guardián topeAntesDeTerminar: en un trabajo de Hogar, lo cobrado y lo retenido antes de terminar se compara con el tope del estado también al aprobar el presupuesto.
//   (1) la cuenta mira cada regla por separado, con lo retenido si ese estado lo cuenta, y no lleva ningún monto ni estado escrito;
//   (2) el depósito que se permite se anota en la transacción que aprueba, y solo lo escribe anotarTope; una cita aprobada antes de esta regla no se toca;
//   (3) lo que sobra se calcula contra lo que el negocio tiene ahora y se anota con la cita tomada, abierta, sin otra devolución en camino ni una disputa;
//   (6) aprobar el presupuesto o «Algo más» usa esa cuenta: lo retenido se toma antes que la cita, la pantalla tiene que haber dicho las mismas cifras, lo que se cambia queda marcado en la misma
//       transacción y se suelta después; la renovación de los 7 días espera el candado de la cita; y toda cita de Hogar guarda sus estados al nacer;
//   (4) la llave sale del libro (dos a la vez chocan y sale una) y el barrido termina lo cortado;  (5) lo retenido cuenta de fábrica.
// Al revés: pruebas/alreves/alrevesTopeAntes.cjs. Lo que pasa de verdad: pruebas/e2e/deposito-tope.cjs y deposito-tope-cuenta.cjs.
const G = "topeAntesDeTerminar";
export const NOMBRE = G;
const C = "apps/web/lib/deposito-tope-comun.ts", D = "apps/web/lib/deposito-tope.ts", B = "apps/web/lib/barrido.ts", M = "packages/db/migrations/0835_tope_antes_de_terminar.sql";

export function topeAntesDeTerminar({ existsSync, readFileSync, falla, sinComent, archivos }) {
  for (const f of [C, D, B, M]) if (!existsSync(f)) return falla(G, f, 0, "falta un archivo del tope antes de terminar");
  const plano = (f) => sinComent(f).replace(/\s+/g, " "), c = plano(C), d = plano(D), si = (t, ...p) => p.every((x) => t.includes(x));
  // (1)
  if (!si(c, "x.reglas.filter((r) => T > r.over)", "Math.floor((T * r.num) / r.den)", "tocan.filter((r) => r.cuenta).map((r) => Math.max(0, r.max - queda - M))", "Math.min(quiere, ...cuentan)", "cuentan.length > 0 && R > cabe")) falla(G, C, 0, "la cuenta no aplica cada regla al depósito y a lo retenido");
  if (/\b\d{4,}\b|["'`][A-Z]{2}["'`]/.test(c)) falla(G, C, 0, "un monto o un estado escrito en el código: el tope es un dato (deposit_rules)");
  if (!si(d, 'if (!o || o.rubro !== "hogar") return [];', 'return L.some((r) => !r) ? "cero"', "r.on && !!e && r.scope === e", "r.holds_count as cuenta")) falla(G, D, 0, "las reglas no salen de deposit_rules, o un estado sin la suya deja retener");
  if (!si(d, "coalesce(o.details#>>'{estados,neg}', estado_negocio(b.id), ci.state)", "when o.details ? 'estados' then o.details#>>'{estados,casa}'")) falla(G, D, 0, "no mandan los estados guardados al reservar");
  if (!si(c, "x.viejo ? 0", "!x.viejo && cuentan.length > 0")) falla(G, C, 0, "una cita aprobada antes de esta regla cambia sola");
  // (2)
  if (!si(d, "if (t.viejo) return;", "set deposit_max_cents = $2::int", "permitido: t.tope ?? Math.max(total, p.deposito)")) falla(G, D, 0, "anotarTope no deja el depósito que se permite");
  for (const f of archivos.filter((x) => x !== D && /^(apps\/web|packages|services)\/.*\.(tsx?|mjs|js)$/.test(x) && existsSync(x))) if (/\bdeposit_max_cents\s*=(?!=)/.test(sinComent(f))) falla(G, f, 0, "el depósito permitido lo escribe solo anotarTope");
  // (3)
  const tiene = d.slice(d.indexOf("const TIENE"), d.indexOf("const LISTO")), listo = d.slice(d.indexOf("const LISTO"), d.indexOf("async function reglasDe(")), dev = d.slice(d.indexOf("export async function devolverExceso("), d.indexOf("export async function barrerTopes("));
  if (!si(tiene, "sum(cobro_queda(p.id)", "r.payment_id = p.id and r.status = 'failed' and r.chargeback_at is null and r.idem_key not like 'dtp-%' and (r.manual_at is not null or r.outside_at is not null)", "r.status = 'failed' and r.chargeback_at is null and r.idem_key like 'dtp-%'), 0)", "k.status in ('pending', 'done') and k.idem_key not like 'dtp-%'") || /disputes/.test(tiene)) falla(G, D, 0, "lo que tiene el negocio no descuenta lo que ya salió o lo que le quitó el banco");
  if (!si(listo, "o.status = 'confirmed'", "r.status = 'pending' and r.manual_at is null", "d.status in ('needs_response', 'under_review')")) falla(G, D, 0, "se devuelve con la cita cerrada, otra devolución en camino o una disputa abierta");
  if (!si(dev, "txAcceso(", "o.status = 'confirmed' for update", "${LISTO}", "anotarDevolucionOperacion(c,", 'kinds: ["deposit"], por: "policy"') || dev.indexOf("for update") > dev.indexOf("${LISTO}")) falla(G, D, 0, "la devolución se anota sin la cita tomada en la misma transacción, o no sale solo del depósito");
  // (4)
  if (!si(dev, "idem: `dtp-${opId}-${o.n}`", "r.idem_key like 'dtp-%') as n")) falla(G, D, 0, "la llave no sale de las devoluciones que ya hay en el libro");
  if (!plano(B).includes('["depositoTope", async () => (await import("./deposito-tope")).barrerTopes()]') || !si(d, "${LISTO} and ${TIENE} > o.deposit_max_cents")) falla(G, B, 0, "el barrido no termina lo que se cortó");
  // (5)
  if (!/holds_count boolean not null default true/.test(readFileSync(M, "utf8"))) falla(G, M, 0, "lo retenido cuenta de fábrica");
  // (6)
  const E = "apps/web/lib/estimados.ts", R = "apps/web/lib/renovar-retencion.ts", P1 = "apps/web/app/(app)/cita/[num]/EstimadoCliente.tsx", P2 = "apps/web/app/panel/Estimado.tsx";
  for (const f of [E, R, P1, P2]) if (!existsSync(f)) return falla(G, f, 0, "falta un archivo de quien aprueba");
  const e = plano(E), r = plano(R), de = (t, a, b) => { const i = t.indexOf(a); return i < 0 ? "" : t.slice(i, t.indexOf(b, i + 1) < 0 ? undefined : t.indexOf(b, i + 1)); };
  if (!si(e, 'o.det?.rubro === "hogar" && o.status === "confirmed" ? await topeDeCita(c, o.id) : null', "alAprobar({ total: conEl, hoy: mas0.retiene, tarjeta, tope })", "(p.soltando ? 0")) falla(G, E, 0, "la cuenta de la cita no lleva el tope, o dice soltado lo que la pasarela no soltó");
  if (!si(e, "if (t.suelta) await marcarSoltadas(c, ids, t.suelta); await anotarTope(c, o.id, await topeAlAprobar(c, o.id, total));", "(v.persona ?? -1) === t.persona && (v.vuelve ?? -1) === t.vuelve && (v.suelta ?? -1) === t.suelta")) falla(G, E, 0, "al aprobar no queda marcado y anotado todo, o la pantalla no tuvo que decir lo mismo");
  for (const [n, visto] of [["decidirEstimado", "!topeVisto(t, vio)"], ["decidirExtra", "!topeVisto(mas.tope, vio)) return OTRO_NUMERO;"]]) {
    const x = de(e, `export async function ${n}(`, "export async function "), i = ["await tomarRetenidas(c, biz, numero)", "await abrirEstimado(c, biz, numero, userId)", visto, "await retenerFalta(c, o,", "await anotarAlAprobar(c, o, vivas,", "await cumplirTope(hogar)"].map((t) => x.indexOf(t));
    if (i.some((k, j) => k < 0 || (j && k < i[j - 1]))) falla(G, E, 0, `${n} no sigue el orden: tomar lo retenido, tomar la cita, comparar con la pantalla, retener, marcar y anotar, y después soltar`);
  }
  // Lo que se dice y lo que se hace salen de la misma cuenta, de punta a punta.
  const co = plano("apps/web/lib/deposito-tope-comun.ts"), dc = plano("apps/web/lib/deposito-comun.ts");
  if (!si(e, "const mas = mas0 && ta?.toca ? { sube: mas0.sube, retiene: ta.retener, tope: ta } : mas0;", "tope: st.tope }), falta = t.retener;", "vio.retiene !== falta")) falla(G, E, 0, "se retiene o se enseña lo de siempre y no lo que deja el tope");
  if (!si(e, 'o.det?.rubro === "hogar" && o.status === "confirmed" ? await cuentaDeCita(c, o) : null, tarjeta = cu ? cu.on && !!cu.cuenta :', "{ if (falta <= 0) return { ok: true, pi: null }; const t = await cuentaDeCita(c, o);", "if (t.toca && t.retener > 0 && !pi) throw new Error(")) falla(G, E, 0, "la cuenta que dice si se puede retener no es la que retiene, o se suelta lo de antes sin haber retenido lo nuevo");
  if (!si(co, 'if (p.reglas !== "cero" && t.tope === null) return igual;', "const MIN_TARJETA = 50;", "retener = cabe < MIN_TARJETA ? 0 : cabe;")) falla(G, "apps/web/lib/deposito-tope-comun.ts", 0, "un estado sin regla retiene todo, o se pide al banco un cargo que nunca acepta");
  if (!si(d, 'return reglas !== "cero" && !reglas.length ? null : { reglas, ...(await puesto(c, opId)) };', "p.kind in ('estimate', 'extra') and p.status in ('captured', 'partially_refunded')), 0))::int as persona")) falla(G, D, 0, "un estado sin regla sale como si no fuera de Hogar, o lo que ya se cobró de una retención no cuenta");
  if (!si(dc, "jsonb_build_object('estados', jsonb_build_object('neg', estado_negocio(o.business_id), 'casa', (select coalesce(a.state, estado_de_zip(a.zip))", "and o.details->>'rubro' = 'hogar' and not o.details ? 'estados'`, [opId]);")) falla(G, "apps/web/lib/deposito-comun.ts", 0, "anotarEstados no guarda el estado del negocio y el de la casa");
  const marca = de(d, "export async function marcarSoltadas(", "type Pasada"), pasada = de(d, "async function soltarPasada(", "export async function cumplirTope("), barre = d.slice(d.indexOf("export async function barrerTopes("));
  if (!si(marca, "failure_code = 'soltar'", "and p.status = 'held'", "L.length !== ids.length", "!== monto) throw new Error(") || !si(pasada, "await soltarSuelta(p.pi,", 'pago: p.id, luego: "sigue"', 'if (r.e === "liberada")') || !si(barre, "(PASADAS, [null])", "soltarPasada)") || !si(d, "and ($1::bigint is null or p.operation_id = $1::bigint) order by p.updated_at, p.id limit 50`")) falla(G, D, 0, "lo que se cambia no queda marcado entero, no se suelta por soltarSuelta o el barrido no insiste");
  if (!si(d, "hashtext('cita:' || $1)", "order by p.id for no key update of p")) falla(G, D, 0, "lo retenido no se toma con el candado de la cita y en orden");
  for (const n of ["cerrarNueva", "cerrarSin"]) { const x = de(r, `async function ${n}(`, "async function "), i = x.indexOf("await tomarCita(c, x);"); if (i < 0 || x.indexOf("cierreFijado(c, x)") < i) falla(G, R, 0, `${n} no toma la cita antes que nada`); }
  if (!si(r, "if (x.kind === \"estimado\") await c.query(`select pg_advisory_xact_lock(hashtext('cita:' || $1))`, [x.negocio]);")) falla(G, R, 0, "la renovación de una cita no espera su candado");
  for (const f of [P1, P2]) if (!si(plano(f), "alAprobar({", "dichoTope(", "seDice(")) falla(G, f, 0, "la pantalla no dice lo que se retiene con el tope y lo que queda en persona");
  // El aviso del máximo se pinta antes de aprobar: en la hoja de siempre, y en la nueva (cliente.limpio) en la cuenta y en la confirmación.
  const PL = "apps/web/app/(app)/cita/[num]/limpio/Estimado.tsx";
  if (!si(plano(P1), '{seDice(selT) && <div data-screen-label="Cita · el máximo del estado"', "{topeL(selT)}</div>}")) falla(G, P1, 0, "la hoja del estimado no dice el máximo del estado antes de aprobar");
  if (!existsSync(PL) || !si(plano(PL), '{seDice(p.selT) && <p data-screen-label="Cita · el máximo del estado" className="ci-nota">{p.topeL(p.selT)}</p>}', '${seDice(p.selT) ? ` ${p.topeL(p.selT)}` : ""}')) falla(G, PL, 0, "la hoja nueva del estimado no dice el máximo del estado antes de aprobar");
  for (const f of archivos.filter((x) => /^apps\/web\/lib\/[^/]+\.ts$/.test(x) && existsSync(x))) { const t = sinComent(f);
    if (/insert into operations \(number, kind[\s\S]{0,900}?'appointment'/.test(t) && /\brubro: "hogar"|const rubro\b|\brubro, sms/.test(t) && !/await anotarEstados\(c, /.test(t)) falla(G, f, 0, "una cita de Hogar nace sin guardar sus estados (anotarEstados)"); }
}
