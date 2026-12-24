# Qué va en cada subida (24 dic, cerrada)

Lo que llegue después de cerrar una subida pasa a la siguiente; no la reabre. Las migraciones 1330–1339 son de Integración.

| Subida | Qué lleva, con su commit | Estado |
|---|---|---|
| **5b + 6** · juntas en una sola completa | Del 5b (`8eb7628b5`): Pendientes, Niños, Alta, Hogar, Belleza y Comida del 5; memoria, puerta y S-75; la coma en los precios. Del 6: Servicios, Pendientes y Confianza, Planes (`046473d3f`), Comida 2 (`0a377b55d`), Arreglos (`59c08b26d`), Alta (`d697b2d1c`), Catálogo (`daad9f7b5`), accesibilidad (`25e97a1da`), Fiestas (`d3c5e48d2`), «Error a la vista» (`4df1b6bbc`), KO. Falta: el arreglo de `mercado.ts` (Productos) | Cerrada; se prueba aquí. La 51589957813 (5b solo) salió roja por cuatro pruebas viejas, ya al día |
| **Dinero de citas** | Rama única de Auto y Hogar, con S-88 (`be66be310`) y `77ddfd9c6` dentro; los 12 arreglos menores de Autos de Transporte (parche `autos-1.patch` en `0f6648121`, migración 0881); S-82 y S-98 juntas en una entrega de Productos (`4a5f0c752`, `31c552637`, `91b14de3e` y `b3434929d`); Mercados, S-86 y CAT-7 (Productos); lo demás del Super Admin (lo monta Hogar 2) | Después del 5b + 6 |
| **Cierre de Belleza** | Niños y Deporte (`607bd914b`) | Después |
| **6b** · la une País | Profesionales (`e7ad59fc0`), Doctores (`809c811be`), Bienes Raíces y Venta de Autos (`0e45a17a8`), País | Después |
| **7** | Pendientes S-78 y Eventos (`eafb1127d`), Confianza S-58, Servicios CIT-3, Equipo con S-72 y S-71 (`f7c7a41a2`, lo une su carril), Arreglos S-47 (`ab24429d8`, migración 1132), Planes S-112 | Después |
| **Solas** | La cola del CI que enseñe primero lo que falló; `d3f9b655d` (nginx); reintento de Docker Hub; `6fa90299c` (herramientas) | Entre subidas |
