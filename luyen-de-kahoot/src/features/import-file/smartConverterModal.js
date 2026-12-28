(function (QP) {
  'use strict';

  const { SoundFX } = QP;
  const { el, showToast } = QP.dom;

  const MAGIC_SVG = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 4V2"/><path d="M15 16v-2"/><path d="M8 9h2"/><path d="M20 9h2"/><path d="M17.8 11.8 19 13"/><path d="M15 9h.01"/><path d="M17.8 6.2 19 5"/><path d="m3 21 9-9"/><path d="M12.2 6.2 11 5"/></svg>';

  function ensureModal() {
    let modal = document.getElementById('modal-smart-convert');
    if (modal) return modal;

    modal = document.createElement('div');
    modal.id = 'modal-smart-convert';
    modal.className = 'hidden fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5';
    modal.innerHTML = `
      <div class="w-full max-w-5xl max-h-[90vh] rounded-2xl bg-white border border-[#F5DCE7] flex flex-col overflow-hidden">
        <div class="px-5 py-3.5 border-b border-[#F5DCE7] flex items-center justify-between gap-3 shrink-0" style="background:linear-gradient(90deg,#FFF3F8 0%,#FFF9FC 100%);">
          <div class="flex items-center gap-2 font-bold text-base" style="color:#C93B76;">
            ${MAGIC_SVG}
            <span>Convert đề thông minh</span>
          </div>
          <button id="btn-close-smart-convert" type="button" class="w-8 h-8 rounded-lg border border-[#F5DCE7] bg-white text-[#8A6B80] hover:text-[#C93B76] hover:bg-[#FFF0F6] flex items-center justify-center transition">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>
        </div>

        <div class="p-4 sm:p-5 flex-1 min-h-0 overflow-y-auto space-y-3.5">
          <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div class="flex flex-col space-y-1.5">
              <div class="flex items-center justify-between gap-2">
                <label for="sc-raw-input" class="text-xs font-bold text-[#3A2436]">1. Dán văn bản đề thô (bất kỳ định dạng nào)</label>
                <div class="flex items-center gap-1.5">
                  <button id="btn-sc-paste" type="button" class="h-7 px-2.5 rounded-lg border border-[#F5DCE7] bg-[#FFF8FB] text-[#C93B76] hover:bg-[#FCE3EF] text-xs font-bold transition">Dán từ Clipboard</button>
                  <button id="btn-sc-clear" type="button" class="h-7 px-2.5 rounded-lg border border-[#F5DCE7] bg-white text-[#8A6B80] hover:text-[#C93B76] text-xs font-bold transition">Xóa</button>
                </div>
              </div>
              <textarea id="sc-raw-input" rows="13" spellcheck="false" placeholder="Dán đề từ Word, PDF, ChatGPT, đề tiếng Trung/Anh/Việt...
Hỗ trợ:
• Câu 1:, 1., 1), (1), Q1...
• Đáp án nằm ngang A. ... B. ... C. ... D. ...
• Đáp án đúng kiểu *A, **A**, A. ... (Đúng), Đáp án: B, hoặc bảng ĐÁP ÁN ở cuối bài
• Câu Đúng/Sai dạng (Đúng)/(Sai)/(对)/(错)/(√)/(×)" class="w-full rounded-xl border border-[#F5DCE7] bg-[#FFFBFD] p-3 text-xs sm:text-sm text-[#3A2436] font-mono leading-relaxed focus:outline-none focus:border-[#C93B76] resize-none"></textarea>
            </div>

            <div class="flex flex-col space-y-1.5">
              <div class="flex items-center justify-between gap-2">
                <label for="sc-converted-output" class="text-xs font-bold text-[#3A2436]">2. Kết quả đã chuẩn hóa (có thể sửa thêm)</label>
                <span id="sc-stats-pill" class="text-xs font-bold px-2.5 py-0.5 rounded-full" style="background:rgba(201,59,118,0.10);color:#C93B76;">Chưa có dữ liệu</span>
              </div>
              <textarea id="sc-converted-output" rows="13" spellcheck="false" placeholder="Nội dung chuẩn hóa sẽ hiện tự động tại đây..." class="w-full rounded-xl border border-[#F5DCE7] bg-[#FFF8FB] p-3 text-xs sm:text-sm text-[#3A2436] font-mono leading-relaxed focus:outline-none focus:border-[#C93B76] resize-none"></textarea>
            </div>
          </div>

          <div class="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-[#F5DCE7]">
            <div class="flex flex-wrap items-center gap-4 text-xs font-semibold text-[#3A2436]">
              <label class="inline-flex items-center gap-2 cursor-pointer select-none">
                <input id="sc-opt-renumber" type="checkbox" class="accent-[#C93B76] w-4 h-4 rounded" />
                <span>Đánh số lại từ Câu 1</span>
              </label>
              <label class="inline-flex items-center gap-2 cursor-pointer select-none">
                <input id="sc-opt-append" type="checkbox" class="accent-[#C93B76] w-4 h-4 rounded" />
                <span>Nối tiếp vào đề hiện tại (không ghi đè)</span>
              </label>
            </div>

            <div class="flex items-center gap-2">
              <button id="btn-sc-cancel" type="button" class="h-9 px-4 rounded-xl border border-[#F5DCE7] bg-white text-[#3A2436] hover:bg-[#FFF0F6] font-bold text-xs transition">Hủy</button>
              <button id="btn-sc-apply" type="button" class="btn-kahoot-primary h-9 px-4 rounded-xl font-bold text-xs inline-flex items-center gap-1.5">
                ${MAGIC_SVG}
                <span>Nhập vào trình soạn</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    `;

    document.body.appendChild(modal);

    const rawInp = modal.querySelector('#sc-raw-input');
    const outInp = modal.querySelector('#sc-converted-output');
    const statsPill = modal.querySelector('#sc-stats-pill');
    const renumChk = modal.querySelector('#sc-opt-renumber');
    const appendChk = modal.querySelector('#sc-opt-append');

    function runConvert() {
      const val = rawInp.value;
      if (!val.trim()) {
        outInp.value = '';
        statsPill.textContent = 'Chưa có dữ liệu';
        return;
      }
      const res = QP.smartConverter.convertRawExamText(val, {
        renumberQuestions: renumChk.checked
      });
      outInp.value = res.text;
      const st = res.stats;
      const parts = [
        `${st.sections} phần`,
        `${st.totalQuestions} câu`,
        `${st.readyQuestions} hợp lệ`
      ];
      if (st.missingAnswerCount > 0) parts.push(`${st.missingAnswerCount} thiếu *`);
      if (st.usedAnswerKey) parts.push('đã ghép bảng đáp án');
      statsPill.textContent = parts.join(' • ');
    }

    const close = () => modal.classList.add('hidden');
    modal.querySelector('#btn-close-smart-convert').addEventListener('click', () => { SoundFX.click(); close(); });
    modal.querySelector('#btn-sc-cancel').addEventListener('click', () => { SoundFX.click(); close(); });
    modal.addEventListener('click', (e) => { if (e.target === modal) close(); });

    rawInp.addEventListener('input', runConvert);
    renumChk.addEventListener('change', runConvert);

    modal.querySelector('#btn-sc-clear').addEventListener('click', () => {
      SoundFX.click();
      rawInp.value = '';
      runConvert();
      rawInp.focus();
    });

    modal.querySelector('#btn-sc-paste').addEventListener('click', async () => {
      SoundFX.click();
      try {
        const clip = await navigator.clipboard.readText();
        if (clip) {
          rawInp.value = clip;
          runConvert();
        } else if (typeof showToast === 'function') {
          showToast('Clipboard đang trống', 'info');
        }
      } catch {
        rawInp.focus();
        if (typeof showToast === 'function') showToast('Hãy bấm Ctrl+V trực tiếp vào ô bên trái', 'info');
      }
    });

    modal.querySelector('#btn-sc-apply').addEventListener('click', () => {
      const converted = outInp.value.trim();
      if (!converted) {
        if (typeof showToast === 'function') showToast('Chưa có nội dung để nhập', 'error');
        return;
      }
      SoundFX.click();
      if (el.editorTextarea) {
        if (appendChk.checked && el.editorTextarea.value.trim()) {
          el.editorTextarea.value = el.editorTextarea.value.trimEnd() + '\n\n' + converted;
        } else {
          el.editorTextarea.value = converted;
        }
        el.editorTextarea.dispatchEvent(new Event('input', { bubbles: true }));
        if (QP.editorView) {
          QP.editorView.syncEditorBackdrop();
          QP.editorView.updateParsedPreview(false);
        }
      }
      close();
      if (typeof showToast === 'function') showToast('Đã convert và nhập đề vào trình soạn!', 'success');
    });

    modal._runConvert = runConvert;
    return modal;
  }

  function openSmartConvertModal() {
    const modal = ensureModal();
    const appendChk = modal.querySelector('#sc-opt-append');
    if (appendChk && el.editorTextarea) {
      appendChk.checked = Boolean(el.editorTextarea.value.trim());
    }
    modal.classList.remove('hidden');
    setTimeout(() => {
      const inp = modal.querySelector('#sc-raw-input');
      if (inp) inp.focus();
    }, 40);
  }

  function injectSmartConvertButton() {
    const tfBtn = document.getElementById('btn-insert-tf') || document.getElementById('btn-insert-question');
    if (tfBtn && tfBtn.parentElement && !document.getElementById('btn-open-smart-convert')) {
      const btn = document.createElement('button');
      btn.id = 'btn-open-smart-convert';
      btn.type = 'button';
      btn.title = 'Dán văn bản bất kỳ để tự động chuyển sang đúng form';
      btn.className = 'h-8 px-2.5 rounded-lg font-bold text-xs transition inline-flex items-center gap-1';
      btn.innerHTML = `${MAGIC_SVG}<span>Convert thông minh</span>`;
      btn.addEventListener('click', () => {
        SoundFX.click();
        openSmartConvertModal();
      });
      tfBtn.insertAdjacentElement('afterend', btn);
    }
  }

  injectSmartConvertButton();
  const obs = new MutationObserver(() => injectSmartConvertButton());
  obs.observe(document.body, { childList: true, subtree: true });

  function bindAutoPasteConvert() {
    const ta = document.getElementById('editor-textarea');
    if (!ta || ta.dataset.autoPasteBound) return;
    ta.dataset.autoPasteBound = '1';

    ta.addEventListener('paste', (e) => {
      if (!QP.smartConverter || !QP.parser) return;
      const pasted = e.clipboardData ? e.clipboardData.getData('text/plain') : '';
      if (!pasted || !pasted.trim()) return;

      const strictRes = QP.parser.parseExamText(pasted, true);
      const needsConvert =
        strictRes.allQuestions.length === 0 ||
        strictRes.validCount === 0 ||
        strictRes.warnings.length > 0;

      if (!needsConvert) return;

      const converted = QP.smartConverter.convertRawExamText(pasted);
      if (!converted || !converted.text || !converted.text.trim()) return;

      const smartRes = QP.parser.parseExamText(converted.text, true);
      const isBetter =
        smartRes.validCount > strictRes.validCount ||
        (smartRes.validCount === strictRes.validCount &&
          smartRes.validCount > 0 &&
          smartRes.warnings.length < strictRes.warnings.length);

      if (!isBetter) return;

      e.preventDefault();
      const start = ta.selectionStart;
      const end = ta.selectionEnd;
      const val = ta.value;
      const prefix = (start > 0 && val[start - 1] !== '\n') ? '\n\n' : '';
      const insertion = prefix + converted.text;

      ta.value = val.slice(0, start) + insertion + val.slice(end);
      const nextPos = start + insertion.length;
      ta.setSelectionRange(nextPos, nextPos);
      ta.dispatchEvent(new Event('input', { bubbles: true }));

      if (QP.editorView) {
        QP.editorView.syncEditorBackdrop();
        QP.editorView.updateParsedPreview(false);
      }
      if (typeof showToast === 'function') {
        showToast(`Đã tự động chuẩn hóa ${smartRes.validCount} câu hỏi`, 'success');
      }
    });
  }

  bindAutoPasteConvert();

  QP.smartConverterModal = {
    openSmartConvertModal
  };
})((window.QuizPop = window.QuizPop || {}));