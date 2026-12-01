import "./CampoTrampa.css";

/**
 * Campo "trampa" anti-bots: queda fuera de la pantalla y oculto para lectores de pantalla,
 * así que una persona nunca lo completa. Los bots que llenan todos los campos sí lo hacen,
 * y ese envío se descarta mostrando el mensaje de éxito de siempre (el bot no se entera).
 *
 * Nombre y etiqueta sin palabras que el autocompletado del navegador reconozca
 * (web, url, email, nombre…) y marcas para que los gestores de contraseñas lo ignoren:
 * así una clienta real nunca lo llena sin darse cuenta.
 */
export const CampoTrampa = ({ id, value, onChange }) => (
    <div className="campo-trampa" aria-hidden="true">
        <label htmlFor={id}>No completar</label>
        <input
            id={id}
            type="text"
            name="pf_hp_ctrl"
            tabIndex={-1}
            autoComplete="off"
            data-lpignore="true"
            data-1p-ignore="true"
            data-bwignore="true"
            data-form-type="other"
            value={value}
            onChange={(e) => onChange(e.target.value)}
        />
    </div>
);
