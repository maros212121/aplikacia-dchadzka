function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, znak => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[znak]));
}

function formatCas(ms) {
  return new Date(ms).toLocaleTimeString('sk-SK', { hour: '2-digit', minute: '2-digit' });
}

function formatDatum(ms) {
  return new Date(ms).toLocaleDateString('sk-SK');
}

function formatInputDatum(ms) {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function formatInputCas(ms) {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function formatTrvanie(ms) {
  const sekundy = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(sekundy / 3600);
  const m = Math.floor((sekundy % 3600) / 60);
  const s = sekundy % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function formatHodiny(ms) {
  return (Math.max(0, ms) / 3600000).toFixed(2).replace('.', ',') + ' h';
}

function zobrazOznam(sprava) {
  const el = document.getElementById('toast');
  el.textContent = sprava;
  el.classList.remove('hidden');
  clearTimeout(window._casovacOznamu);
  window._casovacOznamu = setTimeout(() => el.classList.add('hidden'), 3200);
}

function zobrazChybuPrihlasenia(sprava) {
  const el = document.getElementById('loginError');
  if (!el) return;
  if (!sprava) {
    el.textContent = '';
    el.classList.add('hidden');
    return;
  }
  el.textContent = sprava;
  el.classList.remove('hidden');
}

function vykresliHodiny(stav, ziskajAktivnuPrestavku) {
  const teraz = Date.now();
  const datum = new Date(teraz);
  document.getElementById('liveClock').textContent = datum.toLocaleTimeString('sk-SK');
  document.getElementById('currentDate').textContent = datum.toLocaleDateString('sk-SK', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
  });

  if (stav && stav.activeSession) {
    const s = stav.activeSession;
    const prestavkaMs = ziskajAktivnuPrestavku(teraz);
    document.getElementById('sessionTimer').textContent = formatTrvanie((teraz - s.startMs) - prestavkaMs);
    document.getElementById('metaBreak').textContent = Math.floor(prestavkaMs / 60000) + ' min';
  }
}

function vykresliStavby(stav) {
  const vyberStart = document.getElementById('projectSelect');
  const vyberManual = document.getElementById('manualProject');
  const vyberFilter = document.getElementById('filterProject');
  const zoznam = document.getElementById('projectsList');

  const optionsHtml = stav.projects.map(p => `<option value="${escapeHtml(p)}">${escapeHtml(p)}</option>`).join('');
  vyberStart.innerHTML = optionsHtml;
  if (vyberManual) {
    const prevManual = vyberManual.value;
    vyberManual.innerHTML = optionsHtml;
    if (prevManual && stav.projects.includes(prevManual)) vyberManual.value = prevManual;
  }
  const predchadzajuciFilter = vyberFilter.value;
  vyberFilter.innerHTML = '<option value="">Všetky stavby</option>' + optionsHtml;
  vyberFilter.value = predchadzajuciFilter;

  zoznam.innerHTML = stav.projects.map((p, index) => `
    <li class="py-3 flex items-center justify-between gap-3">
      <span class="font-medium text-sm">${escapeHtml(p)}</span>
      <button onclick="odstranStavbu(${index})" class="text-xs text-rose-600 hover:underline">Odstrániť</button>
    </li>
  `).join('');
}

function vykresliZamestnancov(stav, aktivnyUserId) {
  const zoznam = document.getElementById('employeesList');
  if (!zoznam) return;
  zoznam.innerHTML = stav.users.map(u => `
    <li class="py-3 flex items-center justify-between gap-3">
      <div>
        <span class="font-semibold text-sm">${escapeHtml(u.name)}</span>
        <span class="ml-2 px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-xs font-mono">${escapeHtml(u.id)}</span>
        ${u.id === aktivnyUserId ? '<span class="ml-2 text-xs text-emerald-600 font-semibold">(prihlásený)</span>' : ''}
      </div>
      ${u.id !== 'ADMIN'
        ? `<button onclick="odstranZamestnanca('${escapeHtml(u.id)}')" class="text-xs text-rose-600 hover:underline">Odstrániť</button>`
        : '<span class="text-xs text-slate-400">Predvolený</span>'}
    </li>
  `).join('');
}

function vykresliZmenu(stav, ziskajAktivnuPrestavku) {
  const s = stav.activeSession;
  const odznak = document.getElementById('statusBadge');
  const vyberWrap = document.getElementById('startProjectWrap');
  const btnIn = document.getElementById('btnClockIn');
  const btnOut = document.getElementById('btnClockOut');
  const btnBreak = document.getElementById('btnBreak');
  const btnSwitch = document.getElementById('btnSwitchSite');
  const box = document.getElementById('activeSessionBox');

  if (!s) {
    odznak.textContent = 'Neprítomný';
    odznak.className = 'px-3 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300';
    vyberWrap.classList.remove('hidden');
    btnIn.classList.remove('hidden');
    btnOut.classList.add('hidden');
    btnBreak.classList.add('hidden');
    btnSwitch.classList.add('hidden');
    box.classList.add('opacity-60');
    document.getElementById('activeProjectLabel').textContent = '—';
    document.getElementById('sessionTimer').textContent = '00:00:00';
    document.getElementById('metaStart').textContent = '—';
    document.getElementById('metaBreak').textContent = '0 min';
  } else {
    const naPrestavke = Boolean(s.breakStartMs);
    odznak.textContent = naPrestavke ? 'Na prestávke' : 'V práci';
    odznak.className = naPrestavke
      ? 'px-3 py-1 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'
      : 'px-3 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300';
    vyberWrap.classList.add('hidden');
    btnIn.classList.add('hidden');
    btnOut.classList.remove('hidden');
    btnBreak.classList.remove('hidden');
    btnSwitch.classList.remove('hidden');
    box.classList.remove('opacity-60');
    btnBreak.textContent = naPrestavke ? '▶ Pokračovať v práci' : '☕ Začať prestávku';
    document.getElementById('activeProjectLabel').textContent = s.project;
    document.getElementById('metaStart').textContent = formatCas(s.startMs);
  }
  vykresliHodiny(stav, ziskajAktivnuPrestavku);
}

function vykresliStatistiky(stav, vypocitajCistyCas) {
  const teraz = new Date();
  const dnesKluck = teraz.toISOString().slice(0, 10);
  const mesiacKluck = teraz.toISOString().slice(0, 7);

  let dnesMs = 0, dnesPocet = 0, mesiacMs = 0, mesiacPocet = 0;
  for (const r of stav.records) {
    const kluckDna = new Date(r.startMs).toISOString().slice(0, 10);
    const cisty = vypocitajCistyCas(r);
    if (kluckDna === dnesKluck) { dnesMs += cisty; dnesPocet++; }
    if (kluckDna.slice(0, 7) === mesiacKluck) { mesiacMs += cisty; mesiacPocet++; }
  }
  document.getElementById('statToday').textContent = formatHodiny(dnesMs);
  document.getElementById('statTodayCount').textContent = dnesPocet;
  document.getElementById('statMonth').textContent = formatHodiny(mesiacMs);
  document.getElementById('statMonthCount').textContent = mesiacPocet;
}

function vykresliHistoriu(stav, vypocitajCistyCas) {
  const filterMesiac = document.getElementById('filterMonth').value;
  const filterStavba = document.getElementById('filterProject').value;
  const telo = document.getElementById('historyBody');

  const filtrovane = stav.records
    .filter(r => {
      const mesiac = new Date(r.startMs).toISOString().slice(0, 7);
      if (filterMesiac && mesiac !== filterMesiac) return false;
      if (filterStavba && r.project !== filterStavba) return false;
      return true;
    })
    .sort((a, b) => b.startMs - a.startMs);

  let spoluMs = 0;
  telo.innerHTML = filtrovane.length
    ? filtrovane.map(r => {
        const cisty = vypocitajCistyCas(r);
        spoluMs += cisty;
        return `
          <tr class="hover:bg-slate-50 dark:hover:bg-slate-800/40">
            <td class="px-4 py-3 whitespace-nowrap">${formatDatum(r.startMs)}</td>
            <td class="px-4 py-3 font-medium">${escapeHtml(r.project)}</td>
            <td class="px-4 py-3 whitespace-nowrap tabular-nums">${formatCas(r.startMs)} – ${formatCas(r.endMs)}</td>
            <td class="px-4 py-3 whitespace-nowrap tabular-nums">${Math.floor((r.breakMs || 0) / 60000)} min</td>
            <td class="px-4 py-3 text-right font-bold tabular-nums">${formatHodiny(cisty)}</td>
            <td class="px-4 py-3 text-right whitespace-nowrap space-x-2">
              <button onclick="otvorUpravuZaznamu('${r.id}')" class="text-xs text-brand-600 dark:text-brand-400 font-semibold hover:underline">Upraviť</button>
              <button onclick="zmazZaznam('${r.id}')" class="text-xs text-rose-600 hover:underline">Zmazať</button>
            </td>
          </tr>
        `;
      }).join('')
    : '<tr><td colspan="6" class="px-4 py-8 text-center text-slate-500">Zatiaľ žiadne záznamy pre vybraný filter.</td></tr>';

  document.getElementById('filteredTotal').textContent = formatHodiny(spoluMs);
}