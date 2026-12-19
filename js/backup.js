/* Crease — backup and restore.
   Everything the app keeps lives in this browser's local storage under "crease.*" keys.
   A backup is one JSON file holding all of it; restoring can merge it in or replace everything. */
import {download} from './export.js';
import {RENDER} from './router.js';
import {closeModal, openModal, toast} from './ui.js';
import {$, esc, plural, store} from './utils.js';
import {matchHooks} from './tabs/live.js';

const PREFIX = 'crease.';
const SKIP = new Set(['liveUndo']); // undo history is large and only useful mid-match

function collect() {
    const data = {};
    try {
        for (let k = 0; k < localStorage.length; k++) {
            const key = localStorage.key(k);
            if (!key || !key.startsWith(PREFIX) || SKIP.has(key.slice(PREFIX.length))) continue;
            try {
                data[key.slice(PREFIX.length)] = JSON.parse(localStorage.getItem(key));
            } catch { /* skip unreadable */
            }
        }
    } catch { /* storage blocked */
    }
    return {app: 'crease', version: 1, exportedAt: new Date().toISOString(), data};
}

const count = v => Array.isArray(v) ? v.length : 0;

function summarise(d) {
    const parts = [plural(count(d.players), 'saved player'), plural(count(d.matches), 'saved match', 'saved matches')];
    const sq = d.squads && typeof d.squads === 'object' ? Object.keys(d.squads).length : 0;
    if (sq) parts.push(plural(sq, 'team squad'));
    if (count(d.tournaments)) parts.push(plural(count(d.tournaments), 'tournament'));
    const base = d.careerBase && typeof d.careerBase === 'object' ? Object.keys(d.careerBase).length : 0;
    if (base) parts.push(`earlier stats for ${plural(base, 'player')}`);
    if (d.live && Array.isArray(d.live.inns)) parts.push(d.live.status === 'done' ? 'the match open in the live scorer' : 'a match in progress');
    return parts.join(', ');
}

const when = iso => {
    const t = new Date(iso);
    return isNaN(t) ? 'an unknown date' : t.toLocaleString(undefined, {dateStyle: 'medium', timeStyle: 'short'});
};

function updateStatus() {
    const el = $('#backup-status');
    if (!el) return;
    autoUI();
    if (auto.on) {
        el.textContent = auto.state === 'paused' ? `Auto backup is paused until you tap Resume (the browser asks again after a restart). Last saved to ${auto.name}: ${auto.at ? when(auto.at) : 'not yet'}.` : `Auto backup is on: every change is saved to ${auto.name} on this computer${auto.at ? `, last at ${when(auto.at)}` : ''}.`;
        return;
    }
    const last = store.get('lastBackup', null);
    const d = collect().data;
    const what = summarise(d);
    if (!last && !count(d.players) && !count(d.matches) && !(d.live && d.live.inns)) {
        el.textContent = 'Nothing saved yet. Once you save players or matches, back them up here so a cleared browser or a new phone doesn\'t lose them.';
        return;
    }
    el.textContent = last
        ? `Last backup: ${when(last)}. This browser now holds ${what}.`
        : `No backup yet. This browser holds ${what}, and nothing else has a copy.`;
}

function backupNow() {
    const b = collect();
    const json = JSON.stringify(b, null, 1);
    const name = `crease-backup-${b.exportedAt.slice(0, 10)}.json`;
    const mark = () => {
        store.set('lastBackup', b.exportedAt);
        store.set('nudgeSnooze', 0);
        hideNudge();
        updateStatus();
    };
    const body = openModal('Back up everything', `
    <p style="margin:0 0 12px;color:var(--fg-2)">This file holds ${esc(summarise(b.data))}, plus your inputs and settings. Keep it somewhere safe, such as your cloud drive or email.</p>
    <textarea class="csv-box" readonly aria-label="Backup data">${esc(json)}</textarea>
    <p class="hint">If the download button does nothing in this view, copy the text and save it as a .json file.</p>
    <div class="modal-actions"><button type="button" class="btn ghost" data-x="copy">Copy text</button><button type="button" class="btn" data-x="dl">Download backup</button></div>`, {wide: true});
    body.addEventListener('click', async e => {
        const x = e.target.closest('[data-x]');
        if (!x) return;
        if (x.dataset.x === 'dl') {
            download(name, new Blob([json], {type: 'application/json'}));
            mark();
            toast('Backup downloaded');
        } else {
            try {
                await navigator.clipboard.writeText(json);
                mark();
                toast('Backup copied');
            } catch {
                const t = $('.csv-box', body);
                t.focus();
                t.select();
                toast('Select the text and copy it');
            }
        }
    });
}

