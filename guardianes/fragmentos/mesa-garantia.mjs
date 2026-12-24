// 24 dic (C-11a, 1281) · Guardián garantiaDeMesa (dinero, permisos y datos personales: CE, nace con su «al revés»). Afirma:
//   (a) Nace apagada y una sola función dice si se pide y por cuánto: encendida en su ciudad, activada por el restaurante, su tamaño de grupo y su cuenta de cobro. Tope de $25 por persona.
//   (b) Nadie la acepta sin haber leído ese monto, con una tarjeta activa SUYA; se guarda en la misma transacción que la reservación y ahí no se cobra ni se retiene nada.
//   (c) La base decide quién debe: solo «no llegaron» marcado en 48 horas, o cancelar tarde una confirmada. El monto nunca sube y lo aceptado no cambia.
//   (d) Se cobra una vez, 48 horas después de que salió su aviso, con todo tomado y vuelto a mirar; un «no» del banco es un no. Si se perdonó mientras tanto, se devuelve.
//   (e) El restaurante perdona solo lo suyo y nunca ve la tarjeta; el equipo decide con permiso, motivo y auditoría, en sus ciudades, y nunca sobre lo suyo. Cancelar con cargo pide el monto leído.
// Al revés: pruebas/alreves/alrevesGarantiaDeMesa.cjs. Contra la base: pruebas/e2e/c11-garantia-base.cjs.
import { readFileSync } from "node:fs";
export const NOMBRE = "garantiaDeMesa";

