// 24 dic (C-11a, mesas) · Guardián mesaSinCallejon (permisos y datos personales: CE, nace con su «al revés»). Afirma:
//   (a) El restaurante cancela solo una mesa SUYA, confirmada, sin gente sentada y antes de que se acabe lo que la guarda, con un motivo de la lista (nunca texto libre en un SMS); y el
//       cliente recibe su aviso. «No llegaron» también se avisa, y su corrección.
//   (b) «Sí fuimos» lo dice solo quien reservó, una vez, sobre un «No llegaron» de hace 7 días o menos; «Sí vinieron» corrige solo eso.
//   (c) El negocio abre una conversación solo con quien tiene con él una mesa o un pedido de hace 7 días o menos, por el número y nunca por la persona, con el permiso «Mensajes» y sin bloqueo;
//       abrirla no le cambia nada al cliente.
//   (d) Otro día u otra hora: los propone solo el restaurante de esa mesa, por una puerta (rsvProponer), en una confirmada (que no toca: sigue en pie) o en una solicitud sin vencer; sin otro cambio
//       esperando y tres veces como mucho. La mesa propuesta queda guardada en SU día. La acepta solo quien reservó, el día y la hora que vio, a tiempo y mirando ese día otra vez.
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

  // COM-30 · La cancela el cliente (él o El Compa) o rechaza la otra hora: el restaurante recibe su aviso, después de guardar.
  if (!/\n  const x = await r\.catch\([^\n]*\n[\s\S]*?\n\s*if \(x\.ok && \(que === "cancelar" \|\| que === "nogracias"\)\) await avisarRespuestaMesa\(numero, "biz_rsv_cx"\)/.test(cli)) no(R, "cuando el cliente cancela su mesa o rechaza la otra hora, el restaurante se entera");
  if (!/\n\s*if \(x\.ok && que === "aceptar"\) await avisarRespuestaMesa\(numero, "biz_rsv_prop_ok"\)/.test(cli) || !/\n\s*if \(x\.ok && que === "tarde"\) await avisarRespuestaMesa\(numero, "biz_rsv_tarde", \{ min: /.test(cli)) no(R, "cuando el cliente acepta la otra hora o avisa que va tarde, el restaurante se entera");
  // (c) · Escribir primero.
  const m = sinComent(M), h = de(m, "abrirHiloDe"), q = de(m, "aQuienEscribe"), env = de(m, "enviarNegocio");
  if (!/where o\.business_id = \$1 and o\.number = \$2 and o\.kind in \('table', 'order'\) and u\.status in \('active', 'muted'\) and \$\{HACE_POCO\}/.test(q) || !/qAcceso<[^(]*>\(\{ negocio \}/.test(q)) no(M, "el negocio le escribe solo a quien tiene una mesa o un pedido con él");
  if (!/const HACE_POCO = `\(case when o\.status in \('pending', 'change_proposed', 'confirmed'\) then greatest\(o\.scheduled_at, o\.sent_at\) else coalesce\(o\.done_at, o\.cancelled_at, o\.updated_at\) end\) > now\(\) - interval '7 days'`/.test(m)
    || !/if \(t\.vacia && !CITA_HILO\.test\(threadId\) && !\(await c\.query\(`select 1 from operations o where o\.business_id = \$1 and o\.user_id = \$2::uuid and o\.kind in \('table', 'order'\) and \$\{HACE_POCO\}/.test(env)) no(M, "a los 7 días ya no le escribe primero, tampoco por una mesa que nadie marcó ni con una conversación vacía guardada");
  if (!/not exists \(select 1 from chat_threads t where t\.user_id = o\.user_id and t\.business_id = o\.business_id and t\.blocked_at is not null\)/.test(q) || !/if \(t\.bloq\) return "bloq" as const;/.test(env)) no(M, "a quien bloqueó no le escribe: no podría contestar");
  if (!/o = await aQuienEscribe\(negocio, num\);\s*if \(!o\) return no\(/.test(h) || !/!!\(await aQuienEscribe\(negocio, numero\)\)/.test(m) || !/await qAcceso<\{ id: string \}>\(\{ negocio \}/.test(h)) no(M, "la conversación se abre con esa regla y con el acceso de ese negocio");
  if (/do update set (?!last_at = chat_threads\.last_at returning)/.test(h.replace(/\s+/g, " "))) no(M, "abrir no le cambia nada a la conversación que ya tenían: el cliente la vería distinta sin un mensaje");
  if (!/const a = await entrar\(id\);\s*if \(!a\) return SIN_ACCESO;\s*const r = await abrirHiloDe\(a\.negocio\.id, /.test(de(sinComent(AM), "mensajeAbrir")) || !/accesoPanel\(id, "msg"\)/.test(sinComent(AM))) no(AM, "escribir pide el permiso «Mensajes» de ese negocio");

  // (d) · Otro día u otra hora.
  const r = sinComent(R), pr = de(r, "rsvProponer"), co = de(r, "rsvContestar"), lee = de(r, "leerParaProponer"), np = de(r, "noPropone"), ag = de(r, "agendaMesa"), ac = de(r, "aceptarPropuesta"), pm = de(r, "proponerMesa"), mp = de(sinComent(AP), "mesaProponer"),
    ACEPTA = /const r = await aceptarPropuesta\(c, x, o, p, userId\);\s*if \(r\.ok && o\.status === "change_proposed"\) await c\.query\(`update operations set status = 'confirmed', [^`]*where id = \$1::bigint and status = 'change_proposed'`, \[o\.id\]\);\s*return r;/;
  if (!/where o\.business_id = \$1 and o\.number = \$2 and o\.kind = 'table'\$\{tomar \? " for update of o" : ""\}/.test(lee) || !/const o = await leerParaProponer\(c, negocio, numero, true\);/.test(pr) || !/const porque = noPropone\(o\);\s*if \(porque\) return \{ ok: false, msg: porque \};/.test(pr)
    || !/if \(!\(o\.status === "confirmed" \|\| \(o\.status === "pending" && !o\.vencida\)\) \|\| o\.detail\) return \{/.test(np) || !/if \(o\.abierta\) return \{/.test(np) || !/p\.status = 'open'\) as abierta/.test(lee)) no(R, "propone otra hora solo el restaurante de esa mesa, confirmada o en una solicitud sin vencer, y sin otro cambio esperando");
  if (!/const VECES_PROPONER = 3;/.test(r) || !/if \(o\.veces >= VECES_PROPONER\) return TOPE_PROPONER;/.test(np) || !/p\.side = 'business'\) as veces/.test(lee)) no(R, "tres propuestas por reservación, no más");
  if (!/areaLibre\(x, d, h, o\.party, /.test(ag) || !/const area = \(await agendaMesa\(c, x, o, el, el\)\)\[0\]\?\.horas\.find\(\(z\) => z\.h === h\)\?\.area;\s*if \(!area\) return no\(/.test(pr)
    || !/o\.status in \('confirmed', 'change_proposed'\) and o\.status_detail is null and \$\{PROP_VIVA\("p"\)\} and \$\{DIA_PROP\("p", "o", "\$3"\)\} between \$2::date::text and \$7::date::text/.test(de(r, "ocupacionDias"))) no(R, "la hora propuesta tiene mesa y queda guardada mientras contestan, en su día");
  const toca = pr.match(/update operations[^`]*/g) ?? [];
  if (toca.length !== 1 || !/^update operations set status = 'change_proposed', answered_at = now\(\), updated_at = now\(\) where id = \$1 and status = 'pending'$/.test(toca[0])) no(R, "proponer no cambia la mesa confirmada: sigue en pie hasta que el cliente contesta");
  if (!/'business', least\(now\(\) \+ case when \$7::boolean then interval '2 hours' else make_interval\(hours => \$\{cfgSql\("cita_prop_h"\)\}\) end, o\.scheduled_at - interval '15 minutes', \(\(\$4::date \+ make_interval\(mins => \$5::int\)\) at time zone \$6\) - interval '15 minutes'\)/.test(pr)
    || !/p\.status = 'open' and \$\{HASTA_PROP\("p"\)\} <= now\(\)/.test(de(r, "vencerMesas")) || !/const HASTA_PROP = \(p: string\) => `coalesce\(\$\{p\}\.respond_by, \$\{p\}\.created_at \+ interval '15 minutes'\)`;/.test(r)) no(R, "el plazo se guarda con la propuesta, nunca pasa de su hora ni de la propuesta, y es el que manda al vencer");
  if (!/where number = \$1 and user_id = \$2 and kind = 'table' for update/.test(co) || !/p\.side = 'business' and p\.status = 'open' and \$\{HASTA_PROP\("p"\)\} > clock_timestamp\(\) and coalesce\(p\.proposed->>'ymd', \$3\) \|\| ' ' \|\| \(p\.proposed->>'at'\) = \$2 for update/.test(co) || !ACEPTA.test(co)
    || !/rsvContestar\(u\.id, /.test(sinComent(AC)) || /"aceptar"/.test(sinComent(AC))) no(R, "contesta solo quien reservó, sobre el día y la hora que vio y a tiempo");
  const mira = ac.search(/if \(!areaLibre\(x, d, h, party, p\.proposed\.area, await ocupacion\(c, x, ymd, \{ op: o\.id \}\), await bloqueos\(c, x, ymd, ymd\), \{ propuesta: true, igual \}\)\)\s*return /), suelta = ac.indexOf("update reservation_guarantees set status = 'released', reason = 'cambio_negocio'"), mueve = ac.indexOf("await aplicarCambio(");
  if (mira < 0 || suelta < mira || mueve < suelta || !ACEPTA.test(cli) || [cli, co].some((f) => (f.match(/set status = 'confirmed'/g) ?? []).length !== 1)) no(R, "al aceptar se mira otra vez ese día (cierre, turno y mesa), se suelta la garantía y después se mueve; por una sola función");
  if (!/entrar\(id, "ord"\)/.test(mp) || !/await proponerMesa\(a\.negocio\.id, /.test(mp) || /rsvProponer\(/.test(sinComent(AP)) || !/avisarMesa\(numero, r\.confirmada \? "rsv_prop" : "rsv_otra"\)/.test(pm) || !/await rsvProponer\(negocio, numero, f\.m, actorId, alGuardar, f\.ymd\)/.test(pm)) no(AP, "propone quien atiende pedidos, y el cliente se entera");
}
