import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import QRCode from 'qrcode';

export interface NetworkEndpoint {
  label: string;
  ip: string;
  httpUrl: string;
  httpsUrl: string;
  httpQrDataUrl: string;
  httpsQrDataUrl: string;
}

export function getLanIPv4Addresses(): Array<{ name: string; ip: string }> {
  const interfaces = os.networkInterfaces();
  const results: Array<{ name: string; ip: string }> = [];

  for (const [name, addrs] of Object.entries(interfaces)) {
    if (!addrs) continue;
    for (const addr of addrs) {
      if (addr.family === 'IPv4' && !addr.internal) {
        results.push({ name, ip: addr.address });
      }
    }
  }
  return results;
}

export async function getNetworkEndpoints(httpPort: number, httpsPort: number): Promise<NetworkEndpoint[]> {
  const ips = getLanIPv4Addresses();
  const endpoints: NetworkEndpoint[] = [];

  for (const item of ips) {
    const httpUrl = `http://${item.ip}:${httpPort}`;
    const httpsUrl = `https://${item.ip}:${httpsPort}`;
    const [httpQrDataUrl, httpsQrDataUrl] = await Promise.all([
      QRCode.toDataURL(httpUrl, { width: 220, margin: 1 }),
      QRCode.toDataURL(httpsUrl, { width: 220, margin: 1 }),
    ]);
    endpoints.push({
      label: item.name,
      ip: item.ip,
      httpUrl,
      httpsUrl,
      httpQrDataUrl,
      httpsQrDataUrl,
    });
  }

  return endpoints;
}

export function ensureLocalHttpsCert(): { key: Buffer; cert: Buffer } | null {
  const certDir = path.resolve(process.cwd(), 'data', 'certs');
  const keyPath = path.join(certDir, 'key.pem');
  const certPath = path.join(certDir, 'cert.pem');
  const confPath = path.join(certDir, 'openssl.cnf');

  if (!fs.existsSync(certDir)) {
    fs.mkdirSync(certDir, { recursive: true });
  }

  // Always regenerate if missing so SANs match current LAN IPs
  if (!fs.existsSync(keyPath) || !fs.existsSync(certPath)) {
    const ips = getLanIPv4Addresses().map((i) => i.ip);
    const altNames = ['DNS:localhost', 'IP:127.0.0.1', ...ips.map((ip) => `IP:${ip}`)].join(', ');

    const conf = `[req]
default_bits = 2048
prompt = no
default_md = sha256
x509_extensions = v3_req
distinguished_name = dn

[dn]
CN = Racepack-Collection-Local

[v3_req]
subjectAltName = ${altNames}
`;
    fs.writeFileSync(confPath, conf, 'utf-8');

    try {
      execFileSync(
        'openssl',
        [
          'req',
          '-x509',
          '-nodes',
          '-days',
          '365',
          '-newkey',
          'rsa:2048',
          '-keyout',
          keyPath,
          '-out',
          certPath,
          '-config',
          confPath,
        ],
        { stdio: 'ignore' }
      );
    } catch {
      return null;
    }
  }

  try {
    return {
      key: fs.readFileSync(keyPath),
      cert: fs.readFileSync(certPath),
    };
  } catch {
    return null;
  }
}
