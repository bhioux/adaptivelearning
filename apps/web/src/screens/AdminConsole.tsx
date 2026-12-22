import { useEffect, useState } from "react";
import { createUser, deleteUser, listUsers, type AdminUser } from "../api";

const ROLES = ["STUDENT", "TUTOR", "PARENT", "ADMIN"];

export function AdminConsole() {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("STUDENT");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = () => {
    listUsers()
      .then((data) => setUsers(data.users))
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Failed to load users"));
  };

  useEffect(load, []);

  const create = async () => {
    setMessage(null);
    try {
      await createUser({ email: email.trim(), password, role });
      setMessage(`Created ${email}`);
      setEmail("");
      setPassword("");
      load();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Create failed");
    }
  };

  const remove = async (id: string) => {
    setMessage(null);
    try {
      await deleteUser(id);
      setMessage("User deleted");
      load();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Delete failed");
    }
  };

  return (
    <section className="pad-top-8">
      <h1 className="heading-xl">Admin console</h1>
      <p className="muted text-sm">User management and role assignment.</p>
      {error && <p className="form-error">{error}</p>}
      {message && <p className="muted text-sm pad-top-4">{message}</p>}

      <div className="card pad-6 pad-top-4">
        <h2 className="heading-md">Create user</h2>
        <div className="grid grid--3 gap-4 pad-top-4">
          <div className="field">
            <span>Email</span>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div className="field">
            <span>Temporary password</span>
            <input value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
          <div className="field">
            <span>Role</span>
            <select value={role} onChange={(e) => setRole(e.target.value)}>
              {ROLES.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>
        </div>
        <button className="btn btn--primary pad-top-4" onClick={() => void create()}>
          Create user
        </button>
      </div>

      <div className="card pad-top-8">
        <table className="table">
          <thead>
            <tr>
              <th>Email</th>
              <th>Role</th>
              <th>2FA</th>
              <th>Created</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {users.map((user) => (
              <tr key={user.id}>
                <td>{user.email}</td>
                <td>
                  <span className={`role-badge role-badge--${user.role.toLowerCase()}`}>{user.role}</span>
                </td>
                <td>{user.twoFactorEnabled ? "On" : "Off"}</td>
                <td className="muted text-xs">{new Date(user.createdAt).toLocaleDateString()}</td>
                <td>
                  <button className="btn" onClick={() => void remove(user.id)}>
                    Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}