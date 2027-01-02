import type { ReactNode } from "react";
import type { AyudaConZonas as Ayuda } from "@/lib/ayuda";
import type { DriveVista } from "@/lib/drive-cliente";
import type { TardeCliente } from "@/lib/pedido-tarde-comun";
import type { PedidoVista } from "@/lib/pedir";
import type { Peticion } from "@/lib/alergia-pedido";
import type { AlcoholDelPedido } from "@/lib/alcohol-pedido";

type Aviso = { t: string; boton: string; href: string };
/* Lo que Pedido.tsx le da a la vista nueva: todo ya decidido y dicho; la vista no calcula nada. */
export type DatosPedido = { calle: string | null; /* a dónde va, ya leída por Pedido.tsx */
  p: PedidoVista; es: boolean; dib: ReactNode; esp: string | null /* una venta con fecha o un pastel a la medida: qué es; su cabecera es la chica del dibujo */; franja: ReactNode; codigo: string | null; volverL: string;
  t: string; sub: string; viejo: boolean /* ya pasó el plazo de la ayuda */; hora: { k: string; v: string; fin: boolean } | null; guarda: string | null; mas: string | null;
  pasos: { t: string; hora?: string }[] | null; ya: number; avance: number; cerrado: boolean; fin: boolean; pagoL: string;
  avisos: Aviso[]; tarde: TardeCliente | null; alc: AlcoholDelPedido | null; alcSin: boolean; alergia: Peticion | null; sinAlergia: boolean; pendiente: boolean;
  cambio: { hasta: string | null; ocupado: boolean; error: string | null; aprobar: () => void } | null;
  mapa: boolean; contacto: { chat: string | null; llamar: boolean } | null; drive: DriveVista | null; entrega: PedidoVista["entrega"]; apertura: boolean;
  ayuda: { a: Ayuda | null; puede: boolean } | null; luego: boolean; cancela: { l: string; d: string } | null; yaNo: boolean; sinCopiar: string | null;
  volver: () => void; ve: (href: string) => void; llamar: (() => void) | null; otraVez: () => void;
};
