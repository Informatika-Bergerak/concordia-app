export type NotificationItem = {
  id: number;
  kind: string;
  title: string;
  body: string;
  href: string | null;
  isRead: boolean;
  createdAt: string;
};
