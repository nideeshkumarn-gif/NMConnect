import { deleteApp, initializeApp } from "firebase/app";
import { mobile10 } from "./mobile";
import {
  EmailAuthProvider, browserSessionPersistence, createUserWithEmailAndPassword, deleteUser, getAuth, inMemoryPersistence,
  initializeAuth, onAuthStateChanged, reauthenticateWithCredential, sendPasswordResetEmail, signInWithEmailAndPassword, signOut,
  updatePassword,
} from "firebase/auth";
import {
  Bytes, Timestamp, addDoc, collection, deleteDoc, doc, getCountFromServer, getDoc, getDocs, getFirestore, increment, limit, onSnapshot,
  orderBy, query, runTransaction, serverTimestamp, setDoc, updateDoc, where,
} from "firebase/firestore";
import type { AuditAction, AuditEntry, AuditInfo, Collection, Driver, Row } from "./backend";
import { LocalFile, MAX_FILE_BYTES, UserProfile } from "./model";
import type { FileMeta } from "./storage";

const CHUNK_BYTES = 700 * 1024; // same as the Android app

export const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY as string | undefined,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID as string | undefined,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET as string | undefined,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID as string | undefined,
  appId: import.meta.env.VITE_FIREBASE_APP_ID as string | undefined,
};
export const hasFirebaseConfig = Boolean(firebaseConfig.apiKey && firebaseConfig.projectId);

const NOT_STAFF = "This account doesn't have staff access. Please ask the department's Admin to add you on the Staff & roles page.";

export class FirebaseDriver implements Driver {
  readonly isDemo = false;
  private app = initializeApp(firebaseConfig);
  // Sign-in lasts only while the tab is open. No pop-up sign-in helper, so no Google scripts or frames are loaded
  // (keeps the strict Content-Security-Policy in firebase.json working).
  private auth = (() => {
    try { return initializeAuth(this.app, { persistence: browserSessionPersistence }); } catch { return getAuth(this.app); }
  })();
  // Default memory cache: nothing is kept on shared hospital computers after the tab closes.
  private db = getFirestore(this.app);
  private ready = Promise.resolve();
  private me: UserProfile | null = null;

