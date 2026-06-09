import { useMemo, useState } from "react";
import {
  Crown,
  KeyRound,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  UserPlus,
  UsersRound,
  X,
} from "lucide-react";

export default function UserManagement({ users, saveUsers, currentUser, setCurrentUser }) {
  const [form, setForm] = useState({ username: "", password: "1234", role: "staff" });
  const [searchText, setSearchText] = useState("");
  const [message, setMessage] = useState("");
  const [isCreateOpen, setIsCreateOpen] = useState(false);

  const filteredUsers = useMemo(() => {
    return users.filter((user) =>
      `${user.username} ${user.role} ${user.status}`.toLowerCase().includes(searchText.toLowerCase())
    );
  }, [users, searchText]);

  const adminCount = users.filter((user) => user.role === "admin").length;
  const staffCount = users.filter((user) => user.role === "staff").length;

  const updateForm = (field, value) => setForm((prev) => ({ ...prev, [field]: value }));

  const createUser = (event) => {
    event.preventDefault();
    const username = form.username.trim();
    const password = form.password.trim();

    if (!username || !password) {
      setMessage("Please enter username and password.");
      return;
    }

    const duplicatedUser = users.some((user) => user.username.toLowerCase() === username.toLowerCase());
    if (duplicatedUser) {
      setMessage("This username already exists.");
      return;
    }

    const newUser = {
      id: crypto.randomUUID(),
      username,
      password,
      role: form.role,
      status: "active",
      createdAt: new Date().toISOString().slice(0, 10),
    };

    saveUsers([...users, newUser]);
    setForm({ username: "", password: "1234", role: "staff" });
    setIsCreateOpen(false);
    setMessage(`Created user ${username} successfully.`);
  };

  const deleteUser = (userId) => {
    const targetUser = users.find((user) => user.id === userId);
    if (!targetUser) return;

    if (targetUser.id === currentUser.id) {
      setMessage("You cannot delete your own account while logged in.");
      return;
    }

    if (targetUser.role === "admin" && adminCount <= 1) {
      setMessage("At least one admin account is required.");
      return;
    }

    const confirmed = window.confirm(`Delete user ${targetUser.username}?`);
    if (!confirmed) return;

    saveUsers(users.filter((user) => user.id !== userId));
    setMessage(`Deleted user ${targetUser.username}.`);
  };

  const resetPassword = (userId) => {
    const targetUser = users.find((user) => user.id === userId);
    if (!targetUser) return;

    const newPassword = window.prompt(`Enter new password for ${targetUser.username}`, "1234");
    if (!newPassword) return;

    const nextUsers = users.map((user) =>
      user.id === userId ? { ...user, password: newPassword } : user
    );

    saveUsers(nextUsers);

    if (targetUser.id === currentUser.id) {
      const nextCurrentUser = { ...currentUser, password: newPassword };
      setCurrentUser(nextCurrentUser);
      localStorage.setItem("it-task-tracker-current-user", JSON.stringify(nextCurrentUser));
    }

    setMessage(`Reset password for ${targetUser.username} successfully.`);
  };

  const changeRole = (userId, nextRole) => {
    const targetUser = users.find((user) => user.id === userId);
    if (!targetUser) return;

    if (targetUser.role === "admin" && nextRole === "staff" && adminCount <= 1) {
      setMessage("At least one admin account is required.");
      return;
    }

    const nextUsers = users.map((user) =>
      user.id === userId ? { ...user, role: nextRole } : user
    );

    saveUsers(nextUsers);

    if (targetUser.id === currentUser.id) {
      const nextCurrentUser = { ...currentUser, role: nextRole };
      setCurrentUser(nextCurrentUser);
      localStorage.setItem("it-task-tracker-current-user", JSON.stringify(nextCurrentUser));
    }

    setMessage(`Changed role for ${targetUser.username}.`);
  };

  return (
    <section className="user-management fade-in">
      <div className="user-page-top">
        <div>
          <p className="eyebrow">Admin Panel</p>
          <h3>User Access Control</h3>
          <span>Create users, reset passwords, delete accounts and manage permissions.</span>
        </div>

        <button className="primary-action compact" type="button" onClick={() => setIsCreateOpen(true)}>
          <Plus size={18} />
          Create User
        </button>
      </div>

      <div className="user-stats-grid">
        <div className="mini-stat-card">
          <UsersRound size={20} />
          <div><strong>{users.length}</strong><span>Total Users</span></div>
        </div>
        <div className="mini-stat-card">
          <Crown size={20} />
          <div><strong>{adminCount}</strong><span>Admins</span></div>
        </div>
        <div className="mini-stat-card">
          <ShieldCheck size={20} />
          <div><strong>{staffCount}</strong><span>Staff</span></div>
        </div>
      </div>

      {message && <div className="admin-message">{message}</div>}

      <section className="user-list-card polished">
        <div className="user-list-top">
          <div className="card-title no-margin">
            <UserPlus size={22} />
            <div>
              <h4>All Users</h4>
              <span>{filteredUsers.length} account(s) found</span>
            </div>
          </div>

          <label className="search-box">
            <Search size={18} />
            <input value={searchText} onChange={(event) => setSearchText(event.target.value)} placeholder="Search user, role, status..." />
          </label>
        </div>

        <div className="user-table-wrap">
          <table className="user-table polished-table">
            <thead>
              <tr>
                <th>User</th>
                <th>Permission</th>
                <th>Status</th>
                <th>Created</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {filteredUsers.map((user) => (
                <tr key={user.id}>
                  <td>
                    <div className="user-cell">
                      <div className={`user-avatar ${user.role}`}>{user.username.charAt(0).toUpperCase()}</div>
                      <div>
                        <strong>{user.username}</strong>
                        <span>{user.id === currentUser.id ? "Current session" : "User account"}</span>
                      </div>
                      {user.id === currentUser.id && <span className="me-tag">Me</span>}
                    </div>
                  </td>
                  <td>
                    <div className="permission-cell">
                      <span className={`role-badge ${user.role}`}>{user.role}</span>
                      <select className="role-select" value={user.role} onChange={(event) => changeRole(user.id, event.target.value)}>
                        <option value="admin">admin</option>
                        <option value="staff">staff</option>
                      </select>
                    </div>
                  </td>
                  <td><span className="status-pill">{user.status}</span></td>
                  <td>{user.createdAt}</td>
                  <td>
                    <div className="table-actions">
                      <button className="reset-button" type="button" onClick={() => resetPassword(user.id)}>
                        <KeyRound size={16} />Reset
                      </button>
                      <button className="delete-button" type="button" onClick={() => deleteUser(user.id)}>
                        <Trash2 size={16} />Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {isCreateOpen && (
        <div className="modal-backdrop" onMouseDown={() => setIsCreateOpen(false)}>
          <form className="create-user-modal" onSubmit={createUser} onMouseDown={(event) => event.stopPropagation()}>
            <div className="modal-title-row">
              <div>
                <p className="eyebrow">New Account</p>
                <h4>Create User</h4>
              </div>
              <button type="button" className="modal-close" onClick={() => setIsCreateOpen(false)}><X size={18} /></button>
            </div>

            <label>Username
              <input value={form.username} onChange={(event) => updateForm("username", event.target.value)} placeholder="Example: NewStaff" autoFocus />
            </label>
            <label>Password
              <input value={form.password} onChange={(event) => updateForm("password", event.target.value)} placeholder="Default: 1234" />
            </label>
            <label>Role
              <select value={form.role} onChange={(event) => updateForm("role", event.target.value)}>
                <option value="staff">staff</option>
                <option value="admin">admin</option>
              </select>
            </label>

            <button className="primary-action" type="submit"><Plus size={18} />Create User</button>
          </form>
        </div>
      )}
    </section>
  );
}
