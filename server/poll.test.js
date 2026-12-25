// Run with: npm test
process.env.TZ = "Europe/Budapest";

const test = require("node:test");
const assert = require("node:assert/strict");
const { daysOf, timesOf, slotsOf, weightsOf, computeResults, isClosed } = require("./pollSlots");
const { toPollValues, toPollChanges, toAnswerValues, toNameKey } = require("./polls");

const poll = {
    mode: "dates", dates: ["2026-11-04", "2026-11-03"], weekDays: null,
    dayStart: "09:00", dayEnd: "12:00", slotMinutes: 60, meetingMinutes: null, deadline: null, closedAt: null,
};
const answer = slots => ({ slots });

test("a dates poll has its days in order, each with the slots of the window", () => {
    assert.deepEqual(daysOf(poll), ["2026-11-03", "2026-11-04"]);
    assert.deepEqual(timesOf(poll), ["09:00", "10:00", "11:00"]);
    assert.equal(slotsOf(poll).length, 6);
    assert.equal(slotsOf(poll)[0], "2026-11-03 09:00");
});

test("a weekdays poll goes from Monday, and 30-minute slots fill the window up to midnight", () => {
    const weekly = { ...poll, mode: "weekdays", weekDays: ["péntek", "hétfő"], dayStart: "22:30", dayEnd: "24:00", slotMinutes: 30 };
    assert.deepEqual(daysOf(weekly), ["hétfő", "péntek"]);
    assert.deepEqual(timesOf(weekly), ["22:30", "23:00", "23:30"]);
    assert.equal(slotsOf(weekly)[3], "péntek 22:30");
});

test("an answer gives each slot a weight from 0 to 3, and only the ones above 0 are stored", () => {
    const values = toAnswerValues(poll, { name: "Anna", weights: { "2026-11-04 09:00": 1, "2026-11-03 10:00": 3, "2026-11-03 09:00": 2, "2026-11-03 11:00": 0 } });
    assert.deepEqual(values.slots, ["2026-11-03 09:00", "2026-11-03 10:00", "2026-11-04 09:00"]);
    assert.deepEqual(values.weights, [2, 3, 1]);
    assert.deepEqual(weightsOf(values), { "2026-11-03 09:00": 2, "2026-11-03 10:00": 3, "2026-11-04 09:00": 1 });
    for (const weight of [4, -1, 1.5, "3", null]) {
        assert.throws(() => toAnswerValues(poll, { name: "Anna", weights: { "2026-11-03 09:00": weight } }), /Hibás választás/);
    }
    assert.throws(() => toAnswerValues(poll, { name: "Anna", weights: { "2026-11-05 09:00": 1 } }), /Hibás időpont!/);
    assert.throws(() => toAnswerValues(poll, { name: "Anna", weights: ["2026-11-03 09:00"] }), /Hibás időpontok/);
    assert.throws(() => toAnswerValues(poll, { name: "Anna" }), /Hibás időpontok/);
});

test("the slots of an answer without weights are all good", () => {
    assert.deepEqual(toAnswerValues(poll, { name: "Anna", slots: ["2026-11-03 09:00"] }).weights, [3]);
    assert.deepEqual(weightsOf({ slots: ["kedd 09:00", "kedd 10:00"], weights: [] }), { "kedd 09:00": 3, "kedd 10:00": 3 });
});

test("the result is where everyone is available, merged within a day", () => {
    const results = computeResults(poll, [
        answer(["2026-11-03 09:00", "2026-11-03 10:00", "2026-11-03 11:00", "2026-11-04 11:00"]),
        answer(["2026-11-03 09:00", "2026-11-03 10:00", "2026-11-04 10:00", "2026-11-04 11:00"]),
        answer(["2026-11-03 09:00", "2026-11-03 10:00", "2026-11-03 11:00", "2026-11-04 11:00"]),
    ]);
    assert.equal(results.respondents, 3);
    assert.equal(results.counts["2026-11-03 11:00"], 2);
    assert.deepEqual(results.common, [
        { day: "2026-11-03", from: "09:00", to: "11:00" },
        { day: "2026-11-04", from: "11:00", to: "12:00" },
    ]);
});

