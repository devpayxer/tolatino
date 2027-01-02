/* 30 dic (LV, MG) · Lo que Pagar.tsx le da a su vista nueva (interruptor cliente.limpio). La vista solo pinta y avisa de los toques: el carrito, los montos, las fechas, la llave del
   envío y lo que se manda al servidor se siguen decidiendo en Pagar.tsx, una sola vez para las dos vistas. */
import type { ReactNode } from "react";
import type { ParadaVista } from "@/lib/camion-comun";
import type { HorasParada } from "@/lib/camion";
import type { Bi } from "@/lib/alcohol-pantallas";
import type { DropPref, FechasEncargo } from "@/lib/pedir";
import type { MenuFicha } from "@/lib/unidades-menu";
import type { Tramo } from "@/lib/tramos-envio";
import type { ModoTarjeta, Tarjeta } from "../../../../pago/MetodoPago";
import type { Linea, Modo } from "../../MenuCliente";
import type { AlergiaEscrita } from "../AlergiaPedido";
import type { Cartera } from "@/lib/pagos/carteras";
import type { OtraEscrita } from "./Otra";

export type DirPagar = { id: string; label: "casa" | "trabajo" | "otra"; street: string; apt: string | null; sitio: string; aviso: Bi | null; entrega: { mi: number; fee: number; min: number; fuera: boolean } | null /* con el envío según la distancia */ };
export type DiaPagar = { fecha: string; dia: { es: string; en: string }; lleno: boolean; quedan: number | null; horas: string[] };
export type DatosPagar = {
  es: boolean; m: MenuFicha; vacio: boolean; lines: Linea[]; volver: () => void; aqui: string;
  /* cantidades: null cuando ya hubo un intento de envío (se cambian en el menú, como siempre) */
  cantidad: ((i: number, d: 1 | -1) => string | null) | null; resumenDe: (l: Linea) => string; precioDe: (l: Linea) => number;
  dl: boolean; modo: Modo; modos: Modo[]; elegirModo: (k: Modo) => void; hayEnc: boolean; paraOtro: boolean; enP: boolean; conF: boolean; conAlcohol: boolean;
  minutos: { delivery: string | null; pickup: string | null }; soloEntrega: boolean; soloRecoger: boolean; sinEntrega: string | null;
  dir: { id: string; label: string; street: string; apt: string | null } | null; dirs: DirPagar[]; elegirDir: (id: string) => Promise<boolean>; irDirecciones: (nueva: boolean) => void; editarDir: (id: string) => void;
  local: { t: string; d: string; mapa: { lat: number; lng: number } | null; llegar: (() => void) | null };
  cuando: string; whenL: string; whenSub: string; chips: { l: string; v: string }[]; elegirCuando: (v: string) => void; hastaL: string | null; otroDia: boolean; elegirOtro: (on: boolean) => void; canOrd: boolean; hoyF: string /* hoy en el reloj del negocio */; mirarDias: (on: boolean) => void; soloAntes: boolean; millas: number | null;
  fechas: { cargando: boolean; error: string | null; dias: DiaPagar[]; diaE: string | null; diaOk: DiaPagar | null; horaOk: string | null; horas: { h: string; t: string; llena: boolean }[]; elegirDia: (d: string) => void; elegirHora: (h: string) => void; paraE: string | null; cancela: string | null; contesta: string | null; err: string | null; mezcla: boolean };
  parada: { par: ParadaVista; paradas: ParadaVista[]; hp: HorasParada | null; local: boolean; elegir: (id: string | null) => void } | null;
  /* El envío según la distancia, de la dirección elegida (null: sin interruptor, sin tramos o sin distancia). falta: lo que falta para el mínimo cuando es lo único que impide enviar. */
  tramos: { mi: number; hasta: number; fee: number; min: number; gratis: number; falta: number; fuera: boolean; lista: Tramo[] } | null;
  llenas: { l: string; v: string }[] /* las horas de hoy sin sitio en la cocina */; cocina: "corre" | "nada" | null /* «lo antes posible»: se corre o ya no queda sitio */; horaMal: string | null;
  fuera: string | null; bloqueo: string; aviso: string | null; pct: string | null;
  drop: DropPref["drop"]; setDrop: (d: DropPref["drop"]) => void; at: string[]; togAt: (k: string) => void; AT: { k: string; l: string }[]; nota: string; setNota: (s: string) => void; guardar: boolean; setGuardar: (b: boolean) => void;
  propina: { ops: { k: string; l: string; c: number }[]; k: string; c: number; elegir: (k: string) => void; otra: string; ponerOtra: (t: string) => void; mal: (t: string) => string | null; dd: boolean } | null; // al recoger, nada viene marcado
  lbDe: (l: Linea) => number | null; // C-6 · las libras de una línea que va por libra
  otra: { v: OtraEscrita | null; poner: (v: OtraEscrita | null) => void; no: string /* con alcohol o con DoorDash no se puede: por qué */; err: string | null; borra: number /* a los cuántos días se borran esos datos (Configuración) */ } | null;
  cartera: { k: Cartera; n: string } | null /* la elegida */; carteras: { k: Cartera; n: string }[] /* las que este teléfono tiene y valen para este pedido */; elegirCartera: (k: Cartera) => void; errPago: string | null;
  drive: { acepta: boolean; cambia: () => void; err: boolean } | null;
  alergias: { atiende: boolean } | null; alergia: AlergiaEscrita; setAlergia: (v: AlergiaEscrita) => void;
  edad: { vigente: boolean | null; fecha: string; setFecha: (v: string) => void; confirma: boolean; setConfirma: (v: boolean) => void; err: string | null; pagoAlc: boolean; quitar: () => void } | null;
  rechazo: { t: string; nombres: string[]; quitar: (() => void) | null; recoger: (() => void) | null; tarjeta: (() => void) | null } | null;
  error: { msg: string; menu: boolean; aqui?: true; precio?: true /* cambió el precio: se dice junto al botón */ } | null; sinPedidos: boolean; cerrado: { t: string; s: string | null }; corregir: (() => void) | null; soloP: string; aRecoger: (() => void) | null;
  pago: { modo: ModoTarjeta; pk: string | null } | null; conTarjeta: boolean; hayTarjeta: boolean; hayEfectivo: boolean; elegirPago: (k: "card" | "cash") => void; tarjetas: Tarjeta[]; tarjeta: Tarjeta | null; declinada: string | null; usar: (t: Tarjeta, nueva?: Tarjeta) => void; hoja: boolean; setHoja: (b: boolean) => void; notaTarjeta: string;
  cupon: { puesto: { code: string; off: number } | null; en: string; escribe: (s: string) => void; err: string; busca: boolean; aplicar: () => Promise<boolean>; quitar: () => void };
  k: { sub: number; envio: number; propina: number | null; imp: number; servicio: number; pequeno: number; total: number; explica: string };
  hold: string; sinRecogerNadie: string | null; cta: string; enviando: boolean; quieto: boolean; enviar: () => void; acepta: boolean;
  hojas: ReactNode;
};
