
import { initializeApp } from "firebase/app";
import { getAnalytics } from "firebase/analytics";
import { getFirestore } from 'firebase/firestore';
import { getAuth } from 'firebase/auth';
import { getStorage } from 'firebase/storage';

const firebaseConfig = {
  apiKey: "AIzaSyBgaVkGbbBb6jcjnaD9w6YSklis94YIuJk",
  authDomain: "espresso-60c5a.firebaseapp.com",
  databaseURL: "https://espresso-60c5a-default-rtdb.firebaseio.com",
  projectId: "espresso-60c5a",
  storageBucket: "espresso-60c5a.firebasestorage.app",
  messagingSenderId: "725804049380",
  appId: "1:725804049380:web:abf9aa9c9dc8eea2231df1",
  measurementId: "G-9D5VYLYKP4"
};


const app = initializeApp(firebaseConfig);
export const analytics = getAnalytics(app);
export const db = getFirestore(app);
export const auth = getAuth(app);
export const storage = getStorage(app);
export default app;
