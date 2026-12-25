import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import axios from "axios";
import {
    Alert, AlertTitle, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, ListItemIcon, Menu, MenuItem, Snackbar, TextField
} from "@mui/material";
import MoreVertIcon from '@mui/icons-material/MoreVert';
import EventAvailableIcon from '@mui/icons-material/EventAvailable';
import InsightsIcon from '@mui/icons-material/Insights';
import LinkIcon from '@mui/icons-material/Link';
import LockIcon from '@mui/icons-material/Lock';
import DeleteIcon from '@mui/icons-material/Delete';
import EditIcon from '@mui/icons-material/Edit';
import VisibilityIcon from '@mui/icons-material/Visibility';
import VisibilityOffIcon from '@mui/icons-material/VisibilityOff';
import AdminPage from "../../components/AdminPage";
import PollGrid from "../../components/polls/PollGrid";
import SlotDialog from "../../components/polls/SlotDialog";
import WeightPicker from "../../components/polls/WeightPicker";
import { DEFAULT_WEIGHT, STRIP_ORDER, countWeights, groupNames, toWeightMap, weightLabel } from "../../modules/answerWeights";
import AnswerDialog from "../../components/polls/AnswerDialog";
import { useAuth } from "../../auth/AuthContext";
import { errorMessage } from "../../modules/api";
import { copyText } from "../../modules/clipboard";
import Calendar from "../../modules/Calendar";
import { WHOLE_DAY, describeDays, durationText, rangeText, toMinutes, toTime } from "../../modules/pollSlots";
import { privateLink, remember, remembered } from "../../modules/pollStorage";

const REFRESH_MS = 30 * 1000;

const nameKey = name => name.trim().replace(/\s+/g, " ").toLowerCase();

// The poll's settings in a few short lines
function PollInfo({ data }) {
    const { poll } = data;
    return (
        <section className="admin-section poll-info">
            <div className="poll-info_status">
                {data.closed ? <Chip icon={<LockIcon />} label="Lezárva" /> : <Chip color="success" label="Nyitott" />}
                {poll.organizerName ? <span>Szervező: {poll.organizerName}</span> : <></>}
            </div>
            {poll.description ? <p className="poll-info_description">{poll.description}</p> : <></>}
            <dl className="poll-info_settings">
                <div><dt>Napok</dt><dd>{describeDays(poll)}</dd></div>
                <div><dt>Időablak</dt><dd>{poll.slotMinutes === WHOLE_DAY ? "Egész nap" : `${poll.dayStart}–${poll.dayEnd}, ${poll.slotMinutes} perces sávok`}</dd></div>
                {poll.meetingMinutes ? <div><dt>Megbeszélés hossza</dt><dd>{durationText(poll.meetingMinutes)}</dd></div> : <></>}
                {poll.deadline ? <div><dt>Határidő</dt><dd>{Calendar.getDateWithFormat(new Date(poll.deadline), true)}</dd></div> : <></>}
                <div><dt>Időzóna</dt><dd>{poll.timeZone}</dd></div>
            </dl>
        </section>
    );
}

