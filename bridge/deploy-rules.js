// Publishes ../firestore.rules with the service account, no Firebase CLI login needed.
import { applicationDefault, initializeApp } from 'firebase-admin/app';
import { getSecurityRules } from 'firebase-admin/security-rules';
import { readFileSync } from 'node:fs';

initializeApp({ credential: applicationDefault() });
const src = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
const rs = await getSecurityRules().releaseFirestoreRulesetFromSource(src);
console.log('Firestore rules released:', rs.name);
