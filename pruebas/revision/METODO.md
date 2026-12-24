# Cómo se revisa en pantalla (Carril Revisión)

Usar la app como una persona, en teléfono y en computadora, en español e inglés, y encontrar lo roto, a medias o confuso
antes de que lo vea el fundador. **No se arregla: se reparte.**

## Límites
- Solo la base local de tu copia, con teléfonos +1570555xxxx. Nunca el sandbox servido ni producción.
- No se toca código de la app, no se crean migraciones, no se lanza el CI y no se sube a `main` ni a `pruebas`.
- **El repositorio es público.** Todo lo de permisos, licencias, datos personales o dinero que se pueda aprovechar va en privado a la
  coordinación; en el informe solo queda «Seguridad · S-NN» cuando ella da el número.
- Hasta 5 ayudantes a la vez, 2 como mucho con pruebas pesadas (navegador o construir).

## La copia limpia
```
export REV=<carpeta tuya, fuera del repositorio>
bash pruebas/revision/levantar.sh <commit> > $REV/levantar.log 2>&1     # 8 a 10 min, en segundo plano
source pruebas/revision/entorno.sh
node pruebas/revision/demonio.cjs 4803 > $REV/demonio.log 2>&1 &        # el navegador queda abierto
bash pruebas/revision/ir.sh < pruebas/revision/base.js                  # una vez por copia: sesiones, tarjeta y direcciones
```
La app queda en http://localhost:3130. Cambiar de commit: parar el demonio y el servidor del puerto 3130,
`docker rm -f tlrev-db; docker volume rm tlrev-db-data`, y `levantar.sh` otra vez.

`base.js` deja `S.m` (cliente, teléfono, español), `S.d` (cliente, computadora, inglés) y `S.h` (dueña, teléfono); `S.due('id-del-negocio')`
la hace dueña de otro. Super Admin: `S.a = await nueva({ movil:false, tel:'5705550199' })`. En cada guion hay `sql()`, `txt()`, `foto()`,
`errores()` (fallos del navegador y respuestas 4xx/5xx) y `revisa()` (desbordes, «null», imágenes rotas).
Tarjetas simuladas: 4242 pasa, 0002 la rechaza el banco, 3184 pide confirmar.

## Cada recorrido
1. De principio a fin, desde la página del negocio hasta el recibo, y las tres puntas: cliente, panel del negocio y Super Admin.
2. Los casos malos: cancelar cada parte a tiempo y tarde, no llegar, no contestar (adelantar las horas por SQL), tarjeta rechazada, devolver
   entero y en parte, doble toque, dos personas a la vez, pantalla vieja abierta, sin señal, Atrás, negocio cerrado o sin cobros.
3. Mirar también lo que llega: avisos, historial, recibo y lo que dice `docs/ayuda/`.

## Cada hallazgo
- Se repite dos veces y lo comprueba **otro modelo que intenta refutarlo**, con el código y tu evidencia.
- Antes de escribirlo, buscarlo en `docs/diseno/plan/revision-hallazgos.md` y en `docs/LAUNCH-CHECKLIST.md`.
- Desconfiar de lo que provoca la propia prueba (horas cambiadas a medias, datos sembrados).
- Forma: `### LETRAS-N · título · gravedad`, luego dónde, pasos, qué se ve, qué debería verse y archivo:línea, y `**Comprobación:**`.
- Gravedad: **frena abrir** (dinero mal, no se puede terminar, pantalla muerta, promesa falsa sobre dinero), **se nota**, **menor**.
- El arreglo claro se manda directo al dueño del código; lo que pide decisión, a la coordinación.

## El cierre de una categoría
Cuatro listas: qué frena abrir, qué se nota, qué es menor y **qué no se probó**. Con el commit exacto y cuántos recorridos se hicieron.

## Quién revisa qué (24 dic)
| Categoría | Letras | Informe (en la rama de cada quien) |
|---|---|---|
| Comida, y el informe junto | COM | `docs/diseno/plan/revision-hallazgos.md` |
| Autos | AUT | `docs/diseno/plan/revision-autos.md` |
| Hogar | HGR | `docs/diseno/plan/revision-hogar.md` |
| Belleza | BEL | `docs/diseno/plan/revision-belleza.md` |
