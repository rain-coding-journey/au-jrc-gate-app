const SUPABASE_CONFIG = {
  url: 'https://tnrxduizkeyxueuirvtv.supabase.co',
  anonKey: 'sb_publishable_1RVOCCXZh7vDgWxRAnBhiQ_vkqmQ1hH'
};

const supabaseClient =
  window.supabase && SUPABASE_CONFIG.url && SUPABASE_CONFIG.anonKey
    ? window.supabase.createClient(SUPABASE_CONFIG.url, SUPABASE_CONFIG.anonKey)
    : null;

const EVENTS_CACHE_KEY = 'aujrc_calendar_events_v1';
const ANNOUNCEMENTS_CACHE_KEY = 'aujrc_calendar_announcements_v1';

const ORGS = {
  ALL: { name: 'All Organizations', bg: '#0b2545', color: '#ffffff' },
  SSC: { name: 'Supreme Student Council', bg: '#1d4ed8', color: '#ffffff', icon: 'fa-user-graduate', defaultLogo: 'images/ssc-logo.png' },
  ICT: { name: 'ICT Club', bg: '#0284c7', color: '#ffffff', icon: 'fa-laptop-code' },
  FLAG: { name: 'Fight for LGBTQIA+’s Acceptance and Gender Equality (FLAG)', bg: '#7c3aed', color: '#ffffff', icon: 'fa-rainbow' },
  HUMSSSOC: { name: 'Humanities and Social Sciences Society (HUMSSSOC)', bg: '#b45309', color: '#ffffff', icon: 'fa-book-open' },
  JRAC: { name: 'Jose Rizal Athletic Club (JRAC)', bg: '#15803d', color: '#ffffff', icon: 'fa-medal' },
  POS: { name: 'Pride of Stem (POS)', bg: '#0369a1', color: '#ffffff', icon: 'fa-flask' },
  RCY: { name: 'Red Cross Youth (RCY - AUJRC)', bg: '#dc2626', color: '#ffffff', icon: 'fa-kit-medical' },
  RPAG: { name: 'Rizal Performing Arts Guild (RPAG)', bg: '#9333ea', color: '#ffffff', icon: 'fa-masks-theater' },
  RSSCT: { name: 'Rizal Senior Scouts (RSSCT)', bg: '#166534', color: '#ffffff', icon: 'fa-compass' },
  SYEBM: { name: 'Society of Young Entrepreneurs and Businessmen (SYEBM)', bg: '#0f766e', color: '#ffffff', icon: 'fa-briefcase' },
  TS: { name: 'The Standard (TS)', bg: '#1e3a8a', color: '#ffffff', icon: 'fa-newspaper' },
  ACADEMES: { name: 'The Academes', bg: '#1d4ed8', color: '#ffffff', icon: 'fa-graduation-cap' },
  USETS: { name: 'Unified Society of Tech-Voc Students (USETS)', bg: '#c2410c', color: '#ffffff', icon: 'fa-screwdriver-wrench' }
};

const DEFAULT_PARTICIPANTS = 'Open to all AU - Jose Rizal Campus Senior High & College Students';
const DEFAULT_REQUIREMENTS = 'Valid AU Student ID';
const DEFAULT_CONTACT = 'Student Affairs Office (sao@arellano.edu.ph)';

let eventsData = [];
let announcementsData = [];

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

const today = new Date();
let currentYear = today.getFullYear();
let currentMonth = today.getMonth();
let activeOrgFilter = 'ALL';
let currentViewMode = 'month';
let isAdminLoggedIn = false;

function mapRowToEvent(row) {
  return {
    id: Number(row.id),
    title: row.title || '',
    date: row.event_date || '',
    time: row.event_time || '',
    venue: row.venue || '',
    org: row.org || 'SSC',
    desc: row.description || '',
    participants: row.participants || DEFAULT_PARTICIPANTS,
    requirements: row.requirements || DEFAULT_REQUIREMENTS,
    contactPerson: row.contact_person || DEFAULT_CONTACT,
    logoUrl: row.logo_url || ''
  };
}

function mapEventToRow(ev) {
  return {
    id: Number(ev.id),
    title: ev.title,
    event_date: ev.date,
    event_time: ev.time,
    venue: ev.venue,
    org: ev.org,
    description: ev.desc || '',
    participants: ev.participants || DEFAULT_PARTICIPANTS,
    requirements: ev.requirements || DEFAULT_REQUIREMENTS,
    contact_person: ev.contactPerson || DEFAULT_CONTACT,
    logo_url: ev.logoUrl || ''
  };
}

