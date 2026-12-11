import { initializeApp } from "firebase/app";
import { browserSessionPersistence, getAuth, onAuthStateChanged, sendPasswordResetEmail, setPersistence, signInWithEmailAndPassword, signOut, } from "firebase/auth";
import { Bytes, addDoc, collection, deleteDoc, doc, getDoc, getFirestore, onSnapshot, orderBy, query, setDoc, updateDoc, where, } from "firebase/firestore";
import { MAX_FILE_BYTES } from "./model";
const CHUNK_BYTES = 700 * 1024; // same as the Android app
export const firebaseConfig = {
    apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
    storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
    appId: import.meta.env.VITE_FIREBASE_APP_ID,
};
export const hasFirebaseConfig = Boolean(firebaseConfig.apiKey && firebaseConfig.projectId);
const NOT_STAFF = "This account doesn't have staff access. Please ask the department admin to set role = STAFF.";
export class FirebaseDriver {
    isDemo = false;
    app = initializeApp(firebaseConfig);
    auth = getAuth(this.app);
    // Default memory cache: nothing is kept on shared hospital computers after the tab closes.
    db = getFirestore(this.app);
    ready = setPersistence(this.auth, browserSessionPersistence);
    async profile(uid) {
        const snap = await getDoc(doc(this.db, "users", uid));
        if (!snap.exists())
            return null;
        const d = snap.data();
        return {
            uid, name: String(d.name ?? ""), email: String(d.email ?? ""), phone: String(d.phone ?? ""),
            role: d.role === "STAFF" ? "STAFF" : "PATIENT", hospitalId: String(d.hospitalId ?? ""),
        };
    }
    onAuth(cb) {
        return onAuthStateChanged(this.auth, async (u) => {
            if (!u)
                return cb(null);
            const p = await this.profile(u.uid).catch(() => null);
            if (p?.role === "STAFF")
                cb(p);
            else {
                await signOut(this.auth);
                cb(null);
            }
        });
    }
    async signIn(email, password) {
        await this.ready;
        const res = await signInWithEmailAndPassword(this.auth, email.trim(), password);
        const p = await this.profile(res.user.uid).catch(() => null);
        if (p?.role !== "STAFF") {
            await signOut(this.auth);
            throw new Error(NOT_STAFF);
        }
        return p;
    }
    signOut() {
        return signOut(this.auth);
    }
    sendPasswordReset(email) {
        return sendPasswordResetEmail(this.auth, email.trim());
    }
    listen(col, cb, onError, filter) {
        const ref = collection(this.db, col);
        const q = col === "users" ? query(ref, where("role", "==", "PATIENT")) : filter ? query(ref, where(filter[0], "==", filter[1])) : ref;
        return onSnapshot(q, (snap) => cb(snap.docs.map((d) => ({ ...d.data(), id: d.id, ...(col === "users" ? { uid: d.id } : {}) }))), onError);
    }
    listenMessages(consultId, cb, onError) {
        return onSnapshot(query(collection(this.db, "consults", consultId, "messages"), orderBy("createdAt")), (snap) => cb(snap.docs.map((d) => ({ ...d.data(), id: d.id }))), onError);
    }
    async addMessage(consultId, data) {
        return (await addDoc(collection(this.db, "consults", consultId, "messages"), data)).id;
    }
    listenReplies(requestId, cb, onError) {
        return onSnapshot(query(collection(this.db, "followUpRequests", requestId, "replies"), orderBy("createdAt")), (snap) => cb(snap.docs.map((d) => ({ ...d.data(), id: d.id }))), onError);
    }
    async addReply(requestId, data) {
        return (await addDoc(collection(this.db, "followUpRequests", requestId, "replies"), data)).id;
    }
    async get(col, id) {
        const snap = await getDoc(doc(this.db, col, id));
        return snap.exists() ? { ...snap.data(), id: snap.id } : null;
    }
    async add(col, data) {
        return (await addDoc(collection(this.db, col), data)).id;
    }
    update(col, id, patch) {
        return updateDoc(doc(this.db, col, id), patch);
    }
    async set(col, id, data) {
        const ref = id ? doc(this.db, col, id) : doc(collection(this.db, col));
        await setDoc(ref, data);
        return ref.id;
    }
    remove(col, id) {
        return deleteDoc(doc(this.db, col, id));
    }
    // Files live in files/{id} + files/{id}/chunks/{n}, exactly like FirebaseRepository.kt,
    // so the patient app can open a PDF published here and vice versa.
    async saveFile(patientId, file) {
        if (file.bytes.length > MAX_FILE_BYTES)
            throw new Error("Files can be up to 5 MB.");
        const meta = doc(collection(this.db, "files"));
        const count = Math.ceil(file.bytes.length / CHUNK_BYTES);
        await setDoc(meta, {
            patientId, name: file.name, mime: file.mime, size: file.bytes.length, chunkCount: count, createdAt: Date.now(),
        });
        for (let i = 0; i < count; i++) {
            const part = file.bytes.subarray(i * CHUNK_BYTES, Math.min(file.bytes.length, (i + 1) * CHUNK_BYTES));
            await setDoc(doc(meta, "chunks", String(i)), { data: Bytes.fromUint8Array(part) });
        }
        return "fs://" + meta.id;
    }
    async fetchFile(ref) {
        if (!ref.startsWith("fs://"))
            throw new Error("Unknown file");
        const meta = doc(this.db, "files", ref.slice(5));
        const info = await getDoc(meta);
        if (!info.exists())
            throw new Error("File not found");
        const d = info.data();
        const parts = [];
        for (let i = 0; i < Number(d.chunkCount ?? 0); i++) {
            const c = await getDoc(doc(meta, "chunks", String(i)));
            parts.push(c.get("data").toUint8Array());
        }
        const bytes = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
        let off = 0;
        for (const p of parts) {
            bytes.set(p, off);
            off += p.length;
        }
        return { name: String(d.name ?? "file"), mime: String(d.mime ?? "application/octet-stream"), bytes };
    }
}
