import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';

export type PortalArea = 'STAFF' | 'FAMILY';
export type PortalRole = 'SECRETARIA' | 'TESORERIA' | 'FAMILY';

export interface PortalSession {
  username: string;
  displayName: string;
  role: PortalRole;
  csrf: string;
}

export interface Conversation {
  reference: string;
  channel: 'WEB_CHAT' | 'MESSENGER' | 'WHATSAPP';
  assignedTo: string | null;
  state: 'OPEN' | 'CLOSED';
  handoffRequested: boolean;
  updatedAt: string;
}

export interface ChatMessage {
  id: number;
  direction: 'INBOUND' | 'OUTBOUND';
  body: string;
  delivery: 'RECEIVED' | 'PENDING' | 'SENT' | 'FAILED' | 'EXPIRED' | 'UNCERTAIN';
  senderRole: 'BOT' | 'STAFF' | null;
  createdAt: string;
}

export interface StaffThread {
  conversation: Conversation;
  messages: ChatMessage[];
}

export interface WebChat {
  assigned: boolean;
  closed: boolean;
  messages: ChatMessage[];
}

export interface Announcement {
  id: number;
  title: string;
  body: string;
  publishedAt: string;
  accountCode: string | null;
  studentCode: string | null;
}

export interface Student {
  code: string;
  accountCode: string;
  name: string;
}

export interface TreasuryPreview {
  token: string;
  count: number;
  total: number;
  families: number;
  zeroBalances: number;
  rows: { accountCode: string; studentCode: string; period: string; amount: number; number: number; concept: string | null; dueDate: string | null }[];
}

export interface ArcoItem {
  id: number; codigo: string; tipo: string; estado: string; nombre: string; documento: string;
  correo: string; detalle: string; fechaLimite: string; createdAt: string;
}

export interface StaffView {
  arco: ArcoItem[];
  conversations: Conversation[];
  imports: { id: number; count: number; importedAt: string; reversedAt: string | null; reversible: boolean }[];
  announcements: Announcement[];
  families: { code: string; name: string }[];
  students: Student[];
  inviteFamilies: { code: string; name: string; students: string | null }[];
}

export interface FamilyView {
  announcements: Announcement[];
  balances: { period: string; amount: number; importedAt: string; concept: string | null; dueDate: string | null }[];
  students: Student[];
  selectedStudent: string | null;
}

@Injectable({ providedIn: 'root' })
export class AreaApi {
  private readonly http = inject(HttpClient);
  private readonly root = '/api/portal';

  get<T>(path: string): Promise<T> {
    return firstValueFrom(this.http.get<T>(this.root + path, { transferCache: false }));
  }

  post<T>(path: string, data: unknown, csrf?: string): Promise<T> {
    const headers: Record<string, string> = { 'X-Requested-With': 'DoraPortal' };
    if (csrf) {
      headers['X-Portal-CSRF'] = csrf;
    }
    return firstValueFrom(this.http.post<T>(this.root + path, data, { headers }));
  }
}

export function portalError(error: unknown, fallback: string): string {
  if (error instanceof HttpErrorResponse) {
    if (error.status === 429) return 'Has realizado varios envíos. Espera un minuto para volver a intentarlo.';
    if (error.status >= 400 && error.status < 500 && typeof error.error?.detail === 'string') {
      return error.error.detail;
    }
    if (error.status === 502 && typeof error.error?.detail === 'string') return error.error.detail;
  }
  return fallback;
}

export function channelName(channel: Conversation['channel']): string {
  return { WEB_CHAT: 'Chat web', MESSENGER: 'Messenger', WHATSAPP: 'WhatsApp' }[channel];
}