function parseBackup(text) {
    let obj;
    try {
        obj = JSON.parse(text);
    } catch {
        return {error: 'That isn\'t a Crease backup: the text isn\'t valid JSON.'};
    }
    if (!obj || obj.app !== 'crease' || !obj.data || typeof obj.data !== 'object') return {error: 'That file isn\'t a Crease backup.'};
    return {backup: obj};
}

function mergeInto(incoming) {
    const keyOf = p => `${p.kind}|${String(p.name).toLowerCase()}`;
    const newer = (a, b) => ((b?.savedAt || 0) > (a?.savedAt || 0) ? b : a);
    const arr = v => (Array.isArray(v) ? v : []);
    const players = new Map(arr(store.get('players', [])).map(p => [keyOf(p), p]));
    arr(incoming.players).forEach(p => {
        players.set(keyOf(p), newer(players.get(keyOf(p)), p));
    });
    const matches = new Map(arr(store.get('matches', [])).map(m => [m.id, m]));
    arr(incoming.matches).forEach(m => {
        matches.set(m.id, newer(matches.get(m.id), m));
    });
    store.set('players', [...players.values()].sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0)));
    store.set('matches', [...matches.values()].sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0)));
    const obj = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
    if (incoming.squads && typeof incoming.squads === 'object') store.set('squads', {...obj(store.get('squads', {})), ...incoming.squads});
    // Earlier stats: per player, the newer entry wins (what's here, when neither is dated).
    if (incoming.careerBase) {
        const cb = obj(store.get('careerBase', {}));
        Object.entries(obj(incoming.careerBase)).forEach(([k, v]) => {
            if (!cb[k] || (v?.savedAt || 0) > (cb[k].savedAt || 0)) cb[k] = v;
        });
        store.set('careerBase', cb);
    }
    // Left-handed batters: anyone marked in either copy stays marked.
    if (incoming.lefties) store.set('lefties', {...obj(incoming.lefties), ...obj(store.get('lefties', {}))});
    // Tournaments by id; for the same tournament the newer copy wins (or, without dates, the one with more results).
    if (Array.isArray(incoming.tournaments)) {
        const played = t => (t.fixtures || []).filter(f => f.matchId || f.manual || f.nr).length;
        const wins = (a, b) => (a.updated || b.updated ? (a.updated || 0) > (b.updated || 0) : played(a) > played(b));
        const here = store.get('tournaments', []);
        const ts = new Map((Array.isArray(here) ? here : []).map(t => [t.id, t]));
        incoming.tournaments.forEach(t => {
            if (!t || !t.id) return;
            const h = ts.get(t.id);
            if (!h || wins(t, h)) ts.set(t.id, t);
        });
        store.set('tournaments', [...ts.values()]);
    }
    if (incoming.live && !store.get('live', null)) store.set('live', incoming.live);
}

function replaceWith(incoming) {
    try {
        const old = [];
        for (let k = 0; k < localStorage.length; k++) {
            const key = localStorage.key(k);
            if (key && key.startsWith(PREFIX)) old.push(key);
        }
        old.forEach(k => localStorage.removeItem(k));
    } catch { /* storage blocked */
    }
    Object.entries(incoming).forEach(([k, v]) => store.set(k, v));
}

