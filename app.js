let stav = nacitajStav();
let prihlasenyUserId = nacitajPrihlasenehoPouzivatela();

function ziskajPouzivatela() {
  return stav.users.find(u => String(u.id) === String(prihlasenyUserId)) || null;
}

function ziskajProfil() {
  if (!prihlasenyUserId) return null;
  if (!stav.profiles[prihlasenyUserId]) {
    stav.profiles[prihlasenyUserId] = { records: [], activeSession: null };
  }
  return stav.profiles[prihlasenyUserId];
}

function vypocitajCistyCas(zaznam) {
  return Math.max(0, (zaznam.endMs - zaznam.startMs) - (zaznam.breakMs || 0));
}

function ziskajAktivnuPrestavku(teraz) {
  const s = ziskajProfil()?.activeSession;
  if (!s) return 0;
  return (s.breakMs || 0) + (s.breakStartMs ? (teraz - s.breakStartMs) : 0);
}

function spojDatumACas(datumStr, casStr) {
  const [rok, mesiac, den] = datumStr.split('-').map(Number);
  const [hodiny, minuty] = casStr.split(':').map(Number);
  return new Date(rok, mesiac - 1, den, hodiny, minuty, 0, 0).getTime();
}

function aktualizujViditelnostAuth() {
  const user = ziskajPouzivatela();
  const loginScreen = document.getElementById('loginScreen');
  const mainNav = document.getElementById('mainNav');
  const mainContent = document.querySelector('main');
  const btnLogout = document.getElementById('btnLogout');
  const userLabel = document.getElementById('currentUserLabel');

  if (user) {
    loginScreen.classList.add('hidden');
    mainNav.classList.remove('hidden');
    mainContent.classList.remove('hidden');
    btnLogout.classList.remove('hidden');
    userLabel.textContent = `${user.name} (${user.id})`;
  } else {
    loginScreen.classList.remove('hidden');
    mainNav.classList.add('hidden');
    mainContent.classList.add('hidden');
    btnLogout.classList.add('hidden');
    userLabel.textContent = 'Neprihlásený';
  }
}

function prekresliVsetko() {
  aktualizujViditelnostAuth();
  const profil = ziskajProfil();
  if (!profil) return;

  const pohlad = {
    projects: stav.projects,
    records: profil.records,
    activeSession: profil.activeSession
  };

  vykresliStavby(pohlad);
  vykresliZmenu(pohlad, ziskajAktivnuPrestavku);
  vykresliStatistiky(pohlad, vypocitajCistyCas);
  vykresliHistoriu(pohlad, vypocitajCistyCas);
  vykresliZamestnancov(stav, prihlasenyUserId);
}

// Prihlásenie a obnova
document.getElementById('toggleLoginPass').addEventListener('click', () => {
  const inp = document.getElementById('loginPassword');
  inp.type = inp.type === 'password' ? 'text' : 'password';
});

document.getElementById('btnResetAuth').addEventListener('click', () => {
  stav = obnovPredvolenyAdmin();
  document.getElementById('loginIdentifier').value = 'Maros';
  document.getElementById('loginPassword').value = '1234';
  zobrazChybuPrihlasenia('');
  zobrazOznam('Účet ADMIN (1234) bol obnovený.');
});

document.getElementById('loginForm').addEventListener('submit', e => {
  e.preventDefault();
  const ident = document.getElementById('loginIdentifier').value.trim().toLowerCase();
  const heslo = document.getElementById('loginPassword').value.trim();
  const hash = zahashujHeslo(heslo);

  const user = stav.users.find(
    u => String(u.id).trim().toLowerCase() === ident || String(u.name).trim().toLowerCase() === ident
  );

  if (!user || user.passwordHash !== hash) {
    zobrazChybuPrihlasenia('Nesprávne meno/ID kód alebo heslo. Skúste ADMIN a 1234 alebo kliknite na Obnoviť ADMIN.');
    return;
  }

  zobrazChybuPrihlasenia('');
  prihlasenyUserId = user.id;
  ulozPrihlasenehoPouzivatela(user.id);
  document.getElementById('loginPassword').value = '';
  prekresliVsetko();
  zobrazOznam(`Vitajte, ${user.name}!`);
});

