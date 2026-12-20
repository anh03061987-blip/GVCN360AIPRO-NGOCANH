export type EventDomain = 'attendance' | 'cleaning' | 'labor' | 'emulation' | 'academic';
export type EventSession = 'morning' | 'afternoon' | 'unknown';
export type TimePrecision = 'date_session_period' | 'date_session' | 'date_period' | 'date_only' | 'missing_date';
export type VerificationStatus = 'pending' | 'needs_confirmation' | 'needs_revision' | 'approved' | 'rejected' | 'cancelled' | 'needs_reconciliation' | 'recorded' | 'unknown';

/** Read-only source projection. No point application, writes or automatic merge. */
export interface NormalizedCrossSourceEvent {
  sourceEventId: string;
  candidateKey: string; // exact candidate bucket, never proof of duplication; empty if unsafe identity/date
  canonicalEventId?: string; // reserved for later explicit GVCN resolution
  ownerUid: string;
  workspaceId: string;
  classId: string;
  academicYearId: string;
  studentId: string;
  studentCode: string;
  studentName?: string;
  teamId: number; // 0 = unresolved
  eventDate: string;
  weekNumber: number | null;
  weekLabel: string | null;
  session: EventSession;
  period: number | null;
  dutyShiftId?: string;
  eventDomain: EventDomain;
  eventCategoryKey: string;
  eventMatchGroup: string; // CP/KP/unverified share a group, not a final classification
  originalContent: string;
  normalizedContent: string;
  sourceRole: string;
  sourceCollection: string;
  sourceRecordId: string;
  sourceItemId?: string;
  sourceStatus: string;
  sourceKind?: string;
  sourceCategoryId?: string;
  sourceCategoryName?: string;
  attendanceRefId?: string;
  sourceTicketId?: string;
  verificationStatus: VerificationStatus;
  timePrecision: TimePrecision;
  needsReconciliation: boolean;
  configuredPoint: number | null; // exact source value, null = absent
  approvedPoint: number | null; // historical source value, not a new score
  pointDeductionApplied: 0; // normalizer NEVER applies points
  reconciliationNote?: string;
}
