# Perfectanias

Turnos online para el salón Perfectanias (pestañas, cejas y uñas): catálogo de servicios, reserva con seña, reseñas y panel de administración.

- **Stack:** React + Vite, Firebase (Firestore, Auth y App Check), EmailJS. Publicado en Vercel.
- **Desarrollo:** `npm ci` y `npm run dev`. Las variables de entorno están en `.env.example`.
- **Calidad:** `npm run lint`, `npm run build` y `npm run test:reglas` (pruebas de las reglas de Firestore con el emulador).

## Documentación

- [`SECURITY.md`](SECURITY.md): cómo está protegida la app y cómo reportar un problema.
- [`docs/COPIAS-DE-SEGURIDAD.md`](docs/COPIAS-DE-SEGURIDAD.md): copia semanal de Firestore y cómo restaurarla.
- [`docs/DOS-FACTORES.md`](docs/DOS-FACTORES.md): verificación en dos pasos del panel (cuando se mergee).

Los textos legales (términos, privacidad, cancelación y arrepentimiento) se completan desde el panel `/admin` → Legales.
