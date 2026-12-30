(function (QP) {
  'use strict';

  const { createDefaultExamSettings } = QP.constants;
  const { SAMPLE_TITLE, SAMPLE_EXAM_TEXT } = QP.sampleExam;
  const {
    state,
    getActiveUser,
    initStorage,
    flushPendingExamSave,
    isExamTitleDuplicate,
    autoSaveCurrentExam,
    createBlankExam,
    setQExtra
  } = QP.store;
  const {
    configureExamDetailHooks,
    openExamDetailModal,
    closeExamDetailModal,
    bindExamDetailEvents
  } = QP.examDetailModal;
  const { compressImageFile } = QP.media;
  const { SoundFX } = QP;
  const { el, showToast, openLightbox, closeLightbox, notifyQuotaError } = QP.dom;
  const { renderEditorQuickSettingsSummary, renderExamSettingsInto } = QP.examSettings;
  const { bindQuestionModalEvents, closeQSettingsModal, setOnQuestionSettingsSaved } = QP.questionModal;
  const {
    syncEditorBackdrop,
    updateParsedPreview,
    setEditorSubView,
    insertNewSection,
    insertNewQuestion,
    toggleStarOnCurrentLine
  } = QP.editorView;
  const { renderLobby } = QP.lobbyView;
  const {
    configureArenaHooks,
    clearAllGameTimers,
    clearAutoAdvance,
    buildQuizSession,
    navigateToQuestion,
    renderPlayQuestion,
    handleAnswer,
    advanceSequentially,
    openNavigatorModal,
    closeNavigatorModal,
    saveGameSnapshot,
    clearGameSnapshot,
    restoreGameSession
  } = QP.arenaView;
  const { finishGame, renderReviewList } = QP.resultsView;
  const { setOnLibraryChange, saveCurrentExamToLibrary, renderLibrary, loadExamFromLibrary } = QP.libraryView;
  const { configureHomeHooks, renderHome, bindHomeEvents } = QP.homeView;
  const { configureTrashHooks, updateTrashBadges, renderTrash, bindTrashEvents } = QP.trashView;
  const {
    configureAccountHooks,
    updateHeaderUserPill,
    openAuthModal,
    closeAuthModal,
    renderAccountView,
    bindAccountEvents
  } = QP.accountView;

  const ALLOWED_VIEWS = new Set(['home', 'editor', 'lobby', 'sectionIntro', 'play', 'results', 'library', 'trash', 'account']);
  let isBooting = true;
  let isHandlingPopState = false;
  let isInitialHistoryReplace = false;
  let allowLobbySettingsOnce = false;
  let isBypassingLobby = false;
  let internalHistorySteps = 0;

  function getRouteStorageKey() {
    const user = getActiveUser();
    return user ? `quizpop_route_v1_${user.id}` : null;
  }

  function saveCurrentRoute(mode = 'push') {
    if (isBooting || isBypassingLobby) return;
    const key = getRouteStorageKey();
    const view = ALLOWED_VIEWS.has(state.currentView) ? state.currentView : 'home';
    const subView = state.editorSubView === 'cards' ? 'cards' : 'split';
    if (key) {
      try {
        sessionStorage.setItem(key, JSON.stringify({
          view,
          editorSubView: subView,
          isBlankEditor: view === 'editor' && !state.currentExamId && !(state.examTitle || '').trim() && !(state.rawText || '').trim(),
          selectedSectionIds: Array.from(state.selectedSectionIds || [])
        }));
      } catch (_) {}
    }

    if (isHandlingPopState || mode === 'none') return;

    try {
      const nextHash = (view === 'editor' && subView === 'cards') ? '#editor/cards' : `#${view}`;
      const nextState = {
        view,
        editorSubView: subView,
        examId: state.currentExamId || null,
        isBlankEditor: view === 'editor' && !state.currentExamId && !(state.examTitle || '').trim() && !(state.rawText || '').trim()
      };
      const prevState = (history.state && typeof history.state === 'object') ? history.state : null;
      const prevView = prevState ? prevState.view : null;
      const prevExamId = prevState ? prevState.examId : null;
      const isExamView = (view === 'editor' || view === 'lobby');
      const sameEntry =
        window.location.hash === nextHash &&
        prevView === view &&
        (!isExamView || prevExamId === nextState.examId);
      const shouldReplace =
        mode === 'replace' ||
        isInitialHistoryReplace ||
        document.body.classList.contains('is-shared-mode') ||
        (window.location.hash || '').startsWith('#s=') ||
        (window.location.hash || '').startsWith('#share=') ||
        sameEntry ||
        (prevView === 'sectionIntro' && view === 'play') ||
        (prevView === 'play' && view === 'results');

      if (shouldReplace) {
        history.replaceState(nextState, '', window.location.pathname + window.location.search);
      } else {
        history.pushState(nextState, '', window.location.pathname + window.location.search);
        internalHistorySteps++;
      }
    } catch (_) {
      try {
        const fallbackHash = (view === 'editor' && subView === 'cards') ? '#editor/cards' : `#${view}`;
        // disabled fallbackHash in MPA mode
      } catch (__) {}
    }
  }

  function loadSavedRoute() {
    let saved = { view: null, editorSubView: 'split', selectedSectionIds: [] };
    const key = getRouteStorageKey();
    if (key) {
      try {
        const raw = sessionStorage.getItem(key);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === 'object') saved = { ...saved, ...parsed };
        }
      } catch (_) {}
    }
    const rawHash = (window.location.hash || '').replace(/^#\/?/, '').trim();
    if (rawHash) {
      const [hView, hSub] = rawHash.split('/');
      if (ALLOWED_VIEWS.has(hView)) {
        saved.view = hView;
        if (hView === 'editor' && (hSub === 'cards' || hSub === 'split')) {
          saved.editorSubView = hSub;
        }
      }
    }
    if (!ALLOWED_VIEWS.has(saved.view)) saved.view = 'home';
    return saved;
  }

  function clearSavedRoute() {
    const key = getRouteStorageKey();
    if (key) {
      try { sessionStorage.removeItem(key); } catch (_) {}
    }
    try {
      if (window.location.hash) history.replaceState(null, '', window.location.pathname + window.location.search);
    } catch (_) {}
  }

  function handlePopState(event) {
    if (internalHistorySteps > 0) internalHistorySteps--;
    if (isBooting || !getActiveUser()) return;

    closeNavigatorModal();
    closeLightbox();
    closeExamDetailModal();
    if (el.modalQSettings) el.modalQSettings.classList.add('hidden');
    if (el.modalExamSettings) el.modalExamSettings.classList.add('hidden');

    if (['play', 'sectionIntro', 'results'].includes(state.currentView)) {
      saveGameSnapshot();
    }

    const st = (event && event.state && typeof event.state === 'object') ? event.state : null;
    const rawHash = (window.location.hash || '').replace(/^#\/?/, '').trim();
    const [hView, hSub] = rawHash ? rawHash.split('/') : ['', ''];

    const targetView = (st && ALLOWED_VIEWS.has(st.view))
      ? st.view
      : (ALLOWED_VIEWS.has(hView) ? hView : 'home');
    const targetSub = (st && (st.editorSubView === 'cards' || st.editorSubView === 'split'))
      ? st.editorSubView
      : (hSub === 'cards' ? 'cards' : 'split');
    const targetExamId = (st && st.examId) ? st.examId : null;

    if ((targetView === 'editor' || targetView === 'lobby') && targetExamId && targetExamId !== state.currentExamId) {
      const found = state.library.find(e => e.id === targetExamId);
      if (found) {
        QP.store.flushPendingExamSave();
        QP.store.loadExamIntoWorkspace(found, true, false);
        syncWorkspaceToDOM();
      }
    }

    let needReplaceFallback = false;
    isHandlingPopState = true;
    try {
      if (targetView === 'play' || targetView === 'sectionIntro' || targetView === 'results') {
        const restored = restoreGameSession(targetView);
        if (restored === 'results') {
          finishGame(switchView, true);
        } else if (!restored) {
          switchView(state.parsed && state.parsed.validCount > 0 ? 'lobby' : 'home');
          needReplaceFallback = true;
        }
      } else if (targetView === 'editor') {
        if (st && st.isBlankEditor) {
          createBlankExam('', '', notifyQuotaError);
          syncWorkspaceToDOM();
        }
        setEditorSubView(targetSub);
        switchView('editor');
      } else {
        switchView(targetView);
      }
    } finally {
      isHandlingPopState = false;
    }

    saveCurrentRoute(needReplaceFallback ? 'replace' : 'none');
  }

  QP.persistRoute = saveCurrentRoute;

  QP.openLobbySettings = (examId) => {
    if (examId && examId !== state.currentExamId) {
      const found = state.library.find(e => e.id === examId);
      if (found) {
        QP.store.flushPendingExamSave();
        QP.store.loadExamIntoWorkspace(found, true, false);
        syncWorkspaceToDOM();
      }
    }
    const openBtn = document.getElementById('btn-open-exam-settings');
    if (openBtn) {
      const origSfx = SoundFX.click;
      SoundFX.click = () => {};
      try {
        openBtn.click();
      } finally {
        SoundFX.click = origSfx;
      }
      return;
    }
    const modal = document.getElementById('modal-exam-settings');
    if (modal) modal.classList.remove('hidden');
  };

  QP.exitSectionIntro = () => {
    clearGameSnapshot();
    if (typeof internalHistorySteps === 'number' && internalHistorySteps > 0) {
      window.history.back();
    } else {
      switchView('home');
    }
  };

  function syncAllBadges() {
    el.libraryCountBadge.textContent = String(state.library.length);
    updateTrashBadges();
    updateHeaderUserPill();
  }

  function syncWorkspaceToDOM() {
    el.examTitleInput.value = state.examTitle;
    el.editorTextarea.value = state.rawText;
    syncEditorBackdrop();
    updateParsedPreview(true);
    syncAllBadges();
  }

  function startNewBlankExam() {
    createBlankExam('', '', notifyQuotaError);
    syncWorkspaceToDOM();
    setEditorSubView('split');
    switchView('editor');
    el.examTitleInput.focus();
  }

  function triggerImportExamFile() {
    document.getElementById('file-import-input').click();
  }

  function switchView(...args) {
    /* qp_redirect_play_html */
    const _h = window.location.hash || '';
    const _isShare = _h.startsWith('#s=') || _h.startsWith('#share=');
    if (!_isShare && (args[0] === 'sectionIntro' || args[0] === 'play') && document.body && document.body.dataset && document.body.dataset.page !== 'play') {
      const playExamId = (state.game && state.game.examId) || state.currentExamId || '';
      if (playExamId) {
        const fromUrl = window.location.pathname + window.location.search;
        window.location.href = '/play.html?exam=' + encodeURIComponent(playExamId) + '&from=' + encodeURIComponent(fromUrl);
        return;
      }
    }
    /* qp_redirect_results_html */
    if (args[0] === 'results' && document.body && document.body.dataset && document.body.dataset.page !== 'results') {
      const resExamId = (state.game && state.game.examId) || state.currentExamId || '';
      const q = resExamId ? ('?exam=' + encodeURIComponent(resExamId)) : '';
      window.location.href = '/results.html' + q;
      return;
    }
    const viewName = args[0];
    const shouldAutoLaunchLobby =
      viewName === 'lobby' &&
      !allowLobbySettingsOnce &&
      !isBooting &&
      !isInitialHistoryReplace &&
      !isHandlingPopState;

    if (viewName === 'lobby' && allowLobbySettingsOnce) {
      allowLobbySettingsOnce = false;
    }

    if (shouldAutoLaunchLobby && state.currentView === 'play') {
      clearGameSnapshot();
      return _switchViewCore('home');
    }

    if (shouldAutoLaunchLobby) {
      if (!state.parsed && state.rawText) {
        state.parsed = QP.parser.parseExamText(state.rawText);
      }
      if (!state.parsed || state.parsed.validCount === 0) {
        if (state.library.length > 0 && QP.homeView && typeof QP.homeView.openExamPickerModal === 'function') {
          QP.homeView.openExamPickerModal();
          return;
        }
      } else {
        if (state.selectedSectionIds instanceof Set && state.selectedSectionIds.size > 0) {
          const validSecIds = new Set(
            state.parsed.sections
              .filter(s => s.questions.some(q => q.isValid))
              .map(s => s.id)
          );
          const hasAnyValid = Array.from(state.selectedSectionIds).some(id => validSecIds.has(id));
          if (!hasAnyValid) state.selectedSectionIds.clear();
        }
        isBypassingLobby = true;
        try {
          _switchViewCore('lobby');
        } finally {
          isBypassingLobby = false;
        }
        const launchBtn = document.getElementById('btn-launch-quiz');
        if (launchBtn && !launchBtn.disabled) {
          const origClickSfx = SoundFX.click;
          SoundFX.click = () => {};
          try {
            launchBtn.click();
          } finally {
            SoundFX.click = origClickSfx;
          }
          return;
        }
        saveCurrentRoute();
        return;
      }
    }

    return _switchViewCore(...args);
  }
  function _switchViewCore(viewName) {
    flushPendingExamSave();
    const _allowGuestSharedView = !!window.__qpGuestSharedMode && ['lobby', 'sectionIntro', 'play', 'results'].includes(viewName);
    if (!getActiveUser() && viewName !== 'account' && !_allowGuestSharedView) {
      openAuthModal(state.users.length > 0 ? 'login' : 'register', true);
      return;
    }

    if (viewName !== 'play') clearAllGameTimers();
    closeNavigatorModal();
    state.currentView = viewName;
    if ((viewName === 'editor' || viewName === 'lobby') && !isBooting && !isInitialHistoryReplace && !isHandlingPopState && state.currentExamId) {
      const curExam = state.library.find(e => e.id === state.currentExamId);
      if (curExam && (!curExam.lastOpenedAt || (Date.now() - curExam.lastOpenedAt) > 1500)) {
        QP.store.markExamOpened(state.currentExamId, notifyQuotaError);
      }
    }
    const isExamFocus = (viewName === 'play' || viewName === 'sectionIntro');
    const isEditorFocus = (viewName === 'editor');
    document.body.classList.toggle('exam-focus-mode', isExamFocus);
    document.body.classList.toggle('editor-focus-mode', isEditorFocus);
    Object.entries(el.views).forEach(([k, node]) => {
      if (node) node.classList.toggle('hidden', k !== viewName);
    });

    const activeNav = (viewName === 'play' || viewName === 'sectionIntro' || viewName === 'results') ? 'lobby' : viewName;
    el.navTabs.forEach(btn => {
      const isActive = btn.dataset.view === activeNav;
      btn.classList.toggle('is-active', isActive);
      btn.style.background = '';
      btn.style.color = '';
    });
    if (el.headerUserPill) {
      el.headerUserPill.classList.toggle('is-active', viewName === 'account');
    }

    syncAllBadges();
    if (viewName === 'home') renderHome();
    if (viewName === 'editor') renderEditorQuickSettingsSummary();
    if (viewName === 'lobby') renderLobby();
    if (viewName === 'library') renderLibrary(switchView, startNewBlankExam, triggerImportExamFile);
    if (viewName === 'trash') renderTrash();
    if (viewName === 'account') renderAccountView();
    if (false && !isHandlingPopState && !['play', 'sectionIntro', 'results'].includes(viewName)) {
      clearGameSnapshot();
    }
    saveCurrentRoute();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function bindEvents() {
    el.navTabs.forEach(btn => btn.addEventListener('click', () => { SoundFX.click(); switchView(btn.dataset.view); }));
    document.getElementById('brand-home-btn').addEventListener('click', () => { SoundFX.click(); switchView('home'); });

    el.headerUserPill.addEventListener('click', () => {
      SoundFX.click();
      if (!getActiveUser()) openAuthModal(state.users.length > 0 ? 'login' : 'register', true);
      else switchView('account');
    });

    const toggleSound = () => {
      SoundFX.enabled = !SoundFX.enabled;
      el.soundIconOn.classList.toggle('hidden', !SoundFX.enabled);
      el.soundIconOff.classList.toggle('hidden', SoundFX.enabled);
      const pOn = document.getElementById('play-sound-icon-on');
      const pOff = document.getElementById('play-sound-icon-off');
      if (pOn) pOn.classList.toggle('hidden', !SoundFX.enabled);
      if (pOff) pOff.classList.toggle('hidden', SoundFX.enabled);
      if (SoundFX.enabled) SoundFX.click();
    };
    el.soundToggleBtn.addEventListener('click', toggleSound);
    const playSoundBtn = document.getElementById('play-sound-toggle-btn');
    if (playSoundBtn) playSoundBtn.addEventListener('click', toggleSound);

    if (el.subtabSplit) el.subtabSplit.addEventListener('click', () => setEditorSubView('split'));
    if (el.subtabCards) el.subtabCards.addEventListener('click', () => setEditorSubView('cards'));
    const btnCardsBack = document.getElementById('btn-cards-back-to-text');
    if (btnCardsBack) btnCardsBack.addEventListener('click', () => setEditorSubView('split'));
    const btnEditorBack = document.getElementById('btn-editor-back');
    if (btnEditorBack) btnEditorBack.addEventListener('click', () => { SoundFX.click(); switchView('home'); });
    el.navTabs.forEach(tab => {
      const target = tab.dataset.view || tab.dataset.nav || tab.dataset.tab || tab.dataset.target || '';
      if (target === 'editor' && !tab.hasAttribute('data-blank-nav-bound')) {
        tab.setAttribute('data-blank-nav-bound', '1');
        tab.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopImmediatePropagation();
          SoundFX.click();
          startNewBlankExam();
        }, true);
      }
    });
    const btnCancelEditor = document.getElementById('btn-cancel-editor');
    if (btnCancelEditor) {
      btnCancelEditor.addEventListener('click', () => {
        SoundFX.click();
        if (internalHistorySteps > 0) {
          window.history.back();
        } else {
          switchView('home');
        }
      });
    }
    const btnEditorLib = document.getElementById('btn-editor-library');
    if (btnEditorLib) btnEditorLib.addEventListener('click', () => { SoundFX.click(); switchView('library'); });
    const btnToggleDensity = document.getElementById('btn-toggle-card-density');
    if (btnToggleDensity) btnToggleDensity.addEventListener('click', () => { SoundFX.click(); QP.editorView.toggleCardDensity(); });

    el.examTitleInput.addEventListener('input', () => {
      state.examTitle = el.examTitleInput.value;
      autoSaveCurrentExam(notifyQuotaError);
      syncAllBadges();
      updateParsedPreview(true);
    });
    el.editorTextarea.addEventListener('input', () => {
      syncEditorBackdrop();
      updateParsedPreview(false);
      syncAllBadges();
    });
    el.editorTextarea.addEventListener('scroll', () => {
      el.editorBackdrop.scrollTop = el.editorTextarea.scrollTop;
    });

    el.quickQImageInput.addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file || !state.quickImageTargetKey) return;
      try {
        const dataUrl = await compressImageFile(file);
        setQExtra(state.quickImageTargetKey, { image: dataUrl }, notifyQuotaError);
        updateParsedPreview(true);
        syncAllBadges();
        SoundFX.click();
        showToast('Đã thêm ảnh và tự động lưu!', 'success');
      } catch (_) {
        showToast('Không thể tải ảnh này!', 'error');
      }
      e.target.value = '';
    });

    document.getElementById('btn-insert-section').addEventListener('click', insertNewSection);
    document.getElementById('btn-insert-question').addEventListener('click', insertNewQuestion);
    document.getElementById('btn-toggle-star').addEventListener('click', toggleStarOnCurrentLine);
    document.getElementById('btn-editor-new-exam').addEventListener('click', () => {
      SoundFX.click();
      startNewBlankExam();
      showToast('Đã tạo khung bộ đề mới — bấm Lưu khi hoàn tất!', 'info');
    });
    document.getElementById('btn-load-sample').addEventListener('click', () => {
      if (isExamTitleDuplicate(SAMPLE_TITLE, null)) {
        showToast(`Bộ đề "${SAMPLE_TITLE}" đã tồn tại trong Kho đề!`, 'error');
        return;
      }
      createBlankExam(SAMPLE_TITLE, SAMPLE_EXAM_TEXT, notifyQuotaError);
      syncWorkspaceToDOM();
      showToast('Đã nạp và tự động lưu bộ đề mẫu!', 'success');
    });
    document.getElementById('btn-clear-editor').addEventListener('click', () => {
      el.editorTextarea.value = '';
      state.questionExtras = {};
      syncEditorBackdrop();
      updateParsedPreview(false);
      el.editorTextarea.focus();
    });

    document.getElementById('file-import-input').addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const text = String(reader.result || '');
        if (file.name.toLowerCase().endsWith('.json')) {
          try {
            const pkg = JSON.parse(text);
            if (typeof pkg.rawText === 'string') {
              const title = (pkg.title || file.name.replace(/\.json$/i, '')).trim();
              if (isExamTitleDuplicate(title, null)) {
                showToast(`Đã có bộ đề trùng tên "${title}"! Hãy đổi tên trước khi nhập.`, 'error');
                return;
              }
              createBlankExam('', '');
              state.examTitle = title;
              state.rawText = pkg.rawText;
              state.examSettings = { ...createDefaultExamSettings(), ...(pkg.examSettings || {}) };
              state.questionExtras = pkg.questionExtras || {};
              state.autoSaveStatus = 'Chưa lưu';
              if (typeof parseExamText === 'function') state.parsed = parseExamText(state.rawText);
              syncWorkspaceToDOM();
              renderEditorQuickSettingsSummary();
              switchView('editor');
              setEditorSubView('cards');
              showToast(`Đã nhập "${title}" (chưa lưu — bấm Lưu để lưu bộ đề)!`, 'info');
              return;
            }
          } catch (_) {
            showToast('File .json không đúng định dạng HocThay0TayHocBan!', 'error');
            return;
          }
        }
        const titleFromFile = file.name.replace(/\.[^.]+$/, '').trim();
        if (isExamTitleDuplicate(titleFromFile, null)) {
          showToast(`Đã có bộ đề trùng tên "${titleFromFile}"! Hãy đổi tên file trước khi nhập.`, 'error');
          return;
        }
        createBlankExam('', '');
        state.examTitle = titleFromFile;
        state.rawText = text;
        state.autoSaveStatus = 'Chưa lưu';
        if (typeof parseExamText === 'function') state.parsed = parseExamText(state.rawText);
        syncWorkspaceToDOM();
        switchView('editor');
        if (state.parsed && state.parsed.allQuestions.length > 0) {
          setEditorSubView('cards');
          showToast(`Đã nhập "${titleFromFile}" (${state.parsed.allQuestions.length} câu — bấm Lưu để lưu bộ đề)!`, 'info');
        } else {
          showToast(`Đã nhập nội dung từ ${file.name} (chưa lưu)`, 'info');
        }
      };
      reader.readAsText(file, 'utf-8');
      e.target.value = '';
    });

    document.getElementById('btn-export-txt').addEventListener('click', () => {
      const blob = new Blob([el.editorTextarea.value], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = (state.examTitle.trim() || 'bo-de-trac-nghiem').replace(/[\\/:*?"<>|]/g, '_') + '.txt';
      a.click();
      URL.revokeObjectURL(url);
      showToast('Đã xuất file .txt!', 'success');
    });

    document.getElementById('btn-export-json').addEventListener('click', () => {
      const pkg = {
        version: 2,
        title: state.examTitle.trim() || 'Bộ đề HocThay0TayHocBan',
        rawText: el.editorTextarea.value,
        examSettings: state.examSettings,
        questionExtras: state.questionExtras
      };
      const blob = new Blob([JSON.stringify(pkg, null, 2)], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = pkg.title.replace(/[\\/:*?"<>|]/g, '_') + '.json';
      a.click();
      URL.revokeObjectURL(url);
      showToast('Đã xuất gói đề .json (kèm toàn bộ ảnh & cài đặt)!', 'success');
    });

    document.getElementById('btn-open-exam-settings').addEventListener('click', () => {
      renderExamSettingsInto(el.modalExamSettingsMount);
      el.modalExamSettings.classList.remove('hidden');
    });
    document.getElementById('me-close-btn').addEventListener('click', () => el.modalExamSettings.classList.add('hidden'));
    document.getElementById('me-done-btn').addEventListener('click', () => el.modalExamSettings.classList.add('hidden'));
    el.modalExamSettings.addEventListener('click', (e) => {
      if (e.target === el.modalExamSettings) el.modalExamSettings.classList.add('hidden');
    });

    document.getElementById('btn-save-exam')?.addEventListener('click', async () => {
      window.__qpAllowExplicitSave = true;
      try {
        saveCurrentExamToLibrary(true);
        if (typeof flushPendingExamSave === 'function') await flushPendingExamSave();
        const sbApi = (window.QuizPop && window.QuizPop.supabase) || window.QPSupabase;
        if (sbApi && typeof sbApi.saveVault === 'function') {
          const cleanLib = (state.library || []).filter(e => e && !e.isSharedReadOnly);
          await sbApi.saveVault(cleanLib, Array.isArray(state.history) ? state.history : []);
        }
      } catch (err) {
        console.warn('[SaveVault]', err);
      } finally {
        window.__qpAllowExplicitSave = false;
      }
    });
    document.getElementById('btn-start-from-editor').addEventListener('click', () => {
      const curTitle = (el.examTitleInput.value || '').trim();
      if (state.titleDuplicateError || (curTitle && isExamTitleDuplicate(curTitle, state.currentExamId))) {
        showToast('Tên bộ đề đã tồn tại! Vui lòng đặt tên khác trước khi luyện đề.', 'error');
        el.examTitleInput.focus();
        return;
      }
      if (!state.parsed || state.parsed.validCount === 0) {
        showToast('Cần ít nhất 1 câu hỏi hợp lệ có dấu * đáp án đúng!', 'error');
        return;
      }
      state.selectedSectionIds = new Set();
      SoundFX.click();
      switchView('lobby');
    });

    setOnQuestionSettingsSaved(() => {
      updateParsedPreview(true);
      syncAllBadges();
    });
    bindQuestionModalEvents();

    const btnOpenTrashFromLib = document.getElementById('btn-open-trash-from-lib');
    if (btnOpenTrashFromLib) {
      btnOpenTrashFromLib.addEventListener('click', () => { SoundFX.click(); switchView('trash'); });
    }
    const btnBackLibFromTrash = document.getElementById('btn-back-lib-from-trash');
    if (btnBackLibFromTrash) {
      btnBackLibFromTrash.addEventListener('click', () => {
    SoundFX.click();
    try {
      const ref = document.referrer ? new URL(document.referrer) : null;
      const sameOrigin = ref && ref.origin === window.location.origin;
      const samePage = ref && ref.pathname === window.location.pathname;
      if (window.history.length > 1 && sameOrigin && !samePage) {
        window.history.back();
        return;
      }
    } catch (_) {}
    if (/\/trash(?:\.html)?\/?$/i.test(window.location.pathname)) {
      window.location.href = 'dashboard.html';
    } else {
      switchView('home');
    }
  });
    }

    document.getElementById('btn-toggle-all-sections').addEventListener('click', () => {
      const playable = (state.parsed?.sections || []).filter(s => s.questions.some(q => q.isValid));
      state.selectedSectionIds = new Set(playable.map(s => s.id));
      renderLobby();
    });
    el.btnLaunchQuiz.addEventListener('click', () => { SoundFX.click(); buildQuizSession(null); });
    el.btnEnterSection.addEventListener('click', () => { SoundFX.click(); renderPlayQuestion(); });
    document.getElementById('btn-exit-play').addEventListener('click', () => { clearAllGameTimers(); switchView('lobby'); });
    el.btnOpenNavigator.addEventListener('click', () => { SoundFX.click(); openNavigatorModal(); });
    document.getElementById('nav-close-btn').addEventListener('click', closeNavigatorModal);
    el.modalNavigator.addEventListener('click', (e) => { if (e.target === el.modalNavigator) closeNavigatorModal(); });

    el.navSubmitBtn.addEventListener('click', () => {
      const g = state.game;
      if (!g) return;
      const unanswered = g.queue.filter((qq, i) => !(g.answers[i] || (qq && qq.questionType === 'order' && Array.isArray(qq._draftOrder) && qq._draftOrder.length > 0))).length;
      if (unanswered > 0 && !state.navConfirmSubmit) {
        state.navConfirmSubmit = true;
        el.navUnansweredWarn.textContent = `Còn ${unanswered} câu chưa làm`;
        el.navUnansweredWarn.classList.remove('hidden');
        el.navSubmitBtn.innerHTML = `${QP.icons.icon('check', 15)}<span>Xác nhận nộp</span>`;
        return;
      }
      finishGame(switchView);
    });

    el.btnPauseAutoadvance.addEventListener('click', () => {
      clearAutoAdvance();
      showToast('Đã dừng tự chuyển', 'info');
    });
    el.btnNextQuestion.addEventListener('click', () => { SoundFX.click(); advanceSequentially(); });
    el.btnPrevQuestion.addEventListener('click', () => {
      if (state.game && state.game.index > 0) {
        SoundFX.click();
        navigateToQuestion(state.game.index - 1, false);
      }
    });
    el.btnSkipNextQuestion.addEventListener('click', () => {
      if (state.game && state.game.index + 1 < state.game.queue.length) {
        SoundFX.click();
        navigateToQuestion(state.game.index + 1, false);
      }
    });
    el.btnSubmitExamNow.addEventListener('click', () => {
      if (!state.game) return;
      const unanswered = state.game.queue.filter((qq, i) => !(state.game.answers[i] || (qq && qq.questionType === 'order' && Array.isArray(qq._draftOrder) && qq._draftOrder.length > 0))).length;
      if (unanswered > 0 && state.game.settings.allowNavigator) {
        openNavigatorModal();
        state.navConfirmSubmit = true;
        el.navUnansweredWarn.textContent = `Còn ${unanswered} câu chưa làm`;
        el.navUnansweredWarn.classList.remove('hidden');
        el.navSubmitBtn.innerHTML = `${QP.icons.icon('check', 15)}<span>Xác nhận nộp</span>`;
      } else {
        finishGame(switchView);
      }
    });

    el.playQImageBtn.addEventListener('click', () => openLightbox(el.playQImage.src));
    document.getElementById('lightbox-close-btn').addEventListener('click', closeLightbox);
    el.modalLightbox.addEventListener('click', closeLightbox);

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (!el.modalLightbox.classList.contains('hidden')) { closeLightbox(); return; }
        if (!el.modalNavigator.classList.contains('hidden')) { closeNavigatorModal(); return; }
        if (!el.modalQSettings.classList.contains('hidden')) { closeQSettingsModal(); return; }
        if (!el.modalExamSettings.classList.contains('hidden')) { el.modalExamSettings.classList.add('hidden'); return; }
        if (el.modalExamDetail && !el.modalExamDetail.classList.contains('hidden')) { closeExamDetailModal(); return; }
        if (!el.modalAuth.classList.contains('hidden')) { closeAuthModal(); return; }
      }
      if (state.currentView === 'sectionIntro' && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        el.btnEnterSection.click();
        return;
      }
      if (state.currentView !== 'play' || !state.game) return;
      if (!el.modalNavigator.classList.contains('hidden') || !el.modalLightbox.classList.contains('hidden')) return;

      const g = state.game;
      if (!(g.settings.showInstantFeedback && g.answers[g.index] !== null)) {
        const key = e.key.toUpperCase();
        const idx = { '1': 0, '2': 1, '3': 2, '4': 3, '5': 4, '6': 5, 'A': 0, 'B': 1, 'C': 2, 'D': 3, 'E': 4, 'F': 5 }[key];
        if (idx !== undefined && idx < g.queue[g.index].playOptions.length) {
          e.preventDefault();
          handleAnswer(idx);
          return;
        }
      }
      if ((e.key === 'Enter' || e.key === ' ') && g.answers[g.index] !== null) {
        e.preventDefault();
        advanceSequentially();
      }
    });

    el.btnRetryWrong.addEventListener('click', () => {
      if (!state.game) return;
      const wrongQs = (Array.isArray(state.game.history) && state.game.history.length > 0)
        ? state.game.history.filter(h => !h.isCorrect).map(h => h.question)
        : (Array.isArray(state.game.queue) ? state.game.queue.filter((q, i) => !state.game.answers[i] || !state.game.answers[i].isCorrect) : []);
      if (wrongQs.length === 0) return;
      SoundFX.click();
      const eid = (state.game && state.game.examId) || state.currentExamId || new URLSearchParams(window.location.search).get('exam') || '';
      if (document.body && document.body.dataset && document.body.dataset.page !== 'play' && eid) {
        try { sessionStorage.setItem('qp_retry_wrong_qs', JSON.stringify(wrongQs)); } catch (_) {}
        window.location.href = '/play.html?exam=' + encodeURIComponent(eid) + '&retryWrong=1';
        return;
      }
      buildQuizSession(wrongQs);
    });
    document.getElementById('btn-replay-all').addEventListener('click', () => {
      SoundFX.click();
      const eid = (state.game && state.game.examId) || state.currentExamId || new URLSearchParams(window.location.search).get('exam') || '';
      if (eid) {
        try { sessionStorage.removeItem('qp_retry_wrong_qs'); } catch (_) {}
        window.location.href = '/play.html?exam=' + encodeURIComponent(eid);
        return;
      }
      if (state.parsed && Array.isArray(state.parsed.sections)) {
        state.selectedSectionIds = new Set(state.parsed.sections.map(s => s.id));
      }
      buildQuizSession(null);
    });
    if (el.btnResultDetail) {
      el.btnResultDetail.addEventListener('click', () => {
        if (state.game && state.game.examId) {
          SoundFX.click();
          if (QP.examDetailPage && typeof QP.examDetailPage.open === 'function') {
            QP.examDetailPage.open(state.game.examId);
          } else {
            openExamDetailModal(state.game.examId);
          }
        }
      });
    }
    document.getElementById('btn-back-to-editor').addEventListener('click', () => switchView('editor'));
    document.querySelectorAll('.review-filter-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        state.reviewFilter = btn.dataset.filter;
        renderReviewList();
      });
    });

    document.getElementById('btn-new-exam').addEventListener('click', () => {
      SoundFX.click();
      startNewBlankExam();
    });
  }

  async function init() {
    configureArenaHooks({
      onSwitchView: switchView,
      onFinishGame: () => finishGame(switchView)
    });

    QP.openExamInEditor = function (examId) {
      const found = state.library.find(item => String(item.id) === String(examId));
      if (found) {
        QP.store.flushPendingExamSave();
        QP.store.loadExamIntoWorkspace(found, true, true);
        syncWorkspaceToDOM();
      }
      setEditorSubView('split');
      switchView('editor');
    };
    configureHomeHooks({
      onCreateNewExam: startNewBlankExam,
      onOpenEditor: () => { setEditorSubView('split'); switchView('editor'); },
      onOpenCards: () => { setEditorSubView('cards'); switchView('editor'); },
      onOpenLobby: () => {
        if (!state.parsed || state.parsed.validCount === 0) {
          showToast('Bạn chưa có câu hỏi hợp lệ nào! Hãy tạo hoặc chọn bộ đề trước nhé.', 'info');
          switchView(state.library.length > 0 ? 'library' : 'editor');
          return;
        }
        state.selectedSectionIds = new Set();
        switchView('lobby');
      },
      onOpenLibrary: () => switchView('library'),
      onOpenTrash: () => switchView('trash'),
      onOpenAccount: () => switchView('account'),
      onImportFile: triggerImportExamFile,
      onOpenExamSettings: () => {
        renderExamSettingsInto(el.modalExamSettingsMount);
        el.modalExamSettings.classList.remove('hidden');
      },
      onLoadExamFromLibrary: (id, targetView) => loadExamFromLibrary(id, targetView, switchView)
    });

    setOnLibraryChange(syncAllBadges);

    configureTrashHooks({
      onDataChanged: () => {
        syncWorkspaceToDOM();
        if (state.currentView === 'home') renderHome();
      }
    });

    configureAccountHooks({
      onUserChanged: () => {
        syncWorkspaceToDOM();
        if (getActiveUser()) {
          clearGameSnapshot();
          isInitialHistoryReplace = true;
          try { switchView('home'); } finally { isInitialHistoryReplace = false; }
        } else {
          clearSavedRoute();
        }
      }
    });

    bindEvents();
    bindHomeEvents();
    bindTrashEvents();
    configureExamDetailHooks({
      onEditExam: (id) => loadExamFromLibrary(id, 'editor', switchView),
      onPlayExam: (id) => loadExamFromLibrary(id, 'lobby', switchView),
      onHistoryChanged: () => {
        if (state.currentView === 'home') renderHome();
        if (state.currentView === 'library') renderLibrary(switchView, startNewBlankExam, triggerImportExamFile);
      }
    });
    bindExamDetailEvents();
    bindAccountEvents();
    await initStorage();
    syncWorkspaceToDOM();
    setEditorSubView('split');

    const saveBeforeUnload = () => {
      if (['play', 'sectionIntro', 'results'].includes(state.currentView)) {
        saveGameSnapshot();
      }
      saveCurrentRoute('replace');
    };
    window.addEventListener('beforeunload', saveBeforeUnload);
    window.addEventListener('pagehide', saveBeforeUnload);
    window.addEventListener('popstate', handlePopState);

    const _bootHtmlPage = (document.body && document.body.dataset && document.body.dataset.page) || 'home';
    const _bootExamParam = new URLSearchParams(window.location.search).get('exam');
    const _bootHashStr = window.location.hash || '';
    const _isShareHashBoot = _bootHashStr.startsWith('#s=') || _bootHashStr.startsWith('#share=');
    const _isGuestSharedBoot = !getActiveUser() && (
      _isShareHashBoot ||
      (_bootHtmlPage === 'play' && !!_bootExamParam) ||
      (_bootHtmlPage === 'results' && (!!_bootExamParam || !!sessionStorage.getItem('qp_guest_name')))
    );

    const applyGuestNameBadge = (guestName) => {
      const cleanName = String(guestName || '').trim();
      if (!cleanName) return;
      window.__qpGuestName = cleanName;
      try { sessionStorage.setItem('qp_guest_name', cleanName); } catch (_) {}
      const parts = cleanName.split(/\s+/).filter(Boolean);
      const initials = parts.length >= 2
        ? (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
        : cleanName.slice(0, 2).toUpperCase();
      if (el.headerUserName) el.headerUserName.textContent = cleanName;
      const avatarEl = document.getElementById('header-user-avatar') || document.getElementById('sidebar-user-avatar');
      if (avatarEl) {
        avatarEl.textContent = initials;
        avatarEl.style.background = '#EC4899';
        avatarEl.style.color = '#FFFFFF';
        avatarEl.title = cleanName;
      }
      const userBtn = document.getElementById('header-user-btn') || document.getElementById('sidebar-user-btn');
      if (userBtn) userBtn.title = cleanName;
    };

    const findLocalFallbackExam = (examId) => {
      if (!examId) return null;
      try {
        const cachedRaw = sessionStorage.getItem('qp_guest_shared_exam_' + examId);
        if (cachedRaw) {
          const d = JSON.parse(cachedRaw);
          if (d && d.r) {
            return {
              id: examId,
              title: d.t || 'B\u1ed9 \u0111\u1ec1 chia s\u1ebb',
              rawText: d.r,
              examSettings: { ...createDefaultExamSettings(), ...(d.s || {}), showSectionIntros: true },
              questionExtras: d.x || {},
              updatedAt: d.updatedAt || Date.now(),
              ownerDisplayName: d.ownerDisplayName || '',
              attempts: Array.isArray(d.attempts) ? d.attempts : []
            };
          }
        }
      } catch (_) {}
      try {
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (!k) continue;
          const raw = localStorage.getItem(k);
          if (!raw || raw.indexOf(String(examId)) === -1) continue;
          const parsed = JSON.parse(raw);
          const list = Array.isArray(parsed)
            ? parsed
            : (parsed && Array.isArray(parsed.library) ? parsed.library : null);
          if (list) {
            const hit = list.find(item => item && String(item.id) === String(examId));
            if (hit && hit.rawText) return { ...hit };
          }
        }
      } catch (_) {}
      return null;
    };

    const promptGuestNameModal = (examTitle) => new Promise((resolve) => {
      const existing = document.getElementById('qp-guest-name-overlay');
      if (existing) existing.remove();

      const overlay = document.createElement('div');
      overlay.id = 'qp-guest-name-overlay';
      overlay.style.cssText = 'position:fixed;inset:0;z-index:10020;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(15,23,42,0.48);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);';

      const card = document.createElement('div');
      card.style.cssText = 'position:relative;width:100%;max-width:420px;background:#FFFFFF;border-radius:24px;padding:28px 24px 24px;box-shadow:0 24px 60px rgba(15,23,42,0.22);border:1px solid #F5DCE7;font-family:inherit;color:#1E293B;';

      const subtitle = examTitle
        ? ('B\u1ed9 \u0111\u1ec1: ' + examTitle)
        : 'Nh\u1eadp t\u00ean c\u1ee7a b\u1ea1n \u0111\u1ec3 l\u00e0m b\u00e0i ngay, kh\u00f4ng c\u1ea7n \u0111\u0103ng nh\u1eadp';

      card.innerHTML = `
        <div style="display:flex;align-items:center;gap:12px;margin-bottom:14px;">
          <div style="width:42px;height:42px;border-radius:14px;background:linear-gradient(135deg,#EC4899,#DB2777);color:#FFFFFF;display:flex;align-items:center;justify-content:center;flex-shrink:0;box-shadow:0 6px 16px rgba(236,72,153,0.32);">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
          </div>
          <div style="min-width:0;">
            <h2 style="margin:0;font-size:19px;font-weight:900;color:#1E293B;line-height:1.25;">Tham gia l\u00e0m b\u00e0i</h2>
            <p id="qp-guest-sub" style="margin:3px 0 0;font-size:12.5px;font-weight:600;color:#64748B;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;"></p>
          </div>
        </div>
        <form id="qp-guest-name-form" autocomplete="off">
          <label for="qp-guest-name-input" style="display:block;font-size:12.5px;font-weight:800;color:#475569;margin-bottom:6px;">T\u00ean c\u1ee7a b\u1ea1n</label>
          <input id="qp-guest-name-input" type="text" maxlength="40" placeholder="Nh\u1eadp t\u00ean c\u1ee7a b\u1ea1n..." style="width:100%;box-sizing:border-box;padding:12px 14px;border-radius:14px;border:1.5px solid #F3D1E0;background:#FFF9FB;font-size:14.5px;font-weight:700;color:#1E293B;outline:none;transition:border-color .15s,box-shadow .15s;" />
          <div id="qp-guest-name-err" style="display:none;margin-top:6px;font-size:12px;font-weight:700;color:#E11D48;">Vui l\u00f2ng nh\u1eadp t\u00ean c\u1ee7a b\u1ea1n</div>
          <button type="submit" style="width:100%;margin-top:16px;padding:13px 16px;border:0;border-radius:14px;background:linear-gradient(135deg,#EC4899,#DB2777);color:#FFFFFF;font-size:15px;font-weight:800;cursor:pointer;box-shadow:0 8px 20px rgba(219,39,119,0.3);transition:transform .12s,opacity .15s;">B\u1eaft \u0111\u1ea7u l\u00e0m b\u00e0i</button>
        </form>
        <div style="margin-top:14px;text-align:center;font-size:12.5px;color:#64748B;font-weight:600;">
          \u0110\u00e3 c\u00f3 t\u00e0i kho\u1ea3n?
          <button id="qp-guest-switch-login" type="button" style="background:none;border:0;padding:0 2px;color:#DB2777;font-weight:800;cursor:pointer;text-decoration:underline;">\u0110\u0103ng nh\u1eadp</button>
        </div>
      `;

      overlay.appendChild(card);
      document.body.appendChild(overlay);

      const subEl = card.querySelector('#qp-guest-sub');
      if (subEl) subEl.textContent = subtitle;
      const inputEl = card.querySelector('#qp-guest-name-input');
      const errEl = card.querySelector('#qp-guest-name-err');
      const formEl = card.querySelector('#qp-guest-name-form');
      const loginBtn = card.querySelector('#qp-guest-switch-login');
      if (loginBtn) {
        loginBtn.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopImmediatePropagation();
          window.location.href = 'login.html';
        }, true);
      }

      // Thanh chon ngon ngu cho khach o goc tren ben phai khung
      if (card.firstElementChild) {
        card.firstElementChild.style.paddingRight = '104px';
      }
      const langBar = document.createElement('div');
      langBar.id = 'qp-guest-lang-switcher';
      langBar.style.cssText = 'position:absolute;top:16px;right:16px;display:inline-flex;align-items:center;gap:2px;padding:3px;border-radius:10px;background:#FDF2F8;border:1px solid #FBCFE8;z-index:2;';
      const langItems = [
        { code: 'vi', label: 'VI' },
        { code: 'zh', label: 'CN' },
        { code: 'cs', label: 'CZ' }
      ];
      const getCurLang = () => {
        try {
          const qp = window.QuizPop || window.QP || {};
          if (qp.i18n && typeof qp.i18n.getLanguage === 'function') return qp.i18n.getLanguage();
          if (qp.i18nAddons && typeof qp.i18nAddons.getLang === 'function') return qp.i18nAddons.getLang();
        } catch (_) {}
        return 'vi';
      };
      const syncLangBtns = () => {
        const cur = getCurLang();
        langBar.querySelectorAll('button').forEach((b) => {
          const active = b.dataset.lang === cur;
          b.style.background = active ? '#EC4899' : 'transparent';
          b.style.color = active ? '#FFFFFF' : '#9D174D';
        });
      };
      langItems.forEach((item) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.dataset.lang = item.code;
        b.textContent = item.label;
        b.style.cssText = 'border:0;border-radius:7px;padding:4px 7px;font-size:11px;font-weight:800;cursor:pointer;line-height:1;transition:all .15s;';
        b.addEventListener('click', () => {
          const qp = window.QuizPop || window.QP || {};
          if (qp.i18n && typeof qp.i18n.setLanguage === 'function') {
            qp.i18n.setLanguage(item.code);
          }
          syncLangBtns();
        });
        langBar.appendChild(b);
      });
      syncLangBtns();
      card.appendChild(langBar);

      inputEl.addEventListener('focus', () => {
        inputEl.style.borderColor = '#EC4899';
        inputEl.style.boxShadow = '0 0 0 3px rgba(236,72,153,0.16)';
      });
      inputEl.addEventListener('blur', () => {
        inputEl.style.borderColor = '#F3D1E0';
        inputEl.style.boxShadow = 'none';
      });
      inputEl.addEventListener('input', () => {
        if (errEl.style.display !== 'none') errEl.style.display = 'none';
      });

      formEl.addEventListener('submit', (ev) => {
        ev.preventDefault();
        const val = (inputEl.value || '').trim();
        if (!val) {
          errEl.style.display = 'block';
          inputEl.focus();
          return;
        }
        if (SoundFX && SoundFX.click) SoundFX.click();
        overlay.remove();
        resolve(val);
      });

      loginBtn.addEventListener('click', () => {
        if (SoundFX && SoundFX.click) SoundFX.click();
        overlay.remove();
        resolve(null);
      });

      setTimeout(() => inputEl.focus(), 40);
    });

    /* qp_dedicated_login_page */
    const getSafeLoginNextUrl = () => {
      try {
        const rawNext = new URLSearchParams(window.location.search).get('next') || '';
        if (rawNext.startsWith('/') && !rawNext.startsWith('//') && !rawNext.startsWith('/login')) {
          return rawNext;
        }
      } catch (_) {}
      return '/dashboard.html';
    };

    const _isGuestPlayExam = (_bootHtmlPage === 'play' || _bootHtmlPage === 'results' || /(play|results)/.test(window.location.pathname)) && /[?&](exam|share)=/.test(window.location.search); const _effectiveGuestBoot = _isGuestSharedBoot || (!getActiveUser() && _isGuestPlayExam); if (!getActiveUser() && !_effectiveGuestBoot) {
      if (_bootHtmlPage !== 'login' && window.location.protocol !== 'file:') {
        const curFull = window.location.pathname + window.location.search + window.location.hash;
        const needNext = curFull && curFull !== '/' && curFull !== '/index.html' && curFull !== '/dashboard.html' && !curFull.startsWith('/login');
        const target = '/login.html' + (needNext ? ('?next=' + encodeURIComponent(curFull)) : '');
        window.location.replace(target);
        return;
      }
      isBooting = false;
      document.body.classList.remove('exam-focus-mode', 'editor-focus-mode');
      const _loginModeParam = new URLSearchParams(window.location.search).get('mode');
      const _preferredMode = (_loginModeParam === 'register' || _loginModeParam === 'login')
        ? _loginModeParam
        : 'login';
      openAuthModal(_preferredMode, true);
    } else {
      if (_bootHtmlPage === 'login' && getActiveUser() && window.location.protocol !== 'file:') {
        window.location.replace(getSafeLoginNextUrl());
        return;
      }
      if (_effectiveGuestBoot) {
        window.__qpGuestSharedMode = true;
        document.body.classList.add('is-shared-mode', 'is-guest-shared-mode');
        const authModalEl = document.getElementById('modal-auth');
        if (authModalEl) authModalEl.classList.add('hidden');
        const savedGuest = sessionStorage.getItem('qp_guest_name');
        if (savedGuest) applyGuestNameBadge(savedGuest);
      }
      const htmlPage = (document.body && document.body.dataset && document.body.dataset.page) || 'home';
      isBooting = false;
      isInitialHistoryReplace = true;

      try {
        if (_isGuestSharedBoot && _isShareHashBoot) { /* doi shareLink.js xu ly hash */ } else if (htmlPage === 'create') {
          createBlankExam('', '', notifyQuotaError);
          syncWorkspaceToDOM();
          setEditorSubView('split');
          switchView('editor');
        } else if (htmlPage === 'editor') {
          setEditorSubView('split');
          switchView('editor');
        } else if (htmlPage === 'play') {
          const examId = new URLSearchParams(window.location.search).get('exam');
          let found = examId && Array.isArray(state.library)
            ? state.library.find(x => String(x.id) === String(examId))
            : null;
          if (!found && examId) {
            let sharedData = null;
            try {
              if (window.qpCloud && window.qpCloud.enabled && typeof window.qpCloud.getShortShare === 'function') {
                sharedData = await window.qpCloud.getShortShare(examId);
              }
            } catch (_) {}
            if (!sharedData && window.location.protocol !== 'file:') {
              try {
                const res = await fetch(`${window.location.origin}/share.php?id=${encodeURIComponent(examId)}`);
                if (res.ok) sharedData = await res.json();
              } catch (_) {}
            }
            if (sharedData && sharedData.r) {
              found = {
                id: examId,
                title: sharedData.t || 'Bộ đề chia sẻ',
                rawText: sharedData.r,
                examSettings: { ...createDefaultExamSettings(), ...(sharedData.s || {}), showSectionIntros: true },
                questionExtras: sharedData.x || {},
                updatedAt: Date.now(),
                attempts: []
              };
              if (!Array.isArray(state.library)) state.library = [];
              found.isSharedReadOnly = true;
              found.isSharedReadOnly = true; state.library.unshift(found);
            }
          }
          if (!found && examId && window.location.protocol !== 'file:') {
            try {
              const resApi = await fetch(`${window.location.origin}/api/shared-exam/${encodeURIComponent(examId)}`);
              if (resApi.ok) {
                const apiExam = await resApi.json();
                if (apiExam && apiExam.rawText) {
                  found = apiExam;
                  if (!Array.isArray(state.library)) state.library = [];
                  found.isSharedReadOnly = true; state.library.unshift(found);
                }
              }
            } catch (_) {}
          }
          if (!found && examId) {
            found = findLocalFallbackExam(examId);
            if (found) {
              if (!Array.isArray(state.library)) state.library = [];
              found.isSharedReadOnly = true; state.library.unshift(found);
            }
          }
          if (found && examId) {
            try {
              sessionStorage.setItem('qp_guest_shared_exam_' + examId, JSON.stringify({
                id: examId,
                t: found.title || '',
                r: found.rawText || '',
                s: found.examSettings || {},
                x: found.questionExtras || {},
                ownerId: found.ownerId || '',
                ownerDisplayName: found.ownerDisplayName || ''
              }));
            } catch (_) {}
          }
          if (_effectiveGuestBoot) {
            try { sessionStorage.removeItem('qp_guest_name'); } catch (_) {} let guestName = '';
            if (!guestName) {
              guestName = await promptGuestNameModal(found ? found.title : '');
              if (!guestName) {
                window.__qpGuestSharedMode = false;
                document.body.classList.remove('is-shared-mode', 'is-guest-shared-mode');
                openAuthModal(state.users.length > 0 ? 'login' : 'register', true);
                return;
              }
            }
            applyGuestNameBadge(guestName);
          }

          const loadFn = (QP.store && typeof QP.store.loadExamIntoWorkspace === 'function')
            ? QP.store.loadExamIntoWorkspace
            : (typeof loadExamIntoWorkspace === 'function' ? loadExamIntoWorkspace : null);

          if (found && loadFn) {
            loadFn(found, true, true);
            if (typeof syncWorkspaceToDOM === 'function') syncWorkspaceToDOM();
            if ((!state.parsed || !state.parsed.validCount) && QP.parser) {
              const parseFn = QP.parser.parse || QP.parser.parseExamText;
              if (typeof parseFn === 'function') {
                state.parsed = parseFn(state.rawText || found.rawText || '');
              }
            }
            if (state.parsed && Array.isArray(state.parsed.sections)) {
              state.selectedSectionIds = new Set(state.parsed.sections.map(s => s.id));
            }
            let _savedEs = {};
            try {
              const _rawEs = localStorage.getItem('qp_exam_settings_' + examId);
              if (_rawEs) _savedEs = JSON.parse(_rawEs) || {};
            } catch (_) {}
            state.examSettings = {
              ...createDefaultExamSettings(),
              ...(found.examSettings || {}),
              ..._savedEs,
              showSectionIntros: true
            };
            const isRetryWrongParam = new URLSearchParams(window.location.search).get('retryWrong') === '1';
            let retryWrongQs = null;
            if (isRetryWrongParam) {
              try {
                const rawRetry = sessionStorage.getItem('qp_retry_wrong_qs');
                if (rawRetry) retryWrongQs = JSON.parse(rawRetry);
                sessionStorage.removeItem('qp_retry_wrong_qs');
              } catch (_) {}
            }
            if (Array.isArray(retryWrongQs) && retryWrongQs.length > 0 && typeof buildQuizSession === 'function') {
              buildQuizSession(retryWrongQs);
            } else {
              const launchBtn = document.getElementById('btn-launch-quiz');
              if (launchBtn) {
                launchBtn.disabled = false;
                launchBtn.click();
              } else {
                switchView('lobby');
              }
            }
          } else {
            switchView('lobby');
          }
        } else if (htmlPage === 'exam') {
          const examId = new URLSearchParams(window.location.search).get('id');
          if (examId) {
            let found = Array.isArray(state.library)
              ? state.library.find(x => x && String(x.id) === String(examId))
              : null;
            if (!found && window.location.protocol !== 'file:') {
              try {
                const resApi = await fetch(`${window.location.origin}/api/shared-exam/${encodeURIComponent(examId)}`);
                if (resApi.ok) {
                  const apiExam = await resApi.json();
                  if (apiExam && apiExam.rawText) found = apiExam;
                }
              } catch (_) {}
            }
            if (!found && window.qpCloud && window.qpCloud.enabled && typeof window.qpCloud.getShortShare === 'function') {
              try {
                const sd = await window.qpCloud.getShortShare(examId);
                if (sd && sd.r) {
                  found = {
                    id: examId,
                    title: sd.t || 'B\u1ed9 \u0111\u1ec1 chia s\u1ebb',
                    rawText: sd.r,
                    examSettings: { ...createDefaultExamSettings(), ...(sd.s || {}), showSectionIntros: true },
                    questionExtras: sd.x || {},
                    updatedAt: Date.now(),
                    attempts: Array.isArray(sd.attempts) ? sd.attempts : []
                  };
                }
              } catch (_) {}
            }
            if (!found) found = findLocalFallbackExam(examId);
            if (found) {
              if (!Array.isArray(state.library)) state.library = [];
              if (!state.library.some(x => x && String(x.id) === String(found.id))) {
                found.isSharedReadOnly = true; state.library.unshift(found);
              }
              if (QP.store && typeof QP.store.mergeSharedAttemptsIntoExam === 'function') {
                QP.store.mergeSharedAttemptsIntoExam(found);
              }
              try {
                sessionStorage.setItem('qp_guest_shared_exam_' + examId, JSON.stringify({
                  id: examId,
                  t: found.title || '',
                  r: found.rawText || '',
                  s: found.examSettings || {},
                  x: found.questionExtras || {},
                  updatedAt: found.updatedAt || Date.now(),
                  ownerDisplayName: found.ownerDisplayName || '',
                  attempts: Array.isArray(found.attempts) ? found.attempts : []
                }));
              } catch (_) {}
            }
            if (QP.examDetailPage && typeof QP.examDetailPage.open === 'function') {
              QP.examDetailPage.open(examId);
            }
          }
        } else if (htmlPage === 'results') {
          const examId = new URLSearchParams(window.location.search).get('exam');
          if (examId) {
            let found = Array.isArray(state.library)
              ? state.library.find(x => x && String(x.id) === String(examId))
              : null;
            if (!found && window.location.protocol !== 'file:') {
              try {
                const resApi = await fetch(`${window.location.origin}/api/shared-exam/${encodeURIComponent(examId)}`);
                if (resApi.ok) {
                  const apiExam = await resApi.json();
                  if (apiExam && apiExam.rawText) found = apiExam;
                }
              } catch (_) {}
            }
            if (!found && window.qpCloud && window.qpCloud.enabled && typeof window.qpCloud.getShortShare === 'function') {
              try {
                const sd = await window.qpCloud.getShortShare(examId);
                if (sd && sd.r) {
                  found = {
                    id: examId,
                    title: sd.t || 'B\u1ed9 \u0111\u1ec1 chia s\u1ebb',
                    rawText: sd.r,
                    examSettings: { ...createDefaultExamSettings(), ...(sd.s || {}), showSectionIntros: true },
                    questionExtras: sd.x || {},
                    updatedAt: Date.now(),
                    attempts: Array.isArray(sd.attempts) ? sd.attempts : []
                  };
                }
              } catch (_) {}
            }
            if (!found) found = findLocalFallbackExam(examId);
            if (found) {
              if (!Array.isArray(state.library)) state.library = [];
              if (!state.library.some(x => x && String(x.id) === String(found.id))) {
                found.isSharedReadOnly = true; state.library.unshift(found);
              }
            }
            const loadFn = (QP.store && typeof QP.store.loadExamIntoWorkspace === 'function')
              ? QP.store.loadExamIntoWorkspace
              : (typeof loadExamIntoWorkspace === 'function' ? loadExamIntoWorkspace : null);
            if (found && loadFn) {
              loadFn(found, true, true);
              if (typeof syncWorkspaceToDOM === 'function') syncWorkspaceToDOM();
            }
          }
          const restored = typeof restoreGameSession === 'function' ? restoreGameSession('results') : null;
          if (restored === 'results' && typeof finishGame === 'function') {
            finishGame(switchView, true);
          } else if (examId) {
            if (_effectiveGuestBoot) {
              window.location.replace('/play.html?exam=' + encodeURIComponent(examId));
            } else {
              window.location.replace('/exam.html?id=' + encodeURIComponent(examId));
            }
            return;
          } else {
            switchView('home');
          }
        } else {
          switchView(el.views[htmlPage] ? htmlPage : 'home');
        }
      } finally {
        isInitialHistoryReplace = false;
      }
      saveCurrentRoute('replace');
    }
  }

  init();

})((window.QuizPop = window.QuizPop || {}));

