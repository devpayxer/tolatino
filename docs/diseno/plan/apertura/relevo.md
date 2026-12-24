# Relevo del carril Apertura (24 dic 2026)

Rama: `claude/carril-apertura`. El carril está parado: espera a la coordinadora.

## Hecho
- **Trámites y paquetes para el abogado y el contador:** `README.md` y `para-mandar/`. Las cuatro entregas en Word ya están generadas.
- **Accesibilidad:** en el código de esta rama, para el Paquete 6. Capturas en `../capturas-accesibilidad/`.
- **«Letra más grande»:** el ajuste ya dice que cambia la app y no el panel. Llevarlo al panel y al Super Admin está en `docs/DESPUES-DE-ABRIR.md`.
- **Preguntas 49 a 51 al abogado** (el carro que nadie recoge del taller; el Pro y los anuncios en las apps; el aviso de que sube el precio del Pro): solo en las fuentes `abogado-es.md` y
  `abogado-en.md`. No van en la segunda entrega, que tiene las preguntas 20 a 48.
- **DoorDash en Privacidad y Perfil:** Servicios dice que lo hizo en `31a975ab7` (paquete 5b).

## Falta
1. **Comparación visual en los tres iPhone y el iPad:** aquí no hay WebKit; la corre el CI. En los cinco dispositivos de Chromium no hubo que aprobar nada.
2. **Términos, borrar la cuenta:** cuando el cambio de Arreglos (CTA-2, `claude/carril-arreglos`) esté en `main`, añadir que en los 30 días el negocio deja
   de recibir clientes y que antes se puede pasar a otra persona. Cotejar con su `docs/ayuda/borrar-mi-cuenta.md`.
3. **Mensajes STOP y permisos de Apple y Google:** esperan el aviso de Catálogo o de Pendientes.
4. **Pregunta 15 al abogado:** si se cambia en la fuente, anotarlo también en la línea de precisiones a la primera entrega, que lleva la coordinadora.
5. **Reglas de Google Play sobre pagos:** la red de esta sesión no abre `support.google.com`; en la pregunta 50 lo de Google viene de un buscador. Hay que
   leerlo en la página oficial.

## En qué punto quedó (24 dic, 10:20 UTC)
Nada a medias, sin ayudantes abiertos. La accesibilidad **todavía no está en `main`** (visto sobre `f0e929c`). Son cuatro commits de código, en este orden:
`4a8fd1303`, `e4935074d`, `db2813777`, `25e97a1da`. Tampoco están en `main` CTA-2 ni la frase de DoorDash en Perfil.

## Qué espera respuesta de fuera
No tenemos anotado si el fundador ya mandó los paquetes. No ha llegado ninguna respuesta a este carril.

| Quién | Preguntas | Qué frena |
|---|---|---|
| Abogado, primera entrega | 1 a 19 | La apertura. Primero la 1 y la 2: sin esos textos no se abren los mensajes |
| Abogado, segunda entrega | 20 a 48 | Funciones y categorías sueltas, una por una. La 31 (Pro en las apps) se amplía con la 50 |
| Abogado, entrega futura | 49 a 51 | La 49, el carro sin recoger. La 50 y la 51, la app de Negocios: conviene tenerlas antes de mandarla a Apple |
| Contador, primera entrega | 1 a 8 | Los cobros |
| Contador, segunda entrega | 9 a 18 | Funciones sueltas |

Al llegar una respuesta: se busca su número en `equivalencias.md`, que dice qué puntos viejos cubre, y en la pregunta se lee «Según la respuesta».
Las preguntas 49 a 51 aún no tienen Word: hay que generarlo cuando se decida la tercera entrega.