function mapRowToAnnouncement(row) {
  return {
    id: Number(row.id),
    title: row.title || '',
    date: row.anc_date || '',
    badge: row.badge || 'Notice',
    content: row.content || ''
  };
}

function mapAnnouncementToRow(anc) {
  return {
    id: Number(anc.id),
    title: anc.title,
    anc_date: anc.date,
    badge: anc.badge,
    content: anc.content
  };
}

function saveLocalCache() {
  try {
    localStorage.setItem(EVENTS_CACHE_KEY, JSON.stringify(eventsData));
    localStorage.setItem(ANNOUNCEMENTS_CACHE_KEY, JSON.stringify(announcementsData));
  } catch (err) {
    console.error('Local cache save error:', err);
  }
}

function loadLocalCache() {
  try {
    const cachedEvents = JSON.parse(localStorage.getItem(EVENTS_CACHE_KEY) || '[]');
    const cachedAnnouncements = JSON.parse(localStorage.getItem(ANNOUNCEMENTS_CACHE_KEY) || '[]');
    if (Array.isArray(cachedEvents)) eventsData = cachedEvents.map(ev => ({ ...ev, id: Number(ev.id) }));
    if (Array.isArray(cachedAnnouncements)) announcementsData = cachedAnnouncements.map(anc => ({ ...anc, id: Number(anc.id) }));
  } catch (err) {
    console.error('Local cache load error:', err);
  }
}

function renderAllViews() {
  renderCalendar();
  renderUpcomingEvents();
  renderEventsDirectory();
  renderAnnouncements();
}

async function syncFromSupabase() {
  if (!supabaseClient) return;

  const [eventsRes, announcementsRes] = await Promise.all([
    supabaseClient.from('calendar_events').select('*').order('id', { ascending: true }),
    supabaseClient.from('calendar_announcements').select('*').order('id', { ascending: false })
  ]);

  if (!eventsRes.error && Array.isArray(eventsRes.data)) {
    eventsData = eventsRes.data.map(mapRowToEvent);
  } else if (eventsRes.error) {
    console.error('Supabase events fetch error:', eventsRes.error);
  }

  if (!announcementsRes.error && Array.isArray(announcementsRes.data)) {
    announcementsData = announcementsRes.data.map(mapRowToAnnouncement);
  } else if (announcementsRes.error) {
    console.error('Supabase announcements fetch error:', announcementsRes.error);
  }

  saveLocalCache();
  renderAllViews();
}

function subscribeRealtime() {
  if (!supabaseClient) return;

  supabaseClient
    .channel('aujrc-calendar-realtime')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'calendar_events' }, () => {
      syncFromSupabase();
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'calendar_announcements' }, () => {
      syncFromSupabase();
    })
    .subscribe();
}

async function initCalendarApp() {
  loadLocalCache();
  populateOrgSelect();
  renderOrgFilterChips();
  renderAllViews();
  await syncFromSupabase();
  subscribeRealtime();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initCalendarApp);
} else {
  initCalendarApp();
}

function populateOrgSelect() {
  const select = document.getElementById('evOrg');
  if (!select) return;

  select.innerHTML = Object.keys(ORGS)
    .filter(key => key !== 'ALL')
    .map(key => `<option value="${key}">${ORGS[key].name}</option>`)
    .join('');
}

