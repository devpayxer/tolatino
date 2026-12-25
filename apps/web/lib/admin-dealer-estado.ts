import "server-only";
import { HOY_ADMIN } from "./admin-cuota";
import { db } from "./db";
import type { TemaDealer } from "./dealer-estado";

/* 24 dic (Va-1f) · Catálogo › Cargo del dealer: lo que manda hoy por estado (dealer_rules, 1051), los estados con ciudades y cuántos dealers tiene cada uno, y el aviso al equipo de lo que hay
   que volver a mirar. Nada se edita ni se borra: se pone una fila nueva con su fuente. */
export type FilaReglaDealer = { st: string; topic: TemaDealer; mode: "cap" | "none"; num: number | null; alt: number | null; years: number | null; desde: string; hasta: string; vencida: boolean; vieja: boolean; fuente: string; url: string | null; quien: string | null };
export type ReglasDealerAdmin = { hoy: string; reglas: FilaReglaDealer[]; estados: { st: string; dealers: number }[] };
export async function reglasDealerAdmin(): Promise<ReglasDealerAdmin> {
  const [r, e] = await Promise.all([
    db().query<FilaReglaDealer>(`select distinct on (r.scope, r.topic) r.scope as st, r.topic, r.mode, r.num, r.alt, r.years, r.as_of::text as desde, r.expires_on::text as hasta, r.expires_on <= ${HOY_ADMIN} as vencida,
        (r.topic = 'doc_fee' and extract(year from r.as_of) < extract(year from ${HOY_ADMIN})) as vieja, r.source as fuente, r.source_url as url, nullif(trim(coalesce(u.first_name, '') || ' ' || coalesce(u.last_name, '')), '') as quien
      from dealer_rules r left join users u on u.id = r.created_by where r.as_of <= ${HOY_ADMIN} order by r.scope, r.topic, r.as_of desc, r.id desc`),
    db().query<{ st: string; dealers: number; hoy: string }>(`select ci.state as st, count(b.id)::int as dealers, ${HOY_ADMIN}::text as hoy from cities ci left join businesses b on b.city_id = ci.id and b.category_id = 'NEG-DEALER' and b.status = 'active'
      where ci.state is not null group by ci.state order by ci.state`),
  ]);
  return { hoy: e.rows[0]?.hoy ?? "", reglas: r.rows, estados: e.rows.map(({ st, dealers }) => ({ st, dealers })) };
}

const REGLA = { doc_fee: { es: "Tope del cargo del dealer", en: "Dealer fee cap" }, max_rate: { es: "Tasa máxima de una venta a plazos", en: "Maximum rate on an installment sale" }, car_tax: { es: "Impuesto de carros del estado", en: "State car tax" }, tax: { es: "Impuesto de Venta de Autos", en: "Car sales tax" } } as const;
const TEMAS: TemaDealer[] = ["doc_fee", "max_rate", "car_tax"];
/* Al empezar el año (el tope del cargo se ajusta en enero), a 30 días de vencer, vencida o sin poner: un aviso a cada Admin, una vez por estado, regla y motivo. Solo estados con dealers. */
export async function avisarReglasDealer(): Promise<number> {
  const d = await reglasDealerAdmin(), L: { st: string; topic: TemaDealer | "tax"; clave: string; motivo: { es: string; en: string } }[] = [];
  const en30 = new Date(Date.parse(`${d.hoy}T12:00:00Z`) + 30 * 86400000).toISOString().slice(0, 10), anio = d.hoy.slice(0, 4);
  for (const e of d.estados) if (e.dealers > 0) for (const topic of TEMAS) {
    const r = d.reglas.find((x) => x.st === e.st && x.topic === topic);
    if (!r) L.push({ st: e.st, topic, clave: "falta", motivo: topic === "car_tax" ? { es: "falta, y sin eso no se sabe si un carro a cambio baja el impuesto ahí", en: "it is missing, and without it we cannot tell if a trade-in lowers the tax there" } : { es: "falta, y sin ella los dealers de ese estado no pueden anunciarlo", en: "it is missing, and dealers there cannot show it without it" } });
    else if (r.vencida) L.push({ st: e.st, topic, clave: `vencida:${r.hasta}`, motivo: { es: "ya venció y dejó de aplicarse", en: "it expired and no longer applies" } });
    else if (r.vieja) L.push({ st: e.st, topic, clave: `anio:${anio}`, motivo: { es: `empezó ${anio} y el número es del año pasado`, en: `${anio} started and the number is from last year` } });
    else if (r.hasta <= en30) L.push({ st: e.st, topic, clave: `vence:${r.hasta}`, motivo: { es: "vence en menos de 30 días", en: "it expires in less than 30 days" } });
  }
  // S12 · Una ciudad con dealers y sin impuesto: sus carros están en borrador esperándolo.
  for (const x of (await db().query<{ id: string; n: string; st: string }>(`select ci.id, ci.name as n, ci.state as st from cities ci where exists (select 1 from businesses b where b.city_id = ci.id and b.category_id = 'NEG-DEALER' and b.status = 'active')
      and not exists (select 1 from tax_rules t where t.city_id = ci.id and t.category_id = 'NEG-DEALER' and t.effective_from <= now())`)).rows)
    L.push({ st: x.st, topic: "tax", clave: x.id, motivo: { es: `falta en ${x.n}, y sus carros están en borrador`, en: `it is missing in ${x.n}, and cars there are drafts` } });
  if (!L.length) return 0;
  const equipo = (await db().query<{ id: string }>(`select user_id::text as id from staff_members where role = 'admin' and status = 'active'`)).rows;
  const { avisar } = await import("./avisos"), { estadoNombre } = await import("./estados");
  let n = 0;
  await (await import("./barrido-uno")).cadaUno("reglasDealer", L, (x) => `${x.st}:${x.topic}`, async (x) => {
    const ref = `${x.st}:${x.topic}:${x.clave}`;
    for (const u of equipo) {
      if ((await db().query(`select 1 where exists (select 1 from notifications where user_id = $2::uuid and tpl = 'dealer_regla_revisar' and ref_kind = 'dealer_regla_revisar' and ref_id = $1)`, [ref, u.id])).rowCount) continue; // a cada Admin, una vez
      await avisar(u.id, "dealer_regla_revisar", { estado: estadoNombre(x.st), regla: REGLA[x.topic], motivo: x.motivo }, { href: x.topic === "tax" ? "/admin/planes?tab=tax" : "/admin/catalogo?tab=dealer", ref: ["dealer_regla_revisar", ref], sinSms: true }).then(() => { n++; }, () => undefined);
    }
  });
  return n;
}