export function garantiaDeMesa({ existsSync, falla, sinComent }) {
  const G = NOMBRE, W = "apps/web", L = `${W}/lib/mesa-garantia.ts`, R = `${W}/lib/reservas.ts`, AP = `${W}/app/panel/acciones-reservas.ts`, AT = `${W}/app/admin/acciones-tx.ts`, PT = `${W}/lib/tarjeta-depende.ts`,
    CF = `${W}/lib/cobro-fuera.ts`, BA = `${W}/lib/barrido.ts`, Q = "packages/db/migrations/1281_mesa_garantia.sql";
  for (const f of [L, R, AP, AT, PT, CF, BA, Q]) if (!existsSync(f)) return falla(G, f, 0, "falta un archivo de la garantía de una mesa");
  const no = (f, t) => falla(G, f, 0, t), de = (s, n) => { const i = s.search(new RegExp(`\\bfunction ${n}\\(`)); if (i < 0) return ""; const j = s.slice(i + 1).search(/\n(?:export )?(?:async )?(?:function|const|type) /); return j < 0 ? s.slice(i) : s.slice(i, i + 1 + j); };
  const l = sinComent(L), r = sinComent(R), ap = sinComent(AP), at = sinComent(AT), q = readFileSync(Q, "utf8").replace(/--[^\n]*/g, "");
  const pide = de(l, "pideGarantia"), ofrece = de(l, "ofreceGarantia"), toma = de(l, "tarjetaParaGarantia"), guarda = de(l, "guardarGarantia"), empieza = de(l, "empezarCobro"), termina = de(l, "terminarCobroMesa"), perdona = de(l, "perdonarGarantia"),
    decide = de(l, "decidirGarantia"), vista = de(l, "vistaGarantia"), avisa = de(l, "avisarGarantia"), envia = de(r, "rsvEnviar"), cliente = de(r, "rsvCliente"), sigue = q.slice(q.indexOf("function mesa_garantia_sigue"));

  // (a)
  if (!/'mesa_garantia', false, true,/.test(q)) no(Q, "la garantía nace apagada, por ciudad");
  if (!/if \(!g\.on \|\| !\(await garantiaEncendida\(c, negocio\)\)\) return null;/.test(ofrece) || !/tarjetaDe\(negocio\)\)\.on \?/.test(ofrece) || !/personas >= o\.desde \?/.test(pide) || !/monto: o\.porPersona \* personas/.test(pide)) no(L, "una sola función dice si se pide y por cuánto");
  if (!/GARANTIA_TOPE = 2500;/.test(l) || !/guarantee_cents between 100 and 2500/.test(q) || !/per_person_cents\s+integer not null check \(per_person_cents between 100 and 2500\)/.test(q)) no(L, "el tope es de $25 por persona, en la app y en la base");

  // (b)
  if (!/a\.visto !== p\.monto \|\| a\.cxH !== p\.cxH\) return falta\(/.test(toma) || !/where user_id = \$1::uuid and stripe_pm_id = \$2 and status = 'active'/.test(toma)) no(L, "se acepta el monto y el plazo que se leyeron, con una tarjeta activa de esa persona");
  if (!/stripe_pm_id = \$2 and status = 'active' for share`/.test(toma)) no(L, "la tarjeta de la garantía se guarda sin tomarla: quitarla a la vez deja una garantía sin tarjeta");
  const iT = envia.indexOf("await tarjetaParaGarantia(c, userId, pide, f.garantia)"), iN = envia.indexOf("if (tarjeta && !tarjeta.ok) return tarjeta;"), iI = envia.indexOf("insert into operations ("), iG = envia.indexOf("await guardarGarantia(c, ");
  if (iT < 0 || iN < iT || iI < iN || iG < iI) no(R, "la garantía se acepta antes de guardar la mesa y se escribe en la misma transacción");
  if (/pasarela|cobrarFuera|retener/.test(toma + guarda)) no(L, "al reservar no se cobra ni se retiene nada");

  // (c)
  if (!/new\.cancelled_by = 'user' and old\.status = 'confirmed' and old\.status_detail is null and now\(\) > g\.free_until/.test(sigue) || !/now\(\) between new\.scheduled_at and new\.scheduled_at \+ interval '48 hours'/.test(sigue)) no(Q, "solo debe quien no llegó o canceló tarde una mesa confirmada");
  if (!/if new\.amount_cents > old\.amount_cents then raise exception/.test(q) || !/lo que el cliente aceptó no cambia/.test(q)) no(Q, "el monto nunca sube y lo aceptado no cambia");

  // (d)
  if (!/new\.status = 'charging' and \(new\.due_at > now\(\) or new\.forgiven_at is not null or new\.notice_owed is not null\)/.test(q)) no(Q, "la base no deja cobrar antes de tiempo ni sin que su aviso haya salido");
  if (!/greatest\(due_at, now\(\) \+ make_interval\(hours => \$3::int\)\)/.test(avisa) || !/if \(!ok\) return false;/.test(avisa) || !/RESPONDE_H = 48;/.test(l)) no(L, "las 48 horas corren desde que el aviso salió");
  const iTo = empieza.indexOf("await tomar(c, "), iSi = empieza.indexOf("if (!g?.toca) return null;"), iCh = empieza.indexOf("set status = 'charging'"), iAn = empieza.indexOf("CF.anotarCobro(");
  if (iTo < 0 || iSi < iTo || iCh < iSi || iAn < iCh || !/garantiaEncendida\(c, g\.negocio\)/.test(empieza) || !/puedeCobrarNuevo\(\{ negocio: g\.negocio \}, c\)/.test(empieza) || !/u\.status not in \('deleted_pending', 'deleted'\)/.test(empieza) || !/\}, c\);/.test(empieza)) no(L, "el cobro se decide con todo tomado y su intención se anota en la misma transacción");
  if (/verif:/.test(termina) || !/\? "due" : "failed";/.test(l) || !/case when forgiven_at is null then 'charged' else 'owed_back' end/.test(termina)) no(L, "un no del banco termina ahí, y lo cobrado que se perdonó se debe entero");
  if (!/a\.kind === "mesa" \? \(await import\("\.\/mesa-garantia"\)\)\.terminarCobroMesa\(a\)/.test(sinComent(CF)) || !/\["garantiasMesa", async \(\) => \(await import\("\.\/mesa-garantia"\)\)\.barrerGarantias\(\)\]/.test(sinComent(BA))) no(BA, "lo que se corta lo termina el barrido");

  if (!/avisaEquipoDias: 5 /.test(l) || !/D\.alertar\("mesa_disputa", `mesa:\$\{x\.op\}`/.test(l) || !/D\.cerrarAlertaSola\("mesa_disputa"/.test(l) || !/n \+= await alertasDeDisputa\(B\);\s*B\.fin\(\);/.test(l)) no(L, "una disputa que nadie decide avisa al equipo antes de soltarse sola");
  if (!/if \(x\.fallo\) return;/.test(de(l, "devolverGarantia"))) no(L, "una devolución que Stripe rechazó no se repite sola");
  if (!/if not flag_en_ciudad\('mesa_garantia', g\.city_id\) then\s*update reservation_guarantees set status = 'released'/.test(sigue)) no(Q, "apagada, nadie llega a deber");

  // (e)
  if (!/tomar\(c, "negocio", \[negocio, numero\]\)/.test(perdona) || !/negocio: `select o\.id::text as op from operations o where o\.business_id = \$1 and o\.number = \$2 and/.test(l) || !/const a = await entrar\(id, "ord"\);\s*if \(!a\) return SIN_ACCESO;/.test(de(ap, "mesaPerdonar")) || !/if \(!deCobros && g\.st === "charged"\) return SOLO_COBROS;/.test(perdona) || !/!!\(await accesoPanel\(a\.negocio\.id, "pay"\)\)/.test(de(ap, "mesaPerdonar")) || !/garantiaCobrada\([^\n]*accesoPanel\(a\.negocio\.id, "pay"\)/.test(de(ap, "mesaPaso")) || !/auditar\(c, a, "reserva\.garantia\.quitar"/.test(ap)) no(L, "cada restaurante perdona solo lo suyo, con auditoría, y devolver lo cobrado es de Cobros");
  if (!/tarjeta: deQuien === "cliente" \? /.test(vista) || !/razon: deQuien === "cliente" \? /.test(vista) || /card_(?:brand|last4)/.test(q) || !/vistaGarantia\(o\.id, negocio \? "negocio" : "cliente"\)/.test(r)) no(L, "el restaurante nunca ve la tarjeta del cliente");
  if (!/cardinality\(\$2::text\[\]\) = 0 or o\.city_id = any\(\$2::text\[\]\)/.test(l) || !/tomar\(c, "equipo", \[numero, s\.cities\]\)/.test(decide) || !/if \(await esSuPersona\(c, s\.id, g\.uid\)\) return/.test(decide) || !/if \(await esSuNegocio\(c, s\.id, g\.negocio\)\) return/.test(decide)) no(L, "el equipo decide en sus ciudades y nunca sobre lo suyo");
  const dt = de(at, "decidirGarantiaTx");
  if (!/s\.puede\("tx", "aprobar"\)/.test(dt) || !/motivoDinero\(motivo, \{ min: 4 \}\)/.test(dt) || !/auditar\(c, /.test(dt)) no(AT, "decidir pide su permiso, un motivo y queda en la auditoría");
  if (!/if \(cargo !== null && visto !== cargo\) return no\(/.test(cliente)) no(R, "cancelar con cargo pide el monto que el cliente leyó");
  if (!/from reservation_guarantees m join operations o [^`]*m\.pm = \$2 and m\.status in \('active', 'due', 'disputed', 'charging'\)/.test(sinComent(PT).replace(/\s+/g, " "))) no(PT, "la tarjeta que guarda una mesa no se quita mientras tanto");
}
