import { ANSWER_OPTIONS, DEFAULT_WEIGHT, toWeightMap, weightLabel, withWeight } from "./answerWeights";

it("offers the weights 0 to 3, the last one being the default", () => {
    expect(ANSWER_OPTIONS.map(option => option.weight)).toEqual([0, 1, 2, 3]);
    expect(ANSWER_OPTIONS[ANSWER_OPTIONS.length - 1].weight).toBe(DEFAULT_WEIGHT);
    ANSWER_OPTIONS.forEach(option => expect(weightLabel(option.weight)).toBe(option.label));
});

it("marks slots with a weight; weight 0 takes the mark off", () => {
    const start = toWeightMap({ "kedd 09:00": 3, "kedd 10:00": 0, "kedd 11:00": 1 });
    expect([...start]).toEqual([["kedd 09:00", 3], ["kedd 11:00", 1]]);
    const changed = withWeight(start, ["kedd 09:00", "kedd 10:00"], 2);
    expect(Object.fromEntries(changed)).toEqual({ "kedd 09:00": 2, "kedd 10:00": 2, "kedd 11:00": 1 });
    expect([...withWeight(changed, ["kedd 09:00", "kedd 11:00", "kedd 12:00"], 0)]).toEqual([["kedd 10:00", 2]]);
    // The first one is not touched
    expect(start.size).toBe(2);
    expect(toWeightMap(undefined).size).toBe(0);
});
