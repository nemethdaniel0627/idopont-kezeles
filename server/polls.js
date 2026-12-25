const database = require('./database');
const { WEEK_DAYS } = require('./recurrence');
const { ValidationError, HttpError, toTitle } = require('./validation');
const { toEmail, toPhone } = require('./auth');
const { createToken, hashToken } = require('./passwords');
const { MAX_WEIGHT, daysOf, timesOf, slotsOf, weightsOf, computeResults, isClosed, toMinutes } = require('./pollSlots');
const { encrypt, decrypt, decryptRow, lookupHash, ENCRYPTED_COLUMNS } = require('./encryption');

// Rows as stored, with the personal data decrypted
const toPoll = row => (row ? decryptRow(row, ENCRYPTED_COLUMNS.polls) : null);
const toAnswer = row => (row ? decryptRow(row, ENCRYPTED_COLUMNS.pollAnswers) : null);

const MAX_DATES = 31;
// Whole days are marked: one slot a day, from 00:00 to 24:00
const WHOLE_DAY = 24 * 60;
const SLOT_SIZES = [15, 30, 60, WHOLE_DAY];
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const START_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;
// The window may end at midnight
const END_PATTERN = /^(([01]\d|2[0-3]):[0-5]\d|24:00)$/;
const DEFAULT_TIME_ZONE = 'Europe/Budapest';

const COLUMNS = `id, "publicKey", "organizerId", title, description, mode, dates, "weekDays",
    to_char("dayStart", 'HH24:MI') AS "dayStart", to_char("dayEnd", 'HH24:MI') AS "dayEnd", "slotMinutes",
    "meetingMinutes", deadline, "timeZone", "answersVisible", "emailRequired", "closedAt",
    "createdAt"`;
const ANSWER_COLUMNS = `id, name, "userId", "contactEmail", "contactPhone", slots, weights, "createdAt", "updatedAt"`;

const isEmpty = value => value === undefined || value === null || value === '';

function isValidTimeZone(zone) {
    try {
        new Intl.DateTimeFormat('en', { timeZone: zone });
        return true;
    } catch (err) {
        return false;
    }
}

// Today's date ("2026-11-03") in the time zone
const todayIn = (zone, now) => new Intl.DateTimeFormat('en-CA', { timeZone: zone }).format(now);

// A real calendar date in "YYYY-MM-DD" form
function isDate(value) {
    if (typeof value !== 'string' || !DATE_PATTERN.test(value)) return false;
    const [year, month, day] = value.split('-').map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));
    return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

function toDeadline(value, now) {
    if (isEmpty(value)) return null;
    const deadline = new Date(value);
    if (isNaN(deadline)) throw new ValidationError('Hibás határidő!');
    if (deadline <= now) throw new ValidationError('A határidő a jövőben legyen!');
    return deadline;
}

function toDescription(value) {
    const description = typeof value === 'string' ? value.trim() : '';
    if (description.length > 1000) throw new ValidationError('A leírás legfeljebb 1000 karakter lehet!');
    return description;
}

function toPollTitle(value) {
    const title = toTitle(value, 'Nincs megadva az egyeztetés neve!');
    if (title.length > 100) throw new ValidationError('A név legfeljebb 100 karakter lehet!');
    return title;
}

