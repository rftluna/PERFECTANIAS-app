import { useEffect, useRef, useState } from "react";
import { useTurno } from "../../context/TurnoContext";
import "./IntroPerfectanias.css";

const PUNTOS = 8;
const TAU = Math.PI * 2;
const TAMANO_PUNTO = 10;

/** Dos anillos alrededor del logo: 4 puntos en el interior y 4 en el exterior. */
const ANILLOS = [
    { radio: 0.3, velocidad: 0.6, fase: 0 },
    { radio: 0.42, velocidad: 0.42, fase: Math.PI / 4 }
];

const easeOutCubic = (x) => 1 - Math.pow(1 - x, 3);
const entre0y1 = (x) => Math.min(1, Math.max(0, x));

/**
 * Presentación de brillos al entrar a la portada de Perfectanias: el logo aparece en el centro y,
 * alrededor, puntos rosa dorado llegan en espiral desde afuera y giran flotando. Sin fotos.
 * Orden al entrar: esta presentación → "Preparando tu experiencia..." (ModalSucursal) → sucursales.
 * Se muestra en cada visita a la portada (ver App.jsx). Con "reducir movimiento" los puntos quedan fijos.
 */
export function IntroPerfectanias() {
    const [abierta, setAbierta] = useState(true);
    const puntos = useRef([]);
    const { setIntroTerminada } = useTurno();

    // Mientras dura la presentación, "Preparando tu experiencia" espera (ver ModalSucursal)
    useEffect(() => {
        setIntroTerminada(false);
        return () => setIntroTerminada(true);
    }, [setIntroTerminada]);

    useEffect(() => {
        // Ya terminó: nada que animar
        if (!abierta) return;
        const elementos = puntos.current.filter(Boolean);
        const reducido = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        const inicio = performance.now();
        let cuadro = 0;

        // Coloca cada punto según el tiempo transcurrido `ahora` (milisegundos).
        const colocar = (ahora) => {
            const W = window.innerWidth;
            const H = window.innerHeight;
            const cx = W / 2;
            const cy = H / 2;
            const base = Math.min(W, H);
            const lejos = Math.max(W, H) * 0.75;
            const t = Math.max(0, (ahora - inicio) / 1000);

            elementos.forEach((el, i) => {
                const esInterior = i < PUNTOS / 2;
                const anillo = ANILLOS[esInterior ? 0 : 1];
                const lugar = esInterior ? i : i - PUNTOS / 2;
                const angulo0 = (lugar * TAU) / (PUNTOS / 2) + anillo.fase;
                const radioFinal = base * anillo.radio;
                // Entrada escalonada: de 0 a 1 en 1,4 s por punto.
                const entrada = reducido ? 1 : easeOutCubic(entre0y1((t - (0.2 + i * 0.1)) / 1.4));
                // Espiral: el radio se cierra mientras el ángulo avanza y se cierran las vueltas.
                const radio = lejos + (radioFinal - lejos) * entrada;
                const vueltas = (1 - entrada) * 2.2 * Math.PI;
                const angulo = angulo0 + (reducido ? 0 : anillo.velocidad * t) + vueltas;
                const flota = reducido ? 0 : Math.sin(t * 1.4 + i) * 6;
                const x = cx + radio * Math.cos(angulo) - TAMANO_PUNTO / 2;
                const y = cy + radio * Math.sin(angulo) - TAMANO_PUNTO / 2 + flota;
                el.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${0.6 + 0.4 * entrada})`;
                el.style.opacity = String(reducido ? 1 : Math.min(1, entrada * 1.6));
            });
        };

        if (reducido) {
            colocar(inicio);
            return;
        }
        const bucle = (ahora) => {
            colocar(ahora);
            cuadro = requestAnimationFrame(bucle);
        };
        cuadro = requestAnimationFrame(bucle);
        return () => cancelAnimationFrame(cuadro);
    }, [abierta]);

    // Al terminar la animación (o al tocar Saltar) se quita del todo y sigue "Preparando tu experiencia".
    if (!abierta) return null;

    const terminar = () => {
        setIntroTerminada(true);
        setAbierta(false);
    };

    return (
        <section
            className="intro-perf"
            aria-label="Presentación de Perfectanias"
            onAnimationEnd={(e) => {
                if (e.target === e.currentTarget) terminar();
            }}
        >
            <button type="button" className="intro-perf-saltar" onClick={terminar}>
                Saltar
            </button>

            <div className="intro-perf-orbita" aria-hidden="true">
                {Array.from({ length: PUNTOS }, (_, i) => (
                    <span
                        key={i}
                        ref={(el) => {
                            puntos.current[i] = el;
                        }}
                        className="intro-perf-punto"
                    />
                ))}
            </div>

            <div className="intro-perf-centro">
                <img src="/logo.webp" alt="Perfectanias" width="170" height="170" className="intro-perf-logo" />
                <p className="intro-perf-linea">Pestañas · Cejas · Uñas</p>
            </div>
        </section>
    );
}
