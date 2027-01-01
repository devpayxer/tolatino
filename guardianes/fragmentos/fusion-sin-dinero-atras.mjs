// 24 dic · Guardián fusionSinDineroAtras: al fusionar dos cuentas, el dinero no se queda en la que se va.
//   (1) DINERO (lib/datos/fusion-dinero.ts) mira saldo, pagos en camino, ajustes, premios, Mandao semanal, patrocinios, planes de cada mes, rentas sin cerrar, retenciones, devoluciones y reclamos, cada uno con su texto ES/EN;
//   (2) fusionar lo mira con las cuentas ya bloqueadas y antes de mover nada, y no sigue si falta algo;  (3) la hoja de Colas pinta lo mismo (porQueNo usa dineroAtras);
//   (4) Colas enseña las ya fusionadas con algo atrás, con la misma lista y solo las ciudades del rol;
//   (5) una tabla con montos de una persona que la fusión no mueve está en DINERO o en SIN_FRENO, aquí abajo, con su porqué: una nueva sin clasificar no sube.
// Lo carga cargarFragmentos. Al revés: pruebas/alreves/alrevesFusionSinDineroAtras.cjs. Lo que pasa de verdad: pruebas/e2e/fusion-dinero.cjs.
import { filas, leer } from "../../scripts/datos/mapa.mjs";
const G = "fusionSinDineroAtras";
export const NOMBRE = G;
const D = "apps/web/lib/datos/fusion-dinero.ts", F = "apps/web/lib/datos/fusionar.ts", P = "apps/web/app/admin/colas/page.tsx", C = "apps/web/app/admin/Colas.tsx", CF = "apps/web/app/admin/ColasFusion.tsx", M = "packages/db/migrations";
const MIRA = { saldo: ["driver_balances", "driver_ledger", "leg_charges"], pago: ["driver_payouts"], entrega: ["delivery_drivers"], cobro: ["offsession_charges", "subscription_charges"], patrocinio: ["sponsorships", "event_sponsorships"], plan: ["plan_subscriptions"], renta: ["rentals"], mesa: ["reservation_guarantees"], comida: ["semana_clientes"], evento: ["catering_eventos", "chef_semanas"], ajuste: ["driver_adjust_requests"], premio: ["business_referrals"], semanal: ["mandao_recurrences"], retencion: ["payments", "leg_charges", "card_attempts"],
  devolucion: ["leg_charge_refunds", "refunds", "support_refunds", "gateway_refunds", "offsession_charges", "subscription_charges", "hold_renewals", "sponsorship_refunds", "sponsorship_payments"], reclamo: ["help_requests", "rentals", "delivery_incidents", "delivery_late_steps", "disputes"] };
/* Tablas con montos y una columna de persona que no se mueve, que no son dinero pendiente de esa persona. */
const PLAN = "quien paga el plan de un negocio no se fusiona hasta que lo pague otra persona (al-unir.ts, negocio); lo cobrado de más se mira en gateway_refunds", ANOTA = "esa columna dice quién lo creó o lo propuso; el dinero es del negocio, no de esa persona", MAN = "es de un Mandao: si sigue vivo frena la fusión, y lo que falte por cobrar, pagar o devolver se mira en leg_charges",
  CUP = "es un descuento o un puesto que ya se dio, no dinero que se deba";
const SIN_FRENO = { action_keys: "es la llave de una acción, no dinero", payment_actions: "es una verificación del banco: lo que retenga está en payments", subscriptions: PLAN, driver_terms: ANOTA, business_declarations: "es lo que un negocio declaró de sí mismo, no dinero que se deba",
  business_drive_rules: ANOTA, drive_deliveries: ANOTA, delivery_quotes: MAN, shipments: MAN, mandao_orders: MAN, masked_calls: "es lo que costó una llamada a To'Latino",
  tickets: "pasa con la persona (LO_VIVO); lo que se queda ya se usó, se devolvió o pasó", ticket_holds: "pasa con la persona (LO_VIVO)", fogon_apartados: "es un carrito que dura minutos y no cobró nada; lo pagado está en su pedido", coupon_redemptions: "pasa con la persona (LO_VIVO); lo que se queda ya se usó", follower_coupon_uses: CUP, monthly_boards: CUP,
  support_cases: "es una conversación: la devolución que salga de ahí está en support_refunds" };