function restoreDialog() {
    let parsed = null;
    const body = openModal('Restore from a backup', `
    <div class="modal-block"><p class="modal-sub">Choose the backup file</p><input type="file" id="rs-file" accept=".json,application/json" class="file-input"></div>
    <div class="modal-block"><p class="modal-sub">Or paste the backup text</p><textarea id="rs-text" class="csv-box" style="min-height:110px" placeholder='{"app":"crease", …}' aria-label="Backup text"></textarea></div>
    <p class="answer" id="rs-sum" style="display:block" hidden></p>
    <div class="modal-block" id="rs-mode" hidden>
      <p class="modal-sub">How to restore</p>
      <div class="seg"><button type="button" data-mode="merge" aria-pressed="true">Merge with what's here</button><button type="button" data-mode="replace" aria-pressed="false">Replace everything</button></div>
      <p class="hint" id="rs-mode-note">Adds the backup's players, matches, squads, tournaments and earlier stats. Where both have the same one, the newer copy wins. Your settings stay as they are.</p>
    </div>
    <div class="modal-actions"><button type="button" class="btn ghost" data-x="cancel">Cancel</button><button type="button" class="btn" data-x="ok" disabled>Restore</button></div>`, {wide: true});
    let mode = 'merge';
    const ok = $('[data-x="ok"]', body), sum = $('#rs-sum', body);
    const show = text => {
        const r = parseBackup(text);
        parsed = r.backup || null;
        sum.hidden = false;
        sum.className = 'answer ' + (parsed ? 'good' : 'bad');
        sum.innerHTML = parsed ? `Backup from <strong>${esc(when(parsed.exportedAt))}</strong> with ${esc(summarise(parsed.data))}.` : esc(r.error);
        $('#rs-mode', body).hidden = !parsed;
        ok.disabled = !parsed;
    };
    $('#rs-file', body).addEventListener('change', e => {
        const f = e.target.files && e.target.files[0];
        if (!f) return;
        if (f.size > 20 * 1024 * 1024) {
            show('{}');
            sum.textContent = 'That file is too large to be a Crease backup.';
            return;
        }
        const rd = new FileReader();
        rd.onload = () => {
            $('#rs-text', body).value = '';
            show(String(rd.result || ''));
        };
        rd.onerror = () => {
            sum.hidden = false;
            sum.className = 'answer bad';
            sum.textContent = 'The file couldn\'t be read.';
        };
        rd.readAsText(f);
    });
    $('#rs-text', body).addEventListener('input', e => {
        if (e.target.value.trim()) show(e.target.value); else {
            sum.hidden = true;
            ok.disabled = true;
            $('#rs-mode', body).hidden = true;
        }
    });
    body.addEventListener('click', e => {
        const m = e.target.closest('[data-mode]'), x = e.target.closest('[data-x]');
        if (m) {
            mode = m.dataset.mode;
            body.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mode === mode)));
            $('#rs-mode-note', body).textContent = mode === 'merge'
                ? 'Adds the backup\'s players, matches, squads, tournaments and earlier stats. Where both have the same one, the newer copy wins. Your settings stay as they are.'
                : 'Deletes everything Crease keeps in this browser, including any match in progress, and puts the backup in its place.';
            ok.className = 'btn' + (mode === 'replace' ? ' solid-danger' : '');
            ok.textContent = mode === 'replace' ? 'Replace everything' : 'Restore';
        }
        if (x) {
            if (x.dataset.x === 'cancel') {
                closeModal();
                return;
            }
            if (!parsed) return;
            if (mode === 'replace') replaceWith(parsed.data); else mergeInto(parsed.data);
            closeModal();
            toast('Backup restored. Reloading…');
            setTimeout(() => location.reload(), 700); // start fresh so every tab reads the restored data
        }
    });
}

$('#backup-now').addEventListener('click', backupNow);
$('#backup-restore').addEventListener('click', restoreDialog);
const renderSaved = RENDER.saved;
RENDER.saved = () => {
    renderSaved && renderSaved();
    updateStatus();
};

/* ---------- Reminder ----------
   After a match finishes, a small bar suggests a backup once three or more finished matches exist
   that no backup has. "Later" waits for three more. On opening the app, it shows at most every few days. */
const NUDGE_EVERY = 3, NUDGE_GAP = 3 * 24 * 3600 * 1000;

function sinceBackup() {
    const last = Date.parse(store.get('lastBackup', '') || '') || 0;
    const ms = store.get('matches', []);
    const matches = (Array.isArray(ms) ? ms : []).filter(m => m && m.data && m.data.status === 'done' && (m.savedAt || 0) > last).length;
    return {matches, last};
}

function hideNudge() {
    const bar = $('#nudge');
    if (bar) bar.hidden = true;
}

