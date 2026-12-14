// Prueba de scripts/estado.mjs (funciones puras, sin red ni git): la siguiente migración libre y el tope de 100 líneas.
// Corre con: node --test pruebas/unidad/estado.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { siguienteMigracion, armar, recortar, MAX_LINEAS } from "../../scripts/estado.mjs";

test("siguiente migración: última + 1", () => assert.deepEqual(siguienteMigracion([1, 2, 447]), { ultima: 447, siguiente: 448 }));
test("salta las reservadas 0426 y 0445", () => {
  assert.equal(siguienteMigracion([424, 425]).siguiente, 427);
  assert.equal(siguienteMigracion([444]).siguiente, 446);
});
test("salta 0428 y 0400-0409", () => {
  assert.equal(siguienteMigracion([427]).siguiente, 429);
  assert.equal(siguienteMigracion([399]).siguiente, 410);
});
test("sin migraciones: 1", () => assert.deepEqual(siguienteMigracion([]), { ultima: 0, siguiente: 1 }));
test("la salida nunca pasa de 100 líneas y conserva «Retomar»", () => {
  const largo = Array.from({ length: 300 }, (_, i) => `worktree ${i}`);
  const l = armar({ hora: "x", rama: "r", worktrees: largo, procesos: largo, ci: largo, sobreMainLista: largo });
  assert.ok(l.length <= MAX_LINEAS, `salieron ${l.length}`);
  assert.match(l[l.length - 1], /^Retomar: docs\/PROGRESS\.md/);
});
test("una consulta caída dice «no se pudo ver» y el resto sigue", () => {
  const l = armar({ hora: "x", rama: { error: "sin red" }, main: "abc1234" }).join("\n");
  assert.match(l, /no se pudo ver \(sin red\)/);
  assert.match(l, /origin\/main: abc1234/);
});
test("recortar no toca lo corto", () => assert.deepEqual(recortar(["a", "b"]), ["a", "b"]));
