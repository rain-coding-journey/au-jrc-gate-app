const SUPABASE_CONFIG = {
  url: 'https://tnrxduizkeyxueuirvtv.supabase.co',
  anonKey: 'sb_publishable_1RVOCCXZh7vDgWxRAnBhiQ_vkqmQ1hH'
};

const EMAILJS_CONFIG = {
  publicKey: 'mCxT33DoaVtGpxTMe',
  serviceId: 'service_jepv5pr',
  templateId: 'template_l7cyclg'
};

const ADMIN_CREDENTIALS = {
  user: 'admin',
  pass: 'aujrc2026'
};

const LOGS_STORAGE_KEY = 'aujrc_gate_logs_v1';
const DIRECTORY_STORAGE_KEY = 'aujrc_student_directory_v1';
const MANILA_TZ = 'Asia/Manila';
const CAMPUS_NAME = 'Arellano University — Jose Rizal Campus';

const supabaseClient =
  window.supabase && SUPABASE_CONFIG.url && SUPABASE_CONFIG.anonKey
    ? window.supabase.createClient(SUPABASE_CONFIG.url, SUPABASE_CONFIG.anonKey)
    : null;

let logs = [];
let studentDirectory = {};
let currentRole = 'Student';
let scanMode = 'AUTO';
let isAdminAuthenticated = false;
let html5QrScanner = null;
let lastScannedCode = '';
let lastScannedAt = 0;

function formatManilaDate(isoOrDate = new Date()) {
  const d = isoOrDate instanceof Date ? isoOrDate : new Date(isoOrDate);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: MANILA_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(d);
}

function formatManilaTime(isoOrDate = new Date()) {
  const d = isoOrDate instanceof Date ? isoOrDate : new Date(isoOrDate);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('en-US', {
    timeZone: MANILA_TZ,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true
  }).format(d);
}

function showToast(message, durationMs = 4500) {
  const banner = document.getElementById('toastBanner');
  if (!banner) return;
  banner.textContent = message;
  banner.classList.remove('hidden');
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => {
    banner.classList.add('hidden');
  }, durationMs);
}

function saveLocalState() {
  try {
    localStorage.setItem(LOGS_STORAGE_KEY, JSON.stringify(logs));
    localStorage.setItem(DIRECTORY_STORAGE_KEY, JSON.stringify(studentDirectory));
  } catch (err) {
    console.error('Local storage write error:', err);
  }
}

function loadLocalState() {
  try {
    const rawLogs = JSON.parse(localStorage.getItem(LOGS_STORAGE_KEY) || '[]');
    const rawDir = JSON.parse(localStorage.getItem(DIRECTORY_STORAGE_KEY) || '{}');
    if (Array.isArray(rawLogs)) logs = rawLogs;
    if (rawDir && typeof rawDir === 'object') studentDirectory = rawDir;
  } catch (err) {
    console.error('Local storage read error:', err);
  }
}

function mapRowToLog(row) {
  return {
    id: String(row.id),
    role: row.role || 'Student',
    personId: row.person_id || '',
    fullName: row.full_name || '',
    details: row.details || '',
    parentEmail: row.parent_email || '',
    remarks: row.remarks || '',
    status: row.status === 'OUT' ? 'OUT' : 'INSIDE',
    timeIn: row.time_in || '',
    timeOut: row.time_out || '',
    createdAt: row.created_at || row.time_in || new Date().toISOString()
  };
}

function mapLogToRow(entry) {
  return {
    id: String(entry.id),
    role: entry.role,
    person_id: entry.personId,
    full_name: entry.fullName,
    details: entry.details || '',
    parent_email: entry.parentEmail || '',
    remarks: entry.remarks || '',
    status: entry.status,
    time_in: entry.timeIn,
    time_out: entry.timeOut || null,
    created_at: entry.createdAt || entry.timeIn
  };
}

function mapDirectoryToRow(studentId, record) {
  return {
    student_id: String(studentId),
    full_name: record.fullName || '',
    strand_section: record.strandSection || '',
    parent_email: record.parentEmail || '',
    updated_at: new Date().toISOString()
  };
}

