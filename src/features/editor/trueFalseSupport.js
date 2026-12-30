(function (QP) {
  'use strict';

  const { state } = QP.store;
  const { el } = QP.dom;

  function normalizeTfQueueOrder(skipAnswered = false) {
    const g = state.game;
    if (!g || !Array.isArray(g.queue)) return false;

    let swappedCurrent = false;
    g.queue.forEach((q, idx) => {
      if (!q || q.questionType !== 'tf' || !Array.isArray(q.playOptions) || q.playOptions.length !== 2) return;
      if (skipAnswered && g.answers && g.answers[idx]) return;

      const first = q.playOptions[0];
      const second = q.playOptions[1];
      if (first.tfRole === 'false' && second.tfRole === 'true') {
        q.playOptions = [second, first];
        if (idx === g.index) swappedCurrent = true;
      }

      q.playOptions[0].displayLetter = 'A';
      q.playOptions[1].displayLetter = 'B';
    });

    return swappedCurrent;
  }

  function getOrCreateTfBadge() {
    let badge = document.getElementById('play-q-tf-badge');
    if (!badge && el.playQLabel && el.playQLabel.parentElement) {
      badge = document.createElement('span');
      badge.id = 'play-q-tf-badge';
      badge.className = 'hidden text-xs font-bold px-2.5 py-0.5 rounded-full';
      badge.textContent = 'Đúng / Sai';
      el.playQLabel.insertAdjacentElement('afterend', badge);
    }
    return badge;
  }

  function enhanceArenaForTrueFalse() {
    const grid = el.playOptionsGrid;
    if (!grid) return;

    const g = state.game;
    const q = g && Array.isArray(g.queue) ? g.queue[g.index] : null;
    const isTf = Boolean(q && q.questionType === 'tf' && Array.isArray(q.playOptions) && q.playOptions.length === 2);

    const tfBadge = getOrCreateTfBadge();
    if (tfBadge) tfBadge.classList.toggle('hidden', !isTf);

    grid.classList.toggle('tf-options-grid', isTf);
    if (!isTf) return;

    const tiles = grid.querySelectorAll('.play-option-tile');
    tiles.forEach((tile, idx) => {
      const opt = q.playOptions[idx];
      if (!opt) return;
      const role = opt.tfRole || (idx === 0 ? 'true' : 'false');
      tile.dataset.tfRole = role;
      tile.classList.toggle('tf-tile-true', role === 'true');
      tile.classList.toggle('tf-tile-false', role === 'false');
    });
  }

  if (QP.arenaView) {
    const origBuild = QP.arenaView.buildQuizSession;
    const origRender = QP.arenaView.renderPlayQuestion;
    const origRestore = QP.arenaView.restoreGameSession;

    if (typeof origBuild === 'function') {
      QP.arenaView.buildQuizSession = function (...args) {
        const res = origBuild.apply(this, args);
        const swappedCurrent = normalizeTfQueueOrder(false);
        if (swappedCurrent && state.currentView === 'play' && typeof origRender === 'function') {
          origRender.call(this);
        } else if (state.currentView === 'play') {
          enhanceArenaForTrueFalse();
        }
        return res;
      };
    }

    if (typeof origRestore === 'function') {
      QP.arenaView.restoreGameSession = function (...args) {
        const res = origRestore.apply(this, args);
        normalizeTfQueueOrder(true);
        if (state.currentView === 'play') {
          enhanceArenaForTrueFalse();
        }
        return res;
      };
    }
  }

  if (el.playOptionsGrid) {
    const observer = new MutationObserver(() => {
      enhanceArenaForTrueFalse();
    });
    observer.observe(el.playOptionsGrid, { childList: true });
  }

  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (state.currentView !== 'play') return;
    const tag = (document.activeElement && document.activeElement.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    const g = state.game;
    const q = g && Array.isArray(g.queue) ? g.queue[g.index] : null;
    if (!q || q.questionType !== 'tf') return;

    const k = (e.key || '').toLowerCase();
    if (k === 'd' || k === 't') {
      const btn = el.playOptionsGrid && el.playOptionsGrid.querySelector('.play-option-tile[data-tf-role="true"]');
      if (btn && !btn.disabled) {
        e.preventDefault();
        btn.click();
      }
    } else if (k === 's' || k === 'f') {
      const btn = el.playOptionsGrid && el.playOptionsGrid.querySelector('.play-option-tile[data-tf-role="false"]');
      if (btn && !btn.disabled) {
        e.preventDefault();
        btn.click();
      }
    }
  });

  QP.trueFalseSupport = {
    normalizeTfQueueOrder,
    enhanceArenaForTrueFalse
  };
})((window.QuizPop = window.QuizPop || {}));