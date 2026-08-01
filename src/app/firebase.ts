import { initializeApp } from 'firebase/app';
import {
  initializeFirestore,
  persistentLocalCache,
  persistentSingleTabManager,
} from 'firebase/firestore';
import { environment } from '../environments/environment';

export const firebaseApp = initializeApp(environment.firebase);

// Persistent local cache lets the notes list appear instantly on launch and
// lets edits queue up while offline; Firestore flushes them once back online.
export const db = initializeFirestore(firebaseApp, {
  localCache: persistentLocalCache({
    tabManager: persistentSingleTabManager({}),
  }),
});
