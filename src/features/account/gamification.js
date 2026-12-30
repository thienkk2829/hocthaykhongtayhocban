(function (QP) {
  'use strict';

  const { state } = QP.store;
  const { SoundFX } = QP;
  const { showToast } = QP.dom;

  const RP_PER_DIV = 100; // 100 RP mỗi bậc nhỏ -> 2400 RP lên Radiant (rất dễ thở)

  const TIERS = [
    { key: 'iron',      name: 'Sắt',        en: 'Iron',      color: '#6B7280', bg: '#F3F4F6', accent: '#9CA3AF', divs: 3 },
    { key: 'bronze',    name: 'Đồng',       en: 'Bronze',    color: '#B45309', bg: '#FEF3C7', accent: '#D97706', divs: 3 },
    { key: 'silver',    name: 'Bạc',        en: 'Silver',    color: '#64748B', bg: '#F1F5F9', accent: '#94A3B8', divs: 3 },
    { key: 'gold',      name: 'Vàng',       en: 'Gold',      color: '#CA8A04', bg: '#FEF9C3', accent: '#EAB308', divs: 3 },
    { key: 'platinum',  name: 'Bạch Kim',   en: 'Platinum',  color: '#0891B2', bg: '#CFFAFE', accent: '#06B6D4', divs: 3 },
    { key: 'diamond',   name: 'Kim Cương',  en: 'Diamond',   color: '#9333EA', bg: '#F3E8FF', accent: '#C084FC', divs: 3 },
    { key: 'ascendant', name: 'Thăng Hoa',  en: 'Ascendant', color: '#059669', bg: '#D1FAE5', accent: '#10B981', divs: 3 },
    { key: 'immortal',  name: 'Bất Tử',     en: 'Immortal',  color: '#BE123C', bg: '#FFE4E6', accent: '#F43F5E', divs: 3 },
    { key: 'radiant',   name: 'Radiant',    en: 'Radiant',   color: '#D97706', bg: '#FEF3C7', accent: '#FDE047', divs: 1 }
  ];

  // Tạo danh sách 25 bậc xếp hạng
  const RANKS = [];
  let rpCursor = 0;
  TIERS.forEach((t, tIdx) => {
    for (let d = 1; d <= t.divs; d++) {
      const roman = d === 1 ? 'I' : d === 2 ? 'II' : 'III';
      RANKS.push({
        id: `${t.key}-${d}`,
        tierKey: t.key,
        tierIndex: tIdx,
        div: d,
        label: t.divs === 1 ? t.name : `${t.name} ${roman}`,
        color: t.color,
        bg: t.bg,
        accent: t.accent,
        minRp: rpCursor,
        maxRp: t.divs === 1 ? Infinity : rpCursor + RP_PER_DIV
      });
      rpCursor += RP_PER_DIV;
    }
  });

  function renderRankSvg(tierKey, div = 1, size = 44) {
    const star4 = (cx, cy, r, fill = '#FFFFFF', stroke = '#64748B', sw = 0.9) =>
      `<path d="M${cx},${cy - r} L${cx + r * 0.34},${cy - r * 0.34} L${cx + r},${cy} L${cx + r * 0.34},${cy + r * 0.34} L${cx},${cy + r} L${cx - r * 0.34},${cy + r * 0.34} L${cx - r},${cy} L${cx - r * 0.34},${cy - r * 0.34} Z" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round"/>`;

    const sideStars = div >= 2
      ? `${star4(11.5, 32, 4.2, '#FFFFFF', '#64748B', 0.8)}${star4(52.5, 32, 4.2, '#FFFFFF', '#64748B', 0.8)}`
      : '';
    const centerStar = div >= 3
      ? star4(32, 32, 8.6, '#F8FAFC', '#475569', 1.1)
      : '';

    let svgBody = '';

    switch (tierKey) {
      case 'iron':
        svgBody = `
          <rect x="13" y="6" width="38" height="52" rx="19" fill="#7D8285" stroke="#64686B" stroke-width="1.5"/>
          ${div >= 2 ? '<rect x="16.5" y="9.5" width="31" height="45" rx="15.5" fill="none" stroke="#E2E8F0" stroke-width="1.8" stroke-dasharray="18 14"/>' : ''}
          <rect x="20" y="14" width="24" height="36" rx="12" fill="#3B3E40"/>
          <ellipse cx="32" cy="32" rx="7.5" ry="11.5" fill="#63676B"/>
          <path d="M32,20.5 L39.5,32 L32,43.5 L24.5,32 Z" fill="#8E9398" opacity="0.55"/>
          ${sideStars}${centerStar}`;
        break;

      case 'bronze':
        svgBody = `
          <path d="M12,13 Q12,8 18,8 L46,8 Q52,8 52,13 L32,57 Z" fill="#7D8285" stroke="#64686B" stroke-width="1.5" stroke-linejoin="round"/>
          ${div >= 2 ? '<path d="M16,12 L48,12 M18,22 L32,51 L46,22" fill="none" stroke="#E2E8F0" stroke-width="1.8" stroke-linecap="round"/>' : ''}
          <path d="M19,16 L45,16 L32,46 Z" fill="#6B4408"/>
          <path d="M19,16 L32,16 L32,46 Z" fill="#9A6712"/>
          <path d="M23,19 L41,19 L32,39 Z" fill="#B47B1B" opacity="0.65"/>
          ${div >= 2 ? `${star4(15, 22, 3.8, '#FFFFFF', '#64748B', 0.8)}${star4(49, 22, 3.8, '#FFFFFF', '#64748B', 0.8)}` : ''}
          ${div >= 3 ? star4(32, 27, 8, '#F8FAFC', '#5C3A06', 1.1) : ''}`;
        break;

      case 'silver':
        svgBody = `
          <polygon points="32,5 57,32 32,59 7,32" fill="#7D8285" stroke="#64686B" stroke-width="1.5" stroke-linejoin="round"/>
          ${div >= 2 ? '<polygon points="32,10 52,32 32,54 12,32" fill="none" stroke="#F1F5F9" stroke-width="1.8" stroke-dasharray="16 10"/>' : ''}
          <polygon points="32,16 46,32 32,48 18,32" fill="#CBD5E1"/>
          <polygon points="32,16 46,32 32,32" fill="#F8FAFC"/>
          <polygon points="32,48 18,32 32,32" fill="#94A3B8"/>
          ${sideStars}${centerStar}`;
        break;

      case 'gold':
        svgBody = `
          <path d="M17,8 L47,8 L56,34 L32,58 L8,34 Z" fill="#7D8285" stroke="#64686B" stroke-width="1.5" stroke-linejoin="round"/>
          ${div >= 2 ? '<path d="M20,12 L44,12 L51,33 L32,53 L13,33 Z" fill="none" stroke="#FEF08A" stroke-width="1.8" stroke-dasharray="16 9"/>' : ''}
          <path d="M22,17 L42,17 L48,34 L32,49 L16,34 Z" fill="#D97706"/>
          <path d="M22,17 L32,17 L32,49 L16,34 Z" fill="#F59E0B"/>
          <path d="M25,21 L39,21 L43,33 L32,43 L21,33 Z" fill="#FBBF24" opacity="0.7"/>
          ${sideStars}${centerStar}`;
        break;

      case 'platinum':
        svgBody = `
          <polygon points="21,8 43,8 57,32 43,56 21,56 7,32" fill="#7D8285" stroke="#64686B" stroke-width="1.5" stroke-linejoin="round"/>
          ${div >= 2 ? '<polygon points="23,12 41,12 52,32 41,52 23,52 12,32" fill="none" stroke="#A5F3FC" stroke-width="1.8" stroke-dasharray="15 10"/>' : ''}
          <polygon points="25,18 39,18 47,32 39,46 25,46 17,32" fill="#0E7490"/>
          <polygon points="25,18 39,18 47,32 32,32" fill="#22D3EE"/>
          <polygon points="25,18 32,32 25,46 17,32" fill="#0891B2"/>
          <polygon points="27,23 37,23 41,32 37,41 27,41 23,32" fill="#155E75" opacity="0.5"/>
          ${sideStars}${centerStar}`;
        break;

      case 'diamond':
        svgBody = `
          <polygon points="32,6 52,16 57,38 44,56 20,56 7,38 12,16" fill="#7D8285" stroke="#64686B" stroke-width="1.5" stroke-linejoin="round"/>
          ${div >= 2 ? '<polygon points="32,10 48,19 52,37 42,52 22,52 12,37 16,19" fill="none" stroke="#F3E8FF" stroke-width="1.8" stroke-dasharray="15 9"/>' : ''}
          <polygon points="32,16 45,23 48,37 39,48 25,48 16,37 19,23" fill="#A855F7"/>
          <polygon points="32,16 45,23 32,32 19,23" fill="#E9D5FF"/>
          <polygon points="45,23 48,37 39,48 32,32" fill="#C084FC"/>
          <polygon points="32,24 39,30 37,40 27,40 25,30" fill="#9333EA" opacity="0.65"/>
          ${sideStars}${centerStar}`;
        break;

      case 'ascendant':
        svgBody = `
          <polygon points="20,9 44,9 54,23 51,42 32,58 13,42 10,23" fill="#7D8285" stroke="#64686B" stroke-width="1.5" stroke-linejoin="round"/>
          ${div >= 2 ? '<polygon points="22,13 42,13 50,24 47,40 32,53 17,40 14,24" fill="none" stroke="#A7F3D0" stroke-width="1.8" stroke-dasharray="16 10"/>' : ''}
          <polygon points="32,10 46,32 32,55 18,32" fill="#047857"/>
          <polygon points="32,10 46,32 32,32" fill="#34D399"/>
          <polygon points="32,55 18,32 32,32" fill="#065F46"/>
          <polygon points="32,18 40,32 32,46 24,32" fill="#10B981" opacity="0.55"/>
          ${sideStars}${centerStar}`;
        break;

      case 'immortal':
        svgBody = `
          <circle cx="32" cy="32" r="24" fill="#7D8285" stroke="#64686B" stroke-width="1.5"/>
          <line x1="16" y1="16" x2="48" y2="48" stroke="#FFFFFF" stroke-width="1.6" opacity="0.75"/>
          <line x1="48" y1="16" x2="16" y2="48" stroke="#FFFFFF" stroke-width="1.6" opacity="0.75"/>
          ${div >= 2 ? '<circle cx="32" cy="32" r="20" fill="none" stroke="#FECDD3" stroke-width="1.6" stroke-dasharray="14 10"/>' : ''}
          <path d="M32,6 L39,25 L58,32 L39,39 L32,58 L25,39 L6,32 L25,25 Z" fill="#9F1239"/>
          <path d="M32,6 L39,25 L32,32 L25,25 Z" fill="#FB7185"/>
          <path d="M58,32 L39,39 L32,32 L39,25 Z" fill="#E11D48"/>
          <path d="M32,58 L25,39 L32,32 L39,39 Z" fill="#881337"/>
          ${div >= 2 ? `${star4(32, 6, 3.6, '#FFFFFF', '#9F1239', 0.7)}${star4(32, 58, 3.6, '#FFFFFF', '#9F1239', 0.7)}${star4(6, 32, 3.6, '#FFFFFF', '#9F1239', 0.7)}${star4(58, 32, 3.6, '#FFFFFF', '#9F1239', 0.7)}` : ''}
          ${centerStar}`;
        break;

      case 'radiant':
        svgBody = `
          <defs>
            <linearGradient id="radGoldL" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stop-color="#F59E0B"/>
              <stop offset="100%" stop-color="#B4690E"/>
            </linearGradient>
            <linearGradient id="radGoldR" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stop-color="#FDE68A"/>
              <stop offset="100%" stop-color="#FFFBEB"/>
            </linearGradient>
          </defs>
          <!-- Hai dải cánh trắng ngà phía dưới -->
          <path d="M11,29 L11,43 L24,59 L38,59 L14,32 Z" fill="#F8F6E8" stroke="#4D8FA3" stroke-width="1.4" stroke-linejoin="round"/>
          <path d="M53,29 L53,43 L48,49 L35,49 L49,33 Z" fill="#F8F6E8" stroke="#4D8FA3" stroke-width="1.4" stroke-linejoin="round"/>
          <!-- Khung thoi đen viền xanh lam -->
          <polygon points="32,6 54,29 32,52 10,29" fill="#1C252C" stroke="#4D8FA3" stroke-width="1.8" stroke-linejoin="round"/>
          <!-- Mũi nhọn trắng trên đỉnh -->
          <path d="M21,17.5 L32,6 L43,17.5 L40.5,20 L32,11 L23.5,20 Z" fill="#F8FAFC" stroke="#4D8FA3" stroke-width="0.9" stroke-linejoin="round"/>
          <!-- Lõi thoi xám bên trong -->
          <polygon points="32,14 47,29 32,44 17,29" fill="#6D7375" stroke="#8C9396" stroke-width="1"/>
          <polygon points="32,14 47,29 32,44" fill="#5D6366"/>
          <!-- Viền góc phụ bên trong -->
          <polyline points="20.5,26 17.5,29 20.5,32" fill="none" stroke="#CBD5E1" stroke-width="1.2" stroke-linecap="round"/>
          <polyline points="43.5,26 46.5,29 43.5,32" fill="none" stroke="#CBD5E1" stroke-width="1.2" stroke-linecap="round"/>
          <!-- Hạt thoi trắng trên đỉnh lõi -->
          <polygon points="32,13.5 35,16.5 32,19.5 29,16.5" fill="#F8FAFC"/>
          <!-- Hình thoi vàng ở giữa -->
          <polygon points="32,20.5 38,26.5 32,32.5 26,26.5" fill="url(#radGoldL)"/>
          <polygon points="32,20.5 38,26.5 32,32.5" fill="url(#radGoldR)"/>
          <!-- Chữ V vàng ánh kim -->
          <polygon points="21,25 32,36 32,45.5 21,34.5" fill="url(#radGoldL)"/>
          <polygon points="43,25 32,36 32,45.5 43,34.5" fill="url(#radGoldR)"/>`;
        break;

      default:
        svgBody = `
          <circle cx="32" cy="32" r="24" fill="#5B6065"/>
          <text x="32" y="42" text-anchor="middle" fill="#FFFFFF" font-size="30" font-weight="800" font-family="Inter,sans-serif">?</text>`;
        break;
    }

    return `<svg width="${size}" height="${size}" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" class="shrink-0">${svgBody}</svg>`;
  }

  function isLoggedInUser() {
    if (window.__qpGuestSharedMode) return false;
    const u = QP.store && typeof QP.store.getActiveUser === 'function' ? QP.store.getActiveUser() : null;
    return Boolean(u);
  }

  try { localStorage.removeItem('qp_gamification_guest'); } catch (_) {}

  function getUserKey() {
    const u = QP.store && typeof QP.store.getActiveUser === 'function' ? QP.store.getActiveUser() : null;
    const uname = (u && (u.username || u.id || u.name)) || 'guest';
    return 'qp_gamification_' + String(uname).toLowerCase();
  }

  function getTodayStr() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function getYesterdayStr() {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function createDefaultData() {
    return {
      rp: 0,
      streak: 0,
      bestStreak: 0,
      lastActiveDate: '',
      totalPracticeSeconds: 0,
      todayPracticeSeconds: 0,
      todayDate: getTodayStr(),
      quizzesCompleted: 0,
      perfectQuizzes: 0,
      questionsAnswered: 0
    };
  }

  function loadData() {
    if (!isLoggedInUser()) return createDefaultData();
    try {
      const raw = localStorage.getItem(getUserKey());
      const parsed = raw ? JSON.parse(raw) : {};
      const data = { ...createDefaultData(), ...parsed };
      const today = getTodayStr();
      if (data.todayDate !== today) {
        data.todayDate = today;
        data.todayPracticeSeconds = 0;
      }
      // Kiểm tra nếu bị đứt chuỗi (hôm qua và hôm nay đều chưa luyện)
      if (data.lastActiveDate && data.lastActiveDate !== today && data.lastActiveDate !== getYesterdayStr()) {
        data.streak = 0;
      }
      return data;
    } catch {
      return createDefaultData();
    }
  }

  function saveData(data) {
    if (!isLoggedInUser()) return;
    try {
      localStorage.setItem(getUserKey(), JSON.stringify(data));
    } catch {}
  }

  function getRankByRp(rp) {
    const val = Math.max(0, Math.floor(rp || 0));
    for (let i = RANKS.length - 1; i >= 0; i--) {
      if (val >= RANKS[i].minRp) return RANKS[i];
    }
    return RANKS[0];
  }

  function formatDuration(totalSec) {
    const s = Math.max(0, Math.floor(totalSec || 0));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    if (h > 0) return `${h}g ${m}p`;
    if (m > 0) return `${m} phút`;
    return `${s} giây`;
  }

  const T = (k, v) => (QP.tAddon ? QP.tAddon(k, v) : k);
  const rankLabel = (r) => (QP.i18nAddons ? QP.i18nAddons.formatRankLabel(r) : r.label);
  const fmtDur = (s) => (QP.i18nAddons ? QP.i18nAddons.formatDuration(s) : formatDuration(s));

  function addRpAndMarkStreak(deltaRp, reason = '') {
    if (!isLoggedInUser()) return;
    const data = loadData();
    const prevRank = getRankByRp(data.rp);
    const today = getTodayStr();

    let streakBonus = 0;
    if (data.lastActiveDate !== today) {
      if (data.lastActiveDate === getYesterdayStr()) {
        data.streak = (data.streak || 0) + 1;
      } else {
        data.streak = 1;
      }
      if (data.streak > (data.bestStreak || 0)) {
        data.bestStreak = data.streak;
      }
      data.lastActiveDate = today;
      streakBonus = 25;
    }

    data.rp = Math.max(0, (data.rp || 0) + deltaRp + streakBonus);
    saveData(data);

    const nextRank = getRankByRp(data.rp);
    renderAllRankUI();

    if (nextRank.id !== prevRank.id && nextRank.minRp > prevRank.minRp) {
      showRankUpAnimation(prevRank, nextRank);
    } else if (reason && deltaRp > 0 && typeof showToast === 'function') {
      const extra = streakBonus > 0 ? T('streak_bonus_toast', { n: data.streak, rp: streakBonus }) : '';
      showToast(`${reason}: +${deltaRp} RP${extra}`, 'success');
    }
  }

  function getAchievements(data) {
    const rank = getRankByRp(data.rp);
    return [
      { id: 'first', title: T('ach_first_t'), desc: T('ach_first_d'), done: data.quizzesCompleted >= 1 },
      { id: 's3',    title: T('ach_s3_t'),    desc: T('ach_s3_d'),    done: data.bestStreak >= 3 },
      { id: 's7',    title: T('ach_s7_t'),    desc: T('ach_s7_d'),    done: data.bestStreak >= 7 },
      { id: 'h1',    title: T('ach_h1_t'),    desc: T('ach_h1_d'),    done: data.totalPracticeSeconds >= 3600 },
      { id: 'h5',    title: T('ach_h5_t'),    desc: T('ach_h5_d'),    done: data.totalPracticeSeconds >= 18000 },
      { id: 'perf',  title: T('ach_perf_t'),  desc: T('ach_perf_d'),  done: data.perfectQuizzes >= 1 },
      { id: 'gold',  title: T('ach_gold_t'),  desc: T('ach_gold_d'),  done: rank.tierIndex >= 3 },
      { id: 'dia',   title: T('ach_dia_t'),   desc: T('ach_dia_d'),   done: rank.tierIndex >= 5 },
      { id: 'rad',   title: T('ach_rad_t'),   desc: T('ach_rad_d'),   done: rank.tierKey === 'radiant' }
    ];
  }

  function ensureHomeMiniRank() {
    const old = document.getElementById('qp-rank-streak-banner');
    if (old) old.remove();
    return null;
  }

  function renderHomeMiniRank() {
    ensureHomeMiniRank();
  }

  function ensureAccountSettingsModal() {
    let modal = document.getElementById('modal-account-settings');
    if (modal) {
      const titleSpan = modal.querySelector('#acc-settings-title-text');
      if (titleSpan) titleSpan.textContent = T('settings_title');
      return modal;
    }

    modal = document.createElement('div');
    modal.id = 'modal-account-settings';
    modal.className = 'hidden fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5';
    modal.innerHTML = `
      <div class="w-full max-w-md max-h-[90vh] rounded-2xl bg-white border border-[#F5DCE7] flex flex-col overflow-hidden">
        <div class="px-5 py-3.5 border-b border-[#F5DCE7] flex items-center justify-between gap-3 shrink-0" style="background:linear-gradient(90deg,#FFF3F8 0%,#FFF9FC 100%);">
          <div class="flex items-center gap-2 font-bold text-base" style="color:#C93B76;">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
            <span id="acc-settings-title-text">${T('settings_title')}</span>
          </div>
          <button id="btn-close-acc-settings" type="button" class="w-8 h-8 rounded-lg border border-[#F5DCE7] bg-white text-[#8A6B80] hover:text-[#C93B76] hover:bg-[#FFF0F6] flex items-center justify-center transition">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>
        </div>
        <div id="acc-settings-modal-body" class="p-5 flex-1 min-h-0 overflow-y-auto space-y-4"></div>
      </div>
    `;
    document.body.appendChild(modal);

    const close = () => modal.classList.add('hidden');
    modal.querySelector('#btn-close-acc-settings').addEventListener('click', () => {
      if (SoundFX && SoundFX.click) SoundFX.click();
      close();
    });
    modal.addEventListener('click', (e) => { if (e.target === modal) close(); });

    return modal;
  }

  function findProfileCard(accView) {
    const pwdInput = accView.querySelector('input[type="password"]');
    if (pwdInput) {
      let node = pwdInput.parentElement;
      while (node && node !== accView) {
        const hasTitle = Array.from(node.children).some(ch => /Hồ sơ|个人资料|Profil/i.test((ch.textContent || '').trim()));
        if (hasTitle) return node;
        node = node.parentElement;
      }
    }
    const headings = accView.querySelectorAll('h2, h3, div');
    for (const h of headings) {
      const t = (h.textContent || '').trim();
      if (/^(Hồ sơ|个人资料|Profil)$/.test(t) && h.parentElement && h.parentElement !== accView) {
        return h.parentElement;
      }
    }
    return null;
  }

  function setupProfileSettingsSplit(profileCard) {
    const modal = ensureAccountSettingsModal();
    if (!profileCard || profileCard.dataset.settingsSplitDone === '1') {
      const gb = document.getElementById('btn-open-acc-settings');
      if (gb) gb.title = T('settings_title');
      return;
    }
    profileCard.dataset.settingsSplitDone = '1';

    const modalBody = modal.querySelector('#acc-settings-modal-body');
    const children = Array.from(profileCard.children);
    const headerEl = children[0];
    const formNodes = children.slice(1).filter(el => el.id !== 'qp-account-rank-banner');

    formNodes.forEach(node => modalBody.appendChild(node));

    if (headerEl) {
      headerEl.classList.add('qp-profile-header-row');
      if (!headerEl.querySelector('#btn-open-acc-settings')) {
        const gearBtn = document.createElement('button');
        gearBtn.id = 'btn-open-acc-settings';
        gearBtn.type = 'button';
        gearBtn.title = T('settings_title');
        gearBtn.className = 'qp-profile-gear-btn';
        gearBtn.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>';
        gearBtn.addEventListener('click', () => {
          if (SoundFX && SoundFX.click) SoundFX.click();
          ensureAccountSettingsModal().classList.remove('hidden');
        });
        headerEl.appendChild(gearBtn);
      }
    }
  }

  function findOtherAccountsCard(accView) {
    if (!accView) return null;
    const headings = accView.querySelectorAll('h2, h3, div');
    for (const h of headings) {
      const t = (h.textContent || '').trim();
      if (/^(Tài khoản khác|其他账号|Další účty)$/.test(t) && h.parentElement && h.parentElement !== accView) {
        return h.parentElement;
      }
    }
    return null;
  }

  function findSidebarUserButton() {
    const byId = document.getElementById('nav-account') ||
      document.getElementById('btn-nav-account') ||
      document.querySelector('.app-sidebar [data-view="account"], .app-sidebar [data-nav="account"]');
    if (byId) return byId;

    const sidebar = document.querySelector('.app-sidebar');
    if (!sidebar) return null;
    const btns = Array.from(sidebar.querySelectorAll('button')).filter(b => !b.closest('#qp-lang-widget'));
    return btns.length > 0 ? btns[btns.length - 1] : null;
  }

  function setupSidebarAccountPopover() {
    const accView = document.getElementById('view-account');
    const userBtn = findSidebarUserButton();
    if (!accView || !userBtn) return;

    const otherCard = findOtherAccountsCard(accView);
    if (!otherCard) return;

    if (otherCard.parentElement) {
      otherCard.parentElement.classList.add('qp-account-single-col');
    }

    let popover = document.getElementById('qp-sidebar-account-popover');
    if (!popover) {
      popover = document.createElement('div');
      popover.id = 'qp-sidebar-account-popover';
      popover.className = 'qp-sidebar-acc-popover hidden';
      document.body.appendChild(popover);
    }

    const escPopoverHtml = (s) => String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

    const renderPopoverUserInfo = () => {
      /* qp_popover_sync_other_accounts */
      if (QP.accountView) {
        if (typeof QP.accountView.renderAccountView === 'function') QP.accountView.renderAccountView();
        else if (typeof QP.accountView.renderAccount === 'function') QP.accountView.renderAccount();
        else if (typeof QP.accountView.render === 'function') QP.accountView.render();
      }
      let infoBox = document.getElementById('qp-popover-user-info');
      if (!infoBox) {
        infoBox = document.createElement('div');
        infoBox.id = 'qp-popover-user-info';
        infoBox.className = 'qp-popover-user-info';
        infoBox.title = 'Xem trang t\u00e0i kho\u1ea3n';
        infoBox.addEventListener('click', () => {
          if (SoundFX && SoundFX.click) SoundFX.click();
          popover.classList.add('hidden');
          if (window.location.protocol !== 'file:') {
            window.location.href = '/account.html';
          } else {
            userBtn.click();
          }
        });
        popover.insertBefore(infoBox, popover.firstChild);
      }

      const u = QP.store && typeof QP.store.getActiveUser === 'function' ? QP.store.getActiveUser() : null;
      if (!u) {
        infoBox.classList.add('hidden');
        return;
      }

      infoBox.classList.remove('hidden');
      const displayName = String(u.displayName || u.name || u.username || 'User').trim();
      const uname = String(u.username || '').trim();
      const parts = displayName.split(/\s+/).filter(Boolean);
      const initials = parts.length >= 2
        ? (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
        : displayName.slice(0, 2).toUpperCase();
      const avatarBg = u.avatarColor || '#EC4899';

      const gData = loadData();
      const rank = getRankByRp(gData.rp || 0);
      const examCount = Array.isArray(state && state.library) ? state.library.length : 0;
      const streak = Number(gData.streak || 0);

      infoBox.innerHTML = `
        <div class="qp-pui-top">
          <div class="qp-pui-avatar" style="${u.avatarDataUrl ? `background:${escPopoverHtml(avatarBg)} url('${escPopoverHtml(u.avatarDataUrl)}') center/cover no-repeat;` : `background:${escPopoverHtml(avatarBg)};`}">${u.avatarDataUrl ? '' : escPopoverHtml(initials)}</div>
          <div class="qp-pui-meta">
            <div class="qp-pui-name">${escPopoverHtml(displayName)}</div>
            <div class="qp-pui-handle">@${escPopoverHtml(uname)}</div>
          </div>
          <span class="qp-pui-arrow" aria-hidden="true">&#8250;</span>
        </div>
        <div class="qp-pui-stats">
          <span class="qp-pui-chip is-rank">
            ${renderRankSvg(rank.tierKey, rank.div, 16)}
            <span>${escPopoverHtml(rankLabel(rank))}</span>
          </span>
          <span class="qp-pui-chip">${examCount} \u0111\u1ec1</span>
          <span class="qp-pui-chip">\ud83d\udd25 ${streak} ng\u00e0y</span>
        </div>
      `;
    };

    if (otherCard.parentElement !== popover) {
      otherCard.classList.add('qp-popover-acc-card');
      popover.appendChild(otherCard);
    }
    renderPopoverUserInfo();

    if (userBtn.dataset.accHoverBound === '1') return;
    userBtn.dataset.accHoverBound = '1';

    let hideTimer = null;
    const positionPopover = () => {
      const rect = userBtn.getBoundingClientRect();
      popover.style.left = `${Math.round(rect.right + 10)}px`;
      popover.style.bottom = `${Math.max(12, Math.round(window.innerHeight - rect.bottom))}px`;
    };
    const showPopover = () => {
      if (hideTimer) { clearTimeout(hideTimer); hideTimer = null; }
      renderPopoverUserInfo();
      positionPopover();
      popover.classList.remove('hidden');
    };
    const scheduleHide = () => {
      if (hideTimer) clearTimeout(hideTimer);
      hideTimer = setTimeout(() => popover.classList.add('hidden'), 180);
    };

    userBtn.addEventListener('mouseenter', showPopover);
    userBtn.addEventListener('mouseleave', scheduleHide);
    popover.addEventListener('mouseenter', showPopover);
    popover.addEventListener('mouseleave', scheduleHide);
    popover.addEventListener('click', (e) => {
      if (e.target.closest('button')) {
        setTimeout(() => popover.classList.add('hidden'), 120);
      }
    });
  }

  function ensureAccountBanner() {
    const accView = document.getElementById('view-account');
    if (!accView) return null;

    let banner = document.getElementById('qp-account-rank-banner');
    if (!banner) {
      banner = document.createElement('div');
      banner.id = 'qp-account-rank-banner';
      banner.className = 'qp-rank-banner qp-rank-in-profile';
      banner.setAttribute('role', 'button');
      banner.setAttribute('tabindex', '0');

      banner.addEventListener('click', () => {
        if (SoundFX && SoundFX.click) SoundFX.click();
        openGamificationModal();
      });
      banner.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          openGamificationModal();
        }
      });
    } else {
      banner.className = 'qp-rank-banner qp-rank-in-profile';
    }
    banner.title = T('rank_banner_tip');

    setupSidebarAccountPopover();
    const profileCard = findProfileCard(accView);
    if (profileCard) {
      setupProfileSettingsSplit(profileCard);
      if (banner.parentElement !== profileCard) {
        profileCard.appendChild(banner);
      }
      return banner;
    }

    return banner;
  }

  function renderAccountBanner() {
    const banner = ensureAccountBanner();
    if (!banner) return;

    const data = loadData();
    const rank = getRankByRp(data.rp);
    const isRadiant = rank.tierKey === 'radiant';
    const curInDiv = isRadiant ? data.rp : (data.rp - rank.minRp);
    const pct = isRadiant ? 100 : Math.min(100, Math.round((curInDiv / RP_PER_DIV) * 100));
    const practicedToday = data.lastActiveDate === getTodayStr();
    const achievements = getAchievements(data);
    const unlockedCount = achievements.filter(a => a.done).length;

    banner.innerHTML = `
      <div class="qp-rank-left">
        <div class="qp-rank-emblem-box" style="background:${rank.bg};border-color:${rank.color}33;">
          ${renderRankSvg(rank.tierKey, rank.div, 42)}
        </div>
        <div class="min-w-0 flex-1">
          <div class="flex items-center gap-2 flex-wrap">
            <span class="font-bold text-base text-[#3A2436]">${rankLabel(rank)}</span>
            <span class="text-xs font-bold px-2 py-0.5 rounded-full" style="background:${rank.bg};color:${rank.color};">
              ${isRadiant ? `${data.rp} RP` : `${curInDiv} / ${RP_PER_DIV} RP`}
            </span>
          </div>
          <div class="qp-rp-track mt-1.5">
            <div class="qp-rp-fill" style="width:${pct}%;background:${rank.color};"></div>
          </div>
        </div>
      </div>

      <div class="qp-rank-stats">
        <div class="qp-stat-chip ${practicedToday ? 'is-lit' : ''}">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="${practicedToday ? '#F97316' : 'none'}" stroke="#F97316" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/></svg>
          <div>
            <div class="text-xs font-bold text-[#3A2436]">${T('streak_unit', { n: data.streak })}</div>
            <div class="text-[11px] text-[#8A6B80]">${T('streak_label')}</div>
          </div>
        </div>

        <div class="qp-stat-chip">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#C93B76" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
          <div>
            <div class="text-xs font-bold text-[#3A2436]">${fmtDur(data.totalPracticeSeconds)}</div>
            <div class="text-[11px] text-[#8A6B80]">${T('practice_time')}</div>
          </div>
        </div>

        <div class="qp-stat-chip">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#D97706" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="6"/><path d="M15.477 12.89 17 22l-5-3-5 3 1.523-9.11"/></svg>
          <div>
            <div class="text-xs font-bold text-[#3A2436]">${unlockedCount}/${achievements.length}</div>
            <div class="text-[11px] text-[#8A6B80]">${T('achievements')}</div>
          </div>
        </div>
      </div>
    `;
  }

  function renderAllRankUI() {
    renderHomeMiniRank();
    renderAccountBanner();
    const modal = document.getElementById('modal-gamification');
    if (modal && !modal.classList.contains('hidden')) {
      openGamificationModal();
    }
  }

  function playRankUpChime() {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, ctx.currentTime + i * 0.09);
        gain.gain.setValueAtTime(0.001, ctx.currentTime + i * 0.09);
        gain.gain.exponentialRampToValueAtTime(0.14, ctx.currentTime + i * 0.09 + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + i * 0.09 + 0.42);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ctx.currentTime + i * 0.09);
        osc.stop(ctx.currentTime + i * 0.09 + 0.45);
      });
    } catch {}
  }

  function showRankUpAnimation(prevRank, nextRank) {
    if (!isLoggedInUser()) return;
    const old = document.getElementById('qp-rankup-overlay');
    if (old) old.remove();

    const prevLbl = rankLabel(prevRank);
    const nextLbl = rankLabel(nextRank);

    const overlay = document.createElement('div');
    overlay.id = 'qp-rankup-overlay';
    overlay.className = 'qp-rankup-overlay';
    overlay.style.setProperty('--rank-color', nextRank.color);
    overlay.innerHTML = `
      <div class="qp-rankup-card">
        <div class="qp-rankup-badge">${T('rank_up')}</div>
        <div class="qp-rankup-stage">
          <div class="qp-rankup-burst"></div>
          <div class="qp-rankup-ring"></div>
          <div class="qp-rankup-emblem qp-rankup-old">${renderRankSvg(prevRank.tierKey, prevRank.div, 96)}</div>
          <div class="qp-rankup-emblem qp-rankup-new">${renderRankSvg(nextRank.tierKey, nextRank.div, 112)}</div>
        </div>
        <div class="qp-rankup-title" style="color:${nextRank.color};">${nextLbl}</div>
        <div class="qp-rankup-sub">${prevLbl} → ${nextLbl}</div>
        <button id="btn-close-rankup" type="button" class="btn-kahoot-primary h-10 px-6 rounded-xl font-bold text-sm mt-4">${T('continue_btn')}</button>
      </div>
    `;

    document.body.appendChild(overlay);
    playRankUpChime();

    const close = () => {
      overlay.classList.add('is-closing');
      setTimeout(() => overlay.remove(), 220);
    };

    overlay.querySelector('#btn-close-rankup').addEventListener('click', close);
    overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
  }

  function ensureModal() {
    let modal = document.getElementById('modal-gamification');
    if (modal) {
      const titleSpan = modal.querySelector('#gami-modal-title-text');
      if (titleSpan) titleSpan.textContent = T('gami_modal_title');
      return modal;
    }

    modal = document.createElement('div');
    modal.id = 'modal-gamification';
    modal.className = 'hidden fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5';
    modal.innerHTML = `
      <div class="w-full max-w-3xl max-h-[90vh] rounded-2xl bg-white border border-[#F5DCE7] flex flex-col overflow-hidden">
        <div class="px-5 py-3.5 border-b border-[#F5DCE7] flex items-center justify-between gap-3 shrink-0" style="background:linear-gradient(90deg,#FFF3F8 0%,#FFF9FC 100%);">
          <div class="flex items-center gap-2 font-bold text-base" style="color:#C93B76;">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="6"/><path d="M15.477 12.89 17 22l-5-3-5 3 1.523-9.11"/></svg>
            <span id="gami-modal-title-text">${T('gami_modal_title')}</span>
          </div>
          <button id="btn-close-gami-modal" type="button" class="w-8 h-8 rounded-lg border border-[#F5DCE7] bg-white text-[#8A6B80] hover:text-[#C93B76] hover:bg-[#FFF0F6] flex items-center justify-center transition">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>
        </div>
        <div id="gami-modal-body" class="p-4 sm:p-5 flex-1 min-h-0 overflow-y-auto space-y-5"></div>
      </div>
    `;
    document.body.appendChild(modal);

    const close = () => modal.classList.add('hidden');
    modal.querySelector('#btn-close-gami-modal').addEventListener('click', () => {
      if (SoundFX && SoundFX.click) SoundFX.click();
      close();
    });
    modal.addEventListener('click', (e) => { if (e.target === modal) close(); });

    return modal;
  }

  function openGamificationModal() {
    const modal = ensureModal();
    const body = modal.querySelector('#gami-modal-body');
    const data = loadData();
    const rank = getRankByRp(data.rp);
    const isRadiant = rank.tierKey === 'radiant';
    const curInDiv = isRadiant ? data.rp : (data.rp - rank.minRp);
    const pct = isRadiant ? 100 : Math.min(100, Math.round((curInDiv / RP_PER_DIV) * 100));
    const achievements = getAchievements(data);

    body.innerHTML = `
      <div class="rounded-2xl border border-[#F5DCE7] bg-[#FFF8FB] p-4 flex flex-col sm:flex-row items-center gap-4">
        <div class="w-20 h-20 rounded-2xl flex items-center justify-center shrink-0 border" style="background:${rank.bg};border-color:${rank.color}44;">
          ${renderRankSvg(rank.tierKey, rank.div, 64)}
        </div>
        <div class="flex-1 w-full space-y-2 text-center sm:text-left">
          <div class="flex flex-wrap items-center justify-center sm:justify-between gap-2">
            <div>
              <div class="text-lg font-bold text-[#3A2436]">${rankLabel(rank)}</div>
              <div class="text-xs text-[#8A6B80]">${T('total_rp_note', { rp: data.rp })}</div>
            </div>
            <span class="text-xs font-bold px-3 py-1 rounded-full" style="background:${rank.bg};color:${rank.color};">
              ${isRadiant ? T('max_rank') : T('rp_to_next', { n: RP_PER_DIV - curInDiv })}
            </span>
          </div>
          <div class="qp-rp-track h-2.5">
            <div class="qp-rp-fill" style="width:${pct}%;background:${rank.color};"></div>
          </div>
          <div class="text-[11px] text-[#8A6B80]">${T('rp_formula')}</div>
        </div>
      </div>

      <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div class="rounded-xl border border-[#F5DCE7] bg-white p-3 text-center">
          <div class="text-base font-bold text-[#F97316]">${T('streak_unit', { n: data.streak })}</div>
          <div class="text-xs text-[#8A6B80]">${T('cur_streak')}</div>
        </div>
        <div class="rounded-xl border border-[#F5DCE7] bg-white p-3 text-center">
          <div class="text-base font-bold text-[#3A2436]">${T('streak_unit', { n: data.bestStreak })}</div>
          <div class="text-xs text-[#8A6B80]">${T('best_streak')}</div>
        </div>
        <div class="rounded-xl border border-[#F5DCE7] bg-white p-3 text-center">
          <div class="text-base font-bold text-[#C93B76]">${fmtDur(data.totalPracticeSeconds)}</div>
          <div class="text-xs text-[#8A6B80]">${T('total_practice')}</div>
        </div>
        <div class="rounded-xl border border-[#F5DCE7] bg-white p-3 text-center">
          <div class="text-base font-bold text-[#3A2436]">${T('quizzes_unit', { n: data.quizzesCompleted })}</div>
          <div class="text-xs text-[#8A6B80]">${T('completed')}</div>
        </div>
      </div>

      <div class="space-y-2">
        <div class="font-bold text-sm text-[#3A2436]">${T('rank_roadmap')}</div>
        <div class="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-9 gap-2">
          ${TIERS.map((t, idx) => {
            const reached = rank.tierIndex >= idx;
            const isCurrent = rank.tierIndex === idx;
            const minTierRp = idx * 3 * RP_PER_DIV;
            return `
              <div class="rounded-xl border p-2 flex flex-col items-center text-center transition ${isCurrent ? 'border-[#C93B76] bg-[#FFF0F6]' : 'border-[#F5DCE7] bg-white'}" style="${reached ? '' : 'opacity:0.45;filter:grayscale(0.7);'}">
                ${renderRankSvg(t.key, isCurrent ? rank.div : (t.divs === 1 ? 1 : 3), 36)}
                <div class="text-[11px] font-bold text-[#3A2436] mt-1 leading-tight">${T('tier_' + t.key)}</div>
                <div class="text-[10px] text-[#8A6B80]">${minTierRp} RP</div>
              </div>`;
          }).join('')}
        </div>
      </div>

      <div class="space-y-2">
        <div class="font-bold text-sm text-[#3A2436]">${T('achievements')}</div>
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          ${achievements.map(a => `
            <div class="rounded-xl border p-3 flex items-start gap-2.5 ${a.done ? 'border-emerald-300 bg-emerald-50/50' : 'border-[#F5DCE7] bg-white opacity-65'}">
              <div class="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${a.done ? 'bg-emerald-500 text-white' : 'bg-[#FCE3EF] text-[#C93B76]'}">
                ${a.done
                  ? '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>'
                  : '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>'
                }
              </div>
              <div class="min-w-0">
                <div class="text-xs font-bold text-[#3A2436]">${a.title}</div>
                <div class="text-[11px] text-[#8A6B80] leading-snug mt-0.5">${a.desc}</div>
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    `;

    modal.classList.remove('hidden');
  }

  let sessionSecAccumulator = 0;
  setInterval(() => {
    const playView = document.getElementById('view-play');
    if (!playView || playView.classList.contains('hidden')) return;
    if (document.visibilityState !== 'visible') return;

    const data = loadData();
    data.totalPracticeSeconds = (data.totalPracticeSeconds || 0) + 1;
    data.todayPracticeSeconds = (data.todayPracticeSeconds || 0) + 1;
    saveData(data);

    sessionSecAccumulator++;
    if (sessionSecAccumulator >= 60) {
      sessionSecAccumulator = 0;
      addRpAndMarkStreak(5, '');
    }
  }, 1000);

  let lastRewardedGameRef = null;
  const resultsView = document.getElementById('view-results');
  if (resultsView) {
    const resObs = new MutationObserver(() => {
      if (resultsView.classList.contains('hidden')) return;
      const g = state.game;
      if (!g || g === lastRewardedGameRef) return;
      lastRewardedGameRef = g;

      const total = Array.isArray(g.queue) ? g.queue.length : 0;
      const answers = Array.isArray(g.answers) ? g.answers.filter(Boolean) : [];
      const correct = answers.filter(a => a.isCorrect).length;
      const accuracy = total > 0 ? (correct / total) : 0;

      const data = loadData();
      data.quizzesCompleted = (data.quizzesCompleted || 0) + 1;
      data.questionsAnswered = (data.questionsAnswered || 0) + answers.length;
      if (total > 0 && correct === total) {
        data.perfectQuizzes = (data.perfectQuizzes || 0) + 1;
      }
      saveData(data);

      const gainedRp = 30 + Math.round(accuracy * 40);
      addRpAndMarkStreak(gainedRp, T('quiz_done_reason'));
    });
    resObs.observe(resultsView, { attributes: true, attributeFilter: ['class'] });
  }

  ['view-home', 'view-account'].forEach(vid => {
    const node = document.getElementById(vid);
    if (!node) return;
    const obs = new MutationObserver(() => {
      if (!node.classList.contains('hidden')) renderAllRankUI();
    });
    obs.observe(node, { attributes: true, attributeFilter: ['class'] });
  });

  function init() { renderAllRankUI(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  QP.gamification = {
    openModal: openGamificationModal,
    refresh: renderAllRankUI,
    getData: loadData,
    previewRankUp: () => {
      const d = loadData();
      const cur = getRankByRp(d.rp);
      const curIdx = RANKS.findIndex(r => r.id === cur.id);
      const next = RANKS[Math.min(RANKS.length - 1, curIdx + 1)];
      showRankUpAnimation(cur, next);
    }
  };
})((window.QuizPop = window.QuizPop || {}));