import type { Confirmar } from "./Colas";
import { retirarCambio } from "./acciones-retirar";

/* ADM-20 · «Retirar mi pedido»: el mismo botón y la misma confirmación en el caso (Colas) y donde se pidió (el 360° de la persona o del negocio). Quién lo ve lo
   decide el servidor (`retira`); quién puede, retirarCambio. */
type E = (es: string, en: string) => string;
export const botonRetirar = (E2: E, caso: string, abrir: (c: Confirmar) => void, off = false) => ({ l: E2("Retirar mi pedido", "Withdraw my request"), v: "secondary", icon: "close", off, onClick: () => abrir({
  titulo: E2("Retirar mi pedido", "Withdraw my request"), cta: E2("Retirar", "Withdraw"),
  sub: E2("No se aplica nada y el caso se cierra como retirado. Queda en la auditoría y lo puedes volver a pedir.", "Nothing is applied and the case closes as withdrawn. It stays in the audit log and you can request it again."),
  plantillas: [E2("Me equivoqué en un dato.", "I got a detail wrong."), E2("Ya no hace falta.", "It’s no longer needed.")], nota: "interna", hacer: (m) => retirarCambio(caso, m) }) });
