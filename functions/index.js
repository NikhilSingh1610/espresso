const functions = require('firebase-functions');
const admin = require('firebase-admin');
admin.initializeApp();

// Simple deterministic simulator to approximate where the arrow lands
const TARGET_X = 1000; 
const TARGET_Y = 350;  
const ARENA_HEIGHT = 700;
const GRAVITY = 0.15;

function simulateShot({ x = 0, y = 0, vx = 0, vy = 0, wind = { x: 0, y: 0 } }) {
  let px = x;
  let py = y;
  let vxC = vx;
  let vyC = vy;

  for (let i = 0; i < 1000; i++) {
    vxC += (wind.x || 0) * 0.08;
    vyC += GRAVITY + ((wind.y || 0) * 0.02);
    px += vxC;
    py += vyC;

    // stop when past the target X or out of bounds
    if (px >= TARGET_X || py > ARENA_HEIGHT) break;
  }

  const dx = px - TARGET_X;
  const dy = py - TARGET_Y;
  const dist = Math.sqrt(dx * dx + dy * dy);
  return { dist, px, py };
}

exports.verifyShot = functions.firestore.document('archery_shots/{shotId}').onCreate(async (snap, context) => {
  const data = snap.data();
  if (!data) return null;

  const { playerId, x, y, vx, vy, power, color, wind } = data;

  // Lightweight validation
  if (!playerId || typeof x !== 'number' || typeof y !== 'number' || typeof vx !== 'number' || typeof vy !== 'number') {
    console.warn('Invalid shot payload:', data);
    return null;
  }

  // Simulate to estimate hit distance and final position
  const { dist, px } = simulateShot({ x, y, vx, vy, wind });

  // Scoring: award points only if the arrow reached/passed the target X.
  // Tiers: <8 => 100, <20 => 50, <40 => 20, else 10. Otherwise 0 for short/invalid shots.
  let points = 0;
  if (typeof px === 'number' && px >= TARGET_X) {
    if (dist < 8) points = 100;
    else if (dist < 20) points = 50;
    else if (dist < 40) points = 20;
    else points = 10;
  } else {
    // Arrow did not reach the target plane — treat as a miss (0 points)
    points = 0;
  }

  const scoreRef = admin.firestore().doc(`archery_scores/${playerId}`);
  const userRef = admin.firestore().doc(`users/${playerId}`);

  // Apply score update atomically (increment score and handle streak only on bullseye)
  await admin.firestore().runTransaction(async (tx) => {
    const docSnap = await tx.get(scoreRef);
    // Read user profile inside the transaction to fetch a display name or nickname
    const userSnap = await tx.get(userRef);
    const nameFromUser = userSnap.exists ? (userSnap.data().displayName || userSnap.data().nickname || null) : null;

    if (!docSnap.exists) {
      const init = {
        score: points,
        streak: points === 100 ? 1 : 0,
        lastHit: admin.firestore.FieldValue.serverTimestamp(),
        color: color || null,
        verified: true,
        name: nameFromUser || playerId
      };
      tx.set(scoreRef, init);
    } else {
      // Build a single update object to avoid repeated tx.update calls
      const updateObj = {
        score: admin.firestore.FieldValue.increment(points),
        streak: points === 100 ? admin.firestore.FieldValue.increment(1) : 0,
        lastHit: admin.firestore.FieldValue.serverTimestamp(),
        verified: true,
        color: color || docSnap.data().color || null
      };

      // If we have a name from the users doc, include it; otherwise preserve existing or fall back to playerId
      updateObj.name = nameFromUser || docSnap.data().name || playerId;

      tx.update(scoreRef, updateObj);
    }
  });

  // Optionally store a small verification record
  await admin.firestore().collection('archery_verified').add({
    shotId: snap.id,
    playerId,
    points,
    dist,
    createdAt: admin.firestore.FieldValue.serverTimestamp()
  });

  return null;
});

// HTTP helper to seed a sample archery_shots document. Protected by a server-side config key.
exports.seedShot = functions.https.onRequest(async (req, res) => {
  const key = (functions.config() && functions.config().seed && functions.config().seed.key) || process.env.SEED_KEY || null;
  const supplied = (req.query && req.query.key) || req.headers['x-seed-key'] || (req.get && req.get('x-seed-key')) || null;

  if (key) {
    if (!supplied || supplied !== key) {
      res.status(403).send('Forbidden - missing/incorrect seed key');
      return;
    }
  } else {
    console.warn('No seed key configured; accepting seed requests (dev)');
  }

  try {
    // Accept params from either query (GET) or body (POST). Coerce numeric strings.
    const src = Object.assign({}, req.query || {}, req.body || {});
    const pickNum = (v, fallback) => {
      if (v === undefined || v === null || v === '') return fallback;
      const n = Number(v);
      return Number.isNaN(n) ? fallback : n;
    };

    let wind = src.wind || null;
    if (typeof wind === 'string') {
      try { wind = JSON.parse(wind); } catch (e) { wind = { x: 0, y: 0 }; }
    }
    if (!wind) wind = { x: 0, y: 0 };

    const sample = {
      playerId: src.playerId || 'sample-user',
      vx: pickNum(src.vx, 12.5),
      vy: pickNum(src.vy, -2.3),
      x: pickNum(src.x, 100),
      y: pickNum(src.y, 300),
      power: pickNum(src.power, 40),
      color: src.color || '#3B82F6',
      wind,
      ts: admin.firestore.FieldValue.serverTimestamp()
    };

    const docRef = await admin.firestore().collection('archery_shots').add(sample);
    res.status(200).json({ id: docRef.id, sample });
  } catch (err) {
    console.error('Seed failed', err);
    res.status(500).send({ error: String(err) });
  }
});

// Protected HTTP helper to backfill missing `name` fields on `archery_scores`.
// Supply either `BACKFILL_KEY` env or set `functions.config().backfill.key`.
exports.backfillNames = functions.https.onRequest(async (req, res) => {
  const key = (functions.config() && functions.config().backfill && functions.config().backfill.key) || process.env.BACKFILL_KEY || null;
  const supplied = (req.query && req.query.key) || req.headers['x-backfill-key'] || (req.get && req.get('x-backfill-key')) || null;

  if (key) {
    if (!supplied || supplied !== key) {
      res.status(403).send('Forbidden - missing/incorrect backfill key');
      return;
    }
  } else {
    console.warn('No backfill key configured; accepting backfill requests (dev)');
  }

  try {
    const scoresSnap = await admin.firestore().collection('archery_scores').get();
    let updated = 0;
    for (const sdoc of scoresSnap.docs) {
      const data = sdoc.data();
      if (!data.name) {
        const uid = sdoc.id;
        const userSnap = await admin.firestore().doc(`users/${uid}`).get();
        const name = userSnap.exists ? (userSnap.data().displayName || userSnap.data().nickname || uid) : uid;
        await admin.firestore().collection('archery_scores').doc(uid).update({ name });
        updated++;
      }
    }
    res.status(200).json({ updated });
  } catch (err) {
    console.error('Backfill failed', err);
    res.status(500).send({ error: String(err) });
  }
});