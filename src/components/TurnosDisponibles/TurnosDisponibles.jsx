import { useEffect, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { toast } from "react-toastify";
import { FaMapMarkerAlt, FaShareAlt } from "react-icons/fa";
import { useTurno } from "../../context/TurnoContext";
import { SUCURSALES, cargarTurnosLibres, fechaLarga, horaTexto, sucursalPorId } from "../../utils/agenda";
import { linkWhatsAppLocal } from "../../utils/legales";
import { useDatosLegales } from "../../utils/useDatosLegales";
import { useMetaPagina } from "../../utils/useMetaPagina";
import "./TurnosDisponibles.css";

// Cuántos días hacia adelante muestra la página.
const DIAS_VISIBLES = 21;

// Página pública /turnos: los turnos libres de la agenda, para compartir en Instagram, WhatsApp, etc.
// /turnos/casanova (o ?sucursal=casanova, el formato anterior) muestra solo esa sucursal.
export const TurnosDisponibles = () => {
    const navigate = useNavigate();
    const params = useParams();
    const [searchParams] = useSearchParams();
    const filtro = sucursalPorId(params.sucursal || searchParams.get("sucursal"))?.id || null;
    const sucFiltro = sucursalPorId(filtro);

    useMetaPagina(
        sucFiltro ? `Turnos disponibles en ${sucFiltro.nombre}` : "Turnos disponibles",
        sucFiltro
            ? `Turnos libres de pestañas y cejas en Perfectanias ${sucFiltro.nombre} (${sucFiltro.direccionCorta}). Elegí tu horario y reservá online.`
            : "Turnos libres de pestañas y cejas en Perfectanias: Isidro Casanova, Morón y Ramos Mejía. Elegí tu horario y reservá online.",
        sucFiltro ? `/turnos/${sucFiltro.id}` : "/turnos"
    );

    const { setSucursal, setFechaSeleccionada, limpiarAsignaciones, setHoraPreferida, setPaso } = useTurno();
    const { datos } = useDatosLegales();

    const [dias, setDias] = useState([]);
    const [estado, setEstado] = useState("cargando"); // cargando | ok | error
    const [intento, setIntento] = useState(0);

    useEffect(() => {
        let activo = true;
        // eslint-disable-next-line react-hooks/set-state-in-effect -- carga de los turnos libres
        setEstado("cargando");
        cargarTurnosLibres({ dias: DIAS_VISIBLES })
            .then((lista) => {
                if (!activo) return;
                setDias(lista);
                setEstado("ok");
            })
            .catch((error) => {
                console.error("Turnos disponibles:", error);
                if (activo) setEstado("error");
            });
        return () => {
            activo = false;
        };
    }, [intento]);

    const visibles = filtro ? dias.filter((d) => d.sucursalId === filtro) : dias;

    const elegirFiltro = (id) => navigate(id ? `/turnos/${id}` : "/turnos", { replace: true });

    // Tocar un horario lleva a elegir servicios con el día, la sucursal y la hora ya elegidos.
    const reservar = (dia, hora) => {
        const suc = sucursalPorId(dia.sucursalId);
        setSucursal({ id: suc.id, nombre: suc.nombre, direccion: suc.direccion });
        setFechaSeleccionada(dia.fecha);
        limpiarAsignaciones();
        setHoraPreferida(hora);
        setPaso(2);
        navigate("/category/pestanas");
        toast.info(`Elegí tu servicio y tocá Continuar: ya guardamos el ${fechaLarga(dia.fecha)} a las ${horaTexto(hora)} en ${suc.nombre}.`, { autoClose: 6000 });
    };

    const compartir = async () => {
        const url = window.location.href;
        if (navigator.share) {
            try {
                await navigator.share({ title: "Turnos disponibles · Perfectanias", text: "Mirá los turnos libres de Perfectanias ✨", url });
            } catch {
                // Se canceló el menú de compartir.
            }
            return;
        }
        try {
            await navigator.clipboard.writeText(url);
            toast.info("🔗 Link copiado.");
        } catch {
            toast.info("Copiá el link desde la barra del navegador.");
        }
    };

    const whatsapp = linkWhatsAppLocal(datos.whatsapp, "Hola! Quería consultar por un turno 💗");

    return (
        <div className="turnos-pagina">
            <header className="turnos-hero">
                <span className="turnos-hero-marca">Perfectanias ✨</span>
                <h1>Turnos disponibles</h1>
                {sucFiltro && (
                    <p className="turnos-hero-sucursal">
                        <FaMapMarkerAlt aria-hidden="true" /> {sucFiltro.nombre} · {sucFiltro.direccionCorta}
                    </p>
                )}
                <p>Pestañas y cejas · próximas {DIAS_VISIBLES / 7} semanas. Tocá un horario para reservarlo.</p>
                <button type="button" className="turnos-compartir" onClick={compartir}>
                    <FaShareAlt aria-hidden="true" /> Compartir
                </button>
            </header>

            <div className="turnos-filtros" role="group" aria-label="Filtrar por sucursal">
                {[{ id: null, nombre: "Todas" }, ...SUCURSALES].map((s) => (
                    <button key={s.id || "todas"} type="button" aria-pressed={filtro === s.id} className={`turnos-filtro ${filtro === s.id ? "activo" : ""}`} onClick={() => elegirFiltro(s.id)}>
                        {s.nombre}
                    </button>
                ))}
            </div>

            {estado === "cargando" ? (
                <div className="turnos-lista" aria-busy="true">
                    {[0, 1, 2].map((i) => (
                        <div key={i} className="turnos-dia turnos-dia-cargando" />
                    ))}
                </div>
            ) : estado === "error" ? (
                <div className="turnos-vacio" role="alert">
                    <p>No pudimos cargar los turnos.</p>
                    <button type="button" className="turnos-filtro activo" onClick={() => setIntento((n) => n + 1)}>
                        Reintentar
                    </button>
                </div>
            ) : visibles.length === 0 ? (
                <div className="turnos-vacio">
                    <span aria-hidden="true">💗</span>
                    <p>Por ahora no hay turnos libres{filtro ? ` en ${sucursalPorId(filtro).nombre}` : ""}.</p>
                    {whatsapp && (
                        <a href={whatsapp} target="_blank" rel="noreferrer" className="turnos-filtro activo">
                            Consultanos por WhatsApp
                        </a>
                    )}
                </div>
            ) : (
                <div className="turnos-lista">
                    {visibles.map((dia) => {
                        const suc = sucursalPorId(dia.sucursalId);
                        return (
                            <section key={`${dia.fecha}_${dia.sucursalId}`} className="turnos-dia" aria-label={`${fechaLarga(dia.fecha)} en ${suc?.nombre}`}>
                                <div className="turnos-dia-cabecera">
                                    <h2>{fechaLarga(dia.fecha)}</h2>
                                    <span className="turnos-sucursal">{suc?.corto}</span>
                                </div>
                                <p className="turnos-direccion">
                                    <FaMapMarkerAlt aria-hidden="true" /> {suc?.direccionCorta}
                                </p>
                                <div className="turnos-horas">
                                    {dia.horas.map((h) => (
                                        <button key={h} type="button" className="turnos-hora" onClick={() => reservar(dia, h)} aria-label={`Reservar ${fechaLarga(dia.fecha)} a las ${horaTexto(h)} en ${suc?.nombre}`}>
                                            {horaTexto(h)}
                                        </button>
                                    ))}
                                </div>
                            </section>
                        );
                    })}
                </div>
            )}
        </div>
    );
};
