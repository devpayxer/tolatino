// 24 dic (TIE-0 · S8; docs/diseno/plan/tiendas-completa.md, decisión FL; toca dinero y datos: nace con su «al revés») · Guardián sinRecoger.
// Lo ya pagado de una tienda que nadie recoge: solo se avisa. Afirma, en apps/web/lib/sin-recoger.ts y la función apartado_para (0930):
//   (a) nada se devuelve, se cobra ni se cancela aquí: no llama a los cobros ni cambia el estado de una operación, un cobro o un plan;
//   (b) entra solo lo pagado (encargo cobrado que no se devolvió, o plan terminado), que no va en camino;
//   (c) los días quedan escritos y no se cambian después; a los días de la tienda, la cola del equipo, que se cierra sola;
//   (d) hasta cuándo lo ven solo quien lo pidió y su tienda; la cola, el equipo de esas ciudades; y el barrido central lo corre.
// Al revés: pruebas/alreves/alrevesSinRecoger.cjs. De punta a punta: pruebas/e2e/tie0-recoger.cjs.
export const NOMBRE = "sinRecoger";

export function sinRecoger({ existsSync, falla, sinComent }) {
  const G = NOMBRE, S = "apps/web/lib/sin-recoger.ts", B = "apps/web/lib/barrido.ts", M = "packages/db/migrations/0930_tiendas_sin_recoger.sql";
  if (!existsSync(S) || !existsSync(M)) return falla(G, S, 0, "falta lib/sin-recoger.ts o su migración 0930");
  const s = sinComent(S), m = (sinComent(M).match(/function apartado_para\([\s\S]*?\$\$;/) ?? [""])[0], no = (f, t) => falla(G, f, 0, t);
  if (/["']\.\/(?:cobros|layaway|encargos|encargos-ciclo|apartados|apartados-encargo|apartado-soltar|devolucion-[a-z]+)["']/.test(s) || /\b(?:delete from|update (?:payments|layaway_|refunds|operation_))/.test(s)) no(S, "aquí no se mueve dinero ni se cierra nada: solo se avisa");
  const U = [...s.matchAll(/update operations o set ([^\n]*)/g)];
  if (U.length !== 1 || !U[0][1].startsWith("details = o.details || jsonb_build_object('guarda',") || /\bstatus = '(?!confirmed|paid)/.test(U[0][1])) no(S, "de la operación solo se escriben sus días (details.guarda)");
  if (!s.includes("PARA_SQL = `apartado_para(o.id)`") || !m.includes("o.kind = 'hold' and o.status = 'confirmed' and o.stage is distinct from 'on_the_way'") || m.split("p.status in ('captured', 'partially_refunded') and p.amount_cents > p.refunded_cents").length !== 3 || !m.includes("lp.status = 'paid'")) no(M, "entra solo lo ya pagado que sigue en la tienda");
  if (!s.includes("o.details->'guarda'->>'para' is distinct from c.para::text")) no(S, "los días quedan escritos una vez: que la tienda los baje no cambia lo ya prometido");
  if (!s.includes("coalesce((o.details->'guarda'->>'dias')::int, c.dias)")) no(S, "los días prometidos no bajan aunque cambie la fecha");
  if (!m.includes("d.payment_id = p.id where p.operation_id = o.id and d.status <> 'won'")) no(M, "con el cobro en disputa no se dice que está pagado");
  if (!s.includes("case when c.para < c.hoy - 3 then c.hoy else c.para end")) no(S, "uno que se mira tarde cuenta desde hoy");
  if (!/if \(x\.cola && !x\.alerta\) \{[\s\S]*?\.alertarOReabrir\("sin_recoger", `recoger:\$\{x\.id\}`/.test(s) || !s.includes("${HASTA_SQL} < ${HOY} and extract(hour")) no(S, "pasados los días de la tienda, va a la cola del equipo");
  if (!/cerrarAlertaSola\("sin_recoger", x\.s,/.test(s)) no(S, "la alerta se cierra sola cuando ya no espera");
  if (!s.includes("o.number = $1 and (o.user_id = $2::uuid or o.business_id = $3) and")) no(S, "hasta cuándo lo ven solo quien lo pidió y su tienda");
  if (!/a\.kind = 'sin_recoger' and o\.status = 'confirmed' and \(cardinality\(\$1::text\[\]\) = 0 or o\.city_id = any\(\$1::text\[\]\)\)[\s\S]*\[s\.cities\]/.test(s)) no(S, "la cola, solo en las ciudades de quien mira");
  if (!/\["sinRecoger", async \(\) => \(await import\("\.\/sin-recoger"\)\)\.barrerSinRecoger\(\)\]/.test(sinComent(B))) no(B, "el barrido central corre barrerSinRecoger");
}
