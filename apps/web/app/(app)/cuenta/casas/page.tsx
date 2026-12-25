import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { yo } from "@/lib/cuenta";
import { misDirecciones } from "@/lib/direcciones";
import { idioma } from "@/lib/idioma";
import { misCasas } from "@/lib/mi-casa";
import { yoMarco } from "../yo";
import { Casas } from "./Casas";

export const metadata: Metadata = { title: "Mi casa · To'Latino" };
export const dynamic = "force-dynamic";

/* USR-CASAS (Mi cuenta › Mi casa; Hogar H-7): las casas de la persona. Todo con el user_id de la sesión (lib/mi-casa.ts).
   ?dir= es la dirección recién guardada desde «Agregar casa»: abre su formulario sin tocar otra vez. */
export default async function Page({ searchParams }: { searchParams: Promise<{ dir?: string }> }) {
  const [u, sp] = await Promise.all([yo(), searchParams]);
  if (!u?.first_name) redirect(`/entrar?volver=${encodeURIComponent("/cuenta/casas")}`);
  const es = (await idioma()) === "es";
  const [L, D, me] = await Promise.all([misCasas(u.id), misDirecciones(u.id), yoMarco(u, es)]);
  return <Casas es={es} yo={me} casas={L} dirs={D.map((d) => ({ id: d.id, t: [d.street, d.zip].filter(Boolean).join(", ") }))} nueva={typeof sp.dir === "string" ? sp.dir : null} />;
}
