import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';
import { auth } from './firebase.js';

auth.languageCode = 'pt-BR';

export const watchSession = (callback) => onAuthStateChanged(auth, callback);
export const createAccount = (email, password) => createUserWithEmailAndPassword(auth, email.trim(), password);
export const login = (email, password) => signInWithEmailAndPassword(auth, email.trim(), password);
export const loginWithGoogle = () => signInWithPopup(auth, new GoogleAuthProvider());
export const resetPassword = (email) => sendPasswordResetEmail(auth, email.trim());
export const logout = () => signOut(auth);

const MESSAGES = {
  'auth/invalid-credential': 'E-mail ou senha incorretos.',
  'auth/invalid-email': 'E-mail inválido.',
  'auth/email-already-in-use': 'Não foi possível criar a conta com esse e-mail.',
  'auth/weak-password': 'Use uma senha mais forte (mínimo de 6 caracteres).',
  'auth/too-many-requests': 'Muitas tentativas. Aguarde um pouco.',
  'auth/popup-closed-by-user': 'Login com Google cancelado.',
  'auth/popup-blocked': 'O navegador bloqueou a janela do Google.',
  'auth/network-request-failed': 'Sem conexão com a internet.',
};

export const authMessage = (error) => MESSAGES[error?.code] || 'Não foi possível concluir. Tente novamente.';
