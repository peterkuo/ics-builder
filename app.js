'use strict';

const el = id => document.getElementById(id);
const LANG_KEY = 'ics-builder.language';
const DRAFT_KEY = 'ics-builder.draft';
const TEMPLATES_KEY = 'ics-builder.templates';

const language = el('language');
const dialog = el('helpDialog');
const confirmDialog = el('confirmDialog');
const templateNameDialog = el('templateNameDialog');
const toast = el('toast');
let confirmResolver = null;
let templateNameResolver = null;

function openConfirmDialog(message, okLabel) {
  return new Promise(resolve => {
    confirmResolver = resolve;
    el('confirmMessage').textContent = message;
    el('confirmOkBtn').textContent = okLabel || tr('confirmOk');
    confirmDialog.showModal();
  });
}
function finishConfirm(result) {
  if (confirmDialog.open) confirmDialog.close();
  const r = confirmResolver;
  confirmResolver = null;
  if (r) r(result);
}
function openTemplateNameDialog(defaultName) {
  return new Promise(resolve => {
    templateNameResolver = resolve;
    const input = el('templateNameInput');
    input.value = defaultName;
    templateNameDialog.showModal();
    input.focus();
    input.select();
  });
}
function finishTemplateName(val) {
  if (templateNameDialog.open) templateNameDialog.close();
  const r = templateNameResolver;
  templateNameResolver = null;
  if (r) r(val);
}
let toastTimer = 0;

function showToast(message, durationMs = 2000) {
  if (!toast) return;
  clearTimeout(toastTimer);
  toast.textContent = String(message ?? '');
  if (typeof toast.showPopover === 'function') {
    try { if (toast.matches(':popover-open')) toast.hidePopover(); } catch {}
    try { toast.showPopover(); } catch {}
  }
  toast.classList.add('show');
  toastTimer = setTimeout(() => {
    toast.classList.remove('show');
    if (typeof toast.hidePopover === 'function') {
      try { if (toast.matches(':popover-open')) toast.hidePopover(); } catch {}
    }
  }, durationMs);
}

let choice = matchLanguage(new URLSearchParams(location.search).get('lang'));
try { choice ||= matchLanguage(localStorage.getItem(LANG_KEY)); } catch {}

function currentLang() {
  return choice || detectLanguage(navigator.languages, navigator.language);
}

function tr(key, vars) {
  const dict = messages[currentLang()] || messages.en;
  let text = dict[key] ?? messages.en[key] ?? key;
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      text = text.replaceAll('{' + k + '}', String(v));
    }
  }
  return text;
}

const versionLabel = () => `${RELEASE} · Beta`;
el('version').textContent = versionLabel();
const activeVerEl = el('activeVersion');
if (activeVerEl) activeVerEl.textContent = versionLabel();

language.add(new Option('', 'auto'));
for (const [code, text] of Object.entries(messages)) language.add(new Option(text.name, code));

