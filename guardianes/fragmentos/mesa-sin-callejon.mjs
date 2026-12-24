// 24 dic (C-11a, mesas) · Guardián mesaSinCallejon (permisos y datos personales: CE, nace con su «al revés»). Afirma:
//   (a) El restaurante cancela solo una mesa SUYA, confirmada, sin gente sentada y antes de que se acabe lo que la guarda, con un motivo de la lista (nunca texto libre en un SMS); y el
//       cliente recibe su aviso. «No llegaron» también se avisa, y su corrección.
//   (b) «Sí fuimos» lo dice solo quien reservó, una vez, sobre un «No llegaron» de hace 7 días o menos; «Sí vinieron» corrige solo eso.
//   (c) El negocio abre una conversación solo con quien tiene con él una mesa o un pedido de hace 7 días o menos, por el número y nunca por la persona, con el permiso «Mensajes» y sin bloqueo;
//       abrirla no le cambia nada al cliente.
//   (d) Otra hora para una mesa confirmada: la propone el restaurante sin tocar la mesa, y la acepta solo quien reservó, la que vio y a tiempo.
// Al revés: pruebas/alreves/alrevesMesaSinCallejon.cjs. Contra la base: pruebas/e2e/c11-mesa-base.cjs.
import { readFileSync } from "node:fs";
export const NOMBRE = "mesaSinCallejon";

