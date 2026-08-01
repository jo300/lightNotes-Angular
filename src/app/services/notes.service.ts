import { Injectable, effect, inject, signal } from '@angular/core';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  updateDoc,
  type Unsubscribe,
} from 'firebase/firestore';
import { db } from '../firebase';
import { Note } from '../models/note.model';
import { AuthService } from './auth.service';

const DEBOUNCE_MS = 600;

@Injectable({ providedIn: 'root' })
export class NotesService {
  private auth = inject(AuthService);

  readonly notes = signal<Note[]>([]);
  /** True once the initial Firestore snapshot for the signed-in user has arrived. */
  readonly loaded = signal(false);
  readonly syncStatus = signal<'synced' | 'saving' | 'offline'>('synced');

  private unsubscribe: Unsubscribe | null = null;
  private pendingWrites = 0;
  private debounceTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private pendingPatches = new Map<string, Partial<Note>>();

  constructor() {
    window.addEventListener('online', () => this.refreshSyncStatus());
    window.addEventListener('offline', () => this.syncStatus.set('offline'));

    // (Re)subscribe to the signed-in user's notes collection whenever auth changes.
    effect(() => {
      const user = this.auth.user();
      this.teardown();
      if (user) {
        this.subscribe(user.uid);
      } else {
        this.notes.set([]);
        this.loaded.set(false);
      }
    });
  }

  private subscribe(uid: string): void {
    this.loaded.set(false);
    const notesCol = collection(db, 'users', uid, 'notes');
    const q = query(notesCol, orderBy('updatedAt', 'desc'));
    this.unsubscribe = onSnapshot(
      q,
      (snap) => {
        this.notes.set(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Note, 'id'>) })),
        );
        this.loaded.set(true);
        this.refreshSyncStatus();
      },
      () => this.syncStatus.set('offline'),
    );
  }

  private teardown(): void {
    this.unsubscribe?.();
    this.unsubscribe = null;
    this.debounceTimers.forEach((t) => clearTimeout(t));
    this.debounceTimers.clear();
    this.pendingPatches.clear();
  }

  private refreshSyncStatus(): void {
    if (!navigator.onLine) this.syncStatus.set('offline');
    else if (this.pendingWrites > 0) this.syncStatus.set('saving');
    else this.syncStatus.set('synced');
  }

  private noteDoc(id: string) {
    const uid = this.auth.user()?.uid;
    if (!uid) throw new Error('Not signed in');
    return doc(db, 'users', uid, 'notes', id);
  }

  async createNote(): Promise<string | null> {
    const uid = this.auth.user()?.uid;
    if (!uid) return null;
    const now = Date.now();
    this.pendingWrites++;
    this.syncStatus.set('saving');
    try {
      const ref = await addDoc(collection(db, 'users', uid, 'notes'), {
        title: '',
        body: '',
        color: 'default',
        createdAt: now,
        updatedAt: now,
      });
      return ref.id;
    } finally {
      this.pendingWrites--;
      this.refreshSyncStatus();
    }
  }

  /** Queues a title/body edit, coalescing rapid keystrokes into one Firestore write. */
  updateNoteDebounced(id: string, patch: Partial<Note>): void {
    const existing = this.pendingPatches.get(id) ?? {};
    this.pendingPatches.set(id, { ...existing, ...patch });
    this.syncStatus.set('saving');

    const timer = this.debounceTimers.get(id);
    if (timer) clearTimeout(timer);
    this.debounceTimers.set(
      id,
      setTimeout(() => {
        this.debounceTimers.delete(id);
        const toWrite = this.pendingPatches.get(id);
        this.pendingPatches.delete(id);
        if (toWrite) void this.write(id, toWrite);
      }, DEBOUNCE_MS),
    );
  }

  /** Writes immediately, bypassing the debounce — used when navigating away from a note. */
  flush(id: string, patch: Partial<Note>): void {
    const timer = this.debounceTimers.get(id);
    if (timer) clearTimeout(timer);
    this.debounceTimers.delete(id);
    const existing = this.pendingPatches.get(id) ?? {};
    this.pendingPatches.delete(id);
    void this.write(id, { ...existing, ...patch });
  }

  private async write(id: string, patch: Partial<Note>): Promise<void> {
    this.pendingWrites++;
    this.syncStatus.set('saving');
    try {
      await updateDoc(this.noteDoc(id), { ...patch, updatedAt: Date.now() });
    } catch {
      // Offline: Firestore's local cache queues the write and flushes it on reconnect.
    } finally {
      this.pendingWrites--;
      this.refreshSyncStatus();
    }
  }

  async setColor(id: string, colorId: string): Promise<void> {
    await this.write(id, { color: colorId });
  }

  async deleteNote(id: string): Promise<void> {
    this.pendingWrites++;
    this.syncStatus.set('saving');
    try {
      await deleteDoc(this.noteDoc(id));
    } finally {
      this.pendingWrites--;
      this.refreshSyncStatus();
    }
  }

  async duplicateNote(id: string): Promise<string | null> {
    const note = this.notes().find((n) => n.id === id);
    const uid = this.auth.user()?.uid;
    if (!note || !uid) return null;
    const now = Date.now();
    this.pendingWrites++;
    this.syncStatus.set('saving');
    try {
      const ref = await addDoc(collection(db, 'users', uid, 'notes'), {
        title: note.title,
        body: note.body,
        color: note.color,
        createdAt: now,
        updatedAt: now,
      });
      return ref.id;
    } finally {
      this.pendingWrites--;
      this.refreshSyncStatus();
    }
  }
}