// The page behind a poll's link. Anyone can answer without login; see the plan for who sees what.
export default function PollPage() {
    const { key } = useParams();
    const location = useLocation();
    const navigate = useNavigate();
    const { user } = useAuth();
    const [data, setData] = useState(null);
    const [loadError, setLoadError] = useState("");
    // { name, editKey } this browser remembers. A private link's key is taken over first.
    const [stored, setStored] = useState(() => {
        const fromLink = new URLSearchParams(location.search).get("valasz");
        if (fromLink) remember(key, { ...(remembered(key) || {}), editKey: fromLink });
        return remembered(key);
    });
    const [own, setOwn] = useState(null);
    const [editing, setEditing] = useState(false);
    // The marked slots with their weights, and the weight the next marked ones get
    const [selected, setSelected] = useState(new Map());
    const [weight, setWeight] = useState(DEFAULT_WEIGHT);
    const [respondent, setRespondent] = useState(null);
    const [dialogOpen, setDialogOpen] = useState(false);
    const [focusedSlot, setFocusedSlot] = useState(null);
    // The slot whose answers are shown in a dialog
    const [namesSlot, setNamesSlot] = useState(null);
    const lastNames = useRef({ title: "", groups: [] });
    const [saving, setSaving] = useState(false);
    const [saveError, setSaveError] = useState("");
    const [newLink, setNewLink] = useState(false);
    const [confirm, setConfirm] = useState(null);
    // Right after editing the poll: says that it is saved
    const [message, setMessage] = useState(location.state && location.state.edited
        ? { severity: "success", text: "Az egyeztetés módosításait elmentettük." } : null);
    // Right after creating: the link to send is shown at the top
    const [created, setCreated] = useState(Boolean(location.state && location.state.created));
    // The slot clicked before answering, marked once the name is given
    const [pendingSlot, setPendingSlot] = useState(null);
    const [confirmEmpty, setConfirmEmpty] = useState(false);
    const [linkDialog, setLinkDialog] = useState(false);
    const [menuAnchor, setMenuAnchor] = useState(null);

    // The key leaves the address bar once it is remembered; "created" and "edited" are shown once
    useEffect(() => {
        if (new URLSearchParams(location.search).has("valasz") || (location.state && (location.state.created || location.state.edited))) {
            navigate(location.pathname, { replace: true, state: null });
        }
    }, [location, navigate]);

    const editKey = stored ? stored.editKey : undefined;
    const storedName = stored ? stored.name : undefined;
    // Only the last started load counts, so a slow earlier one can't bring back old answers
    const lastLoad = useRef(0);
    // `quiet`: in the background, a failure (e.g. no network for a moment) leaves the page as it is
    const load = useCallback(async (quiet = false) => {
        lastLoad.current += 1;
        const id = lastLoad.current;
        try {
            const res = await axios.get(`/polls/${key}`);
            const { answers } = res.data.result;
            let mine = res.data.result.myAnswer;
            if (!mine && editKey) {
                try {
                    mine = (await axios.post(`/polls/${key}/my-answer`, { editKey })).data.result;
                } catch (err) {
                    // The key is not (or no longer) valid here; answering by name still works
                }
            }
            // Answered by name in this browser, without a key: found by the remembered name (when answers are visible)
            if (!mine && storedName && answers) {
                const byName = answers.find(answer => nameKey(answer.name) === nameKey(storedName));
                if (byName) mine = { contactEmail: "", contactPhone: "", ...byName };
            }
            if (id !== lastLoad.current) return;
            setData(res.data.result);
            setOwn(mine);
        } catch (err) {
            if (quiet || id !== lastLoad.current) return;
            setLoadError(errorMessage(err, "Nem sikerült betölteni az egyeztetést!"));
        }
    }, [key, editKey, storedName]);

    useEffect(() => {
        load();
    }, [load, user]);

    // Answers coming in while the page is open show up by themselves: checked every half a minute while the page is in
    // view, and when the user comes back to it; not while this user is answering, or once the poll is closed
    const refreshes = data !== null && !data.closed && !editing && !dialogOpen && !saving;
    useEffect(() => {
        if (!refreshes) return undefined;
        const refresh = () => {
            if (document.visibilityState === "visible") load(true);
        };
        const timer = setInterval(refresh, REFRESH_MS);
        document.addEventListener("visibilitychange", refresh);
        return () => {
            clearInterval(timer);
            document.removeEventListener("visibilitychange", refresh);
        };
    }, [refreshes, load]);

    const startEditing = (who, weights) => {
        setRespondent(who);
        setSelected(toWeightMap(weights));
        setWeight(DEFAULT_WEIGHT);
        setSaveError("");
        setFocusedSlot(null);
        setEditing(true);
    };

    const answerButton = () => {
        if (own) {
            const who = { name: own.name, contactEmail: own.contactEmail, contactPhone: own.contactPhone };
            // The email is required, but this answer has none (or it is not known here): asked first
            if (data.poll.emailRequired && !own.contactEmail) {
                setRespondent(who);
                setDialogOpen(true);
            } else {
                startEditing(who, own.weights);
            }
        } else {
            setDialogOpen(true);
        }
    };

    // The same name as an earlier answer edits that answer, as on lettucemeet
    const continueWithName = (values) => {
        setDialogOpen(false);
        if (own) {
            startEditing(values, own.weights);
            return;
        }
        const earlier = data.answers ? data.answers.find(answer => nameKey(answer.name) === nameKey(values.name)) : undefined;
        if (earlier) setMessage({ severity: "info", text: `Már van válasz ${earlier.name} névvel, most azt módosítod.` });
        startEditing(values, earlier ? earlier.weights : pendingSlot ? { [pendingSlot]: DEFAULT_WEIGHT } : {});
        setPendingSlot(null);
    };

    // Starts answering with this slot marked
    const answerFrom = (slot) => {
        setPendingSlot(slot);
        setDialogOpen(true);
    };

    // A mouse click on the grid before answering starts answering. Who answered what is shown by the grid's tooltip for a
    // mouse, and by a dialog for a tap or a key. When there are no answers to show, a line under the grid says so.
    const slotClicked = (slot, byMouse) => {
        const showsNames = data.answers !== null && data.answers.length !== 0;
        if (showsNames && !byMouse) setNamesSlot(slot);
        else if (!data.closed && !own) answerFrom(slot);
        else if (!showsNames) setFocusedSlot(slot === focusedSlot ? null : slot);
    };

    // While editing the dialog only changes the name and contacts
    const dialogContinue = (values) => {
        if (!editing) return continueWithName(values);
        setRespondent(values);
        setDialogOpen(false);
    };

    // Someone else answering in this browser: forget the remembered answer
    const answerAsSomeoneElse = () => {
        remember(key, null);
        setStored(null);
        setOwn(null);
        setEditing(false);
        setDialogOpen(true);
    };

    // An answer with no slot means "never available", which leaves no common time for anyone: asked first
    const save = async (emptyConfirmed = false) => {
        if (selected.size === 0 && !emptyConfirmed) {
            setConfirmEmpty(true);
            return;
        }
        setConfirmEmpty(false);
        setSaving(true);
        setSaveError("");
        try {
            const res = await axios.put(`/polls/${key}/answer`, { ...respondent, weights: Object.fromEntries(selected), editKey });
            const { answer, editKey: newKey } = res.data.result;
            const next = { name: answer.name, editKey: newKey || editKey };
            remember(key, next);
            setStored(next);
            setNewLink(Boolean(newKey));
            // The private link can't be missed: it opens in front
            if (newKey) setLinkDialog(true);
            setOwn(answer);
            setEditing(false);
            setMessage({ severity: "success", text: "A válaszodat elmentettük." });
            // A new name or key loads the page again by itself; this `load` still has the old ones, and would lose the answer
            if (next.name === storedName && next.editKey === editKey) await load();
        } catch (err) {
            setSaveError(errorMessage(err, "Nem sikerült menteni a válaszodat!"));
        }
        setSaving(false);
    };

    // The phone's share sheet when the browser has one (most phones), copying the link otherwise
    const canShare = typeof navigator.share === "function";
    const share = async (text, title) => {
        if (!canShare) return copy(text, "A linket a vágólapra másoltuk.");
        try {
            await navigator.share({ title, url: text });
        } catch (err) {
            // Closing the share sheet is not an error
        }
    };

    const copy = async (text, done) => {
        try {
            await copyText(text);
            setMessage({ severity: "success", text: done });
        } catch (err) {
            setMessage({ severity: "warning", text: "Nem sikerült a vágólapra másolni; jelöld ki és másold ki kézzel." });
        }
    };

    // Hiding the answers is done at once; showing them to everyone is asked first, since people may have
    // answered thinking only the organizer sees it
    const setVisibility = (visible) => visible ? setConfirm("show") : manage("hide");

    const manage = async (action) => {
        setConfirm(null);
        try {
            if (action === "show" || action === "hide") {
                await axios.put(`/polls/${key}`, { answersVisible: action === "show" });
                setMessage({
                    severity: "success",
                    text: action === "show" ? "Mostantól mindenki látja a válaszokat és az eredményt." : "Mostantól a résztvevők csak a saját válaszukat látják.",
                });
                await load();
            } else if (action === "close") {
                await axios.post(`/polls/${key}/close`);
                setMessage({ severity: "success", text: "Az egyeztetést lezártuk." });
                await load();
            } else {
                await axios.delete(`/polls/${key}`);
                navigate(data.isOrganizer ? "/egyeztetesek" : "/admin/egyeztetesek", { replace: true });
            }
        } catch (err) {
            setMessage({ severity: "error", text: errorMessage(err, "A művelet nem sikerült!") });
        }
    };

    if (loadError !== "") {
        return (
            <AdminPage title="Egyeztetés">
                <Alert severity="error">{loadError}</Alert>
            </AdminPage>
        );
    }
    if (data === null) return <></>;

    const { poll } = data;
    // Whole days are marked instead of time slots
    const wholeDay = poll.slotMinutes === WHOLE_DAY;
    const pollLink = `${window.location.origin}/egyeztetes/${key}`;
    const total = data.answers ? data.answers.length : 0;
    const namesIn = slot => groupNames(data.answers || [], slot);
    const slotLabel = slot => {
        const [day, time] = slot.split(" ");
        return rangeText({ day, from: time, to: toTime(toMinutes(time) + poll.slotMinutes) });
    };

    const common = data.results ? data.results.common : [];
    // Answers hidden from this viewer: the grid shows only their own answer
    const hidden = !data.answers;

    // Kept while the dialog closes, so it does not empty on the way out
    if (namesSlot !== null) lastNames.current = { title: slotLabel(namesSlot), groups: namesIn(namesSlot) };
    const shownNames = lastNames.current;

    // Sharing is the main action; closing and deleting are kept apart in a menu
    const actions = <>
        <Button variant="outlined" color="inherit" startIcon={<InsightsIcon />} component={Link} to={`/egyeztetes/${key}/attekintes`}>
            Áttekintés
        </Button>
        <Button variant="contained" startIcon={<LinkIcon />} onClick={() => share(pollLink, poll.title)}>
            {canShare ? "Megosztás" : "Link másolása"}
        </Button>
        {data.canManage
            ? <Button variant="outlined" color="inherit" endIcon={<MoreVertIcon />} onClick={event => setMenuAnchor(event.currentTarget)}
                aria-haspopup="menu" aria-expanded={menuAnchor !== null}>
                Továbbiak
            </Button>
            : <></>}
        <Menu anchorEl={menuAnchor} open={menuAnchor !== null} onClose={() => setMenuAnchor(null)}>
            <MenuItem component={Link} to={`/egyeztetes/${key}/szerkesztes`}>
                <ListItemIcon><EditIcon fontSize="small" /></ListItemIcon>Szerkesztés
            </MenuItem>
            <MenuItem onClick={() => { setMenuAnchor(null); setVisibility(!poll.answersVisible); }}>
                <ListItemIcon>{poll.answersVisible ? <VisibilityOffIcon fontSize="small" /> : <VisibilityIcon fontSize="small" />}</ListItemIcon>
                {poll.answersVisible ? "Válaszok elrejtése a résztvevők elől" : "Válaszok megmutatása mindenkinek"}
            </MenuItem>
            {!data.closed
                ? <MenuItem onClick={() => { setMenuAnchor(null); setConfirm("close"); }}>
                    <ListItemIcon><LockIcon fontSize="small" /></ListItemIcon>Lezárás
                </MenuItem>
                : null}
            <MenuItem onClick={() => { setMenuAnchor(null); setConfirm("delete"); }} className="poll-menu_danger">
                <ListItemIcon><DeleteIcon fontSize="small" color="error" /></ListItemIcon>Törlés
            </MenuItem>
        </Menu>
    </>;

    return (
        <AdminPage title={poll.title} back={user ? { to: "/egyeztetesek", label: "Egyeztetéseim" } : undefined} actions={actions}>
            <div className="poll-page">
                {created
                    ? <Alert severity="success" onClose={() => setCreated(false)} className="poll-created">
                        <AlertTitle>Kész az egyeztetés!</AlertTitle>
                        <p>Küldd el ezt a linket a résztvevőknek. Belépés nélkül megnyithatják, és bejelölhetik, mikor érnek rá.</p>
                        <div className="poll-answers_link">
                            <TextField size="small" fullWidth value={pollLink} InputProps={{ readOnly: true }} onFocus={event => event.target.select()}
                                inputProps={{ "aria-label": "Az egyeztetés linkje" }} />
                            <Button variant="contained" startIcon={<LinkIcon />} onClick={() => share(pollLink, poll.title)}>{canShare ? "Megosztás" : "Másolás"}</Button>
                        </div>
                    </Alert>
                    : <></>}
                <PollInfo data={data} />

                {data.results && data.results.respondents > 0
                    ? <section className="admin-section poll-common">
                        <h2>Mindenkinek megfelelő időpontok</h2>
                        {common.length === 0
                            ? <p className="admin-section_empty">Még nincs olyan időpont, amely mind a(z) {data.results.respondents} válaszolónak megfelel.</p>
                            : <div className="poll-overview_ranges">
                                {common.map(range => <Chip key={`${range.day}_${range.from}`} label={rangeText(range)} />)}
                            </div>}
                        <Link to={`/egyeztetes/${key}/attekintes`} className="poll-common_more">Részletek az áttekintésben</Link>
                    </section>
                    : <></>}

                <section className="admin-section poll-answers">
                    <div className="poll-answers_header">
                        <h2>Ki mikor ér rá?</h2>
                        <span className="poll-answers_count">{data.answerCount} válasz</span>
                        {!data.closed && !editing
                            ? <Button variant="contained" startIcon={<EventAvailableIcon />} onClick={answerButton}>
                                {own ? "Saját válaszom módosítása" : "Időpontjaim megadása"}
                            </Button>
                            : <></>}
                    </div>

                    {data.closed ? <Alert severity="info">Ez az egyeztetés lezárult, már nem lehet válaszolni.</Alert> : <></>}
                    {hidden && !editing
                        ? <Alert severity="info">
                            A többiek válaszait és az eredményt csak a szervező és az adminok látják.
                            {own ? " Kékkel a saját válaszodat látod." : ""}
                        </Alert>
                        : <></>}
                    {data.canManage && !poll.answersVisible && !editing
                        ? <Alert severity="info">
                            A résztvevők csak a saját válaszukat látják; a többiekét és az eredményt csak te
                            {data.isOrganizer ? " és az adminok" : " (adminként) és a szervező"} látjátok. A Továbbiak menüben megváltoztathatod.
                        </Alert>
                        : <></>}

                    {editing
                        ? <div className="poll-answers_editing" role="status">
                            <p><strong>{respondent.name}</strong>, jelöld be, {wholeDay ? "mely napokon" : "mikor"} érsz rá!</p>
                            <p className="admin-section_hint poll-answers_hint-mouse">
                                {wholeDay
                                    ? "Válaszd ki, mennyire jó, majd kattints a napokra. Egérrel húzva, vagy a Shift billentyűt nyomva tartva több napot is megjelölhetsz."
                                    : "Válaszd ki, mennyire jó, majd kattints az idősávokra. Egérrel húzva, vagy a Shift billentyűt nyomva tartva többet is megjelölhetsz, a nap nevére kattintva pedig az egész napot."}
                                {` Amit nem jelölsz meg, az „${weightLabel(0)}”.`}
                            </p>
                            <p className="admin-section_hint poll-answers_hint-touch">
                                {wholeDay ? "Válaszd ki, mennyire jó, majd koppints a napokra." : "Válaszd ki, mennyire jó, majd koppints az idősávokra, vagy a nap nevére."}
                            </p>
                            {saveError !== "" ? <p className="reservation-form_error" role="alert">{saveError}</p> : <></>}
                            <div className="poll-answers_editing-actions">
                                <WeightPicker value={weight} onChange={setWeight} disabled={saving} />
                                <div className="poll-answers_editing-buttons">
                                    <Button onClick={() => setEditing(false)} disabled={saving}>Mégse</Button>
                                    {/* Shorter labels on phones, so the three buttons fit in one row */}
                                    <Button onClick={() => setDialogOpen(true)} disabled={saving} aria-label="Név, e-mail, telefon">
                                        <span className="label-long">Név, e-mail, telefon</span><span className="label-short">Adataim</span>
                                    </Button>
                                    <Button variant="contained" onClick={() => save()} disabled={saving} aria-label={`Mentés (${selected.size} ${wholeDay ? "nap" : "sáv"})`}>
                                        <span className="label-long">Mentés ({selected.size} {wholeDay ? "nap" : "sáv"})</span><span className="label-short">Mentés ({selected.size})</span>
                                    </Button>
                                </div>
                            </div>
                        </div>
                        : <></>}

                    <div className="poll-answers_grid">
                        <PollGrid days={data.days} times={data.times} slotMinutes={poll.slotMinutes} editing={editing}
                            selected={selected} setSelected={setSelected} weight={weight} counts={data.results ? data.results.counts : {}}
                            total={total} namesIn={namesIn} weightCounts={slot => countWeights(data.answers, slot)} ownSlots={hidden ? new Set(own ? own.slots : []) : null}
                            focusedSlot={focusedSlot} onSlotClick={slotClicked} />
                    </div>
                    <p className="admin-section_hint poll-answers_zone">Az időpontok {poll.timeZone} időzóna szerint értendők.</p>

                    {!editing && focusedSlot
                        ? <p className="poll-answers_focused" role="status">
                            <strong>{slotLabel(focusedSlot)}</strong>: {hidden
                                ? own && own.slots.includes(focusedSlot) ? "ráérsz." : own ? "ekkor nem jelölted be, hogy ráérsz." : "még nem válaszoltál."
                                : "még senki sem válaszolt."}
                        </p>
                        : <></>}
                    {!editing && data.answers && data.answers.length
                        ? <>
                            <p className="poll-answers_legend">
                                <span>A csík a válaszok aránya:</span>
                                {STRIP_ORDER.map(w => <span key={w} className="poll-answers_legend-item"><i className={`weight-${w}`} />{weightLabel(w)}</span>)}
                            </p>
                            <p className="admin-section_hint poll-answers_hint-mouse">Minél sötétebb egy {wholeDay ? "nap" : "idősáv"}, annál többen érnek rá; állj fölé az egérrel egy másodpercig, hogy lásd, ki mit válaszolt.</p>
                            <p className="admin-section_hint poll-answers_hint-touch">Minél sötétebb egy {wholeDay ? "nap" : "idősáv"}, annál többen érnek rá; koppints rá, hogy lásd, ki mit válaszolt.</p>
                        </>
                        : <></>}
                    {!editing && !own && !data.closed
                        ? <>
                            <p className="admin-section_hint poll-answers_hint-mouse">Kattints egy {wholeDay ? "napra" : "idősávra"}, vagy az „Időpontjaim megadása” gombra a válaszadáshoz.</p>
                            <p className="admin-section_hint poll-answers_hint-touch">A válaszadáshoz koppints az „Időpontjaim megadása” gombra.</p>
                        </>
                        : <></>}

                    {own && !editing
                        ? <div className="poll-answers_own">
                            <p>Saját válaszod: <strong>{own.name}</strong>, {own.slots.length} {wholeDay ? "nap" : "idősáv"}.</p>
                            {editKey
                                ? <>
                                    {newLink
                                        ? <Alert severity="success">Mentsd el ezt a privát linket: ezzel bármelyik böngészőből módosíthatod a válaszod.</Alert>
                                        : <></>}
                                    <div className="poll-answers_link">
                                        <TextField size="small" fullWidth label="Privát szerkesztő link" value={privateLink(key, editKey)}
                                            InputProps={{ readOnly: true }} onFocus={event => event.target.select()} />
                                        <Button onClick={() => copy(privateLink(key, editKey), "A privát linket a vágólapra másoltuk.")}>Másolás</Button>
                                    </div>
                                </>
                                : <></>}
                            {!data.closed ? <Button size="small" onClick={answerAsSomeoneElse}>Valaki más válaszol ebből a böngészőből</Button> : <></>}
                        </div>
                        : <></>}
                </section>
            </div>

            <SlotDialog open={namesSlot !== null} title={shownNames.title} groups={shownNames.groups} onClose={() => setNamesSlot(null)}
                onAnswer={!own && !data.closed ? () => { setNamesSlot(null); answerFrom(namesSlot); } : undefined} />

            <AnswerDialog open={dialogOpen}
                initial={respondent || {
                    name: stored && stored.name ? stored.name : (user && user.name) || "",
                    contactEmail: user ? user.email : "", contactPhone: user ? user.phone : "",
                }}
                emailRequired={poll.emailRequired}
                existingNames={data.answers && !editing && !own ? data.answers.map(answer => answer.name) : []}
                onClose={() => { setDialogOpen(false); setPendingSlot(null); }}
                onContinue={dialogContinue} />

            <Dialog open={confirmEmpty} onClose={() => setConfirmEmpty(false)} maxWidth="xs">
                <DialogTitle>Egyik időpontot sem jelölted be</DialogTitle>
                <DialogContent>
                    Így úgy számít, hogy egyik időpontban sem érsz rá, és nem lesz mindenkinek megfelelő időpont. Így mented?
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setConfirmEmpty(false)} variant="contained">Vissza a jelöléshez</Button>
                    <Button onClick={() => save(true)}>Mentés így</Button>
                </DialogActions>
            </Dialog>

            <Dialog open={linkDialog && Boolean(editKey)} onClose={() => setLinkDialog(false)} fullWidth maxWidth="sm">
                <DialogTitle>Elmentettük a válaszodat</DialogTitle>
                <DialogContent className="contact-dialog">
                    <p>Ezzel a privát linkkel bármelyik böngészőből módosíthatod később. Mentsd el, vagy küldd el magadnak:</p>
                    {editKey
                        ? <div className="poll-answers_link">
                            <TextField size="small" fullWidth value={privateLink(key, editKey)} InputProps={{ readOnly: true }}
                                onFocus={event => event.target.select()} inputProps={{ "aria-label": "Privát szerkesztő link" }} />
                            <Button variant="contained" onClick={() => copy(privateLink(key, editKey), "A privát linket a vágólapra másoltuk.")}>Másolás</Button>
                        </div>
                        : <></>}
                    <p className="admin-section_hint">Ebben a böngészőben enélkül is megtaláljuk a válaszodat.</p>
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setLinkDialog(false)}>Rendben</Button>
                </DialogActions>
            </Dialog>

            <Dialog open={confirm !== null} onClose={() => setConfirm(null)}>
                <DialogTitle>{confirm === "show" ? "Válaszok megmutatása" : confirm === "close" ? "Egyeztetés lezárása" : "Egyeztetés törlése"}</DialogTitle>
                <DialogContent>
                    {confirm === "show"
                        ? "Mindenki, akinél megvan a link, látni fogja, ki mikor ér rá – az eddigi válaszokat is, amelyeket rejtett válaszokkal adtak. Az elérhetőségeket továbbra is csak a szervező és az adminok látják."
                        : confirm === "close"
                        ? "Lezárás után már senki sem válaszolhat. Az eredmény megmarad."
                        : "Az egyeztetés eltűnik, a linkje nem fog működni. Biztosan törlöd?"}
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setConfirm(null)}>Mégse</Button>
                    <Button variant="contained" color={confirm === "delete" ? "error" : "primary"} onClick={() => manage(confirm)}>
                        {confirm === "show" ? "Megmutatom" : confirm === "close" ? "Lezárás" : "Törlés"}
                    </Button>
                </DialogActions>
            </Dialog>

            <Snackbar open={message !== null} autoHideDuration={5000} onClose={() => setMessage(null)}>
                <Alert severity={message ? message.severity : "success"} onClose={() => setMessage(null)}>{message ? message.text : ""}</Alert>
            </Snackbar>
        </AdminPage>
    );
}
