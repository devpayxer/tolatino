import { clienteLimpio } from "@/lib/cliente-limpio";
import { IconoCliente } from "@tolatino/ui/limpio-iconos";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { yo } from "@/lib/cuenta";
import { idioma } from "@/lib/idioma";
import { misTurnos } from "@/lib/turnos";
import { yoMarco } from "../yo";
import { MisTurnos } from "./MisTurnos";

export const metadata: Metadata = { title: "Mis turnos · To'Latino" };
export const dynamic = "force-dynamic";

/* USR-TURNOS (Ig-6) · Mi cuenta › Mis turnos: los turnos que apartaste, con sus datos solo para ti. Se borran a los 7 días. */
export default async function Page() {
  const u = await yo();
  if (!u?.first_name) redirect(`/entrar?volver=${encodeURIComponent("/cuenta/turnos")}`);
  const es = (await idioma()) === "es";
  const [m, me] = await Promise.all([misTurnos(u.id), yoMarco(u, es)]);
  return <MisTurnos es={es} yo={me} turnos={m.turnos} volver={m.volver} dib={(await clienteLimpio()) ? <IconoCliente k="mercado" n={54} /> : undefined} />;
}
