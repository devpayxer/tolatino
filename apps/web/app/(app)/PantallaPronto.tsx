import { IconoCliente } from "@tolatino/ui/limpio-iconos";
import { ciudades, miCiudad, pronto } from "@/lib/ciudad";
import { clienteLimpio } from "@/lib/cliente-limpio";
import type { Lang } from "@/lib/idioma";
import type { Ubicacion } from "@/lib/ubicacion";
import { CiudadPronto } from "./CiudadPronto";
import { ProntoNuevo } from "./limpio/PuertaCiudad";

/* Inicio, Negocios, categorías, Buscar, Abierto ahora y Mapa muestran APP-CIUDAD-PRONTO cuando la ciudad que estás
   viendo todavía no abre (prototipo isPronto). */
export async function PantallaPronto({ loc, lang, userId }: { loc: Ubicacion; lang: Lang; userId: string | null }) {
  const [p, mi] = await Promise.all([pronto(loc.c, userId), ciudades().then((cs) => miCiudad(userId, cs))]);
  if (await clienteLimpio()) return <ProntoNuevo p={p} lang={lang} miCiudad={mi.n} arte={<IconoCliente k="k-pin" n={132} />} />;
  return <CiudadPronto p={p} lang={lang} miCiudad={mi.n} />;
}
