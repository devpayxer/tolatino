// 23 dic (Hogar H-1b, P3) · Guardián planSoloMensual: el motor de planes hace una visita y un cobro al mes; lo que no es de una vez al mes no se ofrece ni se contrata hasta H-5.
//   (1) una sola regla (PLAN_MENSUAL) y la lista de frecuencias en la base (service_templates.plan_cada, 0592), nunca en el código;
//   (2) la leen la ficha y Buscar (SERVICIO_VIVO), los días para empezar, la función que contrata (dentro de la transacción), los sugeridos del panel y del alta y «Mostrar»;
//   (3) perfil_fuerza cuenta lo mismo que la página;  (4) un plan nuevo es de cada mes: otra frecuencia solo si ese plan ya la tenía;
//   (5) un pre-estimado vencido no se reserva: usarPre y preVigente miran valid_until y (AUT-23) la fecha de ese precio, que se guarda al contestar.
// Lo carga cargarFragmentos. Al revés: pruebas/alreves/alrevesPlanSoloMensual.cjs. Lo que pasa de verdad: pruebas/e2e/hogar-promesas.cjs.
const G = "planSoloMensual";
export const NOMBRE = G;
const L = "apps/web/lib/", V = `${L}visible-publico.ts`, P = `${L}planes.ts`, C = `${L}catalogo-sub.ts`, A = `${L}onb/alta-catalogo.ts`, S = `${L}solicitudes.ts`, O = "apps/web/app/panel/acciones-oficios.ts", E = "apps/web/app/panel/acciones-servicios.ts", M = "packages/db/migrations";
const MENSUAL = (i) => `(coalesce(${i}.svc_kind, '') <> 'plan' or (coalesce(${i}.svc_attrs->>'fr', 'mes') = 'mes' and not exists (select 1 from service_templates tp where tp.id = ${i}.template_id and tp.plan_cada <> 'mes')))`;

export function planSoloMensual({ existsSync, falla, sinComent, readdirSync, readFileSync }) {
  for (const f of [V, P, C, A, S, O, E]) if (!existsSync(f)) return falla(G, f, 0, "falta un archivo de los planes de cada mes");
  const t = Object.fromEntries([V, P, C, A, S, O, E].map((f) => [f, sinComent(f)]));
  const fn = (f, n) => { const i = t[f].search(new RegExp(`(?:export )?(?:async )?function ${n}\\(`)); return i < 0 ? "" : t[f].slice(i, t[f].indexOf("\n}", i)); };
  // (1)
  if (!t[V].includes(`\`${MENSUAL("${i}")}\`;`) || !t[V].includes(`\`(${MENSUAL("${i}")} or \${i}.svc_attrs->>'fr' = 'temp')\`;`)
    || !t[V].includes("`(coalesce(${t}.svc_kind, '') <> 'plan' or coalesce(${t}.plan_cada, 'mes') = 'mes')`")) falla(G, V, 0, "la regla del plan de cada mes cambió: una visita y un cobro al mes");
  // (2)
  if (!/export const SERVICIO_VIVO = [^\n]* and \$\{PLAN_OFRECIDO\(i\)\} and [^\n]*`;/.test(t[V])) falla(G, V, 0, "la ficha y Buscar ofrecen un plan que no es de cada mes");
  if (!/\$\{PLAN_MENSUAL\("i"\)\}/.test(fn(P, "opcionesPlan"))) falla(G, P, 0, "opcionesPlan da días para un plan que no es de cada mes");
  const em = fn(P, "empezarPlan"), mira = em.indexOf('${PLAN_MENSUAL("i")}'), corta = em.indexOf("if (!x) return no("), nace = em.indexOf("insert into operations");
  if (mira < em.indexOf("await tx(") || corta < mira || nace < corta) falla(G, P, 0, "empezarPlan contrata sin volver a mirar, dentro de la transacción, que el plan sea de cada mes");
  if (!/\(status = 'on' and \$\{PLANTILLA_MENSUAL\("service_templates"\)\}\)/.test(fn(C, "plantillasDe"))) falla(G, C, 0, "el panel sugiere un plan que no es de cada mes");
  if (!/t\.status = 'on' and \$\{PLANTILLA_MENSUAL\("t"\)\} and t\.hold_reason is null/.test(fn(A, "plantillasCat"))) falla(G, A, 0, "el alta sugiere un plan que no es de cada mes");
  if (!/i\.svc_kind = 'plan' and not coalesce\(\$\{PLAN_OFRECIDO\("i"\)\}, false\)/.test(fn(E, "servicioVisible"))) falla(G, E, 0, "«Mostrar» enciende un plan que la página no saca");
  // (3)
  let pf = ""; for (const f of readdirSync(M).filter((x) => x.endsWith(".sql")).sort()) { const q = readFileSync(`${M}/${f}`, "utf8"), i = q.indexOf("create or replace function perfil_fuerza("); if (i >= 0) pf = q.slice(i, q.indexOf("$$;", i)); }
  if (!pf.includes(`(${MENSUAL("i")} or i.svc_attrs->>'fr' = 'temp')`)) falla(G, M, 0, "perfil_fuerza cuenta planes que la página no saca");
  // (4)
  if (!/v\.v\.k === "plan" && v\.v\.a\.fr !== "mes" && v\.v\.a\.fr !== antes\?\.fr\) return no\(/.test(fn(O, "oficioGuardar")) || !/t\.status = 'on' and \$\{PLANTILLA_MENSUAL\("t"\)\} as on/.test(fn(O, "oficioGuardar"))) falla(G, O, 0, "se guarda un plan nuevo que no es de cada mes");
  // (5)
  for (const n of ["usarPre", "preVigente"]) if (!/r\.status = 'answered' and r\.valid_until > now\(\)/.test(fn(S, n))) falla(G, S, 0, `${n} deja reservar con un pre-estimado vencido`);
  const FP = "apps/web/lib/fotos-privadas.ts", rs = fn(S, "responderSolicitud").replace(/\s+/g, " ");
  for (const n of ["usarPre", "preVigente", "visitaDeCot", "presupuestoDeCita"]) if (!fn(S, n).includes("${PRECIO_VALE}")) falla(G, S, 0, `${n} no mira la fecha de cada precio (AUT-23)`);
  if (!sinComent(FP).includes("export const PRECIO_VALE = `coalesce((t.reply->>'hasta')::timestamptz > now(), true)`;")) falla(G, FP, 0, "PRECIO_VALE: un precio deja de valer en su propia fecha (AUT-23)");
  if (!rs.includes("case when $5::boolean then jsonb_set($3::jsonb, '{hasta}', to_jsonb(now() + interval '7 days'))") || !rs.includes('actorId, que !== "no"]') || !rs.includes("greatest(coalesce(valid_until, now()), now() + interval '7 days')")) falla(G, S, 0, "cada precio guarda sus 7 días al contestarse, y la solicitud dura lo que el más lejano (AUT-23)");
  const re = fn(S, "solicitudCliente"), limpia = re.indexOf("reply = null, answered_at = null"), fuera = re.search(/set status = 'expired' where request_id = \$1::bigint and status in \('sent', 'rng', 'see'\) and business_id <> all\(\$2::text\[\]\)/), guarda = re.search(/insert into audit_entries[^`]*'solicitud\.reenviar'[^`]*'respuesta', t\.reply/);
  if (limpia < 0 || fuera < 0 || guarda < 0 || guarda > limpia || fuera > limpia) falla(G, S, 0, "«Pedirlo otra vez» guarda la respuesta anterior en la auditoría antes de limpiarla y cierra a quien quedó fuera");
}
