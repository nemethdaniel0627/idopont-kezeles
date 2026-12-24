// Editing an existing poll: its settings as the edit form's values, and what the form changed.
// The server checks the same limits (server/polls.js toPollChanges): the days and the daily window can only grow.

// The stored poll -> the form's values
export function toEditForm(poll) {
    return {
        title: poll.title,
        description: poll.description,
        days: new Set(poll.mode === "dates" ? poll.dates : poll.weekDays),
        dayStart: poll.dayStart,
        dayEnd: poll.dayEnd,
        hasDeadline: poll.deadline !== null,
        deadline: poll.deadline === null ? null : new Date(poll.deadline),
        timeZone: poll.timeZone,
        answersVisible: poll.answersVisible,
    };
}

// The changed fields only, as the server expects them; an empty object when nothing changed.
// So a deadline that has passed can stay while something else is changed.
export function pollChanges(poll, form) {
    const changes = {};
    ["title", "description"].forEach(field => {
        if (form[field].trim() !== poll[field]) changes[field] = form[field].trim();
    });
    ["dayStart", "dayEnd", "timeZone", "answersVisible"].forEach(field => {
        if (form[field] !== poll[field]) changes[field] = form[field];
    });
    const daysField = poll.mode === "dates" ? "dates" : "weekDays";
    if (form.days.size !== poll[daysField].length) changes[daysField] = [...form.days];

    const deadline = form.hasDeadline && form.deadline ? form.deadline.getTime() : null;
    const stored = poll.deadline === null ? null : new Date(poll.deadline).getTime();
    if (deadline !== stored) changes.deadline = deadline === null ? null : form.deadline.toISOString();
    return changes;
}

// Whether the changes add slots that nobody has answered yet
export const addsSlots = changes => ["dates", "weekDays", "dayStart", "dayEnd"].some(field => field in changes);
