/**
 * Firebase Web config for cloud sync (apiKey/appId are public identifiers, not secrets; access is locked by
 * Firestore Security Rules to the owner's Google account). Leave `null` to keep sync off, or paste the config in
 * Settings → ซิงก์ข้อมูล. NEVER put a service-account JSON (private_key) anywhere in this app.
 */
import type { FirebaseOptions } from 'firebase/app';

export const firebaseConfig: FirebaseOptions | null = null;
