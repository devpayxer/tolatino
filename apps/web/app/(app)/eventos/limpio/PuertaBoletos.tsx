"use client";
/* 30 dic (MF) · La puerta de las pantallas nuevas de boletos: la lógica (apartar, pagar, transferir, cancelar, recibir) es la de siempre; la vista nueva se baja aparte, solo con cliente.limpio. */
import dynamic from "next/dynamic";
import { MisBoletos, type PropsMisBoletos } from "../../cuenta/boletos/MisBoletos";
import { Boleto, type PropsBoleto } from "../../cuenta/boletos/[codigo]/Boleto";
import { Boletos, type PropsBoletos } from "../[slug]/boletos/Boletos";
import type { VistasHojas } from "../Despues";
import { Orden, type PropsOrden } from "../orden/[num]/Orden";
import { Pagar, type PropsPagar } from "../pagar/[apartado]/Pagar";
import { Recibir, type PropsRecibir } from "../recibir/[token]/Recibir";

const EscogerVista = dynamic(() => import("./Escoger").then((m) => m.EscogerVista)), PagarVista = dynamic(() => import("./PagarBoletos").then((m) => m.PagarVista)), OrdenV = dynamic(() => import("./OrdenBoletos").then((m) => m.OrdenVistaN));
const Mis = dynamic(() => import("./MisBoletosN").then((m) => m.MisBoletosVista)), Bol = dynamic(() => import("./MisBoletosN").then((m) => m.BoletoVistaN)), Rec = dynamic(() => import("./MisBoletosN").then((m) => m.RecibirVista));
const HOJAS: VistasHojas = { Tr: dynamic(() => import("./HojasBoletos").then((m) => m.Transferir)), Cx: dynamic(() => import("./HojasBoletos").then((m) => m.Cancelar)), Ay: dynamic(() => import("./HojasBoletos").then((m) => m.Ayuda)), No: dynamic(() => import("./HojasBoletos").then((m) => m.Nombre)) };

export const EscogerNuevo = (p: PropsBoletos) => <Boletos {...p} Vista={EscogerVista} />;
export const PagarNuevo = (p: PropsPagar) => <Pagar {...p} Vista={PagarVista} />;
export const OrdenNueva = (p: PropsOrden) => <Orden {...p} Vista={OrdenV} hojasN={HOJAS} />;
export const RecibirNuevo = (p: PropsRecibir) => <Recibir {...p} Vista={Rec} />;
export const MisBoletosNuevo = (p: PropsMisBoletos) => <MisBoletos {...p} Vista={Mis} />;
export const BoletoNuevo = (p: PropsBoleto) => <Boleto {...p} Vista={Bol} hojasN={HOJAS} />;
