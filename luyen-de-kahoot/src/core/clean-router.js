(function (QP) {
  'use strict';

  const VIEW_ROUTES = {
    'view-home':    '/home',
    'view-editor':  '/editor',
    'view-play':    '/play',
    'view-library': '/library',
    'view-trash':   '/trash',
    'view-account': '/account'
  };

  const SUB_VIEWS_WITH_BACK = [
    'view-play',
    'view-library',
    'view-trash',
    'view-account'
  ];

  const PATH_TO_VIEW = {
    '/':        'view-home',
    '/home':    'view-home',
    '/editor':  'view-editor',
    '/play':    'view-play',
    '/library': 'view-library',
    '/trash':   'view-trash',
    '/account': 'view-account'
  };

  let isApplyingPopState = false;
  let internalDepth = 0;

  function getBackLabel() {
    return (QP.tAddon && typeof QP.tAddon === 'function') ? QP.tAddon('back') : 'Quay lại';
  }

  function syncCleanUrl(targetPath, forceReplace = false) {
    if (document.body && document.body.dataset && document.body.dataset.page === 'login') return;
    if (!window.history || !window.history.pushState) return;
    if (window.location.protocol === 'file:') return;
    if (window.location.pathname === targetPath && !window.location.hash) return;

    const shouldReplace = forceReplace || Boolean(window.location.hash);
    try {
      if (shouldReplace) {
        window.history.replaceState({ path: targetPath }, '', targetPath);
      } else {
        window.history.pushState({ path: targetPath }, '', targetPath);
        internalDepth++;
      }
    } catch {}
  }

  function restoreSidebarLayout(viewId) {
    const isFullScreenView = (viewId === 'view-editor' || viewId === 'view-play');
    const sidebar = document.querySelector('.app-sidebar, #app-sidebar, aside');
    if (sidebar) {
      if (!isFullScreenView) {
        sidebar.classList.remove('hidden');
        if (sidebar.style.display === 'none') sidebar.style.display = '';
      }
    }
    if (!isFullScreenView) {
      document.body.classList.remove('editor-mode', 'play-mode', 'sidebar-hidden', 'focus-mode', 'zen-mode');
      const shell = document.querySelector('.app-shell, #app-shell, main');
      if (shell) {
        shell.classList.remove('editor-mode', 'play-mode', 'sidebar-hidden', 'focus-mode', 'zen-mode');
      }
    }
  }

  function showViewDirectly(viewId) {
    if (QP.examDetailPage && typeof QP.examDetailPage.close === 'function') {
      QP.examDetailPage.close(false);
    }

    const key = viewId.replace(/^view-/, '');
    const targetPath = VIEW_ROUTES[viewId] || '/home';
    const sidebar = document.querySelector('.app-sidebar, #app-sidebar, aside');

    // Khôi phục thanh sidebar trước khi chuyển view
    restoreSidebarLayout(viewId);

    // Ưu tiên gọi đúng nút điều hướng gốc trong sidebar để app tự khôi phục toàn bộ bố cục
    let triggeredNative = false;
    if (sidebar) {
      const navBtn = Array.from(sidebar.querySelectorAll('button, a')).find(btn => {
        const t = btn.dataset.view || btn.dataset.nav || (btn.id || '').replace(/^(btn-)?nav-/, '');
        return t === key;
      });
      if (navBtn) {
        navBtn.click();
        triggeredNative = true;
        setTimeout(() => {
          restoreSidebarLayout(viewId);
          syncCleanUrl(targetPath, true);
        }, 25);
      }
    }

    if (!triggeredNative) {
      Object.keys(VIEW_ROUTES).forEach(vid => {
        const el = document.getElementById(vid);
        if (el) el.classList.toggle('hidden', vid !== viewId);
      });

      const modMap = {
        'view-home':    QP.home,
        'view-library': QP.library,
        'view-trash':   QP.trash,
        'view-account': QP.account
      };
      const mod = modMap[viewId];
      if (mod && typeof mod.render === 'function') {
        try { mod.render(); } catch {}
      }
    }
  }

  function goBack() {
    if (QP.SoundFX && QP.SoundFX.click) QP.SoundFX.click();
    if (internalDepth > 0) {
      window.history.back();
    } else {
      showViewDirectly('view-home');
      syncCleanUrl('/home', false);
    }
  }

  function injectBackButtons() {
    const label = getBackLabel();
    SUB_VIEWS_WITH_BACK.forEach(vid => {
      const view = document.getElementById(vid);
      if (!view) return;

      let bar = view.querySelector(':scope > .qp-global-backbar');
      if (!bar) {
        bar = document.createElement('div');
        bar.className = 'qp-global-backbar';
        bar.innerHTML = `
          <button type="button" class="qp-global-back-btn">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>
            <span class="qp-global-back-text">${label}</span>
          </button>`;
        bar.querySelector('button').addEventListener('click', goBack);
        view.insertBefore(bar, view.firstChild);
      } else {
        const txt = bar.querySelector('.qp-global-back-text');
        if (txt) txt.textContent = label;
      }
    });
  }

  function applyPathToApp(pathname) {
    const clean = (pathname || '/').replace(/\/+$/, '') || '/';

    const examMatch = clean.match(/^\/exam\/([^/]+)$/);
    if (examMatch) {
      const examId = decodeURIComponent(examMatch[1]);
      const tryOpen = (attempt = 0) => {
        if (QP.examDetailPage && typeof QP.examDetailPage.open === 'function') {
          QP.examDetailPage.open(examId);
          const v = document.getElementById('view-exam-detail');
          if (v && !v.classList.contains('hidden')) return;
        }
        if (attempt < 35) {
          setTimeout(() => tryOpen(attempt + 1), 80);
        }
      };
      tryOpen(0);
      return true;
    }

    const viewId = PATH_TO_VIEW[clean] || 'view-home';
    showViewDirectly(viewId);
    return true;
  }

  function initCleanRouter() {
    try {
      const savedPath = sessionStorage.getItem('qp_spa_redirect');
      if (savedPath) {
        sessionStorage.removeItem('qp_spa_redirect');
        if (window.history && window.history.replaceState) {
          window.history.replaceState(null, '', savedPath);
        }
      }
    } catch {}
    injectBackButtons();

    // Cập nhật chữ "Quay lại" khi người dùng đổi ngôn ngữ
    document.addEventListener('click', (e) => {
      if (e.target.closest('#qp-lang-widget')) {
        setTimeout(injectBackButtons, 50);
      }
    });

    if (window.location.protocol === 'file:') return;

    window.addEventListener('qp:exam-detail-opened', (e) => {
      const id = e && e.detail && e.detail.examId;
      if (!isApplyingPopState && id) {
        syncCleanUrl(`/exam/${encodeURIComponent(id)}`, false);
      }
    });

    if (QP.examDetailPage && typeof QP.examDetailPage.open === 'function' && !QP.examDetailPage._cleanWrapped) {
      const origOpen = QP.examDetailPage.open;
      QP.examDetailPage.open = function (examId) {
        origOpen.apply(this, arguments);
        if (!isApplyingPopState && examId) {
          syncCleanUrl(`/exam/${encodeURIComponent(examId)}`, false);
        }
      };
      QP.examDetailPage._cleanWrapped = true;
    }

    Object.keys(VIEW_ROUTES).forEach(vid => {
      const el = document.getElementById(vid);
      if (!el) return;
      const obs = new MutationObserver(() => {
        if (isApplyingPopState) return;
        if (!el.classList.contains('hidden')) {
          const detailView = document.getElementById('view-exam-detail');
          if (detailView && !detailView.classList.contains('hidden')) return;
          syncCleanUrl(VIEW_ROUTES[vid], false);
        }
      });
      obs.observe(el, { attributes: true, attributeFilter: ['class'] });
    });

    window.addEventListener('popstate', () => {
      internalDepth = Math.max(0, internalDepth - 1);
      isApplyingPopState = true;
      applyPathToApp(window.location.pathname);
      setTimeout(() => { isApplyingPopState = false; }, 100);
    });

    if ((window.location.hash || '').startsWith('#share=') || (window.location.hash || '').startsWith('#s=')) return;

    const initPath = window.location.pathname;
    if (initPath && initPath !== '/' && initPath !== '/dashboard.html') {
      isApplyingPopState = true;
      setTimeout(() => {
        applyPathToApp(initPath);
        setTimeout(() => { isApplyingPopState = false; }, 120);
      }, 60);
    } else {
      const curHash = (window.location.hash || '#home').replace(/^#/, '/');
      const target = PATH_TO_VIEW[curHash] ? curHash : '/home';
      syncCleanUrl(target, true);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initCleanRouter);
  } else {
    initCleanRouter();
  }
})((window.QuizPop = window.QuizPop || {}));