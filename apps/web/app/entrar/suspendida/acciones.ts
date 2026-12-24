"use server";
/* 24 dic (S-92) · Lo único que puede hacer una cuenta suspendida: apelar, pedir su archivo, borrar su cuenta (o arrepentirse) y salir. Cada acción pregunta primero quién es a
   yoSuspendido (lib/cuenta-suspendida.ts). Pedir el archivo y borrar se confirman otra vez con un código a su teléfono. La lista es cerrada: guardián cuentaSuspendidaSoloLoSuyo. */
import { apelar } from "@/lib/apelaciones";
import { mismoOrigen } from "@/lib/cuenta";
import { cerrarSuspendida, yoSuspendido } from "@/lib/cuenta-suspendida";
import { pedirArchivo, pedirCodigoArchivo } from "@/lib/datos/exportar";
import { borrarCuenta, cancelarBorrado, codigoBorrar } from "@/lib/perfil";

type R = { ok: true; codigoPrueba?: string; numero?: string } | { ok: false; msg: { es: string; en: string }; fuera?: true };
const FUERA: R = { ok: false, fuera: true, msg: { es: "Se acabó el tiempo. Entra otra vez con tu teléfono.", en: "Time ran out. Sign in again with your phone." } };
// Una cuenta cerrada (baneada) no se borra sola: la persona se lo pide a Soporte.
const SOPORTE: R = { ok: false, msg: { es: "Para borrar una cuenta cerrada, escríbele a Soporte.", en: "To delete a closed account, write to Support." } };
const quien = async () => ((await mismoOrigen()) ? yoSuspendido() : null);

export async function suspApelar(texto: string): Promise<R> {
  const u = await quien(); if (!u) return FUERA;
  if (!u.sancion) return { ok: false, msg: { es: "No encontramos lo que quieres apelar.", en: "We could not find what you want to appeal." } };
  return apelar(u.id, "sanction", u.sancion, String(texto ?? ""));
}
export async function suspArchivoCodigo(): Promise<R> { const u = await quien(); return u ? pedirCodigoArchivo(u.phone) : FUERA; }
export async function suspArchivoPedir(codigo: string): Promise<R> { const u = await quien(); return u ? pedirArchivo(u, String(codigo ?? ""), null) : FUERA; }
export async function suspBorrarCodigo(): Promise<R> { const u = await quien(); return u ? (u.baneada ? SOPORTE : codigoBorrar(u)) : FUERA; }
export async function suspBorrar(codigo: string): Promise<R> { const u = await quien(); return u ? (u.baneada ? SOPORTE : borrarCuenta(u, String(codigo ?? ""), "otra")) : FUERA; }
export async function suspNoBorrar(): Promise<R> { const u = await quien(); return u ? cancelarBorrado(u.id) : FUERA; }
export async function suspSalir(): Promise<void> { await cerrarSuspendida(); }
