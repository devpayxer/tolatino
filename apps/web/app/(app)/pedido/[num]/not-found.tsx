/* 1 ene · Un pedido que no existe o no es de esta cuenta. Con cliente.limpio, «No tienes un pedido en camino» del dibujo aprobado; sin él, la pantalla de siempre.
   La respuesta sigue siendo 404. */
import Link from "next/link";
import { DibujoCliente } from "@tolatino/ui/limpio-dibujos";
import { VacioLf } from "@tolatino/ui/limpio-formas";
import { NoExiste } from "@/app/_cascara/Caida";
import { clienteLimpio } from "@/lib/cliente-limpio";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { idioma } from "@/lib/idioma";

export default async function SinPedido() {
  const [lang, limpio] = await Promise.all([idioma(), clienteLimpio()]), es = lang === "es", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (!limpio) return <NoExiste es={es} dentro />;
  return <div data-lc="" data-pantalla="APP-NEG-PEDIDO-SIN" className="lf-raiz"><div className="lf-pag lf-estrecha">
    <VacioLf dib={<DibujoCliente k="k-pedidos" n={180} />} t={E2("No tienes un pedido en camino", "You have no order on the way")}>
      <Link className="lc-gde" href="/cuenta/pedidos">{E2("Ver mis pedidos", "See my orders")}</Link></VacioLf></div></div>;
}
