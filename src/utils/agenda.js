import { collection, getDocs, query, where } from "firebase/firestore";
import { db } from "../firebase/config";

// Agenda de turnos: Iara abre, por día, una sucursal y los horarios que atiende (/admin → Agenda).
// Se guarda en la colección "agenda", un documento por día y sucursal: ID = fecha_sucursal.
// La web solo ofrece esos horarios, menos los que ya están reservados (colección "disponibilidad").

export const SUCURSALES = [
    { id: "casanova", nombre: "Isidro Casanova", corto: "CASANOVA", direccion: "República de Portugal 2812, Isidro Casanova, Provincia de Buenos Aires", direccionCorta: "República de Portugal 2812" },
    { id: "moron", nombre: "Morón", corto: "MORÓN", direccion: "Dr. José María Casullo 231, Morón, Provincia de Buenos Aires", direccionCorta: "Dr. José María Casullo 231" },
    { id: "ramos", nombre: "Ramos Mejía", corto: "RAMOS MEJÍA", direccion: "Avenida de Mayo 546, Ramos Mejía, Provincia de Buenos Aires", direccionCorta: "Avenida de Mayo 546" }
];

export const sucursalPorId = (id) => SUCURSALES.find((s) => s.id === id) || null;

// Horarios que se pueden abrir: de 8 a 20:30, cada media hora.
export const HORAS_AGENDA = Array.from({ length: 26 }, (_, i) => {
    const minutos = 8 * 60 + i * 30;
    return `${String(Math.floor(minutos / 60)).padStart(2, "0")}:${String(minutos % 60).padStart(2, "0")}`;
});

// Un turno de hoy que empieza en menos de esta cantidad de minutos ya no se ofrece.
export const MINUTOS_ANTICIPACION = 60;

// ---------- Fechas (siempre en hora local, sin UTC) ----------
export const fechaISO = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const hoyISO = () => fechaISO(new Date());
export const desdeISO = (iso) => {
    const [a, m, d] = String(iso).split("-").map(Number);
    return new Date(a, m - 1, d);
};
export const sumarDias = (iso, dias) => {
    const d = desdeISO(iso);
    d.setDate(d.getDate() + dias);
    return fechaISO(d);
};
// Lunes de la semana de esa fecha.
export const lunesDe = (iso) => {
    const d = desdeISO(iso);
    const dia = (d.getDay() + 6) % 7; // lunes = 0
    d.setDate(d.getDate() - dia);
    return fechaISO(d);
};

const DIAS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
export const nombreDia = (iso) => DIAS[desdeISO(iso).getDay()];
export const diaMes = (iso) => {
    const d = desdeISO(iso);
    return `${d.getDate()}/${d.getMonth() + 1}`;
};
// "Lunes 14/12"
export const fechaLarga = (iso) => `${nombreDia(iso)} ${diaMes(iso)}`;
// "08:00" -> "8 hs", "16:30" -> "16:30 hs"
export const horaTexto = (hora) => {
    const [h, m] = String(hora).split(":");
    return m === "00" ? `${Number(h)} hs` : `${Number(h)}:${m} hs`;
};

export const idAgenda = (fecha, sucursalId) => `${fecha}_${sucursalId}`;

const yaPaso = (fecha, hora, ahora) => {
    const [hh, mm] = hora.split(":").map(Number);
    const inicio = desdeISO(fecha);
    inicio.setHours(hh, mm, 0, 0);
    return inicio.getTime() - ahora.getTime() < MINUTOS_ANTICIPACION * 60 * 1000;
};

// ---------- Lecturas ----------
// Agenda entre dos fechas (inclusive): [{ fecha, sucursalId, horas }]
export const cargarAgenda = async (desde, hasta) => {
    const snap = await getDocs(query(collection(db, "agenda"), where("fecha", ">=", desde), where("fecha", "<=", hasta)));
    return snap.docs
        .map((d) => d.data())
        .filter((a) => a && a.fecha && a.sucursalId && Array.isArray(a.horas))
        .map((a) => ({ fecha: a.fecha, sucursalId: a.sucursalId, horas: [...a.horas].sort() }));
};

// Horarios ya reservados entre dos fechas: Set de "fecha_sucursal_hora".
export const cargarOcupados = async (desde, hasta) => {
    const snap = await getDocs(query(collection(db, "disponibilidad"), where("fecha", ">=", desde), where("fecha", "<=", hasta)));
    const ocupados = new Set();
    snap.forEach((d) => {
        const x = d.data();
        if (x.ocupado && x.fecha && x.sucursalId && x.hora) ocupados.add(`${x.fecha}_${x.sucursalId}_${x.hora}`);
    });
    return ocupados;
};

// Días con turnos libres, ordenados: [{ fecha, sucursalId, horas: [libres] }]
export const turnosLibres = (agenda, ocupados, { sucursalId = null, ahora = new Date() } = {}) =>
    agenda
        .filter((a) => !sucursalId || a.sucursalId === sucursalId)
        .map((a) => ({ ...a, horas: a.horas.filter((h) => !ocupados.has(`${a.fecha}_${a.sucursalId}_${h}`) && !yaPaso(a.fecha, h, ahora)) }))
        .filter((a) => a.horas.length > 0)
        .sort((x, y) => x.fecha.localeCompare(y.fecha) || x.sucursalId.localeCompare(y.sucursalId));

// Turnos libres de los próximos días, listos para mostrar o compartir.
export const cargarTurnosLibres = async ({ desde = hoyISO(), dias = 14, sucursalId = null } = {}) => {
    const hasta = sumarDias(desde, dias - 1);
    const [agenda, ocupados] = await Promise.all([cargarAgenda(desde, hasta), cargarOcupados(desde, hasta)]);
    return turnosLibres(agenda, ocupados, { sucursalId });
};

// ---------- Texto para compartir (mismo formato que los mensajes de Iara) ----------
export const armarTextoTurnos = ({ titulo, dias, incluirDireccion = false, link = "" }) => {
    const lineas = [];
    if (titulo?.trim()) lineas.push(titulo.trim());
    dias.forEach((d) => {
        const suc = sucursalPorId(d.sucursalId);
        lineas.push(`${fechaLarga(d.fecha)} – ${suc ? suc.corto : d.sucursalId}`);
        if (incluirDireccion && suc) lineas.push(`📍 ${suc.direccionCorta}`);
        d.horas.forEach((h) => lineas.push(horaTexto(h)));
    });
    if (dias.length === 0) lineas.push("Por ahora no hay turnos libres 💗");
    if (link) lineas.push("", `Reservá acá 👉 ${link}`);
    return lineas.join("\n");
};