document.getElementById('btnLogout').addEventListener('click', () => {
  prihlasenyUserId = null;
  ulozPrihlasenehoPouzivatela(null);
  prekresliVsetko();
  zobrazOznam('Boli ste odhlásený.');
});

// Globálne akcie
window.odstranStavbu = function(index) {
  if (stav.projects.length <= 1) return zobrazOznam('Musí zostať aspoň jedna stavba.');
  const nazov = stav.projects[index];
  const profil = ziskajProfil();
  if (profil?.activeSession && profil.activeSession.project === nazov) {
    return zobrazOznam('Nemožno vymazať práve aktívnu stavbu.');
  }
  stav.projects.splice(index, 1);
  ulozStav(stav);
  prekresliVsetko();
  zobrazOznam('Stavba bola odstránená.');
};

window.zmazZaznam = function(id) {
  const profil = ziskajProfil();
  if (!profil) return;
  profil.records = profil.records.filter(r => r.id !== id);
  ulozStav(stav);
  prekresliVsetko();
  zobrazOznam('Záznam bol odstránený.');
};

window.odstranZamestnanca = function(id) {
  if (id === 'ADMIN' || id === prihlasenyUserId) return zobrazOznam('Tento účet teraz nemožno odstrániť.');
  stav.users = stav.users.filter(u => u.id !== id);
  delete stav.profiles[id];
  ulozStav(stav);
  vykresliZamestnancov(stav, prihlasenyUserId);
  zobrazOznam('Zamestnanec bol odstránený.');
};

// Úprava záznamu
const modalUpravy = document.getElementById('editRecordModal');
window.otvorUpravuZaznamu = function(id) {
  const profil = ziskajProfil();
  if (!profil) return;
  const zaznam = profil.records.find(r => r.id === id);
  if (!zaznam) return;

  const editSelect = document.getElementById('editProject');
  const stavby = stav.projects.includes(zaznam.project) ? stav.projects : [zaznam.project, ...stav.projects];
  editSelect.innerHTML = stavby.map(p => `<option value="${escapeHtml(p)}">${escapeHtml(p)}</option>`).join('');

  document.getElementById('editRecordId').value = zaznam.id;
  document.getElementById('editDate').value = formatInputDatum(zaznam.startMs);
  editSelect.value = zaznam.project;
  document.getElementById('editStart').value = formatInputCas(zaznam.startMs);
  document.getElementById('editEnd').value = formatInputCas(zaznam.endMs);
  document.getElementById('editBreak').value = Math.floor((zaznam.breakMs || 0) / 60000);
  modalUpravy.classList.remove('hidden');
};

const zatvorModalUpravy = () => modalUpravy.classList.add('hidden');
document.getElementById('btnCloseEditModal').addEventListener('click', zatvorModalUpravy);
document.getElementById('btnCancelEdit').addEventListener('click', zatvorModalUpravy);

document.getElementById('editRecordForm').addEventListener('submit', e => {
  e.preventDefault();
  const profil = ziskajProfil();
  if (!profil) return;
  const id = document.getElementById('editRecordId').value;
  const datumStr = document.getElementById('editDate').value;
  const novaStavba = document.getElementById('editProject').value;
  const startMs = spojDatumACas(datumStr, document.getElementById('editStart').value);
  const endMs = spojDatumACas(datumStr, document.getElementById('editEnd').value);
  const pauzaMin = Math.max(0, Number(document.getElementById('editBreak').value || 0));

  if (endMs <= startMs) return zobrazOznam('Čas odchodu musí byť neskôr ako čas príchodu.');
  const zaznam = profil.records.find(r => r.id === id);
  if (!zaznam) return;

  zaznam.project = novaStavba;
  zaznam.startMs = startMs;
  zaznam.endMs = endMs;
  zaznam.breakMs = pauzaMin * 60000;

  ulozStav(stav);
  zatvorModalUpravy();
  prekresliVsetko();
  zobrazOznam('Záznam a stavba boli aktualizované.');
});

// Manuálne pridanie záznamu
const manualDateInput = document.getElementById('manualDate');
manualDateInput.value = formatInputDatum(Date.now());