/* qp_cute_exit_confirm */
(function () {
  if (window.__qpCuteExitInit) return;
  window.__qpCuteExitInit = true;

  let pendingBtn = null;

  function ensureModal() {
    let modal = document.getElementById('qp-cute-exit-modal');
    if (modal) return modal;

    modal = document.createElement('div');
    modal.id = 'qp-cute-exit-modal';
    modal.className = 'hidden fixed inset-0 z-[9999] flex items-center justify-center p-4';
    modal.style.background = 'rgba(58, 36, 54, 0.20)';
    modal.style.backdropFilter = 'blur(2px)';

    modal.innerHTML = `
      <div class="qp-cute-card relative w-full max-w-sm rounded-3xl bg-[#FFF9FB] border-2 border-[#F5DCE7] px-6 pt-7 pb-6 text-center shadow-xl">
        <!-- Mèo bám viền trên trái -->
        <svg class="pointer-events-none select-none absolute -top-[42px] left-10 w-[66px] h-[54px] drop-shadow-sm" viewBox="0 0 80 66" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path d="M16 32 L12 8 L30 20 Z" fill="#FFFDF9" stroke="#3A2436" stroke-width="2.4" stroke-linejoin="round"/>
          <path d="M17 26 L15 14 L25 21 Z" fill="#FBCFE8"/>
          <path d="M64 32 L68 8 L50 20 Z" fill="#FFFDF9" stroke="#3A2436" stroke-width="2.4" stroke-linejoin="round"/>
          <path d="M63 26 L65 14 L55 21 Z" fill="#FBCFE8"/>
          <path d="M14 44 C14 25 25 18 40 18 C55 18 66 25 66 44 C66 51 60 54 40 54 C20 54 14 51 14 44 Z" fill="#FFFDF9" stroke="#3A2436" stroke-width="2.4"/>
          <path d="M36 18 L38 25 M40 18 L40 26 M44 18 L42 25" stroke="#F472B6" stroke-width="2" stroke-linecap="round"/>
          <circle cx="30" cy="36" r="2.8" fill="#3A2436"/>
          <circle cx="50" cy="36" r="2.8" fill="#3A2436"/>
          <circle cx="29" cy="35" r="0.9" fill="#FFFFFF"/>
          <circle cx="49" cy="35" r="0.9" fill="#FFFFFF"/>
          <ellipse cx="23" cy="41" rx="4" ry="2.2" fill="#F9A8D4" opacity="0.7"/>
          <ellipse cx="57" cy="41" rx="4" ry="2.2" fill="#F9A8D4" opacity="0.7"/>
          <path d="M38 39 L42 39 L40 41.5 Z" fill="#F472B6"/>
          <path d="M36 43 C37.5 45 39.5 44.5 40 42.5 C40.5 44.5 42.5 45 44 43" stroke="#3A2436" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
          <path d="M8 38 L18 39 M9 43 L18 42 M72 38 L62 39 M71 43 L62 42" stroke="#7A4E61" stroke-width="1.6" stroke-linecap="round"/>
          <ellipse cx="24" cy="54" rx="7.5" ry="5.5" fill="#FFFDF9" stroke="#3A2436" stroke-width="2.2"/>
          <ellipse cx="56" cy="54" rx="7.5" ry="5.5" fill="#FFFDF9" stroke="#3A2436" stroke-width="2.2"/>
        </svg>

        <!-- Thỏ bám viền trên phải -->
        <svg class="pointer-events-none select-none absolute -top-[52px] right-10 w-[66px] h-[64px] drop-shadow-sm" viewBox="0 0 80 78" fill="none" xmlns="http://www.w3.org/2000/svg">
          <ellipse cx="28" cy="20" rx="7" ry="17" transform="rotate(-10 28 20)" fill="#FFFFFF" stroke="#3A2436" stroke-width="2.4"/>
          <ellipse cx="28" cy="21" rx="3.4" ry="11" transform="rotate(-10 28 21)" fill="#FBCFE8"/>
          <ellipse cx="52" cy="20" rx="7" ry="17" transform="rotate(10 52 20)" fill="#FFFFFF" stroke="#3A2436" stroke-width="2.4"/>
          <ellipse cx="52" cy="21" rx="3.4" ry="11" transform="rotate(10 52 21)" fill="#FBCFE8"/>
          <path d="M16 55 C16 37 26 30 40 30 C54 30 64 37 64 55 C64 62 58 65 40 65 C22 65 16 62 16 55 Z" fill="#FFFFFF" stroke="#3A2436" stroke-width="2.4"/>
          <circle cx="30" cy="48" r="2.8" fill="#3A2436"/>
          <circle cx="50" cy="48" r="2.8" fill="#3A2436"/>
          <circle cx="29" cy="47" r="0.9" fill="#FFFFFF"/>
          <circle cx="49" cy="47" r="0.9" fill="#FFFFFF"/>
          <ellipse cx="23" cy="53" rx="4" ry="2.2" fill="#F9A8D4" opacity="0.75"/>
          <ellipse cx="57" cy="53" rx="4" ry="2.2" fill="#F9A8D4" opacity="0.75"/>
          <ellipse cx="40" cy="51.5" rx="2.2" ry="1.5" fill="#F472B6"/>
          <path d="M36.5 55 C38 56.8 39.5 56.2 40 54.5 C40.5 56.2 42 56.8 43.5 55" stroke="#3A2436" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
          <ellipse cx="25" cy="65" rx="7.5" ry="5.5" fill="#FFFFFF" stroke="#3A2436" stroke-width="2.2"/>
          <ellipse cx="55" cy="65" rx="7.5" ry="5.5" fill="#FFFFFF" stroke="#3A2436" stroke-width="2.2"/>
        </svg>

        <h3 class="text-lg font-extrabold text-[#3A2436]">
          Xác nhận thoát bài làm
        </h3>
        <p class="mt-2 text-sm text-[#7A4E61] leading-relaxed">
          Bạn có chắc chắn muốn thoát không? Tiến trình làm bài hiện tại sẽ không được lưu.
        </p>
        <div class="mt-5 flex flex-col sm:flex-row gap-2.5">
          <button id="qp-cute-stay-btn" type="button"
            class="flex-1 px-4 py-2.5 rounded-2xl font-bold text-sm text-white shadow-sm transition hover:brightness-105 active:scale-95"
            style="background: linear-gradient(135deg, #EC4899 0%, #E11D74 100%);">
            Tiếp tục làm bài
          </button>
          <button id="qp-cute-leave-btn" type="button"
            class="flex-1 px-4 py-2.5 rounded-2xl font-bold text-sm text-[#7A4E61] bg-white border border-[#F5DCE7] hover:bg-[#FFF0F6] transition active:scale-95">
            Thoát
          </button>
        </div>
      </div>
    `;

    document.body.appendChild(modal);

    const closeModal = () => {
      modal.classList.add('hidden');
      pendingBtn = null;
    };

    modal.querySelector('#qp-cute-stay-btn').addEventListener('click', closeModal);
    modal.addEventListener('click', (ev) => {
      if (ev.target === modal) closeModal();
    });
    modal.querySelector('#qp-cute-leave-btn').addEventListener('click', () => {
      closeModal();
      if (typeof clearAllGameTimers === 'function') clearAllGameTimers();
      const params = new URLSearchParams(window.location.search);
      const st = (window.QuizPop && window.QuizPop.store && window.QuizPop.store.state) || {};
      const eid = (st.game && st.game.examId) || st.currentExamId || params.get('exam') || '';
      const nextParams = new URLSearchParams();
      if (eid) nextParams.set('exam', eid);
      const fromParam = params.get('from');
      if (fromParam) nextParams.set('from', fromParam);
      if (eid) {
        window.location.href = '/play.html?' + nextParams.toString();
        return;
      }
      window.location.href = '/play.html';
    });

    document.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape' && !modal.classList.contains('hidden')) {
        ev.preventDefault();
        closeModal();
      }
    });

    return modal;
  }

  document.addEventListener('click', (e) => {
    const btn = e.target && e.target.closest ? e.target.closest('button, a') : null;
    if (!btn) return;
    const playView = document.getElementById('view-play');
    if (!playView || playView.classList.contains('hidden') || !playView.contains(btn)) return;

    const text = (btn.textContent || '').trim();
    const isExitBtn = btn.id === 'btn-exit-play' || btn.id === 'btn-quit-play' || /\bThoát\b/i.test(text);
    if (!isExitBtn) return;

    if (btn.dataset.qpExitConfirmed === '1') return;

    e.preventDefault();
    e.stopImmediatePropagation();
    e.stopPropagation();

    pendingBtn = btn;
    const modal = ensureModal();
    modal.classList.remove('hidden');
  }, true);
})();

