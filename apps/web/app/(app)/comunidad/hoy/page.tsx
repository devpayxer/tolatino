import { enComunidad } from "@/lib/comunidad";
import { yo } from "@/lib/cuenta";
import { hoyEnElBarrio } from "@/lib/hoy";
import { catHoy } from "@/lib/hoy-comun";
import { nuevos } from "@/lib/categoria";
import { armarTarjetas } from "@/lib/tarjetas";
import { tarjetasLimpias } from "@/lib/tarjetas-limpias";
import { idioma } from "@/lib/idioma";
import { textosT } from "@/lib/cms";
import { ubicacion } from "@/lib/ubicacion";
import { compraDigitalAqui } from "@/lib/tiendas/reglas";
import { conCuenta } from "../sesion";
import { HoyPublico, HoyVecino } from "./Hoy";
import { clienteLimpio } from "@/lib/cliente-limpio";
import { IconoCliente } from "@tolatino/ui/limpio-iconos";
import { HoyPublicoNuevo, HoyVecinoNuevo } from "../limpio/PuertaMas";

export const dynamic = "force-dynamic";

/* APP-COM-HOY · Hoy en el barrio. Es lo único de la Comunidad abierto a todos (fase5-comunidad.md §6 #13): solo negocios y lo que ellos
   publicaron en Novedades (< 24 h), nunca nada de vecinos. Quien ya entró a la Comunidad lo ve dentro del módulo (pestaña junto a
   Conversación); sin cuenta, con su propio marco y la invitación a entrar. Chips por categoría en la URL (?c=comida). Sin avisos hoy:
   «Nuevos en el barrio» (prototipo: vacío → Nuevos). */
export default async function Page({ searchParams }: { searchParams: Promise<{ c?: string }> }) {
  const [u, sp, lang] = await Promise.all([yo(), searchParams, idioma()]);
  const loc = await ubicacion(u), C = catHoy(sp.c), es = lang === "es";
  const [d, limpio] = await Promise.all([hoyEnElBarrio(loc.c.id, C.cat, null, loc), clienteLimpio()]);
  const [vacio, TX] = await Promise.all([d.historias.length ? Promise.resolve([]) : (async () => (limpio ? tarjetasLimpias : armarTarjetas)(loc.ciudad, await nuevos(loc, 6), lang, u?.id ?? null))(), textosT(lang)]);
  const vende = await compraDigitalAqui(); // KF · en las apps no se ofrece Pro
  const tx = { hoy: TX.todayTag, llamar: TX.call };
  const dib = limpio ? { gente: <IconoCliente k="k-gente" n={96} />, pagina: <IconoCliente k="k-pagina" n={76} /> } : {};
  if (u?.first_name && (await enComunidad(u.id)).ok) {
    const s = await conCuenta("/comunidad/hoy");
    if (limpio) return <HoyVecinoNuevo es={s.es} yo={s.me} ciudad={loc.c.name} cat={C.k} d={d} vende={vende} nuevos={vacio} tx={tx} dib={dib} />;
    return <HoyVecino es={s.es} yo={s.me} ciudad={loc.c.name} cat={C.k} d={d} vende={vende} nuevos={vacio} tx={tx} />;
  }
  if (limpio) return <HoyPublicoNuevo es={es} ciudad={loc.c.name} estado={loc.c.state} cat={C.k} d={d} vende={vende} nuevos={vacio} conSesion={!!u} tx={tx} dib={dib} />;
  return <HoyPublico es={es} ciudad={loc.c.name} estado={loc.c.state} cat={C.k} d={d} vende={vende} nuevos={vacio} conSesion={!!u} tx={tx} />;
}