function nudge({onLoad = false} = {}) {
    if (auto.on && auto.state === 'ok') return; // the auto backup file already has everything
    const {matches, last} = sinceBackup();
    const snoozed = Number(store.get('nudgeSnooze', 0)) || 0;
    if (matches < NUDGE_EVERY || matches < snoozed + NUDGE_EVERY) return;
    if (onLoad && Date.now() - (Number(store.get('nudgeShown', 0)) || 0) < NUDGE_GAP) return;
    let bar = $('#nudge');
    if (!bar) {
        bar = document.createElement('div');
        bar.id = 'nudge';
        bar.className = 'nudge';
        bar.setAttribute('role', 'status');
        document.body.appendChild(bar);
        bar.addEventListener('click', e => {
            const b = e.target.closest('[data-n]');
            if (!b) return;
            hideNudge();
            if (b.dataset.n === 'now') backupNow();
            else store.set('nudgeSnooze', sinceBackup().matches);
        });
    }
    bar.innerHTML = `<p><strong>${plural(matches, 'finished match', 'finished matches')}</strong> ${last ? 'since your last backup' : 'and no backup yet'}. They're only kept in this browser.</p>
    <div class="nudge-acts"><button type="button" class="btn sm" data-n="now">Back up now</button><button type="button" class="btn ghost sm" data-n="later">Later</button></div>`;
    bar.hidden = false;
    store.set('nudgeShown', Date.now());
}

// Storage full: the last change couldn't be saved. Say so once per visit, with a way to make room.
let fullShown = false;
window.addEventListener('crease:storage-full', () => {
    if (fullShown) {
        toast('Storage is full: that change wasn\'t saved');
        return;
    }
    fullShown = true;
    const body = openModal('Storage is full', `
    <p style="margin:0 0 12px;color:var(--fg-2)">This browser's storage for Crease is full, so the last change wasn't saved. Back up everything first, then make room by deleting saved matches you no longer need (Saved tab) or old tournaments, and try again.</p>
    <div class="modal-actions"><button type="button" class="btn ghost" data-x="close">Close</button><button type="button" class="btn" data-x="backup">Back up now</button></div>`);
    body.addEventListener('click', e => {
        const x = e.target.closest('[data-x]');
        if (!x) return;
        closeModal();
        if (x.dataset.x === 'backup') backupNow();
    });
});
matchHooks.done.push(() => {
    setTimeout(() => nudge(), 2800);
}); // after the "match saved" toast
setTimeout(() => nudge({onLoad: true}), 3000);

/* ---------- Automatic backup ----------
   Two layers, neither needing an account:
   1. A database in this browser (IndexedDB) keeps a copy of everything, one per day for the last 14 days.
      If Crease's normal storage is ever found empty while the database still has data, it offers to put it back.
   2. Auto backup file (Chrome or Edge on a computer): pick a file once and every change is written to it
      a few seconds later. That file lives on the computer, so clearing the browser can't touch it. */
const DB_NAME = 'crease-db', KEEP_DAYS = 14;
const NOISE = new Set(['liveUndo', 'liveSnaps', 'lastBackup', 'nudgeSnooze', 'nudgeShown', 'autoAt']);
let dbP = null;

function db() {
    if (!dbP) dbP = new Promise((res, rej) => {
        try {
            const r = indexedDB.open(DB_NAME, 1);
            r.onupgradeneeded = () => {
                const d = r.result;
                if (!d.objectStoreNames.contains('kv')) d.createObjectStore('kv');
                if (!d.objectStoreNames.contains('snaps')) d.createObjectStore('snaps');
            };
            r.onsuccess = () => res(r.result);
            r.onerror = () => rej(r.error);
        } catch (e) {
            rej(e);
        }
    });
    return dbP;
}

const idb = async (os, mode, fn) => {
    const d = await db();
    return new Promise((res, rej) => {
        const t = d.transaction(os, mode);
        const st = t.objectStore(os);
        const r = fn(st);
        t.oncomplete = () => res(r && 'result' in r ? r.result : undefined);
        t.onerror = () => rej(t.error);
    });
};
const idbGet = (os, k) => idb(os, 'readonly', st => st.get(k));
const idbPut = (os, k, v) => idb(os, 'readwrite', st => st.put(v, k));
const idbDel = (os, k) => idb(os, 'readwrite', st => st.delete(k));
const idbKeys = os => idb(os, 'readonly', st => st.getAllKeys());
const hasData = d => !!(count(d.players) || count(d.matches) || count(d.tournaments) || (d.live && d.live.inns));
const dayKey = () => {
    const t = new Date();
    return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
};

const auto = {on: false, state: 'off', name: '', at: store.get('autoAt', null), handle: null, busy: false};
const fileOK = () => typeof window.showSaveFilePicker === 'function';

