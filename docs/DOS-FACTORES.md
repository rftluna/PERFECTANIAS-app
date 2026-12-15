# Verificación en dos pasos (2FA) del panel

Después de la contraseña, el panel pide el código de 6 números de una app de autenticación
(Google Authenticator, Microsoft Authenticator, 1Password...). Así, aunque alguien consiga la
contraseña de una administradora, no puede entrar sin su celular.

Se activa en cuatro pasos, **en este orden**. Si las reglas se publican antes de que todas las
administradoras tengan su 2FA activado, las que no lo activaron no van a poder ver ni editar nada.

## 1. Pasar Firebase Auth a Identity Platform (una sola vez)

1. Firebase Console → proyecto **perfectanias-app** → **Authentication** → **Settings**.
2. Tocá **Upgrade** / **Actualizar a Identity Platform** y confirmá.

El proyecto sigue en el plan gratuito (Spark). Identity Platform es gratis hasta 3.000 usuarias
activas por día, muy por encima de lo que usa el panel. Si la consola pide una cuenta de
facturación para seguir, frená ahí y consultalo antes de aceptar.

## 2. Habilitar el código de app de autenticación (TOTP)

No hay botón en la consola: se hace con un comando. Abrí
[Google Cloud Shell](https://shell.cloud.google.com/?show=terminal) con la cuenta dueña del proyecto y pegá:

```bash
curl -X PATCH "https://identitytoolkit.googleapis.com/admin/v2/projects/perfectanias-app/config?updateMask=mfa" \
  -H "Authorization: Bearer $(gcloud auth print-access-token)" \
  -H "Content-Type: application/json" \
  -H "X-Goog-User-Project: perfectanias-app" \
  -d '{"mfa":{"providerConfigs":[{"state":"ENABLED","totpProviderConfig":{"adjacentIntervals":2}}]}}'
```

La respuesta tiene que mostrar `"state": "ENABLED"`. `adjacentIntervals: 2` acepta el código de
hasta un minuto antes o después, por si la hora del celular está un poco corrida.

## 3. Cada administradora activa su 2FA

1. Entrar al panel (`/admin`) con el correo y la contraseña de siempre.
2. Si el correo no está verificado, el panel manda un mail: abrir el link y tocar **Ya abrí el link**.
3. Escanear el QR con la app de autenticación y escribir el código de 6 números.
4. El panel cierra la sesión: volver a entrar con la contraseña **y** el código.

Mientras los pasos 1 y 2 no estén hechos, el panel avisa que el 2FA no está habilitado y deja
seguir solo con la contraseña. Y mientras no se haga el paso 4, cada pantalla del alta tiene
**"Activarla más tarde y seguir al panel"**: nadie queda sin acceso si el mail tarda o se pierde.

## 4. Publicar las reglas que lo exigen

Con todas las administradoras ya activadas, mergear el PR **"Reglas: exigir el 2FA en el panel"**,
que además tiene que pasar `DOS_FACTORES_OBLIGATORIO` a `true` en `src/config/admins.js` (así el
panel deja de ofrecer "Activarla más tarde").
Al mergear, GitHub publica las reglas solo (`.github/workflows/firestore-reglas.yml`). Desde ese
momento Firestore rechaza cualquier lectura o cambio del panel hecho con una sesión sin código.

## Si alguien pierde el celular

1. Firebase Console → **Authentication** → **Users** → la cuenta → menú ⋮.
2. Si la consola muestra la opción de quitar el segundo factor, quitarlo. Si no, borrar la cuenta y
   mandarle una invitación nueva desde /admin → Equipo (si es la dueña, actualizar su UID en
   `src/config/admins.js` y en `firestore.rules`).
3. La próxima vez que entre, el panel le muestra un QR nuevo.
