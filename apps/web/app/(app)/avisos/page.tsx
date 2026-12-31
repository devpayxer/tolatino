import { redirect } from "next/navigation";
import { misAvisos, marcarVistos, negociosDeAvisos } from "@/lib/avisos";
import { yo } from "@/lib/cuenta";
import { idioma } from "@/lib/idioma";
import { yoMarco } from "../cuenta/yo";
import { Bandeja } from "./Bandeja";
import { titulo } from "@/lib/titulo";
import { clienteLimpio } from "@/lib/cliente-limpio";

export const generateMetadata = titulo("Notificaciones · To'Latino", "Notifications · To'Latino");
export const dynamic = "force-dynamic";

/* APP-NOTIF · Centro de notificaciones (el prototipo lo nombra; sin pantalla en el diseño: se compone con el marco de Mi
   cuenta). 18 dic · Como Facebook: abrirla apaga el número de la campana (vistos); cada aviso sigue «Nueva» hasta tocarlo o «Marcar todo como leído». */
export default async function Page({ searchParams }: { searchParams: Promise<{ antes?: string }> }) {
  const [u, lang, sp] = await Promise.all([yo(), idioma(), searchParams]);
  if (!u?.first_name) redirect(`/entrar?volver=${encodeURIComponent("/avisos")}`);
  const [d, me] = await Promise.all([misAvisos(u.id, typeof sp.antes === "string" ? sp.antes : null), yoMarco(u, lang === "es")]);
  const [caras] = await Promise.all([(await clienteLimpio()) ? negociosDeAvisos(u.id, d.filas.map((x) => x.id)) : undefined, marcarVistos(u.id)]);
  return <Bandeja d={d} es={lang === "es"} yo={me} pagina={!!sp.antes} caras={caras} />;
}
