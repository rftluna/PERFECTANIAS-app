import { useCallback, useEffect, useState } from "react";
import { TotpMultiFactorGenerator, multiFactor, sendEmailVerification } from "firebase/auth";
import QRCode from "qrcode";
import { toast } from "react-toastify";
import { auth } from "../../firebase/config";
import { useAuth } from "../../context/AuthContext";
import { DOS_FACTORES_OBLIGATORIO } from "../../config/admins";
import "../Login/Login.css";

const ROSA = { backgroundColor: "#d4a3b8", color: "#ffffff" };

// Alta de la verificación en dos pasos (2FA) con una app de autenticación
// (Google Authenticator, Microsoft Authenticator, 1Password...). Se hace una sola vez por cuenta.
// Firebase exige que el correo esté verificado antes de activarla.
// Guía para la dueña: docs/DOS-FACTORES.md
export const ActivarDosFactores = ({ onSaltear }) => {
    const { user, logout, refrescarDosFactores } = useAuth();
    // "verificar-email" | "cargando" | "qr" | "reingresar" | "no-disponible"
    const [paso, setPaso] = useState(user.emailVerified ? "cargando" : "verificar-email");
    const [alta, setAlta] = useState(null); // { secreto, qr }
    const [codigo, setCodigo] = useState("");
    const [enviando, setEnviando] = useState(false);
    const [mailEnviado, setMailEnviado] = useState(false);

    // Se llama con paso = "cargando" (lo pone quien la dispara).
    const generarQr = useCallback(async () => {
        try {
            const sesion = await multiFactor(auth.currentUser).getSession();
            const secreto = await TotpMultiFactorGenerator.generateSecret(sesion);
            const url = secreto.generateQrCodeUrl(auth.currentUser.email, "Perfectanias panel");
            const qr = await QRCode.toDataURL(url, { width: 220, margin: 1 });
            setAlta({ secreto, qr });
            setPaso("qr");
        } catch (error) {
            console.error("2FA:", error?.code, error);
            if (error?.code === "auth/requires-recent-login" || error?.code === "auth/user-token-expired") setPaso("reingresar");
            else if (error?.code === "auth/unverified-email") setPaso("verificar-email");
            else setPaso("no-disponible");
        }
    }, []);

    useEffect(() => {
        if (paso !== "cargando" || alta) return;
        // eslint-disable-next-line react-hooks/set-state-in-effect -- pide el secreto a Firebase al abrir la pantalla
        generarQr();
    }, [paso, alta, generarQr]);

    const enviarVerificacion = async () => {
        setEnviando(true);
        try {
            auth.languageCode = "es";
            await sendEmailVerification(auth.currentUser);
            setMailEnviado(true);
            toast.info("Te mandamos un mail para verificar el correo.");
        } catch (error) {
            console.error(error);
            toast.error(error?.code === "auth/too-many-requests" ? "Ya te mandamos el mail hace poco. Esperá unos minutos." : "No se pudo mandar el mail. Probá de nuevo.");
        } finally {
            setEnviando(false);
        }
    };

    const yaVerifique = async () => {
        await refrescarDosFactores();
        if (auth.currentUser?.emailVerified) {
            // El token tiene que saber que el correo ya está verificado.
            await auth.currentUser.getIdToken(true);
            setPaso("cargando");
        } else {
            toast.warning("Todavía no figura verificado. Abrí el link del mail y volvé a tocar el botón.");
        }
    };

    const confirmar = async (e) => {
        e.preventDefault();
        const limpio = codigo.replace(/\s/g, "");
        if (!/^\d{6}$/.test(limpio)) {
            toast.warning("El código tiene 6 números.");
            return;
        }
        setEnviando(true);
        try {
            const asercion = TotpMultiFactorGenerator.assertionForEnrollment(alta.secreto, limpio);
            await multiFactor(auth.currentUser).enroll(asercion, `App de autenticación ${new Date().toISOString().slice(0, 10)}`);
            toast.success("Listo, la verificación en dos pasos quedó activada. Ingresá de nuevo con tu contraseña y el código.");
            // Se vuelve a entrar para que la sesión nueva lleve el segundo factor (lo piden las reglas).
            await logout();
        } catch (error) {
            console.error("2FA:", error?.code, error);
            setCodigo("");
            if (error?.code === "auth/requires-recent-login") setPaso("reingresar");
            else if (error?.code === "auth/too-many-requests") toast.error("Demasiados intentos. Esperá unos minutos.");
            else toast.error("Código incorrecto o vencido. Fijate que la hora del celular esté bien y probá con el código nuevo.");
        } finally {
            setEnviando(false);
        }
    };

    return (
        <div className="login-wrapper">
            <div className="login-form">
                <div className="login-icono">🛡️</div>
                <h2>Verificación en dos pasos</h2>

                {paso === "verificar-email" && (
                    <>
                        <p className="login-subtitulo">
                            Para proteger el panel, además de la contraseña vas a usar un código del celular. Primero hay que verificar tu correo <strong>{user.email}</strong>.
                        </p>
                        <button type="button" className="btn-login-rosa" onClick={enviarVerificacion} disabled={enviando}>
                            {enviando ? "Enviando..." : mailEnviado ? "Reenviar el mail" : "Mandarme el mail de verificación"}
                        </button>
                        {mailEnviado && (
                            <button type="button" className="btn-login-rosa mt-2" onClick={yaVerifique}>
                                Ya abrí el link
                            </button>
                        )}
                    </>
                )}

                {paso === "cargando" && <p className="login-subtitulo">Preparando el código QR...</p>}

                {paso === "qr" && alta && (
                    <form onSubmit={confirmar}>
                        <p className="login-subtitulo">Es obligatoria para entrar al panel y se hace una sola vez:</p>
                        <ol className="login-pasos text-start">
                            <li>Instalá en el celular una app de autenticación (Google Authenticator, Microsoft Authenticator o similar).</li>
                            <li>En la app tocá "Agregar" y escaneá este código.</li>
                            <li>Escribí abajo el código de 6 números que aparece.</li>
                        </ol>
                        <img src={alta.qr} alt="Código QR para la app de autenticación" width={220} height={220} className="d-block mx-auto my-3 border bg-white p-2" />
                        <p className="small text-muted text-break">
                            ¿No podés escanear? Cargá esta clave a mano: <code className="user-select-all">{alta.secreto.secretKey}</code>
                        </p>
                        <div className="form-group">
                            <label htmlFor="codigo-alta-2fa">Código de 6 números</label>
                            <input id="codigo-alta-2fa" inputMode="numeric" autoComplete="one-time-code" maxLength={7} autoFocus value={codigo} onChange={(e) => setCodigo(e.target.value)} required />
                        </div>
                        <button className="btn-login-rosa" type="submit" disabled={enviando}>
                            {enviando ? "Verificando..." : "Activar"}
                        </button>
                    </form>
                )}

                {paso === "reingresar" && (
                    <p className="login-subtitulo">Por seguridad, para activarla tenés que haber ingresado hace poco. Cerrá sesión, volvé a entrar y se abre esta pantalla de nuevo.</p>
                )}

                {paso === "no-disponible" && (
                    <>
                        <p className="login-subtitulo">
                            La verificación en dos pasos todavía no está habilitada en Firebase (ver docs/DOS-FACTORES.md). Por ahora podés seguir solo con la contraseña.
                        </p>
                        <button type="button" className="btn-login-rosa" onClick={onSaltear}>
                            Seguir al panel
                        </button>
                    </>
                )}

                {/* Mientras no sea obligatoria, nadie queda trabado: se puede seguir y activarla otro día. */}
                {!DOS_FACTORES_OBLIGATORIO && paso !== "no-disponible" && (
                    <button type="button" className="login-link-olvido mt-3" onClick={onSaltear}>
                        Activarla más tarde y seguir al panel
                    </button>
                )}

                <button type="button" onClick={logout} className="btn rounded-pill px-4 border-0 fw-bold mt-3" style={ROSA}>
                    Cerrar sesión
                </button>
            </div>
        </div>
    );
};
