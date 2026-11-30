/* ResearchBridge Research Community
   Registration with admin approval, discussion forum, private questions, researcher profiles,
   private messages and group chat (live), notifications and the administrator dashboard.
   Backend: Supabase (see supabase/schema.sql). All access rules are enforced by the database. */
(function () {
  'use strict';
  var C = window.SITE_CONFIG || {};
  var CC = C.community || {};
  if (CC.enabled === false) return;

  var SB_SRC = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.118.0/dist/umd/supabase.js';
  var CM_PAGES = ['community', 'ask', 'researchers', 'messages', 'register', 'login', 'profile', 'admin'];
  var DESIGNATIONS = ['Student', 'Researcher', 'PhD Scholar', 'Postdoctoral Researcher', 'Professor', 'Industry Professional', 'Other'];
  var EDUCATION = ["Bachelor's", "Master's", 'MPhil', 'PhD', 'Other'];
  var KINDS = { question: 'Question', discussion: 'Discussion', idea: 'Research idea', software: 'Software help', methodology: 'Methods' };
  var STATUS_LABEL = { pending: 'Pending approval', approved: 'Approved', rejected: 'Rejected', info_requested: 'More information requested', suspended: 'Suspended', banned: 'Banned' };
  var MAX_FILE = 10 * 1024 * 1024;
  var COUNTRIES = 'Afghanistan,Albania,Algeria,Argentina,Armenia,Australia,Austria,Azerbaijan,Bahrain,Bangladesh,Belarus,Belgium,Bhutan,Bolivia,Bosnia and Herzegovina,Botswana,Brazil,Brunei,Bulgaria,Cambodia,Cameroon,Canada,Chile,China,Colombia,Costa Rica,Croatia,Cuba,Cyprus,Czech Republic,Denmark,Ecuador,Egypt,Estonia,Ethiopia,Finland,France,Georgia,Germany,Ghana,Greece,Hong Kong,Hungary,Iceland,India,Indonesia,Iran,Iraq,Ireland,Israel,Italy,Japan,Jordan,Kazakhstan,Kenya,Kuwait,Kyrgyzstan,Laos,Latvia,Lebanon,Libya,Lithuania,Luxembourg,Macau,Malaysia,Maldives,Malta,Mexico,Moldova,Mongolia,Morocco,Myanmar,Nepal,Netherlands,New Zealand,Nigeria,North Macedonia,Norway,Oman,Pakistan,Palestine,Panama,Peru,Philippines,Poland,Portugal,Qatar,Romania,Russia,Rwanda,Saudi Arabia,Serbia,Singapore,Slovakia,Slovenia,South Africa,South Korea,Spain,Sri Lanka,Sudan,Sweden,Switzerland,Syria,Taiwan,Tajikistan,Tanzania,Thailand,Tunisia,Turkey,Turkmenistan,Uganda,Ukraine,United Arab Emirates,United Kingdom,United States,Uruguay,Uzbekistan,Venezuela,Vietnam,Yemen,Zambia,Zimbabwe'.split(',');

  /* ---------------- small helpers ---------------- */
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function linkify(s) {
    return esc(s).replace(/(https?:\/\/[^\s<]+[^\s<.,;:!?)\]'"])/g, '<a href="$1" target="_blank" rel="noopener nofollow ugc">$1</a>').replace(/\n/g, '<br>');
  }
  function initials(n) { return String(n || '?').trim().split(/\s+/).filter(Boolean).slice(0, 2).map(function (w) { return w.charAt(0).toUpperCase(); }).join('') || '?'; }
  function avatar(p, size) {
    size = size || 40;
    var st = 'width:' + size + 'px;height:' + size + 'px;font-size:' + Math.round(size * 0.38) + 'px';
    if (p && p.photo_url) return '<img class="cm-av" src="' + esc(p.photo_url) + '" alt="" style="' + st + '" loading="lazy">';
    return '<span class="cm-av cm-av-i" style="' + st + '" aria-hidden="true">' + esc(initials(p && p.full_name)) + '</span>';
  }
  function ago(t) {
    if (!t) return '';
    var d = (Date.now() - new Date(t).getTime()) / 1000;
    if (d < 60) return 'just now';
    if (d < 3600) return Math.floor(d / 60) + ' min ago';
    if (d < 86400) return Math.floor(d / 3600) + ' h ago';
    if (d < 86400 * 7) return Math.floor(d / 86400) + ' d ago';
    return new Date(t).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
  }
  function clock(t) { return new Date(t).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }); }
  function fileSize(n) { return n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'; }
  function params() {
    var q = location.search || '';
    var h = location.hash || '';
    if (h.indexOf('?') >= 0) q = h.slice(h.indexOf('?'));
    var o = {};
    q.replace(/^\?/, '').split('&').forEach(function (kv) { if (!kv) return; var i = kv.indexOf('='); o[decodeURIComponent(i < 0 ? kv : kv.slice(0, i))] = i < 0 ? '' : decodeURIComponent(kv.slice(i + 1).replace(/\+/g, ' ')); });
    return o;
  }
  function link(page, qs) {
    var s = qs ? '?' + Object.keys(qs).filter(function (k) { return qs[k] != null && qs[k] !== ''; }).map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(qs[k]); }).join('&') : '';
    if (s === '?') s = '';
    return window.RB_PATHS ? '/' + page + s : '#' + page + s;
  }
  function go(page, qs, replace) {
    var u = link(page, qs);
    if (window.RB_PATHS) { history[replace ? 'replaceState' : 'pushState'](null, '', u); if (window.RB_ROUTE) window.RB_ROUTE(); }
    else location.hash = u.slice(1);
  }
  function root(page) { return $('[data-cm-root="' + page + '"]'); }
  function msgErr(e) {
    var m = (e && (e.message || e.error_description || e.msg)) || String(e || 'Something went wrong');
    if (/Failed to fetch|NetworkError/i.test(m)) return 'Could not reach the community server. Please check your connection and try again.';
    if (/row-level security|permission denied/i.test(m)) return 'You do not have permission to do that.';
    return m;
  }
  function toast(text, kind) {
    var t = $('#cm-toast');
    if (!t) { t = document.createElement('div'); t.id = 'cm-toast'; t.className = 'cm-toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.textContent = text; t.className = 'cm-toast show' + (kind === 'err' ? ' err' : '');
    clearTimeout(toast._t); toast._t = setTimeout(function () { t.className = 'cm-toast'; }, 4200);
  }
  function confirmBox(text) { return window.confirm(text); }
  function opts(list, sel, blank) {
    return (blank ? '<option value="">' + esc(blank) + '</option>' : '') + list.map(function (o) {
      var v = typeof o === 'string' ? o : o[0], l = typeof o === 'string' ? o : o[1];
      return '<option value="' + esc(v) + '"' + (v === sel ? ' selected' : '') + '>' + esc(l) + '</option>';
    }).join('');
  }
  function splitList(s) { return String(s || '').split(/[,;\n]/).map(function (x) { return x.trim(); }).filter(Boolean); }
  function uuid() { return (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2); }
  function safeName(n) { return String(n || 'file').replace(/[^\w.\-]+/g, '_').slice(-80); }

  /* ---------------- Supabase client and session ---------------- */
  var sb = null, me = null, myPrivate = null, session = null, loadingClient = null;
  var categories = [], catName = {};
  var online = {}, presenceChannel = null, notifChannel = null, msgChannel = null;
  var unreadMsgs = 0, unreadNotifs = 0;

  function configured() { return !!(CC.supabaseUrl && CC.supabaseKey); }
  function loadScript(src) {
    return new Promise(function (res, rej) {
      if (window.supabase && window.supabase.createClient) return res();
      var s = document.createElement('script'); s.src = src; s.async = true;
      s.onload = function () { res(); }; s.onerror = function () { rej(new Error('Could not load the community library. Please check your connection.')); };
      document.head.appendChild(s);
    });
  }
  function client() {
    if (sb) return Promise.resolve(sb);
    if (!configured()) return Promise.reject(new Error('The community is not set up yet.'));
    if (loadingClient) return loadingClient;
    loadingClient = loadScript(CC.libUrl || SB_SRC).then(function () {
      sb = window.supabase.createClient(CC.supabaseUrl, CC.supabaseKey, {
        auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
      });
      sb.auth.onAuthStateChange(function (ev, s) {
        var had = !!session; session = s;
        if (ev === 'PASSWORD_RECOVERY') { recoveryMode = true; go('login', { reset: '1' }, true); return; }
        if (ev === 'SIGNED_OUT') { me = null; myPrivate = null; stopLive(); updateNav(); rerender(); }
        else if (ev === 'SIGNED_IN' && !had) { loadMe().then(function () { updateNav(); startLive(); rerender(); }); }
      });
      return sb.auth.getSession().then(function (r) { session = r.data.session; return loadMe(); }).then(function () {
        updateNav(); startLive(); return sb;
      });
    });
    return loadingClient;
  }
  function loadMe() {
    if (!session) { me = null; return Promise.resolve(null); }
    return sb.from('profiles').select('*').eq('id', session.user.id).maybeSingle().then(function (r) {
      me = r.data || null;
      return sb.from('private_info').select('email, phone').eq('user_id', session.user.id).maybeSingle();
    }).then(function (r) {
      myPrivate = (r && r.data) || null;
      if (me) {
        maybeUploadPendingPhoto();
        if (isApproved()) sb.rpc('touch_last_seen').then(function () {}, function () {});
      }
      return me;
    });
  }
  function emailVerified() { return !!(session && session.user && session.user.email_confirmed_at); }
  function isApproved() { return !!(me && me.status === 'approved' && emailVerified()); }
  function isAdmin() { return isApproved() && me.role === 'admin'; }
  function loadCategories() {
    if (categories.length) return Promise.resolve(categories);
    return sb.from('categories').select('*').order('sort').then(function (r) {
      categories = r.data || []; categories.forEach(function (c) { catName[c.slug] = c.name; }); return categories;
    });
  }

  // A photo chosen at registration is kept (small) with the sign-up and uploaded after the first login.
  function maybeUploadPendingPhoto() {
    var m = session && session.user && session.user.user_metadata;
    if (!m || !m.photo_data || (me && me.photo_url)) return;
    fetch(m.photo_data).then(function (r) { return r.blob(); }).then(function (blob) {
      return uploadAvatar(blob);
    }).then(function () { return sb.auth.updateUser({ data: { photo_data: null } }); }).catch(function () {});
  }
  function uploadAvatar(blob) {
    var path = session.user.id + '/avatar-' + Date.now() + '.jpg';
    return sb.storage.from('avatars').upload(path, blob, { contentType: 'image/jpeg', upsert: true }).then(function (r) {
      if (r.error) throw r.error;
      var url = sb.storage.from('avatars').getPublicUrl(path).data.publicUrl;
      return sb.from('profiles').update({ photo_url: url }).eq('id', session.user.id).then(function (u) { if (u.error) throw u.error; if (me) me.photo_url = url; return url; });
    });
  }
  function resizeImage(file, max) {
    return new Promise(function (res, rej) {
      if (!file || !/^image\//.test(file.type)) return rej(new Error('Please choose a JPG or PNG image.'));
      var img = new Image(), url = URL.createObjectURL(file);
      img.onload = function () {
        var s = Math.min(1, max / Math.max(img.width, img.height));
        var c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
        res(c.toDataURL('image/jpeg', 0.82));
      };
      img.onerror = function () { rej(new Error('That image could not be read.')); };
      img.src = url;
    });
  }
  function dataUrlToBlob(d) { return fetch(d).then(function (r) { return r.blob(); }); }

  /* ---------------- header: account links, unread badges, notifications ---------------- */
  function updateNav() {
    var box = $('#cm-account'); if (!box) return;
    if (!session || !me) {
      box.innerHTML = '<a href="' + link('login') + '" data-route="login">Login</a><a href="' + link('register') + '" data-route="register" class="cm-register">Register</a>';
    } else {
      box.innerHTML = (isApproved() ? '<a href="' + link('messages') + '" data-route="messages">Messages <span class="count" id="cm-msg-count"' + (unreadMsgs ? '' : ' hidden') + '>' + unreadMsgs + '</span></a>'
        + '<button type="button" class="cm-bell" id="cm-bell" aria-haspopup="true" aria-expanded="false" title="Notifications"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15zM10 20a2 2 0 0 0 4 0" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg><span class="sr-only">Notifications</span><span class="count" id="cm-notif-count"' + (unreadNotifs ? '' : ' hidden') + '>' + unreadNotifs + '</span></button>' : '')
        + (isAdmin() ? '<a href="' + link('admin') + '" data-route="admin">Admin</a>' : '')
        + '<a href="' + link('profile') + '" data-route="profile" class="cm-me" aria-label="My Profile">' + avatar(me, 26) + '<span>My Profile</span></a>';
      var bell = $('#cm-bell'); if (bell) bell.addEventListener('click', toggleNotifPanel);
    }
    var page = currentPage();
    $$('#cm-account a').forEach(function (a) { if (a.dataset.route === page) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  }
  function setBadge(id, n) { var b = $(id); if (!b) return; b.textContent = n > 99 ? '99+' : n; b.hidden = !n; }

  function startLive() {
    if (!sb || !isApproved() || notifChannel) return;
    refreshUnread();
    notifChannel = sb.channel('notif-' + me.id)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: 'user_id=eq.' + me.id }, function (p) {
        unreadNotifs++; setBadge('#cm-notif-count', unreadNotifs);
        if (p.new && p.new.type !== 'message') toast(p.new.title);
      }).subscribe();
    msgChannel = sb.channel('inbox-' + me.id)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, function (p) {
        var m = p.new; if (!m || m.sender_id === me.id) return;
        if (chat.open === m.conversation_id && currentPage() === 'messages') { chat.onIncoming(m); return; }
        unreadMsgs++; setBadge('#cm-msg-count', unreadMsgs);
        if (currentPage() === 'messages') loadConversations();
        else toast('New message');
      }).subscribe();
    presenceChannel = sb.channel('online-members', { config: { presence: { key: me.id } } });
    presenceChannel.on('presence', { event: 'sync' }, function () {
      var st = presenceChannel.presenceState(); online = {};
      Object.keys(st).forEach(function (k) { online[k] = true; });
      $$('[data-online]').forEach(function (el) { var on = !!online[el.getAttribute('data-online')]; el.classList.toggle('on', on); el.title = on ? 'Online' : 'Offline'; var t = el.querySelector('.cm-ol-t'); if (t) t.textContent = on ? 'Online' : 'Offline'; });
    }).subscribe(function (status) { if (status === 'SUBSCRIBED') presenceChannel.track({ at: new Date().toISOString() }); });
  }
  function stopLive() {
    [notifChannel, msgChannel, presenceChannel, chat.channel].forEach(function (c) { if (c && sb) sb.removeChannel(c); });
    notifChannel = msgChannel = presenceChannel = chat.channel = null; online = {}; unreadMsgs = unreadNotifs = 0;
  }
  function refreshUnread() {
    if (!isApproved()) return;
    sb.rpc('my_conversations').then(function (r) {
      unreadMsgs = (r.data || []).reduce(function (s, c) { return s + Number(c.unread || 0); }, 0); setBadge('#cm-msg-count', unreadMsgs);
    });
    sb.from('notifications').select('id', { count: 'exact', head: true }).is('read_at', null).then(function (r) { unreadNotifs = r.count || 0; setBadge('#cm-notif-count', unreadNotifs); });
  }
  function onlineDot(id, withText) {
    return '<span class="cm-ol' + (online[id] ? ' on' : '') + '" data-online="' + esc(id) + '" title="' + (online[id] ? 'Online' : 'Offline') + '">' + (withText ? '<span class="cm-ol-t">' + (online[id] ? 'Online' : 'Offline') + '</span>' : '') + '</span>';
  }
  function toggleNotifPanel(e) {
    e.stopPropagation();
    var p = $('#cm-notif-panel');
    if (p) { p.remove(); $('#cm-bell').setAttribute('aria-expanded', 'false'); return; }
    p = document.createElement('div'); p.id = 'cm-notif-panel'; p.className = 'cm-notif-panel';
    p.innerHTML = '<div class="cm-np-head"><strong>Notifications</strong><button class="btn btn-quiet btn-sm" type="button" data-markall>Mark all read</button></div><div class="cm-np-list"><p class="muted small">Loading…</p></div>';
    $('#cm-bell').after(p); $('#cm-bell').setAttribute('aria-expanded', 'true');
    sb.from('notifications').select('*').order('created_at', { ascending: false }).limit(30).then(function (r) {
      var list = r.data || [];
      $('.cm-np-list', p).innerHTML = list.length ? list.map(function (n) {
        return '<a class="cm-np-item' + (n.read_at ? '' : ' unread') + '" href="' + esc(n.link ? (window.RB_PATHS ? n.link : '#' + n.link.replace(/^\//, '')) : link('community')) + '" data-nid="' + n.id + '"><strong>' + esc(n.title) + '</strong>' + (n.body ? '<span>' + esc(n.body) + '</span>' : '') + '<time>' + ago(n.created_at) + '</time></a>';
      }).join('') : '<p class="muted small">No notifications yet.</p>';
    });
    p.addEventListener('click', function (ev) {
      var a = ev.target.closest('[data-nid]');
      if (a) { sb.from('notifications').update({ read_at: new Date().toISOString() }).eq('id', a.getAttribute('data-nid')).then(refreshUnread); p.remove(); }
      if (ev.target.closest('[data-markall]')) {
        sb.from('notifications').update({ read_at: new Date().toISOString() }).is('read_at', null).then(function () { unreadNotifs = 0; setBadge('#cm-notif-count', 0); $$('.cm-np-item', p).forEach(function (x) { x.classList.remove('unread'); }); });
      }
    });
  }
  document.addEventListener('click', function (e) { var p = $('#cm-notif-panel'); if (p && !p.contains(e.target) && !e.target.closest('#cm-bell')) p.remove(); });

  /* ---------------- page routing ---------------- */
  var recoveryMode = false;
  function currentPage() {
    var vis = $$('.page').filter(function (p) { return !p.hidden; })[0];
    return vis ? vis.id.replace(/^page-/, '') : '';
  }
  function rerender() { var p = currentPage(); if (CM_PAGES.indexOf(p) >= 0) render(p); }
  function subnav(active) {
    if (!isApproved()) return '';
    var items = [['community', 'Forum'], ['ask', 'Ask a Question'], ['researchers', 'Find Researchers'], ['messages', 'Messages'], ['profile', 'My Profile']];
    if (isAdmin()) items.push(['admin', 'Admin']);
    return '<nav class="cm-subnav" aria-label="Community">' + items.map(function (i) {
      return '<a href="' + link(i[0]) + '"' + (i[0] === active ? ' aria-current="page"' : '') + '>' + i[1] + '</a>';
    }).join('') + '</nav>';
  }
  function render(page) {
    var r = root(page); if (!r) return;
    if (!configured()) { r.innerHTML = '<div class="empty-state"><h2>Coming soon</h2><p>The Research Community is being set up. Please check back soon.</p></div>'; return; }
    client().then(function () {
      r.onclick = null;
      if (page === 'register') return renderRegister(r);
      if (page === 'login') return renderLogin(r);
      if (page === 'profile') return gate(r, page, true) && renderProfile(r);
      if (!gate(r, page)) return;
      ({ community: renderForum, ask: renderAsk, researchers: renderResearchers, messages: renderMessages, admin: renderAdmin })[page](r);
    }).catch(function (e) { r.innerHTML = '<div class="error-state"><h2>Something went wrong</h2><p>' + esc(msgErr(e)) + '</p></div>'; });
  }
  // Shows the right message when someone is not (yet) allowed in. Returns true when the page may render.
  function gate(r, page, allowPendingSelf) {
    var p = params();
    if (!session) {
      r.innerHTML = '<div class="cm-gate"><h2>Members only</h2><p>The Research Community is open to approved students, researchers and professors. Log in, or register and our team will review your application.</p>'
        + '<div class="row"><a class="btn btn-primary" href="' + link('login', { next: page + (p.post ? '?post=' + p.post : '') }) + '">Log in</a><a class="btn btn-secondary" href="' + link('register') + '">Register</a></div></div>';
      return false;
    }
    if (!me) { r.innerHTML = '<div class="error-state"><h2>Profile not found</h2><p>Your account has no community profile. Please contact ' + esc(C.contactEmail || 'the administrator') + '.</p></div>'; return false; }
    if (page === 'admin' && !isAdmin()) { r.innerHTML = '<div class="error-state"><h2>Administrators only</h2><p>This page is only for the ResearchBridge administrator.</p></div>'; return false; }
    if (isApproved()) return true;
    if (allowPendingSelf && ['pending', 'info_requested'].indexOf(me.status) >= 0) return true;
    r.innerHTML = statusCard();
    bindStatusCard(r);
    return false;
  }
  function statusCard() {
    var h = '<div class="cm-gate">';
    if (!emailVerified()) {
      h += '<h2>Please verify your email</h2><p>We sent a verification link to <strong>' + esc(session.user.email) + '</strong>. Open it to confirm your address. Your application is reviewed by our team after that.</p>'
        + '<div class="row"><button class="btn btn-secondary" type="button" data-resend>Send the link again</button></div><p class="small status" data-resend-st></p>';
    } else if (me.status === 'pending') {
      h += '<h2>Your application is waiting for approval</h2><p>Thank you for registering. The ResearchBridge team reviews every application and will email you at <strong>' + esc(session.user.email) + '</strong> when your account is approved.</p>'
        + '<p class="small muted">You can complete your profile while you wait.</p><div class="row"><a class="btn btn-secondary" href="' + link('profile') + '">Edit my profile</a></div>';
    } else if (me.status === 'info_requested') {
      h += '<h2>We need a little more information</h2>' + (me.admin_note ? '<p class="cm-note"><strong>Message from the administrator:</strong><br>' + linkify(me.admin_note) + '</p>' : '')
        + '<p>Please update your profile and save it. Your application then goes back to our team.</p><div class="row"><a class="btn btn-primary" href="' + link('profile') + '">Update my profile</a></div>';
    } else if (me.status === 'rejected') {
      h += '<h2>Registration not approved</h2><p>We are not able to approve this registration.' + (me.admin_note ? '</p><p class="cm-note">' + linkify(me.admin_note) : '') + '</p><p class="small">Questions? Email <a href="mailto:' + esc(C.contactEmail) + '">' + esc(C.contactEmail) + '</a>.</p>';
    } else {
      h += '<h2>Account ' + esc(me.status) + '</h2><p>Your community access is ' + (me.status === 'banned' ? 'closed' : 'suspended') + '.' + (me.admin_note ? '</p><p class="cm-note">' + linkify(me.admin_note) : '') + '</p><p class="small">Questions? Email <a href="mailto:' + esc(C.contactEmail) + '">' + esc(C.contactEmail) + '</a>.</p>';
    }
    return h + '<div class="row"><button class="btn btn-quiet btn-sm" type="button" data-logout>Log out</button></div></div>';
  }
  function bindStatusCard(r) {
    var rs = $('[data-resend]', r);
    if (rs) rs.addEventListener('click', function () {
      rs.disabled = true;
      sb.auth.resend({ type: 'signup', email: session.user.email, options: { emailRedirectTo: siteBase() + '/login?verified=1' } }).then(function (x) {
        $('[data-resend-st]', r).textContent = x.error ? msgErr(x.error) : 'Sent. Please check your inbox and spam folder.'; rs.disabled = false;
      });
    });
    var lo = $('[data-logout]', r); if (lo) lo.addEventListener('click', logout);
  }
  function siteBase() {
    if (window.RB_PATHS) return location.origin;
    return String(C.siteUrl || location.origin).replace(/\/$/, '');
  }
  function logout() { sb.auth.signOut().then(function () { go('login'); toast('You are logged out.'); }); }

  document.addEventListener('rb:route', function (e) {
    var page = e.detail && e.detail.page;
    var nav = $('[data-cm-nav]');
    if (nav) { if (['community', 'ask', 'researchers', 'messages'].indexOf(page) >= 0) nav.setAttribute('aria-current', 'page'); }
    if (CM_PAGES.indexOf(page) >= 0) render(page);
    else if (chat.channel && sb) { sb.removeChannel(chat.channel); chat.channel = null; chat.open = null; }
    updateNavCurrent(page);
  });
  function updateNavCurrent(page) {
    $$('#cm-account a').forEach(function (a) { if (a.dataset.route === page) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  }

  /* ---------------- registration ---------------- */
  function renderRegister(r) {
    if (session && me) {
      r.innerHTML = '<div class="cm-gate"><h2>You already have an account</h2><p>You are logged in as <strong>' + esc(session.user.email) + '</strong>.</p><div class="row"><a class="btn btn-primary" href="' + link(isApproved() ? 'community' : 'profile') + '">' + (isApproved() ? 'Open the community' : 'My profile') + '</a><button class="btn btn-quiet" type="button" data-logout>Log out</button></div></div>';
      $('[data-logout]', r).addEventListener('click', logout); return;
    }
    loadCategories().then(function () {
      r.innerHTML = '<form class="cm-form cm-card" id="cm-reg" novalidate>'
        + '<div class="notice"><span>Every registration is reviewed by the ResearchBridge team. After you register, <strong>verify your email</strong>; you can use the community once your account is <strong>approved</strong>. Your email and cell number are never shown to other members.</span></div>'
        + '<h2>About you</h2>'
        + '<div class="grid-2">'
        + fld('rg-name', 'Full name', '<input id="rg-name" required autocomplete="name" maxlength="120">')
        + fld('rg-photo', 'Profile photograph <span class="muted">(optional)</span>', '<input id="rg-photo" type="file" accept="image/jpeg,image/png,image/webp">')
        + fld('rg-aff', 'University or institution', '<input id="rg-aff" required maxlength="200" autocomplete="organization">')
        + fld('rg-dept', 'Department', '<input id="rg-dept" required maxlength="160">')
        + fld('rg-country', 'Country', '<input id="rg-country" required list="cm-countries" maxlength="80" autocomplete="country-name"><datalist id="cm-countries">' + COUNTRIES.map(function (c) { return '<option value="' + esc(c) + '">'; }).join('') + '</datalist>')
        + fld('rg-desig', 'Designation', '<select id="rg-desig" required>' + opts(DESIGNATIONS, '', 'Choose…') + '</select>')
        + fld('rg-edu', 'Education level', '<select id="rg-edu" required>' + opts(EDUCATION, '', 'Choose…') + '</select>')
        + fld('rg-phone', 'Cell number <span class="muted">(private)</span>', '<input id="rg-phone" type="tel" required autocomplete="tel" maxlength="40" placeholder="+886 912 345 678">')
        + '</div>'
        + fld('rg-fields', 'Research fields and interests <span class="muted">(separate with commas)</span>', '<input id="rg-fields" required maxlength="600" placeholder="e.g. Photocatalysis, DFT, CO₂ reduction">'
          + '<div class="cm-chips" id="rg-chips">' + categories.filter(function (c) { return c.slug !== 'other'; }).map(function (c) { return '<button type="button" class="chip" data-addfield="' + esc(c.name) + '">+ ' + esc(c.name) + '</button>'; }).join('') + '</div>')
        + '<div class="grid-2">'
        + fld('rg-scholar', 'Google Scholar profile <span class="muted">(optional)</span>', '<input id="rg-scholar" type="url" maxlength="300" placeholder="https://scholar.google.com/citations?user=…">')
        + fld('rg-orcid', 'ORCID iD <span class="muted">(optional)</span>', '<input id="rg-orcid" maxlength="19" placeholder="0000-0002-1825-0097">')
        + '</div>'
        + '<h2>Your login</h2><div class="grid-2">'
        + fld('rg-email', 'Email address', '<input id="rg-email" type="email" required autocomplete="email">')
        + '<div></div>'
        + fld('rg-pass', 'Password <span class="muted">(at least 8 characters)</span>', '<input id="rg-pass" type="password" required minlength="8" autocomplete="new-password">')
        + fld('rg-pass2', 'Confirm password', '<input id="rg-pass2" type="password" required minlength="8" autocomplete="new-password">')
        + '</div>'
        + '<label class="hp" aria-hidden="true">Leave empty <input id="rg-hp" tabindex="-1" autocomplete="off"></label>'
        + '<label class="check cm-terms"><input type="checkbox" id="rg-terms" required> <span>I have read and accept the <a href="' + link('privacy') + '#privacy-community" target="_blank">privacy policy</a> and the <a href="' + link('privacy') + '#guidelines" target="_blank">community guidelines</a>.</span></label>'
        + '<p class="err" id="rg-err" role="alert"></p>'
        + '<div class="row"><button class="btn btn-primary" type="submit">Create my account</button><span class="small muted">Already registered? <a href="' + link('login') + '">Log in</a></span></div>'
        + '</form>';
      var f = $('#cm-reg');
      $('#rg-chips').addEventListener('click', function (e) {
        var b = e.target.closest('[data-addfield]'); if (!b) return;
        var cur = splitList($('#rg-fields').value), v = b.getAttribute('data-addfield');
        if (cur.indexOf(v) < 0) cur.push(v); $('#rg-fields').value = cur.join(', '); b.disabled = true;
      });
      f.addEventListener('submit', function (e) {
        e.preventDefault();
        var err = $('#rg-err'); err.textContent = '';
        if ($('#rg-hp').value) return;
        var v = function (id) { return $('#' + id).value.trim(); };
        var bad = $$('[required]', f).filter(function (el) { return el.type === 'checkbox' ? !el.checked : !el.value.trim(); });
        $$('.invalid', f).forEach(function (el) { el.classList.remove('invalid'); });
        if (bad.length) { bad.forEach(function (el) { el.classList.add('invalid'); }); err.textContent = 'Please fill in every required field' + (bad[0].id === 'rg-terms' ? ' and accept the privacy policy and guidelines.' : '.'); bad[0].focus(); return; }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v('rg-email'))) { err.textContent = 'Please enter a valid email address.'; $('#rg-email').focus(); return; }
        if (v('rg-pass').length < 8) { err.textContent = 'Your password must have at least 8 characters.'; $('#rg-pass').focus(); return; }
        if (v('rg-pass') !== v('rg-pass2')) { err.textContent = 'The two passwords do not match.'; $('#rg-pass2').focus(); return; }
        var orcid = v('rg-orcid').replace(/^https?:\/\/orcid\.org\//, '');
        if (orcid && !/^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/.test(orcid)) { err.textContent = 'ORCID iD should look like 0000-0002-1825-0097.'; $('#rg-orcid').focus(); return; }
        if (v('rg-scholar') && !/^https?:\/\//.test(v('rg-scholar'))) { err.textContent = 'Google Scholar profile should be a link starting with https://'; $('#rg-scholar').focus(); return; }
        var btn = f.querySelector('button[type="submit"]'); btn.disabled = true; btn.textContent = 'Creating your account…';
        var photoFile = $('#rg-photo').files[0];
        var photoP = photoFile ? resizeImage(photoFile, 320).catch(function () { return null; }) : Promise.resolve(null);
        photoP.then(function (photo) {
          return sb.auth.signUp({
            email: v('rg-email'), password: v('rg-pass'),
            options: {
              emailRedirectTo: siteBase() + '/login?verified=1',
              data: {
                full_name: v('rg-name'), affiliation: v('rg-aff'), department: v('rg-dept'), country: v('rg-country'),
                designation: v('rg-desig'), education: v('rg-edu'), phone: v('rg-phone'), research_fields: splitList(v('rg-fields')).slice(0, 20),
                scholar_url: v('rg-scholar'), orcid: orcid, accepted_terms: 'true', photo_data: photo || undefined
              }
            }
          });
        }).then(function (res) {
          if (res.error) throw res.error;
          var u = res.data && res.data.user;
          if (u && Array.isArray(u.identities) && u.identities.length === 0) throw new Error('An account with this email already exists. Please log in, or use "Forgot password".');
          r.innerHTML = '<div class="cm-gate cm-done"><h2>Thank you for registering</h2>'
            + '<ol class="cm-steps"><li><strong>Verify your email.</strong> We sent a link to <strong>' + esc(v('rg-email')) + '</strong>. Please open it (check your spam folder too).</li>'
            + '<li><strong>Wait for approval.</strong> The ResearchBridge team reviews your application and emails you when your account is approved.</li>'
            + '<li><strong>Join the community.</strong> Then log in to ask questions, discuss and message other researchers.</li></ol></div>';
          if (res.data.session) { session = res.data.session; loadMe().then(updateNav); }
          window.scrollTo(0, 0);
        }).catch(function (e2) {
          btn.disabled = false; btn.textContent = 'Create my account';
          var m = msgErr(e2);
          if (/already registered/i.test(m)) m = 'An account with this email already exists. Please log in, or use "Forgot password".';
          err.textContent = m;
        });
      });
    });
  }
  function fld(id, label, control) { return '<div class="field"><label for="' + id + '">' + label + '</label>' + control + '</div>'; }

  /* ---------------- login, verification and password reset ---------------- */
  function renderLogin(r) {
    var p = params();
    if (recoveryMode || p.reset === '1' && session) {
      r.innerHTML = '<form class="cm-form cm-card cm-narrow" id="cm-newpass" novalidate><h2>Choose a new password</h2>'
        + fld('np-1', 'New password <span class="muted">(at least 8 characters)</span>', '<input id="np-1" type="password" minlength="8" required autocomplete="new-password">')
        + fld('np-2', 'Confirm new password', '<input id="np-2" type="password" minlength="8" required autocomplete="new-password">')
        + '<p class="err" id="np-err" role="alert"></p><button class="btn btn-primary" type="submit">Save new password</button></form>';
      $('#cm-newpass').addEventListener('submit', function (e) {
        e.preventDefault();
        var a = $('#np-1').value, b = $('#np-2').value;
        if (a.length < 8) { $('#np-err').textContent = 'At least 8 characters, please.'; return; }
        if (a !== b) { $('#np-err').textContent = 'The passwords do not match.'; return; }
        sb.auth.updateUser({ password: a }).then(function (x) {
          if (x.error) { $('#np-err').textContent = msgErr(x.error); return; }
          recoveryMode = false; toast('Your password has been changed.'); go(isApproved() ? 'community' : 'profile', null, true);
        });
      });
      return;
    }
    if (session && me) { go(p.next ? p.next.split('?')[0] : (isApproved() ? 'community' : 'profile'), p.next && p.next.indexOf('?post=') > 0 ? { post: p.next.split('=')[1] } : null, true); return; }
    var verifiedMsg = (p.verified || p.code) ? '<div class="notice"><span><strong>Your email address is verified.</strong> Please log in. If your account is still waiting for approval, we will email you when it is approved.</span></div>' : '';
    if (p.error_description) verifiedMsg = '<div class="notice cm-warn"><span>' + esc(p.error_description) + ' You can ask for a new link below.</span></div>';
    r.innerHTML = '<form class="cm-form cm-card cm-narrow" id="cm-login" novalidate>' + verifiedMsg
      + fld('li-email', 'Email address', '<input id="li-email" type="email" required autocomplete="email">')
      + fld('li-pass', 'Password', '<input id="li-pass" type="password" required autocomplete="current-password">')
      + '<p class="err" id="li-err" role="alert"></p>'
      + '<div class="row"><button class="btn btn-primary" type="submit">Log in</button><button class="btn btn-quiet btn-sm" type="button" id="li-forgot">Forgot password?</button></div>'
      + '<p class="small muted">New here? <a href="' + link('register') + '">Register for the Research Community</a>.</p>'
      + '<div class="cm-resend" id="li-resend" hidden><p class="small">Didn\'t get the verification email?</p><button class="btn btn-secondary btn-sm" type="button" id="li-resend-btn">Send verification email again</button></div>'
      + '<p class="small status" id="li-st" role="status"></p></form>';
    $('#cm-login').addEventListener('submit', function (e) {
      e.preventDefault();
      var email = $('#li-email').value.trim(), pass = $('#li-pass').value, err = $('#li-err'); err.textContent = '';
      if (!email || !pass) { err.textContent = 'Please enter your email and password.'; return; }
      var btn = this.querySelector('button[type="submit"]'); btn.disabled = true;
      sb.auth.signInWithPassword({ email: email, password: pass }).then(function (x) {
        btn.disabled = false;
        if (x.error) {
          var m = msgErr(x.error);
          if (/not confirmed/i.test(m)) { m = 'Please verify your email address first. Open the link we sent you.'; $('#li-resend').hidden = false; }
          else if (/invalid login/i.test(m)) m = 'The email or password is not correct.';
          err.textContent = m; return;
        }
        session = x.data.session;
        return loadMe().then(function () {
          updateNav(); startLive();
          go(p.next ? p.next.split('?')[0] : (isApproved() ? 'community' : 'profile'), p.next && p.next.indexOf('?post=') > 0 ? { post: p.next.split('=')[1] } : null, true);
        });
      });
    });
    $('#li-forgot').addEventListener('click', function () {
      var email = $('#li-email').value.trim();
      if (!email) { $('#li-err').textContent = 'Type your email address above, then press "Forgot password?" again.'; $('#li-email').focus(); return; }
      sb.auth.resetPasswordForEmail(email, { redirectTo: siteBase() + '/login?reset=1' }).then(function (x) {
        $('#li-st').textContent = x.error ? msgErr(x.error) : 'If an account exists for ' + email + ', we have emailed a link to reset the password.';
      });
    });
    $('#li-resend-btn').addEventListener('click', function () {
      var email = $('#li-email').value.trim(); if (!email) return;
      sb.auth.resend({ type: 'signup', email: email, options: { emailRedirectTo: siteBase() + '/login?verified=1' } }).then(function (x) {
        $('#li-st').textContent = x.error ? msgErr(x.error) : 'Verification email sent. Please check your inbox and spam folder.';
      });
    });
  }

  /* ---------------- shared: people cards, attachments, reports ---------------- */
  var peopleCache = {};
  function loadPeople(ids) {
    ids = ids.filter(function (id, i) { return id && ids.indexOf(id) === i && !peopleCache[id]; });
    if (!ids.length) return Promise.resolve();
    return sb.rpc('people_cards', { ids: ids }).then(function (r) { (r.data || []).forEach(function (p) { peopleCache[p.id] = p; }); });
  }
  function personName(id) { var p = peopleCache[id]; return p ? p.full_name : 'Member'; }
  function personLink(id) {
    var p = peopleCache[id] || {};
    return '<a class="cm-person" href="' + link('profile', { id: id }) + '">' + avatar(p, 28) + '<span>' + esc(p.full_name || 'Member') + (p.role === 'admin' ? ' <span class="tag tag-oa">Admin</span>' : '') + '</span></a>';
  }
  function uploadFiles(files, extra) {
    files = Array.prototype.slice.call(files || []);
    var tooBig = files.filter(function (f) { return f.size > MAX_FILE; });
    if (tooBig.length) return Promise.reject(new Error(tooBig[0].name + ' is larger than 10 MB.'));
    return files.reduce(function (p, f) {
      return p.then(function (done) {
        var path = me.id + '/' + uuid() + '-' + safeName(f.name);
        return sb.storage.from('attachments').upload(path, f, { contentType: f.type || 'application/octet-stream' }).then(function (u) {
          if (u.error) throw new Error(f.name + ': ' + msgErr(u.error));
          var row = Object.assign({ path: path, file_name: f.name.slice(0, 200), mime: f.type || '', size: f.size }, extra);
          return sb.from('attachments').insert(row).select().single().then(function (a) { if (a.error) throw a.error; done.push(a.data); return done; });
        });
      });
    }, Promise.resolve([]));
  }
  function attachmentsHtml(list) {
    if (!list || !list.length) return '';
    return '<ul class="cm-files">' + list.map(function (a) {
      var img = /^image\//.test(a.mime || '');
      return '<li><button type="button" class="linkish" data-file="' + esc(a.path) + '" data-img="' + (img ? 1 : 0) + '">📎 ' + esc(a.file_name) + '</button> <span class="muted small">' + fileSize(a.size || 0) + '</span></li>';
    }).join('') + '</ul>';
  }
  function bindFiles(container) {
    if (container._cmFiles) return; container._cmFiles = true;
    container.addEventListener('click', function (e) {
      var b = e.target.closest('[data-file]'); if (!b) return;
      sb.storage.from('attachments').createSignedUrl(b.getAttribute('data-file'), 300).then(function (r) {
        if (r.error) { toast(msgErr(r.error), 'err'); return; }
        window.open(r.data.signedUrl, '_blank', 'noopener');
      });
    });
  }
  function reportDialog(type, id) {
    var reason = window.prompt('Why are you reporting this ' + (type === 'user' ? 'member' : type) + '? (This goes privately to the administrator.)');
    if (!reason || reason.trim().length < 3) return;
    sb.from('reports').insert({ target_type: type, target_id: String(id), reason: reason.trim().slice(0, 2000) }).then(function (r) {
      toast(r.error ? msgErr(r.error) : 'Thank you. The administrator will review your report.', r.error ? 'err' : '');
    });
  }

  /* ---------------- forum ---------------- */
  var forum = { cat: '', q: '', sort: 'activity', kind: '', mine: '', page: 0, size: 20 };
  function renderForum(r) {
    var p = params();
    if (p.post) return renderPost(r, Number(p.post));
    if (p.announcement) return renderAnnouncement(r, Number(p.announcement));
    forum.cat = p.cat || ''; forum.q = p.q || ''; forum.sort = p.sort || 'activity'; forum.kind = p.kind || ''; forum.mine = p.view || ''; forum.page = 0;
    loadCategories().then(function () {
      r.innerHTML = subnav('community')
        + '<div class="cm-forum"><aside class="cm-cats" aria-label="Categories"><h2 class="cm-side-h">Categories</h2>'
        + '<a href="' + link('community') + '"' + (!forum.cat ? ' aria-current="true"' : '') + '>All discussions</a>'
        + categories.map(function (c) { return '<a href="' + link('community', { cat: c.slug }) + '"' + (forum.cat === c.slug ? ' aria-current="true"' : '') + '>' + esc(c.name) + '</a>'; }).join('')
        + '<h2 class="cm-side-h">My activity</h2><a href="' + link('community', { view: 'bookmarks' }) + '"' + (forum.mine === 'bookmarks' ? ' aria-current="true"' : '') + '>Bookmarks</a>'
        + '<a href="' + link('community', { view: 'mine' }) + '"' + (forum.mine === 'mine' ? ' aria-current="true"' : '') + '>My questions and posts</a>'
        + '</aside><div class="cm-main">'
        + '<div id="cm-ann"></div>'
        + '<form class="cm-toolbar" id="cm-fsearch" role="search"><label class="sr-only" for="cm-q">Search discussions</label><input id="cm-q" type="search" placeholder="Search questions and discussions" value="' + esc(forum.q) + '">'
        + '<select id="cm-kind" aria-label="Type">' + opts([['', 'All types']].concat(Object.keys(KINDS).map(function (k) { return [k, KINDS[k]]; })), forum.kind) + '</select>'
        + '<select id="cm-sort" aria-label="Sort">' + opts([['activity', 'Latest activity'], ['new', 'Newest'], ['liked', 'Most liked'], ['unanswered', 'Unanswered']], forum.sort) + '</select>'
        + '<button class="btn btn-secondary" type="submit">Search</button></form>'
        + '<div class="cm-actions"><a class="btn btn-primary" href="' + link('ask') + '">Ask a question</a><a class="btn btn-secondary" href="' + link('ask', { kind: 'discussion' }) + '">Start a discussion</a><a class="btn btn-secondary" href="' + link('ask', { kind: 'idea' }) + '">Share a research idea</a></div>'
        + '<h2 class="cm-list-h">' + esc(forum.mine === 'bookmarks' ? 'Your bookmarks' : forum.mine === 'mine' ? 'Your questions and posts' : forum.cat ? catName[forum.cat] : 'All discussions') + '</h2>'
        + '<div id="cm-posts" aria-live="polite"><p class="muted">Loading…</p></div><div class="row"><button class="btn btn-secondary" type="button" id="cm-more" hidden>Load more</button></div>'
        + '</div></div>';
      $('#cm-fsearch').addEventListener('submit', function (e) {
        e.preventDefault();
        go('community', { cat: forum.cat, q: $('#cm-q').value.trim(), kind: $('#cm-kind').value, sort: $('#cm-sort').value, view: forum.mine });
      });
      ['#cm-kind', '#cm-sort'].forEach(function (s) { $(s).addEventListener('change', function () { $('#cm-fsearch').requestSubmit ? $('#cm-fsearch').requestSubmit() : $('#cm-fsearch').dispatchEvent(new Event('submit')); }); });
      $('#cm-more').addEventListener('click', function () { forum.page++; loadPosts(true); });
      loadAnnouncements();
      loadPosts(false);
    });
  }
  function loadAnnouncements() {
    sb.from('announcements').select('id,title,body,created_at').order('created_at', { ascending: false }).limit(2).then(function (r) {
      var list = (r.data || []).filter(function (a) { return Date.now() - new Date(a.created_at).getTime() < 30 * 86400000; });
      var box = $('#cm-ann'); if (!box) return;
      box.innerHTML = list.map(function (a) { return '<div class="cm-ann"><span class="tag tag-oa">Announcement</span> <a href="' + link('community', { announcement: a.id }) + '"><strong>' + esc(a.title) + '</strong></a> <span class="muted small">' + ago(a.created_at) + '</span></div>'; }).join('');
    });
  }
  function renderAnnouncement(r, id) {
    sb.from('announcements').select('*').eq('id', id).maybeSingle().then(function (x) {
      var a = x.data;
      r.innerHTML = subnav('community') + '<p><a href="' + link('community') + '">← Back to the forum</a></p>' + (a ? '<article class="cm-card"><span class="tag tag-oa">Announcement</span><h2>' + esc(a.title) + '</h2><p class="muted small">' + clock(a.created_at) + '</p><div class="cm-body">' + linkify(a.body) + '</div></article>' : '<p>Announcement not found.</p>');
    });
  }
  function loadPosts(append) {
    var box = $('#cm-posts'); if (!box) return;
    var q;
    var base = 'id,title,kind,category,author_id,visibility,status,reply_count,like_count,created_at,last_activity_at,keywords';
    if (forum.mine === 'bookmarks') {
      q = sb.from('bookmarks').select('created_at, posts(' + base + ')').eq('user_id', me.id).order('created_at', { ascending: false });
    } else {
      q = sb.from('posts').select(base);
      if (forum.mine === 'mine') q = q.eq('author_id', me.id); else q = q.eq('visibility', 'public');
      if (forum.cat) q = q.eq('category', forum.cat);
      if (forum.kind) q = q.eq('kind', forum.kind);
      if (forum.q) q = q.textSearch('search', forum.q, { type: 'websearch', config: 'english' });
      if (forum.sort === 'unanswered') q = q.eq('reply_count', 0);
      q = q.order(forum.sort === 'new' ? 'created_at' : forum.sort === 'liked' ? 'like_count' : 'last_activity_at', { ascending: false });
    }
    q.range(forum.page * forum.size, forum.page * forum.size + forum.size - 1).then(function (res) {
      if (res.error) { box.innerHTML = '<p class="err">' + esc(msgErr(res.error)) + '</p>'; return; }
      var list = (res.data || []).map(function (x) { return x.posts || x; }).filter(Boolean);
      return loadPeople(list.map(function (p) { return p.author_id; })).then(function () {
        var html = list.map(postCard).join('');
        if (!append) box.innerHTML = html || '<div class="empty-state"><h2>' + (forum.q ? 'No matching discussions' : 'Nothing here yet') + '</h2><p>' + (forum.q ? 'Try other words, or ask the community.' : 'Be the first to ask a question or start a discussion.') + '</p><div class="row"><a class="btn btn-primary" href="' + link('ask') + '">Ask a question</a></div></div>';
        else box.insertAdjacentHTML('beforeend', html);
        $('#cm-more').hidden = list.length < forum.size;
      });
    });
  }
  function postCard(p) {
    return '<article class="cm-post">'
      + '<div class="cm-post-stats"><span><strong>' + p.reply_count + '</strong> ' + (p.reply_count === 1 ? 'reply' : 'replies') + '</span><span><strong>' + p.like_count + '</strong> likes</span></div>'
      + '<div class="cm-post-main"><h3><a href="' + link('community', { post: p.id }) + '">' + esc(p.title) + '</a></h3>'
      + '<div class="cm-meta"><span class="tag">' + esc(KINDS[p.kind] || p.kind) + '</span><a class="tag tag-oa" href="' + link('community', { cat: p.category }) + '">' + esc(catName[p.category] || p.category) + '</a>'
      + (p.visibility === 'private' ? '<span class="tag cm-tag-private">Private</span>' : '') + (p.status !== 'active' ? '<span class="tag">' + esc(p.status) + '</span>' : '')
      + '<span class="small muted">by ' + esc(personName(p.author_id)) + ' · ' + ago(p.last_activity_at || p.created_at) + '</span></div>'
      + ((p.keywords || []).length ? '<div class="cm-kw">' + p.keywords.map(function (k) { return '<span>#' + esc(k) + '</span>'; }).join('') + '</div>' : '')
      + '</div></article>';
  }

  function renderPost(r, id) {
    r.innerHTML = subnav('community') + '<p class="muted">Loading…</p>';
    Promise.all([
      loadCategories(),
      sb.from('posts').select('*').eq('id', id).maybeSingle(),
      sb.from('replies').select('*').eq('post_id', id).order('created_at'),
      sb.from('post_likes').select('user_id').eq('post_id', id).eq('user_id', me.id),
      sb.from('bookmarks').select('post_id').eq('post_id', id).eq('user_id', me.id)
    ]).then(function (res) {
      var p = res[1].data, replies = res[2].data || [];
      if (!p) { r.innerHTML = subnav('community') + '<div class="empty-state"><h2>Not found</h2><p>This post does not exist or you cannot see it.</p><a href="' + link('community') + '">Back to the forum</a></div>'; return; }
      var liked = (res[3].data || []).length > 0, saved = (res[4].data || []).length > 0;
      var ids = [p.author_id].concat(replies.map(function (x) { return x.author_id; }));
      var rids = replies.map(function (x) { return x.id; });
      return Promise.all([
        loadPeople(ids),
        sb.from('attachments').select('*').or('post_id.eq.' + id + (rids.length ? ',reply_id.in.(' + rids.join(',') + ')' : '')),
        rids.length ? sb.from('reply_likes').select('reply_id').eq('user_id', me.id).in('reply_id', rids) : Promise.resolve({ data: [] })
      ]).then(function (more) {
        var files = more[1].data || [], myReplyLikes = (more[2].data || []).map(function (x) { return x.reply_id; });
        var mine = p.author_id === me.id, admin = isAdmin();
        r.innerHTML = subnav('community') + '<p><a href="' + link('community', { cat: p.category }) + '">← ' + esc(catName[p.category] || 'Forum') + '</a></p>'
          + '<article class="cm-card cm-thread" id="cm-thread">'
          + '<div class="cm-meta"><span class="tag">' + esc(KINDS[p.kind] || p.kind) + '</span><span class="tag tag-oa">' + esc(catName[p.category] || p.category) + '</span>'
          + (p.visibility === 'private' ? '<span class="tag cm-tag-private">Private question · only you and the administrator can see it</span>' : '')
          + (p.status === 'closed' ? '<span class="tag">Closed</span>' : '') + (p.status === 'hidden' ? '<span class="tag cm-tag-private">Hidden by administrator</span>' : '') + '</div>'
          + '<h2 class="cm-title">' + esc(p.title) + '</h2>'
          + '<div class="cm-byline">' + personLink(p.author_id) + '<span class="muted small">' + clock(p.created_at) + (p.updated_at && new Date(p.updated_at) - new Date(p.created_at) > 60000 ? ' · edited' : '') + '</span></div>'
          + '<div class="cm-body" id="cm-post-body">' + linkify(p.body) + '</div>'
          + ((p.keywords || []).length ? '<div class="cm-kw">' + p.keywords.map(function (k) { return '<a href="' + link('community', { q: k }) + '">#' + esc(k) + '</a>'; }).join('') + '</div>' : '')
          + attachmentsHtml(files.filter(function (a) { return a.post_id === p.id; }))
          + '<div class="cm-bar">'
          + '<button class="btn btn-secondary btn-sm' + (liked ? ' on' : '') + '" type="button" data-like aria-pressed="' + liked + '">👍 <span>' + p.like_count + '</span></button>'
          + '<button class="btn btn-secondary btn-sm' + (saved ? ' on' : '') + '" type="button" data-save aria-pressed="' + saved + '">' + (saved ? '★ Bookmarked' : '☆ Bookmark') + '</button>'
          + (!mine ? '<button class="btn btn-quiet btn-sm" type="button" data-report-post>Report</button>' : '')
          + (mine ? '<button class="btn btn-quiet btn-sm" type="button" data-edit-post>Edit</button><button class="btn btn-quiet btn-sm" type="button" data-close-post>' + (p.status === 'closed' ? 'Reopen' : 'Close') + '</button>' : '')
          + (admin && !mine ? '<button class="btn btn-quiet btn-sm" type="button" data-hide-post>' + (p.status === 'hidden' ? 'Unhide' : 'Hide') + '</button>' : '')
          + ((mine || admin) ? '<button class="btn btn-quiet btn-sm danger-text" type="button" data-del-post>Delete</button>' : '')
          + '</div></article>'
          + '<h3 class="cm-list-h">' + replies.length + ' ' + (replies.length === 1 ? 'reply' : 'replies') + '</h3>'
          + '<div id="cm-replies">' + replies.map(function (x) { return replyHtml(x, files, myReplyLikes); }).join('') + '</div>'
          + (p.status === 'active' || admin ? '<form class="cm-card cm-form" id="cm-reply" novalidate><h3>Your reply</h3>'
            + '<label class="sr-only" for="cm-reply-text">Your reply</label><textarea id="cm-reply-text" rows="5" maxlength="20000" required placeholder="Share your answer, experience or references…"></textarea>'
            + '<div class="cm-file-row"><label class="btn btn-quiet btn-sm" for="cm-reply-files">📎 Attach files</label><input id="cm-reply-files" type="file" multiple class="sr-only"><span class="small muted" id="cm-reply-fl">PDF, images, Word, Excel, data (max 10 MB each). Share only files you have permission to share.</span></div>'
            + '<p class="err" id="cm-reply-err" role="alert"></p><button class="btn btn-primary" type="submit">Post reply</button></form>'
            : '<p class="muted">This discussion is closed to new replies.</p>');
        bindPost(r, p, liked, saved);
      });
    });
  }
  function replyHtml(x, files, myLikes) {
    var mine = x.author_id === me.id, liked = myLikes.indexOf(x.id) >= 0;
    return '<div class="cm-reply' + (x.status === 'hidden' ? ' cm-hidden' : '') + '" id="reply-' + x.id + '">'
      + '<div class="cm-byline">' + personLink(x.author_id) + '<span class="muted small">' + clock(x.created_at) + '</span>' + (x.status === 'hidden' ? '<span class="tag">Hidden</span>' : '') + '</div>'
      + '<div class="cm-body">' + linkify(x.body) + '</div>' + attachmentsHtml(files.filter(function (a) { return a.reply_id === x.id; }))
      + '<div class="cm-bar"><button class="btn btn-quiet btn-sm' + (liked ? ' on' : '') + '" type="button" data-like-reply="' + x.id + '" aria-pressed="' + liked + '">👍 <span>' + x.like_count + '</span></button>'
      + (!mine ? '<button class="btn btn-quiet btn-sm" type="button" data-report-reply="' + x.id + '">Report</button>' : '')
      + (isAdmin() && !mine ? '<button class="btn btn-quiet btn-sm" type="button" data-hide-reply="' + x.id + '" data-hidden="' + (x.status === 'hidden' ? 1 : 0) + '">' + (x.status === 'hidden' ? 'Unhide' : 'Hide') + '</button>' : '')
      + ((mine || isAdmin()) ? '<button class="btn btn-quiet btn-sm danger-text" type="button" data-del-reply="' + x.id + '">Delete</button>' : '')
      + '</div></div>';
  }
  function bindPost(r, p, liked, saved) {
    bindFiles(r);
    r.onclick = function (e) {
      var t = e.target.closest('button'); if (!t || !r.contains(t)) return;
      if (t.hasAttribute('data-like')) {
        var q = liked ? sb.from('post_likes').delete().eq('post_id', p.id).eq('user_id', me.id) : sb.from('post_likes').insert({ post_id: p.id });
        q.then(function (x) { if (x.error) return toast(msgErr(x.error), 'err'); liked = !liked; t.classList.toggle('on', liked); t.setAttribute('aria-pressed', liked); var s = t.querySelector('span'); s.textContent = Number(s.textContent) + (liked ? 1 : -1); });
      } else if (t.hasAttribute('data-save')) {
        var q2 = saved ? sb.from('bookmarks').delete().eq('post_id', p.id).eq('user_id', me.id) : sb.from('bookmarks').insert({ post_id: p.id });
        q2.then(function (x) { if (x.error) return toast(msgErr(x.error), 'err'); saved = !saved; t.classList.toggle('on', saved); t.textContent = saved ? '★ Bookmarked' : '☆ Bookmark'; });
      } else if (t.hasAttribute('data-report-post')) reportDialog('post', p.id);
      else if (t.hasAttribute('data-report-reply')) reportDialog('reply', t.getAttribute('data-report-reply'));
      else if (t.hasAttribute('data-close-post')) {
        sb.from('posts').update({ status: p.status === 'closed' ? 'active' : 'closed' }).eq('id', p.id).then(function (x) { if (x.error) return toast(msgErr(x.error), 'err'); renderPost(r, p.id); });
      } else if (t.hasAttribute('data-hide-post')) {
        sb.from('posts').update({ status: p.status === 'hidden' ? 'active' : 'hidden' }).eq('id', p.id).then(function (x) { if (x.error) return toast(msgErr(x.error), 'err'); renderPost(r, p.id); });
      } else if (t.hasAttribute('data-del-post')) {
        if (!confirmBox('Delete this post and all its replies? This cannot be undone.')) return;
        sb.from('posts').delete().eq('id', p.id).then(function (x) { if (x.error) return toast(msgErr(x.error), 'err'); toast('Deleted.'); go('community'); });
      } else if (t.hasAttribute('data-edit-post')) {
        var body = $('#cm-post-body');
        body.innerHTML = '<div class="cm-form"><input id="ed-title" maxlength="200" value="' + esc(p.title) + '"><textarea id="ed-body" rows="8" maxlength="20000">' + esc(p.body) + '</textarea><div class="row"><button class="btn btn-primary btn-sm" type="button" data-save-edit>Save</button><button class="btn btn-quiet btn-sm" type="button" data-cancel-edit>Cancel</button></div></div>';
      } else if (t.hasAttribute('data-save-edit')) {
        var nt = $('#ed-title').value.trim(), nb = $('#ed-body').value.trim();
        if (nt.length < 5 || !nb) return toast('Title (5+ characters) and text are needed.', 'err');
        sb.from('posts').update({ title: nt, body: nb }).eq('id', p.id).then(function (x) { if (x.error) return toast(msgErr(x.error), 'err'); renderPost(r, p.id); });
      } else if (t.hasAttribute('data-cancel-edit')) renderPost(r, p.id);
      else if (t.hasAttribute('data-like-reply')) {
        var rid = Number(t.getAttribute('data-like-reply')), on = t.classList.contains('on');
        var q3 = on ? sb.from('reply_likes').delete().eq('reply_id', rid).eq('user_id', me.id) : sb.from('reply_likes').insert({ reply_id: rid });
        q3.then(function (x) { if (x.error) return toast(msgErr(x.error), 'err'); t.classList.toggle('on', !on); var s = t.querySelector('span'); s.textContent = Number(s.textContent) + (on ? -1 : 1); });
      } else if (t.hasAttribute('data-hide-reply')) {
        sb.from('replies').update({ status: t.getAttribute('data-hidden') === '1' ? 'active' : 'hidden' }).eq('id', t.getAttribute('data-hide-reply')).then(function (x) { if (x.error) return toast(msgErr(x.error), 'err'); renderPost(r, p.id); });
      } else if (t.hasAttribute('data-del-reply')) {
        if (!confirmBox('Delete this reply?')) return;
        sb.from('replies').delete().eq('id', t.getAttribute('data-del-reply')).then(function (x) { if (x.error) return toast(msgErr(x.error), 'err'); renderPost(r, p.id); });
      }
    };
    var f = $('#cm-reply');
    if (f) {
      $('#cm-reply-files').addEventListener('change', function () { var fs = this.files; $('#cm-reply-fl').textContent = fs.length ? Array.prototype.map.call(fs, function (x) { return x.name; }).join(', ') : ''; });
      f.addEventListener('submit', function (e) {
        e.preventDefault();
        var text = $('#cm-reply-text').value.trim(), err = $('#cm-reply-err'); err.textContent = '';
        if (!text) { err.textContent = 'Please write your reply.'; return; }
        var btn = f.querySelector('button[type="submit"]'); btn.disabled = true;
        sb.from('replies').insert({ post_id: p.id, body: text }).select().single().then(function (x) {
          if (x.error) throw x.error;
          return uploadFiles($('#cm-reply-files').files, { reply_id: x.data.id });
        }).then(function () { toast('Reply posted.'); renderPost(r, p.id); }).catch(function (e2) { btn.disabled = false; err.textContent = msgErr(e2); });
      });
    }
  }

  /* ---------------- ask a question / start a discussion ---------------- */
  function renderAsk(r) {
    var p = params();
    loadCategories().then(function () {
      var kind = KINDS[p.kind] ? p.kind : 'question';
      r.innerHTML = subnav('ask') + '<form class="cm-form cm-card" id="cm-ask" novalidate>'
        + '<div class="grid-2">'
        + fld('ak-kind', 'What would you like to post?', '<select id="ak-kind">' + opts(Object.keys(KINDS).map(function (k) { return [k, KINDS[k]]; }), kind) + '</select>')
        + fld('ak-cat', 'Research category', '<select id="ak-cat" required>' + opts(categories.map(function (c) { return [c.slug, c.name]; }), p.cat || '', 'Choose a category…') + '</select>')
        + '</div>'
        + fld('ak-title', 'Title', '<input id="ak-title" required minlength="5" maxlength="200" placeholder="e.g. Which DFT functional gives reliable band gaps for TiO₂?">')
        + fld('ak-body', 'Details', '<textarea id="ak-body" rows="9" required maxlength="20000" placeholder="Describe your question or idea: background, what you tried, software and settings, and what kind of help you need."></textarea>')
        + fld('ak-kw', 'Keywords <span class="muted">(separate with commas)</span>', '<input id="ak-kw" maxlength="400" placeholder="e.g. VASP, HSE06, band gap">')
        + '<div class="field"><label for="ak-files">Attachments <span class="muted">(optional, max 10 MB each)</span></label><input id="ak-files" type="file" multiple><span class="small muted">Papers, figures, data or documents. Share only files you have permission to share (no paywalled publisher PDFs).</span></div>'
        + '<fieldset class="cm-vis"><legend>Who can see it?</legend>'
        + '<label class="check"><input type="radio" name="ak-vis" value="public" checked> <span><strong>Public</strong>: approved community members can read and answer it in the forum.</span></label>'
        + '<label class="check"><input type="radio" name="ak-vis" value="private"> <span><strong>Private</strong>: goes only to the ResearchBridge administrator, who will answer you directly.</span></label></fieldset>'
        + '<p class="err" id="ak-err" role="alert"></p><div class="row"><button class="btn btn-primary" type="submit">Post</button><a class="btn btn-quiet" href="' + link('community') + '">Cancel</a></div></form>';
      var f = $('#cm-ask');
      f.addEventListener('submit', function (e) {
        e.preventDefault();
        var err = $('#ak-err'); err.textContent = '';
        var title = $('#ak-title').value.trim(), body = $('#ak-body').value.trim(), cat = $('#ak-cat').value;
        if (!cat) { err.textContent = 'Please choose a research category.'; $('#ak-cat').focus(); return; }
        if (title.length < 5) { err.textContent = 'Please write a title (at least 5 characters).'; $('#ak-title').focus(); return; }
        if (!body) { err.textContent = 'Please describe your question.'; $('#ak-body').focus(); return; }
        var files = $('#ak-files').files;
        if (Array.prototype.some.call(files, function (x) { return x.size > MAX_FILE; })) { err.textContent = 'Each file must be 10 MB or smaller.'; return; }
        var vis = (f.querySelector('input[name="ak-vis"]:checked') || {}).value || 'public';
        var btn = f.querySelector('button[type="submit"]'); btn.disabled = true; btn.textContent = 'Posting…';
        sb.from('posts').insert({ kind: $('#ak-kind').value, category: cat, title: title, body: body, keywords: splitList($('#ak-kw').value).slice(0, 12), visibility: vis })
          .select().single().then(function (x) {
            if (x.error) throw x.error;
            return uploadFiles(files, { post_id: x.data.id }).then(function () { return x.data; });
          }).then(function (post) {
            toast(vis === 'private' ? 'Your private question was sent to the administrator.' : 'Posted to the community.');
            go('community', { post: post.id });
          }).catch(function (e2) { btn.disabled = false; btn.textContent = 'Post'; err.textContent = msgErr(e2); });
      });
    });
  }

  /* ---------------- find researchers ---------------- */
  function renderResearchers(r) {
    var p = params();
    r.innerHTML = subnav('researchers')
      + '<form class="cm-toolbar" id="rs-form" role="search"><label class="sr-only" for="rs-q">Search researchers</label><input id="rs-q" type="search" placeholder="Name, research field, university or department" value="' + esc(p.q || '') + '">'
      + '<select id="rs-desig" aria-label="Designation">' + opts(DESIGNATIONS, p.d || '', 'Any designation') + '</select>'
      + '<input id="rs-country" list="cm-countries2" placeholder="Any country" aria-label="Country" value="' + esc(p.c || '') + '"><datalist id="cm-countries2">' + COUNTRIES.map(function (c) { return '<option value="' + esc(c) + '">'; }).join('') + '</datalist>'
      + '<label class="check small"><input type="checkbox" id="rs-collab"' + (p.collab ? ' checked' : '') + '> Open to collaboration</label>'
      + '<button class="btn btn-secondary" type="submit">Search</button></form>'
      + '<div id="rs-list" class="cm-people" aria-live="polite"><p class="muted">Loading…</p></div>';
    $('#rs-form').addEventListener('submit', function (e) {
      e.preventDefault();
      go('researchers', { q: $('#rs-q').value.trim(), d: $('#rs-desig').value, c: $('#rs-country').value.trim(), collab: $('#rs-collab').checked ? '1' : '' });
    });
    var q = sb.from('member_profiles').select('*').order('full_name').limit(200);
    if (p.q) {
      var s = '%' + p.q.replace(/[%_,()]/g, ' ').trim() + '%';
      q = q.or('full_name.ilike.' + s + ',fields_text.ilike.' + s + ',affiliation.ilike.' + s + ',department.ilike.' + s);
    }
    if (p.d) q = q.eq('designation', p.d);
    if (p.c) q = q.ilike('country', p.c);
    if (p.collab) q = q.eq('open_to_collab', true);
    q.then(function (res) {
      var list = (res.data || []).filter(function (x) { return x.id !== me.id; });
      $('#rs-list').innerHTML = res.error ? '<p class="err">' + esc(msgErr(res.error)) + '</p>' : list.length ? list.map(personCard).join('') : '<div class="empty-state"><h2>No researchers found</h2><p>Try a broader search.</p></div>';
    });
    $('#rs-list').addEventListener('click', function (e) {
      var b = e.target.closest('[data-msg]'); if (b) startChatWith(b.getAttribute('data-msg'));
      var c = e.target.closest('[data-collab]'); if (c) collabRequest(c.getAttribute('data-collab'));
    });
  }
  function personCard(p) {
    peopleCache[p.id] = peopleCache[p.id] || p;
    return '<article class="cm-person-card">' + '<div class="cm-pc-head">' + avatar(p, 56) + onlineDot(p.id) + '<div><h3><a href="' + link('profile', { id: p.id }) + '">' + esc(p.full_name) + '</a></h3>'
      + '<p class="small">' + esc([p.designation, p.affiliation].filter(Boolean).join(' · ')) + '</p><p class="small muted">' + esc([p.department, p.country].filter(Boolean).join(' · ')) + '</p></div></div>'
      + ((p.research_fields || []).length ? '<div class="cm-kw">' + p.research_fields.slice(0, 6).map(function (k) { return '<span>' + esc(k) + '</span>'; }).join('') + '</div>' : '')
      + '<div class="cm-bar"><a class="btn btn-secondary btn-sm" href="' + link('profile', { id: p.id }) + '">View profile</a><button class="btn btn-secondary btn-sm" type="button" data-msg="' + esc(p.id) + '">Message</button>'
      + (p.open_to_collab ? '<button class="btn btn-quiet btn-sm" type="button" data-collab="' + esc(p.id) + '">Collaborate</button>' : '') + '</div></article>';
  }
  function startChatWith(uid, text, kind) {
    sb.rpc('start_direct_chat', { other: uid, first_message: text || null, kind: kind || 'text' }).then(function (x) {
      if (x.error) return toast(msgErr(x.error), 'err');
      go('messages', { c: x.data });
    });
  }
  function collabRequest(uid) {
    var text = window.prompt('Collaboration request: briefly describe the project or idea you would like to work on together.');
    if (!text || !text.trim()) return;
    startChatWith(uid, text.trim(), 'collab');
    toast('Collaboration request sent.');
  }

  /* ---------------- profiles ---------------- */
  function renderProfile(r) {
    var p = params();
    if (p.id && p.id !== me.id) {
      if (!isApproved()) { r.innerHTML = statusCard(); bindStatusCard(r); return; }
      return renderOtherProfile(r, p.id);
    }
    renderMyProfile(r);
  }
  function renderOtherProfile(r, id) {
    r.innerHTML = subnav('researchers') + '<p class="muted">Loading…</p>';
    Promise.all([
      sb.from('member_profiles').select('*').eq('id', id).maybeSingle(),
      sb.from('blocks').select('blocked_id').eq('blocker_id', me.id).eq('blocked_id', id)
    ]).then(function (res) {
      var u = res[0].data, blocked = (res[1].data || []).length > 0;
      if (!u) { r.innerHTML = subnav('researchers') + '<div class="empty-state"><h2>Profile not available</h2><p>This member is not available.</p></div>'; return; }
      peopleCache[u.id] = u;
      var act = u.show_activity ? Promise.all([
        sb.from('posts').select('id,title,category,reply_count,created_at').eq('author_id', id).eq('visibility', 'public').order('created_at', { ascending: false }).limit(10),
        sb.from('replies').select('id,post_id,created_at,posts(title)').eq('author_id', id).order('created_at', { ascending: false }).limit(10)
      ]) : Promise.resolve(null);
      return loadCategories().then(function () { return act; }).then(function (a) {
        r.innerHTML = subnav('researchers') + '<article class="cm-card cm-profile">'
          + '<div class="cm-pc-head">' + avatar(u, 88) + '<div><h2>' + esc(u.full_name) + (u.role === 'admin' ? ' <span class="tag tag-oa">Administrator</span>' : '') + '</h2>'
          + '<p>' + esc([u.designation, u.education].filter(Boolean).join(' · ')) + '</p><p class="muted">' + esc([u.department, u.affiliation, u.country].filter(Boolean).join(' · ')) + '</p>' + onlineDot(u.id, true) + '</div></div>'
          + ((u.research_fields || []).length ? '<h3>Research interests</h3><div class="cm-kw">' + u.research_fields.map(function (k) { return '<a href="' + link('researchers', { q: k }) + '">' + esc(k) + '</a>'; }).join('') + '</div>' : '')
          + (u.bio ? '<h3>About</h3><div class="cm-body">' + linkify(u.bio) + '</div>' : '')
          + (u.publications ? '<h3>Publications</h3><div class="cm-body">' + linkify(u.publications) + '</div>' : '')
          + ((u.scholar_url || u.orcid) ? '<h3>Links</h3><p>' + (u.scholar_url ? '<a href="' + esc(u.scholar_url) + '" target="_blank" rel="noopener nofollow">Google Scholar</a> ' : '') + (u.orcid ? ' · <a href="https://orcid.org/' + esc(u.orcid) + '" target="_blank" rel="noopener">ORCID ' + esc(u.orcid) + '</a>' : '') + '</p>' : '')
          + '<h3>Collaboration</h3><p>' + (u.open_to_collab ? 'Open to collaboration.' : 'Not looking for collaborations right now.') + (u.collab_pref ? ' ' + linkify(u.collab_pref) : '') + '</p>'
          + '<div class="cm-bar">' + (blocked ? '' : '<button class="btn btn-primary btn-sm" type="button" data-msg>Send message</button>' + (u.open_to_collab ? '<button class="btn btn-secondary btn-sm" type="button" data-collab>Collaboration request</button>' : ''))
          + '<button class="btn btn-quiet btn-sm" type="button" data-block>' + (blocked ? 'Unblock' : 'Block') + '</button><button class="btn btn-quiet btn-sm" type="button" data-report-user>Report</button></div>'
          + '</article>'
          + (a ? '<div class="grid-2 cm-activity"><section class="cm-card"><h3>Questions and posts</h3>' + ((a[0].data || []).map(function (x) { return '<p><a href="' + link('community', { post: x.id }) + '">' + esc(x.title) + '</a> <span class="small muted">' + ago(x.created_at) + '</span></p>'; }).join('') || '<p class="muted small">None yet.</p>')
            + '</section><section class="cm-card"><h3>Answers</h3>' + ((a[1].data || []).filter(function (x) { return x.posts; }).map(function (x) { return '<p><a href="' + link('community', { post: x.post_id }) + '#reply-' + x.id + '">' + esc(x.posts.title) + '</a> <span class="small muted">' + ago(x.created_at) + '</span></p>'; }).join('') || '<p class="muted small">None yet.</p>') + '</section></div>' : '');
        r.onclick = function (e) {
          var t = e.target.closest('button'); if (!t) return;
          if (t.hasAttribute('data-msg')) startChatWith(id);
          else if (t.hasAttribute('data-collab')) collabRequest(id);
          else if (t.hasAttribute('data-report-user')) reportDialog('user', id);
          else if (t.hasAttribute('data-block')) {
            var q = blocked ? sb.from('blocks').delete().eq('blocker_id', me.id).eq('blocked_id', id) : sb.from('blocks').insert({ blocked_id: id });
            if (!blocked && !confirmBox('Block ' + u.full_name + '? You will not be able to message each other.')) return;
            q.then(function (x) { if (x.error) return toast(msgErr(x.error), 'err'); toast(blocked ? 'Unblocked.' : 'Blocked.'); renderOtherProfile(r, id); });
          }
        };
      });
    });
  }
  function renderMyProfile(r) {
    var u = me, pi = myPrivate || {};
    var vis = [['show_affiliation', 'University or institution'], ['show_department', 'Department'], ['show_country', 'Country'], ['show_education', 'Education level'], ['show_links', 'Google Scholar and ORCID links'], ['show_publications', 'Publications'], ['show_activity', 'My questions and answers']];
    r.innerHTML = subnav('profile') + (isApproved() ? '' : '<div class="cm-gate cm-gate-sm"><strong>Account status: ' + esc(STATUS_LABEL[u.status] || u.status) + '</strong>' + (!emailVerified() ? ' · please verify your email address' : '')
        + (u.status === 'info_requested' && u.admin_note ? '<p class="cm-note"><strong>Message from the administrator:</strong><br>' + linkify(u.admin_note) + '</p><p class="small">Update your details below and press <strong>Save profile</strong>; your application goes back for review.</p>' : '') + '</div>')
      + '<form class="cm-form cm-card" id="pf-form" novalidate>'
      + '<div class="cm-pc-head">' + '<span id="pf-av">' + avatar(u, 88) + '</span><div><h2>' + esc(u.full_name) + '</h2><p class="muted small">' + esc(session.user.email) + ' · ' + esc(STATUS_LABEL[u.status] || u.status) + (u.role === 'admin' ? ' · Administrator' : '') + '</p>'
      + '<label class="btn btn-secondary btn-sm" for="pf-photo">Change photo</label><input id="pf-photo" type="file" accept="image/jpeg,image/png,image/webp" class="sr-only"></div></div>'
      + '<div class="grid-2">'
      + fld('pf-name', 'Full name', '<input id="pf-name" required maxlength="120" value="' + esc(u.full_name) + '">')
      + fld('pf-desig', 'Designation', '<select id="pf-desig">' + opts(DESIGNATIONS, u.designation || '', 'Choose…') + '</select>')
      + fld('pf-aff', 'University or institution', '<input id="pf-aff" maxlength="200" value="' + esc(u.affiliation || '') + '">')
      + fld('pf-dept', 'Department', '<input id="pf-dept" maxlength="160" value="' + esc(u.department || '') + '">')
      + fld('pf-country', 'Country', '<input id="pf-country" list="cm-countries3" maxlength="80" value="' + esc(u.country || '') + '"><datalist id="cm-countries3">' + COUNTRIES.map(function (c) { return '<option value="' + esc(c) + '">'; }).join('') + '</datalist>')
      + fld('pf-edu', 'Education level', '<select id="pf-edu">' + opts(EDUCATION, u.education || '', 'Choose…') + '</select>')
      + fld('pf-scholar', 'Google Scholar profile', '<input id="pf-scholar" type="url" maxlength="300" value="' + esc(u.scholar_url || '') + '">')
      + fld('pf-orcid', 'ORCID iD', '<input id="pf-orcid" maxlength="19" value="' + esc(u.orcid || '') + '" placeholder="0000-0002-1825-0097">')
      + fld('pf-phone', 'Cell number <span class="muted">(only you and the administrator see it)</span>', '<input id="pf-phone" type="tel" maxlength="40" value="' + esc(pi.phone || '') + '">')
      + '</div>'
      + fld('pf-fields', 'Research fields and interests <span class="muted">(separate with commas)</span>', '<input id="pf-fields" maxlength="600" value="' + esc((u.research_fields || []).join(', ')) + '">')
      + fld('pf-bio', 'About me', '<textarea id="pf-bio" rows="4" maxlength="2000">' + esc(u.bio || '') + '</textarea>')
      + fld('pf-pubs', 'Publications <span class="muted">(one per line, with DOI or link if you like)</span>', '<textarea id="pf-pubs" rows="5" maxlength="5000">' + esc(u.publications || '') + '</textarea>')
      + '<label class="check"><input type="checkbox" id="pf-open"' + (u.open_to_collab ? ' checked' : '') + '> I am open to research collaboration</label>'
      + fld('pf-collab', 'Collaboration preferences <span class="muted">(topics, methods, type of collaboration)</span>', '<textarea id="pf-collab" rows="3" maxlength="1000">' + esc(u.collab_pref || '') + '</textarea>')
      + '<fieldset class="cm-vis"><legend>What other members can see</legend><p class="small muted">Your name, photo, designation, research interests and "about me" are always shown to approved members. Your email address and cell number are never shown.</p>'
      + vis.map(function (v) { return '<label class="check"><input type="checkbox" data-vis="' + v[0] + '"' + (u[v[0]] ? ' checked' : '') + '> ' + v[1] + '</label>'; }).join('') + '</fieldset>'
      + '<p class="err" id="pf-err" role="alert"></p><p class="status small" id="pf-st" role="status"></p>'
      + '<div class="row"><button class="btn btn-primary" type="submit">Save profile</button>' + (isApproved() ? '<a class="btn btn-quiet" href="' + link('profile', { id: me.id }) + '" data-preview>See how others see me</a>' : '') + '</div></form>'
      + (isApproved() ? '<div class="grid-2 cm-activity"><section class="cm-card" id="pf-mine"><h3>My questions and posts</h3><p class="muted small">Loading…</p></section><section class="cm-card" id="pf-saved"><h3>My bookmarks</h3><p class="muted small">Loading…</p></section></div>' : '')
      + '<section class="cm-card cm-form"><h3>Account</h3><div class="row">'
      + (isApproved() && !isAdmin() ? '<button class="btn btn-secondary btn-sm" type="button" data-contact-admin>Message the administrator</button>' : '')
      + '<button class="btn btn-secondary btn-sm" type="button" data-chpass>Change password</button><button class="btn btn-quiet btn-sm" type="button" data-logout>Log out</button></div>'
      + '<p class="small muted">To close your account and delete your data, email <a href="mailto:' + esc(C.contactEmail) + '">' + esc(C.contactEmail) + '</a>.</p></section>';
    $('#pf-photo').addEventListener('change', function () {
      var f = this.files[0]; if (!f) return;
      resizeImage(f, 400).then(dataUrlToBlob).then(uploadAvatar).then(function () { $('#pf-av').innerHTML = avatar(me, 88); updateNav(); toast('Photo updated.'); })
        .catch(function (e) { toast(msgErr(e), 'err'); });
    });
    $('#pf-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var err = $('#pf-err'); err.textContent = ''; $('#pf-st').textContent = '';
      var orcid = $('#pf-orcid').value.trim().replace(/^https?:\/\/orcid\.org\//, '');
      if (orcid && !/^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/.test(orcid)) { err.textContent = 'ORCID iD should look like 0000-0002-1825-0097.'; return; }
      var name = $('#pf-name').value.trim(); if (name.length < 2) { err.textContent = 'Please enter your full name.'; return; }
      var upd = {
        full_name: name, designation: $('#pf-desig').value || null, affiliation: $('#pf-aff').value.trim() || null, department: $('#pf-dept').value.trim() || null,
        country: $('#pf-country').value.trim() || null, education: $('#pf-edu').value || null, scholar_url: $('#pf-scholar').value.trim() || null, orcid: orcid || null,
        research_fields: splitList($('#pf-fields').value).slice(0, 20), bio: $('#pf-bio').value.trim() || null, publications: $('#pf-pubs').value.trim() || null,
        open_to_collab: $('#pf-open').checked, collab_pref: $('#pf-collab').value.trim() || null
      };
      $$('[data-vis]').forEach(function (c) { upd[c.getAttribute('data-vis')] = c.checked; });
      var btn = this.querySelector('button[type="submit"]'); btn.disabled = true;
      sb.from('profiles').update(upd).eq('id', me.id).select().single().then(function (x) {
        if (x.error) throw x.error; me = x.data;
        return sb.from('private_info').update({ phone: $('#pf-phone').value.trim() || null }).eq('user_id', me.id);
      }).then(function (x) {
        if (x && x.error) throw x.error;
        btn.disabled = false; $('#pf-st').textContent = 'Saved.' + (me.status === 'pending' ? ' Your application is with our team for review.' : ''); updateNav(); toast('Profile saved.');
      }).catch(function (e2) { btn.disabled = false; err.textContent = msgErr(e2); });
    });
    r.onclick = function (e) {
      var t = e.target.closest('button'); if (!t) return;
      if (t.hasAttribute('data-logout')) logout();
      else if (t.hasAttribute('data-contact-admin')) {
        sb.rpc('contact_admin', { first_message: null }).then(function (x) { if (x.error) return toast(msgErr(x.error), 'err'); go('messages', { c: x.data }); });
      } else if (t.hasAttribute('data-chpass')) {
        var np = window.prompt('New password (at least 8 characters):');
        if (!np) return; if (np.length < 8) return toast('At least 8 characters, please.', 'err');
        sb.auth.updateUser({ password: np }).then(function (x) { toast(x.error ? msgErr(x.error) : 'Password changed.', x.error ? 'err' : ''); });
      }
    };
    if (isApproved()) {
      loadCategories().then(function () {
        sb.from('posts').select('id,title,visibility,reply_count,created_at').eq('author_id', me.id).order('created_at', { ascending: false }).limit(20).then(function (x) {
          $('#pf-mine').innerHTML = '<h3>My questions and posts</h3>' + ((x.data || []).map(function (p) { return '<p><a href="' + link('community', { post: p.id }) + '">' + esc(p.title) + '</a> ' + (p.visibility === 'private' ? '<span class="tag cm-tag-private">Private</span> ' : '') + '<span class="small muted">' + p.reply_count + ' replies · ' + ago(p.created_at) + '</span></p>'; }).join('') || '<p class="muted small">None yet. <a href="' + link('ask') + '">Ask a question</a></p>');
        });
        sb.from('bookmarks').select('created_at, posts(id,title)').eq('user_id', me.id).order('created_at', { ascending: false }).limit(20).then(function (x) {
          $('#pf-saved').innerHTML = '<h3>My bookmarks</h3>' + ((x.data || []).filter(function (b) { return b.posts; }).map(function (b) { return '<p><a href="' + link('community', { post: b.posts.id }) + '">' + esc(b.posts.title) + '</a></p>'; }).join('') || '<p class="muted small">No bookmarks yet.</p>');
        });
      });
    }
  }

  /* ---------------- messages and live chat ---------------- */
  var chat = { open: null, channel: null, convs: [], onIncoming: function () {} };
  function renderMessages(r) {
    var p = params();
    r.innerHTML = subnav('messages') + '<div class="cm-chat' + (p.c ? ' has-open' : '') + '" id="cm-chat">'
      + '<aside class="cm-convs"><div class="cm-convs-head"><button class="btn btn-primary btn-sm" type="button" data-newdm>New message</button><button class="btn btn-secondary btn-sm" type="button" data-newgroup>New group</button>'
      + (!isAdmin() ? '<button class="btn btn-quiet btn-sm" type="button" data-admin-dm>Message admin</button>' : '') + '</div>'
      + '<div id="cm-convs-list"><p class="muted small">Loading…</p></div></aside>'
      + '<section class="cm-thread-pane" id="cm-pane">' + (p.c ? '<p class="muted">Loading…</p>' : '<div class="cm-pane-empty"><p>Select a conversation, or start a new one.</p><p class="small muted">Messages are private to the people in the conversation.</p></div>') + '</section></div>';
    loadConversations().then(function () { if (p.c) openConversation(Number(p.c)); });
    r.onclick = function (e) {
      var t = e.target.closest('button, [data-conv]'); if (!t || !r.contains(t)) return;
      if (t.hasAttribute('data-conv')) { e.preventDefault(); go('messages', { c: t.getAttribute('data-conv') }); }
      else if (t.hasAttribute('data-newdm')) pickPeople(false);
      else if (t.hasAttribute('data-newgroup')) pickPeople(true);
      else if (t.hasAttribute('data-admin-dm')) sb.rpc('contact_admin', { first_message: null }).then(function (x) { if (x.error) return toast(msgErr(x.error), 'err'); go('messages', { c: x.data }); });
    };
  }
  function loadConversations() {
    return sb.rpc('my_conversations').then(function (x) {
      chat.convs = x.data || [];
      unreadMsgs = chat.convs.reduce(function (s, c) { return s + Number(c.unread || 0); }, 0); setBadge('#cm-msg-count', unreadMsgs);
      var box = $('#cm-convs-list'); if (!box) return;
      box.innerHTML = chat.convs.length ? chat.convs.map(function (c) {
        var name = c.is_group ? (c.title || 'Group') : (c.other_names[0] || 'Member');
        var av = c.is_group ? '<span class="cm-av cm-av-i cm-av-g" style="width:40px;height:40px;font-size:15px">' + esc(initials(name)) + '</span>' : avatar({ full_name: name, photo_url: c.other_photos[0] }, 40);
        return '<a class="cm-conv' + (chat.open === c.id ? ' active' : '') + '" href="' + link('messages', { c: c.id }) + '" data-conv="' + c.id + '">' + av + (c.is_group ? '' : onlineDot(c.other_ids[0]))
          + '<span class="cm-conv-t"><strong>' + esc(name) + '</strong><span class="small muted">' + esc((c.last_body || '').slice(0, 60)) + '</span></span>'
          + '<span class="cm-conv-r"><time class="small muted">' + ago(c.last_message_at) + '</time>' + (Number(c.unread) ? '<span class="count">' + c.unread + '</span>' : '') + '</span></a>';
      }).join('') : '<p class="muted small cm-pad">No conversations yet. Use <strong>New message</strong> or message someone from <a href="' + link('researchers') + '">Find Researchers</a>.</p>';
    });
  }
  function openConversation(cid) {
    chat.open = cid;
    $$('.cm-conv').forEach(function (a) { a.classList.toggle('active', Number(a.getAttribute('data-conv')) === cid); });
    var pane = $('#cm-pane'); if (!pane) return;
    if (chat.channel) { sb.removeChannel(chat.channel); chat.channel = null; }
    var conv = chat.convs.filter(function (c) { return c.id === cid; })[0];
    Promise.all([
      sb.rpc('conversation_people', { cid: cid }),
      sb.from('messages').select('*').eq('conversation_id', cid).order('created_at', { ascending: false }).limit(100),
      sb.from('blocks').select('blocked_id').eq('blocker_id', me.id)
    ]).then(function (res) {
      var people = res[0].data || [], msgs = (res[1].data || []).reverse(), myBlocks = (res[2].data || []).map(function (b) { return b.blocked_id; });
      if (!people.length) { pane.innerHTML = '<div class="cm-pane-empty"><p>Conversation not found.</p></div>'; return; }
      var byId = {}; people.forEach(function (x) { byId[x.user_id] = x; peopleCache[x.user_id] = peopleCache[x.user_id] || { id: x.user_id, full_name: x.full_name, photo_url: x.photo_url }; });
      var others = people.filter(function (x) { return x.user_id !== me.id; });
      var isGroup = conv ? conv.is_group : others.length > 1;
      var other = others[0];
      var title = isGroup ? ((conv && conv.title) || 'Group') : (other ? other.full_name : 'Conversation');
      var iBlocked = !isGroup && other && myBlocks.indexOf(other.user_id) >= 0;
      var mids = msgs.map(function (m) { return m.id; });
      (mids.length ? sb.from('attachments').select('*').in('message_id', mids) : Promise.resolve({ data: [] })).then(function (fr) {
        var files = fr.data || [];
        pane.innerHTML = '<div class="cm-pane-head"><button class="btn btn-quiet btn-sm cm-back" type="button" data-back>←</button>'
          + (isGroup ? '<div><strong>' + esc(title) + '</strong><div class="small muted">' + esc(others.map(function (o) { return o.full_name; }).join(', ')) + '</div></div>'
            : '<a href="' + link('profile', { id: other.user_id }) + '" class="cm-person">' + avatar(other, 34) + '<span><strong>' + esc(title) + '</strong><br>' + onlineDot(other.user_id, true) + '</span></a>')
          + '<div class="cm-pane-actions">' + (isGroup ? '<button class="btn btn-quiet btn-sm" type="button" data-addmember>Add member</button><button class="btn btn-quiet btn-sm" type="button" data-leave>Leave</button>'
            : '<button class="btn btn-quiet btn-sm" type="button" data-blockc>' + (iBlocked ? 'Unblock' : 'Block') + '</button><button class="btn btn-quiet btn-sm" type="button" data-reportc>Report</button>') + '</div></div>'
          + '<div class="cm-msgs" id="cm-msgs">' + msgs.map(function (m) { return msgHtml(m, byId, files); }).join('') + '</div>'
          + (iBlocked ? '<p class="cm-pad muted small">You blocked this member. Unblock to send messages.</p>' :
            '<form class="cm-compose" id="cm-compose"><label class="btn btn-quiet btn-sm" for="cm-mfile" title="Attach a file">📎</label><input id="cm-mfile" type="file" class="sr-only">'
            + '<label class="sr-only" for="cm-mtext">Message</label><textarea id="cm-mtext" rows="1" maxlength="5000" placeholder="Write a message…"></textarea><button class="btn btn-primary btn-sm" type="submit">Send</button></form><p class="small muted cm-pad" id="cm-mfile-name"></p>');
        $('#cm-chat').classList.add('has-open');
        var list = $('#cm-msgs'); list.scrollTop = list.scrollHeight;
        bindFiles(pane);
        sb.rpc('mark_conversation_read', { cid: cid }).then(function () { loadConversations(); });
        chat.onIncoming = function (m) {
          if (m.conversation_id !== cid || $('#msg-' + m.id)) return;
          var add = function (fl) { list.insertAdjacentHTML('beforeend', msgHtml(m, byId, fl || [])); list.scrollTop = list.scrollHeight; sb.rpc('mark_conversation_read', { cid: cid }); };
          setTimeout(function () { sb.from('attachments').select('*').eq('message_id', m.id).then(function (x) { add(x.data); }); }, 600);
        };
        chat.channel = sb.channel('conv-' + cid).on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: 'conversation_id=eq.' + cid }, function (pl) {
          if (pl.new && pl.new.sender_id !== me.id) chat.onIncoming(pl.new);
        }).subscribe();
        var form = $('#cm-compose');
        if (form) {
          var ta = $('#cm-mtext');
          ta.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); form.requestSubmit ? form.requestSubmit() : form.dispatchEvent(new Event('submit')); } });
          $('#cm-mfile').addEventListener('change', function () { $('#cm-mfile-name').textContent = this.files[0] ? '📎 ' + this.files[0].name + ' (sent with your message)' : ''; });
          form.addEventListener('submit', function (e) {
            e.preventDefault();
            var text = ta.value.trim(), file = $('#cm-mfile').files[0];
            if (!text && !file) return;
            if (file && file.size > MAX_FILE) return toast('Files must be 10 MB or smaller.', 'err');
            var btn = form.querySelector('button[type="submit"]'); btn.disabled = true;
            sb.from('messages').insert({ conversation_id: cid, body: text || ('📎 ' + file.name) }).select().single().then(function (x) {
              if (x.error) throw x.error;
              return (file ? uploadFiles([file], { message_id: x.data.id }) : Promise.resolve([])).then(function (fl) {
                list.insertAdjacentHTML('beforeend', msgHtml(x.data, byId, fl)); list.scrollTop = list.scrollHeight;
              });
            }).then(function () { ta.value = ''; $('#cm-mfile').value = ''; $('#cm-mfile-name').textContent = ''; btn.disabled = false; ta.focus(); loadConversations(); })
              .catch(function (e2) { btn.disabled = false; toast(msgErr(e2), 'err'); });
          });
        }
        pane.onclick = function (e) {
          var t = e.target.closest('button'); if (!t) return;
          if (t.hasAttribute('data-back')) { $('#cm-chat').classList.remove('has-open'); chat.open = null; go('messages'); }
          else if (t.hasAttribute('data-blockc')) {
            if (!iBlocked && !confirmBox('Block ' + title + '? Neither of you will be able to send messages here.')) return;
            var q = iBlocked ? sb.from('blocks').delete().eq('blocker_id', me.id).eq('blocked_id', other.user_id) : sb.from('blocks').insert({ blocked_id: other.user_id });
            q.then(function (x) { if (x.error) return toast(msgErr(x.error), 'err'); openConversation(cid); });
          } else if (t.hasAttribute('data-reportc')) reportDialog('user', other.user_id);
          else if (t.hasAttribute('data-report-msg')) reportDialog('message', t.getAttribute('data-report-msg'));
          else if (t.hasAttribute('data-leave')) {
            if (!confirmBox('Leave this group?')) return;
            sb.from('conversation_members').delete().eq('conversation_id', cid).eq('user_id', me.id).then(function (x) { if (x.error) return toast(msgErr(x.error), 'err'); chat.open = null; go('messages'); });
          } else if (t.hasAttribute('data-addmember')) pickPeople(true, cid);
        };
      });
    });
  }
  function msgHtml(m, byId, files) {
    var mine = m.sender_id === me.id, who = byId[m.sender_id] || {};
    if (m.kind === 'system') return '<div class="cm-msg-sys" id="msg-' + m.id + '">' + esc(who.full_name || '') + ' · ' + esc(m.body) + '</div>';
    var fl = (files || []).filter(function (a) { return a.message_id === m.id; });
    return '<div class="cm-msg' + (mine ? ' mine' : '') + '" id="msg-' + m.id + '">' + (mine ? '' : '<span class="cm-msg-who small">' + esc(who.full_name || 'Member') + '</span>')
      + (m.kind === 'collab' ? '<span class="tag tag-oa">Collaboration request</span>' : '')
      + '<div class="cm-msg-b">' + linkify(m.body) + attachmentsHtml(fl) + '</div><span class="cm-msg-t small muted">' + clock(m.created_at)
      + (mine ? '' : ' · <button type="button" class="linkish small" data-report-msg="' + m.id + '">Report</button>') + '</span></div>';
  }
  // choose members for a new chat, a new group, or to add to a group
  function pickPeople(group, addTo) {
    var pane = $('#cm-pane'); if (!pane) return;
    $('#cm-chat').classList.add('has-open');
    pane.innerHTML = '<div class="cm-pane-head"><button class="btn btn-quiet btn-sm cm-back" type="button" data-back>←</button><strong>' + (addTo ? 'Add a member' : group ? 'New group discussion' : 'New message') + '</strong></div>'
      + '<div class="cm-form cm-pad">' + (group && !addTo ? fld('pk-title', 'Group name', '<input id="pk-title" maxlength="120" placeholder="e.g. Photocatalysis journal club">') : '')
      + fld('pk-q', 'Find members', '<input id="pk-q" type="search" placeholder="Type a name or research field">')
      + '<div id="pk-list" class="cm-pick"></div>' + (group && !addTo ? '<button class="btn btn-primary" type="button" data-create>Create group</button>' : '') + '</div>';
    var chosen = {};
    var search = function () {
      var s = $('#pk-q').value.trim().replace(/[%_,()]/g, ' ');
      var q = sb.from('member_profiles').select('id,full_name,photo_url,designation,affiliation').neq('id', me.id).order('full_name').limit(30);
      if (s) q = q.or('full_name.ilike.%' + s + '%,fields_text.ilike.%' + s + '%');
      q.then(function (x) {
        $('#pk-list').innerHTML = (x.data || []).map(function (p) {
          return '<label class="cm-pick-row">' + (group && !addTo ? '<input type="checkbox" data-pick="' + p.id + '"' + (chosen[p.id] ? ' checked' : '') + '>' : '') + avatar(p, 32) + '<span><strong>' + esc(p.full_name) + '</strong><br><span class="small muted">' + esc([p.designation, p.affiliation].filter(Boolean).join(' · ')) + '</span></span>'
            + (!group || addTo ? '<button class="btn btn-secondary btn-sm" type="button" data-choose="' + p.id + '">' + (addTo ? 'Add' : 'Message') + '</button>' : '') + '</label>';
        }).join('') || '<p class="muted small">No members found.</p>';
      });
    };
    var timer; $('#pk-q').addEventListener('input', function () { clearTimeout(timer); timer = setTimeout(search, 250); });
    search();
    pane.onclick = function (e) {
      var t = e.target.closest('button, input[data-pick]'); if (!t) return;
      if (t.hasAttribute('data-back')) { if (addTo) openConversation(addTo); else { $('#cm-chat').classList.remove('has-open'); go('messages'); } }
      else if (t.hasAttribute('data-pick')) chosen[t.getAttribute('data-pick')] = t.checked;
      else if (t.hasAttribute('data-choose')) {
        var uid = t.getAttribute('data-choose');
        if (addTo) sb.rpc('add_group_member', { cid: addTo, uid: uid }).then(function (x) { if (x.error) return toast(msgErr(x.error), 'err'); toast('Member added.'); openConversation(addTo); });
        else startChatWith(uid);
      } else if (t.hasAttribute('data-create')) {
        var ids = Object.keys(chosen).filter(function (k) { return chosen[k]; });
        var title = $('#pk-title').value.trim();
        if (title.length < 2) return toast('Give the group a name.', 'err');
        if (!ids.length) return toast('Choose at least one member.', 'err');
        sb.rpc('create_group_chat', { group_title: title, member_ids: ids }).then(function (x) { if (x.error) return toast(msgErr(x.error), 'err'); go('messages', { c: x.data }); });
      }
    };
  }

  /* ---------------- administrator dashboard ---------------- */
  function renderAdmin(r) {
    var tab = params().tab || 'overview';
    var tabs = [['overview', 'Overview'], ['pending', 'Registrations'], ['members', 'Members'], ['private', 'Private questions'], ['posts', 'Discussions'], ['reports', 'Reports'], ['announce', 'Announcements']];
    r.innerHTML = subnav('admin') + '<nav class="cm-tabs" aria-label="Admin sections">' + tabs.map(function (t) { return '<a href="' + link('admin', { tab: t[0] }) + '"' + (t[0] === tab ? ' aria-current="page"' : '') + '>' + t[1] + '</a>'; }).join('') + '</nav><div id="ad-body"><p class="muted">Loading…</p></div>';
    var body = $('#ad-body');
    ({ overview: adOverview, pending: adPending, members: adMembers, private: adPrivate, posts: adPosts, reports: adReports, announce: adAnnounce })[tab] ? ({ overview: adOverview, pending: adPending, members: adMembers, private: adPrivate, posts: adPosts, reports: adReports, announce: adAnnounce })[tab](body) : adOverview(body);
  }
  function adOverview(b) {
    sb.rpc('admin_stats').then(function (x) {
      if (x.error) { b.innerHTML = '<p class="err">' + esc(msgErr(x.error)) + '</p>'; return; }
      var s = x.data || {};
      var tile = function (n, l, href) { return '<a class="cm-stat" href="' + (href || '#') + '"><strong>' + (n || 0) + '</strong><span>' + l + '</span></a>'; };
      var bar = function (obj, names) {
        var k = Object.keys(obj || {}).sort(function (a, c) { return obj[c] - obj[a]; }).slice(0, 10), max = Math.max.apply(null, k.map(function (x2) { return obj[x2]; }).concat([1]));
        return k.length ? k.map(function (x2) { return '<div class="cm-bar-row"><span>' + esc((names && names[x2]) || x2) + '</span><span class="cm-bar-track"><span style="width:' + Math.round(obj[x2] / max * 100) + '%"></span></span><strong>' + obj[x2] + '</strong></div>'; }).join('') : '<p class="muted small">No data yet.</p>';
      };
      loadCategories().then(function () {
        b.innerHTML = '<div class="cm-stats">' + tile(s.pending, 'Waiting for approval', link('admin', { tab: 'pending' })) + tile(s.members, 'Approved members', link('admin', { tab: 'members' }))
          + tile(s.unanswered_private, 'Unanswered private questions', link('admin', { tab: 'private' })) + tile(s.open_reports, 'Open reports', link('admin', { tab: 'reports' }))
          + tile(s.new_7d, 'Registrations, last 7 days') + tile(s.active_7d, 'Members active, last 7 days') + tile(s.posts, 'Public posts') + tile(s.replies, 'Replies')
          + tile(s.posts_7d, 'Posts, last 7 days') + tile(s.messages_7d, 'Messages, last 7 days') + tile(s.suspended, 'Suspended or banned') + tile(s.rejected, 'Rejected') + '</div>'
          + '<div class="grid-2"><section class="cm-card"><h3>Posts by category</h3>' + bar(s.by_category, catName) + '</section><section class="cm-card"><h3>Members by country</h3>' + bar(s.by_country) + '</section></div>';
      });
    });
  }
  function userDetails(u) {
    var row = function (l, v) { return v ? '<tr><th>' + l + '</th><td>' + v + '</td></tr>' : ''; };
    return '<table class="cm-dl">' + row('Email', esc(u.email) + (u.email_confirmed ? ' <span class="tag tag-oa">verified</span>' : ' <span class="tag cm-tag-private">not verified</span>'))
      + row('Cell number', esc(u.phone)) + row('Designation', esc(u.designation)) + row('Education', esc(u.education)) + row('Affiliation', esc(u.affiliation))
      + row('Department', esc(u.department)) + row('Country', esc(u.country)) + row('Research fields', esc((u.research_fields || []).join(', ')))
      + row('Google Scholar', u.scholar_url ? '<a href="' + esc(u.scholar_url) + '" target="_blank" rel="noopener">' + esc(u.scholar_url) + '</a>' : '')
      + row('ORCID', u.orcid ? '<a href="https://orcid.org/' + esc(u.orcid) + '" target="_blank" rel="noopener">' + esc(u.orcid) + '</a>' : '')
      + row('Accepted guidelines', u.accepted_terms_at ? clock(u.accepted_terms_at) : 'No') + row('Registered', clock(u.created_at))
      + row('Last login', u.last_sign_in_at ? clock(u.last_sign_in_at) : '') + row('Activity', u.post_count + ' posts, ' + u.reply_count + ' replies')
      + (u.admin_note ? row('Note sent', esc(u.admin_note)) : '') + '</table>';
  }
  function setStatus(uid, status, needNote, after) {
    var note = null;
    if (needNote) {
      note = window.prompt(status === 'info_requested' ? 'What information do you need from the applicant? (This is emailed to them.)' : 'Optional message to the member (emailed to them):', '');
      if (note === null) return;
      if (status === 'info_requested' && !note.trim()) return toast('Please write what information you need.', 'err');
    }
    sb.rpc('admin_set_status', { target: uid, new_status: status, note: note }).then(function (x) {
      if (x.error) return toast(msgErr(x.error), 'err');
      toast('Saved. The member will be notified by email.'); after();
    });
  }
  function adPending(b) {
    sb.rpc('admin_users', { filter_status: null }).then(function (x) {
      if (x.error) { b.innerHTML = '<p class="err">' + esc(msgErr(x.error)) + '</p>'; return; }
      var list = (x.data || []).filter(function (u) { return u.status === 'pending' || u.status === 'info_requested'; });
      b.innerHTML = list.length ? list.map(function (u) {
        return '<article class="cm-card cm-applicant"><div class="cm-pc-head">' + avatar(u, 56) + '<div><h3>' + esc(u.full_name) + '</h3><p class="small muted">' + esc(STATUS_LABEL[u.status]) + ' · registered ' + ago(u.created_at) + '</p></div></div>' + userDetails(u)
          + '<div class="cm-bar"><button class="btn btn-primary btn-sm" type="button" data-st="approved" data-u="' + u.id + '"' + (u.email_confirmed ? '' : ' title="Email not verified yet: they can log in only after verifying"') + '>Approve</button>'
          + '<button class="btn btn-secondary btn-sm" type="button" data-st="info_requested" data-u="' + u.id + '">Request more information</button>'
          + '<button class="btn btn-danger btn-sm" type="button" data-st="rejected" data-u="' + u.id + '">Reject</button></div></article>';
      }).join('') : '<div class="empty-state"><h2>No pending registrations</h2><p>New applications will appear here. You also get an email for each one.</p></div>';
      b.onclick = function (e) {
        var t = e.target.closest('[data-st]'); if (!t) return;
        var st = t.getAttribute('data-st');
        if (st === 'rejected' && !confirmBox('Reject this registration?')) return;
        setStatus(t.getAttribute('data-u'), st, st !== 'approved', function () { adPending(b); });
      };
    });
  }
  var adCache = [];
  function adMembers(b) {
    sb.rpc('admin_users', { filter_status: null }).then(function (x) {
      if (x.error) { b.innerHTML = '<p class="err">' + esc(msgErr(x.error)) + '</p>'; return; }
      adCache = x.data || [];
      b.innerHTML = '<div class="cm-toolbar"><input id="am-q" type="search" placeholder="Search name, email, affiliation, country" aria-label="Search members">'
        + '<select id="am-st" aria-label="Status">' + opts([['', 'All statuses']].concat(Object.keys(STATUS_LABEL).map(function (k) { return [k, STATUS_LABEL[k]]; })), 'approved') + '</select>'
        + '<button class="btn btn-secondary" type="button" id="am-csv">Export CSV</button></div><p class="small muted" id="am-count"></p><div id="am-list"></div>';
      var draw = function () {
        var q = $('#am-q').value.trim().toLowerCase(), st = $('#am-st').value;
        var list = adCache.filter(function (u) { return (!st || u.status === st) && (!q || [u.full_name, u.email, u.affiliation, u.country, u.department].join(' ').toLowerCase().indexOf(q) >= 0); });
        $('#am-count').textContent = list.length + ' ' + (list.length === 1 ? 'account' : 'accounts');
        $('#am-list').innerHTML = list.map(function (u) {
          return '<details class="cm-card cm-member"><summary>' + avatar(u, 36) + '<span><strong>' + esc(u.full_name) + '</strong>' + (u.role === 'admin' ? ' <span class="tag tag-oa">Admin</span>' : '') + '<br><span class="small muted">' + esc([u.email, u.affiliation, u.country].filter(Boolean).join(' · ')) + '</span></span><span class="tag">' + esc(STATUS_LABEL[u.status]) + '</span></summary>'
            + userDetails(u) + '<div class="cm-bar">'
            + (u.id === me.id ? '<span class="small muted">This is you.</span>' :
              (u.status !== 'approved' ? '<button class="btn btn-primary btn-sm" type="button" data-st="approved" data-u="' + u.id + '">' + (u.status === 'pending' ? 'Approve' : 'Reinstate') + '</button>' : '')
              + (u.status === 'approved' ? '<button class="btn btn-secondary btn-sm" type="button" data-st="suspended" data-u="' + u.id + '">Suspend</button>' : '')
              + (u.status !== 'banned' ? '<button class="btn btn-danger btn-sm" type="button" data-st="banned" data-u="' + u.id + '">Ban permanently</button>' : '')
              + '<a class="btn btn-quiet btn-sm" href="' + link('profile', { id: u.id }) + '">Profile</a>'
              + (u.status === 'approved' ? '<button class="btn btn-quiet btn-sm" type="button" data-dm="' + u.id + '">Message</button><button class="btn btn-quiet btn-sm" type="button" data-role="' + (u.role === 'admin' ? 'member' : 'admin') + '" data-u="' + u.id + '">' + (u.role === 'admin' ? 'Remove admin' : 'Make admin') + '</button>' : ''))
            + '</div></details>';
        }).join('') || '<p class="muted">No accounts match.</p>';
      };
      $('#am-q').addEventListener('input', draw); $('#am-st').addEventListener('change', draw); draw();
      $('#am-csv').addEventListener('click', function () {
        var st = $('#am-st').value, list = adCache.filter(function (u) { return !st || u.status === st; });
        var cols = ['full_name', 'email', 'phone', 'designation', 'education', 'affiliation', 'department', 'country', 'research_fields', 'scholar_url', 'orcid', 'status', 'role', 'created_at', 'approved_at', 'last_seen_at'];
        var csv = cols.join(',') + '\n' + list.map(function (u) { return cols.map(function (c) { var v = u[c]; if (Array.isArray(v)) v = v.join('; '); v = v == null ? '' : String(v); if (/^[=+\-@]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; }).join(','); }).join('\n');
        var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
        a.download = 'researchbridge-members-' + (st || 'all') + '-' + new Date().toISOString().slice(0, 10) + '.csv'; document.body.appendChild(a); a.click(); a.remove();
      });
      b.onclick = function (e) {
        var t = e.target.closest('button'); if (!t) return;
        if (t.hasAttribute('data-st')) {
          var st = t.getAttribute('data-st');
          if ((st === 'banned' || st === 'suspended') && !confirmBox((st === 'banned' ? 'Permanently ban' : 'Suspend') + ' this member? They lose community access immediately.')) return;
          setStatus(t.getAttribute('data-u'), st, st !== 'approved', function () { adMembers(b); });
        } else if (t.hasAttribute('data-role')) {
          if (!confirmBox(t.getAttribute('data-role') === 'admin' ? 'Give this member full administrator rights?' : 'Remove administrator rights?')) return;
          sb.rpc('admin_set_role', { target: t.getAttribute('data-u'), new_role: t.getAttribute('data-role') }).then(function (x) { if (x.error) return toast(msgErr(x.error), 'err'); adMembers(b); });
        } else if (t.hasAttribute('data-dm')) startChatWith(t.getAttribute('data-dm'));
      };
    });
  }
  function adPrivate(b) {
    sb.from('posts').select('id,title,author_id,reply_count,created_at,status').eq('visibility', 'private').order('reply_count').order('created_at', { ascending: false }).limit(200).then(function (x) {
      if (x.error) { b.innerHTML = '<p class="err">' + esc(msgErr(x.error)) + '</p>'; return; }
      var list = x.data || [];
      loadPeople(list.map(function (p) { return p.author_id; })).then(function () {
        b.innerHTML = list.length ? '<div class="cm-table">' + list.map(function (p) {
          return '<div class="cm-trow"><span>' + (p.reply_count ? '<span class="tag tag-oa">Answered</span>' : '<span class="tag cm-tag-private">Waiting</span>') + '</span><a href="' + link('community', { post: p.id }) + '"><strong>' + esc(p.title) + '</strong></a><span class="small muted">' + esc(personName(p.author_id)) + ' · ' + ago(p.created_at) + '</span></div>';
        }).join('') + '</div>' : '<div class="empty-state"><h2>No private questions</h2><p>Private questions from members appear here and are emailed to you.</p></div>';
      });
    });
  }
  function adPosts(b) {
    loadCategories().then(function () {
      return sb.from('posts').select('id,title,author_id,category,status,reply_count,like_count,created_at').eq('visibility', 'public').order('created_at', { ascending: false }).limit(200);
    }).then(function (x) {
      if (x.error) { b.innerHTML = '<p class="err">' + esc(msgErr(x.error)) + '</p>'; return; }
      var list = x.data || [];
      loadPeople(list.map(function (p) { return p.author_id; })).then(function () {
        b.innerHTML = list.length ? '<div class="cm-table">' + list.map(function (p) {
          return '<div class="cm-trow"><a href="' + link('community', { post: p.id }) + '"><strong>' + esc(p.title) + '</strong></a><span class="small muted">' + esc(catName[p.category] || p.category) + ' · ' + esc(personName(p.author_id)) + ' · ' + p.reply_count + ' replies · ' + ago(p.created_at) + '</span>'
            + '<span class="cm-bar"><span class="tag">' + esc(p.status) + '</span><button class="btn btn-quiet btn-sm" type="button" data-hide="' + p.id + '" data-s="' + p.status + '">' + (p.status === 'hidden' ? 'Unhide' : 'Hide') + '</button><button class="btn btn-quiet btn-sm danger-text" type="button" data-del="' + p.id + '">Delete</button></span></div>';
        }).join('') + '</div>' : '<p class="muted">No public discussions yet.</p>';
      });
      b.onclick = function (e) {
        var t = e.target.closest('button'); if (!t) return;
        if (t.hasAttribute('data-hide')) sb.from('posts').update({ status: t.getAttribute('data-s') === 'hidden' ? 'active' : 'hidden' }).eq('id', t.getAttribute('data-hide')).then(function (y) { if (y.error) return toast(msgErr(y.error), 'err'); adPosts(b); });
        if (t.hasAttribute('data-del') && confirmBox('Delete this post and its replies permanently?')) sb.from('posts').delete().eq('id', t.getAttribute('data-del')).then(function (y) { if (y.error) return toast(msgErr(y.error), 'err'); adPosts(b); });
      };
    });
  }
  function adReports(b) {
    sb.from('reports').select('*').order('status').order('created_at', { ascending: false }).limit(200).then(function (x) {
      if (x.error) { b.innerHTML = '<p class="err">' + esc(msgErr(x.error)) + '</p>'; return; }
      var list = x.data || [];
      var userIds = list.map(function (r) { return r.reporter_id; }).concat(list.filter(function (r) { return r.target_type === 'user'; }).map(function (r) { return r.target_id; }));
      var msgIds = list.filter(function (r) { return r.target_type === 'message'; }).map(function (r) { return Number(r.target_id); });
      var replyIds = list.filter(function (r) { return r.target_type === 'reply'; }).map(function (r) { return Number(r.target_id); });
      Promise.all([
        loadPeople(userIds),
        msgIds.length ? sb.from('messages').select('id,body,sender_id,conversation_id').in('id', msgIds) : Promise.resolve({ data: [] }),
        replyIds.length ? sb.from('replies').select('id,post_id,body,author_id').in('id', replyIds) : Promise.resolve({ data: [] })
      ]).then(function (res) {
        var msgs = {}, reps = {};
        (res[1].data || []).forEach(function (m) { msgs[m.id] = m; }); (res[2].data || []).forEach(function (m) { reps[m.id] = m; });
        b.innerHTML = list.length ? list.map(function (r) {
          var target = r.target_type === 'post' ? '<a href="' + link('community', { post: r.target_id }) + '">Open the post</a>'
            : r.target_type === 'reply' ? (reps[r.target_id] ? '<a href="' + link('community', { post: reps[r.target_id].post_id }) + '#reply-' + r.target_id + '">Open the reply</a><blockquote>' + esc(reps[r.target_id].body.slice(0, 400)) + '</blockquote>' : 'Reply no longer exists')
            : r.target_type === 'user' ? '<a href="' + link('profile', { id: r.target_id }) + '">' + esc(personName(r.target_id)) + '</a>'
            : (msgs[r.target_id] ? '<blockquote>' + esc(msgs[r.target_id].body.slice(0, 400)) + '</blockquote>' : '<span class="small muted">Message (visible only to the people in that conversation)</span>');
          return '<article class="cm-card cm-report' + (r.status !== 'open' ? ' done' : '') + '"><div class="cm-meta"><span class="tag' + (r.status === 'open' ? ' cm-tag-private' : '') + '">' + esc(r.status) + '</span><span class="tag">' + esc(r.target_type) + '</span><span class="small muted">by ' + esc(personName(r.reporter_id)) + ' · ' + ago(r.created_at) + '</span></div>'
            + '<p><strong>Reason:</strong> ' + esc(r.reason) + '</p><div>' + target + '</div>'
            + (r.status === 'open' ? '<div class="cm-bar"><button class="btn btn-primary btn-sm" type="button" data-resolve="' + r.id + '">Mark resolved</button><button class="btn btn-quiet btn-sm" type="button" data-dismiss="' + r.id + '">Dismiss</button>'
              + (r.target_type === 'post' ? '<button class="btn btn-quiet btn-sm" type="button" data-hidepost="' + esc(r.target_id) + '">Hide post</button>' : '')
              + (r.target_type === 'reply' ? '<button class="btn btn-quiet btn-sm" type="button" data-hidereply="' + esc(r.target_id) + '">Hide reply</button>' : '')
              + (r.target_type === 'user' ? '<button class="btn btn-quiet btn-sm" type="button" data-suspend="' + esc(r.target_id) + '">Suspend member</button>' : '') + '</div>' : '') + '</article>';
        }).join('') : '<div class="empty-state"><h2>No reports</h2><p>Reports from members appear here.</p></div>';
      });
      b.onclick = function (e) {
        var t = e.target.closest('button'); if (!t) return;
        var done = function (y) { if (y && y.error) return toast(msgErr(y.error), 'err'); adReports(b); };
        if (t.hasAttribute('data-resolve') || t.hasAttribute('data-dismiss')) {
          var id = t.getAttribute('data-resolve') || t.getAttribute('data-dismiss');
          sb.from('reports').update({ status: t.hasAttribute('data-resolve') ? 'resolved' : 'dismissed', resolved_at: new Date().toISOString(), resolved_by: me.id }).eq('id', id).then(done);
        } else if (t.hasAttribute('data-hidepost')) sb.from('posts').update({ status: 'hidden' }).eq('id', t.getAttribute('data-hidepost')).then(function (y) { toast(y.error ? msgErr(y.error) : 'Post hidden.'); });
        else if (t.hasAttribute('data-hidereply')) sb.from('replies').update({ status: 'hidden' }).eq('id', t.getAttribute('data-hidereply')).then(function (y) { toast(y.error ? msgErr(y.error) : 'Reply hidden.'); });
        else if (t.hasAttribute('data-suspend')) setStatus(t.getAttribute('data-suspend'), 'suspended', true, function () { adReports(b); });
      };
    });
  }
  function adAnnounce(b) {
    b.innerHTML = '<form class="cm-card cm-form" id="an-form" novalidate><h3>Send an announcement</h3>'
      + fld('an-title', 'Title', '<input id="an-title" maxlength="200" required>') + fld('an-body', 'Message', '<textarea id="an-body" rows="6" maxlength="10000" required></textarea>')
      + '<label class="check"><input type="checkbox" id="an-email"> Also email it to all approved members</label>'
      + '<p class="err" id="an-err" role="alert"></p><button class="btn btn-primary" type="submit">Send announcement</button></form><h3 class="cm-list-h">Earlier announcements</h3><div id="an-list"><p class="muted small">Loading…</p></div>';
    var load = function () {
      sb.from('announcements').select('*').order('created_at', { ascending: false }).limit(50).then(function (x) {
        $('#an-list').innerHTML = (x.data || []).map(function (a) { return '<article class="cm-card"><strong>' + esc(a.title) + '</strong> <span class="small muted">' + clock(a.created_at) + (a.send_email ? ' · emailed' : '') + '</span><div class="cm-body">' + linkify(a.body) + '</div><button class="btn btn-quiet btn-sm danger-text" type="button" data-del-an="' + a.id + '">Delete</button></article>'; }).join('') || '<p class="muted small">None yet.</p>';
      });
    };
    load();
    $('#an-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var t = $('#an-title').value.trim(), bd = $('#an-body').value.trim();
      if (t.length < 3 || !bd) { $('#an-err').textContent = 'Please write a title and a message.'; return; }
      if (!confirmBox('Send this announcement to all approved members' + ($('#an-email').checked ? ' by notification and email' : '') + '?')) return;
      sb.from('announcements').insert({ title: t, body: bd, send_email: $('#an-email').checked }).then(function (x) {
        if (x.error) { $('#an-err').textContent = msgErr(x.error); return; }
        toast('Announcement sent.'); $('#an-form').reset(); load();
      });
    });
    b.onclick = function (e) {
      var t = e.target.closest('[data-del-an]'); if (!t || !confirmBox('Delete this announcement?')) return;
      sb.from('announcements').delete().eq('id', t.getAttribute('data-del-an')).then(load);
    };
  }

  /* ---------------- start ---------------- */
  function boot() {
    var p = currentPage();
    if (CM_PAGES.indexOf(p) >= 0) render(p);
    // restore the header state for returning members without loading the library on every page view
    var hasSession = false;
    try { hasSession = Object.keys(localStorage).some(function (k) { return /^sb-.*-auth-token$/.test(k); }); } catch (e) { /* storage blocked */ }
    if (hasSession || /[?&]code=/.test(location.search)) client().catch(function () {});
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
