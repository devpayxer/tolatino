"use server";
import { paraTi, type RespParaTi } from "@/lib/autos-para-ti";

/* 24 dic (Va-1h) · «Para tu estado y con tu carro a cambio»: la cuenta la hace el servidor con el precio del anuncio y la regla del estado. Sin cuenta; nada se guarda. */
// solo lectura
export async function carroParaTi(item: string, estado: string, cambio: number): Promise<RespParaTi> {
  return paraTi(item, estado, cambio);
}
