import React, { useLayoutEffect, useRef, useState } from "react";
import { Popper } from "@mui/material";
import SlotNames from "./SlotNames";

// Tells whether the list is longer than its place. A component of its own, because the Popper adds its content to the
// page later than it is rendered itself: only this one's effect finds it there.
function TooltipBox({ groups, onMeasure }) {
    const box = useRef(null);
    useLayoutEffect(() => {
        const list = box.current.querySelector(".slot-names_groups");
        onMeasure(list.scrollHeight > list.clientHeight);
    }, [groups, onMeasure]);
    return <div className="slot-tooltip_box" ref={box}><SlotNames groups={groups} /></div>;
}

// Who answered what for the slot under the mouse, next to the grid's cell (`anchor`). Its size is limited: a long list
// scrolls, and only then can the mouse go onto the tooltip; a short one never gets in the way of the cells under it.
export default function SlotTooltip({ anchor, groups }) {
    const [scrolls, setScrolls] = useState(false);
    return (
        <Popper open anchorEl={anchor} placement="top" className={`slot-tooltip${scrolls ? " scrolls" : ""}`} role="tooltip">
            <TooltipBox groups={groups} onMeasure={setScrolls} />
        </Popper>
    );
}