async function syncFromSupabase() {
  if (!supabaseClient) return;

  const [logsRes, dirRes] = await Promise.all([
    supabaseClient.from('gate_logs').select('*').order('created_at', { ascending: false }),
    supabaseClient.from('student_directory').select('*')
  ]);

  if (!logsRes.error && Array.isArray(logsRes.data)) {
    logs = logsRes.data.map(mapRowToLog);
  } else if (logsRes.error) {
    console.error('Supabase gate_logs fetch error:', logsRes.error);
  }

  if (!dirRes.error && Array.isArray(dirRes.data)) {
    const nextDir = {};
    dirRes.data.forEach(row => {
      if (row.student_id) {
        nextDir[String(row.student_id).toUpperCase()] = {
          studentId: String(row.student_id),
          fullName: row.full_name || '',
          strandSection: row.strand_section || '',
          parentEmail: row.parent_email || ''
        };
      }
    });
    studentDirectory = nextDir;
  } else if (dirRes.error) {
    console.error('Supabase student_directory fetch error:', dirRes.error);
  }

  saveLocalState();
  renderAll();
}

function subscribeToRealtime() {
  if (!supabaseClient) return;

  supabaseClient
    .channel('aujrc-gate-realtime')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'gate_logs' }, () => {
      syncFromSupabase();
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'student_directory' }, () => {
      syncFromSupabase();
    })
    .subscribe();
}

async function upsertLogToSupabase(entry) {
  if (!supabaseClient) return;
  const { error } = await supabaseClient.from('gate_logs').upsert(mapLogToRow(entry));
  if (error) {
    console.error('Supabase log upsert error:', error);
    showToast('Saved locally; Supabase log sync failed.');
  }
}

async function deleteLogFromSupabase(id) {
  if (!supabaseClient) return;
  const { error } = await supabaseClient.from('gate_logs').delete().eq('id', String(id));
  if (error) {
    console.error('Supabase log delete error:', error);
    showToast('Removed locally; Supabase delete failed.');
  }
}

async function upsertStudentToSupabase(studentId, record) {
  if (!supabaseClient) return;
  const { error } = await supabaseClient
    .from('student_directory')
    .upsert(mapDirectoryToRow(studentId, record));
  if (error) {
    console.error('Supabase directory upsert error:', error);
    showToast('Saved pass locally; Supabase directory sync failed.');
  }
}

function updateClock() {
  const now = new Date();
  const dateEl = document.getElementById('liveDate');
  const timeEl = document.getElementById('liveTime');
  if (dateEl) {
    dateEl.textContent = new Intl.DateTimeFormat('en-US', {
      timeZone: MANILA_TZ,
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    }).format(now);
  }
  if (timeEl) {
    timeEl.textContent = formatManilaTime(now);
  }
}

function switchTab(tabName) {
  document.querySelectorAll('.nav-tab').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.tab === tabName);
  });
  document.querySelectorAll('.tab-panel').forEach(panel => {
    panel.classList.toggle('active', panel.id === `tab-${tabName}`);
  });
  if (tabName !== 'terminal') {
    stopCameraScanner();
  }
}

function setRole(role) {
  currentRole = role;
  document.querySelectorAll('.role-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.role === role);
  });

  const idLabel = document.getElementById('personIdLabel');
  const detailsLabel = document.getElementById('detailsLabel');
  const detailsInput = document.getElementById('detailsInput');
  const parentEmailGroup = document.getElementById('parentEmailGroup');

  if (role === 'Student') {
    if (idLabel) idLabel.textContent = 'Student ID *';
    if (detailsLabel) detailsLabel.textContent = 'Strand & Section';
    if (detailsInput) detailsInput.placeholder = 'e.g. 11 ICT 1A';
    if (parentEmailGroup) parentEmailGroup.classList.remove('hidden');
  } else if (role === 'Faculty/Staff') {
    if (idLabel) idLabel.textContent = 'Employee ID *';
    if (detailsLabel) detailsLabel.textContent = 'Department / Role';
    if (detailsInput) detailsInput.placeholder = 'e.g. ICT Faculty';
    if (parentEmailGroup) parentEmailGroup.classList.add('hidden');
  } else {
    if (idLabel) idLabel.textContent = 'Visitor ID / Pass No. *';
    if (detailsLabel) detailsLabel.textContent = 'Office / Destination';
    if (detailsInput) detailsInput.placeholder = 'e.g. Registrar / Admin';
    if (parentEmailGroup) parentEmailGroup.classList.add('hidden');
  }
}

