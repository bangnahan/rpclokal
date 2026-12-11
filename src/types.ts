export type CollectionStatus = 'PENDING' | 'COLLECTED' | 'COLLECTED_PROXY';

export interface Participant {
  id: number;
  ticket_code: string;
  bib_number: string;
  full_name: string;
  nik_ktp: string;
  category: string;
  jersey_size: string;
  gender: string;
  phone: string;
  email: string;
  community: string;
  notes: string;
  status: CollectionStatus;
  collected_at: string | null;
  desk_name: string | null;
  officer_name: string | null;
  proxy_name: string | null;
  proxy_nik: string | null;
  proxy_notes: string | null;
}

export interface AuditLog {
  id: number;
  participant_id: number;
  ticket_code: string;
  bib_number: string;
  full_name: string;
  action: 'COLLECT' | 'COLLECT_PROXY' | 'UNDO';
  desk_name: string;
  officer_name: string;
  details: string;
  created_at: string;
}

export interface DashboardData {
  summary: {
    total: number;
    pending: number;
    collected_self: number;
    collected_proxy: number;
    collected_total: number;
  };
  byCategory: Array<{ category: string; total: number; collected: number; pending: number }>;
  byJersey: Array<{ jersey_size: string; total: number; collected: number; remaining: number }>;
  byDesk: Array<{ desk_name: string; count: number }>;
  recentLogs: AuditLog[];
}

export interface NetworkEndpoint {
  label: string;
  ip: string;
  httpUrl: string;
  httpsUrl: string;
  httpQrDataUrl: string;
  httpsQrDataUrl: string;
}
