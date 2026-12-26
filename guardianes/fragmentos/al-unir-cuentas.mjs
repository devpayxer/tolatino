// 24 dic (S-113) · Guardián alUnirCuentas: qué impide unir dos cuentas, en cuál de las dos, y que el equipo sepa qué hacer.
//   (1) IMPIDE (lib/datos/al-unir.ts) mira al menos lo de PISO, en las cuentas que dice PISO, con su texto ES/EN y qué hacer antes; una clave nueva se anota en PISO;
//   (2) se mira al pedirla, al abrir el caso y al aplicarla; al aplicarla, con las dos personas bloqueadas (candado de la persona, lo vivo, las filas) y antes de mover nada;
//   (3) el equipo lee el detalle según su rol; lo que se le dice a la persona no lleva el motivo;  (4) en la base, una cuenta unida no recibe nada de TABLAS.
// Qué pasa y qué se queda, columna por columna: guardián fusionLlevaLoPagado. El dinero de la que se va: fusionSinDineroAtras.
// Lo carga cargarFragmentos. Al revés: pruebas/alreves/alrevesAlUnirCuentas.cjs. Lo que pasa de verdad: pruebas/e2e/fusion-impide.cjs.
const G = "alUnirCuentas";
export const NOMBRE = G;
const U = "apps/web/lib/datos/al-unir.ts", F = "apps/web/lib/datos/fusionar.ts", P = "apps/web/app/admin/acciones-usuarios.ts", C = "apps/web/app/admin/acciones-colas.ts", A = "apps/web/lib/admin-colas.ts", H = "apps/web/app/admin/ColasFusion.tsx", M = "packages/db/migrations";
const DOS = "las dos", VA = "la que se va", QUEDA = "la que queda";
/* clave: [en cuáles, qué sección ve el detalle, lo que mira como mínimo] */
const PISO = {
  sancion: [DOS, "usr", ["cuenta_estado(u.status, u.status_until) in ('muted', 'suspended', 'banned')", "from sanctions x", "'mute7', 'nopub', 'susp14', 'ban'"]],
  sancionReparto: [DOS, "dlv", ["from unnest(sus_cuentas(u.id)) y (id) where repartidor_sancionado(y.id::uuid) is not null", "p.user_id::text = any (sus_cuentas(u.id)) and p.indep_status = 'suspended'"]],
  sancionOtra: [DOS, "conf", ["from blocked_devices b where b.user_id::text = any (sus_cuentas(u.id)) and b.lifted_at is null", "alcohol_bloqueado('user', u.id::text)"]],
  equipo: [DOS, "usr", ["from staff_members s where s.user_id = u.id and s.status in ('active', 'paused')"]],
  casa: [DOS, "usr", ["u.kind <> 'person'", "from review_accounts r where r.user_id = u.id and r.active"]],
  papeles: [DOS, "dlv", ["p.indep_status in ('applying', 'review', 'active', 'paused')", "from driver_documents d where d.user_id = u.id and d.purged_at is null", "from driver_background_checks b", "from driver_alcohol_certs a"]],
  cobro: [DOS, "tx", ["from driver_stripe_accounts a where a.user_id = u.id"]],
  saldo: [QUEDA, "tx", ["b.balance_cents <> 0", "p.status in ('created', 'in_transit')", "q.status = 'pending'"]],
  entrega: [QUEDA, "dlv", ["l.status in ('accepted', 'at_pickup', 'picked_up', 'at_dropoff', 'returning')"]],
  viaje: [DOS, "dlv", ["join operations o on o.driver_id = r.id", "join trip_runs t on t.driver_id = r.id"]],
  reparto: [VA, "dlv", ["r.status in ('active', 'invited')"]],
  puerta: [VA, "evt", ["from door_staff p where p.user_id = u.id and p.status in ('active', 'invited')"]],
  negocio: [VA, "neg", ["b.owner_user_id = u.id", "from business_members m join businesses b on b.id = m.business_id where m.user_id = u.id and m.status in ('active', 'requested')", "from claims c where c.user_id = u.id and c.status = 'pending'", "from subscriptions s where s.payer_user_id = u.id and s.status <> 'ended'"]],
  beta: [VA, "apps", ["from beta_testers b where b.user_id = u.id and b.removed_at is null"]],
  promotor: [VA, "mkt", ["k.promoter_user_id = u.id and k.retired_at is null", "r.status = 'traido'"]],
};
const TABLAS = ["driver_sanctions", "driver_profiles", "driver_documents", "driver_stripe_accounts", "delivery_drivers", "door_staff", "staff_members", "business_members", "beta_testers", "city_beta_invites", "promo_codes", "business_referrals", "businesses", "plan_subscriptions", "rentals"];