function autofillStudentById() {
  const idInput = document.getElementById('personIdInput');
  if (!idInput || currentRole !== 'Student') return;
  const key = idInput.value.trim().toUpperCase();
  const record = studentDirectory[key];
  if (!record) return;

  const nameInput = document.getElementById('fullNameInput');
  const detailsInput = document.getElementById('detailsInput');
  const emailInput = document.getElementById('parentEmailInput');

  if (nameInput && !nameInput.value.trim()) nameInput.value = record.fullName || '';
  if (detailsInput && !detailsInput.value.trim()) detailsInput.value = record.strandSection || '';
  if (emailInput && !emailInput.value.trim()) emailInput.value = record.parentEmail || '';
}

async function sendParentNotification({ entry, actionType, timestamp }) {
  if (entry.role !== 'Student' || !entry.parentEmail) {
    return { sent: false, reason: 'no-email' };
  }
  if (
    !window.emailjs ||
    !EMAILJS_CONFIG.publicKey ||
    EMAILJS_CONFIG.publicKey.startsWith('YOUR_') ||
    !EMAILJS_CONFIG.templateId ||
    EMAILJS_CONFIG.templateId.startsWith('YOUR_')
  ) {
    return { sent: false, reason: 'unconfigured' };
  }

  try {
    await window.emailjs.send(
      EMAILJS_CONFIG.serviceId,
      EMAILJS_CONFIG.templateId,
      {
        to_email: entry.parentEmail,
        student_name: entry.fullName,
        student_id: entry.personId,
        strand_section: entry.details || 'N/A',
        action_label: actionType === 'IN' ? 'TIME IN (Entered Campus)' : 'TIME OUT (Exited Campus)',
        log_date: formatManilaDate(timestamp),
        log_time: formatManilaTime(timestamp),
        campus_name: CAMPUS_NAME
      },
      EMAILJS_CONFIG.publicKey
    );
    return { sent: true, email: entry.parentEmail };
  } catch (err) {
    console.error('EmailJS send failed:', err);
    return { sent: false, reason: 'error', error: err };
  }
}

function announceGateOutcome(entry, actionType, emailResult) {
  if (emailResult?.sent) {
    showToast(
      `TIME ${actionType} recorded for ${entry.fullName} — Successfully sent email to parent (${emailResult.email}).`,
      5500
    );
    return;
  }

  if (entry.role === 'Student' && entry.parentEmail && emailResult?.reason === 'error') {
    showToast(
      `TIME ${actionType} recorded for ${entry.fullName}, but failed to send email to parent.`,
      5500
    );
    return;
  }

  showToast(`TIME ${actionType} recorded for ${entry.fullName} (${entry.personId})`);
}

async function processGateAction(payload) {
  const personId = String(payload.personId || '').trim();
  const fullName = String(payload.fullName || '').trim();
  const role = payload.role || 'Student';
  const actionType = payload.actionType === 'OUT' ? 'OUT' : 'IN';
  const nowIso = new Date().toISOString();

  if (!personId || !fullName) {
    showToast('Please provide both ID and Full Name.');
    return null;
  }

  const dirRecord = studentDirectory[personId.toUpperCase()];
  const details =
    String(payload.details || '').trim() ||
    (dirRecord ? dirRecord.strandSection || '' : '');
  const parentEmail =
    role === 'Student'
      ? String(payload.parentEmail || '').trim() || (dirRecord ? dirRecord.parentEmail || '' : '')
      : '';
  const remarks = String(payload.remarks || '').trim();

  if (actionType === 'OUT') {
    const activeIndex = logs.findIndex(
      item =>
        item.status === 'INSIDE' &&
        (item.personId.toLowerCase() === personId.toLowerCase() ||
          item.fullName.toLowerCase() === fullName.toLowerCase())
    );

    if (activeIndex !== -1) {
      const updated = {
        ...logs[activeIndex],
        status: 'OUT',
        timeOut: nowIso,
        remarks: remarks || logs[activeIndex].remarks
      };
      logs[activeIndex] = updated;
      saveLocalState();
      renderAll();
      await upsertLogToSupabase(updated);
      const emailResult = await sendParentNotification({
        entry: updated,
        actionType: 'OUT',
        timestamp: nowIso
      });
      announceGateOutcome(updated, 'OUT', emailResult);
      return updated;
    }
  }

  const entry = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    role,
    personId,
    fullName,
    details,
    parentEmail,
    remarks,
    status: actionType === 'IN' ? 'INSIDE' : 'OUT',
    timeIn: nowIso,
    timeOut: actionType === 'OUT' ? nowIso : '',
    createdAt: nowIso
  };

  logs.unshift(entry);
  saveLocalState();
  renderAll();
  await upsertLogToSupabase(entry);
  const emailResult = await sendParentNotification({
    entry,
    actionType,
    timestamp: nowIso
  });
  announceGateOutcome(entry, actionType, emailResult);
  return entry;
}

