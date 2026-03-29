// src/lib/firebase.ts
import { initializeApp, getApps, getApp, FirebaseOptions } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";

const firebaseConfig: FirebaseOptions = {
  apiKey: "AIzaSyAGDh5aoU4ldAZhuF6f9MW9gSoowVBYKVE",
  authDomain: "twoplace.firebaseapp.com",
  projectId: "twoplace",
  storageBucket: "twoplace.firebasestorage.app",
  messagingSenderId: "627895021162",
  appId: "1:627895021162:web:1e69ba2af70ad8c9ebe413",
};

// Prevent reinitialization on hot reload
const app = !getApps().length ? initializeApp(firebaseConfig) : getApp();
export const auth = getAuth(app);
export const db = getFirestore(app);
export default app;
