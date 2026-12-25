// How good a slot is for a respondent. The weight (0-3) is what is stored and calculated with, here and on the server
// (server/pollSlots.js); the labels are only shown, so they can be changed freely. Each weight's color is in
// polls.scss (`.weight-0` ...). A slot that is not marked has weight 0.
export const ANSWER_OPTIONS = [
    { weight: 0, label: "Biztos nem" },
    { weight: 1, label: "Nem igazán" },
    { weight: 2, label: "Megoldható" },
    { weight: 3, label: "Megfelelő" },
];
export const DEFAULT_WEIGHT = 3;

export const weightLabel = weight => ANSWER_OPTIONS.find(option => option.weight === weight).label;

// The marked slots with their weights, as a Map: only the ones above 0
export const toWeightMap = weights => new Map(Object.entries(weights || {}).filter(([, weight]) => weight > 0));

// A copy of the Map where every slot in `slots` has the weight
export function withWeight(weights, slots, weight) {
    const next = new Map(weights);
    slots.forEach(slot => weight > 0 ? next.set(slot, weight) : next.delete(slot));
    return next;
}
