import "server-only";
import type { PoolClient } from "pg";

/* 24 dic (S-113) · Qué IMPIDE unir dos cuentas hasta que se resuelva, en la que se va, en la que queda o en las dos, y qué hacer antes. Lo que cuelga de una persona se decide así:
     pasa      el mapa de datos (fusion = «mover») con CON_LA_OTRA, y LO_VIVO: los dos en fusionar.ts.
     se queda  SE_QUEDA, con su porqué: guardianes/fragmentos/fusion-lleva-lo-pagado.mjs. Una columna nueva sin clasificar no sube.
     impide    IMPIDE, aquí; y el dinero de la que se va, en fusion-dinero.ts (DINERO) y su Mandao en camino (MANDAO_VIVO). No se repiten aquí.
   Se mira al pedirla (acciones-usuarios.ts), se muestra en Colas › Cambios sensibles y se vuelve a mirar al aplicarla (fusionar), con las dos cuentas bloqueadas.
   A la persona no se le dice el motivo (A_LA_PERSONA). El equipo lee el detalle de lo que su rol puede ver; de lo demás, a quién pedírselo.
   Guardián alUnirCuentas. Prueba: pruebas/e2e/fusion-impide.cjs. */
export type Bi = { es: string; en: string };
export const A_LA_PERSONA: Bi = { es: "No se pueden unir ahora; escríbenos.", en: "They can’t be merged right now; write to us." };

export type Lado = "desde" | "hacia";
/* `hay`: condición SQL sobre la cuenta (alias u, de users). `en`: en qué cuenta se mira. `ve`: la sección del Super Admin cuyo «ver» deja leer el detalle. */
export type Impide = { en: "las dos" | "la que se va" | "la que queda"; ve: string; que: Bi; hacer: Bi };
export const IMPIDE: Record<string, Impide> = {
  sancion: { en: "las dos", ve: "usr",
    que: { es: "tiene una sanción activa", en: "has an active sanction" },
    hacer: { es: "Resuélvela en Usuarios 360° o espera a que venza.", en: "Resolve it in Users 360° or wait for it to expire." } },
  sancionReparto: { en: "las dos", ve: "dlv",
    que: { es: "está suspendida o baneada como repartidora", en: "is suspended or banned as a courier" },
    hacer: { es: "Resuélvelo en Repartidores o espera a que venza.", en: "Resolve it in Couriers or wait for it to expire." } },
  sancionOtra: { en: "las dos", ve: "conf",
    que: { es: "tiene un dispositivo bloqueado o el alcohol en pausa por el equipo", en: "has a blocked device or alcohol paused by the team" },
    hacer: { es: "Resuélvelo en Usuarios 360° › Confianza antes de unirlas.", en: "Resolve it in Users 360° › Trust before merging." } },
  equipo: { en: "las dos", ve: "usr",
    que: { es: "es del equipo de To’Latino, activa o en pausa", en: "is on the To’Latino team, active or paused" },
    hacer: { es: "Un Admin le quita el lugar en Sistema › Equipo.", en: "An Admin removes them in System › Team." } },
  casa: { en: "las dos", ve: "usr",
    que: { es: "es una cuenta de la casa (anfitrión o revisión de las tiendas)", en: "is a house account (host or store review)" },
    hacer: { es: "Las cuentas de la casa no se unen.", en: "House accounts are not merged." } },
  papeles: { en: "las dos", ve: "dlv",
    que: { es: "tiene un perfil de repartidor con papeles", en: "has a courier profile with documents" },
    hacer: { es: "Mientras sus papeles estén guardados, las dos cuentas siguen separadas. Revísalo en Repartidores.", en: "While their documents are on file, the two accounts stay separate. Review it in Couriers." } },
  cobro: { en: "las dos", ve: "tx",
    que: { es: "tiene una cuenta de cobro de repartidor", en: "has a courier payout account" },
    hacer: { es: "Mientras la tenga, las dos cuentas siguen separadas.", en: "While it has one, the two accounts stay separate." } },
  // Lo de la que se va lo mira DINERO (fusion-dinero.ts): saldo, pago, ajuste y entrega.
  saldo: { en: "la que queda", ve: "tx",
    que: { es: "tiene saldo de repartidor, un pago en camino o un ajuste sin decidir", en: "has a courier balance, a payout on its way or an undecided adjustment" },
    hacer: { es: "Espera a que se le pague y decide el ajuste en Repartidores.", en: "Wait until it is paid and decide the adjustment in Couriers." } },
  entrega: { en: "la que queda", ve: "dlv",
    que: { es: "está haciendo una entrega", en: "is making a delivery" },
    hacer: { es: "Espera a que la termine.", en: "Wait until they finish it." } },
  viaje: { en: "las dos", ve: "dlv",
    que: { es: "lleva un pedido o un viaje abierto como repartidora o chofer", en: "has an open order or trip as a courier or driver" },
    hacer: { es: "Espera a que termine o asígnalo a otra persona.", en: "Wait for it to finish or assign it to someone else." } },
  reparto: { en: "la que se va", ve: "dlv",
    que: { es: "está en el equipo de reparto de un negocio", en: "is on a business’s delivery team" },
    hacer: { es: "El negocio la quita de su equipo y, después de unirlas, invita al teléfono de la cuenta que queda.", en: "The business removes them and, after the merge, invites the phone of the account that stays." } },
  puerta: { en: "la que se va", ve: "evt",
    que: { es: "trabaja en la puerta de un negocio", en: "works the door for a business" },
    hacer: { es: "El negocio la quita de Puerta y, después de unirlas, invita al teléfono de la cuenta que queda.", en: "The business removes them from Door and, after the merge, invites the phone of the account that stays." } },
  negocio: { en: "la que se va", ve: "neg",
    que: { es: "tiene un negocio, es de su equipo, lo está reclamando o paga su plan", en: "owns a business, is on its team, is claiming one or pays for its plan" },
    hacer: { es: "Transfiere el negocio (o quítale el acceso en Equipo), decide el reclamo y cambia quién paga el plan.", en: "Transfer the business (or remove their access in Team), decide the claim and change who pays for the plan." } },
  beta: { en: "la que se va", ve: "apps",
    que: { es: "prueba una app (beta de las tiendas)", en: "is testing an app (store beta)" },
    hacer: { es: "Quítala en Apps y, después de unirlas, invita a la cuenta que queda.", en: "Remove them in Apps and, after the merge, invite the account that stays." } },
  promotor: { en: "la que se va", ve: "mkt",
    que: { es: "es promotora, o trajo un negocio que sigue en proceso", en: "is a promoter, or brought a business that is still in progress" },
    hacer: { es: "Retira su código en Crecimiento; con negocios traídos sin cerrar, espera a que se paguen.", en: "Retire their code in Growth; while referred businesses are still open, wait until they are paid." } },
};
export type Motivo = { clave: string; lado: Lado };

