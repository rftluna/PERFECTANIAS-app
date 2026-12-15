import { useCallback, useEffect, useMemo, useState } from "react";
import { doc, serverTimestamp, writeBatch } from "firebase/firestore";
import { toast } from "react-toastify";
import { db } from "../../firebase/config";
import { HORAS_AGENDA, SUCURSALES, cargarAgenda, cargarOcupados, diaMes, fechaLarga, hoyISO, idAgenda, lunesDe, sucursalPorId, sumarDias } from "../../utils/agenda";
import { mensajeError } from "../../utils/mensajeError";

const ROSA = "#d4a3b8";

// { fecha: { sucursalId: [horas] } } de una semana. Un día puede tener horarios en varias sucursales.
const armarSemana = (lunes, agenda) => {
    const semana = {};
    for (let i = 0; i < 7; i++) {
        const fecha = sumarDias(lunes, i);
        semana[fecha] = {};
        agenda.filter((a) => a.fecha === fecha).forEach((a) => (semana[fecha][a.sucursalId] = [...a.horas]));
    }
    return semana;
};

const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const ordenSucursal = (id) => SUCURSALES.findIndex((s) => s.id === id);

// Agenda semanal: por día, las sucursales y los horarios que se atienden. La web solo ofrece estos horarios.
export const AgendaAdmin = () => {
    const [lunes, setLunes] = useState(() => lunesDe(hoyISO()));
    const [guardada, setGuardada] = useState({});
    const [semana, setSemana] = useState({});
    const [ocupados, setOcupados] = useState(new Set());
    const [cargando, setCargando] = useState(true);
    const [guardando, setGuardando] = useState(false);

    const hoy = hoyISO();
    const domingo = sumarDias(lunes, 6);

    const cargar = useCallback(async () => {
        setCargando(true);
        try {
            const [agenda, ocup] = await Promise.all([cargarAgenda(lunes, domingo), cargarOcupados(lunes, domingo)]);
            const s = armarSemana(lunes, agenda);
            setGuardada(s);
            setSemana(s);
            setOcupados(ocup);
        } catch (error) {
            console.error(error);
            toast.error("No se pudo cargar la agenda. ¿Publicaste las reglas nuevas de Firestore?");
        } finally {
            setCargando(false);
        }
    }, [lunes, domingo]);

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- carga inicial de datos
        cargar();
    }, [cargar]);

    const hayCambios = useMemo(() => !igual(semana, guardada), [semana, guardada]);

    const cambiarSemana = (dias) => {
        if (hayCambios && !window.confirm("Tenés cambios sin guardar en esta semana. ¿Salir igual?")) return;
        setLunes((l) => (dias === 0 ? lunesDe(hoyISO()) : sumarDias(l, dias)));
    };

    const reservada = (fecha, sucursalId, hora) => ocupados.has(`${fecha}_${sucursalId}_${hora}`);

    const agregarSucursal = (fecha, sucursalId) => {
        if (!sucursalId) return;
        setSemana((s) => ({ ...s, [fecha]: { ...s[fecha], [sucursalId]: s[fecha][sucursalId] || [] } }));
    };

    const quitarSucursal = (fecha, sucursalId) => {
        const conReservas = (semana[fecha][sucursalId] || []).filter((h) => reservada(fecha, sucursalId, h));
        if (conReservas.length) {
            toast.info(`Ese día hay ${conReservas.length === 1 ? "un turno reservado" : `${conReservas.length} turnos reservados`} en ${sucursalPorId(sucursalId).nombre}. Cancelalos primero desde Reservas.`);
            return;
        }
        setSemana((s) => {
            const dia = { ...s[fecha] };
            delete dia[sucursalId];
            return { ...s, [fecha]: dia };
        });
    };

    const alternarHora = (fecha, sucursalId, hora) => {
        const horas = semana[fecha][sucursalId] || [];
        const tiene = horas.includes(hora);
        if (tiene && reservada(fecha, sucursalId, hora)) {
            toast.info("Ese horario ya está reservado. Si querés cancelarlo, hacelo desde Reservas.");
            return;
        }
        const nuevas = tiene ? horas.filter((h) => h !== hora) : [...horas, hora].sort();
        setSemana((s) => ({ ...s, [fecha]: { ...s[fecha], [sucursalId]: nuevas } }));
    };

    // Copia la semana anterior (mismo día de la semana, mismas sucursales y horarios).
    const copiarSemanaAnterior = async () => {
        try {
            const lunesAnterior = sumarDias(lunes, -7);
            const anterior = await cargarAgenda(lunesAnterior, sumarDias(lunesAnterior, 6));
            if (anterior.length === 0) {
                toast.info("La semana anterior no tiene agenda cargada.");
                return;
            }
            setSemana((s) => {
                const nueva = { ...s };
                anterior.forEach((a) => {
                    const fecha = sumarDias(a.fecha, 7);
                    if (fecha >= hoy && nueva[fecha]) nueva[fecha] = { ...nueva[fecha], [a.sucursalId]: [...a.horas] };
                });
                return nueva;
            });
            toast.success("Copiada. Revisá y tocá Guardar.");
        } catch (error) {
            toast.error("No se pudo copiar. " + mensajeError(error));
        }
    };

    const guardar = async () => {
        setGuardando(true);
        try {
            const batch = writeBatch(db);
            Object.entries(semana).forEach(([fecha, dia]) => {
                if (fecha < hoy) return;
                // Lo que estaba guardado y ya no tiene horarios se borra.
                Object.keys(guardada[fecha] || {}).forEach((suc) => {
                    if (!dia[suc] || dia[suc].length === 0) batch.delete(doc(db, "agenda", idAgenda(fecha, suc)));
                });
                Object.entries(dia).forEach(([suc, horas]) => {
                    if (horas.length > 0 && !igual(horas, guardada[fecha]?.[suc])) {
                        batch.set(doc(db, "agenda", idAgenda(fecha, suc)), { fecha, sucursalId: suc, horas: [...horas].sort(), actualizadoEn: serverTimestamp() });
                    }
                });
            });
            await batch.commit();
            toast.success("Agenda guardada. Ya se ve en la web.");
            await cargar();
        } catch (error) {
            console.error(error);
            toast.error("No se pudo guardar. " + mensajeError(error));
        } finally {
            setGuardando(false);
        }
    };

    const libresPorSucursal = useMemo(() => {
        const totales = {};
        Object.entries(semana).forEach(([fecha, dia]) => {
            if (fecha < hoy) return;
            Object.entries(dia).forEach(([suc, horas]) => {
                totales[suc] = (totales[suc] || 0) + horas.filter((h) => !reservada(fecha, suc, h)).length;
            });
        });
        return totales;
        // eslint-disable-next-line react-hooks/exhaustive-deps -- depende de la semana y de los ocupados
    }, [semana, ocupados, hoy]);

    return (
        <div className="card p-4 shadow-sm border rounded-4 bg-white">
            <div className="d-flex justify-content-between align-items-start flex-wrap gap-3 mb-3">
                <div>
                    <h5 className="fw-bold mb-1">📅 Agenda de turnos</h5>
                    <p className="text-muted small mb-0">Elegí, por día, en qué sucursales se atiende y qué horarios. Un día puede tener turnos en más de una sucursal. La web solo ofrece estos horarios (menos los que ya se reservaron).</p>
                </div>
                <div className="d-flex align-items-center gap-2 flex-wrap">
                    <button type="button" className="btn btn-sm btn-outline-secondary rounded-pill" onClick={() => cambiarSemana(-7)} aria-label="Semana anterior">
                        ←
                    </button>
                    <button type="button" className="btn btn-sm rounded-pill fw-semibold" style={{ backgroundColor: "#fff0f5", color: "#c47d9d" }} onClick={() => cambiarSemana(0)}>
                        Esta semana
                    </button>
                    <button type="button" className="btn btn-sm btn-outline-secondary rounded-pill" onClick={() => cambiarSemana(7)} aria-label="Semana siguiente">
                        →
                    </button>
                </div>
            </div>

            <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3 p-2 rounded-3" style={{ backgroundColor: "#fff7fa" }}>
                <strong>
                    Semana del {diaMes(lunes)} al {diaMes(domingo)}
                </strong>
                <span className="small text-muted">
                    {Object.keys(libresPorSucursal).length === 0
                        ? "Sin turnos abiertos"
                        : Object.entries(libresPorSucursal)
                              .sort(([a], [b]) => ordenSucursal(a) - ordenSucursal(b))
                              .map(([suc, n]) => `${sucursalPorId(suc)?.nombre}: ${n} libres`)
                              .join(" · ")}
                </span>
                <button type="button" className="btn btn-sm btn-link p-0" style={{ color: "#bd829d" }} onClick={copiarSemanaAnterior} disabled={cargando}>
                    Copiar la semana anterior
                </button>
            </div>

            {cargando ? (
                <p className="text-muted small">Cargando agenda...</p>
            ) : (
                <div className="d-flex flex-column gap-3">
                    {Object.entries(semana).map(([fecha, dia]) => {
                        const pasado = fecha < hoy;
                        const sucursalesDelDia = Object.keys(dia).sort((a, b) => ordenSucursal(a) - ordenSucursal(b));
                        const disponibles = SUCURSALES.filter((s) => !dia[s.id]);
                        return (
                            <div key={fecha} className="p-3 border rounded-3 agenda-dia" style={{ opacity: pasado ? 0.55 : 1, borderColor: sucursalesDelDia.length ? "#ead1dc" : undefined }}>
                                <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-2">
                                    <strong>
                                        {fechaLarga(fecha)} {fecha === hoy && <span className="badge rounded-pill ms-1" style={{ backgroundColor: ROSA }}>Hoy</span>}
                                    </strong>
                                    {!pasado && disponibles.length > 0 && (
                                        <select className="form-select form-select-sm" style={{ width: "auto" }} value="" onChange={(e) => agregarSucursal(fecha, e.target.value)} aria-label={`Agregar sucursal el ${fechaLarga(fecha)}`}>
                                            <option value="">{sucursalesDelDia.length ? "+ Otra sucursal" : "+ Abrir turnos en…"}</option>
                                            {disponibles.map((s) => (
                                                <option key={s.id} value={s.id}>
                                                    {s.nombre}
                                                </option>
                                            ))}
                                        </select>
                                    )}
                                </div>

                                {sucursalesDelDia.length === 0 && <small className="text-muted">{pasado ? "Sin turnos." : "Sin turnos este día."}</small>}

                                {sucursalesDelDia.map((suc) => {
                                    const horas = dia[suc];
                                    return (
                                        <div key={suc} className="mt-2 p-2 rounded-3" style={{ backgroundColor: "#fffafc", border: "1px solid #f6e9ef" }} data-sucursal={suc}>
                                            <div className="d-flex justify-content-between align-items-center mb-2">
                                                <span className="fw-semibold small" style={{ color: "#a2627f" }}>
                                                    📍 {sucursalPorId(suc)?.nombre} · {horas.length} {horas.length === 1 ? "horario" : "horarios"}
                                                </span>
                                                {!pasado && (
                                                    <button type="button" className="btn btn-sm btn-link p-0 text-muted" onClick={() => quitarSucursal(fecha, suc)}>
                                                        Quitar
                                                    </button>
                                                )}
                                            </div>
                                            {pasado ? (
                                                <small className="text-muted">{horas.join(" · ")}</small>
                                            ) : (
                                                <div className="d-flex flex-wrap gap-1">
                                                    {HORAS_AGENDA.map((h) => {
                                                        const abierta = horas.includes(h);
                                                        const conReserva = abierta && reservada(fecha, suc, h);
                                                        return (
                                                            <button
                                                                key={h}
                                                                type="button"
                                                                onClick={() => alternarHora(fecha, suc, h)}
                                                                aria-pressed={abierta}
                                                                title={conReserva ? "Reservado" : abierta ? "Abierto (tocá para cerrar)" : "Cerrado (tocá para abrir)"}
                                                                className="btn btn-sm"
                                                                style={{
                                                                    minWidth: "58px",
                                                                    fontSize: "12px",
                                                                    fontWeight: 700,
                                                                    borderRadius: "8px",
                                                                    backgroundColor: conReserva ? "#f3e6ec" : abierta ? ROSA : "#ffffff",
                                                                    color: conReserva ? "#a2627f" : abierta ? "#ffffff" : "#b9a9b1",
                                                                    border: `1px solid ${abierta ? ROSA : "#eee3e8"}`
                                                                }}
                                                            >
                                                                {conReserva ? `🔒 ${h}` : h}
                                                            </button>
                                                        );
                                                    })}
                                                </div>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        );
                    })}
                </div>
            )}

            <div className="d-flex align-items-center gap-3 mt-4 flex-wrap">
                <button type="button" onClick={guardar} disabled={guardando || !hayCambios} className="btn rounded-pill fw-bold px-4 border-0" style={{ backgroundColor: ROSA, color: "#ffffff" }}>
                    {guardando ? "Guardando..." : "Guardar agenda"}
                </button>
                {hayCambios && <small style={{ color: "#b04a68" }}>Tenés cambios sin guardar.</small>}
                <small className="text-muted">🔒 = horario ya reservado por una clienta.</small>
            </div>
        </div>
    );
};
