/* 28 dic (LU) · Panel nuevo: cómo se llama cada entrada del menú y cada función, su icono y su frase. Solo palabras: qué sale lo decide el servidor (lib/panel-menu.ts). */
import { conCentavos, type IconoLimpioId } from "@tolatino/ui/limpio";
import { usd } from "@/lib/dinero-comun";
import type { ClaveEntrada, FuncionPanel } from "@/lib/panel-menu-comun";

/* En el panel nuevo todo monto lleva sus centavos; el resto de las pantallas sigue con usd. */
export const usd2 = (c: number) => conCentavos(usd(c));
type Dos = (a: string, b: string) => string;
export const nombreDe = (E2: Dos): Record<ClaveEntrada, string> => ({
  inicio: E2("Inicio", "Home"), miscitas: E2("Mis citas", "My bookings"), pedidos: E2("Pedidos", "Orders"), citas: E2("Citas", "Bookings"), menu: E2("Menú", "Menu"), rsv: E2("Reservaciones", "Reservations"),
  cot: E2("Cotizaciones", "Quotes"), productos: E2("Productos", "Products"), servicios: E2("Servicios", "Services"), delivery: "Delivery", fogon: E2("Fogón", "Fogón"), renta: E2("Renta", "Rentals"),
  envios: E2("Envíos", "Shipments"), eventos: E2("Eventos", "Events"), nov: E2("Novedades", "Updates"), jobs: E2("Vacantes", "Job openings"), clientes: E2("Clientes", "Clients"), mensajes: E2("Mensajes", "Messages"),
  cobros: E2("Cobros", "Payouts"), pagina: E2("Mi página", "My page"), equipo: E2("Equipo", "Team"),
});
const ICONO: Record<ClaveEntrada, IconoLimpioId> = {
  inicio: "inicio", miscitas: "citas", pedidos: "pedidos", citas: "citas", menu: "menu", rsv: "rsv", cot: "cot", productos: "tienda", servicios: "corte", delivery: "entrega", fogon: "fogon", renta: "renta",
  envios: "entrega", eventos: "eventos", nov: "nov", jobs: "jobs", clientes: "gente", mensajes: "msj", cobros: "cobros", pagina: "pagina", equipo: "equipo",
};
/* El de Servicios va con el oficio: tijeras en belleza, llave en taller y hogar; en lo demás, la persona que atiende. */
export const iconoDe = (k: ClaveEntrada, cat: string): IconoLimpioId => (k !== "servicios" ? ICONO[k] : cat === "NEG-BELL" ? "corte" : cat === "NEG-AUTO" || cat === "NEG-HOGAR" ? "taller" : "equipo");
export const queHace = (E2: Dos): Record<FuncionPanel["k"], string> => ({
  pedidos: E2("Te piden por la app, para recoger o con delivery.", "People order in the app, for pickup or delivery."),
  citas: E2("Tus clientes escogen día y hora.", "Your clients pick a day and time."),
  rsv: E2("Te piden mesa y tú confirmas.", "They ask for a table and you confirm."),
  eventos: E2("Noches especiales, con boletos o gratis.", "Special nights, ticketed or free."),
  nov: E2("Ofertas y avisos para quien te sigue.", "Deals and notices for your followers."),
  jobs: E2("Busca empleados. Te aplican aquí mismo.", "Look for staff. They apply right here."),
  fogon: E2("Vende por fecha: pasteles, bandejas y comida de fin de semana.", "Sell by date: cakes, trays and weekend food."),
});
