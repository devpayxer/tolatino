import { redirect } from "next/navigation";
import { yo } from "@/lib/cuenta";
import { idioma } from "@/lib/idioma";
import { misGuardados } from "@/lib/mi-cuenta";
import { misEventos } from "@/lib/rsvp";
import { veloriosGuardados } from "@/lib/velorio";
import { yoMarco } from "../yo";
import { Guardados } from "./Guardados";
import { titulo } from "@/lib/titulo";
import { negociosPorId } from "@/lib/categoria";
import { tarjetasLimpias } from "@/lib/tarjetas-limpias";
import { ubicacion } from "@/lib/ubicacion";
import { clienteLimpio } from "@/lib/cliente-limpio";
import { DibujoCliente } from "@tolatino/ui/limpio-dibujos";

export const generateMetadata = titulo("Guardados · To'Latino", "Saved · To'Latino");
export const dynamic = "force-dynamic";

/* USR-FAVORITOS (diseño favV): negocios que guardas o sigues, platos y productos (9t), vacantes, novedades y (6b) eventos: a los que vas y los que
   guardaste. */
export default async function Page({ searchParams }: { searchParams: Promise<{ f?: string }> }) {
  const [u, lang, sp] = await Promise.all([yo(), idioma(), searchParams]);
  if (!u?.first_name) redirect(`/entrar?volver=${encodeURIComponent("/cuenta/guardados")}`);
  const [d, me, ev, vel] = await Promise.all([misGuardados(u.id, lang), yoMarco(u, lang === "es"), misEventos(u.id, lang === "es"), veloriosGuardados(u.id)]);
  const f = sp.f === "items" || sp.f === "vac" || sp.f === "nov" || sp.f === "evt" || sp.f === "pub" || sp.f === "vel" ? sp.f : "biz";
  const limpio = await clienteLimpio();
  const tarjetas = limpio && f === "biz" && d.negocios.length ? await ubicacion(u).then(async (loc) => { const L = await negociosPorId(loc, d.negocios.map((x) => x.id)); return tarjetasLimpias(loc.ciudad, L, lang, u.id); }) : [];
  return <Guardados tarjetas={tarjetas} dib={limpio ? <DibujoCliente k="k-cora" n={130} /> : undefined} d={d} ev={ev} vel={vel} f={f} es={lang === "es"} yo={me} />;
}
