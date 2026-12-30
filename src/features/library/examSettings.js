(function (QP) {
  'use strict';

  const { state, persistDraft } = QP.store;
  const { SoundFX } = QP;
  const { el, notifyQuotaError } = QP.dom;
  const { icon } = QP.icons;

  function renderEditorQuickSettingsSummary() {
    const s = state.examSettings;
    const timePill = s.timeMode === 'none'
      ? `${icon('infinity', 13)}<span>Không giới hạn</span>`
      : s.timeMode === 'total_exam'
        ? `${icon('clock', 13)}<span>${s.totalExamMinutes}p</span>`
        : `${icon('clock', 13)}<span>${s.timePerQuestion}s/câu</span>`;

    const badges = [
      timePill,
      s.showInstantFeedback ? `${icon('check', 13)}<span>Hiện đáp án</span>` : `${icon('eyeOff', 13)}<span>Ẩn đáp án</span>`,
      s.autoAdvance ? `${icon('bolt', 13)}<span>Tự chuyển ${s.autoAdvanceDelay}s</span>` : `${icon('hand', 13)}<span>Thủ công</span>`,
      s.allowNavigator ? `${icon('list', 13)}<span>Danh sách câu</span>` : `${icon('lock', 13)}<span>Khóa danh sách</span>`
    ];

    el.editorQuickSettingsSummary.innerHTML = badges
      .map(b => `<span class="px-2 py-1 rounded-lg bg-[var(--card,#FFFFFF)] border border-[var(--border,#E5E7EB)] text-[11px] font-bold inline-flex items-center gap-1">${b}</span>`)
      .join('');
  }

  function refreshAllExamSettingsMounts() {
  /* qp_persist_exam_settings */
  try {
    const _sp = new URLSearchParams(window.location.search);
    const _eid = state.currentExamId || _sp.get('id') || _sp.get('exam') || '';
    if (_eid && state.examSettings) {
      localStorage.setItem('qp_exam_settings_' + _eid, JSON.stringify(state.examSettings));
      if (Array.isArray(state.library)) {
        const _ex = state.library.find(x => String(x.id) === String(_eid));
        if (_ex) _ex.examSettings = { ...state.examSettings };
      }
    }
  } catch (_) {}
    renderEditorQuickSettingsSummary();
    if (!el.modalExamSettings.classList.contains('hidden')) {
      renderExamSettingsInto(el.modalExamSettingsMount);
    }
    if (state.currentView === 'lobby') {
      renderExamSettingsInto(el.lobbySettingsMount);
    }
    const edpMount = document.getElementById('edp-settings-mount');
    if (edpMount) {
      renderExamSettingsInto(edpMount);
    }
  }

  function renderExamSettingsInto(container) {
    const s = state.examSettings;
    container.innerHTML = `
      <div class="space-y-3">
        <h3 class="font-extrabold text-sm flex items-center gap-1.5">${icon('clock', 16)}<span>Thời gian</span></h3>
        <div class="grid grid-cols-3 gap-2">
          <button type="button" data-es-timemode="none" class="es-timemode-btn p-3 rounded-2xl border-2 transition flex flex-col items-center justify-center gap-1.5 text-center">
            ${icon('infinity', 18)}
            <div class="font-extrabold text-xs">Không giới hạn</div>
          </button>
          <button type="button" data-es-timemode="per_question" class="es-timemode-btn p-3 rounded-2xl border-2 transition flex flex-col items-center justify-center gap-1.5 text-center">
            ${icon('bolt', 18)}
            <div class="font-extrabold text-xs">Từng câu (s)</div>
          </button>
          <button type="button" data-es-timemode="total_exam" class="es-timemode-btn p-3 rounded-2xl border-2 transition flex flex-col items-center justify-center gap-1.5 text-center">
            ${icon('clock', 18)}
            <div class="font-extrabold text-xs">Cả đề (phút)</div>
          </button>
        </div>

        ${s.timeMode === 'per_question' ? `
          <div class="p-3 rounded-2xl bg-[var(--background,#F6F7FB)] border border-[var(--border,#E5E7EB)] flex flex-wrap items-center justify-between gap-2.5">
            <div class="flex flex-wrap items-center gap-1.5">
              ${[10, 15, 20, 30, 45, 60].map(sec => `
                <button type="button" data-es-sec="${sec}" class="es-sec-pill px-3 py-1.5 rounded-xl text-xs font-bold border transition" style="${s.timePerQuestion === sec ? 'background:#46178F;color:#FFF;border-color:#46178F;' : 'background:var(--card,#FFFFFF);border-color:var(--border,#E5E7EB);'}">${sec}s</button>
              `).join('')}
            </div>
            <div class="flex items-center gap-1.5">
              <input type="number" min="3" max="3600" value="${s.timePerQuestion}" class="es-custom-sec-input w-20 px-2.5 py-1.5 rounded-xl bg-[var(--card,#FFFFFF)] border border-[var(--border,#E5E7EB)] text-xs sm:text-sm font-extrabold text-center focus:outline-none focus:ring-2 focus:ring-pink-500" />
              <span class="text-xs font-bold">${(document.documentElement.lang === 'zh' ? '秒' : document.documentElement.lang === 'cs' ? 'sekund' : 'giây')}</span>
            </div>
          </div>
        ` : ''}

        ${s.timeMode === 'total_exam' ? `
          <div class="p-3 rounded-2xl bg-[var(--background,#F6F7FB)] border border-[var(--border,#E5E7EB)] flex flex-wrap items-center justify-between gap-2.5">
            <div class="flex flex-wrap items-center gap-1.5">
              ${[5, 10, 15, 30, 45, 60].map(min => `
                <button type="button" data-es-min="${min}" class="es-min-pill px-3 py-1.5 rounded-xl text-xs font-bold border transition" style="${s.totalExamMinutes === min ? 'background:#46178F;color:#FFF;border-color:#46178F;' : 'background:var(--card,#FFFFFF);border-color:var(--border,#E5E7EB);'}">${min}p</button>
              `).join('')}
            </div>
            <div class="flex items-center gap-1.5">
              <input type="number" min="1" max="300" value="${s.totalExamMinutes}" class="es-custom-min-input w-20 px-2.5 py-1.5 rounded-xl bg-[var(--card,#FFFFFF)] border border-[var(--border,#E5E7EB)] text-xs sm:text-sm font-extrabold text-center focus:outline-none focus:ring-2 focus:ring-pink-500" />
              <span class="text-xs font-bold">${(document.documentElement.lang === 'zh' ? '分钟' : document.documentElement.lang === 'cs' ? 'minut' : 'phút')}</span>
            </div>
          </div>
        ` : ''}
      </div>

      <div class="space-y-2.5 pt-2 border-t border-[var(--border,#E5E7EB)]">
        <div class="p-3 rounded-2xl bg-[var(--background,#F6F7FB)] border border-[var(--border,#E5E7EB)] flex items-center justify-between gap-3">
          <div class="font-extrabold text-xs sm:text-sm flex items-center gap-2">${icon('check', 15)}<span>Hiện kết quả ngay</span></div>
          <button type="button" data-es-toggle="showInstantFeedback" role="switch" aria-checked="${s.showInstantFeedback}" class="es-toggle-btn toggle-track ${s.showInstantFeedback ? 'on' : ''}"><span class="toggle-knob"></span></button>
        </div>

        <!-- qp_setting_result_at_end -->
        <div class="p-3 rounded-2xl bg-[var(--background,#F6F7FB)] border border-[var(--border,#E5E7EB)] flex items-center justify-between gap-3">
          <div>
            <div class="font-extrabold text-xs sm:text-sm flex items-center gap-2">${icon('eyeOff', 15)}<span>Chế độ bài thi</span></div>
            <div class="text-[11px] font-medium text-[var(--muted-foreground,#64748B)] mt-0.5">Ẩn đúng/sai từng câu, chỉ chấm điểm sau khi hoàn thành toàn bộ bài</div>
          </div>
          <button type="button" data-es-toggle="showResultAtEnd" role="switch" aria-checked="${!s.showInstantFeedback}" class="es-toggle-btn toggle-track ${!s.showInstantFeedback ? 'on' : ''}"><span class="toggle-knob"></span></button>
        </div>

        <div class="p-3 rounded-2xl bg-[var(--background,#F6F7FB)] border border-[var(--border,#E5E7EB)] space-y-2.5">
          <div class="flex items-center justify-between gap-3">
            <div class="font-extrabold text-xs sm:text-sm flex items-center gap-2">${icon('bolt', 15)}<span>Tự chuyển câu</span></div>
            <button type="button" data-es-toggle="autoAdvance" role="switch" aria-checked="${s.autoAdvance}" class="es-toggle-btn toggle-track ${s.autoAdvance ? 'on' : ''}"><span class="toggle-knob"></span></button>
          </div>
          ${s.autoAdvance ? `
            <div class="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[var(--border,#E5E7EB)]">
              ${[0.5, 0.7, 1.2, 1.8, 2.5, 3.5].map(sec => `
                <button type="button" data-es-delay="${sec}" class="es-delay-pill px-2.5 py-1 rounded-lg text-xs font-bold border transition" style="${s.autoAdvanceDelay === sec ? 'background:#E11D74;color:#FFF;border-color:#E11D74;' : 'background:var(--card,#FFFFFF);border-color:var(--border,#E5E7EB);'}">${sec}s</button>
              `).join('')}
            </div>
          ` : ''}
        </div>

        <div class="p-3 rounded-2xl bg-[var(--background,#F6F7FB)] border border-[var(--border,#E5E7EB)] flex items-center justify-between gap-3">
          <div class="font-extrabold text-xs sm:text-sm flex items-center gap-2">${icon('list', 15)}<span>Mở danh sách câu</span></div>
          <button type="button" data-es-toggle="allowNavigator" role="switch" aria-checked="${s.allowNavigator}" class="es-toggle-btn toggle-track ${s.allowNavigator ? 'on' : ''}"><span class="toggle-knob"></span></button>
        </div>
      </div>

      <div class="space-y-2.5 pt-2 border-t border-[var(--border,#E5E7EB)]">
        <h3 class="font-extrabold text-sm flex items-center gap-1.5">${icon('shuffle', 15)}<span>Xáo trộn</span></h3>
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <label class="p-3 rounded-xl bg-[var(--background,#F6F7FB)] border border-[var(--border,#E5E7EB)] flex items-center gap-2 cursor-pointer text-xs font-bold">
            <input type="checkbox" data-es-check="shuffleQuestions" ${s.shuffleQuestions ? 'checked' : ''} class="es-check-input w-4 h-4 accent-pink-600 rounded" />
            <span>Trộn câu hỏi</span>
          </label>
          <label class="p-3 rounded-xl bg-[var(--background,#F6F7FB)] border border-[var(--border,#E5E7EB)] flex items-center gap-2 cursor-pointer text-xs font-bold">
            <input type="checkbox" data-es-check="shuffleOptions" ${s.shuffleOptions ? 'checked' : ''} class="es-check-input w-4 h-4 accent-pink-600 rounded" />
            <span>Trộn A-B-C-D</span>
          </label>
          <label class="p-3 rounded-xl bg-[var(--background,#F6F7FB)] border border-[var(--border,#E5E7EB)] flex items-center gap-2 cursor-pointer text-xs font-bold">
            <input type="checkbox" data-es-check="showSectionIntros" ${s.showSectionIntros ? 'checked' : ''} class="es-check-input w-4 h-4 accent-pink-600 rounded" />
            <span>Bảng chuyển phần</span>
          </label>
        </div>
      </div>
    `;

    container.querySelectorAll('.es-timemode-btn').forEach(btn => {
      const active = btn.dataset.esTimemode === s.timeMode;
      btn.style.borderColor = active ? '#46178F' : 'var(--border, #E5E7EB)';
      btn.style.background = active ? 'rgba(70,23,143,0.08)' : 'var(--background, #F6F7FB)';
      btn.style.color = active ? '#46178F' : '';
      btn.addEventListener('click', () => {
        state.examSettings.timeMode = btn.dataset.esTimemode;
        persistDraft(notifyQuotaError);
        SoundFX.click();
        refreshAllExamSettingsMounts();
      });
    });

    container.querySelectorAll('.es-sec-pill').forEach(btn => {
      btn.addEventListener('click', () => {
        state.examSettings.timePerQuestion = parseInt(btn.dataset.esSec, 10);
        persistDraft(notifyQuotaError);
        SoundFX.click();
        refreshAllExamSettingsMounts();
      });
    });

    const customSecInput = container.querySelector('.es-custom-sec-input');
    if (customSecInput) {
      customSecInput.addEventListener('change', () => {
        state.examSettings.timePerQuestion = Math.max(3, Math.min(3600, parseInt(customSecInput.value, 10) || 20));
        persistDraft(notifyQuotaError);
        refreshAllExamSettingsMounts();
      });
    }

    container.querySelectorAll('.es-min-pill').forEach(btn => {
      btn.addEventListener('click', () => {
        state.examSettings.totalExamMinutes = parseInt(btn.dataset.esMin, 10);
        persistDraft(notifyQuotaError);
        SoundFX.click();
        refreshAllExamSettingsMounts();
      });
    });

    const customMinInput = container.querySelector('.es-custom-min-input');
    if (customMinInput) {
      customMinInput.addEventListener('change', () => {
        state.examSettings.totalExamMinutes = Math.max(1, Math.min(300, parseInt(customMinInput.value, 10) || 15));
        persistDraft(notifyQuotaError);
        refreshAllExamSettingsMounts();
      });
    }

    container.querySelectorAll('.es-toggle-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const k = btn.dataset.esToggle;
        if (k === 'showResultAtEnd') {
          state.examSettings.showInstantFeedback = !state.examSettings.showInstantFeedback;
        } else {
          state.examSettings[k] = !state.examSettings[k];
        }
        persistDraft(notifyQuotaError);
        SoundFX.click();
        refreshAllExamSettingsMounts();
      });
    });

    container.querySelectorAll('.es-delay-pill').forEach(btn => {
      btn.addEventListener('click', () => {
        state.examSettings.autoAdvanceDelay = parseFloat(btn.dataset.esDelay);
        persistDraft(notifyQuotaError);
        SoundFX.click();
        refreshAllExamSettingsMounts();
      });
    });

    container.querySelectorAll('.es-check-input').forEach(inp => {
      inp.addEventListener('change', () => {
        state.examSettings[inp.dataset.esCheck] = inp.checked;
        persistDraft(notifyQuotaError);
        renderEditorQuickSettingsSummary();
      });
    });
  }

  QP.examSettings = {
    renderEditorQuickSettingsSummary,
    refreshAllExamSettingsMounts,
    renderExamSettingsInto
  };
})((window.QuizPop = window.QuizPop || {}));