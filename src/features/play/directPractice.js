(function (QP) {
  'use strict';

  const { state } = QP.store;
  const { SoundFX } = QP;

  function ensureIntroTopbar() {
    const introView = document.getElementById('view-section-intro');
    if (!introView) return null;

    let bar = document.getElementById('intro-quick-actions');
    if (bar && bar.parentElement === introView) return bar;
    if (bar) bar.remove();

    bar = document.createElement('div');
    bar.id = 'intro-quick-actions';
    bar.className = 'qp-intro-topbar';
    bar.innerHTML = `
      <button id="btn-intro-back" type="button" class="qp-intro-back-btn">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>
        <span>Quay lại</span>
      </button>
    `;

    introView.insertAdjacentElement('afterbegin', bar);

    bar.querySelector('#btn-intro-back')?.addEventListener('click', () => {
      SoundFX.click();
      document.body.classList.remove('is-shared-mode');
      const returnExamId = QP._returnToDetailExamId || null;
      QP._returnToDetailExamId = null;
      if (typeof QP.exitSectionIntro === 'function') QP.exitSectionIntro();
      if (returnExamId && QP.examDetailPage && typeof QP.examDetailPage.open === 'function') {
        setTimeout(() => { QP.examDetailPage.open(returnExamId); }, 80);
      }
    });

    return bar;
  }

  function ensureIntroMetaBlock() {
    const enterBtn = document.getElementById('btn-enter-section');
    if (!enterBtn || !enterBtn.parentElement) return null;

    const btnWrap = enterBtn.parentElement;
    let examTitleEl = document.getElementById('qp-intro-exam-name');
    if (!examTitleEl) {
      const labelEl = document.getElementById('intro-section-label');
      if (labelEl && labelEl.parentElement) {
        examTitleEl = document.createElement('div');
        examTitleEl.id = 'qp-intro-exam-name';
        examTitleEl.className = 'qp-intro-exam-name hidden';
        labelEl.parentElement.insertAdjacentElement('afterbegin', examTitleEl);
      }
    }

    let metaBox = document.getElementById('qp-intro-meta-list');
    if (!metaBox) {
      metaBox = document.createElement('div');
      metaBox.id = 'qp-intro-meta-list';
      metaBox.className = 'qp-intro-meta-list';
      btnWrap.insertAdjacentElement('beforebegin', metaBox);
    }
    return metaBox;
  }

  function renderIntroMeta() {
    const metaBox = ensureIntroMetaBlock();
    if (!metaBox) return;

    const g = state.game;
    const settings = (g && g.settings) || state.examSettings || {};
    const currQ = g && g.queue ? g.queue[g.index || 0] : null;
    const secMeta = (g && currQ && g.sectionMetaMap) ? g.sectionMetaMap.get(currQ.sectionId) : null;

    const examTitleEl = document.getElementById('qp-intro-exam-name');
    const examTitle = (state.examTitle || '').trim();
    if (examTitleEl) {
      if (examTitle && (!g || !g.index)) {
        examTitleEl.textContent = examTitle;
        examTitleEl.classList.remove('hidden');
      } else {
        examTitleEl.classList.add('hidden');
      }
    }

    // Thoi gian lam bai
    const secPerQ = Number(settings.timerSeconds || settings.timePerQuestion || 0);
    const _st = (window.QuizPop && window.QuizPop.store && window.QuizPop.store.state) || {};
    const _es = (_st.game && _st.game.settings) || _st.examSettings || {};
    const timeText = _es.timeMode === 'none'
      ? 'Không giới hạn'
      : _es.timeMode === 'total_exam'
        ? `${_es.totalExamMinutes || 15} phút (cả đề)`
        : (Number(_es.timePerQuestion || secPerQ) > 0 ? `${Number(_es.timePerQuestion || secPerQ)} giây / câu` : 'Không giới hạn');

    // So luong cau hoi
    const secCount = secMeta ? secMeta.total : (g && g.queue ? g.queue.length : 0);
    const totalCount = g && g.queue ? g.queue.length : secCount;
    const partCount = (g && Array.isArray(g.queue) && g.queue.length)
      ? (new Set(g.queue.map(x => (x && x.sectionId) || '__default__')).size || 1)
      : 1;
    const countText = `${totalCount || secCount} câu (${partCount} phần)`;

    // Loai de & Che do
    const modeText = settings.showInstantFeedback === false
      ? 'Thi thử'
      : 'Luyện tập';

    metaBox.innerHTML = `
      <div class="qp-intro-meta-row">
        <span class="qp-intro-meta-label">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
          <span>Thời gian làm bài</span>
        </span>
        <strong class="qp-intro-meta-val">${timeText}</strong>
      </div>
      <div class="qp-intro-meta-row">
        <span class="qp-intro-meta-label">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
          <span>Số lượng câu hỏi</span>
        </span>
        <strong class="qp-intro-meta-val">${countText}</strong>
      </div>
      <div class="qp-intro-meta-row">
        <span class="qp-intro-meta-label">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
          <span>Loại đề</span>
        </span>
        <strong class="qp-intro-meta-val">${(() => {
          const g = window.QuizPop && window.QuizPop.store && window.QuizPop.store.state && window.QuizPop.store.state.game;
          const curQ = g && Array.isArray(g.queue) ? g.queue[g.index] : null;
          const secQs = (curQ && g.queue) ? g.queue.filter(x => x && x.sectionId === curQ.sectionId) : ((g && g.queue) || []);
          const types = Array.from(new Set(secQs.map(x => (x && x.questionType) || 'mcq')));
          const map = { mcq: 'Trắc nghiệm', tf: 'Đúng / Sai', short: 'Trả lời ngắn' };
          const labels = types.map(t => map[t] || 'Trắc nghiệm');
          return labels.length ? labels.join(' • ') : 'Trắc nghiệm';
        })()}</strong>
      </div>
      <div class="qp-intro-meta-row">
        <span class="qp-intro-meta-label">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
          <span>Chế độ làm bài</span>
        </span>
        <strong class="qp-intro-meta-val">${modeText}</strong>
      </div>
    `;
  }

  function syncIntroUI() {
    const bar = ensureIntroTopbar();
    const isStartOfExam = !state.game || !state.game.index;
    const isShared = document.body.classList.contains('is-shared-mode');
    if (bar) {
      bar.classList.toggle('hidden', !isStartOfExam);
      const backBtn = bar.querySelector('#btn-intro-back');
      if (backBtn) backBtn.classList.remove('hidden');
    }
    renderIntroMeta();
  }

  const introView = document.getElementById('view-section-intro');
  if (introView) {
    syncIntroUI();
    const obs = new MutationObserver(() => {
      if (!introView.classList.contains('hidden')) {
        syncIntroUI();
      }
    });
    obs.observe(introView, { attributes: true, attributeFilter: ['class'] });
  }
})((window.QuizPop = window.QuizPop || {}));