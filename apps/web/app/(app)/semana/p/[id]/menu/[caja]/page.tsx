import { notFound, redirect } from "next/navigation";
import { clienteLimpio } from "@/lib/cliente-limpio";
import { yo } from "@/lib/cuenta";
import { idioma } from "@/lib/idioma";
import { miMenu } from "@/lib/semana";
import { titulo } from "@/lib/titulo";
import { Platos } from "./Platos";

export const dynamic = "force-dynamic";
export const generateMetadata = titulo("Tus platos · To'Latino", "Your meals · To'Latino");

/* C-10 · Los platos de una semana suya (caja = semana_cajas.id). */
export default async function Page({ params }: { params: Promise<{ id: string; caja: string }> }) {
  const [{ id, caja }, lang, u, limpio] = await Promise.all([params, idioma(), yo(), clienteLimpio()]);
  if (!u?.first_name) redirect(`/entrar?volver=${encodeURIComponent(`/semana/p/${id}/menu/${caja}`)}`);
  const m = await miMenu(u.id, caja);
  if (!m || m.plan !== id) notFound();
  // La clave: al cambiar lo guardado, la pantalla parte de lo nuevo.
  return <Platos key={m.platos.map((p) => `${p.id}:${p.mio}`).join()} m={m} es={lang === "es"} limpio={limpio} />;
}
