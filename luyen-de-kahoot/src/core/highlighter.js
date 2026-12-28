(function (QP) {
  'use strict';

  const { escapeHtml } = QP.media;

  function highlightOptionSegments(line) {
    const startOpt = line.match(/^(\s*)(\*?\s*([A-Ha-h])\s*[\.\)])([\s\S]*)$/);
    if (!startOpt) return null;

    const lead = startOpt[1];
    const firstCmd = startOpt[2];
    const firstLetterCode = startOpt[3].toUpperCase().charCodeAt(0);
    const rest = startOpt[4];

    let out = `${escapeHtml(lead)}<span class="${firstCmd.trim().startsWith('*') ? 'tok-correct' : 'tok-option'}">${escapeHtml(firstCmd)}</span>`;

    const inlineRegex = /(\s+)(\*?\s*([A-Ha-h])\s*[\.\)])(?=\s|$)/g;
    let lastIdx = 0;
    let expectedCode = firstLetterCode + 1;
    let m;
    while ((m = inlineRegex.exec(rest)) !== null) {
      const code = m[3].toUpperCase().charCodeAt(0);
      if (code !== expectedCode) continue;
      out += `<span class="tok-content">${escapeHtml(rest.slice(lastIdx, m.index + m[1].length))}</span>`;
      out += `<span class="${m[2].trim().startsWith('*') ? 'tok-correct' : 'tok-option'}">${escapeHtml(m[2])}</span>`;
      lastIdx = m.index + m[1].length + m[2].length;
      expectedCode = code + 1;
    }
    if (lastIdx < rest.length) {
      out += `<span class="tok-content">${escapeHtml(rest.slice(lastIdx))}</span>`;
    }
    return out;
  }

  function highlightLine(line) {
    if (!line) return '&#8203;';

    const secMatch = line.match(/^(\s*)((?:phần|part)\s+(?:[ivxlcdm]+|\d+)(?:\s*[\.:\-–—])?)([\s\S]*)$/i);
    if (secMatch) {
      return `${escapeHtml(secMatch[1])}<span class="tok-section">${escapeHtml(secMatch[2])}</span><span class="tok-content">${escapeHtml(secMatch[3])}</span>`;
    }

    const qMatch = line.match(/^(\s*)((?:câu|bài)\s*\d+\s*[\.:\)]?)([\s\S]*)$/i);
    if (qMatch) {
      return `${escapeHtml(qMatch[1])}<span class="tok-question">${escapeHtml(qMatch[2])}</span><span class="tok-content">${escapeHtml(qMatch[3])}</span>`;
    }

    const optHtml = highlightOptionSegments(line);
    if (optHtml !== null) return optHtml;

    return `<span class="tok-content">${escapeHtml(line)}</span>`;
  }

  function renderNumberedHighlightedHtml(rawText) {
    const lines = (rawText || '').replace(/\r\n?/g, '\n').split('\n');
    return {
      lineCount: lines.length,
      html: lines
        .map((line, idx) => `<div class="ed-row"><span class="ed-ln">${idx + 1}</span><span class="ed-code">${highlightLine(line)}</span></div>`)
        .join('')
    };
  }

  QP.highlighter = {
    highlightLine,
    renderNumberedHighlightedHtml
  };
})((window.QuizPop = window.QuizPop || {}));