function switchTab(tabId, event) {
  if (event) event.preventDefault();

  document.querySelectorAll('.tab-content').forEach(tab => tab.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(nav => nav.classList.remove('active'));

  const targetTab = document.getElementById(`tab-${tabId}`);
  if (targetTab) targetTab.classList.add('active');

  const activeNav = Array.from(document.querySelectorAll('.nav-item')).find(el => el.textContent.toLowerCase() === tabId);
  if (activeNav) activeNav.classList.add('active');
}

function renderOrgFilterChips() {
  const container = document.getElementById('orgFilterChips');
  if (!container) return;
  container.innerHTML = '';

  Object.keys(ORGS).forEach(key => {
    const org = ORGS[key];
    const chip = document.createElement('div');
    chip.className = `chip ${activeOrgFilter === key ? 'active' : ''}`;
    chip.innerHTML = `${org.icon ? `<i class="fa-solid ${org.icon}"></i>` : ''} ${org.name}`;
    chip.onclick = () => {
      activeOrgFilter = key;
      renderOrgFilterChips();
      renderCalendar();
      renderUpcomingEvents();
      renderEventsDirectory();
    };
    container.appendChild(chip);
  });
}

function renderCalendar() {
  const heading = document.getElementById('calendarMonthYear');
  if (heading) {
    heading.textContent = `${MONTHS[currentMonth]} ${currentYear}`;
  }

  if (currentViewMode === 'week') {
    renderWeekGrid();
  } else if (currentViewMode === 'list') {
    renderListGrid();
  } else {
    renderMonthGrid();
  }
}

function renderMonthGrid() {
  const container = document.getElementById('monthViewContainer');
  if (!container) return;

  container.style.display = 'grid';
  document.getElementById('weekViewContainer').style.display = 'none';
  document.getElementById('listViewContainer').style.display = 'none';
  container.innerHTML = '';

  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  days.forEach(day => {
    const div = document.createElement('div');
    div.className = 'day-header';
    div.innerText = day;
    container.appendChild(div);
  });

  const firstDay = new Date(currentYear, currentMonth, 1).getDay();
  const totalDays = new Date(currentYear, currentMonth + 1, 0).getDate();
  const prevMonthTotalDays = new Date(currentYear, currentMonth, 0).getDate();

  for (let i = firstDay - 1; i >= 0; i--) {
    const cell = createDayCell(prevMonthTotalDays - i, true);
    container.appendChild(cell);
  }

  for (let day = 1; day <= totalDays; day++) {
    const dateStr = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const cell = createDayCell(day, false, dateStr);
    container.appendChild(cell);
  }

  const totalCells = firstDay + totalDays;
  const nextDays = (7 - (totalCells % 7)) % 7;
  for (let i = 1; i <= nextDays; i++) {
    const cell = createDayCell(i, true);
    container.appendChild(cell);
  }
}

function createDayCell(dayNum, isOtherMonth, dateStr = '') {
  const cell = document.createElement('div');
  cell.className = `calendar-day-cell ${isOtherMonth ? 'other-month' : ''}`;

  const numSpan = document.createElement('span');
  numSpan.className = 'day-number';
  numSpan.innerText = dayNum;
  cell.appendChild(numSpan);

  if (!isOtherMonth) {
    const dayEvents = eventsData.filter(ev => ev.date === dateStr && (activeOrgFilter === 'ALL' || ev.org === activeOrgFilter));
    dayEvents.forEach(ev => {
      const eventCard = createCalendarEventElement(ev, openEventModal);
      cell.appendChild(eventCard);
    });
  }

  return cell;
}

function renderWeekGrid() {
  const container = document.getElementById('weekViewContainer');
  if (!container) return;

  container.style.display = 'block';
  document.getElementById('monthViewContainer').style.display = 'none';
  document.getElementById('listViewContainer').style.display = 'none';

  const filtered = eventsData.filter(ev => activeOrgFilter === 'ALL' || ev.org === activeOrgFilter);
  container.innerHTML = `
    <div style="padding:20px; text-align:center;">
      <h3>Week View Perspective (${MONTHS[currentMonth]} ${currentYear})</h3>
      <p style="color: var(--text-muted); margin-top: 5px;">Displaying ${filtered.length} scheduled events for this filter.</p>
    </div>
  `;
}

function renderListGrid() {
  const container = document.getElementById('listViewContainer');
  if (!container) return;

  container.style.display = 'block';
  document.getElementById('monthViewContainer').style.display = 'none';
  document.getElementById('weekViewContainer').style.display = 'none';

  const filtered = eventsData.filter(ev => activeOrgFilter === 'ALL' || ev.org === activeOrgFilter);
  container.innerHTML = filtered.map(ev => {
    const org = ORGS[ev.org] || ORGS.SSC;
    return `
      <div class="upcoming-item" style="margin-bottom: 10px;" onclick="openEventModalById(${ev.id})">
        <div class="upcoming-icon" style="background: ${org.bg}">
          <i class="fa-solid ${org.icon || 'fa-calendar-check'}"></i>
        </div>
        <div class="upcoming-details">
          <h4>${ev.title}</h4>
          <p><i class="fa-solid fa-calendar"></i> ${ev.date} | <i class="fa-solid fa-clock"></i> ${ev.time}</p>
          <p><i class="fa-solid fa-location-dot"></i> ${ev.venue}</p>
        </div>
      </div>
    `;
  }).join('');
}

function changeView(mode) {
  currentViewMode = mode;
  document.querySelectorAll('.view-btn').forEach(b => b.classList.remove('active'));
  const activeBtn = document.getElementById(`btn-${mode}`);
  if (activeBtn) activeBtn.classList.add('active');
  renderCalendar();
}

function navigateMonth(direction) {
  currentMonth += direction;
  if (currentMonth < 0) {
    currentMonth = 11;
    currentYear--;
  } else if (currentMonth > 11) {
    currentMonth = 0;
    currentYear++;
  }
  renderCalendar();
}

function renderUpcomingEvents() {
  const container = document.getElementById('upcomingEventsList');
  if (!container) return;

  const filtered = eventsData.filter(ev => activeOrgFilter === 'ALL' || ev.org === activeOrgFilter).slice(0, 4);

  container.innerHTML = filtered.map(ev => {
    const org = ORGS[ev.org] || ORGS.SSC;
    return `
      <div class="upcoming-item" onclick="openEventModalById(${ev.id})">
        <div class="upcoming-icon" style="background: ${org.bg}">
          <i class="fa-solid ${org.icon || 'fa-calendar-check'}"></i>
        </div>
        <div class="upcoming-details">
          <h4>${ev.title}</h4>
          <p><i class="fa-solid fa-calendar"></i> ${ev.date}</p>
          <p><i class="fa-solid fa-clock"></i> ${ev.time}</p>
          <p><i class="fa-solid fa-location-dot"></i> ${ev.venue}</p>
        </div>
      </div>
    `;
  }).join('');
}

function renderEventsDirectory() {
  const container = document.getElementById('eventsDirectoryGrid');
  if (!container) return;

  const filtered = eventsData.filter(ev => activeOrgFilter === 'ALL' || ev.org === activeOrgFilter);

  container.innerHTML = filtered.map(ev => {
    const org = ORGS[ev.org] || ORGS.SSC;
    return `
      <div class="event-card-full">
        <div>
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom: 10px;">
            <span style="background:${org.bg}20; color:${org.bg}; font-size:0.75rem; font-weight:700; padding:4px 8px; border-radius:4px;">
              ${org.name}
            </span>
            ${isAdminLoggedIn ? `<button onclick="deleteEvent(${ev.id})" style="color:red; background:none; border:none; cursor:pointer;"><i class="fa-solid fa-trash"></i></button>` : ''}
          </div>
          <h3 style="color: var(--au-navy); font-size: 1.05rem; margin-bottom: 8px;">${ev.title}</h3>
          <p style="font-size: 0.82rem; color: var(--text-muted); margin-bottom: 4px;"><i class="fa-solid fa-calendar"></i> ${ev.date} (${ev.time})</p>
          <p style="font-size: 0.82rem; color: var(--text-muted); margin-bottom: 10px;"><i class="fa-solid fa-location-dot"></i> ${ev.venue}</p>
          <p style="font-size: 0.85rem; color: #4b5563;">${ev.desc}</p>
        </div>
        <button class="btn btn-outline" style="margin-top: 15px; width:100%;" onclick="openEventModalById(${ev.id})">View Details</button>
      </div>
    `;
  }).join('');
}

function renderAnnouncements() {
  const container = document.getElementById('announcementsContainer');
  if (!container) return;

  container.innerHTML = announcementsData.map(anc => `
    <div class="anc-card">
      <span class="anc-badge">${anc.badge}</span>
      <h3 style="color: var(--au-navy); font-size: 1.1rem; margin-bottom: 5px;">${anc.title}</h3>
      <p style="font-size: 0.78rem; color: var(--text-muted); margin-bottom: 10px;"><i class="fa-solid fa-clock"></i> Posted on ${anc.date}</p>
      <p style="color: #374151; font-size: 0.9rem;">${anc.content}</p>
    </div>
  `).join('');
}

function handleSearch() {
  const query = document.getElementById('searchInput').value.toLowerCase();
  const filteredEvents = eventsData.filter(ev =>
    ev.title.toLowerCase().includes(query) ||
    ev.venue.toLowerCase().includes(query) ||
    ev.desc.toLowerCase().includes(query)
  );

  const container = document.getElementById('upcomingEventsList');
  if (!container) return;

  container.innerHTML = filteredEvents.map(ev => {
    const org = ORGS[ev.org] || ORGS.SSC;
    return `
      <div class="upcoming-item" onclick="openEventModalById(${ev.id})">
        <div class="upcoming-icon" style="background: ${org.bg}">
          <i class="fa-solid ${org.icon || 'fa-calendar-check'}"></i>
        </div>
        <div class="upcoming-details">
          <h4>${ev.title}</h4>
          <p><i class="fa-solid fa-calendar"></i> ${ev.date}</p>
          <p><i class="fa-solid fa-location-dot"></i> ${ev.venue}</p>
        </div>
      </div>
    `;
  }).join('');
}

function openEventModal(ev) {
  const org = ORGS[ev.org] || { name: 'AU - Jose Rizal Campus', bg: '#0b2545', icon: 'fa-users' };

  document.getElementById('mOrgBadge').style.backgroundColor = org.bg;
  document.getElementById('mOrgBadge').innerHTML = `<i class="fa-solid ${org.icon || 'fa-users'}"></i>`;
  document.getElementById('mTitle').innerText = ev.title;
  document.getElementById('mOrgName').innerText = org.name;
  document.getElementById('mDate').innerText = ev.date;
  document.getElementById('mTime').innerText = ev.time;
  document.getElementById('mVenue').innerText = ev.venue;
  document.getElementById('mDesc').innerText = ev.desc;

  const mParticipants = document.getElementById('mParticipants');
  const mRequirements = document.getElementById('mRequirements');
  const mContact = document.getElementById('mContact');

  if (mParticipants) mParticipants.innerText = ev.participants || DEFAULT_PARTICIPANTS;
  if (mRequirements) mRequirements.innerText = ev.requirements || DEFAULT_REQUIREMENTS;
  if (mContact) mContact.innerText = ev.contactPerson || DEFAULT_CONTACT;

  document.getElementById('eventModal').classList.add('active');
}

function openEventModalById(id) {
  const ev = eventsData.find(e => e.id === Number(id));
  if (ev) openEventModal(ev);
}

function closeModal(modalId) {
  document.getElementById(modalId).classList.remove('active');
}

function toggleLoginModal() {
  if (isAdminLoggedIn) {
    logoutAdmin();
  } else {
    document.getElementById('loginModal').classList.add('active');
  }
}

function handleLoginSubmit(e) {
  e.preventDefault();
  const u = document.getElementById('loginUser').value;
  const p = document.getElementById('loginPass').value;

  if (u === 'admin' && p === 'au1938') {
    isAdminLoggedIn = true;
    document.getElementById('loginBtnText').innerText = 'Admin Active';
    document.getElementById('adminPanel').style.display = 'block';
    closeModal('loginModal');
    renderCalendar();
    renderEventsDirectory();
    alert('Admin Mode Activated!');
  } else {
    alert('Invalid Credentials!');
  }
}

function logoutAdmin() {
  isAdminLoggedIn = false;
  document.getElementById('loginBtnText').innerText = 'Login';
  document.getElementById('adminPanel').style.display = 'none';
  renderCalendar();
  renderEventsDirectory();
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

async function handleCreateEvent(e) {
  e.preventDefault();

  const fileInput = document.getElementById('evLogoFile');
  const urlInput = document.getElementById('evLogoUrl');
  let logoUrl = urlInput ? urlInput.value.trim() : '';

  if (fileInput && fileInput.files && fileInput.files[0]) {
    logoUrl = await readFileAsDataUrl(fileInput.files[0]);
  }

  const participantsVal = document.getElementById('evParticipants')?.value.trim();
  const requirementsVal = document.getElementById('evRequirements')?.value.trim();
  const contactVal = document.getElementById('evContact')?.value.trim();

  const newEv = {
    id: Date.now(),
    title: document.getElementById('evTitle').value,
    date: document.getElementById('evDate').value,
    time: document.getElementById('evTime').value,
    venue: document.getElementById('evVenue').value,
    org: document.getElementById('evOrg').value,
    desc: document.getElementById('evDesc').value,
    participants: participantsVal || DEFAULT_PARTICIPANTS,
    requirements: requirementsVal || DEFAULT_REQUIREMENTS,
    contactPerson: contactVal || DEFAULT_CONTACT,
    logoUrl: logoUrl
  };

  eventsData.push(newEv);
  saveLocalCache();
  renderCalendar();
  renderUpcomingEvents();
  renderEventsDirectory();

  if (supabaseClient) {
    const { error } = await supabaseClient.from('calendar_events').upsert(mapEventToRow(newEv));
    if (error) {
      console.error('Supabase event save error:', error);
      alert('Saved locally, but failed to sync event to Supabase.');
    }
  }

  document.getElementById('createEventForm').reset();
  if (document.getElementById('evParticipants')) document.getElementById('evParticipants').value = DEFAULT_PARTICIPANTS;
  if (document.getElementById('evRequirements')) document.getElementById('evRequirements').value = DEFAULT_REQUIREMENTS;
  if (document.getElementById('evContact')) document.getElementById('evContact').value = DEFAULT_CONTACT;
  alert('Event successfully created!');
}

async function handleCreateAnnouncement(e) {
  e.preventDefault();
  const newAnc = {
    id: Date.now(),
    title: document.getElementById('ancTitle').value,
    date: document.getElementById('ancDate').value,
    badge: document.getElementById('ancBadge').value,
    content: document.getElementById('ancContent').value
  };

  announcementsData.unshift(newAnc);
  saveLocalCache();
  renderAnnouncements();

  if (supabaseClient) {
    const { error } = await supabaseClient.from('calendar_announcements').upsert(mapAnnouncementToRow(newAnc));
    if (error) {
      console.error('Supabase announcement save error:', error);
      alert('Saved locally, but failed to sync announcement to Supabase.');
    }
  }

  document.getElementById('createAnnouncementForm').reset();
  alert('Announcement posted!');
}

async function deleteEvent(id) {
  const numericId = Number(id);
  if (confirm('Are you sure you want to delete this event?')) {
    eventsData = eventsData.filter(ev => Number(ev.id) !== numericId);
    saveLocalCache();
    renderCalendar();
    renderUpcomingEvents();
    renderEventsDirectory();

    if (supabaseClient) {
      const { error } = await supabaseClient.from('calendar_events').delete().eq('id', numericId);
      if (error) {
        console.error('Supabase event delete error:', error);
        alert('Removed locally, but failed to delete event from Supabase.');
      }
    }
  }
}

const ORG_STYLES = Object.fromEntries(
  Object.entries(ORGS)
    .filter(([key]) => key !== 'ALL')
    .map(([key, org]) => [key, { icon: org.icon || 'fa-calendar-check', color: org.bg }])
);

function createCalendarEventElement(event, onOpenDetails) {
  const orgKey = (event.org || event.organization || 'SSC').toUpperCase();
  const orgMeta = ORG_STYLES[orgKey] || { icon: 'fa-calendar-check', color: '#0b2545' };

  const card = document.createElement('div');
  card.className = 'calendar-event-card';
  card.addEventListener('click', () => {
    if (typeof onOpenDetails === 'function') {
      onOpenDetails(event);
    }
  });

  const logo = document.createElement('div');
  logo.className = 'event-logo-circle';
  logo.style.backgroundColor = orgMeta.color;

  const imageSrc = event.logoUrl || ORGS[orgKey]?.defaultLogo || '';

  if (imageSrc) {
    const img = document.createElement('img');
    img.src = imageSrc;
    img.alt = `${orgKey} logo`;
    img.style.width = '100%';
    img.style.height = '100%';
    img.style.objectFit = 'cover';
    img.style.borderRadius = '50%';
    logo.appendChild(img);
  } else {
    logo.innerHTML = `<i class="fa-solid ${orgMeta.icon}"></i>`;
  }

  const title = document.createElement('div');
  title.className = 'event-card-title';
  title.textContent = event.title || 'Untitled Event';

  card.appendChild(logo);
  card.appendChild(title);

  if (isAdminLoggedIn && event.id) {
    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'admin-delete-btn';
    delBtn.title = 'Delete event';
    delBtn.setAttribute('aria-label', `Delete ${event.title}`);
    delBtn.innerHTML = `<i class="fa-solid fa-trash"></i>`;

    delBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      deleteEvent(event.id);
    });

    card.appendChild(delBtn);
  }

  return card;
}