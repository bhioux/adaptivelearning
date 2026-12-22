import { useEffect, useState } from "react";
import { getNotifications, markAllNotificationsRead, markNotificationRead, type NotificationItem } from "../api";

export function Inbox() {
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unread, setUnread] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const load = () => {
    getNotifications()
      .then((data) => {
        setItems(data.notifications);
        setUnread(data.unread);
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Failed to load inbox"));
  };

  useEffect(load, []);

  const readOne = async (id: string) => {
    await markNotificationRead(id).catch(() => undefined);
    load();
  };

  const readAll = async () => {
    await markAllNotificationsRead().catch(() => undefined);
    load();
  };

  return (
    <section className="pad-top-8">
      <div className="row">
        <h1 className="heading-xl">Inbox</h1>
        <span className="status-pill">{unread} unread</span>
      </div>
      <p className="muted text-sm">Push, email, and in-app notifications (OneSignal/Resend land in Phase 2 hardening).</p>
      {error && <p className="form-error">{error}</p>}

      <div className="row pad-top-4">
        <button className="btn" onClick={() => void readAll()}>
          Mark all read
        </button>
      </div>

      <div className="stack pad-top-8">
        {items.length === 0 && <p className="muted">No notifications.</p>}
        {items.map((item) => (
          <article key={item.id} className={`card notif ${item.read ? "" : "notif--unread"}`}>
            <div className="row">
              <span className="badge">{item.channel}</span>
              <span className="muted text-xs">{new Date(item.createdAt).toLocaleString()}</span>
            </div>
            <h2 className="heading-md">{item.title}</h2>
            {item.body && <p className="muted text-sm">{item.body}</p>}
            {!item.read && (
              <button className="btn pad-top-4" onClick={() => void readOne(item.id)}>
                Mark read
              </button>
            )}
          </article>
        ))}
      </div>
    </section>
  );
}