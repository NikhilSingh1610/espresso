#!/usr/bin/env node
// Usage: node create_custom_token.js <UID> <SERVICE_ACCOUNT_JSON_PATH>
// Example: node create_custom_token.js my-admin-uid ./serviceAccountKey.json

const fs = require('fs');
const path = require('path');

async function main() {
  const [,, uid, saPath] = process.argv;
  if (!uid || !saPath) {
    console.error('Usage: node create_custom_token.js <UID> <SERVICE_ACCOUNT_JSON_PATH>');
    process.exit(1);
  }

  const saFullPath = path.resolve(saPath);
  if (!fs.existsSync(saFullPath)) {
    console.error('Service account file not found at', saFullPath);
    process.exit(1);
  }

  const admin = require('firebase-admin');
  const serviceAccount = require(saFullPath);

  try {
    admin.initializeApp({ credential: admin.credential.cert(serviceAccount) });
  } catch (e) {
    // ignore if already initialized in same process
  }

  try {
    const token = await admin.auth().createCustomToken(uid);
    console.log('CUSTOM_TOKEN=' + token);
    console.log('\nCopy the token value (everything after CUSTOM_TOKEN=) and paste it into the app Admin login form.');
  } catch (err) {
    console.error('Failed to create custom token:', err);
    process.exit(1);
  }
}

main();
