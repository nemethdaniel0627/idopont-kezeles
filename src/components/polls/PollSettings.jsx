import React, { useMemo } from "react";
import { Accordion, AccordionDetails, AccordionSummary, Autocomplete, Checkbox, FormControlLabel, TextField } from "@mui/material";
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import { DateTimeField, HuLocalizationProvider } from "../HuPickers";

export const DEFAULT_TIME_ZONE = "Europe/Budapest";

// The zones the browser knows, the default first
function timeZones() {
    const zones = typeof Intl.supportedValuesOf === "function"
        ? Intl.supportedValuesOf("timeZone")
        : ["Europe/London", "Europe/Berlin", "Europe/Bucharest", "America/New_York", "Asia/Tokyo", "UTC"];
    return [DEFAULT_TIME_ZONE, ...zones.filter(zone => zone !== DEFAULT_TIME_ZONE)];
}

// The deadline, the visibility of the answers, the required email and the time zone, for a new poll and for editing one.
// `form` has hasDeadline, deadline, answersVisible, emailRequired and timeZone; `set(field, value)` changes one of
// them. The notes are shown under the visibility, the required email and the time zone.
export default function PollSettings({ form, set, visibilityNote, emailNote, timeZoneNote }) {
    const zones = useMemo(timeZones, []);
    return (
        <>
            <h3>Beállítások</h3>
            <FormControlLabel label="Határidő a válaszokra"
                control={<Checkbox checked={form.hasDeadline} onChange={() => set("hasDeadline", !form.hasDeadline)} />} />
            {form.hasDeadline
                ? <HuLocalizationProvider>
                    <DateTimeField label="Határidő" value={form.deadline} disablePast onChange={value => set("deadline", value)}
                        helperText="Utána már nem lehet válaszolni." />
                </HuLocalizationProvider>
                : <></>}
            <FormControlLabel label="Mindenki láthatja a válaszokat és az eredményt"
                control={<Checkbox checked={form.answersVisible} onChange={() => set("answersVisible", !form.answersVisible)} />} />
            {!form.answersVisible
                ? <p className="admin-section_hint">Így csak te és az adminok látjátok, ki mikor ér rá.</p>
                : <></>}
            {visibilityNote || <></>}
            <FormControlLabel label="A válaszadáshoz kötelező e-mail címet megadni"
                control={<Checkbox checked={form.emailRequired} onChange={() => set("emailRequired", !form.emailRequired)} />} />
            {emailNote || <></>}

            {/* Rarely changed, so out of the way */}
            <Accordion disableGutters elevation={0} className="poll-create_more">
                <AccordionSummary expandIcon={<ExpandMoreIcon />}>További beállítások (időzóna: {form.timeZone})</AccordionSummary>
                <AccordionDetails>
                    <Autocomplete options={zones} value={form.timeZone} disableClearable
                        onChange={(event, value) => set("timeZone", value)}
                        renderInput={params => <TextField {...params} label="Időzóna"
                            helperText="A napi időablak és a válaszok ebben az időzónában értendők." />} />
                    {timeZoneNote || <></>}
                </AccordionDetails>
            </Accordion>
        </>
    );
}
