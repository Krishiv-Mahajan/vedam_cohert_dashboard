export type NotificationCategory =
  "learning" | "track_pod" | "rewards" | "announcement";

export type NotificationFilterTab =
  "all" | "unread" | "learning" | "track_pod" | "rewards" | "announcement";

export type DispatchAudienceType = "all_enrolled" | "track" | "pod" | "staff";

export interface NotificationInboxItem {
  recipientId: string;
  notificationId: string;
  title: string;
  neutralPreview: string;
  body: string | null;
  category: string;
  sensitivity: "normal" | "confidential";
  deepLink: string | null;
  readAt: string | null;
  createdAt: string;
}

export interface NotificationsInboxData {
  items: NotificationInboxItem[];
  unreadCount: number;
  totalCount: number;
  page: number;
  pageSize: number;
  activeFilter: NotificationFilterTab;
  isD09Resolved: boolean;
}

export interface DispatchAudienceOption {
  id: string;
  name: string;
  cohortId?: string | null;
}

export interface NotificationDispatchHistoryItem {
  id: string;
  title: string;
  category: string;
  neutralPreview: string;
  deepLink: string | null;
  cohortId: string | null;
  createdAt: string;
}

export interface NotificationDispatchDeskData {
  cohorts: DispatchAudienceOption[];
  tracks: DispatchAudienceOption[];
  pods: DispatchAudienceOption[];
  history: NotificationDispatchHistoryItem[];
  isD09Resolved: boolean;
  lookupError: string | null;
}
