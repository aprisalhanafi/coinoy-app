import { initializeApp } from 'firebase/app';
import {
  browserPopupRedirectResolver, createUserWithEmailAndPassword, GoogleAuthProvider,
  initializeAuth, inMemoryPersistence, sendEmailVerification, sendPasswordResetEmail,
  signInWithEmailAndPassword, signInWithPopup, signOut,
} from 'firebase/auth';

const clients = new Map();

export function identityClient(config,language='id') {
  const existing=clients.get(config.appId);
  if(existing) {existing.auth.languageCode=language;return existing.client;}
  const app = initializeApp(config,`ruang-dana-${config.projectId}`);
  const auth = initializeAuth(app,{persistence:inMemoryPersistence,popupRedirectResolver:browserPopupRedirectResolver});
  auth.languageCode = language;
  const returnTo = {url:location.origin+'/'};
  const client = {
    async google() {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({prompt:'select_account'});
      return (await signInWithPopup(auth,provider)).user;
    },
    async email(address,password,signup) {
      const authenticate = signup ? createUserWithEmailAndPassword : signInWithEmailAndPassword;
      return (await authenticate(auth,address,password)).user;
    },
    sendVerification: user => sendEmailVerification(user,returnTo),
    resetPassword: address => sendPasswordResetEmail(auth,address,returnTo),
    signOut: () => signOut(auth),
  };
  clients.set(config.appId,{auth,client});
  return client;
}
