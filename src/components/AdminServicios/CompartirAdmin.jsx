import { useEffect, useMemo, useState } from "react";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { toast } from "react-toastify";
import { BsWhatsapp } from "react-icons/bs";
import { FaCopy, FaDownload, FaExternalLinkAlt, FaImage, FaShareAlt, FaTrash } from "react-icons/fa";
import { db } from "../../firebase/config";
import { SUCURSALES, armarTextoTurnos, cargarTurnosLibres, diaMes, hoyISO, lunesDe, sumarDias } from "../../utils/agenda";
import { generarImagenTurnos } from "../../utils/imagenTurnos";
import { mensajeError } from "../../utils/mensajeError";

const ROSA = "#d4a3b8";

const RANGOS = [
    { id: "esta", texto: "Esta semana" },
    { id: "proxima", texto: "Próxima semana" },
    { id: "7", texto: "Próximos 7 días" },
    { id: "14", texto: "Próximos 14 días" }
];

const calcularRango = (id) => {
    const hoy = hoyISO();
    if (id === "esta") return { desde: hoy, dias: Math.max(1, 7 - ((new Date().getDay() + 6) % 7)) };
    if (id === "proxima") return { desde: sumarDias(lunesDe(hoy), 7), dias: 7 };
    return { desde: hoy, dias: Number(id) || 7 };
};

const EJEMPLOS_DESTINO = [
    { nombre: "Mi Instagram", url: "https://www.instagram.com/" },
    { nombre: "Canal de WhatsApp", url: "https://whatsapp.com/channel/" }
];

