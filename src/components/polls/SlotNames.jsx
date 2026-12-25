import React from "react";
import { weightLabel } from "../../modules/answerWeights";

// Who answered what for a slot: "2/3" (available / all answers), then the names under each kind of answer (`groups`
// from groupNames)
export default function SlotNames({ groups }) {
    const count = wanted => groups.filter(wanted).reduce((sum, group) => sum + group.names.length, 0);
    return (
        <div className="slot-names">
            <strong className="slot-names_count">{count(group => group.weight > 0)}/{count(() => true)}</strong>
            <div className="slot-names_groups">
                {groups.map(({ weight, names }) =>
                    <section key={weight}>
                        <h3><i className={`weight-${weight}`} />{weightLabel(weight)} ({names.length})</h3>
                        <ul>{names.map((name, index) => <li key={index}>{name}</li>)}</ul>
                    </section>
                )}
            </div>
        </div>
    );
}
