import { addsSlots, pollChanges, toEditForm } from "./pollChanges";

const poll = {
    title: "Csapatépítő", description: "", mode: "dates", dates: ["2026-11-03", "2026-11-04"], weekDays: null,
    dayStart: "09:00", dayEnd: "17:00", deadline: "2026-11-01T10:00:00.000Z", timeZone: "Europe/Budapest", answersVisible: true,
};

test("an untouched form changes nothing", () => {
    expect(pollChanges(poll, toEditForm(poll))).toEqual({});
    expect(pollChanges(poll, { ...toEditForm(poll), title: " Csapatépítő " })).toEqual({});
    const weekly = { ...poll, mode: "weekdays", dates: null, weekDays: ["kedd"], deadline: null };
    expect(pollChanges(weekly, toEditForm(weekly))).toEqual({});
});

test("only the changed fields are sent", () => {
    const form = { ...toEditForm(poll), description: "Hol?", days: new Set([...poll.dates, "2026-11-05"]), dayEnd: "18:00", answersVisible: false };
    expect(pollChanges(poll, form)).toEqual({
        description: "Hol?", dates: ["2026-11-03", "2026-11-04", "2026-11-05"], dayEnd: "18:00", answersVisible: false,
    });
});

test("the deadline can be moved or taken off", () => {
    const later = new Date("2026-11-02T10:00:00.000Z");
    expect(pollChanges(poll, { ...toEditForm(poll), deadline: later })).toEqual({ deadline: later.toISOString() });
    expect(pollChanges(poll, { ...toEditForm(poll), hasDeadline: false })).toEqual({ deadline: null });
});

test("new days and a wider window add slots, the texts do not", () => {
    expect(addsSlots({ dates: [] })).toBe(true);
    expect(addsSlots({ dayStart: "08:00" })).toBe(true);
    expect(addsSlots({ title: "Más", deadline: null })).toBe(false);
});