async function saveNow() {
    const b = collect();
    if (!hasData(b.data)) {
        try {
            await idbPut('kv', 'emptyAt', b.exportedAt);
        } catch { /* ignore */
        }
        return;
    } // emptied on purpose: don't offer the old copy back
    // 1. the database in this browser
    try {
        await idbPut('snaps', dayKey(), b);
        const keys = (await idbKeys('snaps')).sort();
        for (const k of keys.slice(0, Math.max(0, keys.length - KEEP_DAYS))) await idbDel('snaps', k);
    } catch { /* IndexedDB unavailable */
    }
    // 2. the auto backup file
    if (auto.on && auto.state === 'ok' && auto.handle) {
        try {
            const w = await auto.handle.createWritable();
            await w.write(JSON.stringify(b));
            await w.close();
            auto.at = b.exportedAt;
            store.set('autoAt', b.exportedAt);
            store.set('lastBackup', b.exportedAt);
            hideNudge();
        } catch (e) {
            if (e && e.name === 'NotAllowedError') auto.state = 'paused';
            else if (e && e.name === 'NotFoundError') {
                auto.state = 'paused';
                toast(`Auto backup: ${auto.name} was moved or deleted. Turn auto backup on again.`);
            }
        }
        updateStatus();
    }
}

let saveTimer = null;
const later = () => {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
        saveTimer = null;
        saveNow();
    }, 3000);
};
const flush = () => {
    if (saveTimer) {
        clearTimeout(saveTimer);
        saveTimer = null;
        saveNow();
    }
};
// Every change the app saves schedules a backup a few seconds later (a burst of balls makes one write).
const baseSet = store.set.bind(store), baseDel = store.del.bind(store);
store.set = (k, v) => {
    const r = baseSet(k, v);
    if (!NOISE.has(k)) later();
    return r;
};
store.del = k => {
    baseDel(k);
    if (!NOISE.has(k)) later();
};
document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flush();
});
window.addEventListener('pagehide', flush);

async function startAuto() {
    if (!fileOK()) {
        openModal('Auto backup file', `<p style="margin:0 0 12px;color:var(--fg-2)">This browser can't write to a file on its own. Auto backup files work in Chrome or Edge on a computer. Crease still keeps a daily copy of everything in this browser's database, but that copy goes if the browser's site data is cleared, so keep using Back up now here from time to time.</p>
      <div class="modal-actions"><button type="button" class="btn" data-x="close">OK</button></div>`).addEventListener('click', e => {
            if (e.target.closest('[data-x]')) closeModal();
        });
        return;
    }
    let h;
    try {
        h = await window.showSaveFilePicker({
            suggestedName: 'crease-autobackup.json',
            types: [{description: 'Crease backup', accept: {'application/json': ['.json']}}]
        });
    } catch {
        return;
    } // cancelled
    auto.handle = h;
    auto.on = true;
    auto.state = 'ok';
    auto.name = h.name;
    try {
        await idbPut('kv', 'autoFile', h);
    } catch { /* the handle can't be kept: it works until the page closes */
    }
    await saveNow();
    updateStatus();
    toast(`Auto backup on: saving to ${h.name}`);
}

async function resumeAuto() {
    if (!auto.handle) return;
    try {
        if ((await auto.handle.requestPermission({mode: 'readwrite'})) === 'granted') {
            auto.state = 'ok';
            await saveNow();
            toast('Auto backup resumed');
        }
    } catch { /* refused */
    }
    updateStatus();
}

async function stopAuto() {
    auto.on = false;
    auto.state = 'off';
    auto.handle = null;
    try {
        await idbDel('kv', 'autoFile');
    } catch { /* ignore */
    }
    updateStatus();
    toast('Auto backup turned off. The file you picked keeps the last copy.');
}

function autoUI() {
    const acts = $('.backup-card .head-actions');
    if (!acts) return;
    let box = $('#auto-acts');
    if (!box) {
        box = document.createElement('span');
        box.id = 'auto-acts';
        box.style.display = 'contents';
        acts.prepend(box);
        box.addEventListener('click', e => {
            const b = e.target.closest('[data-auto]');
            if (!b) return;
            ({on: startAuto, resume: resumeAuto, off: stopAuto, snaps: snapsDialog})[b.dataset.auto]();
        });
    }
    box.innerHTML = (!auto.on ? '<button type="button" class="btn" data-auto="on">Turn on auto backup</button>'
            : auto.state === 'paused' ? '<button type="button" class="btn" data-auto="resume">Resume auto backup</button><button type="button" class="btn ghost" data-auto="off">Turn off</button>'
                : '<button type="button" class="btn ghost" data-auto="off">Turn off auto backup</button>')
        + '<button type="button" class="btn ghost" data-auto="snaps">Daily copies</button>';
    const now = $('#backup-now');
    if (now) now.className = 'btn ghost';
}

