(function (QP) {
  'use strict';

  const { SHAPE_SVGS } = QP.constants;
  const { state, getQExtra, getActiveUser, loadExamIntoWorkspace } = QP.store;
  const { parseExamText } = QP.parser;
  const { escapeHtml, shuffleArray, formatClock } = QP.media;
  const { SoundFX } = QP;
  const { el, showToast } = QP.dom;

  let hooks = {
    onSwitchView: () => {},
    onFinishGame: () => {}
  };

  function configureArenaHooks(nextHooks) {
    hooks = { ...hooks, ...nextHooks };
  }

  function clearQuestionTimer() {
    if (state.game && state.game.timerInterval) {
      clearInterval(state.game.timerInterval);
      state.game.timerInterval = null;
    }
  }

  function clearAutoAdvance() {
    if (state.game && state.game.autoAdvanceTimeout) {
      clearTimeout(state.game.autoAdvanceTimeout);
      state.game.autoAdvanceTimeout = null;
    }
    el.autoadvanceBarWrap.classList.add('hidden');
    el.btnPauseAutoadvance.classList.add('hidden');
  }

  function clearAllGameTimers() {
    clearQuestionTimer();
    clearAutoAdvance();
    if (state.game && state.game.examTimerInterval) {
      clearInterval(state.game.examTimerInterval);
      state.game.examTimerInterval = null;
    }
  }

  function computeLiveStats() {
    const g = state.game;
    if (!g) return { score: 0, streak: 0, maxStreak: 0, answeredCount: 0, correctCount: 0 };
    let score = 0;
    let streak = 0;
    let maxStreak = 0;
    let answeredCount = 0;
    let correctCount = 0;

    for (const ans of g.answers) {
      if (!ans) continue;
      answeredCount++;
      if (ans.isCorrect) {
        correctCount++;
        streak++;
        if (streak > maxStreak) maxStreak = streak;
        score += ans.pointsEarned;
      } else {
        streak = 0;
      }
    }
    return { score, streak, maxStreak, answeredCount, correctCount };
  }

  function prepareQuestionForPlay(q, settings) {
    const extra = getQExtra(q.qKey);
    let opts = q.options.map((o, idx) => ({
      originalLetter: o.letter,
      text: o.text,
      isCorrect: o.isCorrect,
      origIdx: idx
    }));
    if (settings.shuffleOptions && !extra.lockOptionOrder && q.questionType !== 'order') opts = shuffleArray(opts);
    const letters = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
    opts = opts.map((o, idx) => ({ ...o, displayLetter: letters[idx] || String(idx + 1) }));

    let hasPerQTimer = false;
    let effectiveSec = null;
    if (extra.timeMode === 'custom') {
      hasPerQTimer = true;
      effectiveSec = Math.max(3, parseInt(extra.customTime, 10) || 30);
    } else if (extra.timeMode === 'none') {
      hasPerQTimer = false;
      effectiveSec = null;
    } else if (settings.timeMode === 'per_question') {
      hasPerQTimer = true;
      effectiveSec = Math.max(3, parseInt(settings.timePerQuestion, 10) || 20);
    }

    return { ...q, extra, playOptions: opts, hasPerQTimer, effectiveSec };
  }

  function buildQuizSession(customQuestions = null) {
    const parsed = state.parsed || parseExamText(state.rawText);
    let _savedExamSettings = null;
    try {
      const _eid = state.currentExamId || new URLSearchParams(window.location.search).get('exam');
      if (_eid) {
        const _raw = localStorage.getItem('qp_exam_settings_' + String(_eid));
        if (_raw) _savedExamSettings = JSON.parse(_raw);
      }
    } catch (_) {}
    const settings = { ...state.examSettings, ...(_savedExamSettings || {}) };
    const queue = [];
    const sectionMetaMap = new Map();

    if (customQuestions) {
      customQuestions.forEach(item => {
        if (!sectionMetaMap.has(item.sectionId)) {
          sectionMetaMap.set(item.sectionId, {
            id: item.sectionId,
            label: item.sectionLabel,
            title: item.sectionTitle,
            description: item.sectionDescription || '',
            total: 0
          });
        }
        sectionMetaMap.get(item.sectionId).total++;
        queue.push(prepareQuestionForPlay(item, settings));
      });
    } else {
      const chosenSections = parsed.sections.filter(
        s => state.selectedSectionIds.has(s.id) && s.questions.some(q => q.isValid)
      );
      for (const sec of chosenSections) {
        let qs = sec.questions.filter(q => q.isValid);
        if (settings.shuffleQuestions) qs = shuffleArray(qs);
        sectionMetaMap.set(sec.id, {
          id: sec.id,
          label: sec.label,
          title: sec.title,
          description: sec.description.join(' '),
          total: qs.length
        });
        for (const q of qs) {
          queue.push(prepareQuestionForPlay({ ...q, sectionDescription: sec.description.join(' ') }, settings));
        }
      }
    }

    if (queue.length === 0) {
      showToast('Không có câu hỏi hợp lệ để bắt đầu!', 'error');
      return;
    }

    const playableSections = parsed.sections.filter(s => s.questions.some(q => q.isValid));
    const isRetryWrong = Boolean(customQuestions);
    const coveredAllSections = !isRetryWrong && playableSections.length > 0 && playableSections.every(s => state.selectedSectionIds.has(s.id));

    clearAllGameTimers();
    state.game = {
      examId: state.currentExamId,
      isRetryWrong,
      coveredAllSections,
      startedAt: Date.now(),
      attemptRecorded: false,
      settings,
      queue,
      sectionMetaMap,
      index: 0,
      answers: Array(queue.length).fill(null),
      remainingByIdx: queue.map(q => q.effectiveSec),
      examRemainingSec: settings.timeMode === 'total_exam' ? settings.totalExamMinutes * 60 : null,
      questionStartTs: Date.now(),
      timerInterval: null,
      examTimerInterval: null,
      autoAdvanceTimeout: null,
      visitedSections: new Set(),
      lastSectionId: null
    };

    if (settings.timeMode === 'total_exam') startGlobalExamTimer();
    navigateToQuestion(0, true);
  }

  function applyExamTimerStyle(left, totalSec) {
    const pill = el.hudExamTimerPill;
    if (!pill) return;
    pill.classList.remove('qp-timer-urgent-blink');
    if (left <= 30) {
      pill.style.color = '#E21B3C';
      pill.style.borderColor = '#E21B3C';
      pill.style.backgroundColor = '#FFF1F2';
      pill.classList.add('qp-timer-urgent-blink');
    } else if (left <= 60) {
      pill.style.color = '#DC2626';
      pill.style.borderColor = '#F87171';
      pill.style.backgroundColor = '#FEF2F2';
    } else if (left <= 300) {
      pill.style.color = '#EA580C';
      pill.style.borderColor = '#FB923C';
      pill.style.backgroundColor = '#FFF7ED';
    } else if (left <= 900 || (totalSec > 0 && left <= totalSec / 2)) {
      pill.style.color = '#D97706';
      pill.style.borderColor = '#FCD34D';
      pill.style.backgroundColor = '#FFFBEB';
    } else {
      pill.style.color = '';
      pill.style.borderColor = '';
      pill.style.backgroundColor = '';
    }
  }

  function startGlobalExamTimer() {
    const g = state.game;
    if (!g || g.examRemainingSec === null) return;
    if (g.examTimerInterval) {
      clearInterval(g.examTimerInterval);
      g.examTimerInterval = null;
    }
    const totalSec = g.examTotalSec || ((g.settings && g.settings.totalExamMinutes ? g.settings.totalExamMinutes : 15) * 60);
    g.examTotalSec = totalSec;
    g.examWarned = g.examWarned || {};

    const endTs = Date.now() + g.examRemainingSec * 1000;
    applyExamTimerStyle(g.examRemainingSec, totalSec);

    g.examTimerInterval = setInterval(() => {
      if (!state.game) return;
      const left = Math.max(0, (endTs - Date.now()) / 1000);
      g.examRemainingSec = left;
      if (el.hudExamTimerVal) el.hudExamTimerVal.textContent = formatClock(left);
      applyExamTimerStyle(left, totalSec);

      // Cac moc canh bao thoi gian
      if (!g.examWarned.half && totalSec >= 120 && left <= totalSec / 2 && left > 60) {
        g.examWarned.half = true;
        showToast('⏱️ Đã trôi qua một nửa thời gian làm bài!', 'info');
      }
      if (!g.examWarned.m15 && totalSec > 900 && left <= 900 && left > 300) {
        g.examWarned.m15 = true;
        showToast('⚠️ Chỉ còn 15 phút nữa là hết giờ làm bài!', 'info');
      }
      if (!g.examWarned.m5 && totalSec > 300 && left <= 300 && left > 60) {
        g.examWarned.m5 = true;
        showToast('⚠️ Cảnh báo: Chỉ còn 5 phút làm bài!', 'error');
      }
      if (!g.examWarned.m1 && totalSec > 60 && left <= 60 && left > 0) {
        g.examWarned.m1 = true;
        showToast('🚨 Khẩn cấp: Chỉ còn 1 phút cuối cùng!', 'error');
      }

      if (left <= 0) {
        clearAllGameTimers();
        if (el.hudExamTimerPill) el.hudExamTimerPill.classList.remove('qp-timer-urgent-blink');
        showToast('Hết tổng thời gian làm bài! Hệ thống tự động nộp bài.', 'info');
        hooks.onFinishGame();
      }
    }, 250);
  }

  function navigateToQuestion(targetIdx, allowSectionIntro = false) {
    const g = state.game;
    if (!g) return;
    clearQuestionTimer();
    clearAutoAdvance();

    if (targetIdx < 0) targetIdx = 0;
    if (targetIdx >= g.queue.length) {
      hooks.onFinishGame();
      return;
    }

    g.index = targetIdx;
    const currQ = g.queue[targetIdx];

    if (allowSectionIntro && g.settings.showSectionIntros && !g.visitedSections.has(currQ.sectionId)) {
      if (g.sectionMetaMap.size > 1 || Boolean(currQ.sectionTitle)) {
        const prevSecId = g.lastSectionId;
        g.visitedSections.add(currQ.sectionId);
        g.lastSectionId = currQ.sectionId;
        const meta = g.sectionMetaMap.get(currQ.sectionId);

        if (prevSecId && g.settings.showInstantFeedback) {
          const prevRecs = g.queue
            .map((q, idx) => ({ q, ans: g.answers[idx] }))
            .filter(x => x.q.sectionId === prevSecId && x.ans);
          const prevCorrect = prevRecs.filter(x => x.ans.isCorrect).length;
          el.introPrevRecap.textContent = `✓ Hoàn thành ${g.sectionMetaMap.get(prevSecId).label}: Đúng ${prevCorrect}/${prevRecs.length} câu!`;
          el.introPrevRecap.classList.remove('hidden');
        } else {
          el.introPrevRecap.classList.add('hidden');
        }

        el.introSectionLabel.textContent = meta.label;
        el.introSectionTitle.textContent = meta.title || 'Phần trắc nghiệm';
        el.introSectionDesc.textContent = meta.description || '';
        el.introSectionDesc.classList.toggle('hidden', !meta.description);
        el.introSectionCount.textContent = `${meta.total} câu hỏi trong phần này`;
        saveGameSnapshot();
        hooks.onSwitchView('sectionIntro');
        return;
      }
    }

    g.visitedSections.add(currQ.sectionId);
    g.lastSectionId = currQ.sectionId;
    renderPlayQuestion();
  }

  function renderPlayQuestion() {
    const g = state.game;
    if (!g) return;
    state.currentView = 'play';
    document.body.classList.add('exam-focus-mode');
    Object.entries(el.views).forEach(([k, node]) => node.classList.toggle('hidden', k !== 'play'));
    closeNavigatorModal();
    if (QP.persistRoute) QP.persistRoute();

    const q = g.queue[g.index];
    const existingAns = g.answers[g.index];
    const stats = computeLiveStats();
    g.questionStartTs = Date.now();

    el.hudSectionBadge.textContent = q.sectionTitle ? `${q.sectionLabel} • ${q.sectionTitle}` : q.sectionLabel;
    el.hudProgressText.textContent = `Câu ${g.index + 1} / ${g.queue.length}`;
    el.hudProgressBar.style.width = `${Math.round((stats.answeredCount / g.queue.length) * 100)}%`;

    if (g.settings.timeMode === 'total_exam' && g.examRemainingSec !== null) {
      el.hudExamTimerPill.classList.remove('hidden');
      el.hudExamTimerPill.classList.add('inline-flex');
      el.hudExamTimerVal.textContent = formatClock(g.examRemainingSec);
      if (!g.examTimerInterval && g.examRemainingSec > 0) startGlobalExamTimer();
    } else {
      el.hudExamTimerPill.classList.add('hidden');
      el.hudExamTimerPill.classList.remove('inline-flex');
    }

    if (g.settings.showInstantFeedback) {
      el.hudScorePill.classList.remove('hidden');
      el.hudScoreValue.textContent = stats.score.toLocaleString('vi-VN');
      if (stats.streak >= 2) {
        el.hudStreakBadge.classList.remove('hidden');
        el.hudStreakBadge.classList.add('inline-flex');
        el.hudStreakValue.textContent = `x${stats.streak}`;
      } else {
        el.hudStreakBadge.classList.add('hidden');
        el.hudStreakBadge.classList.remove('inline-flex');
      }
    } else {
      el.hudScorePill.classList.add('hidden');
      el.hudStreakBadge.classList.add('hidden');
      el.hudStreakBadge.classList.remove('inline-flex');
    }

    el.btnOpenNavigator.classList.toggle('hidden', !g.settings.allowNavigator);
    el.btnPrevQuestion.classList.toggle('hidden', !g.settings.allowNavigator);
    el.btnSkipNextQuestion.classList.toggle('hidden', !g.settings.allowNavigator);
    el.btnPrevQuestion.disabled = g.index === 0;
    el.btnPrevQuestion.classList.toggle('opacity-40', g.index === 0);
    el.btnSkipNextQuestion.disabled = g.index >= g.queue.length - 1;
    el.btnSkipNextQuestion.classList.toggle('opacity-40', g.index >= g.queue.length - 1);
    el.btnSubmitExamNow.classList.toggle('hidden', !g.settings.allowNavigator && g.settings.showInstantFeedback);

    el.playQLabel.textContent = q.label;
    el.playQMultiplierBadge.classList.toggle('hidden', q.extra.pointsMultiplier !== 2);
    el.playQUnlimitedBadge.classList.toggle('hidden', q.hasPerQTimer || g.settings.timeMode === 'total_exam');
    el.playQSectionNote.textContent = q.sectionTitle ? `${q.sectionLabel}: ${q.sectionTitle}` : q.sectionLabel;
    el.playQText.textContent = q.text;
    const rawQText = (q.text || '').trim();
    const qLines = rawQText ? rawQText.split(/\n/).length : 1;
    const cjkCount = (rawQText.match(/[\u3400-\u9fff\uf900-\ufaff]/g) || []).length;
    const effectiveLen = rawQText.length + Math.round(cjkCount * 0.7);
    el.playQText.dataset.qSize =
      (effectiveLen <= 48 && qLines <= 2) ? 'xl' :
      (effectiveLen <= 125 && qLines <= 3) ? 'lg' :
      (effectiveLen <= 240 && qLines <= 5) ? 'md' : 'sm';

    if (q.extra.image) {
      el.playQImage.src = q.extra.image;
      el.playQImageWrap.classList.remove('hidden');
    } else {
      el.playQImageWrap.classList.add('hidden');
    }

    /* qp_order_arena */
    if (q.questionType === 'order' && Array.isArray(q.playOptions) && q.playOptions.length > 0) {
      let pickedOrder = (existingAns && Array.isArray(existingAns.userOrder)) ? [...existingAns.userOrder] : (Array.isArray(q._draftOrder) ? [...q._draftOrder] : []);
      const locked = Boolean(existingAns && g.settings.showInstantFeedback);

      const renderOrderRows = () => {
        const listEl = document.getElementById('play-order-list');
        if (!listEl) return;
        listEl.innerHTML = q.playOptions.map((opt) => {
          const origLetter = String(opt.letter || opt.displayLetter || '').toUpperCase();
          const rank = pickedOrder.indexOf(origLetter);
          const isPicked = rank >= 0;
          return `
            <button type="button" data-order-letter="${escapeHtml(origLetter)}" ${locked ? 'disabled' : ''}
              class="order-opt-btn w-full p-3 rounded-xl border-2 text-left flex items-center gap-3 transition ${isPicked ? 'bg-pink-50/90 border-pink-500 shadow-sm' : 'bg-gray-50/70 border-gray-200 hover:border-pink-300'}">
              <div class="w-8 h-8 rounded-full flex items-center justify-center font-black text-sm shrink-0 transition ${isPicked ? 'bg-pink-600 text-white shadow' : 'bg-white border-2 border-gray-300 text-gray-400'}">
                ${isPicked ? (rank + 1) : ''}
              </div>
              <div class="flex-1 min-w-0 font-bold text-gray-800 text-sm sm:text-base break-words">
                <span class="text-pink-600 font-black mr-1">${escapeHtml(origLetter)}.</span>${escapeHtml(opt.text || '')}
              </div>
            </button>`;
        }).join('');

        const previewEl = document.getElementById('play-order-preview');
        if (previewEl) {
          previewEl.textContent = pickedOrder.length ? pickedOrder.join(' – ') : 'Chưa chọn';
        }

        if (!locked) {
          listEl.querySelectorAll('.order-opt-btn').forEach(btn => {
            btn.addEventListener('click', () => {
              SoundFX.click();
              const letter = btn.dataset.orderLetter;
              const idx = pickedOrder.indexOf(letter);
              if (idx >= 0) pickedOrder.splice(idx, 1);
              else pickedOrder.push(letter);
              q._draftOrder = [...pickedOrder];
              renderOrderRows();
            });
          });
        }
      };

      el.playOptionsGrid.innerHTML = `
        <div class="col-span-full bg-white/95 rounded-2xl p-3.5 sm:p-4 shadow-md border-2 border-pink-200 flex flex-col gap-2.5">
          <div class="flex flex-wrap items-center justify-between gap-2">
            
            <div class="flex items-center gap-2">
              <span class="text-xs font-semibold text-gray-500">Thứ tự: <strong id="play-order-preview" class="text-pink-600">Chưa chọn</strong></span>
              <button data-qp-clear-order="1" type="button" id="play-order-clear" ${locked ? 'disabled' : ''}
                class="px-2.5 py-1 rounded-lg text-xs font-bold bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 transition ${locked ? 'opacity-50 cursor-not-allowed' : ''}">
                Bỏ đánh dấu
              </button>
            </div>
          </div>
          <div id="play-order-list" class="grid grid-cols-1 sm:grid-cols-2 gap-2.5"></div>
          <div class="flex items-center justify-between gap-3 pt-1">
            <div id="play-order-feedback" class="hidden text-sm font-bold px-3.5 py-2 rounded-xl flex-1"></div>
            <button type="button" id="play-order-submit" ${locked ? 'disabled' : ''}
              class="ml-auto px-5 py-2 rounded-xl bg-pink-600 hover:bg-pink-700 text-white font-extrabold text-sm shadow transition shrink-0 ${locked ? 'opacity-50 cursor-not-allowed' : ''}">
              Xác nhận
            </button>
          </div>
        </div>`;

      renderOrderRows();

      const applyOrderFeedback = (record) => {
        const fb = document.getElementById('play-order-feedback');
        const subBtn = document.getElementById('play-order-submit');
        const clrBtn = document.getElementById('play-order-clear');
        const correctSeq = Array.isArray(q.correctOrder) ? q.correctOrder : [];
        if (g.settings.showInstantFeedback) {
          el.playOptionsGrid.querySelectorAll('.order-opt-btn').forEach(b => {
            b.disabled = true;
            const l = b.dataset.orderLetter;
            const userPos = record.userOrder.indexOf(l);
            const rightPos = correctSeq.indexOf(l);
            const ok = userPos >= 0 && userPos === rightPos;
            b.classList.remove('bg-pink-50/90', 'border-pink-500', 'bg-gray-50/70', 'border-gray-200');
            b.classList.add(ok ? 'bg-emerald-50' : 'bg-rose-50', ok ? 'border-emerald-500' : 'border-rose-500');
          });
          if (subBtn) { subBtn.disabled = true; subBtn.classList.add('opacity-50', 'cursor-not-allowed'); }
          if (clrBtn) { clrBtn.disabled = true; clrBtn.classList.add('opacity-50', 'cursor-not-allowed'); }
          if (fb) {
            fb.classList.remove('hidden', 'bg-emerald-50', 'text-emerald-700', 'bg-rose-50', 'text-rose-700', 'bg-blue-50', 'text-blue-700');
            fb.classList.add(record.isCorrect ? 'bg-emerald-50' : 'bg-rose-50', record.isCorrect ? 'text-emerald-700' : 'text-rose-700');
            fb.textContent = record.isCorrect
              ? `Chính xác! Thứ tự đúng: ${correctSeq.join(' – ')}`
              : `Chưa đúng! Đáp án đúng: ${correctSeq.join(' – ')}`;
          }
        } else if (fb) {
          fb.classList.remove('hidden', 'bg-emerald-50', 'text-emerald-700', 'bg-rose-50', 'text-rose-700');
          fb.classList.add('bg-blue-50', 'text-blue-700');
          fb.textContent = 'Đã ghi nhận thứ tự của bạn (sẽ chấm điểm khi hoàn thành bài).';
        }
      };

      const clrBtn = document.getElementById('play-order-clear');
      if (clrBtn) {
        clrBtn.addEventListener('click', () => {
          if (clrBtn.disabled) return;
          SoundFX.click();
          pickedOrder = [];
          q._draftOrder = [];
          renderOrderRows();
        });
      }

      const subBtn = document.getElementById('play-order-submit');
      if (subBtn) {
        subBtn.addEventListener('click', () => {
          if (subBtn.disabled) return;
          if (pickedOrder.length < q.playOptions.length) {
            const fb = document.getElementById('play-order-feedback');
            if (fb) {
              fb.classList.remove('hidden', 'bg-emerald-50', 'text-emerald-700', 'bg-blue-50', 'text-blue-700');
              fb.classList.add('bg-rose-50', 'text-rose-700');
              fb.textContent = `Vui lòng đánh số đủ cả ${q.playOptions.length} mục trước khi xác nhận!`;
            }
            return;
          }
          clearQuestionTimer();
          const correctSeq = Array.isArray(q.correctOrder) ? q.correctOrder : [];
          const isCorrect = pickedOrder.length === correctSeq.length && pickedOrder.every((l, i) => l === correctSeq[i]);
          let pointsEarned = 0;
          if (isCorrect) {
            const mult = (q.extra && q.extra.pointsMultiplier) ?? 1;
            let basePts = 500;
            if (q.hasPerQTimer && q.effectiveSec) {
              basePts += Math.round(500 * Math.max(0, Math.min(1, (g.remainingByIdx[g.index] || 0) / q.effectiveSec)));
            }
            pointsEarned = Math.round(basePts * mult);
          }
          const elapsedSec = Math.max(0, Math.round((Date.now() - (g.questionStartTs || Date.now())) / 1000));
          const record = {
            selectedIdx: -4,
            isCorrect,
            isTimeout: false,
            userOrder: [...pickedOrder],
            pointsEarned,
            elapsedSec
          };
          g.answers[g.index] = record;

          if (g.settings.showInstantFeedback) {
            if (isCorrect) SoundFX.correct(); else SoundFX.wrong();
          } else {
            SoundFX.click();
          }

          const stats = computeLiveStats();
          if (el.hudProgressBar) el.hudProgressBar.style.width = `${Math.round((stats.answeredCount / g.queue.length) * 100)}%`;
          if (g.settings.showInstantFeedback) {
            if (el.hudScoreValue) el.hudScoreValue.textContent = stats.score.toLocaleString('vi-VN');
            if (el.hudStreakBadge) {
              if (stats.streak >= 2) {
                el.hudStreakBadge.classList.remove('hidden');
                el.hudStreakBadge.classList.add('inline-flex');
                if (el.hudStreakValue) el.hudStreakValue.textContent = String(stats.streak);
              } else {
                el.hudStreakBadge.classList.add('hidden');
                el.hudStreakBadge.classList.remove('inline-flex');
              }
            }
          }
          applyOrderFeedback(record);

          if (typeof saveGameSnapshot === 'function') saveGameSnapshot();
          if (stats.answeredCount >= g.queue.length) {
            setTimeout(() => {
              if (typeof finishGame === 'function') finishGame();
              else if (el.btnSubmitExamNow) el.btnSubmitExamNow.click();
            }, g.settings.showInstantFeedback ? 900 : 300);
          } else if (g.settings.autoAdvance) {
            const delayMs = g.settings.showInstantFeedback ? Math.round(((Number(g.settings.autoAdvanceDelay) || 0.7) + (isCorrect ? 0 : 0.5)) * 1000) : 250;
            setTimeout(() => {
              if (typeof goToNextQuestion === 'function') goToNextQuestion();
              else if (el.btnSkipNextQuestion) el.btnSkipNextQuestion.click();
            }, delayMs);
          }
        });
      }

      if (existingAns) applyOrderFeedback(existingAns);
    } else if (q.questionType === 'tf_multi' && Array.isArray(q.tfStatements) && q.tfStatements.length > 0) {
      const savedSel = (existingAns && existingAns.tfSelections) ? { ...existingAns.tfSelections } : {};
      const locked = Boolean(existingAns && g.settings.showInstantFeedback);

      el.playOptionsGrid.innerHTML = `
        <div class="col-span-full bg-white/95 rounded-2xl p-3.5 sm:p-4 shadow-md border-2 border-pink-200 flex flex-col gap-2.5">
          <div class="flex items-center justify-between">
            <span class="text-xs font-extrabold uppercase tracking-wider text-pink-600">Đúng / Sai nhiều ý (${q.tfStatements.length} ý)</span>
            <span class="text-xs font-semibold text-gray-500">Chọn Đúng hoặc Sai cho từng ý</span>
          </div>
          <div id="play-tf-multi-list" class="flex flex-col gap-2.5">
            ${q.tfStatements.map((st, idx) => {
              const cur = savedSel[idx];
              return `
                <div data-tf-row="${idx}" class="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-3 rounded-xl border border-gray-200 bg-gray-50/70">
                  <div class="flex items-start gap-2 flex-1 min-w-0">
                    <span class="font-black text-pink-600 shrink-0">${escapeHtml(st.letter)})</span>
                    <span class="font-semibold text-gray-800 text-sm sm:text-base break-words">${escapeHtml(st.text)}</span>
                  </div>
                  <div class="flex items-center gap-2 shrink-0">
                    <button type="button" data-tf-idx="${idx}" data-tf-val="true" ${locked ? 'disabled' : ''}
                      class="tf-multi-choice px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-extrabold border-2 transition ${cur === true ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-white text-gray-700 border-gray-200 hover:border-emerald-400'}">
                      Đúng
                    </button>
                    <button type="button" data-tf-idx="${idx}" data-tf-val="false" ${locked ? 'disabled' : ''}
                      class="tf-multi-choice px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-extrabold border-2 transition ${cur === false ? 'bg-rose-600 text-white border-rose-600' : 'bg-white text-gray-700 border-gray-200 hover:border-rose-400'}">
                      Sai
                    </button>
                  </div>
                </div>`;
            }).join('')}
          </div>
          <div class="flex items-center justify-between gap-3 pt-1">
            <div id="play-tf-multi-feedback" class="hidden text-sm font-bold px-3.5 py-2 rounded-xl flex-1"></div>
            <button type="button" id="play-tf-multi-submit" ${locked ? 'disabled' : ''}
              class="ml-auto px-5 py-2 rounded-xl bg-pink-600 hover:bg-pink-700 text-white font-extrabold text-sm shadow transition shrink-0 ${locked ? 'opacity-50 cursor-not-allowed' : ''}">
              Xác nhận
            </button>
          </div>
        </div>`;

      const applyTfMultiFeedback = (record) => {
        const fb = document.getElementById('play-tf-multi-feedback');
        const subBtn = document.getElementById('play-tf-multi-submit');
        if (g.settings.showInstantFeedback) {
          el.playOptionsGrid.querySelectorAll('.tf-multi-choice').forEach(b => { b.disabled = true; });
          if (subBtn) { subBtn.disabled = true; subBtn.classList.add('opacity-50', 'cursor-not-allowed'); }
          q.tfStatements.forEach((st, idx) => {
            const row = el.playOptionsGrid.querySelector(`[data-tf-row="${idx}"]`);
            if (!row) return;
            const userVal = record.tfSelections[idx];
            const ok = userVal === st.isTrue;
            row.classList.remove('border-gray-200', 'bg-gray-50/70');
            row.classList.add(ok ? 'border-emerald-400' : 'border-rose-400', ok ? 'bg-emerald-50/80' : 'bg-rose-50/80');
          });
          if (fb) {
            fb.classList.remove('hidden', 'bg-emerald-50', 'text-emerald-700', 'bg-rose-50', 'text-rose-700', 'bg-blue-50', 'text-blue-700');
            fb.classList.add(record.isCorrect ? 'bg-emerald-50' : 'bg-rose-50', record.isCorrect ? 'text-emerald-700' : 'text-rose-700');
            fb.textContent = record.isCorrect
              ? `Chính xác cả ${record.totalSubCount}/${record.totalSubCount} ý!`
              : `Đúng ${record.correctSubCount}/${record.totalSubCount} ý.`;
          }
        } else if (fb) {
          fb.classList.remove('hidden', 'bg-emerald-50', 'text-emerald-700', 'bg-rose-50', 'text-rose-700');
          fb.classList.add('bg-blue-50', 'text-blue-700');
          fb.textContent = 'Đã ghi nhận câu trả lời (sẽ chấm điểm khi hoàn thành bài).';
        }
      };

      el.playOptionsGrid.querySelectorAll('.tf-multi-choice').forEach(btn => {
        btn.addEventListener('click', () => {
          if (btn.disabled) return;
          SoundFX.click();
          const idx = parseInt(btn.dataset.tfIdx, 10);
          const val = btn.dataset.tfVal === 'true';
          savedSel[idx] = val;
          const row = el.playOptionsGrid.querySelector(`[data-tf-row="${idx}"]`);
          if (row) {
            row.querySelectorAll('.tf-multi-choice').forEach(b => {
              const bVal = b.dataset.tfVal === 'true';
              const active = bVal === val;
              b.className = 'tf-multi-choice px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-extrabold border-2 transition ' +
                (active
                  ? (bVal ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-rose-600 text-white border-rose-600')
                  : (bVal ? 'bg-white text-gray-700 border-gray-200 hover:border-emerald-400' : 'bg-white text-gray-700 border-gray-200 hover:border-rose-400'));
            });
          }
        });
      });

      const subBtn = document.getElementById('play-tf-multi-submit');
      if (subBtn) {
        subBtn.addEventListener('click', () => {
          if (subBtn.disabled) return;
          const totalCount = q.tfStatements.length;
          const answeredSub = Object.keys(savedSel).length;
          if (answeredSub < totalCount) {
            const fb = document.getElementById('play-tf-multi-feedback');
            if (fb) {
              fb.classList.remove('hidden', 'bg-emerald-50', 'text-emerald-700', 'bg-blue-50', 'text-blue-700');
              fb.classList.add('bg-rose-50', 'text-rose-700');
              fb.textContent = `Vui lòng chọn Đúng hoặc Sai cho đủ ${totalCount} ý!`;
            }
            return;
          }
          clearQuestionTimer();
          let rightCount = 0;
          q.tfStatements.forEach((st, idx) => { if (savedSel[idx] === st.isTrue) rightCount++; });
          const allRight = rightCount === totalCount;
          let pointsEarned = 0;
          if (allRight) {
            const mult = (q.extra && q.extra.pointsMultiplier) ?? 1;
            let basePts = 500;
            if (q.hasPerQTimer && q.effectiveSec) {
              basePts += Math.round(500 * Math.max(0, Math.min(1, (g.remainingByIdx[g.index] || 0) / q.effectiveSec)));
            }
            pointsEarned = Math.round(basePts * mult);
          }
          const elapsedSec = Math.max(0, Math.round((Date.now() - (g.questionStartTs || Date.now())) / 1000));
          const record = {
            selectedIdx: -3,
            isCorrect: allRight,
            isTimeout: false,
            tfSelections: { ...savedSel },
            correctSubCount: rightCount,
            totalSubCount: totalCount,
            pointsEarned,
            elapsedSec
          };
          g.answers[g.index] = record;

          if (g.settings.showInstantFeedback) {
            if (allRight) SoundFX.correct(); else SoundFX.wrong();
          } else {
            SoundFX.click();
          }

          const stats = computeLiveStats();
          const answeredTotal = stats.answeredCount;
          if (el.hudProgressBar) el.hudProgressBar.style.width = `${Math.round((answeredTotal / g.queue.length) * 100)}%`;
          if (g.settings.showInstantFeedback) {
            if (el.hudScoreValue) el.hudScoreValue.textContent = stats.score.toLocaleString('vi-VN');
            if (el.hudStreakBadge) {
              if (stats.streak >= 2) {
                el.hudStreakBadge.classList.remove('hidden');
                el.hudStreakBadge.classList.add('inline-flex');
                if (el.hudStreakValue) el.hudStreakValue.textContent = String(stats.streak);
              } else {
                el.hudStreakBadge.classList.add('hidden');
                el.hudStreakBadge.classList.remove('inline-flex');
              }
            }
          }
          applyTfMultiFeedback(record);

          if (typeof saveGameSnapshot === 'function') saveGameSnapshot();
          if (answeredTotal >= g.queue.length) {
            setTimeout(() => {
              if (typeof finishGame === 'function') finishGame();
              else if (el.btnSubmitExamNow) el.btnSubmitExamNow.click();
            }, g.settings.showInstantFeedback ? 900 : 300);
          } else if (g.settings.autoAdvance) {
            const delayMs = g.settings.showInstantFeedback ? Math.round(((Number(g.settings.autoAdvanceDelay) || 0.7) + (allRight ? 0 : 0.5)) * 1000) : 250;
            setTimeout(() => {
              if (typeof goToNextQuestion === 'function') goToNextQuestion();
              else if (el.btnSkipNextQuestion) el.btnSkipNextQuestion.click();
            }, delayMs);
          }
        });
      }

      if (existingAns) applyTfMultiFeedback(existingAns);
    } else if (q.questionType === 'short') {
      el.playOptionsGrid.innerHTML = `
        <div class="col-span-full bg-white/95 rounded-2xl p-5 sm:p-6 shadow-md border-2 border-pink-200 flex flex-col gap-3">
          <label for="play-short-input" class="text-sm font-bold text-gray-700">Nhập câu trả lời ngắn:</label>
          <div class="flex flex-col sm:flex-row gap-3">
            <input id="play-short-input" type="text" autocomplete="off" placeholder="Gõ đáp án của bạn rồi bấm Enter..."
              class="flex-1 px-4 py-3.5 rounded-xl border-2 border-gray-200 focus:border-pink-500 focus:outline-none text-base sm:text-lg font-semibold text-gray-900" />
            <button type="button" id="play-short-submit"
              class="px-6 py-3.5 rounded-xl bg-pink-600 hover:bg-pink-700 text-white font-extrabold text-base shadow transition shrink-0">
              Trả lời
            </button>
          </div>
          <div id="play-short-feedback" class="hidden text-sm font-bold px-4 py-2.5 rounded-xl"></div>
        </div>`;
      const inp = document.getElementById('play-short-input');
      const subBtn = document.getElementById('play-short-submit');
      const submitNow = () => {
        if (!inp || inp.disabled) return;
        handleShortAnswer(inp.value);
      };
      if (subBtn) subBtn.addEventListener('click', submitNow);
      if (inp) {
        inp.addEventListener('keydown', (ev) => {
          if (ev.key === 'Enter') { ev.preventDefault(); ev.stopPropagation(); if (inp.value.trim()) submitNow(); }
        });
        if (!existingAns) setTimeout(() => inp.focus(), 40);
      }
    } else {
    el.playOptionsGrid.innerHTML = q.playOptions.map((opt, idx) => `
      <button type="button" data-opt-idx="${idx}" class="play-option-tile btn-3d tile-${idx % 6} rounded-2xl p-4 sm:p-5 text-left flex items-center gap-3.5 min-h-[82px] sm:min-h-[96px] focus:outline-none">
        <div class="w-11 h-11 rounded-xl bg-black/20 flex flex-col items-center justify-center shrink-0">
          ${SHAPE_SVGS[idx % SHAPE_SVGS.length]}
          <span class="text-[10px] font-black leading-none mt-0.5">${escapeHtml(opt.displayLetter)}</span>
        </div>
        <div class="flex-1 min-w-0 font-extrabold text-base sm:text-lg leading-snug break-words whitespace-pre-wrap">${escapeHtml(opt.text || '(Trống)')}</div>
        <div class="opt-status-icon hidden w-8 h-8 rounded-full bg-white text-gray-900 flex items-center justify-center font-black text-base shrink-0 shadow"></div>
      </button>`).join('');

    el.playOptionsGrid.querySelectorAll('.play-option-tile').forEach(btn => {
      btn.addEventListener('click', () => handleAnswer(parseInt(btn.dataset.optIdx, 10)));
    });
    }

    el.playFeedbackBanner.classList.add('hidden');
    clearQuestionTimer();
    clearAutoAdvance();

    if (existingAns) {
      el.playTimerWrap.classList.add('hidden');
      applyAnswerVisuals(existingAns, false);
    } else if (q.hasPerQTimer && q.effectiveSec) {
      el.playTimerWrap.classList.remove('hidden');
      const startLeft = g.remainingByIdx[g.index] > 0 ? g.remainingByIdx[g.index] : q.effectiveSec;
      updateTimerVisual(startLeft, q.effectiveSec);
      const startedAt = Date.now();
      let lastWhole = Math.ceil(startLeft);

      g.timerInterval = setInterval(() => {
        const left = Math.max(0, startLeft - (Date.now() - startedAt) / 1000);
        g.remainingByIdx[g.index] = left;
        const ceilSec = Math.ceil(left);
        updateTimerVisual(left, q.effectiveSec);
        if (ceilSec !== lastWhole) {
          lastWhole = ceilSec;
          if (ceilSec > 0 && ceilSec <= 5) SoundFX.tick();
        }
        if (left <= 0) {
          clearQuestionTimer();
          handleAnswer(-1);
        }
      }, 80);
    } else {
      el.playTimerWrap.classList.add('hidden');
    }
    saveGameSnapshot();
  }

  function updateTimerVisual(leftSec, totalSec) {
    const ceilSec = Math.ceil(leftSec);
    el.timerRingArc.style.strokeDashoffset = String(188.5 * (1 - Math.max(0, Math.min(1, leftSec / totalSec))));
    el.playTimerNumber.textContent = String(ceilSec);
    if (ceilSec <= 5) {
      el.timerRingArc.style.stroke = '#E21B3C';
      el.playTimerNumber.style.color = '#E21B3C';
      el.playTimerWrap.classList.add('anim-urgent');
    } else if (ceilSec <= Math.ceil(totalSec * 0.4)) {
      el.timerRingArc.style.stroke = '#D89E00';
      el.playTimerNumber.style.color = '#B47B00';
      el.playTimerWrap.classList.remove('anim-urgent');
    } else {
      el.timerRingArc.style.stroke = '#46178F';
      el.playTimerNumber.style.color = '#111827';
      el.playTimerWrap.classList.remove('anim-urgent');
    }
  }

  async function handleShortAnswer(rawText) {
    const g = state.game;
    if (!g) return;
    const q = g.queue[g.index];
    if (g.settings.showInstantFeedback && g.answers[g.index] !== null) return;

    clearQuestionTimer();
    clearAutoAdvance();
    el.playTimerWrap.classList.remove('anim-urgent');

    const elapsedSec = (Date.now() - g.questionStartTs) / 1000;
    const fallbackGrade = (u, list) => {
      const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/[^a-z0-9\u4e00-\u9fff\s]/g, ' ').replace(/\s+/g, ' ').trim();
      const lev = (a, b) => {
        if (a === b) return 0;
        const m = a.length, n = b.length;
        if (!m) return n; if (!n) return m;
        let prev = Array.from({ length: n + 1 }, (_, j) => j);
        for (let i = 1; i <= m; i++) {
          const curr = [i];
          for (let j = 1; j <= n; j++) curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
          prev = curr;
        }
        return prev[n];
      };
      const arr = (Array.isArray(list) ? list : [list]).map(x => String(x || '').trim()).filter(Boolean);
      const nu = norm(u);
      if (!nu) return { isCorrect: false, feedback: '' };
      for (const ans of arr) {
        const na = norm(ans);
        if (!na) continue;
        if (nu === na) return { isCorrect: true, feedback: 'Chính xác!' };
        const maxLen = Math.max(nu.length, na.length);
        if (maxLen >= 4 && lev(nu, na) <= (maxLen >= 8 ? Math.max(2, Math.floor(maxLen * 0.2)) : 1)) {
          return { isCorrect: true, feedback: 'Chính xác!' };
        }
      }
      return { isCorrect: false, feedback: '' };
    };
    const grader = (QP.shortAnswer && typeof QP.shortAnswer.grade === 'function') ? QP.shortAnswer.grade : fallbackGrade;
    let res = grader(rawText, q.shortAnswers || []);

    /* qp_ai_short_grader */
    const trimmedInput = String(rawText || '').trim();
    if (!res.isCorrect && trimmedInput && Array.isArray(q.shortAnswers) && q.shortAnswers.length > 0) {
      const inpEl = document.getElementById('play-short-input');
      const subBtnEl = document.getElementById('play-short-submit');
      const fbEl = document.getElementById('play-short-feedback');
      const prevBtnText = subBtnEl ? subBtnEl.textContent : '';
      if (inpEl) inpEl.disabled = true;
      if (subBtnEl) { subBtnEl.disabled = true; subBtnEl.textContent = '⏳ AI đang chấm...'; }
      if (fbEl) {
        fbEl.classList.remove('hidden', 'bg-emerald-50', 'text-emerald-700', 'bg-rose-50', 'text-rose-700', 'bg-blue-50', 'text-blue-700');
        fbEl.classList.add('bg-violet-50', 'text-violet-700');
        fbEl.textContent = '✨ AI đang phân tích ý câu trả lời của bạn...';
      }

      try {
        if (true) {
          const prompt = `Bạn là giám khảo chấm câu hỏi Trả lời ngắn theo NGỮ NGHĨA.
Câu hỏi: ${q.text || ''}
Đáp án chuẩn (chấp nhận): ${q.shortAnswers.join(' | ')}
Câu trả lời của thí sinh: ${trimmedInput}

Quy tắc chấm:
- Chấm ĐÚNG (isCorrect: true) nếu thí sinh trả lời đúng ý cốt lõi, dùng cách diễn đạt khác nhưng đồng nghĩa, viết tắt phổ biến, viết ngắn gọn nhưng vẫn đủ ý, hoặc chỉ sai lỗi chính tả/thiếu dấu/dư khoảng trắng nhẹ.
- Chấm SAI (isCorrect: false) nếu sai bản chất, trái ngược ý, lạc đề, đoán mò quá chung chung hoặc thiếu từ khóa/số liệu quyết định.
- Trả về DUY NHẤT JSON hợp lệ theo mẫu: {"isCorrect": true, "feedback": "nhận xét ngắn gọn tiếng Việt dưới 15 từ"}`;

          const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(apiKey)}`;
          const resp = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ role: 'user', parts: [{ text: prompt }] }],
              generationConfig: { temperature: 0.1, responseMimeType: 'application/json' }
            })
          });
          if (resp.ok) {
            const url = '/api/ai?model=gemini-3.5-flash-lite';
            let txt = (data && data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts)
              ? data.candidates[0].content.parts.map(p => p.text || '').join('')
              : '';
            txt = txt.replace(/^```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '').trim();
            const parsed = JSON.parse(txt);
            if (parsed && typeof parsed.isCorrect === 'boolean') {
              res = {
                isCorrect: parsed.isCorrect,
                feedback: parsed.feedback ? String(parsed.feedback).trim() : (parsed.isCorrect ? 'Đúng ý!' : '')
              };
            }
          }
        }
      } catch (_) {
        // Neu loi mang/API thi giu nguyen ket qua cham co ban
      } finally {
        if (subBtnEl) subBtnEl.textContent = prevBtnText || 'Trả lời';
      }

      if (!state.game || state.game !== g || g.queue[g.index] !== q) return;
    }

    const isCorrect = Boolean(res.isCorrect);

    let pointsEarned = 0;
    if (isCorrect) {
      const mult = q.extra.pointsMultiplier ?? 1;
      let basePts = 500;
      if (q.hasPerQTimer && q.effectiveSec) {
        basePts += Math.round(500 * Math.max(0, Math.min(1, (g.remainingByIdx[g.index] || 0) / q.effectiveSec)));
      }
      pointsEarned = Math.round(basePts * mult);
    }

    const record = { selectedIdx: -2, userText: String(rawText || ''), isCorrect, isTimeout: false, pointsEarned, elapsedSec, gradeDetail: res };
    g.answers[g.index] = record;

    if (g.settings.showInstantFeedback) {
      if (isCorrect) SoundFX.correct();
      else SoundFX.wrong();
    } else {
      SoundFX.click();
    }

    const stats = computeLiveStats();
    el.hudProgressBar.style.width = `${Math.round((stats.answeredCount / g.queue.length) * 100)}%`;
    if (g.settings.showInstantFeedback) {
      el.hudScoreValue.textContent = stats.score.toLocaleString('vi-VN');
      if (stats.streak >= 2) {
        el.hudStreakBadge.classList.remove('hidden');
        el.hudStreakBadge.classList.add('inline-flex');
        el.hudStreakValue.textContent = `x${stats.streak}`;
      } else {
        el.hudStreakBadge.classList.add('hidden');
        el.hudStreakBadge.classList.remove('inline-flex');
      }
    }
    applyAnswerVisuals(record, true);
    saveGameSnapshot();
  }

  function handleAnswer(selectedIdx) {
    const g = state.game;
    if (!g) return;
    const q = g.queue[g.index];
    if (g.settings.showInstantFeedback && g.answers[g.index] !== null) return;

    clearQuestionTimer();
    clearAutoAdvance();
    el.playTimerWrap.classList.remove('anim-urgent');

    const elapsedSec = (Date.now() - g.questionStartTs) / 1000;
    const chosenOpt = selectedIdx >= 0 ? q.playOptions[selectedIdx] : null;
    const isCorrect = Boolean(chosenOpt && chosenOpt.isCorrect);
    const isTimeout = selectedIdx === -1;

    let pointsEarned = 0;
    if (isCorrect) {
      const mult = q.extra.pointsMultiplier ?? 1;
      let basePts = 500;
      if (q.hasPerQTimer && q.effectiveSec) {
        basePts += Math.round(500 * Math.max(0, Math.min(1, (g.remainingByIdx[g.index] || 0) / q.effectiveSec)));
      }
      pointsEarned = Math.round(basePts * mult);
    }

    const record = { selectedIdx, isCorrect, isTimeout, pointsEarned, elapsedSec };
    g.answers[g.index] = record;

    if (g.settings.showInstantFeedback) {
      if (isCorrect) SoundFX.correct();
      else SoundFX.wrong();
    } else {
      SoundFX.click();
    }

    const stats = computeLiveStats();
    el.hudProgressBar.style.width = `${Math.round((stats.answeredCount / g.queue.length) * 100)}%`;
    if (g.settings.showInstantFeedback) {
      el.hudScoreValue.textContent = stats.score.toLocaleString('vi-VN');
      if (stats.streak >= 2) {
        el.hudStreakBadge.classList.remove('hidden');
        el.hudStreakBadge.classList.add('inline-flex');
        el.hudStreakValue.textContent = `x${stats.streak}`;
      } else {
        el.hudStreakBadge.classList.add('hidden');
        el.hudStreakBadge.classList.remove('inline-flex');
      }
    }
    applyAnswerVisuals(record, true);
    saveGameSnapshot();
  }

  function applyAnswerVisuals(record, triggerAutoAdvance) {
    const g = state.game;
    const q = g.queue[g.index];
    const tiles = el.playOptionsGrid.querySelectorAll('.play-option-tile');
    if (q.questionType === 'short') {
      const inp = document.getElementById('play-short-input');
      const subBtn = document.getElementById('play-short-submit');
      const fb = document.getElementById('play-short-feedback');
      if (inp) {
        if (typeof record.userText === 'string') inp.value = record.userText;
        if (g.settings.showInstantFeedback) inp.disabled = true;
      }
      if (subBtn && g.settings.showInstantFeedback) {
        subBtn.disabled = true;
        subBtn.classList.add('opacity-50', 'cursor-not-allowed');
      }
      if (fb) {
        fb.classList.remove('hidden', 'bg-emerald-50', 'text-emerald-700', 'bg-rose-50', 'text-rose-700', 'bg-blue-50', 'text-blue-700');
        if (g.settings.showInstantFeedback) {
          if (record.isCorrect) {
            fb.classList.add('bg-emerald-50', 'text-emerald-700');
            fb.textContent = '✓ ' + ((record.gradeDetail && record.gradeDetail.feedback) || 'Chính xác!');
          } else {
            fb.classList.add('bg-rose-50', 'text-rose-700');
            const ansText = (q.shortAnswers || []).join(' / ');
            const aiNote = (record.gradeDetail && record.gradeDetail.feedback) ? (' — ' + record.gradeDetail.feedback) : '';
            fb.textContent = record.isTimeout
              ? ('⏱ Đáp án: ' + ansText)
              : ('✕ Đáp án: ' + ansText + aiNote);
          }
        } else {
          fb.classList.add('bg-blue-50', 'text-blue-700');
          fb.textContent = '✓ Đã lưu câu trả lời.';
        }
      }
      if (triggerAutoAdvance && g.settings.autoAdvance) {
        if (g.settings.showInstantFeedback) {
          const baseDelay = Number(g.settings.autoAdvanceDelay) || 0.7;
          const delaySec = record.isCorrect ? baseDelay : +(baseDelay + 0.5).toFixed(2);
          scheduleAutoAdvance(delaySec);
        } else {
          scheduleAutoAdvance(0.4);
        }
      } else if (triggerAutoAdvance) {
        scheduleAutoFinishIfAllDone(g, record);
      }
      return;
    }
    const stats = computeLiveStats();
    const isLastQ = g.index + 1 >= g.queue.length;
    const allAnswered = stats.answeredCount >= g.queue.length;

    if (g.settings.showInstantFeedback) {
      tiles.forEach((tile, idx) => {
        tile.disabled = true;
        tile.classList.remove('tile-correct-pop', 'tile-wrong-shake', 'tile-dimmed', 'tile-picked-silent');
        const opt = q.playOptions[idx];
        const iconEl = tile.querySelector('.opt-status-icon');
        if (opt.isCorrect) {
          tile.classList.add('tile-correct-pop');
          iconEl.classList.remove('hidden');
          iconEl.textContent = '✓';
          iconEl.style.color = '#26890C';
        } else if (idx === record.selectedIdx) {
          tile.classList.add('tile-wrong-shake');
          iconEl.classList.remove('hidden');
          iconEl.textContent = '✕';
          iconEl.style.color = '#E21B3C';
        } else {
          tile.classList.add('tile-dimmed');
        }
      });

      const correctLabels = q.playOptions.filter(o => o.isCorrect).map(o => `${o.displayLetter}. ${o.text}`).join(' | ');
      el.playFeedbackBanner.classList.remove('hidden');
      if (record.isCorrect) {
        el.playFeedbackBanner.style.background = '#26890C';
        el.feedbackIcon.textContent = '✓';
        el.feedbackTitle.textContent = stats.streak >= 3 ? `Tuyệt đỉnh! Chuỗi ${stats.streak} câu đúng 🔥` : 'Chính xác!';
        el.feedbackSubtitle.textContent = `+${record.pointsEarned.toLocaleString('vi-VN')} điểm (${record.elapsedSec.toFixed(1)}s)`;
      } else if (record.isTimeout) {
        el.playFeedbackBanner.style.background = '#D89E00';
        el.feedbackIcon.textContent = '⏱';
        el.feedbackTitle.textContent = 'Hết giờ mất rồi!';
        el.feedbackSubtitle.textContent = `Đáp án đúng: ${correctLabels}`;
      } else {
        el.playFeedbackBanner.style.background = '#E21B3C';
        el.feedbackIcon.textContent = '✕';
        el.feedbackTitle.textContent = 'Chưa chính xác!';
        el.feedbackSubtitle.textContent = `Đáp án đúng là: ${correctLabels}`;
      }

      if (q.extra.explanation && q.extra.explanation.trim()) {
        el.feedbackExplanation.textContent = `💡 Giải thích: ${q.extra.explanation.trim()}`;
        el.feedbackExplanation.classList.remove('hidden');
      } else {
        el.feedbackExplanation.classList.add('hidden');
      }

      el.btnNextQuestion.textContent = (isLastQ && allAnswered) ? 'Xem kết quả 🏆' : 'Câu tiếp theo →';

      if (triggerAutoAdvance && g.settings.autoAdvance) {
        const baseDelay = Number(g.settings.autoAdvanceDelay) || 0.7; const delaySec = record.isCorrect ? baseDelay : +(baseDelay + 0.5).toFixed(2);
        scheduleAutoAdvance(delaySec);
      } else if (triggerAutoAdvance) {
        scheduleAutoFinishIfAllDone(g, record);
      }
    } else {
      tiles.forEach((tile, idx) => {
        tile.disabled = false;
        tile.classList.remove('tile-correct-pop', 'tile-wrong-shake', 'tile-dimmed', 'tile-picked-silent');
        const iconEl = tile.querySelector('.opt-status-icon');
        if (idx === record.selectedIdx) {
          tile.classList.add('tile-picked-silent');
          iconEl.classList.remove('hidden');
          iconEl.textContent = '✓';
          iconEl.style.color = '#46178F';
        } else {
          tile.classList.add('tile-dimmed');
          iconEl.classList.add('hidden');
        }
      });

      const pickedOpt = record.selectedIdx >= 0 ? q.playOptions[record.selectedIdx] : null;
      el.playFeedbackBanner.classList.remove('hidden');
      el.playFeedbackBanner.style.background = '#46178F';
      el.feedbackIcon.textContent = pickedOpt ? pickedOpt.displayLetter : '⏱';
      el.feedbackTitle.textContent = pickedOpt ? `Đã chọn phương án ${pickedOpt.displayLetter}` : 'Hết giờ cho câu này';
      el.feedbackSubtitle.textContent = 'Kết quả và đáp án đúng sẽ hiển thị sau khi bạn nộp bài.';
      el.feedbackExplanation.classList.add('hidden');
      el.btnNextQuestion.textContent = isLastQ ? '🏁 Nộp bài & Xem kết quả' : 'Câu tiếp theo →';
      if (triggerAutoAdvance && g.settings.autoAdvance) scheduleAutoAdvance(0.4); else if (triggerAutoAdvance) scheduleAutoFinishIfAllDone(g, record);
    }
  }

  /* qp_auto_finish_all_answered */
  function scheduleAutoFinishIfAllDone(g, record) {
    if (!g || !Array.isArray(g.queue) || g.queue.length === 0) return;
    const answered = g.answers.filter(Boolean).length;
    if (answered < g.queue.length) return;
    clearAutoAdvance();
    const delaySec = g.settings.showInstantFeedback
      ? (record && record.isCorrect ? 0.9 : 1.3)
      : 0.4;
    state.game.autoAdvanceTimeout = setTimeout(() => {
      clearAutoAdvance();
      hooks.onFinishGame();
    }, Math.round(delaySec * 1000));
  }

  function scheduleAutoAdvance(delaySec) {
    clearAutoAdvance();
    el.autoadvanceBarWrap.classList.remove('hidden');
    el.btnPauseAutoadvance.classList.remove('hidden');
    el.autoadvanceBarFill.style.animation = 'none';
    void el.autoadvanceBarFill.offsetWidth;
    el.autoadvanceBarFill.style.animation = `shrinkWidth ${delaySec}s linear forwards`;
    state.game.autoAdvanceTimeout = setTimeout(() => advanceSequentially(), Math.round(delaySec * 1000));
  }

  function advanceSequentially() {
    const g = state.game;
    if (!g) return;
    clearAutoAdvance();
    if (g.index + 1 < g.queue.length) {
      navigateToQuestion(g.index + 1, true);
    } else {
      const firstUnanswered = g.answers.findIndex(a => a === null);
      if (firstUnanswered !== -1 && g.settings.allowNavigator) {
        showToast('Còn câu chưa làm — mở Danh sách câu để kiểm tra hoặc bấm Nộp bài!', 'info');
        openNavigatorModal();
      } else {
        hooks.onFinishGame();
      }
    }
  }

  function openNavigatorModal() {
    const g = state.game;
    if (!g) return;
    clearAutoAdvance();
    state.navConfirmSubmit = false;
    el.navUnansweredWarn.classList.add('hidden');
    el.navSubmitBtn.innerHTML = `${QP.icons.icon('flag', 15)}<span>Nộp bài</span>`;

    const stats = computeLiveStats();
    /* qp_nav_order_draft */
    const _hasOrderDraft = (i) => {
      const qq = g.queue[i];
      return !!(qq && qq.questionType === 'order' && Array.isArray(qq._draftOrder) && qq._draftOrder.length > 0);
    };
    const _navAnsweredTotal = g.queue.filter((_, i) => g.answers[i] || _hasOrderDraft(i)).length;
    el.navSummaryText.textContent = `${_navAnsweredTotal} / ${g.queue.length} câu`;

    el.navLegendBar.innerHTML = g.settings.showInstantFeedback
      ? `<span class="inline-flex items-center gap-1"><span class="w-3 h-3 rounded bg-emerald-600 inline-block"></span> Đúng</span>
         <span class="inline-flex items-center gap-1"><span class="w-3 h-3 rounded bg-rose-600 inline-block"></span> Sai</span>
         <span class="inline-flex items-center gap-1"><span class="w-3 h-3 rounded bg-amber-500 inline-block"></span> Hết giờ</span>
         <span class="inline-flex items-center gap-1"><span class="w-3 h-3 rounded border border-gray-300 bg-white inline-block"></span> Chưa làm</span>`
      : `<span class="inline-flex items-center gap-1"><span class="w-3 h-3 rounded inline-block" style="background:#46178F;"></span> Đã chọn</span>
         <span class="inline-flex items-center gap-1"><span class="w-3 h-3 rounded border border-gray-300 bg-white inline-block"></span> Chưa làm</span>`;

    const groups = [];
    const groupMap = new Map();
    g.queue.forEach((q, idx) => {
      if (!groupMap.has(q.sectionId)) {
        const grp = { label: q.sectionLabel, title: q.sectionTitle, items: [] };
        groupMap.set(q.sectionId, grp);
        groups.push(grp);
      }
      groupMap.get(q.sectionId).items.push({ q, idx });
    });

    el.navSectionsList.innerHTML = groups.map(grp => `
      <div class="space-y-2.5">
        <div class="text-xs font-extrabold flex items-center justify-between">
          <span><span style="color:#DB2777;">${escapeHtml(grp.label)}</span>${grp.title ? ` • ${escapeHtml(grp.title)}` : ''}</span>
          <span class="text-[var(--muted-foreground,#64748B)]">${grp.items.filter(x => g.answers[x.idx] || _hasOrderDraft(x.idx)).length}/${grp.items.length}</span>
        </div>
        <div class="grid grid-cols-5 gap-2">
          ${grp.items.map(({ q, idx }) => {
            const ans = g.answers[idx];
            const isCurr = idx === g.index;
            let style = 'background:var(--background,#F6F7FB); color:var(--foreground,#111827); border-color:var(--border,#E5E7EB);';
            if (ans) {
              if (g.settings.showInstantFeedback) {
                style = ans.isCorrect
                  ? 'background:#26890C;color:#FFF;border-color:#26890C;'
                  : ans.isTimeout
                    ? 'background:#D89E00;color:#FFF;border-color:#D89E00;'
                    : 'background:#E21B3C;color:#FFF;border-color:#E21B3C;';
              } else {
                style = 'background:#46178F;color:#FFF;border-color:#46178F;';
              }
            } else if (_hasOrderDraft(idx)) {
              style = 'background:#46178F;color:#FFF;border-color:#46178F;';
            }
            const ring = isCurr ? 'box-shadow: 0 0 0 3px #E11D74;' : '';
            return `<button type="button" data-nav-jump="${idx}" class="nav-jump-btn relative h-11 rounded-xl border font-extrabold text-xs flex flex-col items-center justify-center transition hover:scale-105" style="${style}${ring}"><span>${idx + 1}</span>${q.extra.image ? `<span class="opacity-80 mt-0.5">${QP.icons.icon('image', 10)}</span>` : ''}</button>`;
          }).join('')}
        </div>
      </div>`).join('');

    el.navSectionsList.querySelectorAll('.nav-jump-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        SoundFX.click();
        closeNavigatorModal();
        navigateToQuestion(parseInt(btn.dataset.navJump, 10), false);
      });
    });

    el.modalNavigator.classList.remove('hidden');
  }

  function closeNavigatorModal() {
    el.modalNavigator.classList.add('hidden');
    state.navConfirmSubmit = false;
  }

  function getGameSnapshotKey() {
    const uid = (state && state.activeUserId) ? String(state.activeUserId) : 'guest';
    return 'quizpop_game_snap_' + uid;
  }

  function saveGameSnapshot() {
    const key = getGameSnapshotKey();
    const g = state.game;
    if (!key || !g || !Array.isArray(g.queue) || g.queue.length === 0) return;
    try {
      const payload = {
        examId: g.examId || state.currentExamId || null,
        isRetryWrong: Boolean(g.isRetryWrong),
        coveredAllSections: Boolean(g.coveredAllSections),
        startedAt: g.startedAt || Date.now(),
        attemptRecorded: Boolean(g.attemptRecorded),
        attemptStatusText: g.attemptStatusText || '',
        settings: g.settings,
        queue: g.queue.map(q => ({
          ...q,
          extra: { ...(q.extra || {}), image: '' }
        })),
        sectionMetaEntries: Array.from(g.sectionMetaMap.entries()),
        index: g.index,
        answers: g.answers,
        remainingByIdx: g.remainingByIdx,
        examRemainingSec: g.examRemainingSec,
        visitedSections: Array.from(g.visitedSections || []),
        lastSectionId: g.lastSectionId || null,
        reviewFilter: state.reviewFilter || 'all'
      };
      sessionStorage.setItem(key, JSON.stringify(payload));
    } catch (_) {}
  }

  function clearGameSnapshot() {
    const key = getGameSnapshotKey();
    if (!key) return;
    try { sessionStorage.removeItem(key); } catch (_) {}
  }

  function restoreGameSession(targetView) {
    const key = getGameSnapshotKey();
    if (!key) return null;
    try {
      const raw = sessionStorage.getItem(key);
      if (!raw) return null;
      const snap = JSON.parse(raw);
      if (!snap || !Array.isArray(snap.queue) || snap.queue.length === 0) return null;

      if (snap.examId && snap.examId !== state.currentExamId) {
        const found = state.library.find(e => e.id === snap.examId);
        if (found) {
          loadExamIntoWorkspace(found, false);
          el.examTitleInput.value = state.examTitle;
          el.editorTextarea.value = state.rawText;
          state.parsed = parseExamText(state.rawText);
        }
      }

      const hydratedQueue = snap.queue.map(q => ({
        ...q,
        extra: getQExtra(q.qKey)
      }));

      clearAllGameTimers();
      state.game = {
        examId: snap.examId || state.currentExamId || null,
        isRetryWrong: Boolean(snap.isRetryWrong),
        coveredAllSections: Boolean(snap.coveredAllSections),
        startedAt: snap.startedAt || Date.now(),
        attemptRecorded: Boolean(snap.attemptRecorded),
        attemptStatusText: snap.attemptStatusText || '',
        settings: snap.settings || { ...state.examSettings },
        queue: hydratedQueue,
        sectionMetaMap: new Map(Array.isArray(snap.sectionMetaEntries) ? snap.sectionMetaEntries : []),
        index: Math.max(0, Math.min(hydratedQueue.length - 1, Number(snap.index) || 0)),
        answers: Array.isArray(snap.answers) && snap.answers.length === hydratedQueue.length
          ? snap.answers
          : Array(hydratedQueue.length).fill(null),
        remainingByIdx: Array.isArray(snap.remainingByIdx) && snap.remainingByIdx.length === hydratedQueue.length
          ? snap.remainingByIdx
          : hydratedQueue.map(q => q.effectiveSec),
        examRemainingSec: typeof snap.examRemainingSec === 'number' ? snap.examRemainingSec : null,
        questionStartTs: Date.now(),
        timerInterval: null,
        examTimerInterval: null,
        autoAdvanceTimeout: null,
        visitedSections: new Set(Array.isArray(snap.visitedSections) ? snap.visitedSections : []),
        lastSectionId: snap.lastSectionId || null
      };
      state.reviewFilter = snap.reviewFilter || 'all';

      if (targetView === 'results') {
        return 'results';
      }

      if (state.game.settings.timeMode === 'total_exam' && state.game.examRemainingSec > 0) {
        startGlobalExamTimer();
      }

      if (targetView === 'sectionIntro') {
        const currQ = state.game.queue[state.game.index];
        const meta = state.game.sectionMetaMap.get(currQ.sectionId);
        if (meta) {
          el.introPrevRecap.classList.add('hidden');
          el.introSectionLabel.textContent = meta.label;
          el.introSectionTitle.textContent = meta.title || 'Phần trắc nghiệm';
          el.introSectionDesc.textContent = meta.description || '';
          el.introSectionDesc.classList.toggle('hidden', !meta.description);
          el.introSectionCount.textContent = `${meta.total} câu hỏi trong phần này`;
          hooks.onSwitchView('sectionIntro');
          return 'sectionIntro';
        }
      }

      renderPlayQuestion();
      return 'play';
    } catch (_) {
      return null;
    }
  }

  QP.arenaView = {
    configureArenaHooks,
    clearQuestionTimer,
    clearAutoAdvance,
    clearAllGameTimers,
    computeLiveStats,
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
  };
})((window.QuizPop = window.QuizPop || {}));