// Safe storage helpers (corrupt saved data must self-heal).
function readJsonStorage(key) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function writeJsonStorage(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

let dirtySinceLoad = false;
function hasUnsavedWork() {
  return dirtySinceLoad && Boolean(state.event.title.trim());
}

function loadInitialEvent() {
  const fromHash = IcsCore.decodeEventHash(location.hash);
  if (fromHash) {
    return { event: fromHash, source: 'hash' };
  }
  const saved = readJsonStorage(DRAFT_KEY);
  if (saved && typeof saved === 'object' && !Array.isArray(saved) && typeof saved.title === 'string') {
    return { event: IcsCore.sanitizeEvent(saved), source: 'draft' };
  }
  const sample = IcsCore.getSamplePresets(currentLang())[0];
  return { event: sample.event, source: 'sample' };
}

const init = loadInitialEvent();
const state = {
  event: init.event,
  templates: IcsCore.sanitizeTemplates(readJsonStorage(TEMPLATES_KEY)),
  lastDurationMinutes: Math.max(15, IcsCore.diffMinutesLocal(init.event.startTime, init.event.endTime) || 45),
  lastDurationDays: Math.max(0, IcsCore.diffDaysLocal(init.event.startDate, init.event.endDate)),
  lastBuilt: null
};

// Populate timezone selector.
function populateTimezones() {
  const tzSelect = el('evTimezone');
  const currentTz = state.event.timeZone || IcsCore.detectLocalTimezone();
  const options = IcsCore.getTimezoneOptions(currentTz);
  tzSelect.innerHTML = '';
  for (const tz of options) {
    let label = tz;
    if (tz !== 'UTC') {
      try {
        const off = IcsCore.formatOffsetColon(IcsCore.getOffsetMinutes(Date.now(), tz));
        label = `${tz} (UTC${off})`;
      } catch {}
    } else {
      label = 'UTC (UTC+00:00)';
    }
    tzSelect.add(new Option(label, tz));
  }
  tzSelect.value = currentTz;
}

// Render dynamic sample & reminder chips.
function renderSampleButtons() {
  const wrap = el('sampleButtons');
  wrap.innerHTML = '';
  const presets = IcsCore.getSamplePresets(currentLang());
  for (const preset of presets) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'chip-btn';
    btn.textContent = preset.label;
    btn.dataset.sample = preset.key;
    btn.onclick = () => {
      const fresh = IcsCore.getSamplePresets(currentLang()).find(p => p.key === preset.key);
      if (!fresh) return;
      state.event = fresh.event;
      state.lastDurationMinutes = Math.max(15, IcsCore.diffMinutesLocal(fresh.event.startTime, fresh.event.endTime) || 45);
      state.lastDurationDays = Math.max(0, IcsCore.diffDaysLocal(fresh.event.startDate, fresh.event.endDate));
      dirtySinceLoad = false;
      syncInputsFromEvent();
      saveDraftAndRender();
      showToast(tr('toastLoadedSample', { name: fresh.label }));
    };
    wrap.append(btn);
  }
}

function renderAlarmButtons() {
  const wrap = el('alarmButtons');
  wrap.innerHTML = '';
  for (const mins of IcsCore.REMINDER_PRESETS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'chip-btn';
    btn.dataset.alarm = String(mins);
    const active = state.event.alarms.includes(mins);
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    btn.textContent = tr('alarm' + mins);
    btn.onclick = () => {
      const idx = state.event.alarms.indexOf(mins);
      if (idx >= 0) {
        state.event.alarms.splice(idx, 1);
      } else {
        if (state.event.alarms.length >= 2) {
          showToast(tr('toastAlarmLimit'));
          return;
        }
        state.event.alarms.push(mins);
      }
      dirtySinceLoad = true;
      renderAlarmButtons();
      saveDraftAndRender();
    };
    wrap.append(btn);
  }
}

function syncInputsFromEvent() {
  const ev = state.event;
  el('evTitle').value = ev.title;
  el('evLocation').value = ev.location;
  el('evDescription').value = ev.description;
  el('evAllDay').checked = ev.allDay;
  el('evStartTime').value = ev.startTime;
  el('evEndTime').value = ev.endTime;
  el('evStartDate').value = ev.startDate;
  el('evEndDate').value = ev.endDate;
  populateTimezones();
  el('evTzMode').value = ev.tzMode;
  el('evFreq').value = ev.freq;
  el('evInterval').value = String(ev.interval);
  el('evRepeatEnd').value = ev.repeatEnd;
  el('evRepeatCount').value = String(ev.repeatCount);
  el('evRepeatUntil').value = ev.repeatUntil || IcsCore.addDaysToDate(ev.allDay ? ev.startDate : ev.startTime.slice(0, 10), 30);
  el('evUrl').value = ev.url;
  el('evOrgName').value = ev.organizerName;
  el('evOrgEmail').value = ev.organizerEmail;
  el('evAttendees').value = ev.attendees;
  el('evStatus').value = ev.status;
  el('evTransp').value = ev.transp;
  el('evFilename').value = ev.filename;
  el('evUidDisplay').textContent = ev.uid;

  for (const btn of el('weekdayButtons').querySelectorAll('button[data-day]')) {
    const active = ev.byDay.includes(btn.dataset.day);
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
  }
  renderAlarmButtons();
  updateVisibility();
}

