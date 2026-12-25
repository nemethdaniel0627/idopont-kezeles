import React, { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import axios from "axios";
import { Alert, Button, MenuItem, TextField, ToggleButton, ToggleButtonGroup } from "@mui/material";
import AdminPage from "../../components/AdminPage";
import PageLoader from "../../components/PageLoader";
import DayPicker from "../../components/polls/DayPicker";
import PollSettings from "../../components/polls/PollSettings";
import { errorMessage } from "../../modules/api";
import { addedDays, addsSlots, pollChanges, removedDays, toEditForm } from "../../modules/pollChanges";
import { WEEK_DAYS, WHOLE_DAY, durationText, formatDay, timeOptions, toMinutes } from "../../modules/pollSlots";

// Editing an existing poll, for its organizer and the admins. The days and the daily window can only grow, and the
// slot and meeting lengths stay, so the answers given so far stay valid. Only days that have passed can be taken out.
export default function PollEdit() {
    const { key } = useParams();
    const navigate = useNavigate();
    const [data, setData] = useState(null);
    const [form, setForm] = useState(null);
    const [loadError, setLoadError] = useState("");
    const [error, setError] = useState("");
    const [saving, setSaving] = useState(false);
    const set = (field, value) => setForm(previous => ({ ...previous, [field]: value }));

    useEffect(() => {
        axios.get(`/polls/${key}`)
            .then(res => {
                setData(res.data.result);
                setForm(toEditForm(res.data.result.poll));
            })
            .catch(err => setLoadError(errorMessage(err, "Nem sikerült betölteni az egyeztetést!")));
    }, [key]);

    const back = { to: `/egyeztetes/${key}`, label: "Vissza az egyeztetéshez" };
    if (loadError !== "" || (data !== null && !data.canManage)) {
        return (
            <AdminPage title="Egyeztetés szerkesztése" back={back}>
                <Alert severity="error">{loadError || "Ezt az egyeztetést csak a szervezője és az adminok szerkeszthetik."}</Alert>
            </AdminPage>
        );
    }
    if (data === null || form === null) return <PageLoader />;

    const { poll, answerCount } = data;
    const storedDays = new Set(poll.mode === "dates" ? poll.dates : poll.weekDays);
    const step = poll.slotMinutes;
    const changes = pollChanges(poll, form);
    const added = addedDays(poll, form).length;
    const removed = removedDays(poll, form).length;
    const hasPastDays = poll.mode === "dates" && poll.dates.some(day => day < formatDay(new Date()));

    // The new days can be taken back, and the stored ones that have passed; the calendar locks the others
    const toggleDay = day => setForm(previous => {
        const days = new Set(previous.days);
        if (days.has(day)) days.delete(day);
        else days.add(day);
        return { ...previous, days };
    });

    const save = async (event) => {
        event.preventDefault();
        if (form.hasDeadline && (!form.deadline || isNaN(form.deadline))) {
            setError("Add meg a határidőt, vagy vedd ki a pipát mellőle!");
            return;
        }
        setSaving(true);
        setError("");
        try {
            await axios.put(`/polls/${key}`, changes);
            navigate(`/egyeztetes/${key}`, { state: { edited: true } });
        } catch (err) {
            setError(errorMessage(err, "Nem sikerült menteni az egyeztetést!"));
            setSaving(false);
        }
    };

    return (
        <AdminPage title="Egyeztetés szerkesztése" back={back}>
            <form className="admin-section poll-create" onSubmit={save}>
                {poll.closedAt !== null
                    ? <Alert severity="info">Ez az egyeztetés le van zárva: az adatait módosíthatod, de válaszolni már nem lehet rá.</Alert>
                    : <></>}
                <TextField label="Az egyeztetés neve" required value={form.title} onChange={event => set("title", event.target.value)}
                    inputProps={{ maxLength: 100 }} />
                <TextField label="Miről szól?" multiline minRows={2} value={form.description} onChange={event => set("description", event.target.value)}
                    inputProps={{ maxLength: 1000 }} />

                <h3>Napok</h3>
                <p className="admin-section_hint poll-create_field-hint">
                    Új napokat adhatsz hozzá; a meglévők nem vehetők ki, hogy a válaszok megmaradjanak.
                    {hasPastDays ? " Az elmúlt napok viszont igen: lapozz vissza hozzájuk, és kattints rájuk." : ""}
                </p>
                {poll.mode === "dates"
                    ? <DayPicker selected={form.days} stored={storedDays} onToggle={toggleDay} />
                    : <ToggleButtonGroup color="primary" value={[...form.days]} className="poll-create_week-days" aria-label="A hét napjai">
                        {WEEK_DAYS.map(day =>
                            <ToggleButton key={day} value={day} disabled={storedDays.has(day)} onClick={() => toggleDay(day)}>{day}</ToggleButton>
                        )}
                    </ToggleButtonGroup>}
                <p className="admin-section_hint poll-create_count">
                    {storedDays.size} meglévő nap{removed > 0 ? `, ebből ${removed} kivéve` : ""}{added > 0 ? `, ${added} új` : ""}
                </p>
                {removed > 0
                    ? <Alert severity="warning">
                        A kivett elmúlt napok mentés után nem tehetők vissza{answerCount > 0 ? ", és a rájuk adott válaszok is törlődnek" : ""}.
                    </Alert>
                    : <></>}

                {step === WHOLE_DAY
                    ? <p className="admin-section_hint poll-create_field-hint">A válaszolók egész napokat jelölnek be; ez utólag nem módosítható.</p>
                    : <>
                        <h3>Milyen időközben találkoznátok?</h3>
                        <div className="admin-section_row">
                            <TextField select label="Ettől" value={form.dayStart} onChange={event => set("dayStart", event.target.value)}
                                helperText="Korábbra tehető.">
                                {timeOptions(step, toMinutes(poll.dayStart) % step, toMinutes(poll.dayStart)).map(time => <MenuItem key={time} value={time}>{time}</MenuItem>)}
                            </TextField>
                            <TextField select label="Eddig" value={form.dayEnd} onChange={event => set("dayEnd", event.target.value)}
                                helperText="Későbbre tehető.">
                                {timeOptions(step, toMinutes(poll.dayEnd)).map(time => <MenuItem key={time} value={time}>{time}</MenuItem>)}
                            </TextField>
                        </div>
                        <p className="admin-section_hint poll-create_field-hint">
                            Az idősávok hossza ({durationText(step)}){poll.meetingMinutes ? ` és a megbeszélés hossza (${durationText(poll.meetingMinutes)})` : " és a megbeszélés hossza"} utólag
                            nem módosítható.
                        </p>
                    </>}
                {answerCount > 0 && addsSlots(poll, form)
                    ? <Alert severity="info">
                        Már {answerCount} válasz érkezett, de az új időpontokat még senki sem jelölte be. Ezek csak akkor lehetnek közös
                        időpontok, ha az eddigi válaszolók kiegészítik a válaszukat: mentés után küldd el nekik újra a linket.
                    </Alert>
                    : <></>}

                <PollSettings form={form} set={set}
                    visibilityNote={answerCount > 0 && changes.answersVisible === true
                        ? <Alert severity="warning">
                            Mindenki, akinél megvan a link, látni fogja az eddigi válaszokat is, amelyeket rejtett válaszokkal adtak.
                        </Alert>
                        : null}
                    emailNote={answerCount > 0 && changes.emailRequired === true
                        ? <Alert severity="info">
                            Az eddigi válaszok e-mail cím nélkül is megmaradnak; aki módosítja a válaszát, annak már meg kell adnia.
                        </Alert>
                        : null}
                    timeZoneNote={answerCount > 0 && "timeZone" in changes
                        ? <Alert severity="warning">
                            Az eddig bejelölt órák nem változnak, de ezután az új időzóna szerint értendők.
                        </Alert>
                        : null} />

                {error !== "" ? <Alert severity="error">{error}</Alert> : <></>}
                <div className="admin-section_actions poll-create_actions">
                    <Button onClick={() => navigate(`/egyeztetes/${key}`)} disabled={saving}>Mégse</Button>
                    <Button type="submit" variant="contained" disabled={saving || Object.keys(changes).length === 0}>Mentés</Button>
                </div>
            </form>
        </AdminPage>
    );
}
