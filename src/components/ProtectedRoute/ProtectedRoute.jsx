import { Suspense, lazy, useState } from "react";
import { Navigate } from "react-router-dom";

// Se carga aparte (con la librería del QR) solo cuando hace falta activar el 2FA.
const ActivarDosFactores = lazy(() => import("../DosFactores/ActivarDosFactores").then((m) => ({ default: m.ActivarDosFactores })));
import { useAuth } from "../../context/AuthContext";
import { useCierreInactividad } from "../../utils/useCierreInactividad";


export const ProtectedRoute = ({ children }) => {
  const { user, loading, esAdmin, dosFactores, logout } = useAuth();
  // Solo se usa si Firebase todavía no tiene habilitada la verificación en dos pasos.
  const [sinDosFactores, setSinDosFactores] = useState(() => {
    try {
      return sessionStorage.getItem("perfectanias_2fa_mas_tarde") === "1";
    } catch {
      return false;
    }
  });
  const saltearDosFactores = () => {
    try {
      sessionStorage.setItem("perfectanias_2fa_mas_tarde", "1");
    } catch {
      // Sin almacenamiento: se vuelve a preguntar al recargar.
    }
    setSinDosFactores(true);
  };
  // El panel se cierra solo después de 30 minutos sin actividad.
  useCierreInactividad(Boolean(user && esAdmin), logout);

  // Esperamos a saber si hay usuario antes de redirigir.
  if (loading) return <p className="text-center text-muted py-5">Cargando...</p>;

  if (!user) return <Navigate to="/admin/login" replace />;

  // Hay sesión, pero no es una de las cuentas administradoras: no se muestra el panel.
  if (!esAdmin) {
    return (
      <div className="container py-5 text-center" style={{ maxWidth: "420px" }}>
        <h5 className="fw-bold mb-2" style={{ color: "#c47d9d" }}>Sin acceso</h5>
        <p className="text-muted small mb-4">Esta cuenta no tiene permiso para entrar al panel de Perfectanias.</p>
        <button type="button" onClick={logout} className="btn rounded-pill px-4 border-0 fw-bold" style={{ backgroundColor: "#d4a3b8", color: "#ffffff" }}>
          Cerrar sesión
        </button>
      </div>
    );
  }

  // Verificación en dos pasos: la primera vez se activa con un QR.
  if (!dosFactores.activado && !sinDosFactores) {
    return (
      <Suspense fallback={<p className="text-center text-muted py-5">Cargando...</p>}>
        <ActivarDosFactores onSaltear={saltearDosFactores} />
      </Suspense>
    );
  }

  // La cuenta ya tiene 2FA pero esta sesión se abrió sin el código (por ejemplo, una sesión vieja guardada):
  // se vuelve a entrar para que pida el código.
  if (dosFactores.activado && !dosFactores.enSesion) {
    return (
      <div className="container py-5 text-center" style={{ maxWidth: "420px" }}>
        <h5 className="fw-bold mb-2" style={{ color: "#c47d9d" }}>Volvé a ingresar</h5>
        <p className="text-muted small mb-4">Tu cuenta tiene verificación en dos pasos. Ingresá de nuevo con la contraseña y el código de tu app de autenticación.</p>
        <button type="button" onClick={logout} className="btn rounded-pill px-4 border-0 fw-bold" style={{ backgroundColor: "#d4a3b8", color: "#ffffff" }}>
          Ingresar de nuevo
        </button>
      </div>
    );
  }

  return children;
};
