const STEPS = [
  { title: "Profile", body: "Contact details, subjects, and a short introduction for students and parents." },
  { title: "Availability", body: "Weekly teaching windows that feed the scheduling engine." },
  { title: "Subjects & levels", body: "Choose the subjects and grade bands you teach." },
  { title: "Class arms", body: "Assign or request class arms; preview the adaptive quiz a student would see." },
  { title: "Verification", body: "Resume parsing, skill scoring, and admin review queue (Phase 2 pipeline)." },
];

export function Onboarding() {
  return (
    <section className="pad-top-8">
      <h1 className="heading-xl">Tutor onboarding</h1>
      <p className="muted text-sm">Five-step wizard — the full interactive flow lives in the prototype.</p>
      <ol className="steps pad-top-8">
        {STEPS.map((step, index) => (
          <li key={step.title} className="card step">
            <span className="step-index">{index + 1}</span>
            <div>
              <h2 className="heading-md">{step.title}</h2>
              <p className="muted text-sm">{step.body}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}