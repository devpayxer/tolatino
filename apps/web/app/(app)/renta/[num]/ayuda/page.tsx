import { notFound, redirect } from "next/navigation";
import { yo } from "@/lib/cuenta";
import { rentaVista } from "@/lib/rentas";

export const dynamic = "force-dynamic";

/* Seguridad · S-86 · Ayuda con una renta: Soporte, con el número ya puesto. Solo quien la apartó. */
export default async function Page({ params }: { params: Promise<{ num: string }> }) {
  const [{ num }, u] = await Promise.all([params, yo()]);
  if (!u) redirect(`/entrar?volver=${encodeURIComponent(`/renta/${num}/ayuda`)}`);
  if (!(await rentaVista(u.id, num))) notFound();
  redirect(`/soporte?nuevo=1&tema=cita&op=${encodeURIComponent(num)}`);
}