document.getElementById('addRecordForm').addEventListener('submit', e => {
  e.preventDefault();
  const profil = ziskajProfil();
  if (!profil) return;
  const datumStr = document.getElementById('manualDate').value;
  const project = document.getElementById('manualProject').value;
  const startMs = spojDatumACas(datumStr, document.getElementById('manualStart').value);
  const endMs = spojDatumACas(datumStr, document.getElementById('manualEnd').value);
  const pauzaMin = Math.max(0, Number(document.getElementById('manualBreak').value || 0));

  if (endMs <= startMs) return zobrazOznam('Čas odchodu musí byť neskôr ako čas príchodu.');
  profil.records.push({ id: 'rec_man_' + Date.now(), project, startMs, endMs, breakMs: pauzaMin * 60000 });

  ulozStav(stav);
  prekresliVsetko();
  zobrazOznam('Manuálny záznam bol uložený.');
});

// Zamestnanci
document.getElementById('addEmployeeForm').addEventListener('submit', e => {
  e.preventDefault();
  const id = document.getElementById('empId').value.trim().toUpperCase();
  const name = document.getElementById('empName').value.trim();
  const password = document.getElementById('empPassword').value.trim();

  if (stav.users.some(u => u.id.toLowerCase() === id.toLowerCase())) {
    return zobrazOznam('Zamestnanec s týmto ID kódom už existuje.');
  }
  stav.users.push({ id, name, role: 'employee', passwordHash: zahashujHeslo(password) });
  stav.profiles[id] = { records: [], activeSession: null };

  e.target.reset();
  ulozStav(stav);
  vykresliZamestnancov(stav, prihlasenyUserId);
  zobrazOznam(`Zamestnanec ${name} (${id}) bol pridaný.`);
});

// Príchod, prestávka, odchod, zmena stavby
document.getElementById('btnClockIn').addEventListener('click', () => {
  const profil = ziskajProfil();
  if (!profil) return;
  const project = document.getElementById('projectSelect').value;
  if (!project) return zobrazOznam('Najprv pridajte stavbu.');
  profil.activeSession = { project, startMs: Date.now(), breakStartMs: null, breakMs: 0 };
  ulozStav(stav);
  prekresliVsetko();
  zobrazOznam(`Príchod zaznamenaný: ${project}`);
});

document.getElementById('btnBreak').addEventListener('click', () => {
  const s = ziskajProfil()?.activeSession;
  if (!s) return;
  const teraz = Date.now();
  if (s.breakStartMs) { s.breakMs += teraz - s.breakStartMs; s.breakStartMs = null; zobrazOznam('Prestávka ukončená.'); }
  else { s.breakStartMs = teraz; zobrazOznam('Prestávka spustená.'); }
  ulozStav(stav);
  prekresliVsetko();
});

document.getElementById('btnClockOut').addEventListener('click', () => {
  const profil = ziskajProfil();
  const s = profil?.activeSession;
  if (!s) return;
  const teraz = Date.now();
  profil.records.push({ id: 'rec_' + teraz, project: s.project, startMs: s.startMs, endMs: teraz, breakMs: ziskajAktivnuPrestavku(teraz) });
  profil.activeSession = null;
  ulozStav(stav);
  prekresliVsetko();
  zobrazOznam('Odchod zaznamenaný a úsek uložený.');
});

const modalPresunu = document.getElementById('switchModal');
const vyberNovejStavby = document.getElementById('switchProjectSelect');
document.getElementById('btnSwitchSite').addEventListener('click', () => {
  const s = ziskajProfil()?.activeSession;
  if (!s) return;
  const dostupne = stav.projects.filter(p => p !== s.project);
  if (!dostupne.length) return zobrazOznam('Najprv pridajte ďalšiu stavbu.');
  document.getElementById('modalCurrentSite').textContent = s.project;
  vyberNovejStavby.innerHTML = dostupne.map(p => `<option value="${escapeHtml(p)}">${escapeHtml(p)}</option>`).join('');
  modalPresunu.classList.remove('hidden');
});
const zatvorModalPresunu = () => modalPresunu.classList.add('hidden');
document.getElementById('btnCloseSwitchModal').addEventListener('click', zatvorModalPresunu);
document.getElementById('btnCancelSwitch').addEventListener('click', zatvorModalPresunu);