test("common times shorter than the meeting are left out", () => {
    const results = computeResults({ ...poll, meetingMinutes: 120 }, [
        answer(["2026-11-03 09:00", "2026-11-03 10:00", "2026-11-04 11:00"]),
    ]);
    assert.deepEqual(results.common, [{ day: "2026-11-03", from: "09:00", to: "11:00" }]);
});

test("without answers there is no result; with one answer it is that answer", () => {
    assert.deepEqual(computeResults(poll, []), { respondents: 0, counts: {}, common: [] });
    assert.deepEqual(computeResults(poll, [answer(["2026-11-04 09:00"])]).common, [{ day: "2026-11-04", from: "09:00", to: "10:00" }]);
    // Someone available nowhere leaves no common time
    assert.deepEqual(computeResults(poll, [answer(["2026-11-04 09:00"]), answer([])]).common, []);
});

test("a poll is closed by the organizer or by its deadline", () => {
    const now = new Date(2026, 10, 1, 12, 0);
    assert.equal(isClosed(poll, now), false);
    assert.equal(isClosed({ ...poll, closedAt: new Date(2026, 9, 30) }, now), true);
    assert.equal(isClosed({ ...poll, deadline: new Date(2026, 10, 1, 11, 59) }, now), true);
    assert.equal(isClosed({ ...poll, deadline: new Date(2026, 10, 2) }, now), false);
});

const now = new Date(2026, 10, 1, 12, 0);
const body = { title: " Csapatépítő ", mode: "dates", dates: ["2026-11-05", "2026-11-03", "2026-11-03"], dayStart: "09:00", dayEnd: "17:00", slotMinutes: 30 };

test("a new poll is checked and tidied", () => {
    const values = toPollValues(body, now);
    assert.equal(values.title, "Csapatépítő");
    assert.deepEqual(values.dates, ["2026-11-03", "2026-11-05"]);
    assert.equal(values.timeZone, "Europe/Budapest");
    assert.equal(values.answersVisible, true);
    assert.equal(values.meetingMinutes, null);
    assert.deepEqual(toPollValues({ ...body, mode: "weekdays", weekDays: ["szerda", "hétfő", "nincs"] }, now).weekDays, ["hétfő", "szerda"]);
});

test("15-minute slots are allowed, the window and the meeting in quarter hours", () => {
    const values = toPollValues({ ...body, slotMinutes: 15, dayStart: "09:00", dayEnd: "09:45", meetingMinutes: 45 }, now);
    assert.equal(values.slotMinutes, 15);
    assert.equal(values.meetingMinutes, 45);
    assert.throws(() => toPollValues({ ...body, slotMinutes: 15, meetingMinutes: 50 }, now), /15 perc többszöröse/);
});

test("a new poll with bad settings is refused with a Hungarian message", () => {
    const refused = (changes, message) => assert.throws(() => toPollValues({ ...body, ...changes }, now), message);
    refused({ title: "" }, /Nincs megadva az egyeztetés neve/);
    refused({ dates: [] }, /legalább egy napot/);
    refused({ dates: ["2026-02-30"] }, /Hibás dátum/);
    refused({ dates: ["2026-10-31"] }, /Múltbeli nap/);
    refused({ mode: "weekdays", weekDays: [] }, /legalább egy napot/);
    refused({ slotMinutes: 20 }, /15, 30 vagy 60/);
    refused({ dayStart: "17:00", dayEnd: "09:00" }, /kezdete a vége előtt/);
    refused({ dayStart: "09:00", dayEnd: "09:45" }, /30 perc többszöröse/);
    refused({ meetingMinutes: 45 }, /30 perc többszöröse/);
    refused({ meetingMinutes: 600 }, /hosszabb a napi időablaknál/);
    refused({ deadline: "2026-10-30T10:00:00" }, /jövőben/);
    refused({ timeZone: "Mars/Olympus" }, /Hibás időzóna/);
});

