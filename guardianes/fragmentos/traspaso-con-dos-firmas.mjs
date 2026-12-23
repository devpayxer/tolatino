// 23 dic 2026 (decisión DE, plan cta2 parte B) · Guardián traspasoConDosFirmas: un negocio cambia de dueño con la confirmación de quien lo da, la de quien lo recibe y la
// aprobación de un Admin (dinero, permisos y datos personales: CE, nace con su «al revés»). Las reglas llevan el número del plan:
//   - T4: el código por SMS es de su propio propósito y se gasta en la transacción del pedido.
//   - T5: pedir contesta lo mismo tenga o no cuenta el teléfono, y también si el SMS no sale: ningún camino de lib/traspaso.ts mira si existe la cuenta.
//   - T8: en la base solo está la huella del código; el enlace exige el teléfono verificado de la cuenta y con otra contesta sin nombrar el negocio.
//   - T9: quien recibe está activo, verificado y sin borrado pedido, al aceptar y al aplicar.
//   - T11: aceptar no cambia el dueño; lo aplica un Admin que no es ninguna de las dos personas (payload.de, en decidirCambio y en caso_partes).
//   - T12: al aplicar, bajo los candados, el traspaso sigue aceptado por esa persona y el dueño sigue siendo quien lo pidió.
//   - T14: un solo sitio escribe el dueño (ponerDueno); la tarjeta del anterior deja de pagar y quien cobra vuelve a mirar que quien paga es el dueño.
//   - T18: ni en los 7 días de un cambio de teléfono, ni antes de 72 h desde que consta el aviso al dueño.
//   - T19: rechazar y cambiar de dueño por otro camino cierran el traspaso, su cambio y su caso en la misma transacción.
// Lo carga cargarFragmentos (guardianes/run.mjs). Al revés: pruebas/alreves/alrevesTraspaso.cjs.
const G = "traspasoConDosFirmas";
export const NOMBRE = G;