// Checks a new poll and returns the values to store
function toPollValues(body, now = new Date()) {
    const timeZone = isEmpty(body.timeZone) ? DEFAULT_TIME_ZONE : body.timeZone;
    if (typeof timeZone !== 'string' || !isValidTimeZone(timeZone)) throw new ValidationError('Hibás időzóna!');

    const mode = body.mode;
    let dates = null;
    let weekDays = null;
    if (mode === 'dates') {
        if (!Array.isArray(body.dates) || !body.dates.every(isDate)) throw new ValidationError('Hibás dátum!');
        dates = [...new Set(body.dates)].sort();
        if (dates.length === 0) throw new ValidationError('Válassz legalább egy napot!');
        if (dates.length > MAX_DATES) throw new ValidationError(`Legfeljebb ${MAX_DATES} nap választható!`);
        if (dates[0] < todayIn(timeZone, now)) throw new ValidationError('Múltbeli nap nem választható!');
    } else if (mode === 'weekdays') {
        weekDays = Array.isArray(body.weekDays) ? WEEK_DAYS.filter(day => body.weekDays.includes(day)) : [];
        if (weekDays.length === 0) throw new ValidationError('Válassz legalább egy napot!');
    } else {
        throw new ValidationError('Hibás egyeztetés típus!');
    }

    const slotMinutes = Number(body.slotMinutes);
    if (!SLOT_SIZES.includes(slotMinutes)) throw new ValidationError('Az idősáv 15, 30 vagy 60 perces, vagy egész napos lehet!');
    // A window or a meeting length means nothing for whole days, so they are not taken from the request
    const wholeDay = slotMinutes === WHOLE_DAY;
    const dayStart = wholeDay ? '00:00' : body.dayStart;
    const dayEnd = wholeDay ? '24:00' : body.dayEnd;
    if (typeof dayStart !== 'string' || !START_PATTERN.test(dayStart) || typeof dayEnd !== 'string' || !END_PATTERN.test(dayEnd)) {
        throw new ValidationError('Hibás napi időablak!');
    }
    const windowMinutes = toMinutes(dayEnd) - toMinutes(dayStart);
    if (windowMinutes <= 0) throw new ValidationError('A napi időablak kezdete a vége előtt legyen!');
    if (windowMinutes % slotMinutes !== 0) throw new ValidationError(`A napi időablak hossza legyen ${slotMinutes} perc többszöröse!`);

    let meetingMinutes = null;
    if (!wholeDay && !isEmpty(body.meetingMinutes)) {
        meetingMinutes = Number(body.meetingMinutes);
        if (!Number.isInteger(meetingMinutes) || meetingMinutes < slotMinutes || meetingMinutes % slotMinutes !== 0) {
            throw new ValidationError(`A megbeszélés hossza legyen ${slotMinutes} perc többszöröse!`);
        }
        if (meetingMinutes > windowMinutes) throw new ValidationError('A megbeszélés nem lehet hosszabb a napi időablaknál!');
    }

    return {
        title: toPollTitle(body.title),
        description: toDescription(body.description),
        mode, dates, weekDays, dayStart, dayEnd, slotMinutes, meetingMinutes,
        deadline: toDeadline(body.deadline, now),
        timeZone,
        answersVisible: body.answersVisible !== false,
        emailRequired: body.emailRequired === true,
    };
}

const DAYS_ONLY_ADDED = 'A meglévő napok nem vehetők ki, csak újak adhatók hozzá!';
const ONLY_PAST_REMOVED = 'A meglévő napok közül csak az elmúltak vehetők ki!';