// A stored poll, one of its days and its deadline already in the past at `now`
const stored = {
    title: "Csapatépítő", description: "", mode: "dates", dates: ["2026-10-30", "2026-11-03"], weekDays: null, dayStart: "09:00",
    dayEnd: "17:00", slotMinutes: 30, meetingMinutes: 60, deadline: new Date("2026-10-31T10:00:00Z"), timeZone: "Europe/Budapest", answersVisible: true,
};

test("changing a poll keeps what is not sent, even a deadline that has passed", () => {
    const kept = toPollChanges(stored, {}, now);
    assert.deepEqual(kept.dates, stored.dates);
    assert.equal(kept.title, "Csapatépítő");
    assert.equal(kept.deadline, stored.deadline);
    assert.equal(toPollChanges(stored, { deadline: "2026-10-31T10:00:00.000Z" }, now).deadline, stored.deadline);
    assert.equal(toPollChanges(stored, { deadline: null }, now).deadline, null);
});

test("a poll's days and daily window can grow", () => {
    const values = toPollChanges(stored, {
        dates: ["2026-11-05", "2026-10-30", "2026-11-03"], dayStart: "08:30", dayEnd: "24:00", timeZone: "Europe/London", title: " Új név ",
    }, now);
    assert.deepEqual(values.dates, ["2026-10-30", "2026-11-03", "2026-11-05"]);
    assert.equal(values.dayStart, "08:30");
    assert.equal(values.dayEnd, "24:00");
    assert.equal(values.timeZone, "Europe/London");
    assert.equal(values.title, "Új név");
    const weekly = { ...stored, mode: "weekdays", dates: null, weekDays: ["kedd"] };
    assert.deepEqual(toPollChanges(weekly, { weekDays: ["kedd", "hétfő"] }, now).weekDays, ["hétfő", "kedd"]);
    assert.throws(() => toPollChanges(weekly, { weekDays: ["hétfő"] }, now), /nem vehetők ki/);
});

test("a whole-day poll has one slot a day, and no window or meeting length of its own", () => {
    const values = toPollValues({ ...body, slotMinutes: 1440, dayStart: "09:00", dayEnd: "17:00", meetingMinutes: 60 }, now);
    assert.equal(values.dayStart, "00:00");
    assert.equal(values.dayEnd, "24:00");
    assert.equal(values.meetingMinutes, null);
    assert.deepEqual(slotsOf(values), ["2026-11-03 00:00", "2026-11-05 00:00"]);
    const results = computeResults(values, [answer(["2026-11-03 00:00", "2026-11-05 00:00"]), answer(["2026-11-05 00:00"])]);
    assert.deepEqual(results.common, [{ day: "2026-11-05", from: "00:00", to: "24:00" }]);
    // Days can be added later, the window stays the whole day
    const stored = { ...values, timeZone: "Europe/Budapest" };
    assert.deepEqual(toPollChanges(stored, { dates: [...values.dates, "2026-11-06"] }, now).dates, ["2026-11-03", "2026-11-05", "2026-11-06"]);
    assert.throws(() => toPollChanges(stored, { dayStart: "08:00" }, now), /csak bővíthető/);
});

