// 23 dic (Hogar) · Guardián topeAntesDeTerminar: en un trabajo de Hogar, lo cobrado y lo retenido antes de terminar se compara con el tope del estado también al aprobar el presupuesto.
//   (1) la cuenta mira cada regla por separado, con lo retenido si ese estado lo cuenta, y no lleva ningún monto ni estado escrito;
//   (2) el depósito que se permite se anota en la transacción que aprueba, y solo lo escribe anotarTope; una cita aprobada antes de esta regla no se toca;
//   (3) lo que sobra se calcula contra lo que el negocio tiene ahora y se anota con la cita tomada, abierta, sin otra devolución en camino ni una disputa;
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
  if (!si(d, "coalesce(o.details#>>'{estados,neg}', ci.state)", "when o.details ? 'estados' then o.details#>>'{estados,casa}'")) falla(G, D, 0, "no mandan los estados guardados al reservar");
  if (!si(c, "x.viejo ? 0", "!x.viejo && cuentan.length > 0")) falla(G, C, 0, "una cita aprobada antes de esta regla cambia sola");
  // (2)
  if (!si(d, "if (t.viejo) return;", "set deposit_max_cents = $2::int", "permitido: t.tope ?? Math.max(total, p.deposito)")) falla(G, D, 0, "anotarTope no deja el depósito que se permite");
  for (const f of archivos.filter((x) => x !== D && /^(apps\/web|packages|services)\/.*\.(tsx?|mjs|js)$/.test(x) && existsSync(x))) if (/\bdeposit_max_cents\s*=(?!=)/.test(sinComent(f))) falla(G, f, 0, "el depósito permitido lo escribe solo anotarTope");
  // (3)
  const tiene = d.slice(d.indexOf("const TIENE"), d.indexOf("const LISTO")), listo = d.slice(d.indexOf("const LISTO"), d.indexOf("async function reglasDe(")), dev = d.slice(d.indexOf("export async function devolverExceso("), d.indexOf("export async function barrerTopes("));
  if (!si(tiene, "sum(cobro_queda(p.id)", "r.payment_id = p.id and r.status = 'failed' and r.chargeback_at is null and r.idem_key not like 'dtp-%' and (r.manual_at is not null or r.outside_at is not null)", "r.status = 'failed' and r.chargeback_at is null and r.idem_key like 'dtp-%'), 0)", "k.status in ('pending', 'done') and k.idem_key not like 'dtp-%'", "sum(d.amount_cents)", "d.status in ('lost', 'accepted')")) falla(G, D, 0, "lo que tiene el negocio no descuenta lo que ya salió o lo que le quitó el banco");
  if (!si(listo, "o.status = 'confirmed'", "r.status = 'pending' and r.manual_at is null", "d.status in ('needs_response', 'under_review')")) falla(G, D, 0, "se devuelve con la cita cerrada, otra devolución en camino o una disputa abierta");
  if (!si(dev, "txAcceso(", "o.status = 'confirmed' for update", "${LISTO}", "anotarDevolucionOperacion(c,", 'kinds: ["deposit"], por: "policy"') || dev.indexOf("for update") > dev.indexOf("${LISTO}")) falla(G, D, 0, "la devolución se anota sin la cita tomada en la misma transacción, o no sale solo del depósito");
  // (4)
  if (!si(dev, "idem: `dtp-${opId}-${o.n}`", "r.idem_key like 'dtp-%') as n")) falla(G, D, 0, "la llave no sale de las devoluciones que ya hay en el libro");
  if (!plano(B).includes('["depositoTope", async () => (await import("./deposito-tope")).barrerTopes()]') || !si(d, "${LISTO} and ${TIENE} > o.deposit_max_cents")) falla(G, B, 0, "el barrido no termina lo que se cortó");
  // (5)
  if (!/holds_count boolean not null default true/.test(readFileSync(M, "utf8"))) falla(G, M, 0, "lo retenido cuenta de fábrica");
}