async function timeOutEntryById(logId) {
  const idx = logs.findIndex(item => String(item.id) === String(logId));
  if (idx === -1) return;
  const nowIso = new Date().toISOString();
  const updated = {
    ...logs[idx],
    status: 'OUT',
    timeOut: logs[idx].timeOut || nowIso
  };
  logs[idx] = updated;
  saveLocalState();
  renderAll();
  await upsertLogToSupabase(updated);
  const emailResult = await sendParentNotification({
    entry: updated,
    actionType: 'OUT',
    timestamp: nowIso
  });
  if (emailResult?.sent) {
    showToast(`Timed out ${updated.fullName} — Successfully sent email to parent (${emailResult.email}).`, 5500);
  } else {
    showToast(`Timed out ${updated.fullName}`);
  }
}

async function deleteLogEntryById(logId) {
  if (!isAdminAuthenticated) return;
  logs = logs.filter(item => String(item.id) !== String(logId));
  saveLocalState();
  renderAll();
  await deleteLogFromSupabase(logId);
  showToast('Log entry deleted.');
}

function handleQuickTimeOut() {
  const input = document.getElementById('quickTimeoutInput');
  if (!input) return;
  const query = input.value.trim().toLowerCase();
  if (!query) {
    showToast('Enter an ID or name to quick time out.');
    return;
  }

  const target = logs.find(
    item =>
      item.status === 'INSIDE' &&
      (item.personId.toLowerCase().includes(query) || item.fullName.toLowerCase().includes(query))
  );

  if (!target) {
    showToast('No matching person currently INSIDE.');
    return;
  }

  timeOutEntryById(target.id);
  input.value = '';
}

function parseQrPayload(decodedText) {
  const raw = String(decodedText || '').trim();
  if (!raw) return null;

  try {
    const parsed = JSON.parse(raw);
    if (parsed && (parsed.studentId || parsed.id)) {
      const id = String(parsed.studentId || parsed.id).trim();
      const cached = studentDirectory[id.toUpperCase()] || {};
      return {
        personId: id,
        fullName: String(parsed.fullName || parsed.name || cached.fullName || id).trim(),
        details: String(parsed.strandSection || parsed.details || cached.strandSection || '').trim(),
        parentEmail: String(parsed.parentEmail || cached.parentEmail || '').trim()
      };
    }
  } catch (err) {
  }

  const cached = studentDirectory[raw.toUpperCase()];
  return {
    personId: raw,
    fullName: cached ? cached.fullName || raw : raw,
    details: cached ? cached.strandSection || '' : '',
    parentEmail: cached ? cached.parentEmail || '' : ''
  };
}

function handleScannedQr(decodedText) {
  const nowMs = Date.now();
  if (decodedText === lastScannedCode && nowMs - lastScannedAt < 3500) {
    return;
  }
  lastScannedCode = decodedText;
  lastScannedAt = nowMs;

  const parsed = parseQrPayload(decodedText);
  if (!parsed) return;

  const currentlyInside = logs.some(
    item => item.status === 'INSIDE' && item.personId.toLowerCase() === parsed.personId.toLowerCase()
  );

  let actionType = 'IN';
  if (scanMode === 'IN') {
    actionType = 'IN';
  } else if (scanMode === 'OUT') {
    actionType = 'OUT';
  } else {
    actionType = currentlyInside ? 'OUT' : 'IN';
  }

  const scanBox = document.getElementById('lastScanBox');
  if (scanBox) {
    scanBox.textContent = `Scanned ${parsed.fullName} (${parsed.personId}) -> ${actionType}`;
  }

  processGateAction({
    role: 'Student',
    actionType,
    personId: parsed.personId,
    fullName: parsed.fullName,
    details: parsed.details,
    parentEmail: parsed.parentEmail,
    remarks: 'QR Pass Scan'
  });
}

