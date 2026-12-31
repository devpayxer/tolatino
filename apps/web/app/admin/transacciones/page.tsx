import { conBusqueda } from "@/lib/busqueda";
import { requerir } from "@/lib/admin";
import { pasarela } from "@/lib/pagos/pasarela";
import { leerFiltrosTx, lineasMercTx, listaTx, POR_PAGINA_TX } from "@/lib/admin-tx";
import { conRuta } from "@/lib/ruta";
import { conLlamadas } from "@/lib/llamada-pedidos-admin";
import { subcategoriasAuto } from "@/lib/admin-urgencias";
import { Transacciones } from "../Transacciones";
import { sinRecogerAdmin } from "@/lib/sin-recoger";
import { encargosAdmin } from "@/lib/encargos-admin";
import { viajesPasados } from "@/lib/admin-viajes";
import { garantiasPorDecidir } from "@/lib/mesa-garantia";
import { cierreDeTx, pedidosSinCerrar, sinContestar } from "@/lib/admin-pedidos-cierre";

/* ADM-TX · Transacciones: pedidos y reservaciones de 90 días de tus ciudades, con filtros en la URL. */
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const s = await requerir("tx", "ver");
  const sp = conBusqueda("/admin/transacciones", await searchParams, s.id), f = leerFiltrosTx(sp);
  const r = await listaTx(s, f), abiertas = r.filas.filter((x) => !x.reservado); // S-99 · de lo reservado no se busca nada más
  // 8e · Qué entregas de esta página tienen ruta (solo el número; el recorrido sale con motivo, verRutaTx).
  const rutas = [...(await conRuta(abiertas.filter((x) => (x.k === "order" || x.k === "market_order") && x.mode === "delivery").map((x) => x.num)))]; // 9n · y el envío del mercado
  const llamadas = [...(await conLlamadas(s, abiertas.filter((x) => (x.k === "order" || x.k === "market_order") && x.mode === "delivery").map((x) => x.num)))]; // 10 dic (W4) · y las llamadas del pedido
  const lineas = await lineasMercTx(s, abiertas.filter((x) => x.k === "market_order").map((x) => x.num)); // P-1 · opciones y centavos por línea (sin la nota)
  const subs = f.tab === "auto" ? await subcategoriasAuto() : [];
  const encargos = f.tab === "enc" || f.tab === "dia" || f.tab === "may" ? await encargosAdmin(s, f.tab === "may", f.tab === "dia" ? "apertura" : "encargo") : null; // P-2 · cobrado por entregar y vivos de un negocio suspendido
  const atascados = await pedidosSinCerrar(s); // A-1 · los pedidos sin cerrar (alerta entrega_stuck)
  const sinRecoger = await sinRecogerAdmin(s); // TIE-0 · S8 · ya pagado y nadie lo recogió
  const viajesP = f.tab === "all" || f.tab === "viaje" ? await viajesPasados(s) : []; // TR-1 · pasó su fecha y nadie los marcó
  const garantias = await garantiasPorDecidir(s); // C-11a · mesas con tarjeta en garantía cuyo cliente no está de acuerdo
  const sinC = await sinContestar(s, typeof sp.sc === "string" ? sp.sc : null); // C-4a · esperan respuesta ahora mismo
  const cierre = await cierreDeTx(s, String((await searchParams).cierre ?? "")); // «Ver cierre» (?cierre=): solo lee, en sus ciudades
  return <Transacciones garantias={garantias} cierre={cierre} atascados={atascados} sinRecoger={sinRecoger} viajesPasados={viajesP} sinC={sinC} encargos={encargos} d={r} f={f} subs={subs} rutas={rutas} llamadas={llamadas} lineas={lineas} porPagina={POR_PAGINA_TX} exportar={s.puede("tx", "exportar")} devolver={s.puede("tx", "aprobar")} sim={pasarela.haySimulador()} />;
}
