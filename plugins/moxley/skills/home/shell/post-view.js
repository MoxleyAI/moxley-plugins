/* Moxley home: one post, the way Instagram, Facebook or LinkedIn shows it (ENG198, 2026-12-29).
   Both windows that show a post use this file: the post window over the content calendar and the
   drafts window (home.js). It draws and plays; it saves nothing and asks the server nothing.

   window.MoxleyPostView:
     create(opts)         one preview. opts: {id (a prefix for element ids), tools, sw, stage, key
                          (four empty elements), env() -> what phoneSize needs, calendar() ->
                          {on, line} or null, openCalendar(), big(url, name), checked(screen, value),
                          changed()}
       .draw(model)       {id, plat, surf, name, caption, wait, media: [{url, video, name}], note: {head, line}}
       .caption(text)     the words changed
       .key(event)        true when an arrow key or the space bar was for the preview
       .fit() .stop()
     ZONES, zonesFor(ratio, plat, surf, slides), zoneRects(zone, ratio, slides)
     phoneSize(env)       how wide the phone is drawn, and how we know
     fbGrid(n, wideFirst) Facebook's layout of N pictures
     fold(text, limit)    [what shows, what the platform hides]
     foldLine(box, line, text, limit)   puts LINE under the last row that shows in a text box */
