/* FRAGMENTO para guardianes/run.mjs (lo integra Fable, único dueño de run.mjs: plan alcohol §13). Encargo 9al-3 (decisión BQ, plan alcohol §5 y §9.1 #9, #5).
   Va dentro del objeto de guardianes como un método más; usa readFileSync, falla y ultimaFn de run.mjs. Mientras no esté integrado, este archivo no lo
   corre nadie: guardianes/run.mjs no lo importa (pruebas/alreves/alrevesAlcoholDinero.cjs lo integra en una COPIA del repo para probarse solo).

   alcoholDinero · Un pedido con alcohol se cobra A NOMBRE DEL NEGOCIO (Stripe on_behalf_of = su cuenta conectada, la misma del destino) y todo lo demás
   sigue como siempre, byte a byte. Afirma:
   (1) pasarela.retener y pasarela.cobrarFuera mandan on_behalf_of solo con aNombreDe («obo ?? undefined»: sin él el formulario no lo manda), solo si es la
       MISMA cuenta que el destino (vendedor), con su propia llave (un intento o una verificación de un vendedor nunca se reusa para otro), y el simulador
       lo guarda (sim_intents.on_behalf_of) en los dos;
   (2) retenerPedido decide el vendedor (stripe_accounts del negocio, no la cuenta que trae el llamador) con alcohol y lo pasa como aNombreDe; registrarRetencion
       lo anota en payments.stripe_on_behalf_of con lo que contestó la pasarela;
   (3) la renovación de una retención lo hereda de la vieja (vendedorDelPago → aNombreDe) y cerrarNueva lo anota en la fila nueva;
   (4) la base: la última payments_alcohol_obo exige el vendedor con alcohol (obo_falta), lo prohíbe sin alcohol (obo_sin_alcohol) y no deja cambiarlo
       (obo_cambia); el disparador es diferido y ninguna migración posterior lo quita. */
