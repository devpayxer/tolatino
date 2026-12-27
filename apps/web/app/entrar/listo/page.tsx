import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { leerRotulo } from "@/lib/app-nativa-comun";
import { yo } from "@/lib/cuenta";
import { negociosMenu } from "@/lib/panel";

export const dynamic = "force-dynamic";

/* 27 dic · A dónde va quien acaba de entrar sin venir de ningún lado: con negocio, directo a su panel (el último que abrió); los demás, a Mi cuenta.
   En la app To'Latino (la de vecinos) siempre a Mi cuenta: el panel se abre en la app Negocios. No da permisos: el panel decide otra vez quién entra. */
export default async function Page() {
  const [u, h] = await Promise.all([yo(), headers()]);
  if (!u?.first_name) redirect("/entrar");
  if (leerRotulo(h.get("user-agent"))?.app === "cliente") redirect("/cuenta");
  const n = (await negociosMenu(u.id).catch(() => []))[0];
  redirect(n ? `/panel/${n.id}` : "/cuenta");
}
