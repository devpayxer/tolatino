// 24 dic · Guardián proPrecioAceptado (dinero: CE, nace con su «al revés»). El Pro se renueva solo, fuera de sesión:
//   · se cobra porCobrar(s, desde): lo aceptado; la subida solo si ya se avisó con su plazo; nunca más que el precio de hoy.
//   · la subida se anota (price_next_*) solo en avisarSubida, después de que el aviso a quien paga quedó, y desde 30 días después.
//   · al elegir, lo que se cobrará se compara con lo que la persona vio y es eso lo que queda aceptado; si cambia quien paga, el aviso de antes no vale.
// montoQueVio mira que se compare antes de cobrar; aquí, contra QUÉ. Al revés: pruebas/alreves/alrevesProPrecioAceptado.cjs.
export const NOMBRE = "proPrecioAceptado";
const S = "apps/web/lib/suscripcion.ts", M = "packages/db/migrations/1001_pro_precio_aceptado.sql";
const trozo = (s, ini) => { const i = s.indexOf(ini); if (i < 0) return ""; const j = s.slice(i + ini.length).search(/\n(?:export )?(?:async )?(?:function|const|type|let) /); return j < 0 ? s.slice(i) : s.slice(i, i + ini.length + j); };
export function proPrecioAceptado({ falla, sinComent, archivos, readFileSync }) {
  const G = NOMBRE, s = sinComent(S), no = (m) => falla(G, S, 0, m);
  const pc = trozo(s, "function porCobrar(");
  if (!/const hoy = precio\(s\.cycle\), ok = s\.price_cents \?\? hoy;\s*if \(hoy <= ok\) return hoy;\s*return s\.price_next_cents != null && s\.price_next_from && Date\.parse\(s\.price_next_from\) <= desde \? Math\.min\(hoy, Math\.max\(ok, s\.price_next_cents\)\) : ok;/.test(pc)) no("porCobrar: lo aceptado; la subida solo avisada y desde su fecha; nunca más que el precio de hoy");
  if (!/const monto = porCobrar\(s, desde\), base = /.test(trozo(s, "async function anotarCobro("))) no("anotarCobro: el monto del período es porCobrar(s, desde), nunca el precio de hoy a secas");
  const usos = (s.match(/\bprecio\(/g) ?? []).length - (trozo(s, "const alAceptar").match(/\bprecio\(/g) ?? []).length - (pc.match(/\bprecio\(/g) ?? []).length
    - (trozo(s, "export async function avisarSubidasPro(").match(/\bprecio\(/g) ?? []).length - (trozo(s, "async function avisarSubida(").match(/\bprecio\(/g) ?? []).length;
  if (usos !== 1) no(`el precio de hoy (precio) solo lo leen porCobrar, alAceptar, los avisos y la base de planDe (uno); aquí quedan ${usos}`);
  const av = trozo(s, "async function avisarSubida("), iA = av.search(/if \(!\(await \(await import\("\.\/avisos"\)\)\.avisar\(s\.payer_user_id, "pro_sube", v, \{[^\n]*unaVez: /), iU = av.indexOf("set price_next_cents = $2, price_next_from = least(now() + make_interval(days => $3::int), $6::timestamptz)");
  if (iA < 0 || iU < iA || !/if \(Date\.parse\(dia\) < plazo\) return false;/.test(av)) no("avisarSubida: primero el aviso a quien paga, con su llave; solo si quedó se anota la subida, y desde AVISO_SUBIDA_DIAS después");
  if (!/and status = 'active' and payer_user_id = \$4::uuid and price_cents = \$5 and price_next_cents is null`, \[negocio, hoy, AVISO_SUBIDA_DIAS, /.test(av)) no("avisarSubida: la subida se anota solo si nada cambió desde que se leyó");
  if (!/export const AVISO_SUBIDA_DIAS = 30;/.test(sinComent("apps/web/lib/plan.ts"))) falla(G, "apps/web/lib/plan.ts", 0, "la subida se avisa 30 días antes (decisión del fundador)");
  const sp = trozo(s, "export async function seguirConPro("), iV = sp.search(/const v = montoVisto\(visto, \{ total: cents \}\);\s*if \(!v\.vale\) return \{ ok: false, msg: v\.msg \};/), iW = sp.search(/update subscriptions set|insert into subscriptions/);
  if (iV < 0 || iW < iV || !/if \(s\?\.status !== "active" && s\?\.status !== "canceling" && s\?\.status !== "courtesy"\) \{\s*const v = montoVisto/.test(sp)) no("seguirConPro: lo que se va a cobrar se compara con lo que vio ANTES de guardar la tarjeta");
  if ((sp.match(/price_cents = \$5, price_next_cents = null, price_next_from = null/g) ?? []).length !== 2 || !/set card_pm = \$2, \$\{SIN_AVISAR\}, payer_user_id = \$3/.test(sp)) no("seguirConPro: queda aceptado lo que vio, sin subidas de antes; y si cambia quien paga, el aviso anterior no vale");
  if (!/const SIN_AVISAR = `price_next_cents = case when payer_user_id is distinct from \$3::uuid then null /.test(s)) no("SIN_AVISAR: la subida avisada a otra persona no vale para la nueva");
  if (!/if \(s\.status === "past_due"\) return freeConFallido\(negocio, userId, alGuardar\);/.test(trozo(s, "export async function pasarAFree("))) no("pasarAFree: con el cobro fallido también se puede salir (salida libre)");
  if (!/await cerrarSinMandar\(c, s\.business_id, monto, "precio_cambio"\);/.test(trozo(s, "async function anotarCobro(")) || !/status = 'pending' and sent_at is null and amount_cents > \$2::int`/.test(trozo(s, "async function cerrarSinMandar(")) || !/sent_at is not null and amount_cents > \$2::int limit 1`, \[negocio, cents\]\)\)\.rowCount\) return \{ ok: false, msg: EN_CAMINO \}/.test(sp)) no("un cobro en camino por más de lo que vio no sale con ese toque");
  for (const f of ["async function registrarPeriodo(", "export async function completarRenovacion("]) if (!trozo(s, f).includes("${PRECIO_COBRADO}")) no(`${f.replace(/.*function |\($/g, "")}: con el período cobrado, su precio queda aceptado (PRECIO_COBRADO)`);
  for (const f of archivos.filter((x) => /^apps\/web\/(?:lib|app)\/.*\.tsx?$/.test(x) && x !== S)) if (/\bprice_next_(?:cents|from)\s*=/.test(sinComent(f))) falla(G, f, 0, "la subida de Pro la anota solo lib/suscripcion.ts");
  if (!sinComent("apps/web/app/panel/Panel.tsx").includes("planSeguir(d.id, t.pm, ciclo, hojaCents)")) falla(G, "apps/web/app/panel/Panel.tsx", 0, "la hoja de Pro manda el precio que enseñó (hojaCents)");
  if (!/"proSube", async \(\) => \(await import\("\.\/suscripcion"\)\)\.avisarSubidasPro\(\)/.test(sinComent("apps/web/lib/barrido.ts"))) falla(G, "apps/web/lib/barrido.ts", 0, "el barrido avisa las subidas de Pro (proSube)");
  if (!/alter column price_cents drop default/.test(readFileSync(M, "utf8"))) falla(G, M, 0, "price_cents sin valor de fábrica: nadie acepta un precio sin haberlo visto");
}
