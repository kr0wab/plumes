"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState, type FormEvent } from "react";

import {
  completeEmailSignIn,
  emailLinkErrorCode,
  getPendingSignIn,
  isDeadLinkError,
  isEmailSignInLink,
  sendEmailSignInLink,
  type EmailLinkErrorCode,
} from "@/lib/emailLink";

type Mode =
  | { kind: "collapsed" }
  | { kind: "form" }
  | { kind: "sending" }
  | { kind: "sent"; email: string }
  /** Arrived from a link on this device: finishing automatically. */
  | { kind: "completing" }
  /** Arrived from a link on another device: ask which email it was sent to. */
  | { kind: "confirm" };

function initialMode(): Mode {
  if (typeof window === "undefined" || !isEmailSignInLink(window.location.href)) {
    return { kind: "collapsed" };
  }
  return getPendingSignIn() ? { kind: "completing" } : { kind: "confirm" };
}

/** Drop Firebase's one-time link parameters so a reload doesn't reuse them. */
function stripLinkFromUrl() {
  window.history.replaceState(null, "", window.location.pathname);
}

const inputClass =
  "w-full rounded-full bg-white/15 border border-white/30 px-4 py-2.5 text-sm text-white placeholder:text-white/50 focus:outline-none focus:ring-2 focus:ring-white/60";
const primaryButtonClass =
  "w-full rounded-full bg-white text-gray-800 text-sm font-semibold py-2.5 px-5 active:scale-95 transition-transform shadow disabled:opacity-60 disabled:active:scale-100";

/**
 * Passwordless sign-in for people who don't want to use Google. Renders inside
 * the profile's "Create an account" card; once sign-in completes the card's
 * auth listener swaps it for the signed-in view.
 */
export function EmailSignIn() {
  const t = useTranslations("Auth");
  const [mode, setMode] = useState<Mode>(initialMode);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState<EmailLinkErrorCode | null>(null);

  // Same-device return: the email is remembered, so finish without asking.
  useEffect(() => {
    if (mode.kind !== "completing") return;
    const pending = getPendingSignIn();
    if (!pending) return;
    completeEmailSignIn(window.location.href, pending.email, pending.name)
      .then(stripLinkFromUrl)
      .catch((e) => {
        stripLinkFromUrl();
        setError(emailLinkErrorCode(e));
        setMode({ kind: "form" });
      });
  }, [mode.kind]);

  async function handleSend(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setMode({ kind: "sending" });
    try {
      const trimmedEmail = email.trim();
      await sendEmailSignInLink(trimmedEmail, name.trim() || null);
      setMode({ kind: "sent", email: trimmedEmail });
    } catch (err) {
      setError(emailLinkErrorCode(err));
      setMode({ kind: "form" });
    }
  }

  async function handleConfirm(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setMode({ kind: "completing" });
    try {
      await completeEmailSignIn(window.location.href, email.trim(), name.trim() || null);
      stripLinkFromUrl();
    } catch (err) {
      setError(emailLinkErrorCode(err));
      if (isDeadLinkError(err)) {
        // Retrying can't help; drop the link and offer to send a new one.
        stripLinkFromUrl();
        setMode({ kind: "form" });
      } else {
        setMode({ kind: "confirm" });
      }
    }
  }

  if (mode.kind === "collapsed") {
    return (
      <button
        type="button"
        onClick={() => setMode({ kind: "form" })}
        className="w-full rounded-full border border-white/40 text-white text-sm font-semibold py-2.5 px-5 active:scale-95 transition-transform hover:bg-white/10"
      >
        {t("continueWithEmail")}
      </button>
    );
  }

  if (mode.kind === "completing") {
    return <p className="text-sm text-white/80 text-center py-2">{t("signingIn")}</p>;
  }

  if (mode.kind === "sent") {
    return (
      <div className="space-y-2 text-center" role="status">
        <p className="text-sm font-medium">{t("checkInbox")}</p>
        <p className="text-sm text-white/70">
          {t.rich("linkSent", {
            email: mode.email,
            strong: (chunks) => <span className="font-medium text-white">{chunks}</span>,
          })}
        </p>
        <button
          type="button"
          onClick={() => setMode({ kind: "form" })}
          className="text-sm underline underline-offset-2 text-white/70 hover:text-white"
        >
          {t("useDifferentEmail")}
        </button>
      </div>
    );
  }

  const confirming = mode.kind === "confirm";

  return (
    <form onSubmit={confirming ? handleConfirm : handleSend} className="space-y-2">
      {confirming && (
        <p className="text-sm text-white/70">
          {t("otherDevice")}
        </p>
      )}
      <label className="block">
        <span className="sr-only">{t("emailLabel")}</span>
        <input
          type="email"
          required
          autoComplete="email"
          inputMode="email"
          placeholder={t("emailPlaceholder")}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className={inputClass}
        />
      </label>
      <label className="block">
        <span className="sr-only">{t("nameLabel")}</span>
        <input
          type="text"
          autoComplete="nickname"
          maxLength={40}
          placeholder={t("nameLabel")}
          value={name}
          onChange={(e) => setName(e.target.value)}
          className={inputClass}
        />
      </label>
      <button type="submit" disabled={mode.kind === "sending"} className={primaryButtonClass}>
        {confirming ? t("signIn") : mode.kind === "sending" ? t("sending") : t("sendLink")}
      </button>
      {error && (
        <p className="text-sm text-red-300" role="alert">
          {t(`errors.${error}`)}
        </p>
      )}
    </form>
  );
}
