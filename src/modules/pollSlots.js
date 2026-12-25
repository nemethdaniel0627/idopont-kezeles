// Labels and helpers for polls. A slot id is "<day> <HH:MM>", the day a date ("2026-11-03") or a
// Hungarian day name ("kedd"), all in the poll's time zone.

export const WEEK_DAYS = ["hétfő", "kedd", "szerda", "csütörtök", "péntek", "szombat", "vasárnap"];
const SHORT_DAYS = ["H", "K", "Sze", "Cs", "P", "Szo", "V"];
export const SHORT_MONTHS = ["jan.", "febr.", "márc.", "ápr.", "máj.", "jún.", "júl.", "aug.", "szept.", "okt.", "nov.", "dec."];

const pad = number => String(number).padStart(2, "0");
export const toMinutes = time => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
export const toTime = minutes => `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
export const slotId = (day, time) => `${day} ${time}`;

// The slot length of the polls where whole days are marked: one slot a day, from 00:00 to 24:00
export const WHOLE_DAY = 24 * 60;

// "09:00–11:00", or "egész nap" from midnight to midnight
export const timeRange = (from, to) => (from === "00:00" && to === "24:00" ? "egész nap" : `${from}–${to}`);

const isDate = day => /^\d{4}-\d{2}-\d{2}$/.test(day);

// "2026-11-03" -> the local Date of that day
export function parseDay(day) {
    const [year, month, date] = day.split("-").map(Number);
    return new Date(year, month - 1, date);
}

// A local Date -> "2026-11-03"
export const formatDay = date => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

const weekDayIndex = date => (date.getDay() + 6) % 7;

// "kedd, 11. 03." for a date, "kedd" for a week day
export function dayLabel(day) {
    if (!isDate(day)) return day;
    const date = parseDay(day);
    return `${WEEK_DAYS[weekDayIndex(date)]}, ${pad(date.getMonth() + 1)}. ${pad(date.getDate())}.`;
}

// The grid's column header: { top: "K", bottom: "11. 03." } or { top: "kedd", bottom: "" }
export function dayHeader(day) {
    if (!isDate(day)) return { top: day, bottom: "" };
    const date = parseDay(day);
    return { top: SHORT_DAYS[weekDayIndex(date)], bottom: `${pad(date.getMonth() + 1)}. ${pad(date.getDate())}.` };
}

// "kedd, 11. 03. 09:00–11:00" or "kedd, 11. 03. egész nap"
export const rangeText = range => `${dayLabel(range.day)} ${timeRange(range.from, range.to)}`;

// "2026-12-11" -> "dec. 11 (P)", with non-breaking spaces, so a line never breaks inside a date
function shortDate(day) {
    const date = parseDay(day);
    return `${SHORT_MONTHS[date.getMonth()]}\u00a0${pad(date.getDate())}\u00a0(${SHORT_DAYS[weekDayIndex(date)]})`;
}

function nextDay(day) {
    const date = parseDay(day);
    return formatDay(new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1));
}

// Every date between two dates, both included, in either order
export function daysBetween(from, to) {
    const days = [];
    const last = from < to ? to : from;
    for (let day = from < to ? from : to; day <= last; day = nextDay(day)) days.push(day);
    return days;
}

// The poll's days in a short line: "dec. 04 (P), dec. 11 (P) – dec. 13 (V)" or "hétfő, szerda".
// At least three dates in a row are written as a range.
export function describeDays(poll) {
    if (poll.mode === "weekdays") return WEEK_DAYS.filter(day => poll.weekDays.includes(day)).join(", ");
    const runs = [];
    [...poll.dates].sort().forEach(day => {
        const run = runs[runs.length - 1];
        if (run && nextDay(run[run.length - 1]) === day) run.push(day);
        else runs.push([day]);
    });
    return runs.map(run => run.length >= 3
        ? `${shortDate(run[0])} – ${shortDate(run[run.length - 1])}`
        : run.map(shortDate).join(", ")).join(", ");
}

// "30 perc", "1 óra", "1,5 óra"
export function durationText(minutes) {
    if (minutes < 60) return `${minutes} perc`;
    return `${String(minutes / 60).replace(".", ",")} óra`;
}

// Times of the day in `step` minute steps, from `from` to `to` (both included), e.g. for the time window selects
export function timeOptions(step, from = 0, to = 24 * 60) {
    const options = [];
    for (let minutes = from; minutes <= to; minutes += step) options.push(toTime(minutes));
    return options;
}

// The week rows (Monday first) of a month view; each day a Date, or null outside the month
export function monthWeeks(year, month) {
    const first = new Date(year, month, 1);
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells = Array(weekDayIndex(first)).fill(null);
    for (let day = 1; day <= daysInMonth; day++) cells.push(new Date(year, month, day));
    while (cells.length % 7 !== 0) cells.push(null);
    const weeks = [];
    for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
    return weeks;
}
