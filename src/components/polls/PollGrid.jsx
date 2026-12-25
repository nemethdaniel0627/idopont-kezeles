import React, { useEffect, useRef, useState } from "react";
import { STRIP_ORDER, weightLabel, withWeight } from "../../modules/answerWeights";
import { WHOLE_DAY, dayHeader, slotId, timeRange, toMinutes, toTime } from "../../modules/pollSlots";
import ShareStrip from "./ShareStrip";
import SlotTooltip from "./SlotTooltip";
import useRangeSelect from "./useRangeSelect";

// The gray of a slot while viewing, from (nearly) nobody to everybody available. Gray, so the strips' colors stand out on
// it; the lightest is still darker than the white of a slot nobody marked.
const LIGHTEST = [230, 233, 236];
const DARKEST = [152, 161, 168];

// The mouse has to stay still over a slot this long for the tooltip
const HOVER_MS = 1000;

// The availability grid: the poll's days as columns, its slots as rows (a single row when whole days are marked).
// The times are on both sides, so they are close to every day on a wide screen; phones show only the left one.
// - editing: `selected` (a Map) has the weight of the marked slots, each slot has its weight's color, 0 when it is not
//   in it. Marking gives a slot the chosen `weight`. With a mouse, dragging, or moving with Shift held, marks the
//   rectangle between the first slot and the one under the pointer (useRangeSelect.js), so no slot is missed however
//   fast the mouse moves; on a touch screen each tap marks a slot. A day's header marks the whole day.
//   A thick line across the days shows where the slot under the mouse starts; while dragging, one at the top and one at
//   the bottom of the rectangle.
// - viewing: each slot is as dark a gray as the share of respondents available then (`counts`, `total`), and the strip
//   across it shows how the answers are shared among the weights (`weightCounts(slot)`).
//   When the mouse rests on a slot, a tooltip shows who answered what (`namesIn(slot)`, from groupNames). Clicks, taps
//   and keys go to `onSlotClick(slot, byMouse)`. When the answers are hidden from the viewer, `ownSlots` (a Set) marks
//   only the viewer's own answer instead, and there is no tooltip.
export default function PollGrid({ days, times, slotMinutes, editing, selected, setSelected, weight, counts, total, namesIn, weightCounts, ownSlots, focusedSlot, onSlotClick }) {
    const wholeDay = slotMinutes === WHOLE_DAY;
    // The slots of the rectangle between two cells, a cell being { day, time } indexes
    const slotsBetween = (from, to) => {
        const slots = [];
        for (let d = Math.min(from.day, to.day); d <= Math.max(from.day, to.day); d++) {
            for (let t = Math.min(from.time, to.time); t <= Math.max(from.time, to.time); t++) slots.push(slotId(days[d], times[t]));
        }
        return slots;
    };
    const { range, over, isMouseClick, cellProps } = useRangeSelect({ enabled: editing, selected, setSelected, idsBetween: slotsBetween, rangeValue: () => weight, paint: withWeight });

    const showsAnswers = !editing && !ownSlots && total > 0;

    // The cell with the tooltip. One tooltip serves every cell: a grid can have thousands of them.
    const [hoveredCell, setHoveredCell] = useState(null);
    const hoverTimer = useRef(null);
    const hideTooltip = () => {
        clearTimeout(hoverTimer.current);
        setHoveredCell(null);
    };
    // Every move starts the wait again. Once shown, the tooltip stays while the mouse is over its cell or over the tooltip
    // itself (React sends its events here too).
    const pointerMove = event => {
        if (!showsAnswers || event.pointerType !== "mouse" || event.target.closest(".slot-tooltip")) return;
        const cell = event.target.closest(".poll-grid_cell");
        if (cell !== null && cell === hoveredCell) return;
        hideTooltip();
        if (cell !== null) hoverTimer.current = setTimeout(() => setHoveredCell(cell), HOVER_MS);
    };
    useEffect(() => {
        if (!showsAnswers) hideTooltip();
    }, [showsAnswers]);
    useEffect(() => () => clearTimeout(hoverTimer.current), []);

    const mark = slots => setSelected(previous => withWeight(previous, slots, weight));

    const click = (event, slot) => {
        if (!editing) {
            hideTooltip();
            onSlotClick(slot, isMouseClick(event));
            return;
        }
        if (!isMouseClick(event)) mark([slot]);
    };

    const markDay = day => {
        if (editing) mark(times.map(time => slotId(day, time)));
    };

    const keyDown = (event, slot) => {
        if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            if (editing) mark([slot]);
            else click(event, slot);
        }
    };

    const cellStyle = slot => {
        if (editing) return undefined;
        const count = counts[slot] || 0;
        if (count === 0 || total === 0) return undefined;
        const share = count / total;
        return { backgroundColor: `rgb(${LIGHTEST.map((from, i) => Math.round(from + (DARKEST[i] - from) * share)).join(", ")})` };
    };

    const endTime = times.length !== 0 ? toTime(toMinutes(times[times.length - 1]) + slotMinutes) : "";

    // The thick lines, each at the top of the row with this index (times.length: the end of the last slot)
    const lines = !editing || wholeDay || over === null ? []
        : range === null ? [over.time]
        : [Math.min(range.from.time, over.time), Math.max(range.from.time, over.time) + 1];
    const timeClass = index => `poll-grid_time${lines.includes(index) ? " lined" : ""}`;

    return (
        <div className={`poll-grid${editing ? " poll-grid_editing" : ""}${wholeDay ? " poll-grid_whole-day" : ""}`} role="grid"
            style={{ "--poll-days": days.length }} 
            onPointerOver={pointerMove} onPointerMove={pointerMove} onPointerLeave={hideTooltip}>
            <div className="poll-grid_corner" role="columnheader" />
            {days.map(day => {
                const header = dayHeader(day);
                return (
                    <button type="button" key={day} role="columnheader" className="poll-grid_day" onClick={() => markDay(day)}
                        disabled={!editing} title={editing ? "Az egész nap megjelölése" : undefined}>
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
                        const slotWeight = editing ? selected.get(slot) || 0 : null;
                        const isSelected = editing ? selected.has(slot) : Boolean(ownSlots && ownSlots.has(slot));
                        const end = toTime(toMinutes(time) + slotMinutes);
                        const label = `${day} ${timeRange(time, end)}`;
                        const shares = showsAnswers ? weightCounts(slot) : null;
                        const sharesText = shares
                            ? ` (${STRIP_ORDER.filter(w => shares[w] > 0).map(w => `${weightLabel(w)}: ${shares[w]}`).join(", ")})` : "";
                        return (
                            <div key={slot} role="gridcell" tabIndex={0} data-slot={slot}
                                aria-label={editing ? `${label}: ${weightLabel(slotWeight)}` : ownSlots ? `${label}: ${isSelected ? "ráérsz" : "nem jelölted be"}` : `${label}: ${counts[slot] || 0}/${total}${sharesText}`}
                                aria-selected={editing ? isSelected : slot === focusedSlot}
                                className={`poll-grid_cell${editing ? ` weight-${slotWeight}` : isSelected ? " marked" : ""}${dayIndex === days.length - 1 ? " last" : ""}${!editing && slot === focusedSlot ? " focused" : ""}`}
                                style={cellStyle(slot)}
                                {...cellProps({ day: dayIndex, time: timeIndex })}
                                onClick={event => click(event, slot)}
                                onKeyDown={event => keyDown(event, slot)}>
                                {/* Nothing where nobody marked the slot: a grid full of "surely not" strips would hide the rest */}
                                {shares && counts[slot] > 0 ? <ShareStrip counts={shares} /> : <></>}
                            </div>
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
            {showsAnswers && hoveredCell !== null
                ? <SlotTooltip anchor={hoveredCell} groups={namesIn(hoveredCell.dataset.slot)} />
                : <></>}
        </div>
    );
}
