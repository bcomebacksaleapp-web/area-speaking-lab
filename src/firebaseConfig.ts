/**
 * Firebase Web config for cloud sync (apiKey/appId are public identifiers, not secrets; access is locked by
 * Firestore Security Rules to the owner's Google account). Leave `null` to keep sync off, or paste the config in
 * Settings → ซิงก์ข้อมูล. NEVER put a service-account JSON (private_key) anywhere in this app.
 */
import type { FirebaseOptions } from 'firebase/app';

export const firebaseConfig: FirebaseOptions | null = {
  apiKey: 'AIzaSyD6XWBGz-Ad9YLR9TZzimo-L1K63s02XN8',
  authDomain: 'area-lab.firebaseapp.com',
  projectId: 'area-lab',
  storageBucket: 'area-lab.firebasestorage.app',
  messagingSenderId: '799760215383',
  appId: '1:799760215383:web:ec5bd47efd7272b3aaa212',
};
