import { redirect } from "next/navigation";
import { yo } from "@/lib/cuenta";
import { drivePuedeLlevar } from "@/lib/drive-encendido";
import { idioma } from "@/lib/idioma";
import { perfilDe } from "@/lib/perfil";
import { yoMarco } from "../yo";
import { Perfil } from "./Perfil";
import { titulo } from "@/lib/titulo";

export const generateMetadata = titulo("Perfil · To'Latino", "Profile · To'Latino");
export const dynamic = "force-dynamic";

/* USR-PERFIL (diseño profV): nombre, apellido, cómo te dicen, correo, foto; teléfono y mi ciudad. */
export default async function Page() {
  const [u, lang] = await Promise.all([yo(), idioma()]);
  if (!u?.first_name) redirect(`/entrar?volver=${encodeURIComponent("/cuenta/perfil")}`);
  const [p, me, drive] = await Promise.all([perfilDe(u.id), yoMarco(u, lang === "es"), drivePuedeLlevar()]);
  if (!p) redirect("/entrar");
  return <Perfil p={p} es={lang === "es"} yo={me} drive={drive} />;
}
