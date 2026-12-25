/**
 * Public landing page — shown at / for unauthenticated visitors.
 */

import { Link } from "react-router-dom";
import {
  AcademicCapIcon,
  VideoCameraIcon,
  EyeIcon,
  NewspaperIcon,
  TrophyIcon,
  ShieldCheckIcon,
  UserGroupIcon,
  WrenchScrewdriverIcon,
  BookOpenIcon,
} from "@heroicons/react/24/outline";

const features = [
  {
    Icon: AcademicCapIcon,
    color: "text-primary bg-primary/10",
    title: "Adaptive Learning",
    desc: "Content difficulty and pacing adjust dynamically based on your performance, so you always learn at your optimal pace.",
  },
  {
    Icon: VideoCameraIcon,
    color: "text-secondary bg-secondary/10",
    title: "Live Virtual Classrooms",
    desc: "Join interactive live sessions with attendance tracking, real-time chat, and tutor-led lessons.",
  },
  {
    Icon: EyeIcon,
    color: "text-action bg-action/10",
    title: "Parental Sneak-Peek",
    desc: "Parents can silently observe a live class for up to 2 minutes — no disruption, full transparency.",
  },
  {
    Icon: NewspaperIcon,
    color: "text-primary bg-primary/10",
    title: "Social Feed",
    desc: "A curated news feed tailored to your learning interests — science, tech, education, and more.",
  },
  {
    Icon: TrophyIcon,
    color: "text-secondary bg-secondary/10",
    title: "Certificates",
    desc: "Earn verifiable completion certificates when you finish a course.",
  },
  {
    Icon: ShieldCheckIcon,
    color: "text-action bg-action/10",
    title: "AI-Assisted Proctoring",
    desc: "Assessments are monitored for integrity so every result means something.",
  },
];

const roles = [
  {
    Icon: BookOpenIcon,
    color: "text-primary",
    bg: "bg-primary/10",
    name: "Students",
    desc: "Personalised learning paths, adaptive quizzes, live classes, and social feeds to keep you engaged.",
  },
  {
    Icon: AcademicCapIcon,
    color: "text-secondary",
    bg: "bg-secondary/10",
    name: "Tutors",
    desc: "Manage your classes, grade submissions, track earnings, and deliver live sessions with ease.",
  },
  {
    Icon: UserGroupIcon,
    color: "text-action",
    bg: "bg-action/10",
    name: "Parents",
    desc: "Monitor your child's progress, peek into live lessons, and receive weekly learning summaries.",
  },
  {
    Icon: WrenchScrewdriverIcon,
    color: "text-primary",
    bg: "bg-primary/10",
    name: "Administrators",
    desc: "Full platform oversight: user management, content authoring, billing, audit logs, and analytics.",
  },
];