/* Lo que impide unirlas, ahora. Quien llama declaró al equipo o al sistema en su transacción (lee tablas con RLS).
   La consulta es fija y una sola (la comprueba sql9u): de cada cuenta de $1, las claves de IMPIDE que tiene ahora. Ante la duda no se unen: sin respuesta cuenta como que sí. */
export async function motivosParaNoUnir(c: PoolClient, desde: string, hacia: string): Promise<Motivo[]> {
  const r = (await c.query<{ id: string; k: string[] }>(`with reparte as (select d.id, d.user_id, d.status from delivery_drivers d where d.user_id = any ($1::uuid[]))
  select u.id::text, array_remove(array[
    case when coalesce((cuenta_estado(u.status, u.status_until) in ('muted', 'suspended', 'banned') or exists (select 1 from sanctions x where x.target_kind = 'user' and x.target_id = u.id::text and x.lifted_at is null
        and (x.ends_at is null or x.ends_at > now()) and x.kind in ('mute7', 'nopub', 'susp14', 'ban'))), true)
      then 'sancion' end,
    case when coalesce((repartidor_sancionado(u.id) is not null or exists (select 1 from driver_profiles p where p.user_id = u.id and p.indep_status = 'suspended')), true)
      then 'sancionReparto' end,
    case when coalesce((exists (select 1 from blocked_devices b where b.user_id = u.id and b.lifted_at is null) or alcohol_bloqueado('user', u.id::text)), true)
      then 'sancionOtra' end,
    case when coalesce((exists (select 1 from staff_members s where s.user_id = u.id and s.status in ('active', 'paused'))), true)
      then 'equipo' end,
    case when coalesce((u.kind <> 'person' or exists (select 1 from review_accounts r where r.user_id = u.id and r.active)), true)
      then 'casa' end,
    case when coalesce((exists (select 1 from driver_profiles p where p.user_id = u.id and p.indep_status in ('applying', 'review', 'active', 'paused')) or exists (select 1 from driver_documents d where d.user_id = u.id and d.purged_at is null)
        or exists (select 1 from driver_background_checks b where b.user_id = u.id and b.status not in ('expired', 'cancelled'))
        or exists (select 1 from driver_alcohol_certs a where a.user_id = u.id and a.purged_at is null and a.status <> 'withdrawn')), true)
      then 'papeles' end,
    case when coalesce((exists (select 1 from driver_stripe_accounts a where a.user_id = u.id)), true)
      then 'cobro' end,
    case when coalesce((exists (select 1 from driver_balances b where b.user_id = u.id and b.balance_cents <> 0)
        or exists (select 1 from driver_payouts p where p.user_id = u.id and p.status in ('created', 'in_transit')) or exists (select 1 from driver_adjust_requests q where q.user_id = u.id and q.status = 'pending')), true)
      then 'saldo' end,
    case when coalesce((exists (select 1 from reparte r join delivery_legs l on l.driver_id = r.id where r.user_id = u.id and l.status in ('accepted', 'at_pickup', 'picked_up', 'at_dropoff', 'returning'))), true)
      then 'entrega' end,
    case when coalesce((exists (select 1 from reparte r join operations o on o.driver_id = r.id where r.user_id = u.id and o.status = 'confirmed' and coalesce(o.stage, '') <> 'delivered')
        or exists (select 1 from reparte r join trip_runs t on t.driver_id = r.id where r.user_id = u.id and t.status in ('scheduled', 'departed'))), true)
      then 'viaje' end,
    case when coalesce((exists (select 1 from reparte r where r.user_id = u.id and r.status in ('active', 'invited'))), true)
      then 'reparto' end,
    case when coalesce((exists (select 1 from door_staff p where p.user_id = u.id and p.status in ('active', 'invited'))), true)
      then 'puerta' end,
    case when coalesce((exists (select 1 from businesses b where b.owner_user_id = u.id and b.status <> 'merged') or exists (select 1 from business_members m join businesses b on b.id = m.business_id where m.user_id = u.id and m.status = 'active' and b.status <> 'merged')
        or exists (select 1 from claims c where c.user_id = u.id and c.status = 'pending') or exists (select 1 from subscriptions s where s.payer_user_id = u.id and s.status <> 'ended')), true)
      then 'negocio' end,
    case when coalesce((exists (select 1 from beta_testers b where b.user_id = u.id and b.removed_at is null)), true)
      then 'beta' end,
    case when coalesce((exists (select 1 from promo_codes k where k.promoter_user_id = u.id and k.retired_at is null) or exists (select 1 from business_referrals r where r.promoter_user_id = u.id and r.status = 'traido')), true)
      then 'promotor' end
  ]::text[], null) as k from users u where u.id = any ($1::uuid[])`, [[desde, hacia]])).rows;
  return (["desde", "hacia"] as const).flatMap((lado) => {
    const k = r.find((x) => x.id === (lado === "desde" ? desde : hacia))?.k ?? [];
    return Object.keys(IMPIDE).filter((clave) => k.includes(clave) && IMPIDE[clave]!.en !== (lado === "desde" ? "la que queda" : "la que se va")).map((clave) => ({ clave, lado }));
  });
}

