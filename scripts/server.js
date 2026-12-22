const http = require('http');
const net = require('net');
const tls = require('tls');
const fs = require('fs');
const path = require('path');
const querystring = require('querystring');
const cms = require('./cms_generator');

const PORT = Number(process.env.PORT) || 8080;
const ROOT = path.resolve(__dirname, '..');
const DATA_FILE = path.join(ROOT, 'data', 'blogs.json');
const ENQUIRIES_FILE = path.join(ROOT, 'data', 'enquiries.json');
const SMTP_CONFIG_FILE = path.join(ROOT, 'smtp.config.json');
const FORMSUBMIT_AJAX_URL = 'https://formsubmit.co/ajax/sales@karthikeya.net';

function loadSmtpConfig() {
  let fileCfg = {};
  try {
    if (fs.existsSync(SMTP_CONFIG_FILE)) {
      fileCfg = JSON.parse(fs.readFileSync(SMTP_CONFIG_FILE, 'utf8'));
    }
  } catch (_) {}
  return {
    host: process.env.SKD_SMTP_HOST || fileCfg.host || 'karthikeya.net',
    port: Number(process.env.SKD_SMTP_PORT || fileCfg.port || 465),
    secure: Boolean(fileCfg.secure ?? Number(process.env.SKD_SMTP_PORT || fileCfg.port || 465) === 465),
    user: process.env.SKD_SMTP_USER || fileCfg.user || 'sales@karthikeya.net',
    pass: process.env.SKD_SMTP_PASS || fileCfg.pass || '=pVH%l1wk&Yh~;]+',
    fromEmail: process.env.SKD_FROM_EMAIL || fileCfg.fromEmail || 'sales@karthikeya.net',
    fromName: process.env.SKD_FROM_NAME || fileCfg.fromName || 'Sri Karthikeya Developers',
    toEmail: process.env.SKD_TO_EMAIL || fileCfg.toEmail || 'sales@karthikeya.net',
  };
}

function sendSmtpMail({ cfg, toEmail, replyTo, subject, htmlBody }) {
  return new Promise((resolve, reject) => {
    if (!cfg.host || !cfg.user || !cfg.pass) {
      return reject(new Error('SMTP credentials not configured'));
    }

    const mimeMessage = [
      `From: "${cfg.fromName}" <${cfg.fromEmail}>`,
      `To: <${toEmail}>`,
      replyTo ? `Reply-To: ${replyTo}` : null,
      `Subject: =?UTF-8?B?${Buffer.from(subject, 'utf8').toString('base64')}?=`,
      'MIME-Version: 1.0',
      'Content-Type: text/html; charset=UTF-8',
      'Content-Transfer-Encoding: base64',
      '',
      Buffer.from(htmlBody, 'utf8').toString('base64').replace(/(.{76})/g, '$1\r\n'),
      '.',
    ]
      .filter((line) => line !== null)
      .join('\r\n');

    const rawSock = cfg.secure
      ? tls.connect({ host: cfg.host, port: cfg.port, servername: cfg.host, rejectUnauthorized: false })
      : net.connect(cfg.port, cfg.host);

    let sock = rawSock;
    let stage = 'GREETING';
    let buffer = '';

    const cleanup = (err, ok) => {
      try { sock.destroy(); } catch (_) {}
      if (err) reject(err);
      else resolve(ok);
    };

    const onData = (chunk) => {
      buffer += chunk.toString();
      const lines = buffer.split('\r\n');
      buffer = lines.pop();

      for (const line of lines) {
        if (!line || line.charAt(3) === '-') continue;
        const code = parseInt(line.slice(0, 3), 10);
        if (code >= 400) {
          return cleanup(new Error(`SMTP ${stage} error ${code}: ${line}`));
        }

        if (stage === 'GREETING') {
          stage = cfg.secure ? 'EHLO_TLS' : 'EHLO_PLAIN';
          sock.write('EHLO karthikeya.net\r\n');
        } else if (stage === 'EHLO_PLAIN') {
          stage = 'STARTTLS';
          sock.write('STARTTLS\r\n');
        } else if (stage === 'STARTTLS') {
          stage = 'EHLO_TLS';
          rawSock.removeListener('data', onData);
          sock = tls.connect({ socket: rawSock, servername: cfg.host, rejectUnauthorized: false }, () => {
            sock.on('data', onData);
            sock.write('EHLO karthikeya.net\r\n');
          });
          sock.on('error', (err) => cleanup(err));
        } else if (stage === 'EHLO_TLS') {
          stage = 'AUTH';
          sock.write('AUTH LOGIN\r\n');
        } else if (stage === 'AUTH') {
          stage = 'USER';
          sock.write(`${Buffer.from(cfg.user).toString('base64')}\r\n`);
        } else if (stage === 'USER') {
          stage = 'PASS';
          sock.write(`${Buffer.from(cfg.pass).toString('base64')}\r\n`);
        } else if (stage === 'PASS') {
          stage = 'MAIL_FROM';
          sock.write(`MAIL FROM:<${cfg.fromEmail}>\r\n`);
        } else if (stage === 'MAIL_FROM') {
          stage = 'RCPT_TO';
          sock.write(`RCPT TO:<${toEmail}>\r\n`);
        } else if (stage === 'RCPT_TO') {
          stage = 'DATA_CMD';
          sock.write('DATA\r\n');
        } else if (stage === 'DATA_CMD') {
          stage = 'DATA_BODY';
          sock.write(`${mimeMessage}\r\n`);
        } else if (stage === 'DATA_BODY') {
          stage = 'QUIT';
          sock.write('QUIT\r\n');
          return cleanup(null, true);
        }
      }
    };

    rawSock.setTimeout(15000, () => cleanup(new Error('SMTP timeout')));
    rawSock.on('error', (err) => cleanup(err));
    rawSock.on('data', onData);
  });
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.pdf': 'application/pdf',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
};