const TARJETA_APARTE = { subscriptions: PLAN, mandao_orders: MAN, payment_actions: "es una verificación del banco de minutos; el cobro que espera está en offsession_charges o en subscription_charges" };
export function fusionSinDineroAtras({ existsSync, falla, readdirSync, readFileSync, sinComent }) {
  for (const f of [D, F, P, C, CF]) if (!existsSync(f)) return falla(G, f, 0, "falta un archivo de la fusión de cuentas");
  const d = sinComent(D), f = sinComent(F);
  const T0 = new Map([...d.matchAll(/\{ k: "(\w+)", ve: "(?:tx|dlv)", t: \{ es: "([^"]*)", en: "([^"]*)" \} \}/g)].map((m) => [m[1], m])),
    L = new Map([...d.matchAll(/case when ((?:(?!case when)[\s\S])*?)\s+then '(\w+)' end/g)].map((m) => [m[2], m[1]]));
  // (1)
  for (const [k, T] of Object.entries(MIRA)) {
    const x = L.get(k), y = T0.get(k); if (!x || !y) { falla(G, D, 0, `DINERO.${k}: la fusión dejó de mirarlo`); continue; }
    if (y[2].length < 20 || y[3].length < 20) falla(G, D, 0, `DINERO.${k}: falta decir qué hacer, en español y en inglés`);
    for (const t of T) if (!new RegExp(`(?:from|join) ${t} \\w`).test(x)) falla(G, D, 0, `DINERO.${k}: ya no mira ${t}`);
  }
  if (!(L.get("mesa") ?? "").includes("g.status in ('active', 'due', 'disputed', 'charging', 'owed_back')")) falla(G, D, 0, "DINERO.mesa: una garantía viva o sin resolver no frena la fusión");
  if (!(L.get("cobro") ?? "").includes("'patrocinio_negocio', 'patrocinio_evento'")) falla(G, D, 0, "DINERO.cobro: el cobro de un patrocinio en camino también frena la fusión");
  if (!/f\.kind in \([^)]*'semana'[^)]*\) and f\.status = 'pending'/.test(L.get("cobro") ?? "")) falla(G, D, 0, "DINERO.cobro: el cobro de una comida por semana en camino también frena la fusión");
  if (!(L.get("comida") ?? "").includes("from semana_clientes w where w.user_id = u.id and w.estado <> 'terminado'")) falla(G, D, 0, "DINERO.comida: una comida por semana sin terminar (también en pausa o detenida) frena la fusión");
  // 31 dic · Un evento con comida, el chef de cada semana y la cuenta de una mesa.
  for (const [k, q] of [["catering", "un evento con comida"], ["mesa_qr", "una cuenta de mesa"]]) if (!new RegExp(`f\\.kind in \\([^)]*'${k}'[^)]*\\) and f\\.status = 'pending'`).test(L.get("cobro") ?? "")) falla(G, D, 0, `DINERO.cobro: el cobro de ${q} en camino también frena la fusión`);
  if (!(L.get("evento") ?? "").includes("where o.user_id = u.id and o.status = 'confirmed' and e.resto in ('por_cobrar', 'fallo'))")) falla(G, D, 0, "DINERO.evento: un evento confirmado con el resto sin pagar (por cobrar o que falló) frena la fusión");
  if (!(L.get("evento") ?? "").includes("from chef_semanas w where w.user_id = u.id and w.estado <> 'terminado'")) falla(G, D, 0, "DINERO.evento: un chef de cada semana sin terminar (también en pausa) frena la fusión");
  if (T0.has("evento") && (!T0.get("evento")[2].includes("si tu chef va cada semana, termina el plan") || !T0.get("evento")[3].includes("if your chef comes every week, end the plan"))) falla(G, D, 0, "DINERO.evento: la hoja también dice qué hacer con el chef de cada semana (ES/EN)");
  for (const t of ["sponsorships", "event_sponsorships"]) if (!(L.get("patrocinio") ?? "").includes(`from ${t} s where s.payer_user_id = u.id and s.status in ('activo', 'reservado') and s.card_pm is not null and s.auto_renew`)) falla(G, D, 0, `DINERO.patrocinio: ${t} que se renueva con su tarjeta, por quien lo paga`);
  if (!(L.get("devolucion") ?? "").includes("or devolucion_solo_en_alerta(array[u.id])")) falla(G, D, 0, "DINERO.devolucion: un dinero que solo quedó en una alerta por decidir también frena la fusión");
  // Lo que se cobra después con la tarjeta guardada: el plan que sigue o que vuelve solo, y la renta sin cerrar; en una cuenta ya fusionada, los que siguen con su tarjeta.
  const j = (k) => (L.get(k) ?? "").replace(/\s+/g, " "), DE = (x) => `where ${x}.user_id in (u.id, cuenta_que_queda(u.id)) and (${x}.user_id = u.id or (tarjeta_ajena(${x}.payment_method, ${x}.user_id) and not tarjeta_ajena(${x}.payment_method, u.id)))`;
  if (!j("plan").includes(`from plan_subscriptions s ${DE("s")} and (s.status = 'active' or (s.status = 'paused' and (s.paused_until is not null or s.account_wait_at is not null or s.pause_reason is not null)))`)) falla(G, D, 0, "DINERO.plan: un plan activo, o en una pausa que termina sola, frena la fusión; y en una ya fusionada, el que sigue con su tarjeta");
  if (!j("renta").includes(`from rentals r ${DE("r")} and (r.status in ('held', 'out') or (r.status = 'back' and r.settle_cents is null and (coalesce(r.late_status in ('asked', 'disputed', 'accepted'), false) or (r.gap_cents > 0 and coalesce(r.gap_decided_cents, 1) > 0) or coalesce(r.damage_status in ('asked', 'disputed', 'accepted'), false))))`)) falla(G, D, 0, "DINERO.renta: una renta apartada, en la calle o devuelta sin cerrar frena la fusión; y en una ya fusionada, la que sigue con su tarjeta");
  for (const k of ["plan", "renta", "comida", "evento"]) if (T0.has(k) && (!T0.get(k)[2].includes("Dile: «") || !T0.get(k)[3].includes("Tell them: “"))) falla(G, D, 0, `DINERO.${k}: solo la persona puede cerrarlo, y la hoja trae qué decirle («Dile», “Tell them”)`);
  // Toda columna con una tarjeta que puede cobrar después (COLUMNAS, guardián tarjetaDepende) frena la fusión aquí, o está en TARJETA_APARTE con su porqué.
  const TD = "guardianes/fragmentos/tarjeta-depende.mjs", col = existsSync(TD) ? [...readFileSync(TD, "utf8").matchAll(/^  "(\w+)\.\w+": "/gm)].map((m) => m[1]) : [];
  if (col.length < 10) falla(G, TD, 0, "no se pudo leer COLUMNAS: qué tablas guardan una tarjeta que cobra después");
  for (const t of new Set(col)) if (!TARJETA_APARTE[t] && !new RegExp(`(?:from|join) ${t} \\w`).test(d)) falla(G, D, 0, `${t}: cobra después con una tarjeta guardada, la tarjeta no pasa con la fusión y nadie dijo si frena (DINERO) o por qué no (TARJETA_APARTE)`);
  // (2)
  const i = f.indexOf("export async function fusionar("), cuerpo = i < 0 ? "" : f.slice(i), cuentas = cuerpo.indexOf("for update of u"), mira = cuerpo.indexOf("const falta = await dineroAtras(c, o.desde)"),
    para = cuerpo.search(/if \(falta\.length\) return \{ ok: false/), mueve = cuerpo.indexOf("insert into user_blocks");
  if (cuentas < 0 || mira < cuentas || para < mira || mueve < para) falla(G, F, 0, "fusionar mira el dinero con las cuentas bloqueadas y antes de mover, y no sigue si falta algo");
  for (const t of ["plan_subscriptions", "rentals"]) if (!new RegExp(`async function candadosDeLoVivo\\([\\s\\S]*?select id from ${t} where user_id = \\$1::uuid and [^\`]*order by id for update[\\s\\S]*?\\n\\}`).test(f)) falla(G, F, 0, `fusionar toma ${t} antes de mirar: la persona puede estar reanudándolo o cambiando su tarjeta`);
  // La tarjeta que se quedó en la otra cuenta no paga: su plan y su renta piden una suya sin esperar a que falle un cobro (tarjeta_ajena, 1382).
  for (const [x, y] of [["apps/web/lib/planes.ts", "or tarjeta_ajena(s.payment_method, s.user_id)) as \"sinTarjeta\""], ["apps/web/lib/rentas.ts", "tarjeta_ajena($1, $2::uuid)"]]) if (!sinComent(x).includes(y)) falla(G, x, 0, "un plan o una renta con la tarjeta de otra cuenta suya pide una tarjeta (tarjeta_ajena)");
  if (!readFileSync(CF, "utf8").includes("solo si escribe con la cuenta que se va") || !readFileSync(CF, "utf8").includes("only if they write from the account that goes away")) falla(G, CF, 0, "lo que tiene la cuenta que se va solo se le cuenta a quien escribe con ella (ES/EN)");
  for (const x of ["apps/web/lib/planes.ts", "apps/web/lib/rentas.ts"]) if (/err === "tarjeta_(?:quitada|ajena)"/.test(sinComent(x)) || !/noEstaGuardada\((?:y\.)?err \?\? undefined\)/.test(sinComent(x))) falla(G, x, 0, "el aviso de una tarjeta que ya no sirve vale también para la que se quedó en otra cuenta (noEstaGuardada)");
  // (3)
  if (!/await dineroAtras\(c, desde\)/.test(sinComent("apps/web/lib/datos/al-unir.ts")) || !/await AU\.porQueNo\(/.test(sinComent("apps/web/lib/admin-colas.ts"))) falla(G, "apps/web/lib/datos/al-unir.ts", 0, "la hoja de la fusión dice lo mismo que mira fusionar (dineroAtras)");
  if (!/r\.frena\.some\(\(x\) => x\.es\.includes\("Dile: «"\)\)/.test(sinComent(CF))) falla(G, CF, 0, "la hoja dice qué contarle a la persona cuando solo ella puede cerrarlo («Dile»)");
  if (!/r\.frena\.map\(/.test(sinComent(CF))) falla(G, CF, 0, "la hoja enseña cada cosa que falta");
  // (4)
  const li = d.slice(d.indexOf("export async function fusionesConDinero("));
  if (!/c\.query<[^(]*\(ATRAS, \[F\.map/.test(li) || !/u\.status = 'merged'/.test(li)) falla(G, D, 0, "la lista de Colas usa la misma lista (DINERO) sobre las cuentas fusionadas");
  if (!/if \(!s\.puede\("usr", "ver"\)\) return \{ L: \[\], hay: 0 \}/.test(li) || !/u\.home_city_id = any \(\$1::text\[\]\)/.test(li)) falla(G, D, 0, "la lista de Colas es para quien ve cuentas, y solo de sus ciudades");
  if (!/ve = L\.filter\(\(f\) => s\.puede\(f\.ve, "ver"\)\)/.test(d) || !/textos\(K\.get\(x\.id\) \?\? \[\], s\)/.test(li)) falla(G, D, 0, "la lista de Colas da el detalle del dinero solo a quien ve esa sección");
  if (!/fusionesConDinero\(s\)/.test(sinComent(P)) || !/<FusionesConDinero /.test(sinComent(C))) falla(G, P, 0, "Colas enseña las cuentas ya fusionadas con dinero atrás");
  // (5)
  const monto = new Set();
  for (const x of readdirSync(M).filter((y) => y.endsWith(".sql"))) for (const m of readFileSync(`${M}/${x}`, "utf8").matchAll(/create table (?:if not exists )?(\w+) \(([\s\S]*?)\n\);/g)) if (/\n\s+\w*(?:_cents|_coins)\s/.test(m[2])) monto.add(m[1]);
  const T = new Set(filas(leer()).filter((x) => x.rol === "persona" && x.fusion !== "mover").map((x) => x.tabla));
  for (const t of T) if (monto.has(t) && !new RegExp(`(?:from|join) ${t} \\w`).test(d) && !SIN_FRENO[t]) falla(G, D, 0, `${t}: guarda montos de una persona, la fusión no la mueve y nadie dijo si frena (DINERO) o por qué no (SIN_FRENO)`);
}
