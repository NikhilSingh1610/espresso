Deploy the function:

1. cd functions
2. npm install
3. Set a secret key for seeding (optional but recommended):
   - firebase functions:config:set seed.key="YOUR_SECRET"
   - (or set env var SEED_KEY locally for tests)
4. firebase deploy --only functions:verifyShot,functions:seedShot

Seeding a sample shot (after deploy):
- HTTP POST to your function URL (from the deploy output) with query param ?key=YOUR_SECRET, or header x-seed-key: YOUR_SECRET.
- Example curl: curl -X POST "https://us-central1-YOUR_PROJECT.cloudfunctions.net/seedShot?key=YOUR_SECRET" -H "Content-Type: application/json" -d '{"playerId":"seed-user"}'

Notes:
- The function runs as admin and writes to `archery_scores` after verifying shots. To make it authoritative, ensure `archery_scores` is write-protected in Firestore rules (sample rules already provided).
- For local testing use the Firebase Emulator: run `firebase emulators:start --only functions,firestore` and then use the functions shell or curl to the local endpoint.
