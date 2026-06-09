import { useEffect, useMemo, useRef, useState } from "react";
import {
  Bell,
  CalendarDays,
  Check,
  CheckCircle2,
  CheckSquare,
  ClipboardCheck,
  ClipboardList,
  ClipboardPlus,
  FileCheck2,
  FileDown,
  FileSpreadsheet,
  Filter,
  ImagePlus,
  Laptop,
  Monitor,
  MoreHorizontal,
  Mouse,
  PackageCheck,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  Truck,
  X,
} from "lucide-react";

const statusSteps = ["New", "Preparing", "Delivered", "Complete"];
const statusIcons = { New: ClipboardPlus, Preparing: CheckSquare, Delivered: Truck, Complete: PackageCheck };
const serialRequiredIds = ["notebook", "headset", "monitor"];
const mainEquipment = [
  { id: "notebook", name: "Notebook", icon: Laptop, serialRequired: true },
  { id: "headset", name: "Headset", icon: MoreHorizontal, serialRequired: true },
  { id: "monitor", name: "Monitor", icon: Monitor, serialRequired: true },
  { id: "mouse", name: "Mouse", icon: Mouse, serialRequired: false },
];

const makeEmptyForm = () => ({
  requester: "",
  department: "",
  title: "",
  description: "",
  assignTo: "",
  assignees: [],
  status: "New",
  priority: "Normal",
  dueDate: "",
  movementType: "Issue Asset",
  returnReason: "",
  currentOwner: "",
  transferFrom: "IT Storage",
  transferTo: "",
  checklist: { eset: false, moveComName: false },
  checklistLog: {},
  equipment: mainEquipment.map((item) => ({ id: item.id, name: item.name, qty: 0, serials: "" })),
  addons: [],
  transfer: {
    sentToOp: false,
    sentBy: "",
    sentAt: "",
    method: "Email",
    signedReturned: false,
    returnedBy: "",
    returnedAt: "",
    returnedFileName: "",
    returnedFilePreview: "",
    returnedFileType: "",
  },
  delivery: {
    deliverBy: "",
    assignedBy: "",
    assignedAt: "",
    status: "Pending Delivery",
    receiverName: "",
    receiverConfirmed: false,
    deliveredAt: "",
    evidenceFiles: [],
  },
  activities: [],
});

