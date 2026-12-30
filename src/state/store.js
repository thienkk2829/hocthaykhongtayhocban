(function (QP) {
  'use strict';

  const {
    STORAGE_KEY_USERS,
    STORAGE_KEY_ACTIVE_USER,
    STORAGE_KEY_USER_DATA_PREFIX,
    AVATAR_COLORS,
    createDefaultExamSettings,
    createDefaultQExtra
  } = QP.constants;

  const state = {
    currentView: 'home',
    editorSubView: 'split',
    storageMode: 'browser',
    users: [],
    activeUserId: null,
    currentExamId: null,
    examTitle: '',
    rawText: '',
    examSettings: createDefaultExamSettings(),
    questionExtras: {},
    parsed: null,
    library: [],
    trash: [],
    selectedSectionIds: new Set(),
    game: null,
    reviewFilter: 'all',
    editingQKey: null,
    quickImageTargetKey: null,
    navConfirmSubmit: false,
    autoSaveStatus: '',
    titleDuplicateError: false
  };

  let pendingExamTimer = null;
  let pendingExamPayload = null;

  function simpleHash(str) {
    if (!str) return '';
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return 'h_' + (h >>> 0).toString(36);
  }

  function normalizeExamTitle(title) {
    return (title || '').trim().replace(/\s+/g, ' ').toLowerCase();
  }

  function findDuplicateExamByTitle(title, excludeId = null) {
    const norm = normalizeExamTitle(title);
    if (!norm) return null;
    return state.library.find(item => item.id !== excludeId && normalizeExamTitle(item.title) === norm) || null;
  }

  function isExamTitleDuplicate(title, excludeId = null) {
    return Boolean(findDuplicateExamByTitle(title, excludeId));
  }

  function makeUniqueExamTitle(baseTitle, excludeId = null) {
    const clean = (baseTitle || 'Bộ đề chưa đặt tên').trim() || 'Bộ đề chưa đặt tên';
    if (!isExamTitleDuplicate(clean, excludeId)) return clean;
    let n = 2;
    while (isExamTitleDuplicate(`${clean} (${n})`, excludeId)) {
      n++;
    }
    return `${clean} (${n})`;
  }

  function sortLibrary() {
    state.library.sort((a, b) => {
      const oa = Number(a && a.lastOpenedAt) || 0;
      const ob = Number(b && b.lastOpenedAt) || 0;
      if (ob !== oa) return ob - oa;
      const ua = Number(a && (a.updatedAt || a.createdAt)) || 0;
      const ub = Number(b && (b.updatedAt || b.createdAt)) || 0;
      return ub - ua;
    });
  }

  function getActiveUser() {
    return state.users.find(u => u.id === state.activeUserId) || null;
  }

  function getUserInitials(name) {
    const parts = (name || 'U').trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return 'U';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  function getUserDataKey(userId) {
    return STORAGE_KEY_USER_DATA_PREFIX + userId;
  }

  async function diskFetch(url, options = {}) {
    if (state.storageMode !== 'disk') return null;
    try {
      const res = await fetch(url, {
        cache: 'no-store',
        ...options,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          ...(options.headers || {})
        }
      });
      if (!res.ok) return null;
      return await res.json();
    } catch (_) {
      return null;
    }
  }

  function syncUsersIndexToDisk() {
    if (state.storageMode !== 'disk') return Promise.resolve();
    return diskFetch('/api/users-index', {
      method: 'POST',
      body: JSON.stringify(state.users, null, 2)
    });
  }

  function syncSessionToDisk() {
    if (state.storageMode !== 'disk') return Promise.resolve();
    return diskFetch('/api/session', {
      method: 'POST',
      body: JSON.stringify({ activeUserId: state.activeUserId }, null, 2)
    });
  }

  function syncUserProfileToDisk(user) {
    if (state.storageMode !== 'disk' || !user) return Promise.resolve();
    return diskFetch(`/api/user/${encodeURIComponent(user.username)}/profile`, {
      method: 'PUT',
      body: JSON.stringify(user, null, 2)
    });
  }

  function syncUserStateToDisk(user) {
    if (state.storageMode !== 'disk' || !user) return Promise.resolve();
    return diskFetch(`/api/user/${encodeURIComponent(user.username)}/state`, {
      method: 'PUT',
      body: JSON.stringify({ currentExamId: state.currentExamId }, null, 2)
    });
  }

  function flushPendingExamSave() {
    if (pendingExamTimer) {
      clearTimeout(pendingExamTimer);
      pendingExamTimer = null;
    }
    if (pendingExamPayload && state.storageMode === 'disk') {
      const { username, entry } = pendingExamPayload;
      pendingExamPayload = null;
      return diskFetch(`/api/user/${encodeURIComponent(username)}/exams/${encodeURIComponent(entry.id)}`, {
        method: 'PUT',
        body: JSON.stringify(entry, null, 2)
      });
    }
    pendingExamPayload = null;
    return Promise.resolve();
  }

  function scheduleExamDiskWrite(user, entry, immediate = false) {
    if (entry && entry.isSharedReadOnly) return;
    if (state.storageMode !== 'disk' || !user || !entry) return Promise.resolve();
    pendingExamPayload = { username: user.username, entry };
    if (pendingExamTimer) {
      clearTimeout(pendingExamTimer);
      pendingExamTimer = null;
    }
    if (immediate) {
      return flushPendingExamSave();
    }
    pendingExamTimer = setTimeout(() => {
      flushPendingExamSave();
    }, 220);
    return Promise.resolve();
  }

  function persistUsers() {
    try {
      localStorage.setItem(STORAGE_KEY_USERS, JSON.stringify(state.users));
      if (state.activeUserId) localStorage.setItem(STORAGE_KEY_ACTIVE_USER, state.activeUserId);
      else localStorage.removeItem(STORAGE_KEY_ACTIVE_USER);
    } catch (_) {}
  }

  function persistUserDataLocal(onQuotaError) {
    if (!state.activeUserId) return;
    try {
      localStorage.setItem(getUserDataKey(state.activeUserId), JSON.stringify({
        library: (state.library || []).filter(e => e && !e.isSharedReadOnly),
        trash: state.trash,
        currentExamId: state.currentExamId
      }));
    } catch (_) {
      if (typeof onQuotaError === 'function') onQuotaError();
    }
    scheduleCloudVaultSync();
  }

  let cloudSyncTimer = null;
  function scheduleCloudVaultSync() {
    if (!window.qpCloud || !window.qpCloud.enabled || !state.activeUserId) return;
    if (cloudSyncTimer) clearTimeout(cloudSyncTimer);
    cloudSyncTimer = setTimeout(() => {
      cloudSyncTimer = null;
      window.qpCloud.saveVault(state.library, state.trash).catch(err => {
        console.warn('Supabase sync vault failed:', err);
      });
    }, 1200);
  }

  async function syncFromCloudSession() {
    if (!window.qpCloud || !window.qpCloud.enabled) return false;
    try {
      const session = await window.qpCloud.getSession();
      if (!session || !session.user) return false;
      const vault = await window.qpCloud.loadVault();
      const meta = session.user.user_metadata || {};
      const uname = (vault?.username || meta.username || (session.user.email || '').split('@')[0] || 'user').toLowerCase();
      const dname = vault?.display_name || meta.display_name || uname;

      let user = state.users.find(u => u.id === session.user.id || u.username === uname);
      if (!user) {
        user = {
          id: session.user.id,
          username: uname,
          displayName: dname,
          avatarColor: '#E11D74',
          passwordHash: '',
          createdAt: Date.now()
        };
        state.users.push(user);
      } else {
        user.displayName = dname;
      }
      if (vault && vault.avatar_color) user.avatarColor = vault.avatar_color;
      if (vault && typeof vault.avatar_data_url === 'string') user.avatarDataUrl = vault.avatar_data_url;
      state.activeUserId = user.id;
      persistUsers();

      if (vault && Array.isArray(vault.library)) {
        if (vault.library.length > 0 || state.library.length === 0) {
          state.library = vault.library;
          sortLibrary();
        }
        if (Array.isArray(vault.history) && (vault.history.length > 0 || state.trash.length === 0)) {
          state.trash = vault.history;
        }
        try {
          localStorage.setItem(getUserDataKey(user.id), JSON.stringify({
            library: (state.library || []).filter(e => e && !e.isSharedReadOnly),
            trash: state.trash,
            currentExamId: state.currentExamId
          }));
        } catch (_) {}
      }
      return true;
    } catch (err) {
      console.warn('Supabase restore session failed:', err);
      return false;
    }
  }

  function resetWorkspaceToEmpty() {
    state.currentExamId = null;
    state.examTitle = '';
    state.rawText = '';
    state.examSettings = createDefaultExamSettings();
    state.questionExtras = {};
    state.selectedSectionIds = new Set();
    state.autoSaveStatus = '';
    state.titleDuplicateError = false;
  }

  function writeExamNowToDisk(user, entry) {
    if (state.storageMode !== 'disk' || !user || !entry) return Promise.resolve();
    if (pendingExamPayload && pendingExamPayload.entry && pendingExamPayload.entry.id === entry.id) {
      if (pendingExamTimer) { clearTimeout(pendingExamTimer); pendingExamTimer = null; }
      pendingExamPayload = null;
    }
    return diskFetch(`/api/user/${encodeURIComponent(user.username)}/exams/${encodeURIComponent(entry.id)}`, {
      method: 'PUT',
      body: JSON.stringify(entry, null, 2)
    });
  }

  function markExamOpened(examId, onQuotaError) {
    const user = getActiveUser();
    if (!user || !examId) return null;
    const entry = state.library.find(item => item.id === examId);
    if (!entry) return null;
    entry.lastOpenedAt = Date.now();
    sortLibrary();
    persistUserDataLocal(onQuotaError);
    writeExamNowToDisk(user, entry);
    return entry;
  }

  function loadExamIntoWorkspace(entry, syncState = false, touchOpened = syncState) {
    if (!entry) {
      resetWorkspaceToEmpty();
    } else {
      state.currentExamId = entry.id;
      state.examTitle = entry.title || '';
      state.rawText = entry.rawText || '';
      let _savedEs = null;
      try {
        const _rawEs = entry && entry.id ? localStorage.getItem('qp_exam_settings_' + entry.id) : null;
        if (_rawEs) _savedEs = JSON.parse(_rawEs);
      } catch (_) {}
      state.examSettings = { ...createDefaultExamSettings(), ...(entry.examSettings || {}), ...(_savedEs || {}) };
      state.questionExtras = JSON.parse(JSON.stringify(entry.questionExtras || {}));
      state.selectedSectionIds = new Set();
      state.autoSaveStatus = 'Đã lưu';
      state.titleDuplicateError = false;
      if (touchOpened) {
        entry.lastOpenedAt = Date.now();
        sortLibrary();
      }
    }
    if (syncState) {
      const user = getActiveUser();
      persistUserDataLocal();
      if (entry && touchOpened) writeExamNowToDisk(user, entry);
      syncUserStateToDisk(user);
    }
  }

  function loadUserDataLocal(userId) {
    state.library = [];
    state.trash = [];
    resetWorkspaceToEmpty();
    if (!userId) return;

    try {
      const raw = localStorage.getItem(getUserDataKey(userId));
      if (raw) {
        const data = JSON.parse(raw);
        if (Array.isArray(data.library)) { state.library = data.library; sortLibrary(); }
        if (Array.isArray(data.trash)) state.trash = data.trash;
        const activeEntry =
          state.library.find(e => e.id === data.currentExamId) ||
          state.library[0] ||
          null;
        loadExamIntoWorkspace(activeEntry, false);
      }
    } catch (_) {}
  }

  async function loadUserDataFromDisk(user) {
    state.library = [];
    state.trash = [];
    resetWorkspaceToEmpty();
    if (!user) return;

    const res = await diskFetch(`/api/user/${encodeURIComponent(user.username)}/data`, { method: 'GET' });
    if (!res) {
      loadUserDataLocal(user.id);
      return;
    }

    state.library = Array.isArray(res.library) ? res.library : [];
    sortLibrary();
    state.trash = Array.isArray(res.trash)
      ? res.trash.sort((a, b) => (b.deletedAt || 0) - (a.deletedAt || 0))
      : [];

    const savedCurrentId = res.state ? res.state.currentExamId : null;
    const activeEntry =
      state.library.find(e => e.id === savedCurrentId) ||
      state.library[0] ||
      null;
    loadExamIntoWorkspace(activeEntry, false);
    persistUserDataLocal();
  }

  function loadStorage() {
    state.users = [];
    state.activeUserId = null;
    try {
      const uRaw = localStorage.getItem(STORAGE_KEY_USERS);
      if (uRaw) {
        const parsed = JSON.parse(uRaw);
        if (Array.isArray(parsed)) state.users = parsed;
      }
      const savedActive = localStorage.getItem(STORAGE_KEY_ACTIVE_USER);
      if (savedActive && state.users.some(u => u.id === savedActive)) {
        state.activeUserId = savedActive;
      }
    } catch (_) {}

    if (state.activeUserId) {
      loadUserDataLocal(state.activeUserId);
    } else {
      state.library = [];
      state.trash = [];
      resetWorkspaceToEmpty();
    }
  }

  async function migrateLocalUsersToDisk() {
    await syncUsersIndexToDisk();
    await syncSessionToDisk();
    for (const u of state.users) {
      await syncUserProfileToDisk(u);
      let data = { library: [], trash: [], currentExamId: null };
      try {
        const raw = localStorage.getItem(getUserDataKey(u.id));
        if (raw) data = JSON.parse(raw) || data;
      } catch (_) {}
      await diskFetch(`/api/user/${encodeURIComponent(u.username)}/state`, {
        method: 'PUT',
        body: JSON.stringify({ currentExamId: data.currentExamId || null }, null, 2)
      });
      for (const ex of (data.library || [])) {
        if (ex && ex.id) {
          await diskFetch(`/api/user/${encodeURIComponent(u.username)}/exams/${encodeURIComponent(ex.id)}`, {
            method: 'PUT',
            body: JSON.stringify(ex, null, 2)
          });
        }
      }
      for (const tr of (data.trash || [])) {
        if (tr && tr.id) {
          await diskFetch(`/api/user/${encodeURIComponent(u.username)}/trash/${encodeURIComponent(tr.id)}`, {
            method: 'PUT',
            body: JSON.stringify(tr, null, 2)
          });
        }
      }
    }
  }

  async function initStorage() {
    loadStorage();
    const cloudSynced = await syncFromCloudSession();
    const preDiskUser = getActiveUser();

    if (window.location.protocol !== 'http:' && window.location.protocol !== 'https:') {
      state.storageMode = 'browser';
      return;
    }

    try {
      const healthRes = await fetch('/api/health', { cache: 'no-store' });
      if (!healthRes.ok) return;
      const health = await healthRes.json();
      if (!health || health.storage !== 'disk') return;

      state.storageMode = 'disk';
      const boot = await diskFetch('/api/bootstrap', { method: 'GET' });
      if (!boot) return;

      const diskUsers = Array.isArray(boot.users) ? boot.users : [];
      const diskActiveId = boot.session ? boot.session.activeUserId : null;

      if (diskUsers.length === 0 && state.users.length > 0) {
        await migrateLocalUsersToDisk();
      } else {
        const merged = [...diskUsers];
        if (preDiskUser && !merged.some(u => u.id === preDiskUser.id)) {
          merged.push(preDiskUser);
        }
        state.users = merged;

        if (cloudSynced && preDiskUser) {
          state.activeUserId = preDiskUser.id;
          persistUsers();
          try {
            await syncUserProfileToDisk(preDiskUser);
            await syncSessionToDisk();
          } catch (_) {}
          return;
        }

        if (diskActiveId && state.users.some(u => u.id === diskActiveId)) {
          state.activeUserId = diskActiveId;
        } else if (preDiskUser && state.users.some(u => u.id === preDiskUser.id)) {
          state.activeUserId = preDiskUser.id;
          try { await syncSessionToDisk(); } catch (_) {}
        } else {
          state.activeUserId = null;
        }
        persistUsers();
      }

      const activeUser = getActiveUser();
      if (activeUser) {
        await loadUserDataFromDisk(activeUser);
      } else {
        state.library = [];
        state.trash = [];
        resetWorkspaceToEmpty();
      }
    } catch (_) {
      state.storageMode = 'browser';
    }
  }

  async function registerUser({ displayName, username, password, avatarColor }) {
    const cleanName = (displayName || '').trim();
    const cleanUser = (username || '').trim().toLowerCase();
    if (!cleanName) return { ok: false, error: 'Vui lòng nhập tên hiển thị!' };
    if (!cleanUser) return { ok: false, error: 'Vui lòng nhập tên đăng nhập!' };
    if (!/^[a-z0-9._-]{2,32}$/i.test(cleanUser)) {
      return { ok: false, error: 'Tên đăng nhập chỉ gồm chữ, số, dấu chấm, gạch ngang (2–32 ký tự).' };
    }
    if (state.users.some(u => u.username === cleanUser)) {
      return { ok: false, error: 'Tên đăng nhập này đã tồn tại!' };
    }

    if (window.qpCloud && window.qpCloud.enabled) {
      if (!password || String(password).length < 6) {
        return { ok: false, error: 'Mật khẩu cần ít nhất 6 ký tự để đồng bộ đám mây!' };
      }
      try {
        await window.qpCloud.signUp(cleanUser, cleanName, password);
      } catch (err) {
        const msg = (err && err.message) ? err.message : 'Không thể đăng ký trên Supabase';
        if (/already registered|already exists/i.test(msg)) {
          return { ok: false, error: 'Tên đăng nhập này đã được đăng ký!' };
        }
        return { ok: false, error: msg };
      }
    }
    await flushPendingExamSave();

    const user = {
      id: 'usr-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
      username: cleanUser,
      displayName: cleanName,
      passwordHash: password ? simpleHash(password) : '',
      avatarColor: avatarColor || AVATAR_COLORS[state.users.length % AVATAR_COLORS.length],
      createdAt: Date.now()
    };

    state.users.push(user);
    state.activeUserId = user.id;
    persistUsers();

    state.library = [];
    state.trash = [];
    resetWorkspaceToEmpty();
    persistUserDataLocal();

    if (state.storageMode === 'disk') {
      await syncUserProfileToDisk(user);
      await syncUserStateToDisk(user);
      await syncUsersIndexToDisk();
      await syncSessionToDisk();
    }
    return { ok: true, user };
  }

  async function loginUser(usernameOrId, password) {
    const key = (usernameOrId || '').trim().toLowerCase();
    const existingLocal = state.users.find(u => u.id === usernameOrId || u.username === key);
    const loginUsername = existingLocal ? existingLocal.username : key;

    if (window.qpCloud && window.qpCloud.enabled && password) {
      try {
        const sbUser = await window.qpCloud.signIn(loginUsername, password);
        if (sbUser) {
          await flushPendingExamSave();
          const vault = await window.qpCloud.loadVault();
          const meta = sbUser.user_metadata || {};
          const uname = (vault?.username || meta.username || loginUsername).toLowerCase();
          const dname = vault?.display_name || meta.display_name || existingLocal?.displayName || uname;

          let user = existingLocal || state.users.find(u => u.id === sbUser.id || u.username === uname);
          if (!user) {
            user = {
              id: sbUser.id,
              username: uname,
              displayName: dname,
              avatarColor: '#E11D74',
              passwordHash: simpleHash(password),
              createdAt: Date.now()
            };
            state.users.push(user);
          } else {
            user.displayName = dname;
            user.passwordHash = simpleHash(password);
          }

          state.activeUserId = user.id;
          persistUsers();

          state.library = (vault && Array.isArray(vault.library)) ? vault.library : [];
          state.trash = (vault && Array.isArray(vault.history)) ? vault.history : [];
          sortLibrary();
          resetWorkspaceToEmpty();
          if (state.library.length > 0) loadExamIntoWorkspace(state.library[0], false, false);
          persistUserDataLocal();
          return { ok: true, user };
        }
      } catch (err) {
        if (!existingLocal) {
          return { ok: false, error: 'Sai tên đăng nhập hoặc mật khẩu!' };
        }
      }
    }

    const user = existingLocal;
    if (!user) return { ok: false, error: 'Không tìm thấy tài khoản này!' };
    if (user.passwordHash && simpleHash(password || '') !== user.passwordHash) {
      return { ok: false, error: 'Mật khẩu không chính xác!' };
    }

    await flushPendingExamSave();
    state.activeUserId = user.id;
    persistUsers();

    if (state.storageMode === 'disk') {
      await syncSessionToDisk();
      await loadUserDataFromDisk(user);
    } else {
      loadUserDataLocal(user.id);
    }
    return { ok: true, user };
  }

  const SAVED_PW_KEY = 'qp_saved_passwords_v1';

  function _readSavedPasswords() {
    try {
      const raw = localStorage.getItem(SAVED_PW_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch (_) {
      return {};
    }
  }

  function getSavedPassword(username) {
    const k = String(username || '').trim().toLowerCase();
    if (!k) return '';
    try {
      const map = _readSavedPasswords();
      if (!map[k]) return '';
      return decodeURIComponent(escape(atob(map[k])));
    } catch (_) {
      return '';
    }
  }

  function savePasswordForUser(username, password) {
    const k = String(username || '').trim().toLowerCase();
    if (!k || !password) return;
    try {
      const map = _readSavedPasswords();
      map[k] = btoa(unescape(encodeURIComponent(String(password))));
      localStorage.setItem(SAVED_PW_KEY, JSON.stringify(map));
    } catch (_) {}
  }

  function clearSavedPassword(username) {
    const k = String(username || '').trim().toLowerCase();
    if (!k) return;
    try {
      const map = _readSavedPasswords();
      if (Object.prototype.hasOwnProperty.call(map, k)) {
        delete map[k];
        localStorage.setItem(SAVED_PW_KEY, JSON.stringify(map));
      }
    } catch (_) {}
  }

  async function loginUserWithRemember(usernameOrId, password) {
    const res = await loginUser(usernameOrId, password);
    if (res && res.ok && res.user && password) {
      const rememberEl = document.getElementById('auth-remember-pw');
      if (rememberEl && !rememberEl.checked) {
        clearSavedPassword(res.user.username);
      } else {
        savePasswordForUser(res.user.username, password);
      }
    }
    return res;
  }

  async function logoutUser() {
    const _curUser = getActiveUser();
    if (_curUser && _curUser.username) {
      clearSavedPassword(_curUser.username);
    }
    await flushPendingExamSave();
    if (window.qpCloud && window.qpCloud.enabled) { try { await window.qpCloud.signOut(); } catch (_) {} }
    state.activeUserId = null;
    persistUsers();
    state.library = [];
    state.trash = [];
    resetWorkspaceToEmpty();
    if (state.storageMode === 'disk') {
      await syncSessionToDisk();
    }
  }

  async function updateActiveUserProfile({ displayName, avatarColor, avatarDataUrl, birthday, newPassword, clearPassword }) {
    const user = getActiveUser();
    if (!user) return { ok: false, error: 'Chưa đăng nhập!' };
    const cleanName = (displayName || '').trim();
    if (!cleanName) return { ok: false, error: 'Tên hiển thị không được để trống!' };
    user.displayName = cleanName;
    if (avatarColor) user.avatarColor = avatarColor;
    if (avatarDataUrl !== undefined) user.avatarDataUrl = avatarDataUrl;
    if (birthday !== undefined) user.birthday = birthday;
    if (clearPassword) user.passwordHash = '';
    else if (newPassword) user.passwordHash = simpleHash(newPassword);
    persistUsers();
    if (window.qpCloud && typeof window.qpCloud.saveProfile === 'function') {
      window.qpCloud.saveProfile({
        displayName: user.displayName,
        avatarColor: user.avatarColor,
        avatarDataUrl: user.avatarDataUrl || ''
      }).catch(() => {});
    }
    if (state.storageMode === 'disk') {
      await syncUserProfileToDisk(user);
      await syncUsersIndexToDisk();
    }
    return { ok: true, user };
  }

  async function deleteActiveUser() {
    await flushPendingExamSave();
    const user = getActiveUser();
    if (!user) return;
    const allShareIds = [...(state.library || []), ...(state.trash || [])]
      .map(x => x && (x.shareId || x.shortShareId || x.sharedId || x.shareCode))
      .filter(Boolean);
    if (window.qpCloud && typeof window.qpCloud.deleteMyAccount === 'function') {
      try { await window.qpCloud.deleteMyAccount(allShareIds); } catch (_) {}
    }
    const id = user.id;
    const username = user.username;
    try { localStorage.removeItem(getUserDataKey(id)); } catch (_) {}
    state.users = state.users.filter(u => u.id !== id);
    state.activeUserId = null;
    persistUsers();
    state.library = [];
    state.trash = [];
    resetWorkspaceToEmpty();
    if (state.storageMode === 'disk') {
      await diskFetch(`/api/user/${encodeURIComponent(username)}`, { method: 'DELETE' });
      await syncUsersIndexToDisk();
      await syncSessionToDisk();
    }
  }

  function autoSaveCurrentExam(onQuotaError, immediate = false) {
    const user = getActiveUser();
    if (!user) return false;

    const rawTitle = (state.examTitle || '').trim();
    const hasTitle = Boolean(rawTitle);
    const hasBody = Boolean((state.rawText || '').trim());
    const hasExtras = Object.keys(state.questionExtras || {}).length > 0;

    if (!state.currentExamId && !hasTitle && !hasBody && !hasExtras) {
      state.titleDuplicateError = false;
      return false;
    }

    if (hasTitle && isExamTitleDuplicate(rawTitle, state.currentExamId)) {
      state.titleDuplicateError = true;
      state.autoSaveStatus = 'Trùng tên bộ đề';
      return false;
    }
    state.titleDuplicateError = false;

    if (!state.currentExamId) {
      state.currentExamId = 'exam-' + Date.now() + '-' + Math.random().toString(36).slice(2, 5);
    }

    const now = Date.now();
    const existingIdx = state.library.findIndex(item => item.id === state.currentExamId);
    const prevEntry = existingIdx >= 0 ? state.library[existingIdx] : null;

    // Chan tu dong luu de chia se cua nguoi khac vao thu vien ca nhan
    if (document.body && document.body.classList.contains('is-shared-mode')) {
      return false;
    }
    if (!prevEntry && state.currentExamId) {
      try {
        const rawShared = sessionStorage.getItem('qp_guest_shared_exam_' + state.currentExamId);
        if (rawShared) {
          const sd = JSON.parse(rawShared);
          const uName = String(user.displayName || user.username || '').trim().toLowerCase();
          const oName = String(sd.ownerDisplayName || '').trim().toLowerCase();
          const isMyShared = (sd.ownerId && String(sd.ownerId) === String(user.id)) || (!sd.ownerId && oName && oName === uName);
          if (!isMyShared) return false;
        }
      } catch (_) {}
    }
    if (prevEntry && prevEntry.ownerId && String(prevEntry.ownerId) !== String(user.id)) {
      return false;
    }
    const finalTitle = hasTitle
      ? rawTitle
      : (prevEntry && prevEntry.title && !isExamTitleDuplicate(prevEntry.title, state.currentExamId)
          ? prevEntry.title
          : makeUniqueExamTitle('Bộ đề chưa đặt tên', state.currentExamId));

    const entry = {
      id: state.currentExamId,
      title: finalTitle,
      rawText: state.rawText || '',
      examSettings: { ...state.examSettings },
      questionExtras: JSON.parse(JSON.stringify(state.questionExtras || {})),
      attempts: prevEntry && Array.isArray(prevEntry.attempts) ? prevEntry.attempts : [],
      lastOpenedAt: (prevEntry && prevEntry.lastOpenedAt) ? prevEntry.lastOpenedAt : now,
      ownerId: (prevEntry && prevEntry.ownerId) ? prevEntry.ownerId : user.id,
      ownerDisplayName: (prevEntry && prevEntry.ownerDisplayName) ? prevEntry.ownerDisplayName : (user.displayName || user.username || ''),
      createdAt: prevEntry ? (prevEntry.createdAt || now) : now,
      updatedAt: now
    };

    if (existingIdx >= 0) {
      state.library[existingIdx] = entry;
    } else {
      state.library.unshift(entry);
    }
    sortLibrary();

    state.autoSaveStatus = 'Đã tự động lưu';
    persistUserDataLocal(onQuotaError);
    scheduleExamDiskWrite(user, entry, immediate);
    syncUserStateToDisk(user);
    return true;
  }

  function getSharedAttemptsStorageKey(examId) {
    return 'qp_shared_attempts_' + String(examId || '');
  }

  function readLocalSharedAttempts(examId) {
    if (!examId) return [];
    try {
      const raw = localStorage.getItem(getSharedAttemptsStorageKey(examId));
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (_) {
      return [];
    }
  }

  function saveLocalSharedAttempt(examId, attempt) {
    if (!examId || !attempt) return [];
    const list = readLocalSharedAttempts(examId);
    if (!attempt.id || !list.some(a => a && a.id === attempt.id)) {
      list.push(attempt);
    }
    try {
      localStorage.setItem(getSharedAttemptsStorageKey(examId), JSON.stringify(list));
    } catch (_) {}
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k || k.startsWith('qp_shared_attempts_')) continue;
        const raw = localStorage.getItem(k);
        if (!raw || raw.indexOf(String(examId)) === -1) continue;
        const parsed = JSON.parse(raw);
        const lib = Array.isArray(parsed)
          ? parsed
          : (parsed && Array.isArray(parsed.library) ? parsed.library : null);
        if (!lib) continue;
        const hit = lib.find(item => item && String(item.id) === String(examId));
        if (hit) {
          if (!Array.isArray(hit.attempts)) hit.attempts = [];
          if (!attempt.id || !hit.attempts.some(a => a && a.id === attempt.id)) {
            hit.attempts.push(attempt);
            localStorage.setItem(k, JSON.stringify(parsed));
          }
        }
      }
    } catch (_) {}
    return list;
  }

  function mergeAttemptsArrays(targetArr, incomingArr) {
    const out = Array.isArray(targetArr) ? [...targetArr] : [];
    let added = false;
    (Array.isArray(incomingArr) ? incomingArr : []).forEach(att => {
      if (!att) return;
      const dup = out.some(x =>
        x && (
          (att.id && x.id === att.id) ||
          (x.completedAt === att.completedAt && x.score === att.score && (x.playerName || '') === (att.playerName || ''))
        )
      );
      if (!dup) {
        out.push(att);
        added = true;
      }
    });
    if (added) {
      out.sort((a, b) => (Number(a.completedAt) || 0) - (Number(b.completedAt) || 0));
    }
    return { list: out, added };
  }

  function mergeSharedAttemptsIntoExam(exam) {
    if (!exam || !exam.id) return false;
    const keys = [exam.id];
    if (exam.shareId && String(exam.shareId) !== String(exam.id)) keys.push(exam.shareId);
    let incoming = [];
    keys.forEach(k => { incoming = incoming.concat(readLocalSharedAttempts(k)); });
    if (!incoming.length) return false;
    const { list, added } = mergeAttemptsArrays(exam.attempts, incoming);
    if (added) {
      exam.attempts = list;
      const user = getActiveUser();
      if (user && Array.isArray(state.library) && state.library.some(x => x && String(x.id) === String(exam.id))) {
        persistUserDataLocal();
        scheduleExamDiskWrite(user, exam, true);
      }
    }
    return added;
  }

  async function syncSharedAttemptsFromRemote(exam) {
    if (!exam || !exam.id) return false;
    let changed = mergeSharedAttemptsIntoExam(exam);
    const remoteList = [];
    if (window.location.protocol !== 'file:') {
      try {
        const res = await fetch(`${window.location.origin}/api/shared-exam/${encodeURIComponent(exam.id)}`);
        if (res.ok) {
          const data = await res.json();
          if (data && Array.isArray(data.attempts)) remoteList.push(...data.attempts);
          if (data && data.ownerDisplayName && !exam.ownerDisplayName) {
            exam.ownerDisplayName = data.ownerDisplayName;
          }
        }
      } catch (_) {}
    }
    if (window.qpCloud && window.qpCloud.enabled && typeof window.qpCloud.getSharedAttempts === 'function') {
      const ids = [exam.id];
      if (exam.shareId && String(exam.shareId) !== String(exam.id)) ids.push(exam.shareId);
      for (const sid of ids) {
        try {
          const cloudAtts = await window.qpCloud.getSharedAttempts(sid);
          if (Array.isArray(cloudAtts) && cloudAtts.length) remoteList.push(...cloudAtts);
        } catch (_) {}
      }
    }
    if (remoteList.length) {
      const { list, added } = mergeAttemptsArrays(exam.attempts, remoteList);
      if (added) {
        exam.attempts = list;
        changed = true;
        const user = getActiveUser();
        if (user && Array.isArray(state.library) && state.library.some(x => x && String(x.id) === String(exam.id))) {
          persistUserDataLocal();
          scheduleExamDiskWrite(user, exam, true);
        }
      }
    }
    return changed;
  }

  function recordExamAttempt(examId, attemptData, onQuotaError) {
    if (!examId) return null;
    const user = getActiveUser();
    const guestName = String(
      attemptData.playerName ||
      window.__qpGuestName ||
      (function () { try { return sessionStorage.getItem('qp_guest_name') || ''; } catch (_) { return ''; } })()
    ).trim();
    const isGuest = Boolean(attemptData.isGuest || !user);
    const playerName = user
      ? String(attemptData.playerName || user.displayName || user.username || '').trim()
      : (guestName || 'Kh\u00e1ch');

    const attempt = {
      id: 'att-' + Date.now() + '-' + Math.random().toString(36).slice(2, 5),
      completedAt: attemptData.completedAt || Date.now(),
      total: Number(attemptData.total) || 0,
      correct: Number(attemptData.correct) || 0,
      wrong: Number(attemptData.wrong) || 0,
      accuracy: Number(attemptData.accuracy) || 0,
      score: Number(attemptData.score) || 0,
      maxStreak: Number(attemptData.maxStreak) || 0,
      durationSec: Math.max(0, Math.round(Number(attemptData.durationSec) || 0)),
      playerName,
      isGuest
    };

    if (!Array.isArray(state.library)) state.library = [];
    const idx = state.library.findIndex(item => item && String(item.id) === String(examId));
    const entry = idx !== -1 ? state.library[idx] : null;

    if (entry) {
      if (!Array.isArray(entry.attempts)) entry.attempts = [];
      entry.attempts.push(attempt);
    }

    if (user && entry && !entry.isSharedReadOnly) {
      persistUserDataLocal(onQuotaError);
      scheduleExamDiskWrite(user, entry, true);
      if (window.qpCloud && typeof window.qpCloud.saveVault === 'function') {
        const cleanLib = (state.library || []).filter(e => e && !e.isSharedReadOnly);
        window.qpCloud.saveVault(cleanLib, Array.isArray(state.history) ? state.history : []).catch(() => {});
      }
      return { attempt, attemptNumber: entry.attempts.length, entry };
    }

    const localList = saveLocalSharedAttempt(examId, attempt);
    try {
      const sKey = 'qp_guest_shared_exam_' + examId;
      const rawS = sessionStorage.getItem(sKey);
      if (rawS) {
        const objS = JSON.parse(rawS);
        const mergedS = mergeAttemptsArrays(objS.attempts, [attempt]);
        objS.attempts = mergedS.list;
        sessionStorage.setItem(sKey, JSON.stringify(objS));
      }
    } catch (_) {}

    if (window.location.protocol !== 'file:') {
      fetch(`${window.location.origin}/api/shared-exam/${encodeURIComponent(examId)}/attempt`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(attempt)
      }).catch(() => {});
    }

    if (window.qpCloud && window.qpCloud.enabled && typeof window.qpCloud.appendSharedAttempt === 'function') {
      window.qpCloud.appendSharedAttempt(examId, attempt).catch(() => {});
      if (entry && entry.shareId && String(entry.shareId) !== String(examId)) {
        window.qpCloud.appendSharedAttempt(entry.shareId, attempt).catch(() => {});
      }
    }

    const attemptNumber = entry && Array.isArray(entry.attempts) ? entry.attempts.length : localList.length;
    return { attempt, attemptNumber, entry };
  }

  function clearExamAttempts(examId, onQuotaError) {
    const user = getActiveUser();
    if (!user || !examId) return false;
    const idx = state.library.findIndex(item => item.id === examId);
    if (idx === -1) return false;

    state.library[idx].attempts = [];
    persistUserDataLocal(onQuotaError);
    scheduleExamDiskWrite(user, state.library[idx], true);
    return true;
  }

  function createBlankExam(initialTitle = '', initialText = '', onQuotaError) {
    flushPendingExamSave();
    const hasInitial = Boolean((initialTitle || '').trim() || (initialText || '').trim());
    state.currentExamId = hasInitial
      ? ('exam-' + Date.now() + '-' + Math.random().toString(36).slice(2, 5))
      : null;
    state.examTitle = initialTitle;
    state.rawText = initialText;
    state.examSettings = createDefaultExamSettings();
    state.questionExtras = {};
    state.selectedSectionIds = new Set();
    state.titleDuplicateError = false;
    if (hasInitial) {
      autoSaveCurrentExam(onQuotaError, true);
    } else {
      state.autoSaveStatus = '';
    }
  }

  function moveExamToTrash(examId, onQuotaError) {
    const user = getActiveUser();
    if (pendingExamPayload && pendingExamPayload.entry && pendingExamPayload.entry.id === examId) {
      if (pendingExamTimer) { clearTimeout(pendingExamTimer); pendingExamTimer = null; }
      pendingExamPayload = null;
    }

    const idx = state.library.findIndex(item => item.id === examId);
    if (idx === -1) return null;
    const [removed] = state.library.splice(idx, 1);
    const trashedItem = { ...removed, deletedAt: Date.now() };
    state.trash.unshift(trashedItem);

    if (state.currentExamId === examId) {
      loadExamIntoWorkspace(state.library[0] || null, false);
    }
    persistUserDataLocal(onQuotaError);

    if (state.storageMode === 'disk' && user) {
      diskFetch(`/api/user/${encodeURIComponent(user.username)}/trash/${encodeURIComponent(examId)}`, {
        method: 'PUT',
        body: JSON.stringify(trashedItem, null, 2)
      });
      syncUserStateToDisk(user);
    }
    return trashedItem;
  }

  function restoreExamFromTrash(examId, onQuotaError) {
    const user = getActiveUser();
    const idx = state.trash.findIndex(item => item.id === examId);
    if (idx === -1) return null;

    const item = state.trash[idx];
    if (isExamTitleDuplicate(item.title, item.id)) {
      return { blocked: true, reason: 'duplicate', title: item.title };
    }

    state.trash.splice(idx, 1);
    const restored = { ...item };
    delete restored.deletedAt;
    restored.updatedAt = Date.now();
    state.library.unshift(restored);
    sortLibrary();
    if (!state.currentExamId) {
      loadExamIntoWorkspace(restored, false);
    }
    persistUserDataLocal(onQuotaError);

    if (state.storageMode === 'disk' && user) {
      diskFetch(`/api/user/${encodeURIComponent(user.username)}/exams/${encodeURIComponent(examId)}`, {
        method: 'PUT',
        body: JSON.stringify(restored, null, 2)
      });
      syncUserStateToDisk(user);
    }
    return restored;
  }

  function permanentlyDeleteFromTrash(examId, onQuotaError) {
    const user = getActiveUser();
    const idx = state.trash.findIndex(item => item.id === examId);
    if (idx === -1) return null;
    const _delTarget = state.trash[idx];
    const _delSid = _delTarget && (_delTarget.shareId || _delTarget.shortShareId || _delTarget.sharedId || _delTarget.shareCode);
    if (_delSid && window.qpCloud && typeof window.qpCloud.deleteShortShare === 'function') {
      window.qpCloud.deleteShortShare(_delSid).catch(() => {});
    }
    const [removed] = state.trash.splice(idx, 1);
    persistUserDataLocal(onQuotaError);

    if (state.storageMode === 'disk' && user) {
      diskFetch(`/api/user/${encodeURIComponent(user.username)}/trash/${encodeURIComponent(examId)}`, {
        method: 'DELETE'
      });
    }
    return removed;
  }

  function emptyTrash(onQuotaError) {
    const user = getActiveUser();
    const count = state.trash.length;
    const _trashShareIds = (state.trash || [])
      .map(x => x && (x.shareId || x.shortShareId || x.sharedId || x.shareCode))
      .filter(Boolean);
    if (_trashShareIds.length && window.qpCloud && typeof window.qpCloud.deleteShortShares === 'function') {
      window.qpCloud.deleteShortShares(_trashShareIds).catch(() => {});
    }
    state.trash = [];
    persistUserDataLocal(onQuotaError);

    if (state.storageMode === 'disk' && user) {
      diskFetch(`/api/user/${encodeURIComponent(user.username)}/trash`, {
        method: 'DELETE'
      });
    }
    return count;
  }

  function getQExtra(qKey) {
    return { ...createDefaultQExtra(), ...(state.questionExtras[qKey] || {}) };
  }

  function setQExtra(qKey, patch, onQuotaError) {
    const merged = { ...getQExtra(qKey), ...patch };
    const def = createDefaultQExtra();
    const isDefault =
      !merged.image &&
      merged.timeMode === def.timeMode &&
      merged.pointsMultiplier === def.pointsMultiplier &&
      !merged.lockOptionOrder &&
      !merged.explanation.trim();

    if (isDefault) delete state.questionExtras[qKey];
    else state.questionExtras[qKey] = merged;

    autoSaveCurrentExam(onQuotaError, true);
  }

  function persistDraft(onQuotaError) {
    const isEditorPage = state.currentView === 'editor' || /\/(create|editor)(\.html)?$/i.test(window.location.pathname || '');
    if (isEditorPage && !window.__qpAllowExplicitSave) return;
    autoSaveCurrentExam(onQuotaError, false);
  }
  function persistLibrary(onQuotaError) {
    persistUserDataLocal(onQuotaError);
  }

  window.addEventListener('pagehide', () => {
    const isEditorPage = state.currentView === 'editor' || /\/(create|editor)(\.html)?$/i.test(window.location.pathname || '');
    if (isEditorPage && !window.__qpAllowExplicitSave) return;
    flushPendingExamSave();
  });

  QP.store = {
    state,
    normalizeExamTitle,
    findDuplicateExamByTitle,
    isExamTitleDuplicate,
    makeUniqueExamTitle,
    getActiveUser,
    getUserInitials,
    initStorage,
    loadStorage,
    sortLibrary,
    markExamOpened,
    loadExamIntoWorkspace,
    resetWorkspaceToEmpty,
    registerUser,
    loginUser: loginUserWithRemember,
    getSavedPassword,
    savePasswordForUser,
    clearSavedPassword,
    logoutUser,
    updateActiveUserProfile,
    deleteActiveUser,
    autoSaveCurrentExam,
    recordExamAttempt,
    mergeSharedAttemptsIntoExam,
    syncSharedAttemptsFromRemote,
    clearExamAttempts,
    flushPendingExamSave,
    createBlankExam,
    moveExamToTrash,
    restoreExamFromTrash,
    permanentlyDeleteFromTrash,
    emptyTrash,
    getQExtra,
    setQExtra,
    persistDraft,
    persistLibrary
  };
})((window.QuizPop = window.QuizPop || {}));