import { DibujoCliente } from "@tolatino/ui/limpio-dibujos";
import { clienteLimpio } from "@/lib/cliente-limpio";
import { yo } from "@/lib/cuenta";
import { db } from "@/lib/db";
import { ubicacion } from "@/lib/ubicacion";
import { idioma } from "@/lib/idioma";
import { reposterias } from "@/lib/medida";
import { titulo } from "@/lib/titulo";
import { Otras } from "./Otras";

export const dynamic = "force-dynamic";
export const generateMetadata = titulo("Pasteles a la medida · To'Latino", "Custom cakes · To'Latino");

/* C-7c · Las reposterías de una ciudad que hoy hacen pasteles a la medida. ?menos=<negocio>: las de su ciudad, sin él. */
export default async function Page({ searchParams }: { searchParams: Promise<{ menos?: string }> }) {
  const [sp, lang, limpio] = await Promise.all([searchParams, idioma(), clienteLimpio()]), menos = typeof sp.menos === "string" && /^[A-Za-z0-9_-]{1,40}$/.test(sp.menos) ? sp.menos : null;
  const c = menos ? (await db().query<{ c: string }>(`select city_id as c from businesses where id = $1`, [menos])).rows[0]?.c : undefined;
  const L = await reposterias(c ?? (await ubicacion(await yo())).c.id, menos);
  return <Otras L={L} es={lang === "es"} limpio={limpio} dib={limpio && !L.length ? <DibujoCliente k="i-cake" n={130} /> : null} />;
}
