# GymFlow – Combinados, paso 2

Esta entrega añade el apartado **Combinados** para preparar y guardar planes de entrenamiento con bloques de fuerza y cardio.

## Qué incluye
- Nueva opción «Combinados» en la navegación de escritorio y móvil.
- Selección de grupos de fuerza y rutinas de cardio existentes.
- Orden de bloques editable antes de guardar.
- Guardado local de planes combinados.
- Eliminación de planes sin borrar sesiones de fuerza o cardio.
- Migración Dexie v8, aditiva, que permite el estado `planned` para planes todavía no iniciados.

## Qué no incluye todavía
Esta entrega no inicia ni ejecuta los bloques, no los vincula todavía a sesiones hijas y no implementa la recuperación de una sesión combinada en curso. Eso corresponde al siguiente paso.

## Probar
1. Descomprimir en una carpeta nueva.
2. Abrir la carpeta en VS Code.
3. Ejecutar `npm install`.
4. Ejecutar `npm run build`.
5. Ejecutar `npm run dev` y abrir la dirección local indicada.
6. Entrar en «Combinados», crear un plan con al menos dos bloques y guardarlo.

No publicar en GitHub Pages hasta completar las pruebas de ejecución y calendario.
