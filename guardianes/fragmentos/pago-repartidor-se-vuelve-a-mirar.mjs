// Seguridad · S-114 (24 dic) · Guardián pagoRepartidorSeVuelveAMirar (dinero: CE, nace con su «al revés»). Afirma:
//   (a) ejecutarPago mira con candado (pausa, revisión) antes de transferir y otra vez antes del payout, en cada intento; lo frenado espera y sale en la cola del equipo.
//   (b) La base abre la revisión con toda sanción grave (baneo siempre), en la misma transacción y con la cuenta de pagos tomada; con ella abierta no nace un pago.
//   (d) Una disputa del cliente con su banco no espera nada; el baneo de la cuenta por fraude o seguridad abre la revisión; pasados los 7 días se paga o se sigue con motivo; el cargo de un
//       «Cobrar ahora» que hicimos esperar vuelve una vez (1350).
//   (c) La cierra solo quien decide pagos, con su nota; el barrido termina el aviso y la alerta, y la que pasa los 7 días avisa otra vez.
// Al revés: pruebas/alreves/alrevesPagoRepartidorSeMira.cjs. De punta a punta: pruebas/e2e/s114-pago-repartidor.cjs.
import { readFileSync, readdirSync } from "node:fs";
const cuerpoFn = (t, n) => { const m = new RegExp(`function ${n}\\b`).exec(t); return m ? t.slice(m.index, t.indexOf("\n}", m.index) + 2) : ""; };
export const NOMBRE = "pagoRepartidorSeVuelveAMirar";
export function pagoRepartidorSeVuelveAMirar({ falla, sinComent }) {
  const G = NOMBRE, RD = "apps/web/lib/repartidor-dinero.ts", F = "apps/web/lib/repartidor-freno.ts", A = "apps/web/lib/repartidor-admin.ts", MG = "packages/db/migrations/";
  const uno = (t) => String(t ?? "").replace(/\s+/g, " "), pide = (f, t, L) => { for (const [re, q] of L) if (!re.test(t)) falla(G, f, 0, q); };
  const rd = sinComent(RD), fr = sinComent(F), ad = sinComent(A), ep = uno(cuerpoFn(rd, "ejecutarPago"));
  pide(RD, ep, [
    [/const mira = p\.vieja \? null : await mirarPago\(id, p\.u, \(c\) => c\.query\( `update driver_payouts set sent_at = .* if \(mira\?\.freno\) return esperarFrenado\(id, p, mira\.freno\);.*pasarela\.transferir\(/, "ejecutarPago: antes de transferir se mira con candado, en cada intento, y lo frenado espera"],
    [/const antes = await mirarPago\(id, p\.u, async \(\) => null\); if \(antes\.freno\) return esperarFrenado\(id, p, antes\.freno\); const po = await pasarela\.pagarCuentaRepartidor\(/, "ejecutarPago: y otra vez justo antes de mandarlo al banco"],
  ]);
  pide(RD, uno(cuerpoFn(rd, "pagarSemana")), [[/not exists \(select 1 from driver_pay_holds h where h\.user_id = a\.user_id and h\.released_at is null\)/, "pagarSemana: quien está en revisión no entra al pago del lunes"]]);
  pide(RD, uno(cuerpoFn(rd, "barrerPagos")), [[/await terminarRevisiones\(B\);/, "barrerPagos: termina los avisos y las alertas de las revisiones abiertas"]]);
  const pp = uno(cuerpoFn(rd, "pausarPagos"));
  if (!(pp.indexOf('s.puede("tx", "aprobar")') >= 0 && pp.indexOf("esSuPersona(") > 0 && pp.indexOf("cerrarRevision(c, s.id, userId, m, null, s.cities)") > pp.indexOf("esSuPersona("))) falla(G, RD, 0, "pausarPagos: la revisión la cierra quien decide pagos, nunca sobre su propia cuenta");
  const al = uno(cuerpoFn(rd, "pagosAlSaldo"));
  if (!/s\.puede\("tx", "aprobar"\).*esDeSuCiudad\(s, userId\).*esSuPersona\(c, s\.id, userId\).*sent_at is null and transfer_id is null order by driver_payouts\.id for update.*and status = 'created' and sent_at is null returning/.test(al)) falla(G, RD, 0, "pagosAlSaldo: solo quien decide pagos, y solo un pago que nunca se mandó, con candado");
  const mp = uno(cuerpoFn(fr, "mirarPago")), o = ["from driver_payouts where id = $1::bigint for update", "from driver_stripe_accounts where user_id = $1::uuid for update", "select driver_pago_freno($1::uuid)", "await marcar(c)"].map((x) => mp.indexOf(x));
  if (o.some((x, i) => x < 0 || (i && x < o[i - 1])) || !/return freno \? \{ freno \} :/.test(mp)) falla(G, F, 0, "mirarPago: toma el pago y la cuenta, mira qué lo frena y solo entonces marca que se manda");
  pide(F, uno(cuerpoFn(fr, "pagoEnEspera")), [[/alertarOReabrir\("driver_hold", `repartidor:\$\{p\.u\}`/, "pagoEnEspera: el equipo lo ve en sus alertas, una por persona"]]);
  pide(F, uno(cuerpoFn(fr, "avisarRevision")), [[/"drv_pago_revision".*unaVez: `drv-rev:\$\{h\.id\}`/, "avisarRevision: la persona lo lee, una vez"], [/if \(h\.vencida && !h\.sigue\) await D\.recordarCadaDia\("driver_hold", `repartidor-vencida:\$\{u\}`/, "avisarRevision: pasados los 7 días el equipo recibe otra alerta cada día"]]);
  pide(A, uno(cuerpoFn(ad, "sancionar")), [[/const grave = que === "suspension_grave" \|\| que === "baneo"/, "sancionar: baneo, y suspensión por seguridad o fraude, son graves"], [/\[uid, city, kind, d \|\| 0, m, inc, s\.id, grave\]/, "sancionar: lo grave llega a la base"], [/if \(grave\) await avisarRevision\(uid\)/, "sancionar: se lo dice a la persona y al equipo"]]);
  pide(A, uno(cuerpoFn(ad, "levantarSancion")), [[/s\.puede\("tx", "aprobar"\) \? await cerrarRevision\(c, s\.id, x\.uid, m, id\) : 0/, "levantarSancion: solo quien decide pagos cierra su revisión"]]);
  // La base: lo último que dice cada función.
  const M = readdirSync(MG).filter((x) => x.endsWith(".sql")).sort(), sql = uno(M.filter((x) => x >= "1005").map((x) => readFileSync(MG + x, "utf8").replace(/--.*$/gm, "")).join("\n"));
  const fn = (n) => { const i = sql.toLowerCase().lastIndexOf(`create or replace function ${n}(`), j = sql.toLowerCase().lastIndexOf(`create or replace function public.${n}(`), k = Math.max(i, j); return k < 0 ? "" : sql.slice(k, sql.indexOf("$", sql.indexOf("end", k) + 3)); };
  const MI = MG + "1005_pagos_repartidor_en_revision.sql";
  pide(MI, fn("driver_sanctions_grave"), [[/new\.grave := case new\.kind when 'baneo' then true when 'aviso' then false else new\.grave end;/, "la base: un baneo siempre es grave"]]);
  pide(MI, fn("driver_sanctions_revision"), [[/from driver_stripe_accounts a where a\.user_id = new\.user_id for update; if not exists \(select 1 from driver_stripe_accounts a .* then return null; end if; insert into driver_pay_holds/, "la base: la revisión se abre con la cuenta de pagos tomada"]]);
  pide(MI, fn("driver_payouts_revision"), [[/if exists \(select 1 from driver_pay_holds h where h\.user_id = new\.user_id and h\.released_at is null\) then raise exception/, "la base: en revisión no nace un pago"]]);
  pide(MI, fn("driver_pago_freno"), [[/a\.payouts_paused\) then 'pausa'/, "driver_pago_freno: mira la pausa"], [/h\.released_at is null\) then 'revision'/, "driver_pago_freno: mira la revisión"]]);
  const MJ = MG + "1350_pagos_repartidor_decidir_revision.sql";
  if (!fn("driver_retenido") || /disputes/.test(fn("driver_retenido") + fn("driver_pago_freno"))) falla(G, MJ, 0, "una disputa del cliente con su banco no retiene ni frena el dinero del repartidor: To'Latino absorbe");
  pide(F, uno(cuerpoFn(fr, "pagoEnEspera")), [[/set fee_waived_at = now\(\) where id = \$1::bigint and status = 'created' and kind = 'instant' and fee_cents > 0 and fee_waived_at is null and driver_cargo_puede_volver\(id\) and driver_pago_freno\(user_id\) is not null/, "pagoEnEspera: el cargo de un «Cobrar ahora» que hicimos esperar vuelve solo"]]);
  pide(MJ, fn("driver_ledger_antes"), [[/p\.amount_cents \+ case when p\.fee_waived_at is null then p\.fee_cents else 0 end/, "driver_ledger_antes: un pago que falla no devuelve otra vez el cargo que ya volvió"]]);
  const MK = MG + "1383_cargo_vuelve_si_no_salio.sql";
  pide(MK, fn("driver_cargo_puede_volver"), [[/select p\.transfer_id is null and \(p\.sent_at is null or .*g\.result = 'no_hallado' and g\.at >= p\.updated_at \+ interval '1 hour' from gateway_checks g where g\.subject_kind = 'driver_payouts' and g\.subject_id = p\.id order by g\.at desc, g\.id desc limit 1\), false\)/, "la base: el cargo vuelve sin transferencia y, si se intentó, con la última consulta en «no la tiene» una hora después"]]);
  pide(RD, uno(cuerpoFn(rd, "esperarFrenado")), [[/await preguntarSiSalio\(id\).*return pagoEnEspera\(id, p, freno\)/, "esperarFrenado: antes de devolver el cargo se le pregunta a Stripe"]]);
  pide(RD, uno(cuerpoFn(rd, "preguntarSiSalio")), [[/K\.tocaConsultar\("driver_payouts", id\).*K\.consultar\(.*resultado === "hecho" && v\?\.stripe && \(await anotarTransferencia\(id, v\.stripe, det\)\)/, "preguntarSiSalio: la consulta común, y la transferencia que Stripe tiene se anota"]]);
  pide(MK, fn("driver_payouts_cargo_vuelve"), [[/if not driver_cargo_puede_volver\(old\.id\) or new\.transfer_id is not null then new\.fee_waived_at := null; return new; end if;/, "la base: el cargo no vuelve si el dinero salió o no se sabe"], [/if old\.fee_waived_at is not null or old\.status <> 'created' or new\.status <> 'created' then raise exception/, "la base: el cargo vuelve una vez, antes de que el pago salga"]]);
  if (!/driver_pay_holds h where h\.user_id = new\.user_id and h\.released_at is null\) then raise exception/.test(fn("driver_payouts_cargo_vuelve"))) falla(G, MJ, 0, "la base: el cargo solo vuelve con sus pagos en pausa o en revisión");
  const sg = uno(cuerpoFn(fr, "seguirRevision"));
  if (!/s\.puede\("tx", "aprobar"\).*m\.length < 3.*esSuPersona\(c, s\.id, u\).*h\.review_by <= now\(\).*city_id = any\(\$2::text\[\]\).*for update.*insert into driver_pay_hold_keeps.*await auditar\(/.test(sg)) falla(G, F, 0, "seguirRevision: quien decide pagos, con su motivo, en sus ciudades, nunca sobre su cuenta, y queda en la auditoría");
  pide(RD, uno(cuerpoFn(rd, "barrerPagos")), [[/avisarDisputasDeFraude\(B\)/, "barrerPagos: la disputa por fraude de un viaje suyo se le avisa al equipo"]]);
  pide(MJ, sql, [[/create trigger sanctions_revision_pagos after insert on sanctions for each row when \(new\.kind = 'ban' and new\.target_kind = 'user' and new\.ban_class in \('fraude', 'seguridad'\)\) execute function sanctions_revision_pagos\(\);/, "la base: el baneo de la cuenta por fraude o seguridad abre la revisión de sus pagos"]]);
  pide("apps/web/lib/dinero-alertas.ts", uno(cuerpoFn(sinComent("apps/web/lib/dinero-alertas.ts"), "alertasDinero")), [[/if \(solo === "todo" && !antes\) \{ const u = \(await leer\(true\)\)\.rows; r\.rows\.unshift\(\.\.\.u\);/, "alertasDinero: la revisión que pasó sus 7 días va primero"]]);
  pide(MI, sql, [
    [/create trigger driver_sanctions_revision after insert on driver_sanctions for each row when \(new\.grave\) execute function driver_sanctions_revision\(\);/, "la base: toda sanción grave abre su revisión"],
    [/create trigger driver_payouts_revision before insert on driver_payouts for each row/, "la base: el freno corre al crear el pago"],
    [/review_by timestamptz not null default now\(\) \+ interval '7 days'/, "la base: la revisión tiene su fecha, 7 días"],
    [/create trigger driver_pay_holds_antes before update or delete on driver_pay_holds/, "la base: una revisión solo se cierra; no se alarga ni se borra"],
  ]);
}
