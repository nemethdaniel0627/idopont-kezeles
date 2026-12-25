import { ANSWER_OPTIONS, DEFAULT_WEIGHT, STRIP_ORDER, countWeights, groupNames, toWeightMap, weightLabel, withWeight } from "./answerWeights";

it("offers the weights 0 to 3 in any order, the best one being the default", () => {
    expect(ANSWER_OPTIONS.map(option => option.weight).sort()).toEqual([0, 1, 2, 3]);
    expect(DEFAULT_WEIGHT).toBe(3);
    ANSWER_OPTIONS.forEach(option => expect(weightLabel(option.weight)).toBe(option.label));
});

it("counts a slot's answers by weight, the ones that did not mark it as 0", () => {
    const answers = [{ weights: { "kedd 09:00": 3 } }, { weights: { "kedd 09:00": 1, "kedd 10:00": 2 } }, { weights: { "kedd 09:00": 3 } }, { weights: {} }];
    expect(countWeights(answers, "kedd 09:00")).toEqual([1, 1, 0, 2]);
    expect(countWeights(answers, "kedd 11:00")).toEqual([4, 0, 0, 0]);
    expect(STRIP_ORDER).toEqual([3, 2, 1, 0]);
});

it("groups the names by answer, in alphabetical order", () => {
    const answer = (name, weight) => ({ name, weights: weight === undefined ? {} : { "kedd 09:00": weight } });
    const answers = [answer("Zoltán", 3), answer("Éva", 3), answer("Elek", 3), answer("Fanni", 3), answer("Béla", 1), answer("Cecil"), answer("Anna", 1)];
    expect(groupNames(answers, "kedd 09:00")).toEqual([
        { weight: 3, names: ["Elek", "Éva", "Fanni", "Zoltán"] },
        { weight: 1, names: ["Anna", "Béla"] },
        { weight: 0, names: ["Cecil"] },
    ]);
    expect(groupNames([], "kedd 09:00")).toEqual([]);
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
