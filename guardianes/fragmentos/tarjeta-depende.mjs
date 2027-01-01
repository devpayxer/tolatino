// 23 dic (POR-2) · Guardián tarjetaDepende (dinero): una tarjeta de la que depende algo vivo no se quita, y nada se guarda con una que se está quitando.
//   (1) toda columna de la base que guarda una tarjeta está clasificada aquí, y la que puede cobrar después la mira queDependeDe (lib/tarjeta-depende.ts);
//   (2) quitar: en su transacción, con las tarjetas de la persona tomadas y siempre en el mismo orden, vuelve a hacer la lista, se detiene si hay algo y solo entonces marca;
//       Stripe va después y, si no contesta, lo retoma el barrido. Nadie más marca ni desliga una tarjeta;
//   (3) quien guarda una tarjeta para después la toma antes (tarjeta-viva › fijarTarjeta) y el «no» lo detiene;
//   (4) un «cada semana» lee su tarjeta y, si no tiene, la del Mandao del que nació (la que llega por join), en todas las consultas;
//   (5) «Usar esta en su lugar» solo cambia la tarjeta: ni reanuda ni cobra;
//   (6) un plan que queda en pausa porque su tarjeta ya no está se lo dice ese día a la persona y al negocio.
// Lo carga cargarFragmentos. Al revés: pruebas/alreves/alrevesTarjetaDepende.cjs. Lo que pasa de verdad: pruebas/e2e/tarjeta-depende.cjs.
const G = "tarjetaDepende";
export const NOMBRE = G;
const L = "apps/web/lib/", T = `${L}tarjeta-depende.ts`, V = `${L}tarjeta-viva.ts`, A = "apps/web/app/(app)/pago/acciones.ts", M = "packages/db/migrations";
// La columna → cómo la mira queDependeDe (un trozo de su consulta), o null con su razón.
const COLUMNAS = {
  "subscriptions.card_pm": "s.card_pm = $2 and s.status in ('trial', 'active', 'canceling', 'past_due')",
  "plan_subscriptions.payment_method": "s.payment_method = $2 and s.status in ('active', 'paused')",
  "rentals.payment_method": "r.payment_method = $2 and (r.status in ('held', 'out') or (r.status = 'back'",
  "sponsorships.card_pm": "from sponsorships s join businesses g on g.id = s.business_id where s.payer_user_id = $1::uuid and s.card_pm = $2",
  "event_sponsorships.card_pm": "from event_sponsorships s join events e on e.id = s.event_id where s.payer_user_id = $1::uuid and s.card_pm = $2",
  "mandao_recurrences.pm": "coalesce(r.pm, m.pm) = $2 and r.status in ('active', 'paused')",
  "mandao_orders.pm": "m.pm = $2 and (o.status in ('pending', 'confirmed', 'change_proposed')",
  "payments.payment_method": "p.payment_method = $2 and p.status = 'held'",
  "reservation_guarantees.pm": "cuenta_que_queda(m.user_id) = cuenta_que_queda($1::uuid) and m.pm = $2 and m.status in ('active', 'due', 'disputed', 'charging')",
  "semana_clientes.pm": "w.user_id = $1::uuid and w.pm = $2 and w.estado <> 'terminado'",
  "catering_eventos.pm": "o.user_id = $1::uuid and e.pm = $2 and o.status = 'confirmed' and e.resto in ('por_cobrar', 'fallo')",
  "chef_semanas.pm": "w.user_id = $1::uuid and w.pm = $2 and w.estado <> 'terminado'",
  "offsession_charges.pm": "from offsession_charges q where q.pm = $2",
  "subscription_charges.pm": "from subscription_charges k where k.pm = $2",
  "payment_actions.pm": "from payment_actions pa where pa.user_id = $1::uuid and pa.pm = $2 and pa.status = 'pendiente' and pa.expires_at > now()",
  "mesa_pagos.pm": null, // C-11b · con la persona delante y se cobra en ese momento; el que quedó en camino lo mira offsession_charges.pm
  "card_attempts.pm": null, // un intento con la persona delante: se retiene en ese momento y no se vuelve a cobrar; lo que quedó retenido lo mira payments
  "payment_methods.stripe_pm_id": null, // la tarjeta misma
};
const ES_PM = /^(?:pm|\w+_pm|payment_method|stripe_pm_id|payment_method_id)$/;
// Quien escribe la tarjeta de algo que se cobra después. La renovación de un patrocinio copia la del que se renueva con su cobro en camino: quitarla ya espera.
const GUARDA = /(?:insert into (?:subscriptions|plan_subscriptions|rentals|sponsorships|event_sponsorships|mandao_orders|mandao_recurrences|semana_clientes) \([^)]*\b(?:card_pm|payment_method|pm)\b|update (?:subscriptions|plan_subscriptions|rentals|sponsorships|event_sponsorships|mandao_recurrences|semana_clientes|\$\{T\}) set [^`]*?\b(?:card_pm|payment_method|pm) = \$\d)/g;
const EXENTAS = new Set(["patrocinio.ts:vencerUno", "patrocinio-evento.ts:vencerUnoEvt"]);
const u = (t) => t.replace(/\s+/g, " ");
const cuerpo = (t, n) => { const i = t.search(new RegExp(`(?:export )?async function ${n}\\(`)); return i < 0 ? "" : u(t.slice(i, t.indexOf("\n}", i))); };
const orden = (t, ...p) => { let k = -1; for (const x of p) { k = t.indexOf(x, k + 1); if (k < 0) return false; } return true; };

export function tarjetaDepende({ existsSync, falla, sinComent, readdirSync, readFileSync, archivos }) {
  for (const f of [T, V, A]) if (!existsSync(f)) return falla(G, f, 0, "falta un archivo de quitar una tarjeta");
  const t = sinComent(T), dep = cuerpo(t, "queDependeDe");
  // (1)
  const vistas = new Set();
  for (const f of readdirSync(M).filter((x) => x.endsWith(".sql")).sort()) {
    let tabla = null, crea = false;
    readFileSync(`${M}/${f}`, "utf8").split("\n").forEach((l0, n) => {
      const l = l0.replace(/--.*$/, ""), c = /^\s*create table (?:if not exists )?(?:public\.)?(\w+)\s*\(/i.exec(l), a = /^\s*alter table (?:if exists )?(?:only )?(?:public\.)?(\w+)/i.exec(l);
      if (c) { tabla = c[1]; crea = true; } else if (a) { tabla = a[1]; crea = false; }
      const nombres = [...l.matchAll(/add column (?:if not exists )?(\w+)/gi)].map((m) => m[1]);
      if (tabla && crea) { const m = /^(?:\s*create table [^(]*\()?\s*(\w+)\s+text\b/i.exec(l); if (m) nombres.push(m[1]); for (const x of l.matchAll(/,\s*(\w+)\s+text\b/gi)) nombres.push(x[1]); }
      for (const x of nombres) if (tabla && ES_PM.test(x)) { const k = `${tabla}.${x}`; vistas.add(k); if (!(k in COLUMNAS)) falla(G, `${M}/${f}`, n + 1, `${k} guarda una tarjeta y no está clasificada: ¿qué pasa si la persona la quita? (queDependeDe y COLUMNAS)`); }
      if (/\)?;\s*$/.test(l) && (!crea || /^\s*\)/.test(l))) tabla = null;
    });
  }
  for (const [k, q] of Object.entries(COLUMNAS)) {
    if (!vistas.has(k)) falla(G, M, 0, `no encuentro la columna ${k}: cambió de nombre o el guardián no está mirando donde debe`);
    if (q && !dep.includes(q)) falla(G, T, 0, `queDependeDe no mira ${k}: algo que se cobra después se quedaría sin su tarjeta`);
  }
  // (2)
  const qu = cuerpo(t, "quitarLaTarjeta");
  if (!orden(qu, "await tx(async (c)", "m.status = 'active' order by m.id for update", "if (queda && !T.some((x) => x.pm === queda)) return { ok: false", "await queDependeDe(c, uid, pm)", "if (depende.length) return { ok: false", "set status = 'removed'", "}); if (r.ok && pasarela.modoDe(pm) === \"stripe\") await desligar(pm)")) falla(G, T, 0, "quitarLaTarjeta: tomar las tarjetas, volver a hacer la lista, detenerse, marcar y solo después Stripe, en ese orden");
  if (!t.includes("await quitarLaTarjeta(uid, de, a);")) falla(G, T, 0, "usar otra en su lugar: la elegida tiene que seguir guardada al quitar la primera");
  if (!qu.includes("detach_due_at = case when $2::boolean then now()")) falla(G, T, 0, "la que falta desligar en Stripe queda anotada al marcarla");
  if (!/if \(ok\) await c\.query\(`update payment_methods set detach_due_at = null/.test(cuerpo(t, "desligar")) || !sinComent(`${L}barrido.ts`).includes("barrerDesligues()")) falla(G, T, 0, "lo que Stripe no soltó lo retoma el barrido hasta que lo suelte");
  if (!/return quitarLaTarjeta\(u\.id, pm\);/.test(cuerpo(sinComent(A), "quitarTarjeta"))) falla(G, A, 0, "quitarTarjeta quita por lib/tarjeta-depende.ts");
  for (const f of archivos.filter((x) => /^apps\/web\/.*\.tsx?$/.test(x) && x !== T && existsSync(x))) {
    const x = sinComent(f);
    if (/\/detach`/.test(x) || /update payment_methods set [^`]*status = 'removed'/.test(x)) falla(G, f, 0, "quita o desliga una tarjeta por su cuenta: solo quitarLaTarjeta");
    // (3)
    if (!f.startsWith(L)) continue;
    for (const m of x.matchAll(GUARDA)) {
      const nom = [...x.slice(0, m.index).matchAll(/^(?:export )?async function (\w+)\(/gm)].at(-1)?.[1] ?? "?", b = cuerpo(x, nom), en = u(m[0]), corto = `${f.slice(L.length)}:${nom}`;
      if (EXENTAS.has(corto)) continue;
      const antes = b.slice(0, b.indexOf(en));
      if (!/await (?:fijarTarjeta|tomarTarjeta)\(/.test(antes)) falla(G, f, x.slice(0, m.index).split("\n").length, `${nom} guarda una tarjeta para cobrarla después sin tomarla antes (fijarTarjeta)`);
      else if (!/if \(!fj\.ok\) return|\.ok\) return "quitada"|await tomarTarjeta\(/.test(antes)) falla(G, f, x.slice(0, m.index).split("\n").length, `${nom}: toma la tarjeta, pero el «no» no lo detiene`);
    }
    // (4)
    for (const m of x.matchAll(/`[^`]*\bmandao_recurrences r\b[^`]*`/g)) if (/\bm\.pm\b/.test(m[0].replace(/coalesce\(r\.pm, m\.pm\)/g, ""))) falla(G, f, x.slice(0, m.index).split("\n").length, "un «cada semana» lee la tarjeta de su primer Mandao sin mirar la suya (coalesce(r.pm, m.pm))");
  }
  const fi = cuerpo(sinComent(V), "fijarTarjeta");
  if (!orden(fi, "await ponerAcceso(c, { usuario: userId })", "for share`", 'm.st === "active" ? { ok: true } : { ok: false, codigo: "tarjeta_quitada"')) falla(G, V, 0, "fijarTarjeta toma la fila (for share) y dice que no a la quitada");
  if (!/if \(!fj\.ok\) throw new TarjetaFuera/.test(cuerpo(sinComent(`${L}mandao-cliente.ts`), "tomarTarjeta"))) falla(G, `${L}mandao-cliente.ts`, 0, "tomarTarjeta deshace el Mandao si la tarjeta ya no está");
  // (5)
  const pl = cuerpo(sinComent(`${L}planes.ts`), "planCliente"), pr = cuerpo(sinComent(`${L}suscripcion.ts`), "cambiarTarjetaPro");
  if (!/planCliente\(uid, d\.ref, "tarjeta", a, true\)/.test(t) || !orden(pl, "if (soloTarjeta) { await c.query(`update plan_subscriptions set payment_method = $2, updated_at = now()", "then 'active' else status end")) falla(G, `${L}planes.ts`, 0, "usar otra en su lugar solo cambia la tarjeta del plan: no lo reanuda ni cobra hoy");
  if (!pr.includes("update subscriptions set card_pm = $2, updated_at = now() where business_id = $1`")) falla(G, `${L}suscripcion.ts`, 0, "usar otra en su lugar solo cambia la tarjeta de Pro: no decide seguir ni deshace el paso a Free");
  // (6) 25 dic · El aviso de «tu tarjeta ya no está guardada» sale una vez por mes; el intento que deja el plan en pausa tiene su propia llave y dice que quedó en pausa, a las dos partes.
  const fp = cuerpo(sinComent(`${L}planes.ts`), "falloPlan"), st = fp.slice(fp.indexOf("if (sinTarjeta) {"));
  if (!st.includes("unaVez = u.pausa ? `plan_sin_tarjeta:${y.ref}:pausa:${id}` : ") || !st.includes("sigue: u.pausa ? SIGUE_PAUSA : SIGUE_SIN_TARJETA") || !st.includes('tpl: u.pausa ? "biz_plan_sin_tarjeta_pausa" : "biz_plan_sin_tarjeta"')) falla(G, `${L}planes.ts`, 0, "el intento que deja el plan en pausa por falta de tarjeta avisa ese día a las dos partes, con su propia llave");
}
