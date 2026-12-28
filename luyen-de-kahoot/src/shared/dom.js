(function (QP) {
  'use strict';

  const el = {
    views: {
      home: document.getElementById('view-home'),
      editor: document.getElementById('view-editor'),
      lobby: document.getElementById('view-lobby'),
      sectionIntro: document.getElementById('view-section-intro'),
      play: document.getElementById('view-play'),
      results: document.getElementById('view-results'),
      library: document.getElementById('view-library'),
      trash: document.getElementById('view-trash'),
      account: document.getElementById('view-account')
    },
    // Topbar / Sidebar
    navTabs: document.querySelectorAll('.nav-tab'),
    libraryCountBadge: document.getElementById('library-count-badge'),
    trashCountBadge: document.getElementById('trash-count-badge'),
    headerUserPill: document.getElementById('header-user-pill'),
    headerUserAvatar: document.getElementById('header-user-avatar'),
    headerUserName: document.getElementById('header-user-name'),
    soundToggleBtn: document.getElementById('sound-toggle-btn'),
    soundIconOn: document.getElementById('sound-icon-on'),
    soundIconOff: document.getElementById('sound-icon-off'),
    quickQImageInput: document.getElementById('quick-q-image-input'),
    // Home
    homeGreeting: document.getElementById('home-greeting'),
    homeSearchWrap: document.getElementById('home-search-wrap'),
    homeSearchInput: document.getElementById('home-search-input'),
    homeSearchResults: document.getElementById('home-search-results'),
    homeLibrarySub: document.getElementById('home-library-sub'),
    homeCardsSub: document.getElementById('home-cards-sub'),
    homeTrashSub: document.getElementById('home-trash-sub'),
    homeAccountSub: document.getElementById('home-account-sub'),
    homeResumeEmpty: document.getElementById('home-resume-empty'),
    homeExamsSection: document.getElementById('home-exams-section'),
    homeExamsCount: document.getElementById('home-exams-count'),
    homeExamsList: document.getElementById('home-exams-list'),
    // Editor
    examTitleInput: document.getElementById('exam-title-input'),
    autosaveStatusBadge: document.getElementById('autosave-status-badge'),
    editorTextarea: document.getElementById('editor-textarea'),
    editorBackdrop: document.getElementById('editor-backdrop'),
    codeLineCount: document.getElementById('code-line-count'),
    subtabSplit: document.getElementById('subtab-split'),
    subtabCards: document.getElementById('subtab-cards'),
    subtabCardsCount: document.getElementById('subtab-cards-count'),
    editorQuickSettingsSummary: document.getElementById('editor-quick-settings-summary'),
    editorSplitPane: document.getElementById('editor-split-pane'),
    editorCardsPane: document.getElementById('editor-cards-pane'),
    fullCardsContainer: document.getElementById('full-cards-container'),
    parseStatusPill: document.getElementById('parse-status-pill'),
    statSections: document.getElementById('stat-sections'),
    statQuestions: document.getElementById('stat-questions'),
    statReady: document.getElementById('stat-ready'),
    parseWarningsBox: document.getElementById('parse-warnings-box'),
    parsedPreviewList: document.getElementById('parsed-preview-list'),
    // Lobby
    lobbyExamTitle: document.getElementById('lobby-exam-title'),
    lobbyExamMeta: document.getElementById('lobby-exam-meta'),
    lobbySectionPills: document.getElementById('lobby-section-pills'),
    lobbySettingsMount: document.getElementById('lobby-settings-mount'),
    lobbySelectedSummary: document.getElementById('lobby-selected-summary'),
    btnLaunchQuiz: document.getElementById('btn-launch-quiz'),
    // Section Intro
    introPrevRecap: document.getElementById('intro-prev-recap'),
    introSectionLabel: document.getElementById('intro-section-label'),
    introSectionTitle: document.getElementById('intro-section-title'),
    introSectionDesc: document.getElementById('intro-section-desc'),
    introSectionCount: document.getElementById('intro-section-count'),
    btnEnterSection: document.getElementById('btn-enter-section'),
    // Play
    hudSectionBadge: document.getElementById('hud-section-badge'),
    hudProgressText: document.getElementById('hud-progress-text'),
    hudExamTimerPill: document.getElementById('hud-exam-timer-pill'),
    hudExamTimerVal: document.getElementById('hud-exam-timer-val'),
    hudStreakBadge: document.getElementById('hud-streak-badge'),
    hudStreakValue: document.getElementById('hud-streak-value'),
    hudScorePill: document.getElementById('hud-score-pill'),
    hudScoreValue: document.getElementById('hud-score-value'),
    btnOpenNavigator: document.getElementById('btn-open-navigator'),
    hudProgressBar: document.getElementById('hud-progress-bar'),
    playQLabel: document.getElementById('play-q-label'),
    playQMultiplierBadge: document.getElementById('play-q-multiplier-badge'),
    playQUnlimitedBadge: document.getElementById('play-q-unlimited-badge'),
    playQSectionNote: document.getElementById('play-q-section-note'),
    playQText: document.getElementById('play-q-text'),
    playQImageWrap: document.getElementById('play-q-image-wrap'),
    playQImageBtn: document.getElementById('play-q-image-btn'),
    playQImage: document.getElementById('play-q-image'),
    playTimerWrap: document.getElementById('play-timer-wrap'),
    timerRingArc: document.getElementById('timer-ring-arc'),
    playTimerNumber: document.getElementById('play-timer-number'),
    playFeedbackBanner: document.getElementById('play-feedback-banner'),
    feedbackIcon: document.getElementById('feedback-icon'),
    feedbackTitle: document.getElementById('feedback-title'),
    feedbackSubtitle: document.getElementById('feedback-subtitle'),
    feedbackExplanation: document.getElementById('feedback-explanation'),
    btnPauseAutoadvance: document.getElementById('btn-pause-autoadvance'),
    btnNextQuestion: document.getElementById('btn-next-question'),
    autoadvanceBarWrap: document.getElementById('autoadvance-bar-wrap'),
    autoadvanceBarFill: document.getElementById('autoadvance-bar-fill'),
    playOptionsGrid: document.getElementById('play-options-grid'),
    btnPrevQuestion: document.getElementById('btn-prev-question'),
    btnSkipNextQuestion: document.getElementById('btn-skip-next-question'),
    btnSubmitExamNow: document.getElementById('btn-submit-exam-now'),
    // Results
    resultTrophyEmoji: document.getElementById('result-trophy-emoji'),
    resultHeadline: document.getElementById('result-headline'),
    resultSubtext: document.getElementById('result-subtext'),
    resScore: document.getElementById('res-score'),
    resAccuracy: document.getElementById('res-accuracy'),
    resCorrectRatio: document.getElementById('res-correct-ratio'),
    resMaxStreak: document.getElementById('res-max-streak'),
    btnRetryWrong: document.getElementById('btn-retry-wrong'),
    btnResultDetail: document.getElementById('btn-result-detail'),
    resSectionBreakdown: document.getElementById('res-section-breakdown'),
    resReviewList: document.getElementById('res-review-list'),
    // Library & Trash
    libraryGrid: document.getElementById('library-grid'),
    libTrashBtnCount: document.getElementById('lib-trash-btn-count'),
    trashGrid: document.getElementById('trash-grid'),
    btnEmptyTrash: document.getElementById('btn-empty-trash'),
    // Account View
    accAvatarLarge: document.getElementById('acc-avatar-large'),
    accDisplayNameHeading: document.getElementById('acc-display-name'),
    accUsernameHeading: document.getElementById('acc-username'),
    accStorageBanner: document.getElementById('acc-storage-banner'),
    accStatLibrary: document.getElementById('acc-stat-library'),
    accStatQuestions: document.getElementById('acc-stat-questions'),
    accStatTrash: document.getElementById('acc-stat-trash'),
    accProfileForm: document.getElementById('acc-profile-form'),
    accEditNameInput: document.getElementById('acc-edit-name'),
    accEditPasswordInput: document.getElementById('acc-edit-password'),
    accEditColors: document.getElementById('acc-edit-colors'),
    accRemovePasswordBtn: document.getElementById('acc-remove-password-btn'),
    accSwitchList: document.getElementById('acc-switch-list'),
    accAddAccountBtn: document.getElementById('acc-add-account-btn'),
    accLogoutBtn: document.getElementById('acc-logout-btn'),
    accDeleteBtn: document.getElementById('acc-delete-btn'),
    // Auth Modal
    modalAuth: document.getElementById('modal-auth'),
    authCloseBtn: document.getElementById('auth-close-btn'),
    authTabLogin: document.getElementById('auth-tab-login'),
    authTabRegister: document.getElementById('auth-tab-register'),
    authErrorBox: document.getElementById('auth-error-box'),
    authLoginPane: document.getElementById('auth-login-pane'),
    authRegisterPane: document.getElementById('auth-register-pane'),
    authSavedUsersList: document.getElementById('auth-saved-users-list'),
    authLoginForm: document.getElementById('auth-login-form'),
    authLoginUsername: document.getElementById('auth-login-username'),
    authLoginPassword: document.getElementById('auth-login-password'),
    authRegisterForm: document.getElementById('auth-register-form'),
    authRegName: document.getElementById('auth-reg-name'),
    authRegUsername: document.getElementById('auth-reg-username'),
    authRegPassword: document.getElementById('auth-reg-password'),
    authRegColors: document.getElementById('auth-reg-colors'),
    // Modals
    modalQSettings: document.getElementById('modal-q-settings'),
    mqSectionTag: document.getElementById('mq-section-tag'),
    mqTitle: document.getElementById('mq-title'),
    mqQuestionPreview: document.getElementById('mq-question-preview'),
    mqImagePreviewBox: document.getElementById('mq-image-preview-box'),
    mqImagePreview: document.getElementById('mq-image-preview'),
    mqImageFileInput: document.getElementById('mq-image-file-input'),
    mqImageUrlInput: document.getElementById('mq-image-url-input'),
    mqCustomTimeRow: document.getElementById('mq-custom-time-row'),
    mqCustomTimeInput: document.getElementById('mq-custom-time-input'),
    mqLockOrderToggle: document.getElementById('mq-lock-order-toggle'),
    mqExplanationInput: document.getElementById('mq-explanation-input'),
    modalExamSettings: document.getElementById('modal-exam-settings'),
    modalExamSettingsMount: document.getElementById('modal-exam-settings-mount'),
    modalNavigator: document.getElementById('modal-navigator'),
    navSummaryText: document.getElementById('nav-summary-text'),
    navLegendBar: document.getElementById('nav-legend-bar'),
    navSectionsList: document.getElementById('nav-sections-list'),
    navUnansweredWarn: document.getElementById('nav-unanswered-warn'),
    navSubmitBtn: document.getElementById('nav-submit-btn'),
    modalLightbox: document.getElementById('modal-lightbox'),
    lightboxImg: document.getElementById('lightbox-img'),
    // Exam Detail & Progress Chart Modal
    modalExamDetail: document.getElementById('modal-exam-detail'),
    medTitle: document.getElementById('med-title'),
    medMeta: document.getElementById('med-meta'),
    medSummaryGrid: document.getElementById('med-summary-grid'),
    medChartBox: document.getElementById('med-chart-box'),
    medHistoryList: document.getElementById('med-history-list'),
    medCloseBtn: document.getElementById('med-close-btn'),
    medEditBtn: document.getElementById('med-edit-btn'),
    medPlayBtn: document.getElementById('med-play-btn'),
    medClearHistoryBtn: document.getElementById('med-clear-history-btn'),
    toastContainer: document.getElementById('toast-container')
  };

  function showToast(msg, type = 'info') {
    const div = document.createElement('div');
    div.className = 'px-4 py-2.5 rounded-xl text-white text-xs sm:text-sm font-bold shadow-lg anim-slide-up pointer-events-auto max-w-sm';
    div.style.background = type === 'success' ? '#26890C' : type === 'error' ? '#E21B3C' : '#46178F';
    div.textContent = msg;
    el.toastContainer.appendChild(div);
    setTimeout(() => {
      div.style.opacity = '0';
      div.style.transition = 'opacity 250ms ease';
      setTimeout(() => div.remove(), 260);
    }, 2800);
  }

  function openLightbox(src) {
    if (!src) return;
    el.lightboxImg.src = src;
    el.modalLightbox.classList.remove('hidden');
  }

  function closeLightbox() {
    el.modalLightbox.classList.add('hidden');
  }

  function notifyQuotaError() {
    showToast('Bộ nhớ trình duyệt gần đầy — hãy dùng ảnh nhỏ hơn hoặc xuất file .json!', 'error');
  }

  QP.dom = {
    el,
    showToast,
    openLightbox,
    closeLightbox,
    notifyQuotaError
  };
})((window.QuizPop = window.QuizPop || {}));