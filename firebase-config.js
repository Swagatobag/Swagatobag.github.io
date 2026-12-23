// Centralized Firebase initialization for the client-side portal.
// NOTE: Firebase Web API keys are public project identifiers by design (not admin secrets).
// Protect this project via Google Cloud HTTP referrer & API restrictions,
// Firebase Authorized Domains, and (if invite-only) disabling open sign-up.
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";

const firebaseConfig = {
  apiKey: "AIzaSyClEMnh9xleXCjp3l9r931xgL1M9S7xMR8",
  authDomain: "swagatobag-auth.firebaseapp.com",
  projectId: "swagatobag-auth",
  storageBucket: "swagatobag-auth.firebasestorage.app",
  messagingSenderId: "80662153597",
  appId: "1:80662153597:web:b410f9f5cb7063db272414",
  measurementId: "G-G38EMB2FR4"
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
