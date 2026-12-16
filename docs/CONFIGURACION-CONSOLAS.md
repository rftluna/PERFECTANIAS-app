# Configuraciones que se hacen en las consolas (no en el código)

Cada una se hace una sola vez y tarda entre 5 y 10 minutos. Están en orden de importancia.
Después de cada una conviene pedirle a Claude que verifique la web publicada.

---

## 1. Restringir la clave de Firebase a la web

La clave de Firebase está en el código de la página (como en toda web con Firebase). Restringirla
hace que Google solo la acepte cuando el pedido sale de los sitios de Perfectanias.

1. Entrá a [Google Cloud → Credenciales](https://console.cloud.google.com/apis/credentials?project=perfectanias-app).
2. En **Claves de API**, abrí la que empieza con `AIzaSyB99d…` (se llama algo como
   "Browser key (auto created by Firebase)"). Para confirmarlo, tocá **Mostrar clave**.
3. En **Restricciones de aplicaciones**, elegí **Sitios web** (o "Referentes HTTP").
4. Tocá **Agregar** y cargá estas direcciones, una por una:
   - `https://perfectanias.vercel.app/*`
   - `https://perfectanias-app.firebaseapp.com/*` ← la usan los links de los mails (recuperar contraseña, verificar correo)
   - `https://perfectanias-app.web.app/*`
   - `http://localhost:5173/*` ← solo para programar en la compu
5. En **Restricciones de API** dejá **No restringir la clave** por ahora (es un segundo paso opcional,
   con más riesgo de romper el ingreso si falta alguna API).
6. Tocá **Guardar**. El cambio tarda hasta 5 minutos en aplicarse.

**Qué revisar después:** que cargue la web, que se pueda reservar y entrar al panel.
**Efecto secundario:** las vistas previas de Vercel de cada PR (`perfectanias-…-rftluna.vercel.app`) ya
no van a poder leer datos de Firebase. La web publicada sí.

---

## 2. Protección contra la enumeración de correos (Firebase Authentication)

Evita que alguien averigüe qué correos tienen cuenta en el panel probando en el login.

1. [Firebase Console](https://console.firebase.google.com/project/perfectanias-app/authentication/settings) → **Authentication** → **Configuración** (Settings).
2. En **Acciones de usuarios** (User actions), tildá **Protección contra la enumeración de correos electrónicos**.
3. **Guardar**.

---

## 3. Limitar EmailJS a la web

La clave pública de EmailJS también está en la página. Limitarla evita que alguien mande mails
desde tu cuenta (y gaste el cupo mensual).

1. Entrá a [dashboard.emailjs.com](https://dashboard.emailjs.com) → **Account** → **Security**.
2. En **Allowed origins / domains**, agregá `perfectanias.vercel.app` (y `localhost` si programás en la compu).
3. Si hay opción de límite de envíos (**Request limit / Rate limit**), poné algo como 1 mail cada 10 segundos.
4. Guardar.

Si la pantalla es distinta a esta descripción, mandale una captura a Claude.

---

## 4. App Check → Aplicar (Enforce)

Recién **2 o 3 días después** de cargar la clave de reCAPTCHA en Vercel (hecho el 1/12):

1. [Firebase → App Check → APIs](https://console.firebase.google.com/project/perfectanias-app/appcheck/apis).
2. Abrí **Cloud Firestore** y mirá el gráfico de pedidos: casi todos tienen que figurar como **verificados**.
3. Mandale la captura a Claude antes de tocar **Aplicar**. Si se aplica con muchos pedidos sin verificar,
   la web deja de cargar servicios y reservas para esas visitas.
4. Repetir con **Authentication**.

---

## 5. Verificación en dos pasos (2FA) del panel

Ver `docs/DOS-FACTORES.md`. Resumen: habilitar TOTP en Firebase, que cada administradora la active,
y recién después publicar las reglas que la exigen.
