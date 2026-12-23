/**
 * Student Dashboard — enrolled classes, progress stats, news feed.
 */

import { Link } from 'react-router-dom';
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
  title?: string;
  sourceName?: string;
  source?: string;
  url?: string;
  topics?: string[];
  publishedAt?: string;
  content?: string;
  text?: string;
  createdAt?: string;
}

export function StudentDashboard() {
  const classes = useApiQuery<ClassItem[]>(["classes"], "/api/v1/classes");
  const progress = useApiQuery<ProgressStats>(["progress"], "/api/v1/progress");
  const feed = useApiQuery<{ items: FeedItem[]; prefs: unknown }>(['feed'], '/api/v1/feed');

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

        {/* News Feed */}
        <Card className="md:col-span-2">
          <CardHeader className="flex items-center justify-between">
            <h2 className="text-heading-sm font-semibold text-text">News Feed</h2>
            <Link to="/feed" className="text-body-sm text-primary hover:underline">View all</Link>
          </CardHeader>
          <CardBody>
            {feed.isLoading && (
              <div className="flex justify-center py-4"><Spinner /></div>
            )}
            {feed.isError && (
              <p className="text-danger text-body-sm">Failed to load feed.</p>
            )}
            {feed.data && feed.data.items.length === 0 && (
              <p className="text-text-muted text-body-sm">No news yet.</p>
            )}
            {feed.data && feed.data.items.length > 0 && (
              <ul className="space-y-3">
                {feed.data.items.slice(0, 5).map((item) => (
                  <li key={item.id} className="border-b border-border-subtle pb-3 last:border-0">
                    {item.url ? (
                      <a href={item.url} target="_blank" rel="noopener noreferrer" className="text-body-sm font-medium text-text hover:underline">
                        {item.title ?? item.content ?? '—'}
                      </a>
                    ) : (
                      <p className="text-body-sm font-medium text-text">{item.title ?? item.content ?? '—'}</p>
                    )}
                    <div className="flex gap-3 mt-0.5">
                      {(item.sourceName ?? item.source) && (
                        <span className="text-caption text-text-muted">{item.sourceName ?? item.source}</span>
                      )}
                      {(item.publishedAt ?? item.createdAt) && (
                        <span className="text-caption text-text-dim">
                          {new Date(item.publishedAt ?? item.createdAt!).toLocaleDateString()}
                        </span>
                      )}
                    </div>
                    {item.topics && item.topics.length > 0 && (
                      <div className="flex flex-wrap gap-1 mt-1">
                        {item.topics.map((t) => (
                          <span key={t} className="px-1.5 py-0.5 rounded text-caption bg-surface-2 text-text-muted">{t}</span>
                        ))}
                      </div>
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
