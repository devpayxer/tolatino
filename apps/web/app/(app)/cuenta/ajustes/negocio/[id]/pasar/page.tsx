import { redirect } from "next/navigation";
import { yo } from "@/lib/cuenta";
import { db } from "@/lib/db";
import { idioma } from "@/lib/idioma";
import { titulo } from "@/lib/titulo";
import { estadoTraspaso } from "@/lib/traspaso";
import { recuperar } from "@/lib/reclamos";
import { enFrase } from "@tolatino/ui/limpio-frase";
import { yoMarco } from "../../../../yo";
import { Pasar, type Miembro } from "./Pasar";
import { clienteLimpio } from "@/lib/cliente-limpio";
import { PasarNuevo } from "./limpio/Puerta";

export const generateMetadata = titulo("Pasar mi negocio · To'Latino", "Hand over my business · To'Latino");
export const dynamic = "force-dynamic";

/* CTA-2 · Pasar un negocio a otra persona: elegir a quién (de tu equipo o por su teléfono), tu código por SMS y el estado del pedido. Con el negocio de otro,
   lo mismo que si no existe (lib/traspaso.ts decide todo). Del equipo salen las personas que ya entraron a su cuenta; de un teléfono escrito nunca se dice nada. */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, u, lang] = await Promise.all([params, yo(), idioma()]);
  if (!u?.first_name) redirect(`/entrar?volver=${encodeURIComponent(`/cuenta/ajustes/negocio/${encodeURIComponent(id)}/pasar`)}`);
  const [e, me] = await Promise.all([estadoTraspaso(u.id, id), yoMarco(u, lang === "es")]);
  const equipo = e.ok && !e.freno ? (await db().query<Miembro>(
    `select m.id::text, m.display_name as nombre, m.role as rol from business_members m join businesses b on b.id = m.business_id
      where m.business_id = $1 and b.owner_user_id = $2::uuid and m.status = 'active' and m.kind <> 'owner' and m.user_id is not null order by m.sort, m.id limit 50`, [e.negocio.id, u.id])).rows : [];
  if (await clienteLimpio()) {
    const b = e.ok ? await recuperar(e.negocio.id, null, lang) : null; // la foto, qué es y la ciudad: lo que ya sale en su página
    return <PasarNuevo foto={b?.cover ?? null} que={b ? [enFrase(b.meta.split(" · ").find((x) => !x.startsWith("★")) ?? ""), b.ciudad].filter(Boolean).join(", ") : ""} es={lang === "es"} yo={me} tel={u.phone} pruebas={process.env.TOLATINO_SMS_MODO === "pruebas"} equipo={equipo} e={e.ok ? { negocio: e.negocio, t: e.t, freno: e.freno, terminado: e.terminado } : null} error={e.ok ? null : e.mensaje} />;
  }
  return <Pasar es={lang === "es"} yo={me} tel={u.phone} pruebas={process.env.TOLATINO_SMS_MODO === "pruebas"} equipo={equipo} e={e.ok ? { negocio: e.negocio, t: e.t, freno: e.freno, terminado: e.terminado } : null} error={e.ok ? null : e.mensaje} />;
}
