import React, { useState } from "react";
import { IconButton } from "@mui/material";
import { ArrowBackIosNew, ArrowForwardIos } from "@mui/icons-material";
import { daysBetween, formatDay, monthWeeks, parseDay } from "../../modules/pollSlots";
import useRangeSelect from "./useRangeSelect";

const MONTH_NAMES = ["január", "február", "március", "április", "május", "június", "július", "augusztus",
    "szeptember", "október", "november", "december"];
const HEADERS = ["H", "K", "Sze", "Cs", "P", "Szo", "V"];

// A month calendar from Monday where days are picked by clicking them, or several in a row by dragging or with Shift
// (useRangeSelect.js); days before today can't be picked. `onChange` gets the new Set.
// `selected` is a Set of "2026-11-03" strings. `stored` has the days an edited poll already has: the ones ahead can't be
// taken out, the ones that have passed can, so the calendar goes back as far as the first of them. It opens on the
// month of the first stored day still ahead, otherwise on the current one.
export default function DayPicker({ selected, stored = new Set(), onChange }) {
    const today = new Date();
    const todayKey = formatDay(today);
    const [shown, setShown] = useState(() => {
        const ahead = [...stored].filter(day => day >= todayKey).sort()[0];
        const first = ahead ? parseDay(ahead) : today;
        return { year: first.getFullYear(), month: first.getMonth() };
    });
    // "2026-11": the month of today or of the first stored day, whichever is earlier
    const firstMonth = [todayKey, ...stored].sort()[0].slice(0, 7);
    const isFirstMonth = formatDay(new Date(shown.year, shown.month, 1)).slice(0, 7) <= firstMonth;

    // A day the poll already has can only be taken out once it has passed, a new one only be picked from today on
    const canToggle = day => stored.has(day) === (day < todayKey);
    const { isMouseClick, cellProps } = useRangeSelect({
        selected, setSelected: onChange,
        idsBetween: (from, to) => daysBetween(from, to).filter(canToggle),
        // Every day turns to what the first one turned to
        rangeValue: (day, goesOn) => selected.has(day) === goesOn,
        paint: (before, days, value) => {
            const next = new Set(before);
            days.forEach(day => value ? next.add(day) : next.delete(day));
            return next;
        },
    });
    const click = (event, day) => {
        if (isMouseClick(event)) return;
        const next = new Set(selected);
        if (!next.delete(day)) next.add(day);
        onChange(next);
    };

    const move = step => setShown(({ year, month }) => {
        const date = new Date(year, month + step, 1);
        return { year: date.getFullYear(), month: date.getMonth() };
    });

    return (
        <div className="day-picker">
            <div className="day-picker_header">
                <IconButton onClick={() => move(-1)} disabled={isFirstMonth} aria-label="Előző hónap"><ArrowBackIosNew /></IconButton>
                <span className="day-picker_month">{shown.year}. {MONTH_NAMES[shown.month]}</span>
                <IconButton onClick={() => move(1)} aria-label="Következő hónap"><ArrowForwardIos /></IconButton>
            </div>
            <div className="day-picker_grid" role="grid">
                {HEADERS.map(header => <span key={header} className="day-picker_weekday" role="columnheader">{header}</span>)}
                {monthWeeks(shown.year, shown.month).flat().map((date, index) => {
                    if (date === null) return <span key={`empty_${index}`} />;
                    const key = formatDay(date);
                    const isSelected = selected.has(key);
                    const isPast = key < todayKey;
                    const isStored = stored.has(key);
                    const isLocked = isStored && !isPast;
                    const title = isLocked ? "Meglévő nap, nem vehető ki"
                        : isStored ? (isSelected ? "Elmúlt nap, kattintásra kivehető" : "Kivett nap, kattintásra visszatehető") : undefined;
                    return (
                        <button type="button" key={key} disabled={!canToggle(key)} {...cellProps(key)} onClick={event => click(event, key)}
                            className={`day-picker_day${isSelected ? " marked" : ""}${isStored ? " stored" : ""}${key === todayKey ? " today" : ""}`}
                            title={title}
                            aria-pressed={isSelected} aria-label={key}>
                            {date.getDate()}
                        </button>
                    );
                })}
            </div>
            <p className="admin-section_hint day-picker_hint">
                Több napot egyszerre: húzd végig rajtuk az egeret lenyomott gombbal, vagy a Shift billentyűt nyomva tartva.
            </p>
        </div>
    );
}
