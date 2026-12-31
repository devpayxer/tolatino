import { notFound, redirect } from "next/navigation";
import { DibujoCliente } from "@tolatino/ui/limpio-dibujos";
import { clienteLimpio } from "@/lib/cliente-limpio";
import { yo } from "@/lib/cuenta";
import { idioma } from "@/lib/idioma";
import { db } from "@/lib/db";
import { hojaPastel, medidaVista, pastelesDe } from "@/lib/medida";
import { titulo } from "@/lib/titulo";
import { Pedir } from "./Pedir";
import { NoSeOfrece } from "./NoSeOfrece";

export const dynamic = "force-dynamic";
export const generateMetadata = titulo("Pastel a la medida · To'Latino", "Custom cake · To'Latino");

/* C-7c · Pedir precio de un pastel a la medida. ?de=<pedido de precio>: lo mismo, para cambiarlo o escoger otra fecha (solo quien lo pidió); con el precio vigente y el día lleno, solo se cambia la fecha. */
export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ de?: string; p?: string }> }) {
  const [{ id }, sp, lang, u, limpio] = await Promise.all([params, searchParams, idioma(), yo(), clienteLimpio()]), es = lang === "es";
  if (!/^\d{1,18}$/.test(id)) notFound();
  if (sp.de && !u) redirect(`/entrar?volver=${encodeURIComponent(`/pastel/${id}?de=${encodeURIComponent(sp.de)}`)}`);
  // La app nueva deja escoger otro pastel del mismo negocio sin salir (?p=): lo escrito se queda.
  const cual = limpio && !sp.de && sp.p && /^\d{1,18}$/.test(sp.p) ? sp.p : id;
  const [r, v] = await Promise.all([hojaPastel(cual), sp.de && u ? medidaVista(u.id, sp.de) : null]);
  if (sp.de && (!v || v.pastel !== id || !["precio", "no_puede", "sin_respuesta", "vencida"].includes(v.estado))) redirect(v ? `/pastel/p/${v.id}` : `/pastel/${id}`);
  if (!r.ok) return <NoSeOfrece msg={r.msg} es={es} limpio={limpio} dib={limpio ? <DibujoCliente k="i-cake" n={130} /> : null} />;
  const [L, c] = limpio ? await Promise.all([v ? [] : pastelesDe(r.h.negocio.id), db().query<{ dir: string | null; fee: number | null }>(`select case when b.works_from_home then null else b.address end as dir, d.fee_cents as fee from businesses b left join delivery_settings d on d.business_id = b.id where b.id = $1`, [r.h.negocio.id]).then((x) => x.rows[0] ?? null)]) : [[], null];
  return <Pedir lista={L.map((x) => ({ id: x.id, nombre: x.nombre, desde: x.desde, foto: x.fotos[0] ?? null }))} donde={{ dir: c?.dir ?? null, envio: c?.fee ?? null }} h={r.h} v={v} es={es} sesion={!!u?.first_name} limpio={limpio} />;
}