function updateVisibility() {
  const ev = state.event;
  el('startTimeWrap').hidden = ev.allDay;
  el('endTimeWrap').hidden = ev.allDay;
  el('durationRow').hidden = ev.allDay;
  el('tzRow').hidden = ev.allDay;
  el('startDateWrap').hidden = !ev.allDay;
  el('endDateWrap').hidden = !ev.allDay;

  const hasRepeat = ev.freq !== 'NONE';
  el('intervalWrap').hidden = !hasRepeat || ev.freq === 'WEEKDAYS';
  el('byDayWrap').hidden = ev.freq !== 'WEEKLY';
  el('repeatEndWrap').hidden = !hasRepeat;
  el('repeatCountWrap').hidden = !hasRepeat || ev.repeatEnd !== 'count';
  el('repeatUntilWrap').hidden = !hasRepeat || ev.repeatEnd !== 'until';

  const unitKey = 'intervalUnit' + (ev.freq === 'WEEKDAYS' ? 'WEEKLY' : ev.freq);
  if (messages[currentLang()][unitKey] || messages.en[unitKey]) {
    el('intervalUnitLabel').textContent = tr(unitKey);
  }

  // Highlight matching quick duration chip
  const dur = ev.allDay ? -1 : IcsCore.diffMinutesLocal(ev.startTime, ev.endTime);
  for (const btn of el('durationButtons').querySelectorAll('button[data-duration]')) {
    const match = Number(btn.dataset.duration) === dur;
    btn.classList.toggle('active', match);
    btn.setAttribute('aria-pressed', match ? 'true' : 'false');
  }
}

function formatDurationLabel() {
  const ev = state.event;
  if (ev.allDay) {
    const days = IcsCore.diffDaysLocal(ev.startDate, ev.endDate) + 1;
    return days > 0 ? tr('durationDays', { n: days }) : '';
  }
  const mins = IcsCore.diffMinutesLocal(ev.startTime, ev.endTime);
  if (mins <= 0) return '';
  if (mins < 60) return tr('durationMinutes', { n: mins });
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m === 0 ? tr('durationHours', { n: h }) : tr('durationHoursMinutes', { h, m });
}

function formatRecurrenceSummary() {
  const ev = state.event;
  if (ev.freq === 'NONE') return '';
  const n = Math.max(1, ev.interval);
  let base = '';
  if (ev.freq === 'WEEKDAYS') {
    base = tr('summaryWeekdays');
  } else {
    const cap = ev.freq[0] + ev.freq.slice(1).toLowerCase();
    base = n === 1 ? tr('summary' + cap) : tr('summary' + cap + 'N', { n });
  }
  if (ev.freq === 'WEEKLY' && ev.byDay.length > 0) {
    const sep = currentLang() === 'zh-TW' ? '、' : ', ';
    const dayText = ev.byDay.map(d => tr('day' + d)).join(sep);
    base += (currentLang() === 'zh-TW' ? '' : ' ') + tr('summaryOnDays', { days: dayText });
  }
  if (ev.repeatEnd === 'count') {
    base += (currentLang() === 'zh-TW' ? '' : ', ') + tr('summaryCount', { n: ev.repeatCount });
  } else if (ev.repeatEnd === 'until' && ev.repeatUntil) {
    base += (currentLang() === 'zh-TW' ? '' : ', ') + tr('summaryUntil', { date: ev.repeatUntil });
  }
  return base;
}