function nowIso() { return new Date().toISOString(); }
function createActivity(actor, action, type = "info") { return { id: crypto.randomUUID(), actor, action, type, at: nowIso() }; }
function formatDateTime(value) {
  if (!value) return "-";
  return new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(value));
}
function formatDate(value) {
  if (!value) return "-";
  return new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date(`${value}T00:00:00`));
}
function readFilePreview(file) {
  return new Promise((resolve) => {
    if (!file) {
      resolve("");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result || "");
    reader.onerror = () => resolve("");
    reader.readAsDataURL(file);
  });
}
function formatBytes(bytes = 0) {
  if (!bytes) return "";
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
function getSlaState(ticket) {
  const dueValue = ticket?.dueDate;
  if (!dueValue) return { label: "", tone: "neutral", days: 0 };
  const due = new Date(`${dueValue}T23:59:59`);
  if (Number.isNaN(due.getTime())) return { label: "", tone: "neutral", days: 0 };

  const completedDate = ticket?.completedAt || ticket?.delivery?.deliveredAt || ticket?.updatedAt;
  if (ticket?.status === "Complete") {
    const completed = completedDate ? new Date(completedDate) : null;
    if (completed && !Number.isNaN(completed.getTime()) && completed > due) {
      const daysLate = Math.max(1, Math.ceil((completed - due) / 86400000));
      return { label: `Completed Late (+${daysLate}d)`, tone: "warning", days: -daysLate };
    }
    return { label: "Completed On Time", tone: "success", days: 0 };
  }

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const dueDateOnly = new Date(`${dueValue}T00:00:00`);
  const diff = Math.round((dueDateOnly - today) / 86400000);
  if (diff < 0) return { label: "Overdue", tone: "danger", days: diff };
  if (diff === 0) return { label: "Due today", tone: "warning", days: 0 };
  return { label: "", tone: "success", days: diff };
}
function isDueWarning(ticketOrDate) {
  const ticket = typeof ticketOrDate === "string" ? { dueDate: ticketOrDate, status: "" } : ticketOrDate;
  const state = getSlaState(ticket);
  return ["Overdue", "Due today", "Completed On Time"].includes(state.label) || state.label.startsWith("Completed Late") ? state.label : "";
}
function slaText(ticket) {
  const state = getSlaState(ticket);
  return state.label || "On Track";
}
function getTicketProgress(status) { return Math.max(statusSteps.indexOf(status), 0) + 1; }
function countSerials(text = "") { return text.split(/\n|,/).map((v) => v.trim()).filter(Boolean).length; }
function allEquipment(ticket) { return [...(ticket.equipment || []), ...(ticket.addons || [])]; }
function isReturnAsset(ticket) { return ticket?.movementType === "Return Asset"; }
function movementText(ticket) { return isReturnAsset(ticket) ? "Return Asset" : "Issue Asset"; }
function getTransferFrom(ticket) {
  if (ticket?.transferFrom) return ticket.transferFrom;
  return isReturnAsset(ticket) ? (ticket.currentOwner || ticket.requester || "User") : "IT Storage";
}
function getTransferTo(ticket) {
  if (ticket?.transferTo) return ticket.transferTo;
  return isReturnAsset(ticket) ? "IT Storage" : (ticket.requester || "User");
}
function movementCopy(ticket) {
  if (isReturnAsset(ticket)) {
    return {
      prepTitle: "Return Preparation",
      prepDesc: "Check returned equipment details before creating transfer form.",
      task1: "Verify Return Device",
      task1Desc: "Check device type, serial number and owner before return",
      task2: "Confirm IT Storage",
      task2Desc: "Confirm asset will be transferred back to IT Storage",
      transferSend: "Send Return Transfer Form",
      transferSendDesc: "Send transfer form from user back to IT",
      transferReturned: "Signed Return Form Received",
      transferReturnedDesc: "Signed transfer document returned to IT",
      deliveryTitle: "Receive Back",
      deliveryDesc: "Assign receiver and confirm the equipment is returned to IT.",
      assignmentTitle: "Receive Assignment",
      assignmentDesc: "Assign IT staff who receives the returned asset",
      confirmationTitle: "Return Confirmation",
      confirmationDesc: "Confirm returned asset and upload evidence if needed",
      assignedOption: "Select receiver",
      deliverBy: "Received By",
      receiverName: "Returned From",
      confirm: "Confirm Received",
      done: "Received",
      evidence: "Return Evidence (Optional)",
    };
  }
  return {
    prepTitle: "Preparation Tasks",
    prepDesc: "Complete all preparation tasks before sending to Transfer.",
    task1: "ESET Installation",
    task1Desc: "Install and activate ESET antivirus",
    task2: "Move Computer Name",
    task2Desc: "Rename computer following company standard",
    transferSend: "Send to OP",
    transferSendDesc: "Send transfer form to OP",
    transferReturned: "OP Signed Returned",
    transferReturnedDesc: "Document returned by OP",
    deliveryTitle: "Delivery",
    deliveryDesc: "Complete the delivery and confirm equipment received.",
    assignmentTitle: "Delivery Assignment",
    assignmentDesc: "Assign delivery person and time",
    confirmationTitle: "Delivery Confirmation",
    confirmationDesc: "Confirm delivery and upload evidence if needed",
    assignedOption: "Select delivery person",
    deliverBy: "Deliver By",
    receiverName: "Receiver Name",
    confirm: "Confirm Delivery",
    done: "Delivered",
    evidence: "Delivery Evidence (Optional)",
  };
}
function getMovementPillClass(ticket) { return isReturnAsset(ticket) ? "return" : "issue"; }
function getReturnReasonLabel(reason) { return reason || "-"; }
function getTransferRoute(ticket) { return `${getTransferFrom(ticket)} → ${getTransferTo(ticket)}`; }
function getAssignees(ticket) {
  if (Array.isArray(ticket.assignees)) return ticket.assignees.filter(Boolean);
  return ticket.assignTo ? [ticket.assignTo] : [];
}
function assigneeLabel(ticket) {
  const names = getAssignees(ticket);
  return names.length ? names.join(", ") : "Unassigned";
}
function equipmentSummary(ticket) {
  const items = allEquipment(ticket).filter((item) => Number(item.qty) > 0);
  return items.length ? items.map((item) => `${item.name} x${item.qty}`).join(" • ") : "No equipment selected";
}
function requiredSerialItems(ticket) {
  return (ticket.equipment || []).filter((item) => serialRequiredIds.includes(item.id) && Number(item.qty) > 0);
}
function normalizeTicket(ticket) {
  const empty = makeEmptyForm();
  const legacyDevices = ticket.devices?.length
    ? ticket.devices.filter((d) => ["notebook", "headset", "monitor", "mouse"].includes(d.id)).map((d) => ({ id: d.id, name: d.name === "Desktop PC" ? "Notebook" : d.name, qty: Number(d.qty) || 0, serials: "" }))
    : [];
  const equipment = mainEquipment.map((main) => {
    const found = ticket.equipment?.find((e) => e.id === main.id) || legacyDevices.find((e) => e.id === main.id);
    return { id: main.id, name: main.name, qty: Number(found?.qty) || 0, serials: found?.serials || "" };
  });
  const merged = {
    ...empty,
    ...ticket,
    priority: ["Urgent", "Normal"].includes(ticket.priority) ? ticket.priority : "Normal",
    checklist: { ...empty.checklist, ...(ticket.checklist || {}) },
    checklistLog: { ...(ticket.checklistLog || {}) },
    equipment,
    addons: ticket.addons || [],
    transfer: { ...empty.transfer, ...(ticket.transfer || {}) },
    delivery: { ...empty.delivery, ...(ticket.delivery || {}) },
    activities: ticket.activities || [],
  };
  merged.movementType = ticket.movementType || "Issue Asset";
  merged.transferFrom = ticket.transferFrom || (merged.movementType === "Return Asset" ? (ticket.currentOwner || ticket.requester || "User") : "IT Storage");
  merged.transferTo = ticket.transferTo || (merged.movementType === "Return Asset" ? "IT Storage" : (ticket.requester || "User"));
  merged.returnReason = ticket.returnReason || "";
  merged.currentOwner = ticket.currentOwner || "";
  merged.assignees = Array.isArray(ticket.assignees) ? ticket.assignees.filter(Boolean) : (ticket.assignTo ? [ticket.assignTo] : []);
  merged.assignTo = merged.assignees[0] || ticket.assignTo || "";
  return { ...merged, status: calculateStatus(merged) };
}
function ticketChecks(rawTicket) {
  const t = { ...makeEmptyForm(), ...rawTicket };
  const required = requiredSerialItems(t);
  const serialComplete = required.length === 0 || required.every((item) => countSerials(item.serials) >= Number(item.qty));
  const checklistComplete = Boolean(t.checklist?.eset && t.checklist?.moveComName);
  const transferUnlocked = checklistComplete && serialComplete;
  const transferReady = Boolean(t.transfer?.sentToOp);
  const transferComplete = Boolean(t.transfer?.signedReturned);
  const deliveredComplete = Boolean(t.delivery?.deliverBy && t.delivery?.receiverName && t.delivery?.receiverConfirmed && t.delivery?.deliveredAt);
  const hasStarted = Boolean(
    t.checklist?.eset || t.checklist?.moveComName ||
    required.some((item) => countSerials(item.serials) > 0) ||
    t.transfer?.sentToOp || t.delivery?.deliverBy
  );
  return { checklistComplete, serialComplete, transferUnlocked, transferReady, transferComplete, deliveredComplete, hasStarted, requiredSerialCount: required.length };
}
function calculateStatus(ticket) {
  const checks = ticketChecks(ticket);
  if (checks.deliveredComplete && checks.transferComplete && checks.checklistComplete && checks.serialComplete) return "Complete";
  if (checks.deliveredComplete) return "Delivered";
  if (checks.hasStarted) return "Preparing";
  return "New";
}
function statusLabel(status) { return status || "New"; }


function escapeHtml(value = "") {
  return String(value ?? "").replace(/[&<>"]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[char]));
}
function downloadBlob(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
function serialList(text = "") {
  return text.split(/\n|,/).map((v) => v.trim()).filter(Boolean);
}
function ticketDeviceRows(ticket) {
  return allEquipment(ticket).filter((item) => Number(item.qty) > 0).map((item) => {
    const serials = serialList(item.serials);
    return {
      name: item.name || "-",
      qty: Number(item.qty) || 0,
      serials: serials.length ? serials.join(", ") : "-",
    };
  });
}
function buildTicketPrintHtml(ticket, generatedBy = "System") {
  const devices = ticketDeviceRows(ticket);
  const checks = ticketChecks(ticket);
  const activities = ticket.activities || [];
  const copy = movementCopy(ticket);
  const deliveryStatus = checks.deliveredComplete ? copy.done : ticket.delivery?.deliverBy ? (isReturnAsset(ticket) ? "Pending Receive" : "Pending Delivery") : "Not Assigned";
  const transferSentLabel = isReturnAsset(ticket) ? "Return Transfer Form Sent" : "Transfer Form Sent";
  const transferReturnedLabel = isReturnAsset(ticket) ? "Signed Return Form Received" : "Transfer Signed Returned";
  const assignmentLabel = isReturnAsset(ticket) ? "Receive Assigned To" : "Delivery Assigned To";
  const dateLabel = isReturnAsset(ticket) ? "Received At" : "Delivered At";
  const confirmationLabel = isReturnAsset(ticket) ? "Return / Receive" : "Delivery";
  const htmlRows = (rows) => rows.map(([label, value]) => `<tr><th>${escapeHtml(label)}</th><td>${escapeHtml(value || "-")}</td></tr>`).join("");
  const deviceRows = devices.length ? devices.map((item, index) => `<tr><td>${index + 1}</td><td>${escapeHtml(item.name)}</td><td>${item.qty}</td><td>${escapeHtml(item.serials)}</td></tr>`).join("") : `<tr><td colspan="4" class="muted">No device selected</td></tr>`;
  const activityRows = activities.length ? activities.map((a) => `<tr><td>${escapeHtml(formatDateTime(a.at))}</td><td>${escapeHtml(a.action)}</td><td>${escapeHtml(a.actor)}</td></tr>`).join("") : `<tr><td colspan="3" class="muted">No activity</td></tr>`;
  return `<!doctype html><html><head><meta charset="utf-8"/><title>${escapeHtml(ticket.ticketNo)} Ticket Report</title><style>
    @page { size: A4; margin: 14mm; }
    * { box-sizing: border-box; }
    body { font-family: Arial, Helvetica, sans-serif; color: #0f172a; margin: 0; background: #fff; font-size: 12px; }
    .page { width: 100%; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 3px solid #2563eb; padding-bottom: 14px; margin-bottom: 16px; }
    .brand { display: flex; gap: 12px; align-items: center; }
    .logo { width: 44px; height: 44px; border-radius: 12px; background: linear-gradient(135deg,#0f172a,#2563eb); color: #fff; display: grid; place-items: center; font-weight: 800; }
    h1,h2,h3,p { margin: 0; }
    h1 { font-size: 22px; letter-spacing: -0.03em; }
    .subtitle { color: #64748b; margin-top: 4px; }
    .report-title { text-align: right; }
    .report-title h2 { font-size: 18px; }
    .ticket-no { font-size: 24px; color: #1d4ed8; font-weight: 800; }
    .meta { color: #64748b; font-size: 11px; margin-top: 4px; }
    .section { margin: 12px 0; border: 1px solid #dbe4f0; border-radius: 10px; overflow: hidden; break-inside: avoid; }
    .section h3 { background: #eaf2ff; padding: 8px 10px; color: #0f172a; font-size: 13px; }
    table { width: 100%; border-collapse: collapse; }
    th, td { border-top: 1px solid #e2e8f0; padding: 7px 8px; text-align: left; vertical-align: top; }
    th { background: #f8fafc; width: 28%; color: #475569; font-weight: 700; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
    .badge { display: inline-block; padding: 4px 8px; border-radius: 999px; background: #fef3c7; color: #92400e; font-weight: 700; }
    .badge.ok { background: #dcfce7; color: #166534; }
    .badge.bad { background: #fee2e2; color: #991b1b; }
    .muted { color: #64748b; text-align: center; }
    .signatures { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 16px; margin-top: 24px; }
    .signature { text-align: center; padding-top: 28px; border-top: 1px solid #94a3b8; color: #475569; }
    .footer { margin-top: 18px; padding-top: 10px; border-top: 1px solid #e2e8f0; color: #64748b; display: flex; justify-content: space-between; font-size: 11px; }
    @media print { .no-print { display:none; } }
  </style></head><body><main class="page">
    <div class="header"><div class="brand"><div class="logo">IT</div><div><h1>IT Asset Deployment</h1><p class="subtitle">Ticket Export Report</p></div></div><div class="report-title"><h2>Ticket Report</h2><div class="ticket-no">${escapeHtml(ticket.ticketNo)}</div><p class="meta">Generated: ${escapeHtml(formatDateTime(nowIso()))}<br/>Generated by: ${escapeHtml(generatedBy)}</p></div></div>
    <div class="grid"><section class="section"><h3>1. Request Information</h3><table>${htmlRows([["Movement Type", movementText(ticket)],["Requester", ticket.requester],["Department / Project", ticket.department],["Ticket Title", ticket.title],["Description", ticket.description],["Priority", ticket.priority],["Status", ticket.status],["Due Date", formatDate(ticket.dueDate)],["Return Reason", isReturnAsset(ticket) ? getReturnReasonLabel(ticket.returnReason) : "-"]])}</table></section><section class="section"><h3>2. Progress / SLA</h3><table>${htmlRows([["Current Step", ticket.status],["Preparation", checks.checklistComplete && checks.serialComplete ? "Complete" : "Pending"],["Transfer", checks.transferComplete ? "Complete" : checks.transferReady ? "Sent to OP" : "Pending"],[confirmationLabel, deliveryStatus],["SLA Status", slaText(ticket)]])}</table></section></div>
    <section class="section"><h3>3. Device / Equipment</h3><table><thead><tr><th style="width:8%">No.</th><th>Device</th><th style="width:12%">Qty</th><th>Serial Number</th></tr></thead><tbody>${deviceRows}</tbody></table></section>
    <section class="section"><h3>4. Transfer / Movement Information</h3><table>${htmlRows([["Movement Type", movementText(ticket)],["Transfer From", getTransferFrom(ticket)],["Transfer To", getTransferTo(ticket)],["Transfer Route", getTransferRoute(ticket)],[transferSentLabel, ticket.transfer?.sentToOp ? `Yes - ${formatDateTime(ticket.transfer.sentAt)}` : "No"],[transferReturnedLabel, ticket.transfer?.signedReturned ? `Yes - ${formatDateTime(ticket.transfer.returnedAt)}` : "No"],[assignmentLabel, ticket.delivery?.deliverBy],["Assigned By", ticket.delivery?.assignedBy],["Assigned At", formatDateTime(ticket.delivery?.assignedAt)],[copy.receiverName, ticket.delivery?.receiverName],[dateLabel, formatDateTime(ticket.delivery?.deliveredAt)]])}</table></section>
    <section class="section"><h3>5. Timeline / Activity Log</h3><table><thead><tr><th>Date / Time</th><th>Action</th><th>By</th></tr></thead><tbody>${activityRows}</tbody></table></section>
    <div class="signatures"><div class="signature">Prepared By</div><div class="signature">Received By</div><div class="signature">Date</div></div>
    <div class="footer"><span>Generated by IT Asset Deployment System</span><span>Page 1 of 1</span></div>
    <script>window.addEventListener('load',()=>setTimeout(()=>window.print(),350));</script>
  </main></body></html>`;
}
function buildTicketExcelHtml(ticket) {
  const devices = ticketDeviceRows(ticket);
  const activities = ticket.activities || [];
  const infoRows = [
    ["Ticket ID", ticket.ticketNo], ["Movement Type", movementText(ticket)], ["Transfer From", getTransferFrom(ticket)], ["Transfer To", getTransferTo(ticket)], ["Return Reason", isReturnAsset(ticket) ? getReturnReasonLabel(ticket.returnReason) : "-"], ["Requester", ticket.requester], ["Department", ticket.department], ["Title", ticket.title], ["Description", ticket.description], ["Status", ticket.status], ["Priority", ticket.priority], ["Due Date", formatDate(ticket.dueDate)], ["Assignee", assigneeLabel(ticket)], ["Created At", formatDateTime(ticket.createdAt)], ["Updated At", formatDateTime(ticket.updatedAt)]
  ];
  const copy = movementCopy(ticket);
  const deliveryRows = [[isReturnAsset(ticket) ? "Return Transfer Sent" : "Transfer Sent", ticket.transfer?.sentToOp ? "Yes" : "No"], ["Transfer Sent At", formatDateTime(ticket.transfer?.sentAt)], [isReturnAsset(ticket) ? "Signed Return Form Received" : "Signed Returned", ticket.transfer?.signedReturned ? "Yes" : "No"], ["Signed Returned At", formatDateTime(ticket.transfer?.returnedAt)], [copy.deliverBy, ticket.delivery?.deliverBy], [copy.receiverName, ticket.delivery?.receiverName], [isReturnAsset(ticket) ? "Received At" : "Delivered At", formatDateTime(ticket.delivery?.deliveredAt)], ["SLA Status", slaText(ticket)]];
  return `<!doctype html><html><head><meta charset="utf-8"/><style>table{border-collapse:collapse}td,th{border:1px solid #999;padding:6px}h2{color:#0b4aad}.head{background:#0b4aad;color:#fff}.sub{background:#dbeafe;font-weight:bold}</style></head><body><h2>IT Asset Deployment - Ticket Export</h2><h3>${escapeHtml(ticket.ticketNo)}</h3><table><tr class="head"><th colspan="2">Ticket Information</th></tr>${infoRows.map(([k,v])=>`<tr><th>${escapeHtml(k)}</th><td>${escapeHtml(v||"-")}</td></tr>`).join("")}</table><br/><table><tr class="head"><th colspan="4">Device List</th></tr><tr class="sub"><th>No.</th><th>Device</th><th>Qty</th><th>Serial Number</th></tr>${devices.map((d,i)=>`<tr><td>${i+1}</td><td>${escapeHtml(d.name)}</td><td>${d.qty}</td><td>${escapeHtml(d.serials)}</td></tr>`).join("")}</table><br/><table><tr class="head"><th colspan="2">Transfer / Movement</th></tr>${deliveryRows.map(([k,v])=>`<tr><th>${escapeHtml(k)}</th><td>${escapeHtml(v||"-")}</td></tr>`).join("")}</table><br/><table><tr class="head"><th colspan="3">Timeline / Activity Log</th></tr><tr class="sub"><th>Date / Time</th><th>Activity</th><th>By</th></tr>${activities.map((a)=>`<tr><td>${escapeHtml(formatDateTime(a.at))}</td><td>${escapeHtml(a.action)}</td><td>${escapeHtml(a.actor)}</td></tr>`).join("")}</table></body></html>`;
}

function DatePickerInput({ value, onChange, disabled }) {
  const ref = useRef(null);
  return (
    <div className="date-input-wrap clickable-date" onClick={() => !disabled && ref.current?.showPicker?.()}>
      <CalendarDays size={16} />
      <input ref={ref} disabled={disabled} type="date" value={value} onChange={onChange} />
    </div>
  );
}

export default function TicketManagement({ mode = "all", tickets, saveTickets, users, currentUser }) {
  const isAdmin = currentUser.role === "admin";
  const [searchText, setSearchText] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingTicket, setEditingTicket] = useState(null);
  const [form, setForm] = useState(makeEmptyForm());
  const [message, setMessage] = useState("");
  const [autosaveState, setAutosaveState] = useState("saved");
  const [previewFile, setPreviewFile] = useState(null);

  const staffUsers = users.filter((user) => user.role === "staff" && user.status === "active");
  const normalizedTickets = useMemo(() => tickets.map(normalizeTicket), [tickets]);

  const visibleTickets = useMemo(() => {
    const baseTickets = mode === "delivery"
      ? normalizedTickets.filter((ticket) => ticket.delivery?.deliverBy === currentUser.username)
      : mode === "my"
        ? normalizedTickets.filter((ticket) => getAssignees(ticket).includes(currentUser.username) || ticket.createdBy === currentUser.username)
        : normalizedTickets;
    return baseTickets.filter((ticket) => {
      const serialPool = allEquipment(ticket).map((item) => item.serials || "").join(" ");
      const searchPool = `${ticket.ticketNo} ${ticket.requester} ${ticket.department} ${ticket.title} ${ticket.description} ${assigneeLabel(ticket)} ${ticket.status} ${equipmentSummary(ticket)} ${serialPool}`.toLowerCase();
      return searchPool.includes(searchText.toLowerCase()) && (statusFilter === "All" || ticket.status === statusFilter);
    });
  }, [normalizedTickets, mode, currentUser.username, searchText, statusFilter]);

  const deliveryNotifications = normalizedTickets.filter((ticket) => ticket.delivery?.deliverBy === currentUser.username && ticket.delivery?.status === "Pending Delivery");
  const stats = useMemo(() => {
    const source = mode === "delivery"
      ? normalizedTickets.filter((ticket) => ticket.delivery?.deliverBy === currentUser.username)
      : mode === "my"
        ? normalizedTickets.filter((ticket) => getAssignees(ticket).includes(currentUser.username) || ticket.createdBy === currentUser.username)
        : normalizedTickets;
    return statusSteps.reduce((acc, status) => ({ ...acc, [status]: source.filter((ticket) => ticket.status === status).length }), { total: source.length });
  }, [normalizedTickets, mode, currentUser.username]);

  useEffect(() => {
    if (!isModalOpen || !editingTicket) return;
    setAutosaveState("saving");
    const timer = setTimeout(() => {
      const computedStatus = calculateStatus(form);
      const nextForm = { ...form, status: computedStatus, updatedAt: nowIso(), completedAt: computedStatus === "Complete" ? form.completedAt || nowIso() : "" };
      saveTickets(normalizedTickets.map((ticket) => ticket.id === editingTicket.id ? { ...ticket, ...nextForm } : ticket));
      setAutosaveState("saved");
    }, 450);
    return () => clearTimeout(timer);
  }, [form, isModalOpen, editingTicket?.id]);

  const openCreateModal = () => { setEditingTicket(null); setForm(makeEmptyForm()); setAutosaveState("saved"); setIsModalOpen(true); setMessage(""); };
  const openEditModal = (ticket) => { const normalized = normalizeTicket(ticket); setEditingTicket(normalized); setForm(normalized); setAutosaveState("saved"); setIsModalOpen(true); setMessage(""); };
  const updateForm = (field, value) => setForm((prev) => ({ ...prev, [field]: value }));
  const handleMovementType = (value) => {
    setForm((prev) => ({
      ...prev,
      movementType: value,
      transferFrom: value === "Return Asset" ? (prev.currentOwner || prev.requester || "User") : "IT Storage",
      transferTo: value === "Return Asset" ? "IT Storage" : (prev.requester || "User"),
      title: prev.title || (value === "Return Asset" ? "Return asset to IT Storage" : "Issue asset to user"),
      description: prev.description,
    }));
  };
  const handleRequesterChange = (value) => {
    setForm((prev) => ({
      ...prev,
      requester: value,
      transferTo: prev.movementType === "Issue Asset" ? value : prev.transferTo,
      transferFrom: prev.movementType === "Return Asset" && !prev.currentOwner ? value : prev.transferFrom,
    }));
  };
  const handleCurrentOwnerChange = (value) => {
    setForm((prev) => ({
      ...prev,
      currentOwner: value,
      transferFrom: prev.movementType === "Return Asset" ? (value || prev.requester || "User") : prev.transferFrom,
    }));
  };
  const toggleAssignee = (username) => {
    setForm((prev) => {
      const current = getAssignees(prev);
      const next = current.includes(username) ? current.filter((name) => name !== username) : [...current, username];
      return { ...prev, assignees: next, assignTo: next[0] || "" };
    });
  };
  const updateNested = (group, field, value) => setForm((prev) => ({ ...prev, [group]: { ...prev[group], [field]: value } }));

  const completePrepTask = (key, label) => {
    setForm((prev) => ({
      ...prev,
      checklist: { ...prev.checklist, [key]: true },
      checklistLog: { ...prev.checklistLog, [key]: { by: currentUser.username, at: prev.checklistLog?.[key]?.at || nowIso() } },
      activities: [createActivity(currentUser.username, `Completed preparation task: ${label}`, "checklist"), ...(prev.activities || [])],
    }));
  };

  const updateEquipment = (id, field, value, source = "equipment") => {
    setForm((prev) => ({ ...prev, [source]: prev[source].map((item) => item.id === id ? { ...item, [field]: field === "qty" ? Math.max(0, Number(value) || 0) : value } : item) }));
  };
  const addAddon = () => setForm((prev) => ({ ...prev, addons: [...prev.addons, { id: crypto.randomUUID(), name: "", qty: 0, serials: "" }] }));
  const removeAddon = (id) => setForm((prev) => ({ ...prev, addons: prev.addons.filter((item) => item.id !== id) }));

  const markSentToOp = () => {
    const checks = ticketChecks(form);
    if (!checks.transferUnlocked) { setMessage("ต้องทำ Checklist และกรอก Serial Number ให้ครบก่อนเริ่ม Transfer Form"); return; }
    setForm((prev) => ({ ...prev, transfer: { ...prev.transfer, sentToOp: true, sentBy: currentUser.username, sentAt: prev.transfer.sentAt || nowIso() }, activities: [createActivity(currentUser.username, `${isReturnAsset(prev) ? "Marked Return Transfer Form as sent" : "Marked Transfer Form as sent to OP"}`, "transfer"), ...(prev.activities || [])] }));
  };
  const markSignedReturned = () => {
    const checks = ticketChecks(form);
    if (!checks.transferReady) { setMessage("ต้อง Mark Sent to OP ก่อน"); return; }
    setForm((prev) => ({ ...prev, transfer: { ...prev.transfer, signedReturned: true, returnedBy: currentUser.username, returnedAt: prev.transfer.returnedAt || nowIso() }, activities: [createActivity(currentUser.username, `${isReturnAsset(prev) ? "Marked signed return transfer form received" : "Marked OP signed Transfer Form returned"}`, "transfer"), ...(prev.activities || [])] }));
  };
  const handleDeliverBy = (value) => {
    setForm((prev) => ({
      ...prev,
      delivery: { ...prev.delivery, deliverBy: value, assignedBy: currentUser.username, assignedAt: value ? nowIso() : "", status: "Pending Delivery" },
      activities: value ? [createActivity(currentUser.username, `${isReturnAsset(prev) ? "Assigned receiver" : "Assigned delivery"} to ${value}`, "delivery"), ...(prev.activities || [])] : prev.activities,
    }));
  };
  const confirmDelivery = () => {
    const checks = ticketChecks(form);
    if (!checks.transferReady) { setMessage("ต้องทำ Transfer Form ให้เสร็จก่อนยืนยันขั้นตอนถัดไป"); return; }
    if (!form.delivery.deliverBy || !form.delivery.receiverName.trim()) {
      setMessage("Please select responsible person and enter receiver/returned-from name before confirming.");
      return;
    }
    setForm((prev) => ({
      ...prev,
      delivery: {
        ...prev.delivery,
        receiverConfirmed: true,
        status: "Delivered",
        deliveredAt: prev.delivery.deliveredAt || nowIso(),
      },
      activities: [
        createActivity(currentUser.username, `${isReturnAsset(prev) ? "Return received" : "Delivery confirmed"} by ${currentUser.username} for ${prev.delivery.receiverName}`, "delivery"),
        ...(prev.activities || []),
      ],
    }));
  };

  const handleTransferFile = async (file) => {
    if (!file) return;
    const preview = await readFilePreview(file);
    setForm((prev) => ({
      ...prev,
      transfer: {
        ...prev.transfer,
        returnedFileName: file.name,
        returnedFileType: file.type,
        returnedFilePreview: preview,
      },
    }));
  };

  const removeTransferFile = () => {
    setForm((prev) => ({
      ...prev,
      transfer: { ...prev.transfer, returnedFileName: "", returnedFileType: "", returnedFilePreview: "", signedReturned: false, returnedBy: "", returnedAt: "" },
      activities: [createActivity(currentUser.username, "Removed signed transfer file", "transfer"), ...(prev.activities || [])],
    }));
  };


  const handleEvidenceFiles = async (files) => {
    const prepared = await Promise.all(Array.from(files || []).map(async (file) => ({
      id: crypto.randomUUID(),
      name: file.name,
      type: file.type,
      size: file.size,
      preview: await readFilePreview(file),
      uploadedAt: nowIso(),
      uploadedBy: currentUser.username,
    })));
    if (!prepared.length) return;
    setForm((prev) => ({
      ...prev,
      delivery: { ...prev.delivery, evidenceFiles: [...(prev.delivery.evidenceFiles || []), ...prepared] },
      activities: [createActivity(currentUser.username, `Uploaded ${prepared.length} ${isReturnAsset(prev) ? "return" : "delivery"} evidence file(s)`, "delivery"), ...(prev.activities || [])],
    }));
  };

  const removeEvidenceFile = (fileId) => {
    setForm((prev) => ({
      ...prev,
      delivery: { ...prev.delivery, evidenceFiles: (prev.delivery.evidenceFiles || []).filter((file) => (typeof file === "string" ? file : file.id) !== fileId) },
      activities: [createActivity(currentUser.username, "Removed evidence file", "delivery"), ...(prev.activities || [])],
    }));
  };

  const exportTicketPdf = (ticketSource = form) => {
    const ticket = normalizeTicket({ ...ticketSource, status: calculateStatus(ticketSource) });
    const printWindow = window.open("", "_blank", "width=1100,height=800");
    if (!printWindow) {
      setMessage("Please allow pop-ups to export PDF.");
      return;
    }
    printWindow.document.open();
    printWindow.document.write(buildTicketPrintHtml(ticket, currentUser.username));
    printWindow.document.close();
  };

  const exportTicketExcel = (ticketSource = form) => {
    const ticket = normalizeTicket({ ...ticketSource, status: calculateStatus(ticketSource) });
    const excelHtml = buildTicketExcelHtml(ticket);
    downloadBlob(`${ticket.ticketNo || "ticket"}-export.xls`, excelHtml, "application/vnd.ms-excel;charset=utf-8");
  };

  const submitTicket = (event) => {
    event.preventDefault();
    if (!form.requester.trim() || !form.title.trim()) { setMessage("Please enter requester and ticket title."); return; }
    const computedStatus = calculateStatus(form);
    const normalizedAssignees = getAssignees(form);
    const payload = { ...form, assignees: normalizedAssignees, assignTo: normalizedAssignees[0] || "", status: computedStatus };
    if (editingTicket) {
      const nextTickets = normalizedTickets.map((ticket) => ticket.id === editingTicket.id ? { ...ticket, ...payload, updatedAt: nowIso(), completedAt: computedStatus === "Complete" ? ticket.completedAt || nowIso() : "" } : ticket);
      saveTickets(nextTickets);
      setMessage(`Updated ${editingTicket.ticketNo} successfully.`);
    } else {
      if (!isAdmin) { setMessage("Only admin can create tickets."); return; }
      const nextNo = `IT-${String(tickets.length + 1).padStart(4, "0")}`;
      const newTicket = { id: crypto.randomUUID(), ticketNo: nextNo, ...payload, createdBy: currentUser.username, createdAt: nowIso(), updatedAt: nowIso(), activities: [createActivity(currentUser.username, "Created ticket", "create"), ...(form.activities || [])] };
      saveTickets([newTicket, ...normalizedTickets]);
      setMessage(`Created ${nextNo} successfully.`);
    }
    setIsModalOpen(false); setEditingTicket(null); setForm(makeEmptyForm());
  };

  const deleteTicket = (ticketId) => {
    if (!isAdmin) return;
    const target = normalizedTickets.find((ticket) => ticket.id === ticketId);
    if (!target || !window.confirm(`Delete ${target.ticketNo}?`)) return;
    saveTickets(normalizedTickets.filter((ticket) => ticket.id !== ticketId)); setMessage(`Deleted ${target.ticketNo}.`);
  };

  const formChecks = ticketChecks(form);
  const flowCopy = movementCopy(form);
  const autoFormStatus = calculateStatus(form);
  const formProgress = getTicketProgress(autoFormStatus);

  return (
    <section className="ticket-page fade-in">
      <div className="ticket-page-top">
        <div>
          <p className="eyebrow">IT Asset Movement</p>
          <h3>{mode === "delivery" ? "Delivery Tasks" : mode === "my" ? "My Tickets" : "All Tickets"}</h3>
          <span>{mode === "delivery" ? "งานส่งเครื่องที่ assign ให้คุณโดยเฉพาะ" : mode === "my" ? "งานที่ assign ให้คุณ และงานที่คุณสร้าง" : "ติดตามงานส่งอุปกรณ์ / คืนอุปกรณ์ พร้อมใบ Transfer"}</span>
        </div>
        <div className="ticket-top-actions">
          {mode !== "delivery" && <div className="notification-chip"><Bell size={16} /> Delivery tasks <b>{deliveryNotifications.length}</b></div>}
          {isAdmin && <button className="primary-action compact" type="button" onClick={openCreateModal}><Plus size={18} /> Create Ticket</button>}
        </div>
      </div>

      <div className="ticket-stats-grid">
        <div className="mini-stat-card"><ClipboardList size={20} /><div><strong>{stats.total}</strong><span>Total</span></div></div>
        {statusSteps.map((status) => { const Icon = statusIcons[status]; return <div className="mini-stat-card" key={status}><Icon size={20} /><div><strong>{stats[status]}</strong><span>{status}</span></div></div>; })}
      </div>
      {message && <div className="admin-message">{message}</div>}

      <section className="ticket-list-card polished row-mode-card">
        <div className="ticket-list-top">
          <div className="card-title no-margin"><ClipboardList size={22} /><div><h4>{visibleTickets.length} ticket(s)</h4><span>1 ticket = 1 row • click row to open detail</span></div></div>
          <div className="ticket-tools">
            <label className="search-box ticket-search"><Search size={18} /><input value={searchText} onChange={(event) => setSearchText(event.target.value)} placeholder="Search ticket, requester, assignee, serial..." /></label>
          </div>
        </div>

        <div className="status-filter-tabs" aria-label="Filter tickets by status">
          {["All", ...statusSteps].map((status) => (
            <button
              key={status}
              type="button"
              className={statusFilter === status ? "active" : ""}
              onClick={() => setStatusFilter(status)}
            >
              <span>{status}</span>
              <b>{status === "All" ? stats.total : stats[status]}</b>
            </button>
          ))}
        </div>

        <div className="ticket-row-table">
          <div className="ticket-row header-row">
            <span>Ticket / Equipment</span><span>Requester</span><span>Assignee</span><span>Status</span><span>Priority</span><span>Due Date</span><span>Progress</span><span>Actions</span>
          </div>
          {visibleTickets.length === 0 && <div className="empty-ticket compact">No tickets</div>}
          {visibleTickets.map((ticket) => {
            const checks = ticketChecks(ticket);
            const progress = getTicketProgress(ticket.status);
            const dueWarning = isDueWarning(ticket);
            return (
              <div className="ticket-row-wrap" key={ticket.id}>
                <div className="ticket-row data-row" onClick={() => openEditModal(ticket)} role="button" tabIndex={0} onKeyDown={(e) => e.key === "Enter" && openEditModal(ticket)}>
                  <div className="ticket-cell ticket-main-cell"><span className="ticket-no">{ticket.ticketNo}</span><span className={`movement-pill ${getMovementPillClass(ticket)}`}>{movementText(ticket)}</span>{ticket.priority === "Urgent" && <span className="priority-pill urgent">Urgent</span>}<strong>{ticket.title}</strong><small>{equipmentSummary(ticket)}</small><small className="route-line">{getTransferRoute(ticket)}</small></div>
                  <div className="ticket-cell avatar-cell"><b className="avatar-dot">{ticket.requester?.[0] || "?"}</b><span>{ticket.requester || "-"}<small>{ticket.department || "-"}</small></span></div>
                  <div className="ticket-cell avatar-cell multi-assignee-cell">
                    <span className="assignee-stack">
                      {getAssignees(ticket).length ? getAssignees(ticket).slice(0, 3).map((name) => <b key={name} className="avatar-img">{name?.[0] || "U"}</b>) : <b className="avatar-img">U</b>}
                    </span>
                    <span>{assigneeLabel(ticket)}<small>{getAssignees(ticket).length > 1 ? `${getAssignees(ticket).length} assignees` : "IT Support"}</small></span>
                  </div>
                  <div className="ticket-cell"><span className={`status-badge ${ticket.status.toLowerCase()}`}>{statusLabel(ticket.status)}</span></div>
                  <div className="ticket-cell"><span className={`priority-pill ${ticket.priority?.toLowerCase() || "normal"}`}>{ticket.priority}</span></div>
                  <div className="ticket-cell due-cell"><CalendarDays size={15} /> <span>{formatDate(ticket.dueDate)}{dueWarning && <small className={dueWarning === "Overdue" ? "danger-text" : dueWarning.startsWith("Completed") ? "success-text" : "warn-text"}>{dueWarning}</small>}</span></div>
                  <div className="ticket-cell progress-chips milestone-chips">
                    <span className={checks.checklistComplete && checks.serialComplete ? "ok" : "wait"}>Preparation {checks.checklistComplete && checks.serialComplete ? "✓" : "Pending"}</span>
                    <span className={checks.transferComplete ? "ok" : checks.transferReady ? "ok blue" : "wait"}>Transfer {checks.transferComplete ? "✓" : checks.transferReady ? "Sent" : "Pending"}</span>
                    <span className={checks.deliveredComplete ? "ok" : "wait"}>{isReturnAsset(ticket) ? "Receive" : "Delivery"} {checks.deliveredComplete ? "✓" : "Pending"}</span>
                  </div>
                  <div className="ticket-cell action-cell"><button type="button" className="icon-action" onClick={(e) => { e.stopPropagation(); openEditModal(ticket); }}><Pencil size={15} /></button>{isAdmin && <button type="button" className="icon-action danger" onClick={(e) => { e.stopPropagation(); deleteTicket(ticket.id); }}><Trash2 size={15} /></button>}</div>
                </div>
                <div className="row-status-stepper" onClick={() => openEditModal(ticket)}>
                  {statusSteps.map((step, index) => <div key={step} className={`${index + 1 < progress ? "complete" : ""} ${index + 1 === progress ? "current" : ""}`}><i>{index + 1}</i><span>{step}</span></div>)}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {isModalOpen && (
        <div className="modal-backdrop" onMouseDown={() => setIsModalOpen(false)}>
          <form className="create-ticket-modal wide-modal" onSubmit={submitTicket} onMouseDown={(event) => event.stopPropagation()}>
            <div className="modal-title-row"><div><p className="eyebrow">{editingTicket ? "Edit Ticket" : "New Ticket"}</p><h4>{editingTicket ? editingTicket.ticketNo : "Create Ticket"}</h4></div><button type="button" className="modal-close" onClick={() => setIsModalOpen(false)}><X size={18} /></button></div>

            <div className="ticket-stepper auto-stepper">{statusSteps.map((step, index) => <button type="button" key={step} className={formProgress >= index + 1 ? "active" : ""} disabled><b>{index + 1}</b><span>{step}</span></button>)}</div>
            <div className="auto-status-note">Status is automatic: current status is <b>{autoFormStatus}</b></div>

            <div className="ticket-form-grid">
              <label>Movement Type<select disabled={!isAdmin && editingTicket} value={form.movementType || "Issue Asset"} onChange={(e) => handleMovementType(e.target.value)}><option value="Issue Asset">Issue Asset / ส่งอุปกรณ์</option><option value="Return Asset">Return Asset / คืนอุปกรณ์</option></select></label>
              <label>Transfer Route<input disabled value={getTransferRoute(form)} /></label>
              {isReturnAsset(form) && <label>Return Reason<select disabled={!isAdmin && editingTicket} value={form.returnReason} onChange={(e) => updateForm("returnReason", e.target.value)}><option value="">Select reason</option><option value="Resign">Resign</option><option value="Transfer">Transfer</option><option value="Replacement">Replacement</option><option value="End Project">End Project</option><option value="Broken">Broken</option><option value="Other">Other</option></select></label>}
              {isReturnAsset(form) && <label>Current Owner<input disabled={!isAdmin && editingTicket} value={form.currentOwner} onChange={(e) => handleCurrentOwnerChange(e.target.value)} placeholder="ชื่อผู้คืน / เจ้าของเครื่องเดิม" /></label>}
              <label>Requester<input disabled={!isAdmin && editingTicket} value={form.requester} onChange={(e) => handleRequesterChange(e.target.value)} placeholder="Requester name" autoFocus /></label>
              <label>Department / Project<input disabled={!isAdmin && editingTicket} value={form.department} onChange={(e) => updateForm("department", e.target.value)} placeholder="Example: Lazada" /></label>
              <label className="wide">Ticket Title<input disabled={!isAdmin && editingTicket} value={form.title} onChange={(e) => updateForm("title", e.target.value)} placeholder="Example: ทำเครื่อง Lazada 10 เครื่อง" /></label>
              <label className="wide">Description<textarea disabled={!isAdmin && editingTicket} value={form.description} onChange={(e) => updateForm("description", e.target.value)} placeholder="รายละเอียดงาน / สิ่งที่ต้องเตรียม" rows="3" /></label>
              <div className="wide multi-assignee-picker">
                <span className="field-label">Assign To <small>เลือกได้หลายคน</small></span>
                <div className="assignee-check-grid">
                  {staffUsers.map((user) => {
                    const checked = getAssignees(form).includes(user.username);
                    return (
                      <label key={user.id} className={checked ? "checked" : ""}>
                        <input
                          type="checkbox"
                          disabled={!isAdmin && editingTicket}
                          checked={checked}
                          onChange={() => toggleAssignee(user.username)}
                        />
                        <b>{user.username[0]}</b>
                        <span>{user.username}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
              <label>Priority<select disabled={!isAdmin && editingTicket} value={form.priority} onChange={(e) => updateForm("priority", e.target.value)}><option value="Normal">Normal</option><option value="Urgent">Urgent</option></select></label>
              <label>Due Date<DatePickerInput disabled={!isAdmin && editingTicket} value={form.dueDate} onChange={(e) => updateForm("dueDate", e.target.value)} /></label>
            </div>

            <div className="form-section-title">Equipment Quantity</div>
            <div className="device-grid-form main-equipment-grid">{form.equipment.map((item) => { const meta = mainEquipment.find((e) => e.id === item.id); const Icon = meta?.icon || ClipboardList; return <label key={item.id}><span><Icon size={16} />{item.name}{meta?.serialRequired && <small className="serial-required">Serial required</small>}</span><input disabled={!isAdmin && editingTicket} type="number" min="0" value={item.qty} onChange={(e) => updateEquipment(item.id, "qty", e.target.value)} /></label>; })}</div>
            <div className="addon-head"><div className="form-section-title">Add-on Equipment</div>{isAdmin && <button className="ghost-action" type="button" onClick={addAddon}><Plus size={16} />Add equipment</button>}</div>
            <div className="addon-list">{form.addons.map((item) => <div className="addon-row" key={item.id}><input disabled={!isAdmin && editingTicket} value={item.name} placeholder="Equipment name" onChange={(e) => updateEquipment(item.id, "name", e.target.value, "addons")} /><input disabled={!isAdmin && editingTicket} type="number" min="0" value={item.qty} onChange={(e) => updateEquipment(item.id, "qty", e.target.value, "addons")} />{isAdmin && <button type="button" className="modal-close" onClick={() => removeAddon(item.id)}><X size={14} /></button>}</div>)}</div>

            <div className="detail-tabs">
              <section className="detail-panel prep-workflow-panel">
                <div className="workflow-panel-head">
                  <div>
                    <h5><CheckCircle2 size={18} /> {flowCopy.prepTitle}</h5>
                    <p>{flowCopy.prepDesc}</p>
                  </div>
                  <div className="prep-progress-box">
                    <span>{Number(form.checklist.eset) + Number(form.checklist.moveComName)} / 2 completed</span>
                    <div><i style={{ width: `${((Number(form.checklist.eset) + Number(form.checklist.moveComName)) / 2) * 100}%` }} /></div>
                  </div>
                </div>
                <div className="prep-task-list">
                  {[
                    { key: "eset", title: flowCopy.task1, desc: flowCopy.task1Desc, icon: isReturnAsset(form) ? ClipboardCheck : ShieldCheck },
                    { key: "moveComName", title: flowCopy.task2, desc: flowCopy.task2Desc, icon: isReturnAsset(form) ? PackageCheck : Monitor },
                  ].map((task) => {
                    const done = Boolean(form.checklist[task.key]);
                    const log = form.checklistLog?.[task.key];
                    const Icon = task.icon;
                    return (
                      <article key={task.key} className={`prep-task-card ${done ? "done" : "pending"}`}>
                        <div className="prep-task-icon"><Icon size={26} /></div>
                        <div className="prep-task-main">
                          <strong>{task.title}</strong>
                          <span>{task.desc}</span>
                          <em className={done ? "state-done" : "state-pending"}>{done ? "Completed" : "Pending"}</em>
                        </div>
                        <div className="prep-task-meta">
                          <small>Completed by</small>
                          <b>{done ? log?.by || currentUser.username : "-"}</b>
                        </div>
                        <div className="prep-task-meta">
                          <small>Completed at</small>
                          <b>{done ? formatDateTime(log?.at || nowIso()) : "-"}</b>
                        </div>
                        <button
                          type="button"
                          className={`workflow-action ${done ? "done" : "pending"}`}
                          disabled={done}
                          onClick={() => completePrepTask(task.key, task.title)}
                        >
                          {done ? <><Check size={16} /> Completed</> : <><CheckCircle2 size={16} /> Complete Task</>}
                        </button>
                      </article>
                    );
                  })}
                </div>
              </section>

              <section className={`detail-panel serial-panel ${formChecks.serialComplete ? "done" : "pending"}`}>
                <h5><ClipboardCheck size={18} /> Serial Number <small>เฉพาะ Notebook / Headset / Monitor</small></h5>
                <div className="serial-grid">
                  {requiredSerialItems(form).map((item) => {
                    const actual = countSerials(item.serials);
                    const complete = actual >= Number(item.qty);
                    return (
                      <label key={item.id} className={`serial-card ${complete ? "complete" : "incomplete"}`}>
                        <span className="serial-card-head">
                          <b>{item.name}</b>
                          <small>{complete ? <><Check size={12} /> {actual}/{item.qty}</> : `${actual}/${item.qty}`}</small>
                        </span>
                        <textarea rows="4" value={item.serials} onChange={(e) => updateEquipment(item.id, "serials", e.target.value)} placeholder={`กรอก Serial Number ของ ${item.name} บรรทัดละ 1 ตัว`} />
                      </label>
                    );
                  })}
                  {requiredSerialItems(form).length === 0 && <div className="empty-ticket compact">No serial-required equipment selected.</div>}
                </div>
              </section>

              <section className={`detail-panel transfer-workflow-panel compact-transfer-panel ${!formChecks.transferUnlocked ? "locked-section" : ""}`}>
                <div className="workflow-panel-head compact-head">
                  <div>
                    <h5><FileCheck2 size={18} /> Transfer Form <small>{movementText(form)}</small></h5>
                  </div>
                  <button type="button" className="ghost-close small" onClick={() => setActiveTab("overview")}><X size={16} /></button>
                </div>
                <div className="movement-route-card"><span>Transfer From</span><b>{getTransferFrom(form)}</b><i>→</i><span>Transfer To</span><b>{getTransferTo(form)}</b></div>
                {!formChecks.transferUnlocked && <div className="lock-note">Transfer Form จะเริ่มทำได้เมื่อ Checklist และ Serial Number ครบก่อน</div>}

                <div className="compact-flow-steps three">
                  <div className={form.transfer.sentToOp ? "done" : "current"}><b>1</b><span>Not Sent</span></div>
                  <div className={form.transfer.sentToOp ? "done current" : ""}><b>2</b><span>Sent to OP</span></div>
                  <div className={form.transfer.signedReturned ? "done current" : ""}><b>3</b><span>Signed Returned</span></div>
                </div>

                <article className={`workflow-strip ${form.transfer.sentToOp ? "done" : "pending"}`}>
                  <div className="strip-title"><span>1</span><div><b>{flowCopy.transferSend}</b><small>{flowCopy.transferSendDesc}</small></div></div>
                  <div className="strip-meta"><small>Sent by</small><b>{form.transfer.sentBy || "-"}</b></div>
                  <div className="strip-meta"><small>Sent at</small><b>{formatDateTime(form.transfer.sentAt)}</b></div>
                  <button type="button" disabled={!formChecks.transferUnlocked || form.transfer.sentToOp} className={`workflow-action slim ${form.transfer.sentToOp ? "done" : "pending"}`} onClick={markSentToOp}>
                    {form.transfer.sentToOp ? <><Check size={15} /> Sent</> : <><FileCheck2 size={15} /> Mark Sent</>}
                  </button>
                </article>

                <article className={`workflow-strip returned-strip ${form.transfer.signedReturned ? "done" : "pending"}`}>
                  <div className="strip-title"><span>2</span><div><b>{flowCopy.transferReturned}</b><small>{flowCopy.transferReturnedDesc}</small></div></div>
                  <div className="strip-meta"><small>Returned by</small><b>{form.transfer.returnedBy || "-"}</b></div>
                  <div className="strip-meta"><small>Returned at</small><b>{formatDateTime(form.transfer.returnedAt)}</b></div>
                  <div className="strip-meta"><small>Status</small><b className={form.transfer.signedReturned ? "green-text" : "muted-text"}>{form.transfer.signedReturned ? "Completed" : "Waiting"}</b></div>
                  <button type="button" disabled={!form.transfer.sentToOp || form.transfer.signedReturned} className={`workflow-action slim ${form.transfer.signedReturned ? "done" : "pending"}`} onClick={markSignedReturned}>
                    {form.transfer.signedReturned ? <><Check size={15} /> Returned</> : <><Check size={15} /> Mark Returned</>}
                  </button>

                  <div className="strip-upload-block">
                    <label className="upload-zone compact-upload"><ImagePlus size={18} />Upload signed file<span>PDF, JPG, PNG</span><input type="file" accept="image/*,.pdf" onChange={(e) => handleTransferFile(e.target.files?.[0])} /></label>
                    {form.transfer.returnedFileName && (
                      <div className="upload-preview-card file-action-card compact-file-row">
                        {form.transfer.returnedFilePreview && form.transfer.returnedFileType?.startsWith("image/") ? <img src={form.transfer.returnedFilePreview} alt={form.transfer.returnedFileName} /> : <FileCheck2 size={30} />}
                        <div><b>{form.transfer.returnedFileName}</b><small>{form.transfer.returnedFileType || "Uploaded file"}</small></div>
                        <div className="file-actions">
                          <button type="button" onClick={() => setPreviewFile({ name: form.transfer.returnedFileName, type: form.transfer.returnedFileType, preview: form.transfer.returnedFilePreview })}>View</button>
                          <label>Replace<input type="file" accept="image/*,.pdf" onChange={(e) => handleTransferFile(e.target.files?.[0])} /></label>
                          <button type="button" className="danger" onClick={removeTransferFile}>Remove</button>
                        </div>
                      </div>
                    )}
                  </div>
                </article>

                {form.transfer.signedReturned && (
                  <div className="completion-summary compact-success">
                    <CheckCircle2 size={30} />
                    <div><b>Transfer Completed</b><span>Returned by {form.transfer.returnedBy || "-"} • {formatDateTime(form.transfer.returnedAt)}</span></div>
                  </div>
                )}
              </section>

              <section className="detail-panel delivery-workflow-panel compact-delivery-panel">
                <div className="workflow-panel-head compact-head">
                  <div>
                    <h5><Truck size={18} /> {flowCopy.deliveryTitle}</h5>
                    <p>{flowCopy.deliveryDesc}</p>
                  </div>
                  <span className={`document-state ${form.delivery.deliveredAt ? "returned" : "pending"}`}>{form.delivery.deliveredAt ? flowCopy.done : isReturnAsset(form) ? "Pending Receive" : "Pending Delivery"}</span>
                </div>

                <div className="compact-flow-steps two">
                  <div className={form.delivery.assignedAt ? "done" : "current"}><b>1</b><span>{flowCopy.assignmentTitle}</span></div>
                  <div className={form.delivery.deliveredAt ? "done current" : ""}><b>2</b><span>{flowCopy.confirmationTitle}</span></div>
                </div>

                <article className={`workflow-strip ${form.delivery.assignedAt ? "done" : "pending"}`}>
                  <div className="strip-title"><span>1</span><div><b>{flowCopy.assignmentTitle}</b><small>{flowCopy.assignmentDesc}</small></div></div>
                  <label className="strip-input"><small>{flowCopy.deliverBy}</small><select value={form.delivery.deliverBy} onChange={(e) => handleDeliverBy(e.target.value)}><option value="">{flowCopy.assignedOption}</option><option value={currentUser.username}>My Self ({currentUser.username})</option>{staffUsers.map((user) => <option key={user.id} value={user.username}>{user.username}{getAssignees(form).includes(user.username) ? " • assignee" : ""}</option>)}</select></label>
                  <div className="strip-meta"><small>Assigned At</small><b>{formatDateTime(form.delivery.assignedAt)}</b></div>
                  <span className={`strip-status ${form.delivery.assignedAt ? "done" : "pending"}`}>{form.delivery.assignedAt ? "Assigned" : "Pending"}</span>
                </article>

                <article className={`workflow-strip delivery-confirm-strip ${form.delivery.deliveredAt ? "done" : "pending"}`}>
                  <div className="strip-title"><span>2</span><div><b>{flowCopy.confirmationTitle}</b><small>{flowCopy.confirmationDesc}</small></div></div>
                  <label className="strip-input"><small>{flowCopy.receiverName}</small><input disabled={Boolean(form.delivery.deliveredAt)} value={form.delivery.receiverName} onChange={(e) => updateNested("delivery", "receiverName", e.target.value)} placeholder={isReturnAsset(form) ? "ชื่อผู้คืนเครื่อง" : "ชื่อผู้รับเครื่อง"} /></label>
                  <div className="strip-meta"><small>Confirmed By</small><b>{form.delivery.deliveredAt ? currentUser.username : "-"}</b></div>
                  <div className="strip-meta"><small>{isReturnAsset(form) ? "Received At" : "Delivered At"}</small><b>{formatDateTime(form.delivery.deliveredAt)}</b></div>
                  <button type="button" disabled={Boolean(form.delivery.deliveredAt)} className={`workflow-action slim ${form.delivery.deliveredAt ? "done" : "pending"}`} onClick={confirmDelivery}>
                    {form.delivery.deliveredAt ? <><Check size={15} /> {flowCopy.done}</> : <><CheckCircle2 size={15} /> {flowCopy.confirm}</>}
                  </button>

                  {form.delivery.deliveredAt && (
                    <div className="completion-summary delivery-summary-inline">
                      <CheckCircle2 size={30} />
                      <div><b>{isReturnAsset(form) ? "Returned Successfully" : "Delivered Successfully"}</b><span>{isReturnAsset(form) ? "Received" : "Delivered"} at {formatDateTime(form.delivery.deliveredAt)} • {flowCopy.deliverBy} {form.delivery.deliverBy || "-"} • {flowCopy.receiverName} {form.delivery.receiverName || "-"}</span></div>
                    </div>
                  )}

                  <div className="strip-upload-block evidence-optional-block">
                    <div className="optional-title"><b>{flowCopy.evidence}</b><span>Upload photo if needed</span></div>
                    <label className="upload-zone compact-upload"><ImagePlus size={18} />Upload file<span>JPG, PNG, PDF</span><input type="file" accept="image/*,.pdf" multiple onChange={(e) => handleEvidenceFiles(e.target.files)} /></label>
                    <div className="evidence-list compact-evidence-list">
                      {(form.delivery.evidenceFiles || []).length === 0 && <span>No evidence uploaded.</span>}
                      {(form.delivery.evidenceFiles || []).map((file, index) => {
                        const item = typeof file === "string" ? { id: file, name: file, preview: "", uploadedBy: "", uploadedAt: "" } : file;
                        return <div className="evidence-preview-card file-action-card compact-file-row" key={item.id || item.name || index}>{item.preview && item.type?.startsWith("image/") ? <img src={item.preview} alt={item.name} /> : <ImagePlus size={26} />}<div><b>{item.name}</b><small>{[item.uploadedBy, formatBytes(item.size)].filter(Boolean).join(" • ")}</small></div><div className="file-actions"><button type="button" onClick={() => setPreviewFile({ name: item.name, type: item.type, preview: item.preview })}>View</button><button type="button" className="danger" onClick={() => removeEvidenceFile(item.id || item.name)}>Remove</button></div></div>;
                      })}
                    </div>
                  </div>
                </article>
              </section>

              <section className="detail-panel"><h5><ClipboardList size={18} /> Activity Timeline</h5><div className="timeline-list">{(form.activities || []).length === 0 && <div className="empty-ticket compact">No activity yet.</div>}{(form.activities || []).map((activity) => <div key={activity.id}><i></i><b>{activity.actor}</b><span>{activity.action}</span><small>{formatDateTime(activity.at)}</small></div>)}</div></section>
            </div>
            <div className="modal-save-bar autosave-bar ticket-export-save-bar">
              {editingTicket ? (
                <>
                  <span className={`autosave-state ${autosaveState}`}>{autosaveState === "saving" ? "Saving..." : "Saved automatically"}</span>
                  <div className="ticket-export-actions">
                    <button className="export-action pdf" type="button" onClick={() => exportTicketPdf(form)}><FileDown size={17} /> Export PDF</button>
                    <button className="export-action excel" type="button" onClick={() => exportTicketExcel(form)}><FileSpreadsheet size={17} /> Export Excel</button>
                  </div>
                </>
              ) : <button className="primary-action" type="submit"><Plus size={18} />Create Ticket</button>}
            </div>
          </form>
        </div>
      )}
      {previewFile && (
        <div className="file-preview-modal" onClick={() => setPreviewFile(null)}>
          <div className="file-preview-dialog" onClick={(e) => e.stopPropagation()}>
            <button type="button" className="ghost-close preview-close" onClick={() => setPreviewFile(null)}><X size={18} /></button>
            <h3>{previewFile.name}</h3>
            {previewFile.preview && previewFile.type?.startsWith("image/") ? (
              <img src={previewFile.preview} alt={previewFile.name} />
            ) : previewFile.preview && previewFile.type === "application/pdf" ? (
              <iframe src={previewFile.preview} title={previewFile.name} />
            ) : (
              <div className="file-preview-empty"><FileCheck2 size={48} /><b>Preview unavailable</b><span>{previewFile.type || "Uploaded file"}</span></div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
