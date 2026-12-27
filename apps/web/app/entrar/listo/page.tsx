import { redirect } from "next/navigation";
import { yo } from "@/lib/cuenta";
import { negociosMenu } from "@/lib/panel";

export const dynamic = "force-dynamic";

/* 27 dic · A dónde va quien acaba de entrar sin venir de ningún lado: con negocio, directo a su panel (el último que abrió); los demás, a Mi cuenta.
   En las apps lo decide antes el middleware (destinoEnApp): cada una abre lo suyo. No da permisos: el panel decide otra vez quién entra. */
export default async function Page() {
  const u = await yo();
  if (!u?.first_name) redirect("/entrar");
  const n = (await negociosMenu(u.id).catch(() => []))[0];
  redirect(n ? `/panel/${n.id}` : "/cuenta");
}
