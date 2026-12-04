(() => {
  'use strict';

  const STORAGE_KEY = 'aujrc_gate_logs_v1';
  const STUDENT_DIRECTORY_KEY = 'aujrc_student_directory_v1';
  const ADMIN_SESSION_KEY = 'aujrc_admin_authenticated';
  const ADMIN_CREDENTIALS = { user: 'admin', pass: 'aujrc2026' };

  const EMAILJS_CONFIG = {
    publicKey: 'mCxT33DoaVtGpxTMe',
    serviceId: 'service_8sqan6f',
    templateId: 'template_6uxm9cn'
  };

  if (window.emailjs && EMAILJS_CONFIG.publicKey !== 'YOUR_PUBLIC_KEY') {
    emailjs.init({ publicKey: EMAILJS_CONFIG.publicKey });
  }

  let currentRole = 'Student';
  let logs = [];
  let studentDirectory = {};

  function getTodayISO() {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Manila',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).format(new Date());
  }

  function getCurrentTimeManila() {
    return new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Manila',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true
    }).format(new Date());
  }

  function updateClock() {
    const now = new Date();
    document.getElementById('liveTime').textContent = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Manila',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true
    }).format(now);

    document.getElementById('liveDate').textContent = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Manila',
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    }).format(now);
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
        parentEmail: 'parent.armas@example.com',
        emailStatus: 'Sent',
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
        parentEmail: 'parent.divinagracia@example.com',
        emailStatus: 'Sent',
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
        emailStatus: 'N/A',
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
        emailStatus: 'N/A',
        timeIn: '09:10:44 AM',
        timeOut: '10:05:19 AM',
        status: 'OUT',
        remarks: 'Visitor Pass #01 returned'
      }
    ];
  }

  function loadStorage() {
    try {
      const savedLogs = localStorage.getItem(STORAGE_KEY);
      logs = savedLogs ? JSON.parse(savedLogs) : createSeedLogs();
      if (!savedLogs) saveLogs();

      const savedDir = localStorage.getItem(STUDENT_DIRECTORY_KEY);
      studentDirectory = savedDir
        ? JSON.parse(savedDir)
        : {
            '2025-11042': {
              fullName: 'Armas, Russell Andrei M.',
              strandSection: 'Grade 11 - ICT 1A',
              parentEmail: 'parent.armas@example.com'
            },
            '2025-11089': {
              fullName: 'Divinagracia, Baby Michal S.',
              strandSection: 'Grade 11 - ICT 1A',
              parentEmail: 'parent.divinagracia@example.com'
            }
          };
      if (!savedDir) saveDirectory();
    } catch (err) {
      logs = createSeedLogs();
    }
  }

  function saveLogs() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(logs));
  }

  function saveDirectory() {
    localStorage.setItem(STUDENT_DIRECTORY_KEY, JSON.stringify(studentDirectory));
  }

  async function sendParentNotification(entry, actionLabel, logTime) {
    if (!entry.parentEmail) return 'No Email';

    if (!window.emailjs || EMAILJS_CONFIG.publicKey === 'YOUR_PUBLIC_KEY') {
      return 'Simulated Sent';
    }

    try {
      await emailjs.send(EMAILJS_CONFIG.serviceId, EMAILJS_CONFIG.templateId, {
        to_email: entry.parentEmail,
        student_name: entry.fullName,
        student_id: entry.personId,
        strand_section: entry.details,
        action_label: actionLabel,
        log_time: logTime,
        log_date: entry.date,
        campus_name: 'Arellano University - Jose Rizal Campus'
      });
      return 'Sent';
    } catch (error) {
      return 'Failed';
    }
  }

  let toastTimer;
  function showToast(message) {
    const toast = document.getElementById('toast');
    toast.textContent = message;
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.classList.remove('show');
    }, 3400);
  }

  const tabTerminal = document.getElementById('tabTerminal');
  const tabAdmin = document.getElementById('tabAdmin');
  const viewTerminal = document.getElementById('viewTerminal');
  const viewAdmin = document.getElementById('viewAdmin');

  function switchView(viewName) {
    if (viewName === 'terminal') {
      tabTerminal.classList.add('active');
      tabAdmin.classList.remove('active');
      viewTerminal.classList.add('active');
      viewAdmin.classList.remove('active');
      renderRecentFeed();
    } else {
      tabAdmin.classList.add('active');
      tabTerminal.classList.remove('active');
      viewAdmin.classList.add('active');
      viewTerminal.classList.remove('active');
      checkAdminAuth();
    }
  }

  tabTerminal.addEventListener('click', () => switchView('terminal'));
  tabAdmin.addEventListener('click', () => switchView('admin'));

  const roleButtons = document.querySelectorAll('.role-btn');
  const idLabel = document.getElementById('idLabel');
  const personIdInput = document.getElementById('personId');
  const fieldStudent = document.getElementById('fieldStudent');
  const fieldFaculty = document.getElementById('fieldFaculty');
  const fieldVisitor = document.getElementById('fieldVisitor');

  roleButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      roleButtons.forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      currentRole = btn.dataset.role;

      fieldStudent.classList.add('hidden');
      fieldFaculty.classList.add('hidden');
      fieldVisitor.classList.add('hidden');

      if (currentRole === 'Student') {
        idLabel.textContent = 'Student ID Number *';
        personIdInput.placeholder = 'e.g., 2025-11042';
        fieldStudent.classList.remove('hidden');
      } else if (currentRole === 'Faculty/Staff') {
        idLabel.textContent = 'Employee ID Number *';
        personIdInput.placeholder = 'e.g., FAC-0412';
        fieldFaculty.classList.remove('hidden');
      } else {
        idLabel.textContent = 'Visitor Pass / Valid ID # *';
        personIdInput.placeholder = 'e.g., VIS-002';
        fieldVisitor.classList.remove('hidden');
      }
    });
  });

  personIdInput.addEventListener('blur', () => {
    if (currentRole !== 'Student') return;
    const idVal = personIdInput.value.trim().toUpperCase();
    const record = studentDirectory[idVal];
    if (record) {
      const nameInput = document.getElementById('fullName');
      const sectionInput = document.getElementById('strandSection');
      const emailInput = document.getElementById('parentEmail');

      if (!nameInput.value) nameInput.value = record.fullName;
      if (!sectionInput.value) sectionInput.value = record.strandSection;
      if (!emailInput.value) emailInput.value = record.parentEmail;
    }
  });

  const gateForm = document.getElementById('gateForm');

  gateForm.addEventListener('submit', async (e) => {
    e.preventDefault();

    const personId = document.getElementById('personId').value.trim().toUpperCase();
    const actionType = document.getElementById('actionType').value;
    const fullName = document.getElementById('fullName').value.trim();
    const remarks = document.getElementById('remarks').value.trim();
    const parentEmail = document.getElementById('parentEmail').value.trim();
    const shouldNotify = document.getElementById('notifyParent').checked;
    const today = getTodayISO();
    const nowTime = getCurrentTimeManila();

    if (!personId || !fullName) return;

    if (currentRole === 'Student') {
      const strandSection = document.getElementById('strandSection').value.trim() || 'Student';
      studentDirectory[personId] = {
        fullName,
        strandSection,
        parentEmail: parentEmail || (studentDirectory[personId]?.parentEmail || '')
      };
      saveDirectory();
    }

    if (actionType === 'OUT') {
      const openEntry = logs.find(
        (item) =>
          item.status === 'INSIDE' &&
          (item.personId.toLowerCase() === personId.toLowerCase() ||
            item.fullName.toLowerCase() === fullName.toLowerCase())
      );

      if (openEntry) {
        openEntry.timeOut = nowTime;
        openEntry.status = 'OUT';
        if (remarks) {
          openEntry.remarks = openEntry.remarks ? `${openEntry.remarks} | ${remarks}` : remarks;
        }

        if (openEntry.role === 'Student' && shouldNotify && openEntry.parentEmail) {
          const emailRes = await sendParentNotification(openEntry, 'DEPARTED CAMPUS', nowTime);
          openEntry.emailStatus = `${openEntry.emailStatus} / Out: ${emailRes}`;
        }

        saveLogs();
        gateForm.reset();
        document.getElementById('notifyParent').checked = true;
        renderAll();
        showToast(`Checked OUT: ${openEntry.fullName} at ${nowTime}`);
        return;
      }
    }

    let details = '';
    if (currentRole === 'Student') {
      details = document.getElementById('strandSection').value.trim() || 'Student';
    } else if (currentRole === 'Faculty/Staff') {
      details = document.getElementById('department').value.trim() || 'Faculty/Staff';
    } else {
      const purpose = document.getElementById('visitPurpose').value.trim() || 'General Visit';
      const target = document.getElementById('personToVisit').value.trim();
      details = target ? `${purpose} (${target})` : purpose;
    }

    const resolvedEmail = currentRole === 'Student'
      ? (parentEmail || studentDirectory[personId]?.parentEmail || '')
      : '';

    const newEntry = {
      id: crypto.randomUUID(),
      date: today,
      personId,
      fullName,
      role: currentRole,
      details,
      parentEmail: resolvedEmail,
      emailStatus: currentRole === 'Student' ? 'Pending' : 'N/A',
      timeIn: actionType === 'IN' ? nowTime : '-',
      timeOut: actionType === 'OUT' ? nowTime : null,
      status: actionType === 'IN' ? 'INSIDE' : 'OUT',
      remarks
    };

    if (currentRole === 'Student') {
      if (shouldNotify && resolvedEmail) {
        const label = actionType === 'IN' ? 'ARRIVED AT SCHOOL' : 'LEFT SCHOOL';
        newEntry.emailStatus = await sendParentNotification(newEntry, label, nowTime);
      } else {
        newEntry.emailStatus = resolvedEmail ? 'Skipped' : 'No Email';
      }
    }

    logs.unshift(newEntry);
    saveLogs();
    gateForm.reset();
    document.getElementById('notifyParent').checked = true;
    renderAll();

    const alertNote =
      newEntry.emailStatus === 'Sent' || newEntry.emailStatus === 'Simulated Sent'
        ? ` | Parent notified (${resolvedEmail})`
        : '';
    showToast(
      actionType === 'IN'
        ? `Checked IN: ${fullName} (${personId})${alertNote}`
        : `Logged EXIT: ${fullName} (${personId})${alertNote}`
    );
  });

  const quickOutInput = document.getElementById('quickOutInput');
  const quickOutBtn = document.getElementById('quickOutBtn');

  function handleExpressCheckout() {
    const query = quickOutInput.value.trim().toLowerCase();
    if (!query) {
      showToast('Enter an ID number or name first.');
      return;
    }

    const match = logs.find(
      (item) =>
        item.status === 'INSIDE' &&
        (item.personId.toLowerCase() === query || item.fullName.toLowerCase().includes(query))
    );

    if (!match) {
      showToast('No active "INSIDE" record matched that ID or name.');
      return;
    }

    checkoutById(match.id);
    quickOutInput.value = '';
  }

  quickOutBtn.addEventListener('click', handleExpressCheckout);
  quickOutInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleExpressCheckout();
    }
  });

  async function checkoutById(logId) {
    const record = logs.find((item) => item.id === logId);
    if (!record || record.status === 'OUT') return;

    const nowTime = getCurrentTimeManila();
    record.timeOut = nowTime;
    record.status = 'OUT';

    if (record.role === 'Student' && record.parentEmail) {
      const emailRes = await sendParentNotification(record, 'DEPARTED CAMPUS', nowTime);
      record.emailStatus = `${record.emailStatus} / Out: ${emailRes}`;
    }

    saveLogs();
    renderAll();
    showToast(`Checked OUT: ${record.fullName} at ${record.timeOut}`);
  }

  function deleteLogById(logId) {
    logs = logs.filter((item) => item.id !== logId);
    saveLogs();
    renderAll();
    showToast('Gate log entry deleted.');
  }

  function renderRecentFeed() {
    const feedEl = document.getElementById('recentFeed');
    const insideCount = logs.filter((l) => l.status === 'INSIDE').length;
    document.getElementById('insideCountPill').textContent = `${insideCount} Inside`;

    const recent = logs.slice(0, 8);
    if (recent.length === 0) {
      feedEl.innerHTML = '<p class="muted">No gate logs recorded yet.</p>';
      return;
    }

    feedEl.innerHTML = recent
      .map((item) => {
        const isInside = item.status === 'INSIDE';
        const emailBadge =
          item.role === 'Student'
            ? `<span class="email-pill ${item.emailStatus === 'No Email' ? 'none' : ''}">${escapeHTML(item.emailStatus)}</span>`
            : '';

        return `
          <div class="feed-item">
            <div class="feed-info">
              <strong>${escapeHTML(item.fullName)} <small style="color:#6b7280;font-weight:500;">(${escapeHTML(item.personId)})</small></strong>
              <span>${escapeHTML(item.role)} &bull; ${escapeHTML(item.details)} &bull; In: ${escapeHTML(item.timeIn)}${item.timeOut ? ` &bull; Out: ${escapeHTML(item.timeOut)}` : ''}</span>
            </div>
            <div class="feed-meta">
              ${emailBadge}
              <span class="status-badge ${isInside ? 'in' : 'out'}">${isInside ? 'INSIDE' : 'OUT'}</span>
              ${isInside ? `<button type="button" class="mini-out-btn" data-checkout="${item.id}">Out</button>` : ''}
            </div>
          </div>
        `;
      })
      .join('');

    feedEl.querySelectorAll('[data-checkout]').forEach((btn) => {
      btn.addEventListener('click', () => checkoutById(btn.dataset.checkout));
    });
  }

  const adminLoginCard = document.getElementById('adminLoginCard');
  const adminDashboard = document.getElementById('adminDashboard');
  const adminLoginForm = document.getElementById('adminLoginForm');
  const loginError = document.getElementById('loginError');

  function checkAdminAuth() {
    const isAuth = sessionStorage.getItem(ADMIN_SESSION_KEY) === 'true';
    if (isAuth) {
      adminLoginCard.classList.add('hidden');
      adminDashboard.classList.remove('hidden');
      renderAdminDashboard();
    } else {
      adminLoginCard.classList.remove('hidden');
      adminDashboard.classList.add('hidden');
    }
  }

  adminLoginForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const user = document.getElementById('adminUser').value.trim();
    const pass = document.getElementById('adminPass').value;

    if (user === ADMIN_CREDENTIALS.user && pass === ADMIN_CREDENTIALS.pass) {
      sessionStorage.setItem(ADMIN_SESSION_KEY, 'true');
      loginError.classList.add('hidden');
      adminLoginForm.reset();
      checkAdminAuth();
      showToast('Admin Panel unlocked.');
    } else {
      loginError.classList.remove('hidden');
    }
  });

  document.getElementById('btnAdminLogout').addEventListener('click', () => {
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

  const filterSearch = document.getElementById('filterSearch');
  const filterRole = document.getElementById('filterRole');
  const filterStatus = document.getElementById('filterStatus');
  const filterDate = document.getElementById('filterDate');

  [filterSearch, filterRole, filterStatus, filterDate].forEach((el) => {
    el.addEventListener('input', renderAdminDashboard);
    el.addEventListener('change', renderAdminDashboard);
  });

  document.getElementById('btnClearFilters').addEventListener('click', () => {
    filterSearch.value = '';
    filterRole.value = 'ALL';
    filterStatus.value = 'ALL';
    filterDate.value = '';
    renderAdminDashboard();
  });

  function getFilteredLogs() {
    const query = filterSearch.value.trim().toLowerCase();
    const role = filterRole.value;
    const status = filterStatus.value;
    const date = filterDate.value;

    return logs.filter((item) => {
      const matchesQuery =
        !query ||
        item.personId.toLowerCase().includes(query) ||
        item.fullName.toLowerCase().includes(query) ||
        item.details.toLowerCase().includes(query) ||
        (item.parentEmail && item.parentEmail.toLowerCase().includes(query)) ||
        (item.remarks && item.remarks.toLowerCase().includes(query));

      const matchesRole = role === 'ALL' || item.role === role;
      const matchesStatus = status === 'ALL' || item.status === status;
      const matchesDate = !date || item.date === date;

      return matchesQuery && matchesRole && matchesStatus && matchesDate;
    });
  }

  function renderAdminDashboard() {
    const today = getTodayISO();

    document.getElementById('statInside').textContent = logs.filter((l) => l.status === 'INSIDE').length;
    document.getElementById('statStudents').textContent = logs.filter(
      (l) => l.date === today && l.role === 'Student'
    ).length;
    document.getElementById('statVisitors').textContent = logs.filter(
      (l) => l.date === today && l.role === 'Visitor'
    ).length;
    document.getElementById('statEmails').textContent = logs.filter(
      (l) => l.emailStatus && (l.emailStatus.includes('Sent'))
    ).length;

    const tbody = document.getElementById('adminTableBody');
    const filtered = getFilteredLogs();

    if (filtered.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="10" style="text-align:center; padding: 1.5rem; color: #6b7280;">
            No matching gate log records found.
          </td>
        </tr>
      `;
      return;
    }

    tbody.innerHTML = filtered
      .map((item) => {
        const isInside = item.status === 'INSIDE';
        return `
          <tr>
            <td>${escapeHTML(item.date)}</td>
            <td><strong>${escapeHTML(item.personId)}</strong></td>
            <td>${escapeHTML(item.fullName)}</td>
            <td>${escapeHTML(item.role)}</td>
            <td>${escapeHTML(item.details)}</td>
            <td>${escapeHTML(item.timeIn)}</td>
            <td>${item.timeOut ? escapeHTML(item.timeOut) : '&mdash;'}</td>
            <td>
              <span class="email-pill ${item.emailStatus === 'N/A' || item.emailStatus === 'No Email' ? 'none' : ''}">
                ${escapeHTML(item.emailStatus || 'N/A')}
              </span>
            </td>
            <td>
              <span class="status-badge ${isInside ? 'in' : 'out'}">
                ${isInside ? 'INSIDE CAMPUS' : 'CHECKED OUT'}
              </span>
            </td>
            <td>
              <div class="table-actions">
                ${isInside ? `<button type="button" class="btn-xs out" data-table-out="${item.id}">Time Out</button>` : ''}
                <button type="button" class="btn-xs del" data-table-del="${item.id}">Delete</button>
              </div>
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

  document.getElementById('btnExportCsv').addEventListener('click', () => {
    const rows = getFilteredLogs();
    if (rows.length === 0) {
      showToast('No logs available to export.');
      return;
    }

    const headers = [
      'Date',
      'ID Number',
      'Full Name',
      'Role',
      'Details',
      'Parent Email',
      'Email Status',
      'Time In',
      'Time Out',
      'Status',
      'Remarks'
    ];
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
          r.emailStatus || 'N/A',
          r.timeIn,
          r.timeOut || '',
          r.status,
          r.remarks || ''
        ]
          .map((val) => `"${String(val).replace(/"/g, '""')}"`)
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
  });

  function escapeHTML(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function renderAll() {
    renderRecentFeed();
    if (sessionStorage.getItem(ADMIN_SESSION_KEY) === 'true') {
      renderAdminDashboard();
    }
  }

  loadStorage();
  updateClock();
  setInterval(updateClock, 1000);
  renderAll();
})();