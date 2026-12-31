/* 28 dic (LU) · Lo que el servidor manda del menú del panel nuevo (lib/panel-menu.ts): claves, direcciones y cuentas. Sin nombres, montos ni motivos. */
export type ClaveEntrada = "inicio" | "miscitas" | "pedidos" | "citas" | "menu" | "rsv" | "cot" | "productos" | "servicios" | "delivery" | "fogon" | "renta" | "envios" | "eventos" | "nov" | "jobs" | "clientes" | "mensajes" | "cobros" | "pagina" | "equipo";
export type EntradaMenu = { k: ClaveEntrada; g: "inicio" | "fun" | "base" | "tuyo"; a: string; n?: number };
/* pro: es de Pro · falta: y el negocio está en Free · pausa: la pausó To'Latino · queda: apagada o no, tiene algo sin terminar · ir: no tiene interruptor, se abre su pantalla. */
export type FuncionPanel = { k: "pedidos" | "citas" | "rsv" | "eventos" | "nov" | "jobs" | "fogon"; on: boolean; a: string; pro?: true; falta?: true; pausa?: true; queda?: true; ir?: true };
export type MenuLimpio = { entradas: EntradaMenu[]; funciones: FuncionPanel[]; volver: boolean; ventas?: number /* cuántas ventas van en lo vendido hoy (Inicio, con «Hoy y pedidos», como AUT-83) */; antes?: number | null /* lo vendido hace siete días a esta hora, con la misma parte; null: nada */ };
