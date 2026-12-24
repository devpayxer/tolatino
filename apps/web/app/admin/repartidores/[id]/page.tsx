import { RETENER_PAPEL } from "@/lib/fotos-decision";
import { notFound } from "next/navigation";
import { requerir } from "@/lib/admin";
import { rep360 } from "@/lib/repartidor-admin";
import { terminosDe, tramosDeRepartidor } from "@/lib/admin-reparto-9w";
import { antecedentesDe, RECHAZOS } from "@/lib/repartidor-papeles";
import { papelesDe } from "@/lib/papeles-admin";
import { ajustesPorAprobar, movimientos, saldoRepartidor } from "@/lib/repartidor-dinero";
import { Repartidor360 } from "../../Repartidor360";

/* 9n · ADM-DLV · 360° de un repartidor (por persona): equipos, cifras, entregas con su prueba, incidencias y sanciones. */
export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const s = await requerir("dlv", "ver");
  const { id } = await params;
  const r = await rep360(s, id);
  if (!r) notFound();
  // 9w-9 · Dinero (solo con Transacciones › ver): saldo, retenido, cuenta de pagos y los últimos movimientos del libro.
  const saldo = await saldoRepartidor(s, id), libro = saldo ? await movimientos({ staff: s }, id, null, 8) : null;
  // 9w-9b · Antecedentes (Confianza › ver) y los tramos de un reclamo (Transacciones › ver).
  // Seguridad · S-07 · De un fijo sin alta de independiente no hay saldo (saldoRepartidor da null); sus tramos siguen saliendo con Transacciones › ver.
  const ant = await antecedentesDe(s, id), tramos = await tramosDeRepartidor(s, id);
  // 9w-12h3 · Los términos del fijo con su negocio (solo lectura: Repartidores › ver y Transacciones › ver).
  const terminos = await terminosDe(s, id, (await searchParams).terminos ?? null);
  // 9w-12i3 (B9) · Los ajustes que pasaron el tope del día de quien los pidió y esperan a otra persona del equipo (Transacciones › ver).
  const porAprobar = saldo ? await ajustesPorAprobar(s, id) : [];
  // 30 nov (0258 · revisión de Fable, I2) · Su propia persona: sin sancionar ni levantar (sancionar y levantarSancion lo vuelven a exigir).
  return <Repartidor360 r={r} saldo={saldo} libro={libro?.filas ?? []} ant={ant} tramos={tramos} terminos={terminos?.filas ?? null} masTerminos={terminos?.mas ?? null} terminosDesde={!!(await searchParams).terminos} porAprobar={porAprobar} papeles={s.puede("dlv", "ver") ? await papelesDe(s, id) : null} rechazos={[...Object.entries(RECHAZOS).map(([k, v]) => ({ k, es: v.es, en: v.en })), RETENER_PAPEL]} puede={{ retirarAnt: s.puede("conf", "retirar") && !r.suya, revisarPapeles: s.puede("dlv", "aprobar"),  editar: s.puede("dlv", "editar"), sancionar: s.puede("dlv", "retirar") && !r.suya, banear: s.role === "admin", usuarios: s.puede("usr", "ver"), pausar: s.puede("tx", "aprobar") && !r.suya, envios: s.puede("tx", "ver") }} />;
}