export function alUnirCuentas({ existsSync, falla, readdirSync, readFileSync, sinComent, ultimaFn }) {
  for (const f of [U, F, P, C, A, H]) if (!existsSync(f)) return falla(G, f, 0, "falta un archivo de la unión de dos cuentas");
  const u = sinComent(U), junto = (x) => x.replace(/\s+/g, " ");
  // (1)
  const lista = u.slice(u.indexOf("export const IMPIDE"), u.indexOf("\n};", u.indexOf("export const IMPIDE")));
  const L = new Map([...lista.matchAll(/\n  (\w+): \{ en: "([^"]+)", ve: "(\w+)",\s*que: \{ es: "([^"]*)", en: "([^"]*)" \},\s*hacer: \{ es: "([^"]*)", en: "([^"]*)" \} \}/g)].map((m) => [m[1], m]));
  const MIRA = new Map([...u.matchAll(/case when coalesce\(\(((?:(?!case when)[\s\S])*?)\), true\)\s+then '(\w+)' end/g)].map((m) => [m[2], m[1]]));
  const claves = [...lista.matchAll(/\n  (\w+): \{/g)].map((m) => m[1]);
  for (const k of claves) if (!L.has(k) || !MIRA.has(k) || !PISO[k]) falla(G, U, 0, `IMPIDE.${k}: una condición nueva se escribe como las demás y se anota en PISO`);
  for (const [k, [en, ve, mira]] of Object.entries(PISO)) {
    const x = L.get(k); if (!x) { falla(G, U, 0, `IMPIDE.${k}: la unión dejó de mirarlo`); continue; }
    if (x[2] !== en) falla(G, U, 0, `IMPIDE.${k}: se mira en ${en}`);
    if (x[3] !== ve) falla(G, U, 0, `IMPIDE.${k}: el detalle lo lee quien ve la sección «${ve}»`);
    for (const t of mira) if (!junto(MIRA.get(k) ?? "").includes(t)) falla(G, U, 0, `IMPIDE.${k}: ya no mira «${t}»`);
    if ([4, 5].some((i) => x[i].length < 10) || [6, 7].some((i) => x[i].length < 15)) falla(G, U, 0, `IMPIDE.${k}: falta qué hay o qué hacer, en español o en inglés`);
  }
  if (MIRA.size !== [...u.matchAll(/ then '\w+' end/g)].length) falla(G, U, 0, "ante la duda no se unen: una condición sin respuesta cuenta como que sí impide");
  if (!u.includes('IMPIDE[clave]!.en !== (lado === "desde" ? "la que queda" : "la que se va")')) falla(G, U, 0, "cada condición se mira en las cuentas que dice, y «las dos» en las dos");
  // (2)
  const f = sinComent(F), i = f.indexOf("export async function fusionar("), t = i < 0 ? "" : f.slice(i), en = (x) => t.indexOf(x);
  const pasos = [en("for (const u of [o.desde, o.hacia].sort()) await c.query(`select pg_advisory_xact_lock(hashtext('persona:' || $1))`"), en("await candadosDeLoVivo(c, o.desde)"), en("for update of u"),
    en("motivos = await U2.motivosParaNoUnir(c, o.desde, o.hacia)"), en("if (motivos.length) return { ok: false"), en("insert into user_blocks")];
  if (pasos.some((x, n) => x < 0 || (n && x < pasos[n - 1]))) falla(G, F, 0, "fusionar: candado de las dos personas, lo vivo, las dos filas, lo que impide y solo después mover");
  if (!/order by u\.id for update of u/.test(t)) falla(G, F, 0, "fusionar bloquea las dos cuentas siempre en el mismo orden");
  const p0 = sinComent(P), p = p0.slice(p0.indexOf("export async function pedirFusion("), p0.indexOf("insert into queue_items", p0.indexOf("export async function pedirFusion(")));
  const m = p.indexOf("await AU.porQueNo(c, s, u.id, h.id)"), todo = p0.slice(p0.indexOf("export async function pedirFusion("), p0.indexOf("\n}\n", p0.indexOf("export async function pedirFusion(")));
  if (!/antes: async \(c\) => \{[\s\S]*?select id from users where id = any \(\$1::uuid\[\]\) order by id for update`, \[otra \? \[id, otra\] : \[id\]\]\)/.test(todo) || !/await opc\.antes\?\.\(c\);\s*const u = await persona\(c, s, id\)/.test(p0) || !p.includes("if (h.phone !== tel)")) falla(G, P, 0, "al pedir la unión se bloquean las dos cuentas por id, en el mismo orden que al aplicarla, antes de leerlas");
  if (!/if \(r\) \{ await opc\.negada\?\.\(s, m\); return no\(r\); \}/.test(p0) || !/negada: async \(s, m\)[\s\S]*?action: "usuario\.fusion\.negada"/.test(todo)) falla(G, P, 0, "toda negativa al pedir la unión queda en la auditoría");
  if (m < 0 || p.indexOf("if (mot.length)") < m || p.indexOf("insert into sensitive_changes") < p.indexOf("if (mot.length)")) falla(G, P, 0, "al pedir la unión se mira lo que la impide, con la otra cuenta bloqueada y antes de mandarla a la cola");
  // (3)
  // porQueNo es la única mirada del equipo: lo de IMPIDE, el Mandao vivo y el dinero, con la sección de cada cosa y sin detalle de una cuenta de otra ciudad.
  const q = u.slice(u.indexOf("export async function porQueNo("));
  for (const x of ["await motivosParaNoUnir(c, desde, hacia)", ".mandaoVivo(c, desde)", "await dineroAtras(c, desde)", "decirMotivos(m, (x) => s.puede(x, \"ver\"), { desde: ajena(\"desde\"), hacia: ajena(\"hacia\") })", "s.cities.length > 0 && !(x && s.cities.includes(x))"])
    if (!q.includes(x)) falla(G, U, 0, `porQueNo mira todo lo que mira fusionar, según el rol y las ciudades de quien pregunta: falta «${x}»`);
  const dm = u.slice(u.indexOf("export function decirMotivos("), u.indexOf("export const unaLinea"));
  if (dm.indexOf("if (ajena[lado]) return") < 0 || dm.indexOf("if (ajena[lado]) return") > dm.indexOf("const plata =") || !/sec = plata\?\.ve \?\? i\?\.ve \?\? "usr"/.test(dm) || !/if \(!ve\(sec\) \|\| /.test(dm)) falla(G, U, 0, "decirMotivos: de una cuenta de otra ciudad nada, y de una sección que el rol no ve, solo a quién pedírselo");
  const a = sinComent(A), cd = sinComent(C);
  if (!/frena = \(await AU\.porQueNo\(c, s, sc\.target_id, sc\.hacia_id!\)\)\.map\(AU\.unaLinea\)/.test(a) || !/resumenFusion\(c, sc\.target_id, sc\.hacia_id!\)\), frena \}/.test(a)) falla(G, A, 0, "quien abre el caso lee qué impide unirlas, según lo que su rol ve");
  if (!/falta = await AU\.porQueNo\(c, s, sc\.target_id, p\.into\);\s*if \(!falta\.length\) return E2\(f\.msg, f\.en \?\? f\.msg\);\s*const d = AU\.enUnaLinea\(falta\)/.test(cd)) falla(G, C, 0, "la respuesta al equipo da el detalle solo de lo que su rol ve");
  const dice = ["No se pueden unir ahora; escríbenos", "They can’t be merged right now; write to us"], h = readFileSync(H, "utf8");
  if (!u.includes(`A_LA_PERSONA: Bi = { es: "${dice[0]}.", en: "${dice[1]}." }`)) falla(G, U, 0, "a la persona no se le dice el motivo: A_LA_PERSONA");
  if (!dice.every((x) => h.split(x).length === 3)) // en los dos avisos: con «Dile» arriba y sin él
    falla(G, H, 0, "la hoja le dice al equipo qué contestar a la persona, sin el motivo");
  // (4)
  if (!/for key share\) = 'merged'/.test(ultimaFn("cuenta_unida_no_recibe"))) falla(G, M, 0, "cuenta_unida_no_recibe espera a la unión que esté en curso (for key share) y mira si la cuenta ya se unió");
  const sql = readdirSync(M).filter((x) => x.endsWith(".sql")).map((x) => readFileSync(`${M}/${x}`, "utf8")).filter((x) => x.includes("cuenta_unida_no_recibe(")).join("\n");
  for (const x of TABLAS) if (!new RegExp(`\\['${x}', '(?:user_id|owner_user_id|promoter_user_id)'`).test(sql)) falla(G, M, 0, `${x}: una cuenta unida no recibe nada nuevo (disparador ${x}_cuenta_unida)`);
}
