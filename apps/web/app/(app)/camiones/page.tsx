import { DibujoCliente } from "@tolatino/ui/limpio-dibujos";
import type { Metadata } from "next";
import { camionesHoy } from "@/lib/camion";
import { clienteLimpio } from "@/lib/cliente-limpio";
import { BASE_URL } from "@/lib/correo";
import { yo } from "@/lib/cuenta";
import { diaLargo } from "@/lib/encargos-comun";
import { idioma } from "@/lib/idioma";
import { millas } from "@/lib/mapa-geo";
import { ubicacion } from "@/lib/ubicacion";
import { PantallaPronto } from "../PantallaPronto";
import { Camiones } from "./Camiones";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  return { title: `${(await idioma()) === "es" ? "Camiones hoy" : "Food trucks today"} · To'Latino`, alternates: { canonical: `${BASE_URL()}/camiones` } };
}
/* C-9 (dibujo camion-hoy) · Los camiones de hoy en la ciudad: quién está ahora y quién llega. */
export default async function Page() {
  const [lang, u, limpio] = await Promise.all([idioma(), yo(), clienteLimpio()]), loc = await ubicacion(u);
  if (loc.c.status !== "on") return <PantallaPronto loc={loc} lang={lang} userId={u?.id ?? null} />;
  const L = (await camionesHoy(loc.ciudad)).map((x) => ({ ...x, mi: Math.round(millas([loc.lat, loc.lng], [x.lat, x.lng]) * 10) / 10 }));
  const hoy = new Intl.DateTimeFormat("en-CA", { timeZone: loc.c.tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date()), d = diaLargo(hoy);
  return <Camiones L={L} yo={[loc.lat, loc.lng]} sub={`${loc.c.name} · ${lang === "es" ? d.es : d.en}`} es={lang === "es"} limpio={limpio} pin={limpio ? <DibujoCliente k="i-truck" n={34} /> : null} vacio={limpio && !L.length ? <DibujoCliente k="i-truck" n={130} /> : null} />;
}
