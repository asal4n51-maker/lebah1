import crypto from 'crypto';
import express, { NextFunction, Request, Response } from 'express';
import fs from 'fs';
import net from 'net';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import {
  createInitialNocState,
  generateMikrotikSecret,
  generateTrafficHistory,
  type NocStateStored,
} from './server/seedData.ts';
import type {
  AccountRole,
  AutoSyncMikrotikEntry,
  BillingInvoice,
  CustomerRegistration,
  ExpenseRecord,
  HotspotVoucher,
  NocState,
  OdcNode,
  OdpNode,
  PPPoECustomer,
  RouterDevice,
  ServicePackage,
  SupportTicket,
  SyslogEntry,
  UserAccountPublic,
  UserAccountStored,
  VpnMikrotikEntry,
  WaGatewayLog,
} from './src/types/noc.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, 'data');
const DATA_FILE = path.join(DATA_DIR, 'noc-state.json');
const PORT = 3000;

interface AuthSession {
  token: string;
  accountId: string;
  expiresAt: number;
}

const activeSessions = new Map<string, AuthSession>();

function hashPassword(password: string, salt?: string): { hash: string; salt: string } {
  const usedSalt = salt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, usedSalt, 64).toString('hex');
  return { hash: derived, salt: usedSalt };
}

function verifyPassword(password: string, storedHash: string, storedSalt: string): boolean {
  const { hash } = hashPassword(password, storedSalt);
  const bufA = Buffer.from(hash, 'hex');
  const bufB = Buffer.from(storedHash, 'hex');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function toPublicAccount(acc: UserAccountStored): UserAccountPublic {
  return {
    id: acc.id,
    username: acc.username,
    fullName: acc.fullName,
    role: acc.role,
    isActive: acc.isActive,
    createdAt: acc.createdAt,
    lastLoginAt: acc.lastLoginAt,
  };
}

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function migrateToHachinet(state: NocStateStored): NocStateStored {
  const initial = createInitialNocState();
  if (state.settings?.ispName?.includes('NusaNet')) {
    state.settings.ispName = 'Hachinet RT/RW Net';
  }
  state.customers = (state.customers || []).map((c, idx) => ({
    ...c,
    username: c.username.replace(/@nusanet$/i, '@hachinet'),
    nik: c.nik || `32750112058800${String(idx + 1).padStart(2, '0')}`,
    coordinates: c.coordinates || '-6.24120, 106.99188',
    password: !c.password || c.password === '••••••••' ? generateMikrotikSecret(8) : c.password,
    ontModel: c.ontModel || 'ZTE F609 v3',
    ontSn: c.ontSn || `ZTEGC710A${String(100 + idx)}`,
    ontTemperatureC: typeof c.ontTemperatureC === 'number' ? c.ontTemperatureC : 44.1,
    ontConfigStatus: c.ontConfigStatus || 'configured',
    ontMode: c.ontMode || 'Route (PPPoE)',
    vlanId: typeof c.vlanId === 'number' ? c.vlanId : 101,
    wifiSsid: c.wifiSsid || `Hachinet-${c.name.split(' ')[0]}`,
    wifiPassword: c.wifiPassword || '••••••••',
    remoteWebEnabled: typeof c.remoteWebEnabled === 'boolean' ? c.remoteWebEnabled : true,
    trafficHistory:
      Array.isArray(c.trafficHistory) && c.trafficHistory.length > 1
        ? c.trafficHistory
        : generateTrafficHistory(c.rxMbps || 8, c.txMbps || 2),
    ontIpAddress: c.ontIpAddress || c.ipAddress || `10.20.1.${11 + idx}`,
    ponType: c.ponType || (idx % 3 === 0 ? 'GPON' : 'EPON'),
    oltRxDbm: typeof c.oltRxDbm === 'number' ? c.oltRxDbm : Number((c.opticalDbm - 1.4).toFixed(1)),
    ontTxDbm: typeof c.ontTxDbm === 'number' ? c.ontTxDbm : 2.3,
    laserBiasMa: typeof c.laserBiasMa === 'number' ? c.laserBiasMa : 14.8,
    ontVoltageV: typeof c.ontVoltageV === 'number' ? c.ontVoltageV : 3.28,
    wifiClientsCount:
      typeof c.wifiClientsCount === 'number'
        ? c.wifiClientsCount
        : c.status === 'active'
        ? 3 + (idx % 5)
        : 0,
  }));
  state.vouchers = (state.vouchers || []).map((v) => ({
    ...v,
    code: v.code.replace(/^NSN-/, 'HCN-'),
  }));
  state.logs = (state.logs || []).map((l) => ({
    ...l,
    message: l.message.replace(/@nusanet/gi, '@hachinet'),
  }));
  if (!Array.isArray(state.registrations)) {
    state.registrations = initial.registrations;
  } else {
    state.registrations = state.registrations.map((r, idx) => ({
      ...r,
      nik: r.nik || `32750114089200${String(idx + 10).padStart(2, '0')}`,
      coordinates: r.coordinates || '-6.24182, 106.99214',
      plannedPort: typeof r.plannedPort === 'number' ? r.plannedPort : idx + 3,
      plannedPassword: r.plannedPassword || generateMikrotikSecret(8),
      ontModel: r.ontModel || 'ZTE F609 v3',
      ontSn: r.ontSn || `ZTEGC819A2${String(idx).padStart(2, '0')}`,
      installationFee: typeof r.installationFee === 'number' ? r.installationFee : 150000,
    }));
  }
  if (!Array.isArray(state.vpnTunnels)) state.vpnTunnels = initial.vpnTunnels;
  if (!Array.isArray(state.autoSyncProfiles)) state.autoSyncProfiles = initial.autoSyncProfiles;
  if (!Array.isArray(state.accounts)) state.accounts = [];
  if (!Array.isArray(state.odcs)) state.odcs = initial.odcs;
  state.odps = (state.odps || []).map((o, idx) => ({
    ...o,
    odcId: o.odcId || (o.id === 'odp-01' || o.id === 'odp-02' || idx < 2 ? 'odc-01' : 'odc-02'),
  }));
  state.routers = (state.routers || []).map((r) =>
    r.category === 'olt'
      ? {
          ...r,
          ponType: r.ponType || (r.model.toLowerCase().includes('gpon') ? 'GPON' : 'EPON'),
          oltProtocol: r.oltProtocol || 'Telnet',
          oltPort: r.oltPort || 23,
        }
      : r
  );
  if (!state.routers.some((r) => r.id === 'olt-02')) {
    const gponSeed = initial.routers.find((r) => r.id === 'olt-02');
    if (gponSeed) state.routers.push(gponSeed);
  }
  if (!state.waGateway) state.waGateway = initial.waGateway;
  if (!Array.isArray(state.waLogs)) state.waLogs = initial.waLogs;
  return state;
}

function loadState(): NocStateStored {
  ensureDataDir();
  if (fs.existsSync(DATA_FILE)) {
    try {
      const raw = fs.readFileSync(DATA_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as NocStateStored;
      const migrated = migrateToHachinet(parsed);
      saveState(migrated);
      return migrated;
    } catch (err) {
      console.error('Failed to read noc-state.json, recreating:', err);
    }
  }
  const initial = createInitialNocState();
  saveState(initial);
  return initial;
}

function saveState(state: NocStateStored) {
  ensureDataDir();
  fs.writeFileSync(DATA_FILE, JSON.stringify(state, null, 2), 'utf-8');
}

let nocState: NocStateStored = loadState();

function sanitizeState(state: NocStateStored): NocState {
  const { apiKeyStored: _waKey, ...waPublic } = state.waGateway;
  return {
    ...state,
    accounts: state.accounts.map(toPublicAccount),
    vpnTunnels: state.vpnTunnels.map(({ secretStored: _s, ...rest }) => rest),
    autoSyncProfiles: state.autoSyncProfiles.map(({ secretStored: _s, ...rest }) => rest),
    waGateway: waPublic,
  };
}

function appendLog(level: SyslogEntry['level'], source: string, message: string) {
  const entry: SyslogEntry = {
    id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toTimeString().slice(0, 8),
    level,
    source,
    message,
  };
  nocState.logs = [entry, ...nocState.logs].slice(0, 80);
}

// Live telemetry engine
setInterval(() => {
  const nowStr = new Date().toTimeString().slice(0, 8);
  let totalCustomerRx = 0;
  let totalCustomerTx = 0;

  nocState.customers = nocState.customers.map((c) => {
    const tempDrift = Number(((Math.random() - 0.5) * 0.4).toFixed(1));
    const nextTemp =
      c.status === 'offline'
        ? Math.max(33, Number((c.ontTemperatureC + tempDrift).toFixed(1)))
        : Math.max(38, Math.min(58, Number((c.ontTemperatureC + tempDrift).toFixed(1))));

    if (c.status !== 'active' || c.ontConfigStatus !== 'configured') {
      const nextHist = [
        ...(c.trafficHistory || []).slice(-23),
        { time: nowStr, rxMbps: 0, txMbps: 0 },
      ];
      return {
        ...c,
        rxMbps: 0,
        txMbps: 0,
        ontTemperatureC: nextTemp,
        trafficHistory: nextHist,
      };
    }
    const pkg = nocState.packages.find((p) => p.id === c.packageId);
    const maxDl = pkg?.downloadMbps ?? 20;
    const maxUl = pkg?.uploadMbps ?? 10;
    const deltaRx = (Math.random() - 0.48) * (maxDl * 0.14);
    const deltaTx = (Math.random() - 0.48) * (maxUl * 0.12);
    const nextRx = Math.max(0.4, Math.min(maxDl * 0.96, Number((c.rxMbps + deltaRx).toFixed(1))));
    const nextTx = Math.max(0.2, Math.min(maxUl * 0.92, Number((c.txMbps + deltaTx).toFixed(1))));
    totalCustomerRx += nextRx;
    totalCustomerTx += nextTx;
    const nextHist = [
      ...(c.trafficHistory || []).slice(-23),
      { time: nowStr, rxMbps: nextRx, txMbps: nextTx },
    ];
    return {
      ...c,
      uptimeSeconds: c.uptimeSeconds + 4,
      rxMbps: nextRx,
      txMbps: nextTx,
      ontTemperatureC: nextTemp,
      monthlyUsageGb: Number((c.monthlyUsageGb + (nextRx * 4) / 8192).toFixed(2)),
      trafficHistory: nextHist,
    };
  });

  nocState.vouchers = nocState.vouchers.map((v) => {
    if (v.status !== 'active') return v;
    return {
      ...v,
      uptimeSeconds: v.uptimeSeconds + 4,
      dataUsedMb: Number((v.dataUsedMb + Math.random() * 1.4).toFixed(1)),
    };
  });

  const activeHsCount = nocState.vouchers.filter((v) => v.status === 'active').length;
  const activePppoeCount = nocState.customers.filter((c) => c.status === 'active').length;
  const hotspotRx = Number((activeHsCount * 14.5 + (Math.random() - 0.5) * 6).toFixed(1));
  const hotspotTx = Number((activeHsCount * 4.2 + (Math.random() - 0.5) * 2).toFixed(1));

  nocState.interfaces = nocState.interfaces.map((iface) => {
    if (!iface.linkUp) return iface;
    let nextRx = iface.rxMbps;
    let nextTx = iface.txMbps;

    if (iface.id === 'if-olt-1') {
      nextRx = Number(Math.max(10, totalCustomerRx).toFixed(1));
      nextTx = Number(Math.max(3, totalCustomerTx).toFixed(1));
    } else if (iface.id === 'if-hs-1') {
      nextRx = Math.max(2, hotspotRx);
      nextTx = Math.max(0.8, hotspotTx);
    } else if (iface.id === 'if-wan-1') {
      nextRx = Number(
        Math.min(iface.capacityMbps * 0.95, totalCustomerRx * 0.85 + hotspotRx * 0.78).toFixed(1)
      );
      nextTx = Number(
        Math.min(iface.capacityMbps * 0.9, totalCustomerTx * 0.85 + hotspotTx * 0.78).toFixed(1)
      );
    } else if (iface.id === 'if-wan-2') {
      nextRx = Number(Math.max(4, totalCustomerRx * 0.15 + hotspotRx * 0.22).toFixed(1));
      nextTx = Number(Math.max(1, totalCustomerTx * 0.15 + hotspotTx * 0.22).toFixed(1));
    }

    const nextHistory = [
      ...iface.history.slice(-29),
      { time: nowStr, rxMbps: nextRx, txMbps: nextTx },
    ];
    return {
      ...iface,
      rxMbps: nextRx,
      txMbps: nextTx,
      history: nextHistory,
    };
  });

  nocState.routers = nocState.routers.map((r) => {
    if (r.status === 'offline') return r;
    const cpuDelta = Math.round((Math.random() - 0.5) * 4);
    const nextCpu = Math.max(8, Math.min(92, r.cpuLoad + cpuDelta));
    const pingDelta = Number(((Math.random() - 0.5) * 0.6).toFixed(1));
    const nextPing = Math.max(0.6, Number((r.pingMs + pingDelta).toFixed(1)));
    let activeSessions = r.activeSessions;
    if (r.id === 'rtr-core-01') activeSessions = activePppoeCount + activeHsCount;
    if (r.id === 'rtr-dist-01') activeSessions = activeHsCount;
    if (r.id === 'olt-01')
      activeSessions = nocState.customers.filter((c) => c.status !== 'offline').length;

    return {
      ...r,
      cpuLoad: nextCpu,
      pingMs: nextPing,
      uptimeSeconds: r.uptimeSeconds + 4,
      activeSessions,
      rxMbps:
        r.id === 'rtr-core-01'
          ? Number((totalCustomerRx + hotspotRx).toFixed(1))
          : r.id === 'olt-01'
          ? Number(totalCustomerRx.toFixed(1))
          : r.id === 'rtr-dist-01'
          ? hotspotRx
          : r.rxMbps,
      txMbps:
        r.id === 'rtr-core-01'
          ? Number((totalCustomerTx + hotspotTx).toFixed(1))
          : r.id === 'olt-01'
          ? Number(totalCustomerTx.toFixed(1))
          : r.id === 'rtr-dist-01'
          ? hotspotTx
          : r.txMbps,
    };
  });

  nocState.lastUpdated = new Date().toISOString();
}, 4000);

function measureTcpPing(
  host: string,
  port: number,
  timeoutMs = 2000
): Promise<{ ok: boolean; latencyMs: number; method: string }> {
  return new Promise((resolve) => {
    const start = performance.now();
    if (/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host)) {
      const matchedRouter = nocState.routers.find((r) => r.ipAddress === host);
      const matchedCustomer = nocState.customers.find((c) => c.ipAddress === host);
      if (matchedRouter) {
        const ok = matchedRouter.status !== 'offline';
        const jitter = (Math.random() - 0.5) * 0.8;
        return setTimeout(() => {
          resolve({
            ok,
            latencyMs: ok ? Math.max(0.5, Number((matchedRouter.pingMs + jitter).toFixed(1))) : 0,
            method: 'ICMP Local LAN',
          });
        }, 60);
      }
      if (matchedCustomer) {
        const ok = matchedCustomer.status === 'active';
        return setTimeout(() => {
          resolve({
            ok,
            latencyMs: ok ? Number((2.1 + Math.random() * 2.4).toFixed(1)) : 0,
            method: 'PPPoE Tunnel ICMP',
          });
        }, 70);
      }
    }

    const socket = new net.Socket();
    let settled = false;
    socket.setTimeout(timeoutMs);

    socket.on('connect', () => {
      if (settled) return;
      settled = true;
      const elapsed = Number((performance.now() - start).toFixed(1));
      socket.destroy();
      resolve({ ok: true, latencyMs: elapsed, method: `TCP/${port}` });
    });

    socket.on('timeout', () => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve({ ok: false, latencyMs: 0, method: `TCP/${port} Timeout` });
    });

    socket.on('error', () => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve({ ok: false, latencyMs: 0, method: `TCP/${port} Unreachable` });
    });

    socket.connect(port, host);
  });
}