(function () {
  'use strict';

  /* ---------------------------------------------------------------- the phone */

  /* Apple: 1179 by 2556 pixels at 460 per inch, body 71.6 by 147.6 mm
     (support.apple.com/en-us/111831, read 2026-12-29). A point is 3 pixels. */
  var PHONE = { name: 'iPhone 15', w: 393, h: 852, mmW: 1179 / 460 * 25.4, mmH: 2556 / 460 * 25.4, bodyW: 71.6 };
  var CARD = { w: 85.6, h: 53.98 };   /* a bank card, ISO/IEC 7810 ID-1, millimeters */
  var MM_MIN = 1.2, MM_MAX = 9;       /* points per millimeter a real computer screen can have */

  function near(a, b, part) { return Math.abs(a - b) <= part * Math.max(Math.abs(a), Math.abs(b)); }

  /* Points per millimeter of one screen the computer reported, or 0 when its numbers make no sense:
     nothing reported, a stand-in size, or a width and a height that do not agree. */
  function reported(s) {
    if (!s || !(s.mm_w > 0) || !(s.mm_h > 0) || !(s.w > 0) || !(s.h > 0)) return 0;
    var x = s.w / s.mm_w, y = s.h / s.mm_h;
    return x >= MM_MIN && x <= MM_MAX && near(x, y, 0.05) ? x : 0;
  }

  /* ENV: {screen: {w, h, x, y} as the page reads them, dpr, screens: [...] from screens.json,
     saved: {<screen key>: device pixels per millimeter}}. Everything is worked out in device pixels
     per millimeter, because page zoom changes devicePixelRatio and never that number.
     Answers {how: 'checked' | 'read' | 'unknown', key, perMm (CSS pixels per millimeter), width}. */
  function phoneSize(env) {
    var sc = env.screen || {}, dpr = env.dpr > 0 ? env.dpr : 1;
    var all = (env.screens || []).filter(function (s) { return Math.abs(s.w - sc.w) <= 1 && Math.abs(s.h - sc.h) <= 1; });
    if (all.length > 1) {   /* two screens with the same points: the one this window is on */
      var here = all.filter(function (s) {
        return isFinite(sc.x) && isFinite(sc.y) && sc.x >= s.x - 1 && sc.x < s.x + s.w && sc.y >= s.y - 1 && sc.y < s.y + s.h;
      });
      if (here.length === 1) all = here;
    }
    var first = all[0] || null;
    var sure = all.length === 1 || (all.length > 1 && all.every(function (s) {
      return reported(s) > 0 && near(reported(s) * s.scale, reported(first) * first.scale, 0.01);
    }));
    var key = sc.w + 'x' + sc.h + (first && sure ? '|' + first.id : '');
    var saved = env.saved && env.saved[key];
    var px = 0, how = 'unknown';
    if (saved > 0) { px = saved; how = 'checked'; }
    else if (first && sure && reported(first)) { px = reported(first) * (first.scale > 0 ? first.scale : 1); how = 'read'; }
    var per = px / dpr;
    return { how: how, key: key, perMm: per || null, width: per ? PHONE.mmW * per : null };
  }

  /* ---------------------------------------------------------------- safe zones
     Rects are [left, top, right, bottom] as parts of the picture or video, 0 to 1. say: "platform"
     (the platform's own number), "measured" or "estimate". */

  var TALL = 9 / 16;
  function isTall(r) { return near(r, TALL, 0.03); }
  function px(l, t, r, b) { return [l / 1080, t / 1920, r / 1080, b / 1920]; }
  function edges(t, b, l, r) { return [l / 100, t / 100, 1 - r / 100, 1 - b / 100]; }
  /* the part of a picture of shape R that a centered crop of shape TO keeps */
  function crop(r, to) {
    if (r > to) { var k = to / r; return [(1 - k) / 2, 0, (1 + k) / 2, 1]; }
    var m = r / to;
    return [0, (1 - m) / 2, 1, (1 + m) / 2];
  }

  var REEL_LINES = [{ y: [285 / 1920, 1635 / 1920], text: 'a 4:5 crop' }, { y: [420 / 1920, 1500 / 1920], text: 'a square crop' }];
  var META_GUIDE = 'Meta Ads Guide and Business Help Center';

  var ZONES = [
    { id: 'ig-reel', label: 'Instagram Reel', fit: isTall, own: ['instagram:reel'], say: 'measured', date: '2026-08-19',
      source: 'Measured on our drawing of the Reel screen of an iPhone 15.',
      safe: function () { return px(118, 310, 854, 1545); }, lines: REEL_LINES,
      drawn: true,   /* phone size draws these itself, at their place on the screen */
      over: [{ r: px(964, 1040, 1048, 1590), text: 'buttons' }, { r: px(40, 1607, 886, 1853), text: 'name and words' }] },
    { id: 'fb-reel', label: 'Facebook Reel', fit: isTall, own: ['facebook:reel'], say: 'estimate', date: '2026-12-29',
      source: 'Instagram’s measured box, used for Facebook too. Facebook publishes no number for a Reel that is not an ad.',
      safe: function () { return px(118, 310, 854, 1545); }, lines: REEL_LINES, over: [] },
    { id: 'meta-reel-ad', label: 'Reels ad', fit: isTall, own: [], say: 'platform', date: '2026-12-29',
      source: META_GUIDE + ', Instagram and Facebook: 14% top, 35% bottom, 6% each side.',
      safe: function () { return edges(14, 35, 6, 6); } },
    { id: 'meta-reel-ad-fine', label: 'Reels ad with a disclaimer', fit: isTall, own: [], say: 'platform', date: '2026-12-29',
      source: META_GUIDE + ', Instagram and Facebook: 40% at the bottom when the ad carries a disclaimer.',
      safe: function () { return edges(14, 40, 6, 6); } },
    { id: 'meta-story', label: 'Story ad', fit: isTall, own: [], say: 'platform', date: '2026-12-29',
      source: META_GUIDE + ', Instagram and Facebook Stories: 14% top, 35% bottom, 6% each side.',
      safe: function () { return edges(14, 35, 6, 6); } },
    { id: 'reel-cover', label: 'Cover on your profile', fit: isTall, own: [], say: 'estimate', date: '2026-12-29',
      source: 'Worked out from the 3:4 profile grid that size guides report. We found no Instagram page that states it.',
      safe: function (r) { return crop(r, 3 / 4); } },
    { id: 'yt-shorts', label: 'YouTube Shorts', fit: isTall, own: [], say: 'platform', date: '2026-12-29',
      source: 'Google’s safe zone drawing for upright video ads: 288 top, 672 bottom, 48 left, 192 right, of 1080 by 1920.',
      safe: function () { return px(48, 288, 888, 1248); } },
    { id: 'tiktok', label: 'TikTok', fit: isTall, own: [], say: 'estimate', date: '2026-11-11',
      source: 'TikTok only gives a template file. These are ManyPixels’ measurements of it: 240 top, 660 bottom, 120 each side. Long words or a product link need more room.',
      safe: function () { return px(120, 240, 960, 1260); }, over: [{ r: px(900, 840, 1080, 1920), text: 'buttons' }] },
    { id: 'ig-grid', label: 'Instagram profile grid', fit: function (r) { return r > 0.7 && r < 2; }, own: ['instagram:feed45', 'instagram:feed11'],
      say: 'estimate', date: '2026-12-29',
      source: 'Worked out from the 3:4 profile grid that size guides report. We found no Instagram page that states it. The slide counter’s place is an estimate too.',
      safe: function (r) { return crop(r, 3 / 4); }, counter: true },
    { id: 'fb-grid', label: 'Facebook feed square', fit: function (r) { return r > 0.7 && r < 2; }, own: ['facebook:feed45', 'facebook:feed11'],
      say: 'measured', date: '2026-12-29',
      source: 'Measured on live posts with five or more pictures, on a computer, signed out. Facebook cuts each one to a centered square until someone opens it.',
      safe: function (r) { return crop(r, 1); } },
    { id: 'li-card', label: 'LinkedIn picture', fit: function (r) { return r > 1.2 && r < 2; }, own: ['linkedin:single'], say: 'estimate', date: '2026-12-29',
      source: 'LinkedIn shows a 1200 by 627 picture whole and puts nothing on it. Not checked against LinkedIn’s own pages.',
      safe: function (r) { return r > 1200 / 627 ? crop(r, 1200 / 627) : [0, 0, 1, 1]; } },
    { id: 'li-square', label: 'LinkedIn square', fit: function (r) { return near(r, 1, 0.03); }, own: ['linkedin:square'], say: 'estimate', date: '2026-12-29',
      source: 'LinkedIn shows a square picture whole and puts nothing on it. Not checked against LinkedIn’s own pages.',
      safe: function () { return [0, 0, 1, 1]; } },
    { id: 'li-doc', label: 'LinkedIn document', fit: function (r, surf) { return surf === 'doc' && !isTall(r); }, own: ['linkedin:doc'], say: 'estimate', date: '2026-12-29',
      source: 'Our estimate of the bar with the page number and the arrows. Not checked against LinkedIn’s own pages.',
      safe: function () { return [0, 0, 1, 0.9]; }, over: [{ r: [0, 0.9, 1, 1], text: 'page bar' }] }
  ];
  var SAY = { platform: 'The platform’s own number', measured: 'Measured', estimate: 'Estimate, not confirmed' };

  /* The sets that fit a picture or video of this shape, the platform's own first. */
  function zonesFor(ratio, plat, surf) {
    var me = plat + ':' + surf;
    var fits = ZONES.filter(function (z) { return ratio > 0 && z.fit(ratio, surf); });
    var mine = fits.filter(function (z) { return z.own.indexOf(me) >= 0; });
    var near2 = fits.filter(function (z) { return mine.indexOf(z) < 0 && z.own.some(function (o) { return o.indexOf(plat + ':') === 0; }); });
    return mine.concat(near2, fits.filter(function (z) { return mine.indexOf(z) < 0 && near2.indexOf(z) < 0; }));
  }

  function zoneRects(z, ratio, slides) {
    var over = (z.over || []).slice();
    if (z.counter && slides > 1) over.push({ r: [0.848, 0.024 * ratio / 0.8, 0.968, 0.08 * ratio / 0.8], text: 'slide counter' });
    return { safe: z.safe(ratio), over: over, lines: z.lines || [] };
  }

  /* ---------------------------------------------------------------- Facebook's layout
     Cells are [left, top, width, height] in parts of the whole layout, ratio its width over height.
     seen: on a live post on 2026-12-29, on a computer, signed out. */
  function fbGrid(n, wideFirst) {
    var two = [[0, 0, .5, 1], [.5, 0, .5, 1]];
    var five = [[0, 0, .5, .6], [.5, 0, .5, .6], [0, .6, 1 / 3, .4], [1 / 3, .6, 1 / 3, .4], [2 / 3, .6, 1 / 3, .4]];
    if (n === 2) return { ratio: 2, cells: two, more: 0, seen: false };
    if (n === 3) {
      return wideFirst ? { ratio: 1, cells: [[0, 0, 1, .5], [0, .5, .5, .5], [.5, .5, .5, .5]], more: 0, seen: true }
        : { ratio: 1, cells: [[0, 0, .5, 1], [.5, 0, .5, .5], [.5, .5, .5, .5]], more: 0, seen: false };
    }
    if (n === 4) return { ratio: 1, cells: [[0, 0, .5, .5], [.5, 0, .5, .5], [0, .5, .5, .5], [.5, .5, .5, .5]], more: 0, seen: false };
    return { ratio: 1.2, cells: five, more: Math.max(0, n - 5), seen: true };
  }

  function fbNote(n, seen, opened, phone) {
    var app = ' How the phone app shows it is not checked.';
    if (n < 2) return 'On a computer Facebook shows one upright picture whole, seen on live posts on 2026-12-29.' + app;
    if (opened) return 'Opened on a computer, each picture shows whole on black, seen on a live post on 2026-12-29.' + app;
    if (!seen) return 'We have not seen a live post with ' + n + ' pictures like these. This layout is an estimate.' + app;
    return (n > 5 ? 'The first five show, and the last one counts the rest. ' : '') +
      (phone ? 'This is the layout Facebook uses on a computer' : 'This is how Facebook shows it on a computer') +
      ', seen on live posts on 2026-12-29.' + app;
  }

  /* ---------------------------------------------------------------- where the words are cut */

  function fold(text, limit) {
    var chars = Array.from(String(text || ''));
    if (chars.length <= limit) return [chars.join(''), ''];
    var head = chars.slice(0, limit).join(''), cut = head.length;
    if (!/\s/.test(chars[limit])) {   /* never in the middle of a word */
      var at = Math.max(head.lastIndexOf(' '), head.lastIndexOf('\n'));
      if (at > head.length / 2) cut = at;
    }
    var all = chars.join('');
    return [all.slice(0, cut), all.slice(cut)];
  }

  function foldLine(box, line, text, limit) {
    if (!box || !line) return;
    var part = fold(text, limit);
    line.hidden = !part[1];
    if (!part[1] || !window.getComputedStyle || !box.clientWidth) return;
    var cs = window.getComputedStyle(box), m = document.createElement('div');
    ['fontFamily', 'fontSize', 'fontWeight', 'lineHeight', 'letterSpacing', 'paddingTop', 'paddingLeft', 'paddingRight'].forEach(function (k) { m.style[k] = cs[k]; });
    m.style.cssText += ';position:absolute;visibility:hidden;left:0;top:0;box-sizing:border-box;white-space:pre-wrap;overflow-wrap:break-word;width:' + box.clientWidth + 'px';
    m.appendChild(document.createTextNode(part[0]));
    var end = document.createElement('span');
    end.textContent = '\u200b';
    m.appendChild(end);
    box.parentNode.appendChild(m);
    var y = end.offsetTop + end.offsetHeight + (parseFloat(cs.borderTopWidth) || 0) - box.scrollTop;
    m.remove();
    line.hidden = y < 6 || y > box.clientHeight - 2;
    line.style.top = (box.offsetTop + y + 1) + 'px';
  }

  /* ---------------------------------------------------------------- small helpers */

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function add(p) {
    for (var i = 1; i < arguments.length; i++) if (arguments[i]) p.appendChild(arguments[i]);
    return p;
  }
  var ART = {
    heart: 'M12 20.5S3.5 15.6 3.5 9.3A4.6 4.6 0 0 1 12 6.9a4.6 4.6 0 0 1 8.5 2.4c0 6.300-8.500 11.200-8.500 11.200z',
    talk: 'M20.500 12a8.500 8.500 0 1 0-3.600 6.900l3.600 1.100-1.200-3.500a8.400 8.400 0 0 0 1.200-4.500z',
    send: 'M21 3 10.500 13.500M21 3l-6.500 18-4-7.500L3 9.500z', save: 'M6 3.500h12v17l-6-5-6 5z',
    like: 'M7 11v9H4v-9zM7 12l4-8c1.500 0 2.500 1 2.500 2.500V10h5a2 2 0 0 1 2 2.300l-1 6a2 2 0 0 1-2 1.700H7', home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z',
    find: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16 16l4.500 4.500', plus: 'M12 5v14M5 12h14', reel: 'M4 4h16v16H4zM10 9l5 3-5 3z',
    me: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.500 20a7.500 7.500 0 0 1 15 0', lock: 'M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3',
    day: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4', share: 'M4 12v7h16v-7M12 15V4M8 8l4-4 4 4'
  };
  function art(name) {
    var ns = 'http://www.w3.org/2000/svg', s = document.createElementNS(ns, 'svg'), p = document.createElementNS(ns, 'path');
    s.setAttribute('viewBox', '0 0 24 24');
    s.setAttribute('class', 'pp-art');
    s.setAttribute('aria-hidden', 'true');
    p.setAttribute('d', ART[name]);
    s.appendChild(p);
    return s;
  }
  function clock(t) {
    t = isFinite(t) && t > 0 ? Math.floor(t) : 0;
    return Math.floor(t / 60) + ':' + ('0' + (t % 60)).slice(-2);
  }
  function pct(v) { return (v * 100).toFixed(3) + '%'; }
  function place(n, r) {
    n.style.left = pct(r[0]); n.style.top = pct(r[1]); n.style.width = pct(r[2] - r[0]); n.style.height = pct(r[3] - r[1]);
    return n;
  }

  var HOLD = 3000;   /* milliseconds a slide stays while the post plays */
  var LIMIT = { instagram: 125, facebook: 250, linkedin: 210 };
  var LABEL = { instagram: 'Instagram', facebook: 'Facebook', linkedin: 'LinkedIn' };
  var RATIO = { reel: TALL, feed45: 4 / 5, feed11: 1, single: 1200 / 627, square: 1, doc: 1 };
  /* what the person picked last, for the next post and the other window */
  var pick = { size: 'large', zones: false, zone: null };

  /* ---------------------------------------------------------------- one preview */

  function create(o) {
    var m = null, n = 0, playing = false, timer = 0, opened = false, checking = false, watch = 0, seen = '', video = null, late = 0, held = null;
    var shape = {};      /* address -> width over height, once the browser knows it */
    var parts = {}, api = {};
    function id(node, name) { node.id = o.id + name; return node; }
    function button(cls, text, label) {
      var b = el('button', cls, text);
      b.type = 'button';
      if (label) { b.setAttribute('aria-label', label); b.title = label; }
      return b;
    }
    function on(b, f) { b.addEventListener('click', f); return b; }
    function pressed(b, yes) { b.setAttribute('aria-pressed', yes ? 'true' : 'false'); return b; }

    o.stage.className = 'pp-stage';

    /* ---------- the row of choices above the post */
    var size = el('span', 'pv-seg');
    size.setAttribute('role', 'group');
    size.setAttribute('aria-label', 'Size');
    var large = id(on(button(null, 'Large'), function () { pick.size = 'large'; checking = false; redraw(); }), 'Large');
    var real = id(on(button(null, 'Phone size'), function () { pick.size = 'phone'; checking = false; redraw(); }), 'Phone');
    add(size, large, real);
    var zoneBtn = id(on(button('pp-tog', 'Safe zones'), function () { pick.zones = !pick.zones; redraw(); }), 'Zones');
    var cal = id(on(button('pp-do'), function () {
      var c = o.calendar && o.calendar();
      if (c && c.on) o.openCalendar();
    }), 'Cal');
    var calLine = id(el('div', 'pp-calline'), 'CalLine');
    var zoneRow = id(el('div', 'pp-zonerow'), 'ZoneRow');
    zoneRow.setAttribute('role', 'group');
    zoneRow.setAttribute('aria-label', 'Which safe zone');
    add(o.tools, size, zoneBtn, cal, calLine);

    function drawTools() {
      pressed(large, pick.size === 'large');
      pressed(real, pick.size === 'phone');
      pressed(zoneBtn, pick.zones);
      var c = o.calendar ? o.calendar() : null;
      cal.hidden = !c;
      calLine.hidden = !(c && !c.on && c.line);
      if (c) {
        cal.textContent = '';
        add(cal, art(c.on ? 'day' : 'lock'), el('span', null, 'Open the calendar'));
        /* aria-disabled, not disabled: the keyboard and a screen reader still reach it, and its line */
        cal.setAttribute('aria-disabled', c.on ? 'false' : 'true');
        calLine.textContent = c.on ? '' : c.line;
        if (c.on) cal.removeAttribute('aria-describedby'); else cal.setAttribute('aria-describedby', calLine.id);
      }
    }

    /* The zone buttons sit in the key, never above the post: a row there takes height from the
       stage, and the picture changed size each time the zones went on or off. */
    function drawZoneRow() {
      zoneRow.textContent = '';
      zonesFor(assetRatio(n), m.plat, m.surf).forEach(function (z) {
        var b = pressed(button('pp-zone', z.label), zone() === z);
        b.dataset.zone = z.id;
        on(b, function () { pick.zone = z.id; redraw(); });
        zoneRow.appendChild(b);
      });
      return zoneRow;
    }

    function has() { return !!(m && m.media.length && !m.note); }
    function limit() { return LIMIT[m.plat] || 125; }

    /* The set on show: the one picked when it fits this post, else the platform's own. */
    function zone() {
      if (!pick.zones || !has()) return null;
      var list = zonesFor(assetRatio(n), m.plat, m.surf);
      return list.filter(function (z) { return z.id === pick.zone; })[0] || list[0] || null;
    }

    /* ---------- shapes */
    function assetRatio(i) {
      var a = m.media[i];
      return (a && shape[a.url]) || (a && a.video ? TALL : RATIO[m.surf]) || 0.8;
    }
    /* What the platform cuts the picture to in the feed. Every slide follows the first one. */
    function viewRatio() {
      if (m.surf === 'reel') return TALL;
      var r = assetRatio(0);
      if (m.plat === 'linkedin') return m.surf === 'single' ? Math.min(Math.max(r, 0.8), 2) : RATIO[m.surf];
      return r < 0.73 ? 0.8 : Math.min(r, 1.91);
    }
    function gridOn() { return m.plat === 'facebook' && m.media.length > 1 && m.surf !== 'reel' && !opened; }

    function learn(url, w, h) {
      if (!(w > 0) || !(h > 0)) return;
      var before = shape[url], was = m && m.surf === 'reel' ? TALL : RATIO[m ? m.surf : 'feed45'] || 0.8;
      shape[url] = w / h;
      if (near(before || was, w / h, 0.005)) return;
      clearTimeout(late);   /* five slides loading at once draw once */
      late = setTimeout(function () { if (m) redraw(); }, 60);
    }

    /* ---------- one picture or video, with the zones on it */
    function asset(i, ratio) {
      var a = m.media[i], box = el('div', 'pp-asset'), r = assetRatio(i);
      /* the picture covers the view, as the platform does it, so the zones stay on the picture itself */
      if (r > ratio) { box.style.height = '100%'; box.style.width = pct(r / ratio); box.style.left = pct((1 - r / ratio) / 2); box.style.top = '0'; }
      else { box.style.width = '100%'; box.style.height = pct(ratio / r); box.style.top = pct((1 - ratio / r) / 2); box.style.left = '0'; }
      if (!a.url) { box.appendChild(add(el('div', 'pv-empty'), el('b', null, 'This file is no longer there'), el('span', null, a.name || ''))); return box; }
      if (a.video) {
        var v = el('video', 'pp-media');
        v.id = o.id + 'Video';
        v.muted = true;
        v.loop = true;
        v.playsInline = true;
        v.setAttribute('playsinline', '');
        v.preload = 'auto';
        v.src = a.url;
        v.addEventListener('loadedmetadata', function () { learn(a.url, v.videoWidth, v.videoHeight); });
        v.addEventListener('error', function () { box.appendChild(add(el('div', 'pv-empty'), el('b', null, 'This video does not play here'), el('span', null, a.name || ''))); });
        box.appendChild(v);
        video = v;
      } else {
        var img = el('img', 'pp-media');
        img.alt = 'Slide ' + (i + 1) + (a.name ? ', ' + a.name : '');
        img.draggable = false;
        img.addEventListener('load', function () { learn(a.url, img.naturalWidth, img.naturalHeight); });
        img.src = a.url;
        box.appendChild(img);
      }
      var z = zone();
      if (z) box.appendChild(overlay(z, r));
      return box;
    }

    function rectsOf(z, ratio) {
      var g = zoneRects(z, ratio, m.media.length);
      if (z.drawn && pick.size === 'phone') g.over = [];
      return g;
    }

    function overlay(z, ratio) {
      var g = rectsOf(z, ratio), s = g.safe, box = el('div', 'pp-safe');
      [[0, 0, 1, s[1]], [0, s[3], 1, 1], [0, s[1], s[0], s[3]], [s[2], s[1], 1, s[3]]].forEach(function (r) {
        if (r[2] - r[0] > 0.0005 && r[3] - r[1] > 0.0005) box.appendChild(place(el('i', 'cut'), r));
      });
      g.over.forEach(function (b) { box.appendChild(place(el('i', 'over'), b.r)); });
      g.lines.forEach(function (l) {
        l.y.forEach(function (y) { box.appendChild(place(el('i', 'line'), [0, y, 1, y])); });
      });
      box.appendChild(place(el('i', 'ok'), s));
      return box;
    }

    /* ---------- the slides */
    function slides(ratio) {
      var view = el('div', 'pp-view');
      view.style.aspectRatio = String(ratio);
      var track = parts.track = el('div', 'pp-track');
      m.media.forEach(function (a, i) { track.appendChild(add(el('div', 'pp-slide'), asset(i, ratio))); });
      view.appendChild(track);
      if (m.media.length > 1) {
        if (m.plat === 'instagram') view.appendChild(parts.chip = el('span', 'pp-chip'));
        var l = parts.left = on(button('pp-arr l', '‹', 'Previous slide'), function () { go(n - 1); });
        var r = parts.right = on(button('pp-arr r', '›', 'Next slide'), function () { go(n + 1); });
        add(view, l, r);
        drag(view, track);
      }
      if (m.surf === 'doc') view.appendChild(add(el('div', 'pp-docbar'), parts.doc = el('span')));
      return view;
    }

    function drag(view, track) {
      var x0 = null, dx = 0;
      view.addEventListener('pointerdown', function (e) {
        if (e.target.closest && e.target.closest('.pp-arr')) return;
        x0 = e.clientX; dx = 0;
        try { view.setPointerCapture(e.pointerId); } catch (x) { /* fine without */ }
        track.classList.add('drag');
        halt();
      });
      view.addEventListener('pointermove', function (e) {
        if (x0 === null) return;
        dx = (e.clientX - x0) / scaleOf(view);
        var end = (n === 0 && dx > 0) || (n === m.media.length - 1 && dx < 0);
        track.style.transform = 'translateX(calc(' + (-100 * n) + '% + ' + (end ? dx / 3 : dx) + 'px))';
      });
      function drop() {
        if (x0 === null) return;
        x0 = null;
        track.classList.remove('drag');
        var far = view.clientWidth * 0.15;
        go(n + (dx < -far ? 1 : dx > far ? -1 : 0));
      }
      view.addEventListener('pointerup', drop);
      view.addEventListener('pointercancel', drop);
    }
    function scaleOf(v) { var r = v.getBoundingClientRect(); return v.offsetWidth && r.width ? r.width / v.offsetWidth : 1; }

    function halt() { clearTimeout(timer); playing = false; }
    function go(to, keep) {
      if (!has()) return;
      var before = n;
      n = Math.max(0, Math.min(m.media.length - 1, to));
      if (!keep) halt();
      if (gridOn()) { opened = true; redraw(); }
      else if (pick.zones && before !== n && !near(assetRatio(before), assetRatio(n), 0.01)) drawKey();
      paint();
      if (o.changed) o.changed();
    }
    function tick() {
      clearTimeout(timer);
      timer = setTimeout(function () {
        if (!playing || !m) return;
        if (n < m.media.length - 1) go(n + 1, true);
        if (n < m.media.length - 1) tick(); else { playing = false; paint(); }
      }, HOLD);
    }
    /* From the start when it is on the last one; stops by itself on the last one. */
    function play() {
      if (!has()) return;
      if (video) {
        if (video.paused) { var p = video.play(); if (p && p.catch) p.catch(function () { /* the browser said no */ }); } else video.pause();
        return;
      }
      if (m.media.length < 2) return;
      if (playing) { halt(); paint(); return; }
      if (gridOn()) { opened = true; n = 0; redraw(); } else if (n === m.media.length - 1) n = 0;
      playing = true;
      paint();
      tick();
    }

    function paint() {
      if (!has()) return;
      var k = m.media.length, last = n === k - 1, grid = gridOn();
      if (parts.track && !grid) parts.track.style.transform = 'translateX(' + (-100 * n) + '%)';
      if (parts.chip) parts.chip.textContent = (n + 1) + '/' + k;
      if (parts.doc) parts.doc.textContent = (n + 1) + ' of ' + k + (k === 1 ? ' page' : ' pages');
      if (parts.left) { parts.left.hidden = n === 0; parts.right.hidden = last; }
      (parts.dots || []).forEach(function (d, i) { d.className = i === n ? 'on' : ''; });
      (parts.thumbs || []).forEach(function (b, i) { pressed(b, !grid && i === n); });
      if (parts.prev) {
        parts.prev.disabled = grid || n === 0;
        parts.next.disabled = !grid && last;
        parts.play.textContent = playing ? 'Pause' : last && !grid ? 'Play again' : 'Play';
        parts.count.textContent = grid ? k + ' slides' : (n + 1) + ' of ' + k;
      }
    }

    /* ---------- the switcher, always above the post */
    function drawSwitcher() {
      o.sw.textContent = '';
      ['prev', 'next', 'play', 'count', 'thumbs'].forEach(function (k) { parts[k] = null; });
      if (!has()) { o.sw.hidden = true; return; }
      if (video) { o.sw.hidden = false; return videoBar(); }
      o.sw.hidden = m.media.length < 2;
      if (o.sw.hidden) return;
      parts.prev = id(on(button('pv-ic', '‹', 'Previous slide'), function () { go(n - 1); }), 'SPrev');
      var strip = el('div', 'pp-thumbs');
      parts.thumbs = m.media.map(function (a, i) {
        var b = on(button('pp-thumb', null, 'Slide ' + (i + 1)), function () { go(i); });
        if (a.url && !a.video) b.style.backgroundImage = 'url("' + a.url + '")';
        strip.appendChild(b);
        return b;
      });
      parts.next = id(on(button('pv-ic', '›', 'Next slide'), function () { go(n + 1); }), 'SNext');
      parts.play = id(on(button('pp-do', 'Play'), play), 'Play');
      parts.count = id(el('span', 'pp-time'), 'Count');
      add(o.sw, parts.prev, strip, parts.next, parts.play, parts.count);
      if (m.plat === 'facebook' && m.surf !== 'reel') {
        var seg = el('span', 'pv-seg');
        seg.setAttribute('role', 'group');
        seg.setAttribute('aria-label', 'How Facebook shows it');
        add(seg, id(pressed(on(button(null, 'In the feed'), function () { opened = false; n = 0; halt(); redraw(); }), !opened), 'Feed'),
          id(pressed(on(button(null, 'Opened'), function () { opened = true; redraw(); }), opened), 'Opened'));
        o.sw.appendChild(seg);
      }
    }

    function videoBar() {
      var v = video;
      var pb = id(on(button('pp-do', 'Play'), play), 'Play');
      var bar = id(el('div', 'pp-scrub'), 'Scrub'), fill = el('i'), time = id(el('span', 'pp-time', '0:00 / 0:00'), 'Count');
      var snd = id(on(button('pp-do', 'Sound on'), function () { v.muted = !v.muted; show(); }), 'Sound');
      bar.setAttribute('role', 'slider');
      bar.setAttribute('aria-label', 'Where in the video');
      bar.setAttribute('aria-valuemin', '0');
      bar.tabIndex = 0;
      bar.appendChild(fill);
      function show() {
        var d = v.duration > 0 && isFinite(v.duration) ? v.duration : 0, t = v.currentTime || 0;
        fill.style.width = d ? (Math.min(1, t / d) * 100) + '%' : '0';
        time.textContent = clock(t) + ' / ' + clock(d);
        bar.setAttribute('aria-valuenow', String(Math.round(t)));
        bar.setAttribute('aria-valuemax', String(Math.round(d)));
        bar.setAttribute('aria-valuetext', clock(t) + ' of ' + clock(d));
        pb.textContent = v.paused === false ? 'Pause' : 'Play';
        snd.textContent = v.muted ? 'Sound on' : 'Sound off';
        if (parts.big) parts.big.hidden = v.paused === false;
      }
      function seek(e) {
        var r = bar.getBoundingClientRect();
        if (v.duration > 0 && r.width > 0) { v.currentTime = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * v.duration; show(); }
      }
      var down = false;
      bar.addEventListener('pointerdown', function (e) {
        if (e.button) return;
        e.preventDefault();
        bar.focus();
        down = true;
        try { bar.setPointerCapture(e.pointerId); } catch (x) { /* fine without */ }
        seek(e);
      });
      bar.addEventListener('pointermove', function (e) { if (down) seek(e); });
      ['pointerup', 'pointercancel'].forEach(function (t) { bar.addEventListener(t, function () { down = false; }); });
      ['timeupdate', 'loadedmetadata', 'durationchange', 'play', 'pause', 'seeked', 'volumechange'].forEach(function (t) { v.addEventListener(t, show); });
      add(o.sw, pb, bar, time, snd);
      show();
    }

    /* ---------- the post, the way each platform draws it */
    function who(sub) {
      var av = el('span', 'pp-av', (m.name || '?').slice(0, 1).toUpperCase());
      return add(el('div', 'pp-hd'), av, add(el('div', 'pp-nm', m.name || 'Your name'), sub ? el('div', 'pp-sub', sub) : null), el('span', 'pp-more', '···'));
    }
    function shortWords(cls, max, more) {
      var p = parts.words = el('div', cls);
      p.dataset.max = max;
      p.dataset.more = more;
      fillWords(p);
      return p;
    }
    function fillWords(p) {
      var c = fold(m.caption, Number(p.dataset.max));
      p.textContent = '';
      if (m.plat === 'instagram' && m.surf !== 'reel') add(p, el('b', null, m.name || 'Your name'), document.createTextNode(' '));
      p.appendChild(document.createTextNode(c[0].replace(/\s+/g, ' ')));
      if (c[1]) p.appendChild(el('span', 'pp-dim', (m.plat === 'instagram' ? '… ' : '… ') + p.dataset.more));
    }
    function row(cls, names, labels) {
      var r = el('div', cls);
      names.forEach(function (x, i) { r.appendChild(add(el('span'), art(x), labels ? el('b', null, labels[i]) : null)); });
      return r;
    }

    function feedPost() {
      var p = el('div', 'pp-post ' + m.plat), ratio = viewRatio();
      if (m.plat === 'instagram') {
        add(p, who(''), slides(ratio));
        var acts = row('pp-ic', ['heart', 'talk', 'send', 'save']);
        if (m.media.length > 1) {
          var dots = el('div', 'pp-dots');
          parts.dots = m.media.map(function () { var i = el('i'); dots.appendChild(i); return i; });
          acts.appendChild(dots);
        }
        return add(p, acts, shortWords('pp-cut one', LIMIT.instagram, 'more'));
      }
      if (m.plat === 'facebook' && opened && m.media.length > 1) return add(el('div', 'pp-post facebook opened'), slides(Math.min(viewRatio(), 1.91)));
      add(p, who('Just now'), shortWords('pp-cut', limit(), m.plat === 'linkedin' ? 'more' : 'See more'));
      if (gridOn()) p.appendChild(grid());
      else p.appendChild(slides(ratio));
      return add(p, m.plat === 'linkedin' ? row('pp-bar', ['like', 'talk', 'share', 'send'], ['Like', 'Comment', 'Repost', 'Send'])
        : row('pp-bar', ['like', 'talk', 'share'], ['Like', 'Comment', 'Share']));
    }

    function grid() {
      var g = fbGrid(m.media.length, assetRatio(0) > 1.05), box = el('div', 'pp-grid');
      parts.grid = g;
      box.style.aspectRatio = String(g.ratio);
      g.cells.forEach(function (c, i) {
        var b = on(button('pp-cell', null, 'Open slide ' + (i + 1)), function () { go(i); });
        place(b, [c[0], c[1], c[0] + c[2], c[1] + c[3]]);
        var a = m.media[i], img = el('img');
        img.alt = '';
        img.addEventListener('load', function () { learn(a.url, img.naturalWidth, img.naturalHeight); });
        if (a.url) img.src = a.url;
        add(b, img, g.more && i === g.cells.length - 1 ? el('span', null, '+' + g.more) : null);
        box.appendChild(b);
      });
      return box;
    }

    function reel(full) {
      var p = el('div', 'pp-reel ' + m.plat);
      var view = el('div', 'pp-reelview');
      view.appendChild(asset(0, full ? PHONE.w / PHONE.h : TALL));
      var top = el('span', 'pp-rt', 'Reels');
      var rail = row('pp-rail', ['heart', 'talk', 'send', 'save']);
      rail.appendChild(el('span', null, '···'));
      var meta = add(el('div', 'pp-meta'), add(el('div', 'pp-u'), el('span', 'pp-av', (m.name || '?').slice(0, 1).toUpperCase()), el('b', null, m.name || 'Your name'), el('span', 'pp-fl', 'Follow')),
        shortWords('pp-cut two', 60, 'more'), el('div', 'pp-aud', '♫ Original audio'));
      add(p, view, add(el('div', 'pp-chrome'), top, rail, meta));
      if (m.media[0].video && m.media[0].url) {
        p.appendChild(parts.big = add(el('div', 'pp-big'), el('b')));
        p.addEventListener('click', play);
      }
      return p;
    }

    /* The whole phone screen, laid out at its own 393 points, then scaled as one piece. */
    function phone(inner, isReel) {
      var alone = !isReel && opened && m.plat === 'facebook' && m.media.length > 1;   /* one picture on black */
      var s = el('div', 'pp-phone ' + (isReel ? 'reel' : m.plat) + (alone ? ' alone' : ''));
      var bar = add(el('div', 'pp-status'), el('b', null, '9:41'), el('i'), el('span', null, '5G'));
      var foot = row('pp-tabs', ['home', 'find', 'plus', 'reel', 'me']);
      if (isReel) return add(s, inner, bar, foot);
      return add(s, bar, add(el('div', 'pp-app'), el('b', null, alone ? '✕' : LABEL[m.plat])), add(el('div', 'pp-feed'), inner), foot);
    }

    function sizeNow() { return phoneSize(o.env()); }

    function drawStage() {
      var st = o.stage;
      if (video && video.pause) { try { video.pause(); } catch (e) { /* gone */ } }
      video = null;
      ['track', 'chip', 'left', 'right', 'dots', 'doc', 'big', 'words', 'grid', 'fit'].forEach(function (k) { parts[k] = null; });
      st.textContent = '';
      st.classList.toggle('scroll', pick.size === 'phone');
      if (!m) return;
      if (m.note || !m.media.length) {
        st.appendChild(add(el('div', 'pp-none'), add(el('div', 'pv-empty'), el('b', null, m.note ? m.note.head : 'No picture or video yet'), m.note && m.note.line ? el('span', null, m.note.line) : null)));
        return;
      }
      var isReel = m.surf === 'reel';
      if (pick.size === 'phone') {
        var z = sizeNow();
        seen = JSON.stringify([z.key, z.perMm]);
        if (!z.width && o.env().wait) { st.appendChild(add(el('div', 'pp-none'), add(el('div', 'pv-empty'), el('b', null, 'Reading the size of this screen…')))); return; }
        if (checking || !z.width) { st.appendChild(checker(z)); return; }
        var wrap = parts.wrap = el('div', 'pp-wrap'), screen = phone(isReel ? reel(true) : feedPost(), isReel), k = z.width / PHONE.w;
        screen.style.transform = 'scale(' + k + ')';
        wrap.style.width = z.width + 'px';
        wrap.style.height = (PHONE.h * k) + 'px';
        wrap.dataset.mm = String(z.width / z.perMm);
        st.appendChild(add(wrap, screen));
      } else {
        st.appendChild(parts.fit = isReel ? reel(false) : feedPost());
      }
    }

    /* The check with a bank card: the outline is a card's true size when the number is right. */
    function checker(z) {
      var env = o.env(), dpr = env.dpr > 0 ? env.dpr : 1, per = z.perMm || 3.8 / 1;
      var card = el('div', 'pp-card', 'Your bank card');
      var range = id(el('input'), 'CardSize');
      range.type = 'range'; range.min = '1.2'; range.max = '9'; range.step = '0.005'; range.value = String(per);
      range.setAttribute('aria-label', 'Outline size');
      function set(v) {
        per = Math.min(MM_MAX, Math.max(MM_MIN, v));
        range.value = String(per);
        card.style.width = (CARD.w * per) + 'px';
        card.style.height = (CARD.h * per) + 'px';
      }
      range.addEventListener('input', function () { set(Number(range.value)); });
      set(per);
      var box = add(el('div', 'pp-check'),
        el('b', null, z.width ? 'Check the size with a bank card' : 'How big is this screen?'),
        el('p', null, (z.width ? '' : 'This computer does not say how big this screen is. ') +
          'Hold a bank card flat against the screen, on the outline. Make the outline exactly as big as the card, then save.'),
        card,
        add(el('div', 'pp-row'), id(on(button('pv-ic', '−', 'Smaller'), function () { set(per - 0.01); }), 'CardLess'), range,
          id(on(button('pv-ic', '+', 'Bigger'), function () { set(per + 0.01); }), 'CardMore')),
        add(el('div', 'pp-row'), id(on(button('pp-do', 'It matches, save'), function () { checking = false; o.checked(z.key, per * dpr); redraw(); }), 'CardSave'),
          z.how === 'checked' ? id(on(button('pp-do', 'Forget this check'), function () { checking = false; o.checked(z.key, null); redraw(); }), 'CardForget') : null,
          z.width ? on(button('pp-do', 'Back'), function () { checking = false; redraw(); }) : null));
      return box;
    }

    /* ---------- the key above the words */
    function drawKey() {
      var k = o.key;
      k.textContent = '';
      if (!has()) { k.hidden = true; return; }
      var z = zone();
      if (pick.size === 'phone') {
        var s = sizeNow();
        if (s.width && !checking) {
          var p = add(el('div', 'pp-note'), add(el('span', null, PHONE.name + ' screen, ' + PHONE.mmW.toFixed(1) + ' by ' + PHONE.mmH.toFixed(1) + ' mm, as big as in your hand. ' +
            (s.how === 'checked' ? 'You checked this screen with a card. ' : 'Worked out from the size this screen reports. '))),
            id(on(button('pp-link', 'Check it with a bank card'), function () { checking = true; redraw(); }), 'Check'));
          k.appendChild(p);
        }
      }
      if (pick.zones) {
        if (!z) k.appendChild(el('div', 'pp-note', 'No safe zone set fits this shape.'));
        else {
          var g = rectsOf(z, assetRatio(n)), box = el('div', 'pp-key');
          box.appendChild(el('div', 'pv-kick', 'Safe zones · ' + z.label));
          box.appendChild(drawZoneRow());
          var cut = g.safe[0] > 0.0005 || g.safe[1] > 0.0005 || g.safe[2] < 0.9995 || g.safe[3] < 0.9995;
          if (cut) box.appendChild(add(el('div', 'pp-k'), el('i', 'cut'), el('span', null, 'Keep words and logos out of the red.')));
          box.appendChild(add(el('div', 'pp-k'), el('i', 'ok'), el('span', null, cut ? 'Always shows.' : 'The whole picture shows.')));
          if (g.over.length) box.appendChild(add(el('div', 'pp-k'), el('i', 'over'), el('span', null, 'The app draws on top here: ' + g.over.map(function (b) { return b.text; }).join(', ') + '.')));
          if (g.lines.length) box.appendChild(add(el('div', 'pp-k'), el('i', 'line'), el('span', null, 'Dashed lines: what ' + g.lines.map(function (l) { return l.text; }).join(' and ') + ' keep' + (g.lines.length === 1 ? 's' : '') + '.')));
          if (gridOn()) box.appendChild(el('div', 'pp-note', 'Click “Opened” to see the zones on each slide.'));
          var src = id(el('div', 'pp-src'), 'ZoneSource');
          add(src, el('b', null, SAY[z.say] + '. '), document.createTextNode(z.source + ' ' + z.date + '.'));
          box.appendChild(src);
          k.appendChild(box);
        }
      }
      if (m.plat === 'facebook' && m.surf !== 'reel') {
        k.appendChild(id(el('div', 'pp-note', fbNote(m.media.length, fbGrid(m.media.length, assetRatio(0) > 1.05).seen, opened, pick.size === 'phone')), 'FbNote'));
      }
      k.hidden = !k.childNodes.length;
    }

    /* ---------- all of it */
    function redraw() {
      if (!m) return;
      /* the same video goes on where it was, also after a moment with no video on show */
      if (video) held = { t: video.currentTime || 0, paused: video.paused, muted: video.muted };
      var f = document.activeElement && document.activeElement.id;
      drawStage();
      drawSwitcher();
      drawTools();
      drawKey();
      if (video) {
        var at = held;
        held = null;
        if (at) { video.muted = at.muted; if (at.t) video.currentTime = at.t; }
        if (at ? at.paused === false : !m.quiet) { var p = video.play && video.play(); if (p && p.catch) p.catch(function () { /* stays paused until Play */ }); }
      }
      paint();
      fit();
      watchScreen();
      if (f && f.indexOf(o.id) === 0) { var b = document.getElementById ? document.getElementById(f) : null; if (b && b !== document.activeElement && b.focus) b.focus(); }
    }

    /* As large as the window allows. The type scales with the post, so measuring is the only way. */
    function fit() {
      var p = parts.fit, st = o.stage;
      if (!p || !(st.clientWidth > 0) || !(st.clientHeight > 0) || !p.style.setProperty) return;
      var lo = 120, hi = Math.min(st.clientWidth, 1100), i;
      for (i = 0; i < 12; i++) {
        var mid = (lo + hi) / 2;
        p.style.setProperty('--w', mid + 'px');
        if (p.offsetHeight <= st.clientHeight) lo = mid; else hi = mid;
      }
      p.style.setProperty('--w', Math.floor(lo) + 'px');
    }

    /* The window moved to another screen, or the page was zoomed: no event says so everywhere. */
    function watchScreen() {
      var want = pick.size === 'phone' && has();
      if (want && !watch) {
        watch = setInterval(function () {
          if (!m || checking || pick.size !== 'phone') return;
          var z = sizeNow();
          if (JSON.stringify([z.key, z.perMm]) !== seen) redraw();
        }, 700);
      } else if (!want && watch) { clearInterval(watch); watch = 0; }
    }

    api.draw = function (model) {
      if (!m || m.id !== model.id) { n = 0; opened = false; checking = false; held = null; halt(); if (video && video.pause) { try { video.pause(); } catch (e) { /* gone */ } } video = null; }
      m = model;
      if (n >= m.media.length) n = 0;
      redraw();
    };
    api.caption = function (text) { if (m) { m.caption = text; if (parts.words) fillWords(parts.words); } };
    api.key = function (e) {
      var t = e.target && e.target.tagName;
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(t || '') || !has() || e.altKey || e.ctrlKey || e.metaKey) return false;
      var d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (d && video) { if (video.duration > 0) video.currentTime = Math.min(video.duration, Math.max(0, video.currentTime + 5 * d)); return true; }
      if (d && m.media.length > 1) { go(n + d); return true; }
      if (e.key === ' ' && t !== 'BUTTON') { play(); return true; }
      return false;
    };
    api.current = function () { return has() ? m.media[n] : null; };
    api.fit = fit;
    api.tools = function () { if (m) drawTools(); };
    api.redraw = function () { if (pick.size === 'phone') redraw(); };
    api.stop = function () {
      halt();
      if (watch) { clearInterval(watch); watch = 0; }
      if (video && video.pause) { try { video.pause(); } catch (e) { /* gone */ } }
      video = null;
      held = null;
      m = null;
      o.stage.textContent = '';
    };
    return api;
  }

  window.MoxleyPostView = { create: create, ZONES: ZONES, zonesFor: zonesFor, zoneRects: zoneRects, phoneSize: phoneSize,
    fbGrid: fbGrid, fold: fold, foldLine: foldLine, PHONE: PHONE, CARD: CARD, LIMIT: LIMIT };
})();
