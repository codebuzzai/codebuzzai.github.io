/*
 * CodeBuzz AI Internship Program: certificate template
 * ------------------------------------------------------
 * One renderer draws the certificate on a <canvas>, so the on-screen preview,
 * the PNG and the PDF are always the same picture.
 *
 *   CBCertificate.draw(canvas, data, widthPx)  → Promise (resolves when drawn)
 *   CBCertificate.downloadPdf(data)            → Promise (saves an A4 landscape PDF)
 *   CBCertificate.downloadPng(data)            → Promise
 *
 * data = { fullName, college, from, to, certificateId, issuedOn, sample }
 * Design v2 (Dec 2026): blue frame with corner swooshes, laurels, "Key Areas Covered" bar,
 * icons and a "Scan to Verify" QR code (assets/qrcode.js, loaded before this file).
 *        (dates are 'YYYY-MM-DD'; sample:true stamps a SAMPLE watermark)
 *
 * Wording, signatory and the verify link come from CB_INTERNSHIP.certificate in config.js.
 */
(function () {
  var W = 1123, H = 794;                      // A4 landscape at 96 dpi: every measurement below is in these units
  var BADGE = '#36BEF7', INK = '#1D1D1F', GREY = '#6E6E73', FAINT = '#A1A1A6', LINE = '#E5E5EA';
  var SANS = '"DM Sans", "Helvetica Neue", Helvetica, Arial, sans-serif';
  var MONO = '"JetBrains Mono", ui-monospace, Menlo, Consolas, monospace';

  function cfg() {
    var c = (window.CB_INTERNSHIP || {}).certificate || {};
    return {
      program: c.program || 'CodeBuzz AI Internship Program',
      description: c.description || 'A two-week virtual internship with structured technical learning and the successful completion of a hands-on project.',
      keyAreas: (c.keyAreas && c.keyAreas.length) ? c.keyAreas : ['Programming Fundamentals', 'System Design', 'AI Fundamentals', 'Hands-on Project'],
      signatoryName: c.signatoryName || '',
      signatoryTitle: c.signatoryTitle || 'CodeBuzz.ai',
      signatureImage: c.signatureImage || '',
      verifyUrl: c.verifyUrl || 'codebuzz.ai/internship/verify'
    };
  }

  // '2026-11-16' → '16 November 2026' (or '16 Nov 2026' when short)
  function longDate(s, short) {
    if (!s) return '';
    var p = String(s).slice(0, 10).split('-');
    var d = new Date(+p[0], +p[1] - 1, +p[2]);
    return isNaN(d) ? '' : d.getDate() + ' ' + (short ? ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] : ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'])[d.getMonth()] + ' ' + d.getFullYear();
  }

  function loadImage(src) {
    return new Promise(function (resolve) {
      if (!src) return resolve(null);
      var img = new Image();
      img.onload = function () { resolve(img); };
      img.onerror = function () { resolve(null); };
      img.src = src;
    });
  }
  function loadFonts() {
    if (!document.fonts || !document.fonts.load) return Promise.resolve();
    var want = ['400 20px "DM Sans"', '500 20px "DM Sans"', '600 20px "DM Sans"', '700 20px "DM Sans"', '500 20px "JetBrains Mono"', '700 20px "Lora"'];
    var all = Promise.all(want.map(function (f) { return document.fonts.load(f).catch(function () {}); }));
    // Never wait more than 3s for web fonts: the fallback fonts still give a clean certificate
    return Promise.race([all, new Promise(function (r) { setTimeout(r, 3000); })]);
  }

  // Text with letter-spacing (drawn glyph by glyph so it works in every browser)
  function tracked(ctx, text, x, y, spacing, align) {
    var chars = String(text).split(''), width = 0;
    chars.forEach(function (ch) { width += ctx.measureText(ch).width + spacing; });
    width -= spacing;
    var cx = align === 'center' ? x - width / 2 : align === 'right' ? x - width : x;
    ctx.textAlign = 'left';
    chars.forEach(function (ch) { ctx.fillText(ch, cx, y); cx += ctx.measureText(ch).width + spacing; });
    return width;
  }
  function wrap(ctx, text, maxWidth) {
    var words = String(text).split(/\s+/), lines = [], line = '';
    words.forEach(function (w) {
      var t = line ? line + ' ' + w : w;
      if (line && ctx.measureText(t).width > maxWidth) { lines.push(line); line = w; } else line = t;
    });
    if (line) lines.push(line);
    return lines;
  }
  // Largest font size (from `size` down to `min`) at which the text fits in maxWidth
  function fit(ctx, text, weight, size, min, maxWidth) {
    for (var s = size; s > min; s -= 1) {
      ctx.font = weight + ' ' + s + 'px ' + SANS;
      if (ctx.measureText(text).width <= maxWidth) return s;
    }
    ctx.font = weight + ' ' + min + 'px ' + SANS;
    return min;
  }

  // ---------- Drawing helpers for the v2 design ----------
  var BLUE = '#1A5CE6', NAVY = '#0B1533', TEXT = '#1F2430', SUB = '#3A4150', LEAF = '#7A8796';
  var SERIF = '"Lora", Georgia, "Times New Roman", serif';

  function rr(ctx, x, y, w, h, r) {             // rounded-rectangle path
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function badge(ctx, x, y, s) {                // the CodeBuzz "CB" mark (same as the favicon)
    ctx.fillStyle = BADGE;
    rr(ctx, x, y, s, s, s * 0.24); ctx.fill();
    ctx.fillStyle = NAVY;
    ctx.font = '600 ' + (s * 0.44) + 'px ' + SANS;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('CB', x + s / 2, y + s / 2 + s * 0.03);
    ctx.textBaseline = 'alphabetic';
  }
  function wordmark(ctx, x, y, size, align) {   // "CodeBuzz" + blue ".ai"; returns its width
    ctx.font = '700 ' + size + 'px ' + SANS;
    var w1 = ctx.measureText('CodeBuzz').width, w2 = ctx.measureText('.ai').width, w = w1 + w2;
    var sx = align === 'center' ? x - w / 2 : x;
    ctx.textAlign = 'left';
    ctx.fillStyle = NAVY; ctx.fillText('CodeBuzz', sx, y);
    ctx.fillStyle = BLUE; ctx.fillText('.ai', sx + w1, y);
    return w;
  }
  function laurel(ctx, x, y, dir) {             // a small olive branch; dir = -1 (left) or 1 (right)
    ctx.save();
    ctx.translate(x, y); ctx.scale(dir, 1); ctx.rotate(-0.32);          // lean outwards like a wreath
    ctx.strokeStyle = LEAF; ctx.fillStyle = LEAF; ctx.lineWidth = 2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, 26); ctx.quadraticCurveTo(-30, 10, -22, -34); ctx.stroke();
    for (var i = 0; i < 6; i++) {
      var t = i / 5, px = -30 * 2 * t * (1 - t) - 22 * t * t, py = 26 * (1 - t) * (1 - t) + 10 * 2 * t * (1 - t) - 34 * t * t;
      [-1, 1].forEach(function (side) {
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate((side < 0 ? -1.15 : 0.35) + t * 0.5);
        ctx.beginPath(); ctx.ellipse(0, -7, 3.4, 8, 0, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      });
    }
    ctx.restore();
  }
  function icon(ctx, kind, x, y, s) {           // simple line icons, centred on (x, y), size s
    ctx.save();
    ctx.translate(x, y); ctx.scale(s / 32, s / 32);
    ctx.strokeStyle = BLUE; ctx.fillStyle = BLUE; ctx.lineWidth = 2.4; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    if (kind === 'calendar') {
      rr(ctx, -14, -11, 28, 25, 4); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-14, -3); ctx.lineTo(14, -3); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-7, -15); ctx.lineTo(-7, -8); ctx.moveTo(7, -15); ctx.lineTo(7, -8); ctx.stroke();
    } else if (kind === 'award') {
      ctx.beginPath(); ctx.moveTo(-6, 6); ctx.lineTo(-10, 16); ctx.lineTo(-5, 14); ctx.lineTo(-2, 18); ctx.lineTo(0, 9);
      ctx.moveTo(6, 6); ctx.lineTo(10, 16); ctx.lineTo(5, 14); ctx.lineTo(2, 18); ctx.lineTo(0, 9); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, -4, 11, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath();                                    // star
      for (var i = 0; i < 10; i++) {
        var a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 2.6 : 6;
        ctx[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, -4 + Math.sin(a) * r);
      }
      ctx.closePath(); ctx.fill();
    } else if (kind === 'building') {
      ctx.beginPath(); ctx.rect(-12, -14, 15, 29); ctx.rect(3, -4, 10, 19); ctx.stroke();
      [-8, -2].forEach(function (cx) { [-8, -1, 6].forEach(function (cy) { ctx.fillRect(cx - 1.6, cy - 1.6, 3.2, 3.2); }); });
      ctx.fillRect(6.4, 2, 3.2, 3.2); ctx.fillRect(6.4, 8, 3.2, 3.2);
    } else if (kind === 'shield') {
      ctx.beginPath(); ctx.moveTo(0, -15); ctx.lineTo(12, -10); ctx.lineTo(12, 0);
      ctx.quadraticCurveTo(12, 11, 0, 16); ctx.quadraticCurveTo(-12, 11, -12, 0); ctx.lineTo(-12, -10); ctx.closePath(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-5.5, 0.5); ctx.lineTo(-1.5, 4.5); ctx.lineTo(6, -4); ctx.stroke();
    } else if (kind === 'laptop') {
      rr(ctx, -12, -12, 24, 17, 2.5); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-16, 10); ctx.lineTo(16, 10); ctx.stroke();
      ctx.lineWidth = 2; ctx.beginPath();
      ctx.moveTo(-4, -7); ctx.lineTo(-7.5, -3.5); ctx.lineTo(-4, 0);
      ctx.moveTo(4, -7); ctx.lineTo(7.5, -3.5); ctx.lineTo(4, 0);
      ctx.moveTo(1.5, -8); ctx.lineTo(-1.5, 1); ctx.stroke();
    }
    ctx.restore();
  }
  function waves(ctx) {                          // soft blue swooshes in the top-left and bottom-right corners
    function corner() {
      var g1 = ctx.createLinearGradient(0, 0, 330, 330);
      g1.addColorStop(0, 'rgba(120,196,250,.55)'); g1.addColorStop(1, 'rgba(214,238,255,0)');
      ctx.fillStyle = g1;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(360, 0);
      ctx.bezierCurveTo(230, 30, 90, 120, 0, 380); ctx.closePath(); ctx.fill();
      var g2 = ctx.createLinearGradient(0, 0, 220, 220);
      g2.addColorStop(0, 'rgba(26,120,230,.75)'); g2.addColorStop(1, 'rgba(70,170,245,.15)');
      ctx.fillStyle = g2;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(205, 0);
      ctx.bezierCurveTo(120, 22, 46, 80, 0, 215); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(258, 0); ctx.bezierCurveTo(160, 26, 64, 98, 0, 290); ctx.stroke();
    }
    ctx.save(); corner(); ctx.restore();
    ctx.save(); ctx.translate(W, H); ctx.rotate(Math.PI); corner(); ctx.restore();
  }
  function qr(ctx, text, x, y, size) {           // QR code with the CB badge in the middle (error correction H)
    if (!window.CBQR) return false;
    var m;
    try { m = window.CBQR.matrix(text, 'H'); } catch (e) { return false; }
    var n = m.length, quiet = 2, cell = size / (n + quiet * 2);
    ctx.fillStyle = '#FFFFFF'; ctx.fillRect(x, y, size, size);
    ctx.fillStyle = NAVY;
    for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) {
      if (m[r][c]) ctx.fillRect(x + (c + quiet) * cell, y + (r + quiet) * cell, cell + 0.35, cell + 0.35);
    }
    var bs = size * 0.22, bx = x + size / 2 - bs / 2, by = y + size / 2 - bs / 2;
    ctx.fillStyle = '#FFFFFF'; rr(ctx, bx - 2, by - 2, bs + 4, bs + 4, bs * 0.28); ctx.fill();
    badge(ctx, bx, by, bs);
    return true;
  }

  function paint(ctx, d, assets) {
    var c = cfg(), cx = W / 2, y;
    var verifyLink = 'https://' + c.verifyUrl.replace(/^https?:\/\//, '').replace(/\/verify$/, '/verify.html') +
      (d.certificateId ? '?id=' + encodeURIComponent(d.certificateId) : '');

    // Paper, corner swooshes, blue frame
    ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, W, H);
    ctx.save(); rr(ctx, 14, 14, W - 28, H - 28, 22); ctx.clip(); waves(ctx); ctx.restore();
    var fg = ctx.createLinearGradient(0, 0, W, H);
    fg.addColorStop(0, '#1E88F0'); fg.addColorStop(1, '#1550C8');
    ctx.strokeStyle = fg; ctx.lineWidth = 5;
    rr(ctx, 14, 14, W - 28, H - 28, 22); ctx.stroke();

    // Logo: badge + wordmark, centred together
    ctx.font = '700 44px ' + SANS;
    var bs = 66, gap = 16, wm = ctx.measureText('CodeBuzz.ai').width, lx = cx - (bs + gap + wm) / 2;
    badge(ctx, lx, 46, bs);
    wordmark(ctx, lx + bs + gap, 94, 44, 'left');

    // Title between laurels
    ctx.fillStyle = NAVY;
    ctx.font = '700 21px ' + SANS;
    var tw = tracked(ctx, 'CERTIFICATE OF INTERNSHIP COMPLETION', cx, 172, 2.8, 'center');
    laurel(ctx, cx - tw / 2 - 48, 166, -1);
    laurel(ctx, cx + tw / 2 + 48, 166, 1);

    ctx.fillStyle = TEXT; ctx.textAlign = 'center';
    ctx.font = '400 17px ' + SANS;
    ctx.fillText('This is to certify that', cx, 214);

    // Name
    var name = d.fullName || '';
    ctx.fillStyle = NAVY;
    for (var fs = 50; fs > 28; fs -= 1) { ctx.font = '700 ' + fs + 'px ' + SERIF; if (ctx.measureText(name).width <= W - 240) break; }
    ctx.textAlign = 'center';
    ctx.fillText(name, cx, 276);

    // College
    y = 312;
    if (d.college) {
      ctx.fillStyle = TEXT;
      fit(ctx, d.college, 400, 19, 12, W - 300);
      ctx.fillText(d.college, cx, y);
      y += 40;
    } else y += 8;

    // Statement + program + description
    ctx.fillStyle = TEXT; ctx.font = '400 18px ' + SANS;
    ctx.fillText('has successfully completed the', cx, y);
    y += 44;
    ctx.fillStyle = BLUE;
    fit(ctx, c.program, 700, 33, 22, W - 220);
    ctx.fillText(c.program, cx, y);
    y += 32;
    ctx.fillStyle = TEXT; ctx.font = '400 16.5px ' + SANS;
    wrap(ctx, c.description, 690).slice(0, 2).forEach(function (line) { ctx.fillText(line, cx, y); y += 24; });

    // Key areas bar
    var px = 112, pw = W - 224, ph = 44, py = Math.max(y + 2, 494);
    var pg = ctx.createLinearGradient(px, 0, px + pw, 0);
    pg.addColorStop(0, '#DCEEFE'); pg.addColorStop(0.5, '#EAF5FF'); pg.addColorStop(1, '#DCEEFE');
    ctx.fillStyle = pg; rr(ctx, px, py, pw, ph, ph / 2); ctx.fill();
    var items = c.keyAreas, label = 'Key Areas Covered', midY = py + ph / 2 + 5.5;
    ctx.font = '700 15.5px ' + SANS; var lw = ctx.measureText(label).width;
    ctx.font = '400 15.5px ' + SANS;
    var iw = items.map(function (t) { return ctx.measureText(t).width; });
    var content = 30 + 10 + lw + iw.reduce(function (a, b) { return a + b; }, 0);
    var slots = items.length, space = (pw - 48 - content) / slots;     // even gaps, a divider in the middle of each
    var xx = px + 24;
    icon(ctx, 'laptop', xx + 15, py + ph / 2, 30); xx += 40;
    ctx.textAlign = 'left'; ctx.fillStyle = BLUE; ctx.font = '700 15.5px ' + SANS; ctx.fillText(label, xx, midY); xx += lw;
    items.forEach(function (t, i) {
      ctx.strokeStyle = '#5B6475'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(xx + space / 2, py + 12); ctx.lineTo(xx + space / 2, py + ph - 12); ctx.stroke();
      xx += space;
      ctx.fillStyle = TEXT; ctx.font = '400 15.5px ' + SANS; ctx.fillText(t, xx, midY); xx += iw[i];
    });

    // Details: period · certificate ID · issued on
    var rowY = py + ph + 56, left = 100, right = W - 100, colW = (right - left) / 3;
    var cols = [
      ['calendar', 'INTERNSHIP PERIOD', longDate(d.from, true) + ' – ' + longDate(d.to, true)],
      ['award', 'CERTIFICATE ID', d.certificateId || ''],
      ['calendar', 'ISSUED ON', longDate(d.issuedOn)]
    ];
    cols.forEach(function (col, i) {
      var x0 = left + colW * i, inner = colW - 40;
      ctx.font = '700 19px ' + SANS;
      var vw = Math.min(ctx.measureText(col[2]).width, inner - 46);
      ctx.font = '600 11.5px ' + SANS;
      var block = 46 + Math.max(vw, ctx.measureText(col[1]).width + col[1].length * 2.4);
      var bx = x0 + (colW - block) / 2;
      icon(ctx, col[0], bx + 17, rowY + 6, 34);
      ctx.fillStyle = SUB; ctx.font = '600 11.5px ' + SANS;
      tracked(ctx, col[1], bx + 46, rowY - 6, 2.4, 'left');
      ctx.fillStyle = NAVY;
      for (var f = 19; f > 11; f -= 0.5) { ctx.font = '700 ' + f + 'px ' + SANS; if (ctx.measureText(col[2]).width <= inner - 46) break; }
      ctx.textAlign = 'left'; ctx.fillText(col[2], bx + 46, rowY + 22);
      if (i) {
        ctx.strokeStyle = '#9AA3B2'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(x0 + .5, rowY - 22); ctx.lineTo(x0 + .5, rowY + 30); ctx.stroke();
      }
    });

    // Rule
    var ruleY = rowY + 58;
    ctx.strokeStyle = '#B8C0CC'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(left, ruleY + .5); ctx.lineTo(right, ruleY + .5); ctx.stroke();

    // Footer: issued by · verify link · QR
    var fy = ruleY + 40, qs = 86, qx = right - qs - 6, qy = ruleY + 10;
    var hasQr = qr(ctx, verifyLink, qx, qy, qs);
    var fRight = hasQr ? qx - 30 : right, fW = fRight - left;
    // Issued by (left third)
    icon(ctx, 'building', left + 18, fy + 2, 38);
    if (c.signatoryName) {
      ctx.textAlign = 'left'; ctx.fillStyle = NAVY; ctx.font = '700 17px ' + SANS; ctx.fillText(c.signatoryName, left + 46, fy - 4);
      ctx.fillStyle = SUB; ctx.font = '400 14px ' + SANS; ctx.fillText(c.signatoryTitle, left + 46, fy + 16);
    } else {
      ctx.textAlign = 'left'; ctx.fillStyle = TEXT; ctx.font = '400 15px ' + SANS; ctx.fillText('Issued by', left + 46, fy - 6);
      if (c.signatoryTitle === 'CodeBuzz.ai') wordmark(ctx, left + 46, fy + 18, 21, 'left');
      else { ctx.fillStyle = NAVY; ctx.font = '700 21px ' + SANS; ctx.fillText(c.signatoryTitle, left + 46, fy + 18); }
    }
    // divider
    var dv = left + fW * 0.36;
    ctx.strokeStyle = '#9AA3B2'; ctx.beginPath(); ctx.moveTo(dv + .5, fy - 26); ctx.lineTo(dv + .5, fy + 30); ctx.stroke();
    // Verify
    var vx = dv + 34;
    icon(ctx, 'shield', vx + 14, fy + 2, 36);
    ctx.textAlign = 'left'; ctx.fillStyle = TEXT; ctx.font = '400 15px ' + SANS; ctx.fillText('Verify this certificate at', vx + 42, fy - 6);
    ctx.fillStyle = BLUE; ctx.font = '700 17px ' + SANS; ctx.fillText(c.verifyUrl, vx + 42, fy + 18);
    if (hasQr) {
      ctx.beginPath(); ctx.moveTo(qx - 22.5, fy - 26); ctx.lineTo(qx - 22.5, fy + 30); ctx.stroke();
      ctx.fillStyle = TEXT; ctx.font = '500 12.5px ' + SANS; ctx.textAlign = 'center';
      ctx.fillText('Scan to Verify', qx + qs / 2, qy + qs + 15);
    }

    if (d.sample) {
      ctx.save();
      ctx.translate(cx, H / 2); ctx.rotate(-Math.PI / 7);
      ctx.fillStyle = 'rgba(29,29,31,.055)';
      ctx.font = '700 170px ' + SANS;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('SAMPLE', 0, 0);
      ctx.restore();
    }
  }

  function draw(canvas, data, widthPx) {
    var c = cfg();
    return Promise.all([loadFonts(), loadImage(c.signatureImage)]).then(function (r) {
      var px = Math.round(widthPx || W * 2), scale = px / W;
      canvas.width = px; canvas.height = Math.round(H * scale);
      var ctx = canvas.getContext('2d');
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      paint(ctx, data || {}, { signature: r[1] });
      return canvas;
    });
  }

  // ---------- Downloads ----------
  function fileName(d, ext) {
    var who = String(d.fullName || 'certificate').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    return 'CodeBuzz-Internship-Certificate-' + who + '.' + ext;
  }
  function save(blob, name) {
    var a = document.createElement('a'), url = URL.createObjectURL(blob);
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }
  function bytes(dataUrl) {
    var bin = atob(dataUrl.split(',')[1]), out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  function ascii(s) {
    var out = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) out[i] = s.charCodeAt(i) & 255;
    return out;
  }
  // A one-page A4 landscape PDF that holds the certificate as a full-page JPEG (300 dpi)
  function pdfFromJpeg(jpeg, pxW, pxH, title) {
    var PW = 841.89, PH = 595.28, parts = [], offsets = [], pos = 0;
    function push(chunk) { var b = typeof chunk === 'string' ? ascii(chunk) : chunk; parts.push(b); pos += b.length; }
    function obj(n, body) { offsets[n] = pos; push(n + ' 0 obj\n'); body(); push('\nendobj\n'); }
    var content = 'q ' + PW + ' 0 0 ' + PH + ' 0 0 cm /Im0 Do Q';
    var safeTitle = String(title).replace(/[^\x20-\x7E]/g, '').replace(/[\\()]/g, '');
    push('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
    obj(1, function () { push('<< /Type /Catalog /Pages 2 0 R >>'); });
    obj(2, function () { push('<< /Type /Pages /Kids [3 0 R] /Count 1 >>'); });
    obj(3, function () { push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + PW + ' ' + PH + '] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>'); });
    obj(4, function () {
      push('<< /Type /XObject /Subtype /Image /Width ' + pxW + ' /Height ' + pxH + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + jpeg.length + ' >>\nstream\n');
      push(jpeg); push('\nendstream');
    });
    obj(5, function () { push('<< /Length ' + content.length + ' >>\nstream\n' + content + '\nendstream'); });
    obj(6, function () { push('<< /Title (' + safeTitle + ') /Author (CodeBuzz.ai) /Creator (CodeBuzz AI Internship Program) >>'); });
    var xref = pos;
    push('xref\n0 7\n0000000000 65535 f \n');
    for (var i = 1; i <= 6; i++) push(('0000000000' + offsets[i]).slice(-10) + ' 00000 n \n');
    push('trailer\n<< /Size 7 /Root 1 0 R /Info 6 0 R >>\nstartxref\n' + xref + '\n%%EOF\n');
    return new Blob(parts, { type: 'application/pdf' });
  }

  function downloadPdf(data) {
    return draw(document.createElement('canvas'), data, 3508).then(function (cv) {
      var jpeg = bytes(cv.toDataURL('image/jpeg', 0.93));
      save(pdfFromJpeg(jpeg, cv.width, cv.height, 'Internship Certificate - ' + (data.fullName || '')), fileName(data, 'pdf'));
    });
  }
  function downloadPng(data) {
    return draw(document.createElement('canvas'), data, 2400).then(function (cv) {
      return new Promise(function (resolve) {
        cv.toBlob(function (blob) { save(blob, fileName(data, 'png')); resolve(); }, 'image/png');
      });
    });
  }

  window.CBCertificate = { draw: draw, downloadPdf: downloadPdf, downloadPng: downloadPng, longDate: longDate, WIDTH: W, HEIGHT: H };
})();
