import { redirect } from "next/navigation";
import { yo } from "@/lib/cuenta";
import { idioma } from "@/lib/idioma";
import { misPlanesRentas, misReservas } from "@/lib/mi-cuenta";
import { yoMarco } from "../yo";
import { Citas } from "./Citas";
import { titulo } from "@/lib/titulo";
import { clienteLimpio } from "@/lib/cliente-limpio";
import { DibujoCliente } from "@tolatino/ui/limpio-dibujos";

export const generateMetadata = titulo("Citas y reservas · To'Latino", "Bookings · To'Latino");
export const dynamic = "force-dynamic";

/* USR-CITAS (diseño citasV): próximas y pasadas. Hoy, las reservaciones de mesa; las citas de belleza, salud y autos
   se suman con sus fases. */
export default async function Page({ searchParams }: { searchParams: Promise<{ f?: string; antes?: string }> }) {
  const [u, lang, sp] = await Promise.all([yo(), idioma(), searchParams]);
  if (!u?.first_name) redirect(`/entrar?volver=${encodeURIComponent("/cuenta/citas")}`);
  const f = sp.f === "past" ? "past" : "up";
  const [d, me, otros] = await Promise.all([misReservas(u.id, f, typeof sp.antes === "string" ? sp.antes : null), yoMarco(u, lang === "es"), misPlanesRentas(u.id)]);
  return <Citas dib={(await clienteLimpio()) ? <DibujoCliente k="k-citas" n={112} /> : undefined} d={d} f={f} es={lang === "es"} yo={me} pagina={!!sp.antes} otros={otros.filter((x) => x.abierto === (f === "up"))} />;
}
