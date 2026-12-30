(function () {
  const SUPABASE_URL = 'https://dnmcuhilvziurjhmvxxn.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_S1cVxdw8lQQRtxnTTuc-7g_VvNY6tQr';

  const sb = (window.supabase && typeof window.supabase.createClient === 'function')
    ? window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY)
    : null;

  function toAuthEmail(username) {
    const clean = String(username || '').trim().toLowerCase().replace(/[^a-z0-9_.-]/g, '');
    return `${clean}@quizpop.app`;
  }

  function genShortId(len = 6) {
    const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
    const arr = new Uint8Array(len);
    crypto.getRandomValues(arr);
    return Array.from(arr, b => chars[b % chars.length]).join('');
  }

  window.qpCloud = {
    enabled: Boolean(sb),
    client: sb,

    async createShortShare(payload, existingId = null) {
      if (!sb) return null;
      if (existingId && typeof existingId === 'string') {
        const cleanId = existingId.trim();
        if (cleanId) {
          const { error } = await sb.from('shared_exams').upsert({ id: cleanId, payload });
          if (!error) return cleanId;
        }
      }
      for (let i = 0; i < 5; i++) {
        const id = genShortId(6);
        const { error } = await sb.from('shared_exams').insert({ id, payload });
        if (!error) return id;
        if (error.code !== '23505') throw error; // trung ID thi thu lai
      }
      return null;
    },

    async getShortShare(id) {
      if (!sb) return null;
      const { data, error } = await sb
        .from('shared_exams')
        .select('payload')
        .eq('id', id)
        .maybeSingle();
      if (error) throw error;
      return data ? data.payload : null;
    },
    async getSharedAttempts(id) {
      if (!sb || !id) return [];
      try {
        const { data, error } = await sb
          .from('shared_exams')
          .select('payload')
          .eq('id', String(id))
          .maybeSingle();
        if (error || !data || !data.payload) return [];
        return Array.isArray(data.payload.attempts) ? data.payload.attempts : [];
      } catch (_) {
        return [];
      }
    },

    async appendSharedAttempt(id, attempt) {
      if (!sb || !id || !attempt) return false;
      try {
        const { data, error } = await sb
          .from('shared_exams')
          .select('payload')
          .eq('id', String(id))
          .maybeSingle();
        if (error || !data || !data.payload) return false;
        const payload = { ...data.payload };
        const list = Array.isArray(payload.attempts) ? [...payload.attempts] : [];
        if (!attempt.id || !list.some(a => a && a.id === attempt.id)) {
          list.push(attempt);
        }
        payload.attempts = list;
        const { error: upErr } = await sb
          .from('shared_exams')
          .update({ payload })
          .eq('id', String(id));
        if (upErr) console.warn('[qpCloud] appendSharedAttempt update error:', upErr);
        return !upErr;
      } catch (_) {
        return false;
      }
    },

    async signUp(username, displayName, password) {
      if (!sb) throw new Error('Chua ket noi Supabase');
      const email = toAuthEmail(username);
      const { data, error } = await sb.auth.signUp({
        email,
        password,
        options: { data: { username: username.trim().toLowerCase(), display_name: displayName.trim() } }
      });
      if (error) throw error;
      if (data.user) {
        await sb.from('user_vault').upsert({
          user_id: data.user.id,
          username: username.trim().toLowerCase(),
          display_name: displayName.trim(),
          library: [],
          history: [],
          updated_at: new Date().toISOString()
        });
      }
      return data.user;
    },

    async signIn(username, password) {
      if (!sb) throw new Error('Chua ket noi Supabase');
      const { data, error } = await sb.auth.signInWithPassword({
        email: toAuthEmail(username),
        password
      });
      if (error) throw error;
      return data.user;
    },

    async signOut() {
      if (!sb) return;
      await sb.auth.signOut();
    },

    async getSession() {
      if (!sb) return null;
      const { data } = await sb.auth.getSession();
      return data ? data.session : null;
    },

    async loadVault() {
      if (!sb) return null;
      const session = await this.getSession();
      if (!session || !session.user) return null;
      const { data, error } = await sb
        .from('user_vault')
        .select('username, display_name, library, history, avatar_data_url, avatar_color')
        .eq('user_id', session.user.id)
        .maybeSingle();
      if (error) throw error;
      return data;
    },

    async saveVault(library, history) {
      if (!sb) return false;
      const session = await this.getSession();
      if (!session || !session.user) return false;
      const meta = session.user.user_metadata || {};
      const { error } = await sb.from('user_vault').upsert({
        user_id: session.user.id,
        username: meta.username || session.user.email.split('@')[0],
        display_name: meta.display_name || meta.username || 'User',
        library: Array.isArray(library) ? library : [],
        history: Array.isArray(history) ? history : [],
        updated_at: new Date().toISOString()
      });
      if (error) throw error;
      return true;
    },

    async saveProfile({ displayName, avatarColor, avatarDataUrl }) {
      if (!sb) return false;
      const session = await this.getSession();
      if (!session || !session.user) return false;
      const patch = { updated_at: new Date().toISOString() };
      if (displayName !== undefined) patch.display_name = displayName;
      if (avatarColor !== undefined) patch.avatar_color = avatarColor;
      if (avatarDataUrl !== undefined) patch.avatar_data_url = avatarDataUrl;
      const { error } = await sb
        .from('user_vault')
        .update(patch)
        .eq('user_id', session.user.id);
      if (error) throw error;
      return true;
    },

    async deleteShortShares(ids) {
      if (!sb || !Array.isArray(ids) || ids.length === 0) return false;
      const cleanIds = ids.map(x => String(x || '').trim()).filter(Boolean);
      if (!cleanIds.length) return false;
      const { error } = await sb.rpc('delete_shared_exams', { share_ids: cleanIds });
      if (error) {
        await sb.from('shared_exams').delete().in('id', cleanIds);
      }
      return true;
    },

    async deleteShortShare(id) {
      return this.deleteShortShares(id ? [id] : []);
    },

    async deleteMyAccount(shareIds = []) {
      if (!sb) return false;
      const cleanIds = Array.isArray(shareIds) ? shareIds.map(x => String(x || '').trim()).filter(Boolean) : [];
      const { error } = await sb.rpc('delete_my_account', { share_ids: cleanIds });
      if (error) throw error;
      await sb.auth.signOut().catch(() => {});
      return true;
    }
  };
})();