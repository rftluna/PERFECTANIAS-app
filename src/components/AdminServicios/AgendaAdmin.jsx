import { useCallback, useEffect, useMemo, useState } from "react";
import { doc, serverTimestamp, writeBatch } from "firebase/firestore";
import { toast } from "react-toastify";
import { db } from "../../firebase/config";
import { HORAS_AGENDA, SUCURSALES, cargarAgenda, cargarOcupados, diaMes, fechaLarga, hoyISO, idAgenda, lunesDe, sumarDias } from "../../utils/agenda";

const ROSA = "#d4a3b8";

// { fecha: { sucursalId, horas: [] } } de una semana, a partir de lo guardado.
const armarSemana = (lunes, agenda) => {
    const semana = {};
    for (let i = 0; i < 7; i++) {
        const fecha = sumarDias(lunes, i);
        const delDia = agenda.find((a) => a.fecha === fecha);
        semana[fecha] = { sucursalId: delDia?.sucursalId || "", horas: delDia ? [...delDia.horas] : [] };
    }
    return semana;
};

const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// Agenda semanal: por día, la sucursal y los horarios que se atienden. La web solo ofrece estos horarios.
export const AgendaAdmin = () => {
    const [lunes, setLunes] = useState(() => lunesDe(hoyISO()));
    const [guardada, setGuardada] = useState({});
    const [semana, setSemana] = useState({});
    const [agendaOriginal, setAgendaOriginal] = useState([]);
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
            setAgendaOriginal(agenda);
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

    const elegirSucursal = (fecha, sucursalId) => {
        setSemana((s) => {
            const dia = s[fecha];
            const conReservas = dia.horas.filter((h) => reservada(fecha, dia.sucursalId, h));
            if (dia.sucursalId && conReservas.length && sucursalId !== dia.sucursalId) {
                toast.warning(`Ese día ya hay ${conReservas.length === 1 ? "un turno reservado" : `${conReservas.length} turnos reservados`} en la otra sucursal. Revisalo en Reservas.`);
            }
            return { ...s, [fecha]: { sucursalId, horas: sucursalId ? dia.horas : [] } };
        });
    };

    const alternarHora = (fecha, hora) => {
        setSemana((s) => {
            const dia = s[fecha];
            if (!dia.sucursalId) return s;
            const tiene = dia.horas.includes(hora);
            if (tiene && reservada(fecha, dia.sucursalId, hora)) {
                toast.info("Ese horario ya está reservado. Si querés cancelarlo, hacelo desde Reservas.");
                return s;
            }
            const horas = tiene ? dia.horas.filter((h) => h !== hora) : [...dia.horas, hora].sort();
            return { ...s, [fecha]: { ...dia, horas } };
        });
    };

    const limpiarDia = (fecha) => setSemana((s) => ({ ...s, [fecha]: { sucursalId: s[fecha].sucursalId, horas: s[fecha].horas.filter((h) => reservada(fecha, s[fecha].sucursalId, h)) } }));

    // Copia la semana anterior (mismo día de la semana, misma sucursal y horarios).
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
                    if (fecha >= hoy && nueva[fecha]) nueva[fecha] = { sucursalId: a.sucursalId, horas: [...a.horas] };
                });
                return nueva;
            });
            toast.success("Copiada. Revisá y tocá Guardar.");
        } catch (error) {
            toast.error("No se pudo copiar: " + error.message);
        }
    };

    const guardar = async () => {
        setGuardando(true);
        try {
            const batch = writeBatch(db);
            Object.entries(semana).forEach(([fecha, dia]) => {
                if (fecha < hoy) return;
                // Si cambió la sucursal (o se vació el día), se borra lo que había guardado.
                agendaOriginal
                    .filter((a) => a.fecha === fecha && (a.sucursalId !== dia.sucursalId || dia.horas.length === 0))
                    .forEach((a) => batch.delete(doc(db, "agenda", idAgenda(fecha, a.sucursalId))));
                if (dia.sucursalId && dia.horas.length > 0) {
                    batch.set(doc(db, "agenda", idAgenda(fecha, dia.sucursalId)), { fecha, sucursalId: dia.sucursalId, horas: [...dia.horas].sort(), actualizadoEn: serverTimestamp() });
                }
            });
            await batch.commit();
            toast.success("Agenda guardada. Ya se ve en la web.");
            await cargar();
        } catch (error) {
            console.error(error);
            toast.error("No se pudo guardar: " + error.message);
        } finally {
            setGuardando(false);
        }
    };

    const totalLibres = Object.entries(semana).reduce((acc, [fecha, d]) => acc + (fecha >= hoy ? d.horas.filter((h) => !reservada(fecha, d.sucursalId, h)).length : 0), 0);

    return (
        <div className="card p-4 shadow-sm border rounded-4 bg-white">
            <div className="d-flex justify-content-between align-items-start flex-wrap gap-3 mb-3">
                <div>
                    <h5 className="fw-bold mb-1">📅 Agenda de turnos</h5>
                    <p className="text-muted small mb-0">Elegí, por día, la sucursal y los horarios que atendés. La web solo ofrece estos horarios (menos los que ya se reservaron).</p>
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
                <span className="small text-muted">{totalLibres} turnos libres</span>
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
                        return (
                            <div key={fecha} className="p-3 border rounded-3" style={{ opacity: pasado ? 0.55 : 1, borderColor: dia.horas.length ? "#ead1dc" : undefined }}>
                                <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-2">
                                    <strong>
                                        {fechaLarga(fecha)} {fecha === hoy && <span className="badge rounded-pill ms-1" style={{ backgroundColor: ROSA }}>Hoy</span>}
                                    </strong>
                                    <div className="d-flex align-items-center gap-2">
                                        <select className="form-select form-select-sm" style={{ width: "auto" }} value={dia.sucursalId} onChange={(e) => elegirSucursal(fecha, e.target.value)} disabled={pasado} aria-label={`Sucursal del ${fechaLarga(fecha)}`}>
                                            <option value="">Sin turnos</option>
                                            {SUCURSALES.map((s) => (
                                                <option key={s.id} value={s.id}>
                                                    {s.nombre}
                                                </option>
                                            ))}
                                        </select>
                                        {dia.horas.length > 0 && !pasado && (
                                            <button type="button" className="btn btn-sm btn-link p-0 text-muted" onClick={() => limpiarDia(fecha)}>
                                                Limpiar
                                            </button>
                                        )}
                                    </div>
                                </div>

                                {dia.sucursalId && !pasado ? (
                                    <div className="d-flex flex-wrap gap-1">
                                        {HORAS_AGENDA.map((h) => {
                                            const abierta = dia.horas.includes(h);
                                            const conReserva = abierta && reservada(fecha, dia.sucursalId, h);
                                            return (
                                                <button
                                                    key={h}
                                                    type="button"
                                                    onClick={() => alternarHora(fecha, h)}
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
                                ) : (
                                    !pasado && <small className="text-muted">Elegí una sucursal para abrir horarios.</small>
                                )}
                                {pasado && dia.horas.length > 0 && <small className="text-muted">{dia.horas.join(" · ")}</small>}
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
