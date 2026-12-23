// 23 dic (Hogar) · Guardián topeAntesDeTerminar: en un trabajo de Hogar, lo cobrado y lo retenido antes de terminar se compara con el tope del estado también al aprobar el presupuesto.
//   (1) la cuenta mira cada regla por separado, con lo retenido si ese estado lo cuenta, y no lleva ningún monto ni estado escrito;
//   (2) lo que hay que devolver se anota en la transacción que aprueba, y solo lo escribe anotarTope;
//   (3) se devuelve por devolverOperacion, solo del depósito, con la cita abierta, esperando otra devolución en camino o una disputa, sin pasar de lo que queda;
//   (4) la llave sale del libro (dos a la vez chocan y sale una) y el barrido termina lo cortado;  (5) lo retenido cuenta de fábrica.
// Al revés: pruebas/alreves/alrevesTopeAntes.cjs. Lo que pasa de verdad: pruebas/e2e/deposito-tope.cjs y deposito-tope-cuenta.cjs.
const G = "topeAntesDeTerminar";
export const NOMBRE = G;
const C = "apps/web/lib/deposito-tope-comun.ts", D = "apps/web/lib/deposito-tope.ts", B = "apps/web/lib/barrido.ts", M = "packages/db/migrations/0835_tope_antes_de_terminar.sql";

export function topeAntesDeTerminar({ existsSync, readFileSync, falla, sinComent, archivos }) {
  for (const f of [C, D, B, M]) if (!existsSync(f)) return falla(G, f, 0, "falta un archivo del tope antes de terminar");
  const plano = (f) => sinComent(f).replace(/\s+/g, " "), c = plano(C), d = plano(D), si = (t, ...p) => p.every((x) => t.includes(x));
  // (1)
  if (!si(c, "x.reglas.filter((r) => T > r.over)", "Math.floor((T * r.num) / r.den)", "tocan.filter((r) => r.cuenta).map((r) => Math.max(0, r.max - queda))", "Math.min(quiere, ...cuentan)", "cuentan.length > 0 && R > cabe")) falla(G, C, 0, "la cuenta no aplica cada regla al depósito y a lo retenido");
  if (/\b\d{4,}\b|["'`][A-Z]{2}["'`]/.test(c)) falla(G, C, 0, "un monto o un estado escrito en el código: el tope es un dato (deposit_rules)");
  if (!si(d, 'if (!o || o.rubro !== "hogar") return [];', 'return L.some((r) => !r) ? "cero"', "r.on && !!e && r.scope === e", "r.holds_count as cuenta")) falla(G, D, 0, "las reglas no salen de deposit_rules, o un estado sin la suya deja retener");
  // (2)
  if (!si(d, "cap_excess_cents = coalesce(cap_excess_cents, 0) + $2::int")) falla(G, D, 0, "anotarTope no acumula lo que hay que devolver");
  for (const f of archivos.filter((x) => x !== D && /^(apps\/web|packages|services)\/.*\.(tsx?|mjs|js)$/.test(x) && existsSync(x))) if (/\bcap_excess_cents\s*=(?!=)/.test(sinComent(f))) falla(G, f, 0, "lo que pasa del tope lo escribe solo anotarTope");
  // (3)
  const listo = d.slice(d.indexOf("const LISTO"), d.indexOf("async function reglasDe("));
  if (!si(listo, "o.status = 'confirmed'", "r.status = 'pending'", "d.status in ('needs_response', 'under_review')", "${DEBE} > 0")) falla(G, D, 0, "se devuelve con la cita cerrada, otra devolución en camino o una disputa abierta");
  if (!(/least\( coalesce\(o\.cap_excess_cents, 0\) - coalesce\(\(select sum\(r\.amount_cents\)[^;]*? 'dtp-'[^;]*?sum\(p\.amount_cents - p\.refunded_cents\)[^;]*?- coalesce\(\(select sum\(d\.amount_cents\)[^;]*?'lost', 'accepted'/).test(d)) falla(G, D, 0, "lo que falta no descuenta lo que ya salió o lo que devolvió el banco");
  if (!si(d, 'kinds: ["deposit"], por: "policy"') || (d.match(/\$\{LISTO\}/g) ?? []).length !== 2) falla(G, D, 0, "el exceso sale solo del depósito y solo cuando está listo");
  // (4)
  if (!si(d, "idem: `dtp-${opId}-${o.n}`", "r.idem_key like 'dtp-' || o.id::text || '-%') as n")) falla(G, D, 0, "la llave no sale de las devoluciones que ya hay en el libro");
  if (!plano(B).includes('["depositoTope", async () => (await import("./deposito-tope")).barrerTopes()]')) falla(G, B, 0, "el barrido no termina lo que se cortó");
  // (5)
  if (!/holds_count boolean not null default true/.test(readFileSync(M, "utf8"))) falla(G, M, 0, "lo retenido cuenta de fábrica");
}
