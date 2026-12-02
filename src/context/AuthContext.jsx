import {
  multiFactor,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
} from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { auth, db } from "../firebase/config";
import { DUENA_UID } from "../config/admins";

//creamos el contexto
const AuthContext = createContext();

//custom hook
export const useAuth = () => {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuth debe usarse dentro de un AuthProvider");
  }

  return context;
};

// ¿La cuenta es administradora? La dueña siempre; el resto si tiene su documento en "admins".
const consultarEsAdmin = async (firebaseUser) => {
  if (!firebaseUser) return false;
  if (firebaseUser.uid === DUENA_UID) return true;
  try {
    const snap = await getDoc(doc(db, "admins", firebaseUser.uid));
    return snap.exists();
  } catch (error) {
    console.error("No se pudo verificar el rol de administradora:", error);
    return false;
  }
};

// Verificación en dos pasos (2FA): si la cuenta tiene una app de autenticación activada y si
// esta sesión se abrió con el código. Las reglas de Firestore miran lo mismo en el token.
const consultarDosFactores = async (firebaseUser) => {
  if (!firebaseUser) return { activado: false, enSesion: false };
  const activado = multiFactor(firebaseUser).enrolledFactors.length > 0;
  let enSesion = false;
  try {
    const { claims } = await firebaseUser.getIdTokenResult();
    enSesion = Boolean(claims.firebase?.sign_in_second_factor);
  } catch (error) {
    console.error("No se pudo leer la sesión:", error);
  }
  return { activado, enSesion };
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [esAdmin, setEsAdmin] = useState(false);
  const [dosFactores, setDosFactores] = useState({ activado: false, enSesion: false });

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setLoading(true);
      setUser(firebaseUser);
      const [admin, dosPasos] = await Promise.all([consultarEsAdmin(firebaseUser), consultarDosFactores(firebaseUser)]);
      setEsAdmin(admin);
      setDosFactores(dosPasos);
      setLoading(false);
    });

    return unsubscribe;
  }, []);

  // Se usa después de aceptar una invitación, cuando recién se creó el documento en "admins".
  const refrescarRol = useCallback(async () => {
    const resultado = await consultarEsAdmin(auth.currentUser);
    setEsAdmin(resultado);
    return resultado;
  }, []);

  // Después de activar el 2FA o de verificar el correo, para releer el estado de la cuenta.
  const refrescarDosFactores = useCallback(async () => {
    const actual = auth.currentUser;
    if (actual) await actual.reload();
    const resultado = await consultarDosFactores(auth.currentUser);
    setDosFactores(resultado);
    return resultado;
  }, []);

  const login = (email, password) => {
    return signInWithEmailAndPassword(auth, email, password);
  };

  const logout = async () => {
    try {
      await signOut(auth);
    } catch (error) {
      console.error("Error al cerrar sesión:", error);
    }
  };

  return (
    <AuthContext.Provider value={{ user, loading, esAdmin, dosFactores, refrescarRol, refrescarDosFactores, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
};
