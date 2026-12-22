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
  created_at: string;
  updated_at: string;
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

export interface ImportParticipantRow {
  ticket_code: string;
  bib_number: string;
  full_name: string;
  nik_ktp: string;
  category: string;
  jersey_size: string;
  gender?: string;
  phone?: string;
  email?: string;
  community?: string;
  notes?: string;
}