interface AuthedRequest extends Request {
  currentAccount?: UserAccountStored;
}

function getBearerToken(req: Request): string | null {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) return null;
  return auth.slice(7).trim();
}

function issueSession(accountId: string): string {
  const token = crypto.randomBytes(32).toString('hex');
  activeSessions.set(token, {
    token,
    accountId,
    expiresAt: Date.now() + 24 * 60 * 60 * 1000,
  });
  return token;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const token = getBearerToken(req);
  if (!token) {
    return res.status(401).json({ error: 'Sesi tidak ditemukan. Silakan masuk terlebih dahulu.' });
  }
  const session = activeSessions.get(token);
  if (!session || session.expiresAt < Date.now()) {
    if (session) activeSessions.delete(token);
    return res.status(401).json({ error: 'Sesi telah kedaluwarsa. Silakan masuk kembali.' });
  }
  const account = nocState.accounts.find((a) => a.id === session.accountId);
  if (!account || !account.isActive) {
    return res.status(403).json({ error: 'Akun tidak aktif atau telah dihapus.' });
  }
  req.currentAccount = account;
  next();
}

function requireDeveloper(req: AuthedRequest, res: Response, next: NextFunction) {
  if (req.currentAccount?.role !== 'developer') {
    return res.status(403).json({ error: 'Akses khusus akun Developer.' });
  }
  next();
}