// Compartir los turnos libres: texto con el formato de Iara, link a /turnos e imagen para historias,
// hacia la app o cuenta que ella elija (Instagram propio o del local, WhatsApp, canal, etc.).
export const CompartirAdmin = () => {
    const [rango, setRango] = useState("esta");
    const [sucursalId, setSucursalId] = useState("");
    const [titulo, setTitulo] = useState("✨ Turnos disponibles ✨");
    const [conDireccion, setConDireccion] = useState(false);
    const [conLink, setConLink] = useState(true);

    const [dias, setDias] = useState([]);
    const [cargando, setCargando] = useState(true);
    const [texto, setTexto] = useState("");
    const [editado, setEditado] = useState(false);

    const [imagen, setImagen] = useState(null); // { blob, url }
    const [generandoImagen, setGenerandoImagen] = useState(false);

    const [destinos, setDestinos] = useState([]);
    const [nuevoDestino, setNuevoDestino] = useState({ nombre: "", url: "" });

    const linkDe = (id) => `${window.location.origin}/turnos${id ? `/${id}` : ""}`;
    const link = linkDe(sucursalId);
    const { desde, dias: cantidadDias } = useMemo(() => calcularRango(rango), [rango]);

    // Turnos libres del rango elegido
    useEffect(() => {
        let activo = true;
        // eslint-disable-next-line react-hooks/set-state-in-effect -- carga de turnos libres al cambiar filtros
        setCargando(true);
        cargarTurnosLibres({ desde, dias: cantidadDias, sucursalId: sucursalId || null })
            .then((lista) => activo && setDias(lista))
            .catch((error) => {
                console.error(error);
                toast.error("No se pudieron cargar los turnos libres.");
            })
            .finally(() => activo && setCargando(false));
        return () => {
            activo = false;
        };
    }, [desde, cantidadDias, sucursalId]);

    // Texto armado automáticamente (hasta que Iara lo edite a mano)
    const textoAutomatico = useMemo(() => armarTextoTurnos({ titulo, dias, incluirDireccion: conDireccion, link: conLink ? link : "" }), [titulo, dias, conDireccion, conLink, link]);
    const textoFinal = editado ? texto : textoAutomatico;

    // La imagen se vuelve a generar si cambian los turnos o el título
    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- la imagen anterior ya no corresponde
        setImagen((img) => {
            if (img) URL.revokeObjectURL(img.url);
            return null;
        });
    }, [dias, titulo, link]);

    // Destinos guardados (config/compartir)
    useEffect(() => {
        getDoc(doc(db, "config", "compartir"))
            .then((snap) => setDestinos(snap.exists() && Array.isArray(snap.data().destinos) ? snap.data().destinos : []))
            .catch(() => setDestinos([]));
    }, []);

    const guardarDestinos = async (lista) => {
        try {
            await setDoc(doc(db, "config", "compartir"), { destinos: lista });
            setDestinos(lista);
            return true;
        } catch (error) {
            toast.error("No se pudo guardar. " + mensajeError(error));
            return false;
        }
    };

    const agregarDestino = async (e) => {
        e.preventDefault();
        const nombre = nuevoDestino.nombre.trim();
        let url = nuevoDestino.url.trim();
        if (!nombre || !url) return;
        if (!/^https?:\/\//i.test(url)) url = `https://${url}`;
        try {
            new URL(url);
        } catch {
            toast.warning("Revisá el link: tiene que ser una dirección web.");
            return;
        }
        if (await guardarDestinos([...destinos, { nombre: nombre.slice(0, 40), url: url.slice(0, 300) }])) {
            setNuevoDestino({ nombre: "", url: "" });
            toast.success("Destino guardado.");
        }
    };

    const borrarDestino = (i) => {
        if (window.confirm(`¿Borrar "${destinos[i].nombre}"?`)) guardarDestinos(destinos.filter((_, k) => k !== i));
    };

    const copiar = async (valor, aviso) => {
        try {
            await navigator.clipboard.writeText(valor);
            toast.info(aviso);
            return true;
        } catch {
            toast.warning("No se pudo copiar automáticamente: seleccioná el texto y copialo a mano.");
            return false;
        }
    };

    // Menú de compartir del celular: ahí elige la app y la cuenta (Instagram, WhatsApp, Facebook, etc.)
    const compartirTexto = async () => {
        if (!navigator.share) {
            copiar(textoFinal, "Texto copiado. Pegalo donde quieras publicarlo.");
            return;
        }
        try {
            await navigator.share({ text: textoFinal });
        } catch {
            // Cancelado
        }
    };

    const generarImagen = async () => {
        setGenerandoImagen(true);
        try {
            const blob = await generarImagenTurnos({ titulo, dias, link: conLink ? link : `${window.location.origin}/turnos` });
            setImagen((img) => {
                if (img) URL.revokeObjectURL(img.url);
                return { blob, url: URL.createObjectURL(blob) };
            });
        } catch (error) {
            console.error(error);
            toast.error("No se pudo generar la imagen.");
        } finally {
            setGenerandoImagen(false);
        }
    };

    const nombreImagen = `turnos-perfectanias-${desde}.png`;

    const compartirImagen = async () => {
        const archivo = new File([imagen.blob], nombreImagen, { type: "image/png" });
        if (navigator.canShare?.({ files: [archivo] })) {
            try {
                await navigator.share({ files: [archivo], text: conLink ? link : undefined });
            } catch {
                // Cancelado
            }
        } else {
            toast.info("Este navegador no comparte imágenes: descargala y subila desde Instagram.");
        }
    };

    const abrirDestino = async (destino) => {
        await copiar(textoFinal, `Texto copiado. Pegalo en ${destino.nombre}.`);
        window.open(destino.url, "_blank", "noopener");
    };

    const estiloBoton = (principal) => ({
        backgroundColor: principal ? ROSA : "#fff0f5",
        color: principal ? "#ffffff" : "#c47d9d",
        border: `1px solid ${principal ? ROSA : "#ead1dc"}`
    });

    return (
        <div className="row g-4">
            {/* OPCIONES Y TEXTO */}
            <div className="col-lg-7">
                <div className="card p-4 shadow-sm border rounded-4 bg-white">
                    <h5 className="fw-bold mb-1">📣 Compartir turnos disponibles</h5>
                    <p className="text-muted small mb-3">Arma el mensaje con los turnos libres de la agenda y el link para reservar. Elegí a dónde mandarlo.</p>

                    <div className="row g-2 mb-3">
                        <div className="col-sm-6">
                            <label className="form-label small fw-semibold" htmlFor="comp-rango">
                                Días
                            </label>
                            <select id="comp-rango" className="form-select" value={rango} onChange={(e) => setRango(e.target.value)}>
                                {RANGOS.map((r) => (
                                    <option key={r.id} value={r.id}>
                                        {r.texto}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div className="col-sm-6">
                            <label className="form-label small fw-semibold" htmlFor="comp-sucursal">
                                Sucursal
                            </label>
                            <select id="comp-sucursal" className="form-select" value={sucursalId} onChange={(e) => setSucursalId(e.target.value)}>
                                <option value="">Todas</option>
                                {SUCURSALES.map((s) => (
                                    <option key={s.id} value={s.id}>
                                        {s.nombre}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div className="col-12">
                            <label className="form-label small fw-semibold" htmlFor="comp-titulo">
                                Título
                            </label>
                            <input id="comp-titulo" className="form-control" maxLength={60} value={titulo} onChange={(e) => setTitulo(e.target.value)} placeholder="✨ Tercer semana ✨" />
                        </div>
                        <div className="col-12 d-flex gap-4 flex-wrap">
                            <div className="form-check">
                                <input id="comp-direccion" type="checkbox" className="form-check-input" checked={conDireccion} onChange={(e) => setConDireccion(e.target.checked)} />
                                <label htmlFor="comp-direccion" className="form-check-label small">
                                    Incluir dirección 📍
                                </label>
                            </div>
                            <div className="form-check">
                                <input id="comp-link" type="checkbox" className="form-check-input" checked={conLink} onChange={(e) => setConLink(e.target.checked)} />
                                <label htmlFor="comp-link" className="form-check-label small">
                                    Agregar link para reservar
                                </label>
                            </div>
                        </div>
                    </div>

                    <div className="d-flex justify-content-between align-items-center mb-1">
                        <label className="form-label small fw-semibold m-0" htmlFor="comp-texto">
                            Mensaje {cargando ? "(cargando...)" : `· ${dias.length} ${dias.length === 1 ? "día" : "días"} con turnos (desde el ${diaMes(desde)})`}
                        </label>
                        {editado && (
                            <button type="button" className="btn btn-link btn-sm p-0" style={{ color: "#bd829d" }} onClick={() => setEditado(false)}>
                                Volver al automático
                            </button>
                        )}
                    </div>
                    <textarea
                        id="comp-texto"
                        className="form-control mb-3"
                        rows={12}
                        value={textoFinal}
                        onChange={(e) => {
                            setTexto(e.target.value);
                            setEditado(true);
                        }}
                        style={{ fontSize: "14px" }}
                    />

                    <div className="d-flex flex-wrap gap-2">
                        <button type="button" className="btn rounded-pill fw-bold px-3" style={estiloBoton(true)} onClick={compartirTexto} disabled={cargando}>
                            <FaShareAlt className="me-1" /> Compartir…
                        </button>
                        <a className="btn rounded-pill fw-semibold px-3" style={estiloBoton(false)} href={`https://wa.me/?text=${encodeURIComponent(textoFinal)}`} target="_blank" rel="noreferrer">
                            <BsWhatsapp className="me-1" /> WhatsApp
                        </a>
                        <button type="button" className="btn rounded-pill fw-semibold px-3" style={estiloBoton(false)} onClick={() => copiar(textoFinal, "Texto copiado.")}>
                            <FaCopy className="me-1" /> Copiar texto
                        </button>
                        <button type="button" className="btn rounded-pill fw-semibold px-3" style={estiloBoton(false)} onClick={() => copiar(link, "Link copiado.")}>
                            <FaCopy className="me-1" /> Copiar link
                        </button>
                    </div>
                    <div className="mt-3 p-3 rounded-3" style={{ backgroundColor: "#fff7fa", border: "1px solid #f1e3e9" }}>
                        <div className="small fw-semibold mb-2">🔗 Links para la bio, el sticker de Instagram o WhatsApp</div>
                        {[{ id: "", nombre: "Todas las sucursales" }, ...SUCURSALES].map((s) => (
                            <div key={s.id || "todas"} className="d-flex align-items-center justify-content-between gap-2 py-1">
                                <span className="small">
                                    <strong>{s.nombre}</strong>{" "}
                                    <code style={{ color: "#a2627f" }}>{linkDe(s.id).replace(/^https?:\/\//, "")}</code>
                                </span>
                                <button type="button" className="btn btn-sm rounded-pill px-2 py-0" style={estiloBoton(false)} onClick={() => copiar(linkDe(s.id), `Link de ${s.nombre} copiado.`)} aria-label={`Copiar link de ${s.nombre}`}>
                                    <FaCopy />
                                </button>
                            </div>
                        ))}
                    </div>
                    <small className="text-muted d-block mt-2">
                        En el celular, <strong>Compartir…</strong> abre el menú del teléfono para elegir la app y la cuenta (Instagram, WhatsApp, Facebook…). Si elegís una sucursal, el mensaje lleva el link de esa sucursal.
                    </small>
                </div>
            </div>

            {/* IMAGEN Y DESTINOS */}
            <div className="col-lg-5">
                <div className="card p-4 shadow-sm border rounded-4 bg-white mb-4">
                    <h6 className="fw-bold mb-1">🖼️ Imagen para historia</h6>
                    <p className="text-muted small mb-3">Vertical (1080×1920), con los mismos turnos. Ideal para historias de Instagram y estados de WhatsApp.</p>
                    {imagen ? (
                        <>
                            <img src={imagen.url} alt="Vista previa de la imagen con los turnos" className="w-100 rounded-3 border mb-3" style={{ maxWidth: "260px", display: "block", margin: "0 auto" }} />
                            <div className="d-flex flex-wrap gap-2 justify-content-center">
                                <button type="button" className="btn rounded-pill fw-bold px-3" style={estiloBoton(true)} onClick={compartirImagen}>
                                    <FaShareAlt className="me-1" /> Compartir imagen
                                </button>
                                <a className="btn rounded-pill fw-semibold px-3" style={estiloBoton(false)} href={imagen.url} download={nombreImagen}>
                                    <FaDownload className="me-1" /> Descargar
                                </a>
                            </div>
                        </>
                    ) : (
                        <button type="button" className="btn rounded-pill fw-bold px-3" style={estiloBoton(true)} onClick={generarImagen} disabled={generandoImagen || cargando}>
                            <FaImage className="me-1" /> {generandoImagen ? "Generando..." : "Generar imagen"}
                        </button>
                    )}
                </div>

                <div className="card p-4 shadow-sm border rounded-4 bg-white">
                    <h6 className="fw-bold mb-1">📌 Mis destinos</h6>
                    <p className="text-muted small mb-3">Guardá las cuentas donde publicás (tu Instagram, el del local, el canal de WhatsApp…). Al tocar uno se copia el mensaje y se abre esa cuenta para pegarlo.</p>

                    {destinos.length === 0 ? (
                        <p className="small text-muted">Todavía no guardaste destinos.</p>
                    ) : (
                        <div className="d-flex flex-column gap-2 mb-3">
                            {destinos.map((d, i) => (
                                <div key={`${d.nombre}-${i}`} className="d-flex align-items-center gap-2">
                                    <button type="button" className="btn btn-sm rounded-pill fw-semibold flex-grow-1 text-start" style={estiloBoton(false)} onClick={() => abrirDestino(d)} title={d.url}>
                                        <FaExternalLinkAlt className="me-2" />
                                        {d.nombre}
                                    </button>
                                    <button type="button" className="btn btn-sm btn-link text-muted p-1" onClick={() => borrarDestino(i)} aria-label={`Borrar ${d.nombre}`}>
                                        <FaTrash />
                                    </button>
                                </div>
                            ))}
                        </div>
                    )}

                    <form onSubmit={agregarDestino} className="d-flex flex-column gap-2">
                        <input className="form-control form-control-sm" placeholder={`Nombre (ej: ${EJEMPLOS_DESTINO[0].nombre})`} maxLength={40} value={nuevoDestino.nombre} onChange={(e) => setNuevoDestino((d) => ({ ...d, nombre: e.target.value }))} aria-label="Nombre del destino" />
                        <input className="form-control form-control-sm" placeholder="Link (ej: instagram.com/tu_cuenta)" maxLength={300} value={nuevoDestino.url} onChange={(e) => setNuevoDestino((d) => ({ ...d, url: e.target.value }))} aria-label="Link del destino" />
                        <button type="submit" className="btn btn-sm rounded-pill fw-semibold align-self-start" style={estiloBoton(true)} disabled={!nuevoDestino.nombre.trim() || !nuevoDestino.url.trim()}>
                            Agregar destino
                        </button>
                    </form>
                    <small className="text-muted d-block mt-3">Instagram no permite publicar desde una web: copiamos el mensaje y abrimos la cuenta para que lo pegues, o usá la imagen.</small>
                </div>
            </div>
        </div>
    );
};
