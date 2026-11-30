/* ResearchBridge app script. Plain JavaScript, no build step.
 * Sections: helpers, routing, site details, paper search, reading list, writing workspace, inquiry form.
 */
(function () {
  'use strict';

  var C = window.SITE_CONFIG || {};
  var OA = C.openAlex || {};
  var CR = C.crossref || {};

  /* ================= helpers ================= */
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function stripTags(s) { return String(s || '').replace(/<[^>]*>/g, ''); }
  function safeUrl(u) {
    if (!u) return '';
    try { var x = new URL(u); return (x.protocol === 'https:' || x.protocol === 'http:') ? x.href : ''; }
    catch (e) { return ''; }
  }
  var store = {
    get: function (k, d) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } },
    del: function (k) { try { localStorage.removeItem(k); } catch (e) { /* ignore */ } }
  };
  function isPlaceholder(s) { return !s || /^\[.*\]$/.test(String(s).trim()) || /@example\.com$/i.test(String(s).trim()); }

  function downloadFile(name, text, mime) {
    var blob = new Blob([text], { type: mime + ';charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = name; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 1000);
  }
  function copyText(text, onDone, onFail) {
    try {
      navigator.clipboard.writeText(text).then(onDone, onFail);
    } catch (e) { onFail(); }
  }
  function flash(el, msg) {
    el.textContent = msg;
    clearTimeout(el._t);
    el._t = setTimeout(function () { el.textContent = ''; }, 4000);
  }
  function slug(s) { return (String(s || 'draft').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60)) || 'draft'; }

  /* ================= site details ================= */
  var siteName = C.siteName || 'ResearchBridge';
  $$('[data-site-name]').forEach(function (el) { el.textContent = siteName; });
  $('#footer-tagline').textContent = C.tagline || '';
  $('#year').textContent = new Date().getFullYear();

  /* ================= routing ================= */
  var PAGES = ['home', 'papers', 'write', 'support', 'about', 'privacy', 'community', 'ask', 'researchers', 'messages', 'register', 'login', 'profile', 'admin'];
  var ALIAS = { contact: 'support', collaborate: 'support' };
  var TITLES = { home: '', papers: 'Find Papers', write: 'Write Your Article', support: 'Research Support', about: 'About', privacy: 'Privacy',
    community: 'Research Community', ask: 'Ask a Question', researchers: 'Find Researchers', messages: 'Messages', register: 'Register', login: 'Log in', profile: 'My Profile', admin: 'Admin Dashboard' };
  var DESCS = {
    home: 'Search scholarly literature across all disciplines, find open-access copies, cite papers in APA, EndNote or Mendeley, and draft your research article.',
    papers: 'Search millions of scholarly papers by keyword, author or DOI. See open-access copies, publisher links, citations and SCImago journal quartiles.',
    write: 'Draft an original research or review article section by section and download it as a formatted Word or PDF manuscript.',
    support: 'Ask the ResearchBridge team about research collaboration, literature searches and scientific manuscript editing.',
    about: 'ResearchBridge was created by Shoaib Siddique under the guidance of Professor Dr. Bo-Tau Liu at YunTech, Taiwan.',
    privacy: 'What ResearchBridge collects through its forms, why, and how your searches and drafts stay private.',
    community: 'A research community where approved students, researchers and professors ask questions, share ideas and discuss research.',
    ask: 'Ask a research question in the ResearchBridge community, publicly or privately to the ResearchBridge team.',
    researchers: 'Find researchers in the ResearchBridge community by name, research field, affiliation or country.',
    messages: 'Private messages and group discussions for ResearchBridge community members.',
    register: 'Join the ResearchBridge Research Community. Registrations are reviewed by the ResearchBridge team.',
    login: 'Log in to the ResearchBridge Research Community.',
    profile: 'Your ResearchBridge researcher profile.',
    admin: 'ResearchBridge community administration.'
  };
  // On the live site pages have real addresses (/papers, /about …); in a local file or preview they use #papers.
  var siteUrl = String(C.siteUrl || '').replace(/\/$/, '');
  var siteHost = (siteUrl.match(/^https?:\/\/([^\/]+)/) || [])[1] || '';
  var PATHS = location.protocol.indexOf('http') === 0
    && (location.host === siteHost || /\.netlify\.app$|\.github\.io$|^localhost$|^127\.0\.0\.1$/.test(location.hostname));
  function pageFromPath() {
    var p = location.pathname.replace(/^\/+|\/+$/g, '').replace(/\.html?$/, '');
    if (p === 'index') p = '';
    return p || '';
  }
  function setMeta(page) {
    var d = document.querySelector('meta[name="description"]');
    if (d) d.setAttribute('content', DESCS[page] || DESCS.home);
    var can = document.querySelector('link[rel="canonical"]');
    if (can && siteUrl) can.setAttribute('href', siteUrl + (page === 'home' ? '/' : '/' + page));
  }
  if (PATHS) {
    // Old #page links become /page addresses.
    var oldHash = (location.hash || '').replace(/^#/, '');
    if (oldHash && PAGES.indexOf(oldHash) >= 0 && !pageFromPath()) history.replaceState(null, '', '/' + (oldHash === 'home' ? '' : oldHash));
    $$('a[href^="#"]').forEach(function (a) {
      var t = a.getAttribute('href').slice(1);
      if (PAGES.indexOf(t) >= 0) a.setAttribute('href', t === 'home' ? '/' : '/' + t);
    });
    document.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('a[href]');
      if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || a.target === '_blank') return;
      var href = a.getAttribute('href');
      var t = href.charAt(0) === '#' ? href.slice(1) : (href.charAt(0) === '/' ? href.replace(/^\/+/, '') || 'home' : null);
      if (t === null) return;
      var qs = t.indexOf('?') >= 0 ? t.slice(t.indexOf('?')) : '';
      t = t.replace(/\?.*$/, '').replace(/\/+$/, '') || 'home';
      if (PAGES.indexOf(t) < 0) return;
      e.preventDefault();
      var dest = (t === 'home' ? '/' : '/' + t) + qs;
      if (dest !== location.pathname + location.search) history.pushState(null, '', dest);
      route();
    });
    window.addEventListener('popstate', route);
  }

  // Hide the Research Support page and every link to it when showSupport is false.
  if (C.showSupport === false) {
    PAGES = PAGES.filter(function (p) { return p !== 'support'; });
    ALIAS = {};
    $$('a[href="#support"], a[href="#collaborate"]').forEach(function (el) {
      var li = el.closest('li'); (li || el).style.display = 'none';
    });
    $$('a[href="#contact"]').forEach(function (el) {
      if (C.contactEmail) el.setAttribute('href', 'mailto:' + C.contactEmail);
      else { var li = el.closest('li'); (li || el).style.display = 'none'; }
    });
    document.body.classList.add('no-support');
  }

  function route() {
    var h = (location.hash || '').replace(/^#/, '').replace(/\?.*$/, '');
    if (PATHS && (!h || PAGES.indexOf(h) < 0 && !ALIAS[h])) h = pageFromPath() || h;
    h = h || 'home';
    var page = ALIAS[h] || (PAGES.indexOf(h) >= 0 ? h : 'home');
    $$('.page').forEach(function (p) { p.hidden = p.id !== 'page-' + page; });
    $$('.nav-links a').forEach(function (a) {
      if (a.dataset.route === page) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    closeMenu();
    document.title = TITLES[page] ? TITLES[page] + ' · ' + siteName : siteName + ' · Find research, cite papers and write your article';
    setMeta(page);
    try { document.dispatchEvent(new CustomEvent('rb:route', { detail: { page: page } })); } catch (err) { /* old browsers */ }
    if (h === 'collaborate') { setHelpType('collab-original'); scrollToEl($('#inquiry')); }
    else if (h === 'contact') { scrollToEl($('#inquiry')); }
    else window.scrollTo(0, 0);
  }
  window.RB_ROUTE = route; window.RB_PATHS = PATHS;
  function scrollToEl(el) { setTimeout(function () { el.scrollIntoView({ block: 'start' }); }, 30); }
  window.addEventListener('hashchange', route);
  // Clicking a link to the hash we're already on doesn't fire hashchange, so handle it here.
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href^="#"]');
    if (a && a.getAttribute('href') === location.hash) { e.preventDefault(); route(); }
  });

  var menuBtn = $('#menu-btn'), navLinks = $('#nav-links');
  menuBtn.addEventListener('click', function () {
    var open = !navLinks.classList.contains('open');
    navLinks.classList.toggle('open', open);
    menuBtn.setAttribute('aria-expanded', String(open));
  });
  function closeMenu() { navLinks.classList.remove('open'); menuBtn.setAttribute('aria-expanded', 'false'); }

  function go(page) {
    if (location.hash === '#' + page) route(); else location.hash = page;
  }

  /* ================= paper search (OpenAlex) ================= */
  var FIELDS = [
    ['11', 'Agricultural and Biological Sciences'], ['12', 'Arts and Humanities'],
    ['13', 'Biochemistry, Genetics and Molecular Biology'], ['14', 'Business, Management and Accounting'],
    ['15', 'Chemical Engineering'], ['16', 'Chemistry'], ['17', 'Computer Science'], ['18', 'Decision Sciences'],
    ['19', 'Earth and Planetary Sciences'], ['20', 'Economics, Econometrics and Finance'], ['21', 'Energy'],
    ['22', 'Engineering'], ['23', 'Environmental Science'], ['24', 'Immunology and Microbiology'],
    ['25', 'Materials Science'], ['26', 'Mathematics'], ['27', 'Medicine'], ['28', 'Neuroscience'],
    ['29', 'Nursing'], ['30', 'Pharmacology, Toxicology and Pharmaceutics'], ['31', 'Physics and Astronomy'],
    ['32', 'Psychology'], ['33', 'Social Sciences'], ['34', 'Veterinary'], ['35', 'Dentistry'], ['36', 'Health Professions']
  ];
  var TYPE_LABELS = { article: 'Article', review: 'Review', preprint: 'Preprint', 'book-chapter': 'Book chapter', book: 'Book', dissertation: 'Thesis', dataset: 'Dataset' };
  var SELECT = 'id,doi,display_name,publication_year,type,cited_by_count,authorships,primary_location,best_oa_location,open_access,abstract_inverted_index';
  var PER_PAGE = 20;
  var DOI_RE = /^(https?:\/\/(dx\.)?doi\.org\/|doi:\s*)?10\.\d{4,9}\/\S+$/i;

  var fieldSel = $('#ps-field');
  FIELDS.forEach(function (f) { var o = document.createElement('option'); o.value = f[0]; o.textContent = f[1]; fieldSel.appendChild(o); });

  var S = { q: '', mode: 'all', from: '', to: '', field: '', type: '', oa: false, sort: 'relevance', page: 1 };
  var currentWorks = {};
  var resultsEl = $('#results');

  function readForm() {
    S.q = $('#ps-q').value.trim();
    S.mode = $('#ps-mode').value;
    S.from = $('#ps-from').value.trim();
    S.to = $('#ps-to').value.trim();
    S.field = fieldSel.value;
    S.type = $('#ps-type').value;
    S.oa = $('#ps-oa').checked;
    S.sort = $('#ps-sort').value;
    if (S.mode === 'all' && DOI_RE.test(S.q)) { S.mode = 'doi'; $('#ps-mode').value = 'doi'; }
  }
  function normDoi(q) { return q.trim().replace(/^https?:\/\/(dx\.)?doi\.org\//i, '').replace(/^doi:\s*/i, ''); }

  function buildParams() {
    var p = new URLSearchParams();
    var filters = [];
    var clean = S.q.replace(/[,|]/g, ' ').trim();
    if (S.q) {
      if (S.mode === 'all') p.set('search', S.q);
      else if (S.mode === 'title') filters.push('title.search:' + clean);
      else if (S.mode === 'author') filters.push('raw_author_name.search:' + clean);
      else if (S.mode === 'doi') filters.push('doi:' + normDoi(S.q));
    }
    // A DOI points to one paper, so other filters are ignored for DOI searches.
    if (S.mode === 'doi' && S.q) {
      p.set('filter', filters.join(','));
      p.set('per_page', String(PER_PAGE)); p.set('page', '1'); p.set('select', SELECT);
      return p;
    }
    var from = parseInt(S.from, 10), to = parseInt(S.to, 10);
    if (from && to) filters.push('publication_year:' + Math.min(from, to) + '-' + Math.max(from, to));
    else if (from) filters.push('publication_year:>' + (from - 1));
    else if (to) filters.push('publication_year:<' + (to + 1));
    if (S.field) filters.push('primary_topic.field.id:' + S.field);
    if (S.type) filters.push('type:' + S.type);
    if (S.oa) filters.push('is_oa:true');
    if (filters.length) p.set('filter', filters.join(','));
    if (S.sort === 'newest') p.set('sort', 'publication_date:desc');
    else if (S.sort === 'cited') p.set('sort', 'cited_by_count:desc');
    p.set('per_page', String(PER_PAGE));
    p.set('page', String(S.page));
    p.set('select', SELECT);
    return p;
  }
  function apiUrl(p) {
    if (OA.proxyUrl) { p.set('path', 'works'); return OA.proxyUrl + (OA.proxyUrl.indexOf('?') >= 0 ? '&' : '?') + p.toString(); }
    return 'https://api.openalex.org/works?' + p.toString();
  }

  // Without a key, OpenAlex gives each network a small free daily budget. When that runs out (429),
  // retry once through the site's key proxy (openAlex.fallbackUrl, a Cloudflare Worker) or key (openAlex.apiKey).
  function oaFetch(url, opts) {
    return fetch(url, opts).then(function (res) {
      if (res.status !== 429 || OA.proxyUrl || url.indexOf('https://api.openalex.org/works?') !== 0) return res;
      var qs = url.split('?')[1];
      if (OA.fallbackUrl) return fetch(OA.fallbackUrl + (OA.fallbackUrl.indexOf('?') >= 0 ? '&' : '?') + 'path=works&' + qs, opts);
      if (OA.apiKey) return fetch(url + '&api_key=' + encodeURIComponent(OA.apiKey), opts);
      return res;
    });
  }

  var reqId = 0;
  function runSearch() {
    var hasFilter = S.from || S.to || S.field || S.type || S.oa;
    if (!S.q && !hasFilter) {
      resultsEl.innerHTML = '<div class="empty-state"><h2>Type something to search</h2><p>Enter a topic, title, author name, or DOI, or choose a filter.</p></div>';
      return;
    }
    var id = ++reqId;
    var controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timedOut = false;
    var timer = setTimeout(function () { timedOut = true; if (controller) controller.abort(); }, 20000);
    resultsEl.innerHTML = '<div class="loading" aria-label="Loading results"><p class="muted">Searching OpenAlex…</p><div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div></div>';

    oaFetch(apiUrl(buildParams()), { signal: controller ? controller.signal : undefined, headers: { Accept: 'application/json' } })
      .then(function (res) {
        if (!res.ok) {
          return res.json().catch(function () { return {}; }).then(function (body) {
            throw { status: res.status, message: body && (body.message || body.error) };
          });
        }
        return res.json();
      })
      .then(function (data) {
        if (id !== reqId) return;
        if (S.mode === 'doi' && S.q && !(data.results || []).length) return crossrefOnly(normDoi(S.q), id, data);
        renderResults(data, false);
      })
      .catch(function (err) {
        if (id !== reqId) return;
        if (S.mode === 'doi' && S.q && !timedOut) return crossrefOnly(normDoi(S.q), id, null, err);
        renderError(err, timedOut);
      })
      .then(function () { clearTimeout(timer); });
  }

  /* ---------- Crossref: DOI verification ---------- */
  var crCache = {};
  function crossrefUrl(doi) {
    if (CR.proxyUrl) return CR.proxyUrl + (CR.proxyUrl.indexOf('?') >= 0 ? '&' : '?') + 'doi=' + encodeURIComponent(doi);
    return 'https://api.crossref.org/works/' + encodeURIComponent(doi);
  }
  // Resolves to {status:'ok', msg} | {status:'missing'} | {status:'error'}
  function crossrefLookup(doi) {
    var key = doi.toLowerCase();
    function attempt() {
      return fetch(crossrefUrl(doi), { headers: { Accept: 'application/json' } })
        .then(function (res) {
          if (res.status === 404) return { status: 'missing' };
          if (!res.ok) throw new Error('status ' + res.status);
          return res.json().then(function (j) { return { status: 'ok', msg: j.message }; });
        });
    }
    if (!crCache[key]) {
      // Crossref sometimes drops a request when busy, so try once more after a short pause.
      crCache[key] = attempt()
        .catch(function () { return new Promise(function (r) { setTimeout(r, 1500); }).then(attempt); })
        .catch(function () { delete crCache[key]; return { status: 'error' }; });
    }
    return crCache[key];
  }
  function normTitle(t) { return stripTags(t).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, ' ').trim(); }
  function titlesMatch(a, b) {
    var A = normTitle(a).split(' ').filter(function (w) { return w.length > 2; });
    var B = normTitle(b).split(' ').filter(function (w) { return w.length > 2; });
    if (!A.length || !B.length) return normTitle(a) === normTitle(b);
    var setB = {}; B.forEach(function (w) { setB[w] = 1; });
    var hit = A.filter(function (w) { return setB[w]; }).length;
    return hit / Math.max(A.length, B.length) >= 0.6;
  }
  function ccLicense(m) {
    return (m.license || []).some(function (l) { return /creativecommons\.org/i.test(l.URL || ''); });
  }
  function crossrefPublisherUrl(m) {
    return safeUrl(m.resource && m.resource.primary && m.resource.primary.URL) || (m.DOI ? 'https://doi.org/' + m.DOI : '');
  }
  // Build a result card record from Crossref alone (used when OpenAlex has no record for a DOI).
  function compactCrossref(m) {
    var year = (m.issued && m.issued['date-parts'] && m.issued['date-parts'][0] && m.issued['date-parts'][0][0]) || '';
    var pub = crossrefPublisherUrl(m);
    var cc = ccLicense(m);
    return {
      id: 'crossref:' + String(m.DOI).toLowerCase(),
      title: stripTags((m.title || [])[0] || '').replace(/\s+/g, ' ').trim(),
      authors: (m.author || []).map(function (a) { return [a.given, a.family].filter(Boolean).join(' ') || a.name; }).filter(Boolean),
      corr: (m.author || []).slice(0, 1).map(function (a) {
        return { name: [a.given, a.family].filter(Boolean).join(' ') || a.name || '', inst: (a.affiliation && a.affiliation[0] && a.affiliation[0].name) || '', role: 'first' };
      }).filter(function (x) { return x.name; }),
      year: year,
      source: (m['container-title'] || [])[0] || m.publisher || '',
      issn: (m.ISSN || [])[0] || '',
      issns: m.ISSN || [],
      doi: m.DOI || '',
      type: { 'journal-article': 'article', 'book-chapter': 'book-chapter', 'posted-content': 'preprint', 'dissertation': 'dissertation', 'book': 'book', 'dataset': 'dataset' }[m.type] || m.type || '',
      isOa: cc,
      pdf: '',
      oaUrl: cc ? pub : '',
      oaNote: cc ? 'Open licence confirmed by Crossref' : '',
      publisher: pub,
      publisherName: m.publisher || '',
      record: 'Crossref',
      recordUrl: m.DOI ? 'https://api.crossref.org/works/' + encodeURIComponent(m.DOI) : '',
      doiCheck: 'verified',
      cited: typeof m['is-referenced-by-count'] === 'number' ? m['is-referenced-by-count'] : undefined
    };
  }
  function crossrefOnly(doi, id, emptyData, oaErr) {
    crossrefLookup(doi).then(function (r) {
      if (id !== reqId) return;
      if (r.status === 'ok') {
        renderResults({ meta: { count: 1 }, results: [], crossref: [compactCrossref(r.msg)] }, false);
      } else if (oaErr) {
        renderError(oaErr, false);
      } else {
        resultsEl.innerHTML = '<div class="empty-state"><h2>No paper found for this DOI</h2><p>Neither OpenAlex nor Crossref has a record for <strong>' + esc(doi) + '</strong>. Check the DOI for typos, or try the external search links above. Some DOIs (for example datasets) are registered with other agencies such as DataCite.</p></div>';
      }
    });
  }

  // Check each result's DOI against Crossref, a few at a time, and update its card.
  function verifyResults() {
    var queue = Object.keys(currentWorks).map(function (k) { return currentWorks[k]; })
      .filter(function (r) { return r.doi && !r.doiCheck; });
    var running = 0;
    function next() {
      while (running < 4 && queue.length) {
        (function (r) {
          running++;
          crossrefLookup(r.doi).then(function (res) {
            applyCheck(r, res);
            running--; next();
          });
        })(queue.shift());
      }
    }
    next();
  }
  function applyCheck(r, res) {
    if (res.status === 'ok') {
      var m = res.msg;
      r.doiCheck = titlesMatch(r.title, (m.title || [])[0] || '') ? 'verified' : 'mismatch';
      r.publisherName = m.publisher || '';
      var crPub = crossrefPublisherUrl(m);
      if (crPub) r.publisher = crPub;
      if (ccLicense(m)) { r.isOa = true; r.oaNote = 'Open licence confirmed by Crossref'; if (!r.pdf && !r.oaUrl) r.oaUrl = crPub; }
    } else if (res.status === 'missing') r.doiCheck = 'missing';
    else r.doiCheck = 'error';
    var card = document.querySelector('[data-card="' + cssEsc(r.id) + '"]');
    if (card) {
      // Re-render the card, but keep any panel the reader has open (request form, citation, abstract) as it is.
      var open = Array.prototype.filter.call(card.querySelectorAll('.req-panel, .cite-panel, .help-panel, .abstract'), function (el) { return !el.hidden && el.id; });
      var tmp = document.createElement('div');
      tmp.innerHTML = resultCard(r, card.getAttribute('data-abs-text') || '', card.getAttribute('data-n'));
      var fresh = tmp.firstElementChild;
      open.forEach(function (el) {
        var slot = fresh.querySelector('#' + cssEsc(el.id));
        if (!slot) return;
        slot.parentNode.replaceChild(el, slot);
        var b = fresh.querySelector('[aria-controls="' + el.id + '"]') || fresh.querySelector((el.classList.contains('req-panel') ? '[data-req]' : el.classList.contains('cite-panel') ? '[data-cite]' : el.classList.contains('help-panel') ? '[data-access]' : '[data-abs]'));
        if (b) b.setAttribute('aria-expanded', 'true');
      });
      card.parentNode.replaceChild(fresh, card);
    }
    // keep saved copy in sync
    var i = savedIds().indexOf(r.id);
    if (i >= 0) { readingList[i] = r; store.set(RL_KEY, readingList); }
  }
  function cssEsc(s) { return window.CSS && CSS.escape ? CSS.escape(s) : String(s).replace(/["\\]/g, '\\$&'); }
  function verifyBadge(r) {
    if (!r.doi) return '<span class="verify v-none">No DOI</span>';
    switch (r.doiCheck) {
      case 'verified': return '<span class="verify v-ok">DOI verified by Crossref</span>';
      case 'mismatch': return '<span class="verify v-warn">DOI found in Crossref, but the title differs. Check before citing.</span>';
      case 'missing': return '<span class="verify v-none">DOI not in Crossref (may be registered elsewhere, e.g. DataCite)</span>';
      case 'error': return '<span class="verify v-none">Couldn\'t check DOI with Crossref right now</span>';
      default: return '<span class="verify">Checking DOI with Crossref…</span>';
    }
  }

  /* ---------- request a copy from the author ---------- */
  var REQ_KEY = 'rb_requester';
  function lastName(n) { var p = String(n || '').trim().split(/\s+/); return p[p.length - 1] || ''; }
  function requestEmail(r, me) {
    var a = r.corr && r.corr[0];
    var subject = 'Request for a copy of your paper: ' + (r.title || 'your article');
    var lines = [];
    lines.push('Dear ' + (a ? 'Dr. ' + lastName(a.name) : 'Author') + ',');
    lines.push('');
    lines.push('My name is ' + (me.name || '[your name]') + (me.aff ? ', and I am at ' + me.aff : '') + '. I am very interested in your paper:');
    lines.push('');
    lines.push('"' + (r.title || '') + '"' + (r.source ? ', ' + r.source : '') + (r.year ? ' (' + r.year + ')' : ''));
    if (r.doi) lines.push('https://doi.org/' + r.doi);
    lines.push('');
    lines.push('I do not have access to the full text. Would you be willing to share a copy (the published PDF or your accepted manuscript) for my personal research use?');
    lines.push('');
    lines.push('Thank you very much for your time.');
    lines.push('');
    lines.push('Best regards,');
    lines.push(me.name || '[your name]');
    if (me.aff) lines.push(me.aff);
    return { subject: subject, body: lines.join('\n') };
  }
  function buildRequestPanel(panel, r, n) {
    var me = store.get(REQ_KEY, {}) || {};
    var a = r.corr && r.corr[0];
    var who = '';
    if (a && a.role === 'corresponding') {
      who = '<p>Corresponding author: <strong>' + r.corr.map(function (c) { return esc(c.name) + (c.inst ? ' <span class="muted">(' + esc(c.inst) + ')</span>' : ''); }).join(', ') + '</strong></p>';
    } else if (a) {
      who = '<p>No corresponding author is listed, so we suggest the first author: <strong>' + esc(a.name) + '</strong>' + (a.inst ? ' <span class="muted">(' + esc(a.inst) + ')</span>' : '') + '</p>';
    } else {
      who = '<p>No author details are listed for this paper.</p>';
    }
    var google = 'https://www.google.com/search?q=' + encodeURIComponent((a ? '"' + a.name + '" ' + (a.inst || '') + ' email' : '"' + r.title + '" corresponding author email'));
    var rg = 'https://www.researchgate.net/search/publication?q=' + encodeURIComponent(r.title || '');
    panel.innerHTML = '<p><strong>No open-access copy was found.</strong> Most authors are happy to send a copy of their own paper for personal research.</p>'
      + who
      + '<p class="small muted">Author email addresses are not published in OpenAlex or Crossref. You can usually find the email on the '
      + (r.publisher ? '<a href="' + esc(r.publisher) + '" target="_blank" rel="noopener">publisher page</a>' : 'publisher page')
      + ' (look for the envelope icon next to an author name), or <a href="' + esc(google) + '" target="_blank" rel="noopener">search for it</a>. You can also ask on <a href="' + esc(rg) + '" target="_blank" rel="noopener">ResearchGate</a>.</p>'
      + '<div class="grid-3">'
      + '<div class="field"><label for="rq-name-' + n + '">Your name</label><input id="rq-name-' + n + '" type="text" value="' + esc(me.name || '') + '"></div>'
      + '<div class="field"><label for="rq-aff-' + n + '">Your university <span class="muted">(optional)</span></label><input id="rq-aff-' + n + '" type="text" value="' + esc(me.aff || '') + '"></div>'
      + '<div class="field"><label for="rq-to-' + n + '">Author\'s email</label><input id="rq-to-' + n + '" type="email" placeholder="Paste it here once you find it"></div>'
      + '</div>'
      + '<div class="field"><label for="rq-text-' + n + '">Your request email</label><textarea id="rq-text-' + n + '" rows="9"></textarea></div>'
      + '<div class="row"><a class="btn btn-primary btn-sm" id="rq-mail-' + n + '" target="_blank" rel="noopener">Open in my email app</a>'
      + '<button class="btn btn-secondary btn-sm" type="button" id="rq-copy-' + n + '">Copy email text</button></div>'
      + '<p class="small status" id="rq-status-' + n + '" role="status"></p>';
    var nameI = $('#rq-name-' + n), affI = $('#rq-aff-' + n), toI = $('#rq-to-' + n), textI = $('#rq-text-' + n), mailA = $('#rq-mail-' + n);
    var subject = '';
    var edited = false;
    function refresh() {
      var mine = { name: nameI.value.trim(), aff: affI.value.trim() };
      store.set(REQ_KEY, mine);
      var em = requestEmail(r, mine);
      subject = em.subject;
      if (!edited) textI.value = em.body;
      var to = toI.value.trim();
      mailA.href = 'mailto:' + encodeURIComponent(to).replace(/%40/g, '@') + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(textI.value);
    }
    [nameI, affI, toI].forEach(function (el) { el.addEventListener('input', refresh); });
    textI.addEventListener('input', function () { edited = true; refresh(); });
    $('#rq-copy-' + n).addEventListener('click', function () {
      var st = $('#rq-status-' + n);
      copyText('Subject: ' + subject + '\n\n' + textI.value, function () { flash(st, 'Copied. Paste it into a new email to the author.'); },
        function () { textI.focus(); textI.select(); flash(st, 'Text selected. Press Ctrl+C (or Cmd+C) to copy it.'); });
    });
    refresh();
  }

  /* Sends a site form. With formEndpoint set in config.js (e.g. Formspree, for hosts without Netlify Forms)
     it posts JSON there; otherwise it uses Netlify Forms on this site. */
  function postForm(data, encoded) {
    if (C.formEndpoint) {
      var payload = {}; Object.keys(data).forEach(function (k) { if (k !== 'form-name') payload[k] = data[k]; });
      var kind = { 'paper-request': 'paper access request', 'team-message': 'message from a visitor' }[data['form-name']] || 'draft copy';
      payload._subject = 'ResearchBridge: ' + kind + (data.title ? ' - ' + data.title : '');
      if (data.email) payload._replyto = data.email;
      return fetch(C.formEndpoint, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(payload) });
    }
    return fetch('/', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: encoded });
  }
  /* ---------- "Need help? Email our team" box on the Find Papers page ---------- */
  (function () {
    var form = $('#team-form'); if (!form) return;
    var st = $('#tm-status'), btn = form.querySelector('button[type="submit"]');
    var me = store.get(REQ_KEY, {}) || {};
    if (me.name) $('#tm-name').value = me.name;
    if (me.email) $('#tm-email').value = me.email;
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var name = $('#tm-name').value.trim(), email = $('#tm-email').value.trim(), msg = $('#tm-msg').value.trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { st.textContent = 'Please enter your email so we can reply.'; $('#tm-email').focus(); return; }
      if (!msg) { st.textContent = 'Please write your message.'; $('#tm-msg').focus(); return; }
      var mine = store.get(REQ_KEY, {}) || {}; mine.email = email; if (name) mine.name = name; store.set(REQ_KEY, mine);
      var q = $('#ps-q') ? $('#ps-q').value.trim() : '';
      var data = { 'form-name': 'team-message', name: name, email: email, message: msg, search: q };
      var body = Object.keys(data).map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(data[k]); }).join('&');
      btn.disabled = true; st.textContent = 'Sending…';
      postForm(data, body)
        .then(function (res) {
          if (!res.ok) throw new Error('HTTP ' + res.status);
          form.innerHTML = '<p class="help-done" role="status">Thank you, your message has been sent to the ResearchBridge team.</p><p class="small">We aim to reply to ' + esc(email) + ' within 24 hours.</p>';
        })
        .catch(function () {
          btn.disabled = false;
          var to = C.contactEmail || '';
          var mail = 'mailto:' + to + '?subject=' + encodeURIComponent('Message from ResearchBridge') + '&body=' + encodeURIComponent(msg + '\n\nName: ' + name + '\nEmail: ' + email);
          st.innerHTML = 'Online sending didn\'t work right now. <a href="' + esc(mail) + '">Email your message to ' + esc(to) + '</a> instead.';
        });
    });
  })();

  /* ---------- "Request help accessing this paper" ("paper-request") ---------- */
  var HELP_DONE = 'Your request has been received. Our team will look for an openly available copy or suggest another way to access the paper.';
  function helpEnabled() { return !(C.paperRequest && C.paperRequest.enabled === false); }
  function buildHelpPanel(panel, r, n) {
    var me = store.get(REQ_KEY, {}) || {};
    var link = r.doi ? 'https://doi.org/' + r.doi : (r.publisher || r.recordUrl || '');
    panel.innerHTML = '<h4>Request help accessing this paper</h4>'
      + '<p class="small">Our team will look for an openly available copy or suggest another way to access it. <strong>We aim to reply by email within 24 hours.</strong></p>'
      + '<form class="help-form" novalidate>'
      + '<div class="field"><label for="hp-title-' + n + '">Paper title</label><input id="hp-title-' + n + '" name="title" type="text" required value="' + esc(r.title || '') + '"></div>'
      + '<div class="field"><label for="hp-link-' + n + '">DOI or publisher URL</label><input id="hp-link-' + n + '" name="link" type="text" value="' + esc(link) + '"></div>'
      + '<div class="grid-2">'
      + '<div class="field"><label for="hp-name-' + n + '">Your name</label><input id="hp-name-' + n + '" name="name" type="text" autocomplete="name" value="' + esc(me.name || '') + '"></div>'
      + '<div class="field"><label for="hp-email-' + n + '">Your email</label><input id="hp-email-' + n + '" name="email" type="email" required autocomplete="email" value="' + esc(me.email || '') + '"></div>'
      + '</div>'
      + '<div class="field"><label for="hp-note-' + n + '">Message <span class="muted">(optional)</span></label><textarea id="hp-note-' + n + '" name="note" rows="2" placeholder="e.g. I need it for my thesis"></textarea></div>'
      + '<div class="row"><button class="btn btn-primary btn-sm" type="submit">Send request</button></div>'
      + '<p class="small status" id="hp-status-' + n + '" role="status"></p>'
      + '<p class="small muted">We use these details only to answer this request. See <a href="#privacy">Privacy</a>.</p>'
      + '</form>';
    var form = panel.querySelector('form'), st = $('#hp-status-' + n), btn = form.querySelector('button[type="submit"]');
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var title = $('#hp-title-' + n).value.trim(), email = $('#hp-email-' + n).value.trim(), name = $('#hp-name-' + n).value.trim();
      if (!title) { st.textContent = 'Please enter the paper title.'; $('#hp-title-' + n).focus(); return; }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { st.textContent = 'Please enter your email so we can reply.'; $('#hp-email-' + n).focus(); return; }
      var mine = store.get(REQ_KEY, {}) || {}; mine.email = email; if (name) mine.name = name; store.set(REQ_KEY, mine);
      var data = { 'form-name': 'paper-request', title: title, link: $('#hp-link-' + n).value.trim(), name: name, email: email,
        note: $('#hp-note-' + n).value.trim(), doi: r.doi || '', journal: r.source || '', year: r.year || '' };
      var body = Object.keys(data).map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(data[k]); }).join('&');
      btn.disabled = true; st.textContent = 'Sending…';
      postForm(data, body)
        .then(function (res) {
          if (!res.ok) throw new Error('HTTP ' + res.status);
          form.innerHTML = '<p class="help-done" role="status">' + esc(HELP_DONE) + '</p><p class="small">We aim to reply to ' + esc(email) + ' within 24 hours.</p>';
        })
        .catch(function () {
          btn.disabled = false;
          var to = C.contactEmail || '';
          var mail = 'mailto:' + to + '?subject=' + encodeURIComponent('Paper access request: ' + title) + '&body=' + encodeURIComponent(
            'Title: ' + title + '\nDOI or URL: ' + data.link + '\n\nName: ' + name + '\nEmail: ' + email + '\nNote: ' + data.note);
          st.innerHTML = 'Online sending didn\'t work right now. <a href="' + esc(mail) + '">Email the request to ' + esc(to) + '</a> instead.';
        });
    });
  }

  function renderError(err, timedOut) {
    var title = 'Something went wrong', text = '';
    if (timedOut) { title = 'The search took too long'; text = 'OpenAlex didn\'t respond in time. Please try again in a moment.'; }
    else if (err && err.status === 429) { title = 'Too many searches right now'; text = 'OpenAlex limits how many searches can be made from one network each day. Please wait a little and try again.'; }
    else if (err && err.status === 400) { title = 'OpenAlex couldn\'t read this search'; text = 'Try simpler words, remove special characters, or check the DOI format (for example 10.1038/nature14539).'; }
    else if (err && err.status >= 500) { title = 'OpenAlex is having trouble'; text = 'The search service returned an error (' + err.status + '). Please try again later.'; }
    else { title = 'Couldn\'t reach OpenAlex'; text = 'Check your internet connection and try again. If you are viewing a preview, live search may be blocked there.'; }
    var html = '<div class="error-state" role="alert"><h2>' + esc(title) + '</h2><p>' + esc(text) + '</p><div class="row"><button class="btn btn-secondary btn-sm" type="button" data-retry>Try again</button>';
    if (OA.showSampleOnError && window.SAMPLE_RESULTS) html += '<button class="btn btn-quiet btn-sm" type="button" data-sample>Show sample results (saved example, not live)</button>';
    html += '</div></div>';
    resultsEl.innerHTML = html;
  }
  resultsEl.addEventListener('click', function (e) {
    var t = e.target.closest('button');
    if (!t) return;
    if (t.hasAttribute('data-retry')) runSearch();
    else if (t.hasAttribute('data-sample')) renderResults(window.SAMPLE_RESULTS, true);
    else if (t.hasAttribute('data-page')) { S.page += Number(t.getAttribute('data-page')); runSearch(); $('#paper-search').scrollIntoView({ block: 'start' }); }
    else if (t.hasAttribute('data-save')) toggleSave(t.getAttribute('data-save'));
    else if (t.hasAttribute('data-cite')) {
      var cp = document.getElementById('cite-' + t.getAttribute('data-n'));
      var cr = currentWorks[t.getAttribute('data-cite')];
      if (!cp || !cr) return;
      if (!cp.innerHTML) buildCitePanel(cp, cr);
      cp.hidden = !cp.hidden;
      t.setAttribute('aria-expanded', String(!cp.hidden));
    }
    else if (t.hasAttribute('data-req')) {
      var panel = document.getElementById('req-' + t.getAttribute('data-n'));
      var rec = currentWorks[t.getAttribute('data-req')];
      if (!panel || !rec) return;
      if (panel.hidden && !panel.innerHTML) buildRequestPanel(panel, rec, t.getAttribute('data-n'));
      panel.hidden = !panel.hidden;
      t.setAttribute('aria-expanded', String(!panel.hidden));
    }
    else if (t.hasAttribute('data-access')) {
      var hp = document.getElementById('help-' + t.getAttribute('data-n'));
      var hr = currentWorks[t.getAttribute('data-access')];
      if (!hp || !hr) return;
      if (hp.hidden && !hp.innerHTML) buildHelpPanel(hp, hr, t.getAttribute('data-n'));
      hp.hidden = !hp.hidden;
      t.setAttribute('aria-expanded', String(!hp.hidden));
    }
    else if (t.hasAttribute('data-abs')) {
      var box = document.getElementById(t.getAttribute('aria-controls'));
      box.hidden = !box.hidden;
      t.setAttribute('aria-expanded', String(!box.hidden));
      t.textContent = box.hidden ? 'Show abstract' : 'Hide abstract';
    }
  });

  function abstractText(inv) {
    if (!inv) return '';
    var arr = [];
    Object.keys(inv).forEach(function (w) { inv[w].forEach(function (pos) { arr[pos] = w; }); });
    return arr.filter(Boolean).join(' ');
  }

  // Turn an OpenAlex work into the small record we display and save.
  // Corresponding author(s) as flagged by OpenAlex; falls back to the first author.
  function corrAuthors(auths) {
    function info(a, role) {
      var inst = (a.institutions && a.institutions[0] && a.institutions[0].display_name) || (a.raw_affiliation_strings && a.raw_affiliation_strings[0]) || '';
      return { name: (a.author && a.author.display_name) || a.raw_author_name || '', inst: inst, role: role };
    }
    var c = auths.filter(function (a) { return a.is_corresponding; }).map(function (a) { return info(a, 'corresponding'); });
    if (!c.length && auths[0]) c = [info(auths[0], 'first')];
    return c.filter(function (x) { return x.name; }).slice(0, 3);
  }

  function compact(w) {
    var pl = w.primary_location || {}, best = w.best_oa_location || {}, oa = w.open_access || {};
    var pdf = safeUrl(best.pdf_url) || (pl.is_oa ? safeUrl(pl.pdf_url) : '');
    var oaCopy = '';
    if (!pdf) oaCopy = safeUrl(oa.oa_url) || safeUrl(best.landing_page_url);
    var doi = w.doi ? String(w.doi).replace(/^https?:\/\/doi\.org\//i, '') : '';
    var publisher = safeUrl(pl.landing_page_url) || (doi ? 'https://doi.org/' + doi : '');
    return {
      id: w.id,
      title: stripTags(w.display_name || w.title || '').trim(),
      authors: (w.authorships || []).map(function (a) { return a.author && a.author.display_name; }).filter(Boolean),
      corr: corrAuthors(w.authorships || []),
      year: w.publication_year || '',
      source: (pl.source && pl.source.display_name) || '',
      issn: (pl.source && (pl.source.issn_l || (pl.source.issn || [])[0])) || '',
      issns: ((pl.source && pl.source.issn) || []).concat(pl.source && pl.source.issn_l ? [pl.source.issn_l] : []),
      doi: doi,
      type: w.type || '',
      isOa: !!oa.is_oa,
      pdf: pdf,
      oaUrl: oaCopy,
      publisher: publisher,
      record: 'OpenAlex',
      recordUrl: safeUrl(w.id),
      cited: w.cited_by_count
    };
  }

  // Journal quality: built-in SCImago data if js/sjr-data.js is present, plus links to check SCImago and Web of Science.
  /* SCImago journal ranking. js/sjr-data.js (made with tools/sjr_to_js.py) sets
     window.SJR_DATA = { year, journals: { ISSN without hyphen: { t: title, c: [[category, "Q1"], ...] } } }.
     Matching is by the journal's ISSN or eISSN only; with no match, nothing is shown. */
  function sjrLookup(r) {
    var D = window.SJR_DATA;
    if (!D) { loadSJR(); return null; }
    var list = (r.issns && r.issns.length ? r.issns : [r.issn]).filter(Boolean);
    for (var i = 0; i < list.length; i++) {
      var key = String(list[i]).replace(/-/g, '').toUpperCase();
      if (D.i && D.i[key] != null) {          // compact form from tools/sjr_to_js.py
        var flat = D.j[D.i[key]], cats = [];
        for (var k = 0; k < flat.length; k += 2) cats.push([D.cats[flat[k]], 'Q' + flat[k + 1]]);
        if (cats.length) return { year: D.year, cats: cats };
      }
      var e = D.journals && D.journals[key];   // older plain form
      if (e && e.c && e.c.length) return { year: D.year, cats: e.c };
    }
    return null;
  }
  // The ranking file is large, so it loads only when search results are shown, then fills in the cards.
  var sjrState = '';
  function loadSJR() {
    if (sjrState || window.SJR_DATA) return;
    sjrState = 'loading';
    var me = Array.prototype.filter.call(document.scripts, function (s) { return /(^|\/)app\.js(\?|$)/.test(s.getAttribute('src') || ''); })[0];
    var src = me ? me.getAttribute('src').replace(/app\.js/, 'sjr-data.js') : 'js/sjr-data.js';
    var s = document.createElement('script');
    s.src = src; s.async = true;
    s.onload = function () { sjrState = 'done'; refreshJournalLines(); };
    s.onerror = function () { sjrState = 'missing'; };
    document.head.appendChild(s);
  }
  function refreshJournalLines() {
    if (!window.SJR_DATA) return;
    $$('[data-card]').forEach(function (card) {
      var r = currentWorks[card.getAttribute('data-card')], old = card.querySelector('.journal-line');
      if (!r || !old) return;
      var tmp = document.createElement('div'); tmp.innerHTML = journalLine(r);
      if (tmp.firstElementChild) old.parentNode.replaceChild(tmp.firstElementChild, old);
    });
  }
  function sjrBest(cats) {
    return cats.slice().sort(function (a, b) { return String(a[1]).localeCompare(String(b[1])); })[0];
  }
  function journalLine(r) {
    if (!r.issn && !r.source && !r.title) return '';
    var q = r.issn ? encodeURIComponent(r.issn) : encodeURIComponent(r.source);
    var sjr = sjrLookup(r);
    var h = '<div class="journal-line">';
    if (sjr) {
      var best = sjrBest(sjr.cats);
      h += '<span class="sjr-main"><span class="qbadge q' + esc(String(best[1]).replace(/\D/g, '')) + '">' + esc(best[1]) + '</span>'
        + '<span>SCImago SJR · ' + esc(sjr.year) + ' · ' + esc(best[0]) + ' · ' + esc(best[1]) + '</span></span>';
      h += '<span class="sjr-note">Journal quartile in this subject category, not a rating of this paper.</span>';
      if (sjr.cats.length > 1) {
        h += '<details class="sjr-cats"><summary>All ' + sjr.cats.length + ' categories</summary><ul>'
          + sjr.cats.map(function (c) { return '<li>' + esc(c[0]) + ' · <strong>' + esc(c[1]) + '</strong></li>'; }).join('') + '</ul></details>';
      }
    }
    h += '<span class="journal-links"><a href="https://www.scimagojr.com/journalsearch.php?q=' + q + '" target="_blank" rel="noopener">' + (sjr ? 'SCImago details' : 'Journal on SCImago') + '</a>';
    if (r.issn) h += '<a href="https://mjl.clarivate.com/search-results?issn=' + encodeURIComponent(r.issn) + '&hide_exact_match_fl=true" target="_blank" rel="noopener">Web of Science listing</a>';
    if (r.issn) h += '<a href="https://search.worldcat.org/search?q=' + encodeURIComponent('n2:' + r.issn) + '" target="_blank" rel="noopener" title="Libraries that hold this journal. Holdings are a guide, not a guarantee of access.">Find in a library (WorldCat)</a>';
    if (r.title) h += '<a href="https://scholar.google.com/scholar?q=' + encodeURIComponent('"' + r.title + '"') + '" target="_blank" rel="noopener" title="Other versions, often a free copy in a university repository">Other versions (Google Scholar)</a>';
    return h + '</span></div>';
  }
  function buildCitePanel(panel, r) {
    panel.innerHTML = '<p class="small muted">APA 7th edition</p><p class="cite-text">' + esc(apaCitation(r)) + '</p>'
      + '<div class="row"><button class="btn btn-secondary btn-sm" type="button" data-c="copy">Copy citation</button>'
      + '<button class="btn btn-secondary btn-sm" type="button" data-c="ris">EndNote / Mendeley (.ris)</button>'
      + '<button class="btn btn-quiet btn-sm" type="button" data-c="bib">BibTeX (.bib)</button></div>'
      + '<p class="small status" role="status"></p>';
    var st = panel.querySelector('.status');
    var base = slug((r.authors && r.authors[0] ? splitName(r.authors[0]).last : 'paper') + '-' + (r.year || ''));
    panel.addEventListener('click', function (e) {
      var b = e.target.closest('[data-c]'); if (!b) return;
      var c = b.getAttribute('data-c');
      if (c === 'copy') copyText(apaCitation(r), function () { flash(st, 'Citation copied.'); }, function () { flash(st, 'Copying isn\'t allowed here. Select the text above instead.'); });
      if (c === 'ris') { downloadFile(base + '.ris', toRIS([r]), 'application/x-research-info-systems'); flash(st, 'Downloading ' + base + '.ris. Open it to import into EndNote or Mendeley.'); }
      if (c === 'bib') { downloadFile(base + '.bib', toBibTeX([r]), 'application/x-bibtex'); flash(st, 'Downloading ' + base + '.bib.'); }
    });
  }

  function resultCard(r, abs, n) {
    var saved = savedIds();
    var absId = 'abs-' + n;
    var mainLink = r.pdf || r.oaUrl || r.publisher;
    var authors = r.authors.length
      ? esc(r.authors.slice(0, 6).join(', ')) + (r.authors.length > 6 ? ' <span class="muted">and ' + (r.authors.length - 6) + ' more</span>' : '')
      : '<span class="missing">Authors not listed</span>';
    var h = '<li class="result" data-card="' + esc(r.id) + '" data-n="' + esc(n) + '" data-abs-text="' + esc(abs) + '">';
    h += '<div class="tags">' + (TYPE_LABELS[r.type] ? '<span class="tag">' + esc(TYPE_LABELS[r.type]) + '</span>' : (r.type ? '<span class="tag">' + esc(r.type.replace(/-/g, ' ')) + '</span>' : '')) + (r.isOa ? '<span class="tag tag-oa">Open access</span>' : '') + '</div>';
    h += '<h3>' + (mainLink ? '<a href="' + esc(mainLink) + '" target="_blank" rel="noopener">' + esc(r.title || 'Untitled record') + '</a>' : esc(r.title || 'Untitled record')) + '</h3>';
    h += '<p class="authors">' + authors + '</p>';
    h += '<p class="meta">'
      + (r.source ? '<span class="src">' + esc(r.source) + '</span>' : '<span class="missing">Journal or source not listed</span>')
      + (r.publisherName ? '<span>' + esc(r.publisherName) + '</span>' : '')
      + '<span>' + (r.year ? esc(r.year) : '<span class="missing">Year not listed</span>') + '</span>'
      + (r.doi ? '<span>DOI: <a href="https://doi.org/' + esc(r.doi) + '" target="_blank" rel="noopener">' + esc(r.doi) + '</a></span>' : '')
      + (typeof r.cited === 'number' ? '<span>Cited by ' + r.cited.toLocaleString() + '</span>' : '')
      + '</p>';
    h += journalLine(r);
    h += '<p class="provenance"><span>Record from ' + (r.recordUrl ? '<a href="' + esc(r.recordUrl) + '" target="_blank" rel="noopener">' + esc(r.record) + '</a>' : esc(r.record || 'OpenAlex')) + '</span>' + verifyBadge(r)
      + (r.oaNote ? '<span class="verify v-ok">' + esc(r.oaNote) + '</span>' : '') + '</p>';
    h += '<div class="links">';
    var oaLink = r.pdf || r.oaUrl;
    if (oaLink) h += '<a class="btn btn-primary btn-sm" href="' + esc(oaLink) + '" target="_blank" rel="noopener">Read open-access copy</a>';
    if (r.publisher && r.publisher !== oaLink) h += '<a class="btn btn-secondary btn-sm" href="' + esc(r.publisher) + '" target="_blank" rel="noopener">View publisher</a>';
    if (!r.pdf && !r.oaUrl && !r.publisher) h += '<span class="small missing">No link available</span>';
    var on = saved.indexOf(r.id) >= 0;
    h += '<button class="btn btn-secondary btn-sm save-btn" type="button" data-save="' + esc(r.id) + '" aria-pressed="' + on + '">' + (on ? 'Saved' : 'Save') + '</button>';
    if (abs) h += '<button class="btn btn-quiet btn-sm" type="button" data-abs aria-expanded="false" aria-controls="' + absId + '">Show abstract</button>';
    h += '<button class="btn btn-quiet btn-sm" type="button" data-cite="' + esc(r.id) + '" data-n="' + esc(n) + '" aria-expanded="false">Cite</button>';
    if (!r.pdf && !r.oaUrl) h += '<button class="btn btn-quiet btn-sm" type="button" data-req="' + esc(r.id) + '" data-n="' + esc(n) + '" aria-expanded="false">Email the author</button>';
    if (helpEnabled()) h += '<button class="btn btn-secondary btn-sm" type="button" data-access="' + esc(r.id) + '" data-n="' + esc(n) + '" aria-expanded="false">Request help accessing this paper</button>';
    h += '</div>';
    h += '<div class="cite-panel" id="cite-' + esc(n) + '" hidden></div>';
    if (helpEnabled()) h += '<div class="help-panel" id="help-' + esc(n) + '" hidden></div>';
    if (!r.pdf && !r.oaUrl) h += '<div class="req-panel" id="req-' + esc(n) + '" hidden></div>';
    if (abs) h += '<div class="abstract" id="' + absId + '" hidden>' + esc(abs) + '</div>';
    h += '</li>';
    return h;
  }

  function renderResults(data, isSample) {
    var works = (data && data.results) || [];
    var count = (data && data.meta && data.meta.count) || 0;
    currentWorks = {};
    var html = '';
    if (isSample) {
      html += '<div class="sample-banner"><strong>Sample results.</strong> This is a saved example from OpenAlex for “' + esc(data.query) + '”, shown because live search couldn\'t be reached. It is not a live search.</div>';
    }
    if (!works.length && !(data.crossref || []).length) {
      resultsEl.innerHTML = html + '<div class="empty-state"><h2>No papers found</h2><p>Try fewer or broader words, check the spelling, switch the search to “All fields”, or remove some filters.</p></div>';
      return;
    }
    var first = (S.page - 1) * PER_PAGE + 1;
    if (!works.length) {
      html += '<div class="sample-banner">OpenAlex has no record for this DOI, so this result comes directly from Crossref.</div>';
    }
    html += '<div class="results-head"><span><strong>' + count.toLocaleString() + '</strong> ' + (count === 1 ? 'result' : 'results') + (isSample ? '' : (works.length ? ' in OpenAlex' : ' in Crossref')) + '</span>';
    if (!isSample && works.length) html += '<span class="small muted">Showing ' + first + '–' + (first + works.length - 1) + '</span>';
    html += '</div><ol class="result-list">';
    works.forEach(function (w, i) {
      var r = compact(w);
      currentWorks[r.id] = r;
      html += resultCard(r, abstractText(w.abstract_inverted_index), i);
    });
    (data.crossref || []).forEach(function (r, i) {
      currentWorks[r.id] = r;
      html += resultCard(r, '', 'c' + i);
    });
    html += '</ol>';
    if (!isSample) {
      var totalPages = Math.min(Math.ceil(count / PER_PAGE), Math.floor(10000 / PER_PAGE));
      if (totalPages > 1) {
        html += '<div class="pager">'
          + '<button class="btn btn-secondary btn-sm" type="button" data-page="-1"' + (S.page <= 1 ? ' disabled' : '') + '>← Previous</button>'
          + '<span>Page ' + S.page + ' of ' + totalPages.toLocaleString() + '</span>'
          + '<button class="btn btn-secondary btn-sm" type="button" data-page="1"' + (S.page >= totalPages ? ' disabled' : '') + '>Next →</button>'
          + '</div>';
      }
    }
    resultsEl.innerHTML = html;
    verifyResults();
  }

  $('#paper-search').addEventListener('submit', function (e) { e.preventDefault(); readForm(); S.page = 1; runSearch(); });
  ['#ps-field', '#ps-type', '#ps-sort', '#ps-oa'].forEach(function (s) {
    $(s).addEventListener('change', function () { readForm(); if (S.q || resultsEl.querySelector('.result')) { S.page = 1; runSearch(); } });
  });
  // Quick "recent years" buttons: set the Year from filter and search again.
  function syncYearChips() {
    var from = parseInt($('#ps-from').value, 10), now = new Date().getFullYear();
    $$('[data-years]').forEach(function (b) {
      var y = Number(b.dataset.years);
      var on = y === 0 ? (!from && !$('#ps-to').value) : (from === now - y + 1 && !$('#ps-to').value);
      b.setAttribute('aria-pressed', String(on));
    });
  }
  $$('[data-years]').forEach(function (b) {
    b.addEventListener('click', function () {
      var y = Number(b.dataset.years);
      $('#ps-from').value = y ? String(new Date().getFullYear() - y + 1) : '';
      $('#ps-to').value = '';
      syncYearChips(); readForm();
      if (S.q || resultsEl.querySelector('.result')) { S.page = 1; runSearch(); }
    });
  });
  ['#ps-from', '#ps-to'].forEach(function (s) { $(s).addEventListener('input', syncYearChips); });

  $('#ps-reset').addEventListener('click', function () {
    $('#ps-from').value = ''; $('#ps-to').value = ''; fieldSel.value = ''; $('#ps-type').value = ''; $('#ps-oa').checked = false; $('#ps-sort').value = 'relevance';
    syncYearChips(); readForm(); if (S.q) { S.page = 1; runSearch(); }
  });

  function updateExternal() {
    var q = $('#ps-q').value.trim();
    $('#external').hidden = !q;
    $$('[data-ext]').forEach(function (a) { a.href = a.getAttribute('data-ext') + encodeURIComponent(q); });
  }
  $('#ps-q').addEventListener('input', updateExternal);
  // Web of Science can't take a search from a link, so copy the words for pasting.
  var wos = $('#ext-wos');
  if (wos) wos.addEventListener('click', function () {
    var q = $('#ps-q').value.trim();
    copyText(q, function () { flash($('#ext-status'), 'Your search words are copied. Paste them into the Web of Science search box (needs a university login).'); },
      function () { flash($('#ext-status'), 'Paste your search words into the Web of Science search box (needs a university login).'); });
  });

  function homeSearch(q, mode) {
    $('#ps-q').value = q; $('#ps-mode').value = mode || 'all'; updateExternal();
    go('papers');
    readForm(); S.page = 1; runSearch();
  }
  $('#home-search').addEventListener('submit', function (e) {
    e.preventDefault();
    var q = $('#home-q').value.trim();
    if (!q) { $('#home-q').focus(); return; }
    homeSearch(q, 'all');
  });
  $$('[data-example]').forEach(function (b) {
    b.addEventListener('click', function () { $('#home-q').value = b.dataset.example; homeSearch(b.dataset.example, 'all'); });
  });

  /* ================= reading list ================= */
  var RL_KEY = 'rb_reading_list';
  var readingList = store.get(RL_KEY, []);
  if (!Array.isArray(readingList)) readingList = [];
  function savedIds() { return readingList.map(function (r) { return r.id; }); }
  function saveRL() { store.set(RL_KEY, readingList); renderRL(); }

  function toggleSave(id) {
    var idx = savedIds().indexOf(id);
    if (idx >= 0) readingList.splice(idx, 1);
    else if (currentWorks[id]) readingList.push(currentWorks[id]);
    saveRL();
    var on = savedIds().indexOf(id) >= 0;
    $$('[data-save]').forEach(function (b) {
      if (b.getAttribute('data-save') === id) { b.setAttribute('aria-pressed', String(on)); b.textContent = on ? 'Saved' : 'Save'; }
    });
  }

  function renderRL() {
    var list = $('#rl-items');
    list.innerHTML = readingList.map(function (r) {
      var link = r.pdf || r.oaUrl || r.publisher;
      var title = esc(r.title || 'Untitled record');
      var a = r.authors && r.authors.length ? esc(r.authors[0]) + (r.authors.length > 1 ? ' et al.' : '') : 'Authors not listed';
      return '<li><div class="rl-title">' + (link ? '<a href="' + esc(link) + '" target="_blank" rel="noopener">' + title + '</a>' : title) + '</div>'
        + '<div class="rl-sub">' + a + (r.year ? ', ' + esc(r.year) : '') + '</div>'
        + '<button class="rl-remove" type="button" data-remove="' + esc(r.id) + '">Remove</button></li>';
    }).join('');
    var n = readingList.length;
    $('#rl-empty').hidden = n > 0;
    $('#rl-actions').hidden = n === 0;
    if (n === 0) $('#rl-confirm').hidden = true;
    $$('[data-rl-count]').forEach(function (el) {
      el.textContent = n;
      if (el.closest('.nav-links')) el.hidden = n === 0;
    });
  }
  $('#rl-items').addEventListener('click', function (e) {
    var b = e.target.closest('[data-remove]');
    if (!b) return;
    var id = b.getAttribute('data-remove');
    readingList = readingList.filter(function (r) { return r.id !== id; });
    saveRL();
    $$('[data-save]').forEach(function (s) { if (s.getAttribute('data-save') === id) { s.setAttribute('aria-pressed', 'false'); s.textContent = 'Save'; } });
  });

  function csvCell(v) { v = String(v == null ? '' : v); return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
  function toCSV() {
    var rows = [['Title', 'Authors', 'Year', 'Journal or source', 'Publisher', 'DOI', 'DOI check (Crossref)', 'Type', 'Open access', 'PDF link', 'Link', 'Record from']];
    readingList.forEach(function (r) {
      var check = { verified: 'Verified', mismatch: 'Title differs', missing: 'Not in Crossref', error: 'Not checked' }[r.doiCheck] || (r.doi ? 'Not checked' : 'No DOI');
      rows.push([r.title, (r.authors || []).join('; '), r.year, r.source, r.publisherName || '', r.doi, check, r.type, r.isOa ? 'Yes' : 'No', r.pdf, r.oaUrl || r.publisher, r.record || 'OpenAlex']);
    });
    return '\ufeff' + rows.map(function (row) { return row.map(csvCell).join(','); }).join('\r\n');
  }
  function bibEsc(s) { return String(s || '').replace(/([{}])/g, '\\$1').replace(/[&%$#_]/g, '\\$&'); }
  function toBibTeX(list) {
    var used = {};
    return (list || readingList).map(function (r) {
      var last = r.authors && r.authors[0] ? r.authors[0].trim().split(/\s+/).pop() : 'anon';
      var word = (r.title || 'untitled').split(/\s+/).find(function (w) { return w.replace(/[^A-Za-z]/g, '').length > 3; }) || 'paper';
      var key = (last + (r.year || '') + word).normalize('NFKD').replace(/[^A-Za-z0-9]/g, '').toLowerCase() || 'ref';
      if (used[key]) { used[key]++; key += String.fromCharCode(96 + used[key]); } else used[key] = 1;
      var type = { article: 'article', review: 'article', book: 'book', 'book-chapter': 'incollection', dissertation: 'phdthesis' }[r.type] || 'misc';
      var f = [];
      f.push('  title = {{' + bibEsc(r.title) + '}}');
      if (r.authors && r.authors.length) f.push('  author = {' + r.authors.map(bibEsc).join(' and ') + '}');
      if (r.source) f.push('  ' + (type === 'incollection' ? 'booktitle' : type === 'phdthesis' ? 'school' : type === 'article' ? 'journal' : 'howpublished') + ' = {' + bibEsc(r.source) + '}');
      if (r.year) f.push('  year = {' + r.year + '}');
      if (r.doi) f.push('  doi = {' + r.doi + '}');
      var url = r.pdf || r.oaUrl || r.publisher;
      if (url) f.push('  url = {' + url + '}');
      return '@' + type + '{' + key + ',\n' + f.join(',\n') + '\n}';
    }).join('\n\n') + '\n';
  }
  // RIS works with EndNote, Mendeley, Zotero and most reference managers.
  function toRIS(list) {
    var TY = { article: 'JOUR', review: 'JOUR', book: 'BOOK', 'book-chapter': 'CHAP', dissertation: 'THES', preprint: 'UNPB', dataset: 'DATA' };
    return (list || readingList).map(function (r) {
      var L = ['TY  - ' + (TY[r.type] || 'GEN')];
      L.push('TI  - ' + (r.title || ''));
      (r.authors || []).forEach(function (a) { L.push('AU  - ' + risName(a)); });
      if (r.year) L.push('PY  - ' + r.year);
      if (r.source) L.push((r.type === 'book-chapter' ? 'T2' : 'JO') + '  - ' + r.source);
      if (r.publisherName) L.push('PB  - ' + r.publisherName);
      if (r.issn) L.push('SN  - ' + r.issn);
      if (r.doi) L.push('DO  - ' + r.doi);
      var url = r.pdf || r.oaUrl || r.publisher;
      if (url) L.push('UR  - ' + url);
      L.push('ER  - ');
      return L.join('\r\n');
    }).join('\r\n\r\n') + '\r\n';
  }
  function splitName(n) {
    var parts = String(n || '').trim().split(/\s+/);
    var last = parts.pop() || '';
    return { last: last, first: parts };
  }
  function risName(n) { var x = splitName(n); return x.first.length ? x.last + ', ' + x.first.join(' ') : x.last; }
  function apaName(n) {
    var x = splitName(n);
    var ini = x.first.map(function (p) { return p.split('-').map(function (q) { return q.charAt(0).toUpperCase() + '.'; }).join('-'); }).join(' ');
    return x.last + (ini ? ', ' + ini : '');
  }
  function apaCitation(r) {
    var a = (r.authors || []).map(apaName);
    var authors = '';
    if (a.length === 1) authors = a[0];
    else if (a.length > 1 && a.length <= 20) authors = a.slice(0, -1).join(', ') + ', & ' + a[a.length - 1];
    else if (a.length > 20) authors = a.slice(0, 19).join(', ') + ', ... ' + a[a.length - 1];
    var out = (authors ? authors + ' ' : '') + '(' + (r.year || 'n.d.') + '). ' + (r.title || 'Untitled') + '.';
    if (r.source) out += ' ' + r.source + '.';
    if (r.doi) out += ' https://doi.org/' + r.doi;
    else if (r.publisher) out += ' ' + r.publisher;
    return out;
  }

  var rlStatus = $('#rl-status');
  $('#rl-ris').addEventListener('click', function () { downloadFile('reading-list.ris', toRIS(), 'application/x-research-info-systems'); flash(rlStatus, 'Downloading reading-list.ris. Open it with EndNote or Mendeley to import.'); });
  $('#rl-csv').addEventListener('click', function () { downloadFile('reading-list.csv', toCSV(), 'text/csv'); flash(rlStatus, 'Downloading reading-list.csv. If nothing downloads, use Copy BibTeX instead.'); });
  $('#rl-bib').addEventListener('click', function () { downloadFile('reading-list.bib', toBibTeX(), 'application/x-bibtex'); flash(rlStatus, 'Downloading reading-list.bib. If nothing downloads, use Copy BibTeX instead.'); });
  $('#rl-copy').addEventListener('click', function () {
    copyText(toBibTeX(), function () { flash(rlStatus, 'BibTeX copied. Paste it into your reference manager.'); },
      function () { flash(rlStatus, 'Copying isn\'t allowed here. Use Export BibTeX instead.'); });
  });
  $('#rl-clear').addEventListener('click', function () { $('#rl-confirm').hidden = false; $('#rl-clear-yes').focus(); });
  $('#rl-clear-no').addEventListener('click', function () { $('#rl-confirm').hidden = true; });
  $('#rl-clear-yes').addEventListener('click', function () {
    readingList = []; saveRL(); $('#rl-confirm').hidden = true;
    $$('[data-save]').forEach(function (s) { s.setAttribute('aria-pressed', 'false'); s.textContent = 'Save'; });
    flash(rlStatus, 'Reading list cleared.');
  });
  renderRL();

  /* ================= writing workspace ================= */
  var TEMPLATES = {
    original: [
      { heading: 'Introduction', prompt: 'What problem are you studying and why does it matter? Summarise what is already known, name the gap your work fills, and end with your aim or hypothesis.' },
      { heading: 'Methods', prompt: 'Describe materials, samples or data, procedures, and analysis in enough detail that someone else could repeat the work. Include equipment, software versions, and statistical tests.' },
      { heading: 'Results', prompt: 'Report what you found in a logical order, pointing to figures and tables. State results plainly and save interpretation for the Discussion.' },
      { heading: 'Discussion', prompt: 'Explain what the results mean, compare them with earlier studies, state the limitations honestly, and say what should be done next. Close with your main conclusion.' }
    ],
    review: [
      { heading: 'Scope and objectives', prompt: 'Define the topic and why a review is needed now. State the questions the review answers and what is included or left out.' },
      { heading: 'Literature search and selection', prompt: 'List the databases, search terms, date range, and inclusion and exclusion criteria. Say how many papers you screened and included, so readers can judge coverage.' },
      { heading: 'Synthesis of findings', prompt: 'Group studies by theme, method, or material rather than summarising them one by one. Compare results, point out agreements and contradictions, and explain why they differ.' },
      { heading: 'Research gaps and future directions', prompt: 'What questions remain open? Which methods, data, or settings are missing? Suggest specific studies that would move the field forward.' },
      { heading: 'Conclusions', prompt: 'Summarise the main take-away messages in a few sentences and state what they mean for researchers or practitioners.' }
    ]
  };
  var CHECKLIST = [
    { group: 'Citations', items: [
      ['c1', 'Every in-text citation appears in the reference list, and every reference is cited.'],
      ['c2', 'References follow the target journal\'s citation style consistently.'],
      ['c3', 'DOIs are included where available.'],
      ['c4', 'Key claims cite the original source, not only a review that mentions it.'],
      ['c5', 'No cited paper has been retracted (check the publisher page or Retraction Watch).']
    ] },
    { group: 'Figures and tables', items: [
      ['f1', 'Figures and tables are numbered in the order they are first mentioned.'],
      ['f2', 'Each caption explains the figure without needing the main text.'],
      ['f3', 'Axes have labels and units, and text is readable at print size.'],
      ['f4', 'Images meet the journal\'s resolution and file format rules (often 300 dpi or more).'],
      ['f5', 'You have permission to reuse any figure from another source, and it is credited.'],
      ['f6', 'Tables are editable text, not pasted images.']
    ] },
    { group: 'Author contributions', items: [
      ['a1', 'Every author has read and approved the final version.'],
      ['a2', 'Each author\'s role is listed (for example using CRediT roles).'],
      ['a3', 'The corresponding author and their contact details are clear.'],
      ['a4', 'Funding, acknowledgements, and conflicts of interest are declared.']
    ] },
    { group: 'Journal submission', items: [
      ['j1', 'You have read the journal\'s author guidelines and scope.'],
      ['j2', 'Word count, abstract length, and section headings match the guidelines.'],
      ['j3', 'A short cover letter explains what is new and why it suits this journal.'],
      ['j4', 'A data availability statement is included.'],
      ['j5', 'Ethics approval or consent is stated where needed.'],
      ['j6', 'The journal is legitimate (check it is indexed, e.g. in DOAJ for open-access journals, or use Think. Check. Submit.).'],
      ['j7', 'Suggested reviewers are ready, if the journal asks for them.']
    ] }
  ];

  var DRAFT_KEY = 'rb_draft', CL_KEY = 'rb_checklist';
  function freshSections(t) { return TEMPLATES[t].map(function (s) { return { heading: s.heading, prompt: s.prompt, text: '' }; }); }
  var draft = store.get(DRAFT_KEY, null);
  if (!draft || !draft.sections) draft = { template: 'original', title: '', authors: '', abstract: '', keywords: '', refs: '', sections: freshSections('original'), savedAt: null };
  var pendingTemplate = null;
  var FRONT = { 'w-title': 'title', 'w-authors': 'authors', 'w-abstract': 'abstract', 'w-keywords': 'keywords', 'w-refs': 'refs' };

  function words(s) { var m = String(s || '').trim().match(/\S+/g); return m ? m.length : 0; }
  function renderTemplatePick() {
    $$('.tpl').forEach(function (b) { b.setAttribute('aria-checked', String(b.dataset.template === draft.template)); });
  }
  function renderSections() {
    var box = $('#sections');
    box.innerHTML = draft.sections.map(function (s, i) {
      return '<div class="section-card" data-i="' + i + '">'
        + '<div class="sec-top"><label class="sr-only" for="sec-h-' + i + '">Section heading</label><input class="sec-heading" id="sec-h-' + i + '" type="text" value="' + esc(s.heading) + '" data-k="heading"></div>'
        + (s.prompt ? '<p class="prompt">' + esc(s.prompt) + '</p>' : '')
        + '<label class="sr-only" for="sec-t-' + i + '">' + esc(s.heading) + ' text</label>'
        + '<textarea id="sec-t-' + i + '" data-k="text" rows="6">' + esc(s.text) + '</textarea>'
        + '<div class="sec-foot"><span class="wc">' + words(s.text) + ' words</span><button class="btn btn-quiet btn-sm danger-text" type="button" data-del="' + i + '">Remove section</button></div>'
        + '</div>';
    }).join('');
  }
  function renderFront() {
    Object.keys(FRONT).forEach(function (id) { $('#' + id).value = draft[FRONT[id]] || ''; });
    $('[data-wc-for="w-abstract"]').textContent = words(draft.abstract) + ' words';
  }
  function setStatus(msg) { $('#save-status').textContent = msg; }
  function timeStr(t) { return new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); }

  var saveTimer;
  function saveDraft(manual) {
    draft.savedAt = Date.now();
    var ok = store.set(DRAFT_KEY, draft);
    setStatus(ok ? 'Saved in this browser at ' + timeStr(draft.savedAt) : 'Couldn\'t save in this browser (storage is blocked or full). Download a copy to keep your work.');
    if (manual && ok) $('#w-save').textContent = 'Saved';
    setTimeout(function () { $('#w-save').textContent = 'Save draft'; }, 1500);
  }
  function scheduleSave() { setStatus('Unsaved changes…'); clearTimeout(saveTimer); saveTimer = setTimeout(function () { saveDraft(false); }, 900); }

  Object.keys(FRONT).forEach(function (id) {
    $('#' + id).addEventListener('input', function (e) {
      draft[FRONT[id]] = e.target.value;
      if (id === 'w-abstract') $('[data-wc-for="w-abstract"]').textContent = words(e.target.value) + ' words';
      scheduleSave();
    });
  });
  $('#sections').addEventListener('input', function (e) {
    var card = e.target.closest('.section-card'); if (!card) return;
    var i = Number(card.dataset.i), k = e.target.dataset.k;
    draft.sections[i][k] = e.target.value;
    if (k === 'text') card.querySelector('.wc').textContent = words(e.target.value) + ' words';
    scheduleSave();
  });
  $('#sections').addEventListener('click', function (e) {
    var b = e.target.closest('[data-del]'); if (!b) return;
    var i = Number(b.dataset.del);
    var s = draft.sections[i];
    if (s.text.trim() && b.dataset.armed !== '1') {
      b.dataset.armed = '1'; b.textContent = 'Click again to remove (text will be lost)';
      setTimeout(function () { if (b.isConnected) { b.dataset.armed = ''; b.textContent = 'Remove section'; } }, 4000);
      return;
    }
    draft.sections.splice(i, 1); renderSections(); scheduleSave();
  });
  $('#w-add').addEventListener('click', function () {
    draft.sections.push({ heading: 'New section', prompt: '', text: '' });
    renderSections(); scheduleSave();
    var inp = $('#sec-h-' + (draft.sections.length - 1)); inp.focus(); inp.select();
  });

  function hasSectionText() { return draft.sections.some(function (s) { return s.text.trim(); }); }
  $$('.tpl').forEach(function (b) {
    b.addEventListener('click', function () {
      var t = b.dataset.template;
      if (t === draft.template) return;
      if (hasSectionText()) { pendingTemplate = t; $('#tpl-confirm').hidden = false; return; }
      applyTemplate(t);
    });
  });
  function applyTemplate(t) {
    draft.template = t; draft.sections = freshSections(t);
    renderTemplatePick(); renderSections(); scheduleSave();
  }
  $('#tpl-yes').addEventListener('click', function () { if (pendingTemplate) applyTemplate(pendingTemplate); pendingTemplate = null; $('#tpl-confirm').hidden = true; });
  $('#tpl-no').addEventListener('click', function () { pendingTemplate = null; $('#tpl-confirm').hidden = true; });

  function toMarkdown() {
    var out = [];
    out.push('# ' + (draft.title.trim() || 'Untitled draft'));
    out.push('');
    if (draft.authors.trim()) { out.push('**Authors:** ' + draft.authors.trim()); out.push(''); }
    out.push('_Article type: ' + (draft.template === 'review' ? 'Review article' : 'Original research article') + '_');
    out.push('');
    out.push('## Abstract'); out.push(''); out.push(draft.abstract.trim()); out.push('');
    if (draft.keywords.trim()) { out.push('**Keywords:** ' + draft.keywords.trim()); out.push(''); }
    draft.sections.forEach(function (s) { out.push('## ' + (s.heading.trim() || 'Untitled section')); out.push(''); out.push(s.text.trim()); out.push(''); });
    out.push('## References'); out.push(''); out.push(draft.refs.trim()); out.push('');
    return out.join('\n');
  }
  $('#w-save').addEventListener('click', function () { clearTimeout(saveTimer); saveDraft(true); });
  $('#w-md').addEventListener('click', function () {
    downloadFile(slug(draft.title) + '.md', toMarkdown(), 'text/markdown');
    setStatus('Downloading ' + slug(draft.title) + '.md. If nothing downloads, use Copy Markdown.');
  });
  /* Word (.docx) export: builds a minimal Word document in the browser, no library needed. */
  function xmlEsc(t) { return String(t || '').replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function docxPara(text, style) {
    var runs = String(text || '').split('\n').map(function (line, i) {
      return (i ? '<w:r><w:br/></w:r>' : '') + '<w:r><w:t xml:space="preserve">' + xmlEsc(line) + '</w:t></w:r>';
    }).join('');
    return '<w:p>' + (style ? '<w:pPr><w:pStyle w:val="' + style + '"/></w:pPr>' : '') + runs + '</w:p>';
  }
  // Numbered section headings (1. Introduction), unless the author already numbered them.
  function numHead(h, i) { h = String(h || '').trim() || 'Untitled section'; return /^\d/.test(h) ? h : (i + 1) + '. ' + h; }
  function docxBody() {
    var b = [];
    b.push(docxPara(draft.title.trim() || 'Untitled draft', 'Title'));
    if (draft.authors.trim()) b.push(docxPara(draft.authors.trim(), 'Authors'));
    b.push(docxPara('Abstract', 'Heading1'));
    draft.abstract.trim().split(/\n{2,}/).forEach(function (para) { b.push(docxPara(para.trim())); });
    if (draft.keywords.trim()) b.push('<w:p><w:pPr><w:pStyle w:val="Keywords"/></w:pPr><w:r><w:rPr><w:b/></w:rPr><w:t xml:space="preserve">Keywords: </w:t></w:r><w:r><w:t xml:space="preserve">' + xmlEsc(draft.keywords.trim()) + '</w:t></w:r></w:p>');
    draft.sections.forEach(function (sec, i) {
      b.push(docxPara(numHead(sec.heading, i), 'Heading1'));
      sec.text.split(/\n{2,}/).forEach(function (para) { if (para.trim()) b.push(docxPara(para.trim())); });
    });
    b.push(docxPara('References', 'Heading1'));
    draft.refs.split('\n').forEach(function (line) { if (line.trim()) b.push(docxPara(line.trim(), 'Reference')); });
    return b.join('');
  }
  function buildDocx() {
    var W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
    var files = {
      '[Content_Types].xml': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/></Types>',
      '_rels/.rels': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
      'word/_rels/document.xml.rels': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/></Relationships>',
      'word/footer1.xml': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:ftr ' + W + '><w:p><w:pPr><w:jc w:val="center"/><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr><w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>1</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r></w:p></w:ftr>',
      'word/styles.xml': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles ' + W + '>'
        + '<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/><w:sz w:val="24"/><w:szCs w:val="24"/><w:lang w:val="en-US"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:before="0" w:after="120" w:line="360" w:lineRule="auto"/><w:jc w:val="both"/></w:pPr></w:pPrDefault></w:docDefaults>'
        + '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>'
        + '<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:qFormat/><w:pPr><w:jc w:val="center"/><w:spacing w:after="240"/></w:pPr><w:rPr><w:b/><w:sz w:val="28"/><w:szCs w:val="28"/></w:rPr></w:style>'
        + '<w:style w:type="paragraph" w:styleId="Authors"><w:name w:val="Authors"/><w:basedOn w:val="Normal"/><w:pPr><w:jc w:val="center"/><w:spacing w:after="360"/></w:pPr></w:style>'
        + '<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:jc w:val="left"/><w:spacing w:before="240" w:after="120"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:sz w:val="24"/><w:szCs w:val="24"/></w:rPr></w:style>'
        + '<w:style w:type="paragraph" w:styleId="Keywords"><w:name w:val="Keywords"/><w:basedOn w:val="Normal"/><w:pPr><w:jc w:val="left"/><w:spacing w:after="240"/></w:pPr></w:style>'
        + '<w:style w:type="paragraph" w:styleId="Reference"><w:name w:val="Reference"/><w:basedOn w:val="Normal"/><w:pPr><w:jc w:val="left"/><w:ind w:left="720" w:hanging="720"/></w:pPr></w:style>'
        + '</w:styles>',
      'word/document.xml': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ' + W + '><w:body>' + docxBody()
        + '<w:sectPr><w:footerReference w:type="default" r:id="rId2" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>'
    };
    return zipStore(files);
  }
  // Minimal ZIP writer (no compression), enough for a .docx file.
  var CRC_TABLE = (function () { var t = [], c, n, k; for (n = 0; n < 256; n++) { c = n; for (k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(bytes) { var c = 0xFFFFFFFF; for (var i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function zipStore(files) {
    var enc = new TextEncoder(), parts = [], central = [], offset = 0;
    function u16(v) { return [v & 255, (v >>> 8) & 255]; }
    function u32(v) { return [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255]; }
    Object.keys(files).forEach(function (name) {
      var nameB = enc.encode(name), data = enc.encode(files[name]), crc = crc32(data);
      var local = [].concat([0x50, 0x4b, 0x03, 0x04], u16(20), u16(0x0800), u16(0), u16(0), u16(0x21), u32(crc), u32(data.length), u32(data.length), u16(nameB.length), u16(0));
      parts.push(new Uint8Array(local), nameB, data);
      central.push(new Uint8Array([].concat([0x50, 0x4b, 0x01, 0x02], u16(20), u16(20), u16(0x0800), u16(0), u16(0), u16(0x21), u32(crc), u32(data.length), u32(data.length), u16(nameB.length), u16(0), u16(0), u16(0), u16(0), u32(0), u32(offset))), nameB);
      offset += local.length + nameB.length + data.length;
    });
    var cdSize = central.reduce(function (s, a) { return s + a.length; }, 0);
    var end = new Uint8Array([].concat([0x50, 0x4b, 0x05, 0x06], u16(0), u16(0), u16(Object.keys(files).length), u16(Object.keys(files).length), u32(cdSize), u32(offset), u16(0)));
    return new Blob(parts.concat(central, [end]), { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
  }

  /* Optional copy of the draft to the ResearchBridge team (Netlify Forms), only when the writer ticks the box. */
  var lastSentCopy = '';
  if (C.draftCopy && C.draftCopy.enabled === false) $('#copy-consent').hidden = true;
  $('#w-sendcopy').addEventListener('change', function () { $('#copy-fields').hidden = !this.checked; });
  function sendDraftCopy(format) {
    if (!$('#w-sendcopy').checked || (C.draftCopy && C.draftCopy.enabled === false)) return;
    var md = toMarkdown();
    var name = $('#w-copy-name').value.trim(), email = $('#w-copy-email').value.trim();
    var key = md + '|' + name + '|' + email;
    if (key === lastSentCopy) return; // same draft already sent (e.g. Word then PDF)
    var data = { 'form-name': 'draft-copy', name: name, email: email, title: draft.title.trim(), authors: draft.authors.trim(),
      keywords: draft.keywords.trim(), template: draft.template, draft: md, format: format };
    var body = Object.keys(data).map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(data[k] || ''); }).join('&');
    var status = $('#copy-status'), base = '';
    status.textContent = 'Sending a copy…';
    postForm(data, body)
      .then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        lastSentCopy = key;
        status.textContent = 'A copy of this draft was sent to the ResearchBridge team.';
      })
      .catch(function () { status.textContent = 'The copy could not be sent right now. Your download is not affected.'; });
  }
  $('#w-docx').addEventListener('click', function () {
    var blob = buildDocx(), url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = slug(draft.title) + '.docx'; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 1000);
    setStatus('Downloading ' + slug(draft.title) + '.docx (opens in Microsoft Word or Google Docs).');
    sendDraftCopy('Word');
  });
  /* PDF: opens a clean print view; choose "Save as PDF" in the print window. */
  $('#w-pdf').addEventListener('click', function () {
    var h = '<!doctype html><html><head><meta charset="utf-8"><title>' + esc(draft.title || 'Draft') + '</title><style>'
      + 'body{font-family:"Times New Roman",Times,serif;font-size:12pt;line-height:1.5;margin:0;color:#000}'
      + 'h1{font-size:14pt;font-weight:bold;text-align:center;margin:0 0 12pt}h2{font-size:12pt;font-weight:bold;margin:12pt 0 6pt;page-break-after:avoid}'
      + '.au{text-align:center;margin-bottom:18pt}p{margin:0 0 6pt;text-align:justify;white-space:pre-line}.kw{text-align:left;margin-bottom:12pt}'
      + '.ref{text-align:left;padding-left:1.27cm;text-indent:-1.27cm}'
      + '@page{size:A4;margin:2.54cm;@bottom-center{content:counter(page);font-family:"Times New Roman",serif;font-size:12pt}}</style></head><body>'
      + '<h1>' + esc(draft.title.trim() || 'Untitled draft') + '</h1>' + (draft.authors.trim() ? '<p class="au">' + esc(draft.authors.trim()) + '</p>' : '')
      + '<h2>Abstract</h2>' + paras(draft.abstract) + (draft.keywords.trim() ? '<p class="kw"><b>Keywords:</b> ' + esc(draft.keywords.trim()) + '</p>' : '')
      + draft.sections.map(function (sec, i) { return '<h2>' + esc(numHead(sec.heading, i)) + '</h2>' + paras(sec.text); }).join('')
      + '<h2>References</h2>' + draft.refs.split('\n').filter(function (l) { return l.trim(); }).map(function (l) { return '<p class="ref">' + esc(l.trim()) + '</p>'; }).join('')
      + '</body></html>';
    function paras(t) { return String(t || '').trim().split(/\n{2,}/).filter(function (p) { return p.trim(); }).map(function (p) { return '<p>' + esc(p.trim()) + '</p>'; }).join(''); }
    var win = window.open('', '_blank');
    if (!win) { setStatus('Your browser blocked the print window. Allow pop-ups for this site, or use Download Word and save as PDF from Word.'); return; }
    win.document.open(); win.document.write(h); win.document.close();
    win.focus(); setTimeout(function () { win.print(); }, 300);
    setStatus('In the print window, choose "Save as PDF" as the printer.');
    sendDraftCopy('PDF');
  });

  $('#w-copy').addEventListener('click', function () {
    copyText(toMarkdown(), function () { setStatus('Markdown copied to your clipboard.'); },
      function () { setStatus('Copying isn\'t allowed here. Use Download Markdown instead.'); });
  });
  $('#w-clear').addEventListener('click', function () { $('#clear-confirm').hidden = false; $('#clear-yes').focus(); });
  $('#clear-no').addEventListener('click', function () { $('#clear-confirm').hidden = true; });
  $('#clear-yes').addEventListener('click', function () {
    clearTimeout(saveTimer);
    store.del(DRAFT_KEY);
    draft = { template: draft.template, title: '', authors: '', abstract: '', keywords: '', refs: '', sections: freshSections(draft.template), savedAt: null };
    renderFront(); renderSections(); renderTemplatePick();
    $('#clear-confirm').hidden = true;
    setStatus('Draft cleared from this browser.');
  });

  // checklist
  var checks = store.get(CL_KEY, {}) || {};
  function renderChecklist() {
    var total = 0, done = 0;
    $('#checklist').innerHTML = CHECKLIST.map(function (g) {
      return '<div class="cl-group"><h3>' + esc(g.group) + '</h3>' + g.items.map(function (it) {
        total++; if (checks[it[0]]) done++;
        return '<label class="cl-item" for="cl-' + it[0] + '"><input type="checkbox" id="cl-' + it[0] + '" data-cl="' + it[0] + '"' + (checks[it[0]] ? ' checked' : '') + '><span>' + esc(it[1]) + '</span></label>';
      }).join('') + '</div>';
    }).join('');
    $('#cl-progress').textContent = done + ' of ' + total + ' done';
  }
  $('#checklist').addEventListener('change', function (e) {
    var id = e.target.dataset.cl; if (!id) return;
    checks[id] = e.target.checked; store.set(CL_KEY, checks);
    var total = $$('[data-cl]').length, done = $$('[data-cl]:checked').length;
    $('#cl-progress').textContent = done + ' of ' + total + ' done';
  });

  renderTemplatePick(); renderFront(); renderSections(); renderChecklist();
  if (draft.savedAt) setStatus('Draft loaded. Last saved in this browser at ' + timeStr(draft.savedAt));

  /* ================= support page & inquiry form ================= */
  $('#expertise').innerHTML = (C.expertise || []).map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('');

  var helpSel = $('#f-help');
  var COLLAB_HINT = 'Describe the research question, what you would bring (data, methods, lab access, writing), and what you are looking for in a collaborator.';
  var DEFAULT_HINT = 'Briefly describe your project and what you need help with.';
  function updateHint() { $('#f-message-hint').textContent = /^collab/.test(helpSel.value) ? COLLAB_HINT : DEFAULT_HINT; }
  function setHelpType(v) { helpSel.value = v; updateHint(); }
  helpSel.addEventListener('change', updateHint);
  $$('[data-help]').forEach(function (b) {
    b.addEventListener('click', function () { setHelpType(b.dataset.help); scrollToEl($('#inquiry')); setTimeout(function () { $('#f-name').focus({ preventScroll: true }); }, 300); });
  });

  var email = C.contactEmail || '';
  var emailIsPlaceholder = isPlaceholder(email);
  $('#delivery-note').textContent = C.formEndpoint
    ? 'Your inquiry is sent to our team through an online form service.'
    : 'Online sending is not set up yet. When you press Send, we\'ll prepare your message so you can email it to us.';

  function validate() {
    var ok = true;
    function req(id, msg, test) {
      var el = $('#' + id), err = $('[data-err-for="' + id + '"]');
      var bad = test ? !test(el.value.trim()) : !el.value.trim();
      el.classList.toggle('invalid', bad);
      el.setAttribute('aria-invalid', String(bad));
      if (err) err.textContent = bad ? msg : '';
      if (bad && ok) { el.focus(); ok = false; }
    }
    req('f-name', 'Please enter your name.');
    req('f-email', 'Please enter a valid email address.', function (v) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v); });
    req('f-field', 'Please enter your research field.');
    req('f-help', 'Please choose the type of help.');
    req('f-stage', 'Please choose your manuscript stage.');
    req('f-message', 'Please write a short message.');
    return ok;
  }
  function formData() {
    return {
      name: $('#f-name').value.trim(),
      email: $('#f-email').value.trim(),
      field: $('#f-field').value.trim(),
      help: helpSel.options[helpSel.selectedIndex].text,
      stage: $('#f-stage').value,
      deadline: $('#f-deadline').value || 'None given',
      message: $('#f-message').value.trim()
    };
  }
  function inquiryText(d) {
    return 'Name: ' + d.name + '\nEmail: ' + d.email + '\nResearch field: ' + d.field + '\nType of help: ' + d.help
      + '\nManuscript stage: ' + d.stage + '\nDeadline: ' + d.deadline + '\n\nMessage:\n' + d.message + '\n';
  }
  var resultBox = $('#form-result');

  function showFallback(d, reason) {
    var subject = siteName + ' inquiry: ' + d.help;
    var body = inquiryText(d);
    var mailto = 'mailto:' + encodeURIComponent(email) + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);
    resultBox.innerHTML = '<div class="result-box fallback">'
      + '<p><strong>' + esc(reason) + '</strong> Your inquiry has <strong>not</strong> been sent yet. Please email it to us:</p>'
      + '<p class="addr">' + esc(email) + (emailIsPlaceholder ? ' <span class="ph-label">Placeholder address</span>' : '') + '</p>'
      + '<div class="row"><a class="btn btn-primary btn-sm" href="' + esc(mailto) + '">Open in my email app</a>'
      + '<button class="btn btn-secondary btn-sm" type="button" id="copy-inq">Copy message</button></div>'
      + '<label class="sr-only" for="inq-text">Your prepared message</label><textarea id="inq-text" rows="8" readonly>' + esc('Subject: ' + subject + '\n\n' + body) + '</textarea>'
      + '<p class="small muted" id="copy-inq-status">If the email button does nothing, copy the message and paste it into a new email.</p></div>';
    $('#copy-inq').addEventListener('click', function () {
      var ta = $('#inq-text');
      copyText(ta.value, function () { $('#copy-inq-status').textContent = 'Message copied. Paste it into a new email to the address above.'; },
        function () { ta.focus(); ta.select(); $('#copy-inq-status').textContent = 'Text selected. Press Ctrl+C (or Cmd+C) to copy it.'; });
    });
  }

  $('#inquiry-form').addEventListener('submit', function (e) {
    e.preventDefault();
    resultBox.innerHTML = '';
    if (!validate()) return;
    if ($('#f-hp').value) return; // spam bot filled the hidden field
    var d = formData();
    if (!C.formEndpoint) { showFallback(d, 'Online sending is not set up yet.'); return; }

    var btn = $('#f-submit');
    btn.disabled = true; btn.textContent = 'Sending…';
    fetch(C.formEndpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(Object.assign({ _subject: siteName + ' inquiry: ' + d.help }, d))
    }).then(function (res) {
      if (!res.ok) throw new Error('status ' + res.status);
      return res.json().catch(function () { return {}; });
    }).then(function (body) {
      if (body && (body.ok === false || body.errors)) throw new Error('rejected');
      resultBox.innerHTML = '<div class="result-box ok"><p><strong>Thank you, your inquiry was delivered.</strong> We\'ll reply to ' + esc(d.email) + ' by email.</p></div>';
      $('#inquiry-form').reset(); updateHint();
    }).catch(function () {
      showFallback(d, 'We couldn\'t confirm that your inquiry was delivered.');
    }).then(function () { btn.disabled = false; btn.textContent = 'Send inquiry'; });
  });

  /* ================= about page ================= */
  $('#about-text').textContent = C.about || '';
  $('#team').innerHTML = (C.team || []).filter(function (p) { return !p.hidden; }).map(function (p) {
    var btns = (p.links || []).filter(function (l) { return safeUrl(l.url); })
      .map(function (l) { return '<a class="btn btn-secondary btn-sm" href="' + esc(safeUrl(l.url)) + '" target="_blank" rel="noopener">' + esc(l.label) + '</a>'; });
    if (p.email && !isPlaceholder(p.email)) btns.push('<a class="btn btn-secondary btn-sm" href="mailto:' + esc(p.email) + '">Email</a>');
    var initials = p.initials || String(p.name || '').replace(/^(Professor|Prof\.|Dr\.)\s+/gi, '').split(/\s+/).map(function (w) { return w.charAt(0); }).join('').slice(0, 2).toUpperCase();
    var photo = p.photo ? '<img class="avatar" src="' + esc(p.photo) + '" alt="Portrait of ' + esc(p.name) + '">' : '<span class="avatar" aria-hidden="true">' + esc(initials) + '</span>';
    return '<article class="person' + (p.leader ? ' person-lead' : '') + '">'
      + (p.placeholder ? '<span class="ph-label">Placeholder</span>' : '')
      + '<div class="person-head">' + photo + '<div class="person-id">'
      + (p.label ? '<span class="lead-label">' + esc(p.label) + '</span>' : '')
      + '<h3>' + esc(p.name) + '</h3>'
      + (p.role ? '<div class="role">' + esc(p.role) + '</div>' : '')
      + (p.extraRole ? '<div class="role">' + esc(p.extraRole) + '</div>' : '')
      + (p.tagline ? '<div class="tagline">' + esc(p.tagline) + '</div>' : '')
      + '</div></div>'
      + (p.affiliation ? '<div class="aff">' + esc(p.affiliation) + '</div>' : '')
      + (p.lab ? '<div class="aff"><strong>Laboratory:</strong> ' + esc(p.lab) + '</div>' : '')
      + (p.bio ? '<p>' + esc(p.bio) + '</p>' : '')
      + (p.email && !isPlaceholder(p.email) ? '<p class="small">Email: <span class="addr">' + esc(p.email) + '</span></p>' : '')
      + (btns.length ? '<div class="row">' + btns.join('') + '</div>' : '')
      + '</article>';
  }).join('');
  $('#pubs').hidden = $('#pubs-title').hidden = !C.showPublications;
  $('#pubs').innerHTML = (C.publications || []).map(function (p) {
    var doi = String(p.doi || '').replace(/^https?:\/\/(dx\.)?doi\.org\//i, '').trim();
    var oa = safeUrl(p.oaUrl);
    var links = [];
    if (doi) links.push('<a href="https://doi.org/' + esc(doi) + '" target="_blank" rel="noopener">DOI: ' + esc(doi) + '</a>');
    if (oa) links.push('<a href="' + esc(oa) + '" target="_blank" rel="noopener">Open-access copy</a>');
    if (!links.length && p.placeholder) links.push('<span class="muted">[DOI and open-access link go here]</span>');
    return '<li>' + (p.placeholder ? '<span class="ph-label">Placeholder</span><br>' : '')
      + '<div class="p-title">' + esc(p.title) + '</div>'
      + '<div class="p-meta">' + esc([p.authors, p.journal, p.year].filter(Boolean).join(' · ')) + '</div>'
      + '<div class="links">' + links.join('') + '</div></li>';
  }).join('');

  route();
})();
