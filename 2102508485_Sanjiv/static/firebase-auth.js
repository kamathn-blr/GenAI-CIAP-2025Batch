// Firebase Authentication Module
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js";
import {
  getAuth,
  onAuthStateChanged,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  sendPasswordResetEmail,
  updateProfile
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js";

// Web app's Firebase configuration (injected by server via window.FIREBASE_CONFIG)
const firebaseConfig = window.FIREBASE_CONFIG || {
  projectId: "code-876cd",
  authDomain: "code-876cd.firebaseapp.com"
};

// Initialize Firebase
const firebaseApp = initializeApp(firebaseConfig);
const auth = getAuth(firebaseApp);

// Friendly error message translator
export function getFriendlyErrorMessage(error) {
  const code = error?.code || "";
  switch (code) {
    case "auth/invalid-email":
      return "Please enter a valid email address.";
    case "auth/user-disabled":
      return "This educator account has been disabled. Please contact support.";
    case "auth/user-not-found":
    case "auth/wrong-password":
    case "auth/invalid-credential":
      return "Incorrect email or password. Please verify your credentials.";
    case "auth/email-already-in-use":
      return "An account with this email already exists. Please sign in instead.";
    case "auth/weak-password":
      return "Password is too weak. Please use at least 6 characters.";
    case "auth/popup-closed-by-user":
      return "Sign-in cancelled. The Google popup was closed before completing.";
    case "auth/popup-blocked":
      return "The sign-in popup was blocked by your browser. Please allow popups for this site.";
    case "auth/unauthorized-domain":
      return "Domain unauthorized. Ensure your host is added to Firebase Console > Authentication > Settings > Authorized domains.";
    case "auth/too-many-requests":
      return "Too many failed attempts. Access is temporarily paused for security. Try again later.";
    case "auth/network-request-failed":
      return "Network connection issue. Please check your internet connection.";
    default:
      return error.message || "An authentication error occurred. Please try again.";
  }
}

// Auth operations
export async function signUpWithEmail(name, email, password) {
  const userCredential = await createUserWithEmailAndPassword(auth, email.trim(), password);
  if (name && name.trim()) {
    try {
      await updateProfile(userCredential.user, { displayName: name.trim() });
    } catch (_err) {
      // Profile update non-fatal
    }
  }
  return userCredential.user;
}

export async function signInWithEmail(email, password) {
  const userCredential = await signInWithEmailAndPassword(auth, email.trim(), password);
  return userCredential.user;
}

export async function resetPassword(email) {
  if (!email || !email.trim()) {
    throw new Error("Please enter your email address to receive password reset instructions.");
  }
  await sendPasswordResetEmail(auth, email.trim());
}

export async function signOutUser() {
  await signOut(auth);
}

export async function getCurrentIdToken(forceRefresh = false) {
  const user = auth.currentUser;
  if (!user) return null;
  return await user.getIdToken(forceRefresh);
}

export function onAuthChange(callback) {
  return onAuthStateChanged(auth, callback);
}

export { auth };
