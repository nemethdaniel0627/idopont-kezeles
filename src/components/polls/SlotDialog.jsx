import React from "react";
import { Button, Dialog, DialogActions, DialogContent, DialogTitle, ThemeProvider } from "@mui/material";
import SlotNames from "./SlotNames";
import { appTheme } from "../AuthPage";

// The tooltip's content where there is no mouse to hover with: opened by a tap or a key on a slot, closed with a button.
// `onAnswer` is given when the viewer can still answer: tapping a slot is a way to start that too.
export default function SlotDialog({ open, title, groups, onClose, onAnswer }) {
    return (
        <ThemeProvider theme={appTheme}>
            <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs">
                <DialogTitle>{title}</DialogTitle>
                <DialogContent><SlotNames groups={groups} /></DialogContent>
                <DialogActions>
                    {onAnswer ? <Button onClick={onAnswer}>Válaszadás</Button> : <></>}
                    <Button variant="contained" onClick={onClose}>Bezárás</Button>
                </DialogActions>
            </Dialog>
        </ThemeProvider>
    );
}