function formatPreviewTimeAndTile() {
  const ev = state.event;
  const lang = currentLang();
  const locale = lang === 'zh-TW' ? 'zh-TW' : 'en-US';
  if (ev.allDay) {
    const s = IcsCore.parseLocalDate(ev.startDate);
    const e = IcsCore.parseLocalDate(ev.endDate);
    if (s) {
      const sd = new Date(Date.UTC(s.y, s.mo - 1, s.d));
      el('tileMonth').textContent = new Intl.DateTimeFormat(locale, { month: 'short', timeZone: 'UTC' }).format(sd).toUpperCase();
      el('tileDay').textContent = String(s.d);
      el('tileDow').textContent = new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' }).format(sd);
      const startFmt = new Intl.DateTimeFormat(locale, { year: 'numeric', month: 'short', day: 'numeric', weekday: 'short', timeZone: 'UTC' }).format(sd);
      if (e && ev.endDate !== ev.startDate) {
        const ed = new Date(Date.UTC(e.y, e.mo - 1, e.d));
        const endFmt = new Intl.DateTimeFormat(locale, { year: 'numeric', month: 'short', day: 'numeric', weekday: 'short', timeZone: 'UTC' }).format(ed);
        return `${startFmt} – ${endFmt}`;
      }
      return startFmt;
    }
    return '';
  }
  const s = IcsCore.parseLocalDateTime(ev.startTime);
  const e = IcsCore.parseLocalDateTime(ev.endTime);
  if (!s) return '';
  const sd = new Date(Date.UTC(s.y, s.mo - 1, s.d));
  el('tileMonth').textContent = new Intl.DateTimeFormat(locale, { month: 'short', timeZone: 'UTC' }).format(sd).toUpperCase();
  el('tileDay').textContent = String(s.d);
  el('tileDow').textContent = new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' }).format(sd);
  const datePart = new Intl.DateTimeFormat(locale, { year: 'numeric', month: 'short', day: 'numeric', weekday: 'short', timeZone: 'UTC' }).format(sd);
  const st = `${String(s.h).padStart(2, '0')}:${String(s.mi).padStart(2, '0')}`;
  let timeRange = st;
  if (e) {
    const et = `${String(e.h).padStart(2, '0')}:${String(e.mi).padStart(2, '0')}`;
    const sameDay = s.y === e.y && s.mo === e.mo && s.d === e.d;
    timeRange = sameDay ? `${st}–${et}` : `${st} – ${ev.endTime.replace('T', ' ')}`;
  }
  const tzSuffix = ev.tzMode === 'floating' ? '' : ` (${ev.tzMode === 'utc' ? 'UTC' : ev.timeZone})`;
  return `${datePart} · ${timeRange}${tzSuffix}`;
}

function renderPreview() {
  const ev = state.event;
  const built = IcsCore.buildEventIcs(ev);
  state.lastBuilt = built;

  el('durationBadge').textContent = formatDurationLabel();
  el('previewTitle').textContent = ev.title.trim() || tr('untitledPreview');
  el('previewTime').textContent = formatPreviewTimeAndTile();

  const recurText = formatRecurrenceSummary();
  el('previewRecur').hidden = !recurText;
  el('previewRecur').textContent = recurText;

  el('previewLocation').textContent = ev.location.trim() || tr('noLocation');

  const badges = el('previewBadges');
  badges.innerHTML = '';
  if (ev.allDay) addMiniBadge(badges, tr('badgeAllDay'));
  if (built.hasRecurrence) addMiniBadge(badges, tr('badgeRecurring'));
  if (ev.alarms.length > 0) addMiniBadge(badges, tr('badgeAlarms', { n: ev.alarms.length }));
  if (ev.status !== 'CONFIRMED') addMiniBadge(badges, tr('status' + ev.status));

  const valBox = el('validationBox');
  const msgs = [...built.errors.map(k => tr(k)), ...built.warnings.map(k => tr(k))];
  valBox.hidden = msgs.length === 0;
  valBox.textContent = msgs.join(' ');

  const hasError = built.errors.length > 0;
  el('downloadIcs').disabled = hasError;
  el('copyIcs').disabled = hasError;
  el('copyLink').disabled = hasError;

  const links = IcsCore.buildCalendarLinks(ev);
  const linkMap = {
    linkGoogle: links.google,
    linkOutlookLive: links.outlookLive,
    linkOutlookOffice: links.outlookOffice,
    linkYahoo: links.yahoo
  };
  for (const [id, url] of Object.entries(linkMap)) {
    const a = el(id);
    a.setAttribute('href', url);
    a.setAttribute('aria-disabled', hasError ? 'true' : 'false');
  }

  const caveat = el('linkCaveat');
  if (built.hasRecurrence) {
    caveat.hidden = false;
    caveat.textContent = tr('linkCaveatRecur');
  } else if (built.hasAlarm) {
    caveat.hidden = false;
    caveat.textContent = tr('linkCaveatAlarm');
  } else {
    caveat.hidden = true;
    caveat.textContent = '';
  }

  const metaParts = [
    tr('metaRfc'),
    tr('metaLines', { n: built.lineCount }),
    tr('metaFolded', { n: built.foldedCount })
  ];
  if (ev.allDay) metaParts.push(tr('metaAllDayNote'));
  el('rawMeta').textContent = metaParts.join(' · ');
  el('icsOutput').textContent = built.ics;
}