// Checks the changes of an existing poll ({ field: value }, any of them) and returns the values to store; a field
// that is not sent stays as it is. The days and the daily window can only grow and the slots stay the same, so
// every answer given so far stays valid; only days that have passed can be taken out (update() clears their answers).
function toPollChanges(poll, body, now = new Date()) {
    const has = key => Boolean(body) && Object.prototype.hasOwnProperty.call(body, key);
    const same = (a, b) => (isEmpty(a) && isEmpty(b)) || String(a) === String(b);
    if (has('mode') && body.mode !== poll.mode) throw new ValidationError('Az egyeztetés típusa utólag nem módosítható!');
    if ((has('slotMinutes') && !same(body.slotMinutes, poll.slotMinutes))
        || (has('meetingMinutes') && !same(body.meetingMinutes, poll.meetingMinutes))) {
        throw new ValidationError('Az idősávok és a megbeszélés hossza utólag nem módosítható!');
    }
    if (has('answersVisible') && typeof body.answersVisible !== 'boolean') throw new ValidationError('Hibás láthatóság!');
    if (has('emailRequired') && typeof body.emailRequired !== 'boolean') throw new ValidationError('Hibás e-mail beállítás!');

    const timeZone = has('timeZone') ? body.timeZone : poll.timeZone;
    if (typeof timeZone !== 'string' || !isValidTimeZone(timeZone)) throw new ValidationError('Hibás időzóna!');

    let { dates, weekDays } = poll;
    if (poll.mode === 'dates' && has('dates')) {
        if (!Array.isArray(body.dates) || !body.dates.every(isDate)) throw new ValidationError('Hibás dátum!');
        dates = [...new Set(body.dates)].sort();
        if (dates.length === 0) throw new ValidationError('Válassz legalább egy napot!');
        // The poll's own days may have passed since
        const today = todayIn(timeZone, now);
        if (poll.dates.some(day => day >= today && !dates.includes(day))) throw new ValidationError(ONLY_PAST_REMOVED);
        if (dates.length > MAX_DATES) throw new ValidationError(`Legfeljebb ${MAX_DATES} nap választható!`);
        if (dates.some(day => day < today && !poll.dates.includes(day))) throw new ValidationError('Múltbeli nap nem választható!');
    }
    if (poll.mode === 'weekdays' && has('weekDays')) {
        weekDays = Array.isArray(body.weekDays) ? WEEK_DAYS.filter(day => body.weekDays.includes(day)) : [];
        if (poll.weekDays.some(day => !weekDays.includes(day))) throw new ValidationError(DAYS_ONLY_ADDED);
    }

    const dayStart = has('dayStart') ? body.dayStart : poll.dayStart;
    const dayEnd = has('dayEnd') ? body.dayEnd : poll.dayEnd;
    if (typeof dayStart !== 'string' || !START_PATTERN.test(dayStart) || typeof dayEnd !== 'string' || !END_PATTERN.test(dayEnd)) {
        throw new ValidationError('Hibás napi időablak!');
    }
    const earlier = toMinutes(poll.dayStart) - toMinutes(dayStart);
    const later = toMinutes(dayEnd) - toMinutes(poll.dayEnd);
    if (earlier < 0 || later < 0) throw new ValidationError('A napi időablak csak bővíthető, nem szűkíthető!');
    // Whole slots on both sides, so the existing slots keep their times
    if (earlier % poll.slotMinutes !== 0 || later % poll.slotMinutes !== 0) {
        throw new ValidationError(`A napi időablak ${poll.slotMinutes} perces lépésekben bővíthető!`);
    }

    // A deadline that has passed may stay as it is, but a new one must be ahead
    const deadlineKept = !has('deadline')
        || (!isEmpty(body.deadline) && poll.deadline !== null && new Date(body.deadline).getTime() === new Date(poll.deadline).getTime());
    return {
        title: has('title') ? toPollTitle(body.title) : poll.title,
        description: has('description') ? toDescription(body.description) : poll.description,
        dates, weekDays, dayStart, dayEnd, timeZone,
        deadline: deadlineKept ? poll.deadline : toDeadline(body.deadline, now),
        answersVisible: has('answersVisible') ? body.answersVisible : poll.answersVisible,
        emailRequired: has('emailRequired') ? body.emailRequired : poll.emailRequired,
    };
}

// "Kiss  Anna " and "kiss anna" are the same respondent
const toNameKey = name => name.trim().replace(/\s+/g, ' ').toLowerCase();

// The weight of each slot in the request: { "<slot>": 0-3 }. A page opened before there were weights sends only the
// list of the marked slots, which are all good.
function toWeights(body) {
    if (body.weights === undefined) {
        if (!Array.isArray(body.slots)) throw new ValidationError('Hibás időpontok!');
        return new Map(body.slots.map(slot => [slot, MAX_WEIGHT]));
    }
    if (body.weights === null || typeof body.weights !== 'object' || Array.isArray(body.weights)) throw new ValidationError('Hibás időpontok!');
    const weights = new Map(Object.entries(body.weights));
    if ([...weights.values()].some(weight => !Number.isInteger(weight) || weight < 0 || weight > MAX_WEIGHT)) {
        throw new ValidationError('Hibás választás!');
    }
    return weights;
}

