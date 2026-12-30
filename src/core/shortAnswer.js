(function (QP) {
  'use strict';

  function normalizeText(str) {
    return String(str || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/[^a-z0-9\u4e00-\u9fff\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function levenshtein(a, b) {
    if (a === b) return 0;
    const m = a.length, n = b.length;
    if (!m) return n;
    if (!n) return m;
    let prev = Array.from({ length: n + 1 }, (_, j) => j);
    for (let i = 1; i <= m; i++) {
      const curr = [i];
      for (let j = 1; j <= n; j++) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      }
      prev = curr;
    }
    return prev[n];
  }

  function grade(userText, acceptedAnswers) {
    const list = (Array.isArray(acceptedAnswers) ? acceptedAnswers : [acceptedAnswers])
      .map(s => String(s || '').trim())
      .filter(Boolean);
    const normUser = normalizeText(userText);
    if (!normUser) {
      return { isCorrect: false, matchType: 'empty', matchedAnswer: list[0] || '', feedback: 'Chưa nhập câu trả lời' };
    }

    for (const ans of list) {
      const normAns = normalizeText(ans);
      if (!normAns) continue;
      if (normUser === normAns) {
        return { isCorrect: true, matchType: 'exact', matchedAnswer: ans, feedback: 'Chính xác!' };
      }
      const maxLen = Math.max(normUser.length, normAns.length);
      if (maxLen >= 4) {
        const dist = levenshtein(normUser, normAns);
        const allowed = maxLen >= 8 ? Math.max(2, Math.floor(maxLen * 0.2)) : 1;
        if (dist <= allowed) {
          return { isCorrect: true, matchType: 'fuzzy', matchedAnswer: ans, feedback: 'Chính xác (chấp nhận sai chính tả nhẹ)!' };
        }
      }
    }

    return {
      isCorrect: false,
      matchType: 'wrong',
      matchedAnswer: list[0] || '',
      feedback: list.length ? ('Đáp án đúng: ' + list.join(' / ')) : 'Chưa chính xác'
    };
  }

  QP.shortAnswer = { normalizeText, levenshtein, grade };
})(window.QuizPop = window.QuizPop || {});