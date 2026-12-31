/* Las ilustraciones de El Compa, pintadas por el servidor (page.tsx y hoja-ayuda.tsx las pasan como `dib`). */
import { DibujoCliente } from "@tolatino/ui/limpio-dibujos";
import { IconoCliente } from "@tolatino/ui/limpio-iconos";
import type { DibujosCompa } from "./Vista";

export const dibujosCompa = (): DibujosCompa => ({
  compa: <DibujoCliente k="k-compa" n={78} />, chico: <DibujoCliente k="k-compa" n={42} />, grande: <DibujoCliente k="k-compa" n={130} />,
  cita: <DibujoCliente k="k-citas" n={40} />, pedido: <DibujoCliente k="k-pedidos" n={40} />, boleto: <DibujoCliente k="k-boleto" n={40} />,
  pago: <DibujoCliente k="k-recibo" n={40} />, cuenta: <IconoCliente k="k-gente" n={40} />,
});