/* Lo que lee el equipo: qué hay, en cuál cuenta y qué hacer; si su rol no ve esa sección, solo en cuál cuenta. */
const SECCION: Record<string, Bi> = { usr: { es: "Usuarios", en: "Users" }, dlv: { es: "Repartidores", en: "Couriers" }, conf: { es: "Confianza y seguridad", en: "Trust and safety" }, tx: { es: "Transacciones", en: "Transactions" },
  evt: { es: "Eventos y boletos", en: "Events and tickets" }, neg: { es: "Negocios", en: "Businesses" }, apps: { es: "Apps", en: "Apps" }, mkt: { es: "Crecimiento", en: "Growth" } };
export function decirMotivos(m: Motivo[], ve: (seccion: string) => boolean): { que: Bi; hacer: Bi }[] {
  const vistos = new Set<string>();
  return m.flatMap(({ clave, lado }) => {
    const i = IMPIDE[clave]!, puede = ve(i.ve), s = SECCION[i.ve]!;
    if (!puede) { if (vistos.has(`${lado}:${i.ve}`)) return []; vistos.add(`${lado}:${i.ve}`); }
    const cual = lado === "desde" ? { es: "La cuenta que se va", en: "The account that goes away" } : { es: "La cuenta que queda", en: "The account that stays" };
    return [puede ? { que: { es: `${cual.es} ${i.que.es}.`, en: `${cual.en} ${i.que.en}.` }, hacer: i.hacer }
      : { que: { es: `${cual.es} tiene algo por resolver.`, en: `${cual.en} has something to resolve.` }, hacer: { es: `Lo ve quien tiene acceso a ${s.es}: pídeselo.`, en: `Someone with access to ${s.en} can see it: ask them.` } }];
  });
}
export const enUnaLinea = (d: { que: Bi; hacer: Bi }[]): Bi => ({ es: `No se pueden unir todavía. ${d.map((x) => `${x.que.es} ${x.hacer.es}`).join(" ")}`, en: `They can’t be merged yet. ${d.map((x) => `${x.que.en} ${x.hacer.en}`).join(" ")}` });
