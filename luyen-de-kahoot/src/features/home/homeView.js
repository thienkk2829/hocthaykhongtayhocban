(function (QP) {
  'use strict';

  const { state, getActiveUser, sortLibrary } = QP.store;
  const { parseExamText } = QP.parser;
  const { escapeHtml } = QP.media;
  const { SoundFX } = QP;
  const { el, showToast } = QP.dom;
  const { icon } = QP.icons;
  const { formatDateTime, formatDateTimeFull, formatRelativeOpened, openExamDetailModal } = QP.examDetailModal;

  let hooks = {
    onCreateNewExam: () => {},
    onOpenEditor: () => {},
    onOpenCards: () => {},
    onOpenLobby: () => {},
    onOpenLibrary: () => {},
    onOpenTrash: () => {},
    onOpenAccount: () => {},
    onImportFile: () => {},
    onOpenExamSettings: () => {},
    onLoadExamFromLibrary: () => {}
  };

  function configureHomeHooks(nextHooks) {
    hooks = { ...hooks, ...nextHooks };
  }

  function buildProgressPillHtml(attempts) {
    const count = attempts.length;
    if (count === 0) return '';
    const latest = attempts[count - 1];
    const prev = count > 1 ? attempts[count - 2] : null;
    if (prev) {
      const diff = latest.accuracy - prev.accuracy;
      if (diff > 0) {
        return `<span class="px-2 py-0.5 rounded-md font-bold inline-flex items-center gap-1" style="background:rgba(38,137,12,0.12);color:#26890C;">${icon('trendUp', 12)}<span>${latest.accuracy}% (+${diff}%)</span></span>`;
      }
      if (diff < 0) {
        return `<span class="px-2 py-0.5 rounded-md font-bold inline-flex items-center gap-1" style="background:rgba(226,27,60,0.11);color:#E21B3C;">${icon('trendDown', 12)}<span>${latest.accuracy}% (${diff}%)</span></span>`;
      }
      return `<span class="px-2 py-0.5 rounded-md font-bold inline-flex items-center gap-1" style="background:rgba(100,116,139,0.12);color:#475569;">${icon('minus', 11)}<span>${latest.accuracy}% (0%)</span></span>`;
    }
    return `<span class="px-2 py-0.5 rounded-md font-bold inline-flex items-center gap-1" style="background:rgba(19,104,206,0.10);color:#1368CE;"><span>${latest.accuracy}%</span></span>`;
  }

  function buildOpenedPillHtml(ts) {
    if (!ts) return '';
    return `<span class="px-2 py-0.5 rounded-md font-bold inline-flex items-center gap-1" style="background:rgba(225,29,116,0.10);color:#BE185D;" title="Mở lúc ${escapeHtml(formatDateTimeFull(ts))}">${icon('clock', 11)}<span data-opened-at="${ts}">${escapeHtml(formatRelativeOpened(ts))}</span></span>`;
  }

  function renderExamPickerList(query = '') {
    sortLibrary();
    const listEl = document.getElementById('mpe-list');
    const countEl = document.getElementById('mpe-count-badge');
    const searchWrap = document.getElementById('mpe-search-wrap');
    if (!listEl) return;

    const totalExams = state.library.length;
    if (countEl) countEl.textContent = `${totalExams} đề`;
    if (searchWrap) searchWrap.classList.toggle('hidden', totalExams === 0);

    if (totalExams === 0) {
      listEl.innerHTML = `
        <div class="py-10 px-4 text-center space-y-3 rounded-2xl border border-dashed border-[var(--border,#E5E7EB)] bg-[var(--background,#F6F7FB)]">
          <div class="w-12 h-12 mx-auto rounded-2xl flex items-center justify-center" style="background:rgba(70,23,143,0.10);color:#46178F;">${icon('folder', 24)}</div>
          <div class="font-extrabold text-sm">Chưa có bộ đề nào trong Kho đề</div>
          <p class="text-xs text-[var(--muted-foreground,#64748B)]">Hãy tạo đề mới hoặc nhập file đề để bắt đầu luyện tập.</p>
        </div>`;
      return;
    }

    const q = (query || '').trim().toLowerCase();
    const filtered = q
      ? state.library.filter(item =>
          (item.title || '').toLowerCase().includes(q) ||
          (item.rawText || '').toLowerCase().includes(q)
        )
      : state.library;

    if (filtered.length === 0) {
      listEl.innerHTML = `<div class="py-8 text-center text-xs font-semibold text-[var(--muted-foreground,#64748B)]">Không tìm thấy bộ đề phù hợp với "${escapeHtml(query.trim())}"</div>`;
      return;
    }

    listEl.innerHTML = filtered.map(item => {
      const p = parseExamText(item.rawText);
      const imgCount = Object.values(item.questionExtras || {}).filter(e => e && e.image).length;
      const attempts = Array.isArray(item.attempts) ? item.attempts : [];
      const dateTimeStr = formatDateTime(item.updatedAt || item.createdAt || Date.now());
      const isCurrent = item.id === state.currentExamId;
      const isPlayable = p.validCount > 0;
      const progressPill = buildProgressPillHtml(attempts);
      const openedPill = buildOpenedPillHtml(item.lastOpenedAt);

      return `
        <div data-mpe-card="${escapeHtml(item.id)}" data-mpe-playable="${isPlayable ? '1' : '0'}" role="button" tabindex="0" class="group rounded-2xl border p-3.5 bg-[var(--card,#FFFFFF)] hover:bg-[var(--background,#F6F7FB)] transition flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer">
          <div class="min-w-0 space-y-1.5">
            <div class="flex items-center gap-2 min-w-0">
              <div class="font-extrabold text-sm sm:text-base truncate group-hover:text-purple-800 transition">${escapeHtml(item.title || 'Chưa đặt tên')}</div>
            </div>
            <div class="flex flex-wrap items-center gap-1.5 text-[11.5px] text-[var(--muted-foreground,#64748B)]">
              <span class="px-2 py-0.5 rounded-md bg-[var(--background,#F6F7FB)] border border-[var(--border,#E5E7EB)] font-semibold">${p.sections.length} phần • ${p.validCount} câu</span>
              ${imgCount > 0 ? `<span class="px-2 py-0.5 rounded-md bg-pink-500/10 text-pink-600 font-semibold inline-flex items-center gap-1">${icon('image', 11)}<span>${imgCount}</span></span>` : ''}
              <span class="px-2 py-0.5 rounded-md bg-purple-500/10 text-purple-700 font-bold inline-flex items-center gap-1">${icon('check', 11)}<span>Đã làm ${attempts.length} lần</span></span>
              ${progressPill}
              ${openedPill}
              <span class="inline-flex items-center gap-1">${icon('clock', 11)}<span>${escapeHtml(dateTimeStr)}</span></span>
            </div>
          </div>

          <div class="flex items-center gap-1.5 shrink-0">
            ${isPlayable
              ? `<span class="btn-3d btn-kahoot-green h-8 px-3.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5">${icon('play', 12)}<span>Chọn luyện</span></span>`
              : `<button type="button" data-mpe-edit="${escapeHtml(item.id)}" class="h-8 px-3 rounded-xl border border-amber-300 bg-amber-50 text-amber-700 text-xs font-bold inline-flex items-center gap-1 hover:bg-amber-100 transition">${icon('edit', 13)}<span>Chưa đủ câu • Sửa</span></button>`
            }
          </div>
        </div>`;
    }).join('');

    listEl.querySelectorAll('[data-mpe-edit]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = btn.dataset.mpeEdit;
        closeExamPickerModal();
        SoundFX.click();
        hooks.onLoadExamFromLibrary(id, 'editor');
      });
    });

    listEl.querySelectorAll('[data-mpe-card]').forEach(card => {
      const pick = () => {
        const id = card.dataset.mpeCard;
        const playable = card.dataset.mpePlayable === '1';
        if (!playable) {
          showToast('Bộ đề này chưa có câu hỏi hợp lệ — hãy sửa để bổ sung đáp án (*)!', 'error');
          return;
        }
        closeExamPickerModal();
        SoundFX.click();
        hooks.onLoadExamFromLibrary(id, 'lobby');
      };
      card.addEventListener('click', pick);
      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          pick();
        }
      });
    });
  }

  function openExamPickerModal() {
    const modal = document.getElementById('modal-pick-exam');
    if (!modal) {
      hooks.onOpenLobby();
      return;
    }
    const searchInput = document.getElementById('mpe-search-input');
    if (searchInput) searchInput.value = '';
    renderExamPickerList('');
    modal.classList.remove('hidden');
    if (searchInput && state.library.length > 3) {
      setTimeout(() => searchInput.focus(), 40);
    }
  }

  function closeExamPickerModal() {
    const modal = document.getElementById('modal-pick-exam');
    if (modal) modal.classList.add('hidden');
  }

  function renderHome() {
    sortLibrary();
    const user = getActiveUser();
    const parsed = state.parsed || parseExamText(state.rawText);

    if (el.homeGreeting) el.homeGreeting.textContent = user ? user.displayName : '';
    if (el.homeLibrarySub) el.homeLibrarySub.textContent = `${state.library.length} đề`;
    if (el.homeCardsSub) el.homeCardsSub.textContent = `${parsed.allQuestions.length} câu`;
    if (el.homeTrashSub) el.homeTrashSub.textContent = `${state.trash.length} đề`;
    if (el.homeAccountSub) el.homeAccountSub.textContent = user ? `@${user.username}` : 'Đăng nhập';

    const hasExams = state.library.length > 0;
    if (el.homeResumeEmpty) el.homeResumeEmpty.classList.toggle('hidden', hasExams);
    if (el.homeExamsSection) el.homeExamsSection.classList.toggle('hidden', !hasExams);
    if (el.homeExamsCount) el.homeExamsCount.textContent = `${state.library.length} đề`;

    if (hasExams && el.homeExamsList) {
      el.homeExamsList.innerHTML = state.library.map(item => {
        const p = parseExamText(item.rawText);
        const imgCount = Object.values(item.questionExtras || {}).filter(e => e && e.image).length;
        const attempts = Array.isArray(item.attempts) ? item.attempts : [];
        const attemptCount = attempts.length;
        const dateTimeStr = formatDateTime(item.updatedAt || item.createdAt || Date.now());
        const isCurrent = item.id === state.currentExamId;
        const progressPill = buildProgressPillHtml(attempts);
        const openedPill = buildOpenedPillHtml(item.lastOpenedAt);

        return `
          <div class="bg-[var(--card,#FFFFFF)] border rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 shadow-2xs transition hover:shadow-md">
            <div class="min-w-0 space-y-1.5">
              <div class="flex items-center gap-2 min-w-0">
                <div class="font-extrabold text-sm sm:text-base truncate">${escapeHtml(item.title || 'Chưa đặt tên')}</div>
              </div>
              <div class="flex flex-wrap items-center gap-1.5 text-xs text-[var(--muted-foreground,#64748B)]">
                <span class="px-2 py-0.5 rounded-md bg-[var(--background,#F6F7FB)] border border-[var(--border,#E5E7EB)] font-semibold">${p.sections.length} phần • ${p.validCount} câu</span>
                ${imgCount > 0 ? `<span class="px-2 py-0.5 rounded-md bg-pink-500/10 text-pink-600 font-semibold inline-flex items-center gap-1">${icon('image', 12)}<span>${imgCount}</span></span>` : ''}
                <span class="px-2 py-0.5 rounded-md bg-[var(--background,#F6F7FB)] border border-[var(--border,#E5E7EB)] font-semibold inline-flex items-center gap-1">${icon('clock', 12)}<span>${escapeHtml(dateTimeStr)}</span></span>
                <span class="px-2 py-0.5 rounded-md bg-purple-500/10 text-purple-700 font-bold inline-flex items-center gap-1">${icon('check', 12)}<span>Đã làm ${attemptCount} lần</span></span>
                ${openedPill}
                ${progressPill}
              </div>
            </div>

            <div class="flex flex-wrap items-center gap-2 shrink-0">
              <button type="button" title="Chi tiết" aria-label="Chi tiết" data-home-detail="${escapeHtml(item.id)}" class="h-9 px-3 rounded-xl border border-[var(--border,#E5E7EB)] bg-[var(--background,#F6F7FB)] text-xs font-bold hover:border-purple-400 transition inline-flex items-center gap-1.5">
                ${icon('chart', 14)}<span>Chi tiết</span>
              </button>
              <button type="button" title="Cài đặt" aria-label="Cài đặt" data-home-settings="${escapeHtml(item.id)}" class="h-9 px-3 rounded-xl border border-[var(--border,#E5E7EB)] bg-[var(--background,#F6F7FB)] text-xs font-bold hover:opacity-85 transition inline-flex items-center gap-1.5">
                ${icon('settings', 14)}<span>Cài đặt</span>
              </button>
              <button type="button" data-home-edit="${escapeHtml(item.id)}" class="h-9 px-3 rounded-xl border border-[var(--border,#E5E7EB)] bg-[var(--background,#F6F7FB)] text-xs font-bold hover:opacity-85 transition inline-flex items-center gap-1.5">
                ${icon('edit', 14)}<span>Sửa</span>
              </button>
              <button type="button" data-home-play="${escapeHtml(item.id)}" class="btn-3d btn-kahoot-primary h-9 px-4 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5">
                ${icon('play', 13)}<span>Luyện đề</span>
              </button>
            </div>
          </div>`;
      }).join('');

      el.homeExamsList.querySelectorAll('[data-home-detail]').forEach(btn => {
        btn.addEventListener('click', () => {
          SoundFX.click();
          openExamDetailModal(btn.dataset.homeDetail);
        });
      });
      el.homeExamsList.querySelectorAll('[data-home-settings]').forEach(btn => {
        btn.addEventListener('click', () => {
          SoundFX.click();
          if (typeof QP.openLobbySettings === 'function') {
            QP.openLobbySettings(btn.dataset.homeSettings);
          } else {
            hooks.onLoadExamFromLibrary(btn.dataset.homeSettings, 'lobby');
          }
        });
      });
      el.homeExamsList.querySelectorAll('[data-home-edit]').forEach(btn => {
        btn.addEventListener('click', () => {
          SoundFX.click();
          hooks.onLoadExamFromLibrary(btn.dataset.homeEdit, 'editor');
        });
      });
      el.homeExamsList.querySelectorAll('[data-home-play]').forEach(btn => {
        btn.addEventListener('click', () => {
          SoundFX.click();
          hooks.onLoadExamFromLibrary(btn.dataset.homePlay, 'lobby');
        });
      });
    }

    renderHomeSearchResults('');
  }

  function renderHomeSearchResults(query) {
    if (!el.homeSearchResults) return;
    const q = (query || '').trim().toLowerCase();
    if (!q) {
      el.homeSearchResults.classList.add('hidden');
      el.homeSearchResults.innerHTML = '';
      return;
    }

    const matches = state.library.filter(item =>
      (item.title || '').toLowerCase().includes(q) ||
      (item.rawText || '').toLowerCase().includes(q)
    );

    if (matches.length === 0) {
      el.homeSearchResults.innerHTML = `<div class="p-3.5 text-xs text-[var(--muted-foreground,#64748B)] text-center">Không tìm thấy</div>`;
    } else {
      el.homeSearchResults.innerHTML = matches.slice(0, 6).map(item => {
        const p = parseExamText(item.rawText);
        const attempts = Array.isArray(item.attempts) ? item.attempts.length : 0;
        return `
          <div class="px-3.5 py-2.5 flex items-center justify-between gap-2 hover:bg-[var(--background,#F6F7FB)] border-b last:border-b-0 border-[var(--border,#E5E7EB)]">
            <div class="min-w-0">
              <div class="text-xs sm:text-sm font-bold truncate">${escapeHtml(item.title)}</div>
              <div class="text-[11px] text-[var(--muted-foreground,#64748B)]">${p.sections.length} phần • ${p.validCount} câu • Đã làm ${attempts} lần${item.lastOpenedAt ? ` • <span style="color:#BE185D;font-weight:700;" data-opened-at="${item.lastOpenedAt}">${escapeHtml(formatRelativeOpened(item.lastOpenedAt))}</span>` : ''}</div>
            </div>
            <div class="flex items-center gap-1.5 shrink-0">
              <button type="button" data-hs-detail="${escapeHtml(item.id)}" title="Chi tiết" class="px-2 py-1 rounded-lg border border-[var(--border,#E5E7EB)] bg-[var(--card,#FFFFFF)] text-xs font-bold hover:opacity-80 inline-flex items-center">${icon('chart', 13)}</button>
              <button type="button" data-hs-edit="${escapeHtml(item.id)}" title="Sửa" class="px-2.5 py-1 rounded-lg border border-[var(--border,#E5E7EB)] bg-[var(--card,#FFFFFF)] text-xs font-bold hover:opacity-80 inline-flex items-center gap-1">${icon('edit', 13)}<span>Sửa</span></button>
              <button type="button" data-hs-play="${escapeHtml(item.id)}" title="Luyện đề" class="px-2.5 py-1 rounded-lg text-xs font-bold text-white inline-flex items-center gap-1" style="background:#26890C;">${icon('play', 12)}<span>Luyện</span></button>
            </div>
          </div>`;
      }).join('');

      el.homeSearchResults.querySelectorAll('[data-hs-detail]').forEach(btn => {
        btn.addEventListener('click', () => {
          el.homeSearchInput.value = '';
          el.homeSearchResults.classList.add('hidden');
          openExamDetailModal(btn.dataset.hsDetail);
        });
      });
      el.homeSearchResults.querySelectorAll('[data-hs-edit]').forEach(btn => {
        btn.addEventListener('click', () => {
          el.homeSearchInput.value = '';
          el.homeSearchResults.classList.add('hidden');
          hooks.onLoadExamFromLibrary(btn.dataset.hsEdit, 'editor');
        });
      });
      el.homeSearchResults.querySelectorAll('[data-hs-play]').forEach(btn => {
        btn.addEventListener('click', () => {
          el.homeSearchInput.value = '';
          el.homeSearchResults.classList.add('hidden');
          hooks.onLoadExamFromLibrary(btn.dataset.hsPlay, 'lobby');
        });
      });
    }

    el.homeSearchResults.classList.remove('hidden');
  }

  function bindHomeEvents() {
    const map = [
      ['home-tile-editor', () => hooks.onCreateNewExam()],
      ['home-tile-lobby', () => openExamPickerModal()],
      ['home-tile-library', () => hooks.onOpenLibrary()],
      ['home-tile-cards', () => hooks.onOpenCards()],
      ['home-tile-import', () => hooks.onImportFile()],
      ['home-tile-settings', () => hooks.onOpenExamSettings()],
      ['home-tile-trash', () => hooks.onOpenTrash()],
      ['home-tile-account', () => hooks.onOpenAccount()],
      ['home-empty-create', () => hooks.onCreateNewExam()],
      ['home-empty-import', () => hooks.onImportFile()]
    ];

    map.forEach(([id, handler]) => {
      const node = document.getElementById(id);
      if (node) {
        node.addEventListener('click', () => {
          SoundFX.click();
          handler();
        });
      }
    });

    const btnLobbySwitch = document.getElementById('btn-lobby-switch-exam');
    if (btnLobbySwitch) {
      btnLobbySwitch.addEventListener('click', () => {
        SoundFX.click();
        openExamPickerModal();
      });
    }

    const modal = document.getElementById('modal-pick-exam');
    const closeBtn = document.getElementById('mpe-close-btn');
    const cancelBtn = document.getElementById('mpe-cancel-btn');
    const newBtn = document.getElementById('mpe-new-btn');
    const importBtn = document.getElementById('mpe-import-btn');
    const searchInput = document.getElementById('mpe-search-input');

    if (closeBtn) closeBtn.addEventListener('click', closeExamPickerModal);
    if (cancelBtn) cancelBtn.addEventListener('click', closeExamPickerModal);
    if (modal) {
      modal.addEventListener('click', (e) => {
        if (e.target === modal) closeExamPickerModal();
      });
    }
    if (newBtn) {
      newBtn.addEventListener('click', () => {
        closeExamPickerModal();
        SoundFX.click();
        hooks.onCreateNewExam();
      });
    }
    if (importBtn) {
      importBtn.addEventListener('click', () => {
        closeExamPickerModal();
        SoundFX.click();
        hooks.onImportFile();
      });
    }
    if (searchInput) {
      searchInput.addEventListener('input', () => renderExamPickerList(searchInput.value));
    }

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && modal && !modal.classList.contains('hidden')) {
        closeExamPickerModal();
      }
    });

    if (el.homeSearchInput) {
      el.homeSearchInput.addEventListener('input', () => renderHomeSearchResults(el.homeSearchInput.value));
      document.addEventListener('click', (e) => {
        if (el.homeSearchWrap && !el.homeSearchWrap.contains(e.target)) {
          el.homeSearchResults.classList.add('hidden');
        }
      });
      document.addEventListener('keydown', (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && state.currentView === 'home') {
          e.preventDefault();
          el.homeSearchInput.focus();
        }
      });
    }
  }

  QP.homeView = {
    configureHomeHooks,
    renderHome,
    bindHomeEvents,
    openExamPickerModal,
    closeExamPickerModal
  };
})((window.QuizPop = window.QuizPop || {}));