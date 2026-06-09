import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  Bell,
  CheckCircle2,
  ClipboardList,
  ListChecks,
  LayoutDashboard,
  LogOut,
  MonitorCog,
  ShieldCheck,
  UserCog,
  TicketCheck,
  UsersRound,
  Truck,
  AlertTriangle,
  CalendarClock,
  FileCheck2,
  Clock3,
  PackageOpen,
  TrendingUp,
  UserCheck,
  X,
  BarChart3,
} from "lucide-react";

import LoginPage from "./pages/LoginPage.jsx";
import UserManagement from "./components/UserManagement.jsx";
import TicketManagement from "./components/TicketManagement.jsx";
import Reports from "./components/Reports.jsx";
import "./styles/dashboard.css";

const USERS_STORAGE_KEY = "it-task-tracker-users";
const SESSION_STORAGE_KEY = "it-task-tracker-current-user";
const TICKETS_STORAGE_KEY = "it-task-tracker-tickets";

const defaultUsers = [
  { id: "u-admin-aof", username: "Aof", password: "1234", role: "admin", status: "active", createdAt: "2026-05-22" },
  { id: "u-admin-bank", username: "Bank", password: "1234", role: "admin", status: "active", createdAt: "2026-05-22" },
  { id: "u-staff-flook", username: "Flook", password: "1234", role: "staff", status: "active", createdAt: "2026-05-22" },
  { id: "u-staff-frank", username: "Frank", password: "1234", role: "staff", status: "active", createdAt: "2026-05-22" },
  { id: "u-staff-top", username: "Top", password: "1234", role: "staff", status: "active", createdAt: "2026-05-22" },
  { id: "u-staff-zack", username: "Zack", password: "1234", role: "staff", status: "active", createdAt: "2026-05-22" },
  { id: "u-staff-nueng", username: "Nueng", password: "1234", role: "staff", status: "active", createdAt: "2026-05-22" },
  { id: "u-staff-phum", username: "Phum", password: "1234", role: "staff", status: "active", createdAt: "2026-05-22" },
];

const demoTickets = [
  {
    id: "ticket-demo-001",
    ticketNo: "IT-0001",
    requester: "New Staff",
    department: "Operation",
    title: "Prepare notebook for new staff",
    description: "เตรียมเครื่อง, ลง ESET, เปลี่ยน Computer Name และส่งมอบให้ User",
    assignTo: "Flook",
    assignees: ["Flook"],
    status: "Preparing",
    priority: "High",
    dueDate: "2026-05-29",
    checklist: { eset: true, moveComName: true, transferForm: false, userConfirmed: false },
    devices: [
      { id: "notebook", name: "Notebook", qty: 1 },
      { id: "desktop", name: "Desktop PC", qty: 0 },
      { id: "monitor", name: "Monitor", qty: 1 },
      { id: "headset", name: "Headset", qty: 1 },
      { id: "keyboardMouse", name: "Keyboard / Mouse", qty: 1 },
      { id: "other", name: "Other", qty: 0 },
    ],
    createdBy: "Aof",
    createdAt: "2026-05-26T09:00:00.000Z",
    updatedAt: "2026-05-26T10:00:00.000Z",
    completedAt: "",
  },
];

function getStoredTickets() {
  const savedTickets = localStorage.getItem(TICKETS_STORAGE_KEY);
  if (!savedTickets) {
    localStorage.setItem(TICKETS_STORAGE_KEY, JSON.stringify(demoTickets));
    return demoTickets;
  }

  try {
    const parsedTickets = JSON.parse(savedTickets);
    return Array.isArray(parsedTickets) ? parsedTickets : demoTickets;
  } catch {
    localStorage.setItem(TICKETS_STORAGE_KEY, JSON.stringify(demoTickets));
    return demoTickets;
  }
}

