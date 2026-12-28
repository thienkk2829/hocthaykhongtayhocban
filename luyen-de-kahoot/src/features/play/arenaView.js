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
    if (settings.shuffleOptions && !extra.lockOptionOrder) opts = shuffleArray(opts);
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
    const settings = { ...state.examSettings };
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
      if (triggerAutoAdvance && g.settings.autoAdvance) scheduleAutoAdvance(0.4);
    }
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
    el.navSummaryText.textContent = `${stats.answeredCount} / ${g.queue.length} câu`;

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
          <span class="text-[var(--muted-foreground,#64748B)]">${grp.items.filter(x => g.answers[x.idx]).length}/${grp.items.length}</span>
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
