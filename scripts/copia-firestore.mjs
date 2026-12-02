// Copia de seguridad de Firestore y de las cuentas de Firebase Auth, sin plan Blaze.
// Lee todas las colecciones (y subcolecciones) con firebase-admin y las guarda como JSON.
// La usa .github/workflows/copia-de-seguridad.yml. Cómo restaurar: docs/COPIAS-DE-SEGURIDAD.md
//
// Uso: node scripts/copia-firestore.mjs <carpeta-de-salida>
// Necesita la variable FIREBASE_COPIA_SA con el JSON de una cuenta de servicio de solo lectura.
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { cert, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { DocumentReference, GeoPoint, Timestamp, getFirestore } from "firebase-admin/firestore";

const salida = process.argv[2];
if (!salida) throw new Error("Falta la carpeta de salida: node scripts/copia-firestore.mjs <carpeta>");

const credencial = JSON.parse(process.env.FIREBASE_COPIA_SA || "null");
if (!credencial?.project_id) throw new Error("Falta el secreto FIREBASE_COPIA_SA (ver docs/COPIAS-DE-SEGURIDAD.md)");

initializeApp({ credential: cert(credencial) });
const db = getFirestore();

/** Pasa los tipos propios de Firestore a JSON sin perder información (el script de restaurar los reconstruye). */
function aJson(valor) {
    if (valor instanceof Timestamp) return { __tipo: "timestamp", segundos: valor.seconds, nanos: valor.nanoseconds };
    if (valor instanceof GeoPoint) return { __tipo: "geopoint", lat: valor.latitude, lng: valor.longitude };
    if (valor instanceof DocumentReference) return { __tipo: "ref", ruta: valor.path };
    if (Buffer.isBuffer(valor) || valor instanceof Uint8Array) return { __tipo: "bytes", base64: Buffer.from(valor).toString("base64") };
    if (Array.isArray(valor)) return valor.map(aJson);
    if (valor && typeof valor === "object") return Object.fromEntries(Object.entries(valor).map(([k, v]) => [k, aJson(v)]));
    return valor;
}

/** Recorre una colección y sus subcolecciones. Devuelve [{ ruta, datos }]. */
async function leerColeccion(coleccion, documentos) {
    const snap = await coleccion.get();
    for (const doc of snap.docs) {
        documentos.push({ ruta: doc.ref.path, datos: aJson(doc.data()) });
        for (const sub of await doc.ref.listCollections()) await leerColeccion(sub, documentos);
    }
}

await mkdir(salida, { recursive: true });

const documentos = [];
const colecciones = await db.listCollections();
for (const coleccion of colecciones) await leerColeccion(coleccion, documentos);
await writeFile(join(salida, "firestore.json"), JSON.stringify({ proyecto: credencial.project_id, fecha: new Date().toISOString(), documentos }, null, 1));

// Cuentas de Auth (administradoras): email, UID y datos básicos. Las contraseñas no se pueden
// exportar desde acá; al restaurar en otro proyecto cada una la vuelve a crear con "Olvidé mi contraseña".
const usuarios = [];
let pagina;
do {
    const res = await getAuth().listUsers(1000, pagina);
    for (const u of res.users) {
        usuarios.push({ uid: u.uid, email: u.email ?? null, emailVerified: u.emailVerified, displayName: u.displayName ?? null, disabled: u.disabled, creado: u.metadata.creationTime });
    }
    pagina = res.pageToken;
} while (pagina);
await writeFile(join(salida, "usuarios.json"), JSON.stringify(usuarios, null, 1));

const porColeccion = {};
for (const d of documentos) {
    const raiz = d.ruta.split("/")[0];
    porColeccion[raiz] = (porColeccion[raiz] ?? 0) + 1;
}
console.log("Documentos por colección:", porColeccion);
console.log(`Cuentas de Auth: ${usuarios.length}`);

// Control mínimo: si no vino ningún servicio, algo anda mal (credencial o proyecto equivocado).
if (!porColeccion.servicios) {
    console.error("La copia no tiene la colección 'servicios': revisá que la cuenta de servicio sea del proyecto correcto.");
    process.exit(1);
}
