import { notFound, redirect } from "next/navigation";
import { yo } from "@/lib/cuenta";
import { db } from "@/lib/db";
import { idioma } from "@/lib/idioma";
import { esDelNegocio, paraEscribir } from "@/lib/resenas";
import { Escribir } from "./Escribir";
import { titulo } from "@/lib/titulo";
import { clienteLimpio } from "@/lib/cliente-limpio";

export const dynamic = "force-dynamic";
export const generateMetadata = titulo("Escribir reseña · To'Latino", "Write a review · To'Latino");

/* APP-NEG-RESENA (prototipo revWVals): escribir o editar la reseña. Sin sesión → Entra y vuelve aquí. Con reseña ya
   publicada y fuera de las 48 h → su estado. ?pedido = el pedido o la mesa que la hace verificada; ?e = estrellas. */
export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ pedido?: string; e?: string }> }) {
  const [{ id }, lang, u, sp] = await Promise.all([params, idioma(), yo(), searchParams]);
  const aqui = `/n/${id}/resena${sp.pedido || sp.e ? `?${new URLSearchParams({ ...(sp.pedido ? { pedido: sp.pedido } : {}), ...(sp.e ? { e: sp.e } : {}) })}` : ""}`;
  if (!u?.first_name) redirect(`/entrar?volver=${encodeURIComponent(aqui)}`);
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id)) notFound();
  if (await esDelNegocio(db(), id, u.id)) redirect(`/n/${id}`); // dueño o equipo activo: no reseña su propio negocio
  const numero = typeof sp.pedido === "string" && /^[A-Z0-9-]{1,20}$/i.test(sp.pedido) ? sp.pedido : null;
  const d = await paraEscribir(id, u.id, numero, lang);
  if (!d) notFound();
  if (d.mia && !d.mia.puede) redirect(`/n/${id}/resena/tuya`);
  const e = Number(sp.e);
  const nombre = `${u.first_name}${u.last_name ? ` ${u.last_name.slice(0, 1).toUpperCase()}.` : ""}`;
  return <Escribir limpio={await clienteLimpio()} d={d} es={lang === "es"} nombre={nombre} estrellas={Number.isInteger(e) && e >= 1 && e <= 5 ? e : 0} />;
}
