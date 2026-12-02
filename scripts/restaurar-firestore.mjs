// Restaura en Firestore una copia hecha por scripts/copia-firestore.mjs.
// Pisa los documentos que tengan la misma ruta; no borra los que no estén en la copia.
// Probalo primero en un proyecto de Firebase vacío. Instrucciones: docs/COPIAS-DE-SEGURIDAD.md
//
// Uso: FIREBASE_COPIA_SA='<json>' node scripts/restaurar-firestore.mjs firestore.json --confirmar
// (la cuenta de servicio tiene que tener permiso de escritura en el proyecto de destino)
import { readFile } from "node:fs/promises";
import { cert, initializeApp } from "firebase-admin/app";
import { GeoPoint, Timestamp, getFirestore } from "firebase-admin/firestore";

const [archivo, confirmar] = process.argv.slice(2);
if (!archivo) throw new Error("Uso: node scripts/restaurar-firestore.mjs firestore.json --confirmar");

const credencial = JSON.parse(process.env.FIREBASE_COPIA_SA || "null");
if (!credencial?.project_id) throw new Error("Falta la variable FIREBASE_COPIA_SA con la cuenta de servicio del proyecto de destino");

const copia = JSON.parse(await readFile(archivo, "utf8"));
console.log(`Copia del proyecto "${copia.proyecto}" del ${copia.fecha}: ${copia.documentos.length} documentos.`);
console.log(`Destino: proyecto "${credencial.project_id}".`);
if (confirmar !== "--confirmar") {
    console.log("No se escribió nada. Para restaurar, repetí el comando agregando --confirmar al final.");
    process.exit(0);
}

initializeApp({ credential: cert(credencial) });
const db = getFirestore();

function deJson(valor) {
    if (Array.isArray(valor)) return valor.map(deJson);
    if (valor && typeof valor === "object") {
        switch (valor.__tipo) {
            case "timestamp": return new Timestamp(valor.segundos, valor.nanos);
            case "geopoint": return new GeoPoint(valor.lat, valor.lng);
            case "ref": return db.doc(valor.ruta);
            case "bytes": return Buffer.from(valor.base64, "base64");
            default: return Object.fromEntries(Object.entries(valor).map(([k, v]) => [k, deJson(v)]));
        }
    }
    return valor;
}

// De a 400 escrituras por lote (el máximo de Firestore es 500)
for (let i = 0; i < copia.documentos.length; i += 400) {
    const lote = db.batch();
    for (const { ruta, datos } of copia.documentos.slice(i, i + 400)) lote.set(db.doc(ruta), deJson(datos));
    await lote.commit();
    console.log(`Restaurados ${Math.min(i + 400, copia.documentos.length)} de ${copia.documentos.length}`);
}
console.log("Listo.");
