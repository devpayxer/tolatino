/* 24 dic (S-82) · Los motores que todavía no cierran su dinero con lib/devolucion-sola.ts, con quién los pasa. Mientras una categoría tenga uno aquí, su experiencia no se enciende
   (admin/acciones-catalogo). La lista solo encoge: `salidas` es el número exacto de veces que el archivo suelta una retención por su cuenta, y el guardián ningunaSalidaSoloAvisa lo compara.
   Quien pasa una salida a seDebe/saldar baja su número aquí; en cero, quita la línea. */
import { ENTORNO } from "./entorno";
export type Pendiente = { archivo: string; dueno: string; categorias: readonly string[]; salidas: number };
export const PENDIENTE: readonly Pendiente[] = [
  { archivo: "pedidos", dueno: "Comida 2", categorias: ["NEG-FOOD"], salidas: 3 },
  { archivo: "mercado", dueno: "Productos", categorias: ["NEG-MERC"], salidas: 7 },
  { archivo: "apartados", dueno: "Productos", categorias: ["NEG-TIENDA"], salidas: 6 },
  { archivo: "layaway", dueno: "Productos", categorias: ["NEG-TIENDA"], salidas: 1 },
  { archivo: "encargos", dueno: "Productos", categorias: ["NEG-TIENDA"], salidas: 1 },
  { archivo: "encargo-no-entregado", dueno: "Productos", categorias: ["NEG-TIENDA"], salidas: 1 },
  { archivo: "noche-reservas", dueno: "Noche", categorias: ["NEG-NOCHE"], salidas: 4 },
  { archivo: "fiestas-reservas", dueno: "Fiestas", categorias: ["NEG-FIESTA"], salidas: 5 },
  { archivo: "inscripciones", dueno: "Inscripciones", categorias: ["NEG-NINOS", "NEG-DEPORTE", "NEG-EDU"], salidas: 3 },
  { archivo: "viajes", dueno: "Viajes", categorias: ["NEG-TRANS"], salidas: 3 },
  { archivo: "citas-salidas", dueno: "Auto", categorias: ["NEG-BELL", "NEG-PRO"], salidas: 1 },
];
export const pendientesDe = (categoria: string): Pendiente[] => PENDIENTE.filter((x) => x.categorias.includes(categoria));

/* 24 dic (S-82) · Los cuatro motores de MARCA (noche, fiestas, inscripciones y viajes), mientras sigan en la lista: en producción no cobran ni retienen: se reserva y se paga en el lugar, y la pantalla lo dice antes porque lee la misma cuenta (nula).
   En pruebas cobra como siempre. Se decide solo aquí: sinCobro quita la cuenta al leer el negocio, y la pasarela rechaza por la marca de su cobro (metaSinCobro), venga de donde venga.
   enLugar es lo mismo para la ficha: ahí el depósito tampoco se promete. Los demás de la lista no pasan por aquí: los frena no encender su categoría. */
const MARCA: Readonly<Record<string, string>> = { night: "noche-reservas", party: "fiestas-reservas", enrollment: "inscripciones", trip: "viajes" };
const espera = (archivo: string) => ENTORNO === "produccion" && PENDIENTE.some((x) => x.archivo === archivo);
export const enLugar = (motor: "noche-reservas" | "fiestas-reservas" | "inscripciones" | "viajes"): boolean => espera(motor);
export const sinCobro = <T extends { cuenta: string | null } | null>(motor: "noche-reservas" | "fiestas-reservas" | "inscripciones" | "viajes", x: T): T => (x && espera(motor) ? { ...x, cuenta: null } : x);
export const metaSinCobro = (meta: Record<string, string>): boolean => Object.entries(MARCA).some(([k, archivo]) => meta[k] != null && espera(archivo));
