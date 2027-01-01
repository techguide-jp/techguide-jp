import type { MonthlyLetterImage } from "$lib/monthlyLetterImage";
import type {
  MonthlyLetterSubmissionStatus,
  MonthlyLetterTemplates,
} from "$lib/monthlyLetter";

export type NotificationType =
  | "settlement_submitted"
  | "settlement_approved"
  | "settlement_paid"
  | "monthly_submission_reminder"
  | "monthly_letter_missing"
  | "supplemental_payment_scheduled"
  | "supplemental_payment_paid";

export type NotificationMessage = {
  subject: string;
  text: string;
  html: string;
};

export type SettlementNotificationInput = {
  type: NotificationType;
  operationId: string;
  month: string;
  assigneeLogin: string;
  workerDisplayName: string;
  occurredAt: Date;
  taxExcludedYen: number;
  taxIncludedYen: number;
  scheduledDate?: string;
  paidOn?: string;
  workerComment?: string;
  isRepeat?: boolean;
  hasPaymentNotice?: boolean;
  supplementalPaymentId?: string;
  monthlyLetterBody?: string;
  monthlyLetterImage?: MonthlyLetterImage & { version: number };
  monthlyLetterTemplates?: MonthlyLetterTemplates;
  monthlySubmissionStatus?: MonthlyLetterSubmissionStatus;
};
