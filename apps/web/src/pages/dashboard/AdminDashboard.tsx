/**
 * Admin Dashboard — Users, Classes, Audit Log, Work Logs tabs.
 */

import { useState } from "react";
import { Link } from "react-router-dom";
import { DashboardLayout } from "../../layouts/DashboardLayout";
import { Card, CardHeader, CardBody, Spinner, Button } from "../../components/ui";
import { useApiQuery } from "../../hooks/useApi";
import { api, AppError } from "../../lib/api";
import type { UserAdmin, AuditLogEntry, TutorWorkLog, TutorApplicationResponse, Invoice, Payout } from "@al/shared";

interface ClassArm {
  id: string;
  armName: string;
  enrollments?: unknown[];
  enrollmentCount?: number;
}

interface ClassItem {
  id: string;
  title?: string;
  name?: string;
  arms?: ClassArm[];
}

type Tab = "users" | "classes" | "audit" | "worklogs" | "content" | "news" | "tutors" | "billing";

export function AdminDashboard() {
  const [activeTab, setActiveTab] = useState<Tab>("users");
  const [expandedClass, setExpandedClass] = useState<string | null>(null);

  const users = useApiQuery<UserAdmin[]>(["users"], "/api/v1/users", {
    enabled: activeTab === "users",
  });
  const classes = useApiQuery<ClassItem[]>(["classes"], "/api/v1/classes", {
    enabled: activeTab === "classes",
  });
  const auditLogs = useApiQuery<AuditLogEntry[]>(["audit", "logs"], "/api/v1/audit/logs", {
    enabled: activeTab === "audit",
  });
  const workLogs = useApiQuery<TutorWorkLog[]>(["billing", "work-logs"], "/api/v1/billing/work-logs", {
    enabled: activeTab === "worklogs",
  });
  const invoices = useApiQuery<{ invoices: Invoice[] }>(["billing", "invoices"], "/api/v1/billing/invoices", {
    enabled: activeTab === "billing",
  });
  const payouts = useApiQuery<{ payouts: Payout[] }>(["billing", "payouts"], "/api/v1/billing/payouts", {
    enabled: activeTab === "billing",
  });

  const [videoModuleId, setVideoModuleId] = useState('');
  const [videoTitle, setVideoTitle] = useState('');
  const [videoResult, setVideoResult] = useState<{ videoGuid: string; uploadUrl: string } | null>(null);
  const [videoError, setVideoError] = useState('');
  const [videoLoading, setVideoLoading] = useState(false);

  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [verifyingId, setVerifyingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState("");

  const [ingestLoading, setIngestLoading] = useState(false);
  const [ingestResult, setIngestResult] = useState('');
  const [moderatingId, setModeratingId] = useState<string | null>(null);

  const pendingNews = useApiQuery<{ items: Array<{ id: string; title: string; source_name?: string; sourceName?: string; topics: unknown; safe_score?: number; safeScore?: number; publishedAt?: string; published_at?: string; url: string }>, total: number }>(
    ['news', 'pending'],
    '/api/v1/news?status=pending&limit=50',
    { enabled: activeTab === 'news' },
  );

  const tutorApps = useApiQuery<{ applications: TutorApplicationResponse[]; total: number }>(
    ["tutor", "applications", "pending"],
    "/api/v1/tutor/applications?status=pending&limit=50",
    { enabled: activeTab === "tutors" },
  );

  const [approvingId, setApprovingId] = useState<string | null>(null);

  const [refundingId, setRefundingId] = useState<string | null>(null);
  const [payoutActionId, setPayoutActionId] = useState<string | null>(null);
  const [sweepLoading, setSweepLoading] = useState(false);

  const handleDeleteUser = async (id: string, email: string) => {
    if (!window.confirm(`Delete user ${email}? This cannot be undone.`)) return;
    setDeletingId(id);
    setActionError("");
    try {
      await api.delete(`/api/v1/users/${id}`);
      users.refetch();
    } catch (err) {
      const message = err instanceof AppError ? err.message : "Failed to delete user.";
      setActionError(message);
    } finally {
      setDeletingId(null);
    }
  };

  const handleVerifyLog = async (id: string) => {
    setVerifyingId(id);
    setActionError("");
    try {
      await api.patch(`/api/v1/billing/work-logs/${id}/verify`);
      workLogs.refetch();
    } catch (err) {
      const message = err instanceof AppError ? err.message : "Failed to verify work log.";
      setActionError(message);
    } finally {
      setVerifyingId(null);
    }
  };

  const handleAttachVideo = async () => {
    if (!videoModuleId.trim() || !videoTitle.trim()) return;
    setVideoLoading(true);
    setVideoError('');
    setVideoResult(null);
    try {
      const result = await api.post<{ moduleId: string; videoGuid: string; uploadUrl: string }>(
        `/api/v1/modules/${videoModuleId.trim()}/video`,
        { title: videoTitle.trim() }
      );
      setVideoResult({ videoGuid: result.videoGuid, uploadUrl: result.uploadUrl });
    } catch (err) {
      setVideoError(err instanceof AppError ? err.message : 'Failed to attach video.');
    } finally {
      setVideoLoading(false);
    }
  };

  const handleTriggerIngest = async () => {
    setIngestLoading(true);
    setIngestResult('');
    try {
      const result = await api.post<{ queued: boolean; message: string }>('/api/v1/news/ingest');
      setIngestResult(result.message);
      pendingNews.refetch();
    } catch (err) {
      setIngestResult(err instanceof AppError ? err.message : 'Failed to trigger ingest.');
    } finally {
      setIngestLoading(false);
    }
  };

  const handleModerateItem = async (id: string, status: 'approved' | 'rejected') => {
    setModeratingId(id);
    setActionError('');
    try {
      await api.patch(`/api/v1/news/items/${id}`, { status });
      pendingNews.refetch();
    } catch (err) {
      setActionError(err instanceof AppError ? err.message : 'Failed to moderate item.');
    } finally {
      setModeratingId(null);
    }
  };

  const handleTutorAppAction = async (id: string, status: "approved" | "rejected") => {
    setApprovingId(id);
    setActionError("");
    try {
      await api.patch(`/api/v1/tutor/applications/${id}`, { status });
      tutorApps.refetch();
    } catch (err) {
      setActionError(err instanceof AppError ? err.message : "Failed to update application.");
    } finally {
      setApprovingId(null);
    }
  };

  const handleRefundInvoice = async (id: string) => {
    setRefundingId(id);
    setActionError("");
    try {
      await api.post('/api/v1/billing/refunds', { invoiceId: id });
      invoices.refetch();
    } catch (err) {
      const message = err instanceof AppError ? err.message : "Failed to mark refund.";
      setActionError(message);
    } finally {
      setRefundingId(null);
    }
  };

  const handleAdvancePayout = async (id: string, status: "ISSUED" | "COMPLETED") => {
    setPayoutActionId(id);
    setActionError("");
    try {
      await api.patch(`/api/v1/billing/payouts/${id}`, { status });
      payouts.refetch();
    } catch (err) {
      const message = err instanceof AppError ? err.message : "Failed to update payout.";
      setActionError(message);
    } finally {
      setPayoutActionId(null);
    }
  };

  const handlePayoutSweep = async () => {
    setSweepLoading(true);
    setActionError("");
    try {
      await api.post('/api/v1/billing/payouts');
      payouts.refetch();
    } catch (err) {
      const message = err instanceof AppError ? err.message : "Failed to run payout sweep.";
      setActionError(message);
    } finally {
      setSweepLoading(false);
    }
  };

  const invoiceStatusClass = (status: string) =>
    status === "PAID"
      ? "text-success"
      : status === "REFUNDED" || status === "FAILED"
        ? "text-danger"
        : "text-text-muted";

  const payoutNextStatus = (status: string): "ISSUED" | "COMPLETED" | null => {
    if (status === "PENDING") return "ISSUED";
    if (status === "ISSUED") return "COMPLETED";
    return null;
  };

  const tabs: { key: Tab; label: string }[] = [

    { key: "users", label: "Users" },
    { key: "classes", label: "Classes" },
    { key: "audit", label: "Audit Log" },
    { key: "worklogs", label: "Work Logs" },
    { key: "content", label: "Content" },
    { key: "news", label: "News" },
    { key: "tutors", label: "Tutors" },
    { key: "billing", label: "Billing" },
  ];

  return (
    <DashboardLayout>
      <h1 className="text-heading-lg font-bold text-text mb-6">Admin Dashboard</h1>

      {/* Tab bar */}
      <div className="flex gap-1 border-b border-border mb-6">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            onClick={() => { setActiveTab(tab.key); setActionError(""); }}
            className={`px-4 py-2 text-body-sm font-medium transition-colors border-b-2 -mb-px ${
              activeTab === tab.key
                ? "border-primary text-text"
                : "border-transparent text-text-muted hover:text-text"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {actionError && (
        <div className="mb-4 p-3 rounded-md bg-[rgba(220,53,69,0.12)] text-danger text-body-sm">
          {actionError}
        </div>
      )}

      {/* Users Tab */}
      {activeTab === "users" && (
        <Card>
          <CardHeader className="flex items-center justify-between">
            <h2 className="text-heading-sm font-semibold text-text">Users</h2>
            <Link to="/register">
              <Button size="sm">Create User</Button>
            </Link>
          </CardHeader>
          <CardBody>
            {users.isLoading && <div className="flex justify-center py-4"><Spinner /></div>}
            {users.isError && <p className="text-danger text-body-sm">Failed to load users.</p>}
            {users.data && (
              <div className="overflow-x-auto">
                <table className="w-full text-body-sm">
                  <thead>
                    <tr className="border-b border-border-subtle text-text-muted text-left">
                      <th className="pb-2 pr-4 font-medium">Email</th>
                      <th className="pb-2 pr-4 font-medium">Role</th>
                      <th className="pb-2 pr-4 font-medium">Display Name</th>
                      <th className="pb-2 pr-4 font-medium">Created At</th>
                      <th className="pb-2 font-medium">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {users.data.map((u) => (
                      <tr key={u.id} className="border-b border-border-subtle last:border-0">
                        <td className="py-2 pr-4 text-text">{u.email}</td>
                        <td className="py-2 pr-4 text-text-muted">{u.role}</td>
                        <td className="py-2 pr-4 text-text-muted">{u.displayName ?? "—"}</td>
                        <td className="py-2 pr-4 text-text-muted">
                          {new Date(u.createdAt).toLocaleDateString()}
                        </td>
                        <td className="py-2">
                          <Button
                            size="sm"
                            variant="danger"
                            disabled={deletingId === u.id}
                            onClick={() => handleDeleteUser(u.id, u.email)}
                          >
                            {deletingId === u.id ? "Deleting..." : "Delete"}
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardBody>
        </Card>
      )}

      {/* Classes Tab */}
      {activeTab === "classes" && (
        <Card>
          <CardHeader>
            <h2 className="text-heading-sm font-semibold text-text">Classes</h2>
          </CardHeader>
          <CardBody>
            {classes.isLoading && <div className="flex justify-center py-4"><Spinner /></div>}
            {classes.isError && <p className="text-danger text-body-sm">Failed to load classes.</p>}
            {classes.data && (
              <div className="overflow-x-auto">
                <table className="w-full text-body-sm">
                  <thead>
                    <tr className="border-b border-border-subtle text-text-muted text-left">
                      <th className="pb-2 pr-4 font-medium">Class ID</th>
                      <th className="pb-2 pr-4 font-medium">Title</th>
                      <th className="pb-2 font-medium">Arms</th>
                    </tr>
                  </thead>
                  <tbody>
                    {classes.data.map((cls) => (
                      <>
                        <tr
                          key={cls.id}
                          className="border-b border-border-subtle cursor-pointer hover:bg-surface-2"
                          onClick={() =>
                            setExpandedClass(expandedClass === cls.id ? null : cls.id)
                          }
                        >
                          <td className="py-2 pr-4 text-text font-mono text-caption">
                            {cls.id.slice(0, 8)}
                          </td>
                          <td className="py-2 pr-4 text-text">{cls.title ?? cls.name ?? "—"}</td>
                          <td className="py-2 text-text-muted">{cls.arms?.length ?? 0}</td>
                        </tr>
                        {expandedClass === cls.id && cls.arms && cls.arms.length > 0 && (
                          <tr key={`${cls.id}-arms`}>
                            <td colSpan={3} className="pb-3 pl-6">
                              <ul className="space-y-1 text-caption text-text-muted">
                                {cls.arms.map((arm) => (
                                  <li key={arm.id}>
                                    {arm.armName} — {arm.enrollmentCount ?? (arm.enrollments?.length ?? 0)} enrolled
                                  </li>
                                ))}
                              </ul>
                            </td>
                          </tr>
                        )}
                      </>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardBody>
        </Card>
      )}

      {/* Audit Log Tab */}
      {activeTab === "audit" && (
        <Card>
          <CardHeader>
            <h2 className="text-heading-sm font-semibold text-text">Audit Log</h2>
          </CardHeader>
          <CardBody>
            {auditLogs.isLoading && <div className="flex justify-center py-4"><Spinner /></div>}
            {auditLogs.isError && <p className="text-danger text-body-sm">Failed to load audit log.</p>}
            {auditLogs.data && (
              <div className="overflow-x-auto">
                <table className="w-full text-body-sm">
                  <thead>
                    <tr className="border-b border-border-subtle text-text-muted text-left">
                      <th className="pb-2 pr-4 font-medium">Action</th>
                      <th className="pb-2 pr-4 font-medium">Entity</th>
                      <th className="pb-2 pr-4 font-medium">User Email</th>
                      <th className="pb-2 font-medium">Created At</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...auditLogs.data]
                      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
                      .slice(0, 50)
                      .map((entry) => (
                        <tr key={entry.id} className="border-b border-border-subtle last:border-0">
                          <td className="py-2 pr-4 text-text">{entry.action}</td>
                          <td className="py-2 pr-4 text-text-muted">{entry.entity}</td>
                          <td className="py-2 pr-4 text-text-muted">{entry.userEmail ?? "—"}</td>
                          <td className="py-2 text-text-muted">
                            {new Date(entry.createdAt).toLocaleString()}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardBody>
        </Card>
      )}

      {/* Work Logs Tab */}
      {activeTab === "worklogs" && (
        <Card>
          <CardHeader>
            <h2 className="text-heading-sm font-semibold text-text">Work Logs</h2>
          </CardHeader>
          <CardBody>
            {workLogs.isLoading && <div className="flex justify-center py-4"><Spinner /></div>}
            {workLogs.isError && <p className="text-danger text-body-sm">Failed to load work logs.</p>}
            {workLogs.data && (
              <div className="overflow-x-auto">
                <table className="w-full text-body-sm">
                  <thead>
                    <tr className="border-b border-border-subtle text-text-muted text-left">
                      <th className="pb-2 pr-4 font-medium">Tutor ID</th>
                      <th className="pb-2 pr-4 font-medium">Hours</th>
                      <th className="pb-2 pr-4 font-medium">Rate</th>
                      <th className="pb-2 pr-4 font-medium">Verified</th>
                      <th className="pb-2 font-medium">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {workLogs.data.map((log) => (
                      <tr key={log.id} className="border-b border-border-subtle last:border-0">
                        <td className="py-2 pr-4 text-text font-mono text-caption">
                          {log.tutorId.slice(0, 8)}
                        </td>
                        <td className="py-2 pr-4 text-text">{log.hoursWorked}</td>
                        <td className="py-2 pr-4 text-text">${log.ratePerHour}/hr</td>
                        <td className="py-2 pr-4">
                          <span className={log.verified ? "text-success" : "text-text-muted"}>
                            {log.verified ? "Yes" : "No"}
                          </span>
                        </td>
                        <td className="py-2">
                          {!log.verified && (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={verifyingId === log.id}
                              onClick={() => handleVerifyLog(log.id)}
                            >
                              {verifyingId === log.id ? "Verifying..." : "Verify"}
                            </Button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardBody>
        </Card>
      )}
      {/* Content Tab */}
      {activeTab === 'content' && (
        <Card>
          <CardHeader>
            <h2 className="text-heading-sm font-semibold text-text">Attach Bunny Video to Module</h2>
          </CardHeader>
          <CardBody className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <label className="text-body-sm text-text-muted">Module ID</label>
              <input
                className="border border-border-subtle rounded-md px-3 py-2 text-body-sm bg-surface text-text"
                placeholder="Paste module UUID"
                value={videoModuleId}
                onChange={e => setVideoModuleId(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-2">
              <label className="text-body-sm text-text-muted">Video Title</label>
              <input
                className="border border-border-subtle rounded-md px-3 py-2 text-body-sm bg-surface text-text"
                placeholder="Video title in Bunny Stream"
                value={videoTitle}
                onChange={e => setVideoTitle(e.target.value)}
              />
            </div>
            <Button onClick={handleAttachVideo} disabled={videoLoading || !videoModuleId.trim() || !videoTitle.trim()}>
              {videoLoading ? 'Attaching...' : 'Attach Video'}
            </Button>
            {videoError && (
              <div className="p-3 rounded-md bg-[rgba(220,53,69,0.12)] text-danger text-body-sm">{videoError}</div>
            )}
            {videoResult && (
              <div className="p-3 rounded-md bg-surface-2 text-body-sm">
                <p className="text-success font-medium">Video attached!</p>
                <p className="text-text-muted mt-1">GUID: <span className="font-mono text-text">{videoResult.videoGuid}</span></p>
                <p className="text-text-muted mt-1">Upload URL: <span className="font-mono text-text break-all">{videoResult.uploadUrl}</span></p>
                <p className="text-text-muted mt-2 text-caption">Use a TUS client or PUT to the upload URL with your video file and <code>AccessKey</code> header.</p>
              </div>
            )}
          </CardBody>
        </Card>
      )}

      {/* News Tab */}
      {activeTab === 'news' && (
        <Card>
          <CardHeader className="flex items-center justify-between">
            <h2 className="text-heading-sm font-semibold text-text">News Moderation</h2>
            <Button onClick={handleTriggerIngest} disabled={ingestLoading} size="sm">
              {ingestLoading ? 'Triggering...' : 'Trigger Ingest'}
            </Button>
          </CardHeader>
          <CardBody className="flex flex-col gap-4">
            {ingestResult && (
              <div className="p-3 rounded-md bg-surface-2 text-body-sm text-text">{ingestResult}</div>
            )}
            <h3 className="text-body-sm font-medium text-text-muted">Pending Moderation Queue</h3>
            {pendingNews.isLoading && <div className="flex justify-center py-4"><Spinner /></div>}
            {pendingNews.isError && <p className="text-danger text-body-sm">Failed to load pending items.</p>}
            {pendingNews.data && pendingNews.data.items.length === 0 && (
              <p className="text-text-muted text-body-sm">No items pending moderation.</p>
            )}
            {pendingNews.data && pendingNews.data.items.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full text-body-sm">
                  <thead>
                    <tr className="border-b border-border-subtle text-text-muted text-left">
                      <th className="pb-2 pr-4 font-medium">Title</th>
                      <th className="pb-2 pr-4 font-medium">Source</th>
                      <th className="pb-2 pr-4 font-medium">Topics</th>
                      <th className="pb-2 pr-4 font-medium">Safe Score</th>
                      <th className="pb-2 font-medium">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pendingNews.data.items.map((item) => (
                      <tr key={item.id} className="border-b border-border-subtle last:border-0">
                        <td className="py-2 pr-4 text-text">
                          <a href={item.url} target="_blank" rel="noopener noreferrer" className="underline hover:text-primary">
                            {item.title}
                          </a>
                        </td>
                        <td className="py-2 pr-4 text-text-muted">{item.sourceName ?? item.source_name}</td>
                        <td className="py-2 pr-4 text-text-muted">
                          {Array.isArray(item.topics) ? (item.topics as string[]).join(', ') : ''}
                        </td>
                        <td className="py-2 pr-4 text-text-muted">
                          {((item.safeScore ?? item.safe_score ?? 0) * 100).toFixed(0)}%
                        </td>
                        <td className="py-2 flex gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={moderatingId === item.id}
                            onClick={() => handleModerateItem(item.id, 'approved')}
                          >
                            Approve
                          </Button>
                          <Button
                            size="sm"
                            variant="danger"
                            disabled={moderatingId === item.id}
                            onClick={() => handleModerateItem(item.id, 'rejected')}
                          >
                            Reject
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardBody>
        </Card>
      )}

      {/* Tutors Tab */}
      {activeTab === "tutors" && (
        <Card>
          <CardHeader>
            <h2 className="text-heading-sm font-semibold text-text">Tutor Applications</h2>
          </CardHeader>
          <CardBody>
            {tutorApps.isLoading && <div className="flex justify-center py-4"><Spinner /></div>}
            {tutorApps.isError && <p className="text-danger text-body-sm">Failed to load tutor applications.</p>}
            {tutorApps.data && tutorApps.data.applications.length === 0 && (
              <p className="text-text-muted text-body-sm">No pending tutor applications.</p>
            )}
            {tutorApps.data && tutorApps.data.applications.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full text-body-sm">
                  <thead>
                    <tr className="border-b border-border-subtle text-text-muted text-left">
                      <th className="pb-2 pr-4 font-medium">Email</th>
                      <th className="pb-2 pr-4 font-medium">Subjects</th>
                      <th className="pb-2 pr-4 font-medium">Experience</th>
                      <th className="pb-2 pr-4 font-medium">AI Summary</th>
                      <th className="pb-2 font-medium">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {tutorApps.data.applications.map((app) => (
                      <tr key={app.id} className="border-b border-border-subtle last:border-0">
                        <td className="py-2 pr-4 text-text">{app.user?.email ?? "—"}</td>
                        <td className="py-2 pr-4 text-text-muted">
                          {Array.isArray(app.subjects) ? (app.subjects as string[]).join(", ") : "—"}
                        </td>
                        <td className="py-2 pr-4 text-text">{app.experienceYears} yr(s)</td>
                        <td className="py-2 pr-4 text-text-muted max-w-[200px] truncate">
                          {app.aiSummary ?? "—"}
                        </td>
                        <td className="py-2 flex gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={approvingId === app.id}
                            onClick={() => handleTutorAppAction(app.id, "approved")}
                          >
                            Approve
                          </Button>
                          <Button
                            size="sm"
                            variant="danger"
                            disabled={approvingId === app.id}
                            onClick={() => handleTutorAppAction(app.id, "rejected")}
                          >
                            Reject
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardBody>
        </Card>
      )}

      {/* Billing Tab */}
      {activeTab === "billing" && (
        <div className="flex flex-col gap-6">
          <Card>
            <CardHeader>
              <h2 className="text-heading-sm font-semibold text-text">Invoices</h2>
            </CardHeader>
            <CardBody>
              {invoices.isLoading && <div className="flex justify-center py-4"><Spinner /></div>}
              {invoices.isError && <p className="text-danger text-body-sm">Failed to load invoices.</p>}
              {invoices.data && invoices.data.invoices.length === 0 && (
                <p className="text-text-muted text-body-sm">No invoices found.</p>
              )}
              {invoices.data && invoices.data.invoices.length > 0 && (
                <div className="overflow-x-auto">
                  <table className="w-full text-body-sm">
                    <thead>
                      <tr className="border-b border-border-subtle text-text-muted text-left">
                        <th className="pb-2 pr-4 font-medium">Invoice</th>
                        <th className="pb-2 pr-4 font-medium">Amount</th>
                        <th className="pb-2 pr-4 font-medium">Status</th>
                        <th className="pb-2 pr-4 font-medium">Paid At</th>
                        <th className="pb-2 font-medium">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {invoices.data.invoices.map((inv) => (
                        <tr key={inv.id} className="border-b border-border-subtle last:border-0">
                          <td className="py-2 pr-4 text-text font-mono text-caption">{inv.id.slice(0, 8)}</td>
                          <td className="py-2 pr-4 text-text">{inv.amount} {inv.currency}</td>
                          <td className="py-2 pr-4">
                            <span className={`inline-block px-2 py-0.5 rounded-full bg-surface-2 text-caption font-medium ${invoiceStatusClass(inv.status)}`}>
                              {inv.status}
                            </span>
                          </td>
                          <td className="py-2 pr-4 text-text-muted">
                            {inv.paidAt ? new Date(inv.paidAt).toLocaleString() : "—"}
                          </td>
                          <td className="py-2">
                            {inv.status !== "REFUNDED" && (
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={refundingId === inv.id}
                                onClick={() => handleRefundInvoice(inv.id)}
                              >
                                {refundingId === inv.id ? "Refunding..." : "Mark refund"}
                              </Button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader className="flex items-center justify-between">
              <h2 className="text-heading-sm font-semibold text-text">Payouts</h2>
              <Button onClick={handlePayoutSweep} disabled={sweepLoading} size="sm">
                {sweepLoading ? "Sweeping..." : "Run payout sweep"}
              </Button>
            </CardHeader>
            <CardBody>
              {payouts.isLoading && <div className="flex justify-center py-4"><Spinner /></div>}
              {payouts.isError && <p className="text-danger text-body-sm">Failed to load payouts.</p>}
              {payouts.data && payouts.data.payouts.length === 0 && (
                <p className="text-text-muted text-body-sm">No payouts found.</p>
              )}
              {payouts.data && payouts.data.payouts.length > 0 && (
                <div className="overflow-x-auto">
                  <table className="w-full text-body-sm">
                    <thead>
                      <tr className="border-b border-border-subtle text-text-muted text-left">
                        <th className="pb-2 pr-4 font-medium">Tutor</th>
                        <th className="pb-2 pr-4 font-medium">Amount</th>
                        <th className="pb-2 pr-4 font-medium">Status</th>
                        <th className="pb-2 pr-4 font-medium">Created</th>
                        <th className="pb-2 font-medium">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {payouts.data.payouts.map((p) => {
                        const next = payoutNextStatus(p.status);
                        return (
                          <tr key={p.id} className="border-b border-border-subtle last:border-0">
                            <td className="py-2 pr-4 text-text font-mono text-caption">
                              {p.tutorId.slice(0, 8)}
                            </td>
                            <td className="py-2 pr-4 text-text">${p.amount}</td>
                            <td className="py-2 pr-4">
                              <span className={`inline-block px-2 py-0.5 rounded-full bg-surface-2 text-caption font-medium ${invoiceStatusClass(p.status)}`}>
                                {p.status}
                              </span>
                            </td>
                            <td className="py-2 pr-4 text-text-muted">
                              {new Date(p.createdAt).toLocaleDateString()}
                            </td>
                            <td className="py-2">
                              {next && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  disabled={payoutActionId === p.id}
                                  onClick={() => handleAdvancePayout(p.id, next)}
                                >
                                  {payoutActionId === p.id ? "Updating..." : `Mark ${next.toLowerCase()}`}
                                </Button>
                              )}
                            </td>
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
      )}
    </DashboardLayout>
  );
}
