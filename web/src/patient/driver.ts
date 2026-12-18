import { initializeApp } from "firebase/app";
import { mobile10 } from "../mobile";
import {
  browserLocalPersistence, createUserWithEmailAndPassword, getAuth, indexedDBLocalPersistence, initializeAuth,
  onAuthStateChanged, sendPasswordResetEmail, signInWithEmailAndPassword, signOut, deleteUser, sendEmailVerification,
  GoogleAuthProvider, browserPopupRedirectResolver, getRedirectResult, signInWithPopup, signInWithRedirect,
} from "firebase/auth";
import {
  Bytes, addDoc, collection, deleteDoc, doc, getDoc, getDocs, initializeFirestore, onSnapshot, orderBy, persistentLocalCache, query, terminate, clearIndexedDbPersistence, setDoc,
  updateDoc, where,
} from "firebase/firestore";
import type { Collection, Row } from "../backend";
import { DemoDriver } from "../demoDriver";
import { firebaseConfig } from "../firebaseDriver";
import { Appointment, LocalFile, MAX_FILE_BYTES, Messages, Person, UserProfile } from "../model";

export type Where = [string, string | string[]];

/**
 * Storage for the patient web app. Same collections and fields as the Android patient app
 * (FirebaseRepository.kt), and every query is scoped the way firestore.rules expects.
 */
export interface PatientDriver {
  readonly isDemo: boolean;
  onAuth(cb: (user: UserProfile | null) => void): () => void;
  signIn(email: string, password: string): Promise<UserProfile>;
  register(email: string, password: string, person: Omit<Person, "id" | "accountId" | "createdAt">): Promise<UserProfile>;
  signOut(): Promise<void>;
  sendPasswordReset(email: string): Promise<void>;
  /** "Continue with Google" (live app only). Resolves null for a new patient, who then gives their name and mobile. */
  signInWithGoogle?(): Promise<UserProfile | null>;
  /** A Google sign-in that still needs the patient's name and mobile (after a redirect, or a sign-up left half done). */
  googleWaiting?(): Promise<GoogleNewcomer | null>;
  completeGoogleProfile?(person: Omit<Person, "id" | "accountId" | "createdAt">): Promise<UserProfile>;
  /** "Not now" on the Google sign-up step: signs the Google account out again. */
  cancelGoogle?(): Promise<void>;
  listen(col: Collection, cb: (rows: Row[]) => void, onError: (e: Error) => void, filter?: Where): () => void;
  listenMessages(consultId: string, cb: (rows: Row[]) => void, onError: (e: Error) => void): () => void;
  messagesOnce(consultId: string): Promise<Row[]>;
  addMessage(consultId: string, data: Record<string, unknown>): Promise<string>;
  /** A subcollection such as enquiries/{id}/messages, live. */
  listenSub(col: Collection, id: string, sub: string, cb: (rows: Row[]) => void, onError: (e: Error) => void): () => void;
  addSub(col: Collection, id: string, sub: string, data: Record<string, unknown>): Promise<string>;
  get(col: Collection, id: string): Promise<Row | null>;
  add(col: Collection, data: Record<string, unknown>): Promise<string>;
  update(col: Collection, id: string, patch: Record<string, unknown>): Promise<void>;
  set(col: Collection, id: string | null, data: Record<string, unknown>): Promise<string>;
  saveFile(patientId: string, file: LocalFile): Promise<string>;
  fetchFile(ref: string): Promise<LocalFile>;

  // Closing and restoring the app account (round 24, accountClose.ts).
  remove(col: Collection, id: string): Promise<void>;
  /** Rows where field == value, read once. */
  query(col: Collection, field: string, value: string): Promise<Row[]>;
  /** The signed-in login's email and whether it is verified (Google: always). null with no email (mobile number). */
  loginEmail(): { email: string; verified: boolean } | null;
  /** Sends Firebase's "confirm your email" message to the signed-in login. */
  sendEmailCheck(): Promise<void>;
  /** Looks again whether the email was confirmed (and refreshes the sign-in so the rules see it). */
  emailConfirmed(): Promise<boolean>;
  /** Removes the signed-in login itself. Fails with auth/requires-recent-login if it was signed in long ago. */
  deleteLogin(): Promise<void>;
}

export type GoogleNewcomer = { uid: string; name: string; email: string };

const CHUNK_BYTES = 700 * 1024; // same as the Android app
const CLEAR_FLAG = "nmp.clearCacheOnStart";
const NOT_PATIENT = "This is a staff login. Please use the staff dashboard instead.";