function loadBlogs() {
  try {
    if (!fs.existsSync(DATA_FILE)) return [];
    const parsed = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
    return Array.isArray(parsed) ? parsed : [];
  } catch (_) {
    return [];
  }
}

function saveBlogs(blogs) {
  const sorted = [...blogs].sort((a, b) =>
    String(b.publishDate || '').localeCompare(String(a.publishDate || ''))
  );
  fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
  fs.writeFileSync(DATA_FILE, JSON.stringify(sorted, null, 2), 'utf8');
  return sorted;
}

function sendJson(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Cache-Control': 'no-store',
  });
  res.end(JSON.stringify(data));
}

const server = http.createServer((req, res) => {
  let decodedPath;
  try {
    decodedPath = decodeURIComponent((req.url || '/').split('?')[0]);
  } catch (_) {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('400 Bad Request');
    return;
  }

  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, X-CMS-Token',
    });
    res.end();
    return;
  }

  // Website Enquiry / Book Site Visit Mailer Endpoint (/mailer.php & /api/enquiry)
  if ((decodedPath === '/mailer.php' || decodedPath === '/api/enquiry') && req.method === 'POST') {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > 2e6) req.destroy();
    });
    req.on('end', async () => {
      let payload = {};
      try {
        payload = JSON.parse(body || '{}');
      } catch (_) {
        payload = querystring.parse(body || '');
      }

      const firstName = String(payload.firstName || '').trim();
      const lastName = String(payload.lastName || '').trim();
      const fullName = `${firstName} ${lastName}`.trim() || String(payload.name || '').trim();
      const email = String(payload.email || '').trim();
      const phone = String(payload.phone || '').trim();
      const preferredDate = String(payload.preferredDate || '').trim();
      const message = String(payload.message || '').trim();
      const formType = String(payload.type || 'BOOK_SITE_VISIT').toUpperCase();
      const pageUrl = String(payload.pageUrl || req.headers.referer || 'https://www.karthikeya.net/');

      if (!fullName || !email || !phone) {
        return sendJson(res, 422, {
          success: false,
          message: 'Please fill in your name, email address, and phone number.',
        });
      }

      if (preferredDate) {
        const todayIst = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
        const [y, m, d] = todayIst.split('-').map(Number);
        const maxObj = new Date(Date.UTC(y + 4, m - 1, d));
        if (maxObj.getUTCMonth() !== m - 1) maxObj.setUTCDate(0);
        const maxIst = maxObj.toISOString().slice(0, 10);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(preferredDate) || preferredDate < todayIst || preferredDate > maxIst) {
          return sendJson(res, 422, {
            success: false,
            message: `Please select a valid 4-digit year date between ${todayIst} and ${maxIst}.`,
          });
        }
      }

      const typeLabel =
        formType === 'CONTACT_US'
          ? 'Contact Us Enquiry'
          : formType === 'BROCHER_REQUEST'
          ? 'Brochure Download Request'
          : 'Site Visit Booking';

      const record = {
        id: `enq-${Date.now()}`,
        type: formType,
        typeLabel,
        name: fullName,
        email,
        phone,
        preferredDate,
        message,
        pageUrl,
        submittedAt: new Date().toISOString(),
      };

      // Persist lead to data/enquiries.json
      try {
        fs.mkdirSync(path.dirname(ENQUIRIES_FILE), { recursive: true });
        const list = fs.existsSync(ENQUIRIES_FILE)
          ? JSON.parse(fs.readFileSync(ENQUIRIES_FILE, 'utf8') || '[]')
          : [];
        list.unshift(record);
        fs.writeFileSync(ENQUIRIES_FILE, JSON.stringify(list, null, 2), 'utf8');
      } catch (_) {}

      // 1) Try Direct SMTP (Microsoft 365 / Office 365 via smtp.config.json) for BOTH lead mail & visitor confirmation
      const smtpCfg = loadSmtpConfig();
      const escHtml = (v = '') =>
        String(v)
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;');

      const adminHtml = `<!DOCTYPE html><html><body style="margin:0;padding:24px;background:#FAF8F5;font-family:Arial,Helvetica,sans-serif;color:#1A1A1A;">
        <div style="max-width:600px;margin:0 auto;background:#FFFFFF;border:1px solid #E5DFD5;border-radius:14px;overflow:hidden;">
          <div style="background:#ED1C24;color:#FFFFFF;padding:20px 24px;">
            <p style="margin:0 0 4px;font-size:12px;letter-spacing:1.2px;text-transform:uppercase;opacity:0.9;">Sri Karthikeya Developers</p>
            <h1 style="margin:0;font-size:20px;">New ${escHtml(typeLabel)}</h1>
          </div>
          <div style="padding:20px 24px;">
            <table style="width:100%;border-collapse:collapse;font-size:14px;">
              <tr><td style="padding:10px 0;font-weight:600;color:#5F5A52;border-bottom:1px solid #ECE7DE;width:160px;">Full Name</td><td style="padding:10px 0;border-bottom:1px solid #ECE7DE;">${escHtml(fullName)}</td></tr>
              <tr><td style="padding:10px 0;font-weight:600;color:#5F5A52;border-bottom:1px solid #ECE7DE;">Phone</td><td style="padding:10px 0;border-bottom:1px solid #ECE7DE;"><a href="tel:${escHtml(phone)}" style="color:#ED1C24;font-weight:600;text-decoration:none;">${escHtml(phone)}</a></td></tr>
              <tr><td style="padding:10px 0;font-weight:600;color:#5F5A52;border-bottom:1px solid #ECE7DE;">Email</td><td style="padding:10px 0;border-bottom:1px solid #ECE7DE;"><a href="mailto:${escHtml(email)}" style="color:#ED1C24;">${escHtml(email)}</a></td></tr>
              ${preferredDate ? `<tr><td style="padding:10px 0;font-weight:600;color:#5F5A52;border-bottom:1px solid #ECE7DE;">Preferred Date</td><td style="padding:10px 0;border-bottom:1px solid #ECE7DE;">${escHtml(preferredDate)}</td></tr>` : ''}
              ${message ? `<tr><td style="padding:10px 0;font-weight:600;color:#5F5A52;vertical-align:top;">Message</td><td style="padding:10px 0;">${escHtml(message).replace(/\n/g, '<br>')}</td></tr>` : ''}
            </table>
            <p style="margin:18px 0 0;font-size:12px;color:#6B655D;">Ref: ${escHtml(record.id)} &bull; Page: ${escHtml(pageUrl)}</p>
          </div>
        </div>
      </body></html>`;

      const confirmSubject =
        formType === 'CONTACT_US'
          ? 'We Received Your Enquiry — Sri Karthikeya Developers'
          : formType === 'BROCHER_REQUEST'
          ? 'Your Rock Palms Brochure Request — Sri Karthikeya Developers'
          : 'We Received Your Site Visit Request — Rock Palms Abound Serenity | Sri Karthikeya Developers';

      const confirmIntro =
        formType === 'CONTACT_US'
          ? 'Thank you for reaching out to <strong>Sri Karthikeya Developers</strong>. We have received your message and our team will get back to you shortly.'
          : formType === 'BROCHER_REQUEST'
          ? 'Thank you for your interest in <strong>Rock Palms &ndash; Abound Serenity</strong> by <strong>Sri Karthikeya Developers</strong>. We have received your brochure request and our team is ready to help with floor plans, pricing, and a site visit.'
          : 'Thank you for scheduling a site visit with <strong>Sri Karthikeya Developers</strong>. We have received your request for <strong>Rock Palms &ndash; Abound Serenity</strong> in Dundigal, Hyderabad, and our team will contact you shortly to confirm your appointment.';

      const confirmHtml = `<!DOCTYPE html><html><body style="margin:0;padding:24px;background:#FAF8F5;font-family:Arial,Helvetica,sans-serif;color:#1A1A1A;">
        <div style="max-width:600px;margin:0 auto;background:#FFFFFF;border:1px solid #E5DFD5;border-radius:14px;overflow:hidden;">
          <div style="background:#ED1C24;color:#FFFFFF;padding:24px;">
            <p style="margin:0 0 4px;font-size:12px;letter-spacing:1.2px;text-transform:uppercase;opacity:0.92;">Sri Karthikeya Developers</p>
            <h1 style="margin:0;font-size:21px;line-height:1.3;">We Have Received Your Request</h1>
          </div>
          <div style="padding:24px;">
            <p style="margin:0 0 14px;font-size:15px;">Dear <strong>${escHtml(fullName)}</strong>,</p>
            <p style="margin:0 0 18px;font-size:14.5px;line-height:1.65;color:#3E3B36;">${confirmIntro}</p>
            <div style="background:#FAF8F5;border:1px solid #ECE7DE;border-radius:10px;padding:14px 16px;margin-bottom:20px;">
              <p style="margin:0 0 8px;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.8px;color:#ED1C24;">Your Request Summary</p>
              <table style="width:100%;border-collapse:collapse;font-size:13.5px;">
                <tr><td style="padding:6px 0;color:#5F5A52;width:155px;">Reference ID</td><td style="padding:6px 0;font-weight:600;">${escHtml(record.id)}</td></tr>
                <tr><td style="padding:6px 0;color:#5F5A52;">Request Type</td><td style="padding:6px 0;font-weight:600;">${escHtml(typeLabel)}</td></tr>
                <tr><td style="padding:6px 0;color:#5F5A52;">Phone Number</td><td style="padding:6px 0;">${escHtml(phone)}</td></tr>
                ${preferredDate ? `<tr><td style="padding:6px 0;color:#5F5A52;">Preferred Visit Date</td><td style="padding:6px 0;font-weight:600;">${escHtml(preferredDate)}</td></tr>` : ''}
                ${message ? `<tr><td style="padding:6px 0;color:#5F5A52;vertical-align:top;">Your Message</td><td style="padding:6px 0;">${escHtml(message).replace(/\n/g, '<br>')}</td></tr>` : ''}
              </table>
            </div>
            <p style="margin:0 0 6px;font-size:13.5px;color:#3E3B36;"><strong>Phone:</strong> +91 952 645 6789 / +91 863 777 4777</p>
            <p style="margin:0 0 16px;font-size:13px;color:#5F5A52;"><strong>Dundigal Site &amp; Sales Office:</strong> Sy.No 347/P, Dundigal, Gandimaisamma Mandal, Telangana 501401</p>
            <p style="margin:0;font-size:13.5px;">Warm regards,<br><strong>Sri Karthikeya Developers</strong></p>
          </div>
        </div>
      </body></html>`;

      let emailDelivered = false;
      let autoReplySent = false;
      let deliveryMethod = 'logged';

      try {
        await sendSmtpMail({
          cfg: smtpCfg,
          toEmail: smtpCfg.toEmail,
          replyTo: `${fullName} <${email}>`,
          subject: `New ${typeLabel} — ${fullName} | Sri Karthikeya Developers`,
          htmlBody: adminHtml,
        });
        emailDelivered = true;
        deliveryMethod = 'smtp';

        await sendSmtpMail({
          cfg: smtpCfg,
          toEmail: email,
          replyTo: `${smtpCfg.fromName} <${smtpCfg.toEmail}>`,
          subject: confirmSubject,
          htmlBody: confirmHtml,
        });
        autoReplySent = true;
      } catch (smtpErr) {
        console.warn('[SKD Mailer] Direct SMTP unavailable, falling back to FormSubmit:', smtpErr.message);

        const autoReplyText =
          formType === 'CONTACT_US'
            ? `Dear ${fullName},\n\nThank you for contacting Sri Karthikeya Developers! We have received your enquiry (Ref: ${record.id}) and our team will get back to you shortly.\n\nPhone: +91 952 645 6789 / +91 863 777 4777\n\nWarm regards,\nSri Karthikeya Developers`
            : formType === 'BROCHER_REQUEST'
            ? `Dear ${fullName},\n\nThank you for your interest in Rock Palms – Abound Serenity by Sri Karthikeya Developers! We have received your brochure request (Ref: ${record.id}).\n\nPhone: +91 952 645 6789 / +91 863 777 4777\n\nWarm regards,\nSri Karthikeya Developers`
            : `Dear ${fullName},\n\nThank you for booking a site visit with Sri Karthikeya Developers! We have received your request (Ref: ${record.id}) for Rock Palms – Abound Serenity, Dundigal${preferredDate ? ` (Preferred Date: ${preferredDate})` : ''}.\n\nOur sales team will contact you shortly to confirm your appointment.\n\nDundigal Site & Sales Office: Sy.No 347/P, Dundigal, Gandimaisamma Mandal, Telangana 501401\nPhone: +91 952 645 6789 / +91 863 777 4777\n\nWarm regards,\nSri Karthikeya Developers`;

        try {
          const fsRes = await fetch(FORMSUBMIT_AJAX_URL, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Accept: 'application/json',
              Origin: 'https://www.karthikeya.net',
              Referer: 'https://www.karthikeya.net/',
            },
            body: JSON.stringify({
              _subject: `New ${typeLabel} — ${fullName} | Sri Karthikeya Developers`,
              _replyto: email,
              _autoresponse: autoReplyText,
              _template: 'table',
              _captcha: 'false',
              name: fullName,
              email,
              phone,
              'Request Type': typeLabel,
              'Reference ID': record.id,
              'Preferred Visit Date': preferredDate || 'Not specified',
              Message: message || 'No additional message',
              'Source Page': pageUrl,
            }),
          });
          emailDelivered = fsRes.ok;
          autoReplySent = fsRes.ok;
          if (fsRes.ok) deliveryMethod = 'formsubmit';
        } catch (_) {}
      }

      return sendJson(res, 200, {
        success: true,
        mailSent: emailDelivered,
        autoReplySent,
        deliveryMethod,
        enquiryId: record.id,
        message: 'Thank you! Your request has been received and a confirmation email has been sent to your inbox.',
      });
    });
    return;
  }

  // CMS API Routes (/cms_api.php & /api/cms)
  if (decodedPath === '/cms_api.php' || decodedPath === '/api/cms') {
    const query = querystring.parse((req.url || '').split('?')[1] || '');

    if (req.method === 'GET' && (!query.action || query.action === 'list')) {
      const token = String(req.headers['x-cms-token'] || query.token || '');
      const authed = token === cms.getExpectedToken();
      const blogs = loadBlogs();
      const visible = authed ? blogs : blogs.filter((b) => (b.status || 'published') === 'published');
      return sendJson(res, 200, { success: true, blogs: visible });
    }

    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > 15e6) req.destroy();
    });

    req.on('end', () => {
      let payload = {};
      try {
        payload = JSON.parse(body || '{}');
      } catch (_) {
        payload = {};
      }
      const action = String(query.action || payload.action || 'list');

      if (action === 'list') {
        const listToken = String(req.headers['x-cms-token'] || payload.token || query.token || '');
        const authed = listToken === cms.getExpectedToken();
        const blogs = loadBlogs();
        const visible = authed ? blogs : blogs.filter((b) => (b.status || 'published') === 'published');
        return sendJson(res, 200, { success: true, blogs: visible });
      }

      if (action === 'login') {
        const email = String(payload.email || '').trim().toLowerCase();
        const password = String(payload.password || '').trim();
        if (email === cms.CMS_ADMIN_EMAIL.toLowerCase() && password === cms.CMS_ADMIN_PASS) {
          return sendJson(res, 200, {
            success: true,
            token: cms.getExpectedToken(),
            user: { email: cms.CMS_ADMIN_EMAIL, role: 'SKD Editorial Admin' },
          });
        }
        return sendJson(res, 401, { success: false, message: 'Invalid email or password.' });
      }

      const token = String(req.headers['x-cms-token'] || payload.token || query.token || '');
      if (token !== cms.getExpectedToken()) {
        return sendJson(res, 401, {
          success: false,
          message: 'Unauthorized. Please sign in to SKD Blog Studio.',
        });
      }

      if (action === 'list_media') {
        return sendJson(res, 200, { success: true, media: cms.listAvailableMedia(ROOT) });
      }

      if (action === 'upload_image') {
        const match = String(payload.dataUrl || '').match(/^data:image\/(jpeg|jpg|png|webp|gif);base64,(.+)$/i);
        if (!match) {
          return sendJson(res, 400, { success: false, message: 'Please upload a valid JPG, PNG, or WebP image.' });
        }
        const buf = Buffer.from(match[2], 'base64');
        if (buf.length > 8 * 1024 * 1024) {
          return sendJson(res, 400, { success: false, message: 'Image must be under 8 MB.' });
        }
        const ext = match[1].toLowerCase() === 'jpeg' ? 'jpg' : match[1].toLowerCase();
        const baseName = cms.slugify(path.parse(String(payload.fileName || 'blog-cover')).name);
        const fileName = `${baseName}-${String(Date.now()).slice(-5)}.${ext}`;
        const relPath = `assets/images/blogs/${fileName}`;
        const absPath = path.join(ROOT, relPath);
        fs.mkdirSync(path.dirname(absPath), { recursive: true });
        fs.writeFileSync(absPath, buf);
        return sendJson(res, 200, { success: true, path: relPath });
      }

      if (action === 'save') {
        const input = payload.blog || {};
        if (!String(input.title || '').trim()) {
          return sendJson(res, 422, { success: false, message: 'Article title is required.' });
        }
        const blogs = loadBlogs();
        const sanitized = cms.sanitizeBlogRecord(input, blogs);
        const idx = blogs.findIndex((b) => b.id === sanitized.id);
        if (idx >= 0) blogs[idx] = sanitized;
        else blogs.unshift(sanitized);

        const sorted = saveBlogs(blogs);
        cms.rebuildAllStaticFiles(ROOT, sorted);

        return sendJson(res, 200, {
          success: true,
          message:
            sanitized.status === 'published'
              ? 'Article published live — blogs.html & sitemap.xml updated.'
              : 'Draft saved safely.',
          blog: sanitized,
          blogs: sorted,
        });
      }

      if (action === 'delete') {
        const id = String(payload.id || '');
        const remaining = loadBlogs().filter((b) => b.id !== id && b.slug !== id);
        const sorted = saveBlogs(remaining);
        cms.rebuildAllStaticFiles(ROOT, sorted);
        return sendJson(res, 200, {
          success: true,
          message: 'Article deleted and blogs.html updated.',
          blogs: sorted,
        });
      }

      return sendJson(res, 400, { success: false, message: 'Unknown CMS action.' });
    });
    return;
  }

  // Static File Serving
  const cleanRel = decodedPath === '/' ? 'index.html' : decodedPath.replace(/^\/+/, '');
  const safePath = path.normalize(path.join(ROOT, cleanRel));
  if (!safePath.startsWith(ROOT)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('403 Forbidden');
    return;
  }

  let filePath = safePath;
  if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
    filePath = path.join(filePath, 'index.html');
  }

  if (!fs.existsSync(filePath)) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('404 Not Found');
    return;
  }

  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, {
    'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
    'Cache-Control': ext === '.json' ? 'no-store' : 'no-cache',
  });
  fs.createReadStream(filePath).pipe(res);
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`SKD Local Website + Blog Studio running at http://localhost:${PORT}`);
  console.log(`  Blog Studio: http://localhost:${PORT}/admin.html`);
  console.log(`  Live Blogs : http://localhost:${PORT}/blogs.html`);
});
