/**
 * Notification Preferences page — toggle email/push channels and muted topics.
 */

import { useState } from "react";
import { DashboardLayout } from "../../layouts/DashboardLayout";
import { Card, CardHeader, CardBody, Button, Spinner } from "../../components/ui";
import { useApiQuery, useApiMutation } from "../../hooks/useApi";
import { useToast } from "../../hooks/useToast";

interface NotificationPrefs {
  channels: string[];
  muted: string[];
}

const AVAILABLE_CHANNELS = ["email", "push"] as const;
const AVAILABLE_TOPICS = ["reminders", "progress_reports", "announcements", "live_classes"] as const;

function toggle(list: string[], value: string): string[] {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
}

export function NotificationPrefsPage() {
  const { success: showSuccess, error: showError } = useToast();

  const prefsQuery = useApiQuery<NotificationPrefs>(["notification-prefs"], "/api/v1/notifications/prefs");

  const [channels, setChannels] = useState<string[]>([]);
  const [muted, setMuted] = useState<string[]>([]);
  const [initialized, setInitialized] = useState(false);

  if (prefsQuery.data && !initialized) {
    setChannels(prefsQuery.data.channels ?? []);
    setMuted(prefsQuery.data.muted ?? []);
    setInitialized(true);
  }

  const saveMutation = useApiMutation<NotificationPrefs, NotificationPrefs>(
    "/api/v1/notifications/prefs",
    "PUT",
  );

  function handleSave() {
    saveMutation.mutate(
      { channels, muted },
      {
        onSuccess: () => showSuccess("Notification preferences saved"),
        onError: () => showError("Failed to save preferences"),
      },
    );
  }

  if (prefsQuery.isLoading) {
    return (
      <DashboardLayout>
        <div className="flex justify-center py-16">
          <Spinner />
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <h1 className="text-heading-lg font-bold text-text mb-6">Notification Preferences</h1>

      <div className="space-y-6 max-w-lg">
        <Card>
          <CardHeader>
            <h2 className="text-heading-sm font-semibold text-text">Channels</h2>
          </CardHeader>
          <CardBody>
            <p className="text-body-sm text-text-muted mb-4">
              Choose how you want to receive notifications.
            </p>
            <div className="space-y-3">
              {AVAILABLE_CHANNELS.map((channel) => (
                <label key={channel} className="flex items-center gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={channels.includes(channel)}
                    onChange={() => setChannels((prev) => toggle(prev, channel))}
                    className="h-4 w-4 rounded border-border text-primary focus:ring-primary"
                  />
                  <span className="text-body-sm text-text capitalize">{channel}</span>
                </label>
              ))}
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardHeader>
            <h2 className="text-heading-sm font-semibold text-text">Muted topics</h2>
          </CardHeader>
          <CardBody>
            <p className="text-body-sm text-text-muted mb-4">
              Topics checked here will be silenced across all channels.
            </p>
            <div className="space-y-3">
              {AVAILABLE_TOPICS.map((topic) => (
                <label key={topic} className="flex items-center gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={muted.includes(topic)}
                    onChange={() => setMuted((prev) => toggle(prev, topic))}
                    className="h-4 w-4 rounded border-border text-primary focus:ring-primary"
                  />
                  <span className="text-body-sm text-text capitalize">
                    {topic.replace(/_/g, " ")}
                  </span>
                </label>
              ))}
            </div>
          </CardBody>
        </Card>

        <Button
          onClick={handleSave}
          disabled={saveMutation.isPending}
          fullWidth
        >
          {saveMutation.isPending ? "Saving…" : "Save preferences"}
        </Button>
      </div>
    </DashboardLayout>
  );
}
