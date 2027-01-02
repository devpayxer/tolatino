import type { ReactNode } from "react";
import { yo } from "@/lib/cuenta";
import { SiglaHora } from "@/lib/sigla-hora";
import { sigla } from "@/lib/zona";
import { zonaDeNegocio, zonaDePersona } from "@/lib/zona-servidor";

/* OA · En todo lo de un negocio, sus selectores de horas dicen de qué reloj son a quien vive con otro. */
export default async function Layout({ children, params }: { children: ReactNode; params: Promise<{ id: string }> }) {
  const [{ id }, u] = await Promise.all([params, yo()]);
  const [tz, mia] = await Promise.all([zonaDeNegocio(id), zonaDePersona(u?.id)]);
  return <SiglaHora s={sigla(new Date(), tz, mia)}>{children}</SiglaHora>;
}
