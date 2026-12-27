/* FRAGMENTO para guardianes/run.mjs (lo integra Fable, único dueño de run.mjs: plan alcohol §13). Encargo 9al-3 (decisión BQ, plan alcohol §5 y §9.1 #9, #5).
   Va dentro del objeto de guardianes como un método más; usa readFileSync, falla, ultimaFn y readdirSync de run.mjs. Mientras no esté integrado, este
   archivo no lo corre nadie: guardianes/run.mjs no lo importa. Su al revés (pruebas/alreves/alrevesAlcoholDinero.cjs) corre sobre el repo con
   «node guardianes/run.mjs --solo alcoholDinero»: hasta que el método esté en run.mjs, ese al revés y alrevesConSuTexto quedan en rojo.

   alcoholDinero · Un pedido con alcohol se cobra A NOMBRE DEL NEGOCIO (Stripe on_behalf_of = su cuenta conectada, la misma del destino) y todo lo demás
   sigue como siempre, byte a byte. Afirma:
   (1) pasarela.retener y pasarela.cobrarFuera mandan on_behalf_of solo con aNombreDe («obo ?? undefined»: sin él el formulario no lo manda), solo si es la
       MISMA cuenta que el destino (vendedor, con el formato acct_ estricto), con su propia llave (un intento o una verificación de un vendedor nunca se
       reusa para otro), el simulador lo guarda (sim_intents.on_behalf_of) en los dos, y toda respuesta «ok» (Stripe, simulador, verificación previa) lo
       devuelve como aNombreDe (lo anotan registrarRetencion y el extra por peso);
   (2) retenerPedido decide el vendedor (stripe_accounts del negocio, no la cuenta que trae el llamador) con alcohol y lo pasa como aNombreDe; suelta la
       verificación viva de la otra forma de la llave (otro vendedor); registrarRetencion lo anota en payments.stripe_on_behalf_of con lo que contestó la
       pasarela;
   (3) la renovación de una retención lo hereda de la vieja (vendedorDelPago → aNombreDe) y cerrarNueva lo anota en la fila nueva;
   (4) la base: la última payments_alcohol_obo corre como su dueño (security definer, ruta fija: payments y stripe_accounts tienen RLS), falla cerrado
       (ningún «return null» antes de comprobar; sin fila, rechaza), exige el vendedor con alcohol (obo_falta), del negocio de la operación
       (obo_otro_negocio), su cuenta (obo_otra_cuenta), lo prohíbe sin alcohol (obo_sin_alcohol) y no deja cambiarlo (obo_cambia); el disparador es
       diferido y ninguna migración posterior lo quita; operations_alcohol_vendedor (también como su dueño) no deja cambiar «con alcohol» con cobros. */
