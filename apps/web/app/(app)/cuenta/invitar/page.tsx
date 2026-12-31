import { redirect } from "next/navigation";
import { yo } from "@/lib/cuenta";
import { numeroVecino } from "@/lib/direcciones";
import { idioma } from "@/lib/idioma";
import { miCodigo, misInvitados } from "@/lib/invitar";
import { yoMarco } from "../yo";
import { Invitar } from "./Invitar";
import { titulo } from "@/lib/titulo";
import { clienteLimpio } from "@/lib/cliente-limpio";
import { IconoCliente } from "@tolatino/ui/limpio-iconos";

export const generateMetadata = titulo("Invita vecinos · To'Latino", "Invite neighbors · To'Latino");
export const dynamic = "force-dynamic";

/* USR-INVITAR (diseño invV): tu código «NOMBRE-N» y tu enlace /i/{código}; tus invitados (se unió · participa). Cuenta para Capitán; sin
   dinero ni premios (fase5-comunidad.md §6 #22; lib/invitar.ts). */
export default async function Page() {
  const [u, lang] = await Promise.all([yo(), idioma()]);
  if (!u?.first_name) redirect(`/entrar?volver=${encodeURIComponent("/cuenta/invitar")}`);
  const [me, nv, code, inv] = await Promise.all([yoMarco(u, lang === "es"), numeroVecino(u.id), miCodigo(u.id), misInvitados(u.id)]);
  return <Invitar dib={(await clienteLimpio()) ? <IconoCliente k="k-gente" n={112} /> : undefined} es={lang === "es"} yo={me} nombre={u.nick || u.first_name} ciudad={nv?.ciudad ?? "Hazleton"} code={code} invitados={inv} />;
}
