(async function () {
  const PAGE_ROUTES = {
    home: '/dashboard.html',
    editor: '/create.html',
    lobby: '/lobby.html',
    library: '/library.html',
    trash: '/trash.html',
    account: '/account.html'
  };

  // qp_anti_fouc: Giu #app-main an cho den khi toan bo JS render xong du lieu that
  const appMainEl = document.getElementById('app-main');
  if (appMainEl) appMainEl.style.visibility = 'hidden';

    window.showQpLoader = function () {
    const el = document.getElementById('qp-cute-loader');
    if (el) el.classList.remove('qp-loader-hidden');
  };
  window.hideQpLoader = function () {
    const el = document.getElementById('qp-cute-loader');
    if (el) el.classList.add('qp-loader-hidden');
  };

  // Khi bam chuyen trang sang muc khac -> hien loading ngay lap tuc
  window.addEventListener('beforeunload', () => {
    window.showQpLoader();
  });
  // Khi quay lai tu cache trinh duyet (nut Back) -> dam bao tat loading
  window.addEventListener('pageshow', (ev) => {
    if (ev.persisted) window.hideQpLoader();
  });
  const currentPage = document.body.dataset.page || 'home';
  const urlParams = new URLSearchParams(window.location.search);
  const hashStr = window.location.hash || '';
  const isSharedLink = hashStr.startsWith('#s=') || hashStr.startsWith('#share=');

  // Dung truc tiep data-page cua file HTML, khong ep hash

  const SCRIPTS = [
    '/src/config/constants.js',
    '/src/config/sampleExam.js',
    '/src/state/store.js',
    '/src/core/media.js',
    '/src/core/highlighter.js',
    '/src/core/parser.js',
    '/src/effects/sound.js',
    '/src/effects/confetti.js',
    '/src/shared/dom.js',
    '/src/shared/icons.js',
    '/src/features/library/examDetailModal.js?v=20261231-9',
    '/src/features/library/examSettings.js',
    '/src/features/editor/questionModal.js',
    '/src/features/editor/editorView.js',
    '/src/features/play/lobbyView.js',
    '/src/features/play/arenaView.js',
    '/src/features/editor/trueFalseSupport.js',
    '/src/features/play/resultsView.js?v=20261231-5',
    '/src/features/library/libraryView.js',
    '/src/features/home/homeView.js',
    '/src/features/trash/trashView.js',
    '/src/features/account/accountView.js',
    '/src/main.js',
    '/src/features/play/directPractice.js',
    '/src/features/library/shareLink.js',
    '/src/core/smartConverter.js',
    '/src/features/import-file/smartConverterModal.js',
    '/src/core/i18n-addons.js',
    '/src/features/account/gamification.js',
    '/src/features/home/smart-search.js',
    '/src/features/library/exam-detail-page.js?v=20261231-10',
    '/src/core/i18n.js',
    '/src/core/data-router.js'
  ];

  // 1. Nap song song partials
  const slots = Array.from(document.querySelectorAll('[data-include]'));
  const htmlList = await Promise.all(
    slots.map(async (slot) => {
      const url = slot.getAttribute('data-include');
      const isLocal = /^(localhost|127\.0\.0\.1)$/i.test(window.location.hostname) || window.location.protocol === 'file:';
      const fetchUrl = isLocal ? url : url.replace(/\.html$/i, '');
      const res = await fetch(fetchUrl);
      if (!res.ok) throw new Error(`Khong tai duoc ${url} (${res.status})`);
      return res.text();
    })
  );

  slots.forEach((slot, idx) => {
    const tpl = document.createElement('template');
    tpl.innerHTML = htmlList[idx];
    slot.replaceWith(tpl.content);
  });

  // qp_instant_show_page: Hien ngay dung view cua file HTML, khong chon qua Trang chu
  if (!isSharedLink) {
    const viewName = currentPage === 'create' ? 'editor' : currentPage;
    const initialView = document.getElementById('view-' + viewName);
    // Cho JS render xong moi hien #app-main
    document.querySelectorAll('.nav-tab').forEach(tab => {
      tab.classList.toggle('active', tab.dataset.view === (currentPage === 'create' ? 'editor' : currentPage));
    });
  }

  // 2. Nap lan luot JS
  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src;
      s.async = false;
      s.onload = () => resolve();
      s.onerror = () => reject(new Error(`Loi tai script: ${src}`));
      document.body.appendChild(s);
    });
  }

  await Promise.all(SCRIPTS.map((src) => loadScript(src)));

  document.dispatchEvent(new Event('DOMContentLoaded', { bubbles: true }));
  if (appMainEl) appMainEl.style.visibility = '';
  requestAnimationFrame(() => setTimeout(() => window.hideQpLoader(), 90));

  // 3. Kich hoat dung trang HTML hien tai sau khi boot xong
  setTimeout(() => {
    if (isSharedLink) return;

    const examParam = urlParams.get('exam');
    if (examParam && window.QuizPop && window.QuizPop.store) {
      const st = window.QuizPop.store.state;
      const found = st && Array.isArray(st.library)
        ? st.library.find(x => String(x.id) === String(examParam))
        : null;
      if (found) {
        if (currentPage === 'editor' && typeof window.QuizPop.openExamInEditor === 'function') {
          window.QuizPop.openExamInEditor(found.id);
        } else if (typeof window.QuizPop.store.loadExamIntoWorkspace === 'function') {
          window.QuizPop.store.loadExamIntoWorkspace(found, true, true);
        }
      }
    }

    // Bat trang thai active cho nut tren sidebar
    document.querySelectorAll('.nav-tab').forEach(tab => {
      tab.classList.toggle('active', tab.dataset.view === (currentPage === 'create' ? 'editor' : currentPage));
    });
  }, 50);

  // 4. Logic dieu huong MPA: bam vao tung muc -> mo trang HTML rieng cua muc do
  document.addEventListener('click', (e) => {
    const target = e.target;
    if (!target || !target.closest) return;

    // 4a. Thanh menu trai (.nav-tab), nut logo Trang chu, nut Tai khoan
    const navTab = target.closest('.nav-tab[data-view]');
    if (navTab) {
      const view = navTab.dataset.view;
      /* qp_nav_lobby_picker */
      if (view === 'lobby' && window.QuizPop && window.QuizPop.homeView && typeof window.QuizPop.homeView.openExamPickerModal === 'function') {
        e.preventDefault();
        e.stopImmediatePropagation();
        window.QuizPop.homeView.openExamPickerModal();
        return;
      }
      const isSamePage = (view === 'editor') ? (currentPage === 'create') : (view === currentPage);
      if (PAGE_ROUTES[view] && !isSamePage) {
        e.preventDefault();
        e.stopImmediatePropagation();
        window.location.href = PAGE_ROUTES[view];
      }
      return;
    }

    if (target.closest('#brand-home-btn') && currentPage !== 'home') {
      e.preventDefault();
      e.stopImmediatePropagation();
      window.location.href = PAGE_ROUTES.home;
      return;
    }

    if (target.closest('#header-user-pill') && currentPage !== 'account') {
      const hasUser = window.QuizPop && window.QuizPop.store &&
        typeof window.QuizPop.store.getActiveUser === 'function' &&
        window.QuizPop.store.getActiveUser();
      if (hasUser) {
        e.preventDefault();
        e.stopImmediatePropagation();
        window.location.href = PAGE_ROUTES.account;
      }
      return;
    }

    // 4b. Cac o chuc nang o Trang chu (home-tile-*)
    const tileMap = {
      'home-tile-editor': PAGE_ROUTES.editor,
      'home-tile-library': PAGE_ROUTES.library,
      'home-tile-trash': PAGE_ROUTES.trash,
      'home-tile-account': PAGE_ROUTES.account
    };
    const tileBtn = target.closest('button[id^="home-tile-"]');
    if (tileBtn && tileMap[tileBtn.id]) {
      if (tileBtn.id === 'home-tile-account') {
        const hasUser = window.QuizPop && window.QuizPop.store &&
          typeof window.QuizPop.store.getActiveUser === 'function' &&
          window.QuizPop.store.getActiveUser();
        if (!hasUser) return; // Chua dang nhap thi mo modal dang nhap
      }
      e.preventDefault();
      e.stopImmediatePropagation();
      window.location.href = tileMap[tileBtn.id];
      return;
    }

    // 4c. Cac nut chuyen nhanh giua Kho de / Thung rac / Soan de
    if (target.closest('#btn-editor-library') && currentPage !== 'library') {
      e.preventDefault();
      e.stopImmediatePropagation();
      window.location.href = PAGE_ROUTES.library;
      return;
    }
    if (target.closest('#btn-open-trash-from-lib') && currentPage !== 'trash') {
      e.preventDefault();
      e.stopImmediatePropagation();
      window.location.href = PAGE_ROUTES.trash;
      return;
    }
    if (target.closest('#btn-editor-back') && currentPage === 'editor') {
      if (!window.QuizPop || !window.QuizPop._returnToDetailFromEditor) {
        e.preventDefault();
        e.stopImmediatePropagation();
        window.location.href = PAGE_ROUTES.home;
      }
    }
  }, true);
})().catch((err) => {
  const m = document.getElementById('app-main');
  if (m) m.style.visibility = '';
  window.hideQpLoader();
  console.error('[HocThay0TayHocBan Boot Error]', err);
});