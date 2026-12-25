import React from "react";
import { Popper } from "@mui/material";

// Who is available in the slot under the mouse: "2/3" and the names, next to the grid's cell (`anchor`).
// A long list goes on in a second and third column, so it stays on the screen.
export default function SlotTooltip({ anchor, names, total }) {
    return (
        <Popper open anchorEl={anchor} placement="top" className="slot-tooltip" role="tooltip">
            <div className="slot-tooltip_box">
                <strong className="slot-tooltip_count">{names.length}/{total}</strong>
                {names.length !== 0
                    ? <ul style={{ gridTemplateColumns: `repeat(${Math.min(3, Math.ceil(names.length / 10))}, auto)` }}>
                        {names.map((name, index) => <li key={index}>{name}</li>)}
                    </ul>
                    : <></>}
            </div>
        </Popper>
    );
}
