/**
 * Login page - email/password form with 2FA support.
 */

import { useState, type FormEvent } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth";
import { useToast } from "../../hooks/useToast";
import { AuthLayout } from "../../layouts/AuthLayout";
import { Card, CardHeader, CardBody, CardFooter, Button, Input } from "../../components/ui";

export function LoginPage() {
  const navigate = useNavigate();
  const { login } = useAuth();
  const toast = useToast();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [errors, setErrors] = useState<{ email?: string; password?: string; general?: string }>({});

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrors({});

    // Basic validation
    const newErrors: typeof errors = {};
    if (!email) newErrors.email = "Email is required";
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) newErrors.email = "Invalid email format";
    if (!password) newErrors.password = "Password is required";

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    setIsLoading(true);

    try {
      const result = await login(email, password);

      if (result.success) {
        toast.success("Welcome back!");
        navigate("/dashboard");
      } else if (result.requiresTfa && result.sessionId) {
        // Navigate to 2FA page with session ID
        navigate("/verify-2fa", { state: { sessionId: result.sessionId, email } });
      } else {
        setErrors({ general: result.error || "Login failed" });
      }
    } catch (err) {
      setErrors({ general: err instanceof Error ? err.message : "An unexpected error occurred" });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AuthLayout>
      <Card>
        <CardHeader>
          <h1 className="text-heading-lg font-bold text-text">Welcome back</h1>
          <p className="text-body-sm text-text-muted mt-1">
            Sign in to your account to continue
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
              placeholder="you@example.com"
              autoComplete="email"
              disabled={isLoading}
            />

            <Input
              label="Password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              error={errors.password}
              placeholder="Enter your password"
              autoComplete="current-password"
              disabled={isLoading}
            />

            <div className="flex items-center justify-between">
              <label className="flex items-center gap-2 text-body-sm text-text-muted">
                <input type="checkbox" className="rounded border-border" />
                Remember me
              </label>
              <Link to="/forgot-password" className="text-body-sm text-primary hover:underline">
                Forgot password?
              </Link>
            </div>
          </CardBody>
          <CardFooter>
            <Button type="submit" fullWidth disabled={isLoading}>
              {isLoading ? "Signing in..." : "Sign in"}
            </Button>
          </CardFooter>
        </form>
      </Card>

      <p className="text-center text-body-sm text-text-muted mt-4">
        Don't have an account?{" "}
        <Link to="/register" className="text-primary hover:underline">
          Contact an administrator
        </Link>
      </p>
    </AuthLayout>
  );
}