function addMiniBadge(parent, text) {
  const span = document.createElement('span');
  span.className = 'mini-badge';
  span.textContent = text;
  parent.append(span);
}

function renderTemplates() {
  const list = el('templateList');
  list.innerHTML = '';
  el('templatesCount').textContent = tr('templatesCount', { n: state.templates.length });
  el('templatesEmpty').hidden = state.templates.length > 0;
  for (const tpl of state.templates) {
    const li = document.createElement('li');
    li.className = 'template-item';

    const meta = document.createElement('div');
    meta.className = 'template-meta';
    const name = document.createElement('span');
    name.className = 'template-name';
    name.textContent = tpl.name;
    const sub = document.createElement('span');
    sub.className = 'template-sub';
    sub.textContent = tpl.event.allDay
      ? `${tpl.event.startDate} · ${tr('badgeAllDay')}`
      : `${tpl.event.startTime.replace('T', ' ')}${tpl.event.freq !== 'NONE' ? ' · ' + tr('freq' + tpl.event.freq) : ''}`;
    meta.append(name, sub);

    const btns = document.createElement('div');
    btns.className = 'template-btns';
    const loadBtn = document.createElement('button');
    loadBtn.type = 'button';
    loadBtn.className = 'secondary-btn compact-btn';
    loadBtn.textContent = tr('btnLoadTemplate');
    loadBtn.onclick = () => {
      state.event = IcsCore.sanitizeEvent({ ...tpl.event, uid: IcsCore.generateUid() });
      dirtySinceLoad = false;
      syncInputsFromEvent();
      saveDraftAndRender();
      showToast(tr('toastTemplateLoaded', { name: tpl.name }));
    };

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'ghost-btn danger-text compact-btn';
    delBtn.textContent = tr('btnDeleteTemplate');
    delBtn.onclick = async () => {
      if (!(await openConfirmDialog(tr('confirmDeleteTemplate', { name: tpl.name }), tr('btnDeleteTemplate')))) return;
      state.templates = state.templates.filter(item => item.id !== tpl.id);
      writeJsonStorage(TEMPLATES_KEY, state.templates);
      renderTemplates();
      showToast(tr('toastTemplateDeleted'));
    };

    btns.append(loadBtn, delBtn);
    li.append(meta, btns);
    list.append(li);
  }
}

function saveDraftAndRender() {
  writeJsonStorage(DRAFT_KEY, state.event);
  updateVisibility();
  renderPreview();
}

function bindField(id, handler) {
  const node = el(id);
  const evt = node.tagName === 'SELECT' || node.type === 'checkbox' || node.type === 'date' || node.type === 'datetime-local'
    ? 'change'
    : 'input';
  node.addEventListener(evt, () => {
    dirtySinceLoad = true;
    handler(node);
    saveDraftAndRender();
  });
  if (evt === 'change' && (node.type === 'date' || node.type === 'datetime-local')) {
    node.addEventListener('input', () => {
      dirtySinceLoad = true;
      handler(node);
      saveDraftAndRender();
    });
  }
}

bindField('evTitle', n => { state.event.title = n.value; });
bindField('evLocation', n => { state.event.location = n.value; });
bindField('evDescription', n => { state.event.description = n.value; });
bindField('evAllDay', n => {
  const toAllDay = n.checked;
  state.event.allDay = toAllDay;
  if (toAllDay) {
    state.event.startDate = state.event.startTime.slice(0, 10) || state.event.startDate;
    state.event.endDate = state.event.endTime.slice(0, 10) || state.event.startDate;
    if (IcsCore.diffDaysLocal(state.event.startDate, state.event.endDate) < 0) {
      state.event.endDate = state.event.startDate;
    }
  } else {
    state.event.startTime = `${state.event.startDate}T09:00`;
    state.event.endTime = IcsCore.addMinutesToLocalDateTime(state.event.startTime, state.lastDurationMinutes || 60);
  }
  el('evStartDate').value = state.event.startDate;
  el('evEndDate').value = state.event.endDate;
  el('evStartTime').value = state.event.startTime;
  el('evEndTime').value = state.event.endTime;
});

