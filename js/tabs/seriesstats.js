/* Crease — series stats ("stat heaven").
   Every number from the scored matches of a series, a Test championship cycle or one leg of a tour.
   Tabs: Overview, Batting, Bowling, Fielding, Partnerships, Match-ups, Teams and Matches.
   Big tables sort by any column, can be cut to one team, and tapping a player opens their whole series. */
import {closeModal, openModal} from '../ui.js';
import {esc, nf, plural} from '../utils.js';
import {fieldSVG, keeperOf, partnershipRows} from './live.js';

const same = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
const ovs = b => `${Math.floor(b / 6)}${b % 6 ? `.${b % 6}` : ''}`;
const keyOf = (team, name) => `${team}|${name}`.toLowerCase();
const cleanName = n => String(n || '').replace(/\s*[(†].*$/, '').trim();
const isSub = n => /^sub(stitute)?\b/i.test(n);
const HOW = {
    bowled: 'Bowled',
    caught: 'Caught',
    lbw: 'LBW',
    stumped: 'Stumped',
    'run out': 'Run out',
    'hit wicket': 'Hit wicket'
};
const howLabel = h => HOW[h] || (h ? h[0].toUpperCase() + h.slice(1) : 'Other');
const ORD = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th', '9th', '10th', '11th'];

/* ---------- Gathering ---------- */

// games: [{ f, d, label }] in playing order. `winner(d)` names the winning team or null.
export function gather(games, {winner, pomOf} = {}) {
    const P = new Map(), T = new Map();
    const totals = [], parts = [], overs = [], hs = [], spells = [], matchFigs = [], matches = [];
    const how = {}, mu = new Map();
    const pl = (team, name) => {
        const k = keyOf(team, name);
        let x = P.get(k);
        if (!x) {
            x = {
                key: k,
                name,
                team,
                games: new Set(),
                inns: 0,
                no: 0,
                runs: 0,
                balls: 0,
                f4: 0,
                f6: 0,
                dots: 0,
                hs: -1,
                hsNo: false,
                n30: 0,
                n50: 0,
                n100: 0,
                n150: 0,
                n200: 0,
                ducks: 0,
                gducks: 0,
                outHow: {},
                outBy: {},
                list: [],
                shots: [],
                binns: 0,
                bb: 0,
                br: 0,
                bw: 0,
                mdn: 0,
                bdots: 0,
                wd: 0,
                nb: 0,
                w3: 0,
                w4: 0,
                w5: 0,
                w10: 0,
                bbi: null,
                bbm: null,
                wHow: {},
                victims: {},
                slist: [],
                ct: 0,
                kct: 0,
                st: 0,
                ro: 0,
                dInn: 0,
                pom: 0,
                imp: 0
            };
            P.set(k, x);
        }
        return x;
    };
    const tm = name => {
        let x = T.get(name);
        if (!x) {
            x = {
                team: name,
                games: 0,
                won: 0,
                lost: 0,
                drawn: 0,
                tied: 0,
                inns: 0,
                runs: 0,
                balls: 0,
                wkts: 0,
                f4: 0,
                f6: 0,
                n50: 0,
                n100: 0,
                w5: 0,
                exFor: 0,
                exAgainst: 0,
                wdA: 0,
                nbA: 0,
                ducks: 0,
                hi: null,
                lo: null,
                byInn: []
            };
            T.set(name, x);
        }
        return x;
    };
    const better = (a, b) => !b || a.w > b.w || (a.w === b.w && a.r < b.r);
    games.forEach(({f, d, label}, gi) => {
        const lim = d.matchType !== 'test';
        const res0 = String(d.result || '');
        const win = (winner ? winner(d) : null) || (d.teams || []).find(n => res0.toLowerCase().includes(`${String(n).toLowerCase()} won the super over`)) || null;
        const pom = pomOf ? pomOf(f, d) : null;
        const res = String(d.result || '');
        d.teams.forEach(n => {
            const x = tm(n);
            x.games++;
            if (win) {
                if (same(win, n)) x.won++; else x.lost++;
            } else if (/tied/i.test(res)) x.tied++; else x.drawn++;
        });
        (d.squads || []).forEach((sq, t) => (sq || []).forEach(n => {
            const nm = cleanName(n);
            if (nm) pl(d.teams[t], nm).games.add(gi);
        }));
        const mw = new Map(), game = {
            gi,
            label,
            f,
            d,
            venue: f.venue || '',
            date: f.date || '',
            result: res,
            pom: pom?.pom ? pom.pom.name : '',
            pomTeam: pom?.pom?.team || '',
            inns: []
        };
        if (pom?.pool) pom.pool.forEach(p => {
            const x = pl(p.team, p.name);
            x.imp += p.imp;
            if (pom.pom && same(pom.pom.name, p.name) && same(pom.pom.team, p.team)) x.pom++;
        });
        d.inns.filter(i => !i.so).forEach((i, n) => {
            const bt = d.teams[i.bat], ft = d.teams[1 - i.bat], TB = tm(bt), TF = tm(ft);
            const ex = i.extras || {}, exT = (ex.wd || 0) + (ex.nb || 0) + (ex.b || 0) + (ex.lb || 0) + (ex.pen || 0);
            const allout = i.ended === 'all out';
            const tot = {
                team: bt,
                opp: ft,
                runs: i.runs,
                wkts: i.wkts,
                balls: i.balls,
                dec: i.ended === 'declared',
                allout,
                n,
                g: label,
                gi,
                ex: exT,
                rr: i.balls ? i.runs / (i.balls / 6) : 0
            };
            totals.push(tot);
            TB.inns++;
            TB.runs += i.runs;
            TB.balls += i.balls;
            TB.wkts += i.wkts;
            TB.exFor += exT;
            TF.exAgainst += exT;
            TF.wdA += ex.wd || 0;
            TF.nbA += ex.nb || 0;
            (TB.byInn[n] = TB.byInn[n] || {inns: 0, runs: 0, wkts: 0, balls: 0});
            TB.byInn[n].inns++;
            TB.byInn[n].runs += i.runs;
            TB.byInn[n].wkts += i.wkts;
            TB.byInn[n].balls += i.balls;
            if (!TB.hi || i.runs > TB.hi.runs) TB.hi = tot;
            if (allout && (!TB.lo || i.runs < TB.lo.runs)) TB.lo = tot;
            const gInn = {
                team: bt,
                opp: ft,
                n,
                runs: i.runs,
                wkts: i.wkts,
                balls: i.balls,
                dec: tot.dec,
                allout,
                bat: [],
                bowl: []
            };
            game.inns.push(gInn);
            const disInn = new Map();
            i.batters.forEach((b, pos) => {
                if (!b.balls && !b.out && !b.runs) return; // did not bat
                const x = pl(bt, b.name);
                x.games.add(gi);
                x.inns++;
                if (!b.out) x.no++;
                x.runs += b.runs;
                x.balls += b.balls;
                x.f4 += b.f4 || 0;
                x.f6 += b.f6 || 0;
                x.dots += b.dots || 0;
                TB.f4 += b.f4 || 0;
                TB.f6 += b.f6 || 0;
                if (b.runs >= 200) x.n200++;
                if (b.runs >= 150) x.n150++;
                if (b.runs >= 100) {
                    x.n100++;
                    TB.n100++;
                } else if (b.runs >= 50) {
                    x.n50++;
                    TB.n50++;
                } else if (b.runs >= 30) x.n30++;
                if (b.out && b.runs === 0) {
                    x.ducks++;
                    TB.ducks++;
                    if (b.balls <= 1) x.gducks++;
                }
                if (b.runs > x.hs || (b.runs === x.hs && !b.out)) {
                    x.hs = b.runs;
                    x.hsNo = !b.out;
                }
                const dis = b.dis;
                const h = b.out ? (dis?.how || 'other') : null;
                if (h) {
                    x.outHow[h] = (x.outHow[h] || 0) + 1;
                    how[h] = (how[h] || 0) + 1;
                    if (dis?.bowler) x.outBy[dis.bowler] = (x.outBy[dis.bowler] || 0) + 1;
                }
                const e = {
                    name: b.name,
                    team: bt,
                    opp: ft,
                    g: label,
                    gi,
                    n,
                    pos: pos + 1,
                    r: b.runs,
                    b: b.balls,
                    f4: b.f4 || 0,
                    f6: b.f6 || 0,
                    out: !!b.out,
                    how: b.out ? b.how : (b.retired ? b.how : 'not out')
                };
                x.list.push(e);
                hs.push(e);
                gInn.bat.push(e);
                if (Array.isArray(b.shots)) x.shots.push(...b.shots);
                if (b.out && dis && dis.fielder && ['caught', 'stumped', 'run out'].includes(dis.how)) {
                    const kp = keeperOf(d, 1 - i.bat, n);
                    dis.fielder.split('/').map(s => s.trim()).filter(s => s && !isSub(s)).forEach(nm => {
                        const fx = pl(ft, nm);
                        fx.games.add(gi);
                        if (dis.how === 'caught') {
                            fx.ct++;
                            if (kp && same(kp, nm)) fx.kct++;
                        } else if (dis.how === 'stumped') fx.st++; else fx.ro++;
                        disInn.set(fx.key, (disInn.get(fx.key) || 0) + 1);
                    });
                }
            });
            disInn.forEach((c, k) => {
                const x = P.get(k);
                if (c > x.dInn) x.dInn = c;
            });
            i.bowlers.forEach((b, bi) => {
                if (!b.balls && !b.runs) return;
                const x = pl(ft, b.name);
                x.games.add(gi);
                x.binns++;
                x.bb += b.balls;
                x.br += b.runs;
                x.bw += b.wkts;
                x.mdn += b.maidens || 0;
                x.bdots += b.dots || 0;
                x.wd += b.wd || 0;
                x.nb += b.nb || 0;
                if (b.wkts >= 3) x.w3++;
                if (b.wkts >= 4) x.w4++;
                if (b.wkts >= 5) {
                    x.w5++;
                    TF.w5++;
                }
                const sp = {
                    name: b.name,
                    team: ft,
                    opp: bt,
                    g: label,
                    gi,
                    n,
                    w: b.wkts,
                    r: b.runs,
                    balls: b.balls,
                    mdn: b.maidens || 0,
                    dots: b.dots || 0,
                    econ: b.balls ? b.runs / (b.balls / 6) : 0
                };
                if (better(sp, x.bbi)) x.bbi = sp;
                x.slist.push(sp);
                spells.push(sp);
                gInn.bowl.push(sp);
                const y = mw.get(x.key) || {name: b.name, team: ft, opp: bt, g: label, gi, w: 0, r: 0, balls: 0};
                y.w += b.wkts;
                y.r += b.runs;
                y.balls += b.balls;
                mw.set(x.key, y);
                void bi;
            });
            i.batters.forEach(b => { // how each bowler took his wickets, and whom
                const dis = b.dis;
                if (!b.out || !dis || !dis.bowler || dis.how === 'run out') return;
                const x = P.get(keyOf(ft, dis.bowler));
                if (!x) return;
                x.wHow[dis.how] = (x.wHow[dis.how] || 0) + 1;
                x.victims[b.name] = (x.victims[b.name] || 0) + 1;
            });
            Object.entries(i.mu || {}).forEach(([k, v]) => {
                const [bi, ti] = k.split('|').map(Number);
                const bw = i.bowlers[bi]?.name, bat = i.batters[ti]?.name;
                if (!bw || !bat) return;
                const mk = `${keyOf(ft, bw)}>${keyOf(bt, bat)}`;
                const m = mu.get(mk) || {
                    bowler: bw,
                    bTeam: ft,
                    batter: bat,
                    team: bt,
                    balls: 0,
                    runs: 0,
                    dots: 0,
                    f4: 0,
                    f6: 0,
                    outs: 0
                };
                m.balls += v.balls || 0;
                m.runs += v.runs || 0;
                m.dots += v.dots || 0;
                m.f4 += v.f4 || 0;
                m.f6 += v.f6 || 0;
                m.outs += v.outs || 0;
                mu.set(mk, m);
            });
            try {
                partnershipRows(d, i).forEach(p => {
                    if (p.runs > 0 || p.balls > 0) parts.push({...p, team: bt, opp: ft, g: label, gi, n});
                });
            } catch { /* old match */
            }
            (i.overs || []).forEach((o, k) => {
                const nm = [o.bowler, ...(o.subs || []).map(s => s.bowler)].map(j => i.bowlers[j]?.name).filter(Boolean).join(' / ');
                if (o.runs || o.wkts) overs.push({
                    bowler: nm,
                    team: ft,
                    opp: bt,
                    g: label,
                    n,
                    over: k + 1,
                    runs: o.runs || 0,
                    wkts: o.wkts || 0,
                    balls: (o.balls || []).map(c => c.l)
                });
            });
        });
        mw.forEach((y, k) => {
            matchFigs.push(y);
            const x = P.get(k);
            if (y.w >= 10) x.w10++;
            if (better(y, x.bbm)) x.bbm = y;
        });
        matches.push(game);
    });
    return {
        players: [...P.values()],
        teams: [...T.values()],
        totals,
        parts,
        overs,
        hs,
        spells,
        matchFigs,
        matches,
        how,
        mu: [...mu.values()],
        games: games.length
    };
}

/* ---------- Small pieces ---------- */
const bAvg = x => (x.inns - x.no > 0 ? x.runs / (x.inns - x.no) : null);
const bSR = x => (x.balls ? x.runs / x.balls * 100 : null);
const wAvg = x => (x.bw ? x.br / x.bw : null);
const wEco = x => (x.bb ? x.br / (x.bb / 6) : null);
const wSR = x => (x.bw ? x.bb / x.bw : null);
const pct = (a, b) => (b ? a / b * 100 : null);
const fig = s => (s ? `${s.w}/${s.r}` : '—');
const hsTxt = x => (x.hs < 0 ? '—' : `${x.hs}${x.hsNo ? '*' : ''}`);
const who = (x, sub = x.team) => `<button type="button" class="ss-pl" data-ss-pl="${esc(keyOf(x.team, x.name))}">${esc(x.name)}</button>${sub ? `<div class="dim" style="font-size:.76rem">${esc(sub)}</div>` : ''}`;

function board(title, rows, val, sub, note = '', n = 5) {
    rows = rows.slice(0, n);
    return `<div class="card ss-board"><h3 class="ss-h">${esc(title)}</h3>${rows.length
        ? `<table class="tbl"><tbody>${rows.map((r, k) => `<tr><td class="dim" style="width:1.4em">${k + 1}</td><td>${r.name && r.team ? who(r) : esc(r.label || '')}</td><td class="num"><b>${val(r)}</b></td><td class="num dim" style="font-size:.78rem;white-space:normal">${sub ? sub(r) : ''}</td></tr>`).join('')}</tbody></table>`
        : '<p class="hint" style="margin:0">None yet.</p>'}${note ? `<p class="hint" style="margin:8px 0 0;font-size:.76rem">${esc(note)}</p>` : ''}</div>`;
}

const kpi = (label, v, sub = '') => `<div class="kpi"><div class="kpi-top"><span class="kpi-label">${esc(label)}</span></div><div class="kpi-v" style="font-size:1.7rem">${v}</div>${sub ? `<div class="kpi-foot"><span class="kpi-sub">${sub}</span></div>` : ''}</div>`;

function bars(title, entries, fmt = v => v) {
    const max = Math.max(1, ...entries.map(e => e[1]));
    return `<div class="card ss-board"><h3 class="ss-h">${esc(title)}</h3>${entries.length ? `<div style="display:grid;gap:10px">${entries.map(([l, v, s]) => `<div class="bar-row"><span>${esc(l)}</span><span class="pts">${fmt(v)}${s ? ` <span class="dim">· ${s}</span>` : ''}</span><div class="track"><div class="fill" style="width:${(v / max * 100).toFixed(1)}%"></div></div></div>`).join('')}</div>` : '<p class="hint" style="margin:0">None yet.</p>'}</div>`;
}

// A sortable table. cols: [{ k, l, v: row => number|string, f: row => html, num, title }]
function table(id, rows, cols, view, def, {limit = 0} = {}) {
    const st = view.sort[id] || def;
    const col = cols.find(c => c.k === st.k) || cols.find(c => c.k === def.k);
    const sv = r => {
        const v = col.v(r);
        return v == null || (typeof v === 'number' && !isFinite(v)) ? null : v;
    };
    const sorted = rows.slice().sort((a, b) => {
        const x = sv(a), y = sv(b);
        if (x == null && y == null) return 0;
        if (x == null) return 1;
        if (y == null) return -1;
        const c = typeof x === 'string' ? x.localeCompare(y) : x - y;
        return st.dir === 'asc' ? c : -c;
    });
    const shown = limit && !view.all[id] ? sorted.slice(0, limit) : sorted;
    return `<div class="tbl-wrap ss-tbl"><table class="tbl"><thead><tr><th class="dim">#</th>${cols.map(c => `<th class="${c.num ? 'num' : ''}"><button type="button" class="ss-sort${c.k === col.k ? ' on' : ''}" data-ss-sort="${id}:${c.k}" title="${esc(c.title || `Sort by ${c.l}`)}">${esc(c.l)}${c.k === col.k ? (st.dir === 'asc' ? ' ▲' : ' ▼') : ''}</button></th>`).join('')}</tr></thead>
    <tbody>${shown.map((r, k) => `<tr><td class="dim">${k + 1}</td>${cols.map(c => `<td class="${c.num ? 'num' : ''}">${c.f ? c.f(r) : (c.v(r) ?? '—')}</td>`).join('')}</tr>`).join('') || `<tr><td colspan="${cols.length + 1}" class="dim">Nothing yet.</td></tr>`}</tbody></table></div>
    ${limit && sorted.length > limit ? `<button type="button" class="btn ghost sm" style="margin-top:8px" data-ss-all="${id}">${view.all[id] ? 'Show fewer' : `Show all ${sorted.length}`}</button>` : ''}`;
}

const n2 = v => (v == null ? '—' : nf(v, 2));
const n1 = v => (v == null ? '—' : nf(v, 1));

/* ---------- The view ---------- */
const TABS = [['over', 'Overview'], ['bat', 'Batting'], ['bowl', 'Bowling'], ['field', 'Fielding'], ['part', 'Partnerships'], ['mu', 'Match-ups'], ['team', 'Teams'], ['games', 'Matches']];
const views = new Map();
let current = null, rerender = () => {
};
export const onRerender = fn => {
    rerender = fn;
};
const viewOf = id => {
    let v = views.get(id);
    if (!v) {
        v = {tab: 'over', team: '', sort: {}, all: {}};
        views.set(id, v);
    }
    return v;
};

export function heavenHTML(S, {id, unit = 'Test', units = 'Tests', test = true, whole = false}) {
    injectCSS();
    const v = viewOf(id);
    current = {S, id, unit, units, test, whole};
    const teams = S.teams.map(t => t.team);
    if (v.team && !teams.includes(v.team)) v.team = '';
    const tabs = `<div class="ss-tabs" role="tablist">${TABS.map(([k, l]) => `<button type="button" role="tab" aria-selected="${v.tab === k}" data-ss-tab="${k}">${l}</button>`).join('')}</div>`;
    const showPick = ['bat', 'bowl', 'field', 'mu', 'part'].includes(v.tab) && teams.length > 1;
    const teamPick = !showPick ? '' : teams.length === 2
        ? `<div class="seg" style="margin:0 0 12px">${['', ...teams].map(t => `<button type="button" data-ss-team="${esc(t)}" aria-pressed="${v.team === t}">${esc(t || 'Both teams')}</button>`).join('')}</div>`
        : `<div class="field" style="margin:0 0 12px;max-width:260px"><div class="lab"><label for="ss-team">Team</label></div><select id="ss-team">${['', ...teams.slice().sort()].map(t => `<option value="${esc(t)}"${v.team === t ? ' selected' : ''}>${esc(t || `All ${teams.length} teams`)}</option>`).join('')}</select></div>`;
    const body = {
        over: overview,
        bat: batting,
        bowl: bowling,
        field: fielding,
        part: partnerships,
        mu: matchups,
        team: teamsTab,
        games: matchesTab
    }[v.tab](S, v, current);
    return `${tabs}${teamPick}<div class="ss-body">${body}</div>`;
}

const byTeam = (rows, v, k = 'team') => (v.team ? rows.filter(r => r[k] === v.team) : rows);

function overview(S, v, c) {
    const L = S.players;
    const sum = (k, rows = L) => rows.reduce((s, x) => s + (x[k] || 0), 0);
    const runs = S.totals.reduce((s, x) => s + x.runs, 0), balls = S.totals.reduce((s, x) => s + x.balls, 0),
        wk = S.totals.reduce((s, x) => s + x.wkts, 0);
    const top = S.hs.slice().sort((a, b) => b.r - a.r || (a.out - b.out))[0];
    const bb = S.spells.filter(x => x.w).sort((a, b) => b.w - a.w || a.r - b.r)[0];
    const bp = S.parts.slice().sort((a, b) => b.runs - a.runs)[0];
    const tiles = `<div class="kpis" style="margin-bottom:14px">
    ${kpi(c.units, S.games)}${kpi('Runs', runs.toLocaleString(), `${n2(balls ? runs / (balls / 6) : null)} per over`)}${kpi('Wickets', wk, `${n2(wk ? runs / wk : null)} runs each`)}
    ${kpi('Hundreds', sum('n100'), `${sum('n50')} fifties`)}${kpi('Fours', sum('f4'))}${kpi('Sixes', sum('f6'))}${kpi('Ducks', sum('ducks'))}${kpi('5-wicket hauls', sum('w5'))}
    ${top ? kpi('Highest score', `${top.r}${top.out ? '' : '*'}`, `${esc(top.name)} · ${esc(top.g)}`) : ''}${bb ? kpi('Best bowling', `${bb.w}/${bb.r}`, `${esc(bb.name)} · ${esc(bb.g)}`) : ''}
    ${bp ? kpi('Best partnership', bp.runs, `${esc(bp.names.map(x => x.name).join(' & ') || bp.team)} · ${ORD[bp.w - 1] || ''} wkt`) : ''}
    ${kpi('Extras', S.totals.reduce((s, x) => s + x.ex, 0))}</div>`;
    const MEAS = [['P', 'Played', t => t.games], ['W', 'Won', t => t.won], ['L', 'Lost', t => t.lost], ...(c.test ? [['D', 'Drawn', t => t.drawn]] : [['NR', 'No result', t => t.drawn]]), ...(S.teams.some(t => t.tied) ? [['T', 'Tied', t => t.tied]] : []),
        ['Runs', 'Runs scored', t => t.runs.toLocaleString()], ['Wkts', 'Wickets lost', t => t.wkts], ['R/W', 'Runs per wicket', t => n2(t.wkts ? t.runs / t.wkts : null)], ['RR', 'Run rate', t => n2(t.balls ? t.runs / (t.balls / 6) : null)],
        ['100', 'Hundreds', t => t.n100], ['50', 'Fifties', t => t.n50], ['4s', 'Fours', t => t.f4], ['6s', 'Sixes', t => t.f6], ['5w', '5-wicket hauls taken', t => t.w5],
        ['High', 'Highest total', t => (t.hi ? `${t.hi.runs}${t.hi.allout ? '' : `/${t.hi.wkts}`}` : '—')], ['Low', 'Lowest all-out', t => (t.lo ? t.lo.runs : '—')], ['Ex', 'Extras received', t => t.exFor], ['0', 'Ducks', t => t.ducks]];
    const many = S.teams.length > 2;
    const cmp = !S.teams.length ? '' : many
        ? `<div class="card"><h3 class="ss-h">Team records</h3><div class="tbl-wrap ss-tbl"><table class="tbl"><thead><tr><th>Team</th>${MEAS.map(([a, l]) => `<th class="num" title="${esc(l)}">${esc(a)}</th>`).join('')}</tr></thead><tbody>
      ${S.teams.slice().sort((a, b) => b.won - a.won || b.runs / Math.max(1, b.wkts) - a.runs / Math.max(1, a.wkts)).map(t => `<tr><td><b>${esc(t.team)}</b></td>${MEAS.map(([, , f]) => `<td class="num">${f(t)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
      <p class="hint" style="margin:8px 0 0;font-size:.76rem">${MEAS.map(([a, l]) => `${esc(a)} ${esc(l.toLowerCase())}`).join(' · ')}</p></div>`
        : `<div class="card ss-board"><h3 class="ss-h">Head to head</h3><div class="tbl-wrap"><table class="tbl"><thead><tr><th></th>${S.teams.map(t => `<th class="num">${esc(t.team)}</th>`).join('')}</tr></thead><tbody>
      ${MEAS.slice(1).map(([, l, f]) => `<tr><td>${esc(l)}</td>${S.teams.map(t => `<td class="num">${f(t)}</td>`).join('')}</tr>`).join('')}</tbody></table></div></div>`;
    const pos = L.filter(x => x.pom || x.imp).sort((a, b) => b.pom - a.pom || b.imp - a.imp);
    const hw = Object.entries(S.how).sort((a, b) => b[1] - a[1]).map(([h, n]) => [howLabel(h), n, `${n1(pct(n, wk))}%`]);
    return `${tiles}${many ? cmp : ''}<div class="grid-2" style="align-items:start">
    ${board(c.whole ? 'Player of the cycle' : 'Player of the series', pos, x => plural(x.pom, 'award'), x => `${x.runs} runs · ${plural(x.bw, 'wkt')}`, 'Most Player of the Match awards, then biggest overall impact.')}
    ${many ? '' : cmp}
    ${board('Most runs', L.filter(x => x.inns).sort((a, b) => b.runs - a.runs), x => x.runs, x => `avg ${n2(bAvg(x))} · SR ${n1(bSR(x))}`)}
    ${board('Most wickets', L.filter(x => x.bw).sort((a, b) => b.bw - a.bw || wAvg(a) - wAvg(b)), x => x.bw, x => `avg ${n2(wAvg(x))} · BBI ${fig(x.bbi)}`)}
    ${bars('How the wickets fell', hw)}
    ${board('Highest scores', S.hs.slice().sort((a, b) => b.r - a.r || a.out - b.out), x => `${x.r}${x.out ? '' : '*'}`, x => `${x.b}b · ${esc(x.g)}`)}
  </div>`;
}

function batting(S, v, c) {
    const L = byTeam(S.players.filter(x => x.inns), v);
    const maxI = L.reduce((m, x) => Math.max(m, x.inns), 0), minI = Math.min(c.test ? 4 : 3, maxI);
    const maxB = L.reduce((m, x) => Math.max(m, x.balls), 0),
        minB = Math.min(c.test ? 100 : 30, Math.max(1, Math.floor(maxB / 4)));
    const H = byTeam(S.hs, v);
    const cols = [
        {k: 'name', l: 'Player', v: x => x.name, f: x => who(x)},
        {k: 'm', l: 'M', num: 1, v: x => x.games.size}, {k: 'i', l: 'Inn', num: 1, v: x => x.inns}, {
            k: 'no',
            l: 'NO',
            num: 1,
            v: x => x.no
        },
        {k: 'r', l: 'Runs', num: 1, v: x => x.runs, f: x => `<b>${x.runs}</b>`}, {
            k: 'hs',
            l: 'HS',
            num: 1,
            v: x => x.hs,
            f: hsTxt
        },
        {k: 'avg', l: 'Avg', num: 1, v: bAvg, f: x => n2(bAvg(x))}, {k: 'bf', l: 'BF', num: 1, v: x => x.balls},
        {k: 'sr', l: 'SR', num: 1, v: bSR, f: x => n2(bSR(x))}, {k: '100', l: '100', num: 1, v: x => x.n100}, {
            k: '50',
            l: '50',
            num: 1,
            v: x => x.n50
        },
        {k: '0', l: '0', num: 1, v: x => x.ducks, title: 'Ducks'}, {k: '4s', l: '4s', num: 1, v: x => x.f4}, {
            k: '6s',
            l: '6s',
            num: 1,
            v: x => x.f6
        },
        {
            k: 'dot',
            l: 'Dot %',
            num: 1,
            v: x => pct(x.dots, x.balls),
            f: x => n1(pct(x.dots, x.balls)),
            title: 'Share of balls faced that were dots'
        },
        {
            k: 'bd',
            l: 'Bdry %',
            num: 1,
            v: x => pct(x.f4 * 4 + x.f6 * 6, x.runs),
            f: x => n1(pct(x.f4 * 4 + x.f6 * 6, x.runs)),
            title: 'Share of runs that came in fours and sixes'
        },
        {
            k: 'bpb',
            l: 'B/Bdry',
            num: 1,
            v: x => (x.f4 + x.f6 ? x.balls / (x.f4 + x.f6) : null),
            f: x => n1(x.f4 + x.f6 ? x.balls / (x.f4 + x.f6) : null),
            title: 'Balls per boundary'
        },
    ];
    const posRows = [];
    for (let p = 1; p <= 11; p++) {
        const r = H.filter(e => e.pos === p);
        if (!r.length) continue;
        const runs = r.reduce((s, e) => s + e.r, 0), outs = r.filter(e => e.out).length,
            balls = r.reduce((s, e) => s + e.b, 0);
        posRows.push({
            label: ORD[p - 1],
            runs,
            outs,
            balls,
            inns: r.length,
            best: r.slice().sort((a, b) => b.r - a.r)[0]
        });
    }
    return `<div class="card"><h3 class="ss-h">Every batter</h3>${table('bat', L, cols, v, {k: 'r', dir: 'desc'})}</div>
  <div class="grid-2" style="align-items:start">
    ${board('Highest scores', H.slice().sort((a, b) => b.r - a.r || a.out - b.out), x => `${x.r}${x.out ? '' : '*'}`, x => `${x.b}b · ${x.f4}×4 ${x.f6}×6 · ${esc(x.g)}`, '', 10)}
    ${board('Best average', L.filter(x => x.inns >= minI && bAvg(x) != null).sort((a, b) => bAvg(b) - bAvg(a)), x => n2(bAvg(x)), x => `${x.runs} runs · ${x.inns} inns`, `At least ${plural(minI, 'innings', 'innings')}.`)}
    ${board('Best strike rate', L.filter(x => x.balls >= minB).sort((a, b) => bSR(b) - bSR(a)), x => n1(bSR(x)), x => `${x.runs} off ${x.balls}`, `At least ${minB} balls faced.`)}
    ${board('Fastest innings', H.filter(e => e.b >= (c.test ? 30 : 15)).sort((a, b) => b.r / b.b - a.r / a.b), x => n1(x.r / x.b * 100), x => `${x.r}${x.out ? '' : '*'} (${x.b}) · ${esc(x.g)}`, `Strike rate in one innings, at least ${c.test ? 30 : 15} balls.`)}
    ${board('Most balls faced', L.slice().sort((a, b) => b.balls - a.balls), x => x.balls, x => `${x.runs} runs · ${plural(x.inns, 'inns', 'inns')}`)}
    ${board('Most 50+ scores', L.filter(x => x.n50 + x.n100).sort((a, b) => b.n50 + b.n100 - (a.n50 + a.n100) || b.n100 - a.n100), x => x.n50 + x.n100, x => `${plural(x.n100, 'hundred')} · ${plural(x.n50, 'fifty', 'fifties')}`)}
    ${board('Most fours', L.filter(x => x.f4).sort((a, b) => b.f4 - a.f4), x => x.f4, x => `${x.runs} runs`)}
    ${board('Most sixes', L.filter(x => x.f6).sort((a, b) => b.f6 - a.f6), x => x.f6, x => `${x.runs} runs`)}
    ${board('Most sixes in an innings', H.filter(e => e.f6).sort((a, b) => b.f6 - a.f6 || b.r - a.r), x => x.f6, x => `${x.r}${x.out ? '' : '*'} · ${esc(x.g)}`)}
    ${board('Most ducks', L.filter(x => x.ducks).sort((a, b) => b.ducks - a.ducks), x => x.ducks, x => (x.gducks ? `${x.gducks} golden` : ''))}
    ${board('Most dot balls faced', L.filter(x => x.dots).sort((a, b) => b.dots - a.dots), x => x.dots, x => `${n1(pct(x.dots, x.balls))}% of balls`)}
    ${board('Most not outs', L.filter(x => x.no).sort((a, b) => b.no - a.no), x => x.no, x => `${x.inns} inns`)}
    <div class="card ss-board"><h3 class="ss-h">By batting position</h3><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Pos</th><th class="num">Inn</th><th class="num">Runs</th><th class="num">Avg</th><th class="num">SR</th><th>Best</th></tr></thead><tbody>
      ${posRows.map(r => `<tr><td>${r.label}</td><td class="num">${r.inns}</td><td class="num"><b>${r.runs}</b></td><td class="num">${n2(r.outs ? r.runs / r.outs : null)}</td><td class="num">${n1(r.balls ? r.runs / r.balls * 100 : null)}</td><td>${esc(r.best.name)} ${r.best.r}${r.best.out ? '' : '*'}</td></tr>`).join('') || '<tr><td colspan="6" class="dim">None yet.</td></tr>'}</tbody></table></div></div>
  </div>`;
}

function bowling(S, v, c) {
    const L = byTeam(S.players.filter(x => x.bb || x.br), v);
    const topW = L.reduce((m, x) => Math.max(m, x.bw), 0),
        minW = Math.min(c.test ? 8 : 4, Math.max(1, Math.ceil(topW / 3)));
    const maxBB = L.reduce((m, x) => Math.max(m, x.bb), 0),
        minBB = Math.min(c.test ? 120 : 30, Math.max(6, Math.floor(maxBB / 4)));
    const Sp = byTeam(S.spells, v), MF = byTeam(S.matchFigs, v), O = byTeam(S.overs, v);
    const cols = [
        {k: 'name', l: 'Player', v: x => x.name, f: x => who(x)},
        {k: 'm', l: 'M', num: 1, v: x => x.games.size}, {k: 'i', l: 'Inn', num: 1, v: x => x.binns}, {
            k: 'o',
            l: 'Overs',
            num: 1,
            v: x => x.bb,
            f: x => ovs(x.bb)
        },
        {k: 'md', l: 'Mdns', num: 1, v: x => x.mdn}, {k: 'r', l: 'Runs', num: 1, v: x => x.br}, {
            k: 'w',
            l: 'Wkts',
            num: 1,
            v: x => x.bw,
            f: x => `<b>${x.bw}</b>`
        },
        {k: 'bbi', l: 'BBI', num: 1, v: x => (x.bbi ? x.bbi.w * 1000 - x.bbi.r : null), f: x => fig(x.bbi)},
        ...(c.test ? [{
            k: 'bbm',
            l: 'BBM',
            num: 1,
            v: x => (x.bbm ? x.bbm.w * 1000 - x.bbm.r : null),
            f: x => fig(x.bbm)
        }] : []),
        {k: 'avg', l: 'Avg', num: 1, v: wAvg, f: x => n2(wAvg(x))}, {
            k: 'eco',
            l: 'Econ',
            num: 1,
            v: wEco,
            f: x => n2(wEco(x))
        }, {k: 'sr', l: 'SR', num: 1, v: wSR, f: x => n1(wSR(x)), title: 'Balls per wicket'},
        {k: 'dot', l: 'Dot %', num: 1, v: x => pct(x.bdots, x.bb), f: x => n1(pct(x.bdots, x.bb))},
        ...(c.test ? [] : [{k: '4w', l: '4w', num: 1, v: x => x.w4}]),
        {k: '5w', l: '5w', num: 1, v: x => x.w5}, ...(c.test ? [{k: '10w', l: '10w', num: 1, v: x => x.w10}] : []),
        {k: 'wd', l: 'Wd', num: 1, v: x => x.wd}, {k: 'nb', l: 'NB', num: 1, v: x => x.nb},
    ];
    const typ = L.filter(x => x.bw).sort((a, b) => b.bw - a.bw).slice(0, 12);
    const kinds = [...new Set(typ.flatMap(x => Object.keys(x.wHow)))].sort((a, b) => typ.reduce((s, x) => s + (x.wHow[b] || 0), 0) - typ.reduce((s, x) => s + (x.wHow[a] || 0), 0));
    return `<div class="card"><h3 class="ss-h">Every bowler</h3>${table('bowl', L, cols, v, {k: 'w', dir: 'desc'})}</div>
  <div class="grid-2" style="align-items:start">
    ${board('Best figures in an innings', Sp.filter(x => x.w).sort((a, b) => b.w - a.w || a.r - b.r), x => `${x.w}/${x.r}`, x => `${ovs(x.balls)} ov · ${esc(x.g)}`, '', 10)}
    ${c.test ? board('Best match figures', MF.filter(x => x.w).sort((a, b) => b.w - a.w || a.r - b.r), x => `${x.w}/${x.r}`, x => esc(x.g), 'Both innings of one Test.', 10) : ''}
    ${board('Best average', L.filter(x => x.bw >= minW).sort((a, b) => wAvg(a) - wAvg(b)), x => n2(wAvg(x)), x => `${plural(x.bw, 'wkt')}`, `At least ${plural(minW, 'wicket')}.`)}
    ${board('Best economy', L.filter(x => x.bb >= minBB).sort((a, b) => wEco(a) - wEco(b)), x => n2(wEco(x)), x => `${ovs(x.bb)} ov`, `At least ${ovs(minBB)} overs.`)}
    ${board('Best strike rate', L.filter(x => x.bw >= minW).sort((a, b) => wSR(a) - wSR(b)), x => n1(wSR(x)), x => `balls per wicket · ${plural(x.bw, 'wkt')}`, `At least ${plural(minW, 'wicket')}.`)}
    ${board('Most maidens', L.filter(x => x.mdn).sort((a, b) => b.mdn - a.mdn), x => x.mdn, x => `${ovs(x.bb)} ov`)}
    ${board('Highest dot-ball %', L.filter(x => x.bb >= minBB).sort((a, b) => pct(b.bdots, b.bb) - pct(a.bdots, a.bb)), x => `${n1(pct(x.bdots, x.bb))}%`, x => `${x.bdots} dots`, `At least ${ovs(minBB)} overs.`)}
    ${board('Most overs bowled', L.slice().sort((a, b) => b.bb - a.bb), x => ovs(x.bb), x => `${x.br} runs · ${plural(x.bw, 'wkt')}`)}
    ${board('Most expensive innings', Sp.slice().sort((a, b) => b.r - a.r), x => `${x.w}/${x.r}`, x => `${ovs(x.balls)} ov · ${esc(x.g)}`)}
    ${board('Most expensive overs', O.slice().sort((a, b) => b.runs - a.runs).map(x => ({label: x.bowler, ...x})), x => x.runs, x => `over ${x.over} · ${esc(x.balls.join(' '))} · ${esc(x.g)}`)}
    ${board('Most wickets in an over', O.filter(x => x.wkts >= 2).sort((a, b) => b.wkts - a.wkts || a.runs - b.runs).map(x => ({label: x.bowler, ...x})), x => x.wkts, x => `over ${x.over} · ${esc(x.balls.join(' '))} · ${esc(x.g)}`)}
    ${board('Most wides and no-balls', L.filter(x => x.wd + x.nb).sort((a, b) => b.wd + b.nb - (a.wd + a.nb)), x => x.wd + x.nb, x => `${x.wd} wd · ${x.nb} nb`)}
  </div>
  ${typ.length ? `<div class="card"><h3 class="ss-h">How the bowlers took their wickets</h3><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Bowler</th>${kinds.map(k => `<th class="num">${esc(howLabel(k))}</th>`).join('')}<th class="num">Total</th><th>Favourite victim</th></tr></thead><tbody>
    ${typ.map(x => {
        const fav = Object.entries(x.victims).sort((a, b) => b[1] - a[1])[0];
        return `<tr><td>${who(x)}</td>${kinds.map(k => `<td class="num">${x.wHow[k] || ''}</td>`).join('')}<td class="num"><b>${Object.values(x.wHow).reduce((s, n) => s + n, 0)}</b></td><td>${fav ? `${esc(fav[0])} <span class="dim">×${fav[1]}</span>` : '—'}</td></tr>`;
    }).join('')}</tbody></table></div><p class="hint" style="margin:8px 0 0;font-size:.76rem">Run outs aren't credited to the bowler.</p></div>` : ''}`;
}

function fielding(S, v) {
    const L = byTeam(S.players.filter(x => x.ct + x.st + x.ro), v);
    const cols = [
        {k: 'name', l: 'Player', v: x => x.name, f: x => who(x)}, {k: 'm', l: 'M', num: 1, v: x => x.games.size},
        {k: 'd', l: 'Dismissals', num: 1, v: x => x.ct + x.st + x.ro, f: x => `<b>${x.ct + x.st + x.ro}</b>`},
        {k: 'ct', l: 'Catches', num: 1, v: x => x.ct}, {
            k: 'kct',
            l: 'As keeper',
            num: 1,
            v: x => x.kct,
            title: 'Catches taken while keeping wicket'
        }, {k: 'st', l: 'Stumpings', num: 1, v: x => x.st},
        {k: 'ro', l: 'Run outs', num: 1, v: x => x.ro}, {
            k: 'pm',
            l: 'Per match',
            num: 1,
            v: x => (x.games.size ? (x.ct + x.st + x.ro) / x.games.size : null),
            f: x => n2(x.games.size ? (x.ct + x.st + x.ro) / x.games.size : null)
        },
        {k: 'di', l: 'Most in inn', num: 1, v: x => x.dInn},
    ];
    return `<div class="card"><h3 class="ss-h">Every fielder</h3>${table('field', L, cols, v, {k: 'd', dir: 'desc'})}</div>
  <div class="grid-2" style="align-items:start">
    ${board('Most catches (not keeping)', L.filter(x => x.ct - x.kct > 0).sort((a, b) => b.ct - b.kct - (a.ct - a.kct)), x => x.ct - x.kct, x => `${x.games.size} matches`)}
    ${board('Most keeping dismissals', L.filter(x => x.kct + x.st).sort((a, b) => b.kct + b.st - (a.kct + a.st)), x => x.kct + x.st, x => `${x.kct} ct · ${x.st} st`)}
    ${board('Most run outs', L.filter(x => x.ro).sort((a, b) => b.ro - a.ro), x => x.ro, () => '')}
    ${board('Most dismissals in an innings', L.filter(x => x.dInn).sort((a, b) => b.dInn - a.dInn), x => x.dInn, () => '')}
  </div><p class="hint">Catches by substitute fielders aren't credited to anyone.</p>`;
}

function partnerships(S, v) {
    const P = byTeam(S.parts, v);
    const names = p => (p.names.length ? p.names.map(x => `${esc(x.name)} <span class="dim">${x.r}</span>`).join(' &amp; ') : '<span class="dim">—</span>');
    const row = p => `<tr><td class="num"><b>${p.runs}${p.open ? '*' : ''}</b></td><td class="num dim">${p.balls ?? '—'}</td><td>${ORD[p.w - 1] || p.w}</td><td>${names(p)}<div class="dim" style="font-size:.76rem">${esc(p.team)} · ${esc(p.g)}</div></td></tr>`;
    const head = '<thead><tr><th class="num">Runs</th><th class="num">Balls</th><th>Wkt</th><th>Pair</th></tr></thead>';
    const best = P.slice().sort((a, b) => b.runs - a.runs).slice(0, 10);
    const byW = [];
    for (let w = 1; w <= 10; w++) {
        const r = P.filter(p => p.w === w);
        if (r.length) byW.push({
            w,
            best: r.slice().sort((a, b) => b.runs - a.runs)[0],
            avg: r.reduce((s, p) => s + p.runs, 0) / r.length,
            n: r.length
        });
    }
    const pairs = new Map();
    P.forEach(p => {
        if (p.names.length < 2) return;
        const k = `${p.team}|${p.names.map(x => x.name).sort().join('&')}`;
        const x = pairs.get(k) || {
            label: p.names.map(x => x.name).sort().join(' & '),
            team: p.team,
            n: 0,
            runs: 0,
            f50: 0,
            f100: 0,
            hi: 0
        };
        x.n++;
        x.runs += p.runs;
        if (p.runs >= 100) x.f100++; else if (p.runs >= 50) x.f50++;
        if (p.runs > x.hi) x.hi = p.runs;
        pairs.set(k, x);
    });
    const pr = [...pairs.values()].sort((a, b) => b.runs - a.runs).slice(0, 10);
    return `<div class="grid-2" style="align-items:start">
    <div class="card ss-board"><h3 class="ss-h">Highest partnerships</h3><div class="tbl-wrap"><table class="tbl">${head}<tbody>${best.map(row).join('') || '<tr><td colspan="4" class="dim">None yet.</td></tr>'}</tbody></table></div><p class="hint" style="margin:8px 0 0;font-size:.76rem">* unbroken</p></div>
    <div class="card ss-board"><h3 class="ss-h">Best stand for each wicket</h3><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Wkt</th><th class="num">Best</th><th>Pair</th><th class="num">Avg</th></tr></thead><tbody>
      ${byW.map(r => `<tr><td>${ORD[r.w - 1]}</td><td class="num"><b>${r.best.runs}${r.best.open ? '*' : ''}</b></td><td>${names(r.best)}<div class="dim" style="font-size:.76rem">${esc(r.best.team)}</div></td><td class="num">${n1(r.avg)}</td></tr>`).join('') || '<tr><td colspan="4" class="dim">None yet.</td></tr>'}</tbody></table></div></div>
    <div class="card ss-board"><h3 class="ss-h">Most runs together</h3><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Pair</th><th class="num">Stands</th><th class="num">Runs</th><th class="num">Avg</th><th class="num">50+</th><th class="num">Best</th></tr></thead><tbody>
      ${pr.map(x => `<tr><td>${esc(x.label)}<div class="dim" style="font-size:.76rem">${esc(x.team)}</div></td><td class="num">${x.n}</td><td class="num"><b>${x.runs}</b></td><td class="num">${n1(x.runs / x.n)}</td><td class="num">${x.f50 + x.f100}</td><td class="num">${x.hi}</td></tr>`).join('') || '<tr><td colspan="6" class="dim">None yet.</td></tr>'}</tbody></table></div></div>
    ${bars('Century stands by team', S.teams.map(t => [t.team, S.parts.filter(p => p.team === t.team && p.runs >= 100).length, `${S.parts.filter(p => p.team === t.team && p.runs >= 50 && p.runs < 100).length} fifty stands`]))}
  </div>`;
}

function matchups(S, v) {
    const M = v.team ? S.mu.filter(m => m.team === v.team || m.bTeam === v.team) : S.mu;
    const cols = [
        {
            k: 'bat',
            l: 'Batter',
            v: x => x.batter,
            f: x => `${esc(x.batter)}<div class="dim" style="font-size:.76rem">${esc(x.team)}</div>`
        },
        {
            k: 'bw',
            l: 'Bowler',
            v: x => x.bowler,
            f: x => `${esc(x.bowler)}<div class="dim" style="font-size:.76rem">${esc(x.bTeam)}</div>`
        },
        {k: 'b', l: 'Balls', num: 1, v: x => x.balls}, {
            k: 'r',
            l: 'Runs',
            num: 1,
            v: x => x.runs,
            f: x => `<b>${x.runs}</b>`
        }, {k: 'o', l: 'Outs', num: 1, v: x => x.outs},
        {
            k: 'avg',
            l: 'Avg',
            num: 1,
            v: x => (x.outs ? x.runs / x.outs : null),
            f: x => n2(x.outs ? x.runs / x.outs : null)
        },
        {
            k: 'sr',
            l: 'SR',
            num: 1,
            v: x => (x.balls ? x.runs / x.balls * 100 : null),
            f: x => n1(x.balls ? x.runs / x.balls * 100 : null)
        },
        {k: 'dot', l: 'Dots', num: 1, v: x => x.dots}, {k: '4', l: '4s', num: 1, v: x => x.f4}, {
            k: '6',
            l: '6s',
            num: 1,
            v: x => x.f6
        },
    ];
    const lbl = x => ({...x, label: `${x.batter} v ${x.bowler}`});
    return `${M.length ? '' : '<p class="hint">Match-ups come from matches scored ball by ball in Crease.</p>'}
  <div class="grid-2" style="align-items:start">
    ${board('Bunnies: most times out to one bowler', M.filter(x => x.outs >= 2).sort((a, b) => b.outs - a.outs || a.runs - b.runs).map(lbl), x => x.outs, x => `${x.runs} off ${x.balls}`)}
    ${board('Most runs off one bowler', M.slice().sort((a, b) => b.runs - a.runs).map(lbl), x => x.runs, x => `${x.balls} balls · out ${x.outs}`)}
    ${board('Most dominant (SR, 24+ balls)', M.filter(x => x.balls >= 24).sort((a, b) => b.runs / b.balls - a.runs / a.balls).map(lbl), x => n1(x.runs / x.balls * 100), x => `${x.runs} off ${x.balls}`)}
    ${board('Tightest (dot %, 24+ balls)', M.filter(x => x.balls >= 24).sort((a, b) => b.dots / b.balls - a.dots / a.balls).map(lbl), x => `${n1(x.dots / x.balls * 100)}%`, x => `${x.runs} off ${x.balls}`)}
  </div>
  <div class="card"><h3 class="ss-h">Every match-up</h3>${table('mu', M, cols, v, {
        k: 'b',
        dir: 'desc'
    }, {limit: 30})}</div>`;
}

function teamsTab(S, v, c) {
    const tCols = [
        {k: 'team', l: 'Team', v: x => x.team}, {k: 'g', l: 'Match', v: x => x.gi, f: x => esc(x.g)}, {
            k: 'n',
            l: 'Inn',
            num: 1,
            v: x => x.n + 1
        },
        {
            k: 'r',
            l: 'Score',
            num: 1,
            v: x => x.runs,
            f: x => `<b>${x.runs}${x.allout ? '' : `/${x.wkts}${x.dec ? 'd' : ''}`}</b>`
        },
        {k: 'o', l: 'Overs', num: 1, v: x => x.balls, f: x => ovs(x.balls)}, {
            k: 'rr',
            l: 'RR',
            num: 1,
            v: x => x.rr,
            f: x => n2(x.rr)
        }, {k: 'ex', l: 'Extras', num: 1, v: x => x.ex},
        {k: 'opp', l: 'Against', v: x => x.opp},
    ];
    const inn = c.test ? 4 : 2;
    return `<div class="grid-2" style="align-items:start">
    ${board('Highest totals', S.totals.slice().sort((a, b) => b.runs - a.runs).map(x => ({
        ...x,
        label: x.team
    })), x => `${x.runs}${x.allout ? '' : `/${x.wkts}${x.dec ? 'd' : ''}`}`, x => `v ${esc(x.opp)} · ${ovs(x.balls)} ov · ${esc(x.g)}`)}
    ${board('Lowest all-out totals', S.totals.filter(x => x.allout).sort((a, b) => a.runs - b.runs).map(x => ({
        ...x,
        label: x.team
    })), x => x.runs, x => `v ${esc(x.opp)} · ${ovs(x.balls)} ov · ${esc(x.g)}`)}
    <div class="card ss-board"><h3 class="ss-h">Average score by innings</h3><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Team</th>${Array.from({length: inn}, (_, k) => `<th class="num">${ORD[k]}</th>`).join('')}</tr></thead><tbody>
      ${S.teams.map(t => `<tr><td>${esc(t.team)}</td>${Array.from({length: inn}, (_, k) => {
        const b = t.byInn[k];
        return `<td class="num">${b ? `${n1(b.runs / b.inns)}<div class="dim" style="font-size:.74rem">${plural(b.inns, 'inn', 'inns')}</div>` : '—'}</td>`;
    }).join('')}</tr>`).join('')}
      <tr class="total"><td>${S.teams.length > 2 ? 'All' : 'Both'}</td>${Array.from({length: inn}, (_, k) => {
        const r = S.totals.filter(x => x.n === k);
        return `<td class="num">${r.length ? n1(r.reduce((s, x) => s + x.runs, 0) / r.length) : '—'}</td>`;
    }).join('')}</tr></tbody></table></div><p class="hint" style="margin:8px 0 0;font-size:.76rem">Innings of the match: 1st, 2nd and so on.</p></div>
    <div class="card ss-board"><h3 class="ss-h">Discipline</h3><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Team (bowling)</th><th class="num">Extras given</th><th class="num">Wides</th><th class="num">No-balls</th></tr></thead><tbody>
      ${S.teams.map(t => `<tr><td>${esc(t.team)}</td><td class="num"><b>${t.exAgainst}</b></td><td class="num">${t.wdA}</td><td class="num">${t.nbA}</td></tr>`).join('')}</tbody></table></div></div>
  </div>
  <div class="card"><h3 class="ss-h">Every innings</h3>${table('tot', S.totals, tCols, v, {k: 'g', dir: 'asc'})}</div>`;
}

function matchesTab(S) {
    if (!S.matches.length) return '<p class="hint">No scored matches yet.</p>';
    return S.matches.map(g => `<div class="card"><h3 class="ss-h" style="margin-bottom:2px">${esc(g.label)}${g.venue ? ` <span class="dim" style="font-weight:500">· ${esc(g.venue)}</span>` : ''}</h3>
    <p style="margin:0 0 4px;font-weight:700">${esc(g.result || 'No result yet')}</p>
    ${g.pom ? `<p class="hint" style="margin:0 0 10px">Player of the Match: <b>${esc(g.pom)}</b> (${esc(g.pomTeam)})</p>` : ''}
    <div class="grid-2" style="align-items:start;gap:10px">${g.inns.map(i => {
        const bat = i.bat.slice().sort((a, b) => b.r - a.r).slice(0, 3),
            bowl = i.bowl.slice().sort((a, b) => b.w - a.w || a.r - b.r).slice(0, 3);
        return `<div style="border:1px solid var(--line);border-radius:10px;padding:10px 12px"><div style="display:flex;justify-content:space-between;gap:8px"><b>${esc(i.team)} · ${ORD[i.n]} inns</b><b>${i.runs}${i.allout ? '' : `/${i.wkts}${i.dec ? 'd' : ''}`} <span class="dim" style="font-weight:500">(${ovs(i.balls)})</span></b></div>
        <div class="hint" style="margin:6px 0 0;font-size:.8rem">${bat.map(b => `${esc(b.name)} ${b.r}${b.out ? '' : '*'} (${b.b})`).join(' · ') || '—'}</div>
        <div class="hint" style="margin:2px 0 0;font-size:.8rem">${bowl.filter(b => b.w).map(b => `${esc(b.name)} ${b.w}/${b.r}`).join(' · ') || ''}</div></div>`;
    }).join('')}</div></div>`).join('');
}

/* ---------- One player's whole series ---------- */
function playerModal(k) {
    const c = current;
    if (!c) return;
    const x = c.S.players.find(p => p.key === k);
    if (!x) return;
    const outs = Object.entries(x.outHow).sort((a, b) => b[1] - a[1]);
    const byB = Object.entries(x.outBy).sort((a, b) => b[1] - a[1]).slice(0, 5);
    const vsB = c.S.mu.filter(m => same(m.batter, x.name) && m.team === x.team).sort((a, b) => b.balls - a.balls).slice(0, 8);
    const vsT = c.S.mu.filter(m => same(m.bowler, x.name) && m.bTeam === x.team).sort((a, b) => b.balls - a.balls).slice(0, 8);
    const sec = (t, h) => `<div class="modal-block"><p class="modal-sub">${t}</p>${h}</div>`;
    const tbl = (head, rows) => `<div class="tbl-wrap" style="margin-top:4px"><table class="tbl"><thead><tr>${head.map(h => `<th${/^(R|B|4s|6s|SR|O|M|W|Econ|Balls|Runs|Outs|Dots)$/.test(h) ? ' class="num"' : ''}>${h}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
    const kp = [];
    if (x.inns) kp.push(kpi('Runs', x.runs, `avg ${n2(bAvg(x))} · SR ${n1(bSR(x))}`), kpi('Best', hsTxt(x), `${x.n100}×100 · ${x.n50}×50`));
    if (x.bb) kp.push(kpi('Wickets', x.bw, `avg ${n2(wAvg(x))} · econ ${n2(wEco(x))}`), kpi('Best bowling', fig(x.bbi), c.test && x.bbm ? `match ${fig(x.bbm)}` : ''));
    if (x.ct + x.st + x.ro) kp.push(kpi('Dismissals', x.ct + x.st + x.ro, `${x.ct} ct${x.st ? ` · ${x.st} st` : ''}${x.ro ? ` · ${x.ro} ro` : ''}`));
    if (x.pom) kp.push(kpi('Player of the Match', x.pom));
    const shots = x.shots.length ? (() => {
        try {
            return sec(`Where his runs went (${x.shots.length} scoring shots)`, `<div style="max-width:300px;margin:auto">${fieldSVG(x.shots)}</div>`);
        } catch {
            return '';
        }
    })() : '';
    const body = openModal(`${x.name} · ${x.team}`, `
    <div class="kpis" style="margin-bottom:12px">${kp.join('')}</div>
    ${x.list.length ? sec('Batting, innings by innings', tbl(['Match', 'Inn', 'Pos', 'R', 'B', '4s', '6s', 'SR', 'How out'], x.list.map(e => `<tr><td>${esc(e.g)}</td><td>${ORD[e.n]}</td><td>${e.pos}</td><td class="num"><b>${e.r}${e.out ? '' : '*'}</b></td><td class="num">${e.b}</td><td class="num">${e.f4}</td><td class="num">${e.f6}</td><td class="num">${n1(e.b ? e.r / e.b * 100 : null)}</td><td class="dim" style="white-space:normal">${esc(e.how)}</td></tr>`))) : ''}
    ${outs.length ? sec('How he got out', `<p style="margin:0">${outs.map(([h, n]) => `${esc(howLabel(h))} ${n}`).join(' · ')}${byB.length ? `<br><span class="hint">Most often by: ${byB.map(([b, n]) => `${esc(b)} ×${n}`).join(', ')}</span>` : ''}</p>`) : ''}
    ${vsB.length ? sec('Against each bowler', tbl(['Bowler', 'Balls', 'Runs', 'Outs', 'SR', 'Dots'], vsB.map(m => `<tr><td>${esc(m.bowler)}</td><td class="num">${m.balls}</td><td class="num"><b>${m.runs}</b></td><td class="num">${m.outs}</td><td class="num">${n1(m.balls ? m.runs / m.balls * 100 : null)}</td><td class="num">${m.dots}</td></tr>`))) : ''}
    ${shots}
    ${x.slist.length ? sec('Bowling, innings by innings', tbl(['Match', 'Inn', 'O', 'M', 'R', 'W', 'Econ', 'Dots'], x.slist.map(s => `<tr><td>${esc(s.g)}</td><td>${ORD[s.n]}</td><td class="num">${ovs(s.balls)}</td><td class="num">${s.mdn}</td><td class="num">${s.r}</td><td class="num"><b>${s.w}</b></td><td class="num">${n2(s.econ)}</td><td class="num">${s.dots}</td></tr>`))) : ''}
    ${Object.keys(x.wHow).length ? sec('How he took his wickets', `<p style="margin:0">${Object.entries(x.wHow).sort((a, b) => b[1] - a[1]).map(([h, n]) => `${esc(howLabel(h))} ${n}`).join(' · ')}<br><span class="hint">Victims: ${Object.entries(x.victims).sort((a, b) => b[1] - a[1]).map(([b, n]) => `${esc(b)}${n > 1 ? ` ×${n}` : ''}`).join(', ')}</span></p>`) : ''}
    ${vsT.length ? sec('Against each batter', tbl(['Batter', 'Balls', 'Runs', 'Outs', 'SR', 'Dots'], vsT.map(m => `<tr><td>${esc(m.batter)}</td><td class="num">${m.balls}</td><td class="num"><b>${m.runs}</b></td><td class="num">${m.outs}</td><td class="num">${n1(m.balls ? m.runs / m.balls * 100 : null)}</td><td class="num">${m.dots}</td></tr>`))) : ''}
    <div class="modal-actions"><button type="button" class="btn" data-x="close">Close</button></div>`, {wide: true});
    body.addEventListener('click', e => {
        if (e.target.closest('[data-x]')) closeModal();
    });
}

/* ---------- Events ---------- */
document.addEventListener('change', e => {
    if (e.target.id !== 'ss-team' || !current) return;
    viewOf(current.id).team = e.target.value;
    rerender();
});
document.addEventListener('click', e => {
    const t = e.target.closest?.('[data-ss-tab],[data-ss-sort],[data-ss-team],[data-ss-all],[data-ss-pl]');
    if (!t || !current) return;
    const v = viewOf(current.id);
    if (t.dataset.ssPl) {
        playerModal(t.dataset.ssPl);
        return;
    }
    if (t.dataset.ssTab) v.tab = t.dataset.ssTab;
    else if (t.dataset.ssTeam != null) v.team = t.dataset.ssTeam;
    else if (t.dataset.ssAll) v.all[t.dataset.ssAll] = !v.all[t.dataset.ssAll];
    else if (t.dataset.ssSort) {
        const [id, k] = t.dataset.ssSort.split(':');
        const s = v.sort[id];
        v.sort[id] = s && s.k === k ? {k, dir: s.dir === 'asc' ? 'desc' : 'asc'} : {
            k,
            dir: k === 'name' || k === 'bat' || k === 'bw' || k === 'team' || k === 'opp' ? 'asc' : 'desc'
        };
    }
    rerender();
});

let cssDone = false;

function injectCSS() {
    if (cssDone || typeof document === 'undefined') return;
    cssDone = true;
    const s = document.createElement('style');
    s.textContent = `
.ss-tabs { display: flex; gap: 4px; overflow-x: auto; padding: 3px; margin: 0 0 12px; background: var(--input); border: 1px solid var(--line); border-radius: 12px; scrollbar-width: none; }
.ss-tabs::-webkit-scrollbar { display: none; }
.ss-tabs button { flex: 0 0 auto; border: 0; background: none; padding: 8px 14px; border-radius: 9px; font-weight: 600; font-size: .88rem; color: var(--muted); }
.ss-tabs button[aria-selected="true"] { background: var(--raise); color: var(--fg); }
.ss-h { font: 700 1rem/1.2 var(--f-display); letter-spacing: .02em; margin: 0 0 10px; }
.ss-board { margin: 0; }
.ss-body .grid-2 { margin-top: 14px; gap: 14px; }
.ss-body > .card + .card { margin-top: 14px; }
.ss-pl { all: unset; cursor: pointer; font-weight: 600; text-decoration: underline dotted; text-underline-offset: 3px; }
.ss-pl:hover, .ss-pl:focus-visible { color: var(--accent); }
.ss-sort { all: unset; cursor: pointer; white-space: nowrap; }
.ss-sort.on { color: var(--fg); }
.ss-tbl .tbl td, .ss-tbl .tbl th { padding: 7px 8px; }
.ss-tbl { max-height: 70vh; overflow: auto; }
.ss-tbl thead th { position: sticky; top: 0; background: var(--surface); z-index: 1; }`;
    document.head.appendChild(s);
}