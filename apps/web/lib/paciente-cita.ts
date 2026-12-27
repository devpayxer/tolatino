import "server-only";
import type { PoolClient } from "pg";
import { cifrar } from "./cifrado";

/* Seguridad · S-36 · El nombre del paciente cuando la cita es para otra persona (Doctores): va CIFRADO a op_private (patient_enc, 0806), nunca a operations, a un
   aviso ni a una reseña; de su edad se guarda solo si es menor o adulto. Se borra con la nota y el motivo (borrarNotas, lib/citas-flujo.ts).
   La llama quien crea la cita, en su misma transacción y con la persona ya declarada (ponerAcceso): op_private tiene RLS y ya tiene su fila. */
export const MAX_PACIENTE = 80;
export async function guardarPaciente(c: PoolClient, operacion: string, p: { nombre: string; menor: boolean }): Promise<boolean> {
  const nombre = p.nombre.trim().replace(/\s+/g, " ").slice(0, MAX_PACIENTE);
  if (nombre.length < 2) return false;
  const r = await c.query(`update op_private set patient_enc = $2, patient_age = $3 where operation_id = $1::bigint and purge_at is null`, [operacion, cifrar(nombre), p.menor ? "menor" : "adulto"]);
  return r.rowCount === 1;
}
