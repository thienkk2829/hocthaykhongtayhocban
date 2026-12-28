(function (QP) {
  'use strict';

  const STORAGE_KEY_USERS = 'quizpop_users_v3';
  const STORAGE_KEY_ACTIVE_USER = 'quizpop_active_user_v3';
  const STORAGE_KEY_USER_DATA_PREFIX = 'quizpop_userdata_v3_';

  const AVATAR_COLORS = [
    '#46178F',
    '#E11D74',
    '#1368CE',
    '#26890C',
    '#D89E00',
    '#0D9488',
    '#EA580C',
    '#7C3AED'
  ];

  function createDefaultExamSettings() {
    return {
      timeMode: 'per_question',     // 'none' | 'per_question' | 'total_exam'
      timePerQuestion: 20,          // seconds
      totalExamMinutes: 15,         // minutes
      showInstantFeedback: true,    // Bật/tắt hiện kết quả ngay khi chọn đáp án
      autoAdvance: false,           // Tự động chuyển câu sau khi hiện kết quả
      autoAdvanceDelay: 0.7,        // seconds (wrong answer adds +1s extra)
      allowNavigator: true,         // Cho phép mở danh sách câu & nhảy câu
      shuffleQuestions: false,      // Trộn câu trong từng Phần
      shuffleOptions: false,        // Trộn vị trí đáp án A/B/C/D
      showSectionIntros: true       // Hiện màn hình giới thiệu khi sang Phần mới
    };
  }

  function createDefaultQExtra() {
    return {
      image: '',
      timeMode: 'inherit',          // 'inherit' | 'none' | 'custom'
      customTime: 30,
      pointsMultiplier: 1,          // 0 | 1 | 2
      lockOptionOrder: false,
      explanation: ''
    };
  }

  const SHAPE_SVGS = [
    `<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><polygon points="12,3 22,20 2,20"/></svg>`,
    `<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><polygon points="12,2 22,12 12,22 2,12"/></svg>`,
    `<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="12" r="9"/></svg>`,
    `<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><rect x="4" y="4" width="16" height="16" rx="2"/></svg>`,
    `<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><polygon points="12,2 15,9 22,9.5 16.5,14.5 18,21.5 12,17.8 6,21.5 7.5,14.5 2,9.5 9,9"/></svg>`,
    `<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><polygon points="12,2 21,7 21,17 12,22 3,17 3,7"/></svg>`
  ];

  QP.constants = {
    STORAGE_KEY_USERS,
    STORAGE_KEY_ACTIVE_USER,
    STORAGE_KEY_USER_DATA_PREFIX,
    AVATAR_COLORS,
    createDefaultExamSettings,
    createDefaultQExtra,
    SHAPE_SVGS
  };
})((window.QuizPop = window.QuizPop || {}));