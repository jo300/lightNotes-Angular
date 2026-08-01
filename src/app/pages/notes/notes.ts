import { Component, computed, effect, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { NotesService } from '../../services/notes.service';
import { Note, NOTE_COLORS, isCustomColor } from '../../models/note.model';

const THEME_KEY = 'notes_theme';

@Component({
  selector: 'app-notes',
  standalone: true,
  imports: [FormsModule, CommonModule],
  templateUrl: './notes.html',
  styleUrl: './notes.css',
})
export class Notes {
  readonly colors = NOTE_COLORS;

  readonly searchQuery = signal('');
  readonly activeId = signal<string | null>(null);
  readonly isDark = signal(localStorage.getItem(THEME_KEY) === 'dark');
  readonly paletteOpen = signal(false);
  readonly deleteModalOpen = signal(false);
  readonly syncModalOpen = signal(false);
  readonly mobileEditorShown = signal(false);
  readonly toastMsg = signal<string | null>(null);

  readonly titleDraft = signal('');
  readonly bodyDraft = signal('');
  readonly customColorDraft = signal('#8eb69b');

  private toastTimer: ReturnType<typeof setTimeout> | null = null;

  readonly filteredNotes = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    const list = this.notes.notes();
    if (!q) return list;
    return list.filter(
      (n) =>
        n.title.toLowerCase().includes(q) || n.body.toLowerCase().includes(q),
    );
  });

  readonly activeNote = computed<Note | null>(() => {
    const id = this.activeId();
    if (!id) return null;
    return this.notes.notes().find((n) => n.id === id) ?? null;
  });

  readonly noteCountLabel = computed(() => {
    const n = this.filteredNotes().length;
    return n === 1 ? '1 Note' : `${n} Notes`;
  });

  readonly wordCount = computed(() => {
    const words = this.bodyDraft().trim().split(/\s+/).filter(Boolean);
    return words.length;
  });

  readonly userEmail = computed(() => this.auth.user()?.email ?? '');
  readonly userPhoto = computed(() => this.auth.user()?.photoURL ?? '');
  readonly userName = computed(() => this.auth.user()?.displayName ?? '');

  constructor(
    public auth: AuthService,
    public notes: NotesService,
    private router: Router,
  ) {
    this.applyTheme(this.isDark());

    // Keep the editor draft in sync whenever the active note's underlying
    // Firestore doc changes (e.g. edited from another device).
    effect(() => {
      const note = this.activeNote();
      if (note) {
        this.titleDraft.set(note.title);
        this.bodyDraft.set(note.body);
      }
    });

    // Auto-select the first note on desktop once notes have loaded.
    effect(() => {
      if (this.notes.loaded() && !this.activeId() && window.innerWidth > 680) {
        const first = this.notes.notes()[0];
        if (first) this.activeId.set(first.id);
      }
    });
  }

  // ── Note actions ──
  async createNote(): Promise<void> {
    const id = await this.notes.createNote();
    if (id) {
      this.activeId.set(id);
      this.titleDraft.set('');
      this.bodyDraft.set('');
      this.showMobileEditor();
      this.paletteOpen.set(true);
      this.showToast('New note created — pick a color if you like');
    }
  }

  selectNote(id: string): void {
    this.commitActiveDraft();
    this.activeId.set(id);
    this.showMobileEditor();
  }

  onTitleInput(value: string): void {
    this.titleDraft.set(value);
    const id = this.activeId();
    if (id) this.notes.updateNoteDebounced(id, { title: value });
  }

  onBodyInput(value: string): void {
    this.bodyDraft.set(value);
    const id = this.activeId();
    if (id) this.notes.updateNoteDebounced(id, { body: value });
  }

  private commitActiveDraft(): void {
    const id = this.activeId();
    if (!id) return;
    this.notes.flush(id, { title: this.titleDraft(), body: this.bodyDraft() });
  }

  askDelete(): void {
    if (this.activeId()) this.deleteModalOpen.set(true);
  }

  async confirmDelete(): Promise<void> {
    const id = this.activeId();
    this.deleteModalOpen.set(false);
    if (!id) return;
    await this.notes.deleteNote(id);
    this.activeId.set(null);
    this.goBackMobile();
    this.showToast('Note deleted');
  }

  deleteById(id: string, ev: Event): void {
    ev.stopPropagation();
    this.activeId.set(id);
    this.deleteModalOpen.set(true);
  }

  async duplicateNote(): Promise<void> {
    const id = this.activeId();
    if (!id) return;
    this.commitActiveDraft();
    const newId = await this.notes.duplicateNote(id);
    if (newId) {
      this.activeId.set(newId);
      this.showToast('Note duplicated');
    }
  }

  async setColor(colorId: string): Promise<void> {
    const id = this.activeId();
    if (!id) return;
    await this.notes.setColor(id, colorId);
    this.paletteOpen.set(false);
  }

  /** Called from the native color-picker input to set any custom background. */
  async setCustomColor(hex: string): Promise<void> {
    this.customColorDraft.set(hex);
    const id = this.activeId();
    if (!id) return;
    await this.notes.setColor(id, hex);
    this.setColor(hex);
  }

  colorHex(colorId: string): string {
    if (isCustomColor(colorId)) return colorId;
    return this.colors.find((c) => c.id === colorId)?.hex ?? '#ffffff';
  }

  isCustom(colorId: string): boolean {
    return isCustomColor(colorId);
  }

  /** CSS class for a preset color, empty string for a custom hex (handled via inline style). */
  noteBgClass(colorId: string): string {
    return isCustomColor(colorId) ? '' : 'nc-' + colorId;
  }

  /** Inline background style for a custom hex color, null for a preset (handled via CSS class). */
  noteBgStyle(colorId: string): Record<string, string> | null {
    if (!isCustomColor(colorId)) return null;
    const textColor = this.readableTextColor(colorId);
    return {
      background: colorId,
      '--t1': textColor,
      '--t2': textColor,
      '--t3':
        textColor === '#051f20'
          ? 'rgba(5,31,32,0.55)'
          : 'rgba(218,241,222,0.6)',
    };
  }
  private readableTextColor(hex: string): string {
    const c = hex.replace('#', '');
    const r = parseInt(c.substring(0, 2), 16);
    const g = parseInt(c.substring(2, 4), 16);
    const b = parseInt(c.substring(4, 6), 16);
    const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    return luminance > 0.6 ? '#051f20' : '#daf1de';
  }

  // ── Theme ──
  toggleTheme(): void {
    const next = !this.isDark();
    this.isDark.set(next);
    this.applyTheme(next);
    localStorage.setItem(THEME_KEY, next ? 'dark' : 'light');
  }

  private applyTheme(dark: boolean): void {
    document.documentElement.dataset['theme'] = dark ? 'dark' : '';
    const meta = document.getElementById(
      'themeColorMeta',
    ) as HTMLMetaElement | null;
    if (meta) meta.content = dark ? '#051f20' : '#eaf4ec';
  }

  // ── Mobile navigation ──
  showMobileEditor(): void {
    if (window.innerWidth <= 680) this.mobileEditorShown.set(true);
  }

  goBackMobile(): void {
    this.commitActiveDraft();
    this.mobileEditorShown.set(false);
  }

  // ── Sync / account ──
  openSyncModal(): void {
    this.syncModalOpen.set(true);
  }

  async signOut(): Promise<void> {
    this.commitActiveDraft();
    await this.auth.signOutUser();
    this.router.navigateByUrl('/login');
  }

  copyAllAsText(): void {
    const text = this.notes
      .notes()
      .map((n) => `${n.title || 'Untitled'}\n${n.body}`)
      .join('\n\n---\n\n');
    navigator.clipboard
      ?.writeText(text)
      .then(() => this.showToast('Copied all notes as text'));
  }

  // ── Toast ──
  showToast(msg: string): void {
    this.toastMsg.set(msg);
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.toastMsg.set(null), 2400);
  }

  fmtDate(ms: number): string {
    if (!ms) return '';
    const d = new Date(ms);
    const diff = Date.now() - ms;
    if (diff < 60000) return 'Just now';
    if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;
    if (diff < 86400000)
      return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    if (diff < 604800000) return d.toLocaleDateString([], { weekday: 'short' });
    return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
  }

  preview(body: string): string {
    return body.replace(/\n/g, ' ').substring(0, 55) || 'No additional text';
  }
}