function startCameraScanner() {
  if (!window.Html5Qrcode) {
    showToast('QR scanner library failed to load.');
    return;
  }
  if (html5QrScanner) return;

  const startBtn = document.getElementById('startScanBtn');
  const stopBtn = document.getElementById('stopScanBtn');
  html5QrScanner = new window.Html5Qrcode('qrReader');

  html5QrScanner
    .start(
      { facingMode: 'environment' },
      { fps: 10, qrbox: { width: 220, height: 220 } },
      decodedText => handleScannedQr(decodedText),
      () => {}
    )
    .then(() => {
      if (startBtn) startBtn.disabled = true;
      if (stopBtn) stopBtn.disabled = false;
    })
    .catch(err => {
      console.error('Camera start failed:', err);
      html5QrScanner = null;
      showToast('Unable to start camera. Check browser permissions or HTTPS.');
    });
}

function stopCameraScanner() {
  const startBtn = document.getElementById('startScanBtn');
  const stopBtn = document.getElementById('stopScanBtn');
  if (!html5QrScanner) {
    if (startBtn) startBtn.disabled = false;
    if (stopBtn) stopBtn.disabled = true;
    return;
  }

  html5QrScanner
    .stop()
    .then(() => html5QrScanner.clear())
    .catch(() => {})
    .finally(() => {
      html5QrScanner = null;
      if (startBtn) startBtn.disabled = false;
      if (stopBtn) stopBtn.disabled = true;
    });
}

function renderPrintablePass(record) {
  const preview = document.getElementById('printablePass');
  const printBtn = document.getElementById('printPassBtn');
  if (!preview) return;

  preview.classList.remove('empty-pass');
  preview.innerHTML = '';

  const card = document.createElement('div');
  card.className = 'pass-card';

  const school = document.createElement('div');
  school.className = 'pass-school';
  school.textContent = CAMPUS_NAME;

  const title = document.createElement('div');
  title.className = 'pass-title';
  title.textContent = 'Student Gate QR Pass';

  const qrContainer = document.createElement('div');
  qrContainer.className = 'pass-qr';

  const nameEl = document.createElement('div');
  nameEl.className = 'pass-name';
  nameEl.textContent = record.fullName;

  const idEl = document.createElement('div');
  idEl.className = 'pass-meta';
  idEl.textContent = `ID: ${record.studentId}`;

  const sectionEl = document.createElement('div');
  sectionEl.className = 'pass-meta';
  sectionEl.textContent = record.strandSection;

  card.appendChild(school);
  card.appendChild(title);
  card.appendChild(qrContainer);
  card.appendChild(nameEl);
  card.appendChild(idEl);
  card.appendChild(sectionEl);

  if (record.parentEmail) {
    const emailEl = document.createElement('div');
    emailEl.className = 'pass-meta';
    emailEl.textContent = `Guardian: ${record.parentEmail}`;
    card.appendChild(emailEl);
  }

  preview.appendChild(card);

  if (window.QRCode) {
    new window.QRCode(qrContainer, {
      text: JSON.stringify({
        studentId: record.studentId,
        fullName: record.fullName,
        strandSection: record.strandSection,
        parentEmail: record.parentEmail
      }),
      width: 156,
      height: 156
    });
  }

  if (printBtn) printBtn.disabled = false;
}

async function handleQrGenerateSubmit(e) {
  e.preventDefault();
  const studentId = document.getElementById('qrStudentId').value.trim();
  const fullName = document.getElementById('qrFullName').value.trim();
  const strandSection = document.getElementById('qrStrandSection').value.trim();
  const parentEmail = document.getElementById('qrParentEmail').value.trim();

  if (!studentId || !fullName || !strandSection) {
    showToast('Please complete all required pass fields.');
    return;
  }

  const record = { studentId, fullName, strandSection, parentEmail };
  studentDirectory[studentId.toUpperCase()] = record;
  saveLocalState();
  renderPrintablePass(record);
  await upsertStudentToSupabase(studentId, record);
  showToast(`QR Pass generated for ${fullName}`);
}