/* qp_split_play_url */
(function () {
  if (window.__qpSplitPlayUrlInit) return;
  window.__qpSplitPlayUrlInit = true;

  function syncPlayModeUrl() {
    if (!/\/play(?:\.html)?\/?$/i.test(window.location.pathname)) return;
    const playView = document.getElementById('view-play');
    if (!playView || playView.classList.contains('hidden')) return;

    const params = new URLSearchParams(window.location.search);
    if (params.get('mode') !== 'playing') {
      params.set('mode', 'playing');
      const nextUrl = window.location.pathname + '?' + params.toString() + window.location.hash;
      try { history.pushState({ qpMode: 'playing' }, '', nextUrl); } catch (_) {}
    }
  }

  function attachObserver() {
    const playView = document.getElementById('view-play');
    if (!playView) {
      setTimeout(attachObserver, 250);
      return;
    }
    syncPlayModeUrl();
    const obs = new MutationObserver(() => syncPlayModeUrl());
    obs.observe(playView, { attributes: true, attributeFilter: ['class'] });
  }

  window.addEventListener('popstate', () => {
    if (!/\/play(?:\.html)?\/?$/i.test(window.location.pathname)) return;
    const params = new URLSearchParams(window.location.search);
    const playView = document.getElementById('view-play');
    if (params.get('mode') !== 'playing' && playView && !playView.classList.contains('hidden')) {
      window.location.reload();
    }
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', attachObserver);
  } else {
    attachObserver();
  }
})();

/* qp_exam_sort_feature */
(function () {
  if (window.__qpExamSortInit) return;
  window.__qpExamSortInit = true;

  const STORAGE_KEY = 'qp_exam_sort_mode_v1';
  const SORT_OPTIONS = [
    { value: 'time_desc',  label: 'Mới nhất' },
    { value: 'time_asc',   label: 'Cũ nhất' },
    { value: 'name_asc',   label: 'Tên A → Z' },
    { value: 'name_desc',  label: 'Tên Z → A' },
    { value: 'count_desc', label: 'Nhiều câu nhất' },
    { value: 'count_asc',  label: 'Ít câu nhất' }
  ];

  let isSortingDom = false;

  function getSortMode() {
    try {
      const v = localStorage.getItem(STORAGE_KEY);
      if (SORT_OPTIONS.some(o => o.value === v)) return v;
    } catch (_) {}
    return 'time_desc';
  }

  function setSortMode(mode) {
    try { localStorage.setItem(STORAGE_KEY, mode); } catch (_) {}
  }

  function parseDateFromText(txt) {
    const m = String(txt || '').match(/(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2}))?/);
    if (!m) return 0;
    return new Date(
      Number(m[3]),
      Number(m[2]) - 1,
      Number(m[1]),
      Number(m[4] || 0),
      Number(m[5] || 0)
    ).getTime();
  }

  function findItemForCard(card, list) {
    if (!Array.isArray(list) || !list.length) return null;
    const idSet = new Map(list.map(it => [String(it.id), it]));

    const checkEl = (node) => {
      if (!node || !node.attributes) return null;
      for (const attr of node.attributes) {
        if (attr.name.startsWith('data-') && idSet.has(attr.value)) {
          return idSet.get(attr.value);
        }
      }
      return null;
    };

    const direct = checkEl(card);
    if (direct) return direct;

    const inner = card.querySelectorAll('[data-lib-del],[data-lib-play],[data-lib-edit],[data-exam-id],[data-id],[data-trash-restore],[data-trash-del]');
    for (const el of inner) {
      const hit = checkEl(el);
      if (hit) return hit;
    }
    return null;
  }

  function getCardMeta(card, list, isTrash) {
    const text = (card.textContent || '').trim();
    const item = findItemForCard(card, list);

    let name = item && item.title ? String(item.title).trim() : '';
    if (!name) {
      const titleEl = card.querySelector('h2, h3, h4, .font-extrabold, .font-bold');
      name = titleEl ? titleEl.textContent.trim() : text.split('\n')[0].trim();
    }

    let time = item ? Number((isTrash ? item.deletedAt : 0) || item.updatedAt || item.createdAt || 0) : 0;
    if (!time) time = parseDateFromText(text);

    let count = 0;
    const cm = text.match(/(\d+)\s*câu/i);
    if (cm) count = Number(cm[1]);

    return { card, name, time, count };
  }

  function sortCardsInContainer(container, list, isTrash) {
    if (!container) return;
    const cards = Array.from(container.children).filter(el =>
      el.nodeType === 1 && !el.classList.contains('qp-sort-wrap')
    );
    if (cards.length <= 1) return;

    const mode = getSortMode();
    const metas = cards.map(c => getCardMeta(c, list, isTrash));

    metas.sort((a, b) => {
      switch (mode) {
        case 'time_asc':   return a.time - b.time;
        case 'name_asc':   return a.name.localeCompare(b.name, 'vi', { numeric: true, sensitivity: 'base' });
        case 'name_desc':  return b.name.localeCompare(a.name, 'vi', { numeric: true, sensitivity: 'base' });
        case 'count_desc': return (b.count - a.count) || (b.time - a.time);
        case 'count_asc':  return (a.count - b.count) || (b.time - a.time);
        case 'time_desc':
        default:           return b.time - a.time;
      }
    });

    const changed = metas.some((m, idx) => m.card !== cards[idx]);
    if (!changed) return;

    isSortingDom = true;
    try {
      const frag = document.createDocumentFragment();
      metas.forEach(m => frag.appendChild(m.card));
      container.appendChild(frag);
    } finally {
      setTimeout(() => { isSortingDom = false; }, 0);
    }
  }

  function findListContainer(viewEl, selectorHint) {
    if (!viewEl) return null;
    if (selectorHint) {
      const exact = viewEl.querySelector(selectorHint);
      if (exact) return exact;
    }
    const sampleBtn = viewEl.querySelector('[data-lib-del], [data-trash-restore], [data-trash-del]');
    if (sampleBtn) {
      let node = sampleBtn.parentElement;
      while (node && node !== viewEl) {
        if (node.parentElement && (
          node.parentElement.classList.contains('grid') ||
          /space-y-/.test(node.parentElement.className || '') ||
          node.parentElement.id.includes('list') ||
          node.parentElement.id.includes('grid')
        )) {
          return node.parentElement;
        }
        node = node.parentElement;
      }
    }
    return null;
  }

  function sortAllVisibleLists() {
    if (isSortingDom) return;
    const st = (window.QuizPop && window.QuizPop.store && window.QuizPop.store.state) || {};
    const lib = Array.isArray(st.library) ? st.library : [];
    const trash = Array.isArray(st.trash) ? st.trash : [];

    // 1. Man hinh chinh
    const homeList = document.getElementById('home-exams-list');
    if (homeList) sortCardsInContainer(homeList, lib, false);

    // 2. Kho de
    const libView = document.getElementById('view-library');
    if (libView) {
      const libList = findListContainer(libView, '#library-list, #library-grid, #lib-list');
      if (libList) sortCardsInContainer(libList, lib, false);
    }

    // 3. Thung rac
    const trashView = document.getElementById('view-trash');
    if (trashView) {
      const trashList = findListContainer(trashView, '#trash-list, #trash-grid');
      if (trashList) sortCardsInContainer(trashList, trash, true);
    }
  }

  function createSortControl(id) {
    const wrap = document.createElement('div');
    wrap.className = 'qp-sort-wrap';
    wrap.id = id;

    const select = document.createElement('select');
    select.className = 'qp-sort-select';
    select.title = 'Sắp xếp bộ đề';
    select.setAttribute('aria-label', 'Sắp xếp bộ đề');

    const current = getSortMode();
    SORT_OPTIONS.forEach(opt => {
      const o = document.createElement('option');
      o.value = opt.value;
      o.textContent = 'Sắp xếp: ' + opt.label;
      if (opt.value === current) o.selected = true;
      select.appendChild(o);
    });

    select.addEventListener('change', (e) => {
      const val = e.target.value;
      setSortMode(val);
      document.querySelectorAll('.qp-sort-select').forEach(sel => {
        if (sel.value !== val) sel.value = val;
      });
      sortAllVisibleLists();
    });

    wrap.appendChild(select);
    return wrap;
  }

  function mountControls() {
    // 1. Man hinh chinh (canh nhan "1 de")
    const homeCount = document.getElementById('home-exams-count') || document.getElementById('mpe-count-badge');
    if (homeCount && homeCount.parentNode && !document.getElementById('qp-sort-home')) {
      const ctrl = createSortControl('qp-sort-home');
      const group = document.createElement('div');
      group.className = 'flex items-center gap-2';
      homeCount.parentNode.insertBefore(group, homeCount);
      group.appendChild(ctrl);
      group.appendChild(homeCount);
    }

    // 2. Kho de (dat ngay phia duoi chu "Kho de", can thang le trai)
    const libView = document.getElementById('view-library');
    if (libView && !document.getElementById('qp-sort-library')) {
      const h1 = libView.querySelector('h1');
      const headerRow = h1 ? h1.parentElement : null;
      if (headerRow && headerRow.parentNode) {
        const ctrl = createSortControl('qp-sort-library');
        ctrl.style.display = 'flex';
        ctrl.style.marginTop = '8px';
        ctrl.style.marginBottom = '14px';
        headerRow.parentNode.insertBefore(ctrl, headerRow.nextSibling);
      }
    }

    // 3. Thung rac (dat ngay trong cum nut goc tren phai, canh nut "Kho de")
    const trashView = document.getElementById('view-trash');
    if (trashView && !document.getElementById('qp-sort-trash')) {
      const h1 = trashView.querySelector('h1');
      const headerRow = h1 ? h1.parentElement : null;
      const actionBar = headerRow ? Array.from(headerRow.children).find(ch => ch !== h1 && ch.querySelector('button, a')) : null;
      if (actionBar) {
        const ctrl = createSortControl('qp-sort-trash');
        actionBar.insertBefore(ctrl, actionBar.firstChild);
      }
    }
  }

  function startObserver() {
    mountControls();
    sortAllVisibleLists();
    const obs = new MutationObserver(() => {
      if (isSortingDom) return;
      mountControls();
      sortAllVisibleLists();
    });
    obs.observe(document.body || document.documentElement, { childList: true, subtree: true });
    setTimeout(() => { mountControls(); sortAllVisibleLists(); }, 350);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', startObserver);
  } else {
    startObserver();
  }
})();