bindField('evStartTime', n => {
  if (!IcsCore.parseLocalDateTime(n.value)) return;
  const oldDur = state.lastDurationMinutes || 60;
  state.event.startTime = n.value.slice(0, 16);
  const nextEnd = IcsCore.addMinutesToLocalDateTime(state.event.startTime, oldDur);
  if (nextEnd) {
    state.event.endTime = nextEnd;
    el('evEndTime').value = nextEnd;
  }
});

bindField('evEndTime', n => {
  if (!IcsCore.parseLocalDateTime(n.value)) return;
  state.event.endTime = n.value.slice(0, 16);
  const dur = IcsCore.diffMinutesLocal(state.event.startTime, state.event.endTime);
  if (dur > 0) state.lastDurationMinutes = dur;
});

bindField('evStartDate', n => {
  if (!IcsCore.parseLocalDate(n.value)) return;
  state.event.startDate = n.value;
  const nextEnd = IcsCore.addDaysToDate(n.value, Math.max(0, state.lastDurationDays));
  if (nextEnd) {
    state.event.endDate = nextEnd;
    el('evEndDate').value = nextEnd;
  }
});

bindField('evEndDate', n => {
  if (!IcsCore.parseLocalDate(n.value)) return;
  state.event.endDate = n.value;
  const days = IcsCore.diffDaysLocal(state.event.startDate, state.event.endDate);
  if (days >= 0) state.lastDurationDays = days;
});

bindField('evTimezone', n => { state.event.timeZone = n.value; });
bindField('evTzMode', n => { state.event.tzMode = n.value; });

bindField('evFreq', n => {
  state.event.freq = n.value;
  if (n.value === 'WEEKLY' && state.event.byDay.length === 0) {
    const startDate = state.event.allDay ? state.event.startDate : state.event.startTime.slice(0, 10);
    state.event.byDay = [IcsCore.getWeekdayCodeFromDate(startDate)];
    for (const btn of el('weekdayButtons').querySelectorAll('button[data-day]')) {
      btn.setAttribute('aria-pressed', state.event.byDay.includes(btn.dataset.day) ? 'true' : 'false');
    }
  }
});

bindField('evInterval', n => {
  const num = Math.max(1, Math.min(99, Math.round(Number(n.value) || 1)));
  state.event.interval = num;
});

bindField('evRepeatEnd', n => {
  state.event.repeatEnd = n.value;
  if (n.value === 'until' && !state.event.repeatUntil) {
    const base = state.event.allDay ? state.event.startDate : state.event.startTime.slice(0, 10);
    const suggested = IcsCore.addDaysToDate(base, 30);
    state.event.repeatUntil = suggested;
    el('evRepeatUntil').value = suggested;
  }
});

bindField('evRepeatCount', n => {
  state.event.repeatCount = Math.max(1, Math.min(999, Math.round(Number(n.value) || 1)));
});

bindField('evRepeatUntil', n => { state.event.repeatUntil = n.value; });
bindField('evUrl', n => { state.event.url = n.value; });
bindField('evOrgName', n => { state.event.organizerName = n.value; });
bindField('evOrgEmail', n => { state.event.organizerEmail = n.value; });
bindField('evAttendees', n => { state.event.attendees = n.value; });
bindField('evStatus', n => { state.event.status = n.value; });
bindField('evTransp', n => { state.event.transp = n.value; });
bindField('evFilename', n => { state.event.filename = n.value; });

for (const btn of el('durationButtons').querySelectorAll('button[data-duration]')) {
  btn.addEventListener('click', () => {
    const mins = Number(btn.dataset.duration);
    if (!Number.isFinite(mins) || mins <= 0) return;
    dirtySinceLoad = true;
    state.lastDurationMinutes = mins;
    state.event.endTime = IcsCore.addMinutesToLocalDateTime(state.event.startTime, mins);
    el('evEndTime').value = state.event.endTime;
    saveDraftAndRender();
  });
}

