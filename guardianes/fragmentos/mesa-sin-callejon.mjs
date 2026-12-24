// 24 dic (C-11a, mesas) · Guardián mesaSinCallejon (permisos y datos personales: CE, nace con su «al revés»). Afirma:
//   (a) El restaurante cancela solo una mesa SUYA, confirmada, sin gente sentada y antes de que se acabe lo que la guarda, con un motivo de la lista (nunca texto libre en un SMS); y el
//       cliente recibe su aviso. «No llegaron» también se avisa, y su corrección.
//   (b) «Sí fuimos» lo dice solo quien reservó, una vez, sobre un «No llegaron» de hace 7 días o menos; «Sí vinieron» corrige solo eso.
//   (c) El negocio abre una conversación solo con quien tiene con él una mesa o un pedido vivo (o cerrado hace 7 días o menos), por el número y nunca por la persona, y con el permiso «Mensajes».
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
  const h = de(sinComent(M), "abrirHiloDe");
  if (!/where o\.business_id = \$1 and o\.number = \$2 and o\.kind in \('table', 'order'\) and u\.status in \('active', 'muted'\)/.test(h)) no(M, "el negocio le escribe solo a quien tiene una mesa o un pedido con él");
  if (!/o\.status in \('pending', 'change_proposed', 'confirmed'\) or coalesce\(o\.done_at, o\.cancelled_at, o\.updated_at\) > now\(\) - interval '7 days'/.test(h)) no(M, "cerrado hace más de 7 días ya no se le escribe");
  if (!/qAcceso<\{ id: string \}>\(\{ negocio \}/.test(h)) no(M, "la conversación se abre con el acceso de ese negocio");
  if (!/const a = await entrar\(id\);\s*if \(!a\) return SIN_ACCESO;\s*const r = await abrirHiloDe\(a\.negocio\.id, /.test(de(sinComent(AM), "mensajeAbrir")) || !/accesoPanel\(id, "msg"\)/.test(sinComent(AM))) no(AM, "escribir pide el permiso «Mensajes» de ese negocio");
}
