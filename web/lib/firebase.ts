/**
 * Firebase singleton — lazy-initialised on first access.
 * All env vars are NEXT_PUBLIC_ because they run in the browser.
 * The values are safe to expose; Firestore security rules protect the data.
 */
import { initializeApp, getApps, type FirebaseApp } from "firebase/app";
import { getAuth, GoogleAuthProvider, type Auth } from "firebase/auth";
import { getFirestore, type Firestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

function getApp(): FirebaseApp {
  return getApps()[0] ?? initializeApp(firebaseConfig);
}

export function firebaseAuth(): Auth {
  return getAuth(getApp());
}

export function firebaseDB(): Firestore {
  return getFirestore(getApp());
}

export const googleProvider = new GoogleAuthProvider();
