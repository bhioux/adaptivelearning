/**
 * Parent Dashboard — linked students list with sneak-peek functionality.
 */

import { useState } from "react";
import { DashboardLayout } from "../../layouts/DashboardLayout";
import {
  Card, CardHeader, CardBody,
  Spinner, Button,
  Modal, ModalHeader, ModalBody, ModalFooter,
  Input,
} from "../../components/ui";
import { useApiQuery } from "../../hooks/useApi";
import { api, AppError } from "../../lib/api";
import type { LinkedStudent } from "@al/shared";
import { SneakPeekEmbed } from "../../components/live/SneakPeekEmbed";

export function ParentDashboard() {
  const students = useApiQuery<LinkedStudent[]>(["parents", "students"], "/api/v1/parents/students");

  const [modalOpen, setModalOpen] = useState(false);
  const [selectedStudent, setSelectedStudent] = useState<LinkedStudent | null>(null);
  const [sessionId, setSessionId] = useState("");
  const [peekLoading, setPeekLoading] = useState(false);
  const [peekError, setPeekError] = useState("");
  const [peekSuccess, setPeekSuccess] = useState(false);
  const [sneakPeekEmbed, setSneakPeekEmbed] = useState<{
    token: string;
    roomId: string;
    expiresAt: string;
  } | null>(null);

  const openPeek = (student: LinkedStudent) => {
    setSelectedStudent(student);
    setSessionId("");
    setPeekError("");
    setPeekSuccess(false);
    setModalOpen(true);
  };

  const handlePeek = async () => {
    if (!sessionId.trim()) {
      setPeekError("Please enter a session ID.");
      return;
    }
    setPeekLoading(true);
    setPeekError("");
    try {
      const response = await api.post<import('@al/shared').SneakPeekTokenResponse>(
        `/api/v1/parents/sneak_peek/sessions/${sessionId}`,
        { durationSeconds: 120 }
      );
      setSneakPeekEmbed({ token: response.token, roomId: response.roomId, expiresAt: response.expiresAt });
      setPeekSuccess(true);
      setModalOpen(false);
    } catch (err) {
      const message = err instanceof AppError ? err.message : "Failed to request sneak peek.";
      setPeekError(message);
    } finally {
      setPeekLoading(false);
    }
  };

  return (
    <DashboardLayout>
      <h1 className="text-heading-lg font-bold text-text mb-6">Parent Dashboard</h1>

      <Card>
        <CardHeader>
          <h2 className="text-heading-sm font-semibold text-text">My Children</h2>
        </CardHeader>
        <CardBody>
          {students.isLoading && (
            <div className="flex justify-center py-4">
              <Spinner />
            </div>
          )}
          {students.isError && (
            <p className="text-danger text-body-sm">Failed to load linked students.</p>
          )}
          {students.data && students.data.length === 0 && (
            <p className="text-text-muted text-body-sm">No linked students found.</p>
          )}
          {students.data && students.data.length > 0 && (
            <ul className="space-y-3">
              {students.data.map((student) => (
                <li key={student.id} className="flex items-center justify-between gap-4 border-b border-border-subtle pb-3 last:border-0">
                  <div>
                    <p className="text-body-sm font-medium text-text">{student.email}</p>
                    <p className="text-caption text-text-muted">{student.role}</p>
                  </div>
                  <Button size="sm" variant="outline" onClick={() => openPeek(student)}>
                    Sneak Peek
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </CardBody>
      </Card>

      {sneakPeekEmbed && (
        <SneakPeekEmbed
          token={sneakPeekEmbed.token}
          roomId={sneakPeekEmbed.roomId}
          expiresAt={sneakPeekEmbed.expiresAt}
          onClose={() => setSneakPeekEmbed(null)}
        />
      )}

      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)}>
        <ModalHeader>
          <h2 className="text-heading-sm font-semibold text-text">
            Request Sneak Peek
            {selectedStudent && (
              <span className="ml-2 font-normal text-text-muted">— {selectedStudent.email}</span>
            )}
          </h2>
        </ModalHeader>
        <ModalBody>
          {peekSuccess ? (
            <p className="text-success text-body-sm">
              Sneak peek requested successfully. You will be able to view the live session for 5 minutes.
            </p>
          ) : (
            <div className="flex flex-col gap-4">
              <p className="text-body-sm text-text-muted">
                Enter the live session ID to observe your child's class for 5 minutes.
              </p>
              {peekError && (
                <div className="p-3 rounded-md bg-[rgba(220,53,69,0.12)] text-danger text-body-sm">
                  {peekError}
                </div>
              )}
              <Input
                label="Session ID"
                value={sessionId}
                onChange={(e) => setSessionId(e.target.value)}
                placeholder="Enter session ID"
                disabled={peekLoading}
              />
            </div>
          )}
        </ModalBody>
        <ModalFooter>
          <Button variant="ghost" onClick={() => setModalOpen(false)}>
            {peekSuccess ? "Close" : "Cancel"}
          </Button>
          {!peekSuccess && (
            <Button onClick={handlePeek} disabled={peekLoading}>
              {peekLoading ? "Requesting..." : "Request Peek"}
            </Button>
          )}
        </ModalFooter>
      </Modal>
    </DashboardLayout>
  );
}
