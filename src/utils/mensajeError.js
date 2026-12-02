// Traduce los errores de Firebase a mensajes que la administradora pueda resolver,
// sin mostrar detalles internos (rutas, IDs, nombres de colecciones o textos del servidor).
// El error completo queda en la consola del navegador para poder diagnosticarlo.
const MENSAJES = {
    "permission-denied": "Tu cuenta no tiene permiso para hacer este cambio.",
    "unauthenticated": "Tu sesión venció. Volvé a iniciar sesión.",
    "unavailable": "No hay conexión con el servidor. Revisá internet y probá de nuevo.",
    "deadline-exceeded": "El servidor tardó demasiado. Probá de nuevo.",
    "resource-exhausted": "Se alcanzó el límite de uso por hoy. Probá más tarde.",
    "not-found": "Ese dato ya no existe. Recargá la página.",
    "already-exists": "Ese dato ya existe.",
    "invalid-argument": "Algún dato no tiene el formato correcto. Revisalo y probá de nuevo.",
    "failed-precondition": "No se pudo completar el cambio. Recargá la página y probá de nuevo.",
    "aborted": "Otra persona cambió lo mismo al mismo tiempo. Probá de nuevo.",
    "auth/network-request-failed": "No hay conexión. Revisá internet y probá de nuevo.",
    "auth/too-many-requests": "Demasiados intentos. Esperá unos minutos y probá de nuevo.",
    "auth/requires-recent-login": "Por seguridad, cerrá sesión y volvé a entrar antes de hacer este cambio.",
};

/** Mensaje seguro para mostrar. Ejemplo: toast.error("No se pudo guardar. " + mensajeError(err)) */
export function mensajeError(error) {
    console.error(error);
    const codigo = String(error?.code || "").replace(/^firestore\//, "");
    return MENSAJES[codigo] || "Probá de nuevo en unos minutos.";
}