function toAnswerValues(poll, body) {
    const name = toTitle(body.name, 'Add meg a neved!').replace(/\s+/g, ' ');
    if (name.length > 50) throw new ValidationError('A név legfeljebb 50 karakter lehet!');
    const hasEmail = typeof body.contactEmail === 'string' && body.contactEmail.trim() !== '';
    if (poll.emailRequired && !hasEmail) throw new ValidationError('Add meg az e-mail címed, ennél az egyeztetésnél kötelező!');
    const chosen = toWeights(body);
    const allSlots = slotsOf(poll);
    if ([...chosen.keys()].some(slot => !allSlots.includes(slot))) throw new ValidationError('Hibás időpont!');
    const slots = allSlots.filter(slot => chosen.get(slot) > 0);
    return {
        name,
        nameKey: toNameKey(name),
        // In the poll's order
        slots,
        weights: slots.map(slot => chosen.get(slot)),
        contactEmail: hasEmail ? toEmail(body.contactEmail) : '',
        contactPhone: toPhone(body.contactPhone),
    };
}

// ----- Database -----

async function create(userId, body) {
    const values = toPollValues(body);
    const rows = await database.query(
        `INSERT INTO polls ("publicKey", "organizerId", title, description, mode, dates, "weekDays", "dayStart", "dayEnd",
            "slotMinutes", "meetingMinutes", deadline, "timeZone", "answersVisible", "emailRequired")
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15) RETURNING ${COLUMNS}`,
        [createToken(), userId, encrypt(values.title), encrypt(values.description), values.mode, values.dates, values.weekDays,
            values.dayStart, values.dayEnd, values.slotMinutes, values.meetingMinutes, values.deadline, values.timeZone,
            values.answersVisible, values.emailRequired]);
    return toPoll(rows[0]);
}

// The poll behind a link, or null (also for a removed poll)
async function getByKey(key) {
    if (typeof key !== 'string' || key.length > 100) return null;
    const rows = await database.query(`SELECT ${COLUMNS} FROM polls WHERE "publicKey" = $1 AND "deletedAt" IS NULL`, [key]);
    return toPoll(rows[0]);
}

const canManage = (poll, user) => Boolean(user && (user.id === poll.organizerId || user.role === 'admin'));

// What anyone may see of an answer, and what only its owner and the poll's managers may see
const publicAnswer = answer => ({ id: answer.id, name: answer.name, slots: answer.slots, weights: weightsOf(answer) });
const fullAnswer = answer => ({ ...publicAnswer(answer), contactEmail: answer.contactEmail, contactPhone: answer.contactPhone });

function publicPoll(poll, organizerName) {
    const { id, organizerId, ...rest } = poll;
    return { ...rest, organizerName };
}

// The poll page's data for this viewer. Answers and the result only when they are visible to everyone,
// or the viewer is the organizer or an admin; contacts only for them.
async function view(poll, user, now = new Date()) {
    const answers = (await database.query(
        `SELECT ${ANSWER_COLUMNS} FROM "pollAnswers" WHERE "pollId" = $1 ORDER BY "createdAt", id`, [poll.id])).map(toAnswer);
    const organizer = await database.query(`SELECT name FROM users WHERE id = $1`, [poll.organizerId]);
    const manage = canManage(poll, user);
    const visible = poll.answersVisible || manage;
    const mine = user ? answers.find(answer => answer.userId === user.id) : undefined;
    return {
        poll: publicPoll(poll, organizer.length ? decrypt(organizer[0].name) : ''),
        days: daysOf(poll),
        times: timesOf(poll),
        closed: isClosed(poll, now),
        canManage: manage,
        isOrganizer: Boolean(user && user.id === poll.organizerId),
        answerCount: answers.length,
        answers: visible ? answers.map(manage ? fullAnswer : publicAnswer) : null,
        results: visible ? computeResults(poll, answers) : null,
        myAnswer: mine ? fullAnswer(mine) : null,
    };
}