/* qp_per_exam_settings_isolation */
(function () {
  if (window.__qpPerExamSettingsInit) return;
  window.__qpPerExamSettingsInit = true;

  function getDefaultSettings() {
    const QP = window.QuizPop || {};
    if (QP.constants && typeof QP.constants.createDefaultExamSettings === 'function') {
      return QP.constants.createDefaultExamSettings();
    }
    if (QP.store && typeof QP.store.createDefaultExamSettings === 'function') {
      return QP.store.createDefaultExamSettings();
    }
    return {
      timeMode: 'none',
      timePerQuestion: 20,
      totalExamMinutes: 15,
      showInstantFeedback: true,
      autoAdvance: false,
      autoAdvanceDelay: 1.2,
      allowNavigator: true,
      shuffleQuestions: false,
      shuffleOptions: false,
      showSectionIntros: true
    };
  }

  function loadSettingsForExamId(examId) {
    const QP = window.QuizPop || {};
    const st = QP.store && QP.store.state;
    if (!st || !examId) return;

    const idStr = String(examId);
    st.currentExamId = idStr;

    let saved = null;
    try {
      const raw = localStorage.getItem('qp_exam_settings_' + idStr);
      if (raw) saved = JSON.parse(raw);
    } catch (_) {}

    const entry = Array.isArray(st.library)
      ? st.library.find(x => String(x.id) === idStr)
      : null;

    st.examSettings = {
      ...getDefaultSettings(),
      ...(entry && entry.examSettings ? entry.examSettings : {}),
      ...(saved || {})
    };
  }

  // Khi bam nut Cai dat hoac Luyen de cua 1 bai cu the -> nap dung cai dat cua bai do truoc
  document.addEventListener('click', (e) => {
    const btn = e.target && e.target.closest
      ? e.target.closest('[data-home-settings], [data-lib-settings], [data-home-play], [data-lib-play]')
      : null;
    if (!btn) return;
    const eid = btn.getAttribute('data-home-settings')
      || btn.getAttribute('data-lib-settings')
      || btn.getAttribute('data-home-play')
      || btn.getAttribute('data-lib-play');
    if (eid) loadSettingsForExamId(eid);
  }, true);

  // Khi mo truc tiep trang chi tiet / luyen de / sua de co ?id= hoac ?exam=
  function syncFromUrl() {
    try {
      const sp = new URLSearchParams(window.location.search);
      const eid = sp.get('id') || sp.get('exam');
      if (eid) loadSettingsForExamId(eid);
    } catch (_) {}
  }

  syncFromUrl();
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      syncFromUrl();
      setTimeout(syncFromUrl, 250);
    });
  } else {
    setTimeout(syncFromUrl, 250);
  }
})();

