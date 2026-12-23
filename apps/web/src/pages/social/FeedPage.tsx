import { useState } from 'react';
import { DashboardLayout } from '../../layouts/DashboardLayout';
import { Card, CardHeader, CardBody, Spinner, Button } from '../../components/ui';
import { useApiQuery } from '../../hooks/useApi';
import { api, AppError } from '../../lib/api';

const TOPICS = ['Science', 'Technology', 'Education', 'Community', 'General'];

interface FeedItem {
  id: string;
  title: string;
  sourceName: string;
  source?: string;
  url: string;
  topics: string[];
  publishedAt: string;
  description?: string;
}

interface FeedPrefs {
  topics: string[];
  mutedSources: string[];
}

interface FeedResponse {
  items: FeedItem[];
  prefs: FeedPrefs | null;
}

export function FeedPage() {
  const [page, setPage] = useState(0);
  const LIMIT = 20;

  const feed = useApiQuery<FeedResponse>(['feed', page], `/api/v1/feed`);

  const [selectedTopics, setSelectedTopics] = useState<string[]>([]);
  const [mutedInput, setMutedInput] = useState('');
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [prefsMsg, setPrefsMsg] = useState('');

  const handleTopicToggle = (topic: string) => {
    setSelectedTopics((prev) =>
      prev.includes(topic) ? prev.filter((t) => t !== topic) : [...prev, topic]
    );
  };

  const handleSavePrefs = async () => {
    setSavingPrefs(true);
    setPrefsMsg('');
    try {
      const mutedSources = mutedInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      await api.put('/api/v1/feed/prefs', { topics: selectedTopics, mutedSources });
      setPrefsMsg('Preferences saved.');
      feed.refetch();
    } catch (err) {
      setPrefsMsg(err instanceof AppError ? err.message : 'Failed to save preferences.');
    } finally {
      setSavingPrefs(false);
    }
  };

  const items = feed.data?.items ?? [];
  const pagedItems = items.slice(page * LIMIT, page * LIMIT + LIMIT);

  return (
    <DashboardLayout>
      <h1 className="text-heading-lg font-bold text-text mb-6">News Feed</h1>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Preferences sidebar */}
        <Card className="lg:col-span-1">
          <CardHeader>
            <h2 className="text-heading-sm font-semibold text-text">Preferences</h2>
          </CardHeader>
          <CardBody className="flex flex-col gap-4">
            <div>
              <p className="text-body-sm font-medium text-text-muted mb-2">Topics</p>
              <div className="flex flex-col gap-1">
                {TOPICS.map((topic) => (
                  <label key={topic} className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selectedTopics.includes(topic)}
                      onChange={() => handleTopicToggle(topic)}
                      className="accent-primary"
                    />
                    <span className="text-body-sm text-text">{topic}</span>
                  </label>
                ))}
              </div>
            </div>
            <div>
              <p className="text-body-sm font-medium text-text-muted mb-1">Muted Sources</p>
              <input
                className="border border-border-subtle rounded-md px-3 py-2 text-body-sm bg-surface text-text w-full"
                placeholder="Comma-separated source names"
                value={mutedInput}
                onChange={(e) => setMutedInput(e.target.value)}
              />
            </div>
            <Button onClick={handleSavePrefs} disabled={savingPrefs}>
              {savingPrefs ? 'Saving...' : 'Save Preferences'}
            </Button>
            {prefsMsg && <p className="text-body-sm text-text-muted">{prefsMsg}</p>}
          </CardBody>
        </Card>

        {/* Feed */}
        <div className="lg:col-span-3 flex flex-col gap-4">
          {feed.isLoading && <div className="flex justify-center py-8"><Spinner /></div>}
          {feed.isError && <p className="text-danger text-body-sm">Failed to load feed.</p>}
          {!feed.isLoading && items.length === 0 && (
            <p className="text-text-muted text-body-sm">No news items yet. Check back after the first ingest.</p>
          )}
          {pagedItems.map((item) => (
            <Card key={item.id}>
              <CardBody className="flex flex-col gap-1">
                <a
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-body-sm font-medium text-text hover:underline"
                >
                  {item.title}
                </a>
                <div className="flex gap-3">
                  <span className="text-caption text-text-muted">{item.sourceName ?? item.source}</span>
                  <span className="text-caption text-text-dim">
                    {new Date(item.publishedAt).toLocaleDateString()}
                  </span>
                </div>
                {item.topics.length > 0 && (
                  <div className="flex flex-wrap gap-1 mt-1">
                    {item.topics.map((t) => (
                      <span key={t} className="px-1.5 py-0.5 rounded text-caption bg-surface-2 text-text-muted">{t}</span>
                    ))}
                  </div>
                )}
                {item.description && (
                  <p className="text-caption text-text-muted mt-1 line-clamp-2">{item.description}</p>
                )}
              </CardBody>
            </Card>
          ))}
          {items.length > LIMIT && (
            <div className="flex gap-2 justify-center mt-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page === 0}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
              >
                Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={(page + 1) * LIMIT >= items.length}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </Button>
            </div>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}