  private async profile(uid: string): Promise<UserProfile | null> {
    const snap = await getDoc(doc(this.db, "users", uid));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      uid, name: String(d.name ?? ""), email: String(d.email ?? ""), phone: mobile10(String(d.phone ?? "")),
      role: d.role === "STAFF" ? "STAFF" : "PATIENT", hospitalId: String(d.hospitalId ?? ""),
      staffRole: String(d.staffRole ?? ""), admin: d.admin === true, mustChangePassword: d.mustChangePassword === true,
    };
  }

  onAuth(cb: (user: UserProfile | null) => void) {
    let stopOwn = () => {};
    const stopAuth = onAuthStateChanged(this.auth, async (u) => {
      stopOwn();
      if (!u) return cb(null);
      const p = await this.profile(u.uid).catch(() => null);
      if (p?.role === "STAFF") {
        this.me = p; cb(p);
        // Follow the own profile, so a new job title or admin rights show at once, and a removed staff
        // member is signed out straight away (the database already refuses them).
        stopOwn = onSnapshot(doc(this.db, "users", u.uid), (snap) => {
          if (!snap.exists() || snap.metadata.hasPendingWrites) return;
          const d = snap.data();
          if (d.role !== "STAFF") { this.signOut(); return; }
          const next = { ...p, ...this.me, name: String(d.name ?? ""), staffRole: String(d.staffRole ?? ""), admin: d.admin === true, mustChangePassword: d.mustChangePassword === true };
          if (next.staffRole !== this.me?.staffRole || next.admin !== this.me?.admin || next.name !== this.me?.name || next.mustChangePassword !== this.me?.mustChangePassword) { this.me = next; cb(next); }
        }, () => undefined);
      } else {
        await signOut(this.auth);
        cb(null);
      }
    });
    return () => { stopOwn(); stopAuth(); };
  }

  async signIn(email: string, password: string) {
    await this.ready;
    const res = await signInWithEmailAndPassword(this.auth, email.trim(), password);
    const p = await this.profile(res.user.uid).catch(() => null);
    if (p?.role !== "STAFF") {
      await signOut(this.auth);
      throw new Error(NOT_STAFF);
    }
    this.me = p;
    return p;
  }

  signOut() {
    this.me = null;
    return signOut(this.auth);
  }

  audit(action: AuditAction, info: AuditInfo = {}) {
    const uid = this.auth.currentUser?.uid;
    if (!uid) return;
    const extra = Object.fromEntries(Object.entries(info).filter(([, v]) => v !== undefined && v !== ""));
    addDoc(collection(this.db, "auditLog"), { ...extra, action, byUid: uid, byName: this.me?.name ?? "", at: serverTimestamp() })
      .catch(() => undefined); // older rules without auditLog: the action still works
  }

  listenAudit(max: number, cb: (rows: AuditEntry[]) => void, onError: (e: Error) => void) {
    return onSnapshot(
      query(collection(this.db, "auditLog"), orderBy("at", "desc"), limit(max)),
      (snap) => cb(snap.docs.map((d) => {
        const x = d.data({ serverTimestamps: "estimate" });
        return {
          id: d.id, action: x.action as AuditAction, byUid: String(x.byUid ?? ""), byName: String(x.byName ?? ""),
          at: x.at instanceof Timestamp ? x.at.toMillis() : 0, fileRef: x.fileRef, fileName: x.fileName, patientId: x.patientId, detail: x.detail,
        };
      })),
      onError,
    );
  }

  sendPasswordReset(email: string) {
    return sendPasswordResetEmail(this.auth, email.trim());
  }

  async createLogin(email: string, password: string, record: Record<string, unknown>) {
    // A second, throw-away Firebase app makes the new login, so this tab stays signed in as the Admin
    // (creating a user in the main app would switch the tab to the new account). Nothing is kept in the browser.
    const helper = initializeApp(firebaseConfig, `add-staff-${Date.now()}`);
    try {
      const helperAuth = initializeAuth(helper, { persistence: inMemoryPersistence });
      const cred = await createUserWithEmailAndPassword(helperAuth, email.trim(), password);
      const uid = cred.user.uid;
      try {
        // Written as the Admin (main app), which the database rules allow only for an Admin.
        await setDoc(doc(this.db, "users", uid), { ...record, uid });
      } catch (e) {
        await deleteUser(cred.user).catch(() => undefined); // don't leave a login without staff access behind
        throw e;
      }
      await signOut(helperAuth).catch(() => undefined);
      return uid;
    } finally {
      await deleteApp(helper).catch(() => undefined);
    }
  }

  async changePassword(current: string, next: string) {
    const u = this.auth.currentUser;
    if (!u?.email) throw new Error("Please sign in again.");
    await reauthenticateWithCredential(u, EmailAuthProvider.credential(u.email, current));
    await updatePassword(u, next);
    await updateDoc(doc(this.db, "users", u.uid), { mustChangePassword: false, passwordChangedAt: Date.now() });
    if (this.me) this.me = { ...this.me, mustChangePassword: false };
  }

  listen(col: Collection, cb: (rows: Row[]) => void, onError: (e: Error) => void, filter?: [string, string]) {
    const ref = collection(this.db, col);
    const q = col === "users" ? query(ref, where("role", "==", "PATIENT")) : filter ? query(ref, where(filter[0], "==", filter[1])) : ref;
    return onSnapshot(
      q,
      (snap) => cb(snap.docs.map((d) => ({ ...d.data(), id: d.id, ...(col === "users" ? { uid: d.id } : {}) }))),
      onError,
    );
  }

  listenMessages(consultId: string, cb: (rows: Row[]) => void, onError: (e: Error) => void) {
    return onSnapshot(
      query(collection(this.db, "consults", consultId, "messages"), orderBy("createdAt")),
      (snap) => cb(snap.docs.map((d) => ({ ...d.data(), id: d.id }))),
      onError,
    );
  }

  async addMessage(consultId: string, data: Record<string, unknown>) {
    return (await addDoc(collection(this.db, "consults", consultId, "messages"), data)).id;
  }

  listenReplies(requestId: string, cb: (rows: Row[]) => void, onError: (e: Error) => void) {
    return onSnapshot(
      query(collection(this.db, "followUpRequests", requestId, "replies"), orderBy("createdAt")),
      (snap) => cb(snap.docs.map((d) => ({ ...d.data(), id: d.id }))),
      onError,
    );
  }

  async addReply(requestId: string, data: Record<string, unknown>) {
    return (await addDoc(collection(this.db, "followUpRequests", requestId, "replies"), data)).id;
  }

  listenSub(col: Collection, id: string, sub: string, cb: (rows: Row[]) => void, onError: (e: Error) => void) {
    return onSnapshot(
      collection(this.db, col, id, sub),
      (snap) => cb(snap.docs.map((d) => ({ ...d.data(), id: d.id }))),
      onError,
    );
  }

  async addSub(col: Collection, id: string, sub: string, data: Record<string, unknown>) {
    return (await addDoc(collection(this.db, col, id, sub), data)).id;
  }

  removeSub(col: Collection, id: string, sub: string, subId: string) {
    return deleteDoc(doc(this.db, col, id, sub, subId));
  }

  async readSub(col: Collection, id: string, sub: string) {
    const snap = await getDocs(collection(this.db, col, id, sub));
    return snap.docs.map((d) => ({ ...d.data(), id: d.id }));
  }

  increment(col: Collection, id: string, field: string, by: number, extra: Record<string, unknown> = {}) {
    return updateDoc(doc(this.db, col, id), { ...extra, [field]: increment(by) });
  }

  listenStaff(cb: (rows: Row[]) => void, onError: (e: Error) => void, includeFormer = false) {
    return onSnapshot(
      query(collection(this.db, "users"), includeFormer ? where("role", "in", ["STAFF", "FORMER_STAFF"]) : where("role", "==", "STAFF")),
      (snap) => cb(snap.docs.map((d) => ({ ...d.data(), id: d.id, uid: d.id }))),
      onError,
    );
  }

  currentUser() {
    return this.me;
  }

  async get(col: Collection, id: string) {
    const snap = await getDoc(doc(this.db, col, id));
    return snap.exists() ? { ...snap.data(), id: snap.id } : null;
  }

  async add(col: Collection, data: Record<string, unknown>) {
    return (await addDoc(collection(this.db, col), data)).id;
  }

  update(col: Collection, id: string, patch: Record<string, unknown>) {
    return updateDoc(doc(this.db, col, id), patch);
  }

  async set(col: Collection, id: string | null, data: Record<string, unknown>) {
    const ref = id ? doc(this.db, col, id) : doc(collection(this.db, col));
    await setDoc(ref, data);
    return ref.id;
  }

  remove(col: Collection, id: string) {
    return deleteDoc(doc(this.db, col, id));
  }

  // Files live in files/{id} + files/{id}/chunks/{n}, exactly like FirebaseRepository.kt,
  // so the patient app can open a PDF published here and vice versa.
  async saveFile(patientId: string, file: LocalFile) {
    if (file.bytes.length > MAX_FILE_BYTES) throw new Error("Files can be up to 5 MB.");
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

  async query(col: Collection, field: string, value: string) {
    const snap = await getDocs(query(collection(this.db, col), where(field, "==", value)));
    return snap.docs.map((d) => ({ ...d.data(), id: d.id }));
  }

  async setFileOwner(ref: string, patientId: string) {
    if (!ref.startsWith("fs://")) return;
    await updateDoc(doc(this.db, "files", ref.slice(5)), { patientId });
  }

  async fetchFile(ref: string): Promise<LocalFile> {
    if (!ref.startsWith("fs://")) throw new Error("Unknown file");
    const meta = doc(this.db, "files", ref.slice(5));
    const info = await getDoc(meta);
    if (!info.exists()) throw new Error("File not found");
    const d = info.data();
    this.audit("VIEW_FILE", { fileRef: ref, fileName: String(d.name ?? ""), patientId: String(d.patientId ?? "") });
    const parts: Uint8Array[] = [];
    for (let i = 0; i < Number(d.chunkCount ?? 0); i++) {
      const c = await getDoc(doc(meta, "chunks", String(i)));
      parts.push((c.get("data") as Bytes).toUint8Array());
    }
    const bytes = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
    let off = 0;
    for (const p of parts) { bytes.set(p, off); off += p.length; }
    return { name: String(d.name ?? "file"), mime: String(d.mime ?? "application/octet-stream"), bytes };
  }

  async listFiles(since: number): Promise<FileMeta[]> {
    const ref = collection(this.db, "files");
    const snap = await getDocs(since > 0 ? query(ref, where("createdAt", ">", since), orderBy("createdAt")) : ref);
    return snap.docs.map((d) => ({
      id: d.id, size: Number(d.get("size") ?? 0) || 0, chunkCount: Number(d.get("chunkCount") ?? 0) || 0, createdAt: Number(d.get("createdAt") ?? 0) || 0,
    }));
  }

  async countDocs(col: string) {
    return (await getCountFromServer(collection(this.db, col))).data().count;
  }

  async deleteFile(ref: string): Promise<FileMeta | null> {
    if (!ref.startsWith("fs://")) return null;
    const meta = doc(this.db, "files", ref.slice(5));
    const info = await getDoc(meta);
    const count = info.exists() ? Number(info.get("chunkCount") ?? 0) : 0;
    for (let i = 0; i < count; i++) await deleteDoc(doc(meta, "chunks", String(i)));
    if (!info.exists()) return null;
    await deleteDoc(meta);
    return { id: info.id, size: Number(info.get("size") ?? 0) || 0, chunkCount: count, createdAt: Number(info.get("createdAt") ?? 0) || 0 };
  }

  setIf(col: Collection, id: string, field: string, expected: number, data: Record<string, unknown>) {
    const ref = doc(this.db, col, id);
    return runTransaction(this.db, async (tx) => {
      const cur = await tx.get(ref);
      if (Number(cur.get(field) ?? 0) !== expected) return false;
      tx.set(ref, data, { merge: true });
      return true;
    });
  }
}