function formatRelativeTime(value) {
  if (!value) return "now";
  const diffMs = Date.now() - new Date(value).getTime();
  const minutes = Math.max(0, Math.floor(diffMs / 60000));
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hr ago`;
  const days = Math.floor(hours / 24);
  return `${days} day${days > 1 ? "s" : ""} ago`;
}

function getDueState(dueDate) {
  if (!dueDate) return "";
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const due = new Date(`${dueDate}T00:00:00`);
  const diff = Math.round((due - today) / 86400000);
  if (diff < 0) return "overdue";
  if (diff === 0) return "today";
  return "";
}

function getTicketAssignees(ticket) {
  if (Array.isArray(ticket.assignees)) return ticket.assignees.filter(Boolean);
  return ticket.assignTo ? [ticket.assignTo] : [];
}



function parseDateValue(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function shortDate(value) {
  const date = parseDateValue(value);
  if (!date) return "-";
  return new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short" }).format(date);
}

function getDashboardInsights(tickets, users) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const activeTickets = tickets.filter((ticket) => ticket.status !== "Complete");
  const overdueTickets = activeTickets.filter((ticket) => {
    if (!ticket.dueDate) return false;
    const due = new Date(`${ticket.dueDate}T00:00:00`);
    return due < today;
  });
  const dueTodayTickets = activeTickets.filter((ticket) => {
    if (!ticket.dueDate) return false;
    const due = new Date(`${ticket.dueDate}T00:00:00`);
    return due.getTime() === today.getTime();
  });
  const pendingDelivery = activeTickets.filter((ticket) => ticket.delivery?.deliverBy && ticket.delivery?.status === "Pending Delivery");
  const transferWaiting = activeTickets.filter((ticket) => ticket.transfer?.sentToOp && !ticket.transfer?.signedReturned);
  const urgentTickets = activeTickets.filter((ticket) => ticket.priority === "Urgent" || ticket.priority === "High");
  const completionRate = tickets.length ? Math.round((tickets.filter((ticket) => ticket.status === "Complete").length / tickets.length) * 100) : 0;

  const staff = users.filter((user) => user.role === "staff" && user.status === "active");
  const staffWorkload = staff
    .map((user) => ({
      name: user.username,
      total: activeTickets.filter((ticket) => getTicketAssignees(ticket).includes(user.username) || ticket.delivery?.deliverBy === user.username).length,
      preparing: activeTickets.filter((ticket) => getTicketAssignees(ticket).includes(user.username) && ticket.status === "Preparing").length,
      delivery: activeTickets.filter((ticket) => ticket.delivery?.deliverBy === user.username && ticket.delivery?.status === "Pending Delivery").length,
    }))
    .sort((a, b) => b.total - a.total)
    .slice(0, 6);

  const recentTickets = [...tickets]
    .sort((a, b) => new Date(b.updatedAt || b.createdAt || 0) - new Date(a.updatedAt || a.createdAt || 0))
    .slice(0, 6);

  return {
    activeTickets,
    overdueTickets,
    dueTodayTickets,
    pendingDelivery,
    transferWaiting,
    urgentTickets,
    completionRate,
    staffWorkload,
    recentTickets,
  };
}

function buildNotifications(tickets, currentUser) {
  if (!currentUser) return [];
  const username = currentUser.username;
  const related = tickets.filter((ticket) =>
    getTicketAssignees(ticket).includes(username) ||
    ticket.createdBy === username ||
    ticket.delivery?.deliverBy === username
  );

  const items = [];
  related.forEach((ticket) => {
    if (getTicketAssignees(ticket).includes(username) && ticket.status !== "Complete") {
      items.push({
        id: `assigned-${ticket.id}-${ticket.updatedAt || ticket.createdAt || ""}`,
        type: "assigned",
        icon: TicketCheck,
        color: "blue",
        title: "New ticket assigned",
        text: `${ticket.ticketNo} assigned to you`,
        ticketNo: ticket.ticketNo,
        at: ticket.updatedAt || ticket.createdAt,
      });
    }
    if (ticket.delivery?.deliverBy === username && ticket.delivery?.status === "Pending Delivery") {
      items.push({
        id: `delivery-${ticket.id}-${ticket.delivery?.assignedAt || ""}`,
        type: "delivery",
        icon: Truck,
        color: "orange",
        title: "Delivery task assigned",
        text: `You have a delivery task for ${ticket.ticketNo}`,
        ticketNo: ticket.ticketNo,
        at: ticket.delivery?.assignedAt || ticket.updatedAt || ticket.createdAt,
      });
    }
    const dueState = getDueState(ticket.dueDate);
    if (dueState && ticket.status !== "Complete") {
      items.push({
        id: `${dueState}-${ticket.id}-${ticket.dueDate}`,
        type: dueState,
        icon: dueState === "overdue" ? AlertTriangle : CalendarClock,
        color: dueState === "overdue" ? "red" : "yellow",
        title: dueState === "overdue" ? "Overdue ticket" : "Due today",
        text: `${ticket.ticketNo} is ${dueState === "overdue" ? "overdue" : "due today"}`,
        ticketNo: ticket.ticketNo,
        at: ticket.updatedAt || ticket.createdAt,
      });
    }
    if (ticket.transfer?.signedReturned) {
      items.push({
        id: `transfer-${ticket.id}-${ticket.transfer?.returnedAt || ""}`,
        type: "transfer",
        icon: FileCheck2,
        color: "green",
        title: "Transfer form returned",
        text: `OP signed transfer form for ${ticket.ticketNo}`,
        ticketNo: ticket.ticketNo,
        at: ticket.transfer?.returnedAt || ticket.updatedAt || ticket.createdAt,
      });
    }
  });
  return items
    .filter((item, index, arr) => arr.findIndex((x) => x.id === item.id) === index)
    .sort((a, b) => new Date(b.at || 0) - new Date(a.at || 0))
    .slice(0, 12);
}

function getStoredUsers() {
  const savedUsers = localStorage.getItem(USERS_STORAGE_KEY);
  if (!savedUsers) {
    localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(defaultUsers));
    return defaultUsers;
  }

  try {
    const parsedUsers = JSON.parse(savedUsers);
    return Array.isArray(parsedUsers) ? parsedUsers : defaultUsers;
  } catch {
    localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(defaultUsers));
    return defaultUsers;
  }
}

export default function App() {
  const [users, setUsers] = useState([]);
  const [currentUser, setCurrentUser] = useState(null);
  const [tickets, setTickets] = useState([]);
  const [activeMenu, setActiveMenu] = useState("dashboard");
  const [showNotifications, setShowNotifications] = useState(false);
  const [readNotificationIds, setReadNotificationIds] = useState([]);
  const [toast, setToast] = useState(null);

  useEffect(() => {
    const storedUsers = getStoredUsers();
    const storedTickets = getStoredTickets();
    setUsers(storedUsers);
    setTickets(storedTickets);

    const savedSession = localStorage.getItem(SESSION_STORAGE_KEY);
    if (savedSession) {
      try {
        const parsedSession = JSON.parse(savedSession);
        const stillExistingUser = storedUsers.find(
          (user) => user.id === parsedSession.id && user.status === "active"
        );

        if (stillExistingUser) {
          setCurrentUser(stillExistingUser);
        } else {
          localStorage.removeItem(SESSION_STORAGE_KEY);
        }
      } catch {
        localStorage.removeItem(SESSION_STORAGE_KEY);
      }
    }
  }, []);

  useEffect(() => {
    if (!currentUser) return;
    try {
      const saved = localStorage.getItem(`it-task-tracker-read-notifications-${currentUser.username}`);
      setReadNotificationIds(saved ? JSON.parse(saved) : []);
    } catch {
      setReadNotificationIds([]);
    }
  }, [currentUser?.username]);

  const notifications = useMemo(() => buildNotifications(tickets, currentUser), [tickets, currentUser]);
  const unreadNotifications = notifications.filter((item) => !readNotificationIds.includes(item.id));
  const deliveryTaskCount = notifications.filter((item) => item.type === "delivery").length;
  const myTicketUnreadCount = notifications.filter((item) => !readNotificationIds.includes(item.id) && ["assigned", "overdue", "today"].includes(item.type)).length;

  useEffect(() => {
    if (!currentUser || unreadNotifications.length === 0) return;
    const newest = unreadNotifications[0];
    setToast(newest);
    const timer = window.setTimeout(() => setToast(null), 4200);
    return () => window.clearTimeout(timer);
  }, [currentUser?.username, unreadNotifications[0]?.id]);

  const markNotificationRead = (id) => {
    if (!currentUser) return;
    const next = Array.from(new Set([...readNotificationIds, id]));
    setReadNotificationIds(next);
    localStorage.setItem(`it-task-tracker-read-notifications-${currentUser.username}`, JSON.stringify(next));
  };

  const markAllNotificationsRead = () => {
    if (!currentUser) return;
    const next = notifications.map((item) => item.id);
    setReadNotificationIds(next);
    localStorage.setItem(`it-task-tracker-read-notifications-${currentUser.username}`, JSON.stringify(next));
  };

  const saveUsers = (nextUsers) => {
    setUsers(nextUsers);
    localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(nextUsers));
  };

  const saveTickets = (nextTickets) => {
    setTickets(nextTickets);
    localStorage.setItem(TICKETS_STORAGE_KEY, JSON.stringify(nextTickets));
  };

  const handleLogin = (userData) => {
    setCurrentUser(userData);
    setActiveMenu("dashboard");
    localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(userData));
  };

  const handleLogout = () => {
    setCurrentUser(null);
    setActiveMenu("dashboard");
    localStorage.removeItem(SESSION_STORAGE_KEY);
  };

  const stats = useMemo(() => {
    return {
      totalUsers: users.length,
      admins: users.filter((user) => user.role === "admin").length,
      staff: users.filter((user) => user.role === "staff").length,
      activeUsers: users.filter((user) => user.status === "active").length,
      totalTickets: tickets.length,
      preparingTickets: tickets.filter((ticket) => ticket.status === "Preparing").length,
      deliveredTickets: tickets.filter((ticket) => ticket.status === "Delivered").length,
      completeTickets: tickets.filter((ticket) => ticket.status === "Complete").length,
    };
  }, [users, tickets]);
  const dashboardInsights = useMemo(() => getDashboardInsights(tickets, users), [tickets, users]);

  if (!currentUser) {
    return <LoginPage users={users} onLogin={handleLogin} />;
  }

  return (
    <main className="dashboard-page">
      <aside className="dashboard-sidebar">
        <div className="dashboard-logo">
          <div className="dashboard-logo-icon">IT</div>
          <div>
            <h1>IT Task Tracker</h1>
            <p>Internal IT Operations</p>
          </div>
        </div>

        <div className="sidebar-user-card">
          <div className="sidebar-avatar">{currentUser.username.charAt(0).toUpperCase()}</div>
          <div>
            <strong>{currentUser.username}</strong>
            <span className="online-dot">Online • {currentUser.role}</span>
          </div>
        </div>

        <nav className="dashboard-nav">
          <button className={activeMenu === "dashboard" ? "active" : ""} onClick={() => setActiveMenu("dashboard")}>
            <LayoutDashboard size={18} />
            Dashboard
          </button>


          <button className={activeMenu === "allTickets" ? "active" : ""} onClick={() => setActiveMenu("allTickets")}>
            <TicketCheck size={18} />
            <span>All Tickets</span>
            {tickets.length > 0 && <b className="nav-count blue">{tickets.length}</b>}
          </button>

          <button className={activeMenu === "myTickets" ? "active" : ""} onClick={() => setActiveMenu("myTickets")}>
            <ListChecks size={18} />
            <span>My Tickets</span>
            {myTicketUnreadCount > 0 && <b className="nav-count red">{myTicketUnreadCount}</b>}
          </button>

          <button className={`delivery-nav-button ${activeMenu === "deliveryTasks" ? "active" : ""}`} onClick={() => setActiveMenu("deliveryTasks")}>
            <Truck size={18} />
            <span>Delivery Tasks</span>
            {deliveryTaskCount > 0 && <b className="nav-count amber">{deliveryTaskCount}</b>}
          </button>

          <button className={activeMenu === "reports" ? "active" : ""} onClick={() => setActiveMenu("reports")}>
            <BarChart3 size={18} />
            <span>Reports</span>
          </button>

          {currentUser.role === "admin" && (
            <button className={activeMenu === "users" ? "active" : ""} onClick={() => setActiveMenu("users")}>
              <UserCog size={18} />
              Manage Users
            </button>
          )}
        </nav>

        <div className="sidebar-footer-card">
          <Activity size={18} />
          <div>
            <strong>System Ready</strong>
            <span>LocalStorage Mode</span>
          </div>
        </div>
      </aside>

      <section className="dashboard-main">
        <header className={`dashboard-header ${["allTickets", "myTickets", "deliveryTasks"].includes(activeMenu) ? "compact-app-header" : ""}`}>
          {! ["allTickets", "myTickets", "deliveryTasks"].includes(activeMenu) && (
            <div>
              <p className="eyebrow">Welcome back</p>
              <h2>{activeMenu === "users" ? "User Management" : "IT Operations Center"}</h2>
              <span>Signed in as <strong>{currentUser.role}</strong></span>
            </div>
          )}

          <div className="header-actions">
            <div className="notification-wrapper">
              <button
                className={`icon-action notification-bell ${unreadNotifications.length ? "has-unread" : ""}`}
                type="button"
                title="Notifications"
                onClick={() => setShowNotifications((prev) => !prev)}
              >
                <Bell size={18} />
                {unreadNotifications.length > 0 && <b>{unreadNotifications.length}</b>}
              </button>

              {showNotifications && (
                <div className="notification-panel">
                  <div className="notification-panel-head">
                    <strong>Notifications</strong>
                    <button type="button" onClick={markAllNotificationsRead}>Mark all as read</button>
                  </div>
                  <div className="notification-list">
                    {notifications.length === 0 && <div className="empty-notification">No notifications</div>}
                    {notifications.map((item) => {
                      const Icon = item.icon;
                      const unread = !readNotificationIds.includes(item.id);
                      return (
                        <button
                          key={item.id}
                          type="button"
                          className={`notification-item ${item.color} ${unread ? "unread" : ""}`}
                          onClick={() => { markNotificationRead(item.id); setActiveMenu(item.type === "delivery" ? "deliveryTasks" : "myTickets"); setShowNotifications(false); }}
                        >
                          <span className="notification-icon"><Icon size={18} /></span>
                          <span>
                            <strong>{item.title}</strong>
                            <small>{item.text}</small>
                            <em>{formatRelativeTime(item.at)}</em>
                          </span>
                          {unread && <i>New</i>}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
            <button className="logout-button" onClick={handleLogout}>
              <LogOut size={18} />
              Logout
            </button>
          </div>
        </header>

        {activeMenu === "dashboard" && (
          <section className="dashboard-content fade-in executive-dashboard">
            <div className="dashboard-hero-card">
              <div>
                <p className="eyebrow">Live IT operation</p>
                <h3>Dashboard Overview</h3>
                <p>
                  สรุปภาพรวมงาน IT ทั้งหมด ตั้งแต่ Ticket ใหม่, งานที่กำลัง Prepare,
                  Transfer Form, Delivery และงานที่ต้องรีบติดตาม
                </p>
              </div>
              <div className="hero-score-card">
                <TrendingUp size={22} />
                <span>Completion Rate</span>
                <strong>{dashboardInsights.completionRate}%</strong>
              </div>
            </div>

            <div className="summary-grid dashboard-kpi-grid">
              <button className="summary-card red clickable-kpi" type="button" onClick={() => setActiveMenu("allTickets")}>
                <ClipboardList size={24} />
                <p>Total Tickets</p>
                <strong>{stats.totalTickets}</strong>
                <span>All task requests</span>
              </button>

              <button className="summary-card clickable-kpi" type="button" onClick={() => setActiveMenu("allTickets")}>
                <Activity size={24} />
                <p>Preparing</p>
                <strong>{stats.preparingTickets}</strong>
                <span>Checklist / serial in progress</span>
              </button>

              <button className="summary-card clickable-kpi" type="button" onClick={() => setActiveMenu("deliveryTasks")}>
                <Truck size={24} />
                <p>Pending Delivery</p>
                <strong>{dashboardInsights.pendingDelivery.length}</strong>
                <span>Assigned delivery tasks</span>
              </button>

              <button className="summary-card green clickable-kpi" type="button" onClick={() => setActiveMenu("allTickets")}>
                <CheckCircle2 size={24} />
                <p>Complete</p>
                <strong>{stats.completeTickets}</strong>
                <span>Finished delivery</span>
              </button>
            </div>

            <div className="attention-grid">
              <div className="attention-card danger">
                <AlertTriangle size={20} />
                <div><strong>{dashboardInsights.overdueTickets.length}</strong><span>Overdue</span></div>
              </div>
              <div className="attention-card warning">
                <Clock3 size={20} />
                <div><strong>{dashboardInsights.dueTodayTickets.length}</strong><span>Due Today</span></div>
              </div>
              <div className="attention-card purple">
                <FileCheck2 size={20} />
                <div><strong>{dashboardInsights.transferWaiting.length}</strong><span>Waiting OP Sign</span></div>
              </div>
              <div className="attention-card orange">
                <PackageOpen size={20} />
                <div><strong>{dashboardInsights.urgentTickets.length}</strong><span>Urgent / High</span></div>
              </div>
            </div>

            <div className="dashboard-board-grid">
              <section className="dashboard-panel wide-panel">
                <div className="panel-title-row between">
                  <div>
                    <p className="eyebrow">Pipeline</p>
                    <h3>Ticket Workflow Status</h3>
                  </div>
                  <button className="mini-link-button" type="button" onClick={() => setActiveMenu("allTickets")}>View all</button>
                </div>

                <div className="status-pipeline">
                  {[
                    { label: "New", value: tickets.filter((ticket) => ticket.status === "New").length, icon: ClipboardList },
                    { label: "Preparing", value: stats.preparingTickets, icon: MonitorCog },
                    { label: "Delivered", value: stats.deliveredTickets, icon: Truck },
                    { label: "Complete", value: stats.completeTickets, icon: CheckCircle2 },
                  ].map((item) => {
                    const Icon = item.icon;
                    const percent = stats.totalTickets ? Math.round((item.value / stats.totalTickets) * 100) : 0;
                    return (
                      <div className="pipeline-step" key={item.label}>
                        <div className="pipeline-head"><Icon size={18} /><strong>{item.label}</strong><span>{item.value}</span></div>
                        <div className="pipeline-bar"><i style={{ width: `${percent}%` }} /></div>
                        <small>{percent}% of all tickets</small>
                      </div>
                    );
                  })}
                </div>
              </section>

              <section className="dashboard-panel">
                <div className="panel-title-row between">
                  <div>
                    <p className="eyebrow">Team</p>
                    <h3>Staff Workload</h3>
                  </div>
                  <UserCheck size={20} />
                </div>
                <div className="workload-list">
                  {dashboardInsights.staffWorkload.length === 0 && <div className="empty-dashboard-state">No active staff</div>}
                  {dashboardInsights.staffWorkload.map((staff) => {
                    const max = Math.max(...dashboardInsights.staffWorkload.map((item) => item.total), 1);
                    return (
                      <div className="workload-row" key={staff.name}>
                        <div><strong>{staff.name}</strong><span>{staff.preparing} prepare • {staff.delivery} delivery</span></div>
                        <div className="workload-meter"><i style={{ width: `${(staff.total / max) * 100}%` }} /></div>
                        <b>{staff.total}</b>
                      </div>
                    );
                  })}
                </div>
              </section>
            </div>

            <div className="dashboard-board-grid bottom-grid">
              <section className="dashboard-panel">
                <div className="panel-title-row between">
                  <div>
                    <p className="eyebrow">Action required</p>
                    <h3>Need Attention</h3>
                  </div>
                  <AlertTriangle size={20} />
                </div>
                <div className="attention-ticket-list">
                  {[...dashboardInsights.overdueTickets, ...dashboardInsights.dueTodayTickets, ...dashboardInsights.transferWaiting].slice(0, 6).map((ticket) => (
                    <button type="button" key={ticket.id} onClick={() => setActiveMenu("allTickets")}>
                      <strong>{ticket.ticketNo}</strong>
                      <span>{ticket.title || ticket.requester || "Untitled ticket"}</span>
                      <em>{ticket.dueDate ? `Due ${shortDate(ticket.dueDate)}` : ticket.transfer?.sentToOp ? "Waiting OP signed form" : ticket.status}</em>
                    </button>
                  ))}
                  {dashboardInsights.overdueTickets.length + dashboardInsights.dueTodayTickets.length + dashboardInsights.transferWaiting.length === 0 && (
                    <div className="empty-dashboard-state">No urgent follow-up right now</div>
                  )}
                </div>
              </section>

              <section className="dashboard-panel wide-panel">
                <div className="panel-title-row between">
                  <div>
                    <p className="eyebrow">Latest movement</p>
                    <h3>Recent Tickets</h3>
                  </div>
                  <button className="mini-link-button" type="button" onClick={() => setActiveMenu("allTickets")}>Open tickets</button>
                </div>
                <div className="recent-ticket-table">
                  {dashboardInsights.recentTickets.map((ticket) => (
                    <button type="button" key={ticket.id} onClick={() => setActiveMenu("allTickets")}>
                      <span><strong>{ticket.ticketNo}</strong><small>{ticket.requester || "-"}</small></span>
                      <span>{ticket.title || "No title"}</span>
                      <span>{ticket.assignTo || "Unassigned"}</span>
                      <em className={`status-mini ${String(ticket.status).toLowerCase()}`}>{ticket.status}</em>
                    </button>
                  ))}
                  {dashboardInsights.recentTickets.length === 0 && <div className="empty-dashboard-state">No ticket data yet</div>}
                </div>
              </section>
            </div>
          </section>
        )}

        {activeMenu === "allTickets" && (
          <TicketManagement
            mode="all"
            tickets={tickets}
            saveTickets={saveTickets}
            users={users}
            currentUser={currentUser}
          />
        )}

        {activeMenu === "myTickets" && (
          <TicketManagement
            mode="my"
            tickets={tickets}
            saveTickets={saveTickets}
            users={users}
            currentUser={currentUser}
          />
        )}

        {activeMenu === "deliveryTasks" && (
          <TicketManagement
            mode="delivery"
            tickets={tickets}
            saveTickets={saveTickets}
            users={users}
            currentUser={currentUser}
          />
        )}

        {activeMenu === "reports" && (
          <Reports
            tickets={tickets}
            users={users}
            currentUser={currentUser}
          />
        )}

        {activeMenu === "users" && currentUser.role === "admin" && (
          <UserManagement
            users={users}
            saveUsers={saveUsers}
            currentUser={currentUser}
            setCurrentUser={setCurrentUser}
          />
        )}
      </section>
      {toast && (
        <div className={`notification-toast ${toast.color}`}>
          <button type="button" onClick={() => setToast(null)}><X size={14} /></button>
          <strong>{toast.title}</strong>
          <span>{toast.text}</span>
        </div>
      )}
    </main>
  );
}
