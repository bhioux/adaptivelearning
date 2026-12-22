import { useEffect, useState } from "react";
import { listCourses, type CourseSummary } from "../api";

const GRADIENTS = [
  "linear-gradient(135deg, #f5bca4, #0056d2)",
  "linear-gradient(135deg, #c9f5e9, #28a745)",
  "linear-gradient(135deg, #e8f0fc, #4d7bc8)",
  "linear-gradient(135deg, #f5c4a0, #a54724)",
];

export function Dashboard() {
  const [courses, setCourses] = useState<CourseSummary[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    listCourses()
      .then((data) => setCourses(data.courses))
      .catch(() => setCourses([]))
      .finally(() => setLoading(false));
  }, []);

  return (
    <main className="container">
      <section className="pad-top-8 pad-x-6">
        <h1 className="heading-lg">Hello Samira</h1>
        <p className="muted text-sm">Your adaptive learning path — continue where you left off</p>
        <div className="card continue-card" style={{ marginTop: "var(--space-5)" }}>
          <div className="thumb">
            <span className="play-btn" role="button" aria-label="Resume lesson"></span>
          </div>
          <div className="pad">
            <div className="row wrap justify-between">
              <h2 className="heading-md" style={{ fontSize: "var(--text-heading-lg)" }}>
                Calculus I · Limits and Continuity
              </h2>
              <div className="progress-ring" style={{ "--progress-deg": "68deg", "--ring-size": "56px" } as React.CSSProperties}>
                <span className="ring-label">68%</span>
              </div>
            </div>
            <div className="muted text-sm">Prof. Sedgewick · 12 lessons · Advanced pacing</div>
            <div className="progress-bar"><div className="bar" style={{ width: "68%" }}></div></div>
            <div className="row" style={{ marginTop: "var(--space-4)" }}>
              <button className="btn btn--primary">Resume lesson</button>
              <button className="btn">Review summary</button>
              <button className="btn btn--ghost" id="toast-complete">Mark as complete</button>
            </div>
          </div>
        </div>

        <div className="dash-stats pad-top-6" role="status">
          <div className="stat-tile"><span className="stat-value">58%</span><span className="stat-label">Progress to next level</span></div>
          <div className="stat-tile"><span className="stat-value">12</span><span className="stat-label">Lessons this week</span></div>
          <div className="stat-tile"><span className="stat-value">14</span><span className="stat-label">Study hours/week</span></div>
          <div className="stat-tile"><span className="stat-value">3</span><span className="stat-label">Streak (days)</span></div>
        </div>
      </section>

      <section className="pad-top-8 pad-x-6">
        <div className="row wrap justify-between">
          <h2 className="heading-lg">Continue learning</h2>
          <a className="btn btn--ghost" href="#/courses">My courses →</a>
        </div>
        <div className="dash-grid pad-top-4">
          {loading && <p className="muted">Loading…</p>}
          {!loading && courses.length === 0 && (
            <p className="muted">No courses published yet.</p>
          )}
          {courses.map((course, index) => (
            <a
              key={course.id}
              className="course-card"
              href={`#/courses/${course.id}`}
              style={{ background: GRADIENTS[index % GRADIENTS.length] }}
            >
              <div className="course-body">
                <h3 className="course-title">{course.title}</h3>
                <div className="course-meta">
                  <span className="course-rating">⭐ 4.8</span>
                  <span className="muted text-xs">{course.modules.length} modules</span>
                  <span className="muted text-xs">{course.level || "Self-paced"}</span>
                </div>
              </div>
            </a>
          ))}
        </div>
      </section>

      <section className="pad-top-8 pad-x-6">
        <h2 className="heading-lg">Recommended for you</h2>
        <div className="dash-grid pad-top-4">
          <a className="course-card" href="#/courses" style={{ background: "linear-gradient(135deg, #f5c4a0, #a54724)" }}>
            <div className="course-body">
              <h3 className="course-title">Intro to Quantum Computing</h3>
              <div className="course-meta">
                <span className="course-rating">⭐ 4.85</span>
                <span className="muted text-xs">9 lessons · Beginner</span>
              </div>
            </div>
          </a>
          <a className="course-card" href="#/courses" style={{ background: "linear-gradient(135deg, #ffe4d0, #c6872c)" }}>
            <div className="course-body">
              <h3 className="course-title">Persuasive Speaking</h3>
              <div className="course-meta">
                <span className="course-rating">⭐ 4.75</span>
                <span className="muted text-xs">14 lessons · Lectures</span>
              </div>
            </div>
          </a>
          <a className="course-card" href="#/courses" style={{ background: "linear-gradient(135deg, #f0e6ff, #6c4fc5)" }}>
            <div className="course-body">
              <h3 className="course-title">Yoga &amp; Mindfulness</h3>
              <div className="course-meta">
                <span className="course-rating">⭐ 5.0</span>
                <span className="muted text-xs">5 lessons · Guides</span>
              </div>
            </div>
          </a>
        </div>
      </section>

      <section className="pad-top-8 pad-x-6">
        <div className="row wrap justify-between">
          <h2 className="heading-lg">Your feed</h2>
          <a className="btn btn--ghost" href="#/feed">See full feed →</a>
        </div>
        <div className="dash-grid pad-top-4">
          <a className="feed-card" href="#/feed">
            <div className="feed-thumb feed-thumb--1"></div>
            <div className="feed-body">
              <div className="row"><span className="badge">Tech</span><span className="badge">Science</span></div>
              <h3 className="course-title" style={{ fontSize: "var(--text-body)" }}>NVIDIA's Blackwell Push: Is the H100 Dead Yet?</h3>
              <p className="muted text-sm">MoE pricing shifts ripple across the stack — a breakdown for engineers and learners.</p>
              <div className="row wrap"><span className="badge">3.2k views</span></div>
            </div>
          </a>
          <a className="feed-card" href="#/feed">
            <div className="feed-thumb feed-thumb--2"></div>
            <div className="feed-body">
              <div className="row"><span className="badge">Sports</span><span className="badge">Culture</span></div>
              <h3 className="course-title" style={{ fontSize: "var(--text-body)" }}>The Oberlin Winter Classic: A Local Story</h3>
              <p className="muted text-sm">Heart-warming recap of the ice arena finals, team sport, and community traditions.</p>
              <div className="row wrap"><span className="badge">980 views</span></div>
            </div>
          </a>
        </div>
      </section>
    </main>
  );
}