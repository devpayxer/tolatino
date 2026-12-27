// 24 dic · Guardián avisoFijoCanales (datos personales y seguridad de quien escribe). Por WhatsApp y SMS, a un negocio donde El Compa no contesta solo, el
// primer escrito recibe un aviso fijo con el 911 y el 988. (1) Se decide ANTES de mirar el texto (la crisis, el límite, el modelo) y sin él: ni para mandarlo
// ni para elegir el idioma. (2) No sale a quien pidió STOP, ni a un negocio que no está activo, ni dos veces en la misma racha. (3) No lleva la marca de El
// Compa ni nombra al negocio. (4) El texto se edita, pero ni la acción ni la base lo dejan sin los dos números.
// Lo carga cargarFragmentos (guardianes/run.mjs). Al revés: pruebas/alreves/alrevesAvisoFijoCanales.cjs. Prueba: pruebas/e2e/aviso-fijo-canales.cjs.
const G = "avisoFijoCanales";
export const NOMBRE = G;
export function avisoFijoCanales({ existsSync, falla, sinComent, codigo }) {
  const K = "apps/web/lib/compa/canales.ts", A = "apps/web/app/admin/acciones-notif.ts", M = "packages/db/migrations/1230_aviso_fijo_911_988.sql";
  for (const f of [K, A, M]) if (!existsSync(f)) return falla(G, f, 0, "falta una pieza del aviso fijo del 911 y el 988");
  const una = (t) => t.replace(/\s+/g, " "), t = sinComent(K), mal = (m, f = K) => falla(G, f, 0, m);
  const fn = (n) => una((t.split(/\n(?=(?:export )?(?:async )?function )/).find((x) => new RegExp(`^(?:export )?(?:async )?function ${n}\\(`).test(x)) ?? "").split("\n}\n")[0]);
  // (1)
  const c = fn("turnoCanal"), i = c.indexOf("if (negocio && (await frenoMensajes(negocio))) return { result: await avisoFijo(e, n, tel) };");
  if (i < 0) mal("un negocio donde El Compa no contesta solo no pasa por el aviso fijo");
  else { for (const x of ["esCrisisCompa(", "turnoNegocio(", 'valor("compa_canal_msgs_dia")']) if (c.indexOf(x) >= 0 && c.indexOf(x) < i) mal(`el aviso fijo va antes de ${x}: ahí no se lee lo que escribió la persona`);
    if (!(c.indexOf("if (await enBaja())") >= 0 && c.indexOf("if (await enBaja())") < i)) mal("el STOP se mira antes que el aviso fijo"); }
  if (!/if \(k === "help"\) \{.*if \(negocio && \(await frenoMensajes\(negocio\)\)\) await avisoFijo\(e, n, tel\);.*return \{ result: "ayuda" \}; \}/.test(c)) mal("quien escribe «ayuda» de primero se queda sin el aviso fijo");
  if ((t.match(/kind: "aviso"/g) ?? []).length !== 1) mal("el aviso fijo solo sale de avisoFijo()");
  const a = fn("avisoFijo");
  if (!a) return mal("falta avisoFijo()");
  if (/\bbody\b(?! from notif_templates where key = 'canal_aviso_fijo'\))|\btexto\b(?!:)|idiomaDe|esCrisis|\bturno\(|respuestaAuto|modelo\(/.test(a) || !/e: Pick<Fila, "id" \| "from_hash" \| "received_at">/.test(a)) mal("avisoFijo() lee lo que escribió la persona o llama a El Compa");
  // (2)
  for (const [x, m] of [["select b.status = 'active'", "manda en nombre de un negocio que no está activo"], ["and not exists (select 1 from compa_canal_consent s where s.phone_hash = $1 and s.action = 'stop' and (s.business_id is null or s.business_id = $2)", "sale a quien pidió no recibir mensajes"],
    ["and not exists (select 1 from compa_outbound o where o.to_hash = $1 and o.business_id = $2 and o.kind = 'aviso' and o.status in ('pendiente', 'simulado', 'enviado', 'entregado') and o.created_at >= ini.at", "se repite en la misma racha"], ["and not exists (select 1 from v where v.id >= ini.id and v.id < $3::bigint and v.kind in ('text', 'media', 'other') and v.estado in ('recibido', 'procesando') and v.received_at > now() - interval '10 minutes')", "con dos escritos a la vez salen dos, o uno atascado deja a la persona sin el aviso"],
    ["antes < received_at - make_interval(days => $4::int)", "no vuelve a salir tras los días de Configuración"], ['if (!r?.toca || !r.t) return "auto_nada";', "sale aunque no toque"]]) if (!a.includes(x)) mal(`el aviso fijo ${m}`);
  // (3)
  if (!/const DE_PERSONA_O_BAJA = \[[^\]]*"aviso"/.test(t)) mal("el aviso fijo lleva la marca de El Compa: no lo escribe él");
  if (!/kind: "aviso", texto: r\.lang \? r\.t\[r\.lang === "en" \? "en" : "es"\] : `\$\{r\.t\.es\} \$\{r\.t\.en\}`,/.test(a)) mal("el aviso fijo sale tal cual, en el idioma de la cuenta o en los dos, y sin nombrar al negocio");
  for (const f of codigo) if (/^apps\/web\/.*\.tsx?$/.test(f) && f !== K && /compa\/canales["']/.test(sinComent(f)) && /kind: ["']aviso["']/.test(sinComent(f))) mal("el aviso fijo solo sale de avisoFijo()", f);
  // (5) Un número real de un negocio no se conecta mientras el dueño no lea en su panel lo que le escriben ahí.
  const g = fn("agregarNumero"), f0 = g.indexOf("if (b && numeroRealDeNegocio(prov)) return { ok: false,"), f1 = g.indexOf("insert into compa_channel_numbers");
  if (f0 < 0 || f1 < f0 || !una(t).includes('const numeroRealDeNegocio = (prov: "sim" | "telnyx" | "whatsapp") => prov !== "sim" && (ENTORNO === "produccion" || hayLlaves(prov));')) mal("se conecta un número real de un negocio y el dueño no ve en su panel lo que le escriben");
  for (const f of codigo) if (/^apps\/web\/.*\.tsx?$/.test(f) && f !== K && /insert into compa_channel_numbers/.test(sinComent(f))) mal("los números solo se conectan en agregarNumero()", f);
  // (4)
  if (!una(sinComent(A)).includes('if (String(key) === "canal_aviso_fijo" && !(/\\b911\\b/.test(t) && /\\b988\\b/.test(t))) return')) mal("la plantilla se puede guardar sin el 911 o el 988", A);
  const q = una(sinComent(M));
  for (const l of ["es", "en"]) for (const n of ["911", "988"]) if (!q.includes(`body->>'${l}' ~ '\\m${n}\\M'`)) mal(`la base deja el aviso fijo sin el ${n} (${l})`, M);
}