const toProfile = (uid: string, d: Record<string, unknown>): UserProfile => ({
  uid, name: String(d.name ?? ""), email: String(d.email ?? ""), phone: mobile10(String(d.phone ?? "")),
  role: d.role === "STAFF" ? "STAFF" : "PATIENT", hospitalId: String(d.hospitalId ?? ""),
});

export class PatientFirebaseDriver implements PatientDriver {
  readonly isDemo = false;
  // Its own app name, so the patient's sign-in is kept apart from the staff dashboard on the same site.
  private app = initializeApp(firebaseConfig, "patient");
  // Patients stay signed in on their own phone, like the Android app.
  private auth = (() => {
    try {
      return initializeAuth(this.app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence] });
    } catch {
      return getAuth(this.app);
    }
  })();
  private db = (() => {
    try {
      // Works offline and opens quickly from the home screen.
      const db = initializeFirestore(this.app, { localCache: persistentLocalCache() });
      if (localStorage.getItem(CLEAR_FLAG)) {
        clearIndexedDbPersistence(db).then(() => localStorage.removeItem(CLEAR_FLAG), () => undefined);
      }
      return db;
    } catch {
      return initializeFirestore(this.app, {});
    }
  })();

  private async profile(uid: string): Promise<UserProfile | null> {
    const snap = await getDoc(doc(this.db, "users", uid));
    return snap.exists() ? toProfile(uid, snap.data()) : null;
  }

  onAuth(cb: (user: UserProfile | null) => void) {
    return onAuthStateChanged(this.auth, async (u) => {
      if (!u) return cb(null);
      await this.registering?.catch(() => undefined); // a new account: wait until its profile is written
      const p = await this.profile(u.uid).catch(() => null);
      if (p?.role === "PATIENT") cb(p);
      else if (p) {
        await signOut(this.auth);
        cb(null);
      } else cb(null);
    });
  }

  async signIn(email: string, password: string) {
    const res = await signInWithEmailAndPassword(this.auth, email.trim(), password);
    const p = await this.profile(res.user.uid);
    if (!p) throw new Error("Profile not found. Please contact the department.");
    if (p.role !== "PATIENT") {
      await signOut(this.auth);
      throw new Error(NOT_PATIENT);
    }
    return p;
  }

  private registering: Promise<unknown> | null = null;

  register(email: string, password: string, person: Omit<Person, "id" | "accountId" | "createdAt">) {
    const job = this.createAccount(email, password, person);
    this.registering = job;
    return job.finally(() => { this.registering = null; });
  }

  private async createAccount(email: string, password: string, person: Omit<Person, "id" | "accountId" | "createdAt">) {
    const res = await createUserWithEmailAndPassword(this.auth, email.trim(), password);
    const profile: UserProfile = {
      uid: res.user.uid, name: person.name, email: email.trim(), phone: person.mobile, role: "PATIENT", hospitalId: person.hospitalId,
    };
    await setDoc(doc(this.db, "users", profile.uid), { ...profile });
    await addDoc(collection(this.db, "people"), { ...person, accountId: profile.uid, createdAt: Date.now() });
    return profile;
  }

  // ---------- Google sign-in (patients) ----------
  private googleUser() {
    const u = this.auth.currentUser;
    return u && u.providerData.some((p) => p.providerId === "google.com") ? u : null;
  }

  private async patientOrNull(uid: string) {
    const p = await this.profile(uid);
    if (p && p.role !== "PATIENT") {
      await signOut(this.auth);
      throw new Error(NOT_PATIENT);
    }
    return p;
  }

  async signInWithGoogle(): Promise<UserProfile | null> {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: "select_account" });
    try {
      const res = await signInWithPopup(this.auth, provider, browserPopupRedirectResolver);
      return await this.patientOrNull(res.user.uid);
    } catch (e) {
      const code = (e as { code?: string }).code ?? "";
      // Home-screen apps and some browsers can't open a pop-up: go to Google's page and come back instead.
      if (code === "auth/popup-blocked" || code === "auth/operation-not-supported-in-this-environment") {
        await signInWithRedirect(this.auth, provider, browserPopupRedirectResolver);
        return new Promise<never>(() => undefined); // the page is leaving for Google
      }
      throw e;
    }
  }

  async googleWaiting(): Promise<GoogleNewcomer | null> {
    await getRedirectResult(this.auth, browserPopupRedirectResolver); // shows a failed return from Google's page as an error
    await this.auth.authStateReady();
    const u = this.googleUser();
    if (!u || (await this.patientOrNull(u.uid))) return null;
    return { uid: u.uid, name: u.displayName ?? "", email: u.email ?? "" };
  }

  async completeGoogleProfile(person: Omit<Person, "id" | "accountId" | "createdAt">) {
    const u = this.googleUser();
    if (!u) throw new Error("Please sign in with Google again.");
    const profile: UserProfile = {
      uid: u.uid, name: person.name, email: u.email ?? "", phone: person.mobile, role: "PATIENT", hospitalId: person.hospitalId,
    };
    await setDoc(doc(this.db, "users", profile.uid), { ...profile });
    await addDoc(collection(this.db, "people"), { ...person, accountId: profile.uid, createdAt: Date.now() });
    return profile;
  }

  async cancelGoogle() {
    await signOut(this.auth);
  }

  /** Signs out and wipes this phone's offline copy of the patient's data, then starts the app afresh. */
  async signOut() {
    const uid = this.auth.currentUser?.uid;
    await signOut(this.auth);
    if (uid) localStorage.removeItem(`nmp.lock.${uid}`);
    try {
      await terminate(this.db);
      await clearIndexedDbPersistence(this.db);
    } catch {
      localStorage.setItem(CLEAR_FLAG, "1"); // another tab still had it open: cleared on the next start instead
    }
    location.reload();
  }

  sendPasswordReset(email: string) {
    return sendPasswordResetEmail(this.auth, email.trim());
  }

  listen(col: Collection, cb: (rows: Row[]) => void, onError: (e: Error) => void, filter?: Where) {
    const ref = collection(this.db, col);
    const q = filter ? query(ref, where(filter[0], Array.isArray(filter[1]) ? "in" : "==", filter[1])) : ref;
    return onSnapshot(q, (snap) => cb(snap.docs.map((d) => ({ ...d.data(), id: d.id }))), onError);
  }

  listenMessages(consultId: string, cb: (rows: Row[]) => void, onError: (e: Error) => void) {
    return onSnapshot(
      query(collection(this.db, "consults", consultId, "messages"), orderBy("createdAt")),
      (snap) => cb(snap.docs.map((d) => ({ ...d.data(), id: d.id }))),
      onError,
    );
  }

  async messagesOnce(consultId: string) {
    const snap = await getDocs(collection(this.db, "consults", consultId, "messages"));
    return snap.docs.map((d) => ({ ...d.data(), id: d.id }));
  }

  async addMessage(consultId: string, data: Record<string, unknown>) {
    return (await addDoc(collection(this.db, "consults", consultId, "messages"), data)).id;
  }

  listenSub(col: Collection, id: string, sub: string, cb: (rows: Row[]) => void, onError: (e: Error) => void) {
    return onSnapshot(collection(this.db, col, id, sub), (snap) => cb(snap.docs.map((d) => ({ ...d.data(), id: d.id }))), onError);
  }

  async addSub(col: Collection, id: string, sub: string, data: Record<string, unknown>) {
    return (await addDoc(collection(this.db, col, id, sub), data)).id;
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
    // Profiles merge, so fields this app doesn't edit (e.g. the link details staff add) are kept.
    await setDoc(ref, data, { merge: col === "people" });
    return ref.id;
  }

  remove(col: Collection, id: string) {
    return deleteDoc(doc(this.db, col, id));
  }

  async query(col: Collection, field: string, value: string) {
    const snap = await getDocs(query(collection(this.db, col), where(field, "==", value)));
    return snap.docs.map((d) => ({ ...d.data(), id: d.id }));
  }

  loginEmail() {
    const u = this.auth.currentUser;
    if (!u?.email) return null;
    return { email: u.email, verified: u.emailVerified || u.providerData.some((p) => p.providerId === "google.com") };
  }

  async sendEmailCheck() {
    const u = this.auth.currentUser;
    if (!u) throw new Error("Please sign in again.");
    await sendEmailVerification(u);
  }

  async emailConfirmed() {
    const u = this.auth.currentUser;
    if (!u) return false;
    await u.reload();
    if (u.emailVerified) await u.getIdToken(true);
    return u.emailVerified;
  }

  async deleteLogin() {
    const u = this.auth.currentUser;
    if (!u) throw new Error("Please sign in again.");
    await deleteUser(u);
  }

  // files/{id} + files/{id}/chunks/{n}, exactly like FirebaseRepository.kt.
  async saveFile(patientId: string, file: LocalFile) {
    if (file.bytes.length > MAX_FILE_BYTES) throw new Error("Files can be up to 5 MB.");
    const meta = doc(collection(this.db, "files"));
    const count = Math.ceil(file.bytes.length / CHUNK_BYTES);
    await setDoc(meta, { patientId, name: file.name, mime: file.mime, size: file.bytes.length, chunkCount: count, createdAt: Date.now() });
    for (let i = 0; i < count; i++) {
      const part = file.bytes.subarray(i * CHUNK_BYTES, Math.min(file.bytes.length, (i + 1) * CHUNK_BYTES));
      await setDoc(doc(meta, "chunks", String(i)), { data: Bytes.fromUint8Array(part) });
    }
    return "fs://" + meta.id;
  }

  async fetchFile(ref: string): Promise<LocalFile> {
    if (!ref.startsWith("fs://")) throw new Error("Unknown file");
    const meta = doc(this.db, "files", ref.slice(5));
    const info = await getDoc(meta);
    if (!info.exists()) throw new Error("File not found");
    const d = info.data();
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
}

