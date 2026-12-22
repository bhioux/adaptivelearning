/**
 * Register page - Admin-only user creation.
 * Form with email, password, role selection, and display_name.
 * Only accessible to ADMIN role.
 */

import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth";
import { useToast } from "../../hooks/useToast";
import { AuthLayout } from "../../layouts/AuthLayout";
import { Card, CardHeader, CardBody, CardFooter, Button, Input } from "../../components/ui";
import { api, AppError } from "../../lib/api";
import type { Role } from "@al/shared";

const ROLES: { value: Role; label: string }[] = [
  { value: "STUDENT", label: "Student" },
  { value: "TUTOR", label: "Tutor" },
  { value: "PARENT", label: "Parent" },
  { value: "ADMIN", label: "Admin" },
];

export function RegisterPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const toast = useToast();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [role, setRole] = useState<Role>("STUDENT");
  const [isLoading, setIsLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrors({});

    // Validation
    const newErrors: Record<string, string> = {};
    if (!email) newErrors.email = "Email is required";
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) newErrors.email = "Invalid email format";
    if (!password) newErrors.password = "Password is required";
    else if (password.length < 8) newErrors.password = "Password must be at least 8 characters";
    if (password !== confirmPassword) newErrors.confirmPassword = "Passwords do not match";

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    setIsLoading(true);

    try {
      await api.post("/api/v1/users", {
        email,
        password,
        role,
        displayName: displayName || undefined,
      });

      toast.success(`User ${email} created successfully`);
      navigate("/users");
    } catch (err) {
      const message = err instanceof AppError ? err.message : "Failed to create user";
      setErrors({ general: message });
    } finally {
      setIsLoading(false);
    }
  };

  // Only admins can access this page
  if (user && user.role !== "ADMIN") {
    return (
      <AuthLayout>
        <Card>
          <CardBody className="text-center py-8">
            <h1 className="text-heading-lg font-bold text-danger mb-2">Access Denied</h1>
            <p className="text-text-muted mb-4">Only administrators can create new users.</p>
            <Button onClick={() => navigate("/dashboard")}>Go to Dashboard</Button>
          </CardBody>
        </Card>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout>
      <Card>
        <CardHeader>
          <h1 className="text-heading-lg font-bold text-text">Create New User</h1>
          <p className="text-body-sm text-text-muted mt-1">
            Add a new user to the platform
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
              label="Email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              error={errors.email}
              placeholder="user@example.com"
              autoComplete="email"
              disabled={isLoading}
            />

            <Input
              label="Password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              error={errors.password}
              placeholder="Minimum 8 characters"
              autoComplete="new-password"
              disabled={isLoading}
            />

            <Input
              label="Confirm Password"
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              error={errors.confirmPassword}
              placeholder="Confirm password"
              autoComplete="new-password"
              disabled={isLoading}
            />

            <Input
              label="Display Name (optional)"
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="John Doe"
              disabled={isLoading}
            />

            <div className="flex flex-col gap-1">
              <label className="text-body-sm font-medium text-text">Role</label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as Role)}
                disabled={isLoading}
                className="w-full px-4 py-2.5 text-body-sm rounded-md border border-border bg-surface text-text focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary-bg"
              >
                {ROLES.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </select>
            </div>
          </CardBody>
          <CardFooter className="flex-col gap-2">
            <Button type="submit" fullWidth disabled={isLoading}>
              {isLoading ? "Creating..." : "Create User"}
            </Button>
            <Button
              type="button"
              variant="ghost"
              fullWidth
              onClick={() => navigate(-1)}
              disabled={isLoading}
            >
              Cancel
            </Button>
          </CardFooter>
        </form>
      </Card>
    </AuthLayout>
  );
}