export const alcoholDinero = ({ readFileSync, falla, ultimaFn, readdirSync }) => {
  const G = "alcoholDinero";
  const PAS = "apps/web/lib/pagos/pasarela.ts", COB = "apps/web/lib/cobros.ts", REN = "apps/web/lib/renovar-retencion.ts";
  const MIG = "packages/db/migrations/0441_alcohol_dinero.sql";
  // El cuerpo de una función o método: desde su firma hasta la siguiente función o método del mismo nivel.
  const cuerpo = (t, firma, fin) => { const i = t.indexOf(firma); if (i < 0) return null; const j = t.indexOf(fin, i + firma.length); return t.slice(i, j < 0 ? undefined : j); };
  // (1) La pasarela
  const pas = readFileSync(PAS, "utf8");
  if (!/^type InRetener = \{[^\n]*\baNombreDe\?: string \| null \};$/m.test(pas)) falla(G, PAS, 0, "InRetener lleva aNombreDe (el vendedor de un pedido con alcohol)");
  if (!pas.includes('const vendedor = (aNombreDe: string | null | undefined, destino: string): string | null | "malo" => (aNombreDe == null ? null : ACCT.test(aNombreDe) && aNombreDe === destino ? aNombreDe : "malo");'))
    falla(G, PAS, 0, "vendedor: on_behalf_of solo si es la MISMA cuenta que el destino (Stripe lo pide así con tarjeta)");
  for (const [nombre, firma, fin, insert] of [
    ["retener", "  async retener(x: InRetener): Promise<Retencion> {", "\n  async retenerPlataforma(", "insert into sim_intents (id, amount_cents, fee_cents, destination, status, card, on_behalf_of, metadata) values ($1, $2, $3, $4, $5, $6, $8, $7::jsonb)`,\n        [id, x.centavos, x.comision, x.destino, r ? \"failed\" : pide ? \"requires_action\" : \"requires_capture\", x.pm, JSON.stringify(x.meta), obo]);"],
    ["cobrarFuera", "  async cobrarFuera(", "\n  async cobrar(", "insert into sim_intents (id, amount_cents, fee_cents, destination, status, captured_cents, card, capture_method, on_behalf_of, metadata) values ($1, $2, $3, $4, $5, $6, $7, 'automatic', $9, $8::jsonb)`,\n        [id, x.centavos, x.comision, x.destino, r ? \"failed\" : pide ? \"requires_action\" : \"succeeded\", r || pide ? 0 : x.centavos, x.pm, JSON.stringify(x.meta), obo]);"],
  ]) {
    const f = cuerpo(pas, firma, fin);
    if (!f) { falla(G, PAS, 0, `no encontré pasarela.${nombre}`); continue; }
    if (!f.includes("const obo = vendedor(x.aNombreDe, x.destino);") || !f.includes('if (obo === "malo") return { ok: false, codigo: "a_nombre_de", mensaje: A_NOMBRE_DE_MAL };'))
      falla(G, PAS, 0, `pasarela.${nombre}: decide el vendedor con vendedor() y no manda nada con otra cuenta`);
    const iL = f.indexOf("if (obo) x = { ...x, idem: llaveDeVendedor(x.idem, obo) };"), iU = Math.min(...["this.verificacionPrevia(", "const modo = modoDe(x.destino);"].map((k) => (f.indexOf(k) < 0 ? Infinity : f.indexOf(k))));
    if (iL < 0 || iL > iU) falla(G, PAS, 0, `pasarela.${nombre}: un vendedor es otro cobro, con su propia llave (antes de buscar el intento o la verificación)`);
    if ((f.match(/on_behalf_of: obo \?\? undefined,/g) ?? []).length !== 1 || /on_behalf_of: (?!obo \?\? undefined,)/.test(f))
      falla(G, PAS, 0, `pasarela.${nombre}: manda on_behalf_of solo con vendedor («obo ?? undefined»; sin alcohol, lo de siempre byte a byte)`);
    if (!f.includes(insert)) falla(G, PAS, 0, `pasarela.${nombre}: el simulador guarda on_behalf_of como Stripe`);
  }
  const LLAVE = "const llaveDeVendedor = (idem: string, obo: string | null) => (obo ? `${idem}-a-${obo}` : idem);";
  if (!pas.includes(LLAVE)) falla(G, PAS, 0, "llaveDeVendedor: con vendedor, otra llave; sin él, la de siempre");
  // (2) retenerPedido y registrarRetencion
  const cob = readFileSync(COB, "utf8");
  const rp = cuerpo(cob, "export async function retenerPedido(", "\nexport async function registrarRetencion(") ?? "";
  if (!rp.includes("const aNombreDe = x.alcohol === true ? await vendedorDelNegocio(c, x.negocio) : null;") || !rp.includes("if (x.alcohol === true && aNombreDe !== x.cuenta) return { ok: false, codigo: \"a_nombre_de\""))
    falla(G, COB, 0, "retenerPedido: con alcohol el vendedor es la cuenta de cobro del negocio (stripe_accounts), no la que trae el llamador");
  if (!rp.includes("...(aNombreDe ? { aNombreDe } : {}), usuario: { id: x.userId, negocio: x.negocio } });") || !rp.includes("return { ...r, comision: fee, servicio, ...(r.ok && aNombreDe ? { aNombreDe } : {}) };"))
    falla(G, COB, 0, "retenerPedido: con alcohol pasa aNombreDe a la pasarela (on_behalf_of) y lo devuelve para anotarlo");
  if (!rp.includes("const base = llaveDeVendedor(`ord-${x.clave}-${x.pm.slice(-24)}`, aNombreDe);")) falla(G, COB, 0, "retenerPedido: la verificación de antes se busca con la llave del vendedor");
  if (!/from stripe_accounts where business_id = \$1 and charges_enabled`/.test(cob)) falla(G, COB, 0, "vendedorDelNegocio: la cuenta del negocio que puede cobrar");
  if (!cob.includes(LLAVE)) falla(G, COB, 0, "llaveDeVendedor: cobros.ts usa LA MISMA forma de llave que la pasarela");
  const rr = cuerpo(cob, "export async function registrarRetencion(", "\n}") ?? "";
  if (!rr.includes("service_cents, stripe_on_behalf_of, card_fingerprint)") || !rr.includes("$14, $15, $13)`") || !rr.includes("x.r.aNombreDe ?? null]);")) falla(G, COB, 0, "registrarRetencion: anota payments.stripe_on_behalf_of con lo que contestó la pasarela");
  // (3) La renovación hereda
  const ren = readFileSync(REN, "utf8");
  const rv = cuerpo(ren, "export async function renovarRetencion(", "\nexport async function resolverRenovacion(") ?? "";
  if (!rv.includes("const aNombreDe = await vendedorDelPago(x.pago);") || !rv.includes("idem: x.idem, ...(aNombreDe ? { aNombreDe } : {}), meta: { ...x.meta, renews: x.pi,"))
    falla(G, REN, 0, "renovarRetencion: la renovación hereda el vendedor de la retención vieja (aNombreDe)");
  const cn = cuerpo(ren, "async function cerrarNueva(", "\n/* ") ?? "";
  if (!cn.includes("update payments n set stripe_on_behalf_of = v.stripe_on_behalf_of from payments v where n.id = $1::bigint and v.id = $2::bigint and v.stripe_on_behalf_of is not null and n.stripe_on_behalf_of is null`, [nuevo, x.pago]);"))
    falla(G, REN, 0, "cerrarNueva: la fila nueva de la renovación lleva el vendedor de la vieja");
  // (4) La base
  const fn = ultimaFn("payments_alcohol_obo");
  for (const [frag, que] of [
    ["if not coalesce(alc, false) then\n    if p.stripe_on_behalf_of is not null then", "sin alcohol, nunca a nombre de otro (obo_sin_alcohol)"],
    ["hint = 'obo_sin_alcohol'", "sin alcohol, nunca a nombre de otro (obo_sin_alcohol)"],
    ["if p.stripe_on_behalf_of is null then", "con alcohol, exige el vendedor (obo_falta)"],
    ["hint = 'obo_falta'", "con alcohol, exige el vendedor (obo_falta)"],
    ["if p.stripe_on_behalf_of is distinct from cuenta then", "el primero, la cuenta de cobro del negocio (obo_otra_cuenta)"],
    ["elsif p.stripe_on_behalf_of <> previa then", "un pedido no cambia de vendedor (obo_cambia)"],
  ]) if (!fn.includes(frag)) falla(G, MIG, 0, `payments_alcohol_obo: ${que}`);
  const migs = readdirSync("packages/db/migrations").filter((y) => y.endsWith(".sql")).sort();
  let creado = false;
  for (const m of migs) {
    const t = readFileSync(`packages/db/migrations/${m}`, "utf8").replace(/--.*$/gm, "");
    const cre = /create constraint trigger payments_alcohol_obo after insert or update of stripe_on_behalf_of, operation_id, business_id on payments\s+deferrable initially deferred for each row execute function payments_alcohol_obo\(\);/.test(t);
    const quita = /drop trigger if exists payments_alcohol_obo on payments;/.test(t) || /alter table payments disable trigger (payments_alcohol_obo|all)\b/i.test(t);
    if (quita && !cre) falla(G, `packages/db/migrations/${m}`, 0, "payments_alcohol_obo: ninguna migración posterior lo quita ni lo apaga");
    if (cre) creado = true;
  }
  if (!creado) falla(G, MIG, 0, "payments_alcohol_obo: el disparador diferido existe");
};