function renderRecentLogs() {
  const tbody = document.getElementById('recentLogsBody');
  const insideBadge = document.getElementById('insideCounterBadge');
  const insideCount = logs.filter(item => item.status === 'INSIDE').length;

  if (insideBadge) {
    insideBadge.textContent = `${insideCount} Inside`;
  }
  if (!tbody) return;

  const recent = logs.slice(0, 15);
  tbody.innerHTML = '';

  if (recent.length === 0) {
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.colSpan = 8;
    td.className = 'muted';
    td.textContent = 'No gate movements recorded yet.';
    tr.appendChild(td);
    tbody.appendChild(tr);
    return;
  }

  recent.forEach(item => {
    const tr = document.createElement('tr');

    const cells = [
      formatManilaTime(item.timeIn),
      item.timeOut ? formatManilaTime(item.timeOut) : '—',
      item.personId,
      item.fullName,
      item.role,
      item.details || '—'
    ];

    cells.forEach(text => {
      const td = document.createElement('td');
      td.textContent = text;
      tr.appendChild(td);
    });

    const statusTd = document.createElement('td');
    const badge = document.createElement('span');
    badge.className = `badge ${item.status === 'INSIDE' ? 'badge-inside' : 'badge-out'}`;
    badge.textContent = item.status;
    statusTd.appendChild(badge);
    tr.appendChild(statusTd);

    const actionTd = document.createElement('td');
    if (item.status === 'INSIDE') {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn-warning btn-sm';
      btn.textContent = 'Time Out';
      btn.addEventListener('click', () => timeOutEntryById(item.id));
      actionTd.appendChild(btn);
    } else {
      actionTd.textContent = 'Completed';
    }
    tr.appendChild(actionTd);

    tbody.appendChild(tr);
  });
}

function getFilteredAdminLogs() {
  const search = (document.getElementById('filterSearch')?.value || '').trim().toLowerCase();
  const role = document.getElementById('filterRole')?.value || 'ALL';
  const status = document.getElementById('filterStatus')?.value || 'ALL';
  const dateFilter = document.getElementById('filterDate')?.value || '';

  return logs.filter(item => {
    if (role !== 'ALL' && item.role !== role) return false;
    if (status !== 'ALL' && item.status !== status) return false;
    if (dateFilter && formatManilaDate(item.timeIn) !== dateFilter) return false;
    if (search) {
      const hay = `${item.personId} ${item.fullName} ${item.details} ${item.parentEmail} ${item.remarks}`.toLowerCase();
      if (!hay.includes(search)) return false;
    }
    return true;
  });
}

function renderAdminDashboard() {
  const loginView = document.getElementById('adminLoginView');
  const dashView = document.getElementById('adminDashboardView');
  if (!loginView || !dashView) return;

  if (!isAdminAuthenticated) {
    loginView.classList.remove('hidden');
    dashView.classList.add('hidden');
    return;
  }

  loginView.classList.add('hidden');
  dashView.classList.remove('hidden');

  const todayManila = formatManilaDate(new Date());
  const insideCount = logs.filter(item => item.status === 'INSIDE').length;
  const studentsToday = logs.filter(item => item.role === 'Student' && formatManilaDate(item.timeIn) === todayManila).length;
  const visitorsToday = logs.filter(item => item.role === 'Visitor' && formatManilaDate(item.timeIn) === todayManila).length;

  document.getElementById('statInside').textContent = String(insideCount);
  document.getElementById('statStudentsToday').textContent = String(studentsToday);
  document.getElementById('statVisitorsToday').textContent = String(visitorsToday);
  document.getElementById('statTotalLogs').textContent = String(logs.length);

  const tbody = document.getElementById('adminLogsBody');
  if (!tbody) return;
  const filtered = getFilteredAdminLogs();
  tbody.innerHTML = '';

  if (filtered.length === 0) {
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.colSpan = 11;
    td.className = 'muted';
    td.textContent = 'No matching logs found.';
    tr.appendChild(td);
    tbody.appendChild(tr);
    return;
  }

  filtered.forEach(item => {
    const tr = document.createElement('tr');
    const values = [
      formatManilaDate(item.timeIn),
      formatManilaTime(item.timeIn),
      item.timeOut ? formatManilaTime(item.timeOut) : '—',
      item.personId,
      item.fullName,
      item.role,
      item.details || '—',
      item.parentEmail || '—',
      item.remarks || '—'
    ];

    values.forEach(val => {
      const td = document.createElement('td');
      td.textContent = val;
      tr.appendChild(td);
    });

    const statusTd = document.createElement('td');
    const badge = document.createElement('span');
    badge.className = `badge ${item.status === 'INSIDE' ? 'badge-inside' : 'badge-out'}`;
    badge.textContent = item.status;
    statusTd.appendChild(badge);
    tr.appendChild(statusTd);

    const actionsTd = document.createElement('td');
    if (item.status === 'INSIDE') {
      const outBtn = document.createElement('button');
      outBtn.type = 'button';
      outBtn.className = 'btn btn-warning btn-sm';
      outBtn.textContent = 'Time Out';
      outBtn.addEventListener('click', () => timeOutEntryById(item.id));
      actionsTd.appendChild(outBtn);
    }

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'btn btn-danger btn-sm';
    delBtn.textContent = 'Delete';
    delBtn.style.marginLeft = '0.35rem';
    delBtn.addEventListener('click', () => deleteLogEntryById(item.id));
    actionsTd.appendChild(delBtn);

    tr.appendChild(actionsTd);
    tbody.appendChild(tr);
  });
}

