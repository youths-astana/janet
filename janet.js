/* Janet Dance House — интерфейс концепта: выбор филиала, расписание, цены, ближайшее занятие, запись.
   Выбранный филиал перекрашивает страницу (акцент и градиент цен) и запоминается в браузере. */
(function () {
  'use strict';
  var D = window.JANET, FX = window.JANET_FX || {};
  var NB = ' ';
  var DAY_NAMES = ['воскресенье', 'понедельник', 'вторник', 'среду', 'четверг', 'пятницу', 'субботу'];
  var DAY_SHORT = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];

  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function money(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + NB + '₸'; }
  function store(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }
  function byId(id) { return D.branches.filter(function (b) { return b.id === id; })[0]; }
  function styleOf(row) {
    if (row[6] === 'team') return D.styles.filter(function (s) { return s.team; })[0];
    return D.styles.filter(function (s) { return s.match && s.match.test(row[2]); })[0] || null;
  }

  var state = {
    branch: byId(store('janet-branch')) ? store('janet-branch') : 'dostyk',
    set: null, style: null, plan: 'one'
  };

  /* ---------- время в Астане ---------- */
  function astanaNow() {
    var parts = {};
    try {
      new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Almaty', weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false })
        .formatToParts(new Date()).forEach(function (p) { parts[p.type] = p.value; });
    } catch (e) { var d = new Date(); return { day: d.getDay(), min: d.getHours() * 60 + d.getMinutes() }; }
    var day = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(parts.weekday);
    return { day: day < 0 ? new Date().getDay() : day, min: (+parts.hour % 24) * 60 + (+parts.minute) };
  }
  function toMin(t) { var p = t.split(':'); return +p[0] * 60 + (+p[1]); }
  function setForDay(day) { return day === 1 || day === 3 || day === 5 ? 'a' : day === 2 || day === 4 ? 'b' : 'c'; }

  /* В какие дни недели идёт строка: дни набора или дни из пометки («пн, ср, пт», «суббота», «пт и сб»). */
  var NOTE_DAYS = { 'пн': 1, 'вт': 2, 'ср': 3, 'чт': 4, 'пт': 5, 'сб': 6, 'вс': 0, 'понедельник': 1, 'пятница': 5, 'суббота': 6, 'воскресенье': 0 };
  function rowDays(row, setId) {
    var note = row[7] || '';
    if (note) {
      var found = note.toLowerCase().split(/[^а-яё]+/).map(function (w) { return NOTE_DAYS[w]; }).filter(function (d) { return d !== undefined; });
      if (found.length) return found;
    }
    return D.daySets.filter(function (s) { return s.id === setId; })[0].days;
  }
  function occurrences(branch) {
    var list = [];
    ['a', 'b', 'c'].forEach(function (setId) {
      branch.days[setId].forEach(function (row) {
        rowDays(row, setId).forEach(function (day) { list.push({ day: day, row: row, branch: branch }); });
      });
    });
    return list;
  }
  /* Ближайшие занятия от «сейчас» по кругу недели. */
  function upcoming(branches, filter, count) {
    var now = astanaNow(), out = [];
    branches.forEach(function (b) {
      occurrences(b).forEach(function (o) {
        if (filter && !filter(o)) return;
        var ahead = (o.day - now.day + 7) % 7;
        var start = toMin(o.row[0]);
        if (ahead === 0 && start <= now.min) ahead = 7;
        out.push({ o: o, ahead: ahead, key: ahead * 1440 + start });
      });
    });
    out.sort(function (x, y) { return x.key - y.key; });
    return out.slice(0, count);
  }
  function whenText(u) {
    if (u.ahead === 0) return 'Сегодня';
    if (u.ahead === 1) return 'Завтра';
    return 'В ' + DAY_NAMES[u.o.day];
  }

  /* ---------- иконки ---------- */
  var ICON = {
    pct: '<path d="M6 18 18 6"/><circle cx="7.5" cy="7.5" r="2.5"/><circle cx="16.5" cy="16.5" r="2.5"/>',
    snow: '<path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9"/><path d="m9.5 4.5 2.5 2 2.5-2M9.5 19.5l2.5-2 2.5 2"/>',
    star: '<path d="m12 4 2.4 5 5.4.6-4 3.7 1.1 5.3L12 16l-4.9 2.6 1.1-5.3-4-3.7 5.4-.6Z"/>',
    guest: '<circle cx="9" cy="8.5" r="3"/><circle cx="16.5" cy="9.5" r="2.4"/><path d="M3.5 19c.6-3 2.9-4.8 5.5-4.8s4.9 1.8 5.5 4.8M14.6 14.6c2.6-.4 5 1.1 5.9 4.4"/>',
    yoga: '<circle cx="12" cy="5.5" r="2"/><path d="M12 8.5v6M6 11.5l6 1.5 6-1.5M8 20l4-5.5 4 5.5M5.5 20h13"/>'
  };
  function icon(name) { return '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">' + ICON[name] + '</svg>'; }

  /* ---------- филиал: цвет страницы ---------- */
  var priceGrain = null;
  function paint() {
    var b = byId(state.branch), root = document.documentElement;
    root.style.setProperty('--branch', b.accent);
    root.style.setProperty('--branch-1', b.colors[1]);
    root.style.setProperty('--branch-2', b.colors[2]);
    root.style.setProperty('--branch-3', b.colors[3]);
    if (priceGrain) priceGrain.setColors(b.colors, 900);
  }
  function styleById(id) { return D.styles.filter(function (x) { return x.id === id; })[0] || null; }
  function hasStyle(b, st) { return D.daySets.some(function (s) { return b.days[s.id].some(function (r) { return styleOf(r) === st; }); }); }
  /* Филиал, где у направления больше всего занятий в неделю. */
  function bestFor(st) {
    var best = null, most = 0;
    D.branches.forEach(function (b) {
      var n = occurrences(b).filter(function (o) { return styleOf(o.row) === st; }).length;
      if (n > most) { most = n; best = b; }
    });
    return best;
  }
  function choose(id) {
    var b = byId(id);
    if (!b) return;
    var st = state.style ? styleById(state.style) : null;
    /* Филиал выбрали руками, а выбранного направления в нём нет: показываем всё его расписание и говорим почему. */
    if (st && !hasStyle(b, st)) {
      state.notice = st.name + ' в филиале ' + b.name + ' нет. Показываем всё расписание филиала.';
      state.style = null;
    }
    state.branch = id;
    store('janet-branch', id);
    paint();
    renderBranches(); renderSchedule(); renderPrices(); syncForm(true);
  }

  /* ---------- филиалы ---------- */
  function weekCount(b) { return occurrences(b).filter(function (o) { return o.row[6] !== 'bonus'; }).length; }
  function stylesAt(b) {
    var seen = [];
    occurrences(b).forEach(function (o) { var s = styleOf(o.row); if (s && !s.team && s.id !== 'bonus' && seen.indexOf(s) < 0) seen.push(s); });
    return seen;
  }
  function mapUrl(b) { return 'https://2gis.kz/astana/search/' + encodeURIComponent((b.place ? b.place + ', ' : '') + b.addr); }
  function renderBranches() {
    var box = $('#branch-list');
    if (!box) return;
    box.innerHTML = D.branches.map(function (b) {
      var on = b.id === state.branch;
      return '<li class="br' + (on ? ' is-on' : '') + '" style="--c1:' + b.colors[1] + ';--c2:' + b.colors[2] + ';--c3:' + b.colors[3] + '">' +
        '<button class="br__pick" type="button" data-branch="' + b.id + '" aria-pressed="' + on + '">' +
        '<span class="br__glow" aria-hidden="true"></span>' +
        '<span class="br__name">' + esc(b.name) + '</span>' +
        '<span class="br__addr">' + esc((b.place ? b.place + ', ' : '') + b.addr) + '</span>' +
        '<span class="br__meta">' + esc(b.district) + (state.dist ? ' · <b class="br__km">' + km(state.dist[b.id]) + '</b>' : '') + '</span>' +
        '<span class="br__meta">' + (b.halls === 2 ? '2 зала' : '1 зал') + ' · ' + weekCount(b) + ' занятий в неделю</span>' +
        '<span class="br__styles">' + stylesAt(b).slice(0, 4).map(function (s) { return esc(s.name.split(/,| и /)[0]); }).join(' · ') + '</span>' +
        '<span class="br__state">' + (on ? (state.nearest === b.id ? 'Ближе всего к вам' : 'Ваш филиал') : 'Выбрать') + '</span>' +
        '</button>' +
        '<a class="br__map link" href="' + mapUrl(b) + '" target="_blank" rel="noopener">Маршрут в 2ГИС</a>' +
        '</li>';
    }).join('');
    if (typeof branchUpdate === 'function') branchUpdate();
  }

  /* ---------- направления ---------- */
  function styleFacts(s) {
    var where = [], ages = [], count = 0, teams = [];
    D.branches.forEach(function (b) {
      occurrences(b).forEach(function (o) {
        if (styleOf(o.row) !== s) return;
        count++;
        if (where.indexOf(b.name) < 0) where.push(b.name);
        if (o.row[4] && ages.indexOf(o.row[4]) < 0) ages.push(o.row[4]);
        if (s.team && teams.indexOf(o.row[2]) < 0) teams.push(o.row[2]);
      });
    });
    ages.sort(function (a, b) { return parseInt(a, 10) - parseInt(b, 10); });
    return { where: where, ages: ages, count: count, teams: teams };
  }
  function renderStyles() {
    $$('[data-style-card]').forEach(function (card) {
      var s = D.styles.filter(function (x) { return x.id === card.getAttribute('data-style-card'); })[0];
      if (!s) return;
      var f = styleFacts(s);
      var meta = $('.st__meta', card), ages = $('.st__ages', card);
      if (ages) ages.innerHTML = (f.ages.length ? f.ages : ['любой возраст']).map(function (a) { return '<span class="age">' + esc(a) + '</span>'; }).join('');
      if (meta) meta.textContent = s.team
        ? f.teams.slice(0, 6).join(', ') + (f.teams.length > 6 ? ' и ещё ' + (f.teams.length - 6) : '')
        : f.count + ' в неделю · ' + (f.where.length === D.branches.length ? 'все 5 филиалов' : f.where.join(', '));
    });
    var total = $('[data-style-total]');
    if (total) total.textContent = D.styles.filter(function (s) { return !s.team; }).length;
  }

  /* ---------- плашка переключателя плавно переезжает к нажатой кнопке ---------- */
  function glide(seg) {
    if (!seg) return;
    seg.classList.add('has-glider');
    var g = seg.querySelector('.seg__glider');
    if (!g) {
      g = document.createElement('span');
      g.className = 'seg__glider';
      g.setAttribute('aria-hidden', 'true');
      seg.insertBefore(g, seg.firstChild);
      if (seg._pos) {
        g.style.transition = 'none';
        g.style.transform = 'translateX(' + seg._pos.x + 'px)';
        g.style.width = seg._pos.w + 'px';
        void g.offsetWidth;
        g.style.transition = '';
      }
    }
    var on = seg.querySelector('.seg__b.is-on');
    if (!on) { g.style.opacity = '0'; return; }
    var x = on.offsetLeft, w = on.offsetWidth;
    var moved = seg._pos && (seg._pos.x !== x || seg._pos.w !== w);
    g.style.opacity = '1';
    g.style.transform = 'translateX(' + x + 'px)';
    g.style.width = w + 'px';
    if (moved && !FX.reduced) { g.classList.remove('is-moving'); void g.offsetWidth; g.classList.add('is-moving'); }
    seg._pos = { x: x, w: w };
  }
  window.addEventListener('resize', function () { glide($('#sch-days')); glide($('#price-plans')); });

  /* ---------- расписание ---------- */
  function slotHtml(b, r, live) {
    var team = r[6] === 'team', bonus = r[6] === 'bonus';
    var who = team ? 'Команда студии' : bonus ? 'Бесплатно для учениц' : r[3];
    return '<li class="slot' + (team ? ' slot--team' : '') + (bonus ? ' slot--bonus' : '') + (live ? ' slot--live' : '') + '">' +
      '<span class="slot__time">' + r[0] + '<span>–' + r[1] + '</span></span>' +
      '<span class="slot__what"><b>' + esc(r[2]) + '</b><span>' + esc(who) + (r[7] ? ' · ' + esc(r[7]) : '') + '</span></span>' +
      (r[4] ? '<span class="age">' + r[4] + '</span>' : '<span></span>') +
      '<span class="slot__hall">' + (b.halls > 1 ? r[5] + ' зал' : '') + (live ? '<em>идёт сейчас</em>' : '') + '</span>' +
      '</li>';
  }
  function renderSchedule() {
    var b = byId(state.branch);
    var pills = $('#sch-branches');
    if (pills) pills.innerHTML = D.branches.map(function (x) {
      return '<button type="button" class="pill' + (x.id === b.id ? ' is-on' : '') + '" data-branch="' + x.id + '" aria-pressed="' + (x.id === b.id) + '" style="--dot:' + x.accent + '"><i aria-hidden="true"></i>' + esc(x.name) + '</button>';
    }).join('');
    var now = astanaNow(), today = setForDay(now.day);
    if (!state.set) state.set = today;
    var st = state.style ? D.styles.filter(function (x) { return x.id === state.style; })[0] : null;
    var seg = $('#sch-days');
    if (seg) seg.innerHTML = D.daySets.map(function (s) {
      var on = !st && s.id === state.set;
      return '<button type="button" class="seg__b' + (on ? ' is-on' : '') + '" data-set="' + s.id + '" aria-pressed="' + on + '">' + s.label + (s.id === today ? '<small>сегодня</small>' : '') + '</button>';
    }).join('');
    glide(seg);
    var filt = $('#sch-filter');
    if (filt) {
      filt.hidden = !st;
      if (st) filt.innerHTML = 'Только ' + esc(st.name) + ' <button type="button" class="chip-x" data-clear-style aria-label="Показать все направления">×</button>';
    }
    var list = $('#sch-list'), title = $('#sch-title'), note = $('#sch-notice');
    if (!list) return;
    if (note) {
      note.hidden = !state.notice;
      note.textContent = state.notice || '';
      if (state.notice) { note.classList.remove('is-new'); void note.offsetWidth; note.classList.add('is-new'); }
      state.notice = '';
    }
    var isLive = function (setId, r) { return setId === today && toMin(r[0]) <= now.min && toMin(r[1]) > now.min && rowDays(r, setId).indexOf(now.day) >= 0; };

    if (st) {
      if (title) title.textContent = b.name + ' · ' + st.name;
      var groups = D.daySets.map(function (s) { return { s: s, rows: b.days[s.id].filter(function (r) { return styleOf(r) === st; }) }; })
        .filter(function (g) { return g.rows.length; });
      var others = D.branches.filter(function (x) {
        return x !== b && D.daySets.some(function (s) { return x.days[s.id].some(function (r) { return styleOf(r) === st; }); });
      });
      var where = others.length > 1 ? 'в филиалах ' : 'в филиале ';
      var more = others.length ? '<li class="slot-more">' + (groups.length ? 'Ещё ' : '') + esc(st.name) + ' ' + (groups.length ? where : 'есть ' + where) +
        others.map(function (x) { return '<button type="button" class="link" data-branch="' + x.id + '">' + esc(x.name) + '</button>'; }).join(', ') + '</li>' : '';
      list.innerHTML = (groups.length ? groups.map(function (g) {
        return '<li class="slot-day">' + g.s.label + '</li>' + g.rows.map(function (r) { return slotHtml(b, r, isLive(g.s.id, r)); }).join('');
      }).join('') : '<li class="slot slot--empty"><p>В филиале ' + esc(b.name) + ' такого направления нет.</p></li>') + more;
      return;
    }
    if (title) title.textContent = b.name + ' · ' + D.daySets.filter(function (s) { return s.id === state.set; })[0].label;
    var rows = b.days[state.set];
    list.innerHTML = rows.length ? rows.map(function (r) { return slotHtml(b, r, isLive(state.set, r)); }).join('')
      : '<li class="slot slot--empty"><p>В эти дни занятий нет.</p></li>';
  }

  /* ---------- цены ---------- */
  function renderPrices() {
    var b = byId(state.branch), p = b.price;
    var head = $('#price-branch');
    if (head) head.textContent = b.name;
    var pills = $('#price-branches');
    if (pills) pills.innerHTML = D.branches.map(function (x) {
      return '<button type="button" class="pill pill--glass' + (x.id === b.id ? ' is-on' : '') + '" data-branch="' + x.id + '" aria-pressed="' + (x.id === b.id) + '" style="--dot:' + x.accent + '"><i aria-hidden="true"></i>' + esc(x.name) + '</button>';
    }).join('');
    $$('#price-plans [data-plan]').forEach(function (btn) {
      var on = btn.getAttribute('data-plan') === state.plan;
      btn.classList.toggle('is-on', on); btn.setAttribute('aria-pressed', on);
    });
    glide($('#price-plans'));
    var base = $('#price-base');
    if (base) base.innerHTML =
      '<li><span>Пробный урок</span><b>' + money(p.trial) + '</b></li>' +
      '<li><span>Разовое посещение</span><b>' + money(p.once) + '</b></li>' +
      '<li><span>Абонемент на месяц, 8 часов</span><b>' + money(p.month) + '</b><small>2 отработки</small></li>';
    var cards = $('#price-cards');
    if (!cards) return;
    var html = '';
    if (state.plan === 'one') {
      var best = 0;
      p.tiers.forEach(function (t, i) { if (t[2] - t[1] > p.tiers[best][2] - p.tiers[best][1]) best = i; });
      html = p.tiers.map(function (t, i) {
        var tier = D.tiers[i];
        return '<li class="tier' + (i === best ? ' tier--best' : '') + '">' +
          '<h3>' + (tier.months === 3 ? '3 месяца' : tier.months + ' месяцев') + '</h3>' +
          '<p class="tier__price">' + money(t[0]) + '<span> в месяц</span></p>' +
          '<p class="tier__total">' + money(t[1]) + ' за ' + (tier.months === 3 ? '3 месяца' : tier.months + ' месяцев') + ' <s>' + money(t[2]) + '</s></p>' +
          (i === best ? '<p class="tier__save">Экономия ' + money(t[2] - t[1]) + '</p>' : '') +
          '<ul class="perks">' + D.perks.map(function (k) {
            return '<li>' + icon(k.icon) + '<span>' + k.text.replace('{freeze}', tier.freeze).replace('{guests}', tier.guests) + '</span></li>';
          }).join('') + '</ul></li>';
      }).join('');
      cards.className = 'tiers tiers--3';
    } else if (state.plan === 'double') {
      html = p.double.map(function (t) {
        var m = t[0];
        return '<li class="tier tier--compact"><h3>' + (m === 1 ? '1 месяц' : m === 3 ? '3 месяца' : m + ' месяцев') + '</h3>' +
          '<p class="tier__price">' + money(t[1]) + '</p><p class="tier__total">' + money(t[2]) + ' в месяц</p></li>';
      }).join('');
      cards.className = 'tiers tiers--4';
    } else {
      html = D.solo.map(function (t) {
        var h = t[0];
        return '<li class="tier tier--compact"><h3>' + h + (h === 1 ? ' час' : h < 5 ? ' часа' : ' часов') + '</h3>' +
          '<p class="tier__price">' + money(t[1]) + '</p><p class="tier__total">' + money(Math.round(t[1] / h)) + ' за час</p></li>';
      }).join('');
      cards.className = 'tiers tiers--4';
    }
    cards.innerHTML = html;
    cards.scrollLeft = 0;
    if (typeof tierUpdate === 'function') tierUpdate();
    var note = $('#price-note');
    if (note) note.textContent = state.plan === 'one' ? '8 часов занятий в месяц, одно направление.'
      : state.plan === 'double' ? '16 часов занятий в месяц, два направления.'
      : 'Один на один с преподавателем, любое направление.';
  }

  /* ---------- карусели на телефоне: карточки листаются вбок, соседние слегка повёрнуты (Carousel из React Bits) ---------- */
  var phoneMQ = window.matchMedia('(max-width: 767px)');
  function carousel(listSel, dotsSel, itemSel) {
    var raf = 0;
    function frame() {
      raf = 0;
      var list = $(listSel), dots = $(dotsSel);
      if (!list) return;
      var items = $$(itemSel, list);
      if (!phoneMQ.matches) { items.forEach(function (c) { c.style.transform = ''; c.style.opacity = ''; }); return; }
      var box = list.getBoundingClientRect(), mid = box.left + box.width / 2, best = 0, bestD = 9;
      var ordered = items.slice().sort(function (x, y) { return x.getBoundingClientRect().left - y.getBoundingClientRect().left; });
      ordered.forEach(function (c, i) {
        var r = c.getBoundingClientRect();
        var d = Math.max(-1, Math.min(1, (r.left + r.width / 2 - mid) / r.width));
        if (Math.abs(d) < bestD) { bestD = Math.abs(d); best = i; }
        if (FX.reduced) return;
        c.style.transform = 'rotateY(' + (d * -16).toFixed(2) + 'deg) scale(' + (1 - Math.abs(d) * 0.07).toFixed(3) + ')';
        c.style.opacity = (1 - Math.abs(d) * 0.35).toFixed(3);
      });
      if (dots) {
        if (dots.children.length !== items.length) dots.innerHTML = items.map(function () { return '<i></i>'; }).join('');
        $$('i', dots).forEach(function (dot, i) { dot.classList.toggle('is-on', i === best); });
      }
    }
    function update() { if (!raf) raf = requestAnimationFrame(frame); }
    var el = $(listSel);
    if (el) el.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    return update;
  }
  /* прокрутить карусель так, чтобы карточка встала по центру */
  function centerIn(list, item) {
    if (!list || !item || !phoneMQ.matches) return;
    var left = list.scrollLeft + (item.getBoundingClientRect().left - list.getBoundingClientRect().left) - (list.clientWidth - item.offsetWidth) / 2;
    var start = list.scrollLeft;
    list.scrollTo({ left: left, behavior: FX.reduced ? 'auto' : 'smooth' });
    /* if the browser does not start the smooth scroll, jump straight there */
    setTimeout(function () { if (Math.abs(list.scrollLeft - start) < 2 && Math.abs(list.scrollLeft - left) > 2) list.scrollLeft = left; }, 300);
  }
  var tierUpdate = carousel('#price-cards', '#tier-dots', '.tier');
  var branchUpdate = carousel('#branch-list', '#branch-dots', '.br');

  /* ---------- ближайшее занятие в первом экране ---------- */
  function renderNext() {
    var box = $('#next-class');
    if (!box) return;
    var u = upcoming(D.branches, function (o) { return !o.row[6]; }, 1)[0];
    if (!u) return;
    box.innerHTML = '<span class="next__label">Ближайшее занятие</span>' +
      '<b class="next__what">' + esc(u.o.row[2]) + (u.o.row[4] ? ' <span class="age">' + u.o.row[4] + '</span>' : '') + '</b>' +
      '<span class="next__when">' + whenText(u) + ' в ' + u.o.row[0] + ' · ' + esc(u.o.branch.name) + '</span>';
    box.style.setProperty('--dot', u.o.branch.accent);
  }

  /* ---------- запись ---------- */
  function syncForm(fromBranch) {
    var bSel = $('#f-branch'), sSel = $('#f-style');
    if (!bSel || !sSel) return;
    if (!bSel.options.length) {
      bSel.innerHTML = D.branches.map(function (b) { return '<option value="' + b.id + '">' + esc(b.name + ' — ' + b.addr) + '</option>'; }).join('');
      sSel.innerHTML = '<option value="">Пока не знаю, подскажите</option>' + D.styles.filter(function (s) { return !s.team && s.id !== 'bonus'; })
        .map(function (s) { return '<option value="' + s.id + '">' + esc(s.name) + '</option>'; }).join('');
    }
    if (fromBranch) bSel.value = state.branch;
    if (fromBranch && state.style && sSel.querySelector('option[value="' + state.style + '"]')) sSel.value = state.style;
    var b = byId(bSel.value) || byId(state.branch);
    var st = D.styles.filter(function (s) { return s.id === sSel.value; })[0];
    var list = upcoming([b], function (o) { return o.row[6] !== 'team' && o.row[6] !== 'bonus' && (!st || styleOf(o.row) === st); }, 3);
    var out = $('#book-next');
    if (out) out.innerHTML = list.length ? list.map(function (u) {
      return '<li><span>' + whenText(u) + ', ' + u.o.row[0] + '</span><b>' + esc(u.o.row[2]) + '</b>' + (u.o.row[4] ? '<span class="age">' + u.o.row[4] + '</span>' : '') + '</li>';
    }).join('') : '<li><span>' + (st ? esc(st.name) + ' в этом филиале нет' : 'Нет занятий') + '</span></li>';
    var where = $('#book-where');
    if (where) where.textContent = (b.place ? b.place + ', ' : '') + b.addr;
    var sum = $('#book-summary');
    if (sum) sum.style.setProperty('--c2', b.colors[2]), sum.style.setProperty('--c3', b.colors[3]);
  }

  /* ---------- ближайший филиал ---------- */
  function distKm(a, b) {
    var R = 6371, toR = Math.PI / 180;
    var dLat = (b[0] - a[0]) * toR, dLon = (b[1] - a[1]) * toR;
    var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(a[0] * toR) * Math.cos(b[0] * toR) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return 2 * R * Math.asin(Math.sqrt(h));
  }
  function km(v) { return v < 1 ? Math.round(v * 1000 / 50) * 50 + '\u00a0м' : (Math.round(v * 10) / 10).toString().replace('.', ',') + '\u00a0км'; }
  /* Считаем расстояния от точки до каждого филиала и выбираем ближайший. Геопозиция никуда не отправляется. */
  function nearFrom(point, label) {
    var dist = {}, best = null;
    D.branches.forEach(function (b) {
      dist[b.id] = distKm(point, b.geo);
      if (!best || dist[b.id] < dist[best.id]) best = b;
    });
    state.dist = dist; state.distFrom = label ? 'от центра района' : 'от вас'; state.nearest = best.id;
    var st = $('#near-status');
    if (st) {
      st.hidden = false;
      st.textContent = (label ? 'Для района ' + label + ' ближе всего' : 'Ближе всего к вам') + ' — ' + best.name + ', ' + km(dist[best.id]) + '. Расписание и цены ниже уже для него.';
    }
    choose(best.id);
    var card = document.querySelector('#branch-list [data-branch="' + best.id + '"]');
    if (card) centerIn($('#branch-list'), card.closest('.br'));
  }
  function askDistrict(msg) {
    var st = $('#near-status'), box = $('#near-districts');
    if (st) { st.hidden = false; st.textContent = msg; }
    if (box) {
      box.hidden = false;
      box.innerHTML = D.districts.map(function (d) { return '<button type="button" class="pill" data-district="' + esc(d.name) + '">' + esc(d.name) + '</button>'; }).join('');
    }
  }
  function locate() {
    var btn = $('#near-btn'), st = $('#near-status');
    if (!navigator.geolocation) { askDistrict('Браузер не умеет определять место. Выберите свой район:'); return; }
    if (btn) { btn.disabled = true; btn.setAttribute('aria-busy', 'true'); }
    if (st) { st.hidden = false; st.textContent = 'Определяем, где вы…'; }
    var done = function () { if (btn) { btn.disabled = false; btn.removeAttribute('aria-busy'); } };
    navigator.geolocation.getCurrentPosition(function (pos) {
      done();
      var p = [pos.coords.latitude, pos.coords.longitude];
      if (distKm(p, [51.128, 71.43]) > 40) { askDistrict('Похоже, вы не в Астане. Выберите район, куда удобно ездить:'); return; }
      var box = $('#near-districts'); if (box) box.hidden = true;
      nearFrom(p);
    }, function () {
      done();
      askDistrict('Не получилось узнать, где вы. Выберите свой район:');
    }, { enableHighAccuracy: false, timeout: 9000, maximumAge: 600000 });
  }

  /* ---------- появление раздела после перехода ---------- */
  var ARRIVE = '.jd-head > p, .br, .st, .sch__side > div, .sch__side > p:not([hidden]), .sch__title, .sch-notice:not([hidden]), .slot, .slot-day, .slot-more, ' +
    '.price-top > .seg, .price-base li, .tier, .price-foot, .qa, .rules__pic, .book .field, .book .btn-row, .summary, .jd-foot__cta, .foot-grid > div';
  function refold(sec) {
    $$('.fx', sec).forEach(function (vis) {
      vis.classList.add('fx-reset');
      vis.classList.remove('fx-in', 'fx-done');
      void vis.offsetWidth;
      vis.classList.remove('fx-reset');
      void vis.offsetWidth;
      vis.classList.add('fx-in');
      setTimeout(function () { vis.classList.add('fx-done'); }, 700 + $$('.fx-p', vis).length * 32);
    });
  }
  var arriveTimer = 0;
  function arrive(sec) {
    if (!sec || FX.reduced) return;
    clearTimeout(arriveTimer);
    $$('.is-arrive, .is-leaving').forEach(function (x) { x.classList.remove('is-arrive', 'is-leaving'); });
    $$(ARRIVE, sec).forEach(function (el, i) { el.style.setProperty('--d', Math.min(i, 16)); });
    sec.classList.remove('is-pending');
    sec.classList.add('is-leaving');
    /* ждём, пока прокрутка остановится, и только тогда показываем раздел */
    var last = null, still = 0, t0 = performance.now();
    (function wait() {
      var top = Math.round(sec.getBoundingClientRect().top);
      still = top === last ? still + 1 : 0;
      last = top;
      if (still > 4 || performance.now() - t0 > 1400) {
        sec.classList.remove('is-leaving');
        void sec.offsetWidth;
        sec.classList.add('is-arrive');
        refold(sec);
        arriveTimer = setTimeout(function () { sec.classList.remove('is-arrive'); }, 1900);
      } else requestAnimationFrame(wait);
    })();
  }
  function revealOnScroll() {
    if (FX.reduced || !('IntersectionObserver' in window)) return;
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        var sec = en.target;
        io.unobserve(sec);
        if (!sec.classList.contains('is-pending')) return;
        $$(ARRIVE, sec).forEach(function (el, i) { el.style.setProperty('--d', Math.min(i, 16)); });
        sec.classList.remove('is-pending');
        void sec.offsetWidth;
        sec.classList.add('is-arrive');
        setTimeout(function () { sec.classList.remove('is-arrive'); }, 1900);
      });
    }, { rootMargin: '0px 0px -12% 0px' });
    $$('main > section.jd-sec, footer.jd-foot').forEach(function (sec) {
      var r = sec.getBoundingClientRect();
      if (r.top < window.innerHeight * 0.88 && r.bottom > 0) return;
      sec.classList.add('is-pending');
      io.observe(sec);
    });
  }
  function goTo(sec, focus) {
    var navH = ($('.nav') || {}).offsetHeight || 0;
    var y = focus ? focus.getBoundingClientRect().top + window.scrollY - navH - 16 : sec.getBoundingClientRect().top + window.scrollY;
    var startY = window.scrollY;
    window.scrollTo({ top: y, behavior: FX.reduced ? 'auto' : 'smooth' });
    setTimeout(function () {
      if (Math.abs(window.scrollY - startY) < 2 && Math.abs(window.scrollY - y) > 2) window.scrollTo(0, y);
    }, 250);
    arrive(sec);
  }

  /* ---------- события ---------- */
  document.addEventListener('click', function (e) {
    if (e.target.closest('#near-btn')) { locate(); return; }
    var dz = e.target.closest('[data-district]');
    if (dz) {
      var d = D.districts.filter(function (x) { return x.name === dz.getAttribute('data-district'); })[0];
      $$('[data-district]').forEach(function (x) { x.classList.toggle('is-on', x === dz); });
      if (d) nearFrom(d.geo, d.name);
      return;
    }
    var link = e.target.closest('a[href^="#"]');
    if (link && !link.hasAttribute('data-style-go')) {
      var id = link.getAttribute('href').slice(1);
      var sec = id && document.getElementById(id);
      if (sec && sec.matches('main > section:not(.hero), footer')) {
        e.preventDefault();
        if (history.replaceState) history.replaceState(null, '', '#' + id);
        goTo(sec);
      }
    }
    var t = e.target.closest('[data-branch], [data-set], [data-plan], [data-clear-style], [data-style-go]');
    if (!t) return;
    if (t.hasAttribute('data-branch')) { if (t.getAttribute('data-branch') !== state.nearest) state.nearest = null; choose(t.getAttribute('data-branch')); }
    else if (t.hasAttribute('data-set')) { state.set = t.getAttribute('data-set'); state.style = null; renderSchedule(); }
    else if (t.hasAttribute('data-plan')) { state.plan = t.getAttribute('data-plan'); renderPrices(); }
    else if (t.hasAttribute('data-clear-style')) { state.style = null; renderSchedule(); syncForm(true); }
    else if (t.hasAttribute('data-style-go')) {
      e.preventDefault();
      var st = styleById(t.getAttribute('data-style-go'));
      var here = byId(state.branch);
      state.style = st.id;
      if (!hasStyle(here, st)) {
        /* Направления нет в выбранном филиале: сразу переключаемся туда, где его больше всего. */
        var to = bestFor(st);
        state.notice = st.name + ' нет в филиале ' + here.name + '. Переключили на ' + to.name + ': там ' +
          occurrences(to).filter(function (o) { return styleOf(o.row) === st; }).length + ' в неделю.';
        choose(to.id);
      } else { renderSchedule(); syncForm(true); }
      var sch = $('#schedule');
      /* на телефоне и планшете фильтры стоят над списком: едем сразу к списку занятий */
      if (sch) goTo(sch, window.matchMedia('(max-width: 1023px)').matches ? $('#sch-title') : null);
    }
  });
  document.addEventListener('change', function (e) {
    var bSel = $('#f-branch'), sSel = $('#f-style'), hint = $('#book-hint');
    if (e.target !== bSel && e.target !== sSel) return;
    var st = styleById(sSel.value), b = byId(bSel.value), msg = '';
    if (st && !hasStyle(b, st)) {
      if (e.target === sSel) {
        var to = bestFor(st);
        bSel.value = to.id;
        msg = st.name + ' нет в филиале ' + b.name + ', выбрали ' + to.name + '.';
      } else {
        msg = st.name + ' в филиале ' + b.name + ' нет, направление подскажет администратор.';
        sSel.value = '';
      }
    }
    if (hint) { hint.hidden = !msg; hint.textContent = msg; }
    syncForm(false);
  });
  /* Концепт: заявка никуда не уходит. После проверки полей (её делает system.js) показываем, что было бы дальше. */
  var form = $('#book-form');
  if (form) form.addEventListener('submit', function (e) {
    if (e.defaultPrevented) return;
    e.preventDefault();
    var b = byId($('#f-branch').value);
    var status = $('[data-form-status]', form);
    if (status) status.textContent = 'Это концепт, заявка не отправлена. На готовом сайте она сразу придёт администратору филиала ' + b.name + ' в WhatsApp.';
  });

  /* ---------- запуск ---------- */
  paint();
  renderBranches(); renderStyles(); renderSchedule(); renderPrices(); renderNext(); syncForm(true);
  setInterval(function () { renderNext(); }, 60000);
  revealOnScroll();

  if (FX.grain) {
    var hero = $('#hero-grain');
    if (hero) FX.grain(hero, { colors: ['#07060a', '#3b0a35', '#c21f7a', '#ff7a45'], angle: 32, flow: 1.1, silk: 0.3, grainAmount: 0.07, speed: 0.9, scale: 1.1 });
    var pg = $('#price-grain');
    if (pg) priceGrain = FX.grain(pg, { colors: byId(state.branch).colors, angle: 150, flow: 0.9, silk: 0.25, grainAmount: 0.06, speed: 0.7, scale: 1.2 });
  }
  if (FX.fold) {
    $$('[data-fold-in]').forEach(function (el) { var hero = el.closest('.hero');
      if (!hero) { FX.fold(el, { trigger: 'scroll' }); return; }
      /* the kit's hero entrance splits the h1 into lines and puts the original text back when it ends,
         so the fold goes on once the entrance is over (or after 3 s) */
      var t0 = Date.now();
      (function waitHero() {
        if (hero.classList.contains('is-entered') || Date.now() - t0 > 3000) FX.fold(el, { instant: true });
        else setTimeout(waitHero, 120);
      })(); });
  }
})();
