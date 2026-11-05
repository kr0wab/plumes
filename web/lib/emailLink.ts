/**
 * Passwordless "email link" sign-in via Firebase Auth.
 *
 * Flow: the user enters their email (and optionally a display name) →
 * Firebase emails a one-time link back to /profile → the profile page sees
 * the link in the URL and completes sign-in. The email is remembered in
 * localStorage so that opening the link on the same device needs no retyping;
 * on another device the user is asked to confirm it.
 */
import { FirebaseError } from "firebase/app";
import {
  isSignInWithEmailLink,
  sendSignInLinkToEmail,
  signInWithEmailLink,
  updateProfile,
  type User,
} from "firebase/auth";

import { firebaseAuth } from "@/lib/firebase";

const STORAGE_KEY = "plumes-email-link";

/**
 * Fired on `window` once a new display name is saved. Firebase reports the
 * sign-in before the name is set and mutates the same User object, so
 * listeners use this to re-render and re-publish the profile.
 */
export const PROFILE_UPDATED_EVENT = "plumes:profile-updated";

interface PendingSignIn {
  email: string;
  name: string | null;
}

export function getPendingSignIn(): PendingSignIn | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as PendingSignIn) : null;
  } catch {
    return null;
  }
}

function clearPendingSignIn() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // storage unavailable — nothing to clear
  }
}

export async function sendEmailSignInLink(email: string, name: string | null): Promise<void> {
  await sendSignInLinkToEmail(firebaseAuth(), email, {
    url: `${window.location.origin}/profile`,
    handleCodeInApp: true,
  });
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ email, name } satisfies PendingSignIn));
  } catch {
    // Storage blocked: the user will be asked to confirm their email on return.
  }
}

/** True when the current page URL is a sign-in link Firebase sent. */
export function isEmailSignInLink(href: string): boolean {
  return isSignInWithEmailLink(firebaseAuth(), href);
}

/**
 * Complete sign-in from an emailed link. `name` is applied as the display
 * name only when the account doesn't have one yet (e.g. a first email sign-in),
 * so it never overwrites a Google name.
 */
export async function completeEmailSignIn(
  href: string,
  email: string,
  name: string | null,
): Promise<User> {
  const { user } = await signInWithEmailLink(firebaseAuth(), email, href);
  clearPendingSignIn();
  const trimmed = name?.trim();
  if (trimmed && !user.displayName) {
    await updateProfile(user, { displayName: trimmed });
    window.dispatchEvent(new Event(PROFILE_UPDATED_EVENT));
  }
  return user;
}

/** The link itself is unusable (expired or already used) — a new one is needed. */
export function isDeadLinkError(e: unknown): boolean {
  return (
    e instanceof FirebaseError &&
    (e.code === "auth/invalid-action-code" || e.code === "auth/expired-action-code")
  );
}

/** Human-readable message for the Firebase errors this flow can hit. */
export function emailLinkErrorMessage(e: unknown): string {
  if (e instanceof FirebaseError) {
    switch (e.code) {
      case "auth/invalid-email":
        return "That email doesn't look right — or it isn't the one the link was sent to.";
      case "auth/invalid-action-code":
      case "auth/expired-action-code":
        return "This sign-in link has expired or was already used. Request a new one.";
      case "auth/too-many-requests":
      case "auth/quota-exceeded":
        return "Too many attempts. Please wait a few minutes and try again.";
      case "auth/network-request-failed":
        return "No connection. Check your internet and try again.";
      case "auth/operation-not-allowed":
        return "Email sign-in isn't enabled yet.";
    }
  }
  return e instanceof Error ? e.message : "Something went wrong. Please try again.";
}
