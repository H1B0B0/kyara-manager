#!/usr/bin/env node
// Offline publisher approval for the exact ZIP. No private key or store credentials.
import { createHash, createPublicKey, verify } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

function decode(name, env) {
  const value = env[name] ?? '';
  const decoded = Buffer.from(value, 'base64');
  if (!decoded.length || decoded.toString('base64') !== value) throw new Error('Missing or invalid ' + name);
  return decoded;
}

export function requireSignedPackage(bytes, env = process.env) {
  const signature = decode('CWS_ZIP_SIGNATURE_BASE64', env);
  if (signature.length !== 64) throw new Error('Expected an Ed25519 signature');
  const pin = env.CWS_SIGNER_SHA256;
  if (!/^[a-f0-9]{64}$/i.test(pin ?? '')) throw new Error('Missing or invalid CWS_SIGNER_SHA256');
  const spki = decode('CWS_SIGNER_SPKI_BASE64', env);
  if (createHash('sha256').update(spki).digest('hex') !== pin.toLowerCase()) {
    throw new Error('Unexpected CWS signer');
  }
  const signer = createPublicKey({ format: 'der', type: 'spki', key: spki });
  if (signer.asymmetricKeyType !== 'ed25519' || !verify(null, bytes, signer, signature)) {
    throw new Error('CWS ZIP signature rejected');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  requireSignedPackage(readFileSync(process.argv[2]));
  console.log('Verified publisher signature on the CWS ZIP');
}