// The daily copies in this browser's database: pick one to put back.
async function snapsDialog() {
    let keys = [];
    try {
        keys = (await idbKeys('snaps')).sort().reverse();
    } catch { /* none */
    }
    if (!keys.length) {
        toast('No daily copies yet');
        return;
    }
    const snaps = [];
    for (const k of keys) {
        try {
            snaps.push(await idbGet('snaps', k));
        } catch { /* skip */
        }
    }
    const body = openModal('Daily copies in this browser', `
    <p class="hint" style="margin:-6px 0 12px">Crease keeps the last copy of each day for ${KEEP_DAYS} days. Restoring one replaces everything here with it, so back up now first if you might want today's data.</p>
    ${snaps.map((b, j) => `<div class="modal-block" style="display:flex;justify-content:space-between;align-items:center;gap:12px"><span><b>${esc(when(b.exportedAt))}</b><br><span class="hint">${esc(summarise(b.data))}</span></span><button type="button" class="btn ghost sm" data-k="${j}">Restore</button></div>`).join('')}
    <div class="modal-actions"><button type="button" class="btn ghost" data-x="close">Close</button></div>`, {wide: true});
    body.addEventListener('click', e => {
        if (e.target.closest('[data-x]')) {
            closeModal();
            return;
        }
        const b = e.target.closest('[data-k]');
        if (!b) return;
        const snap = snaps[Number(b.dataset.k)];
        replaceWith(snap.data);
        closeModal();
        toast('Copy restored. Reloading…');
        setTimeout(() => location.reload(), 700);
    });
}

// On opening: reconnect the auto backup file, and check that nothing has gone missing.
(async () => {
    try {
        const h = await idbGet('kv', 'autoFile');
        if (h) {
            auto.handle = h;
            auto.on = true;
            auto.name = h.name;
            let p = 'prompt';
            try {
                p = await h.queryPermission({mode: 'readwrite'});
            } catch { /* old browser */
            }
            auto.state = p === 'granted' ? 'ok' : 'paused';
            if (auto.state === 'paused') pausedBar();
        }
    } catch { /* no database */
    }
    updateStatus();
    try {
        if (hasData(collect().data)) {
            later();
            return;
        } // take today's copy
        const keys = (await idbKeys('snaps')).sort();
        if (!keys.length) return;
        const b = await idbGet('snaps', keys[keys.length - 1]);
        const emptied = await idbGet('kv', 'emptyAt');
        if (b && hasData(b.data) && !(emptied && emptied > b.exportedAt)) lostBar(b);
    } catch { /* no database */
    }
})();

function bar(html, onClick) {
    const el = document.createElement('div');
    el.className = 'nudge';
    el.setAttribute('role', 'status');
    el.innerHTML = html;
    document.body.appendChild(el);
    el.addEventListener('click', e => {
        const b = e.target.closest('[data-n]');
        if (!b) return;
        el.remove();
        onClick(b.dataset.n);
    });
}

function pausedBar() {
    bar(`<p><strong>Auto backup is paused.</strong> The browser needs your OK again to keep saving to ${esc(auto.name)}.</p>
    <div class="nudge-acts"><button type="button" class="btn sm" data-n="go">Resume</button><button type="button" class="btn ghost sm" data-n="no">Not now</button></div>`, n => {
        if (n === 'go') resumeAuto();
    });
}

function lostBar(b) {
    bar(`<p><strong>Crease's data here is empty</strong>, but this browser's database has a copy from ${esc(when(b.exportedAt))} with ${esc(summarise(b.data))}.</p>
    <div class="nudge-acts"><button type="button" class="btn sm" data-n="go">Put it back</button><button type="button" class="btn ghost sm" data-n="no">No</button></div>`,
        n => {
            if (n === 'go') {
                replaceWith(b.data);
                toast('Restored. Reloading…');
                setTimeout(() => location.reload(), 700);
            }
        });
}