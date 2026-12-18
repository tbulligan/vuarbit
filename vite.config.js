import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { defineConfig } from 'vite';

// shortcut: self-signed dev cert via openssl for LAN WebXR testing; upgrade to mkcert if browser trust prompt becomes annoying
function loadOrCreateDevHttps() {
  const certDir = path.resolve('.certs');
  const keyPath = path.join(certDir, 'dev-key.pem');
  const certPath = path.join(certDir, 'dev-cert.pem');
  if (!fs.existsSync(keyPath) || !fs.existsSync(certPath)) {
    fs.mkdirSync(certDir, { recursive: true });
    const sans = new Set(['DNS:localhost', 'IP:127.0.0.1']);
    for (const entries of Object.values(os.networkInterfaces())) {
      for (const entry of entries || []) {
        if (entry && entry.family === 'IPv4' && !entry.internal && entry.address) {
          sans.add(`IP:${entry.address}`);
        }
      }
    }
    execFileSync(
      'openssl',
      [
        'req',
        '-x509',
        '-newkey',
        'rsa:2048',
        '-nodes',
        '-sha256',
        '-days',
        '365',
        '-keyout',
        keyPath,
        '-out',
        certPath,
        '-subj',
        '/CN=vuarbit.local',
        '-addext',
        `subjectAltName=${[...sans].join(',')}`,
      ],
      { stdio: 'ignore' }
    );
  }
  return {
    key: fs.readFileSync(keyPath),
    cert: fs.readFileSync(certPath),
  };
}

const useHttps = process.env.VUARBIT_HTTPS === '1';

export default defineConfig({
  base: './',
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/three')) return 'three';
        },
      },
    },
  },
  server: useHttps
    ? { host: true, https: loadOrCreateDevHttps() }
    : { host: '127.0.0.1' },
  preview: {
    host: '127.0.0.1',
  },
});
