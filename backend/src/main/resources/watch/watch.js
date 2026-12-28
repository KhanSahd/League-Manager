'use strict';
const byId = id => document.getElementById(id);
const tabs = [...document.querySelectorAll('nav button')];
const season = byId('season');
const content = byId('content');
const notice = byId('notice');
const refresh = byId('refresh');
let page, request, view = 0;
const group = byId('group');
group.onchange = render;

function options() {
    const selected = group.value;
    group.replaceChildren(new Option('All teams',''));
    for (const g of page.groups ?? []) group.add(new Option(g.label,g.label));
    group.hidden = !page.groups?.length;
    if (page.groups?.some(g => g.label === selected)) group.value = selected;
}

function node(tag, text, className) {
    const el = document.createElement(tag);
    if (text != null) el.textContent = text;
    if (className) el.className = className;
    return el;
}

function fixture(game, time) {
    const card = node('article');
    const meta = node('div', null, 'meta');
    meta.append(node('time', time), node('span', game.status, 'status'));
    card.append(meta);
    for (const side of ['home','away']) {
        const name = game[side];
        const score = game[side + 'Score'];
        const other = side === 'home' ? game.awayScore : game.homeScore;
        const row = node('div', null, score > other ? 'side winner' : 'side');
        const mark = node('i', Array.from(name.trim()).slice(0,2).join('').toUpperCase());
        mark.setAttribute('aria-hidden','true');
        row.append(mark,node('span',name));
        if (game.status === 'FINAL') row.append(node('b',score));
        card.append(row);
    }
    const detail = node('div', null, 'details');
    const pin = document.createElementNS('http://www.w3.org/2000/svg','svg');
    pin.setAttribute('width','16');
    pin.setAttribute('height','20');
    pin.setAttribute('aria-hidden','true');
    const path = document.createElementNS(pin.namespaceURI,'path');
    path.setAttribute('d','M8 18Q1 12 1 8a7 7 0 1 1 14 0Q15 12 8 18ZM8 5a3 3 0 1 1 0 6a3 3 0 1 1 0-6');
    path.setAttribute('fill-rule','evenodd');
    path.setAttribute('fill','currentColor');
    pin.append(path);
    detail.append(pin,node('span',game.venue));
    card.append(detail);
    return card;
}

function standings(filter) {
    if (!page.standings.length) return content.append(node('p','No teams entered yet.','empty'));
    const table = node('table');
    table.setAttribute('aria-label','Season standings');
    const head = table.createTHead().insertRow();
    for (const title of ['#','Team','W','L','Diff']) head.append(node('th', title));
    const body = table.createTBody();
    const teams = filter ? filter.rows.map(i => page.standings[i]) : page.standings;
    let previous, rank;
    for (const [index,team] of teams.entries()) {
        if (previous !== team.rank) rank = team.rank == null ? null : index + 1;
        previous = team.rank;
        const row = body.insertRow();
        for (const value of [rank ?? '—',team.name,team.wins,team.losses,
                (team.differential > 0 ? '+' : '') + team.differential]) row.append(node('td',value));
    }
    content.append(table);
    if (filter) content.append(node('footer','Ranked by full season record, including crossover games.'));
}

function render() {
    tabs.forEach((button,i) => button.setAttribute('aria-pressed', String(i === view)));
    content.replaceChildren();
    document.querySelector('footer').hidden = view === 2;
    const filter = page.groups?.find(g => g.label === group.value);
    if (view === 2) return standings(filter);
    const games = (filter ? filter.games.map(i => page.games[i]) : page.games).filter(g => (g.status === 'FINAL') === (view === 1));
    if (!games.length) return content.append(node('p',view ? 'No final scores yet.' : 'No games scheduled.','empty'));
    if (view) games.reverse();
    let previous;
    for (const game of games) {
        const date = new Date(game.startsAt);
        const timeZone = game.timeZone;
        const day = date.toLocaleDateString('en-US',{timeZone,weekday:'short',month:'short',day:'numeric',year:'numeric'});
        if (day !== previous) content.append(node('h2',day));
        previous = day;
        const time = date.toLocaleTimeString('en-US',{timeZone,hour:'numeric',minute:'2-digit',timeZoneName:'short'});
        content.append(fixture(game,time));
    }
}

function clearPage() {
    group.replaceChildren();
    page = undefined;
    season.hidden = true;
    content.replaceChildren();
    for (const id of ['summary','label']) byId(id).textContent = '';
    document.querySelector('h1').textContent = '';
}

async function load() {
    request?.abort();
    const controller = new AbortController();
    request = controller;
    const key = location.hash.slice(1);
    const unavailable = 'This link is unavailable. Ask the league for a current link.';
    if (!page) notice.textContent = 'Loading season…';
    refresh.disabled = true;
    const timeout = setTimeout(() => controller.abort(),15000);
    try {
        if (!key) { clearPage(); notice.textContent = unavailable; return; }
        const response = await fetch('watch',{method:'POST',cache:'no-store',credentials:'omit',
            signal:controller.signal,headers:{'Content-Type':'application/json'},body:JSON.stringify({key})});
        if (controller !== request) return;
        if (response.status === 404) { clearPage(); notice.textContent = unavailable; return; }
        if (!response.ok) throw Error();
        const data = await response.json();
        if (controller !== request) return;
        page = data;
        options();
        byId('label').textContent = page.season;
        document.querySelector('h1').textContent = page.league;
        const count = page.standings.length;
        const finals = page.games.filter(g => g.status === 'FINAL').length;
        byId('summary').textContent = count + (count === 1 ? ' team' : ' teams') + '  ·  ' +
            finals + (finals === 1 ? ' game played' : ' games played');
        render();
        notice.textContent = '';
        season.hidden = false;
    } catch {
        if (controller === request) {
            clearPage();
            notice.textContent = 'Couldn’t load the season. Check your connection and refresh.';
        }
    } finally {
        clearTimeout(timeout);
        if (controller === request) refresh.disabled = false;
    }
}
tabs.forEach((button,index) => button.onclick = () => { view = index; render(); });
refresh.onclick = load;
window.onhashchange = () => { clearPage(); view = 0; load(); };
document.addEventListener('visibilitychange',() => {
    if (document.hidden) { request?.abort(); request = undefined; clearPage(); }
    else load();
});
setInterval(() => { if (page && !document.hidden && !refresh.disabled) load(); },60000);
load();
