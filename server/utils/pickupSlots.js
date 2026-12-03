// Canteen operating hours (local campus time):
// Mon - Fri: 8:00 AM - 6:00 PM (08:00 - 18:00)
// Saturday : 8:30 AM - 3:00 PM (08:30 - 15:00)
// Sunday   : Closed

const OPERATING_HOURS = {
  0: null, // Sunday: Closed
  1: { startMinutes: 8 * 60, endMinutes: 18 * 60, label: '8:00 AM - 6:00 PM' },
  2: { startMinutes: 8 * 60, endMinutes: 18 * 60, label: '8:00 AM - 6:00 PM' },
  3: { startMinutes: 8 * 60, endMinutes: 18 * 60, label: '8:00 AM - 6:00 PM' },
  4: { startMinutes: 8 * 60, endMinutes: 18 * 60, label: '8:00 AM - 6:00 PM' },
  5: { startMinutes: 8 * 60, endMinutes: 18 * 60, label: '8:00 AM - 6:00 PM' },
  6: { startMinutes: 8 * 60 + 30, endMinutes: 15 * 60, label: '8:30 AM - 3:00 PM' },
};

const SLOT_INTERVAL_MINUTES = 30;
const MIN_LEAD_MINUTES = 15;
const MAX_ADVANCE_DAYS = 7;

const formatSlotTime = (date) => {
  return date.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
};

const formatDateKey = (date) => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const formatPickupTimeLabel = (date) => {
  const datePart = date.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
  return `${datePart}, ${formatSlotTime(date)}`;
};

// Generates valid 30-min pickup slots for a given local calendar date (excluding past slots)
const getSlotsForDate = (targetDate, now = new Date()) => {
  const dayOfWeek = targetDate.getDay();
  const schedule = OPERATING_HOURS[dayOfWeek];
  if (!schedule) return [];

  const minAllowedTime = now.getTime() + MIN_LEAD_MINUTES * 60 * 1000;
  const slots = [];

  for (
    let mins = schedule.startMinutes;
    mins <= schedule.endMinutes;
    mins += SLOT_INTERVAL_MINUTES
  ) {
    const hour = Math.floor(mins / 60);
    const minute = mins % 60;
    const slotDate = new Date(
      targetDate.getFullYear(),
      targetDate.getMonth(),
      targetDate.getDate(),
      hour,
      minute,
      0,
      0
    );

    if (slotDate.getTime() >= minAllowedTime) {
      slots.push({
        iso: slotDate.toISOString(),
        timeLabel: formatSlotTime(slotDate),
        fullLabel: formatPickupTimeLabel(slotDate),
      });
    }
  }

  return slots;
};

// Returns available slot groups for Today (if any) and upcoming open days (next 2 open days)
const getAvailablePickupDays = (now = new Date()) => {
  const days = [];
  const todayKey = formatDateKey(now);

  for (let offset = 0; offset <= 3 && days.length < 2; offset++) {
    const candidate = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + offset,
      0,
      0,
      0,
      0
    );
    const schedule = OPERATING_HOURS[candidate.getDay()];
    if (!schedule) continue;

    const slots = getSlotsForDate(candidate, now);
    if (slots.length === 0) continue;

    const dateKey = formatDateKey(candidate);
    const dayLabel =
      dateKey === todayKey
        ? 'Today'
        : offset === 1
        ? 'Tomorrow'
        : candidate.toLocaleDateString('en-US', {
            weekday: 'short',
            month: 'short',
            day: 'numeric',
          });

    days.push({
      dateKey,
      dayLabel,
      dateDisplay: candidate.toLocaleDateString('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
      }),
      operatingHours: schedule.label,
      slots,
    });
  }

  return days;
};

// Strict backend validator for a scheduled pickup timestamp
const validateScheduledPickupTime = (rawPickupTime, now = new Date()) => {
  if (!rawPickupTime || typeof rawPickupTime !== 'string') {
    return {
      valid: false,
      message: 'Please select a scheduled pickup time slot.',
    };
  }

  const parsed = new Date(rawPickupTime);
  if (Number.isNaN(parsed.getTime())) {
    return {
      valid: false,
      message: 'Invalid pickup time format.',
    };
  }

  if (parsed.getTime() <= now.getTime()) {
    return {
      valid: false,
      message: 'Scheduled pickup time cannot be in the past.',
    };
  }

  const maxAllowed = now.getTime() + MAX_ADVANCE_DAYS * 24 * 60 * 60 * 1000;
  if (parsed.getTime() > maxAllowed) {
    return {
      valid: false,
      message: `Pickup time can only be scheduled up to ${MAX_ADVANCE_DAYS} days in advance.`,
    };
  }

  const dayOfWeek = parsed.getDay();
  const schedule = OPERATING_HOURS[dayOfWeek];
  if (!schedule) {
    return {
      valid: false,
      message: 'Canteen is closed on Sundays. Please select a Monday-Saturday pickup slot.',
    };
  }

  const minutesFromMidnight = parsed.getHours() * 60 + parsed.getMinutes();
  if (
    parsed.getSeconds() !== 0 ||
    parsed.getMilliseconds() !== 0 ||
    minutesFromMidnight % SLOT_INTERVAL_MINUTES !== 0
  ) {
    return {
      valid: false,
      message: 'Pickup time must match a valid 30-minute slot (e.g., 12:00 PM or 12:30 PM).',
    };
  }

  if (
    minutesFromMidnight < schedule.startMinutes ||
    minutesFromMidnight > schedule.endMinutes
  ) {
    return {
      valid: false,
      message: `Selected pickup time is outside canteen operating hours (${schedule.label}).`,
    };
  }

  return {
    valid: true,
    date: parsed,
    label: formatPickupTimeLabel(parsed),
  };
};

module.exports = {
  OPERATING_HOURS,
  SLOT_INTERVAL_MINUTES,
  MIN_LEAD_MINUTES,
  MAX_ADVANCE_DAYS,
  formatPickupTimeLabel,
  getAvailablePickupDays,
  validateScheduledPickupTime,
};
