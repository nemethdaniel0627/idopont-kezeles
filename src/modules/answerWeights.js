// How good a slot is for a respondent. The weight (0-3) is what is stored and calculated with, here and on the server
// (server/pollSlots.js); the labels are only shown, so they can be changed freely. Each weight's color is in
// polls.scss (`.weight-0` ...). A slot that is not marked has weight 0.
export const ANSWER_OPTIONS = [
  { weight: 3, label: "Megfelelő" },
  { weight: 2, label: "Megoldható" },
  { weight: 1, label: "Nem igazán" },
    { weight: 0, label: "Biztos nem" },
];
export const DEFAULT_WEIGHT = 3;

export const weightLabel = weight => ANSWER_OPTIONS.find(option => option.weight === weight).label;

// The order of the answers in a cell's strip: the best first
export const STRIP_ORDER = ANSWER_OPTIONS.map(option => option.weight).sort((a, b) => b - a);

// How many of the answers give the slot each weight, by weight: [1, 0, 2, 5]
export function countWeights(answers, slot) {
    const counts = ANSWER_OPTIONS.map(() => 0);
    answers.forEach(answer => { counts[answer.weights[slot] || 0] += 1; });
    return counts;
}

// Who gave the slot which weight, the best answer first, the names in alphabetical order: [{ weight: 3, names: ["Anna"] }].
// Only the weights somebody gave.
export function groupNames(answers, slot) {
    return STRIP_ORDER.map(weight => ({
        weight,
        names: answers.filter(answer => (answer.weights[slot] || 0) === weight).map(answer => answer.name)
            .sort((a, b) => a.localeCompare(b, "hu")),
    })).filter(group => group.names.length !== 0);
}

// The marked slots with their weights, as a Map: only the ones above 0
export const toWeightMap = weights => new Map(Object.entries(weights || {}).filter(([, weight]) => weight > 0));

// A copy of the Map where every slot in `slots` has the weight
export function withWeight(weights, slots, weight) {
    const next = new Map(weights);
    slots.forEach(slot => weight > 0 ? next.set(slot, weight) : next.delete(slot));
    return next;
}
