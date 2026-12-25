import { useEffect, useRef, useState } from "react";

// Marking several cells at once with a mouse, for the poll grid and the day picker. A range goes from its first cell to
// the one under the pointer, and every cell in it gets the same value; while it is being drawn it can
// also shrink, giving back what was there before. It is drawn by
// - dragging with the button held,
// - moving the mouse with Shift held, without the button, from the cell it was over when Shift went down,
// - Shift + click: from the last clicked cell to this one.
// On a touch screen, which has neither, each tap toggles a cell (the cell's own onClick, see isMouseClick).
//
// `selected` has the marked ids; what it is (a Set, a Map) is up to the caller:
// - `rangeValue(id, goesOn)` is the value of a range starting at this cell; `goesOn` when the cell was just clicked, and
//   the range goes on with what that click did;
// - `paint(selected, ids, value)` returns a copy where the ids have the value.
// `idsBetween(from, to)` gives the ids of a range, from and to being whatever the cells pass
// to `cellProps`; from === to gives the cell's own id. Returns the range being drawn ({ from, ... } or null), the cell
// under the mouse (`over`, or null; while drawing, the last one), and the cells' handlers.
export default function useRangeSelect({ enabled = true, selected, setSelected, idsBetween, rangeValue, paint }) {
    const [range, setRangeState] = useState(null);
    const [over, setOverState] = useState(null);
    // The same as the states, for the handlers that run before the next render
    const rangeRef = useRef(null);
    const overRef = useRef(null);
    const inside = useRef(false);
    const lastClicked = useRef(null);
    // Where the mouse was when Shift went down, and whether a click has already used this press of Shift
    const shiftFrom = useRef(null);
    const shiftUsed = useRef(false);
    const lastPointer = useRef("mouse");

    const setRange = value => {
        rangeRef.current = value;
        setRangeState(value);
    };
    const setOver = value => {
        overRef.current = value;
        setOverState(value);
    };

    // A drag ends wherever the button is let go, a Shift range when Shift is
    useEffect(() => {
        const end = by => {
            if (rangeRef.current === null || rangeRef.current.by !== by) return;
            setRange(null);
            if (!inside.current) setOver(null);
        };
        const pointerUp = () => end("button");
        const keyDown = event => {
            if (event.key !== "Shift" || event.repeat) return;
            shiftFrom.current = overRef.current;
            shiftUsed.current = false;
        };
        const keyUp = event => {
            if (event.key !== "Shift") return;
            shiftFrom.current = null;
            shiftUsed.current = false;
            end("shift");
        };
        window.addEventListener("pointerup", pointerUp);
        window.addEventListener("pointercancel", pointerUp);
        window.addEventListener("keydown", keyDown);
        window.addEventListener("keyup", keyUp);
        return () => {
            window.removeEventListener("pointerup", pointerUp);
            window.removeEventListener("pointercancel", pointerUp);
            window.removeEventListener("keydown", keyDown);
            window.removeEventListener("keyup", keyUp);
        };
        // eslint-disable-next-line
    }, []);

    // The next time cells can be marked, Shift + click starts afresh
    useEffect(() => {
        if (!enabled) lastClicked.current = null;
    }, [enabled]);

    const valueFrom = (cell, goesOn) => rangeValue(idsBetween(cell, cell)[0], goesOn);

    const extendTo = cell => {
        const { from, value, before } = rangeRef.current;
        setSelected(paint(before, idsBetween(from, cell), value));
    };

    const start = (from, value, by, to) => {
        setRange({ from, value, by, before: selected });
        extendTo(to);
    };

    const pointerDown = (event, cell) => {
        lastPointer.current = event.pointerType;
        if (!enabled || event.pointerType !== "mouse" || event.button !== 0) return;
        // A cell that can't be marked
        if (idsBetween(cell, cell).length === 0) return;
        // No text selection while dragging
        event.preventDefault();
        inside.current = true;
        setOver(cell);
        if (event.shiftKey) {
            shiftUsed.current = true;
            // The click at the end of a Shift range only finishes it
            if (rangeRef.current !== null) {
                setRange(null);
                return;
            }
            if (lastClicked.current !== null) {
                start(lastClicked.current, valueFrom(lastClicked.current, true), "button", cell);
                return;
            }
        }
        lastClicked.current = cell;
        start(cell, valueFrom(cell, false), "button", cell);
    };

    const pointerEnter = (event, cell) => {
        if (!enabled || event.pointerType !== "mouse") return;
        inside.current = true;
        setOver(cell);
        const current = rangeRef.current;
        // The button or Shift was let go where the page could not notice it
        if (current !== null && (current.by === "button" ? event.buttons === 0 : !event.shiftKey)) {
            setRange(null);
            return;
        }
        if (current !== null) {
            extendTo(cell);
        } else if (event.shiftKey && event.buttons === 0 && !shiftUsed.current) {
            const from = shiftFrom.current !== null ? shiftFrom.current : cell;
            // Right after clicking a cell the range goes on with it, instead of turning it back
            const goesOn = lastClicked.current !== null && idsBetween(from, from)[0] === idsBetween(lastClicked.current, lastClicked.current)[0];
            start(from, valueFrom(from, goesOn), "shift", cell);
        }
    };

    const pointerLeave = () => {
        inside.current = false;
        if (rangeRef.current === null) setOver(null);
    };

    return {
        range,
        over,
        // A click of the mouse was already handled when the button went down; a tap or a key was not
        isMouseClick: event => lastPointer.current === "mouse" && event.detail !== 0,
        cellProps: cell => ({
            onPointerDown: event => pointerDown(event, cell),
            onPointerEnter: event => pointerEnter(event, cell),
            onPointerLeave: pointerLeave,
            // Shift + click would select the page's text up to here
            onMouseDown: event => { if (event.shiftKey) event.preventDefault(); },
        }),
    };
}
