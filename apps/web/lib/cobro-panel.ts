import { loQueCobra, TARJETA_EN_COBROS } from "./cobros-modulos";
import { cuentaActiva } from "./cuenta-activa";
import { db } from "./db";
import { pasarela } from "./pagos/pasarela";

/* 23 dic (decisión IV) · Lo que el panel sabe del cobro con tarjeta: solo síes y noes y textos (ni la cuenta ni el banco viajan). `aplica`: algún módulo
   encendido cobra (la pestaña sale). `que`: lo que cobra con su plan de hoy (lo que se pierde sin cuenta). `maneja`: puede conectarla. `apagado`: To'Latino
   todavía no cobra con tarjeta en este entorno. `tarjeta`: el interruptor de pedidos y apartados, donde se enciende en Cobros (null = no le toca). */
export type CobroPanel = { aplica: boolean; que: (readonly [string, string])[]; activa: boolean; maneja: boolean; apagado: boolean; tarjeta: boolean | null };
export async function cobroDelPanel(negocio: string, cat: string, mods: string[], pro: boolean, maneja: boolean): Promise<CobroPanel> {
  const L = loQueCobra(cat, mods), conTarjeta = TARJETA_EN_COBROS.includes(cat) && L.length > 0;
  const [activa, d] = await Promise.all([cuentaActiva(negocio),
    conTarjeta ? db().query<{ on: boolean }>(`select pay_card as on from delivery_settings where business_id = $1`, [negocio]) : null]);
  return { aplica: L.length > 0, que: L.filter((m) => pro || !m.pro).map((m) => m.que), activa, maneja, apagado: !activa && pasarela.modo() === "apagado", tarjeta: conTarjeta ? !!d?.rows[0]?.on : null };
}

/* Cobros · La comisión de cada cosa que este negocio cobra en la app: la que rige hoy en fee_rules (pedidos: la de su ciudad, `ped`). */
export type TasaCobro = { que: readonly [string, string]; bp: number; fijo: number; ped: boolean };
export async function tasasDelPanel(cat: string, mods: string[], ped: number): Promise<TasaCobro[]> {
  const L = loQueCobra(cat, mods);
  const R = new Map((await db().query<{ k: string; bp: number; fijo: number }>(
    `select distinct on (kind) kind as k, rate_bp as bp, fixed_cents as fijo from fee_rules where effective_from <= now() order by kind, effective_from desc, id desc`)).rows.map((r) => [r.k, r]));
  return L.map((m) => ({ que: m.que, bp: m.regla ? R.get(m.regla)?.bp ?? 0 : ped, fijo: m.regla ? R.get(m.regla)?.fijo ?? 0 : 0, ped: !m.regla }));
}
