// Editing an existing poll: its settings as the edit form's values, and what the form changed.
// The server checks the same limits (server/polls.js toPollChanges): the days and the daily window can only grow,
// except that days that have passed can be taken out.

const daysField = poll => (poll.mode === "dates" ? "dates" : "weekDays");

// The days in the form that the poll doesn't have yet, and the poll's days taken out in the form
export const addedDays = (poll, form) => [...form.days].filter(day => !poll[daysField(poll)].includes(day));
export const removedDays = (poll, form) => poll[daysField(poll)].filter(day => !form.days.has(day));

// The stored poll -> the form's values
export function toEditForm(poll) {
    return {
        title: poll.title,
        description: poll.description,
        days: new Set(poll[daysField(poll)]),
        dayStart: poll.dayStart,
        dayEnd: poll.dayEnd,
        hasDeadline: poll.deadline !== null,
        deadline: poll.deadline === null ? null : new Date(poll.deadline),
        timeZone: poll.timeZone,
        answersVisible: poll.answersVisible,
        emailRequired: poll.emailRequired,
    };
}

// The changed fields only, as the server expects them; an empty object when nothing changed.
// So a deadline that has passed can stay while something else is changed.
export function pollChanges(poll, form) {
    const changes = {};
    ["title", "description"].forEach(field => {
        if (form[field].trim() !== poll[field]) changes[field] = form[field].trim();
    });
    ["dayStart", "dayEnd", "timeZone", "answersVisible", "emailRequired"].forEach(field => {
        if (form[field] !== poll[field]) changes[field] = form[field];
    });
    if (addedDays(poll, form).length > 0 || removedDays(poll, form).length > 0) changes[daysField(poll)] = [...form.days];

    const deadline = form.hasDeadline && form.deadline ? form.deadline.getTime() : null;
    const stored = poll.deadline === null ? null : new Date(poll.deadline).getTime();
    if (deadline !== stored) changes.deadline = deadline === null ? null : form.deadline.toISOString();
    return changes;
}

// Whether the form adds slots that nobody has answered yet
export const addsSlots = (poll, form) => addedDays(poll, form).length > 0 || form.dayStart !== poll.dayStart || form.dayEnd !== poll.dayEnd;
