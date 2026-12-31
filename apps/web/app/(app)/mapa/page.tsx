import { yo } from "@/lib/cuenta";
import { idioma } from "@/lib/idioma";
import { ubicacion } from "@/lib/ubicacion";
import { PantallaPronto } from "../PantallaPronto";
import { Mapa } from "./Mapa";
import { titulo } from "@/lib/titulo";
import { clienteLimpio } from "@/lib/cliente-limpio";
import { MapaNuevo } from "../limpio/Puerta";
import { vistaMapa, type SPMapa } from "./vista";

export const dynamic = "force-dynamic";
export const generateMetadata = titulo("Mapa · To'Latino", "Map · To'Latino");

/* APP-NEG-MAPA (diseño «Mapa»): pines + lista con los filtros de donde vienes. Los datos los arma ./vista.ts, que también usa el mapa dentro de la lista de categoría (app nueva). */
export default async function Page({ searchParams }: { searchParams: Promise<SPMapa> }) {
  const [sp, lang, u] = await Promise.all([searchParams, idioma(), yo()]);
  const loc = await ubicacion(u);
  if (loc.c.status !== "on") return <PantallaPronto loc={loc} lang={lang} userId={u?.id ?? null} />;
  const limpio = await clienteLimpio(), M = limpio ? MapaNuevo : Mapa;
  return <M v={await vistaMapa(sp, lang, loc, limpio)} />;
}
