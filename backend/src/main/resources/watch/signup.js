'use strict';
const button = document.getElementById('open');
const key = location.hash.slice(1);
if (/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(key)) {
    button.disabled = false;
    button.onclick = () => { location.href = 'leaguemanager://signup/' + key; };
} else {
    document.getElementById('notice').textContent = 'Ask your commissioner for a complete registration link.';
}
window.onhashchange = () => location.reload();
