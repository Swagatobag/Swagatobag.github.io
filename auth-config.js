/* ==========================================================================
   Swagato Bag — Centralized Portal Authorization Config
   Single source of truth for authorized staff and admin accounts.
   Passwords are NEVER stored here — manage credentials in Firebase Console
   and keep public sign-up disabled in Firebase Auth settings.
   ========================================================================== */

export const ADMIN_EMAILS = [
  "swagatobag@gmail.com"
  // Add co-admin email addresses below (lowercase):
  // "labhead@example.com",
];

export const AUTHORIZED_EMAILS = [
  ...ADMIN_EMAILS
  // Add authorized laboratory staff email addresses below (lowercase):
  // "tech1@example.com",
];

// Set to true once all Firebase Auth accounts have completed email verification.
// Kept false by default so accounts created manually in Firebase Console keep working.
export const REQUIRE_VERIFIED_EMAIL = false;

const adminSet = new Set(ADMIN_EMAILS.map((e) => String(e).trim().toLowerCase()));
const authorizedSet = new Set(AUTHORIZED_EMAILS.map((e) => String(e).trim().toLowerCase()));

function getNormalizedEmail(user) {
  return user && user.email ? String(user.email).trim().toLowerCase() : "";
}

function meetsVerificationPolicy(user) {
  if (!REQUIRE_VERIFIED_EMAIL) return true;
  return Boolean(user && user.emailVerified === true);
}

export function isAdmin(user) {
  const email = getNormalizedEmail(user);
  return Boolean(email && adminSet.has(email) && meetsVerificationPolicy(user));
}

export function isAuthorizedUser(user) {
  const email = getNormalizedEmail(user);
  if (!email) return false;
  return (authorizedSet.has(email) || adminSet.has(email)) && meetsVerificationPolicy(user);
}

export async function rejectUnauthorized(auth, signOutFn, redirectUrl = "index.html?unauthorized=1") {
  try {
    if (typeof signOutFn === "function") await signOutFn(auth);
  } catch (e) {}
  window.location.replace(redirectUrl);
}
