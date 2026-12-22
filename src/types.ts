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
  checked_out_at: string | null;
  checkout_desk: string | null;
  checkout_officer: string | null;
}

export interface AuditLog {
  id: number;
  participant_id: number;
  ticket_code: string;
  bib_number: string;
  full_name: string;
  action: 'COLLECT' | 'COLLECT_PROXY' | 'CHECKOUT' | 'UNDO';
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
    checked_out: number;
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

export type Role = 'admin' | 'staff';

export type CheckoutParticipant = Pick<
  Participant,
  | 'id'
  | 'bib_number'
  | 'full_name'
  | 'category'
  | 'jersey_size'
  | 'status'
  | 'collected_at'
  | 'desk_name'
  | 'proxy_name'
  | 'checked_out_at'
  | 'checkout_desk'
>;

/** Hasil pencarian; NIK sudah disamarkan server. */
export type SearchResult = Pick<
  Participant,
  'id' | 'full_name' | 'bib_number' | 'category' | 'jersey_size' | 'status' | 'nik_ktp'
>;
