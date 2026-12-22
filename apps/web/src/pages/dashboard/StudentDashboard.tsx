/**
 * Student Dashboard — enrolled classes, progress stats, recent feed.
 */

import { DashboardLayout } from "../../layouts/DashboardLayout";
import { Card, CardHeader, CardBody, Spinner } from "../../components/ui";
import { useApiQuery } from "../../hooks/useApi";

interface ClassItem {
  id: string;
  title?: string;
  name?: string;
  armName?: string;
}

interface ProgressStats {
  score?: number;
  completion?: number;
  totalItems?: number;
  completedItems?: number;
}

interface FeedItem {
  id: string;
  content?: string;
  text?: string;
  createdAt?: string;
}

export function StudentDashboard() {
  const classes = useApiQuery<ClassItem[]>(["classes"], "/api/v1/classes");
  const progress = useApiQuery<ProgressStats>(["progress"], "/api/v1/progress");
  const feed = useApiQuery<FeedItem[]>(["feed"], "/api/v1/feed");

  return (
    <DashboardLayout>
      <h1 className="text-heading-lg font-bold text-text mb-6">Student Dashboard</h1>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Enrolled Classes */}
        <Card>
          <CardHeader>
            <h2 className="text-heading-sm font-semibold text-text">My Classes</h2>
          </CardHeader>
          <CardBody>
            {classes.isLoading && (
              <div className="flex justify-center py-4">
                <Spinner />
              </div>
            )}
            {classes.isError && (
              <p className="text-danger text-body-sm">Failed to load classes.</p>
            )}
            {classes.data && classes.data.length === 0 && (
              <p className="text-text-muted text-body-sm">No classes enrolled yet.</p>
            )}
            {classes.data && classes.data.length > 0 && (
              <ul className="space-y-2">
                {classes.data.map((cls) => (
                  <li key={cls.id} className="text-body-sm text-text">
                    <span className="font-medium">{cls.title ?? cls.name ?? cls.id}</span>
                    {cls.armName && (
                      <span className="ml-2 text-text-muted">— {cls.armName}</span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>

        {/* Progress Stats */}
        <Card>
          <CardHeader>
            <h2 className="text-heading-sm font-semibold text-text">My Progress</h2>
          </CardHeader>
          <CardBody>
            {progress.isLoading && (
              <div className="flex justify-center py-4">
                <Spinner />
              </div>
            )}
            {progress.isError && (
              <p className="text-danger text-body-sm">Failed to load progress.</p>
            )}
            {progress.data && (
              <dl className="space-y-2 text-body-sm">
                {progress.data.score !== undefined && (
                  <div className="flex justify-between">
                    <dt className="text-text-muted">Score</dt>
                    <dd className="font-semibold text-text">{progress.data.score}</dd>
                  </div>
                )}
                {progress.data.completion !== undefined && (
                  <div className="flex justify-between">
                    <dt className="text-text-muted">Completion</dt>
                    <dd className="font-semibold text-text">{progress.data.completion}%</dd>
                  </div>
                )}
                {progress.data.completedItems !== undefined && progress.data.totalItems !== undefined && (
                  <div className="flex justify-between">
                    <dt className="text-text-muted">Items completed</dt>
                    <dd className="font-semibold text-text">
                      {progress.data.completedItems} / {progress.data.totalItems}
                    </dd>
                  </div>
                )}
              </dl>
            )}
          </CardBody>
        </Card>

        {/* Recent Feed */}
        <Card className="md:col-span-2">
          <CardHeader>
            <h2 className="text-heading-sm font-semibold text-text">Recent Activity</h2>
          </CardHeader>
          <CardBody>
            {feed.isLoading && (
              <div className="flex justify-center py-4">
                <Spinner />
              </div>
            )}
            {feed.isError && (
              <p className="text-danger text-body-sm">Failed to load feed.</p>
            )}
            {feed.data && feed.data.length === 0 && (
              <p className="text-text-muted text-body-sm">No recent activity.</p>
            )}
            {feed.data && feed.data.length > 0 && (
              <ul className="space-y-3">
                {feed.data.slice(0, 5).map((item) => (
                  <li key={item.id} className="text-body-sm text-text border-b border-border-subtle pb-2 last:border-0">
                    <p>{item.content ?? item.text ?? "—"}</p>
                    {item.createdAt && (
                      <p className="text-text-dim text-caption mt-0.5">
                        {new Date(item.createdAt).toLocaleString()}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>
      </div>
    </DashboardLayout>
  );
}
