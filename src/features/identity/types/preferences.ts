import { z } from "zod";

export const NOTIFICATION_CATEGORIES = [
  "announcements",
  "missions",
  "reviews",
  "rewards",
  "system",
] as const;

export type NotificationCategory = (typeof NOTIFICATION_CATEGORIES)[number];

export interface NotificationCategoryMeta {
  category: NotificationCategory;
  label: string;
  description: string;
}

export const NOTIFICATION_CATEGORY_METAS: Record<
  NotificationCategory,
  NotificationCategoryMeta
> = {
  announcements: {
    category: "announcements",
    label: "Programme Announcements",
    description:
      "High-priority updates, schedule changes, and cohort broadcasts.",
  },
  missions: {
    category: "missions",
    label: "Daily Missions & Submissions",
    description:
      "Mission unlocks, submission deadlines, and feedback notifications.",
  },
  reviews: {
    category: "reviews",
    label: "Peer & Mentor Reviews",
    description: "Reviews requested, completed reviews, and rubric feedback.",
  },
  rewards: {
    category: "rewards",
    label: "XP & VC Awards",
    description:
      "Contribution recognitions, milestone bonuses, and wallet receipts.",
  },
  system: {
    category: "system",
    label: "System & Security Alerts",
    description: "Account activity, session changes, and governance updates.",
  },
};

export interface NotificationPreferenceItem {
  category: NotificationCategory;
  inAppEnabled: boolean;
  emailEnabled: boolean;
  updatedAt: string;
}

export interface NotificationPreferencesResponse {
  preferences: NotificationPreferenceItem[];
  isD09Resolved: boolean;
}

export const singlePreferenceSchema = z.object({
  category: z.enum(NOTIFICATION_CATEGORIES),
  inAppEnabled: z.boolean(),
  emailEnabled: z.boolean(),
});

export const updateNotificationPreferencesSchema = z.object({
  preferences: z.array(singlePreferenceSchema).min(1),
});

export type UpdateNotificationPreferencesInput = z.infer<
  typeof updateNotificationPreferencesSchema
>;

export interface SessionInfo {
  id: string;
  email: string;
  provider: string;
  lastSignInAt: string | null;
  createdAt: string;
  isCurrent: boolean;
  expiresAt: string | null;
}
