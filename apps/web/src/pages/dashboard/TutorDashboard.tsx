/**
 * Tutor Dashboard — assigned classes, grading queue, billing stats.
 */

import { DashboardLayout } from "../../layouts/DashboardLayout";
import { Card, CardHeader, CardBody, Spinner } from "../../components/ui";
import { useApiQuery } from "../../hooks/useApi";
import { useAuth } from "../../hooks/useAuth";

interface ClassArm {
  id: string;
  assignedTutorId: string | null;
}

interface ClassItem {
  id: string;
  title?: string;
  name?: string;
  classArm?: ClassArm;
  arms?: ClassArm[];
}

interface PendingSubmission {
  id: string;
  studentId?: string;
  lessonId?: string;
  submittedAt?: string | null;
}

interface TutorStats {
  totalHours?: number;
  totalEarnings?: number;
  pendingPayout?: number;
}

export function TutorDashboard() {
  const { user } = useAuth();

  const allClasses = useApiQuery<ClassItem[]>(["classes"], "/api/v1/classes");
  const submissions = useApiQuery<PendingSubmission[]>(
    ["submissions", "pending"],
    "/api/v1/submissions/pending"
  );
  const billingStats = useApiQuery<TutorStats>(
    ["billing", "tutor-stats", user?.id],
    `/api/v1/billing/tutor-stats/${user?.id ?? ""}`,
    { enabled: !!user?.id }
  );

  // Filter classes client-side to only those assigned to this tutor
  const myClasses = allClasses.data?.filter((cls) => {
    if (cls.classArm) return cls.classArm.assignedTutorId === user?.id;
    if (cls.arms) return cls.arms.some((a) => a.assignedTutorId === user?.id);
    return false;
  }) ?? [];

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
                {billingStats.data.totalEarnings !== undefined && (
                  <div className="flex justify-between">
                    <dt className="text-text-muted">Total earnings</dt>
                    <dd className="font-semibold text-text">${billingStats.data.totalEarnings}</dd>
                  </div>
                )}
                {billingStats.data.pendingPayout !== undefined && (
                  <div className="flex justify-between">
                    <dt className="text-text-muted">Pending payout</dt>
                    <dd className="font-semibold text-text">${billingStats.data.pendingPayout}</dd>
                  </div>
                )}
              </dl>
            )}
          </CardBody>
        </Card>
      </div>
    </DashboardLayout>
  );
}