for (const btn of el('weekdayButtons').querySelectorAll('button[data-day]')) {
  btn.addEventListener('click', () => {
    dirtySinceLoad = true;
    const day = btn.dataset.day;
    const has = state.event.byDay.includes(day);
    if (has && state.event.byDay.length > 1) {
      state.event.byDay = state.event.byDay.filter(d => d !== day);
    } else if (!has) {
      state.event.byDay = IcsCore.WEEKDAYS.filter(d => state.event.byDay.includes(d) || d === day);
    }
    for (const b of el('weekdayButtons').querySelectorAll('button[data-day]')) {
      b.setAttribute('aria-pressed', state.event.byDay.includes(b.dataset.day) ? 'true' : 'false');
    }
    saveDraftAndRender();
  });
}

el('eventForm').addEventListener('submit', e => e.preventDefault());

el('regenUid').addEventListener('click', () => {
  state.event.uid = IcsCore.generateUid();
  el('evUidDisplay').textContent = state.event.uid;
  saveDraftAndRender();
  showToast(tr('toastUidRenewed'));
});

el('resetEvent').addEventListener('click', async () => {
  const hasContent = Boolean(state.event.title.trim() || state.event.location.trim() || state.event.description.trim());
  if (hasContent && !(await openConfirmDialog(tr('confirmReset'), tr('btnResetEvent')))) return;
  const tz = state.event.timeZone || IcsCore.detectLocalTimezone();
  const slot = IcsCore.getSamplePresets(currentLang())[0].event;
  state.event = IcsCore.sanitizeEvent({
    uid: IcsCore.generateUid(),
    title: '',
    allDay: false,
    startDate: slot.startDate,
    endDate: slot.startDate,
    startTime: slot.startTime,
    endTime: IcsCore.addMinutesToLocalDateTime(slot.startTime, 60),
    timeZone: tz,
    tzMode: 'tzid',
    alarms: [15]
  }, tz);
  dirtySinceLoad = false;
  syncInputsFromEvent();
  saveDraftAndRender();
  el('evTitle').focus();
  showToast(tr('toastReset'));
});

el('downloadIcs').addEventListener('click', () => {
  const built = IcsCore.buildEventIcs(state.event);
  if (built.errors.length > 0) return;
  const blob = new Blob([built.ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.setAttribute('href', url);
  a.download = built.filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast(tr('toastDownloaded', { name: built.filename }));
});

async function copyText(text) {
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {}
  }
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.append(ta);
  ta.select();
  const ok = document.execCommand('copy');
  ta.remove();
  return ok;
}

el('copyIcs').addEventListener('click', async () => {
  const built = IcsCore.buildEventIcs(state.event);
  if (built.errors.length > 0) return;
  try {
    await copyText(built.ics);
    showToast(tr('toastCopiedIcs'));
  } catch {
    el('rawDetails').open = true;
    showToast(tr('toastCopyFailed'));
  }
});

el('copyLink').addEventListener('click', async () => {
  const built = IcsCore.buildEventIcs(state.event);
  if (built.errors.length > 0) return;
  const hash = IcsCore.encodeEventHash(state.event);
  const base = location.href.split('#')[0];
  const url = base + hash;
  try {
    await copyText(url);
    showToast(tr('toastCopiedLink'));
  } catch {
    showToast(tr('toastCopyFailed'));
  }
});

el('saveTemplate').addEventListener('click', async () => {
  const defaultName = state.event.title.trim() || tr('untitledPreview');
  const entered = await openTemplateNameDialog(defaultName);
  if (entered === null) return;
  const name = entered.trim().slice(0, 80) || defaultName;
  const entry = {
    id: 'tpl-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6),
    name,
    savedAt: new Date().toISOString(),
    event: IcsCore.sanitizeEvent({ ...state.event, uid: IcsCore.generateUid() })
  };
  state.templates = IcsCore.sanitizeTemplates([entry, ...state.templates]);
  writeJsonStorage(TEMPLATES_KEY, state.templates);
  renderTemplates();
  showToast(tr('toastTemplateSaved', { name }));
});

el('exportJson').addEventListener('click', () => {
  const json = IcsCore.exportTemplatesBackup(state.templates);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.setAttribute('href', url);
  a.download = 'ics-builder-templates.json';
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast(tr('toastExportedJson', { n: state.templates.length }));
});

el('importJson').addEventListener('click', () => {
  el('importJsonInput').value = '';
  el('importJsonInput').click();
});

el('importJsonInput').addEventListener('change', async e => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const text = await file.text();
    const imported = IcsCore.importTemplatesBackup(text);
    if (!imported) {
      showToast(tr('toastImportFailed'));
      return;
    }
    state.templates = IcsCore.sanitizeTemplates([...imported, ...state.templates]);
    writeJsonStorage(TEMPLATES_KEY, state.templates);
    renderTemplates();
    showToast(tr('toastImportedJson', { n: imported.length }));
  } catch {
    showToast(tr('toastImportFailed'));
  }
});

