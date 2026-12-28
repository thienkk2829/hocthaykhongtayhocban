(function (QP) {
  'use strict';

  const DICT = {
    vi: {
      // Rank tiers
      tier_iron: 'Sắt', tier_bronze: 'Đồng', tier_silver: 'Bạc', tier_gold: 'Vàng',
      tier_platinum: 'Bạch Kim', tier_diamond: 'Kim Cương', tier_ascendant: 'Siêu Việt',
      tier_immortal: 'Bất Tử', tier_radiant: 'Radiant',

      // Gamification
      streak_unit: '{n} ngày', streak_label: 'Chuỗi', practice_time: 'Giờ luyện',
      achievements: 'Thành tích', rank_banner_tip: 'Bấm để xem lộ trình Rank & Thành tích',
      rank_up: 'THĂNG HẠNG', continue_btn: 'Tiếp tục',
      gami_modal_title: 'Thành tích & Xếp hạng',
      total_rp_note: 'Tổng điểm: <strong>{rp} RP</strong> • Không trừ điểm khi luyện',
      max_rank: 'Hạng tối đa', rp_to_next: 'Còn {n} RP lên bậc tiếp',
      rp_formula: '+5 RP / phút luyện • +30–70 RP / bài hoàn thành • +25 RP thưởng chuỗi mỗi ngày',
      cur_streak: 'Chuỗi hiện tại', best_streak: 'Kỷ lục chuỗi',
      total_practice: 'Tổng giờ luyện', completed: 'Đã hoàn thành',
      quizzes_unit: '{n} bài', rank_roadmap: 'Lộ trình huy hiệu (Sắt → Radiant)',
      quiz_done_reason: 'Hoàn thành bài luyện',
      streak_bonus_toast: ' • Chuỗi {n} ngày (+{rp} RP)',
      settings_title: 'Cài đặt',

      // Achievements
      ach_first_t: 'Khởi động',       ach_first_d: 'Hoàn thành bài luyện đầu tiên',
      ach_s3_t: 'Giữ lửa 3 ngày',     ach_s3_d: 'Đạt chuỗi luyện 3 ngày liên tiếp',
      ach_s7_t: 'Bền bỉ 7 ngày',      ach_s7_d: 'Đạt chuỗi luyện 7 ngày liên tiếp',
      ach_h1_t: 'Chăm chỉ 1 giờ',     ach_h1_d: 'Tích lũy 1 giờ luyện đề',
      ach_h5_t: 'Học giả 5 giờ',      ach_h5_d: 'Tích lũy 5 giờ luyện đề',
      ach_perf_t: 'Tuyệt đối 100%',   ach_perf_d: 'Đạt 100% chính xác 1 bài',
      ach_gold_t: 'Đạt hạng Vàng',    ach_gold_d: 'Chạm mốc Vàng I (900 RP)',
      ach_dia_t: 'Đạt Kim Cương',     ach_dia_d: 'Chạm mốc Kim Cương I (1500 RP)',
      ach_rad_t: 'Đỉnh cao Radiant',  ach_rad_d: 'Chạm mốc Radiant (2400 RP)',

      // Time
      dur_hm: '{h} giờ {m} phút', dur_ms: '{m} phút {s} giây', dur_s: '{s} giây',
      just_opened: 'Vừa mở', opened_s: 'Mở {n} giây trước', opened_m: 'Mở {n} phút trước',
      opened_h: 'Mở {n} giờ trước', opened_d: 'Mở {n} ngày trước',

      // Search & Exam Detail
      untitled_exam: 'Bộ đề chưa đặt tên',
      clear: 'Xóa', detail: 'Chi tiết', edit: 'Sửa', compose: 'Soạn', play: 'Luyện', play_exam: 'Luyện đề',
      search_empty: 'Không tìm thấy bộ đề phù hợp với "<strong>{q}</strong>"',
      sec_q_meta: '{sec} phần • {q} câu',
      sec_q_att_meta: '{sec} phần • {q} câu • {att} lượt làm',
      back: 'Quay lại', share: 'Chia sẻ', stats_history: 'Thống kê & Lịch sử',
      exam_detail: 'Chi tiết bộ đề', delete_btn: 'Xóa', content_label: 'NỘI DUNG',
      tab_history: 'Lịch sử làm bài ({n})', tab_content: 'Nội dung đề ({n} câu)',
      filter_history: 'Lọc lịch sử...', filter_questions: 'Tìm câu hỏi trong đề...',
      no_questions: 'Bộ đề này chưa có câu hỏi nào.', compose_now: 'Soạn đề ngay',
      no_q_match: 'Không tìm thấy câu hỏi khớp với "<strong>{q}</strong>".',
      no_attempts_title: 'Chưa có lượt làm bài nào',
      no_attempts_desc: 'Bắt đầu luyện đề để lưu điểm số, độ chính xác và thời gian làm bài tại đây.',
      play_now: 'Luyện đề ngay',
      attempt_n: 'Lần {n}', correct_acc: '{c}/{t} câu đúng ({acc}%)', acc_only: '{acc}% chính xác',
      score_unit: '{n} đ', duration_label: 'Thời gian làm bài', timestamp_label: 'Thời điểm',
      q_num: 'Câu {n}.', q_pill: '{n} câu', confirm_trash: 'Chuyển bộ đề này vào Thùng rác?',
      you: 'Bạn'
    },
    zh: {
      tier_iron: '黑铁', tier_bronze: '青铜', tier_silver: '白银', tier_gold: '黄金',
      tier_platinum: '铂金', tier_diamond: '钻石', tier_ascendant: '超凡',
      tier_immortal: '神话', tier_radiant: '辐能战魂',

      streak_unit: '{n} 天', streak_label: '连胜', practice_time: '练习时长',
      achievements: '成就', rank_banner_tip: '点击查看段位与成就详情',
      rank_up: '段位晋升', continue_btn: '继续',
      gami_modal_title: '成就与段位',
      total_rp_note: '总积分：<strong>{rp} RP</strong> • 练习不扣分',
      max_rank: '最高段位', rp_to_next: '距下一级还差 {n} RP',
      rp_formula: '每分钟 +5 RP • 完成练习 +30–70 RP • 每日连胜奖励 +25 RP',
      cur_streak: '当前连胜', best_streak: '最高连胜',
      total_practice: '累计时长', completed: '已完成',
      quizzes_unit: '{n} 次', rank_roadmap: '段位徽章路线（黑铁 → 辐能战魂）',
      quiz_done_reason: '完成练习',
      streak_bonus_toast: ' • 连续 {n} 天 (+{rp} RP)',
      settings_title: '设置',

      ach_first_t: '初次启程',      ach_first_d: '完成第一次练习',
      ach_s3_t: '连续 3 天',        ach_s3_d: '连续 3 天坚持练习',
      ach_s7_t: '坚持 7 天',        ach_s7_d: '连续 7 天坚持练习',
      ach_h1_t: '勤学 1 小时',      ach_h1_d: '累计练习达到 1 小时',
      ach_h5_t: '学者 5 小时',      ach_h5_d: '累计练习达到 5 小时',
      ach_perf_t: '满分 100%',      ach_perf_d: '单次练习正确率达到 100%',
      ach_gold_t: '晋升黄金',       ach_gold_d: '达到黄金 I (900 RP)',
      ach_dia_t: '晋升钻石',        ach_dia_d: '达到钻石 I (1500 RP)',
      ach_rad_t: '巅峰辐能',        ach_rad_d: '达到辐能战魂 (2400 RP)',

      dur_hm: '{h} 小时 {m} 分钟', dur_ms: '{m} 分 {s} 秒', dur_s: '{s} 秒',
      just_opened: '刚刚打开', opened_s: '{n} 秒前打开', opened_m: '{n} 分钟前打开',
      opened_h: '{n} 小时前打开', opened_d: '{n} 天前打开',

      untitled_exam: '未命名题库',
      clear: '清除', detail: '详情', edit: '编辑', compose: '编辑', play: '练习', play_exam: '开始练习',
      search_empty: '未找到与 "<strong>{q}</strong>" 匹配的题库',
      sec_q_meta: '{sec} 部分 • {q} 题',
      sec_q_att_meta: '{sec} 部分 • {q} 题 • {att} 次练习',
      back: '返回', share: '分享', stats_history: '统计与记录',
      exam_detail: '题库详情', delete_btn: '删除', content_label: '内容',
      tab_history: '练习记录 ({n})', tab_content: '题目内容 ({n} 题)',
      filter_history: '筛选记录...', filter_questions: '搜索题目...',
      no_questions: '该题库暂无题目。', compose_now: '立即出题',
      no_q_match: '未找到包含 "<strong>{q}</strong>" 的题目。',
      no_attempts_title: '暂无练习记录',
      no_attempts_desc: '开始练习后，得分、正确率和用时将保存在这里。',
      play_now: '立即练习',
      attempt_n: '第 {n} 次', correct_acc: '答对 {c}/{t} 题 ({acc}%)', acc_only: '正确率 {acc}%',
      score_unit: '{n} 分', duration_label: '用时', timestamp_label: '时间',
      q_num: '第 {n} 题.', q_pill: '{n} 题', confirm_trash: '将该题库移至回收站？',
      you: '你'
    },
    cs: {
      tier_iron: 'Železná', tier_bronze: 'Bronzová', tier_silver: 'Stříbrná', tier_gold: 'Zlatá',
      tier_platinum: 'Platinová', tier_diamond: 'Diamantová', tier_ascendant: 'Ascendant',
      tier_immortal: 'Immortal', tier_radiant: 'Radiant',

      streak_unit: '{n} dní', streak_label: 'Série', practice_time: 'Čas procvičování',
      achievements: 'Úspěchy', rank_banner_tip: 'Kliknutím zobrazíte hodnosti a úspěchy',
      rank_up: 'POSTUP V HODNOSTI', continue_btn: 'Pokračovat',
      gami_modal_title: 'Úspěchy a hodnosti',
      total_rp_note: 'Celkem: <strong>{rp} RP</strong> • Žádná ztráta bodů',
      max_rank: 'Nejvyšší hodnost', rp_to_next: 'Zbývá {n} RP do další úrovně',
      rp_formula: '+5 RP / min • +30–70 RP / dokončený test • +25 RP denní bonus',
      cur_streak: 'Aktuální série', best_streak: 'Rekord série',
      total_practice: 'Celkový čas', completed: 'Dokončeno',
      quizzes_unit: '{n} testů', rank_roadmap: 'Přehled hodností (Železná → Radiant)',
      quiz_done_reason: 'Test dokončen',
      streak_bonus_toast: ' • Série {n} dní (+{rp} RP)',
      settings_title: 'Nastavení',

      ach_first_t: 'První krok',       ach_first_d: 'Dokončete svůj první test',
      ach_s3_t: 'Série 3 dny',         ach_s3_d: 'Procvičujte 3 dny v řadě',
      ach_s7_t: 'Vytrvalost 7 dní',    ach_s7_d: 'Procvičujte 7 dní v řadě',
      ach_h1_t: 'Pilná 1 hodina',      ach_h1_d: 'Nasbírejte 1 hodinu procvičování',
      ach_h5_t: 'Student 5 hodin',     ach_h5_d: 'Nasbírejte 5 hodin procvičování',
      ach_perf_t: 'Perfektních 100%',  ach_perf_d: 'Dosáhněte 100% úspěšnosti v testu',
      ach_gold_t: 'Zlatá hodnost',     ach_gold_d: 'Dosáhněte Zlatá I (900 RP)',
      ach_dia_t: 'Diamantová hodnost', ach_dia_d: 'Dosáhněte Diamantová I (1500 RP)',
      ach_rad_t: 'Vrchol Radiant',     ach_rad_d: 'Dosáhněte hodnosti Radiant (2400 RP)',

      dur_hm: '{h} h {m} min', dur_ms: '{m} min {s} s', dur_s: '{s} s',
      just_opened: 'Právě otevřeno', opened_s: 'Otevřeno před {n} s', opened_m: 'Otevřeno před {n} min',
      opened_h: 'Otevřeno před {n} h', opened_d: 'Otevřeno před {n} dny',

      untitled_exam: 'Nepojmenovaný test',
      clear: 'Vymazat', detail: 'Detail', edit: 'Upravit', compose: 'Upravit', play: 'Procvičit', play_exam: 'Procvičit',
      search_empty: 'Nenalezen žádný test pro "<strong>{q}</strong>"',
      sec_q_meta: '{sec} částí • {q} otázek',
      sec_q_att_meta: '{sec} částí • {q} otázek • {att} pokusů',
      back: 'Zpět', share: 'Sdílet', stats_history: 'Statistiky a historie',
      exam_detail: 'Detail testu', delete_btn: 'Smazat', content_label: 'OBSAH',
      tab_history: 'Historie pokusů ({n})', tab_content: 'Obsah testu ({n} otázek)',
      filter_history: 'Filtrovat historii...', filter_questions: 'Hledat otázku...',
      no_questions: 'Tento test zatím neobsahuje žádné otázky.', compose_now: 'Upravit test',
      no_q_match: 'Žádná otázka neodpovídá "<strong>{q}</strong>".',
      no_attempts_title: 'Zatím žádné pokusy',
      no_attempts_desc: 'Spusťte procvičování pro uložení skóre, přesnosti a času.',
      play_now: 'Procvičit nyní',
      attempt_n: 'Pokus {n}', correct_acc: '{c}/{t} správně ({acc}%)', acc_only: '{acc}% přesnost',
      score_unit: '{n} b.', duration_label: 'Doba řešení', timestamp_label: 'Datum',
      q_num: 'Otázka {n}.', q_pill: '{n} otázek', confirm_trash: 'Přesunout tento test do koše?',
      you: 'Vy'
    }
  };

  function getLang() {
    try {
      if (QP.i18n) {
        const raw = typeof QP.i18n.getLang === 'function'
          ? QP.i18n.getLang()
          : (QP.i18n.lang || QP.i18n.currentLang || '');
        const l = String(raw || '').toLowerCase();
        if (l.startsWith('vi')) return 'vi';
        if (l.startsWith('zh')) return 'zh';
        if (l.startsWith('cs') || l.startsWith('cz')) return 'cs';
      }

      // Chỉ đọc đúng nút hiển thị mã ngôn ngữ (VI / ZH / CS), không đọc cả menu ẩn bên trong
      const toggleBtn = document.querySelector('#qp-lang-widget > button');
      if (toggleBtn) {
        const txt = (toggleBtn.textContent || '').trim().toUpperCase();
        if (txt === 'VI') return 'vi';
        if (txt === 'ZH' || txt === 'CN' || txt === '中') return 'zh';
        if (txt === 'CS' || txt === 'CZ') return 'cs';
      }

      const docLang = (document.documentElement.lang || '').toLowerCase();
      if (docLang.startsWith('vi')) return 'vi';
      if (docLang.startsWith('zh')) return 'zh';
      if (docLang.startsWith('cs') || docLang.startsWith('cz')) return 'cs';
    } catch {}
    return 'vi';
  }

  function tAddon(key, vars) {
    const lang = getLang();
    const table = DICT[lang] || DICT.vi;
    let str = (key in table) ? table[key] : (DICT.vi[key] || key);
    if (vars && typeof vars === 'object') {
      Object.keys(vars).forEach(k => {
        str = str.replace(new RegExp(`\\{${k}\\}`, 'g'), String(vars[k]));
      });
    }
    return str;
  }

  function formatRankLabel(rank) {
    if (!rank) return '';
    const tierName = tAddon('tier_' + rank.tierKey);
    if (rank.tierKey === 'radiant') return tierName;
    const roman = rank.div === 1 ? 'I' : rank.div === 2 ? 'II' : 'III';
    return `${tierName} ${roman}`;
  }

  function formatDurationLocalized(sec) {
    const s = Math.max(0, Math.floor(Number(sec) || 0));
    const m = Math.floor(s / 60);
    const r = s % 60;
    if (m >= 60) return tAddon('dur_hm', { h: Math.floor(m / 60), m: m % 60 });
    if (m > 0) return tAddon('dur_ms', { m, s: r });
    return tAddon('dur_s', { s: r });
  }

  function notifyLangChange() {
    setTimeout(() => {
      if (QP.gamification && typeof QP.gamification.refresh === 'function') QP.gamification.refresh();
      if (QP.examDetailPage && typeof QP.examDetailPage.refresh === 'function') QP.examDetailPage.refresh();
      if (QP.smartSearch && typeof QP.smartSearch.refresh === 'function') QP.smartSearch.refresh();
    }, 30);
  }

  function watchLangChanges() {
    let lastLang = getLang();
    const check = () => {
      const cur = getLang();
      if (cur !== lastLang) {
        lastLang = cur;
        notifyLangChange();
      }
    };

    const obs = new MutationObserver(check);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
    document.addEventListener('click', (e) => {
      if (e.target.closest('#qp-lang-widget')) setTimeout(check, 40);
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', watchLangChanges);
  } else {
    watchLangChanges();
  }

  QP.tAddon = tAddon;
  QP.i18nAddons = {
    getLang,
    t: tAddon,
    formatRankLabel,
    formatDuration: formatDurationLocalized,
    notifyLangChange
  };
})((window.QuizPop = window.QuizPop || {}));