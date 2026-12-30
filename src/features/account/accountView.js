(function (QP) {
  'use strict';

  const { AVATAR_COLORS } = QP.constants;
  const {
    state,
    getActiveUser,
    getUserInitials,
    registerUser,
    loginUser,
    logoutUser,
    updateActiveUserProfile,
    deleteActiveUser
  } = QP.store;
  const { escapeHtml } = QP.media;
  const { SoundFX } = QP;
  const { el, showToast } = QP.dom;
  const { icon } = QP.icons;

  let authMode = 'login';
  let selectedRegColor = AVATAR_COLORS[0];
  let selectedEditColor = AVATAR_COLORS[0];
  let pendingLoginUserId = null;
  let pendingDeleteAccount = false;

  let hooks = {
    onUserChanged: () => {}
  };

  /* qp_login_page_hooks */
  function getLoginSafeNextUrl() {
    try {
      const rawNext = new URLSearchParams(window.location.search).get('next') || '';
      if (rawNext.startsWith('/') && !rawNext.startsWith('//') && !rawNext.startsWith('/login')) {
        return rawNext;
      }
    } catch (_) {}
    return '/dashboard.html';
  }

  function ensureLoginPageBrand() {
    if (!el.modalAuth) return;
    ['qp-login-brand', 'qp-login-bg-decor', 'qp-login-kitty', 'qp-login-bunny', 'qp-login-card-corners'].forEach(id => {
      const old = document.getElementById(id);
      if (old) old.remove();
    });

    const isLoginPage = (document.body && document.body.dataset && document.body.dataset.page === 'login');
    el.modalAuth.classList.add('qp-cute-auth-modal');

    if (isLoginPage) {
      const decor = document.createElement('div');
      decor.id = 'qp-login-bg-decor';
      decor.setAttribute('aria-hidden', 'true');
    decor.innerHTML = `
      <span class="qp-lb-dots"></span>
      <span class="qp-lb-blob b1"></span>
      <span class="qp-lb-blob b2"></span>
      <span class="qp-lb-blob b3"></span>
      <svg class="qp-lb-cloud c1" viewBox="0 0 140 60" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M28 52H114C125 52 133 44 133 34C133 25 126 18 117 17C114 7 104 2 93 4C86 5 80 10 77 16C72 11 64 9 56 12C48 15 43 22 42 30C33 29 24 34 22 42C20 48 23 52 28 52Z" fill="#FFFFFF" fill-opacity="0.78"/>
      </svg>
      <svg class="qp-lb-cloud c2" viewBox="0 0 140 60" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M28 52H114C125 52 133 44 133 34C133 25 126 18 117 17C114 7 104 2 93 4C86 5 80 10 77 16C72 11 64 9 56 12C48 15 43 22 42 30C33 29 24 34 22 42C20 48 23 52 28 52Z" fill="#FFFFFF" fill-opacity="0.72"/>
      </svg>
      <span class="qp-lb-float f1">\u2726</span>
      <span class="qp-lb-float f2">\u2665</span>
      <span class="qp-lb-float f3">\u273f</span>
      <span class="qp-lb-float f4">\u2726</span>
      <span class="qp-lb-float f5">\u2665</span>
      <span class="qp-lb-float f6">\u273f</span>
      <span class="qp-lb-float f7">\u22c6</span>
      <span class="qp-lb-float f8">\u2665</span>
    `;
      el.modalAuth.insertBefore(decor, el.modalAuth.firstChild);
    }

    const card = Array.from(el.modalAuth.children).find(
      node => node.tagName === 'DIV' && node.id !== 'qp-login-bg-decor'
    );
    if (!card) return;
    card.classList.add('qp-login-card');

    const bunny = document.createElement('div');
    bunny.id = 'qp-login-bunny';
    bunny.setAttribute('aria-hidden', 'true');
    bunny.innerHTML = `
      <span class="qp-bunny-spark s1">\u2665</span>
      <span class="qp-bunny-spark s2">\u2726</span>
      <span class="qp-bunny-spark s3">\u273f</span>
      <svg viewBox="0 0 140 102" fill="none" xmlns="http://www.w3.org/2000/svg">
        <!-- Tai trai -->
        <g class="qp-bunny-ear-left">
          <path d="M51 49 C42 25 43 7 53 6 C62 6 65 23 63 46 Z" fill="#FFFDF9" stroke="#9D3B6E" stroke-width="2.6" stroke-linejoin="round"/>
          <path d="M53 44 C47 26 48 13 53 12 C58 12 60 24 59 42 Z" fill="#FBCFE8"/>
        </g>
        <!-- Tai phai hoi nghieng sieu cute -->
        <g class="qp-bunny-ear-right">
          <path d="M78 46 C80 23 87 7 97 10 C106 13 102 31 91 50 Z" fill="#FFFDF9" stroke="#9D3B6E" stroke-width="2.6" stroke-linejoin="round"/>
          <path d="M81 43 C83 25 88 14 94 16 C99 18 96 31 89 45 Z" fill="#FBCFE8"/>
        </g>
        <!-- Dau tho mochi tron mum mim -->
        <path d="M34 75 C34 49 48 41 70 41 C92 41 106 49 106 75 C106 85 97 89 70 89 C43 89 34 85 34 75 Z" fill="#FFFDF9" stroke="#9D3B6E" stroke-width="2.6"/>
        <!-- Chom long nho xinh tren tran -->
        <path d="M65 42 C67 36.5 72 36.5 73 41.5" stroke="#9D3B6E" stroke-width="2.2" stroke-linecap="round"/>
        <path d="M71 41.5 C73.5 38 76.5 39 76 42.5" stroke="#9D3B6E" stroke-width="2" stroke-linecap="round"/>
        <!-- No hong nho gan tai phai -->
        <g>
          <path d="M88 45 C80 39 79 50 87 47 Z" fill="#F472B6" stroke="#9D3B6E" stroke-width="1.7" stroke-linejoin="round"/>
          <path d="M90 46 C98 40 99 51 90 48 Z" fill="#F472B6" stroke="#9D3B6E" stroke-width="1.7" stroke-linejoin="round"/>
          <circle cx="88.5" cy="46.5" r="2.8" fill="#EC4899" stroke="#9D3B6E" stroke-width="1.6"/>
        </g>
        <!-- Mat long lanh chop chop -->
        <g class="qp-bunny-eyes">
          <circle cx="55" cy="65" r="4.1" fill="#3A2436"/>
          <circle cx="53.6" cy="63.4" r="1.45" fill="#FFFFFF"/>
          <circle cx="56.4" cy="66.6" r="0.7" fill="#FFFFFF"/>
          <circle cx="85" cy="65" r="4.1" fill="#3A2436"/>
          <circle cx="83.6" cy="63.4" r="1.45" fill="#FFFFFF"/>
          <circle cx="86.4" cy="66.6" r="0.7" fill="#FFFFFF"/>
        </g>
        <!-- Ma hong -->
        <ellipse cx="45" cy="72" rx="6" ry="3.2" fill="#F9A8D4" opacity="0.82"/>
        <ellipse cx="95" cy="72" rx="6" ry="3.2" fill="#F9A8D4" opacity="0.82"/>
        <!-- Mui hong & mieng :3 -->
        <path d="M67.6 69.4 C67.6 67.8 72.4 67.8 72.4 69.4 C72.4 71 70 72.4 70 72.4 C70 72.4 67.6 71 67.6 69.4 Z" fill="#EC4899"/>
        <path d="M64.5 75 C66.5 77.8 69 77.2 70 74.5 C71 77.2 73.5 77.8 75.5 75" stroke="#3A2436" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
        <!-- Hai ban chan bam len mep the -->
        <ellipse cx="47" cy="90" rx="9.5" ry="6.2" fill="#FFFDF9" stroke="#9D3B6E" stroke-width="2.4"/>
        <ellipse cx="93" cy="90" rx="9.5" ry="6.2" fill="#FFFDF9" stroke="#9D3B6E" stroke-width="2.4"/>
        <circle cx="47" cy="91.2" r="2.4" fill="#FBCFE8"/>
        <circle cx="93" cy="91.2" r="2.4" fill="#FBCFE8"/>
      </svg>
    `;
    card.insertBefore(bunny, card.firstChild);

    const corners = document.createElement('div');
    corners.id = 'qp-login-card-corners';
    corners.setAttribute('aria-hidden', 'true');
    corners.innerHTML = `
      <span class="qp-cc tl">\u273f</span>
      <span class="qp-cc tr">\u2726</span>
      <span class="qp-cc bl">\u2726</span>
      <span class="qp-cc br">\u2665</span>
    `;
    card.appendChild(corners);

    let cuteClose = card.querySelector('#qp-cute-modal-close');
    if (!cuteClose) {
      cuteClose = document.createElement('button');
      cuteClose.id = 'qp-cute-modal-close';
      cuteClose.type = 'button';
      cuteClose.title = '\u0110\u00f3ng';
      cuteClose.setAttribute('aria-label', '\u0110\u00f3ng');
      cuteClose.innerHTML = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';
      cuteClose.addEventListener('click', () => closeAuthModal());
      card.appendChild(cuteClose);
    }
    if (isLoginPage || /\/login(\.html)?$/i.test(window.location.pathname)) {
      cuteClose.remove();
      if (el.authCloseBtn) el.authCloseBtn.style.display = 'none';
    } else {
      cuteClose.classList.remove('hidden');
    }

    const bodyPane = card.querySelector('.p-5');
    if (bodyPane) {
      const oldHero = bodyPane.querySelector('#qp-login-card-brand');
      if (oldHero) oldHero.remove();
      const hero = document.createElement('div');
      hero.id = 'qp-login-card-brand';
      hero.innerHTML = `
        <h1 class="qp-login-title">H\u1ecdc Th\u1ea7y Kh\u00f4ng T\u00e0y H\u1ecdc B\u1ea1n</h1>
        <div class="qp-login-subtitle-pill">
          <span class="qp-pill-icon">\u273f</span>
          <span class="qp-login-subtitle">C\u1ea7n C\u00f9 B\u00f9 Si\u00eang N\u0103ng</span>
          <span class="qp-pill-icon">\u273f</span>
        </div>
      `;
      bodyPane.insertBefore(hero, bodyPane.firstChild);
    }

    ['auth-login-password', 'auth-reg-password'].forEach(pid => {
      const inp = document.getElementById(pid);
      if (!inp || inp.dataset.qpEyeBound) return;
      inp.dataset.qpEyeBound = '1';
      const wrap = document.createElement('div');
      wrap.className = 'qp-pw-wrap';
      inp.parentNode.insertBefore(wrap, inp);
      wrap.appendChild(inp);
      const eyeBtn = document.createElement('button');
      eyeBtn.type = 'button';
      eyeBtn.className = 'qp-pw-toggle';
      eyeBtn.setAttribute('aria-label', 'Hi\u1ec7n/An m\u1eadt kh\u1ea9u');
      const eyeOpen = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7z"/><circle cx="12" cy="12" r="3"/></svg>';
      const eyeOff  = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/></svg>';
      eyeBtn.innerHTML = eyeOpen;
      eyeBtn.addEventListener('click', () => {
        const show = inp.type === 'password';
        inp.type = show ? 'text' : 'password';
        eyeBtn.innerHTML = show ? eyeOff : eyeOpen;
      });
      wrap.appendChild(eyeBtn);
    });
  }

  function configureAccountHooks(nextHooks) {
    const merged = { ...hooks, ...nextHooks };
    const origChanged = merged.onUserChanged;
    merged.onUserChanged = function (...args) {
      const curPage = (document.body && document.body.dataset && document.body.dataset.page) || '';
      const active = typeof getActiveUser === 'function' ? getActiveUser() : null;
      if (window.location.protocol !== 'file:') {
        if (curPage === 'login' && active) {
          window.location.replace(getLoginSafeNextUrl());
          return;
        }
        const _isGuestPlayLink = /(play|results)/.test(window.location.pathname) && /[?&](exam|share)=/.test(window.location.search); if (curPage !== 'login' && !active && !window.__qpGuestSharedMode && !_isGuestPlayLink) {
          window.location.replace('/login.html');
          return;
        }
      }
      if (typeof origChanged === 'function') {
        return origChanged.apply(this, args);
      }
    };
    hooks = merged;
  }

  function updateHeaderUserPill() {
    const user = getActiveUser();
    if (!el.headerUserPill) return;
    if (user) {
      if (user.avatarDataUrl) {
        el.headerUserAvatar.textContent = '';
        el.headerUserAvatar.style.background = `${user.avatarColor || '#46178F'} url("${user.avatarDataUrl}") center/cover no-repeat`;
      } else {
        el.headerUserAvatar.textContent = getUserInitials(user.displayName);
        el.headerUserAvatar.style.background = user.avatarColor || '#46178F';
      }
      el.headerUserName.textContent = user.displayName;
    } else {
      el.headerUserAvatar.textContent = '?';
      el.headerUserAvatar.style.background = '#94A3B8';
      el.headerUserName.textContent = 'Đăng nhập';
    }
  }

  function openAuthModal(preferredMode = null, locked = false) {
    const curPage = (document.body && document.body.dataset && document.body.dataset.page) || '';
    const _isGuestPlayModal = /(play|results)/.test(window.location.pathname) && /[?&](exam|share)=/.test(window.location.search); if (_isGuestPlayModal && (locked || window.__qpGuestSharedMode)) { return; } if (window.location.protocol !== 'file:' && curPage !== 'login' && !getActiveUser() && !_isGuestPlayModal) {
      const curFull = window.location.pathname + window.location.search + window.location.hash;
      const qs = new URLSearchParams();
      if (curFull && curFull !== '/' && curFull !== '/index.html' && curFull !== '/dashboard.html' && !curFull.startsWith('/login') && !curFull.startsWith('/account')) {
        qs.set('next', curFull);
      }
      if (preferredMode === 'register') qs.set('mode', 'register');
      const qStr = qs.toString();
      window.location.replace('/login.html' + (qStr ? '?' + qStr : ''));
      return;
    }
    ensureLoginPageBrand();
    pendingLoginUserId = null;
    if (preferredMode) {
      authMode = preferredMode;
    } else {
      authMode = state.users.length > 0 ? 'login' : 'register';
    }
    selectedRegColor = AVATAR_COLORS[state.users.length % AVATAR_COLORS.length];

    el.authCloseBtn.classList.toggle('hidden', locked || !getActiveUser());
    const _cuteCloseBtn = document.getElementById('qp-cute-modal-close');
    if (_cuteCloseBtn) {
      const _isLogin = (document.body && document.body.dataset && document.body.dataset.page === 'login');
      _cuteCloseBtn.classList.toggle('hidden', _isLogin || locked || !getActiveUser());
    }
    el.modalAuth.dataset.locked = (locked || !getActiveUser()) ? '1' : '0';
    el.authErrorBox.classList.add('hidden');
    el.modalAuth.classList.remove('hidden');
    renderAuthModal();
  }

  function closeAuthModal() {
    if (el.modalAuth.dataset.locked === '1' && !getActiveUser()) return;
    el.modalAuth.classList.add('hidden');
    pendingLoginUserId = null;
  }

  function showAuthError(msg) {
    el.authErrorBox.textContent = msg;
    el.authErrorBox.classList.remove('hidden');
  }

  function renderAuthModal() {
    el.authErrorBox.classList.add('hidden');
    const isLogin = authMode === 'login';

    el.authTabLogin.style.background = isLogin ? '#46178F' : 'transparent';
    el.authTabLogin.style.color = isLogin ? '#FFFFFF' : '';
    el.authTabRegister.style.background = !isLogin ? '#46178F' : 'transparent';
    el.authTabRegister.style.color = !isLogin ? '#FFFFFF' : '';
    el.authTabLogin.classList.toggle('is-tab-active', isLogin);
    el.authTabRegister.classList.toggle('is-tab-active', !isLogin);

    el.authLoginPane.classList.toggle('hidden', !isLogin);
    el.authRegisterPane.classList.toggle('hidden', isLogin);

    if (isLogin) {
      if (state.users.length === 0) {
        el.authSavedUsersList.innerHTML = `<div class="p-3 rounded-xl bg-[var(--background,#F6F7FB)] border border-dashed border-[var(--border,#E5E7EB)] text-xs text-center text-[var(--muted-foreground,#64748B)]">Chưa có tài khoản</div>`;
      } else {
        el.authSavedUsersList.innerHTML = state.users.map(u => {
          const isCurrent = u.id === state.activeUserId;
          const isSelected = pendingLoginUserId === u.id;
          return `
            <button type="button" data-quick-login="${escapeHtml(u.id)}" class="w-full text-left p-2.5 rounded-xl border transition flex items-center justify-between gap-2.5" style="${isSelected ? 'border-color:#E11D74;background:rgba(236,72,153,0.08);' : 'border-color:var(--border,#E5E7EB);background:var(--background,#F6F7FB);'}">
              <div class="flex items-center gap-2.5 min-w-0">
                <div class="w-9 h-9 rounded-full text-white font-black text-xs flex items-center justify-center shrink-0" style="background:${escapeHtml(u.avatarColor || '#46178F')};">${escapeHtml(getUserInitials(u.displayName))}</div>
                <div class="min-w-0">
                  <div class="font-extrabold text-sm truncate">${escapeHtml(u.displayName)}</div>
                  <div class="text-[11px] text-[var(--muted-foreground,#64748B)] truncate inline-flex items-center gap-1">@${escapeHtml(u.username)} ${u.passwordHash ? icon('lock', 11) : ''}</div>
                </div>
              </div>
              ${isCurrent ? `<span class="text-[10px] font-black px-2 py-0.5 rounded-full text-white shrink-0" style="background:#26890C;">Đang dùng</span>` : `<span class="text-purple-700 shrink-0">${icon('arrowRight', 15)}</span>`}
            </button>`;
        }).join('');

        el.authSavedUsersList.querySelectorAll('[data-quick-login]').forEach(btn => {
          btn.addEventListener('click', async () => {
            const uid = btn.dataset.quickLogin;
            const user = state.users.find(x => x.id === uid);
            if (!user) return;
            const savedPw = QP.store && QP.store.getSavedPassword ? QP.store.getSavedPassword(user.username) : '';
            if (!user.passwordHash || savedPw) {
              const res = await loginUser(user.id, savedPw || '');
              if (res.ok) {
                SoundFX.click();
                el.modalAuth.classList.add('hidden');
                showToast(`Xin chào, ${res.user.displayName}`, 'success');
                hooks.onUserChanged();
                return;
              }
              if (savedPw && QP.store && QP.store.clearSavedPassword) {
                QP.store.clearSavedPassword(user.username);
              }
            }
            {
              pendingLoginUserId = user.id;
              el.authLoginUsername.value = user.username;
              el.authLoginPassword.value = '';
              renderAuthModal();
              el.authLoginPassword.focus();
            }
          });
        });
      }
    } else {
      el.authRegColors.innerHTML = AVATAR_COLORS.map(c => `
        <button type="button" data-reg-color="${c}" class="w-7 h-7 rounded-full transition transform hover:scale-110" style="background:${c};${selectedRegColor === c ? 'box-shadow:0 0 0 3px #FFFFFF, 0 0 0 5px #111827;' : ''}"></button>
      `).join('');
      el.authRegColors.querySelectorAll('[data-reg-color]').forEach(btn => {
        btn.addEventListener('click', () => {
          selectedRegColor = btn.dataset.regColor;
          renderAuthModal();
        });
      });
    }
  }

  function renderAccountView() {
    updateHeaderUserPill();
    pendingDeleteAccount = false;
    const user = getActiveUser();

    if (!user) {
      openAuthModal(null, true);
      return;
    }

    selectedEditColor = user.avatarColor || '#46178F';

    if (user.avatarDataUrl) {
      el.accAvatarLarge.textContent = '';
      el.accAvatarLarge.style.background = `${selectedEditColor} url("${user.avatarDataUrl}") center/cover no-repeat`;
    } else {
      el.accAvatarLarge.textContent = getUserInitials(user.displayName);
      el.accAvatarLarge.style.background = selectedEditColor;
    }
    el.accDisplayNameHeading.textContent = user.displayName;
    el.accUsernameHeading.innerHTML = `<span class="inline-flex items-center gap-1.5">@${escapeHtml(user.username)} ${user.passwordHash ? icon('lock', 13) : ''}</span>`;

    if (el.accStorageBanner) {
      if (state.storageMode === 'disk') {
        el.accStorageBanner.style.background = 'rgba(38,137,12,0.09)';
        el.accStorageBanner.style.borderColor = 'rgba(38,137,12,0.35)';
        el.accStorageBanner.style.color = '#1E6F09';
        el.accStorageBanner.innerHTML = `<span class="inline-flex items-center gap-2">${icon('folder', 15)}<code>data/users/${escapeHtml(user.username)}/</code></span>`;
      } else {
        el.accStorageBanner.style.background = 'rgba(216,158,0,0.10)';
        el.accStorageBanner.style.borderColor = 'rgba(216,158,0,0.4)';
        el.accStorageBanner.style.color = '#92400E';
        el.accStorageBanner.innerHTML = `<span class="inline-flex items-center gap-2">${icon('folder', 15)}<span>Chạy <code>Mo-QuizPop.bat</code> để lưu vào <code>data/users/${escapeHtml(user.username)}/</code></span></span>`;
      }
    }

    el.accStatLibrary.textContent = String(state.library.length);
    el.accStatTrash.textContent = String(state.trash.length);

    const totalQs = state.library.reduce((acc, item) => {
      const p = QP.parser.parseExamText(item.rawText);
      return acc + p.allQuestions.length;
    }, 0);
    el.accStatQuestions.textContent = String(totalQs);

    el.accEditNameInput.value = user.displayName;
    el.accEditPasswordInput.value = '';
    el.accRemovePasswordBtn.classList.toggle('hidden', !user.passwordHash);
    el.accDeleteBtn.innerHTML = `${icon('trash', 14)}<span>Xóa tài khoản</span>`;

    renderEditColorPicker();
    renderSwitchUsersList();
  }

  function renderEditColorPicker() {
    el.accEditColors.innerHTML = AVATAR_COLORS.map(c => `
      <button type="button" data-edit-color="${c}" class="w-7 h-7 rounded-full transition transform hover:scale-110" style="background:${c};${selectedEditColor === c ? 'box-shadow:0 0 0 3px #FFFFFF, 0 0 0 5px #111827;' : ''}"></button>
    `).join('');
    el.accEditColors.querySelectorAll('[data-edit-color]').forEach(btn => {
      btn.addEventListener('click', () => {
        selectedEditColor = btn.dataset.editColor;
        el.accAvatarLarge.style.background = selectedEditColor;
        renderEditColorPicker();
      });
    });
  }

  function renderSwitchUsersList() {
    if (state.users.length === 0) {
      el.accSwitchList.innerHTML = '';
      return;
    }
    el.accSwitchList.innerHTML = state.users.map(u => {
      const isCurr = u.id === state.activeUserId;
      return `
        <div class="p-3 rounded-2xl border flex items-center justify-between gap-3" style="${isCurr ? 'border-color:#E11D74;background:rgba(236,72,153,0.07);' : 'border-color:var(--border,#E5E7EB);background:var(--background,#F6F7FB);'}">
          <div class="flex items-center gap-3 min-w-0">
            <div class="w-10 h-10 rounded-full text-white font-black text-sm flex items-center justify-center shrink-0" style="${u.avatarDataUrl ? `background:${escapeHtml(u.avatarColor || '#46178F')} url('${escapeHtml(u.avatarDataUrl)}') center/cover no-repeat;` : `background:${escapeHtml(u.avatarColor || '#46178F')};`}">${u.avatarDataUrl ? '' : escapeHtml(getUserInitials(u.displayName))}</div>
            <div class="min-w-0">
              <div class="font-extrabold text-sm truncate">${escapeHtml(u.displayName)}</div>
              <div class="text-xs text-[var(--muted-foreground,#64748B)] truncate inline-flex items-center gap-1">@${escapeHtml(u.username)} ${u.passwordHash ? icon('lock', 11) : ''}</div>
            </div>
          </div>
          ${isCurr
            ? `<span class="text-xs font-extrabold px-2.5 py-1 rounded-full text-white shrink-0" style="background:#26890C;">Đang dùng</span>`
            : `<button type="button" data-acc-switch="${escapeHtml(u.id)}" class="px-3 py-1.5 rounded-xl border border-[var(--border,#E5E7EB)] bg-[var(--card,#FFFFFF)] font-bold text-xs hover:border-purple-400 shrink-0">Đổi</button>`}
        </div>`;
    }).join('');

    el.accSwitchList.querySelectorAll('[data-acc-switch]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const uid = btn.dataset.accSwitch;
        const target = state.users.find(u => u.id === uid);
        if (!target) return;
        const savedPw = QP.store && QP.store.getSavedPassword ? QP.store.getSavedPassword(target.username) : '';
        if (!target.passwordHash || savedPw) {
          const res = await loginUser(target.id, savedPw || '');
          if (res.ok) {
            SoundFX.click();
            showToast(`Đã chuyển: ${res.user.displayName}`, 'success');
            hooks.onUserChanged();
            return;
          }
          if (savedPw && QP.store && QP.store.clearSavedPassword) {
            QP.store.clearSavedPassword(target.username);
          }
        }
        {
          openAuthModal('login', false);
          pendingLoginUserId = target.id;
          el.authLoginUsername.value = target.username;
          el.authLoginPassword.value = '';
          renderAuthModal();
          el.authLoginPassword.focus();
        }
      });
    });
  }

  function bindAccountEvents() {
    el.authCloseBtn.addEventListener('click', closeAuthModal);
    el.modalAuth.addEventListener('click', (e) => {
      if (e.target === el.modalAuth) closeAuthModal();
    });

    el.authTabLogin.addEventListener('click', () => { authMode = 'login'; renderAuthModal(); });
    el.authTabRegister.addEventListener('click', () => { authMode = 'register'; renderAuthModal(); });

    el.authLoginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const res = await loginUser(el.authLoginUsername.value, el.authLoginPassword.value);
      if (!res.ok) { showAuthError(res.error); return; }
      SoundFX.click();
      el.authLoginPassword.value = '';
      el.modalAuth.classList.add('hidden');
      showToast(`Xin chào, ${res.user.displayName}`, 'success');
      hooks.onUserChanged();
    });

    el.authRegisterForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const res = await registerUser({
        displayName: el.authRegName.value,
        username: el.authRegUsername.value,
        password: el.authRegPassword.value,
        avatarColor: selectedRegColor
      });
      if (!res.ok) { showAuthError(res.error); return; }
      SoundFX.click();
      el.authRegName.value = '';
      el.authRegUsername.value = '';
      el.authRegPassword.value = '';
      el.modalAuth.classList.add('hidden');
      showToast(`Đã tạo: ${res.user.displayName}`, 'success');
      hooks.onUserChanged();
    });

    el.accProfileForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const res = await updateActiveUserProfile({
        displayName: el.accEditNameInput.value,
        avatarColor: selectedEditColor,
        newPassword: el.accEditPasswordInput.value
      });
      if (!res.ok) { showToast(res.error, 'error'); return; }
      SoundFX.click();
      showToast('Đã lưu thay đổi', 'success');
      renderAccountView();
      hooks.onUserChanged();
    });

    el.accRemovePasswordBtn.addEventListener('click', async () => {
      const res = await updateActiveUserProfile({
        displayName: el.accEditNameInput.value || getActiveUser()?.displayName,
        avatarColor: selectedEditColor,
        clearPassword: true
      });
      if (res.ok) {
        SoundFX.click();
        showToast('Đã gỡ mật khẩu', 'info');
        renderAccountView();
      }
    });

    el.accAddAccountBtn.addEventListener('click', () => openAuthModal('register', false));

    el.accLogoutBtn.addEventListener('click', async () => {
      SoundFX.click();
      await logoutUser();
      showToast('Đã đăng xuất', 'info');
      hooks.onUserChanged();
      openAuthModal(state.users.length > 0 ? 'login' : 'register', true);
    });

    el.accDeleteBtn.addEventListener('click', async () => {
      if (!pendingDeleteAccount) {
        pendingDeleteAccount = true;
        el.accDeleteBtn.innerHTML = `${icon('alert', 14)}<span>Xác nhận xóa?</span>`;
        return;
      }
      SoundFX.click();
      await deleteActiveUser();
      pendingDeleteAccount = false;
      showToast('Đã xóa tài khoản', 'info');
      hooks.onUserChanged();
      openAuthModal(state.users.length > 0 ? 'login' : 'register', true);
    });
  }

  QP.accountView = {
    configureAccountHooks,
    updateHeaderUserPill,
    openAuthModal,
    closeAuthModal,
    renderAccountView,
    bindAccountEvents
  };
})((window.QuizPop = window.QuizPop || {}));