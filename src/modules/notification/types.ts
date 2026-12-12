export type NotificationItem = {
  id: number;
  source: "notification" | "report";
  kind: string;
  title: string;
  body: string;
  href: string | null;
  isRead: boolean;
  createdAt: string;
};
