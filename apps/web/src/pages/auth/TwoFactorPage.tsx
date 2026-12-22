/**
 * 2FA verification page - code input form for two-factor authentication.
 */

import { useState, type FormEvent } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth";
import { useToast } from "../../hooks/useToast";
import { AuthLayout } from "../../layouts/AuthLayout";
import { Card, CardHeader, CardBody, CardFooter, Button, Input } from "../../components/ui";

export function TwoFactorPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { verifyTfa } = useAuth();
  const toast = useToast();

  // Get sessionId from navigation state
  const sessionId = (location.state as { sessionId?: string; email?: string })?.sessionId || "";
  const email = (location.state as { sessionId?: string; email?: string })?.email || "";

  const [code, setCode] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!code) {
      setError("Verification code is required");
      return;
    }

    if (!sessionId) {
      setError("Invalid session. Please try logging in again.");
      return;
    }

    setIsLoading(true);

    try {
      const result = await verifyTfa(sessionId, code);

      if (result.success) {
        toast.success("Verification successful!");
        navigate("/dashboard");
      } else {
        setError(result.error || "Invalid verification code");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Verification failed");
    } finally {
      setIsLoading(false);
    }
  };

  const handleCodeChange = (value: string) => {
    // Only allow digits, limit to 6 characters
    const sanitized = value.replace(/\D/g, "").slice(0, 6);
    setCode(sanitized);
  };

  if (!sessionId) {
    return (
      <AuthLayout>
        <Card>
          <CardBody className="text-center py-8">
            <p className="text-text-muted mb-4">No verification session found.</p>
            <Button onClick={() => navigate("/login")}>Back to Login</Button>
          </CardBody>
        </Card>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout>
      <Card>
        <CardHeader>
          <h1 className="text-heading-lg font-bold text-text">Two-Factor Authentication</h1>
          <p className="text-body-sm text-text-muted mt-1">
            Enter the 6-digit code from your authenticator app
          </p>
          {email && (
            <p className="text-body-xs text-text-dim mt-2">
              Verifying: {email}
            </p>
          )}
        </CardHeader>
        <form onSubmit={handleSubmit}>
          <CardBody className="flex flex-col gap-4">
            {error && (
              <div className="p-3 rounded-md bg-[rgba(220,53,69,0.12)] text-danger text-body-sm">
                {error}
              </div>
            )}

            <Input
              label="Verification Code"
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={6}
              value={code}
              onChange={(e) => handleCodeChange(e.target.value)}
              placeholder="000000"
              className="text-center text-heading-lg tracking-widest"
              disabled={isLoading}
              autoFocus
            />

            <p className="text-body-xs text-text-dim text-center">
              The code will expire in 5 minutes
            </p>
          </CardBody>
          <CardFooter className="flex-col gap-2">
            <Button type="submit" fullWidth disabled={isLoading || code.length !== 6}>
              {isLoading ? "Verifying..." : "Verify"}
            </Button>
            <Button
              type="button"
              variant="ghost"
              fullWidth
              onClick={() => navigate("/login")}
              disabled={isLoading}
            >
              Back to Login
            </Button>
          </CardFooter>
        </form>
      </Card>
    </AuthLayout>
  );
}
