/**
 * TutorApplicationPage — 5-step wizard for tutors to apply.
 */

import { useState, useEffect } from "react";
import { Card, CardHeader, CardBody, Button, Spinner } from "../../components/ui";
import { api } from "../../lib/api";

const SUBJECTS = [
  "Mathematics",
  "English",
  "Science",
  "History",
  "Geography",
  "Computer Science",
  "Art",
  "Music",
];

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

interface ApplicationStatus {
  status: string;
  aiSummary: string | null;
  createdAt: string;
}

export function TutorApplicationPage() {
  const [step, setStep] = useState(1);
  const [subjects, setSubjects] = useState<string[]>([]);
  const [availabilityDays, setAvailabilityDays] = useState<string[]>([]);
  const [availabilityHours, setAvailabilityHours] = useState("");
  const [experienceYears, setExperienceYears] = useState(0);
  const [resumeUrl, setResumeUrl] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [applicationStatus, setApplicationStatus] = useState<ApplicationStatus | null>(null);

  // Load existing application on mount so returning tutors see their current status
  useEffect(() => {
    api
      .get<ApplicationStatus>("/api/v1/tutor/application")
      .then((result) => setApplicationStatus(result))
      .catch(() => {
        // 404 means no application yet — stay on wizard
      });
  }, []);

  const toggleSubject = (subject: string) => {
    setSubjects((prev) =>
      prev.includes(subject) ? prev.filter((s) => s !== subject) : [...prev, subject],
    );
  };

  const toggleDay = (day: string) => {
    setAvailabilityDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day],
    );
  };

  const handleSubmit = async () => {
    setSubmitting(true);
    setError(null);
    try {
      await api.post("/api/v1/tutor/apply", {
        subjects,
        availabilityDays,
        availabilityHours,
        experienceYears,
        resumeUrl: resumeUrl.trim() || undefined,
      });
      const result = await api.get<ApplicationStatus>("/api/v1/tutor/application");
      setApplicationStatus(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to submit application.");
    } finally {
      setSubmitting(false);
    }
  };

  if (applicationStatus) {
    return (
      <div className="min-h-screen bg-bg flex items-center justify-center p-4">
        <Card className="w-full max-w-lg">
          <CardHeader>
            <h1 className="text-heading-sm font-semibold text-text">Application Submitted</h1>
          </CardHeader>
          <CardBody className="flex flex-col gap-3">
            <p className="text-body-sm text-text-muted">
              Your application has been submitted successfully.
            </p>
            <div className="flex justify-between text-body-sm">
              <span className="text-text-muted">Status</span>
              <span className="font-semibold text-text capitalize">{applicationStatus.status}</span>
            </div>
            {applicationStatus.aiSummary && (
              <div className="flex flex-col gap-1 text-body-sm">
                <span className="text-text-muted">Summary</span>
                <p className="text-text">{applicationStatus.aiSummary}</p>
              </div>
            )}
          </CardBody>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-bg flex items-center justify-center p-4">
      <Card className="w-full max-w-lg">
        {/* Step 1: Welcome */}
        {step === 1 && (
          <>
            <CardHeader>
              <h1 className="text-heading-sm font-semibold text-text">Become a Tutor</h1>
            </CardHeader>
            <CardBody className="flex flex-col gap-4">
              <p className="text-body-sm text-text-muted">
                Welcome to the tutor application process. This short wizard will collect your
                subjects, availability, and experience. It takes about 2 minutes.
              </p>
              <div className="flex justify-end">
                <Button onClick={() => setStep(2)}>Get Started</Button>
              </div>
            </CardBody>
          </>
        )}

        {/* Step 2: Subjects */}
        {step === 2 && (
          <>
            <CardHeader>
              <h1 className="text-heading-sm font-semibold text-text">Step 2 of 5 — Subjects</h1>
            </CardHeader>
            <CardBody className="flex flex-col gap-4">
              <p className="text-body-sm text-text-muted">
                Select the subjects you can teach.
              </p>
              <div className="grid grid-cols-2 gap-2">
                {SUBJECTS.map((subject) => (
                  <label
                    key={subject}
                    className="flex items-center gap-2 text-body-sm text-text cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={subjects.includes(subject)}
                      onChange={() => toggleSubject(subject)}
                      className="accent-primary"
                    />
                    {subject}
                  </label>
                ))}
              </div>
              {subjects.length === 0 && (
                <p className="text-danger text-caption">Please select at least one subject.</p>
              )}
              <div className="flex justify-between">
                <Button variant="outline" onClick={() => setStep(1)}>
                  Back
                </Button>
                <Button onClick={() => setStep(3)} disabled={subjects.length === 0}>
                  Next
                </Button>
              </div>
            </CardBody>
          </>
        )}

        {/* Step 3: Availability */}
        {step === 3 && (
          <>
            <CardHeader>
              <h1 className="text-heading-sm font-semibold text-text">
                Step 3 of 5 — Availability
              </h1>
            </CardHeader>
            <CardBody className="flex flex-col gap-4">
              <p className="text-body-sm text-text-muted">Select available days and hours.</p>
              <div className="flex flex-wrap gap-2">
                {DAYS.map((day) => (
                  <label
                    key={day}
                    className="flex items-center gap-1 text-body-sm text-text cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={availabilityDays.includes(day)}
                      onChange={() => toggleDay(day)}
                      className="accent-primary"
                    />
                    {day}
                  </label>
                ))}
              </div>
              {availabilityDays.length === 0 && (
                <p className="text-danger text-caption">Please select at least one day.</p>
              )}
              <div className="flex flex-col gap-1">
                <label className="text-body-sm text-text-muted">Hours (e.g. 9am-5pm)</label>
                <input
                  type="text"
                  value={availabilityHours}
                  onChange={(e) => setAvailabilityHours(e.target.value)}
                  placeholder="9am-5pm"
                  className="border border-border-subtle rounded-md px-3 py-2 text-body-sm bg-surface text-text"
                />
              </div>
              <div className="flex justify-between">
                <Button variant="outline" onClick={() => setStep(2)}>
                  Back
                </Button>
                <Button
                  onClick={() => setStep(4)}
                  disabled={availabilityDays.length === 0 || !availabilityHours.trim()}
                >
                  Next
                </Button>
              </div>
            </CardBody>
          </>
        )}

        {/* Step 4: Experience */}
        {step === 4 && (
          <>
            <CardHeader>
              <h1 className="text-heading-sm font-semibold text-text">
                Step 4 of 5 — Experience
              </h1>
            </CardHeader>
            <CardBody className="flex flex-col gap-4">
              <div className="flex flex-col gap-1">
                <label className="text-body-sm text-text-muted">Years of experience</label>
                <input
                  type="number"
                  min={0}
                  max={60}
                  value={experienceYears}
                  onChange={(e) => setExperienceYears(Number(e.target.value))}
                  className="border border-border-subtle rounded-md px-3 py-2 text-body-sm bg-surface text-text"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-body-sm text-text-muted">Resume URL (optional)</label>
                <input
                  type="url"
                  value={resumeUrl}
                  onChange={(e) => setResumeUrl(e.target.value)}
                  placeholder="https://example.com/resume.pdf"
                  className="border border-border-subtle rounded-md px-3 py-2 text-body-sm bg-surface text-text"
                />
                {resumeUrl.trim() !== "" && (() => {
                  try { new URL(resumeUrl); return null; }
                  catch { return <p className="text-danger text-caption">Please enter a valid URL (e.g. https://example.com/resume.pdf)</p>; }
                })()}
              </div>
              <div className="flex justify-between">
                <Button variant="outline" onClick={() => setStep(3)}>
                  Back
                </Button>
                <Button
                  onClick={() => setStep(5)}
                  disabled={resumeUrl.trim() !== "" && (() => { try { new URL(resumeUrl); return false; } catch { return true; } })()}
                >
                  Next
                </Button>
              </div>
            </CardBody>
          </>
        )}

        {/* Step 5: Review + Submit */}
        {step === 5 && (
          <>
            <CardHeader>
              <h1 className="text-heading-sm font-semibold text-text">
                Step 5 of 5 — Review &amp; Submit
              </h1>
            </CardHeader>
            <CardBody className="flex flex-col gap-4">
              <dl className="space-y-2 text-body-sm">
                <div className="flex justify-between">
                  <dt className="text-text-muted">Subjects</dt>
                  <dd className="text-text text-right">{subjects.join(", ") || "—"}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-text-muted">Available days</dt>
                  <dd className="text-text text-right">{availabilityDays.join(", ") || "—"}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-text-muted">Hours</dt>
                  <dd className="text-text">{availabilityHours || "—"}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-text-muted">Experience</dt>
                  <dd className="text-text">{experienceYears} year(s)</dd>
                </div>
                {resumeUrl && (
                  <div className="flex justify-between">
                    <dt className="text-text-muted">Resume</dt>
                    <dd className="text-text truncate max-w-[200px]">{resumeUrl}</dd>
                  </div>
                )}
              </dl>
              {error && (
                <div className="p-3 rounded-md bg-[rgba(220,53,69,0.12)] text-danger text-body-sm">
                  {error}
                </div>
              )}
              <div className="flex justify-between">
                <Button variant="outline" onClick={() => setStep(4)} disabled={submitting}>
                  Back
                </Button>
                <Button onClick={handleSubmit} disabled={submitting}>
                  {submitting ? <Spinner size="sm" /> : "Submit Application"}
                </Button>
              </div>
            </CardBody>
          </>
        )}
      </Card>
    </div>
  );
}
