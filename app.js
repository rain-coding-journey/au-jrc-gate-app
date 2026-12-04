(() => {
  'use strict';

  const STORAGE_KEY = 'aujrc_gate_logs_v1';
  const DIRECTORY_KEY = 'aujrc_student_directory_v1';
  const ADMIN_SESSION_KEY = 'aujrc_admin_authenticated';
  const ADMIN_CREDENTIALS = { user: 'admin', pass: 'aujrc2026' };
  const CAMPUS_NAME = 'Arellano University - Jose Rizal Campus';

  const EMAILJS_CONFIG = {
    publicKey: 'YOUR_EMAILJS_PUBLIC_KEY',
    serviceId: 'service_8sqan6f',
    templateId: 'YOUR_EMAILJS_TEMPLATE_ID'
  };

  let currentRole = 'Student';
  let logs = [];
  let studentDirectory = {};
  let html5QrCode = null;
  let isScanning = false;
  let lastScannedCode = '';
  let lastScanAt = 0;

  if (window.emailjs && EMAILJS_CONFIG.publicKey && !EMAILJS_CONFIG.publicKey.startsWith('YOUR_')) {
    window.emailjs.init({ publicKey: EMAILJS_CONFIG.publicKey });
  }

  function getTodayISO() {
    const now = new Date();
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Manila',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).format(now);
  }

  function getCurrentTimeManila() {
    const now = new Date();
    return new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Manila',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true
    }).format(now);
  }

  function updateClock() {
    const now = new Date();
    const timeEl = document.getElementById('liveTime');
    const dateEl = document.getElementById('liveDate');
    if (timeEl) {
      timeEl.textContent = new Intl.DateTimeFormat('en-US', {
        timeZone: 'Asia/Manila',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: true
      }).format(now);
    }
    if (dateEl) {
      dateEl.textContent = new Intl.DateTimeFormat('en-US', {
        timeZone: 'Asia/Manila',
        weekday: 'short',
        month: 'short',
        day: '2-digit',
        year: 'numeric'
      }).format(now);
    }
  }

  function getDefaultDirectory() {
    return {
      '2025-11042': {
        studentId: '2025-11042',
        fullName: 'Armas, Russell Andrei M.',
        strandSection: 'Grade 11 - ICT 1A',
        parentEmail: ''
      },
      '2025-11089': {
        studentId: '2025-11089',
        fullName: 'Divinagracia, Baby Michal S.',
        strandSection: 'Grade 11 - ICT 1A',
        parentEmail: ''
      }
    };
  }

  function loadDirectory() {
    try {
      const saved = localStorage.getItem(DIRECTORY_KEY);
      if (saved) {
        studentDirectory = JSON.parse(saved);
      } else {
        studentDirectory = getDefaultDirectory();
        saveDirectory();
      }
    } catch (err) {
      console.error('Failed to load directory:', err);
      studentDirectory = getDefaultDirectory();
    }
  }

  function saveDirectory() {
    localStorage.setItem(DIRECTORY_KEY, JSON.stringify(studentDirectory));
  }

  function upsertStudentRecord(record) {
    if (!record || !record.studentId) return;
    const key = record.studentId.trim().toUpperCase();
    const existing = studentDirectory[key] || {};
    studentDirectory[key] = {
      studentId: key,
      fullName: record.fullName ? record.fullName.trim() : (existing.fullName || ''),
      strandSection: record.strandSection ? record.strandSection.trim() : (existing.strandSection || ''),
      parentEmail: record.parentEmail ? record.parentEmail.trim() : (existing.parentEmail || '')
    };
    saveDirectory();
  }

  function createSeedLogs() {
    const today = getTodayISO();
    return [
      {
        id: crypto.randomUUID(),
        date: today,
        personId: '2025-11042',
        fullName: 'Armas, Russell Andrei M.',
        role: 'Student',
        details: 'Grade 11 - ICT 1A',
        parentEmail: '',
        timeIn: '07:14:22 AM',
        timeOut: null,
        status: 'INSIDE',
        remarks: 'Regular Entry'
      },
      {
        id: crypto.randomUUID(),
        date: today,
        personId: '2025-11089',
        fullName: 'Divinagracia, Baby Michal S.',
        role: 'Student',
        details: 'Grade 11 - ICT 1A',
        parentEmail: '',
        timeIn: '07:18:05 AM',
        timeOut: null,
        status: 'INSIDE',
        remarks: ''
      },
      {
        id: crypto.randomUUID(),
        date: today,
        personId: 'FAC-0412',
        fullName: 'Dela Cruz, Roberto P.',
        role: 'Faculty/Staff',
        details: 'SHS Computer Laboratory',
        parentEmail: '',
        timeIn: '06:55:10 AM',
        timeOut: null,
        status: 'INSIDE',
        remarks: ''
      },
      {
        id: crypto.randomUUID(),
        date: today,
        personId: 'VIS-001',
        fullName: 'Santos, Elena M.',
        role: 'Visitor',
        details: 'Registrar Inquiry (Registrar Office)',
        parentEmail: '',
        timeIn: '09:10:44 AM',
        timeOut: '10:05:19 AM',
        status: 'OUT',
        remarks: 'Visitor Pass #01 returned'
      }
    ];
  }

  function loadLogs() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        logs = JSON.parse(saved);
      } else {
        logs = createSeedLogs();
        saveLogs();
      }
    } catch (err) {
      console.error('Failed to load gate logs:', err);
      logs = createSeedLogs();
    }
  }

  function saveLogs() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(logs));
  }

  let toastTimer = null;
  function showToast(message) {
    const toast = document.getElementById('toast');
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.classList.remove('show');
    }, 3400);
  }

  function escapeHTML(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  async function sendParentNotification({ entry, actionType, timestamp }) {
    if (entry.role !== 'Student') return;
    const recipient = (entry.parentEmail || '').trim();
    if (!recipient) return;

    if (
      !window.emailjs ||
      !EMAILJS_CONFIG.publicKey ||
      EMAILJS_CONFIG.publicKey.startsWith('YOUR_') ||
      !EMAILJS_CONFIG.templateId ||
      EMAILJS_CONFIG.templateId.startsWith('YOUR_')
    ) {
      showToast('Parent email saved; configure EmailJS keys in app.js to send live emails.');
      return;
    }

    const actionLabel = actionType === 'IN' ? 'ENTERED CAMPUS (TIME IN)' : 'EXITED CAMPUS (TIME OUT)';
    const templateParams = {
      to_email: recipient,
      student_name: entry.fullName,
      student_id: entry.personId,
      strand_section: entry.details || 'Student',
      action_label: actionLabel,
      log_date: getTodayISO(),
      log_time: timestamp,
      campus_name: CAMPUS_NAME
    };

    try {
      await window.emailjs.send(EMAILJS_CONFIG.serviceId, EMAILJS_CONFIG.templateId, templateParams);
      showToast(`Parent notified (${recipient}) for ${entry.fullName}.`);
    } catch (err) {
      console.error('EmailJS send failed:', err);
      showToast('Log saved, but parent email failed to send.');
    }
  }

  function switchView(viewName) {
    const tabTerminal = document.getElementById('tabTerminal');
    const tabQrGen = document.getElementById('tabQrGen');
    const tabAdmin = document.getElementById('tabAdmin');
    const terminalView = document.getElementById('terminalView');
    const qrGenView = document.getElementById('qrGenView');
    const adminView = document.getElementById('adminView');

    tabTerminal.classList.toggle('active', viewName === 'terminal');
    tabQrGen.classList.toggle('active', viewName === 'qrgen');
    tabAdmin.classList.toggle('active', viewName === 'admin');

    terminalView.classList.toggle('active', viewName === 'terminal');
    qrGenView.classList.toggle('active', viewName === 'qrgen');
    adminView.classList.toggle('active', viewName === 'admin');

    if (viewName !== 'terminal' && isScanning) {
      stopCameraScanner();
    }

    if (viewName === 'terminal') {
      renderRecentFeed();
    } else if (viewName === 'admin') {
      checkAdminAuth();
    }
  }

  function applyRoleUI(role) {
    currentRole = role;
    document.querySelectorAll('.role-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.role === role);
    });

    const idLabel = document.getElementById('idLabel');
    const personIdInput = document.getElementById('personId');
    const studentField = document.getElementById('studentField');
    const parentEmailField = document.getElementById('parentEmailField');
    const facultyField = document.getElementById('facultyField');
    const visitorField = document.getElementById('visitorField');

    if (role === 'Student') {
      idLabel.textContent = 'Student ID Number *';
      personIdInput.placeholder = 'e.g., 2025-11042';
      studentField.classList.remove('hidden');
      parentEmailField.classList.remove('hidden');
      facultyField.classList.add('hidden');
      visitorField.classList.add('hidden');
    } else if (role === 'Faculty/Staff') {
      idLabel.textContent = 'Employee ID Number *';
      personIdInput.placeholder = 'e.g., FAC-0412';
      studentField.classList.add('hidden');
      parentEmailField.classList.add('hidden');
      facultyField.classList.remove('hidden');
      visitorField.classList.add('hidden');
    } else {
      idLabel.textContent = 'Visitor Pass / Valid ID # *';
      personIdInput.placeholder = 'e.g., VIS-002';
      studentField.classList.add('hidden');
      parentEmailField.classList.add('hidden');
      facultyField.classList.add('hidden');
      visitorField.classList.remove('hidden');
    }
  }

  function autofillFromDirectory() {
    if (currentRole !== 'Student') return;
    const rawId = document.getElementById('personId').value.trim().toUpperCase();
    const record = studentDirectory[rawId];
    if (!record) return;

    const fullNameEl = document.getElementById('fullName');
    const strandEl = document.getElementById('strandSection');
    const emailEl = document.getElementById('parentEmail');

    if (record.fullName && !fullNameEl.value.trim()) fullNameEl.value = record.fullName;
    if (record.strandSection && !strandEl.value.trim()) strandEl.value = record.strandSection;
    if (record.parentEmail && !emailEl.value.trim()) emailEl.value = record.parentEmail;
  }

  function processGateAction({
    role,
    actionType,
    personId,
    fullName,
    details,
    parentEmail,
    remarks
  }) {
    const cleanId = personId.trim().toUpperCase();
    const cleanName = fullName.trim();
    const cleanDetails = (details || '').trim();
    const cleanEmail = (parentEmail || '').trim();
    const cleanRemarks = (remarks || '').trim();
    const today = getTodayISO();
    const nowTime = getCurrentTimeManila();

    if (!cleanId || !cleanName) {
      showToast('Please enter both ID and Full Name.');
      return null;
    }

    if (role === 'Student') {
      upsertStudentRecord({
        studentId: cleanId,
        fullName: cleanName,
        strandSection: cleanDetails,
        parentEmail: cleanEmail
      });
    }

    if (actionType === 'OUT') {
      const openEntry = logs.find(
        (item) =>
          item.status === 'INSIDE' &&
          (item.personId.toUpperCase() === cleanId ||
            item.fullName.toLowerCase() === cleanName.toLowerCase())
      );

      if (openEntry) {
        openEntry.timeOut = nowTime;
        openEntry.status = 'OUT';
        if (cleanEmail && !openEntry.parentEmail) openEntry.parentEmail = cleanEmail;
        if (cleanRemarks) {
          openEntry.remarks = openEntry.remarks
            ? `${openEntry.remarks} | ${cleanRemarks}`
            : cleanRemarks;
        }
        saveLogs();
        renderAll();
        showToast(`Checked OUT: ${openEntry.fullName} at ${nowTime}`);
        sendParentNotification({ entry: openEntry, actionType: 'OUT', timestamp: nowTime });
        return openEntry;
      }
    }

    const resolvedDetails =
      cleanDetails || (role === 'Student' ? 'Student' : role === 'Faculty/Staff' ? 'Faculty/Staff' : 'General Visit');

    const newEntry = {
      id: crypto.randomUUID(),
      date: today,
      personId: cleanId,
      fullName: cleanName,
      role,
      details: resolvedDetails,
      parentEmail: cleanEmail,
      timeIn: actionType === 'IN' ? nowTime : nowTime,
      timeOut: actionType === 'OUT' ? nowTime : null,
      status: actionType === 'IN' ? 'INSIDE' : 'OUT',
      remarks: cleanRemarks
    };

    logs.unshift(newEntry);
    saveLogs();
    renderAll();

    if (actionType === 'IN') {
      showToast(`Checked IN: ${newEntry.fullName} (${newEntry.personId})`);
      sendParentNotification({ entry: newEntry, actionType: 'IN', timestamp: nowTime });
    } else {
      showToast(`Logged OUT: ${newEntry.fullName} (${newEntry.personId})`);
      sendParentNotification({ entry: newEntry, actionType: 'OUT', timestamp: nowTime });
    }

    return newEntry;
  }

  function handleGateFormSubmit(e) {
    e.preventDefault();
    const actionType = document.getElementById('actionType').value;
    const personId = document.getElementById('personId').value;
    const fullName = document.getElementById('fullName').value;
    const parentEmail = document.getElementById('parentEmail').value;
    const remarks = document.getElementById('remarks').value;

    let details = '';
    if (currentRole === 'Student') {
      details = document.getElementById('strandSection').value;
    } else if (currentRole === 'Faculty/Staff') {
      details = document.getElementById('department').value;
    } else {
      const purpose = document.getElementById('visitPurpose').value.trim() || 'General Visit';
      details = purpose;
    }

    const created = processGateAction({
      role: currentRole,
      actionType,
      personId,
      fullName,
      details,
      parentEmail,
      remarks
    });

    if (created) {
      document.getElementById('gateForm').reset();
      applyRoleUI(currentRole);
    }
  }

  function handleExpressCheckout() {
    const inputEl = document.getElementById('quickOutInput');
    const query = inputEl.value.trim().toLowerCase();
    if (!query) {
      showToast('Enter an ID or name first.');
      return;
    }

    const match = logs.find(
      (item) =>
        item.status === 'INSIDE' &&
        (item.personId.toLowerCase() === query || item.fullName.toLowerCase().includes(query))
    );

    if (!match) {
      showToast('No active INSIDE record matched that ID or name.');
      return;
    }

    checkoutById(match.id);
    inputEl.value = '';
  }

  function checkoutById(logId) {
    const record = logs.find((item) => item.id === logId);
    if (!record || record.status === 'OUT') return;
    const nowTime = getCurrentTimeManila();
    record.timeOut = nowTime;
    record.status = 'OUT';
    saveLogs();
    renderAll();
    showToast(`Checked OUT: ${record.fullName} at ${nowTime}`);
    sendParentNotification({ entry: record, actionType: 'OUT', timestamp: nowTime });
  }

  function deleteLogById(logId) {
    logs = logs.filter((item) => item.id !== logId);
    saveLogs();
    renderAll();
    showToast('Gate log entry deleted.');
  }

  function parseQrPayload(decodedText) {
    const text = (decodedText || '').trim();
    if (!text) return null;

    try {
      const parsed = JSON.parse(text);
      if (parsed && (parsed.studentId || parsed.id)) {
        return {
          studentId: String(parsed.studentId || parsed.id).trim().toUpperCase(),
          fullName: String(parsed.fullName || parsed.name || '').trim(),
          strandSection: String(parsed.strandSection || parsed.section || '').trim(),
          parentEmail: String(parsed.parentEmail || parsed.email || '').trim()
        };
      }
    } catch (_) {
      // Plain text ID fallback
    }

    const upperId = text.toUpperCase();
    const dirMatch = studentDirectory[upperId];
    if (dirMatch) {
      return { ...dirMatch };
    }

    return {
      studentId: upperId,
      fullName: '',
      strandSection: '',
      parentEmail: ''
    };
  }

  function handleScannedQr(decodedText) {
    const now = Date.now();
    if (decodedText === lastScannedCode && now - lastScanAt < 3500) {
      return;
    }
    lastScannedCode = decodedText;
    lastScanAt = now;

    const payload = parseQrPayload(decodedText);
    if (!payload || !payload.studentId) {
      showToast('Unrecognized QR pass content.');
      return;
    }

    const cached = studentDirectory[payload.studentId] || {};
    const studentId = payload.studentId;
    const fullName = payload.fullName || cached.fullName || `Student ${studentId}`;
    const strandSection = payload.strandSection || cached.strandSection || 'Student';
    const parentEmail = payload.parentEmail || cached.parentEmail || '';

    const isCurrentlyInside = logs.some(
      (item) => item.status === 'INSIDE' && item.personId.toUpperCase() === studentId
    );

    const mode = document.getElementById('scanActionType').value;
    const resolvedAction =
      mode === 'AUTO' ? (isCurrentlyInside ? 'OUT' : 'IN') : mode;

    const entry = processGateAction({
      role: 'Student',
      actionType: resolvedAction,
      personId: studentId,
      fullName,
      details: strandSection,
      parentEmail,
      remarks: 'QR Pass Scan'
    });

    const scanBox = document.getElementById('lastScanBox');
    if (entry && scanBox) {
      scanBox.classList.remove('hidden');
      scanBox.innerHTML = `<strong>${escapeHTML(resolvedAction === 'IN' ? 'TIME IN' : 'TIME OUT')}</strong> &mdash; ${escapeHTML(entry.fullName)} (${escapeHTML(entry.personId)})<br /><span>${escapeHTML(entry.details)} &bull; ${escapeHTML(resolvedAction === 'IN' ? entry.timeIn : entry.timeOut)}</span>`;
    }
  }

  async function startCameraScanner() {
    if (!window.Html5Qrcode) {
      showToast('QR scanner library failed to load. Check internet connection.');
      return;
    }
    if (isScanning) return;

    const statusEl = document.getElementById('scannerStatus');
    const startBtn = document.getElementById('btnStartScan');
    const stopBtn = document.getElementById('btnStopScan');

    try {
      if (!html5QrCode) {
        html5QrCode = new window.Html5Qrcode('qrReader');
      }
      await html5QrCode.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 220, height: 220 } },
        (decodedText) => handleScannedQr(decodedText),
        () => {}
      );
      isScanning = true;
      statusEl.textContent = 'Scanning';
      statusEl.classList.remove('pill-muted');
      startBtn.disabled = true;
      stopBtn.disabled = false;
      showToast('Camera QR scanner active.');
    } catch (err) {
      console.error('Camera start failed:', err);
      showToast('Could not start camera. Allow camera permission or use HTTPS/localhost.');
    }
  }

  async function stopCameraScanner() {
    const statusEl = document.getElementById('scannerStatus');
    const startBtn = document.getElementById('btnStartScan');
    const stopBtn = document.getElementById('btnStopScan');

    if (html5QrCode && isScanning) {
      try {
        await html5QrCode.stop();
        await html5QrCode.clear();
      } catch (err) {
        console.error('Camera stop failed:', err);
      }
    }
    isScanning = false;
    if (statusEl) {
      statusEl.textContent = 'Idle';
      statusEl.classList.add('pill-muted');
    }
    if (startBtn) startBtn.disabled = false;
    if (stopBtn) stopBtn.disabled = true;
  }

  function handleQrGenerateSubmit(e) {
    e.preventDefault();
    const studentId = document.getElementById('qrStudentId').value.trim().toUpperCase();
    const fullName = document.getElementById('qrFullName').value.trim();
    const strandSection = document.getElementById('qrStrandSection').value.trim();
    const parentEmail = document.getElementById('qrParentEmail').value.trim();

    if (!studentId || !fullName || !strandSection || !parentEmail) {
      showToast('Please complete all required student QR pass fields.');
      return;
    }

    if (!window.QRCode) {
      showToast('QR code generator library failed to load. Check internet connection.');
      return;
    }

    upsertStudentRecord({ studentId, fullName, strandSection, parentEmail });

    const qrData = JSON.stringify({
      type: 'AUJRC_PASS',
      studentId,
      fullName,
      strandSection,
      parentEmail
    });

    const qrBox = document.getElementById('qrCodeBox');
    qrBox.innerHTML = '';
    new window.QRCode(qrBox, {
      text: qrData,
      width: 184,
      height: 184,
      correctLevel: window.QRCode.CorrectLevel.M
    });

    document.getElementById('passIdBadge').textContent = studentId;
    document.getElementById('passNameText').textContent = fullName;
    document.getElementById('passSectionText').textContent = strandSection;
    document.getElementById('passEmailText').textContent = `Parent Alert: ${parentEmail}`;
    document.getElementById('btnPrintPass').disabled = false;

    showToast(`QR Pass generated for ${fullName}.`);
  }

  function renderRecentFeed() {
    const feedEl = document.getElementById('recentFeed');
    const insideCount = logs.filter((item) => item.status === 'INSIDE').length;
    const pillEl = document.getElementById('insideCountPill');
    if (pillEl) pillEl.textContent = `${insideCount} Inside`;

    const recent = logs.slice(0, 10);
    if (!feedEl) return;

    if (recent.length === 0) {
      feedEl.innerHTML = '<p class="hint">No gate logs recorded yet.</p>';
      return;
    }

    feedEl.innerHTML = recent
      .map((item) => {
        const isInside = item.status === 'INSIDE';
        return `
          <div class="feed-item">
            <div>
              <div class="feed-name">${escapeHTML(item.fullName)} <span class="badge ${isInside ? 'badge-in' : 'badge-out'}">${escapeHTML(item.status)}</span></div>
              <div class="feed-meta">${escapeHTML(item.personId)} &bull; ${escapeHTML(item.role)} &bull; ${escapeHTML(item.details)}</div>
              <div class="feed-meta">In: ${escapeHTML(item.timeIn)}${item.timeOut ? ` &bull; Out: ${escapeHTML(item.timeOut)}` : ''}</div>
            </div>
            ${isInside ? `<button type="button" class="btn-secondary btn-sm" data-checkout="${escapeHTML(item.id)}">Time Out</button>` : ''}
          </div>
        `;
      })
      .join('');

    feedEl.querySelectorAll('[data-checkout]').forEach((btn) => {
      btn.addEventListener('click', () => checkoutById(btn.dataset.checkout));
    });
  }

  function checkAdminAuth() {
    const isAuth = sessionStorage.getItem(ADMIN_SESSION_KEY) === 'true';
    const loginCard = document.getElementById('adminLoginCard');
    const dashboard = document.getElementById('adminDashboard');
    if (isAuth) {
      loginCard.classList.add('hidden');
      dashboard.classList.remove('hidden');
      renderAdminDashboard();
    } else {
      loginCard.classList.remove('hidden');
      dashboard.classList.add('hidden');
    }
  }

  function getFilteredLogs() {
    const query = (document.getElementById('filterSearch')?.value || '').trim().toLowerCase();
    const role = document.getElementById('filterRole')?.value || 'ALL';
    const status = document.getElementById('filterStatus')?.value || 'ALL';
    const dateVal = document.getElementById('filterDate')?.value || '';

    return logs.filter((item) => {
      const matchesQuery =
        !query ||
        item.personId.toLowerCase().includes(query) ||
        item.fullName.toLowerCase().includes(query) ||
        (item.details && item.details.toLowerCase().includes(query)) ||
        (item.remarks && item.remarks.toLowerCase().includes(query));
      const matchesRole = role === 'ALL' || item.role === role;
      const matchesStatus = status === 'ALL' || item.status === status;
      const matchesDate = !dateVal || item.date === dateVal;
      return matchesQuery && matchesRole && matchesStatus && matchesDate;
    });
  }

  function renderAdminDashboard() {
    const today = getTodayISO();
    const insideCount = logs.filter((item) => item.status === 'INSIDE').length;
    const studentsToday = logs.filter((item) => item.date === today && item.role === 'Student').length;
    const visitorsToday = logs.filter((item) => item.date === today && item.role === 'Visitor').length;

    document.getElementById('statInside').textContent = String(insideCount);
    document.getElementById('statStudents').textContent = String(studentsToday);
    document.getElementById('statVisitors').textContent = String(visitorsToday);
    document.getElementById('statTotal').textContent = String(logs.length);

    const tbody = document.getElementById('adminTableBody');
    const filtered = getFilteredLogs();

    if (filtered.length === 0) {
      tbody.innerHTML = '<tr><td colspan="10">No matching gate log records found.</td></tr>';
      return;
    }

    tbody.innerHTML = filtered
      .map((item) => {
        const isInside = item.status === 'INSIDE';
        return `
          <tr>
            <td>${escapeHTML(item.date)}</td>
            <td>${escapeHTML(item.personId)}</td>
            <td>${escapeHTML(item.fullName)}</td>
            <td>${escapeHTML(item.role)}</td>
            <td>${escapeHTML(item.details)}</td>
            <td>${escapeHTML(item.timeIn)}</td>
            <td>${escapeHTML(item.timeOut || '---')}</td>
            <td><span class="badge ${isInside ? 'badge-in' : 'badge-out'}">${isInside ? 'INSIDE CAMPUS' : 'CHECKED OUT'}</span></td>
            <td>${escapeHTML(item.remarks || '')}</td>
            <td>
              ${isInside ? `<button type="button" class="btn-secondary btn-sm" data-table-out="${escapeHTML(item.id)}">Time Out</button> ` : ''}
              <button type="button" class="btn-danger btn-sm" data-table-del="${escapeHTML(item.id)}">Delete</button>
            </td>
          </tr>
        `;
      })
      .join('');

    tbody.querySelectorAll('[data-table-out]').forEach((btn) => {
      btn.addEventListener('click', () => checkoutById(btn.dataset.tableOut));
    });

    tbody.querySelectorAll('[data-table-del]').forEach((btn) => {
      btn.addEventListener('click', () => deleteLogById(btn.dataset.tableDel));
    });
  }

  function exportFilteredCsv() {
    const rows = getFilteredLogs();
    if (rows.length === 0) {
      showToast('No logs available to export.');
      return;
    }

    const headers = ['Date', 'ID', 'Name', 'Role', 'Details', 'Parent Email', 'Time In', 'Time Out', 'Status', 'Remarks'];
    const csvLines = [
      headers.join(','),
      ...rows.map((r) =>
        [
          r.date,
          r.personId,
          r.fullName,
          r.role,
          r.details,
          r.parentEmail || '',
          r.timeIn,
          r.timeOut || '',
          r.status,
          r.remarks || ''
        ]
          .map((val) => `"${String(val ?? '').replace(/"/g, '""')}"`)
          .join(',')
      )
    ];

    const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `AU-JRC-Gate-Logs-${getTodayISO()}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast(`Exported ${rows.length} log(s) to CSV.`);
  }

  function renderAll() {
    renderRecentFeed();
    if (sessionStorage.getItem(ADMIN_SESSION_KEY) === 'true') {
      renderAdminDashboard();
    }
  }

  document.getElementById('tabTerminal').addEventListener('click', () => switchView('terminal'));
  document.getElementById('tabQrGen').addEventListener('click', () => switchView('qrgen'));
  document.getElementById('tabAdmin').addEventListener('click', () => switchView('admin'));

  document.querySelectorAll('.role-btn').forEach((btn) => {
    btn.addEventListener('click', () => applyRoleUI(btn.dataset.role));
  });

  document.getElementById('personId').addEventListener('blur', autofillFromDirectory);
  document.getElementById('gateForm').addEventListener('submit', handleGateFormSubmit);
  document.getElementById('quickOutBtn').addEventListener('click', handleExpressCheckout);
  document.getElementById('quickOutInput').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleExpressCheckout();
    }
  });

  document.getElementById('btnStartScan').addEventListener('click', startCameraScanner);
  document.getElementById('btnStopScan').addEventListener('click', stopCameraScanner);

  document.getElementById('qrGenForm').addEventListener('submit', handleQrGenerateSubmit);
  document.getElementById('btnPrintPass').addEventListener('click', () => window.print());

  document.getElementById('adminLoginForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const user = document.getElementById('adminUser').value.trim();
    const pass = document.getElementById('adminPass').value;
    const errEl = document.getElementById('adminLoginError');
    if (user === ADMIN_CREDENTIALS.user && pass === ADMIN_CREDENTIALS.pass) {
      sessionStorage.setItem(ADMIN_SESSION_KEY, 'true');
      errEl.classList.add('hidden');
      document.getElementById('adminLoginForm').reset();
      checkAdminAuth();
      showToast('Admin Panel unlocked.');
    } else {
      errEl.classList.remove('hidden');
    }
  });

  document.getElementById('adminLogoutBtn').addEventListener('click', () => {
    sessionStorage.removeItem(ADMIN_SESSION_KEY);
    checkAdminAuth();
    showToast('Admin Panel locked.');
  });

  document.getElementById('btnSeedDemo').addEventListener('click', () => {
    logs = createSeedLogs();
    saveLogs();
    renderAll();
    showToast('Demo gate logs restored.');
  });

  document.getElementById('btnExportCsv').addEventListener('click', exportFilteredCsv);

  ['filterSearch', 'filterRole', 'filterStatus', 'filterDate'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) {
      el.addEventListener('input', renderAdminDashboard);
      el.addEventListener('change', renderAdminDashboard);
    }
  });

  document.getElementById('btnClearFilters').addEventListener('click', () => {
    document.getElementById('filterSearch').value = '';
    document.getElementById('filterRole').value = 'ALL';
    document.getElementById('filterStatus').value = 'ALL';
    document.getElementById('filterDate').value = '';
    renderAdminDashboard();
  });

  loadDirectory();
  loadLogs();
  applyRoleUI('Student');
  updateClock();
  renderAll();
  setInterval(updateClock, 1000);
})();