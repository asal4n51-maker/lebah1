export type DeviceCategory = 'router' | 'olt' | 'ap' | 'switch';
export type DeviceStatus = 'online' | 'warning' | 'offline';

export interface RouterDevice {
  id: string;
  name: string;
  model: string;
  category: DeviceCategory;
  ipAddress: string;
  macAddress: string;
  osVersion: string;
  location: string;
  status: DeviceStatus;
  cpuLoad: number;
  memoryUsage: number;
  temperatureC: number;
  voltageV: number;
  uptimeSeconds: number;
  pingMs: number;
  packetLoss: number;
  activeSessions: number;
  rxMbps: number;
  txMbps: number;
  parentId?: string;
  ponType?: 'EPON' | 'GPON';
  oltProtocol?: 'Telnet' | 'SNMPv2' | 'Web-API' | 'SSH';
  oltPort?: number;
}

export interface TrafficPoint {
  time: string;
  rxMbps: number;
  txMbps: number;
}

export interface NetworkInterface {
  id: string;
  routerId: string;
  name: string;
  description: string;
  type: 'wan' | 'lan' | 'pon' | 'wireless';
  capacityMbps: number;
  rxMbps: number;
  txMbps: number;
  linkUp: boolean;
  history: TrafficPoint[];
}

export type CustomerStatus = 'active' | 'offline' | 'isolated';
export type OntConfigStatus = 'configured' | 'unconfigured' | 'rebooting';

export interface PPPoECustomer {
  id: string;
  name: string;
  nik: string;
  username: string;
  password: string;
  phone: string;
  address: string;
  rtRw: string;
  coordinates: string;
  ipAddress: string;
  macAddress: string;
  packageId: string;
  odpId: string;
  odpPort: number;
  opticalDbm: number;
  ontModel: string;
  ontSn: string;
  ontTemperatureC: number;
  ontConfigStatus: OntConfigStatus;
  ontMode: 'Route (PPPoE)' | 'Bridge';
  vlanId: number;
  wifiSsid: string;
  wifiPassword: string;
  remoteWebEnabled: boolean;
  status: CustomerStatus;
  uptimeSeconds: number;
  rxMbps: number;
  txMbps: number;
  monthlyUsageGb: number;
  trafficHistory: TrafficPoint[];
  joinDate: string;
  dueDay: number;
  notes: string;
  ontIpAddress?: string;
  ponType?: 'EPON' | 'GPON';
  oltRxDbm?: number;
  ontTxDbm?: number;
  laserBiasMa?: number;
  ontVoltageV?: number;
  wifiClientsCount?: number;
}

export type RegistrationStatus = 'pending_survey' | 'ready_install' | 'activated' | 'cancelled';

export interface CustomerRegistration {
  id: string;
  regNo: string;
  name: string;
  nik: string;
  phone: string;
  address: string;
  rtRw: string;
  coordinates: string;
  packageId: string;
  odpId: string;
  plannedPort: number;
  plannedUsername: string;
  plannedPassword: string;
  ontModel: string;
  ontSn: string;
  installationFee: number;
  dueDay: number;
  notes: string;
  status: RegistrationStatus;
  registeredAt: string;
  activatedAt?: string;
  customerId?: string;
}

export interface VpnMikrotikEntry {
  id: string;
  ipAddress: string;
  name: string;
  hasPassword: boolean;
  status: 'connected' | 'disconnected';
  latencyMs: number;
  lastConnectedAt?: string;
}

export interface AutoSyncMikrotikEntry {
  id: string;
  ipAddress: string;
  name: string;
  hasPassword: boolean;
  autoSyncEnabled: boolean;
  status: 'synced' | 'pending' | 'error';
  lastSyncedAt?: string;
  syncedItemsCount: number;
}

export type AccountRole = 'developer' | 'admin' | 'teknisi' | 'billing' | 'operator';

export interface UserAccountPublic {
  id: string;
  username: string;
  fullName: string;
  role: AccountRole;
  isActive: boolean;
  createdAt: string;
  lastLoginAt?: string;
}

export interface UserAccountStored extends UserAccountPublic {
  passwordHash: string;
  passwordSalt: string;
}

export type VoucherStatus = 'unused' | 'active' | 'expired';