test("days that have passed can be taken out, the ones ahead can not", () => {
    assert.deepEqual(toPollChanges(stored, { dates: ["2026-11-03"] }, now).dates, ["2026-11-03"]);
    assert.deepEqual(toPollChanges(stored, { dates: ["2026-11-03", "2026-11-05"] }, now).dates, ["2026-11-03", "2026-11-05"]);
    assert.throws(() => toPollChanges(stored, { dates: ["2026-10-30"] }, now), /csak az elmúltak/);
    // Today is not over yet
    assert.throws(() => toPollChanges({ ...stored, dates: ["2026-11-01", "2026-11-03"] }, { dates: ["2026-11-03"] }, now), /csak az elmúltak/);
    // At least one day stays
    assert.throws(() => toPollChanges({ ...stored, dates: ["2026-10-30"] }, { dates: [] }, now), /legalább egy napot/);
});

test("a change that would break the answers is refused", () => {
    const refused = (changes, message) => assert.throws(() => toPollChanges(stored, changes, now), message);
    refused({ dates: ["2026-10-30", "2026-11-05"] }, /csak az elmúltak/);
    refused({ dates: [...stored.dates, "2026-10-31"] }, /Múltbeli nap/);
    refused({ dates: "2026-11-05" }, /Hibás dátum/);
    refused({ dayStart: "10:00" }, /csak bővíthető/);
    refused({ dayEnd: "16:00" }, /csak bővíthető/);
    refused({ dayStart: "08:45" }, /30 perces lépésekben/);
    refused({ slotMinutes: 15 }, /idősávok és a megbeszélés hossza/);
    refused({ meetingMinutes: null }, /idősávok és a megbeszélés hossza/);
    refused({ mode: "weekdays" }, /típusa utólag nem/);
    refused({ deadline: "2026-10-31T12:00:00Z" }, /jövőben/);
    refused({ timeZone: "Mars/Olympus" }, /Hibás időzóna/);
    refused({ title: " " }, /Nincs megadva/);
});

test("a poll can require an email address from its respondents", () => {
    assert.equal(toPollValues(body, now).emailRequired, false);
    assert.equal(toPollValues({ ...body, emailRequired: true }, now).emailRequired, true);
    assert.equal(toPollChanges({ ...stored, emailRequired: true }, { title: "Más" }, now).emailRequired, true);
    assert.equal(toPollChanges({ ...stored, emailRequired: true }, { emailRequired: false }, now).emailRequired, false);
    assert.throws(() => toPollChanges(stored, { emailRequired: "igen" }, now), /Hibás e-mail beállítás/);

    const required = { ...poll, emailRequired: true };
    assert.throws(() => toAnswerValues(required, { name: "Anna", slots: [] }), /Add meg az e-mail címed/);
    assert.throws(() => toAnswerValues(required, { name: "Anna", slots: [], contactEmail: "  " }), /Add meg az e-mail címed/);
    assert.throws(() => toAnswerValues(required, { name: "Anna", slots: [], contactEmail: "nem-email" }), /Hibás e-mail/);
    assert.equal(toAnswerValues(required, { name: "Anna", slots: [], contactEmail: " Anna@Example.hu " }).contactEmail, "anna@example.hu");
    assert.equal(toAnswerValues(poll, { name: "Anna", slots: [] }).contactEmail, "");
});

test("an answer may only have the poll's own slots, in the poll's order", () => {
    const values = toAnswerValues(poll, { name: "  Kiss   Anna ", slots: ["2026-11-04 09:00", "2026-11-03 10:00", "2026-11-03 10:00"] });
    assert.equal(values.name, "Kiss Anna");
    assert.equal(values.nameKey, "kiss anna");
    assert.deepEqual(values.slots, ["2026-11-03 10:00", "2026-11-04 09:00"]);
    assert.throws(() => toAnswerValues(poll, { name: "Anna", slots: ["2026-11-05 09:00"] }), /Hibás időpont/);
    assert.throws(() => toAnswerValues(poll, { name: " ", slots: [] }), /Add meg a neved/);
    assert.throws(() => toAnswerValues(poll, { name: "Anna", slots: [], contactEmail: "nem-email" }), /Hibás e-mail/);
    assert.equal(toNameKey(" KISS  anna"), "kiss anna");
});
