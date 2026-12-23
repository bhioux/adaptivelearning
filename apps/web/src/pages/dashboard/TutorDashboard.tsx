/**
 * Tutor Dashboard — assigned classes, grading queue, billing stats.
 */

import { DashboardLayout } from "../../layouts/DashboardLayout";
import { Card, CardHeader, CardBody, Spinner } from "../../components/ui";
import { useApiQuery } from "../../hooks/useApi";
import { useAuth } from "../../hooks/useAuth";
import type { ProctoringSessionResponse, Payout } from "@al/shared";

interface ClassItem {
  id: string;
  title?: string;
  name?: string;
}

interface PendingSubmission {
  id: string;
  studentId?: string;
  lessonId?: string;
  submittedAt?: string | null;
}

interface TutorStats {
  tutorId?: string;
  totalHours?: number;
  totalAmount?: number;
  verifiedLogs?: number;
  pendingPayouts?: number;
}

export function TutorDashboard() {
  const { user } = useAuth();

  // Server-side filter: only returns classes where this tutor is assigned to an arm.
  const allClasses = useApiQuery<ClassItem[]>(
    ["classes", "tutor", user?.id],
    `/api/v1/classes${user?.id ? `?tutorId=${encodeURIComponent(user.id)}` : ""}`,
    { enabled: !!user?.id }
  );
  const submissions = useApiQuery<PendingSubmission[]>(
    ["submissions", "pending"],
    "/api/v1/submissions/pending"
  );
  const billingStats = useApiQuery<TutorStats>(
    ["billing", "tutor-stats", user?.id],
    `/api/v1/billing/tutor-stats/${user?.id ?? ""}`,
    { enabled: !!user?.id }
  );

  const proctoringSessions = useApiQuery<ProctoringSessionResponse[]>(
    ["proctoring", "sessions", "tutor"],
    "/api/v1/proctoring/sessions",
    { enabled: !!user?.id }
  );

  const payouts = useApiQuery<{ payouts: Payout[] }>(
    ["billing", "payouts", "tutor"],
    "/api/v1/billing/payouts"
  );

  const myClasses = allClasses.data ?? [];

  return (
    <DashboardLayout>
      <h1 className="text-heading-lg font-bold text-text mb-6">Tutor Dashboard</h1>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Assigned Classes */}
        <Card>
          <CardHeader>
            <h2 className="text-heading-sm font-semibold text-text">My Classes</h2>
          </CardHeader>
          <CardBody>
            {allClasses.isLoading && (
              <div className="flex justify-center py-4">
                <Spinner />
              </div>
            )}
            {allClasses.isError && (
              <p className="text-danger text-body-sm">Failed to load classes.</p>
            )}
            {!allClasses.isLoading && myClasses.length === 0 && (
              <p className="text-text-muted text-body-sm">No classes assigned.</p>
            )}
            {myClasses.length > 0 && (
              <ul className="space-y-2">
                {myClasses.map((cls) => (
                  <li key={cls.id} className="text-body-sm text-text font-medium">
                    {cls.title ?? cls.name ?? cls.id}
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>

        {/* Grading Queue */}
        <Card>
          <CardHeader>
            <h2 className="text-heading-sm font-semibold text-text">Grading Queue</h2>
          </CardHeader>
          <CardBody>
            {submissions.isLoading && (
              <div className="flex justify-center py-4">
                <Spinner />
              </div>
            )}
            {submissions.isError && (
              <p className="text-danger text-body-sm">Failed to load submissions.</p>
            )}
            {submissions.data && submissions.data.length === 0 && (
              <p className="text-text-muted text-body-sm">No pending submissions.</p>
            )}
            {submissions.data && submissions.data.length > 0 && (
              <ul className="space-y-2">
                {submissions.data.map((s) => (
                  <li key={s.id} className="text-body-sm text-text border-b border-border-subtle pb-2 last:border-0">
                    <span className="font-medium">Submission {s.id.slice(0, 8)}</span>
                    {s.submittedAt && (
                      <span className="ml-2 text-text-muted">
                        {new Date(s.submittedAt).toLocaleDateString()}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>

        {/* Billing / Work-Log Summary */}
        <Card className="md:col-span-2">
          <CardHeader>
            <h2 className="text-heading-sm font-semibold text-text">Earnings Summary</h2>
          </CardHeader>
          <CardBody>
            {billingStats.isLoading && (
              <div className="flex justify-center py-4">
                <Spinner />
              </div>
            )}
            {billingStats.isError && (
              <p className="text-danger text-body-sm">Failed to load billing stats.</p>
            )}
            {billingStats.data && (
              <dl className="space-y-2 text-body-sm">
                {billingStats.data.totalHours !== undefined && (
                  <div className="flex justify-between">
                    <dt className="text-text-muted">Total hours</dt>
                    <dd className="font-semibold text-text">{billingStats.data.totalHours}</dd>
                  </div>
                )}
                {billingStats.data.totalAmount !== undefined && (
                  <div className="flex justify-between">
                    <dt className="text-text-muted">Total earnings</dt>
                    <dd className="font-semibold text-text">${billingStats.data.totalAmount}</dd>
                  </div>
                )}
                {billingStats.data.pendingPayouts !== undefined && (
                  <div className="flex justify-between">
                    <dt className="text-text-muted">Pending payouts</dt>
                    <dd className="font-semibold text-text">{billingStats.data.pendingPayouts}</dd>
                  </div>
                )}
              </dl>
            )}
          </CardBody>
        </Card>

        {/* Payout Status */}
        <Card className="md:col-span-2">
          <CardHeader>
            <h2 className="text-heading-sm font-semibold text-text">Payouts</h2>
          </CardHeader>
          <CardBody>
            {payouts.isLoading && (
              <div className="flex justify-center py-4">
                <Spinner />
              </div>
            )}
            {payouts.isError && (
              <p className="text-danger text-body-sm">Failed to load payouts.</p>
            )}
            {payouts.data && payouts.data.payouts.length === 0 && (
              <p className="text-text-muted text-body-sm">No payouts yet.</p>
            )}
            {payouts.data && payouts.data.payouts.length > 0 && (
              <ul className="space-y-2">
                {payouts.data.payouts.map((p) => (
                  <li key={p.id} className="flex items-center justify-between text-body-sm border-b border-border-subtle pb-2 last:border-0">
                    <span className="font-semibold text-text">${p.amount}</span>
                    <span className="text-text-muted">{p.status}</span>
                    <span className="text-text-muted">
                      {new Date(p.createdAt).toLocaleDateString()}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>

        {/* Proctoring */}
        <Card className="md:col-span-2">
          <CardHeader>
            <h2 className="text-heading-sm font-semibold text-text">Proctoring</h2>
          </CardHeader>
          <CardBody>
            {proctoringSessions.isLoading && (
              <div className="flex justify-center py-4">
                <Spinner />
              </div>
            )}
            {proctoringSessions.isError && (
              <p className="text-danger text-body-sm">Failed to load proctoring sessions.</p>
            )}
            {proctoringSessions.data && proctoringSessions.data.length === 0 && (
              <p className="text-text-muted text-body-sm">No proctoring sessions found.</p>
            )}
            {proctoringSessions.data && proctoringSessions.data.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full text-body-sm">
                  <thead>
                    <tr className="border-b border-border-subtle text-text-muted text-left">
                      <th className="pb-2 pr-4 font-medium">Session ID</th>
                      <th className="pb-2 pr-4 font-medium">Lesson ID</th>
                      <th className="pb-2 pr-4 font-medium">Integrity Score</th>
                      <th className="pb-2 font-medium">Incidents</th>
                    </tr>
                  </thead>
                  <tbody>
                    {proctoringSessions.data.map((s) => {
                      const scoreColor =
                        s.integrityScore >= 80
                          ? "text-success"
                          : s.integrityScore >= 50
                            ? "text-yellow-500"
                            : "text-danger";
                      return (
                        <tr key={s.id} className="border-b border-border-subtle last:border-0">
                          <td className="py-2 pr-4 text-text font-mono text-caption">
                            {s.id.slice(0, 8)}
                          </td>
                          <td className="py-2 pr-4 text-text-muted font-mono text-caption">
                            {s.lessonId ? s.lessonId.slice(0, 8) : "—"}
                          </td>
                          <td className={`py-2 pr-4 font-semibold ${scoreColor}`}>
                            {s.integrityScore.toFixed(1)}
                          </td>
                          <td className="py-2 text-text">{s.incidentCount}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </CardBody>
        </Card>
      </div>
    </DashboardLayout>
  );
}
