# Copias de seguridad de Firestore

El plan gratuito de Firebase (Spark) **no guarda copias de seguridad** y no permite el export
administrado de Firestore. Por eso este repositorio hace una copia propia todas las semanas.

## Qué se guarda y dónde

| | |
|---|---|
| **Cuándo** | Todos los lunes a las 03:23 (hora de Argentina), y cuando se pida a mano. |
| **Qué incluye** | Todas las colecciones de Firestore con sus subcolecciones: servicios, reservas, disponibilidad, agenda, config, reseñas, reseñas pendientes, invitaciones y administradoras. También la lista de cuentas de Auth (UID, email y estado). |
| **Qué NO incluye** | Las contraseñas de las cuentas (Firebase no deja exportarlas desde acá), las reglas de Firestore (ya están versionadas en `firestore.rules`) y la configuración de Firebase, Vercel y EmailJS. |
| **Dónde** | GitHub → pestaña **Actions** → flujo **Copia de seguridad** → cada ejecución → sección **Artifacts**. |
| **Cuánto tiempo** | 90 días (unas 13 copias semanales). |
| **Formato** | Un archivo `copia-AAAA-MM-DD.7z` cifrado (AES-256) con `firestore.json` y `usuarios.json` adentro. |

El repositorio es público: por eso la copia va **cifrada**. Sin la contraseña (`BACKUP_PASSWORD`)
el archivo no se puede abrir, ni siquiera para ver los nombres de los archivos de adentro.

## Configuración (una sola vez)

### 1. Cuenta de servicio de solo lectura

1. Entrá a [Google Cloud Console](https://console.cloud.google.com/) con el proyecto de Firebase de Perfectanias elegido arriba.
2. **IAM y administración → Cuentas de servicio → Crear cuenta de servicio**. Nombre: `copia-de-seguridad`.
3. Dale dos roles: **Cloud Datastore Viewer** (lee Firestore) y **Firebase Authentication Viewer** (lee la lista de cuentas). Ninguno puede escribir ni borrar.
4. Entrá a la cuenta creada → **Claves → Agregar clave → Crear clave nueva → JSON**. Se descarga un archivo.

### 2. Secretos en GitHub

En GitHub: **Settings → Secrets and variables → Actions → New repository secret**.

1. **`FIREBASE_COPIA_SA`**: pegá el contenido completo del archivo JSON del paso anterior. Después borrá el archivo de tu compu.
2. **`BACKUP_PASSWORD`**: una contraseña larga (16 caracteres o más) para cifrar las copias.
   **Guardala en un gestor de contraseñas**: si se pierde, las copias no se pueden abrir.

Para probar: **Actions → Copia de seguridad → Run workflow**. En 1 o 2 minutos aparece el archivo.
En el registro de la ejecución se ve cuántos documentos se copiaron por colección.

## Abrir una copia

1. GitHub → **Actions → Copia de seguridad** → elegir una ejecución con ✓ → **Artifacts** → descargar.
2. GitHub entrega un `.zip`; adentro está el `.7z`.
3. Abrir el `.7z` con [7-Zip](https://www.7-zip.org/) e ingresar la contraseña `BACKUP_PASSWORD`.

## Restaurar

> Restaurar **pisa** los documentos que tengan la misma ruta. Probalo primero en un proyecto de Firebase nuevo y vacío.

Hace falta Node.js 22 y una cuenta de servicio **con permiso de escritura** en el proyecto de
destino (rol *Cloud Datastore User*). Desde la carpeta del repositorio:

```bash
npm install --no-save firebase-admin@13
# Primero sin --confirmar: muestra qué se va a restaurar y dónde, sin escribir nada
FIREBASE_COPIA_SA="$(cat cuenta-destino.json)" node scripts/restaurar-firestore.mjs firestore.json
# Si está todo bien, el mismo comando con --confirmar al final
FIREBASE_COPIA_SA="$(cat cuenta-destino.json)" node scripts/restaurar-firestore.mjs firestore.json --confirmar
```

Después de restaurar en un proyecto nuevo:
- Crear de nuevo las cuentas de las administradoras (`usuarios.json` tiene los emails). Si el UID de la dueña cambia, actualizarlo en `src/config/admins.js` y en `firestore.rules`.
- Publicar las reglas: `firebase deploy --only firestore:rules`.
- Actualizar la configuración de Firebase en `src/firebase/config.js` y las variables de Vercel.

## Prueba de restauración

Cada 3 meses conviene restaurar la última copia en un proyecto de prueba y controlar que estén los
servicios, la agenda y las reservas. Una copia que nunca se probó no es una copia confiable.
