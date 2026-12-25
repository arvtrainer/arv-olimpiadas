# Olimpiadas ARV TRAINER

App para que cada cliente apunte sus marcas en la semana de Olimpiadas desde el móvil, sin hojas impresas.

- `/` · Clientes: nombre, apellido y un código propio de 4 cifras. Las marcas se guardan solas.
- `/entrenador` · Equipo: QR para la tele, lista de personas, corregir marcas y descargar el Excel.

## Configuración en Vercel

- **Storage → Redis (Upstash)** conectado al proyecto (la misma base del quiz; aquí todas las claves empiezan por `oli:`).
- Variable de entorno `TRAINER_PIN` con el código de los entrenadores.

## Cambiar la programación

Las pruebas y los ejercicios de cada día están en `data/pruebas.ts`. No cambies el `id` de una prueba que ya tenga marcas.

En Resistencia no hay máquina fija: cada persona elige una de las cuatro cada día (`MACHINES`) y las que ya tienen marca quedan bloqueadas. El día se guarda con la marca.

## Historial

En `/entrenador` → **Marcas de ediciones anteriores** se sube el Excel de las Olimpiadas (todas las hojas que empiezan por "Resultados"). Volver a subirlo sustituye el historial. Nunca se guardan marcas de clientes en este repositorio.

Los resultados no caducan. Descargad el Excel al acabar cada edición como copia de seguridad.
