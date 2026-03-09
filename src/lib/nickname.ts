import { doc, runTransaction, serverTimestamp, setDoc, deleteDoc } from 'firebase/firestore';
import { db, auth } from '../firebase';

// Sets a unique nickname for the currently signed-in user.
// Writes two documents in a transaction:
// - `nicknames/{nicknameKey}` -> { uid, createdAt }
// - `users/{uid}` -> { nickname, nicknameKey, displayName }
// Throws an Error if the nickname is already taken or user not signed in.
export async function setNicknameUnique(nickname: string) {
  const user = auth.currentUser;
  if (!user) throw new Error('Not signed in');
  const key = nickname.trim().toLowerCase();
  if (!key) throw new Error('Nickname cannot be empty');

  const nickRef = doc(db, 'nicknames', key);
  const userRef = doc(db, 'users', user.uid);

  // Step 1: Claim the nickname by creating the nicknames/{key} doc inside a
  // transaction that only touches that document. This ensures the create
  // will fail if the doc already exists and aligns with the security rule
  // that requires resource == null on create.
  try {
    await runTransaction(db, async (tx) => {
      const nickSnap = await tx.get(nickRef);
      if (nickSnap.exists()) {
        throw new Error('Nickname already taken');
      }
      tx.set(nickRef, { uid: user.uid, createdAt: serverTimestamp() });
    });
  } catch (err) {
   
    const anyErr = err as any;
    if (anyErr && anyErr.code) {
      throw anyErr;
    }
    // Bubble up known nickname-taken error, otherwise rethrow
    if (String(err).toLowerCase().includes('nickname already')) throw err;
    throw new Error('Failed to claim nickname: ' + String(err));
  }

  // Step 2: Update the user's profile to attach the claimed nicknameKey.
  // This is a separate write so that the security rule which checks the
  // existence of nicknames/{nicknameKey} will succeed.
  try {
    await setDoc(userRef, { nickname: nickname.trim(), nicknameKey: key, displayName: nickname.trim(), uid: user.uid }, { merge: true });
  } catch (err) {
    // If updating the user failed for some reason, attempt to roll back the
    // claimed nickname so it doesn't remain reserved. Deletion is allowed by
    // the owner in the security rules.
      try {
        await deleteDoc(nickRef);
      } catch (_) {
      // If rollback fails, there's not much we can do here.
    }
    const anyErr = err as any;
    if (anyErr && anyErr.code) throw anyErr;
    throw new Error('Failed to save nickname to profile: ' + String(err));
  }
}