export const NOMBRE = "alcoholDinero";
export const alcoholDinero = ({ readFileSync, falla, ultimaFn, readdirSync }) => {
  const G = "alcoholDinero";
  const PAS = "apps/web/lib/pagos/pasarela.ts", COB = "apps/web/lib/cobros.ts", REN = "apps/web/lib/renovar-retencion.ts";
  const MIG = "packages/db/migrations/0441_alcohol_dinero.sql";
  // El cuerpo de una función o método: desde su firma hasta la siguiente función o método del mismo nivel.
  const cuerpo = (t, firma, fin) => { const i = t.indexOf(firma); if (i < 0) return null; const j = t.indexOf(fin, i + firma.length); return t.slice(i, j < 0 ? undefined : j); };
  // (1) La pasarela
  const pas = readFileSync(PAS, "utf8");
  if (!/^type InRetener = \{[^\n]*\baNombreDe\?: string \| null \};$/m.test(pas)) falla(G, PAS, 0, "InRetener lleva aNombreDe (el vendedor de un pedido con alcohol)");
  if (!pas.includes("const ACCT = /^acct_[A-Za-z0-9_-]{1,200}$/;")) falla(G, PAS, 0, "ACCT: el formato estricto de una cuenta conectada (acct_ + 1 a 200 de [A-Za-z0-9_-]), el mismo que exige la base");
  if (!pas.includes('const vendedor = (aNombreDe: string | null | undefined, destino: string): string | null | "malo" => (aNombreDe == null ? null : ACCT.test(aNombreDe) && aNombreDe === destino ? aNombreDe : "malo");'))
    falla(G, PAS, 0, "vendedor: on_behalf_of solo si es la MISMA cuenta que el destino (Stripe lo pide así con tarjeta)");
  for (const [nombre, firma, fin, insert] of [
    ["retener", "  async retener(x: InRetener): Promise<Retencion> {", "\n  async retenerPlataforma(", "insert into sim_intents (id, amount_cents, fee_cents, destination, status, card, on_behalf_of, metadata) values ($1, $2, $3, $4, $5, $6, $8, $7::jsonb) on conflict (id) do nothing`,\n        [id, x.centavos, x.comision, x.destino, r ? \"failed\" : pide ? \"requires_action\" : \"requires_capture\", x.pm, JSON.stringify(x.meta), obo]);"],
    ["cobrarFuera", "  async cobrarFuera(", "\n  async cobrar(", "insert into sim_intents (id, amount_cents, fee_cents, destination, status, captured_cents, card, capture_method, on_behalf_of, metadata) values ($1, $2, $3, $4, $5, $6, $7, 'automatic', $9, $8::jsonb) on conflict (id) do nothing`,\n        [id, x.centavos, x.comision, x.destino, r ? \"failed\" : pide ? \"requires_action\" : \"succeeded\", r || pide ? 0 : x.centavos, x.pm, JSON.stringify(x.meta), obo]);"],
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
    // Toda respuesta: el cuerpo entero va dentro de «const r = await (async …)()» y lo único que sale es r, con aNombreDe si fue a nombre del negocio.
    const COLA = "\n    })();\n    return r.ok && obo ? { ...r, aNombreDe: obo } : r;\n  },";
    const iR = f.indexOf(`const r = await (async (): Promise<${nombre === "retener" ? "Retencion" : "Fuera"}> => {`), iC = f.indexOf(COLA);
    if (iR < 0 || iR < iL || iC < iR || f.indexOf("\n  },") !== iC + COLA.length - 5)
      falla(G, PAS, 0, `pasarela.${nombre}: toda respuesta «ok» dice a nombre de quién salió (aNombreDe: Stripe, simulador y verificación previa)`);
  }
  const LLAVE = "const llaveDeVendedor = (idem: string, obo: string | null) => (obo ? `${idem}-a-${obo}` : idem);";
  if (!pas.includes(LLAVE)) falla(G, PAS, 0, "llaveDeVendedor: con vendedor, otra llave; sin él, la de siempre");
  // (2) retenerPedido y registrarRetencion
  const cob = readFileSync(COB, "utf8");
  const rp = cuerpo(cob, "export async function retenerPedido(", "\nexport async function registrarRetencion(") ?? "";
  if (!rp.includes("const aNombreDe = x.alcohol === true ? await vendedorDelNegocio(c, x.negocio) : null;") || !rp.includes("if (x.alcohol === true && aNombreDe !== x.cuenta) return { ok: false, codigo: \"a_nombre_de\""))
    falla(G, COB, 0, "retenerPedido: con alcohol el vendedor es la cuenta de cobro del negocio (stripe_accounts), no la que trae el llamador");
  if (!rp.includes("...(aNombreDe ? { aNombreDe } : {}), usuario: { id: x.userId, negocio: x.negocio } });") || !rp.includes("return { ...r, comision: fee, servicio, llave: base };"))
    falla(G, COB, 0, "retenerPedido: con alcohol pasa aNombreDe a la pasarela (on_behalf_of) y devuelve lo que ella contestó");
  if (!rp.includes("const llana = `ord-${x.clave}-${x.pm.slice(-24)}`, base = llaveDeVendedor(llana, aNombreDe);")) falla(G, COB, 0, "retenerPedido: la verificación de antes se busca con la llave del vendedor");
  {
    const iO = rp.indexOf("const otraLlave = aNombreDe ? llana : llaveDeVendedor(llana, x.cuenta);"), iQ = rp.indexOf("[otraLlave, x.userId])).rows[0];"),
      iS = rp.indexOf("if (deOtroVendedor) {\n    const suelta = await soltarVerificacion(deOtroVendedor.pi, "), iP = rp.indexOf("pasarela.retener(");
    if (iO < 0 || iQ < iO || iS < iQ || iP < iS || !/a\.base_idem = \$1::text and a\.user_id = \$2::uuid and a\.kind = 'en_sesion' and a\.status in \('pendiente', 'verificada'\)\s+and not exists \(select 1 from payments p where p\.stripe_payment_intent = a\.pi\) order by a\.created_at desc limit 1`, \[otraLlave/.test(rp)
        || !/ultimo: false \}\);\n    if \(suelta\.e !== "liberada"\) return \{ ok: false, codigo: "red",[^\n]*\n  \}\n  const cliente = await pasarela\.cliente\(/.test(rp))
      falla(G, COB, 0, "retenerPedido: la verificación viva de la otra forma de la llave (otro vendedor, cualquier monto) se suelta antes de la pasarela; si no, no sigue");
  }
  if (!/from negocio_cuenta_cobro\(\$1\) where cobra`/.test(cob)) falla(G, COB, 0, "vendedorDelNegocio: la cuenta del negocio que puede cobrar");
  if (!cob.includes(LLAVE)) falla(G, COB, 0, "llaveDeVendedor: cobros.ts usa LA MISMA forma de llave que la pasarela");
  const rr = cuerpo(cob, "export async function registrarRetencion(", "\n}") ?? "";
  if (!rr.includes("service_cents, stripe_on_behalf_of, card_fingerprint)") || !rr.includes("$14, $15, $13)`") || !rr.includes("x.r.aNombreDe ?? null, x.seq ?? 1]);")) falla(G, COB, 0, "registrarRetencion: anota payments.stripe_on_behalf_of con lo que contestó la pasarela");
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
  // La cabecera de la ÚLTIMA definición de cada función (ultimaFn da solo el cuerpo).
  const cabecera = (n) => { let h = null; for (const x of readdirSync("packages/db/migrations").filter((y) => y.endsWith(".sql")).sort()) for (const m of readFileSync(`packages/db/migrations/${x}`, "utf8").matchAll(new RegExp(`create or replace function ${n}\\(\\)([^$]*)\\$\\$`, "g"))) h = m[1]; return h; };
  for (const n of ["payments_alcohol_obo", "operations_alcohol_vendedor"]) {
    const h = cabecera(n);
    if (h === null) falla(G, MIG, 0, `${n}: existe`);
    else if (!/returns trigger language plpgsql security definer set search_path = public, pg_temp as\s*$/.test(h)) falla(G, MIG, 0, `${n}: corre como su dueño (security definer, search_path = public, pg_temp): payments y stripe_accounts tienen RLS`);
  }
  {
    const b = fn.replace(/--.*$/gm, ""), iBegin = b.indexOf("begin"), iSel = b.indexOf("select x.id, x.operation_id, x.business_id, x.stripe_on_behalf_of into p from payments x where x.id = new.id;"), iRet = b.indexOf("return null;");
    if (iSel < 0 || iRet < 0 || iRet < b.indexOf("hint = 'obo_sin_alcohol'") || b.slice(iBegin, iSel).trim() !== "begin"
        || !/if not found then\s+raise exception 'payments_alcohol_obo: [^']*', new\.id using errcode = '23514', hint = 'obo_sin_fila';\s+end if;/.test(b))
      falla(G, MIG, 0, "payments_alcohol_obo: falla cerrado (lo primero es releer la fila; sin ella, rechaza; ningún «return null» antes de comprobar)");
  }
  const ov = ultimaFn("operations_alcohol_vendedor");
  if (!/if new\.alcohol is distinct from old\.alcohol and exists \(select 1 from payments p where p\.operation_id = new\.id\) then\s+raise exception/.test(ov)) falla(G, MIG, 0, "operations_alcohol_vendedor: con cobros, la operación no cambia de «con alcohol»");
  for (const [frag, que] of [
    ["if not coalesce(alc, false) then\n    if p.stripe_on_behalf_of is not null then", "sin alcohol, nunca a nombre de otro (obo_sin_alcohol)"],
    ["hint = 'obo_sin_alcohol'", "sin alcohol, nunca a nombre de otro (obo_sin_alcohol)"],
    ["if p.stripe_on_behalf_of is null then", "con alcohol, exige el vendedor (obo_falta)"],
    ["hint = 'obo_falta'", "con alcohol, exige el vendedor (obo_falta)"],
    ["if p.business_id is distinct from biz then", "el cobro es del negocio de la operación (obo_otro_negocio)"],
    ["hint = 'obo_otro_negocio'", "el cobro es del negocio de la operación (obo_otro_negocio)"],
    ["if p.stripe_on_behalf_of is distinct from cuenta then", "el primero, la cuenta de cobro del negocio (obo_otra_cuenta)"],
    ["elsif p.stripe_on_behalf_of <> previa then", "un pedido no cambia de vendedor (obo_cambia)"],
  ]) if (!fn.includes(frag)) falla(G, MIG, 0, `payments_alcohol_obo: ${que}`);
  const migs = readdirSync("packages/db/migrations").filter((y) => y.endsWith(".sql")).sort();
  for (const [trig, tabla, creaRe, que] of [
    ["payments_alcohol_obo", "payments", /create constraint trigger payments_alcohol_obo after insert or update of stripe_on_behalf_of, operation_id, business_id on payments\s+deferrable initially deferred for each row execute function payments_alcohol_obo\(\);/, "el disparador diferido"],
    ["operations_alcohol_vendedor", "operations", /create trigger operations_alcohol_vendedor before update of alcohol on operations for each row execute function operations_alcohol_vendedor\(\);/, "el disparador"],
  ]) {
    let creado = false;
    for (const m of migs) {
      const t = readFileSync(`packages/db/migrations/${m}`, "utf8").replace(/--.*$/gm, "");
      const cre = creaRe.test(t);
      const quita = new RegExp(`drop trigger (if exists )?${trig} on ${tabla}\\b`).test(t) || new RegExp(`alter table ${tabla} disable trigger (${trig}|all)\\b`, "i").test(t);
      if (quita && !cre) falla(G, `packages/db/migrations/${m}`, 0, `${trig}: ninguna migración posterior lo quita ni lo apaga`);
      if (cre) creado = true;
    }
    if (!creado) falla(G, MIG, 0, `${trig}: ${que} existe`);
  }
};
