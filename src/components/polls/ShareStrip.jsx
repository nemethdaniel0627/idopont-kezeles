import React from "react";
import { STRIP_ORDER } from "../../modules/answerWeights";

// The strip across a grid cell: how the answers to its slot are shared among the weights, the best first. `counts` has
// the number of answers by weight. The parts' lengths follow the counts, but none gets too short to be seen (its
// min-width in polls.scss; the others then share the rest).
export default function ShareStrip({ counts }) {
    return (
        <div className="share-strip" aria-hidden="true">
            {STRIP_ORDER.filter(weight => counts[weight] > 0).map(weight =>
                <span key={weight} className={`share-strip_part weight-${weight}`} style={{ flexGrow: counts[weight] }} />)}
        </div>
    );
}
