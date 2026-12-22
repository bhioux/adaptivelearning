/**
 * Reset Password page — sets a new password using the token from the email link.
 */

import { useState, type FormEvent } from "react";
import { useNavigate, useSearchParams, Link } from "react-router-dom";
import { AuthLayout } from "../../layouts/AuthLayout";
import { Card, CardHeader, CardBody, CardFooter, Button, Input } from "../../components/ui";
import { useToast } from "../../hooks/useToast";
import { api, AppError } from "../../lib/api";

export function ResetPasswordPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const toast = useToast();

  const token = searchParams.get("token") ?? "";
  const email = searchParams.get("email") ?? "";

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [errors, setErrors] = useState<{ newPassword?: string; confirmPassword?: string; general?: string }>({});
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrors({});

    const next: typeof errors = {};
    if (!newPassword) next.newPassword = "Password is required";
    else if (newPassword.length < 8) next.newPassword = "Password must be at least 8 characters";
    if (!confirmPassword) next.confirmPassword = "Please confirm your password";
    else if (newPassword !== confirmPassword) next.confirmPassword = "Passwords do not match";

    if (Object.keys(next).length > 0) {
      setErrors(next);
      return;
    }

    if (!token || !email) {
      setErrors({ general: "Invalid or expired reset link. Please request a new one." });
      return;
    }

    setIsLoading(true);
    try {
      await api.post("/api/v1/auth/password-reset/confirm", { token, email, newPassword });
      toast.success("Password reset successfully. Please sign in.");
      navigate("/login");
    } catch (err) {
      const message = err instanceof AppError ? err.message : "An unexpected error occurred";
      setErrors({ general: message });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AuthLayout>
      <Card>
        <CardHeader>
          <h1 className="text-heading-lg font-bold text-text">Set new password</h1>
          <p className="text-body-sm text-text-muted mt-1">
            Choose a strong password for your account.
          </p>
        </CardHeader>
        <form onSubmit={handleSubmit}>
          <CardBody className="flex flex-col gap-4">
            {errors.general && (
              <div className="p-3 rounded-md bg-[rgba(220,53,69,0.12)] text-danger text-body-sm">
                {errors.general}
              </div>
            )}
            <Input
              label="New password"
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              error={errors.newPassword}
              placeholder="At least 8 characters"
              autoComplete="new-password"
              disabled={isLoading}
            />
            <Input
              label="Confirm password"
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              error={errors.confirmPassword}
              placeholder="Repeat your password"
              autoComplete="new-password"
              disabled={isLoading}
            />
          </CardBody>
          <CardFooter>
            <Button type="submit" fullWidth disabled={isLoading}>
              {isLoading ? "Saving..." : "Reset password"}
            </Button>
          </CardFooter>
        </form>
      </Card>

      <p className="text-center text-body-sm text-text-muted mt-4">
        <Link to="/login" className="text-primary hover:underline">
          Back to sign in
        </Link>
      </p>
    </AuthLayout>
  );
}
