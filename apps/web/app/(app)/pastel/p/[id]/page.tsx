import { notFound, redirect } from "next/navigation";
import { DibujoCliente } from "@tolatino/ui/limpio-dibujos";
import { clienteLimpio } from "@/lib/cliente-limpio";
import { yo } from "@/lib/cuenta";
import { idioma } from "@/lib/idioma";
import { db } from "@/lib/db";
import { CARA_NEG } from "@/lib/foto-se-ve";
import { hayOtras, medidaVista, pagoMedida } from "@/lib/medida";
import { titulo } from "@/lib/titulo";
import { PedidoPrecio } from "./PedidoPrecio";

export const dynamic = "force-dynamic";
export const generateMetadata = titulo("Tu pastel a la medida · To'Latino", "Your custom cake · To'Latino");

/* C-7c · Un pedido de precio, de quien lo pidió: esperando, con precio, vencido o «no puede». Pagado, es un pedido como cualquier otro. */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, lang, u, limpio] = await Promise.all([params, idioma(), yo(), clienteLimpio()]);
  if (!u?.first_name) redirect(`/entrar?volver=${encodeURIComponent(`/pastel/p/${id}`)}`);
  const v = await medidaVista(u.id, id);
  if (!v) notFound();
  if (v.estado === "pagada" && v.numero) redirect(`/pedido/${v.numero}`);
  const cerrado = ["no_puede", "sin_respuesta", "cerrada", ...(limpio ? ["vencida", "retirada"] : [])].includes(v.estado);
  const [otras, pago, cara] = await Promise.all([cerrado ? hayOtras(v.negocio.id) : false, v.estado === "precio" && !v.lleno ? pagoMedida(u.id, id).catch(() => null) : null, limpio && v.estado === "pidiendo" ? db().query<{ f: string | null }>(`select ${CARA_NEG("b")} as f from businesses b where b.id = $1`, [v.negocio.id]).then((x) => x.rows[0]?.f ?? null) : null]);
  return <PedidoPrecio cara={cara} v={v} otras={otras} cuenta={pago?.ok ? pago.cuenta : null} es={lang === "es"} limpio={limpio}
    dib={limpio ? <DibujoCliente k={v.estado === "precio" ? (v.lleno ? "k-citas" : "i-cake") : v.estado === "no_puede" || v.estado === "sin_respuesta" || v.estado === "cerrada" ? "k-msj" : v.estado === "retirada" ? "k-pedidos" : "k-citas"} n={84} /> : null} />;
}