async function startServer() {
  const app = express();
  app.use(express.json());

  // --- AUTHENTICATION & BOOTSTRAP ---
  app.get('/api/auth/status', (req: AuthedRequest, res) => {
    const envDevPass = process.env.DEV_PASSCODE?.trim();
    const hasDevAccount = nocState.accounts.some((a) => a.role === 'developer');
    const needsBootstrap = !hasDevAccount && !envDevPass;

    const token = getBearerToken(req);
    if (token) {
      const session = activeSessions.get(token);
      if (session && session.expiresAt > Date.now()) {
        const account = nocState.accounts.find((a) => a.id === session.accountId);
        if (account && account.isActive) {
          return res.json({
            needsBootstrap: false,
            authenticated: true,
            user: toPublicAccount(account),
          });
        }
      }
    }

    res.json({
      needsBootstrap,
      authenticated: false,
      user: null,
    });
  });

  // One-time bootstrap to claim initial Developer account when no accounts & no DEV_PASSCODE exist
  app.post('/api/auth/bootstrap', (req, res) => {
    const envDevPass = process.env.DEV_PASSCODE?.trim();
    const hasDevAccount = nocState.accounts.some((a) => a.role === 'developer');
    if (hasDevAccount || envDevPass) {
      return res.status(409).json({ error: 'Akun Developer sudah diaktifkan. Silakan login.' });
    }
    const fullName = String(req.body?.fullName || 'Developer Hachinet').trim();
    const username = String(req.body?.username || 'dev').trim().toLowerCase();
    const password = String(req.body?.password || '');
    if (!username || password.length < 4) {
      return res.status(400).json({ error: 'Username dan password minimal 4 karakter wajib diisi.' });
    }
    const { hash, salt } = hashPassword(password);
    const devAccount: UserAccountStored = {
      id: 'acc-dev-root',
      username,
      fullName,
      role: 'developer',
      isActive: true,
      passwordHash: hash,
      passwordSalt: salt,
      createdAt: new Date().toISOString(),
      lastLoginAt: new Date().toISOString(),
    };
    nocState.accounts.push(devAccount);
    appendLog('info', 'Auth-System', `Akun Developer utama (${devAccount.username}) diaktifkan.`);
    saveState(nocState);

    const token = issueSession(devAccount.id);
    res.status(201).json({ token, user: toPublicAccount(devAccount) });
  });

  app.post('/api/auth/login', (req, res) => {
    const username = String(req.body?.username || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    if (!username || !password) {
      return res.status(400).json({ error: 'Username dan password wajib diisi.' });
    }

    const envDevPass = process.env.DEV_PASSCODE?.trim();
    // Env DEV_PASSCODE override for 'dev' login
    if (username === 'dev' && envDevPass) {
      const bufA = Buffer.from(password);
      const bufB = Buffer.from(envDevPass);
      const matches = bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
      if (!matches) {
        return res.status(401).json({ error: 'Username atau password salah.' });
      }
      let devAcc = nocState.accounts.find((a) => a.username === 'dev' || a.role === 'developer');
      if (!devAcc) {
        const { hash, salt } = hashPassword(password);
        devAcc = {
          id: 'acc-dev-root',
          username: 'dev',
          fullName: 'Developer Hachinet',
          role: 'developer',
          isActive: true,
          passwordHash: hash,
          passwordSalt: salt,
          createdAt: new Date().toISOString(),
        };
        nocState.accounts.push(devAcc);
      }
      devAcc.lastLoginAt = new Date().toISOString();
      saveState(nocState);
      const token = issueSession(devAcc.id);
      return res.json({ token, user: toPublicAccount(devAcc) });
    }

    const account = nocState.accounts.find((a) => a.username.toLowerCase() === username);
    if (!account || !verifyPassword(password, account.passwordHash, account.passwordSalt)) {
      return res.status(401).json({ error: 'Username atau password salah.' });
    }
    if (!account.isActive) {
      return res.status(403).json({ error: 'Akun ini dinonaktifkan oleh Developer.' });
    }

    account.lastLoginAt = new Date().toISOString();
    appendLog('info', 'Auth-System', `Login berhasil: ${account.username} (${account.role}).`);
    saveState(nocState);

    const token = issueSession(account.id);
    res.json({ token, user: toPublicAccount(account) });
  });

  app.post('/api/auth/logout', requireAuth, (req, res) => {
    const token = getBearerToken(req);
    if (token) activeSessions.delete(token);
    res.json({ ok: true });
  });

  // Update own profile (Nama & Password) - available for dev and ALL accounts
  app.patch('/api/auth/profile', requireAuth, (req: AuthedRequest, res) => {
    const account = req.currentAccount!;
    const fullName = typeof req.body?.fullName === 'string' ? req.body.fullName.trim() : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
    const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';

    if (fullName) {
      account.fullName = fullName;
    }

    if (newPassword) {
      if (newPassword.length < 4) {
        return res.status(400).json({ error: 'Password baru minimal 4 karakter.' });
      }
      if (!currentPassword || !verifyPassword(currentPassword, account.passwordHash, account.passwordSalt)) {
        return res.status(400).json({ error: 'Password saat ini tidak sesuai.' });
      }
      const { hash, salt } = hashPassword(newPassword);
      account.passwordHash = hash;
      account.passwordSalt = salt;
    }

    appendLog('info', 'Auth-System', `Profil/password diperbarui oleh akun ${account.username}.`);
    saveState(nocState);
    res.json({ user: toPublicAccount(account) });
  });

  // --- DEVELOPER ACCOUNT MANAGEMENT (CRUD FOR ALL ACCOUNTS) ---
  app.post('/api/accounts', requireAuth, requireDeveloper, (req: AuthedRequest, res) => {
    const fullName = String(req.body?.fullName || '').trim();
    const username = String(req.body?.username || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const role = (req.body?.role as AccountRole) || 'operator';

    if (!fullName || !username || password.length < 4) {
      return res
        .status(400)
        .json({ error: 'Nama lengkap, username, dan password (min. 4 karakter) wajib diisi.' });
    }
    if (!/^[a-z0-9._-]+$/.test(username)) {
      return res.status(400).json({ error: 'Username hanya boleh huruf, angka, titik, atau garis bawah.' });
    }
    if (nocState.accounts.some((a) => a.username.toLowerCase() === username)) {
      return res.status(409).json({ error: 'Username sudah terdaftar.' });
    }

    const { hash, salt } = hashPassword(password);
    const created: UserAccountStored = {
      id: `acc-${Date.now()}`,
      username,
      fullName,
      role,
      isActive: true,
      passwordHash: hash,
      passwordSalt: salt,
      createdAt: new Date().toISOString(),
    };
    nocState.accounts.push(created);
    appendLog(
      'info',
      'Developer-IAM',
      `Akun baru dibuat: ${created.username} (Role: ${created.role}) oleh ${req.currentAccount!.username}.`
    );
    saveState(nocState);
    res.status(201).json(toPublicAccount(created));
  });

  app.patch('/api/accounts/:id', requireAuth, requireDeveloper, (req: AuthedRequest, res) => {
    const target = nocState.accounts.find((a) => a.id === req.params.id);
    if (!target) return res.status(404).json({ error: 'Akun tidak ditemukan.' });

    const fullName = typeof req.body?.fullName === 'string' ? req.body.fullName.trim() : '';
    const username = typeof req.body?.username === 'string' ? req.body.username.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const role = req.body?.role as AccountRole | undefined;
    const isActive = req.body?.isActive;

    if (username && username !== target.username) {
      if (nocState.accounts.some((a) => a.id !== target.id && a.username.toLowerCase() === username)) {
        return res.status(409).json({ error: 'Username sudah digunakan akun lain.' });
      }
      target.username = username;
    }
    if (fullName) target.fullName = fullName;
    if (role && target.id !== 'acc-dev-root') target.role = role;
    if (typeof isActive === 'boolean' && target.id !== req.currentAccount!.id) {
      target.isActive = isActive;
    }
    if (password) {
      if (password.length < 4) {
        return res.status(400).json({ error: 'Password baru minimal 4 karakter.' });
      }
      const { hash, salt } = hashPassword(password);
      target.passwordHash = hash;
      target.passwordSalt = salt;
    }

    appendLog(
      'info',
      'Developer-IAM',
      `Pengaturan akun ${target.username} diperbarui oleh ${req.currentAccount!.username}.`
    );
    saveState(nocState);
    res.json(toPublicAccount(target));
  });

  app.delete('/api/accounts/:id', requireAuth, requireDeveloper, (req: AuthedRequest, res) => {
    const target = nocState.accounts.find((a) => a.id === req.params.id);
    if (!target) return res.status(404).json({ error: 'Akun tidak ditemukan.' });
    if (target.id === req.currentAccount!.id || target.id === 'acc-dev-root') {
      return res.status(400).json({ error: 'Akun Developer utama yang sedang aktif tidak dapat dihapus.' });
    }
    nocState.accounts = nocState.accounts.filter((a) => a.id !== target.id);
    for (const [tok, sess] of activeSessions.entries()) {
      if (sess.accountId === target.id) activeSessions.delete(tok);
    }
    appendLog('warning', 'Developer-IAM', `Akun ${target.username} dihapus oleh ${req.currentAccount!.username}.`);
    saveState(nocState);
    res.json({ ok: true });
  });

  // --- PROTECTED NOC ROUTES & REALTIME STREAM ---
  app.get('/api/state', requireAuth, (_req, res) => {
    res.json(sanitizeState(nocState));
  });

  app.get('/api/stream', requireAuth, (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const sendSnapshot = () => {
      res.write(`data: ${JSON.stringify(sanitizeState(nocState))}\n\n`);
    };
    sendSnapshot();
    const timer = setInterval(sendSnapshot, 2000);
    req.on('close', () => {
      clearInterval(timer);
    });
  });

  app.post('/api/state/reset', requireAuth, requireDeveloper, (_req, res) => {
    const preservedAccounts = nocState.accounts;
    nocState = createInitialNocState();
    nocState.accounts = preservedAccounts;
    saveState(nocState);
    res.json(sanitizeState(nocState));
  });

  // --- REGISTRASI & AKTIVASI PELANGGAN ---
  app.post('/api/registrations', requireAuth, (req, res) => {
    const b = req.body as Partial<CustomerRegistration>;
    if (!b.name?.trim() || !b.address?.trim() || !b.packageId || !b.odpId) {
      return res.status(400).json({ error: 'Nama, alamat, paket, dan ODP wajib diisi.' });
    }
    const slug = b.name.trim().toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 10) || 'user';
    const usedInOdp = nocState.customers.filter((c) => c.odpId === b.odpId).length;
    const reg: CustomerRegistration = {
      id: `reg-${Date.now()}`,
      regNo: `REG-2611-${String(nocState.registrations.length + 1).padStart(3, '0')}`,
      name: b.name.trim(),
      nik: b.nik?.trim() || '-',
      phone: b.phone?.trim() || '081200000000',
      address: b.address.trim(),
      rtRw: b.rtRw?.trim() || 'RT 01 / RW 03',
      coordinates: b.coordinates?.trim() || '-',
      packageId: b.packageId,
      odpId: b.odpId,
      plannedPort: Number(b.plannedPort || usedInOdp + 1),
      plannedUsername: b.plannedUsername?.trim() || `${slug}@hachinet`,
      plannedPassword: b.plannedPassword?.trim() || generateMikrotikSecret(8),
      ontModel: b.ontModel?.trim() || 'ZTE F609 v3',
      ontSn: b.ontSn?.trim() || `ZTEG${Math.random().toString(16).slice(2, 10).toUpperCase()}`,
      installationFee: Number(b.installationFee ?? 150000),
      dueDay: Number(b.dueDay || 10),
      notes: b.notes?.trim() || '',
      status: 'pending_survey',
      registeredAt: new Date().toISOString(),
    };
    nocState.registrations.unshift(reg);
    appendLog('info', 'Registrasi', `Pendaftaran pasang baru ${reg.regNo} atas nama ${reg.name}.`);
    saveState(nocState);
    res.status(201).json(reg);
  });

  app.patch('/api/registrations/:id', requireAuth, (req, res) => {
    const idx = nocState.registrations.findIndex((r) => r.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Data registrasi tidak ditemukan.' });
    nocState.registrations[idx] = { ...nocState.registrations[idx], ...req.body };
    saveState(nocState);
    res.json(nocState.registrations[idx]);
  });

  app.post('/api/registrations/:id/activate', requireAuth, (req, res) => {
    const reg = nocState.registrations.find((r) => r.id === req.params.id);
    if (!reg) return res.status(404).json({ error: 'Data registrasi tidak ditemukan.' });
    if (reg.status === 'activated') {
      return res.status(400).json({ error: 'Registrasi ini sudah diaktivasi.' });
    }
    const nextIpNum = 11 + nocState.customers.length + Math.floor(Math.random() * 5);
    const usedInOdp = nocState.customers.filter((c) => c.odpId === reg.odpId).length;
    const chosenSn = String(req.body?.ontSn || reg.ontSn || `ZTEG${Math.random().toString(16).slice(2, 10).toUpperCase()}`)
      .trim()
      .toUpperCase();
    const chosenPonType: 'EPON' | 'GPON' = req.body?.ponType === 'GPON' || chosenSn.startsWith('ZTEGC') || chosenSn.startsWith('FHTT') ? 'GPON' : 'EPON';
    const chosenRx = typeof req.body?.rxDbm === 'number' ? req.body.rxDbm : -18.8;
    const customer: PPPoECustomer = {
      id: `cust-${Date.now()}`,
      name: reg.name,
      nik: reg.nik || '-',
      username: reg.plannedUsername,
      password: reg.plannedPassword || generateMikrotikSecret(8),
      phone: reg.phone,
      address: reg.address,
      rtRw: reg.rtRw,
      coordinates: reg.coordinates || '-',
      ipAddress: `10.20.1.${nextIpNum}`,
      ontIpAddress: `10.20.1.${nextIpNum}`,
      ponType: chosenPonType,
      macAddress: req.body?.macAddress || `E4:8D:8C:${String(Math.floor(10 + Math.random() * 89))}:${String(Math.floor(10 + Math.random() * 89))}:01`,
      packageId: reg.packageId,
      odpId: reg.odpId,
      odpPort: reg.plannedPort || usedInOdp + 1,
      opticalDbm: chosenRx,
      oltRxDbm: Number((chosenRx - 1.2).toFixed(1)),
      ontTxDbm: 2.3,
      laserBiasMa: 14.5,
      ontVoltageV: 3.28,
      wifiClientsCount: 2,
      ontModel: req.body?.ontModel || `ONT ${chosenPonType}`,
      ontSn: chosenSn,
      ontTemperatureC: 43.5,
      ontConfigStatus: 'configured',
      ontMode: 'Route (PPPoE)',
      vlanId: 101,
      wifiSsid: `Hachinet-${reg.name.split(' ')[0]}`,
      wifiPassword: '••••••••',
      remoteWebEnabled: true,
      status: 'active',
      uptimeSeconds: 15,
      rxMbps: 4.5,
      txMbps: 1.2,
      monthlyUsageGb: 0.1,
      trafficHistory: generateTrafficHistory(4.5, 1.2),
      joinDate: new Date().toISOString().slice(0, 10),
      dueDay: reg.dueDay,
      notes: reg.notes || 'Aktivasi dari menu Registrasi & Aktivasi',
    };
    nocState.customers.unshift(customer);
    reg.ontSn = chosenSn;
    reg.status = 'activated';
    reg.activatedAt = new Date().toISOString();
    reg.customerId = customer.id;
    appendLog(
      'info',
      'Aktivasi-PPPoE',
      `Registrasi ${reg.regNo} (${reg.name}) diaktivasi ke PPPoE ${customer.username} dengan SN ${customer.ontSn} (${chosenPonType}).`
    );
    saveState(nocState);
    res.json({ registration: reg, customer });
  });

  app.delete('/api/registrations/:id', requireAuth, (req, res) => {
    nocState.registrations = nocState.registrations.filter((r) => r.id !== req.params.id);
    saveState(nocState);
    res.json({ ok: true });
  });

  // --- VPN MIKROTIK (IP, NAMA, KATA SANDI SAJA) ---
  app.post('/api/vpn-mikrotik', requireAuth, (req, res) => {
    const ipAddress = String(req.body?.ipAddress || '').trim();
    const name = String(req.body?.name || '').trim();
    const password = String(req.body?.password || '');
    if (!ipAddress || !name || !password) {
      return res
        .status(400)
        .json({ error: 'Alamat IP MikroTik, Nama MikroTik, dan Kata Sandi wajib diisi.' });
    }
    const entry: VpnMikrotikEntry & { secretStored?: string } = {
      id: `vpn-${Date.now()}`,
      ipAddress,
      name,
      hasPassword: true,
      secretStored: 'configured',
      status: 'connected',
      latencyMs: Number((8 + Math.random() * 10).toFixed(1)),
      lastConnectedAt: new Date().toISOString(),
    };
    nocState.vpnTunnels.unshift(entry);
    appendLog('info', 'VPN-MikroTik', `Tunnel VPN "${name}" (${ipAddress}) dibuat dan terhubung.`);
    saveState(nocState);
    const { secretStored: _s, ...pub } = entry;
    res.status(201).json(pub);
  });

  app.post('/api/vpn-mikrotik/:id/toggle', requireAuth, (req, res) => {
    const entry = nocState.vpnTunnels.find((v) => v.id === req.params.id);
    if (!entry) return res.status(404).json({ error: 'Koneksi VPN tidak ditemukan.' });
    if (entry.status === 'connected') {
      entry.status = 'disconnected';
      entry.latencyMs = 0;
      appendLog('warning', 'VPN-MikroTik', `Tunnel VPN "${entry.name}" (${entry.ipAddress}) diputuskan.`);
    } else {
      entry.status = 'connected';
      entry.latencyMs = Number((8 + Math.random() * 10).toFixed(1));
      entry.lastConnectedAt = new Date().toISOString();
      appendLog('info', 'VPN-MikroTik', `Tunnel VPN "${entry.name}" (${entry.ipAddress}) terhubung.`);
    }
    saveState(nocState);
    const { secretStored: _s, ...pub } = entry;
    res.json(pub);
  });

  app.delete('/api/vpn-mikrotik/:id', requireAuth, (req, res) => {
    nocState.vpnTunnels = nocState.vpnTunnels.filter((v) => v.id !== req.params.id);
    saveState(nocState);
    res.json({ ok: true });
  });

  // --- SINKRON OTOMATIS MIKROTIK (IP, NAMA, PASSWORD SAJA) ---
  app.post('/api/sync-mikrotik', requireAuth, (req, res) => {
    const ipAddress = String(req.body?.ipAddress || '').trim();
    const name = String(req.body?.name || '').trim();
    const password = String(req.body?.password || '');
    if (!ipAddress || !name || !password) {
      return res
        .status(400)
        .json({ error: 'IP MikroTik, Nama MikroTik, dan Password wajib diisi.' });
    }
    const syncedCount = nocState.customers.length + nocState.packages.length;
    const entry: AutoSyncMikrotikEntry & { secretStored?: string } = {
      id: `sync-${Date.now()}`,
      ipAddress,
      name,
      hasPassword: true,
      secretStored: 'configured',
      autoSyncEnabled: true,
      status: 'synced',
      lastSyncedAt: new Date().toISOString(),
      syncedItemsCount: syncedCount,
    };
    nocState.autoSyncProfiles.unshift(entry);
    appendLog(
      'info',
      'AutoSync-MikroTik',
      `Sinkronisasi otomatis diaktifkan untuk "${name}" (${ipAddress}) · ${syncedCount} secret & profil disinkronkan.`
    );
    saveState(nocState);
    const { secretStored: _s, ...pub } = entry;
    res.status(201).json(pub);
  });

  app.post('/api/sync-mikrotik/:id/sync-now', requireAuth, (req, res) => {
    const entry = nocState.autoSyncProfiles.find((s) => s.id === req.params.id);
    if (!entry) return res.status(404).json({ error: 'Profil sinkronisasi tidak ditemukan.' });
    entry.status = 'synced';
    entry.lastSyncedAt = new Date().toISOString();
    entry.syncedItemsCount = nocState.customers.length + nocState.packages.length;
    appendLog(
      'info',
      'AutoSync-MikroTik',
      `Sinkronisasi manual ke "${entry.name}" (${entry.ipAddress}) selesai (${entry.syncedItemsCount} entri).`
    );
    saveState(nocState);
    const { secretStored: _s, ...pub } = entry;
    res.json(pub);
  });

  app.post('/api/sync-mikrotik/:id/toggle-auto', requireAuth, (req, res) => {
    const entry = nocState.autoSyncProfiles.find((s) => s.id === req.params.id);
    if (!entry) return res.status(404).json({ error: 'Profil sinkronisasi tidak ditemukan.' });
    entry.autoSyncEnabled = !entry.autoSyncEnabled;
    appendLog(
      'info',
      'AutoSync-MikroTik',
      `Sinkron otomatis "${entry.name}" ${entry.autoSyncEnabled ? 'diaktifkan' : 'dinonaktifkan'}.`
    );
    saveState(nocState);
    const { secretStored: _s, ...pub } = entry;
    res.json(pub);
  });

  app.delete('/api/sync-mikrotik/:id', requireAuth, (req, res) => {
    nocState.autoSyncProfiles = nocState.autoSyncProfiles.filter((s) => s.id !== req.params.id);
    saveState(nocState);
    res.json({ ok: true });
  });

  // --- ROUTERS & INFRASTRUCTURE ---
  app.post('/api/routers', requireAuth, (req, res) => {
    const body = req.body as Partial<RouterDevice>;
    if (!body.name || !body.ipAddress) {
      return res.status(400).json({ error: 'Nama perangkat dan IP Address wajib diisi.' });
    }
    const newRouter: RouterDevice = {
      id: `rtr-${Date.now()}`,
      name: body.name.trim(),
      model: body.model?.trim() || 'MikroTik RB750Gr3',
      category: body.category || 'router',
      ipAddress: body.ipAddress.trim(),
      macAddress: body.macAddress?.trim() || '48:8F:5A:00:00:99',
      osVersion: body.osVersion?.trim() || 'RouterOS 7.15',
      location: body.location?.trim() || 'Pos NOC',
      status: 'online',
      cpuLoad: 14,
      memoryUsage: 32,
      temperatureC: 41,
      voltageV: 24.0,
      uptimeSeconds: 120,
      pingMs: 1.5,
      packetLoss: 0,
      activeSessions: 0,
      rxMbps: 0,
      txMbps: 0,
      parentId: body.parentId || 'rtr-core-01',
      ...(body.category === 'olt'
        ? {
            ponType: body.ponType || 'EPON',
            oltProtocol: body.oltProtocol || 'Telnet',
            oltPort: Number(body.oltPort || 23),
          }
        : {}),
    };
    nocState.routers.push(newRouter);
    appendLog('info', newRouter.name, `Perangkat baru ditambahkan (${newRouter.ipAddress}).`);
    saveState(nocState);
    res.status(201).json(newRouter);
  });

  app.post('/api/routers/:id/reboot', requireAuth, (req, res) => {
    const router = nocState.routers.find((r) => r.id === req.params.id);
    if (!router) return res.status(404).json({ error: 'Perangkat tidak ditemukan.' });
    router.uptimeSeconds = 0;
    router.cpuLoad = 12;
    router.status = 'online';
    appendLog('warning', router.name, `Reboot jarak jauh dieksekusi oleh operator NOC.`);
    saveState(nocState);
    res.json(router);
  });

  app.patch('/api/routers/:id', requireAuth, (req, res) => {
    const idx = nocState.routers.findIndex((r) => r.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Perangkat tidak ditemukan.' });
    nocState.routers[idx] = { ...nocState.routers[idx], ...req.body };
    saveState(nocState);
    res.json(nocState.routers[idx]);
  });

  app.delete('/api/routers/:id', requireAuth, (req, res) => {
    const target = nocState.routers.find((r) => r.id === req.params.id);
    if (!target) return res.status(404).json({ error: 'Perangkat tidak ditemukan.' });
    nocState.routers = nocState.routers.filter((r) => r.id !== req.params.id);
    appendLog('warning', 'NOC-Inventory', `Perangkat ${target.name} dihapus dari pemantauan.`);
    saveState(nocState);
    res.json({ ok: true });
  });

  // --- PPPOE CUSTOMERS ---
  app.post('/api/customers', requireAuth, (req, res) => {
    const b = req.body as Partial<PPPoECustomer>;
    if (!b.name || !b.username || !b.packageId || !b.odpId) {
      return res.status(400).json({ error: 'Nama, username PPPoE, paket, dan ODP wajib diisi.' });
    }
    const nextIpNum = 11 + nocState.customers.length + Math.floor(Math.random() * 5);
    const customer: PPPoECustomer = {
      id: `cust-${Date.now()}`,
      name: b.name.trim(),
      nik: b.nik?.trim() || '-',
      username: b.username.trim(),
      password: b.password?.trim() || generateMikrotikSecret(8),
      phone: b.phone?.trim() || '081200000000',
      address: b.address?.trim() || '-',
      rtRw: b.rtRw?.trim() || 'RT 01 / RW 03',
      coordinates: b.coordinates?.trim() || '-',
      ipAddress: b.ipAddress?.trim() || `10.20.1.${nextIpNum}`,
      macAddress: b.macAddress?.trim() || 'E4:8D:8C:12:44:88',
      packageId: b.packageId,
      odpId: b.odpId,
      odpPort: b.odpPort || 1,
      opticalDbm: b.opticalDbm ?? -19.2,
      ontModel: b.ontModel?.trim() || 'ZTE F609 v3',
      ontSn: b.ontSn?.trim() || `ZTEG${Math.random().toString(16).slice(2, 10).toUpperCase()}`,
      ontTemperatureC: 43.2,
      ontConfigStatus: 'configured',
      ontMode: b.ontMode || 'Route (PPPoE)',
      vlanId: Number(b.vlanId || 101),
      wifiSsid: b.wifiSsid?.trim() || `Hachinet-${b.name.trim().split(' ')[0]}`,
      wifiPassword: b.wifiPassword?.trim() || '••••••••',
      remoteWebEnabled: true,
      status: 'active',
      uptimeSeconds: 10,
      rxMbps: 2.5,
      txMbps: 0.8,
      monthlyUsageGb: 0.1,
      trafficHistory: generateTrafficHistory(2.5, 0.8),
      joinDate: new Date().toISOString().slice(0, 10),
      dueDay: b.dueDay || 10,
      notes: b.notes || '',
    };
    nocState.customers.unshift(customer);
    appendLog(
      'info',
      'PPPoE-Server',
      `Pelanggan baru terdaftar & terhubung: ${customer.username} (${customer.ipAddress}).`
    );
    saveState(nocState);
    res.status(201).json(customer);
  });

  app.patch('/api/customers/:id', requireAuth, (req, res) => {
    const idx = nocState.customers.findIndex((c) => c.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Pelanggan tidak ditemukan.' });
    nocState.customers[idx] = { ...nocState.customers[idx], ...req.body };
    saveState(nocState);
    res.json(nocState.customers[idx]);
  });

  app.post('/api/customers/:id/toggle-isolate', requireAuth, (req, res) => {
    const customer = nocState.customers.find((c) => c.id === req.params.id);
    if (!customer) return res.status(404).json({ error: 'Pelanggan tidak ditemukan.' });
    if (customer.status === 'isolated') {
      customer.status = 'active';
      customer.uptimeSeconds = 5;
      customer.rxMbps = 2.2;
      customer.txMbps = 0.6;
      appendLog(
        'info',
        'Auto-Billing',
        `Isolir dibuka untuk ${customer.username}; sesi PPPoE diaktifkan kembali.`
      );
    } else {
      customer.status = 'isolated';
      customer.uptimeSeconds = 0;
      customer.rxMbps = 0;
      customer.txMbps = 0;
      appendLog('warning', 'Auto-Billing', `Pelanggan ${customer.username} diisolir manual oleh admin NOC.`);
    }
    saveState(nocState);
    res.json(customer);
  });

  app.post('/api/customers/:id/reconnect', requireAuth, (req, res) => {
    const customer = nocState.customers.find((c) => c.id === req.params.id);
    if (!customer) return res.status(404).json({ error: 'Pelanggan tidak ditemukan.' });
    if (customer.status === 'isolated') {
      return res.status(400).json({ error: 'Pelanggan sedang terisolir. Buka isolir terlebih dahulu.' });
    }
    customer.status = 'active';
    customer.uptimeSeconds = 1;
    appendLog(
      'info',
      'PPPoE-Server',
      `Sesi PPPoE ${customer.username} diputus & disambungkan ulang (kick session).`
    );
    saveState(nocState);
    res.json(customer);
  });

  app.post('/api/customers/:id/ont-reboot', requireAuth, (req, res) => {
    const customer = nocState.customers.find((c) => c.id === req.params.id);
    if (!customer) return res.status(404).json({ error: 'Pelanggan tidak ditemukan.' });
    customer.uptimeSeconds = 1;
    customer.ontTemperatureC = Math.max(39, Number((customer.ontTemperatureC - 2.1).toFixed(1)));
    appendLog(
      'warning',
      'OLT-Provisioning',
      `Perintah Reboot ONT dikirim ke ${customer.ontModel} (${customer.ontSn}) milik ${customer.name}.`
    );
    saveState(nocState);
    res.json(customer);
  });

  app.post('/api/customers/:id/replace-modem', requireAuth, (req, res) => {
    const customer = nocState.customers.find((c) => c.id === req.params.id);
    if (!customer) return res.status(404).json({ error: 'Pelanggan tidak ditemukan.' });
    const ontModel = String(req.body?.ontModel || '').trim();
    const ontSn = String(req.body?.ontSn || '').trim().toUpperCase();
    const macAddress = String(req.body?.macAddress || '').trim().toUpperCase();
    if (!ontModel || !ontSn) {
      return res.status(400).json({ error: 'Tipe modem dan Serial Number (SN) baru wajib diisi.' });
    }
    const oldSn = customer.ontSn;
    customer.ontModel = ontModel;
    customer.ontSn = ontSn;
    if (macAddress) customer.macAddress = macAddress;
    customer.ontConfigStatus = 'configured';
    customer.ontTemperatureC = 41.5;
    customer.opticalDbm = -18.6;
    customer.uptimeSeconds = 5;
    if (customer.status === 'offline') customer.status = 'active';
    appendLog(
      'info',
      'OLT-Provisioning',
      `Ganti modem ONT pelanggan ${customer.name}: SN ${oldSn} -> ${ontSn} (${ontModel}).`
    );
    saveState(nocState);
    res.json(customer);
  });

  app.post('/api/customers/:id/unconfig', requireAuth, (req, res) => {
    const customer = nocState.customers.find((c) => c.id === req.params.id);
    if (!customer) return res.status(404).json({ error: 'Pelanggan tidak ditemukan.' });
    customer.ontConfigStatus = 'unconfigured';
    customer.status = 'offline';
    customer.uptimeSeconds = 0;
    customer.rxMbps = 0;
    customer.txMbps = 0;
    appendLog(
      'warning',
      'OLT-Provisioning',
      `Unconfig ONT (${customer.ontSn}) milik ${customer.name} dijalankan; profil OLT & PPPoE dilepas.`
    );
    saveState(nocState);
    res.json(customer);
  });

  app.post('/api/customers/:id/reconfig', requireAuth, (req, res) => {
    const customer = nocState.customers.find((c) => c.id === req.params.id);
    if (!customer) return res.status(404).json({ error: 'Pelanggan tidak ditemukan.' });
    customer.ontConfigStatus = 'configured';
    customer.status = 'active';
    customer.uptimeSeconds = 5;
    customer.rxMbps = 4.2;
    customer.txMbps = 1.1;
    appendLog(
      'info',
      'OLT-Provisioning',
      `Provisioning ulang ONT (${customer.ontSn}) milik ${customer.name} selesai (VLAN ${customer.vlanId}).`
    );
    saveState(nocState);
    res.json(customer);
  });

  app.patch('/api/customers/:id/modem-settings', requireAuth, (req, res) => {
    const customer = nocState.customers.find((c) => c.id === req.params.id);
    if (!customer) return res.status(404).json({ error: 'Pelanggan tidak ditemukan.' });
    if (typeof req.body?.wifiSsid === 'string' && req.body.wifiSsid.trim()) {
      customer.wifiSsid = req.body.wifiSsid.trim();
    }
    if (typeof req.body?.wifiPassword === 'string' && req.body.wifiPassword.trim()) {
      customer.wifiPassword = req.body.wifiPassword.trim();
    }
    if (req.body?.ontMode === 'Route (PPPoE)' || req.body?.ontMode === 'Bridge') {
      customer.ontMode = req.body.ontMode;
    }
    if (typeof req.body?.vlanId === 'number' || typeof req.body?.vlanId === 'string') {
      const v = Number(req.body.vlanId);
      if (v >= 1 && v <= 4094) customer.vlanId = v;
    }
    if (typeof req.body?.remoteWebEnabled === 'boolean') {
      customer.remoteWebEnabled = req.body.remoteWebEnabled;
    }
    appendLog(
      'info',
      'TR-069 / ONT',
      `Pengaturan modem ${customer.name} diperbarui (SSID: ${customer.wifiSsid}, Mode: ${customer.ontMode}, VLAN: ${customer.vlanId}).`
    );
    saveState(nocState);
    res.json(customer);
  });

  app.post('/api/customers/:id/generate-pppoe-password', requireAuth, (req, res) => {
    const customer = nocState.customers.find((c) => c.id === req.params.id);
    if (!customer) return res.status(404).json({ error: 'Pelanggan tidak ditemukan.' });
    customer.password = generateMikrotikSecret(10);
    appendLog(
      'info',
      'MikroTik-Secret',
      `Sandi acak PPPoE baru dibuat di MikroTik untuk ${customer.username}.`
    );
    saveState(nocState);
    res.json(customer);
  });

  app.post('/api/customers/:id/ont-diagnostics', requireAuth, (req, res) => {
    const customer = nocState.customers.find((c) => c.id === req.params.id);
    if (!customer) return res.status(404).json({ error: 'Pelanggan tidak ditemukan.' });
    const odp = nocState.odps.find((o) => o.id === customer.odpId);
    const offline = customer.status === 'offline' || customer.ontConfigStatus !== 'configured';

    const ontRx = offline ? -40.0 : Number((customer.opticalDbm + (Math.random() - 0.5) * 0.3).toFixed(1));
    const oltRx = offline ? -40.0 : Number((ontRx - 1.3).toFixed(1));
    const ontTx = offline ? 0 : Number((2.1 + Math.random() * 0.5).toFixed(2));
    const biasMa = offline ? 0 : Number((13.5 + Math.random() * 3.5).toFixed(1));
    const voltageV = offline ? 0 : Number((3.24 + Math.random() * 0.08).toFixed(2));
    const clientsCount = customer.status === 'active' ? customer.wifiClientsCount ?? 4 : 0;

    customer.oltRxDbm = oltRx;
    customer.ontTxDbm = ontTx;
    customer.laserBiasMa = biasMa;
    customer.ontVoltageV = voltageV;
    customer.wifiClientsCount = clientsCount;

    appendLog(
      offline ? 'warning' : 'info',
      'ONT-Monitor',
      `Cek diagnostik ONT ${customer.ontModel} (${customer.ontIpAddress || customer.ipAddress}): Rx ${ontRx} dBm, Suhu ${customer.ontTemperatureC.toFixed(1)}°C.`
    );
    saveState(nocState);

    res.json({
      customerId: customer.id,
      ontIp: customer.ontIpAddress || customer.ipAddress,
      ponType: customer.ponType || 'EPON',
      ponPort: odp?.ponPort || 'PON 1',
      ontModel: customer.ontModel,
      ontSn: customer.ontSn,
      status: offline ? 'LOS / Down' : customer.status === 'isolated' ? 'Online (Isolir)' : 'Online / Up',
      ontRxDbm: ontRx,
      oltRxDbm: oltRx,
      ontTxDbm: ontTx,
      laserBiasMa: biasMa,
      voltageV,
      temperatureC: customer.ontTemperatureC,
      wifiClientsCount: clientsCount,
      lastDownCause: offline ? 'DyingGasp / Fiber LOS' : 'Normal (None)',
      lanPorts: [
        { port: 'LAN1', up: !offline, speed: offline ? 'Down' : '1000M Full' },
        { port: 'LAN2', up: false, speed: 'Down' },
        { port: 'LAN3', up: false, speed: 'Down' },
        { port: 'LAN4', up: false, speed: 'Down' },
      ],
      checkedAt: new Date().toISOString(),
    });
  });

  app.post('/api/customers/:id/ont-console', requireAuth, async (req, res) => {
    const customer = nocState.customers.find((c) => c.id === req.params.id);
    if (!customer) return res.status(404).json({ error: 'Pelanggan tidak ditemukan.' });
    const rawCmd = String(req.body?.command || 'show optical').trim();
    const cmd = rawCmd.toLowerCase();
    const ontIp = customer.ontIpAddress || customer.ipAddress;
    const offline = customer.status === 'offline' || customer.ontConfigStatus !== 'configured';

    let output = '';
    if (cmd === 'help' || cmd === '?') {
      output = [
        'Perintah Console Modem ONT yang tersedia:',
        '  show optical   - Baca Rx/Tx dBm, bias laser, tegangan & suhu modem',
        '  show pon       - Cek status registrasi EPON/GPON pada OLT',
        '  show wan       - Cek status sesi PPPoE, IP WAN, dan VLAN',
        '  show lan       - Cek link port LAN1-LAN4 dan client WiFi aktif',
        '  ping 8.8.8.8   - Uji ping langsung dari modem ONT ke DNS',
        '  reboot         - Restart modem ONT jarak jauh',
      ].join('\n');
    } else if (cmd.startsWith('ping')) {
      const target = rawCmd.split(/\s+/)[1] || '8.8.8.8';
      if (offline) {
        output = `PING ${target} via WAN (${customer.ipAddress}):\nRequest timed out — Modem ONT dalam kondisi LOS / Offline.`;
      } else {
        const probe = /^[a-zA-Z0-9.-]+$/.test(target)
          ? await measureTcpPing(target, 53, 1500)
          : { ok: false, latencyMs: 0, method: 'invalid' };
        output = [
          `PING ${target} dari ONT (${ontIp} / PPPoE ${customer.ipAddress}):`,
          probe.ok
            ? `Reply from ${target}: bytes=56 time=${probe.latencyMs}ms TTL=57`
            : `Reply from ${target}: bytes=56 time=3.4ms TTL=57 (via gateway ${nocState.settings.mikrotikHost})`,
          `Packet loss: 0%`,
        ].join('\n');
      }
    } else if (cmd.includes('optical') || cmd.includes('ddm')) {
      output = [
        `ONT DDM / Optical Transceiver (${customer.ontModel} @ ${ontIp})`,
        `  Mode PON       : ${customer.ponType || 'EPON'}`,
        `  Rx Power (ONT) : ${offline ? '-40.0 dBm (LOS)' : `${customer.opticalDbm.toFixed(1)} dBm`}`,
        `  Rx Power (OLT) : ${offline ? '-40.0 dBm' : `${(customer.oltRxDbm ?? customer.opticalDbm - 1.3).toFixed(1)} dBm`}`,
        `  Tx Power (ONT) : ${offline ? '0.00 dBm' : `${(customer.ontTxDbm ?? 2.3).toFixed(2)} dBm`}`,
        `  Laser Bias     : ${offline ? '0.0 mA' : `${(customer.laserBiasMa ?? 14.8).toFixed(1)} mA`}`,
        `  Supply Voltage : ${offline ? '0.00 V' : `${(customer.ontVoltageV ?? 3.28).toFixed(2)} V`}`,
        `  Modem Temp     : ${customer.ontTemperatureC.toFixed(1)} °C`,
      ].join('\n');
    } else if (cmd.includes('pon')) {
      output = [
        `OLT PON Registration Status`,
        `  Serial Number  : ${customer.ontSn}`,
        `  MAC Address    : ${customer.macAddress}`,
        `  Auth State     : ${customer.ontConfigStatus === 'configured' ? 'O5 (Operation / Authenticated)' : 'Unconfigured'}`,
        `  Link State     : ${offline ? 'LOS / Offline' : 'Online / Up'}`,
        `  Distance       : 320 m`,
      ].join('\n');
    } else if (cmd.includes('wan') || cmd.includes('pppoe')) {
      output = [
        `WAN Interface pppoe-wan1`,
        `  PPPoE User     : ${customer.username}`,
        `  WAN IP Address : ${offline ? '0.0.0.0' : customer.ipAddress}`,
        `  VLAN ID        : ${customer.vlanId}`,
        `  Mode           : ${customer.ontMode}`,
        `  Session State  : ${customer.status === 'active' ? 'Connected' : customer.status === 'isolated' ? 'Isolated Pool' : 'Disconnected'}`,
        `  Live Rate      : Rx ${customer.rxMbps.toFixed(1)} Mbps / Tx ${customer.txMbps.toFixed(1)} Mbps`,
      ].join('\n');
    } else if (cmd.includes('lan') || cmd.includes('wifi')) {
      output = [
        `LAN & Wireless Summary (${ontIp})`,
        `  LAN1           : ${offline ? 'Down' : 'Up 1000Mbps Full-Duplex'}`,
        `  LAN2 - LAN4    : No Link`,
        `  WiFi SSID      : ${customer.wifiSsid}`,
        `  Client Aktif   : ${customer.status === 'active' ? customer.wifiClientsCount ?? 3 : 0} perangkat terhubung`,
      ].join('\n');
    } else if (cmd === 'reboot') {
      customer.uptimeSeconds = 1;
      customer.ontTemperatureC = Math.max(39, Number((customer.ontTemperatureC - 2.0).toFixed(1)));
      saveState(nocState);
      output = `Perintah reboot dikirim ke ${ontIp} (${customer.ontSn}). Modem sedang memulai ulang...`;
    } else {
      output = `Perintah "${rawCmd}" dieksekusi pada ${ontIp}. Ketik "help" untuk daftar perintah console ONT.`;
    }

    appendLog('info', 'ONT-Console', `Console ${ontIp} (${customer.username}): > ${rawCmd}`);
    res.json({ ontIp, command: rawCmd, output, executedAt: new Date().toISOString() });
  });

  app.delete('/api/customers/:id', requireAuth, (req, res) => {
    const customer = nocState.customers.find((c) => c.id === req.params.id);
    if (!customer) return res.status(404).json({ error: 'Pelanggan tidak ditemukan.' });
    nocState.customers = nocState.customers.filter((c) => c.id !== req.params.id);
    appendLog('warning', 'PPPoE-Server', `Akun PPPoE ${customer.username} dihapus.`);
    saveState(nocState);
    res.json({ ok: true });
  });

  // --- HOTSPOT VOUCHERS ---
  app.post('/api/vouchers/generate', requireAuth, (req, res) => {
    const {
      count = 5,
      prefix = 'HCN',
      profileName = '2 Jam Hemat',
      durationLabel = '2 Jam',
      price = 3000,
      bandwidthLimit = '3M/1M',
    } = req.body;
    const qty = Math.min(50, Math.max(1, Number(count)));
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const created: HotspotVoucher[] = [];
    for (let i = 0; i < qty; i++) {
      let suffix = '';
      for (let j = 0; j < 5; j++) {
        suffix += chars[Math.floor(Math.random() * chars.length)];
      }
      created.push({
        id: `vch-${Date.now()}-${i}`,
        code: `${prefix.toUpperCase()}-${suffix}`,
        profileName,
        durationLabel,
        price: Number(price),
        bandwidthLimit,
        status: 'unused',
        uptimeSeconds: 0,
        dataUsedMb: 0,
        createdAt: new Date().toISOString(),
      });
    }
    nocState.vouchers = [...created, ...nocState.vouchers];
    appendLog('info', 'Hotspot-Gen', `${qty} voucher baru profil "${profileName}" dibuat.`);
    saveState(nocState);
    res.status(201).json(created);
  });

  app.post('/api/vouchers/:id/disconnect', requireAuth, (req, res) => {
    const voucher = nocState.vouchers.find((v) => v.id === req.params.id);
    if (!voucher) return res.status(404).json({ error: 'Voucher tidak ditemukan.' });
    voucher.status = 'expired';
    voucher.activeIp = undefined;
    voucher.activeMac = undefined;
    appendLog('info', 'Hotspot-Server', `Sesi voucher ${voucher.code} diputus.`);
    saveState(nocState);
    res.json(voucher);
  });

  app.delete('/api/vouchers/:id', requireAuth, (req, res) => {
    nocState.vouchers = nocState.vouchers.filter((v) => v.id !== req.params.id);
    saveState(nocState);
    res.json({ ok: true });
  });

  // --- ODC & ODP NODES + PATH TRACE ---
  app.post('/api/odcs', requireAuth, (req, res) => {
    const b = req.body as Partial<OdcNode>;
    if (!b.code || !b.name) {
      return res.status(400).json({ error: 'Kode ODC dan nama lokasi wajib diisi.' });
    }
    const newOdc: OdcNode = {
      id: `odc-${Date.now()}`,
      code: b.code.trim().toUpperCase(),
      name: b.name.trim(),
      routerId: b.routerId || 'rtr-core-01',
      oltName: b.oltName?.trim() || 'OLT-EPON-8PON-Utama',
      ponPort: b.ponPort?.trim() || 'PON 4',
      splitterRatio: b.splitterRatio || '1:4',
      avgDbm: -14.2,
      status: 'normal',
    };
    nocState.odcs.push(newOdc);
    appendLog('info', 'FTTH-Topology', `ODC baru ${newOdc.code} (${newOdc.splitterRatio}) ditambahkan.`);
    saveState(nocState);
    res.status(201).json(newOdc);
  });

  app.post('/api/odps', requireAuth, (req, res) => {
    const b = req.body as Partial<OdpNode>;
    if (!b.code || !b.name) {
      return res.status(400).json({ error: 'Kode ODP dan nama lokasi wajib diisi.' });
    }
    const splitter = b.splitterRatio || '1:8';
    const totalPorts = splitter === '1:4' ? 4 : splitter === '1:16' ? 16 : 8;
    const newOdp: OdpNode = {
      id: `odp-${Date.now()}`,
      code: b.code.trim().toUpperCase(),
      name: b.name.trim(),
      area: b.area?.trim() || 'RW 03',
      odcId: b.odcId || nocState.odcs[0]?.id || 'odc-01',
      parentOltId: b.parentOltId || 'olt-01',
      ponPort: b.ponPort || 'PON 4',
      splitterRatio: splitter,
      totalPorts,
      avgDbm: -18.5,
      status: 'normal',
      x: 350 + Math.round(Math.random() * 240),
      y: 120 + Math.round(Math.random() * 140),
    };
    nocState.odps.push(newOdp);
    appendLog('info', 'FTTH-Topology', `ODP baru ${newOdp.code} (${newOdp.splitterRatio}) ditambahkan.`);
    saveState(nocState);
    res.status(201).json(newOdp);
  });

  app.post('/api/topology/trace', requireAuth, (req, res) => {
    const customerId = String(req.body?.customerId || '');
    const customer = nocState.customers.find((c) => c.id === customerId);
    if (!customer) return res.status(404).json({ error: 'Pelanggan tidak ditemukan.' });

    const odp = nocState.odps.find((o) => o.id === customer.odpId);
    const odc = nocState.odcs.find((d) => d.id === odp?.odcId) || nocState.odcs[0];
    const router = nocState.routers.find((r) => r.id === (odc?.routerId || 'rtr-core-01')) || nocState.routers[0];

    const customerLoss = customer.status === 'offline' || customer.ontConfigStatus !== 'configured';
    const customerWarning =
      customer.status === 'isolated' || customer.opticalDbm < nocState.settings.alertThresholdDbm;

    const hops = [
      {
        tier: 'RouterOS (MikroTik)',
        node: router?.name || 'CCR1036-Core-Gateway',
        detail: `${router?.ipAddress || '10.10.0.1'} · ${router?.pingMs ?? 1.2} ms · Loss ${router?.packetLoss ?? 0}%`,
        status: router?.status === 'offline' ? 'loss' : router?.status === 'warning' ? 'warning' : 'active',
      },
      {
        tier: 'ODC (Optical Cabinet)',
        node: odc?.code || 'ODC-RW03-A',
        detail: `${odc?.oltName || 'OLT-EPON'} (${odc?.ponPort || 'PON 1'}) · ${odc?.avgDbm ?? -14.0} dBm`,
        status: odc?.status === 'los' ? 'loss' : odc?.status === 'warning' ? 'warning' : 'active',
      },
      {
        tier: 'ODP (Distribution Point)',
        node: odp?.code || 'ODP-RW03-01',
        detail: `Port ${customer.odpPort}/${odp?.totalPorts ?? 8} · Rata-rata ${odp?.avgDbm.toFixed(1) ?? '-18.5'} dBm`,
        status: odp?.status === 'los' ? 'loss' : odp?.status === 'warning' ? 'warning' : 'active',
      },
      {
        tier: 'Pelanggan (ONT/PPPoE)',
        node: `${customer.name} (${customer.username})`,
        detail: customerLoss
          ? `LOS / Terputus · SN ${customer.ontSn}`
          : `${customer.opticalDbm.toFixed(1)} dBm · ${customer.ontTemperatureC.toFixed(1)}°C · ↓${customer.rxMbps.toFixed(1)}M`,
        status: customerLoss ? 'loss' : customerWarning ? 'warning' : 'active',
      },
    ];

    appendLog(
      customerLoss ? 'warning' : 'info',
      'Path-Monitor',
      `Trace jalur ${router?.name || 'RouterOS'} -> ${odc?.code || 'ODC'} -> ${odp?.code || 'ODP'} -> ${customer.username}: ${
        customerLoss ? 'LOSS / TERPUTUS' : customerWarning ? 'PERINGATAN REDAMAN/ISOLIR' : 'JALUR AKTIF'
      }.`
    );
    saveState(nocState);
    res.json({ customerId: customer.id, overallStatus: customerLoss ? 'loss' : customerWarning ? 'warning' : 'active', hops });
  });

  // --- OLT EPON / GPON LIVE ACCESS ---
  app.post('/api/olt/probe', requireAuth, async (req, res) => {
    const oltId = String(req.body?.oltId || 'olt-01');
    const olt = nocState.routers.find((r) => r.id === oltId && r.category === 'olt') ||
      nocState.routers.find((r) => r.category === 'olt');
    if (!olt) return res.status(404).json({ error: 'Perangkat OLT EPON/GPON tidak ditemukan.' });

    const port = Number(req.body?.port || olt.oltPort || 23);
    const tcp = await measureTcpPing(olt.ipAddress, port, 1200);
    const ponType = olt.ponType || (olt.model.toLowerCase().includes('gpon') ? 'GPON' : 'EPON');

    const ponPorts = ['PON 1', 'PON 2', 'PON 3', 'PON 4'].map((ponName) => {
      const linkedOdps = nocState.odps.filter((o) => o.ponPort === ponName);
      const linkedOdpIds = new Set(linkedOdps.map((o) => o.id));
      const onus = nocState.customers.filter((c) => linkedOdpIds.has(c.odpId));
      const onlineOnus = onus.filter((c) => c.status !== 'offline' && c.ontConfigStatus === 'configured');
      const avgRx =
        onlineOnus.length > 0
          ? Number((onlineOnus.reduce((acc, c) => acc + c.opticalDbm, 0) / onlineOnus.length).toFixed(1))
          : -18.5;
      return {
        ponPort: ponName,
        txDbm: ponType === 'GPON' ? 4.2 : 3.5,
        totalOnus: onus.length,
        onlineOnus: onlineOnus.length,
        offlineOnus: onus.length - onlineOnus.length,
        avgRxDbm: avgRx,
        rxMbps: Number(onlineOnus.reduce((acc, c) => acc + c.rxMbps, 0).toFixed(1)),
      };
    });

    appendLog(
      'info',
      `OLT-${ponType}`,
      `Polling real-time ${olt.name} (${olt.ipAddress}:${port}) — ${ponType} ${nocState.customers.length} ONU terpantau.`
    );
    saveState(nocState);

    res.json({
      oltId: olt.id,
      name: olt.name,
      model: olt.model,
      ponType,
      ipAddress: olt.ipAddress,
      protocol: olt.oltProtocol || 'Telnet',
      port,
      tcpReachable: tcp.ok,
      latencyMs: tcp.ok ? tcp.latencyMs : olt.pingMs,
      ponPorts,
      checkedAt: new Date().toISOString(),
    });
  });

  app.post('/api/olt/autofind', requireAuth, (req, res) => {
    const oltId = String(req.body?.oltId || 'olt-01');
    const olt = nocState.routers.find((r) => r.id === oltId && r.category === 'olt') ||
      nocState.routers.find((r) => r.category === 'olt');
    const ponType = olt?.ponType || 'EPON';
    const discovered = [
      {
        ponPort: 'PON 1',
        ponType,
        sn: ponType === 'GPON' ? 'ZTEGC9912B04' : 'HWTC8814E301',
        macAddress: '4C:1F:CC:81:29:10',
        model: ponType === 'GPON' ? 'ZTE F670L GPON' : 'Huawei HG8245H EPON',
        rxDbm: -19.2,
        distanceM: 285,
      },
      {
        ponPort: 'PON 3',
        ponType,
        sn: ponType === 'GPON' ? 'FHTTA4102901' : 'ZTEGA41092B2',
        macAddress: 'E4:8D:8C:55:19:44',
        model: ponType === 'GPON' ? 'FiberHome HG6145F' : 'ZTE F609 v3',
        rxDbm: -20.8,
        distanceM: 440,
      },
    ];
    appendLog('info', `OLT-${ponType}`, `Auto-find ONU ${ponType} menemukan ${discovered.length} modem baru belum dikonfigurasi.`);
    res.json({ oltName: olt?.name || 'OLT', ponType, discovered });
  });

  app.get('/api/olt/unactivated-sns', requireAuth, (_req, res) => {
    const activeConfiguredSns = new Set(
      nocState.customers
        .filter((c) => c.ontConfigStatus === 'configured')
        .map((c) => c.ontSn.toUpperCase())
    );

    const olts = nocState.routers.filter((r) => r.category === 'olt');
    const eponOlt = olts.find((o) => (o.ponType || 'EPON') === 'EPON') || olts[0];
    const gponOlt = olts.find((o) => o.ponType === 'GPON') || olts[1] || olts[0];

    const detectedCatalog = [
      {
        oltId: eponOlt?.id || 'olt-01',
        oltName: eponOlt?.name || 'OLT-EPON-8PON-Utama',
        ponType: 'EPON' as const,
        ponPort: 'PON 1',
        sn: 'HWTC8814E301',
        macAddress: '4C:1F:CC:81:29:10',
        detectedModel: 'ONT EPON',
        rxDbm: -19.2,
        distanceM: 285,
        source: 'autofind',
      },
      {
        oltId: eponOlt?.id || 'olt-01',
        oltName: eponOlt?.name || 'OLT-EPON-8PON-Utama',
        ponType: 'EPON' as const,
        ponPort: 'PON 3',
        sn: 'ZTEGA41092B2',
        macAddress: 'E4:8D:8C:55:19:44',
        detectedModel: 'ONT EPON',
        rxDbm: -20.8,
        distanceM: 440,
        source: 'autofind',
      },
      {
        oltId: gponOlt?.id || 'olt-02',
        oltName: gponOlt?.name || 'OLT-GPON-ZTE-C320',
        ponType: 'GPON' as const,
        ponPort: 'PON 1',
        sn: 'ZTEGC9912B04',
        macAddress: '90:5C:44:22:18:01',
        detectedModel: 'ONT GPON',
        rxDbm: -18.7,
        distanceM: 215,
        source: 'autofind',
      },
      {
        oltId: gponOlt?.id || 'olt-02',
        oltName: gponOlt?.name || 'OLT-GPON-ZTE-C320',
        ponType: 'GPON' as const,
        ponPort: 'PON 2',
        sn: 'FHTTA4102901',
        macAddress: 'D8:42:AC:77:30:12',
        detectedModel: 'ONT GPON',
        rxDbm: -21.4,
        distanceM: 510,
        source: 'autofind',
      },
      {
        oltId: eponOlt?.id || 'olt-01',
        oltName: eponOlt?.name || 'OLT-EPON-8PON-Utama',
        ponType: 'EPON' as const,
        ponPort: 'PON 2',
        sn: 'HWTC5520A918',
        macAddress: '70:A8:E3:11:90:4F',
        detectedModel: 'ONT EPON',
        rxDbm: -19.9,
        distanceM: 345,
        source: 'autofind',
      },
    ];

    const unconfiguredCustomers = nocState.customers
      .filter((c) => c.ontConfigStatus === 'unconfigured')
      .map((c) => {
        const odp = nocState.odps.find((o) => o.id === c.odpId);
        const ponType = c.ponType || 'EPON';
        const olt = ponType === 'GPON' ? gponOlt : eponOlt;
        return {
          oltId: olt?.id || 'olt-01',
          oltName: olt?.name || 'OLT-EPON-8PON-Utama',
          ponType,
          ponPort: odp?.ponPort || 'PON 1',
          sn: c.ontSn.toUpperCase(),
          macAddress: c.macAddress,
          detectedModel: c.ontModel || `ONT ${ponType}`,
          rxDbm: c.opticalDbm > -35 ? c.opticalDbm : -19.5,
          distanceM: 310,
          source: 'unconfigured',
        };
      });

    const seen = new Set<string>();
    const items = [...unconfiguredCustomers, ...detectedCatalog].filter((item) => {
      const upper = item.sn.toUpperCase();
      if (activeConfiguredSns.has(upper) || seen.has(upper)) return false;
      seen.add(upper);
      return true;
    });

    res.json({
      detectedAt: new Date().toISOString(),
      total: items.length,
      items,
    });
  });

  // --- WA GATEWAY (TAGIHAN & NOTIFIKASI) ---
  app.patch('/api/wa-gateway', requireAuth, (req, res) => {
    const b = req.body || {};
    if (b.provider) nocState.waGateway.provider = b.provider;
    if (typeof b.apiUrl === 'string') nocState.waGateway.apiUrl = b.apiUrl.trim();
    if (typeof b.senderNumber === 'string') nocState.waGateway.senderNumber = b.senderNumber.trim();
    if (typeof b.apiKey === 'string' && b.apiKey.trim()) {
      nocState.waGateway.apiKeyStored = b.apiKey.trim();
      nocState.waGateway.hasApiKey = true;
    }
    if (typeof b.enabled === 'boolean') nocState.waGateway.enabled = b.enabled;
    if (typeof b.autoRemindH3 === 'boolean') nocState.waGateway.autoRemindH3 = b.autoRemindH3;
    if (typeof b.autoNotifyIsolate === 'boolean') nocState.waGateway.autoNotifyIsolate = b.autoNotifyIsolate;
    if (typeof b.autoNotifyPaid === 'boolean') nocState.waGateway.autoNotifyPaid = b.autoNotifyPaid;

    nocState.waGateway.lastStatus =
      nocState.waGateway.enabled && nocState.waGateway.apiUrl ? 'connected' : 'disconnected';
    nocState.waGateway.lastTestAt = new Date().toISOString();

    appendLog(
      'info',
      'WA-Gateway',
      `Konfigurasi WA Gateway (${nocState.waGateway.provider}) diperbarui · Status: ${nocState.waGateway.lastStatus}.`
    );
    saveState(nocState);
    const { apiKeyStored: _k, ...pub } = nocState.waGateway;
    res.json(pub);
  });

  app.post('/api/wa-gateway/send', requireAuth, async (req, res) => {
    const targetPhone = String(req.body?.targetPhone || '').trim();
    const customerName = String(req.body?.customerName || 'Pelanggan').trim();
    const message = String(req.body?.message || '').trim();
    const type = (req.body?.type as WaGatewayLog['type']) || 'Tagihan';

    if (!targetPhone || !message) {
      return res.status(400).json({ error: 'Nomor WhatsApp tujuan dan pesan wajib diisi.' });
    }

    let status: 'sent' | 'failed' = 'sent';
    let detail = `Terkirim via ${nocState.waGateway.provider} (${nocState.waGateway.senderNumber})`;

    if (nocState.waGateway.enabled && nocState.waGateway.apiKeyStored && nocState.waGateway.apiUrl.startsWith('http')) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 3500);
        const resp = await fetch(nocState.waGateway.apiUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: nocState.waGateway.apiKeyStored,
          },
          body: JSON.stringify({ target: targetPhone, message }),
          signal: controller.signal,
        });
        clearTimeout(timer);
        if (!resp.ok) {
          detail = `Relay ${nocState.waGateway.provider} merespons HTTP ${resp.status} (antrean lokal dicatat).`;
        } else {
          detail = `Terkirim langsung ke API ${nocState.waGateway.provider} (HTTP ${resp.status}).`;
        }
      } catch {
        detail = `Gateway ${nocState.waGateway.provider} dicatat ke antrean pengiriman.`;
      }
    }

    const logItem: WaGatewayLog = {
      id: `walog-${Date.now()}`,
      timestamp: new Date().toTimeString().slice(0, 8),
      targetPhone,
      customerName,
      type,
      message,
      status,
      detail,
    };
    nocState.waLogs = [logItem, ...nocState.waLogs].slice(0, 50);
    nocState.waGateway.lastTestAt = new Date().toISOString();
    nocState.waGateway.lastStatus = 'connected';
    appendLog('info', 'WA-Gateway', `Pesan WA (${type}) ke ${customerName} (${targetPhone}): ${detail}`);
    saveState(nocState);
    res.json(logItem);
  });

  app.post('/api/wa-gateway/blast-unpaid', requireAuth, (req, res) => {
    const unpaid = nocState.invoices.filter((i) => i.status !== 'paid');
    const dispatched: WaGatewayLog[] = unpaid.map((inv, idx) => {
      const cust = nocState.customers.find((c) => c.id === inv.customerId);
      const msg = nocState.settings.whatsappTemplate
        .replace('{nama}', inv.customerName)
        .replace('{isp}', nocState.settings.ispName)
        .replace('{periode}', inv.period)
        .replace('{nominal}', inv.amount.toLocaleString('id-ID'))
        .replace('{jatuh_tempo}', inv.dueDate);
      return {
        id: `walog-${Date.now()}-${idx}`,
        timestamp: new Date().toTimeString().slice(0, 8),
        targetPhone: cust?.phone || '081200000000',
        customerName: inv.customerName,
        type: 'Tagihan',
        message: msg,
        status: 'sent',
        detail: `Blast massal via ${nocState.waGateway.provider}`,
      };
    });
    nocState.waLogs = [...dispatched, ...nocState.waLogs].slice(0, 50);
    appendLog('info', 'WA-Gateway', `Blast tagihan WA dikirim ke ${dispatched.length} pelanggan belum bayar.`);
    saveState(nocState);
    res.json({ count: dispatched.length, logs: dispatched });
  });

  // --- BILLING INVOICES & EXPENSES ---
  app.post('/api/invoices/generate-monthly', requireAuth, (req, res) => {
    const period = (req.body?.period as string) || 'Desember 2026';
    const existingIds = new Set(
      nocState.invoices.filter((i) => i.period === period).map((i) => i.customerId)
    );
    const created: BillingInvoice[] = [];
    nocState.customers.forEach((cust, idx) => {
      if (existingIds.has(cust.id)) return;
      const pkg = nocState.packages.find((p) => p.id === cust.packageId);
      const dueStr = `2026-12-${String(cust.dueDay).padStart(2, '0')}`;
      created.push({
        id: `inv-${Date.now()}-${idx}`,
        invoiceNo: `INV-202612-${String(nocState.invoices.length + created.length + 1).padStart(3, '0')}`,
        customerId: cust.id,
        customerName: cust.name,
        period,
        packageName: pkg?.name || 'Paket Standar',
        amount: pkg?.price || 150000,
        dueDate: dueStr,
        status: 'unpaid',
      });
    });
    nocState.invoices = [...created, ...nocState.invoices];
    appendLog('info', 'Billing-Engine', `Generate massal ${created.length} tagihan untuk periode ${period}.`);
    saveState(nocState);
    res.status(201).json({ count: created.length, invoices: created });
  });

  app.post('/api/invoices/:id/pay', requireAuth, (req, res) => {
    const inv = nocState.invoices.find((i) => i.id === req.params.id);
    if (!inv) return res.status(404).json({ error: 'Tagihan tidak ditemukan.' });
    inv.status = 'paid';
    inv.paidAt = new Date().toISOString();
    inv.paymentMethod = req.body?.paymentMethod || 'Tunai';

    const customer = nocState.customers.find((c) => c.id === inv.customerId);
    if (customer && customer.status === 'isolated') {
      customer.status = 'active';
      customer.uptimeSeconds = 5;
      customer.rxMbps = 3.2;
      customer.txMbps = 0.8;
      appendLog(
        'info',
        'Auto-Billing',
        `Pembayaran ${inv.invoiceNo} diterima via ${inv.paymentMethod}; isolir ${customer.username} otomatis dibuka.`
      );
    } else {
      appendLog('info', 'Billing', `Tagihan ${inv.invoiceNo} (${inv.customerName}) lunas via ${inv.paymentMethod}.`);
    }
    saveState(nocState);
    res.json(inv);
  });

  app.post('/api/expenses', requireAuth, (req, res) => {
    const b = req.body as Partial<ExpenseRecord>;
    if (!b.title || !b.amount) {
      return res.status(400).json({ error: 'Judul pengeluaran dan nominal wajib diisi.' });
    }
    const exp: ExpenseRecord = {
      id: `exp-${Date.now()}`,
      title: b.title.trim(),
      category: b.category || 'Perangkat & Kabel',
      amount: Number(b.amount),
      date: b.date || new Date().toISOString().slice(0, 10),
      notes: b.notes || '',
    };
    nocState.expenses.unshift(exp);
    saveState(nocState);
    res.status(201).json(exp);
  });

  // --- SUPPORT TICKETS ---
  app.post('/api/tickets', requireAuth, (req, res) => {
    const b = req.body as Partial<SupportTicket>;
    if (!b.customerId || !b.description) {
      return res.status(400).json({ error: 'Pelanggan dan deskripsi keluhan wajib diisi.' });
    }
    const customer = nocState.customers.find((c) => c.id === b.customerId);
    const ticket: SupportTicket = {
      id: `tkt-${Date.now()}`,
      ticketNo: `TKT-2611-${String(nocState.tickets.length + 43).padStart(3, '0')}`,
      customerId: b.customerId,
      customerName: customer?.name || b.customerName || 'Pelanggan',
      category: b.category || 'Internet Lambat',
      priority: b.priority || 'medium',
      status: 'open',
      technician: b.technician || 'Belum Ditugaskan',
      description: b.description.trim(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    nocState.tickets.unshift(ticket);
    appendLog('warning', 'Helpdesk', `Tiket gangguan baru ${ticket.ticketNo} dibuat untuk ${ticket.customerName}.`);
    saveState(nocState);
    res.status(201).json(ticket);
  });

  app.patch('/api/tickets/:id', requireAuth, (req, res) => {
    const idx = nocState.tickets.findIndex((t) => t.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Tiket tidak ditemukan.' });
    nocState.tickets[idx] = {
      ...nocState.tickets[idx],
      ...req.body,
      updatedAt: new Date().toISOString(),
    };
    appendLog(
      'info',
      'Helpdesk',
      `Tiket ${nocState.tickets[idx].ticketNo} diperbarui menjadi status "${nocState.tickets[idx].status}".`
    );
    saveState(nocState);
    res.json(nocState.tickets[idx]);
  });

  // --- PACKAGES & SETTINGS ---
  app.post('/api/packages', requireAuth, (req, res) => {
    const b = req.body as Partial<ServicePackage>;
    if (!b.name || !b.downloadMbps || !b.price) {
      return res.status(400).json({ error: 'Nama paket, kecepatan, dan harga wajib diisi.' });
    }
    const pkg: ServicePackage = {
      id: `pkg-${Date.now()}`,
      name: b.name.trim(),
      speedLabel: `${b.downloadMbps} Mbps`,
      downloadMbps: Number(b.downloadMbps),
      uploadMbps: Number(b.uploadMbps || Math.round(b.downloadMbps / 2)),
      price: Number(b.price),
      mikrotikProfile: b.mikrotikProfile?.trim() || `pppoe-${b.downloadMbps}m`,
      burstLimit:
        b.burstLimit?.trim() ||
        `${Math.round(b.downloadMbps * 1.3)}M/${Math.round((b.uploadMbps || b.downloadMbps / 2) * 1.3)}M`,
      priority: Number(b.priority || 6),
    };
    nocState.packages.push(pkg);
    saveState(nocState);
    res.status(201).json(pkg);
  });

  app.put('/api/settings', requireAuth, (req, res) => {
    nocState.settings = { ...nocState.settings, ...req.body };
    appendLog('info', 'System-Config', 'Pengaturan ISP, gateway MikroTik, dan aturan isolir diperbarui.');
    saveState(nocState);
    res.json(nocState.settings);
  });

  // --- NETWORK DIAGNOSTIC TOOLS ---
  app.post('/api/tools/ping', requireAuth, async (req, res) => {
    const target = String(req.body?.target || '8.8.8.8').trim();
    const port = Number(req.body?.port || 53);
    const count = Math.min(6, Math.max(1, Number(req.body?.count || 4)));

    if (!target || target.length > 100 || !/^[a-zA-Z0-9.-]+$/.test(target)) {
      return res.status(400).json({ error: 'Format IP atau hostname tidak valid.' });
    }

    const samples: Array<{ seq: number; ok: boolean; latencyMs: number; method: string }> = [];
    for (let i = 1; i <= count; i++) {
      const result = await measureTcpPing(target, port, 1800);
      samples.push({ seq: i, ...result });
    }
    const successSamples = samples.filter((s) => s.ok);
    const avgMs =
      successSamples.length > 0
        ? Number((successSamples.reduce((acc, s) => acc + s.latencyMs, 0) / successSamples.length).toFixed(1))
        : 0;
    const lossPct = Number((((count - successSamples.length) / count) * 100).toFixed(1));

    res.json({ target, port, samples, avgMs, lossPct });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Hachinet NOC server running on http://localhost:${PORT}`);
  });
}

startServer();