export interface HotspotVoucher {
  id: string;
  code: string;
  profileName: string;
  durationLabel: string;
  price: number;
  bandwidthLimit: string;
  status: VoucherStatus;
  activeIp?: string;
  activeMac?: string;
  deviceName?: string;
  uptimeSeconds: number;
  dataUsedMb: number;
  createdAt: string;
}

export interface OdcNode {
  id: string;
  code: string;
  name: string;
  routerId: string;
  oltName: string;
  ponPort: string;
  splitterRatio: '1:2' | '1:4' | '1:8';
  avgDbm: number;
  status: 'normal' | 'warning' | 'los';
}

export interface OdpNode {
  id: string;
  code: string;
  name: string;
  area: string;
  odcId?: string;
  parentOltId: string;
  ponPort: string;
  splitterRatio: '1:4' | '1:8' | '1:16';
  totalPorts: number;
  avgDbm: number;
  status: 'normal' | 'warning' | 'los';
  x: number;
  y: number;
}

export interface ServicePackage {
  id: string;
  name: string;
  speedLabel: string;
  downloadMbps: number;
  uploadMbps: number;
  price: number;
  mikrotikProfile: string;
  burstLimit: string;
  priority: number;
}

export type InvoiceStatus = 'paid' | 'unpaid' | 'overdue';

export interface BillingInvoice {
  id: string;
  invoiceNo: string;
  customerId: string;
  customerName: string;
  period: string;
  packageName: string;
  amount: number;
  dueDate: string;
  paidAt?: string;
  paymentMethod?: 'Tunai' | 'Transfer BCA' | 'QRIS' | 'DANA';
  status: InvoiceStatus;
}

export interface ExpenseRecord {
  id: string;
  title: string;
  category: 'Bandwidth Upstream' | 'Listrik & Sewa' | 'Perangkat & Kabel' | 'Gaji Teknisi';
  amount: number;
  date: string;
  notes: string;
}

export type TicketPriority = 'high' | 'medium' | 'low';
export type TicketStatus = 'open' | 'in_progress' | 'resolved';

export interface SupportTicket {
  id: string;
  ticketNo: string;
  customerId: string;
  customerName: string;
  category: 'LOS Merah / Fiber Putus' | 'Internet Lambat' | 'Router / ONT Mati' | 'Ganti Password WiFi' | 'Tagihan & Isolir';
  priority: TicketPriority;
  status: TicketStatus;
  technician: string;
  description: string;
  resolutionNote?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SyslogEntry {
  id: string;
  timestamp: string;
  level: 'info' | 'warning' | 'critical';
  source: string;
  message: string;
}

export interface NocSettings {
  ispName: string;
  areaName: string;
  mikrotikHost: string;
  mikrotikApiPort: number;
  mikrotikUser: string;
  pollingIntervalSec: number;
  autoIsolateEnabled: boolean;
  graceDays: number;
  alertThresholdDbm: number;
  whatsappTemplate: string;
}

export interface WaGatewayConfig {
  provider: 'Fonnte' | 'Wablas' | 'Baileys / Self-Hosted' | 'Whacenter';
  apiUrl: string;
  senderNumber: string;
  hasApiKey: boolean;
  enabled: boolean;
  autoRemindH3: boolean;
  autoNotifyIsolate: boolean;
  autoNotifyPaid: boolean;
  lastTestAt?: string;
  lastStatus: 'connected' | 'disconnected' | 'error';
}

export interface WaGatewayLog {
  id: string;
  timestamp: string;
  targetPhone: string;
  customerName: string;
  type: 'Tagihan' | 'Isolir' | 'Lunas' | 'Test';
  message: string;
  status: 'sent' | 'failed';
  detail: string;
}

export interface NocState {
  routers: RouterDevice[];
  interfaces: NetworkInterface[];
  customers: PPPoECustomer[];
  registrations: CustomerRegistration[];
  vpnTunnels: VpnMikrotikEntry[];
  autoSyncProfiles: AutoSyncMikrotikEntry[];
  accounts: UserAccountPublic[];
  vouchers: HotspotVoucher[];
  odcs: OdcNode[];
  odps: OdpNode[];
  packages: ServicePackage[];
  invoices: BillingInvoice[];
  expenses: ExpenseRecord[];
  tickets: SupportTicket[];
  logs: SyslogEntry[];
  settings: NocSettings;
  waGateway: WaGatewayConfig;
  waLogs: WaGatewayLog[];
  lastUpdated: string;
}