export function mesaSinCallejon({ existsSync, falla, sinComent }) {
  const G = NOMBRE, W = "apps/web", R = `${W}/lib/reservas.ts`, M = `${W}/lib/mensajes.ts`, AP = `${W}/app/panel/acciones-reservas.ts`, AM = `${W}/app/panel/acciones-mensajes.ts`, AC = `${W}/app/(app)/reserva/[num]/acciones.ts`,
    Q = "packages/db/migrations/0866_mesa_sin_callejon.sql";
  for (const f of [R, M, AP, AM, AC, Q]) if (!existsSync(f)) return falla(G, f, 0, "falta un archivo de la mesa sin callejón");
  const no = (f, t) => falla(G, f, 0, t), de = (s, n) => { const i = s.search(new RegExp(`\\bfunction ${n}\\(`)); if (i < 0) return ""; const j = s.slice(i + 1).search(/\n(?:export )?(?:async )?(?:function|const|type) /); return j < 0 ? s.slice(i) : s.slice(i, i + 1 + j); };
  const paso = de(sinComent(R), "rsvPaso"), cli = de(sinComent(R), "rsvCliente");

  // (a) · Cancelar.
  const iC = paso.indexOf('if (paso === "cancelar") {'), iOk = paso.indexOf('if (o.status !== "confirmed") return ya;'), cx = iC < 0 ? "" : paso.slice(iC, paso.indexOf("return { ok: true };", iC));
  if (!/where o\.business_id = \$1 and o\.number = \$2 and o\.kind = 'table' for update of o/.test(paso)) no(R, "el paso es sobre una mesa de ESE negocio, tomada");
  if (iOk < 0 || iC < iOk || !/if \(o\.detail\) return ya;/.test(cx) || !/if \(o\.yaPaso\) return no\(/.test(cx)) no(R, "se cancela solo la confirmada, sin gente sentada y antes de que se acabe lo que se guarda");
  if (!/if \(!motivo \|\| !Object\.hasOwn\(MOTIVOS_CX_MESA, motivo\)\) return no\(/.test(cx) || !/cancelled_by = 'business', cancel_reason = \$2/.test(cx)) no(R, "el motivo es uno de la lista, y queda que la canceló el restaurante");
  const ap = de(sinComent(AP), "mesaPaso");
  if (!/entrar\(id, "ord"\)/.test(ap)) no(AP, "marca y cancela quien atiende pedidos en ese negocio");
  if (!/nollegaron: "rsv_noshow", sivinieron: "rsv_noshow_fix"/.test(ap) || !/if \(paso === "cancelar"\) await avisarMesa\(String\(numero\), "rsv_biz_cx", undefined, MOTIVOS_CX_MESA\[/.test(ap)) no(AP, "el cliente se entera: de que la cancelaron, de que no llegó y de que se corrigió");
  const sql = readFileSync(Q, "utf8");
  for (const k of ["rsv_noshow", "rsv_noshow_fix", "rsv_biz_cx", "biz_rsv_si_fuimos"]) if (!sql.includes(`('${k}', `)) no(Q, `falta la plantilla ${k}`);

  // (b) · «Sí fuimos» y su corrección.
  const sf = /if \(que === "sifuimos"\) \{([\s\S]*?)return \{ ok: true \};/.exec(cli)?.[1] ?? "", sv = /if \(paso === "sivinieron"\) \{([\s\S]*?)return \{ ok: true \};/.exec(paso)?.[1] ?? "";
  if (!/where o\.number = \$1 and o\.user_id = \$2 and o\.kind = 'table' for update/.test(cli)) no(R, "«Sí fuimos» lo dice solo quien reservó");
  const NOS = /status = 'done' and status_detail = 'noshow' and done_at > now\(\) - interval '\$\{DIAS_SI_FUIMOS\} days'/;
  if (!NOS.test(sf) || !/details->>'siFuimos' is null/.test(sf) || !/if \(!u\.rowCount\) return no\(/.test(sf)) no(R, "«Sí fuimos» se dice una vez, sobre un «No llegaron» reciente");
  if (!NOS.test(sv) || !/if \(!u\.rowCount\) return ya;/.test(sv)) no(R, "«Sí vinieron» corrige solo un «No llegaron» reciente");
  if (!/rsvCliente\(u\.id, /.test(sinComent(AC)) || !/que === "sifuimos"\) await avisarSiFuimos\(/.test(sinComent(AC))) no(AC, "la persona es la de la sesión, y el restaurante se entera de «Sí fuimos»");

  // (c) · Escribir primero.
  const m = sinComent(M), h = de(m, "abrirHiloDe"), q = de(m, "aQuienEscribe"), env = de(m, "enviarNegocio");
  if (!/where o\.business_id = \$1 and o\.number = \$2 and o\.kind in \('table', 'order'\) and u\.status in \('active', 'muted'\) and \$\{HACE_POCO\}/.test(q) || !/qAcceso<[^(]*>\(\{ negocio \}/.test(q)) no(M, "el negocio le escribe solo a quien tiene una mesa o un pedido con él");
  if (!/const HACE_POCO = `\(case when o\.status in \('pending', 'change_proposed', 'confirmed'\) then greatest\(o\.scheduled_at, o\.sent_at\) else coalesce\(o\.done_at, o\.cancelled_at, o\.updated_at\) end\) > now\(\) - interval '7 days'`/.test(m)
    || !/if \(t\.vacia && !CITA_HILO\.test\(threadId\) && !\(await c\.query\(`select 1 from operations o where o\.business_id = \$1 and o\.user_id = \$2::uuid and o\.kind in \('table', 'order'\) and \$\{HACE_POCO\}/.test(env)) no(M, "a los 7 días ya no le escribe primero, tampoco por una mesa que nadie marcó ni con una conversación vacía guardada");
  if (!/not exists \(select 1 from chat_threads t where t\.user_id = o\.user_id and t\.business_id = o\.business_id and t\.blocked_at is not null\)/.test(q) || !/if \(t\.bloq\) return "bloq" as const;/.test(env)) no(M, "a quien bloqueó no le escribe: no podría contestar");
  if (!/o = await aQuienEscribe\(negocio, num\);\s*if \(!o\) return no\(/.test(h) || !/!!\(await aQuienEscribe\(negocio, numero\)\)/.test(m) || !/await qAcceso<\{ id: string \}>\(\{ negocio \}/.test(h)) no(M, "la conversación se abre con esa regla y con el acceso de ese negocio");
  if (/do update set (?!last_at = chat_threads\.last_at returning)/.test(h.replace(/\s+/g, " "))) no(M, "abrir no le cambia nada a la conversación que ya tenían: el cliente la vería distinta sin un mensaje");
  if (!/const a = await entrar\(id\);\s*if \(!a\) return SIN_ACCESO;\s*const r = await abrirHiloDe\(a\.negocio\.id, /.test(de(sinComent(AM), "mensajeAbrir")) || !/accesoPanel\(id, "msg"\)/.test(sinComent(AM))) no(AM, "escribir pide el permiso «Mensajes» de ese negocio");

  // (d) · Otra hora para una confirmada.
  const pr = de(sinComent(R), "rsvProponer"), co = de(sinComent(R), "rsvContestar");
  if (!/where o\.business_id = \$1 and o\.number = \$2 and o\.kind = 'table' for update of o/.test(pr) || !/if \(o\.status !== "confirmed" \|\| o\.detail\) return no\(/.test(pr) || !/if \(o\.abierta\) return no\(/.test(pr)) no(R, "propone otra hora solo el restaurante de esa mesa, confirmada y sin otro cambio esperando");
  if (!/areaLibre\(x, d, h, o\.party, /.test(pr) || !/\$\{PROP_VIVA\("p"\)\} and p\.proposed->>'ymd' = \$2::date::text/.test(sinComent(R))) no(R, "la hora propuesta tiene mesa y queda guardada mientras contestan");
  if (/update operations/.test(pr)) no(R, "proponer no cambia la mesa: sigue en pie hasta que el cliente contesta");
  if (!/where number = \$1 and user_id = \$2 and kind = 'table' for update/.test(co) || !/p\.side = 'business' and p\.status = 'open' and p\.respond_by > clock_timestamp\(\) and p\.proposed->>'at' = \$2 for update/.test(co) || !/if \(!areaLibre\(x, d, hm2m\(p\.proposed\.at\)/.test(co) || !/rsvContestar\(u\.id, /.test(sinComent(AC))) no(R, "contesta solo quien reservó, sobre la hora que vio y a tiempo");
  if (!/entrar\(id, "ord"\)/.test(de(sinComent(AP), "mesaProponer")) || !/avisarMesa\(String\(numero\), "rsv_prop"\)/.test(de(sinComent(AP), "mesaProponer"))) no(AP, "propone quien atiende pedidos, y el cliente se entera");
}
