import { daysBetween, dayLabel, dayHeader, rangeText, describeDays, durationText, timeOptions, monthWeeks, formatDay, parseDay } from "./pollSlots";

it("labels dates with their Hungarian week day, and week days as they are", () => {
    expect(dayLabel("2026-11-03")).toBe("kedd, 11. 03.");
    expect(dayLabel("csütörtök")).toBe("csütörtök");
    expect(dayHeader("2026-11-08")).toEqual({ top: "V", bottom: "11. 08." });
    expect(rangeText({ day: "2026-11-03", from: "09:00", to: "11:30" })).toBe("kedd, 11. 03. 09:00–11:30");
    expect(rangeText({ day: "2026-11-03", from: "00:00", to: "24:00" })).toBe("kedd, 11. 03. egész nap");
});

it("describes a poll's days and durations", () => {
    expect(describeDays({ mode: "dates", dates: ["2026-12-12", "2026-12-04"] })).toBe("dec.\u00a004\u00a0(P), dec.\u00a012\u00a0(Szo)");
    expect(describeDays({ mode: "weekdays", weekDays: ["péntek", "hétfő"] })).toBe("hétfő, péntek");
    expect(durationText(30)).toBe("30 perc");
    expect(durationText(90)).toBe("1,5 óra");
});

it("writes at least three days in a row as a range", () => {
    // The spaces inside a date are non-breaking
    const text = dates => describeDays({ mode: "dates", dates }).replace(/\u00a0/g, " ");
    expect(text(["2026-12-30", "2026-12-31"])).toBe("dec. 30 (Sze), dec. 31 (Cs)");
    expect(text(["2026-12-31", "2027-01-01", "2026-12-30"])).toBe("dec. 30 (Sze) – jan. 01 (P)");
    expect(text(["2026-12-25", "2026-12-28", "2026-12-29", "2026-12-30", "2027-01-04"]))
        .toBe("dec. 25 (P), dec. 28 (H) – dec. 30 (Sze), jan. 04 (H)");
    // Over the clock changes too
    expect(text(["2026-10-24", "2026-10-25", "2026-10-26"])).toBe("okt. 24 (Szo) – okt. 26 (H)");
    expect(text(["2027-03-27", "2027-03-28", "2027-03-29"])).toBe("márc. 27 (Szo) – márc. 29 (H)");
});

it("lists the days between two dates in either order", () => {
    expect(daysBetween("2026-12-30", "2027-01-02")).toEqual(["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02"]);
    expect(daysBetween("2026-10-26", "2026-10-24")).toEqual(["2026-10-24", "2026-10-25", "2026-10-26"]);
    expect(daysBetween("2026-12-30", "2026-12-30")).toEqual(["2026-12-30"]);
});

it("lists the times of a day up to midnight", () => {
    expect(timeOptions(60, 22 * 60)).toEqual(["22:00", "23:00", "24:00"]);
    expect(timeOptions(30).length).toBe(49);
});

it("lays out a month from Monday", () => {
    // November 2026 starts on a Sunday
    const weeks = monthWeeks(2026, 10);
    expect(weeks[0].slice(0, 6)).toEqual([null, null, null, null, null, null]);
    expect(formatDay(weeks[0][6])).toBe("2026-11-01");
    expect(weeks.every(week => week.length === 7)).toBe(true);
    expect(formatDay(parseDay("2026-02-28"))).toBe("2026-02-28");
});
