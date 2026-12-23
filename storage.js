const STORAGE_KEY = 'dochadzka_pro_v4';
const SESSION_KEY = 'dochadzka_pro_session_user_v4';
const THEME_KEY = 'dochadzka_theme';

const VYCHOZIE_STAVBY = [
  'Hlavná stavba – Bratislava',
  'Rodinný dom – Žilina',
  'Rekonštrukcia – Košice',
  'Servisné výjazdy'
];

function zahashujHeslo(heslo) {
  const str = String(heslo).trim();
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= c + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return (h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0');
}

function vytvorPrazdnyProfil() {
  return { records: [], activeSession: null };
}

function vytvorVychodziStav() {
  return {
    projects: [...VYCHOZIE_STAVBY],
    users: [
      {
        id: 'ADMIN',
        name: 'Administrátor',
        role: 'admin',
        passwordHash: zahashujHeslo('1234')
      }
    ],
    profiles: {
      ADMIN: vytvorPrazdnyProfil()
    }
  };
}

function nacitajStav() {
  try {
    const surove = localStorage.getItem(STORAGE_KEY);
    if (!surove) {
      const initStav = vytvorVychodziStav();
      ulozStav(initStav);
      return initStav;
    }
    const data = JSON.parse(surove);
    const vychozi = vytvorVychodziStav();

    const users = Array.isArray(data.users) && data.users.length ? data.users : vychozi.users;
    const admin = users.find(u => String(u.id).toUpperCase() === 'ADMIN');
    if (admin && !admin.passwordHash) {
      admin.passwordHash = zahashujHeslo('1234');
    }

    const stav = {
      projects: Array.isArray(data.projects) && data.projects.length ? data.projects : [...VYCHOZIE_STAVBY],
      users,
      profiles: data.profiles && typeof data.profiles === 'object' ? data.profiles : {}
    };

    for (const u of stav.users) {
      if (!stav.profiles[u.id]) stav.profiles[u.id] = vytvorPrazdnyProfil();
    }
    return stav;
  } catch {
    const initStav = vytvorVychodziStav();
    ulozStav(initStav);
    return initStav;
  }
}

function obnovPredvolenyAdmin() {
  const stav = nacitajStav();
  const adminHash = zahashujHeslo('1234');
  const existing = stav.users.find(u => String(u.id).toUpperCase() === 'ADMIN');
  if (existing) {
    existing.passwordHash = adminHash;
    existing.name = existing.name || 'Administrátor';
  } else {
    stav.users.unshift({ id: 'ADMIN', name: 'Administrátor', role: 'admin', passwordHash: adminHash });
  }
  if (!stav.profiles.ADMIN) stav.profiles.ADMIN = vytvorPrazdnyProfil();
  ulozStav(stav);
  return stav;
}

function ulozStav(stav) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(stav));
}

function nacitajPrihlasenehoPouzivatela() {
  return localStorage.getItem(SESSION_KEY) || null;
}

function ulozPrihlasenehoPouzivatela(userId) {
  if (userId) localStorage.setItem(SESSION_KEY, userId);
  else localStorage.removeItem(SESSION_KEY);
}

function nacitajTemu() {
  return localStorage.getItem(THEME_KEY) || 'light';
}

function ulozTemu(tema) {
  localStorage.setItem(THEME_KEY, tema);
}

function stiahniSubor(obsah, nazovSuboru, typMime) {
  const blob = new Blob([obsah], { type: typMime });
  const odkaz = document.createElement('a');
  odkaz.href = URL.createObjectURL(blob);
  odkaz.download = nazovSuboru;
  odkaz.click();
  URL.revokeObjectURL(odkaz.href);
}

function exportujDoCSV(zaznamy, menoZamestnanca, formatCasu, formatDatumu, vypocitajCistyCas) {
  const hlavicka = ['Zamestnanec', 'Dátum', 'Stavba', 'Príchod', 'Odchod', 'Prestávka (min)', 'Čistý čas (hod)'];
  const riadky = [hlavicka];
  for (const z of zaznamy) {
    riadky.push([
      menoZamestnanca,
      formatDatumu(z.startMs),
      z.project,
      formatCasu(z.startMs),
      formatCasu(z.endMs),
      Math.floor((z.breakMs || 0) / 60000),
      (vypocitajCistyCas(z) / 3600000).toFixed(2).replace('.', ',')
    ]);
  }
  const csv = '\uFEFF' + riadky.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(';')).join('\n');
  const dnes = new Date().toISOString().slice(0, 10);
  const bezpecneMeno = menoZamestnanca.toLowerCase().replace(/\s+/g, '_');
  stiahniSubor(csv, `dochadzka_${bezpecneMeno}_${dnes}.csv`, 'text/csv;charset=utf-8;');
}

function zalohujDoJSON(stav) {
  const dnes = new Date().toISOString().slice(0, 10);
  stiahniSubor(JSON.stringify(stav, null, 2), `dochadzka_zaloha_${dnes}.json`, 'application/json');
}