export function traspasoConDosFirmas({ readFileSync, existsSync, falla, sinComent, ultimaFn, archivos }) {
  const TR = "apps/web/lib/traspaso.ts", NC = "apps/web/lib/negocio-cambios.ts", AC = "apps/web/app/admin/acciones-colas.ts", SU = "apps/web/lib/suscripcion.ts", PA = "apps/web/lib/patrocinio.ts", PE = "apps/web/lib/patrocinio-evento.ts", M = "packages/db/migrations/1121_traspaso_de_negocio.sql";
  for (const f of [TR, NC, AC, SU, PA, PE, M]) if (!existsSync(f)) return falla(G, f, 0, "falta un archivo del traspaso de un negocio");
  const no = (f, t) => falla(G, f, 0, t), sql = readFileSync(M, "utf8").replace(/^\s*--.*$/gm, "");
  const fn = (f, n) => { const t = sinComent(f), i = t.search(new RegExp(`(?:async )?function ${n}\\(`)); if (i < 0) { no(f, `${n}: esa función no existe (el guardián nombra la de verdad)`); return ""; } return t.slice(i, t.indexOf("\n}", i)); };
  const antes = (t, a, b) => t.includes(a) && t.includes(b) && t.indexOf(a) < t.indexOf(b);
  const ped = fn(TR, "pedirTraspaso"), fre = fn(TR, "freno"), enl = fn(TR, "delEnlace"), ace = fn(TR, "aceptarTraspaso"), apl = fn(NC, "aplicarTransferencia"), pon = fn(NC, "ponerDueno"), cer = fn(NC, "cerrarTraspaso"), dec = fn(AC, "decidirCambio"), rec = fn(AC, "decidirReclamo");

  // T4
  if (!/consumirCodigo\(c, b\.tel, "biz_transfer", /.test(ped) || !antes(ped, "consumirCodigo(c,", "insert into negocio_traspasos") || !/if \(v !== "ok"\) return/.test(ped)) no(TR, "T4 · el pedido gasta su propio código (biz_transfer) en su transacción, antes de anotarse");
  if (!/pedirCodigo\(r\.b\.tel, "biz_transfer", r\.b\.name\)/.test(fn(TR, "pedirCodigoTraspaso"))) no(TR, "T4 · el código se pide con su propósito y el nombre del negocio, al teléfono del dueño");
  // T5
  if (/from users where phone|u\.phone = \$|avisarTelefono/.test(sinComent(TR))) no(TR, "T5 · nada del traspaso busca una cuenta por el teléfono invitado: la respuesta y los pasos son los mismos");
  if (!/smsTraspaso\(r\.tel, `\/traspaso\/\$\{k\}`, lang\)\.catch\(/.test(ped)) no(TR, "T5 · si el SMS a quien recibe no sale, la respuesta no cambia");
  // T8
  if (!/huella\(k\)\]/.test(ped) || /cifrar\(k\)|JSON\.stringify\([^)]*\bk\b/.test(ped) || !/code_hash\s+text check \(code_hash ~/.test(sql) || /\bcode\s+text|invite_code/.test(sql.slice(0, sql.indexOf("create or replace function caso_partes")))) no(TR, "T8 · en la base solo está la huella del código del enlace");
  if (!/where code_hash = \$1 and to_phone_hash = \$2 and \(to_user is null or to_user = \$3::uuid\)/.test(enl) || !/phone_verified_at is not null/.test(enl) || !/if \(!m\) \{ await anotarMalo\(userId\); return NO_SIRVE\(\); \}/.test(enl) || !/>= TOPE_MALOS\) return MUCHOS\(\)/.test(enl)) no(TR, "T8 · el enlace exige el teléfono verificado de la cuenta; con otra suma un intento y contesta lo mismo que si no existe");
  for (const n of ["verTraspaso", "aceptarTraspaso", "rechazarTraspaso"]) if (!/= await delEnlace\(userId, code\);\s+if \(!\w\.ok\) return \w;/.test(fn(TR, n))) no(TR, `T8 · ${n} empieza por delEnlace`);
  if (!/huella\(u\.tel\) !== t\.tel\) return NO_SIRVE\(\)/.test(ace)) no(TR, "T8 · al aceptar, con la cuenta bloqueada, se vuelve a mirar el teléfono");
  // T9
  if (!/if \(u\.status !== "active" \|\| !u\.ok \|\| u\.borrandose\) return/.test(ace)) no(TR, "T9 · acepta solo una cuenta activa, verificada y sin borrado pedido");
  if (!/if \(!u \|\| u\.status !== "active" \|\| !u\.ok \|\| u\.borrandose\) return/.test(apl) || !/delete_at is not null as borrandose from users where id = \$1 for update/.test(apl)) no(NC, "T9 · al aplicar se vuelve a mirar la cuenta de quien recibe, bloqueada");
  // T11
  if (/ponerDueno|aplicarTransferencia|update businesses|update business_members/.test(sinComent(TR))) no(TR, "T11 · aceptar no cambia el dueño: solo encola el cambio");
  if (!/JSON\.stringify\(\{ to: userId, traspaso: e\.m\.id, de: t\.de \}\)/.test(ace)) no(TR, "T11 · el cambio lleva a las dos personas y su traspaso");
  if (!/\|\| array\[payload->>'de'\]/.test(dec) || !/uuid_o_nulo\(x\.payload->>'de'\)/.test(ultimaFn("caso_partes"))) no(AC, "T11 · quien lo pidió también es parte del caso: no lo decide");
  if (!antes(dec, 'if (sc.type === "transferOwner" && s.role !== "admin" && p.traspaso) return', "NC.aplicarTransferencia(")) no(AC, "T11 · un traspaso lo aplica solo un Admin");
  // T12
  if (!/aplicarTransferencia\(c, \{ id: sc\.target_id, a: p\.to, de: p\.de, traspaso: p\.traspaso, aprobo: s\.id \}\)/.test(dec)) no(AC, "T12 · aplicarTransferencia recibe quién lo pidió y su traspaso");
  if (!/if \(!t \|\| t\.st !== "accepted" \|\| t\.a !== x\.a\) return/.test(apl) || !/if \(b\.owner !== t\.de \|\| x\.de !== t\.de\) return/.test(apl) || !antes(apl, "from negocio_traspasos where id = $1::bigint and business_id = $2 for update", "await ponerDueno(")) no(NC, "T12 · al aplicar, el traspaso sigue aceptado por esa persona y el dueño sigue siendo quien lo pidió");
  // T14
  for (const f of archivos.filter((x) => /^apps\/web\/(lib|app)\/.+\.tsx?$/.test(x) && x !== NC)) if (/set owner_user_id = \$/.test(sinComent(f))) no(f, "T14 · un solo sitio cambia el dueño de un negocio: ponerDueno (lib/negocio-cambios.ts)");
  if (!/update subscriptions set card_pm = null, payer_user_id = null/.test(pon) || !/soltarTarjetaDelAnterior\(c, bid, uid\)/.test(pon) || !/soltarTarjetaDelAnteriorEvento\(c, bid, uid\)/.test(pon)
    || !/update sponsorships set auto_renew = false, card_pm = null/.test(fn(PA, "soltarTarjetaDelAnterior")) || !/update event_sponsorships set auto_renew = false, card_pm = null/.test(fn(PE, "soltarTarjetaDelAnteriorEvento"))) no(NC, "T14 · al cambiar el dueño, la tarjeta del anterior deja de pagar Pro y los patrocinios no se renuevan");
  if (!/insert into payout_holds [^`]*'traspaso'/.test(pon)) no(NC, "T15 · al cambiar el dueño, los envíos al banco esperan a que confirme la cuenta de cobro");
  if (!/NC\.ponerDueno\(c, q\.business_id!, cl\.user_id, "claim", s\.id\)/.test(rec)) no(AC, "T14 · un reclamo aprobado cambia el dueño por ponerDueno");
  const anota = fn(SU, "anotarCobro");
  if (!antes(anota, "'sub-cobro:'", "for share") || !antes(anota, "for share", "PAGA_EL_DUENO, [s.business_id, s.payer_user_id]") || !antes(anota, "PAGA_EL_DUENO, [s.business_id, s.payer_user_id]", "insert into subscription_charges")) no(SU, "T14 · un cobro nuevo de Pro mira, bajo su candado, que quien paga sigue siendo el dueño");
  if (!antes(fn(SU, "terminarCobro"), "PAGA_EL_DUENO, [s.business_id, a.payer]", "pasarela.cobrarDirecto(")) no(SU, "T14 · un cobro de Pro que nunca salió no sale si quien paga ya no es el dueño");
  // T18
  if (!/kind = 'phone' and at > now\(\) - make_interval\(days => \$2::int\)/.test(fre) || !/DIAS_TELEFONO = 7\b/.test(sinComent(TR)) || !/const f = await freno\(c, b, userId\);\s+if \(f\) return f;/.test(ped)) no(TR, "T18 · no se pide en los 7 días siguientes a cambiar el teléfono de la cuenta");
  if (!/export const HORAS_AVISO = 72;/.test(sinComent(NC)) || !/if \(t\.faltan === null\) return/.test(apl) || !/if \(t\.faltan > 0\) return/.test(apl) || !/if \(v === true\) await qAcceso\(SISTEMA, `update negocio_traspasos set owner_notified_at = now\(\)/.test(fn(TR, "avisarAlDueno"))) no(NC, "T18 · no se aplica antes de 72 h desde que consta el aviso al dueño");
  // T19
  if (!/update sensitive_changes set status = 'rejected'/.test(cer) || !/update queue_items set status = 'decided', decision = 'canceled'/.test(cer) || !/insert into audit_entries/.test(cer)) no(NC, "T19 · cerrar un traspaso cierra su cambio y su caso, con auditoría");
  if (!/await cerrarVivos\(c, bid, aprobo, avisos\);/.test(pon)) no(NC, "T19 · un cambio de dueño por otro camino cierra el traspaso vivo");
  if (!/set status = 'applied', ended_at = now\(\)/.test(apl) || !/estado: "rejected", actor: \{ kind: "staff", id: s\.id \}/.test(dec) || !/tpl: "traspaso_rechazado"/.test(dec)) no(AC, "T19 · aplicar o rechazar termina el traspaso en la misma transacción y lo saben las dos personas");
  // Uno vivo por negocio, solo avanza y su tabla es del sistema.
  if (!/create unique index if not exists negocio_traspasos_vivo_uq on negocio_traspasos \(business_id\) where status in \('offered', 'accepted'\)/.test(sql) || !/force row level security/.test(sql)) no(M, "un traspaso vivo por negocio, con RLS forzada");
  if (!/if new\.status not in \('offered', 'accepted'\) then new\.to_phone_enc := null; new\.to_phone_hash := null; end if;/.test(ultimaFn("negocio_traspasos_fija"))) no(M, "lo terminado suelta el teléfono completo");
}