function exportLogsCsv() {
  const rows = getFilteredAdminLogs();
  const headers = [
    'Date',
    'Time In',
    'Time Out',
    'ID',
    'Name',
    'Role',
    'Details',
    'Parent Email',
    'Remarks',
    'Status'
  ];

  const escapeCsv = val => `"${String(val ?? '').replace(/"/g, '""')}"`;
  const lines = [
    headers.map(escapeCsv).join(','),
    ...rows.map(item =>
      [
        formatManilaDate(item.timeIn),
        formatManilaTime(item.timeIn),
        item.timeOut ? formatManilaTime(item.timeOut) : '',
        item.personId,
        item.fullName,
        item.role,
        item.details,
        item.parentEmail,
        item.remarks,
        item.status
      ]
        .map(escapeCsv)
        .join(',')
    )
  ];

  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `AU-JRC-Gate-Logs-${formatManilaDate(new Date())}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

function renderAll() {
  renderRecentLogs();
  renderAdminDashboard();
}

function bindEvents() {
  document.querySelectorAll('.nav-tab').forEach(btn => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  document.querySelectorAll('.mode-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      scanMode = btn.dataset.mode;
      document.querySelectorAll('.mode-btn').forEach(b => b.classList.toggle('active', b === btn));
    });
  });

  document.querySelectorAll('.role-btn').forEach(btn => {
    btn.addEventListener('click', () => setRole(btn.dataset.role));
  });

  document.getElementById('personIdInput')?.addEventListener('blur', autofillStudentById);

  document.getElementById('manualGateForm')?.addEventListener('submit', async e => {
    e.preventDefault();
    const actionType = e.submitter?.value === 'OUT' ? 'OUT' : 'IN';
    const created = await processGateAction({
      role: currentRole,
      actionType,
      personId: document.getElementById('personIdInput').value,
      fullName: document.getElementById('fullNameInput').value,
      details: document.getElementById('detailsInput').value,
      parentEmail: document.getElementById('parentEmailInput').value,
      remarks: document.getElementById('remarksInput').value
    });
    if (created) {
      e.target.reset();
      setRole(currentRole);
    }
  });

  document.getElementById('quickTimeoutBtn')?.addEventListener('click', handleQuickTimeOut);
  document.getElementById('startScanBtn')?.addEventListener('click', startCameraScanner);
  document.getElementById('stopScanBtn')?.addEventListener('click', stopCameraScanner);
  document.getElementById('qrPassForm')?.addEventListener('submit', handleQrGenerateSubmit);
  document.getElementById('printPassBtn')?.addEventListener('click', () => window.print());

  document.getElementById('adminLoginForm')?.addEventListener('submit', e => {
    e.preventDefault();
    const u = document.getElementById('adminUserInput').value.trim();
    const p = document.getElementById('adminPassInput').value;
    if (u === ADMIN_CREDENTIALS.user && p === ADMIN_CREDENTIALS.pass) {
      isAdminAuthenticated = true;
      e.target.reset();
      renderAdminDashboard();
      showToast('Signed in to Admin Dashboard.');
    } else {
      showToast('Invalid admin credentials.');
    }
  });

  document.getElementById('adminLogoutBtn')?.addEventListener('click', () => {
    isAdminAuthenticated = false;
    renderAdminDashboard();
  });

  document.getElementById('exportCsvBtn')?.addEventListener('click', exportLogsCsv);

  ['filterSearch', 'filterRole', 'filterStatus', 'filterDate'].forEach(id => {
    document.getElementById(id)?.addEventListener('input', renderAdminDashboard);
    document.getElementById(id)?.addEventListener('change', renderAdminDashboard);
  });
}

async function initApp() {
  loadLocalState();
  setRole('Student');
  updateClock();
  setInterval(updateClock, 1000);
  bindEvents();
  renderAll();
  await syncFromSupabase();
  subscribeToRealtime();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initApp);
} else {
  initApp();
}