/** Sample data in memory (the same sample as the staff dashboard). Sign in as patient@demo. */
export class PatientDemoDriver extends DemoDriver implements PatientDriver {
  constructor() {
    super();
    const now = Date.now();
    // In the patient demo, staff have already pressed Notify on the freed bone scan time.
    for (const x of this.data.openSlots) if (x.type === "BONE_SCAN" && x.status === "NEW") Object.assign(x, { status: "OPEN", notifiedBy: "s3", notifiedByName: "Sr. Mary Thomas", notifiedAt: now - 600_000, notifiedCount: 1 });
    const bone = this.data.openSlots.find((x) => x.type === "BONE_SCAN" && x.status === "OPEN") as unknown as Appointment | undefined;
    this.data.notifications = [
      ...(bone ? [{ id: "n3", userId: "p3", ...(([title, body]) => ({ title, body }))(Messages.slotOpened(bone)), createdAt: now - 600_000, read: false }] : []),
      { id: "n1", userId: "p1", title: "Your report is ready", body: "Anita Sharma's Whole-body bone scan report is ready to view in the app. Please collect the ink-signed hard copy of the report, with images, from the department.", createdAt: now - 8 * 86_400_000, read: true },
      { id: "n2", userId: "p1", title: "We're sorry, your appointment was cancelled", body: "Your Renal scan (DTPA) couldn't go ahead. Your care still matters to us. Whenever you're ready, tap Find a new time and we'll make room for you.", createdAt: now - 3_600_000, read: false },
    ];
  }