export function LandingPage() {
  return (
    <div className="min-h-screen bg-bg text-text">
      {/* Nav */}
      <header className="sticky top-0 z-40 bg-bg border-b border-border-subtle">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span className="text-heading-sm font-bold text-primary tracking-tight">AdaptLearn</span>
          <div className="flex items-center gap-3">
            <Link to="/login" className="text-body-sm font-medium text-text-muted hover:text-text transition-colors">
              Sign in
            </Link>
            <Link to="/login" className="px-4 py-2 rounded-md bg-primary text-white text-body-sm font-semibold hover:bg-primary/90 transition-colors">
              Get started
            </Link>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="max-w-6xl mx-auto px-6 py-24 text-center">
        <span className="inline-block mb-4 px-3 py-1 rounded-full bg-primary/10 text-primary text-caption font-semibold tracking-wide uppercase">
          Next-Gen E-Learning
        </span>
        <h1 className="text-4xl md:text-5xl font-extrabold text-text leading-tight mb-6">
          Learning that adapts <br className="hidden md:block" />
          <span className="text-primary">to every student</span>
        </h1>
        <p className="text-body-lg text-text-muted max-w-2xl mx-auto mb-10">
          An AI-driven platform that personalises coursework, connects tutors and learners in live
          virtual classrooms, keeps parents in the loop, and turns education into a habit.
        </p>
        <div className="flex flex-col sm:flex-row gap-4 justify-center">
          <Link
            to="/login"
            className="px-8 py-3 rounded-lg bg-primary text-white font-semibold text-body-sm hover:bg-primary/90 transition-colors shadow-md"
          >
            Start learning free
          </Link>
          <a
            href="#features"
            className="px-8 py-3 rounded-lg border border-border text-text font-semibold text-body-sm hover:bg-surface-2 transition-colors"
          >
            See how it works
          </a>
        </div>

        {/* Stats */}
        <div className="mt-20 grid grid-cols-2 md:grid-cols-4 gap-8">
          {[
            { n: "4", label: "Learning roles" },
            { n: "∞", label: "Adaptive items" },
            { n: "120s", label: "Sneak-peek window" },
            { n: "24/7", label: "On-demand access" },
          ].map((s) => (
            <div key={s.label} className="flex flex-col items-center gap-1">
              <span className="text-3xl font-extrabold text-primary">{s.n}</span>
              <span className="text-body-sm text-text-muted">{s.label}</span>
            </div>
          ))}
        </div>
      </section>

      {/* Features */}
      <section id="features" className="bg-surface py-24">
        <div className="max-w-6xl mx-auto px-6">
          <h2 className="text-3xl font-bold text-text text-center mb-4">Everything in one place</h2>
          <p className="text-body-sm text-text-muted text-center mb-14 max-w-xl mx-auto">
            From adaptive quizzes and live classrooms to billing and parental monitoring — the whole
            learning lifecycle on one platform.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {features.map((f) => (
              <div
                key={f.title}
                className="bg-bg rounded-xl p-6 border border-border-subtle hover:border-primary/40 transition-colors"
              >
                <div className={`inline-flex items-center justify-center w-10 h-10 rounded-lg mb-4 ${f.color}`}>
                  <f.Icon className="w-5 h-5" />
                </div>
                <h3 className="font-semibold text-text mb-2">{f.title}</h3>
                <p className="text-body-sm text-text-muted leading-relaxed">{f.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Roles */}
      <section className="max-w-6xl mx-auto px-6 py-24">
        <h2 className="text-3xl font-bold text-text text-center mb-4">Built for everyone</h2>
        <p className="text-body-sm text-text-muted text-center mb-14 max-w-xl mx-auto">
          Different dashboards and tools tailored to each role in the learning ecosystem.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
          {roles.map((r) => (
            <div
              key={r.name}
              className="flex gap-5 p-6 rounded-xl border border-border-subtle bg-surface hover:border-primary/40 transition-colors"
            >
              <div className={`inline-flex items-center justify-center w-12 h-12 rounded-xl shrink-0 ${r.bg}`}>
                <r.Icon className={`w-6 h-6 ${r.color}`} />
              </div>
              <div>
                <h3 className="font-semibold text-text mb-1">{r.name}</h3>
                <p className="text-body-sm text-text-muted leading-relaxed">{r.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="bg-primary py-20 text-center">
        <div className="max-w-2xl mx-auto px-6">
          <h2 className="text-3xl font-bold text-white mb-4">Ready to start learning?</h2>
          <p className="text-white/80 text-body-sm mb-8">
            Sign in with your account and pick up right where you left off — or ask your administrator
            to create an account for you.
          </p>
          <Link
            to="/login"
            className="inline-block px-10 py-3 rounded-lg bg-white text-primary font-bold text-body-sm hover:bg-white/90 transition-colors shadow-lg"
          >
            Sign in now →
          </Link>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-border-subtle py-10 text-center">
        <p className="text-caption text-text-dim">
          © {new Date().getFullYear()} AdaptLearn · Built for learners everywhere.
        </p>
      </footer>
    </div>
  );
}
