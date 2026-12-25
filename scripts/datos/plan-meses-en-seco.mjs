#!/usr/bin/env node
/* 24 dic (KG + JP, pieza 1; dinero) · El informe EN SECO del registro por mes de los planes del Hogar: qué haría plan_meses_convertir (1270) con los planes ya vendidos, sin escribir nada.
   Lee lo mismo que ella (plan_meses_calcular) en una transacción de solo lectura y saca SOLO números: ni nombres, ni números de plan, ni datos de personas.
   Uso: DATABASE_URL=… node scripts/datos/plan-meses-en-seco.mjs */
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

/** Las cuentas, con la conexión y la transacción de quien llama. hoy: el día en que se mira (nulo = hoy en la ciudad de cada plan). */
export async function enSeco(c, hoy = null) {
  const t = (await c.query(`select count(*)::int as mirados, (count(*) filter (where visit_months is not null))::int as fijos, (count(*) filter (where exists (select 1 from plan_months m where m.plan_id = s.id)))::int as ya from plan_subscriptions s`)).rows[0];
  const G = (await c.query(`select grouping(x.motivo) = 1 as total, x.estado, x.motivo, count(*)::int as filas, count(distinct s.id)::int as planes
                         from plan_subscriptions s cross join lateral plan_meses_calcular(s.id, $1::date) x where not exists (select 1 from plan_months m where m.plan_id = s.id)
                        group by grouping sets ((x.estado), (x.estado, x.motivo)) order by x.estado, 1 desc, x.motivo`, [hoy])).rows;
  const estados = G.filter((g) => g.total).map(({ estado, filas, planes }) => ({ estado, filas, planes })), motivos = G.filter((g) => !g.total).map(({ estado, motivo, filas, planes }) => ({ estado, motivo, filas, planes }));
  const cola = estados.find((e) => e.estado === "review") ?? { filas: 0, planes: 0 };
  return { ...t, filas: estados.reduce((n, e) => n + e.filas, 0), estados, motivos, colas: { filas: cola.filas, planes: cola.planes } };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), "../.."), pide = createRequire(resolve(RAIZ, "apps/web/package.json"));
  const { Client } = pide("pg"), BASE = pide(resolve(RAIZ, "pruebas/lib/base-explicita.cjs"));
  let URL_BASE = "";
  try { URL_BASE = BASE.urlDeLaBase(process.env, BASE.esWorktree(RAIZ)); } catch (e) { console.error(`✗ ${e.message}`); process.exit(2); } // en un worktree, solo la de su base
  if (!URL_BASE) { console.error("✗ falta DATABASE_URL"); process.exit(1); }
  const c = new Client({ connectionString: URL_BASE });
  try {
    await c.connect();
    await c.query("begin transaction isolation level repeatable read read only");
    const r = await enSeco(c);
    await c.query("rollback");
    console.log(`En seco: no se escribió nada.\nPlanes mirados: ${r.mirados} · de meses fijos (sin filas): ${r.fijos} · ya pasados: ${r.ya}\nFilas que pondría: ${r.filas}`);
    for (const e of r.estados) {
      console.log(`  ${e.estado}: ${e.filas} fila(s) en ${e.planes} plan(es)`);
      for (const m of r.motivos.filter((x) => x.estado === e.estado)) console.log(`    · ${m.motivo}: ${m.filas} en ${m.planes}`);
    }
    console.log(`A Colas (review): ${r.colas.filas} fila(s) en ${r.colas.planes} plan(es)`);
  } catch (e) { console.error(`✗ no se pudo mirar (${e?.code ?? "sin código"})`); process.exitCode = 1; } // el mensaje de la base puede traer datos: solo su código
  finally { await c.end().catch(() => undefined); }
}
