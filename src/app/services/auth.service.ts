import { Injectable, signal } from '@angular/core';
import {
  FirebaseAuthentication,
  type User as PluginUser,
} from '@capacitor-firebase/authentication';
import '../firebase'; // ensures the Firebase app is initialized before any auth calls

export interface AppUser {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  /** Null while signed out, or while the initial auth state hasn't resolved yet. */
  readonly user = signal<AppUser | null>(null);
  /** Flips to true once the first auth-state event has been received. */
  readonly ready = signal(false);

  constructor() {
    FirebaseAuthentication.addListener('authStateChange', (change) => {
      this.user.set(this.mapUser(change.user));
      this.ready.set(true);
    });

    // In case the listener is slow to fire on cold start, ask directly too.
    FirebaseAuthentication.getCurrentUser().then((result) => {
      this.user.set(this.mapUser(result.user));
      this.ready.set(true);
    });
  }

  private mapUser(u: PluginUser | null): AppUser | null {
    if (!u) return null;
    return {
      uid: u.uid,
      email: u.email ?? null,
      displayName: u.displayName ?? null,
      photoURL: u.photoUrl ?? null,
    };
  }

  async signInWithGoogle(): Promise<void> {
    await FirebaseAuthentication.signInWithGoogle();
  }

  async signOutUser(): Promise<void> {
    await FirebaseAuthentication.signOut();
  }
}
