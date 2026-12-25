import React from "react";
import { ANSWER_OPTIONS } from "../../modules/answerWeights";

// Which answer the slots get when they are marked: radio buttons drawn as colored boxes, the chosen one with a thick border
export default function WeightPicker({ value, onChange, disabled }) {
    return (
        <div className="weight-picker" role="radiogroup" aria-labelledby="weight-picker-label">
            <span className="weight-picker_label" id="weight-picker-label">A jelölt időpont nekem:</span>
            <div className="weight-picker_options">
                {ANSWER_OPTIONS.map(({ weight, label }) =>
                    <label key={weight} className={`weight-picker_option weight-${weight}${weight === value ? " chosen" : ""}`}>
                        <input type="radio" name="answer-weight" value={weight} checked={weight === value} disabled={disabled}
                            onChange={() => onChange(weight)} />
                        {label}
                    </label>
                )}
            </div>
        </div>
    );
}