document.getElementById('btnConfirmSwitch').addEventListener('click', () => {
  const profil = ziskajProfil();
  const s = profil?.activeSession;
  const novaStavba = vyberNovejStavby.value;
  if (!s || !novaStavba) return;
  const teraz = Date.now();
  const povodnaStavba = s.project;
  profil.records.push({ id: 'rec_' + teraz, project: povodnaStavba, startMs: s.startMs, endMs: teraz, breakMs: ziskajAktivnuPrestavku(teraz) });
  profil.activeSession = { project: novaStavba, startMs: teraz, breakStartMs: null, breakMs: 0 };
  ulozStav(stav);
  zatvorModalPresunu();
  prekresliVsetko();
  zobrazOznam(`Presun dokončený: ${povodnaStavba} → ${novaStavba}`);
});

// Stavby, taby, filtre, export
document.getElementById('addProjectForm').addEventListener('submit', e => {
  e.preventDefault();
  const vstup = document.getElementById('newProjectName');
  const nazov = vstup.value.trim();
  if (!nazov) return;
  if (stav.projects.includes(nazov)) return zobrazOznam('Táto stavba už existuje.');
  stav.projects.push(nazov);
  vstup.value = '';
  ulozStav(stav);
  prekresliVsetko();
  zobrazOznam('Stavba bola pridaná.');
});

document.querySelectorAll('.tab-btn').forEach(tlacidlo => {
  tlacidlo.addEventListener('click', () => {
    const ciel = tlacidlo.dataset.tab;
    document.querySelectorAll('main > section').forEach(sekcia => sekcia.classList.add('hidden'));
    document.getElementById('tab-' + ciel).classList.remove('hidden');
    document.querySelectorAll('.tab-btn').forEach(b => {
      b.className = 'tab-btn px-4 py-3 text-sm font-medium border-b-2 border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-slate-200 whitespace-nowrap';
    });
    tlacidlo.className = 'tab-btn px-4 py-3 text-sm font-semibold border-b-2 border-brand-600 text-brand-600 dark:text-brand-400 whitespace-nowrap';
  });
});

const filterMesiaca = document.getElementById('filterMonth');
filterMesiaca.value = new Date().toISOString().slice(0, 7);
filterMesiaca.addEventListener('change', () => {
  const profil = ziskajProfil();
  if (profil) vykresliHistoriu({ records: profil.records }, vypocitajCistyCas);
});
document.getElementById('filterProject').addEventListener('change', () => {
  const profil = ziskajProfil();
  if (profil) vykresliHistoriu({ records: profil.records }, vypocitajCistyCas);
});

document.getElementById('btnExportCSV').addEventListener('click', () => {
  const user = ziskajPouzivatela();
  const profil = ziskajProfil();
  if (user && profil) exportujDoCSV(profil.records, user.name, formatCas, formatDatum, vypocitajCistyCas);
});
document.getElementById('btnPrint').addEventListener('click', () => window.print());
document.getElementById('btnBackupJSON').addEventListener('click', () => zalohujDoJSON(stav));
document.getElementById('btnClearData').addEventListener('click', () => {
  const profil = ziskajProfil();
  if (!profil || !confirm('Naozaj chcete vymazať všetky svoje záznamy dochádzky?')) return;
  profil.records = [];
  profil.activeSession = null;
  ulozStav(stav);
  prekresliVsetko();
  zobrazOznam('Vaše záznamy boli vymazané.');
});

function aplikujTemu(tema) {
  document.documentElement.classList.toggle('dark', tema === 'dark');
  document.getElementById('themeToggle').textContent = tema === 'dark' ? '☀️' : '🌙';
}
aplikujTemu(nacitajTemu());
document.getElementById('themeToggle').addEventListener('click', () => {
  const novaTema = document.documentElement.classList.contains('dark') ? 'light' : 'dark';
  ulozTemu(novaTema);
  aplikujTemu(novaTema);
});

prekresliVsetko();
setInterval(() => {
  const profil = ziskajProfil();
  if (profil) vykresliHodiny({ activeSession: profil.activeSession }, ziskajAktivnuPrestavku);
}, 1000);