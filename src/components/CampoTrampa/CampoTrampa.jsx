import "./CampoTrampa.css";

/**
 * Campo "trampa" anti-bots: queda fuera de la pantalla y oculto para lectores de pantalla,
 * así que una persona nunca lo completa. Los bots que llenan todos los campos sí lo hacen,
 * y ese envío se descarta mostrando el mensaje de éxito de siempre (el bot no se entera).
 */
export const CampoTrampa = ({ id, value, onChange }) => (
    <div className="campo-trampa" aria-hidden="true">
        <label htmlFor={id}>No completar este campo</label>
        <input id={id} type="text" name="sitio_web" tabIndex={-1} autoComplete="off" value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
);