  async signIn(email: string) {
    const e = email.trim().toLowerCase();
    const u = this.data.users.find((r) => String(r.email).toLowerCase() === e);
    if (!u) throw new Error("Demo mode: sign in as patient@demo with any password, or create an account.");
    this.user = { uid: u.id, name: String(u.name), email: String(u.email), phone: mobile10(String(u.phone)), role: "PATIENT", hospitalId: String(u.hospitalId) };
    this.authCbs.forEach((cb) => cb(this.user));
    return this.user;
  }

  async register(email: string, _password: string, person: Omit<Person, "id" | "accountId" | "createdAt">) {
    const uid = `u${++this.seq}`;
    this.data.users.push({ id: uid, uid, name: person.name, email: email.trim(), phone: person.mobile, role: "PATIENT", hospitalId: person.hospitalId });
    this.data.people.push({ ...person, id: `new-pp${++this.seq}`, accountId: uid, createdAt: Date.now() });
    return this.signIn(email);
  }

  async sendPasswordReset() {
    throw new Error("Password reset isn't available in Demo mode.");
  }

  listen(col: Collection, cb: (rows: Row[]) => void, onError: (e: Error) => void, filter?: Where) {
    if (!filter || !Array.isArray(filter[1])) return super.listen(col, cb, onError, filter as [string, string] | undefined);
    const [field, values] = filter as [string, string[]];
    return super.listen(col, (rows) => cb(rows.filter((r) => values.includes(String(r[field])))), onError);
  }

  loginEmail() {
    return this.user?.email ? { email: this.user.email, verified: true } : null;
  }

  async sendEmailCheck() {}

  async emailConfirmed() { return true; }

  /** Demo: the login goes away and the app signs out. */
  async deleteLogin() {
    const uid = this.user?.uid;
    this.data.users = this.data.users.filter((u) => u.id !== uid);
    this.user = null;
    this.authCbs.forEach((cb) => cb(null));
  }

  async messagesOnce(consultId: string) {
    return new Promise<Row[]>((resolve) => {
      const off = this.listenMessages(consultId, (rows) => { resolve(rows); queueMicrotask(off); });
    });
  }
}
