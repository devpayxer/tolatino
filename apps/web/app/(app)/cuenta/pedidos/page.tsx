import { redirect } from "next/navigation";
import { yo } from "@/lib/cuenta";
import { idioma } from "@/lib/idioma";
import { misPedidos, type FiltroPed } from "@/lib/mi-cuenta";
import { apartadosActivos } from "@/lib/apartados";
import { contarApartados, misApartados } from "@/lib/puestos";
import { misMedidas } from "@/lib/medida";
import { misSemanas } from "@/lib/semana";
import { yoMarco } from "../yo";
import { Pedidos } from "./Pedidos";
import { titulo } from "@/lib/titulo";
import { clienteLimpio } from "@/lib/cliente-limpio";
import { DibujoCliente } from "@tolatino/ui/limpio-dibujos";

export const generateMetadata = titulo("Pedidos · To'Latino", "Orders · To'Latino");
export const dynamic = "force-dynamic";
const F = new Set(["todo", "curso", "hechos", "cx"]);

/* USR-PEDIDOS (diseño ordersV): todos tus pedidos por mes, con filtro y «Ver más» por cursor. Cada uno abre su página.
   9t · En «Todos» (la primera página), arriba, los Apartados que siguen vivos (lib/apartados.ts apartadosActivos). */
export default async function Page({ searchParams }: { searchParams: Promise<{ f?: string; antes?: string }> }) {
  const [u, lang, sp] = await Promise.all([yo(), idioma(), searchParams]);
  if (!u?.first_name) redirect(`/entrar?volver=${encodeURIComponent("/cuenta/pedidos")}`);
  const f = (F.has(sp.f ?? "") ? sp.f : "todo") as FiltroPed;
  const [d, me, apt, pst, nPst, med, sem] = await Promise.all([misPedidos(u.id, f, typeof sp.antes === "string" ? sp.antes : null, lang), yoMarco(u, lang === "es"),
    f === "todo" && !sp.antes ? apartadosActivos(u.id, lang) : Promise.resolve([]),
    f === "todo" && !sp.antes ? misApartados(u.id) : Promise.resolve([]), contarApartados(u.id), (f === "todo" || f === "curso") && !sp.antes ? misMedidas(u.id) : [], (f === "todo" || f === "curso") && !sp.antes ? misSemanas(u.id) : []]);
  // P-3 · Los apartados de puesto también son suyos: el total los cuenta.
  return <Pedidos dib={(await clienteLimpio()) ? <DibujoCliente k="k-pedidos" n={112} /> : undefined} d={{ ...d, n: { ...d.n, todo: d.n.todo + nPst } }} f={f} es={lang === "es"} yo={me} pagina={!!sp.antes} apartados={apt} puestos={pst} medidas={med} semanas={sem} />;
}
