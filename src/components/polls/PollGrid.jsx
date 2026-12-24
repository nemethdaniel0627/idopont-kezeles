import React, { useEffect, useRef, useState } from "react";
import { WHOLE_DAY, dayHeader, slotId, timeRange, toMinutes, toTime } from "../../modules/pollSlots";

// The availability grid: the poll's days as columns, its slots as rows (a single row when whole days are marked).
// The times are on both sides, so they are close to every day on a wide screen; phones show only the left one.
// - editing: the slots in `selected` (a Set) are marked. With a mouse, dragging marks or clears the rectangle
//   between the first slot and the one under the pointer (as the first one turned), so no slot is missed
//   however fast the mouse moves; on a touch screen each tap toggles a slot. A day's header fills or clears
//   the whole day. A thick line across the days shows where the slot under the mouse starts; while dragging, one
//   at the top and one at the bottom of the rectangle.
// - viewing: each slot is as blue as the share of respondents available then (`counts`, `total`);
//   clicking one shows who is available in `onSlotFocus`. When the answers are hidden from the viewer,
//   `ownSlots` (a Set) marks only the viewer's own answer instead.
export default function PollGrid({ days, times, slotMinutes, editing, selected, setSelected, counts, total, ownSlots, focusedSlot, onSlotFocus }) {
    const wholeDay = slotMinutes === WHOLE_DAY;
    // While dragging: { day, time } indexes of the first slot, the value it got, and the selection before the drag
    const [drag, setDrag] = useState(null);
    // The index of the time under the mouse, or null; while dragging the last one it was over
    const [hoverTime, setHoverTime] = useState(null);
    const lastPointer = useRef("mouse");

    // A drag ends wherever the button is let go
    useEffect(() => {
        const stop = event => {
            setDrag(null);
            if (!(event.target instanceof Element && event.target.closest(".poll-grid_cell"))) setHoverTime(null);
        };
        window.addEventListener("pointerup", stop);
        window.addEventListener("pointercancel", stop);
        return () => {
            window.removeEventListener("pointerup", stop);
            window.removeEventListener("pointercancel", stop);
        };
    }, []);

    const mark = (slot, value) => setSelected(previous => {
        if (previous.has(slot) === value) return previous;
        const next = new Set(previous);
        if (value) next.add(slot);
        else next.delete(slot);
        return next;
    });

    // The drag's rectangle from its first slot to (dayIndex, timeIndex) gets the drag's value
    const paintTo = (start, dayIndex, timeIndex) => {
        const next = new Set(start.before);
        for (let d = Math.min(start.day, dayIndex); d <= Math.max(start.day, dayIndex); d++) {
            for (let t = Math.min(start.time, timeIndex); t <= Math.max(start.time, timeIndex); t++) {
                const slot = slotId(days[d], times[t]);
                if (start.value) next.add(slot);
                else next.delete(slot);
            }
        }
        setSelected(next);
    };

    const pointerDown = (event, slot, dayIndex, timeIndex) => {
        lastPointer.current = event.pointerType;
        if (!editing || event.pointerType !== "mouse" || event.button !== 0) return;
        // No text selection while dragging
        event.preventDefault();
        const start = { day: dayIndex, time: timeIndex, value: !selected.has(slot), before: selected };
        setDrag(start);
        setHoverTime(timeIndex);
        paintTo(start, dayIndex, timeIndex);
    };

    const pointerEnter = (event, dayIndex, timeIndex) => {
        if (!editing || event.pointerType !== "mouse") return;
        setHoverTime(timeIndex);
        if (drag !== null) paintTo(drag, dayIndex, timeIndex);
    };

    const pointerLeave = () => {
        if (drag === null) setHoverTime(null);
    };

    const click = slot => {
        if (!editing) {
            onSlotFocus(slot === focusedSlot ? null : slot);
            return;
        }
        // A mouse click was already handled when the button went down
        if (lastPointer.current !== "mouse") mark(slot, !selected.has(slot));
    };

    const toggleDay = day => {
        if (!editing) return;
        const daySlots = times.map(time => slotId(day, time));
        const fill = !daySlots.every(slot => selected.has(slot));
        setSelected(previous => {
            const next = new Set(previous);
            daySlots.forEach(slot => fill ? next.add(slot) : next.delete(slot));
            return next;
        });
    };

    const keyDown = (event, slot) => {
        if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            if (editing) mark(slot, !selected.has(slot));
            else click(slot);
        }
    };

    const cellStyle = slot => {
        if (editing) return undefined;
        const count = counts[slot] || 0;
        if (count === 0 || total === 0) return undefined;
        // The page's blue (--calendar-blue), from pale to full; full when everyone is available
        return { backgroundColor: `rgba(57, 162, 219, ${0.15 + 0.85 * (count / total)})` };
    };

    const endTime = times.length !== 0 ? toTime(toMinutes(times[times.length - 1]) + slotMinutes) : "";

    // The thick lines, each at the top of the row with this index (times.length: the end of the last slot)
    const lines = !editing || wholeDay || hoverTime === null ? []
        : drag === null ? [hoverTime]
        : [Math.min(drag.time, hoverTime), Math.max(drag.time, hoverTime) + 1];
    const timeClass = index => `poll-grid_time${lines.includes(index) ? " lined" : ""}`;

    return (
        <div className={`poll-grid${editing ? " poll-grid_editing" : ""}${wholeDay ? " poll-grid_whole-day" : ""}`} role="grid"
            style={{ "--poll-days": days.length }}>
            <div className="poll-grid_corner" role="columnheader" />
            {days.map(day => {
                const header = dayHeader(day);
                return (
                    <button type="button" key={day} role="columnheader" className="poll-grid_day" onClick={() => toggleDay(day)}
                        disabled={!editing} title={editing ? "Az egész nap kijelölése vagy törlése" : undefined}>
                        <span className="poll-grid_day-top">{header.top}</span>
                        {header.bottom !== "" ? <span className="poll-grid_day-bottom">{header.bottom}</span> : <></>}
                    </button>
                );
            })}
            {/* The times on the right repeat the ones on the left, so screen readers skip them */}
            {!wholeDay ? <div className="poll-grid_corner right" aria-hidden="true" /> : <></>}
            {times.map((time, timeIndex) => (
                <React.Fragment key={time}>
                    <div className={timeClass(timeIndex)} role="rowheader">{wholeDay ? "Egész nap" : time}</div>
                    {days.map((day, dayIndex) => {
                        const slot = slotId(day, time);
                        const isSelected = editing ? selected.has(slot) : Boolean(ownSlots && ownSlots.has(slot));
                        const end = toTime(toMinutes(time) + slotMinutes);
                        const label = `${day} ${timeRange(time, end)}`;
                        return (
                            <div key={slot} role="gridcell" tabIndex={0} data-slot={slot}
                                aria-label={editing ? label : ownSlots ? `${label}: ${isSelected ? "ráérsz" : "nem jelölted be"}` : `${label}: ${counts[slot] || 0}/${total}`}
                                aria-selected={editing ? isSelected : slot === focusedSlot}
                                className={`poll-grid_cell${isSelected ? " marked" : ""}${dayIndex === days.length - 1 ? " last" : ""}${!editing && slot === focusedSlot ? " focused" : ""}`}
                                style={cellStyle(slot)}
                                onPointerDown={event => pointerDown(event, slot, dayIndex, timeIndex)}
                                onPointerEnter={event => pointerEnter(event, dayIndex, timeIndex)}
                                onPointerLeave={pointerLeave}
                                onClick={() => click(slot)}
                                onKeyDown={event => keyDown(event, slot)} />
                        );
                    })}
                    {!wholeDay ? <div className={`${timeClass(timeIndex)} right`} aria-hidden="true">{time}</div> : <></>}
                </React.Fragment>
            ))}
            {/* The end of the last slot, so the window's closing time can be read too */}
            {times.length !== 0 && !wholeDay
                ? <>
                    <div className={`${timeClass(times.length)} poll-grid_end-time`}>{endTime}</div>
                    {days.map(day => <div key={`end_${day}`} className="poll-grid_end" />)}
                    <div className={`${timeClass(times.length)} poll-grid_end-time right`} aria-hidden="true">{endTime}</div>
                </>
                : <></>}
            {/* Row 1 is the days' header, column 1 the times */}
            {lines.map((index, i) =>
                <div key={i} className="poll-grid_line" aria-hidden="true" style={{ gridRow: index + 2, gridColumn: `2 / ${days.length + 2}` }} />)}
        </div>
    );
}
