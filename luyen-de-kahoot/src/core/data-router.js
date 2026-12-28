(function () {
  const QP = window.QuizPop;
  if (!QP) return;

  const currentPage = (document.body && document.body.dataset && document.body.dataset.page) || 'home';
  const params = new URLSearchParams(window.location.search);
  const hashStr = window.location.hash || '';
  const isSharedLink = hashStr.startsWith('#s=') || hashStr.startsWith('#share=');

  function currentUrl() {
    return window.location.pathname + window.location.search;
  }

  function getBackUrl(fallback) {
    const from = params.get('from');
    if (from && from.startsWith('/')) return from;
    return fallback || '/dashboard.html';
  }

  const origOpenDetail = QP.examDetailPage && typeof QP.examDetailPage.open === 'function'
    ? QP.examDetailPage.open.bind(QP.examDetailPage)
    : null;
  const origOpenEditor = typeof QP.openExamInEditor === 'function'
    ? QP.openExamInEditor.bind(QP)
    : null;

  // 1. Mo Chi tiet bo de -> /exam.html?id=<examId>
  if (QP.examDetailPage && origOpenDetail) {
    QP.examDetailPage.open = function (examId) {
      if (currentPage !== 'exam' && examId) {
        window.location.href = `/exam.html?id=${encodeURIComponent(examId)}&from=${encodeURIComponent(currentUrl())}`;
        return;
      }
      return origOpenDetail(examId);
    };
  }

  // 2. Mo Sua bo de co san -> /editor.html?exam=<examId>
  if (origOpenEditor) {
    QP.openExamInEditor = function (examId) {
      if (currentPage !== 'editor' && examId) {
        window.location.href = `/editor.html?exam=${encodeURIComponent(examId)}&from=${encodeURIComponent(currentUrl())}`;
        return;
      }
      return origOpenEditor(examId);
    };
  }

  // 3. Khoi tao du lieu dung theo tung trang HTML
  if (!isSharedLink) {
    if (currentPage === 'exam') {
      const examId = params.get('id');
      if (!examId) {
        window.location.replace('/library.html');
        return;
      }
      if (origOpenDetail) {
        setTimeout(() => { origOpenDetail(examId); }, 40);
      }
    }

    // Trang tao de moi doc lap: da duoc startNewBlankExam() xu ly dong bo trong main.js

    // Trang sua de: chi dung cho bo de co ID
    if (currentPage === 'editor') {
      const examId = params.get('exam');
      if (!examId) {
        window.location.replace('/create.html');
        return;
      }
      if (origOpenEditor) {
        setTimeout(() => { origOpenEditor(examId); }, 40);
      }
    }

    if (currentPage === 'lobby') {
      const examId = params.get('exam');
      const autoStart = params.get('autostart') === '1';
      if (examId && QP.store && QP.store.state && Array.isArray(QP.store.state.library)) {
        const found = QP.store.state.library.find(x => String(x.id) === String(examId));
        if (found && typeof QP.store.loadExamIntoWorkspace === 'function') {
          setTimeout(() => {
            QP.store.loadExamIntoWorkspace(found, true, true);
            const st = QP.store.state;
            // Phan tich ngay cau hoi tu rawText truoc khi bat dau
            if (QP.parser && typeof QP.parser.parse === 'function') {
              st.parsed = QP.parser.parse(st.rawText || found.rawText || '');
            } else if (QP.parser && typeof QP.parser.parseExamText === 'function') {
              st.parsed = QP.parser.parseExamText(st.rawText || found.rawText || '');
            }
            // Chon san tat ca cac phan hop le
            if (st.parsed && Array.isArray(st.parsed.sections)) {
              st.selectedSectionIds = new Set(st.parsed.sections.map(s => s.id));
            }
            if (typeof QP.renderLobby === 'function') {
              QP.renderLobby();
            }
            if (autoStart) {
              setTimeout(() => {
                const launchBtn = document.getElementById('btn-launch-quiz');
                if (launchBtn) launchBtn.click();
              }, 80);
            }
          }, 60);
        }
      }
    }
  }

  // 4. Bat su kien dieu huong chuan giua cac trang
  document.addEventListener('click', (e) => {
    const target = e.target;
    if (!target || !target.closest) return;

    // 4a. Tren exam.html: Quay lai, Sua, Luyen de
    if (currentPage === 'exam') {
      const examId = params.get('id');
      if (target.closest('#edp-btn-back, .qp-edp-back-btn')) {
        e.preventDefault();
        e.stopImmediatePropagation();
        window.location.href = getBackUrl('/dashboard.html');
        return;
      }
      const actBtn = target.closest('[data-edp-act]');
      if (actBtn && examId) {
        const act = actBtn.getAttribute('data-edp-act');
        if (act === 'edit') {
          e.preventDefault();
          e.stopImmediatePropagation();
          window.location.href = `/editor.html?exam=${encodeURIComponent(examId)}&from=${encodeURIComponent(currentUrl())}`;
          return;
        }
        if (act === 'play') {
          e.preventDefault();
          e.stopImmediatePropagation();
          window.location.href = `/play.html?exam=${encodeURIComponent(examId)}&from=${encodeURIComponent(currentUrl())}`;
          return;
        }
      }
    }

    // 4b. Tren create.html va editor.html: Quay lai (<) / Huy
    if (currentPage === 'create' || currentPage === 'editor') {
      if (target.closest('#btn-editor-back, #btn-cancel-editor')) {
        e.preventDefault();
        e.stopImmediatePropagation();
        window.location.href = getBackUrl('/dashboard.html');
        return;
      }
      // Dang o trang Sua (editor.html) ma bam "De moi" -> chuyen han sang trang /create.html
      if (currentPage === 'editor' && target.closest('#btn-editor-new-exam')) {
        e.preventDefault();
        e.stopImmediatePropagation();
        window.location.href = '/create.html';
        return;
      }
    }

    // 4c. Tren lobby.html: Quay lai o man hinh cho
    if ((currentPage === 'play' || currentPage === 'lobby') && !isSharedLink) {
      if (target.closest('#btn-intro-back')) {
        e.preventDefault();
        e.stopImmediatePropagation();
        window.location.href = getBackUrl('/dashboard.html');
        return;
      }
    }

    // 4d. Tren index.html / library.html: bam Sua / Luyen de tren the bo de
    if (currentPage === 'home' || currentPage === 'library') {
      const btn = target.closest('button');
      if (btn) {
        const card = btn.closest('[data-id], [data-exam-id]');
        const cardId = (btn.dataset && (btn.dataset.id || btn.dataset.examId)) ||
          (card && (card.dataset.id || card.dataset.examId));
        if (cardId) {
          const act = (btn.dataset && btn.dataset.action) || '';
          const cls = btn.className || '';
          if (act === 'edit' || cls.includes('btn-edit-exam')) {
            e.preventDefault();
            e.stopImmediatePropagation();
            window.location.href = `/editor.html?exam=${encodeURIComponent(cardId)}&from=${encodeURIComponent(currentUrl())}`;
            return;
          }
          if (act === 'play' || cls.includes('btn-play-exam')) {
            e.preventDefault();
            e.stopImmediatePropagation();
            window.location.href = `/play.html?exam=${encodeURIComponent(cardId)}&from=${encodeURIComponent(currentUrl())}`;
            return;
          }
        }
      }
    }

    // 4e. Cac nut Tao de moi -> /create.html
    if (target.closest('#btn-new-exam, #home-empty-create, #mpe-new-btn')) {
      e.preventDefault();
      e.stopImmediatePropagation();
      window.location.href = `/create.html?from=${encodeURIComponent(currentUrl())}`;
      return;
    }
  }, true);
})();