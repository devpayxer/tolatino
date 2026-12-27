#!/usr/bin/env bash
# Contrato con Stripe (bloque 2d): compila la pasarela real (apps/web/lib/pagos) aparte, con dos reemplazos mínimos
# (la base y el entorno no se usan en modo Stripe), y la corre contra stripe-mock, que valida cada llamada contra la
# especificación oficial de la API. Uso: stripe-mock en 127.0.0.1:12111 (o STRIPE_API_BASE) y luego este script. Con --modo-prueba, contra Stripe de
# verdad con la llave de prueba (modo-prueba.cjs).
set -euo pipefail
RAIZ="$(cd "$(dirname "$0")/../.." && pwd)"
T="$(mktemp -d)"
trap 'rm -rf -- "$T"' EXIT
mkdir -p "$T/src/pagos" "$T/node_modules/server-only"
cp "$RAIZ/apps/web/lib/pagos/stripe.ts" "$RAIZ/apps/web/lib/pagos/pasarela.ts" "$RAIZ/apps/web/lib/pagos/intento-tarjeta.ts" "$T/src/pagos/"
# 23 nov · LA regla de las direcciones de simulador, real: STRIPE_API_BASE solo vale con TOLATINO_ENTORNO=pruebas y local (stripe-mock en 127.0.0.1).
cp "$RAIZ/apps/web/lib/origen-pruebas.ts" "$T/src/"
echo 'module.exports = {};' > "$T/node_modules/server-only/index.js"
# 9k (L817) · Un doble de la base para lo que la pasarela lee y escribe en modo Stripe: el cliente de Stripe de una persona (users.stripe_customer_id).
# Cualquier otra consulta falla en voz alta: el contrato no tapa lo que no conoce.
cat > "$T/src/db.ts" <<'TS'
const clientes = new Map<string, string | null>();
type R = { rows: any[]; rowCount: number };
const q = async (sql: string, v: unknown[] = []): Promise<R> => {
  if (/^select stripe_customer_id as c from users where id = \$1$/.test(sql.trim())) return { rows: [{ c: clientes.get(String(v[0])) ?? null }], rowCount: 1 };
  if (/^update users set stripe_customer_id = \$2 where id = \$1 and stripe_customer_id is null$/.test(sql.trim())) {
    if (clientes.get(String(v[0]))) return { rows: [], rowCount: 0 };
    clientes.set(String(v[0]), String(v[1])); return { rows: [], rowCount: 1 };
  }
  // 9 dic (modo por cuenta) · Fuera de producción la pasarela pregunta a los DOS lados (porLados, delDia): el del simulador lee sus tablas sim_*. En el
  // contrato ese lado está vacío (cero filas) y lo que se valida es el lado Stripe; solo un select de una tabla sim_ y nada más.
  if (/^select\b[^;]*\bfrom sim_[a-z_]+\b[^;]*$/s.test(sql.trim()) && !/\b(insert|update|delete)\b/i.test(sql)) return { rows: [], rowCount: 0 };
  throw new Error("sin base en el contrato: " + sql.slice(0, 80));
};
export const db = () => ({ query: q, connect: async () => ({ query: q, release: () => undefined }) });
export const tx = async <T,>(f: (c: { query: typeof q }) => Promise<T>) => f({ query: q });
export const __clientes = clientes;
TS
printf 'export const ENTORNO = "pruebas" as string;\n' > "$T/src/entorno.ts"
cp "$RAIZ/apps/web/lib/encendido-pendiente.ts" "$T/src/"
# 23 nov · El lector de las llaves de los proveedores (lib/llaves-proveedores.ts) en el contrato: SOLO el entorno (el llavero vive en la base, que el
# contrato no tiene). Es el camino de respaldo del lector real: la variable del entorno manda.
printf 'export const llaveYa = (n: string): string | null => (process.env[n] ?? "").trim() || null;\nexport const llave = async (n: string): Promise<string | null> => llaveYa(n);\n' > "$T/src/llaves-proveedores.ts"
# 24 dic · Los intentos con tarjeta (pagos/intento-tarjeta.ts) leen los cobros declarando quién pide (lib/acceso-db.ts, con la base). El contrato no
# tiene base: el doble falla en voz alta si la pasarela llega a usarlo.
printf 'export const qAcceso = async (): Promise<never> => { throw new Error("sin base en el contrato: qAcceso"); };\n' > "$T/src/acceso-db.ts"
# 8i · La pasarela pregunta antes de cobrar si quien paga es una cuenta de revisión (lib/tiendas/revision.ts, con la base y la sesión): en el
# contrato no hay sesión, así que nadie lo es.
mkdir -p "$T/src/tiendas" && printf 'export const pagoBloqueado = async (): Promise<{ es: string; en: string } | null> => null;\n' > "$T/src/tiendas/revision.ts"
# tsc emite aunque los reemplazos no tipen perfecto; el código bajo prueba es el real.
(cd "$RAIZ/apps/web" && npx tsc --outDir "$T/out" --module commonjs --target es2022 --moduleResolution node --esModuleInterop --skipLibCheck --types node --rootDir "$T/src" "$T/src/pagos/pasarela.ts" > /dev/null) || true
test -f "$T/out/pagos/pasarela.js"
# E1 (10 dic) · --modo-prueba: la misma pasarela compilada contra Stripe DE VERDAD con la llave de prueba (modo-prueba.cjs; se niega con una real o con
# STRIPE_API_BASE). Sin el argumento, el contrato de siempre contra stripe-mock.
PRUEBA="prueba.cjs"; [ "${1:-}" = "--modo-prueba" ] && PRUEBA="modo-prueba.cjs"
CONTRATO_OUT="$T/out" NODE_PATH="$T/node_modules" TOLATINO_ENTORNO=pruebas node "$RAIZ/scripts/contrato-stripe/$PRUEBA"