/* qp_explicit_editor_save */
(function () {
  if (window.__qpExplicitEditorSaveInit) return;
  window.__qpExplicitEditorSaveInit = true;

  const RETURN_KEY = 'qp_editor_return_url';
  const isEditorUrl = (pathname) => /\/(create|editor)(\.html)?$/i.test(pathname || '');

  // Ghi nho trang hien tai neu khong phai trang soan/sua de
  try {
    if (!isEditorUrl(window.location.pathname)) {
      sessionStorage.setItem(RETURN_KEY, window.location.pathname + window.location.search + window.location.hash);
    }
  } catch (_) {}

  document.addEventListener('click', (e) => {
    const btn = e.target && e.target.closest ? e.target.closest('#btn-start-from-editor') : null;
    if (!btn) return;

    e.preventDefault();
    e.stopImmediatePropagation();

    const QP = window.QuizPop || {};
    const store = QP.store || {};
    const st = store.state || {};
    const dom = QP.dom || {};
    const el = dom.el || {};
    const showToast = dom.showToast || (() => {});
    const notifyQuotaError = dom.notifyQuotaError || (() => {});

    const titleInput = el.examTitleInput || document.getElementById('exam-title-input');
    const curTitle = (titleInput ? titleInput.value : st.examTitle || '').trim();

    if (st.titleDuplicateError || (curTitle && typeof store.isExamTitleDuplicate === 'function' && store.isExamTitleDuplicate(curTitle, st.currentExamId))) {
      showToast('Tên bộ đề đã tồn tại! Vui lòng đặt tên khác trước khi lưu.', 'error');
      if (titleInput) titleInput.focus();
      return;
    }

    if (!st.parsed || st.parsed.validCount === 0) {
      showToast('Cần ít nhất 1 câu hỏi hợp lệ có dấu * đáp án đúng trước khi lưu!', 'error');
      return;
    }

    /* qp_create_step2_settings */
    const isCreateNewPage = /\/create(?:\.html)?\/?$/i.test(window.location.pathname || '');
    if (isCreateNewPage && !window.__qpCreateSettingsConfirmed) {
      const openSettingsBtn = document.getElementById('btn-open-exam-settings');
      const doneBtn = document.getElementById('me-done-btn');
      if (openSettingsBtn && doneBtn) {
        if (!doneBtn.dataset.qpOrigHtml) doneBtn.dataset.qpOrigHtml = doneBtn.innerHTML;
        doneBtn.innerHTML = '<span>Hoàn tất &amp; Tạo đề</span>';
        const onConfirmCreate = (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          doneBtn.removeEventListener('click', onConfirmCreate, true);
          if (doneBtn.dataset.qpOrigHtml) doneBtn.innerHTML = doneBtn.dataset.qpOrigHtml;
          const modal = document.getElementById('modal-exam-settings');
          if (modal) modal.classList.add('hidden');
          window.__qpCreateSettingsConfirmed = true;
          const saveBtn = document.getElementById('btn-start-from-editor');
          if (saveBtn) saveBtn.click();
        };
        doneBtn.addEventListener('click', onConfirmCreate, true);
        openSettingsBtn.click();
        return;
      }
    }
    window.__qpCreateSettingsConfirmed = false;

    window.__qpAllowExplicitSave = true;
    try {
      st.examTitle = curTitle;
      if (QP.libraryView && typeof QP.libraryView.saveCurrentExamToLibrary === 'function') {
        QP.libraryView.saveCurrentExamToLibrary(true);
      } else if (typeof store.autoSaveCurrentExam === 'function') {
        store.autoSaveCurrentExam(notifyQuotaError, true);
      }
      if (typeof store.flushPendingExamSave === 'function') {
        store.flushPendingExamSave();
      }
    } finally {
      window.__qpAllowExplicitSave = false;
    }

    showToast('\u0110ang \u0111\u1ed3ng b\u1ed9 b\u1ed9 \u0111\u1ec1...', 'info');
    (async () => {
      try {
        if (typeof store.flushPendingExamSave === 'function') {
          await store.flushPendingExamSave();
        }
        const sbApi = (window.QuizPop && window.QuizPop.supabase) || window.QPSupabase;
        if (sbApi && typeof sbApi.saveVault === 'function') {
          const cleanLib = (st.library || []).filter(e => e && !e.isSharedReadOnly);
          await sbApi.saveVault(cleanLib, Array.isArray(st.history) ? st.history : []);
        }
      } catch (err) {
        console.warn('[SaveVaultBeforeRedirect]', err);
      }
      showToast('\u0110\u00e3 l\u01b0u b\u1ed9 \u0111\u1ec1!', 'success');
      setTimeout(() => {
        let targetUrl = '/dashboard.html';
        try {
          const saved = sessionStorage.getItem(RETURN_KEY);
          if (saved && !isEditorUrl(saved.split('?')[0])) {
            targetUrl = saved;
          } else if (document.referrer) {
            const ref = new URL(document.referrer, window.location.origin);
            if (ref.origin === window.location.origin && !isEditorUrl(ref.pathname)) {
              targetUrl = ref.pathname + ref.search + ref.hash;
            }
          }
        } catch (_) {}
        window.location.href = targetUrl;
      }, 250);
    })();
  }, true);
})();

