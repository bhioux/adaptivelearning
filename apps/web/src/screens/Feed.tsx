import { useEffect, useState } from "react";
import { getFeed, putFeedPrefs, type FeedItem } from "../api";

export function Feed() {
  const [items, setItems] = useState<FeedItem[]>([]);
  const [topics, setTopics] = useState("");
  const [muted, setMuted] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = () => {
    getFeed()
      .then((data) => {
        setItems(data.items);
        if (data.prefs) {
          setTopics(data.prefs.topics.join(", "));
          setMuted(data.prefs.mutedSources.join(", "));
        }
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Failed to load feed"));
  };

  useEffect(load, []);

  const save = async () => {
    setMessage(null);
    try {
      await putFeedPrefs({
        topics: topics.split(",").map((t) => t.trim()).filter(Boolean),
        mutedSources: muted.split(",").map((t) => t.trim()).filter(Boolean),
      });
      setMessage("Preferences saved");
      load();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Save failed");
    }
  };

  return (
    <section className="pad-top-8">
      <h1 className="heading-xl">Social feed</h1>
      <p className="muted text-sm">Preference-based curation (RSS aggregator lands in Phase 4).</p>
      {error && <p className="form-error">{error}</p>}

      <div className="card pad-6 pad-top-4">
        <div className="field">
          <span>Topics (comma separated)</span>
          <input value={topics} onChange={(e) => setTopics(e.target.value)} placeholder="Science, Education" />
        </div>
        <div className="field pad-top-4">
          <span>Muted sources</span>
          <input value={muted} onChange={(e) => setMuted(e.target.value)} placeholder="Hacker News" />
        </div>
        <button className="btn btn--primary pad-top-4" onClick={() => void save()}>
          Save preferences
        </button>
        {message && <p className="muted text-sm pad-top-4">{message}</p>}
      </div>

      <div className="feed-list pad-top-8">
        {items.map((item) => (
          <article key={item.id} className="card feed-item">
            <div className="row">
              <span className="badge">{item.source}</span>
              <span className="muted text-xs">{new Date(item.publishedAt).toLocaleDateString()}</span>
            </div>
            <h2 className="heading-md">{item.title}</h2>
            <p className="muted text-sm">{item.description}</p>
            <a className="text-sm" href={item.url} target="_blank" rel="noreferrer">
              Read more →
            </a>
          </article>
        ))}
        {items.length === 0 && <p className="muted">No items.</p>}
      </div>
    </section>
  );
}