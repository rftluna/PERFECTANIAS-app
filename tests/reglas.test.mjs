// Pruebas de las reglas de Firestore (firestore.rules) contra el emulador.
// Correr con: npm run test:reglas   (necesita Java; lo usa el emulador de Firestore)
import { initializeTestEnvironment, assertSucceeds, assertFails } from "@firebase/rules-unit-testing";
import { readFileSync } from "node:fs";
import { doc, getDoc, setDoc, deleteDoc, writeBatch, Timestamp, collection, getDocs, addDoc, serverTimestamp, query, where, runTransaction } from "firebase/firestore";

const DUENA = "OgWsAMKDYgQN8AhgDwjSvIzfjq72";
const env = await initializeTestEnvironment({
    projectId: "demo-perfectanias",
    firestore: { rules: readFileSync(new URL("../firestore.rules", import.meta.url), "utf8"), host: "127.0.0.1", port: 8085 }
});
const code = "0123456789abcdef0123456789abcdef";
const en = (d) => Timestamp.fromMillis(Date.now() + d * 86400000);
let ok = 0, fail = 0;
const t = async (nombre, promesa) => {
    try {
        await promesa;
        ok++;
        console.log("✓", nombre);
    } catch (e) {
        fail++;
        console.log("✗", nombre, "→", e.message.slice(0, 160));
    }
};

// ---------- Invitaciones, administradoras y reseñas ----------
// Las administradoras entran con contraseña + código (2FA): el token lo indica en firebase.sign_in_second_factor.
const DOS_FACTORES = { sign_in_provider: "password", sign_in_second_factor: "totp" };
const duena = env.authenticatedContext(DUENA, { email: "duena@x.com", firebase: DOS_FACTORES }).firestore();
const amiga = env.authenticatedContext("amiga", { email: "amiga@gmail.com", firebase: DOS_FACTORES }).firestore();
const duenaSin2fa = env.authenticatedContext(DUENA, { email: "duena@x.com", firebase: { sign_in_provider: "password" } }).firestore();
const amigaSin2fa = env.authenticatedContext("amiga", { email: "amiga@gmail.com", firebase: { sign_in_provider: "password" } }).firestore();
const intrusa = env.authenticatedContext("intrusa", { email: "otra@gmail.com" }).firestore();
const anon = env.unauthenticatedContext().firestore();

await t("dueña crea invitación", assertSucceeds(setDoc(doc(duena, "invitaciones", code), { email: "amiga@gmail.com", creadaPor: "duena@x.com", creadaEn: Timestamp.now(), expiraEn: en(30) })));
await t("dueña NO crea invitación de 60 días", assertFails(setDoc(doc(duena, "invitaciones", "1123456789abcdef0123456789abcdef"), { email: "a@b.com", expiraEn: en(60) })));
await t("intrusa NO crea invitación", assertFails(setDoc(doc(intrusa, "invitaciones", "2123456789abcdef0123456789abcdef"), { email: "otra@gmail.com", expiraEn: en(5) })));
await t("anónimo lee invitación con el código", assertSucceeds(getDoc(doc(anon, "invitaciones", code))));
await t("anónimo NO lista invitaciones", assertFails(getDocs(collection(anon, "invitaciones"))));
await t("intrusa NO lee reservas", assertFails(getDocs(collection(intrusa, "reservas"))));

const alta = (db, uid, email, inv, borrar = true) => { const b = writeBatch(db); b.set(doc(db, "admins", uid), { email, nombre: "X", invitacion: inv, creadaEn: Timestamp.now() }); if (borrar) b.delete(doc(db, "invitaciones", inv)); return b.commit(); };
await t("intrusa (otro correo) NO usa la invitación", assertFails(alta(intrusa, "intrusa", "otra@gmail.com", code)));
await t("amiga NO se da de alta sin consumir la invitación", assertFails(alta(amiga, "amiga", "amiga@gmail.com", code, false)));
await t("amiga NO se da de alta con UID ajeno", assertFails(alta(amiga, "otra-uid", "amiga@gmail.com", code)));
await t("amiga se da de alta y consume la invitación", assertSucceeds(alta(amiga, "amiga", "amiga@gmail.com", code)));
await t("invitación ya no existe", (async () => { const s = await getDoc(doc(anon, "invitaciones", code)); if (s.exists()) throw new Error("existe"); })());
await t("amiga ya es admin: lee reservas", assertSucceeds(getDocs(collection(amiga, "reservas"))));
await t("amiga sin 2FA NO lee reservas", assertFails(getDocs(collection(amigaSin2fa, "reservas"))));
await t("amiga sin 2FA lee su propio doc de admin", assertSucceeds(getDoc(doc(amigaSin2fa, "admins", "amiga"))));
await t("dueña sin 2FA NO lee reservas", assertFails(getDocs(collection(duenaSin2fa, "reservas"))));
await t("dueña sin 2FA NO edita servicios", assertFails(setDoc(doc(duenaSin2fa, "servicios", "s2"), { name: "X", price: 1 })));
await t("dueña sin 2FA NO crea invitaciones", assertFails(setDoc(doc(duenaSin2fa, "invitaciones", "4123456789abcdef0123456789abcdef"), { email: "a@b.com", creadaPor: "duena@x.com", creadaEn: Timestamp.now(), expiraEn: en(5) })));
await t("amiga edita servicios", assertSucceeds(setDoc(doc(amiga, "servicios", "s1"), { name: "Lifting", price: 1 })));
await t("amiga NO modifica su doc de admin", assertFails(setDoc(doc(amiga, "admins", "amiga"), { email: "amiga@gmail.com", nombre: "Y", invitacion: code, creadaEn: Timestamp.now() })));
await t("intrusa NO lee admins", assertFails(getDoc(doc(intrusa, "admins", "amiga"))));

