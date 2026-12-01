import { fechaLarga, horaTexto, sucursalPorId } from "./agenda";

// Imagen vertical 1080x1920 (historia de Instagram / estado de WhatsApp) con los turnos libres.
const ANCHO = 1080;
const ALTO = 1920;

const fuente = () => (typeof document !== "undefined" && getComputedStyle(document.body).fontFamily) || "system-ui, sans-serif";

// Corta en renglones que entren en "ancho", sin partir ningún elemento (palabra u horario).
const renglones = (ctx, texto, ancho, separador = " ", piezas = null) => {
    const palabras = piezas || texto.split(" ");
    const lineas = [];
    let actual = "";
    palabras.forEach((p) => {
        const prueba = actual ? `${actual}${separador}${p}` : p;
        if (ctx.measureText(prueba).width > ancho && actual) {
            lineas.push(actual);
            actual = p;
        } else actual = prueba;
    });
    if (actual) lineas.push(actual);
    return lineas;
};

// Arma los bloques (un día cada uno) con una escala de letra; devuelve el alto total.
const medir = (ctx, dias, escala, familia) => {
    const tamDia = Math.round(54 * escala);
    const tamHoras = Math.round(46 * escala);
    const anchoTexto = ANCHO - 2 * 120;
    let alto = 0;
    let muyAncho = false;
    const bloques = dias.map((d) => {
        const suc = sucursalPorId(d.sucursalId);
        ctx.font = `800 ${tamDia}px ${familia}`;
        const titulo = `${fechaLarga(d.fecha)} · ${suc ? suc.corto : d.sucursalId}`;
        if (ctx.measureText(titulo).width > anchoTexto) muyAncho = true;
        ctx.font = `600 ${tamHoras}px ${familia}`;
        const horas = renglones(ctx, "", anchoTexto, "  ·  ", d.horas.map(horaTexto));
        const altoBloque = tamDia * 1.25 + horas.length * tamHoras * 1.35 + 54 * escala;
        alto += altoBloque;
        return { titulo, horas, altoBloque, tamDia, tamHoras };
    });
    return { bloques, alto, muyAncho };
};

export const generarImagenTurnos = async ({ titulo, dias, link }) => {
    const canvas = document.createElement("canvas");
    canvas.width = ANCHO;
    canvas.height = ALTO;
    const ctx = canvas.getContext("2d");
    const familia = fuente();
    if (document.fonts?.ready) await document.fonts.ready;

    // Fondo rosa degradado
    const fondo = ctx.createLinearGradient(0, 0, ANCHO, ALTO);
    fondo.addColorStop(0, "#fff7fa");
    fondo.addColorStop(0.55, "#fbe9f0");
    fondo.addColorStop(1, "#f2c9d9");
    ctx.fillStyle = fondo;
    ctx.fillRect(0, 0, ANCHO, ALTO);
    ctx.fillStyle = "rgba(255,255,255,0.45)";
    ctx.beginPath();
    ctx.arc(ANCHO - 120, 170, 260, 0, Math.PI * 2);
    ctx.fill();

    ctx.textAlign = "center";
    ctx.textBaseline = "top";

    // Marca y título
    ctx.fillStyle = "#bd829d";
    ctx.font = `800 40px ${familia}`;
    ctx.fillText("P E R F E C T A N I A S  ✨", ANCHO / 2, 150);
    ctx.fillStyle = "#2c282c";
    ctx.font = `800 84px ${familia}`;
    const lineasTitulo = renglones(ctx, (titulo || "Turnos disponibles").trim(), ANCHO - 160).slice(0, 2);
    lineasTitulo.forEach((l, i) => ctx.fillText(l, ANCHO / 2, 230 + i * 100));

    // Tarjeta con los días
    const arriba = 230 + lineasTitulo.length * 100 + 60;
    const abajoReservado = 300; // espacio para el pie
    const altoDisponible = ALTO - arriba - abajoReservado - 80;

    let visibles = dias;
    let medida;
    let escala = 1.5;
    // Empieza con letra grande (pocos días) y la achica hasta que entre; si aun así no entra, muestra menos días.
    for (;;) {
        medida = medir(ctx, visibles, escala, familia);
        if (medida.alto <= altoDisponible && !medida.muyAncho) break;
        if (escala > 0.62) escala -= 0.04;
        else if (visibles.length > 1) visibles = visibles.slice(0, -1);
        else break;
    }
    const sobran = dias.length - visibles.length;

    const altoTarjeta = Math.max(medida.alto + 80, 220) + (sobran ? 70 : 0);
    // La tarjeta queda centrada en el espacio libre (un poco más arriba que el centro).
    const yTarjeta = arriba + Math.max(0, (altoDisponible - altoTarjeta) * 0.4);
    ctx.fillStyle = "rgba(255,255,255,0.92)";
    ctx.shadowColor = "rgba(196,125,157,0.25)";
    ctx.shadowBlur = 40;
    ctx.beginPath();
    ctx.roundRect(70, yTarjeta, ANCHO - 140, altoTarjeta, 48);
    ctx.fill();
    ctx.shadowBlur = 0;

    let y = yTarjeta + 50;
    if (visibles.length === 0) {
        ctx.fillStyle = "#987587";
        ctx.font = `600 52px ${familia}`;
        ctx.fillText("Por ahora no hay turnos libres 💗", ANCHO / 2, y + 30);
    }
    medida.bloques.forEach((b, i) => {
        ctx.fillStyle = "#c47d9d";
        ctx.font = `800 ${b.tamDia}px ${familia}`;
        ctx.fillText(b.titulo, ANCHO / 2, y);
        y += b.tamDia * 1.25;
        ctx.fillStyle = "#4a3f45";
        ctx.font = `600 ${b.tamHoras}px ${familia}`;
        b.horas.forEach((l) => {
            ctx.fillText(l, ANCHO / 2, y);
            y += b.tamHoras * 1.35;
        });
        y += 54 * escala;
        if (i < medida.bloques.length - 1) {
            ctx.fillStyle = "#f1e3e9";
            ctx.fillRect(ANCHO / 2 - 160, y - 30 * escala, 320, 3);
        }
    });
    if (sobran) {
        ctx.fillStyle = "#bd829d";
        ctx.font = `700 40px ${familia}`;
        ctx.fillText(`+ ${sobran} ${sobran === 1 ? "día más" : "días más"} en la web`, ANCHO / 2, y);
    }

    // Pie: cómo reservar
    ctx.fillStyle = "#d4a3b8";
    ctx.beginPath();
    ctx.roundRect(140, ALTO - 300, ANCHO - 280, 120, 60);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.font = `800 46px ${familia}`;
    ctx.fillText("Reservá tu turno online 💗", ANCHO / 2, ALTO - 268);
    if (link) {
        ctx.fillStyle = "#987587";
        ctx.font = `600 36px ${familia}`;
        ctx.fillText(link.replace(/^https?:\/\//, ""), ANCHO / 2, ALTO - 150);
    }

    return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), "image/png"));
};
