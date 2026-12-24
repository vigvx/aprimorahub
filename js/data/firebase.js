import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js';
import { getAuth } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';
import { getFirestore } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';

const firebaseConfig = {
  apiKey: 'AIzaSyDlv56JhP2tSoYR9o8NDJzH8Ac4JwqbPHg',
  authDomain: 'aprimora-db5da.firebaseapp.com',
  projectId: 'aprimora-db5da',
  storageBucket: 'aprimora-db5da.firebasestorage.app',
  messagingSenderId: '781990734964',
  appId: '1:781990734964:web:a851ba75d5d0c203623521',
  measurementId: 'G-0QJV8FLXDW',
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
