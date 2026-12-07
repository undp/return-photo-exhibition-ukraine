/* Veteran stories — scrollytelling behaviour (no dependencies). */
(function () {
  'use strict';

  var root = document.querySelector('.vs');
  if (!root || !('IntersectionObserver' in window)) return;
  root.classList.add('vs-js');

  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var sections = Array.prototype.slice.call(root.querySelectorAll('.vs-section'));
  var slideSteps = Array.prototype.slice.call(root.querySelectorAll('[data-slide]'));
  var dotsList = root.querySelector('.vs-dots');
  var cue = root.querySelector('.vs-scroll-cue');
  var outro = root.querySelector('.vs-outro');

  /* ---------- Lazy loading (fixed media is always "in view", so do it by section) ---------- */

  function loadImages(section) {
    if (section.dataset.loaded) return;
    section.dataset.loaded = '1';
    section.querySelectorAll('.vs-frame').forEach(function (frame) {
      var bg = frame.getAttribute('data-bg');
      var bgEl = frame.querySelector('.vs-frame__bg');
      if (bg && bgEl) bgEl.style.backgroundImage = 'url("' + bg + '")';
    });
    section.querySelectorAll('img').forEach(function (img) {
      if (img.dataset.srcset) img.srcset = img.dataset.srcset;
      if (img.dataset.src) img.src = img.dataset.src;
    });
  }

  root.querySelectorAll('.vs-frame__photo img').forEach(function (img) {
    function done() { img.classList.add('is-loaded'); }
    if (img.complete && img.naturalWidth) done();
    else img.addEventListener('load', done);
  });

  var lazyIO = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (e.isIntersecting) { loadImages(e.target); lazyIO.unobserve(e.target); }
    });
  }, { rootMargin: '150% 0px 150% 0px' });
  sections.forEach(function (s) { lazyIO.observe(s); });

  /* ---------- Cards fade/slide in ---------- */

  var cardIO = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      e.target.classList.toggle('is-visible', e.isIntersecting);
    });
  }, { rootMargin: '0px 0px -12% 0px', threshold: 0 }); // 0: a card taller than several screens must still show
  root.querySelectorAll('.vs-card').forEach(function (c) { cardIO.observe(c); });

  /* ---------- Animated switch between "photo fills the width" and "photo fits the screen" ---------- */

  // where the picture itself is drawn on screen (an <img> box with object-fit cover/contain
  // draws the picture bigger or smaller than the box)
  function pictureRect(img) {
    var r = img.getBoundingClientRect();
    var nw = img.naturalWidth, nh = img.naturalHeight;
    var cs = getComputedStyle(img);
    var fit = cs.objectFit;
    if (!nw || !nh || (fit !== 'cover' && fit !== 'contain')) return r;
    var k = fit === 'cover' ? Math.max(r.width / nw, r.height / nh) : Math.min(r.width / nw, r.height / nh);
    var w = nw * k, h = nh * k;
    var pos = cs.objectPosition.split(' ');
    function off(v, free) { return v.indexOf('%') > -1 ? free * parseFloat(v) / 100 : parseFloat(v) || 0; }
    return { left: r.left + off(pos[0] || '50%', r.width - w), top: r.top + off(pos[1] || '50%', r.height - h), width: w, height: h };
  }

  // the photo switch (and its animation) is for desktops with a mouse only; on phones and
  // tablets (any size or orientation) the photo stays as it is when a story opens
  var desktopMQ = window.matchMedia('(min-width: 900px) and (min-aspect-ratio: 1/1) and (hover: hover) and (pointer: fine)');

  // FLIP: measure each photo, apply the change, then animate the photo from where it was
  // to where it is now (move + uniform scale, so the picture never stretches)
  function morphPhotos(section, change) {
    var imgs = Array.prototype.filter.call(section.querySelectorAll('.vs-frame__photo img'), function (img) {
      return img.naturalWidth && img.getClientRects().length;
    });
    if (reduceMotion || !imgs.length || !imgs[0].animate) { change(); return; }
    var before = imgs.map(function (img) {
      img.getAnimations().forEach(function (a) { a.cancel(); });
      return pictureRect(img);
    });
    change();
    imgs.forEach(function (img, i) {
      var o = before[i], n = pictureRect(img), b = img.getBoundingClientRect();
      if (!n.width) return;
      var k = o.width / n.width;
      var holder = img.parentNode;
      var s = holder.offsetWidth ? holder.getBoundingClientRect().width / holder.offsetWidth : 1; // holder's own zoom
      var tx = (o.left - b.left - k * (n.left - b.left)) / s;
      var ty = (o.top - b.top - k * (n.top - b.top)) / s;
      img.animate([
        { transformOrigin: '0 0', transform: 'translate(' + tx + 'px,' + ty + 'px) scale(' + k + ')' },
        { transformOrigin: '0 0', transform: 'none' }
      ], { duration: 650, easing: 'cubic-bezier(.22,.7,.2,1)' });
    });
  }

  /* ---------- Collapsible stories: plain <p>s after the quote are hidden behind a button ---------- */

  root.querySelectorAll('.vs-card').forEach(function (card, n) {
    var quote = card.querySelector('.vs-quote');
    if (!quote) return;
    var paras = Array.prototype.filter.call(card.children, function (el) {
      return el.tagName === 'P' && !el.className &&
        (quote.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING);
    });
    if (!paras.length) return;

    var story = document.createElement('div');
    story.className = 'vs-story';
    story.id = 'vs-story-' + (n + 1);
    story.hidden = true;
    paras[0].parentNode.insertBefore(story, paras[0]);
    paras.forEach(function (p) { story.appendChild(p); });

    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'vs-story__toggle';
    btn.setAttribute('aria-expanded', 'false');
    btn.setAttribute('aria-controls', story.id);
    // label: from <main data-vs-read-label="…"> (e.g. the English page), Ukrainian by default
    btn.innerHTML = '<span></span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10l5 5 5-5z"/></svg>';
    btn.firstChild.textContent = root.getAttribute('data-vs-read-label') || 'Читати історію';
    story.parentNode.insertBefore(btn, story);

    // the player and this button sit side by side, as one row of pills
    var player = btn.previousElementSibling;
    if (player && player.matches('[data-vs-audio]')) {
      var actions = document.createElement('div');
      actions.className = 'vs-actions';
      player.parentNode.insertBefore(actions, player);
      actions.appendChild(player);
      actions.appendChild(btn);
    }

    var section = card.closest('.vs-section');

    function setOpen(open) {
      story.hidden = !open;
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      // the label stays the same (as in the design); the arrow flips and
      // aria-expanded tells screen readers whether it's open
      // desktop: while the story is open, show this slide's photo whole (fitted to the screen);
      // phones/tablets: no photo switch at all
      // (not for centred text: there's no free side to put the fitted photo on)
      var reading = open && desktopMQ.matches && !card.closest('.vs-step--center');
      if (!section || section.classList.contains('is-reading') === reading) return;
      if (desktopMQ.matches) {
        morphPhotos(section, function () { section.classList.toggle('is-reading', reading); });
      } else {
        section.classList.remove('is-reading');
      }
    }

    // once the card scrolls off screen, close the story (photo goes back to full width)
    new IntersectionObserver(function (entries) {
      if (entries[entries.length - 1].isIntersecting || story.hidden) return;
      // if the card is above the screen, collapsing pulls everything below it up:
      // measure that shift on an element below the card and scroll by it, so the view doesn't jump
      var below = section && section.nextElementSibling;
      var before = below ? below.getBoundingClientRect().top : 0;
      setOpen(false);
      if (below && card.getBoundingClientRect().bottom <= 0) {
        window.scrollBy(0, below.getBoundingClientRect().top - before);
      }
      onScroll();
    }).observe(card);

    btn.addEventListener('click', function () {
      var open = story.hidden;
      setOpen(open);
      // after collapsing a long story, keep the button on screen
      if (!open && btn.getBoundingClientRect().top < 0) {
        btn.scrollIntoView({ block: 'center', behavior: 'auto' });
      }
      onScroll();
    });
  });

  /* ---------- Frame switching inside a section (crossfade / slide up) ---------- */

  function setFrame(section, index) {
    var frames = section.querySelectorAll('.vs-frame');
    frames.forEach(function (f, i) {
      f.classList.toggle('is-active', i === index);
      f.classList.toggle('is-past', i < index);
    });
  }

  sections.forEach(function (s) { setFrame(s, 0); });

  var stepIO = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (!e.isIntersecting) return;
      var section = e.target.closest('.vs-section');
      setFrame(section, parseInt(e.target.getAttribute('data-frame') || '0', 10));
    });
  }, { rootMargin: '-50% 0px -50% 0px' }); // fires when a step crosses the middle of the screen
  root.querySelectorAll('.vs-step[data-frame]').forEach(function (s) { stepIO.observe(s); });

  /* ---------- Dots navigation ---------- */

  var dots = [];
  if (dotsList) {
    slideSteps.forEach(function (step, i) {
      var li = document.createElement('li');
      var btn = document.createElement('button');
      var n = String(i + 1).padStart(2, '0');
      var name = step.getAttribute('data-name') || '';
      btn.type = 'button';
      // "Історія 1: …" by default; <main data-vs-story-label="Story"> for another language
      btn.setAttribute('aria-label', (root.getAttribute('data-vs-story-label') || 'Історія') + ' ' + (i + 1) + (name ? ': ' + name : ''));
      btn.innerHTML = '<span>' + n + '</span>';
      btn.addEventListener('click', function () {
        // land on the free screen above the text: the photo first, text follows on scroll
        step.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
      });
      li.appendChild(btn);
      dotsList.appendChild(li);
      dots.push(btn);
    });
  }

  /* ---------- Gallery thumbnails: smooth scroll to the story (plain anchors without JS) ---------- */

  root.querySelectorAll('.vs-gallery__item').forEach(function (link) {
    link.addEventListener('click', function (e) {
      var target = document.getElementById(link.getAttribute('href').slice(1));
      if (!target) return;
      e.preventDefault();
      target.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
    });
  });

  /* ---------- "Нагору" button at the bottom right of each slide: back to the gallery ---------- */

  var gallery = document.getElementById('galereia');
  if (gallery) {
    sections.forEach(function (section) {
      var content = section.querySelector('.vs-content');
      if (!content) return;
      var wrap = document.createElement('div');
      wrap.className = 'vs-totop';
      wrap.innerHTML = '<a class="vs-totop__btn" href="#galereia">' +
        '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 14l5-5 5 5z"/></svg></a>';
      // texts: Ukrainian by default; <main data-vs-totop-label="…" data-vs-totop-title="…"> for another language
      wrap.firstChild.setAttribute('aria-label', root.getAttribute('data-vs-totop-label') || 'Нагору, до галереї історій');
      wrap.firstChild.setAttribute('title', root.getAttribute('data-vs-totop-title') || 'Нагору');
      wrap.firstChild.addEventListener('click', function (e) {
        e.preventDefault();
        gallery.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
      });
      content.appendChild(wrap);
    });
  }

  /* ---------- Intro audio player ---------- */

  // a speech-like row of bars (2px wide, every 4px, bottom-aligned), as an SVG data URL;
  // the same file always gets the same pattern (seeded by its name). Decorative only.
  function waveSVG(seedText) {
    var seed = 7;
    for (var i = 0; i < seedText.length; i++) seed = (seed * 31 + seedText.charCodeAt(i)) >>> 0;
    function rnd() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }
    var n = 42, h = 16, level = 0.5, rects = '';
    for (var b = 0; b < n; b++) {
      level = Math.max(0.08, Math.min(1, level * 0.45 + rnd() * 0.75)); // smoothed noise
      var bh = Math.max(1, Math.round(level * (h - 1)));
      rects += '<rect x="' + (b * 4) + '" y="' + (h - bh) + '" width="2" height="' + bh + '"/>';
    }
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + (n * 4 - 2) + ' ' + h +
      '" preserveAspectRatio="none">' + rects + '</svg>';
    return 'data:image/svg+xml,' + encodeURIComponent(svg);
  }

  // player texts: Ukrainian by default; another language sets them on <main>:
  //   data-vs-pause-label="Pause"  data-vs-resume-label="Resume"
  //   data-vs-speed-label="Playback speed: {speed}. Click to change"  ({speed} → "1.5×")
  var PAUSE = root.getAttribute('data-vs-pause-label') || 'Пауза';
  var RESUME = root.getAttribute('data-vs-resume-label') || 'Продовжити';
  var SPEED_LABEL = root.getAttribute('data-vs-speed-label');
  function speedLabel(r) {
    if (SPEED_LABEL) return SPEED_LABEL.replace('{speed}', String(r) + '×');
    return 'Швидкість відтворення: ' + String(r).replace('.', ',') + '×. Натисніть, щоб змінити';
  }

  root.querySelectorAll('[data-vs-audio]').forEach(function (player) {
    var audio = player.querySelector('audio');
    var btn = player.querySelector('.vs-audio__btn');
    var seek = player.querySelector('.vs-audio__seek');
    var time = player.querySelector('.vs-audio__time');
    var label = player.querySelector('.vs-audio__label');
    var seeking = false;
    var idleText = label ? label.textContent : btn.getAttribute('aria-label');
    var inline = player.classList.contains('vs-audio--inline'); // button only: no seek bar, time or speed

    // speed button: shows the current speed, each click steps 1× → 1.5× → 2× → 1×
    // (added here so every player gets it without extra markup)
    if (!inline) {
    var SPEEDS = [1, 1.5, 2];
    var rate = document.createElement('button');
    rate.type = 'button';
    rate.className = 'vs-audio__rate';
    var showRate = function (r) {
      rate.textContent = String(r) + '×';
      rate.setAttribute('aria-label', speedLabel(r));
      rate.classList.toggle('is-fast', r !== 1); // highlighted when faster than normal
    };
    showRate(1);
    rate.addEventListener('click', function () {
      var i = SPEEDS.indexOf(audio.playbackRate);
      var next = SPEEDS[(i + 1) % SPEEDS.length]; // an unknown rate (i = -1) goes back to 1×
      audio.playbackRate = next;
      audio.defaultPlaybackRate = next; // keeps the speed after the audio ends or is reloaded
      showRate(next);
    });
    player.appendChild(rate);
    }

    // card players: [play] [label  1.5x]
    //                      [waveform  time]
    // the waveform is a picture of bars (a mask), filled up to the playback position;
    // the real seek slider sits invisibly on top of it, so dragging/keys still work
    if (!inline && seek && label) {
      var top = document.createElement('div');
      top.className = 'vs-audio__top';
      label.parentNode.insertBefore(top, label);
      top.appendChild(label);
      top.appendChild(rate);
      var track = document.createElement('div');
      track.className = 'vs-audio__track';
      seek.parentNode.insertBefore(track, seek);
      var wave = document.createElement('div');
      wave.className = 'vs-audio__wave';
      wave.setAttribute('aria-hidden', 'true');
      var mask = 'url("' + waveSVG(audio.getAttribute('src') || '') + '")';
      wave.style.setProperty('-webkit-mask-image', mask);
      wave.style.setProperty('mask-image', mask);
      track.appendChild(wave);
      track.appendChild(seek);
      track.appendChild(time);
      // before the metadata loads, show just the duration from the markup ("0:00 / 1:20" → "1:20")
      var parts = time.textContent.split('/');
      time.textContent = parts[parts.length - 1].trim();
    }

    function fmt(t) {
      t = Math.max(0, Math.floor(t || 0));
      return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0');
    }
    function render() {
      var d = audio.duration || 0;
      var p = d ? (audio.currentTime / d) * 100 : 0;
      if (!seek) { player.style.setProperty('--vs-audio-p', p + '%'); return; } // the inline button's progress ring
      if (seeking) return;
      seek.value = p;
      player.style.setProperty('--vs-audio-p', p + '%'); // fills the waveform
      // like a voice message: the length until it starts, then the position
      time.textContent = audio.currentTime > 0 ? fmt(audio.currentTime) : fmt(d);
    }
    function setState(playing) {
      player.classList.toggle('is-playing', playing);
      var text = playing ? PAUSE : (audio.currentTime > 0 && !audio.ended ? RESUME : idleText);
      btn.setAttribute('aria-label', text);
      if (label) label.textContent = text;
    }

    btn.addEventListener('click', function () {
      if (audio.paused) audio.play(); else audio.pause();
    });
    if (seek) seek.addEventListener('input', function () {
      seeking = true;
      player.style.setProperty('--vs-audio-p', seek.value + '%');
      if (audio.duration) time.textContent = fmt(audio.duration * seek.value / 100);
    });
    if (seek) seek.addEventListener('change', function () {
      if (audio.duration) audio.currentTime = audio.duration * seek.value / 100;
      seeking = false;
    });
    audio.addEventListener('timeupdate', render);
    audio.addEventListener('loadedmetadata', render);
    audio.addEventListener('play', function () { setState(true); });
    audio.addEventListener('pause', function () { setState(false); });
    audio.addEventListener('ended', function () { audio.currentTime = 0; setState(false); render(); });
  });

  // Only one voice at a time: starting any audio or video pauses the others.
  // ('play' doesn't bubble, so listen in the capture phase.)
  // The silent background video (data-vs-ambient) is not a "voice": it neither
  // pauses others nor gets paused by them.
  root.addEventListener('play', function (e) {
    if (e.target.hasAttribute('data-vs-ambient')) return;
    root.querySelectorAll('audio, video').forEach(function (other) {
      if (other !== e.target && !other.paused && !other.hasAttribute('data-vs-ambient')) other.pause();
    });
  }, true);

  /* ---------- Silent background video(s): play only while on screen ----------
     (plays even with reduced motion on: many Windows PCs report it because
     "Animation effects" is off, and the background would never be seen) */

  root.querySelectorAll('video[data-vs-ambient]').forEach(function (v) {
    v.muted = true;
    new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { var p = v.play(); if (p && p.catch) p.catch(function () {}); }
        else v.pause();
      });
    }).observe(v.parentNode);
  });

  /* ---------- Scroll-linked work (one rAF per frame) ---------- */

  var ticking = false;
  var current = -1;

  // the intro's first screen fills what is left under the site's fixed header
  var intro = root.querySelector('.vs-intro');
  function measureIntro() {
    if (!intro) return;
    var top = intro.getBoundingClientRect().top + window.scrollY;
    root.style.setProperty('--vs-intro-top', Math.max(0, Math.min(top, window.innerHeight * 0.4)) + 'px');
  }
  measureIntro();

  /* Positions are measured once and cached (geo); a scroll frame is then plain arithmetic
     on scrollY — no layout reads. Re-measured only when the layout changes: resize, a
     story opened/closed, fonts/images settling (ResizeObserver on the whole block).
     CSS variables are written only on the elements that use them (the photos, the
     progress bar), and only when the value actually changes. */
  var progressBar = root.querySelector('.vs-progress span');
  var layoutMQ = window.matchMedia('(min-width: 900px) and (min-aspect-ratio: 1/1)'); // desktop pan vs mobile zoom
  var geo = null;
  var last = { progress: '', inStory: null, cue: null };

  function measure() {
    var y = window.scrollY;
    var top = function (el) { return el.getBoundingClientRect().top + y; };
    geo = {
      vh: window.innerHeight,
      storyTop: top(sections[0]),
      storyEnd: outro ? top(outro) : sections[sections.length - 1].getBoundingClientRect().bottom + y,
      secs: sections.map(function (s) {
        var r = s.getBoundingClientRect();
        return { top: r.top + y, h: r.height, photos: s.querySelectorAll('.vs-frame__photo'), val: '' };
      }),
      steps: slideSteps.map(top)
    };
  }
  function invalidate() { geo = null; onScroll(); }

  function update() {
    ticking = false;
    if (!geo) measure();
    var y = window.scrollY, vh = geo.vh;
    var desktop = layoutMQ.matches;

    // photos of the sections on/near the screen: desktop pan (--vs-q) or mobile push-in zoom (--vs-p)
    geo.secs.forEach(function (sec) {
      var t = sec.top - y; // the section's top relative to the screen
      if (t + sec.h < -vh || t > vh * 2) return;
      var name, v;
      if (desktop) { // 0 when the section reaches the top of the screen → 1 when its end reaches the bottom
        name = '--vs-q'; v = -t / Math.max(1, sec.h - vh);
      } else {        // from entering to leaving the screen
        if (reduceMotion) return;
        name = '--vs-p'; v = (vh - t) / (sec.h + vh);
      }
      v = Math.max(0, Math.min(1, v)).toFixed(4);
      if (v === sec.val) return;
      sec.val = v;
      for (var i = 0; i < sec.photos.length; i++) sec.photos[i].style.setProperty(name, v);
    });

    // overall progress bar
    var total = Math.max(1, geo.storyEnd - geo.storyTop - vh);
    var prog = Math.max(0, Math.min(1, (y - geo.storyTop) / total)).toFixed(4);
    if (prog !== last.progress && progressBar) { last.progress = prog; progressBar.style.setProperty('--vs-progress', prog); }

    // which slide is current (its text has passed 60% of the screen height)
    var idx = -1;
    for (var i = 0; i < geo.steps.length; i++) {
      if (geo.steps[i] - y < vh * 0.6) idx = i; else break;
    }
    if (idx !== current) {
      current = idx;
      dots.forEach(function (d, j) { d.setAttribute('aria-current', j === idx ? 'true' : 'false'); });
    }

    var inStory = y > geo.storyTop + vh * 0.5 && y + vh * 0.5 < geo.storyEnd;
    if (inStory !== last.inStory) { last.inStory = inStory; root.classList.toggle('is-in-story', inStory); }
    var cueHidden = y > 40;
    if (cue && cueHidden !== last.cue) { last.cue = cueHidden; cue.style.opacity = cueHidden ? '0' : ''; }
  }

  function onScroll() {
    if (!ticking) { ticking = true; requestAnimationFrame(update); }
  }

  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', function () { measureIntro(); invalidate(); });
  // the block's size changes when a story opens/closes, fonts load, etc. → positions moved
  if ('ResizeObserver' in window) new ResizeObserver(invalidate).observe(root);
  window.addEventListener('load', invalidate);
  // switching between desktop pan and mobile zoom: start the new variable fresh
  if (layoutMQ.addEventListener) layoutMQ.addEventListener('change', function () {
    sections.forEach(function (s) {
      s.querySelectorAll('.vs-frame__photo').forEach(function (f) { f.style.removeProperty('--vs-p'); f.style.removeProperty('--vs-q'); });
    });
    invalidate();
  });
  update();
})();
