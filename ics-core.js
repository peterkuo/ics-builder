'use strict';

(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.IcsCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const MAX_OCTETS = 75;
  const MAX_TEMPLATES = 50;
  const MAX_HASH_LEN = 16384;
  const WEEKDAYS = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];
  const REMINDER_PRESETS = [0, 5, 10, 15, 30, 60, 120, 1440, 2880];
  const STATUS_VALUES = ['CONFIRMED', 'TENTATIVE', 'CANCELLED'];
  const TRANSP_VALUES = ['OPAQUE', 'TRANSPARENT'];
  const FREQ_VALUES = ['NONE', 'DAILY', 'WEEKLY', 'WEEKDAYS', 'MONTHLY', 'YEARLY'];
  const TIMEZONE_MODES = ['tzid', 'utc', 'floating'];

  const COMMON_TIMEZONES = [
    'UTC',
    'Asia/Taipei',
    'Asia/Hong_Kong',
    'Asia/Tokyo',
    'Asia/Seoul',
    'Asia/Singapore',
    'Asia/Shanghai',
    'Asia/Bangkok',
    'Asia/Kolkata',
    'Asia/Dubai',
    'Europe/London',
    'Europe/Dublin',
    'Europe/Paris',
    'Europe/Berlin',
    'Europe/Zurich',
    'Europe/Amsterdam',
    'Europe/Madrid',
    'Europe/Rome',
    'Europe/Stockholm',
    'America/New_York',
    'America/Chicago',
    'America/Denver',
    'America/Los_Angeles',
    'America/Toronto',
    'America/Vancouver',
    'America/Sao_Paulo',
    'America/Mexico_City',
    'Australia/Sydney',
    'Australia/Melbourne',
    'Pacific/Auckland'
  ];

  const encoder = typeof TextEncoder !== 'undefined' ? new TextEncoder() : null;
  const decoder = typeof TextDecoder !== 'undefined' ? new TextDecoder('utf-8', { fatal: false }) : null;

  function utf8BytesLength(str) {
    if (encoder) return encoder.encode(str).length;
    let bytes = 0;
    for (const ch of str) {
      const cp = ch.codePointAt(0);
      if (cp <= 0x7f) bytes += 1;
      else if (cp <= 0x7ff) bytes += 2;
      else if (cp <= 0xffff) bytes += 3;
      else bytes += 4;
    }
    return bytes;
  }

  function detectLocalTimezone() {
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (tz && isValidTimeZone(tz)) return tz;
    } catch {}
    return 'UTC';
  }

  function isValidTimeZone(tz) {
    if (typeof tz !== 'string' || !tz.trim()) return false;
    if (tz === 'UTC') return true;
    try {
      new Intl.DateTimeFormat('en-US', { timeZone: tz }).format(0);
      return true;
    } catch {
      return false;
    }
  }

  function getTimezoneOptions(currentTz) {
    const set = new Set(COMMON_TIMEZONES);
    const local = detectLocalTimezone();
    if (local) set.add(local);
    if (currentTz && isValidTimeZone(currentTz)) set.add(currentTz);
    return Array.from(set);
  }

  function pad2(n) {
    return String(Math.trunc(Math.abs(n))).padStart(2, '0');
  }

  function pad4(n) {
    return String(Math.trunc(n)).padStart(4, '0');
  }

  function parseLocalDate(str) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(str || '').trim());
    if (!m) return null;
    const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
    const check = new Date(Date.UTC(y, mo - 1, d));
    if (check.getUTCFullYear() !== y || check.getUTCMonth() + 1 !== mo || check.getUTCDate() !== d) return null;
    return { y, mo, d };
  }

  function parseLocalDateTime(str) {
    const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(String(str || '').trim());
    if (!m) return null;
    const datePart = parseLocalDate(`${m[1]}-${m[2]}-${m[3]}`);
    if (!datePart) return null;
    const h = Number(m[4]), mi = Number(m[5]), s = Number(m[6] || 0);
    if (h > 23 || mi > 59 || s > 59) return null;
    return { ...datePart, h, mi, s };
  }

  function formatDateInput(y, mo, d) {
    return `${pad4(y)}-${pad2(mo)}-${pad2(d)}`;
  }

  function formatDateTimeInput(y, mo, d, h, mi) {
    return `${pad4(y)}-${pad2(mo)}-${pad2(d)}T${pad2(h)}:${pad2(mi)}`;
  }

  function formatDateCompact(y, mo, d) {
    return `${pad4(y)}${pad2(mo)}${pad2(d)}`;
  }

  function formatDateTimeCompact(y, mo, d, h, mi, s = 0) {
    return `${pad4(y)}${pad2(mo)}${pad2(d)}T${pad2(h)}${pad2(mi)}${pad2(s)}`;
  }

  function formatUtcStamp(date) {
    const d = date instanceof Date ? date : new Date(date);
    return (
      pad4(d.getUTCFullYear()) +
      pad2(d.getUTCMonth() + 1) +
      pad2(d.getUTCDate()) +
      'T' +
      pad2(d.getUTCHours()) +
      pad2(d.getUTCMinutes()) +
      pad2(d.getUTCSeconds()) +
      'Z'
    );
  }

  function addDaysToDate(dateStr, deltaDays) {
    const p = parseLocalDate(dateStr);
    if (!p) return '';
    const d = new Date(Date.UTC(p.y, p.mo - 1, p.d + deltaDays));
    return formatDateInput(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
  }

  function addMinutesToLocalDateTime(dtStr, minutes) {
    const p = parseLocalDateTime(dtStr);
    if (!p) return '';
    const ms = Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi, p.s) + minutes * 60000;
    const d = new Date(ms);
    return formatDateTimeInput(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes());
  }

  function diffMinutesLocal(startStr, endStr) {
    const a = parseLocalDateTime(startStr);
    const b = parseLocalDateTime(endStr);
    if (!a || !b) return 0;
    const am = Date.UTC(a.y, a.mo - 1, a.d, a.h, a.mi, a.s);
    const bm = Date.UTC(b.y, b.mo - 1, b.d, b.h, b.mi, b.s);
    return Math.round((bm - am) / 60000);
  }

  function diffDaysLocal(startDateStr, endDateStr) {
    const a = parseLocalDate(startDateStr);
    const b = parseLocalDate(endDateStr);
    if (!a || !b) return 0;
    const am = Date.UTC(a.y, a.mo - 1, a.d);
    const bm = Date.UTC(b.y, b.mo - 1, b.d);
    return Math.round((bm - am) / 86400000);
  }

  function getWeekdayCodeFromDate(dateStr) {
    const p = parseLocalDate(dateStr);
    if (!p) return 'MO';
    const day = new Date(Date.UTC(p.y, p.mo - 1, p.d)).getUTCDay(); // 0=Sun..6=Sat
    return ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'][day];
  }

  const dtfCache = new Map();
  function getPartsFormatter(timeZone) {
    let fmt = dtfCache.get(timeZone);
    if (!fmt) {
      fmt = new Intl.DateTimeFormat('en-US', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hourCycle: 'h23'
      });
      dtfCache.set(timeZone, fmt);
    }
    return fmt;
  }

  function getLocalParts(utcMs, timeZone) {
    const parts = getPartsFormatter(timeZone).formatToParts(new Date(utcMs));
    const map = {};
    for (const part of parts) {
      if (part.type !== 'literal') map[part.type] = Number(part.value);
    }
    const hour = map.hour === 24 ? 0 : map.hour;
    return {
      y: map.year,
      mo: map.month,
      d: map.day,
      h: hour,
      mi: map.minute,
      s: map.second
    };
  }

  function getTzName(utcMs, timeZone) {
    try {
      const parts = new Intl.DateTimeFormat('en-US', {
        timeZone,
        timeZoneName: 'short'
      }).formatToParts(new Date(utcMs));
      const found = parts.find(p => p.type === 'timeZoneName')?.value || '';
      const cleaned = found.replace(/[^A-Za-z0-9+\-]/g, '');
      return cleaned || formatOffset(getOffsetMinutes(utcMs, timeZone));
    } catch {
      return formatOffset(getOffsetMinutes(utcMs, timeZone));
    }
  }

  function getOffsetMinutes(utcMs, timeZone) {
    if (timeZone === 'UTC') return 0;
    const lp = getLocalParts(utcMs, timeZone);
    const asUtc = Date.UTC(lp.y, lp.mo - 1, lp.d, lp.h, lp.mi, lp.s);
    const roundedUtc = Math.floor(utcMs / 1000) * 1000;
    return Math.round((asUtc - roundedUtc) / 60000);
  }

  function formatOffset(offsetMinutes) {
    const sign = offsetMinutes < 0 ? '-' : '+';
    const abs = Math.abs(Math.round(offsetMinutes));
    const hh = Math.floor(abs / 60);
    const mm = abs % 60;
    return `${sign}${pad2(hh)}${pad2(mm)}`;
  }

  function formatOffsetColon(offsetMinutes) {
    const sign = offsetMinutes < 0 ? '-' : '+';
    const abs = Math.abs(Math.round(offsetMinutes));
    const hh = Math.floor(abs / 60);
    const mm = abs % 60;
    return `${sign}${pad2(hh)}:${pad2(mm)}`;
  }

  function localWallTimeToUtcDate(dtStr, timeZone) {
    const p = parseLocalDateTime(dtStr);
    if (!p) return null;
    const targetAsUtc = Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi, p.s);
    if (!timeZone || timeZone === 'UTC') return new Date(targetAsUtc);
    let guess = targetAsUtc;
    for (let i = 0; i < 3; i++) {
      const off = getOffsetMinutes(guess, timeZone);
      const next = targetAsUtc - off * 60000;
      if (next === guess) break;
      guess = next;
    }
    return new Date(guess);
  }

  function formatIsoWithOffset(dtStr, timeZone) {
    const utc = localWallTimeToUtcDate(dtStr, timeZone);
    if (!utc) return '';
    const p = parseLocalDateTime(dtStr);
    const off = getOffsetMinutes(utc.getTime(), timeZone);
    return `${pad4(p.y)}-${pad2(p.mo)}-${pad2(p.d)}T${pad2(p.h)}:${pad2(p.mi)}:00${formatOffsetColon(off)}`;
  }

  function buildVTimezone(timeZone, refYear) {
    if (!timeZone || timeZone === 'UTC' || !isValidTimeZone(timeZone)) return [];
    const year = Number.isInteger(refYear) && refYear >= 1970 && refYear <= 2100 ? refYear : new Date().getUTCFullYear();
    const startMs = Date.UTC(year, 0, 1, 0, 0, 0);
    const endMs = Date.UTC(year + 1, 0, 1, 0, 0, 0);
    const stepMs = 12 * 3600000;
    const transitions = [];
    let prevOff = getOffsetMinutes(startMs, timeZone);
    let prevMs = startMs;
    for (let ms = startMs + stepMs; ms <= endMs; ms += stepMs) {
      const off = getOffsetMinutes(ms, timeZone);
      if (off !== prevOff) {
        let lo = prevMs, hi = ms;
        while (hi - lo > 60000) {
          const mid = Math.floor((lo + hi) / 120000) * 60000;
          if (getOffsetMinutes(mid, timeZone) === prevOff) lo = mid;
          else hi = mid;
        }
        transitions.push({
          utcMs: hi,
          fromOff: prevOff,
          toOff: off
        });
        prevOff = off;
      }
      prevMs = ms;
    }

    const lines = ['BEGIN:VTIMEZONE', `TZID:${timeZone}`];
    if (transitions.length === 0) {
      const off = getOffsetMinutes(startMs, timeZone);
      const name = getTzName(startMs, timeZone);
      lines.push(
        'BEGIN:STANDARD',
        'DTSTART:19700101T000000',
        `TZOFFSETFROM:${formatOffset(off)}`,
        `TZOFFSETTO:${formatOffset(off)}`,
        `TZNAME:${name}`,
        'END:STANDARD'
      );
    } else {
      for (const tr of transitions) {
        const isDaylight = tr.toOff > tr.fromOff;
        const kind = isDaylight ? 'DAYLIGHT' : 'STANDARD';
        // Local wall time at the instant of transition uses the pre-transition offset.
        const preLocal = new Date(tr.utcMs + tr.fromOff * 60000);
        const y = preLocal.getUTCFullYear();
        const mo = preLocal.getUTCMonth() + 1;
        const d = preLocal.getUTCDate();
        const h = preLocal.getUTCHours();
        const mi = preLocal.getUTCMinutes();
        const dow = preLocal.getUTCDay(); // 0=SU..6=SA
        const dowCode = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'][dow];
        const nth = Math.floor((d - 1) / 7) + 1;
        const daysInMonth = new Date(Date.UTC(y, mo, 0)).getUTCDate();
        const byDay = d + 7 > daysInMonth ? `-1${dowCode}` : `${nth}${dowCode}`;
        const name = getTzName(tr.utcMs + 60000, timeZone);
        lines.push(
          `BEGIN:${kind}`,
          `TZOFFSETFROM:${formatOffset(tr.fromOff)}`,
          `TZOFFSETTO:${formatOffset(tr.toOff)}`,
          `TZNAME:${name}`,
          `DTSTART:${formatDateTimeCompact(y, mo, d, h, mi, 0)}`,
          `RRULE:FREQ=YEARLY;BYMONTH=${mo};BYDAY=${byDay}`,
          `END:${kind}`
        );
      }
    }
    lines.push('END:VTIMEZONE');
    return lines;
  }

  function escapeIcsText(value) {
    return String(value ?? '')
      .replace(/\r\n|\r|\n/g, '\n')
      .replace(/\\/g, '\\\\')
      .replace(/;/g, '\\;')
      .replace(/,/g, '\\,')
      .replace(/\n/g, '\\n');
  }

  function sanitizeParamValue(value) {
    return String(value ?? '').replace(/[\r\n":;]/g, ' ').trim();
  }

  function sanitizeEmail(value) {
    const cleaned = String(value ?? '').trim().replace(/^mailto:/i, '');
    if (!cleaned) return '';
    return /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(cleaned) ? cleaned : '';
  }

  function sanitizeUrl(value) {
    const trimmed = String(value ?? '').trim();
    if (!trimmed) return '';
    try {
      const u = new URL(trimmed);
      if (u.protocol === 'https:' || u.protocol === 'http:') return u.href;
    } catch {}
    return '';
  }

  function foldLine(line) {
    const raw = String(line ?? '').replace(/\r|\n/g, '');
    if (utf8BytesLength(raw) <= MAX_OCTETS) return [raw];
    const parts = [];
    let current = '';
    let currentBytes = 0;
    let limit = MAX_OCTETS;
    for (const ch of raw) {
      const chBytes = utf8BytesLength(ch);
      if (current && currentBytes + chBytes > limit) {
        parts.push(current);
        current = ch;
        currentBytes = chBytes;
        limit = MAX_OCTETS - 1; // Leading space counts toward the 75-octet limit.
      } else {
        current += ch;
        currentBytes += chBytes;
      }
    }
    if (current) parts.push(current);
    return parts.map((p, idx) => (idx === 0 ? p : ' ' + p));
  }

  function generateUid() {
    let token = '';
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      token = crypto.randomUUID();
    } else if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      const bytes = new Uint8Array(16);
      crypto.getRandomValues(bytes);
      token = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
    } else {
      token = Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12);
    }
    return `ics-${token}@ics-builder.local`;
  }

  function slugifyFilename(title) {
    const cleaned = String(title ?? '')
      .trim()
      .replace(/[<>:"/\\|?*\x00-\x1f]+/g, '-')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^\.+|[.\-\s]+$/g, '')
      .slice(0, 60);
    return (cleaned || 'event') + '.ics';
  }

  function cleanFilenameInput(name, fallbackTitle) {
    const raw = String(name ?? '').trim().replace(/\.ics$/i, '');
    return slugifyFilename(raw || fallbackTitle || 'event');
  }

  function formatTrigger(minutes) {
    const m = Math.max(0, Math.round(Number(minutes) || 0));
    if (m === 0) return 'PT0S';
    if (m % 1440 === 0) return `-P${m / 1440}D`;
    if (m % 60 === 0) return `-PT${m / 60}H`;
    return `-PT${m}M`;
  }

  function normalizeAlarms(alarms) {
    if (!Array.isArray(alarms)) return [];
    const seen = new Set();
    const out = [];
    for (const val of alarms) {
      const n = Math.round(Number(val));
      if (!Number.isFinite(n) || n < 0 || n > 43200 || seen.has(n)) continue;
      seen.add(n);
      out.push(n);
      if (out.length >= 2) break;
    }
    return out;
  }

  function parseAttendees(input) {
    if (Array.isArray(input)) input = input.join('\n');
    const items = String(input ?? '')
      .split(/[\n,;]+/)
      .map(s => s.trim())
      .filter(Boolean);
    const out = [];
    const seen = new Set();
    for (const entry of items) {
      let name = '';
      let email = '';
      const bracketMatch = /^(.*)<([^>]+)>$/.exec(entry);
      if (bracketMatch) {
        name = sanitizeParamValue(bracketMatch[1]);
        email = sanitizeEmail(bracketMatch[2]);
      } else {
        email = sanitizeEmail(entry);
      }
      if (!email) continue;
      const key = email.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ name, email });
    }
    return out;
  }

  function buildRRule(event) {
    const freq = FREQ_VALUES.includes(event.freq) ? event.freq : 'NONE';
    if (freq === 'NONE') return '';
    const parts = [];
    const interval = Math.max(1, Math.min(99, Math.round(Number(event.interval) || 1)));
    if (freq === 'WEEKDAYS') {
      parts.push('FREQ=WEEKLY');
      parts.push('BYDAY=MO,TU,WE,TH,FR');
    } else {
      parts.push(`FREQ=${freq}`);
      if (interval > 1) parts.push(`INTERVAL=${interval}`);
      if (freq === 'WEEKLY') {
        const days = Array.isArray(event.byDay)
          ? WEEKDAYS.filter(d => event.byDay.includes(d))
          : [];
        if (days.length > 0) parts.push(`BYDAY=${days.join(',')}`);
      }
    }
    if (event.repeatEnd === 'count') {
      const count = Math.max(1, Math.min(999, Math.round(Number(event.repeatCount) || 1)));
      parts.push(`COUNT=${count}`);
    } else if (event.repeatEnd === 'until' && event.repeatUntil) {
      const p = parseLocalDate(event.repeatUntil);
      if (p) {
        if (event.allDay) {
          parts.push(`UNTIL=${formatDateCompact(p.y, p.mo, p.d)}`);
        } else {
          const endWall = `${event.repeatUntil}T23:59:59`;
          const tz = event.tzMode === 'floating' ? 'UTC' : (event.timeZone || 'UTC');
          const utc = localWallTimeToUtcDate(endWall, tz);
          if (utc) parts.push(`UNTIL=${formatUtcStamp(utc)}`);
        }
      }
    }
    return parts.join(';');
  }

  function sanitizeEvent(raw, fallbackTz) {
    const obj = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
    const tz = isValidTimeZone(obj.timeZone) ? obj.timeZone : (fallbackTz || detectLocalTimezone());
    const allDay = Boolean(obj.allDay);
    const freq = FREQ_VALUES.includes(obj.freq) ? obj.freq : 'NONE';
    const byDay = Array.isArray(obj.byDay)
      ? WEEKDAYS.filter(d => obj.byDay.includes(d))
      : [];
    const repeatEnd = ['never', 'count', 'until'].includes(obj.repeatEnd) ? obj.repeatEnd : 'never';
    const tzMode = TIMEZONE_MODES.includes(obj.tzMode) ? obj.tzMode : 'tzid';
    const status = STATUS_VALUES.includes(obj.status) ? obj.status : 'CONFIRMED';
    const transp = TRANSP_VALUES.includes(obj.transp) ? obj.transp : 'OPAQUE';

    const now = new Date();
    const fallbackStartDate = formatDateInput(now.getFullYear(), now.getMonth() + 1, now.getDate());
    const fallbackStartDT = `${fallbackStartDate}T10:00`;
    const fallbackEndDT = `${fallbackStartDate}T11:00`;

    return {
      uid: typeof obj.uid === 'string' && obj.uid.trim() && obj.uid.length <= 160 ? obj.uid.trim() : generateUid(),
      title: typeof obj.title === 'string' ? obj.title.slice(0, 200) : '',
      allDay,
      startDate: parseLocalDate(obj.startDate) ? obj.startDate : fallbackStartDate,
      endDate: parseLocalDate(obj.endDate) ? obj.endDate : fallbackStartDate,
      startTime: parseLocalDateTime(obj.startTime) ? obj.startTime.slice(0, 16) : fallbackStartDT,
      endTime: parseLocalDateTime(obj.endTime) ? obj.endTime.slice(0, 16) : fallbackEndDT,
      timeZone: tz,
      tzMode,
      location: typeof obj.location === 'string' ? obj.location.slice(0, 300) : '',
      description: typeof obj.description === 'string' ? obj.description.slice(0, 2000) : '',
      url: typeof obj.url === 'string' ? obj.url.slice(0, 500) : '',
      freq,
      interval: Math.max(1, Math.min(99, Math.round(Number(obj.interval) || 1))),
      byDay,
      repeatEnd,
      repeatCount: Math.max(1, Math.min(999, Math.round(Number(obj.repeatCount) || 5))),
      repeatUntil: parseLocalDate(obj.repeatUntil) ? obj.repeatUntil : '',
      alarms: normalizeAlarms(obj.alarms),
      organizerName: typeof obj.organizerName === 'string' ? obj.organizerName.slice(0, 100) : '',
      organizerEmail: typeof obj.organizerEmail === 'string' ? obj.organizerEmail.slice(0, 160) : '',
      attendees: typeof obj.attendees === 'string' ? obj.attendees.slice(0, 1000) : '',
      status,
      transp,
      filename: typeof obj.filename === 'string' ? obj.filename.slice(0, 80) : ''
    };
  }

  function validateEvent(event) {
    const errors = [];
    const warnings = [];
    if (!event.title.trim()) errors.push('errTitleRequired');
    if (event.allDay) {
      const s = parseLocalDate(event.startDate);
      const e = parseLocalDate(event.endDate);
      if (!s || !e) errors.push('errInvalidDate');
      else if (diffDaysLocal(event.startDate, event.endDate) < 0) errors.push('errEndBeforeStart');
    } else {
      const s = parseLocalDateTime(event.startTime);
      const e = parseLocalDateTime(event.endTime);
      if (!s || !e) errors.push('errInvalidDate');
      else if (diffMinutesLocal(event.startTime, event.endTime) <= 0) errors.push('errEndBeforeStart');
    }
    if (event.organizerEmail.trim() && !sanitizeEmail(event.organizerEmail)) {
      warnings.push('warnInvalidOrganizerEmail');
    }
    if (event.url.trim() && !sanitizeUrl(event.url)) {
      warnings.push('warnInvalidUrl');
    }
    if (event.freq !== 'NONE' && event.repeatEnd === 'until') {
      const startRef = event.allDay ? event.startDate : event.startTime.slice(0, 10);
      if (!event.repeatUntil || diffDaysLocal(startRef, event.repeatUntil) < 0) {
        errors.push('errInvalidUntil');
      }
    }
    return { errors, warnings };
  }

  function buildEventIcs(rawEvent, options = {}) {
    const event = sanitizeEvent(rawEvent);
    const { errors, warnings } = validateEvent(event);
    const now = options.now instanceof Date ? options.now : new Date();
    const alarmLabel = typeof options.alarmDescription === 'string' && options.alarmDescription.trim()
      ? options.alarmDescription.trim()
      : (event.title.trim() || 'Event reminder');

    const rawLines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//TaiOne//ICS Builder//EN',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH'
    ];

    const tz = event.timeZone || 'UTC';
    const useTzid = !event.allDay && event.tzMode === 'tzid' && tz !== 'UTC' && isValidTimeZone(tz);
    const useUtc = !event.allDay && (event.tzMode === 'utc' || (event.tzMode === 'tzid' && tz === 'UTC'));

    if (useTzid) {
      const s = parseLocalDateTime(event.startTime);
      rawLines.push(...buildVTimezone(tz, s ? s.y : now.getUTCFullYear()));
    }

    rawLines.push('BEGIN:VEVENT');
    rawLines.push(`UID:${event.uid}`);
    rawLines.push(`DTSTAMP:${formatUtcStamp(now)}`);

    if (event.allDay) {
      const s = parseLocalDate(event.startDate);
      const ePlusOneStr = addDaysToDate(event.endDate, 1);
      const e = parseLocalDate(ePlusOneStr);
      if (s && e) {
        rawLines.push(`DTSTART;VALUE=DATE:${formatDateCompact(s.y, s.mo, s.d)}`);
        rawLines.push(`DTEND;VALUE=DATE:${formatDateCompact(e.y, e.mo, e.d)}`);
      }
    } else {
      const s = parseLocalDateTime(event.startTime);
      const e = parseLocalDateTime(event.endTime);
      if (s && e) {
        if (useUtc) {
          const sUtc = localWallTimeToUtcDate(event.startTime, tz);
          const eUtc = localWallTimeToUtcDate(event.endTime, tz);
          if (sUtc && eUtc) {
            rawLines.push(`DTSTART:${formatUtcStamp(sUtc)}`);
            rawLines.push(`DTEND:${formatUtcStamp(eUtc)}`);
          }
        } else if (useTzid) {
          rawLines.push(`DTSTART;TZID=${tz}:${formatDateTimeCompact(s.y, s.mo, s.d, s.h, s.mi, 0)}`);
          rawLines.push(`DTEND;TZID=${tz}:${formatDateTimeCompact(e.y, e.mo, e.d, e.h, e.mi, 0)}`);
        } else {
          // Floating local time (no Z, no TZID).
          rawLines.push(`DTSTART:${formatDateTimeCompact(s.y, s.mo, s.d, s.h, s.mi, 0)}`);
          rawLines.push(`DTEND:${formatDateTimeCompact(e.y, e.mo, e.d, e.h, e.mi, 0)}`);
        }
      }
    }

    const rrule = buildRRule(event);
    if (rrule) rawLines.push(`RRULE:${rrule}`);

    rawLines.push(`SUMMARY:${escapeIcsText(event.title.trim() || 'Untitled Event')}`);
    if (event.location.trim()) rawLines.push(`LOCATION:${escapeIcsText(event.location.trim())}`);
    if (event.description.trim()) rawLines.push(`DESCRIPTION:${escapeIcsText(event.description.trim())}`);

    const cleanUrl = sanitizeUrl(event.url);
    if (cleanUrl) rawLines.push(`URL:${cleanUrl}`);

    rawLines.push(`STATUS:${event.status}`);
    rawLines.push(`TRANSP:${event.transp}`);

    const orgEmail = sanitizeEmail(event.organizerEmail);
    if (orgEmail) {
      const orgName = sanitizeParamValue(event.organizerName);
      rawLines.push(orgName ? `ORGANIZER;CN="${orgName}":mailto:${orgEmail}` : `ORGANIZER:mailto:${orgEmail}`);
    }

    for (const att of parseAttendees(event.attendees)) {
      rawLines.push(
        att.name
          ? `ATTENDEE;CN="${att.name}";ROLE=REQ-PARTICIPANT;RSVP=TRUE:mailto:${att.email}`
          : `ATTENDEE;ROLE=REQ-PARTICIPANT;RSVP=TRUE:mailto:${att.email}`
      );
    }

    for (const mins of event.alarms) {
      rawLines.push(
        'BEGIN:VALARM',
        'ACTION:DISPLAY',
        `TRIGGER:${formatTrigger(mins)}`,
        `DESCRIPTION:${escapeIcsText(alarmLabel)}`,
        'END:VALARM'
      );
    }

    rawLines.push('END:VEVENT', 'END:VCALENDAR');

    const foldedLines = [];
    let foldedCount = 0;
    let maxOctets = 0;
    for (const line of rawLines) {
      const chunks = foldLine(line);
      if (chunks.length > 1) foldedCount += chunks.length - 1;
      for (const c of chunks) {
        const len = utf8BytesLength(c);
        if (len > maxOctets) maxOctets = len;
        foldedLines.push(c);
      }
    }

    return {
      ics: foldedLines.join('\r\n') + '\r\n',
      filename: cleanFilenameInput(event.filename, event.title),
      lineCount: foldedLines.length,
      foldedCount,
      maxOctets,
      rrule,
      hasRecurrence: Boolean(rrule),
      hasAlarm: event.alarms.length > 0,
      errors,
      warnings
    };
  }

  function buildCalendarLinks(rawEvent) {
    const event = sanitizeEvent(rawEvent);
    const title = event.title.trim() || 'Untitled Event';
    const desc = event.description.trim();
    const loc = event.location.trim();
    const cleanUrl = sanitizeUrl(event.url);
    const fullDesc = cleanUrl && !desc.includes(cleanUrl) ? (desc ? `${desc}\n\n${cleanUrl}` : cleanUrl) : desc;
    const tz = event.timeZone || 'UTC';
    const rrule = buildRRule(event);

    // Google Calendar
    const gParams = new URLSearchParams();
    gParams.set('action', 'TEMPLATE');
    gParams.set('text', title);
    if (event.allDay) {
      const s = parseLocalDate(event.startDate);
      const ePlus = parseLocalDate(addDaysToDate(event.endDate, 1));
      if (s && ePlus) {
        gParams.set('dates', `${formatDateCompact(s.y, s.mo, s.d)}/${formatDateCompact(ePlus.y, ePlus.mo, ePlus.d)}`);
      }
    } else {
      const sUtc = localWallTimeToUtcDate(event.startTime, event.tzMode === 'floating' ? detectLocalTimezone() : tz);
      const eUtc = localWallTimeToUtcDate(event.endTime, event.tzMode === 'floating' ? detectLocalTimezone() : tz);
      if (sUtc && eUtc) {
        gParams.set('dates', `${formatUtcStamp(sUtc)}/${formatUtcStamp(eUtc)}`);
      }
      if (event.tzMode !== 'floating' && tz) gParams.set('ctz', tz);
    }
    if (fullDesc) gParams.set('details', fullDesc);
    if (loc) gParams.set('location', loc);
    if (rrule) gParams.set('recur', `RRULE:${rrule}`);
    const google = `https://calendar.google.com/calendar/render?${gParams.toString()}`;

    // Outlook.com / Microsoft 365
    function makeOutlook(host) {
      const oParams = new URLSearchParams();
      oParams.set('rru', 'addevent');
      oParams.set('path', '/calendar/action/compose');
      oParams.set('subject', title);
      if (event.allDay) {
        oParams.set('allday', 'true');
        oParams.set('startdt', event.startDate);
        oParams.set('enddt', addDaysToDate(event.endDate, 1));
      } else {
        oParams.set('allday', 'false');
        if (event.tzMode === 'floating') {
          oParams.set('startdt', `${event.startTime}:00`);
          oParams.set('enddt', `${event.endTime}:00`);
        } else {
          oParams.set('startdt', formatIsoWithOffset(event.startTime, tz));
          oParams.set('enddt', formatIsoWithOffset(event.endTime, tz));
        }
      }
      if (fullDesc) oParams.set('body', fullDesc);
      if (loc) oParams.set('location', loc);
      return `https://${host}/calendar/0/action/compose?${oParams.toString()}`;
    }

    // Yahoo Calendar
    const yParams = new URLSearchParams();
    yParams.set('v', '60');
    yParams.set('title', title);
    if (event.allDay) {
      const s = parseLocalDate(event.startDate);
      const ePlus = parseLocalDate(addDaysToDate(event.endDate, 1));
      if (s && ePlus) {
        yParams.set('st', formatDateCompact(s.y, s.mo, s.d));
        yParams.set('et', formatDateCompact(ePlus.y, ePlus.mo, ePlus.d));
        yParams.set('dur', 'allday');
      }
    } else {
      const sUtc = localWallTimeToUtcDate(event.startTime, event.tzMode === 'floating' ? detectLocalTimezone() : tz);
      const eUtc = localWallTimeToUtcDate(event.endTime, event.tzMode === 'floating' ? detectLocalTimezone() : tz);
      if (sUtc && eUtc) {
        yParams.set('st', formatUtcStamp(sUtc));
        yParams.set('et', formatUtcStamp(eUtc));
      }
    }
    if (fullDesc) yParams.set('desc', fullDesc);
    if (loc) yParams.set('in_loc', loc);
    const yahoo = `https://calendar.yahoo.com/?${yParams.toString()}`;

    return {
      google,
      outlookLive: makeOutlook('outlook.live.com'),
      outlookOffice: makeOutlook('outlook.office.com'),
      yahoo
    };
  }

  function bytesToBase64Url(bytes) {
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    const b64 = typeof btoa === 'function' ? btoa(bin) : Buffer.from(bytes).toString('base64');
    return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function base64UrlToBytes(b64url) {
    const clean = String(b64url || '').replace(/-/g, '+').replace(/_/g, '/');
    const pad = clean.length % 4 ? '='.repeat(4 - (clean.length % 4)) : '';
    const full = clean + pad;
    if (typeof atob === 'function') {
      const bin = atob(full);
      const out = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
      return out;
    }
    return new Uint8Array(Buffer.from(full, 'base64'));
  }

  function encodeEventHash(event) {
    const clean = sanitizeEvent(event);
    // Keep the hash compact by omitting empty defaults.
    const payload = { v: 1 };
    for (const [k, v] of Object.entries(clean)) {
      if (k === 'uid') continue;
      if (v === '' || v === false || (Array.isArray(v) && v.length === 0)) continue;
      if (k === 'freq' && v === 'NONE') continue;
      if (k === 'interval' && v === 1) continue;
      if (k === 'repeatEnd' && v === 'never') continue;
      if (k === 'repeatCount' && v === 5) continue;
      if (k === 'tzMode' && v === 'tzid') continue;
      if (k === 'status' && v === 'CONFIRMED') continue;
      if (k === 'transp' && v === 'OPAQUE') continue;
      payload[k] = v;
    }
    const json = JSON.stringify(payload);
    const bytes = encoder ? encoder.encode(json) : new Uint8Array(Buffer.from(json, 'utf8'));
    return '#e=' + bytesToBase64Url(bytes);
  }

  function decodeEventHash(hash) {
    const raw = String(hash || '');
    const m = /^#?e=([A-Za-z0-9\-_]+)$/.exec(raw.trim());
    if (!m || m[1].length > MAX_HASH_LEN) return null;
    try {
      const bytes = base64UrlToBytes(m[1]);
      const json = decoder ? decoder.decode(bytes) : Buffer.from(bytes).toString('utf8');
      const parsed = JSON.parse(json);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
      return sanitizeEvent(parsed);
    } catch {
      return null;
    }
  }

  function sanitizeTemplates(raw) {
    if (!Array.isArray(raw)) return [];
    const out = [];
    const seen = new Set();
    for (const item of raw) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
      const id = typeof item.id === 'string' && item.id.trim() ? item.id.trim().slice(0, 64) : '';
      if (!id || seen.has(id)) continue;
      seen.add(id);
      const name = typeof item.name === 'string' && item.name.trim()
        ? item.name.trim().slice(0, 80)
        : (typeof item.event?.title === 'string' && item.event.title.trim() ? item.event.title.trim().slice(0, 80) : 'Template');
      const event = sanitizeEvent(item.event);
      const savedAt = typeof item.savedAt === 'string' ? item.savedAt.slice(0, 40) : new Date().toISOString();
      out.push({ id, name, savedAt, event });
      if (out.length >= MAX_TEMPLATES) break;
    }
    return out;
  }

  function exportTemplatesBackup(templates) {
    return JSON.stringify({
      app: 'ics-builder',
      schema: 1,
      exportedAt: new Date().toISOString(),
      templates: sanitizeTemplates(templates)
    }, null, 2) + '\n';
  }

  function importTemplatesBackup(jsonText) {
    if (typeof jsonText !== 'string' || !jsonText.trim()) return null;
    try {
      const parsed = JSON.parse(jsonText);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
      if (parsed.app && parsed.app !== 'ics-builder') return null;
      if (!Array.isArray(parsed.templates)) return null;
      return sanitizeTemplates(parsed.templates);
    } catch {
      return null;
    }
  }

  function getNextRoundedSlot(nowDate) {
    const now = nowDate instanceof Date ? new Date(nowDate.getTime()) : new Date();
    const minutes = now.getMinutes();
    if (minutes > 0) now.setHours(now.getHours() + 1, 0, 0, 0);
    else now.setSeconds(0, 0);
    // Keep the default meeting inside comfortable daytime hours.
    if (now.getHours() < 9) now.setHours(10, 0, 0, 0);
    else if (now.getHours() >= 20) {
      now.setDate(now.getDate() + 1);
      now.setHours(10, 0, 0, 0);
    }
    const startDate = formatDateInput(now.getFullYear(), now.getMonth() + 1, now.getDate());
    const startTime = formatDateTimeInput(now.getFullYear(), now.getMonth() + 1, now.getDate(), now.getHours(), now.getMinutes());
    return { startDate, startTime };
  }

  function getSamplePresets(lang = 'en', nowDate) {
    const tz = detectLocalTimezone();
    const slot = getNextRoundedSlot(nowDate);
    const zh = lang === 'zh-TW';
    const nextFriday = addDaysToDate(slot.startDate, 2);
    const workshopEnd = addDaysToDate(nextFriday, 1);
    const dow = getWeekdayCodeFromDate(slot.startDate);

    return [
      {
        key: 'sync',
        label: zh ? '團隊同步會議' : 'Team sync',
        event: sanitizeEvent({
          title: zh ? '每週產品同步會議' : 'Weekly Product Sync',
          allDay: false,
          startDate: slot.startDate,
          endDate: slot.startDate,
          startTime: slot.startTime,
          endTime: addMinutesToLocalDateTime(slot.startTime, 45),
          timeZone: tz,
          tzMode: 'tzid',
          location: 'https://meet.google.com/abc-defg-hij',
          description: zh
            ? '議程：\n1. 本週進度確認\n2. 設計與規格對齊\n3. 下週優先事項與風險'
            : 'Agenda:\n1. Progress check-in\n2. Design & scope alignment\n3. Next week priorities and risks',
          freq: 'WEEKLY',
          interval: 1,
          byDay: [dow],
          repeatEnd: 'count',
          repeatCount: 8,
          alarms: [15],
          status: 'CONFIRMED',
          transp: 'OPAQUE'
        }, tz)
      },
      {
        key: 'offsite',
        label: zh ? '跨日全天活動' : 'Multi-day all-day',
        event: sanitizeEvent({
          title: zh ? '年度設計工作坊' : 'Annual Design Workshop',
          allDay: true,
          startDate: nextFriday,
          endDate: workshopEnd,
          startTime: `${nextFriday}T09:00`,
          endTime: `${nextFriday}T17:00`,
          timeZone: tz,
          tzMode: 'tzid',
          location: zh ? '台北市信義區松菸創意聚落' : 'Studio Hall B, 120 Market St',
          description: zh
            ? '兩天實體工作坊，請攜帶筆電與充電器。含午餐與茶歇。'
            : 'Two-day in-person workshop. Please bring your laptop and charger. Lunch provided.',
          freq: 'NONE',
          interval: 1,
          byDay: [],
          repeatEnd: 'never',
          alarms: [1440],
          status: 'CONFIRMED',
          transp: 'OPAQUE'
        }, tz)
      },
      {
        key: 'review',
        label: zh ? '每月例行提醒' : 'Monthly check-in',
        event: sanitizeEvent({
          title: zh ? '月度財務與帳單檢視' : 'Monthly Finance Review',
          allDay: false,
          startDate: slot.startDate,
          endDate: slot.startDate,
          startTime: slot.startTime,
          endTime: addMinutesToLocalDateTime(slot.startTime, 30),
          timeZone: tz,
          tzMode: 'tzid',
          location: zh ? '線上（個人行程）' : 'Home office',
          description: zh
            ? '確認信用卡帳單、訂閱項目續約與月底匯款。'
            : 'Review card statements, active subscriptions, and upcoming transfers.',
          freq: 'MONTHLY',
          interval: 1,
          byDay: [],
          repeatEnd: 'never',
          alarms: [1440, 30],
          status: 'CONFIRMED',
          transp: 'TRANSPARENT'
        }, tz)
      }
    ];
  }

  return {
    MAX_OCTETS,
    MAX_TEMPLATES,
    WEEKDAYS,
    REMINDER_PRESETS,
    COMMON_TIMEZONES,
    STATUS_VALUES,
    TRANSP_VALUES,
    FREQ_VALUES,
    TIMEZONE_MODES,
    utf8BytesLength,
    detectLocalTimezone,
    isValidTimeZone,
    getTimezoneOptions,
    parseLocalDate,
    parseLocalDateTime,
    formatDateInput,
    formatDateTimeInput,
    formatDateCompact,
    formatDateTimeCompact,
    formatUtcStamp,
    addDaysToDate,
    addMinutesToLocalDateTime,
    diffMinutesLocal,
    diffDaysLocal,
    getWeekdayCodeFromDate,
    getOffsetMinutes,
    formatOffset,
    formatOffsetColon,
    localWallTimeToUtcDate,
    formatIsoWithOffset,
    buildVTimezone,
    escapeIcsText,
    sanitizeEmail,
    sanitizeUrl,
    foldLine,
    generateUid,
    slugifyFilename,
    cleanFilenameInput,
    formatTrigger,
    normalizeAlarms,
    parseAttendees,
    buildRRule,
    sanitizeEvent,
    validateEvent,
    buildEventIcs,
    buildCalendarLinks,
    encodeEventHash,
    decodeEventHash,
    sanitizeTemplates,
    exportTemplatesBackup,
    importTemplatesBackup,
    getSamplePresets
  };
});