// The answer that belongs to the private edit key, or null
async function answerByKey(poll, editKey) {
    if (typeof editKey !== 'string' || editKey === '') return null;
    const rows = await database.query(
        `SELECT ${ANSWER_COLUMNS} FROM "pollAnswers" WHERE "pollId" = $1 AND "editKeyHash" = $2`, [poll.id, hashToken(editKey)]);
    return rows.length ? fullAnswer(toAnswer(rows[0])) : null;
}

const CLOSED = 'Ez az egyeztetés lezárult, már nem lehet válaszolni.';
const NAME_TAKEN = 'Ezzel a névvel már válaszolt valaki!';
const UNIQUE_VIOLATION = '23505';

// Saves an answer: the one with the edit key, else the one with the same name, else a new one. Returns
// { answer, editKey }; the edit key only for a new answer (it is stored only as a hash). An answer found by
// name keeps its name as first written, and an empty contact keeps the stored one, since the person may not see it.
async function saveAnswer(poll, body, user, now = new Date()) {
    if (isClosed(poll, now)) throw new HttpError(409, CLOSED);
    const values = toAnswerValues(poll, body);
    const userId = user ? user.id : null;
    // As stored: the name and contacts encrypted, the name and the email also as lookup hashes
    const stored = {
        name: encrypt(values.name),
        nameKey: lookupHash(values.name),
        contactEmail: encrypt(values.contactEmail),
        contactPhone: encrypt(values.contactPhone),
        contactEmailHash: lookupHash(values.contactEmail),
    };

    try {
        if (typeof body.editKey === 'string' && body.editKey !== '') {
            const rows = await database.query(
                `UPDATE "pollAnswers" SET name = $3, "nameKey" = $4, slots = $5, "contactEmail" = $6, "contactPhone" = $7,
                    "userId" = COALESCE("userId", $8), "contactEmailHash" = $9, weights = $10, "updatedAt" = now()
                WHERE "pollId" = $1 AND "editKeyHash" = $2 RETURNING ${ANSWER_COLUMNS}`,
                [poll.id, hashToken(body.editKey), stored.name, stored.nameKey, values.slots, stored.contactEmail,
                    stored.contactPhone, userId, stored.contactEmailHash, values.weights]);
            if (rows.length) return { answer: fullAnswer(toAnswer(rows[0])), editKey: null };
            // An unknown key (e.g. from another browser's storage): go on by name
        }

        const editKey = createToken();
        const rows = await database.query(
            `INSERT INTO "pollAnswers" ("pollId", name, "nameKey", "editKeyHash", "userId", "contactEmail", "contactPhone", slots,
                "contactEmailHash", weights)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
            ON CONFLICT ("pollId", "nameKey") DO UPDATE SET slots = EXCLUDED.slots, weights = EXCLUDED.weights,
                "contactEmail" = CASE WHEN EXCLUDED."contactEmail" = '' THEN "pollAnswers"."contactEmail" ELSE EXCLUDED."contactEmail" END,
                "contactPhone" = CASE WHEN EXCLUDED."contactPhone" = '' THEN "pollAnswers"."contactPhone" ELSE EXCLUDED."contactPhone" END,
                "contactEmailHash" = CASE WHEN EXCLUDED."contactEmail" = '' THEN "pollAnswers"."contactEmailHash" ELSE EXCLUDED."contactEmailHash" END,
                "userId" = COALESCE("pollAnswers"."userId", EXCLUDED."userId"), "updatedAt" = now()
            RETURNING ${ANSWER_COLUMNS}, (xmax = 0) AS created`,
            [poll.id, stored.name, stored.nameKey, hashToken(editKey), userId, stored.contactEmail, stored.contactPhone, values.slots,
                stored.contactEmailHash, values.weights]);
        const row = toAnswer(rows[0]);
        // Found by name: the stored contacts stay hidden unless the answer is the logged-in user's own,
        // so typing someone else's name never shows their email or phone
        const own = row.created || (user && row.userId === user.id);
        const answer = own ? fullAnswer(row) : { ...publicAnswer(row), contactEmail: values.contactEmail, contactPhone: values.contactPhone };
        return { answer, editKey: row.created ? editKey : null };
    } catch (err) {
        // Renaming with the edit key to a name someone else already has
        if (err.code === UNIQUE_VIOLATION) throw new ValidationError(NAME_TAKEN);
        throw err;
    }
}

