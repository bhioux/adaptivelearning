/**
 * Forgot Password page — requests a password-reset email.
 */

import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { AuthLayout } from "../../layouts/AuthLayout";
import { Card, CardHeader, CardBody, CardFooter, Button, Input } from "../../components/ui";
import { api } from "../../lib/api";
import { AppError } from "../../lib/api";

export function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [generalError, setGeneralError] = useState("");

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setEmailError("");
    setGeneralError("");

    if (!email) {
      setEmailError("Email is required");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setEmailError("Invalid email format");
      return;
    }

    setIsLoading(true);
    try {
      await api.post("/api/v1/auth/password-reset/request", { email });
      setSubmitted(true);
    } catch (err) {
      const message = err instanceof AppError ? err.message : "An unexpected error occurred";
      setGeneralError(message);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AuthLayout>
      <Card>
        <CardHeader>
          <h1 className="text-heading-lg font-bold text-text">Forgot your password?</h1>
          <p className="text-body-sm text-text-muted mt-1">
            Enter your email and we'll send you a reset link.
          </p>
        </CardHeader>

        {submitted ? (
          <CardBody>
            <div className="p-3 rounded-md bg-[rgba(40,167,69,0.12)] text-success text-body-sm">
              Check your email — if an account with that address exists, a reset link has been sent.
            </div>
          </CardBody>
        ) : (
          <form onSubmit={handleSubmit}>
            <CardBody className="flex flex-col gap-4">
              {generalError && (
                <div className="p-3 rounded-md bg-[rgba(220,53,69,0.12)] text-danger text-body-sm">
                  {generalError}
                </div>
              )}
              <Input
                label="Email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                error={emailError}
                placeholder="you@example.com"
                autoComplete="email"
                disabled={isLoading}
              />
            </CardBody>
            <CardFooter>
              <Button type="submit" fullWidth disabled={isLoading}>
                {isLoading ? "Sending..." : "Send reset link"}
              </Button>
            </CardFooter>
          </form>
        )}
      </Card>

      <p className="text-center text-body-sm text-text-muted mt-4">
        <Link to="/login" className="text-primary hover:underline">
          Back to sign in
        </Link>
      </p>
    </AuthLayout>
  );
}
