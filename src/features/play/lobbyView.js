(function (QP) {
  'use strict';

  const { state, getQExtra } = QP.store;
  const { parseExamText } = QP.parser;
  const { escapeHtml } = QP.media;
  const { SoundFX } = QP;
  const { el } = QP.dom;
  const { icon } = QP.icons;
  const { renderExamSettingsInto } = QP.examSettings;

  function renderLobby() {
    const parsed = state.parsed || parseExamText(state.rawText);
    const playableSections = parsed.sections.filter(s => s.questions.some(q => q.isValid));

    el.lobbyExamTitle.textContent = state.examTitle.trim() || 'Chưa đặt tên';
    el.lobbyExamMeta.textContent = `${playableSections.length} phần • ${parsed.validCount} câu`;

    const validIds = new Set(playableSections.map(s => s.id));
    const kept = [...state.selectedSectionIds].filter(id => validIds.has(id));
    state.selectedSectionIds = kept.length === 0 ? new Set(playableSections.map(s => s.id)) : new Set(kept);

    if (playableSections.length === 0) {
      el.lobbySectionPills.innerHTML = `<div class="col-span-full p-5 rounded-2xl border border-dashed border-[var(--border,#E5E7EB)] text-center text-sm text-[var(--muted-foreground,#64748B)]">Chưa có câu hỏi hợp lệ</div>`;
    } else {
      el.lobbySectionPills.innerHTML = playableSections.map(sec => {
        const count = sec.questions.filter(q => q.isValid).length;
        const imgCount = sec.questions.filter(q => q.isValid && getQExtra(q.qKey).image).length;
        const checked = state.selectedSectionIds.has(sec.id);
        return `
          <button type="button" data-sec-id="${sec.id}" class="lobby-sec-btn text-left p-3.5 rounded-2xl border-2 transition-all flex items-center justify-between gap-3" style="${checked ? 'border-color:#E11D74; background: rgba(236,72,153,0.08);' : 'border-color: var(--border, #E5E7EB); background: var(--background, #F6F7FB);'}">
            <div class="min-w-0">
              <div class="text-xs font-black uppercase" style="color:#DB2777;">${escapeHtml(sec.label)}</div>
              <div class="font-bold text-sm truncate">${escapeHtml(sec.title || 'Trắc nghiệm')}</div>
              <div class="text-xs text-[var(--muted-foreground,#64748B)] mt-0.5 inline-flex items-center gap-1.5"><span>${count} câu</span>${imgCount > 0 ? `<span>•</span><span class="inline-flex items-center gap-0.5">${icon('image', 12)}<span>${imgCount}</span></span>` : ''}</div>
            </div>
            <div class="w-6 h-6 rounded-full flex items-center justify-center shrink-0" style="${checked ? 'background:#E11D74; color:#FFF;' : 'border:2px solid var(--border, #E5E7EB); color:transparent;'}">${icon('check', 13)}</div>
          </button>`;
      }).join('');

      el.lobbySectionPills.querySelectorAll('.lobby-sec-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          const id = btn.dataset.secId;
          if (state.selectedSectionIds.has(id)) {
            if (state.selectedSectionIds.size > 1) state.selectedSectionIds.delete(id);
          } else {
            state.selectedSectionIds.add(id);
          }
          SoundFX.click();
          renderLobby();
        });
      });
    }

    renderExamSettingsInto(el.lobbySettingsMount);

    const selectedQs = playableSections
      .filter(s => state.selectedSectionIds.has(s.id))
      .reduce((acc, s) => acc + s.questions.filter(q => q.isValid).length, 0);

    el.lobbySelectedSummary.textContent = selectedQs > 0
      ? `${selectedQs} câu • ${state.selectedSectionIds.size} phần`
      : '0 câu';
    el.btnLaunchQuiz.disabled = selectedQs === 0;
    el.btnLaunchQuiz.classList.toggle('opacity-50', selectedQs === 0);
  }

  QP.lobbyView = { renderLobby };
})((window.QuizPop = window.QuizPop || {}));