/* qp_persist_sound_per_user */
(function () {
  if (window.__qpPersistSoundInit) return;
  window.__qpPersistSoundInit = true;

  const KEY_PREFIX = 'qp_sound_enabled_';

  function getActiveUid() {
    try {
      const st = window.QuizPop && window.QuizPop.store && window.QuizPop.store.state;
      if (st && st.activeUserId) return String(st.activeUserId);
    } catch (_) {}
    return 'guest';
  }

  function updateSoundIcons(enabled) {
    ['sound-icon-on', 'play-sound-icon-on'].forEach(id => {
      const node = document.getElementById(id);
      if (node) node.classList.toggle('hidden', !enabled);
    });
    ['sound-icon-off', 'play-sound-icon-off'].forEach(id => {
      const node = document.getElementById(id);
      if (node) node.classList.toggle('hidden', enabled);
    });
  }

  function applySoundForUser(uid) {
    const QP = window.QuizPop;
    if (!QP || !QP.SoundFX) return;
    const key = KEY_PREFIX + (uid || 'guest');
    let enabled = true;
    try {
      const saved = localStorage.getItem(key);
      if (saved === '0' || saved === 'false') enabled = false;
      else if (saved === '1' || saved === 'true') enabled = true;
    } catch (_) {}
    QP.SoundFX.enabled = enabled;
    updateSoundIcons(enabled);
  }

  function saveSoundForCurrentUser() {
    const QP = window.QuizPop;
    if (!QP || !QP.SoundFX) return;
    const key = KEY_PREFIX + getActiveUid();
    try {
      localStorage.setItem(key, QP.SoundFX.enabled ? '1' : '0');
    } catch (_) {}
    updateSoundIcons(QP.SoundFX.enabled);
  }

  function hookActiveUserWatch() {
    try {
      const st = window.QuizPop && window.QuizPop.store && window.QuizPop.store.state;
      if (!st || st.__qpSoundUserHooked) return;
      st.__qpSoundUserHooked = true;
      let currentVal = st.activeUserId;
      Object.defineProperty(st, 'activeUserId', {
        configurable: true,
        enumerable: true,
        get() { return currentVal; },
        set(nextVal) {
          const changed = nextVal !== currentVal;
          currentVal = nextVal;
          if (changed) applySoundForUser(nextVal);
        }
      });
    } catch (_) {}
  }

  document.addEventListener('click', (e) => {
    const btn = e.target && e.target.closest
      ? e.target.closest('#sound-toggle-btn, #play-sound-toggle-btn')
      : null;
    if (!btn) return;
    setTimeout(saveSoundForCurrentUser, 0);
  }, true);

  hookActiveUserWatch();
  applySoundForUser(getActiveUid());

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      hookActiveUserWatch();
      applySoundForUser(getActiveUid());
    });
  }
})();
/* /qp_persist_sound_per_user */

