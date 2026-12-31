import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { yo } from "@/lib/cuenta";
import { misDirecciones } from "@/lib/direcciones";
import { idioma } from "@/lib/idioma";
import { misCasas } from "@/lib/mi-casa";
import { yoMarco } from "../yo";
import { Casas } from "./Casas";
import { clienteLimpio } from "@/lib/cliente-limpio";
import { recordatoriosCasa } from "@/lib/recordatorios-casa";
import { apuntes, equiposDe, garantiasVivas, historialCasa, hoyDe, tiposEquipo } from "@/lib/mi-casa";

export const metadata: Metadata = { title: "Mi casa · To'Latino" };
export const dynamic = "force-dynamic";

/* USR-CASAS (Mi cuenta › Mi casa; Hogar H-7): las casas de la persona. Todo con el user_id de la sesión (lib/mi-casa.ts).
   ?dir= es la dirección recién guardada desde «Agregar casa»: abre su formulario sin tocar otra vez. */
export default async function Page({ searchParams }: { searchParams: Promise<{ dir?: string; c?: string }> }) {
  const [u, sp] = await Promise.all([yo(), searchParams]);
  if (!u?.first_name) redirect(`/entrar?volver=${encodeURIComponent("/cuenta/casas")}`);
  const es = (await idioma()) === "es";
  const [L, D, me] = await Promise.all([misCasas(u.id), misDirecciones(u.id), yoMarco(u, es)]);
  let det = null;
  if (await clienteLimpio()) { // el dibujo nuevo junta tus casas y la que se está viendo
    const c = L.find((x) => x.id === sp.c) ?? L.find((x) => x.def) ?? L[0];
    if (c) { const [T, E, R, G, H, S, hoy] = await Promise.all([tiposEquipo(), equiposDe(u.id, c.id), recordatoriosCasa(u.id, c.id), garantiasVivas(u.id, c.id), historialCasa(u.id, c.id), apuntes(u.id, c.id), hoyDe(u.id)]); if (H && S) det = { hoy, c, tipos: T, equipos: E, recs: R, gars: G, hist: H, serv: S }; }
  }
  return <Casas det={det} es={es} yo={me} casas={L} dirs={D.map((d) => ({ id: d.id, t: [d.street, d.zip].filter(Boolean).join(", ") }))} nueva={typeof sp.dir === "string" ? sp.dir : null} />;
}
