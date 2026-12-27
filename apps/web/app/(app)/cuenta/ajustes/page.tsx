import { redirect } from "next/navigation";
import { yo } from "@/lib/cuenta";
import { idioma } from "@/lib/idioma";
import { misNegocios, negociosMenu } from "@/lib/panel";
import { ciudadDe } from "@/lib/perfil";
import { yoMarco } from "../yo";
import { Ajustes } from "./Ajustes";
import { titulo } from "@/lib/titulo";

export const generateMetadata = titulo("Ajustes · To'Latino", "Settings · To'Latino");
export const dynamic = "force-dynamic";

/* USR-AJUSTES (diseño setV): idioma y letra más grande, mi ciudad, avisos, privacidad, tu negocio, cerrar sesión y borrar. */
export default async function Page() {
  const [u, lang] = await Promise.all([yo(), idioma()]);
  if (!u?.first_name) redirect(`/entrar?volver=${encodeURIComponent("/cuenta/ajustes")}`);
  const [c, me, negs, abre] = await Promise.all([ciudadDe(u.id), yoMarco(u, lang === "es"), misNegocios(u.id), negociosMenu(u.id)]);
  return <Ajustes es={lang === "es"} yo={me} ciudad={c.name ? `${c.name}, ${c.estado}` : null} negocio={abre[0] ?? null} letra={!!u.letra} pasar={negs.filter((n) => n.kind === "owner").map((n) => ({ id: n.id, name: n.name }))} />;
}