function translate() {
  const code = currentLang();
  const t = messages[code];
  document.documentElement.lang = code;
  document.documentElement.dir = code === 'ar' ? 'rtl' : 'ltr';
  document.title = t.appTitle;
  const descMeta = document.querySelector('meta[name="description"]');
  if (descMeta) descMeta.setAttribute('content', t.metaDescription);
  language.options[0].textContent = t.auto;
  language.value = choice || 'auto';
  for (const id of ['language', 'help', 'close']) el(id).setAttribute('aria-label', t[id]);
  for (const node of document.querySelectorAll('[data-text]')) {
    const key = node.dataset.text;
    if (t[key] !== undefined) node.textContent = t[key];
  }
  for (const node of document.querySelectorAll('[data-placeholder]')) {
    const key = node.dataset.placeholder;
    if (t[key] !== undefined) node.setAttribute('placeholder', t[key]);
  }
  const fb = el('feedback');
  if (fb) {
    const ver = typeof RELEASE === 'string' ? RELEASE : '';
    const params = new URLSearchParams({ app: 'ics-builder', v: ver, lang: code });
    fb.setAttribute('href', 'https://peterkuo.github.io/webApps/feedback/?' + params.toString());
  }
  renderSampleButtons();
  renderAlarmButtons();
  renderTemplates();
  updateVisibility();
  renderPreview();
}

language.onchange = () => {
  choice = matchLanguage(language.value);
  try {
    if (choice) localStorage.setItem(LANG_KEY, choice);
    else localStorage.removeItem(LANG_KEY);
  } catch {}
  if (location.protocol !== 'file:') {
    const url = new URL(location.href);
    url.searchParams.delete('lang');
    history.replaceState(null, '', url);
  }
  translate();
};

el('confirmOkBtn').addEventListener('click', () => finishConfirm(true));
el('confirmCancelBtn').addEventListener('click', () => finishConfirm(false));
confirmDialog.addEventListener('close', () => { if (confirmResolver) finishConfirm(false); });
el('templateNameForm').addEventListener('submit', e => {
  e.preventDefault();
  finishTemplateName(el('templateNameInput').value);
});
el('templateNameCancelBtn').addEventListener('click', () => finishTemplateName(null));
templateNameDialog.addEventListener('close', () => { if (templateNameResolver) finishTemplateName(null); });
el('helpShareBtn').addEventListener('click', async () => {
  const url = /^https?:$/.test(location.protocol) ? location.origin + location.pathname : 'https://peterkuo.github.io/ics-builder/';
  const title = messages[currentLang()].appTitle;
  if (typeof navigator.share === 'function') {
    try { await navigator.share({ title, url }); return; } catch (err) { if (err?.name === 'AbortError') return; }
  }
  const ok = await copyText(url);
  showToast(ok ? tr('toastShareCopied') : tr('toastCopyFailed'));
});

window.addEventListener('languagechange', () => { if (!choice) translate(); });
el('help').onclick = () => dialog.showModal();

syncInputsFromEvent();
translate();
if (init.source === 'hash') {
  showToast(tr('toastLoadedFromLink'));
}