/* qp_streak_praise_fx */
(function () {
  if (window.__qpStreakPraiseInit) return;
  window.__qpStreakPraiseInit = true;

  const PRAISE_LEVELS = [
    { min: 2,  word: 'Good!',         file: 'good.mp3',         tier: 1, rate: 0.96, pitch: 0.85 },
    { min: 3,  word: 'Nice!',         file: 'nice.mp3',         tier: 1, rate: 0.95, pitch: 0.83 },
    { min: 4,  word: 'Great!',        file: 'great.mp3',        tier: 2, rate: 0.93, pitch: 0.80 },
    { min: 5,  word: 'Awesome!',      file: 'awesome.mp3',      tier: 2, rate: 0.92, pitch: 0.78 },
    { min: 6,  word: 'Amazing!',      file: 'amazing.mp3',      tier: 3, rate: 0.90, pitch: 0.75 },
    { min: 7,  word: 'Fantastic!',    file: 'fantastic.mp3',    tier: 3, rate: 0.88, pitch: 0.72 },
    { min: 8,  word: 'Excellent!',    file: 'excellent.mp3',    tier: 4, rate: 0.86, pitch: 0.70 },
    { min: 9,  word: 'Incredible!',   file: 'incredible.mp3',   tier: 4, rate: 0.84, pitch: 0.68 },
    { min: 10, word: 'Outstanding!',  file: 'outstanding.mp3',  tier: 5, rate: 0.82, pitch: 0.65 },
    { min: 11, word: 'Unbelievable!', file: 'unbelievable.mp3', tier: 5, rate: 0.78, pitch: 0.62 }
  ];

  let lastStreak = 0;
  let hideTimer = null;
  let audioCtx = null;
  let activeMasterGain = null;
  const audioCache = new Map();
  const missingFiles = new Set();

  function getLevelForStreak(streak) {
    let picked = PRAISE_LEVELS[0];
    for (const lvl of PRAISE_LEVELS) {
      if (streak >= lvl.min) picked = lvl;
    }
    return picked;
  }

  function ensurePraiseElement() {
    let praise = document.getElementById('qp-streak-praise');
    if (!praise && document.body) {
      praise = document.createElement('div');
      praise.id = 'qp-streak-praise';
      document.body.appendChild(praise);
    }
    return praise;
  }

  function isSoundMuted() {
    try {
      const sfx = window.QuizPop && window.QuizPop.SoundFX;
      if (sfx && (sfx.enabled === false || sfx.muted === true || sfx.isMuted === true)) {
        return true;
      }
      if (localStorage.getItem('quizpop_muted') === '1' || localStorage.getItem('qp_muted') === '1') {
        return true;
      }
    } catch (_) {}
    return false;
  }

  function stopAllPraiseFx() {
    clearTimeout(hideTimer);
    const praise = document.getElementById('qp-streak-praise');
    if (praise && praise.className) {
      praise.className = '';
    }
    try {
      if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    } catch (_) {}
    try {
      audioCache.forEach(a => {
        a.pause();
        a.currentTime = 0;
      });
    } catch (_) {}
    try {
      if (activeMasterGain && audioCtx) {
        activeMasterGain.gain.cancelScheduledValues(audioCtx.currentTime);
        activeMasterGain.gain.setValueAtTime(0.0001, audioCtx.currentTime);
        activeMasterGain = null;
      }
    } catch (_) {}
  }

  function getAudioCtx() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!audioCtx) audioCtx = new AC();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    return audioCtx;
  }

  function playCinematicImpact(tier) {
    if (isSoundMuted()) return;
    try {
      const ctx = getAudioCtx();
      if (!ctx) return;

      const now = ctx.currentTime;
      const master = ctx.createGain();
      activeMasterGain = master;
      master.gain.setValueAtTime(0.001, now);
      master.gain.exponentialRampToValueAtTime(0.22 + tier * 0.04, now + 0.02);
      master.gain.exponentialRampToValueAtTime(0.0001, now + 0.85 + tier * 0.18);
      master.connect(ctx.destination);

      const sub = ctx.createOscillator();
      const subG = ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(140 + tier * 12, now);
      sub.frequency.exponentialRampToValueAtTime(34, now + 0.45 + tier * 0.06);
      subG.gain.setValueAtTime(1.0, now);
      subG.gain.exponentialRampToValueAtTime(0.001, now + 0.55 + tier * 0.08);
      sub.connect(subG);
      subG.connect(master);
      sub.start(now);
      sub.stop(now + 0.65 + tier * 0.08);

      const baseFreqs = {
        1: [130.81, 196.00],
        2: [146.83, 220.00, 293.66],
        3: [164.81, 246.94, 329.63],
        4: [174.61, 261.63, 349.23, 523.25],
        5: [130.81, 196.00, 261.63, 392.00, 523.25]
      };
      const freqs = baseFreqs[tier] || baseFreqs[1];
      freqs.forEach((f, i) => {
        [-6, 6].forEach(detune => {
          const osc = ctx.createOscillator();
          const filt = ctx.createBiquadFilter();
          const g = ctx.createGain();

          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(f, now);
          osc.detune.setValueAtTime(detune, now);

          filt.type = 'lowpass';
          filt.Q.setValueAtTime(3 + tier, now);
          filt.frequency.setValueAtTime(320, now);
          filt.frequency.exponentialRampToValueAtTime(1800 + tier * 550, now + 0.12);
          filt.frequency.exponentialRampToValueAtTime(380, now + 0.75 + tier * 0.14);

          g.gain.setValueAtTime(0.001, now + i * 0.02);
          g.gain.linearRampToValueAtTime(0.14 / Math.sqrt(freqs.length), now + 0.05 + i * 0.02);
          g.gain.exponentialRampToValueAtTime(0.0001, now + 0.75 + tier * 0.15);

          osc.connect(filt);
          filt.connect(g);
          g.connect(master);
          osc.start(now + i * 0.02);
          osc.stop(now + 0.85 + tier * 0.16);
        });
      });

      if (tier >= 3) {
        const bufSize = Math.floor(ctx.sampleRate * 0.5);
        const noiseBuf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
        const data = noiseBuf.getChannelData(0);
        for (let i = 0; i < bufSize; i++) data[i] = (Math.random() * 2 - 1);

        const noise = ctx.createBufferSource();
        noise.buffer = noiseBuf;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(900, now);
        bp.frequency.exponentialRampToValueAtTime(3600 + tier * 400, now + 0.35);
        bp.Q.setValueAtTime(2.5, now);

        const ng = ctx.createGain();
        ng.gain.setValueAtTime(0.001, now);
        ng.gain.linearRampToValueAtTime(0.09 + tier * 0.02, now + 0.08);
        ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.48);

        noise.connect(bp);
        bp.connect(ng);
        ng.connect(master);
        noise.start(now);
        noise.stop(now + 0.5);
      }
    } catch (_) {}
  }

  function pickEpicVoice() {
    const voices = window.speechSynthesis && window.speechSynthesis.getVoices
      ? window.speechSynthesis.getVoices()
      : [];
    if (!voices.length) return null;

    const preferred = [
      /Microsoft (Christopher|Eric|Davis|Guy|Andrew|Brian).*Natural/i,
      /Microsoft (George|Ryan|David)/i,
      /Google UK English Male/i,
      /Google US English/i,
      /Daniel|Alex/i
    ];
    for (const rx of preferred) {
      const hit = voices.find(v => /^en/i.test(v.lang) && rx.test(v.name));
      if (hit) return hit;
    }
    return voices.find(v => /^en[-_](US|GB)/i.test(v.lang))
      || voices.find(v => /^en/i.test(v.lang))
      || null;
  }

  function speakTTS(level) {
    if (isSoundMuted() || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(level.word);
      utter.lang = 'en-US';
      utter.rate = level.rate;
      utter.pitch = level.pitch;
      utter.volume = 1.0;
      const v = pickEpicVoice();
      if (v) utter.voice = v;
      window.speechSynthesis.speak(utter);
    } catch (_) {}
  }

  function speakPraise(level) {
    if (isSoundMuted()) return;
    playCinematicImpact(level.tier);

    const url = '/assets/streak-voices/' + level.file;
    if (missingFiles.has(url)) {
      speakTTS(level);
      return;
    }

    try {
      let audio = audioCache.get(url);
      if (!audio) {
        audio = new Audio(url);
        audio.volume = 1.0;
        audioCache.set(url, audio);
      }
      audio.currentTime = 0;
      const p = audio.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {
          missingFiles.add(url);
          if (!isSoundMuted()) speakTTS(level);
        });
      }
    } catch (_) {
      missingFiles.add(url);
      if (!isSoundMuted()) speakTTS(level);
    }
  }

  function showPraiseText(level, streak) {
    if (isSoundMuted()) return;
    const praise = ensurePraiseElement();
    if (!praise) return;

    praise.className = '';
    praise.textContent = `${level.word}  x${streak}`;
    void praise.offsetWidth;
    praise.className = `tier-${level.tier} show`;

    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => {
      praise.className = '';
    }, 1500);
  }

  function syncStreakFx() {
    const playView = document.getElementById('view-play');
    const isPlaying = playView && !playView.classList.contains('hidden');
    if (!isPlaying) {
      lastStreak = 0;
      stopAllPraiseFx();
      return;
    }

    const badge = document.getElementById('hud-streak-badge');
    const valEl = document.getElementById('hud-streak-value');
    if (!badge || !valEl || badge.classList.contains('hidden')) {
      lastStreak = 0;
      return;
    }

    const match = (valEl.textContent || '').match(/(\d+)/);
    const curStreak = match ? Number(match[1]) : 0;

    if (curStreak < 2) {
      lastStreak = curStreak;
      return;
    }

    if (isSoundMuted()) {
      lastStreak = curStreak;
      stopAllPraiseFx();
      return;
    }

    const level = getLevelForStreak(curStreak);
    if (curStreak > lastStreak) {
      lastStreak = curStreak;
      showPraiseText(level, curStreak);
      speakPraise(level);
    } else if (curStreak < lastStreak) {
      lastStreak = curStreak;
    }
  }

  function startStreakObserver() {
    ensurePraiseElement();
    /* qp_preload_praise_voices */
    PRAISE_LEVELS.forEach(lvl => {
      const u = '/assets/streak-voices/' + lvl.file;
      missingFiles.add(u); return; // tat preload mp3 tranh 404
      try {
        const a = new Audio();
        a.preload = 'auto';
        a.volume = 1.0;
        a.addEventListener('error', () => {
          missingFiles.add(u);
          audioCache.delete(u);
        }, { once: true });
        a.src = u;
        a.load();
        audioCache.set(u, a);
      } catch (_) {}
    });
    if ('speechSynthesis' in window && window.speechSynthesis.getVoices) {
      window.speechSynthesis.getVoices();
    }

    // Neu nguoi dung bam nut tat am giua chung -> ngat hieu ung & am thanh khen ngay lap tuc
    document.addEventListener('click', () => {
      setTimeout(() => {
        if (isSoundMuted()) stopAllPraiseFx();
      }, 0);
    }, true);

    let rafId = 0;
    const obs = new MutationObserver((mutations) => {
      const onlyOwn = mutations.every(m => m.target && m.target.id === 'qp-streak-praise');
      if (onlyOwn || rafId) return;
      rafId = requestAnimationFrame(() => {
        rafId = 0;
        syncStreakFx();
      });
    });
    obs.observe(document.body || document.documentElement, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['class']
    });
    syncStreakFx();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', startStreakObserver);
  } else {
    startStreakObserver();
  }
})();