const vencida = "3123456789abcdef0123456789abcdef";
await env.withSecurityRulesDisabled(async (c) => setDoc(doc(c.firestore(), "invitaciones", vencida), { email: "otra@gmail.com", expiraEn: Timestamp.fromMillis(Date.now() - 1000) }));
await t("invitación vencida NO sirve", assertFails(alta(intrusa, "intrusa", "otra@gmail.com", vencida)));
await t("dueña quita acceso a amiga", assertSucceeds(deleteDoc(doc(duena, "admins", "amiga"))));
await t("amiga ya NO lee reservas", assertFails(getDocs(collection(amiga, "reservas"))));

const rp = (o) => addDoc(collection(anon, "resenasPendientes"), { nombre: "Sofi", fecha: "2026-11-26", estrellas: 5, texto: "Excelente atención", creadaEn: serverTimestamp(), ...o });
await t("clienta anónima deja reseña pendiente", assertSucceeds(rp({})));
await t("NO reseña con 6 estrellas", assertFails(rp({ estrellas: 6 })));
await t("NO reseña con campo extra", assertFails(rp({ aprobada: true })));
await t("NO reseña con texto vacío", assertFails(rp({ texto: "" })));
await t("NO reseña con fecha de creación falsa", assertFails(rp({ creadaEn: Timestamp.fromMillis(0) })));
await t("anónimo NO lee pendientes", assertFails(getDocs(collection(anon, "resenasPendientes"))));
await t("anónimo NO escribe en resenas publicadas", assertFails(addDoc(collection(anon, "resenas"), { nombre: "X", fecha: "2026-11-26", estrellas: 5, texto: "hola" })));
await t("dueña lee pendientes y aprueba", (async () => {
  const snap = await getDocs(collection(duena, "resenasPendientes"));
  const p = snap.docs[0];
  const b = writeBatch(duena);
  b.set(doc(collection(duena, "resenas")), { nombre: p.data().nombre, fecha: p.data().fecha, estrellas: p.data().estrellas, texto: p.data().texto });
  b.delete(p.ref);
  await b.commit();
})());

// ---------- Agenda y reservas ----------
const anon2 = env.unauthenticatedContext().firestore();
const intrusa2 = env.authenticatedContext("x", { email: "x@x.com" }).firestore();
const F = "2026-12-14";
await t("dueña abre agenda", assertSucceeds(setDoc(doc(duena, "agenda", `${F}_casanova`), { fecha: F, sucursalId: "casanova", horas: ["08:00", "13:00", "15:00"] })));
await t("NO agenda con ID que no coincide", assertFails(setDoc(doc(duena, "agenda", `${F}_moron`), { fecha: F, sucursalId: "casanova", horas: ["08:00"] })));
await t("NO agenda con sucursal inexistente", assertFails(setDoc(doc(duena, "agenda", `${F}_palermo`), { fecha: F, sucursalId: "palermo", horas: ["08:00"] })));
await t("NO agenda vacía", assertFails(setDoc(doc(duena, "agenda", `${F}_ramos`), { fecha: F, sucursalId: "ramos", horas: [] })));
await t("intrusa NO edita agenda", assertFails(setDoc(doc(intrusa2, "agenda", `${F}_ramos`), { fecha: F, sucursalId: "ramos", horas: ["09:00"] })));
await t("anónimo lee agenda por rango", assertSucceeds(getDocs(query(collection(anon2, "agenda"), where("fecha", ">=", "2026-12-01"), where("fecha", "<=", "2026-12-31")))));
await t("anónimo lee disponibilidad por rango", assertSucceeds(getDocs(query(collection(anon2, "disponibilidad"), where("fecha", ">=", "2026-12-01"), where("fecha", "<=", "2026-12-31")))));
const reservar = (hora, suc = "casanova") => runTransaction(anon2, async (tx) => {
  const ref = doc(anon2, "disponibilidad", `${F}_${suc}_${hora.replace(":", "")}`);
  await tx.get(ref);
  tx.set(doc(collection(anon2, "reservas")), { sucursalId: suc, sucursalNombre: "Isidro Casanova", servicios: [{ id: "s", name: "Lifting", price: 1, cantidad: 1 }], fecha: F, hora, formaPago: "Transferencia bancaria", cliente: { nombre: "Ana", apellido: "P", telefono: "11", email: "", notas: "" }, total: 1, sena: 1, createdAt: new Date().toISOString() });
  tx.set(ref, { fecha: F, hora, sucursalId: suc, ocupado: true });
});
await t("clienta reserva horario abierto (sin email)", assertSucceeds(reservar("13:00")));
await t("NO reserva horario cerrado en agenda", assertFails(reservar("10:00")));
await t("NO reserva en sucursal sin agenda ese día", assertFails(reservar("13:00", "moron")));
await t("NO reserva dos veces el mismo horario", assertFails(reservar("13:00")));
await t("dueña borra día de agenda", assertSucceeds(deleteDoc(doc(duena, "agenda", `${F}_casanova`))));
await t("sin agenda, NO se puede reservar", assertFails(reservar("15:00")));

await env.cleanup();
console.log(`\n${ok} ok, ${fail} fallidos`);
process.exit(fail ? 1 : 0);
