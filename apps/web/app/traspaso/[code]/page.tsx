import { redirect } from "next/navigation";
import { yo } from "@/lib/cuenta";
import { db } from "@/lib/db";
import { idioma } from "@/lib/idioma";
import { titulo } from "@/lib/titulo";
import { zonaDePersona } from "@/lib/zona-servidor";
import { CODIGO_TR, verTraspaso } from "@/lib/traspaso";
import { Recibir, type Recibe } from "./Recibir";
import { clienteLimpio } from "@/lib/cliente-limpio";
import { DibujoCliente } from "@tolatino/ui/limpio-dibujos";
import { IconoCliente } from "@tolatino/ui/limpio-iconos";
import { RecibirNuevo } from "./limpio/Puerta";

export const dynamic = "force-dynamic";
export const generateMetadata = titulo("Recibir un negocio · To'Latino", "Receive a business · To'Latino", { robots: { index: false, follow: false }, referrer: "no-referrer" });

/* CTA-2 · /traspaso/{código}: el enlace del SMS para quien recibe un negocio. Solo con cuenta y con ESE teléfono; el servidor revisa el código, que vence a los
   7 días y se usa una sola vez. Un código malo, usado, cancelado o de otro teléfono contesta lo mismo y nunca dice de qué negocio es. */
export default async function Page({ params }: { params: Promise<{ code: string }> }) {
  const [{ code }, lang, u] = await Promise.all([params, idioma(), yo()]);
  const k = CODIGO_TR.test(code ?? "") ? code : "x";
  if (!u?.first_name) redirect(`/entrar?volver=${encodeURIComponent(`/traspaso/${k}`)}`);
  const r = await verTraspaso(u.id, k);
  // Al navegador va solo lo que la pantalla dice: de quienes entran al panel o a la puerta, cuántos son; sus nombres, solo cuando ya aceptó (el servidor los manda vacíos antes).
  const v: Recibe | null = r.ok ? { estado: r.v.estado, negocio: r.v.negocio.nombre, de: r.v.de, vence: r.v.vence, cobro: r.v.cobro, pro: r.v.pro, cuantos: r.v.cuantos, gente: r.v.estado === "accepted" ? r.v.gente : [] } : null;
  if (await clienteLimpio()) {
    // Lo público de la página (foto, sello, reseñas y seguidores), solo si el código vale para esta persona.
    const neg = r.ok ? (await db().query<{ foto: string | null; sello: boolean; resenas: number; siguen: number }>(
      `select (select m.url from media m where m.owner_kind = 'business' and m.owner_id = b.id and m.status = 'visible' order by m.sort limit 1) as foto, coalesce(s.verified, false) as sello, coalesce(s.review_count, 0)::int as resenas,
              (select count(*)::int from follows f where f.target_kind = 'business' and f.target_id = b.id and f.ended_at is null) as siguen
         from businesses b left join business_stats_cache s on s.business_id = b.id where b.id = $1`, [r.v.negocio.id])).rows[0] ?? null : null;
    return <RecibirNuevo neg={neg} es={lang === "es"} codigo={k} tz={await zonaDePersona(u.id)} tel={u.phone} v={v} error={r.ok ? null : r.mensaje}
    dib={{ recibo: <DibujoCliente k="k-recibo" n={120} />, llego: <DibujoCliente k="z-llego" n={120} />, pagina: <IconoCliente k="k-pagina" n={120} /> }} />;
  }
  return <Recibir es={lang === "es"} codigo={k} tz={await zonaDePersona(u.id)} tel={u.phone} v={v} error={r.ok ? null : r.mensaje} />;
}
