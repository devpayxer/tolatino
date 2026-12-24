# Qué va en cada subida (24 dic, cerrada)

Lo que llegue después de cerrar una subida pasa a la siguiente; no la reabre. Las migraciones 1330–1339 son de Integración.

| Subida | Qué lleva, con su commit | Estado |
|---|---|---|
| **5b + 6** · juntas en una sola completa | Del 5b (`8eb7628b5`): Pendientes, Niños, Alta, Hogar, Belleza y Comida del 5; memoria, puerta y S-75; la coma en los precios. Del 6: Servicios, Pendientes y Confianza, Planes (`046473d3f`), Comida 2 (`e6cab614f`), Arreglos (`59c08b26d`), Alta (`d697b2d1c`), Catálogo (`daad9f7b5`), accesibilidad (`25e97a1da`), Fiestas (`d3c5e48d2`), «Error a la vista» (`4df1b6bbc`), KO, el rechazo del mercado S-82 (`a48e4aed0`) | Cerrada en `1f2e9ac4c`; completa 51613158769 en marcha desde las 15:18 UTC |
| **Dinero de citas + Cierre de Belleza** · una sola | Rama única de Auto y Hogar, con S-88 (`be66be310`) y `77ddfd9c6` dentro; los 12 arreglos menores de Autos de Transporte (parche `autos-1.patch` en `0f6648121`, migración 0881); S-82 y S-98 juntas en una entrega de Productos (`4a5f0c752`, `31c552637`, `91b14de3e` y `b3434929d`); Mercados, MER-0b, S-86 y CAT-7 (Productos); lo que Belleza tenga construido, probado y revisado por otro modelo, con CIT-3 (Servicios) y Niños y Deporte (`f2e4b1d3c`); COM-25 y COM-26 (`22081b8f5`) si ya están unidas; S-88, GUA-2, HGR-4, HGR-5 y lo demás del Super Admin, montado por Hogar 2 (`60b76280a`; lo une Auto; trae S-73, S-92 y S-75, que no se separan) | Después del 5b + 6. Corte: 24 dic, 18:00 UTC; lo que no llegue, al 7. Si la rama de Servicios no está sana a esa hora, entra solo S-98 con `4a5f0c752`, sin CIT-3 |
| **6b** · la une País | Profesionales (`e7ad59fc0`), Doctores (`a14b2db42`), Bienes Raíces y Venta de Autos (`0e45a17a8`), País | Después |
| **7** | Pendientes S-78 y Eventos (`eafb1127d`), Confianza S-58, Equipo con S-72 y S-71 (`f7c7a41a2`, lo une su carril), Arreglos S-47 (`ab24429d8`, migración 1132), Planes S-112 (`3013ca00b`), y lo que no llegue al corte de la anterior | Después |
| **Solas** | La cola del CI que enseñe primero lo que falló; `d3f9b655d` (nginx); reintento de Docker Hub; `6fa90299c` (herramientas) | Entre subidas |
