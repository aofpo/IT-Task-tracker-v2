import { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowDownToLine,
  BarChart3,
  CalendarDays,
  CheckCircle2,
  Clock3,
  Download,
  FileSpreadsheet,
  FileText,
  Filter,
  PackageCheck,
  RotateCcw,
  Search,
  ShieldCheck,
  Truck,
  UserCheck,
} from "lucide-react";

const REPORT_TABS = [
  { id: "executive", label: "Executive Summary" },
  { id: "operational", label: "Ticket Operational" },
  { id: "sla", label: "SLA / Aging" },
  { id: "delivery", label: "Delivery / Return" },
  { id: "serial", label: "Serial Tracking" },
];

const STATUS_ORDER = ["New", "Preparing", "Delivered", "Complete", "Cancelled"];
const DEVICE_ALIASES = {
  notebook: "Notebook",
  laptop: "Notebook",
  "desktop pc": "Desktop PC",
  desktop: "Desktop PC",
  monitor: "Monitor",
  headset: "Headset",
  mouse: "Mouse",
  keyboard: "Keyboard",
  "keyboard / mouse": "Keyboard / Mouse",
  keyboardmouse: "Keyboard / Mouse",
  other: "Other",
};

function parseDate(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function toDateOnly(value) {
  const date = parseDate(value);
  return date ? date.toISOString().slice(0, 10) : "";
}

function formatDate(value) {
  const date = parseDate(value);
  if (!date) return "-";
  return new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric" }).format(date);
}

function formatDateTime(value) {
  const date = parseDate(value);
  if (!date) return "-";
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function currentMonthRange() {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10);
  const end = new Date(now.getFullYear(), now.getMonth() + 1, 0).toISOString().slice(0, 10);
  return { start, end };
}

function normalize(value) {
  return String(value ?? "").trim().toLowerCase();
}

function getAssignees(ticket) {
  if (Array.isArray(ticket.assignees) && ticket.assignees.length) return ticket.assignees.filter(Boolean);
  return ticket.assignTo ? [ticket.assignTo] : [];
}

function allEquipment(ticket) {
  return [...(ticket.equipment || []), ...(ticket.addons || []), ...(ticket.devices || [])];
}

function cleanDeviceName(name = "") {
  const key = normalize(name);
  return DEVICE_ALIASES[key] || String(name || "Device").trim() || "Device";
}

function splitSerials(value = "") {
  return String(value || "")
    .split(/\n|,|;/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function deviceRows(ticket) {
  return allEquipment(ticket)
    .filter((item) => Number(item.qty || 0) > 0)
    .map((item) => {
      const qty = Number(item.qty || 0);
      const serials = splitSerials(item.serials);
      return {
        device: cleanDeviceName(item.name || item.id),
        qty,
        serials: serials.length ? serials : ["-"],
        assetTag: item.assetTag || item.assetNo || item.tag || "-",
      };
    });
}

function equipmentSummary(ticket) {
  const rows = deviceRows(ticket);
  if (!rows.length) return "No device";
  return rows.map((row) => `${row.device} x${row.qty}`).join(", ");
}

function inferMovementType(ticket) {
  const explicit = ticket.movementType || ticket.ticketType || ticket.requestType || ticket.type;
  if (explicit) return String(explicit);
  const text = normalize([ticket.title, ticket.description, ticket.notes, ticket.status].filter(Boolean).join(" "));
  if (/return|returned|คืน|รับคืน/.test(text)) return "Return";
  if (/transfer|โยกย้าย|ย้าย/.test(text)) return "Transfer";
  if (/replace|replacement|เปลี่ยน/.test(text)) return "Replacement";
  if (/repair|ซ่อม/.test(text)) return "Repair";
  return "Issue";
}

function movementLabel(type) {
  const text = normalize(type);
  if (/return|คืน|รับคืน/.test(text)) return "Return";
  if (/transfer|โยก|ย้าย/.test(text)) return "Transfer";
  if (/replace|เปลี่ยน/.test(text)) return "Replacement";
  if (/repair|ซ่อม/.test(text)) return "Repair";
  return "Issue";
}

function getTicketDate(ticket) {
  return toDateOnly(ticket.completedAt || ticket.delivery?.deliveredAt || ticket.updatedAt || ticket.createdAt);
}

function getDueState(ticket) {
  if (!ticket.dueDate) return { label: "-", className: "neutral", daysLeft: "-", isOverSla: false };
  const dueEnd = new Date(`${ticket.dueDate}T23:59:59`);
  if (Number.isNaN(dueEnd.getTime())) return { label: "-", className: "neutral", daysLeft: "-", isOverSla: false };

  if (ticket.status === "Complete") {
    const completed = parseDate(ticket.completedAt || ticket.delivery?.deliveredAt || ticket.updatedAt);
    if (completed && completed > dueEnd) {
      const daysLate = Math.max(1, Math.ceil((completed - dueEnd) / 86400000));
      return { label: "Completed Late", className: "warning", daysLeft: `+${daysLate} day${daysLate > 1 ? "s" : ""}`, isOverSla: true };
    }
    return { label: "Completed On Time", className: "success", daysLeft: "On time", isOverSla: false };
  }

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const due = new Date(`${ticket.dueDate}T00:00:00`);
  const diff = Math.round((due - today) / 86400000);
  if (diff < 0) return { label: "Overdue", className: "danger", daysLeft: `${Math.abs(diff)} day overdue`, isOverSla: true };
  if (diff === 0) return { label: "Due today", className: "warning", daysLeft: "Today", isOverSla: false };
  return { label: "On Track", className: "success", daysLeft: `${diff} day${diff > 1 ? "s" : ""}`, isOverSla: false };
}

function getAgingDays(ticket) {
  const start = parseDate(ticket.createdAt || ticket.updatedAt);
  const end = ticket.status === "Complete" ? parseDate(ticket.completedAt || ticket.updatedAt) || new Date() : new Date();
  if (!start || !end) return 0;
  return Math.max(0, Math.ceil((end - start) / 86400000));
}

function isInRange(ticket, from, to) {
  const date = getTicketDate(ticket);
  if (!date) return true;
  if (from && date < from) return false;
  if (to && date > to) return false;
  return true;
}

function csvEscape(value) {
  const text = String(value ?? "");
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function downloadText(content, fileName, type = "text/plain;charset=utf-8") {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function exportCsv(fileName, headers, rows) {
  const csv = [headers, ...rows].map((row) => row.map(csvEscape).join(",")).join("\n");
  downloadText(`\uFEFF${csv}`, fileName, "text/csv;charset=utf-8");
}

function printHtmlAsPdf(html) {
  const win = window.open("", "_blank", "width=1200,height=900");
  if (!win) return;
  win.document.open();
  win.document.write(html);
  win.document.close();
  win.focus();
  window.setTimeout(() => {
    win.print();
  }, 400);
}

function buildReportRows(tickets) {
  return tickets.map((ticket) => {
    const due = getDueState(ticket);
    return {
      ticket,
      ticketNo: ticket.ticketNo || "-",
      requester: ticket.requester || "-",
      department: ticket.department || "-",
      title: ticket.title || "-",
      device: equipmentSummary(ticket),
      assignee: getAssignees(ticket).join(" / ") || "Unassigned",
      status: ticket.status || "-",
      priority: ticket.priority || "Normal",
      dueDate: ticket.dueDate || "-",
      daysLeft: due.daysLeft,
      sla: due.label,
      slaClass: due.className,
      isOverSla: due.isOverSla,
      createdAt: ticket.createdAt || "",
      updatedAt: ticket.updatedAt || "",
      agingDays: getAgingDays(ticket),
      movement: movementLabel(inferMovementType(ticket)),
      deliverBy: ticket.delivery?.deliverBy || "-",
      deliveredAt: ticket.delivery?.deliveredAt || "",
      receiverName: ticket.delivery?.receiverName || "-",
    };
  });
}

function buildSerialRows(tickets) {
  return tickets.flatMap((ticket) => {
    const base = {
      ticketNo: ticket.ticketNo || "-",
      requester: ticket.requester || "-",
      department: ticket.department || "-",
      status: ticket.status || "-",
      movement: movementLabel(inferMovementType(ticket)),
      assignee: getAssignees(ticket).join(" / ") || "Unassigned",
      date: getTicketDate(ticket) || "-",
    };
    return deviceRows(ticket).flatMap((row) =>
      row.serials.map((serial) => ({
        ...base,
        device: row.device,
        qty: serial === "-" ? row.qty : 1,
        serial,
        assetTag: row.assetTag,
      }))
    );
  });
}

function groupCount(items, getter) {
  return items.reduce((acc, item) => {
    const key = getter(item) || "Unknown";
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {});
}

function makeExecutivePdfHtml({ rows, serialRows, filters }) {
  const total = rows.length;
  const completed = rows.filter((row) => row.status === "Complete").length;
  const overdue = rows.filter((row) => row.isOverSla).length;
  const avgResolution = completed
    ? (rows.filter((row) => row.status === "Complete").reduce((sum, row) => sum + row.agingDays, 0) / completed).toFixed(1)
    : "0";
  const slaSuccess = total ? Math.round(((total - overdue) / total) * 100) : 100;
  const statusCounts = groupCount(rows, (row) => row.status);
  const deptCounts = Object.entries(groupCount(rows, (row) => row.department)).sort((a, b) => b[1] - a[1]).slice(0, 6);
  const generated = new Date().toLocaleString();

  return `<!doctype html><html><head><meta charset="utf-8"/><title>Executive Summary</title><style>
    body{font-family:Arial,sans-serif;margin:26px;color:#111827;background:#fff}.header{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:4px solid #1d4ed8;padding-bottom:14px}.brand{font-weight:900;font-size:26px;color:#0f172a}.sub{color:#64748b;margin-top:4px}.period{text-align:right;color:#475569}.kpis{display:grid;grid-template-columns:repeat(5,1fr);gap:10px;margin:20px 0}.kpi{border:1px solid #dbe3ef;border-radius:14px;padding:12px}.kpi span{display:block;color:#64748b;font-size:12px}.kpi b{font-size:30px;display:block;margin-top:6px}.grid{display:grid;grid-template-columns:1fr 1fr;gap:14px}.card{border:1px solid #dbe3ef;border-radius:14px;padding:14px;margin-bottom:14px;break-inside:avoid}h2{font-size:17px;margin:0 0 12px}table{width:100%;border-collapse:collapse;font-size:12px}th{background:#0f172a;color:white;text-align:left}td,th{border:1px solid #dbe3ef;padding:8px}.bar{height:9px;background:#e2e8f0;border-radius:999px;overflow:hidden}.bar i{display:block;height:100%;background:#2563eb}.footer{margin-top:18px;color:#64748b;font-size:11px;text-align:center}@media print{body{margin:12mm}.no-print{display:none}.card{break-inside:avoid}}
  </style></head><body>
    <div class="header"><div><div class="brand">IT Asset Deployment</div><div class="sub">Executive Summary Report</div></div><div class="period"><b>${filters.from || "All"} - ${filters.to || "All"}</b><br/>Department: ${filters.department}<br/>Generated: ${generated}</div></div>
    <div class="kpis"><div class="kpi"><span>Total Tickets</span><b>${total}</b></div><div class="kpi"><span>Completed</span><b>${completed}</b></div><div class="kpi"><span>SLA Success</span><b>${slaSuccess}%</b></div><div class="kpi"><span>Over SLA</span><b>${overdue}</b></div><div class="kpi"><span>Avg. Resolution</span><b>${avgResolution}d</b></div></div>
    <div class="grid"><div class="card"><h2>Status Breakdown</h2><table><thead><tr><th>Status</th><th>Tickets</th><th>%</th></tr></thead><tbody>${STATUS_ORDER.map((status) => { const count = statusCounts[status] || 0; const pct = total ? Math.round((count / total) * 100) : 0; return `<tr><td>${status}</td><td>${count}</td><td><div class="bar"><i style="width:${pct}%"></i></div> ${pct}%</td></tr>`; }).join("")}</tbody></table></div>
    <div class="card"><h2>Top Departments</h2><table><thead><tr><th>Department</th><th>Tickets</th><th>%</th></tr></thead><tbody>${deptCounts.map(([dept, count]) => { const pct = total ? Math.round((count / total) * 100) : 0; return `<tr><td>${dept}</td><td>${count}</td><td>${pct}%</td></tr>`; }).join("") || `<tr><td colspan="3">No data</td></tr>`}</tbody></table></div></div>
    <div class="card"><h2>Operational Ticket List</h2><table><thead><tr><th>Ticket</th><th>Requester</th><th>Department</th><th>Device</th><th>Status</th><th>Assignee</th><th>SLA</th></tr></thead><tbody>${rows.slice(0, 18).map((row) => `<tr><td><b>${row.ticketNo}</b><br/>${row.title}</td><td>${row.requester}</td><td>${row.department}</td><td>${row.device}</td><td>${row.status}</td><td>${row.assignee}</td><td>${row.sla}</td></tr>`).join("") || `<tr><td colspan="7">No data</td></tr>`}</tbody></table></div>
    <div class="card"><h2>Serial Tracking Snapshot</h2><table><thead><tr><th>Ticket</th><th>Device</th><th>Serial / Asset Tag</th><th>User</th><th>Status</th></tr></thead><tbody>${serialRows.slice(0, 16).map((row) => `<tr><td>${row.ticketNo}</td><td>${row.device}</td><td><b>${row.serial}</b><br/>${row.assetTag}</td><td>${row.requester}<br/>${row.department}</td><td>${row.status}</td></tr>`).join("") || `<tr><td colspan="5">No serial data</td></tr>`}</tbody></table></div>
    <div class="footer">Generated by IT Asset Deployment System</div>
  </body></html>`;
}

function Reports({ tickets = [], users = [] }) {
  const month = currentMonthRange();
  const [activeTab, setActiveTab] = useState("executive");
  const [query, setQuery] = useState("");
  const [dateFrom, setDateFrom] = useState(month.start);
  const [dateTo, setDateTo] = useState(month.end);
  const [department, setDepartment] = useState("All");
  const [assignee, setAssignee] = useState("All");
  const [status, setStatus] = useState("All");

  const departments = useMemo(() => ["All", ...Array.from(new Set(tickets.map((ticket) => ticket.department).filter(Boolean))).sort()], [tickets]);
  const assignees = useMemo(() => {
    const names = new Set();
    tickets.forEach((ticket) => getAssignees(ticket).forEach((name) => names.add(name)));
    users.filter((user) => user.role === "staff").forEach((user) => names.add(user.username));
    return ["All", ...Array.from(names).sort()];
  }, [tickets, users]);

  const filteredTickets = useMemo(() => {
    const q = normalize(query);
    return tickets.filter((ticket) => {
      if (!isInRange(ticket, dateFrom, dateTo)) return false;
      if (department !== "All" && ticket.department !== department) return false;
      if (status !== "All" && ticket.status !== status) return false;
      if (assignee !== "All" && !getAssignees(ticket).includes(assignee) && ticket.delivery?.deliverBy !== assignee) return false;
      if (!q) return true;
      const searchText = normalize([
        ticket.ticketNo,
        ticket.requester,
        ticket.department,
        ticket.title,
        ticket.description,
        equipmentSummary(ticket),
        getAssignees(ticket).join(" "),
        buildSerialRows([ticket]).map((row) => row.serial).join(" "),
      ].join(" "));
      return searchText.includes(q);
    });
  }, [tickets, query, dateFrom, dateTo, department, status, assignee]);

  const rows = useMemo(() => buildReportRows(filteredTickets), [filteredTickets]);
  const serialRows = useMemo(() => buildSerialRows(filteredTickets), [filteredTickets]);

  const analytics = useMemo(() => {
    const total = rows.length;
    const completed = rows.filter((row) => row.status === "Complete").length;
    const active = rows.filter((row) => row.status !== "Complete" && row.status !== "Cancelled").length;
    const overdue = rows.filter((row) => row.isOverSla).length;
    const dueToday = rows.filter((row) => row.sla === "Due today").length;
    const pendingDelivery = rows.filter((row) => row.status !== "Complete" && (row.status === "Delivered" || (row.ticket.delivery?.deliverBy && !row.ticket.delivery?.deliveredAt))).length;
    const slaSuccess = total ? Math.round(((total - overdue) / total) * 100) : 100;
    const avgResolution = completed ? (rows.filter((row) => row.status === "Complete").reduce((sum, row) => sum + row.agingDays, 0) / completed).toFixed(1) : "0";
    const statusCounts = STATUS_ORDER.map((item) => ({ name: item, count: rows.filter((row) => row.status === item).length }));
    const assigneeWorkload = Object.entries(groupCount(rows.filter((row) => row.status !== "Complete"), (row) => row.assignee || "Unassigned"))
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);
    const departments = Object.entries(groupCount(rows, (row) => row.department)).sort((a, b) => b[1] - a[1]).slice(0, 6);
    const upcomingDelivery = rows
      .filter((row) => row.status !== "Complete" && row.dueDate !== "-")
      .sort((a, b) => String(a.dueDate).localeCompare(String(b.dueDate)))
      .slice(0, 8);
    const recent = [...rows]
      .sort((a, b) => new Date(b.updatedAt || b.createdAt || 0) - new Date(a.updatedAt || a.createdAt || 0))
      .slice(0, 8);
    return { total, completed, active, overdue, dueToday, pendingDelivery, slaSuccess, avgResolution, statusCounts, assigneeWorkload, departments, upcomingDelivery, recent };
  }, [rows]);

  const exportOperationalExcel = () => {
    exportCsv(
      `ticket-operational-report-${dateFrom || "all"}-${dateTo || "all"}.csv`,
      ["Ticket ID", "Requester", "Department", "Title", "Device", "Status", "Priority", "Assignee", "Due Date", "Days Left", "SLA", "Aging Days", "Created", "Updated"],
      rows.map((row) => [row.ticketNo, row.requester, row.department, row.title, row.device, row.status, row.priority, row.assignee, row.dueDate, row.daysLeft, row.sla, row.agingDays, formatDateTime(row.createdAt), formatDateTime(row.updatedAt)])
    );
  };

  const exportSerialExcel = () => {
    exportCsv(
      `serial-tracking-report-${dateFrom || "all"}-${dateTo || "all"}.csv`,
      ["Date", "Ticket ID", "Movement", "Device", "Qty", "Serial Number", "Asset Tag", "Requester", "Department", "Assignee", "Status"],
      serialRows.map((row) => [row.date, row.ticketNo, row.movement, row.device, row.qty, row.serial, row.assetTag, row.requester, row.department, row.assignee, row.status])
    );
  };

  const exportDeliveryExcel = () => {
    exportCsv(
      `asset-movement-report-${dateFrom || "all"}-${dateTo || "all"}.csv`,
      ["Ticket ID", "Movement", "Requester", "Department", "Device", "Responsible By", "Due Date", "Days Left", "Movement Status", "Completed At", "Receiver / Returned From", "SLA"],
      rows.map((row) => [row.ticketNo, row.movement, row.requester, row.department, row.device, row.deliverBy, row.dueDate, row.daysLeft, row.ticket.delivery?.status || row.status, formatDateTime(row.deliveredAt), row.receiverName, row.sla])
    );
  };

  const exportExecutivePdf = () => {
    printHtmlAsPdf(makeExecutivePdfHtml({ rows, serialRows, filters: { from: dateFrom, to: dateTo, department } }));
  };

  const exportExecutiveExcel = () => {
    const summaryRows = [
      ["Total Tickets", analytics.total],
      ["Completed", analytics.completed],
      ["Active", analytics.active],
      ["SLA Success %", `${analytics.slaSuccess}%`],
      ["Over SLA", analytics.overdue],
      ["Avg Resolution Days", analytics.avgResolution],
      ["Pending Movement", analytics.pendingDelivery],
    ];
    const content = [
      ["Executive Summary"],
      ["Generated", new Date().toLocaleString()],
      ["Period", `${dateFrom || "All"} - ${dateTo || "All"}`],
      [],
      ["Metric", "Value"],
      ...summaryRows,
      [],
      ["Ticket ID", "Requester", "Department", "Device", "Status", "Assignee", "SLA", "Aging Days"],
      ...rows.map((row) => [row.ticketNo, row.requester, row.department, row.device, row.status, row.assignee, row.sla, row.agingDays]),
    ];
    downloadText(`\uFEFF${content.map((row) => row.map(csvEscape).join(",")).join("\n")}`, `executive-summary-${dateFrom || "all"}-${dateTo || "all"}.csv`, "text/csv;charset=utf-8");
  };

  const resetFilters = () => {
    setQuery("");
    setDateFrom(month.start);
    setDateTo(month.end);
    setDepartment("All");
    setAssignee("All");
    setStatus("All");
  };

  return (
    <section className="real-reports-page fade-in">
      <div className="real-report-header">
        <div>
          <p className="eyebrow">Reports that are useful in real operation</p>
          <h2>Reports Center</h2>
          <span>เน้นเฉพาะรายงานที่ใช้งานจริง: ผู้บริหาร, งานรายวัน, SLA, Delivery และ Serial Tracking</span>
        </div>
        <div className="real-report-actions">
          <button type="button" onClick={resetFilters}><Filter size={16} /> Reset Filter</button>
          <button type="button" className="pdf" onClick={exportExecutivePdf}><FileText size={16} /> Executive PDF</button>
          <button type="button" className="excel" onClick={exportExecutiveExcel}><FileSpreadsheet size={16} /> Executive Excel</button>
        </div>
      </div>

      <div className="real-report-tabs">
        {REPORT_TABS.map((tab) => (
          <button key={tab.id} type="button" className={activeTab === tab.id ? "active" : ""} onClick={() => setActiveTab(tab.id)}>{tab.label}</button>
        ))}
      </div>

      <div className="real-report-filters">
        <label className="real-search"><Search size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search ticket, requester, serial, device..." /></label>
        <label><span>From</span><input type="date" value={dateFrom} onChange={(event) => setDateFrom(event.target.value)} /></label>
        <label><span>To</span><input type="date" value={dateTo} onChange={(event) => setDateTo(event.target.value)} /></label>
        <label><span>Status</span><select value={status} onChange={(event) => setStatus(event.target.value)}><option>All</option>{STATUS_ORDER.map((item) => <option key={item}>{item}</option>)}</select></label>
        <label><span>Department</span><select value={department} onChange={(event) => setDepartment(event.target.value)}>{departments.map((item) => <option key={item}>{item}</option>)}</select></label>
        <label><span>Assignee</span><select value={assignee} onChange={(event) => setAssignee(event.target.value)}>{assignees.map((item) => <option key={item}>{item}</option>)}</select></label>
      </div>

      {activeTab === "executive" && (
        <div className="real-report-body">
          <div className="real-kpi-grid">
            <Kpi icon={BarChart3} label="Total Tickets" value={analytics.total} tone="blue" />
            <Kpi icon={CheckCircle2} label="Completed" value={analytics.completed} tone="green" />
            <Kpi icon={ShieldCheck} label="SLA Success" value={`${analytics.slaSuccess}%`} tone="purple" />
            <Kpi icon={AlertTriangle} label="Over SLA" value={analytics.overdue} tone="red" />
            <Kpi icon={Clock3} label="Avg. Resolution" value={`${analytics.avgResolution}d`} tone="amber" />
          </div>
          <div className="real-report-grid two">
            <StatusBreakdown data={analytics.statusCounts} total={analytics.total} />
            <TopList title="Top Departments" items={analytics.departments} total={analytics.total} />
          </div>
          <div className="real-report-grid two">
            <RecentList rows={analytics.recent} />
            <UpcomingDelivery rows={analytics.upcomingDelivery} />
          </div>
        </div>
      )}

      {activeTab === "operational" && (
        <div className="real-report-body">
          <div className="real-report-grid three">
            <StatusBreakdown data={analytics.statusCounts} total={analytics.total} compact />
            <TopList title="Assignee Workload" items={analytics.assigneeWorkload} total={analytics.active || 1} />
            <PendingActions rows={rows} />
          </div>
          <ReportTable
            title="Ticket Operational List"
            subtitle="ใช้เช็คงานประจำวัน ใครรับผิดชอบ สถานะอะไร และเสี่ยง SLA หรือไม่"
            rows={rows}
            onExport={exportOperationalExcel}
          />
        </div>
      )}

      {activeTab === "sla" && (
        <div className="real-report-body">
          <div className="real-kpi-grid compact">
            <Kpi icon={AlertTriangle} label="Over SLA" value={analytics.overdue} tone="red" />
            <Kpi icon={CalendarDays} label="Due Today" value={analytics.dueToday} tone="amber" />
            <Kpi icon={ShieldCheck} label="On Track" value={rows.filter((row) => row.sla === "On Track").length} tone="green" />
            <Kpi icon={Clock3} label="Avg. Aging" value={`${analytics.avgResolution}d`} tone="blue" />
          </div>
          <SlaAgingTable rows={rows} onExport={exportOperationalExcel} />
        </div>
      )}

      {activeTab === "delivery" && (
        <div className="real-report-body">
          <div className="real-kpi-grid compact">
            <Kpi icon={Truck} label="Pending Movement" value={analytics.pendingDelivery} tone="amber" />
            <Kpi icon={CalendarDays} label="Due Today" value={analytics.dueToday} tone="red" />
            <Kpi icon={PackageCheck} label="Delivered / Complete" value={rows.filter((row) => row.status === "Delivered" || row.status === "Complete").length} tone="green" />
            <Kpi icon={UserCheck} label="Receiver Confirmed" value={rows.filter((row) => row.ticket.delivery?.receiverConfirmed).length} tone="blue" />
          </div>
          <DeliveryTable rows={rows} onExport={exportDeliveryExcel} />
        </div>
      )}

      {activeTab === "serial" && (
        <div className="real-report-body">
          <div className="real-kpi-grid compact">
            <Kpi icon={PackageCheck} label="Serial Rows" value={serialRows.length} tone="blue" />
            <Kpi icon={ArrowDownToLine} label="Issue" value={serialRows.filter((row) => row.movement === "Issue").length} tone="green" />
            <Kpi icon={RotateCcw} label="Return" value={serialRows.filter((row) => row.movement === "Return").length} tone="amber" />
            <Kpi icon={Search} label="Searchable Assets" value={serialRows.filter((row) => row.serial !== "-").length} tone="purple" />
          </div>
          <SerialTable rows={serialRows} onExport={exportSerialExcel} />
        </div>
      )}
    </section>
  );
}

function Kpi({ icon: Icon, label, value, tone = "blue" }) {
  return <div className={`real-kpi ${tone}`}><span><Icon size={22} /></span><div><small>{label}</small><strong>{value}</strong></div></div>;
}

function StatusBreakdown({ data, total, compact = false }) {
  return (
    <section className={`real-panel ${compact ? "compact" : ""}`}>
      <div className="real-panel-title"><div><p className="eyebrow">Status</p><h3>Status Breakdown</h3></div><BarChart3 size={18} /></div>
      <div className="status-bars">
        {data.map((item) => {
          const percent = total ? Math.round((item.count / total) * 100) : 0;
          return <div className="status-bar-row" key={item.name}><div><b>{item.name}</b><span>{item.count} ticket(s)</span></div><i><em style={{ width: `${percent}%` }} /></i><strong>{percent}%</strong></div>;
        })}
      </div>
    </section>
  );
}

function TopList({ title, items, total }) {
  return (
    <section className="real-panel">
      <div className="real-panel-title"><div><p className="eyebrow">Ranking</p><h3>{title}</h3></div><UserCheck size={18} /></div>
      <div className="top-list">
        {items.map(([name, count]) => {
          const percent = total ? Math.round((count / total) * 100) : 0;
          return <div className="top-list-row" key={name}><span>{String(name).slice(0, 1).toUpperCase()}</span><div><b>{name}</b><i><em style={{ width: `${percent}%` }} /></i></div><strong>{count}</strong></div>;
        })}
        {!items.length && <div className="empty-dashboard-state">No data</div>}
      </div>
    </section>
  );
}

function RecentList({ rows }) {
  return (
    <section className="real-panel">
      <div className="real-panel-title"><div><p className="eyebrow">Latest</p><h3>Recent Activity</h3></div></div>
      <div className="real-activity-list">
        {rows.map((row) => <div key={row.ticketNo + row.updatedAt}><span className="dot green" /><div><b>{row.ticketNo} • {row.status}</b><small>{row.title}</small></div><time>{formatDateTime(row.updatedAt || row.createdAt)}</time></div>)}
        {!rows.length && <div className="empty-dashboard-state">No activity</div>}
      </div>
    </section>
  );
}

function UpcomingDelivery({ rows }) {
  return (
    <section className="real-panel">
      <div className="real-panel-title"><div><p className="eyebrow">Next Action</p><h3>Upcoming Movement</h3></div><Truck size={18} /></div>
      <div className="upcoming-list">
        {rows.map((row) => <div key={row.ticketNo}><div><b>{row.ticketNo}</b><span>{row.device}</span><small>{row.requester} • {row.department}</small></div><div><strong>{row.assignee}</strong><em className={`real-badge ${row.slaClass}`}>{row.daysLeft}</em></div></div>)}
        {!rows.length && <div className="empty-dashboard-state">No upcoming delivery</div>}
      </div>
    </section>
  );
}

function PendingActions({ rows }) {
  const items = [
    ["Waiting Prepare", rows.filter((row) => row.status === "New").length],
    ["Waiting Movement", rows.filter((row) => row.status === "Preparing" || row.status === "Delivered").length],
    ["Waiting Confirm", rows.filter((row) => row.status === "Delivered").length],
    ["Over SLA", rows.filter((row) => row.isOverSla).length],
  ];
  return <section className="real-panel"><div className="real-panel-title"><div><p className="eyebrow">Bottleneck</p><h3>Pending Actions</h3></div></div><div className="pending-actions-list">{items.map(([label, count]) => <div key={label}><span>{label}</span><b>{count}</b></div>)}</div></section>;
}

function ReportTable({ title, subtitle, rows, onExport }) {
  return (
    <section className="real-panel table-panel">
      <div className="real-panel-title"><div><p className="eyebrow">Operation</p><h3>{title}</h3><span>{subtitle}</span></div><button type="button" onClick={onExport}><Download size={15} /> Export Excel</button></div>
      <div className="real-table-wrap"><table><thead><tr><th>Ticket</th><th>Requester</th><th>Department</th><th>Device</th><th>Status</th><th>Assignee</th><th>Due</th><th>SLA</th></tr></thead><tbody>{rows.map((row) => <tr key={row.ticketNo}><td><b>{row.ticketNo}</b><small>{row.title}</small></td><td>{row.requester}</td><td>{row.department}</td><td>{row.device}</td><td><em className={`status-mini ${normalize(row.status)}`}>{row.status}</em></td><td>{row.assignee}</td><td>{formatDate(row.dueDate)}<small>{row.daysLeft}</small></td><td><span className={`real-badge ${row.slaClass}`}>{row.sla}</span></td></tr>)}{!rows.length && <tr><td colSpan="8">No tickets match current filter</td></tr>}</tbody></table></div>
    </section>
  );
}

function SlaAgingTable({ rows, onExport }) {
  const sorted = [...rows].sort((a, b) => Number(b.isOverSla) - Number(a.isOverSla) || b.agingDays - a.agingDays);
  return <section className="real-panel table-panel"><div className="real-panel-title"><div><p className="eyebrow">Risk</p><h3>SLA / Aging Report</h3><span>ใช้ดูงานที่ใกล้ครบกำหนด เกิน SLA หรือค้างนาน</span></div><button type="button" onClick={onExport}><Download size={15} /> Export Excel</button></div><div className="real-table-wrap"><table><thead><tr><th>Ticket</th><th>Status</th><th>Assignee</th><th>Created</th><th>Due Date</th><th>Aging</th><th>SLA</th></tr></thead><tbody>{sorted.map((row) => <tr key={row.ticketNo}><td><b>{row.ticketNo}</b><small>{row.title}</small></td><td>{row.status}</td><td>{row.assignee}</td><td>{formatDateTime(row.createdAt)}</td><td>{formatDate(row.dueDate)}</td><td><strong>{row.agingDays} day(s)</strong></td><td><span className={`real-badge ${row.slaClass}`}>{row.sla}</span></td></tr>)}{!sorted.length && <tr><td colSpan="7">No data</td></tr>}</tbody></table></div></section>;
}

function DeliveryTable({ rows, onExport }) {
  const deliveryRows = rows.filter((row) => row.status !== "Cancelled").sort((a, b) => String(a.dueDate).localeCompare(String(b.dueDate)));
  return <section className="real-panel table-panel"><div className="real-panel-title"><div><p className="eyebrow">Asset Movement</p><h3>Delivery / Return Report</h3><span>ใช้ติดตามงานส่งมอบหรือรับคืนอุปกรณ์ ผู้รับผิดชอบ ผู้รับ/ผู้คืน และ due date</span></div><button type="button" onClick={onExport}><Download size={15} /> Export Excel</button></div><div className="real-table-wrap"><table><thead><tr><th>Ticket</th><th>Device</th><th>Requester</th><th>Responsible By</th><th>Due Date</th><th>Status</th><th>Receiver / Returned From</th><th>SLA</th></tr></thead><tbody>{deliveryRows.map((row) => <tr key={row.ticketNo}><td><b>{row.ticketNo}</b><small>{row.department}</small></td><td>{row.device}</td><td>{row.requester}</td><td>{row.deliverBy}</td><td>{formatDate(row.dueDate)}<small>{row.daysLeft}</small></td><td>{row.ticket.delivery?.status || row.status}</td><td>{row.receiverName}</td><td><span className={`real-badge ${row.slaClass}`}>{row.sla}</span></td></tr>)}{!deliveryRows.length && <tr><td colSpan="8">No movement records</td></tr>}</tbody></table></div></section>;
}

function SerialTable({ rows, onExport }) {
  return <section className="real-panel table-panel"><div className="real-panel-title"><div><p className="eyebrow">Asset Audit</p><h3>Serial Tracking Report</h3><span>ใช้ค้นหา Serial Number / Asset Tag และตรวจสอบว่าอยู่กับ Ticket หรือ User ไหน</span></div><button type="button" onClick={onExport}><Download size={15} /> Export Excel</button></div><div className="real-table-wrap"><table><thead><tr><th>Date</th><th>Ticket</th><th>Movement</th><th>Device</th><th>Serial Number</th><th>Asset Tag</th><th>User</th><th>Status</th></tr></thead><tbody>{rows.map((row, index) => <tr key={`${row.ticketNo}-${row.serial}-${index}`}><td>{formatDate(row.date)}</td><td><b>{row.ticketNo}</b></td><td>{row.movement}</td><td>{row.device}<small>Qty: {row.qty}</small></td><td><strong>{row.serial}</strong></td><td>{row.assetTag}</td><td>{row.requester}<small>{row.department}</small></td><td>{row.status}</td></tr>)}{!rows.length && <tr><td colSpan="8">No serial records</td></tr>}</tbody></table></div></section>;
}

export default Reports;