// Changes the poll for its organizer or an admin (see toPollChanges for what may change). The slots of the days
// taken out are cleared from the answers too: an answer may only have the poll's own slots.
async function update(poll, body, now = new Date()) {
    const values = toPollChanges(poll, body, now);
    const removedDays = poll.mode === 'dates' ? poll.dates.filter(day => !values.dates.includes(day)) : [];
    return database.transaction(async client => {
        const { rows } = await client.query(
            `UPDATE polls SET title = $2, description = $3, "answersVisible" = $4, deadline = $5, dates = $6, "weekDays" = $7,
                "dayStart" = $8, "dayEnd" = $9, "timeZone" = $10, "emailRequired" = $11
            WHERE id = $1 RETURNING ${COLUMNS}`,
            [poll.id, encrypt(values.title), encrypt(values.description), values.answersVisible, values.deadline, values.dates,
                values.weekDays, values.dayStart, values.dayEnd, values.timeZone, values.emailRequired]);
        if (removedDays.length > 0) {
            await client.query(
                `UPDATE "pollAnswers" SET
                    slots = ARRAY(
                        SELECT slot FROM unnest(slots) WITH ORDINALITY AS s(slot, position)
                        WHERE split_part(slot, ' ', 1) <> ALL($2::text[]) ORDER BY position),
                    weights = ARRAY(
                        SELECT weight FROM unnest(slots, weights) WITH ORDINALITY AS s(slot, weight, position)
                        WHERE split_part(slot, ' ', 1) <> ALL($2::text[]) AND weight IS NOT NULL ORDER BY position)
                WHERE "pollId" = $1`, [poll.id, removedDays]);
        }
        return toPoll(rows[0]);
    });
}

async function close(poll) {
    const rows = await database.query(
        `UPDATE polls SET "closedAt" = COALESCE("closedAt", now()) WHERE id = $1 RETURNING ${COLUMNS}`, [poll.id]);
    return toPoll(rows[0]);
}

// Soft delete: the poll and its answers stay, hidden
async function remove(poll) {
    await database.query(`UPDATE polls SET "deletedAt" = now() WHERE id = $1`, [poll.id]);
}

// A list item: the poll with its answer count and status
const LIST_COLUMNS = `p."publicKey", p.title, p.mode, p.dates, p."weekDays", p.deadline, p."closedAt", p."createdAt",
    (SELECT count(*)::int FROM "pollAnswers" a WHERE a."pollId" = p.id) AS "answerCount"`;
const withStatus = now => poll => ({ ...poll, closed: isClosed(poll, now) });

async function listByOrganizer(userId, now = new Date()) {
    const rows = await database.query(
        `SELECT ${LIST_COLUMNS} FROM polls p WHERE p."organizerId" = $1 AND p."deletedAt" IS NULL ORDER BY p."createdAt" DESC`, [userId]);
    return rows.map(toPoll).map(withStatus(now));
}

async function listAll(now = new Date()) {
    const rows = await database.query(
        `SELECT ${LIST_COLUMNS}, u.email AS "organizerEmail", u.name AS "organizerName"
        FROM polls p JOIN users u ON u.id = p."organizerId" WHERE p."deletedAt" IS NULL ORDER BY p."createdAt" DESC`);
    return rows.map(toPoll)
        .map(poll => ({ ...poll, organizerEmail: decrypt(poll.organizerEmail), organizerName: decrypt(poll.organizerName) }))
        .map(withStatus(now));
}

module.exports = {
    create, getByKey, canManage, view, answerByKey, saveAnswer, update, close, remove, listByOrganizer, listAll,
    toPollValues, toPollChanges, toAnswerValues, toNameKey,
};
