#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

// Local packaging and manually dispatched checks never authorize a submission.
const version = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;
const expectedDigest = process.env.CWS_VERIFIED_SHA256;
if (process.env.GITHUB_ACTIONS !== 'true' || process.env.GITHUB_EVENT_NAME !== 'push' ||
    process.env.GITHUB_REPOSITORY?.toLowerCase() !== 'h1b0b0/kyara-manager' ||
    process.env.GITHUB_REF !== `refs/tags/v${version}`) {
  console.error('Publication réservée au tag validé par le contrôle de release.');
  process.exit(1);
}
if (!/^[a-f0-9]{64}$/.test(expectedDigest || '')) {
  console.error('Empreinte SHA-256 du paquet testé absente ou invalide.');
  process.exit(1);
}

const zipPath = process.argv[2] || 'dist/kyara-manager-cws.zip';
const extensionId = process.env.CHROME_EXTENSION_ID;
const clientId = process.env.CHROME_CLIENT_ID;
const clientSecret = process.env.CHROME_CLIENT_SECRET;
const refreshToken = process.env.CHROME_REFRESH_TOKEN;

const resolvedZip = path.resolve(zipPath);
if (!fs.existsSync(resolvedZip)) {
  console.error(`❌ Fichier introuvable : ${resolvedZip}`);
  process.exit(1);
}

// Upload the very same bytes checked here, even if the file changes later.
const zipBuffer = fs.readFileSync(resolvedZip);
if (createHash('sha256').update(zipBuffer).digest('hex') !== expectedDigest) {
  console.error('Le ZIP ne correspond pas au paquet vérifié.');
  process.exit(1);
}

if (!extensionId || !clientId || !clientSecret || !refreshToken) {
  console.error('❌ Variables CWS manquantes (CHROME_EXTENSION_ID, CHROME_CLIENT_ID, CHROME_CLIENT_SECRET, CHROME_REFRESH_TOKEN).');
  process.exit(1);
}

// The published Store listing is public. Do not send this ZIP to another item.
if (extensionId !== 'bjdcdckihiofnfinlolilcaakbpkomcf') {
  console.error('Identifiant Chrome Web Store différent de la fiche Kyara Manager.');
  process.exit(1);
}

async function getAccessToken() {
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: 'refresh_token'
    }).toString()
  });
  const text = await res.text();
  let data;
  try { data = JSON.parse(text); } catch { data = { raw: text }; }
  if (!res.ok || !data.access_token) {
    console.error(`❌ Échec OAuth Google (HTTP ${res.status}) :`, JSON.stringify(data, null, 2));
    process.exit(1);
  }
  return data.access_token;
}

async function uploadPackage(token) {
  const url = `https://www.googleapis.com/upload/chromewebstore/v1.1/items/${encodeURIComponent(extensionId)}`;
  const res = await fetch(url, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${token}`,
      'x-goog-api-version': '2',
      'Content-Type': 'application/zip'
    },
    body: zipBuffer
  });
  const text = await res.text();
  let data;
  try { data = JSON.parse(text); } catch { data = { raw: text }; }
  console.log(`📦 Réponse Upload CWS (HTTP ${res.status}) :`, JSON.stringify(data, null, 2));
  if (!res.ok || data.uploadState !== 'SUCCESS') {
    const itemErrors = Array.isArray(data?.itemError) ? data.itemError : [];
    const isPendingReview = itemErrors.some((e) =>
      /in review|pending review|en cours d'examen|PKG_INVALID_UPDATE/i.test(`${e?.error_code || ''} ${e?.error_detail || ''}`)
    );
    if (isPendingReview) {
      console.warn('Vérifie le statut de la version déjà soumise dans le tableau de bord Chrome Web Store.');
    }
    process.exit(1);
  }
  return data;
}

async function publishPackage(token) {
  const url = `https://www.googleapis.com/chromewebstore/v1.1/items/${encodeURIComponent(extensionId)}/publish`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'x-goog-api-version': '2',
      'Content-Length': '0'
    }
  });
  const text = await res.text();
  let data;
  try { data = JSON.parse(text); } catch { data = { raw: text }; }
  console.log(`🚀 Réponse Publish CWS (HTTP ${res.status}) :`, JSON.stringify(data, null, 2));
  if (!res.ok) {
    console.error('❌ Échec de la publication sur le Chrome Web Store. Le brouillon est bien uploadé sur le dashboard CWS.');
    process.exit(1);
  }
  return data;
}

(async () => {
  console.log('🔑 Authentification OAuth Chrome Web Store…');
  const token = await getAccessToken();
  console.log(`📤 Upload de ${path.basename(resolvedZip)} vers le Chrome Web Store…`);
  await uploadPackage(token);
  console.log('🚀 Soumission pour publication (publish)…');
  await publishPackage(token);
  console.log('✅ Extension uploadée et soumise avec succès sur le Chrome Web Store !');
})().catch((err) => {
  console.error('❌ Erreur inattendue CWS :', err);
  process.exit(1);
});
