/**
 * Vercel Serverless Mailer Endpoint (/api/mailer)
 * Zero-dependency Node.js SMTP mailer mirroring mailer.php so forms work on Vercel
 * as well as on cPanel/PHP hosting (via mailer.php + PHPMailer).
 *
 * Configure in Vercel Project Settings -> Environment Variables:
 *   SMTP_HOST = karthikeya.net
 *   SMTP_PORT = 465
 *   SMTP_USER = sales@karthikeya.net
 *   SMTP_PASS = <sales@karthikeya.net mailbox password>
 *   SMTP_TO   = sales@karthikeya.net
 */

const net = require('net');
const tls = require('tls');

const esc = (v = '') =>
  String(v)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const cleanLine = (v = '') => String(v).replace(/[\r\n]+/g, ' ').trim();

function sendSmtpMail({ host, port, user, pass, fromEmail, fromName, toEmail, replyTo, subject, htmlBody }) {
  return new Promise((resolve, reject) => {
    const useImplicitTls = Number(port) === 465;
    const encodedSubject = `=?UTF-8?B?${Buffer.from(subject, 'utf8').toString('base64')}?=`;
    const base64Body = Buffer.from(htmlBody, 'utf8')
      .toString('base64')
      .replace(/.{1,76}/g, '$&\r\n')
      .trimEnd();

    const mimeMessage = [
      `From: "${cleanLine(fromName)}" <${cleanLine(fromEmail)}>`,
      `To: <${cleanLine(toEmail)}>`,
      replyTo ? `Reply-To: ${cleanLine(replyTo)}` : null,
      `Subject: ${encodedSubject}`,
      'MIME-Version: 1.0',
      'Content-Type: text/html; charset=UTF-8',
      'Content-Transfer-Encoding: base64',
      '',
      base64Body,
      '.',
    ]
      .filter((l) => l !== null)
      .join('\r\n');

    let sock = useImplicitTls
      ? tls.connect({ host, port: Number(port), servername: host, rejectUnauthorized: false })
      : net.connect({ host, port: Number(port) });

    let stage = 'GREETING';
    let buffer = '';
    let finished = false;

    const done = (err) => {
      if (finished) return;
      finished = true;
      try {
        sock.destroy();
      } catch (_) {}
      if (err) reject(err);
      else resolve(true);
    };

    const handleData = (chunk) => {
      buffer += chunk.toString('utf8');
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() || '';

      for (const line of lines) {
        if (!line || /^\d{3}-/.test(line)) continue;
        const code = parseInt(line.slice(0, 3), 10);
        if (Number.isNaN(code)) continue;

        if (code >= 400) {
          return done(new Error(`SMTP ${stage} error ${code}: ${line}`));
        }

        if (stage === 'GREETING') {
          stage = useImplicitTls ? 'EHLO_TLS' : 'EHLO_PLAIN';
          sock.write('EHLO karthikeya.net\r\n');
        } else if (stage === 'EHLO_PLAIN') {
          stage = 'STARTTLS';
          sock.write('STARTTLS\r\n');
        } else if (stage === 'STARTTLS') {
          sock.removeListener('data', handleData);
          sock = tls.connect({ socket: sock, servername: host, rejectUnauthorized: false }, () => {
            stage = 'EHLO_TLS';
            sock.write('EHLO karthikeya.net\r\n');
          });
          sock.setTimeout(15000, () => done(new Error('SMTP TLS timeout')));
          sock.on('error', (err) => done(err));
          sock.on('data', handleData);
        } else if (stage === 'EHLO_TLS') {
          stage = 'AUTH_LOGIN';
          sock.write('AUTH LOGIN\r\n');
        } else if (stage === 'AUTH_LOGIN') {
          stage = 'AUTH_USER';
          sock.write(`${Buffer.from(user, 'utf8').toString('base64')}\r\n`);
        } else if (stage === 'AUTH_USER') {
          stage = 'AUTH_PASS';
          sock.write(`${Buffer.from(pass, 'utf8').toString('base64')}\r\n`);
        } else if (stage === 'AUTH_PASS') {
          stage = 'MAIL_FROM';
          sock.write(`MAIL FROM:<${cleanLine(fromEmail)}>\r\n`);
        } else if (stage === 'MAIL_FROM') {
          stage = 'RCPT_TO';
          sock.write(`RCPT TO:<${cleanLine(toEmail)}>\r\n`);
        } else if (stage === 'RCPT_TO') {
          stage = 'DATA_CMD';
          sock.write('DATA\r\n');
        } else if (stage === 'DATA_CMD') {
          stage = 'DATA_BODY';
          sock.write(`${mimeMessage}\r\n`);
        } else if (stage === 'DATA_BODY') {
          stage = 'QUIT';
          sock.write('QUIT\r\n');
          return done();
        }
      }
    };

    sock.setTimeout(15000, () => done(new Error('SMTP connection timeout')));
    sock.on('error', (err) => done(err));
    sock.on('data', handleData);
  });
}

module.exports = async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, status: 'error', message: 'Invalid request method.' });
  }

  let input = req.body;
  if (typeof input === 'string') {
    try {
      input = JSON.parse(input || '{}');
    } catch (_) {
      input = {};
    }
  } else if (!input || (typeof input === 'object' && Object.keys(input).length === 0)) {
    try {
      let raw = '';
      for await (const chunk of req) {
        raw += chunk;
      }
      input = raw ? JSON.parse(raw) : {};
    } catch (_) {
      input = {};
    }
  }

  if (cleanLine(input.website || '') !== '') {
    return res.status(200).json({ success: true, status: 'success', message: 'Thank you!' });
  }

  const firstName = cleanLine(input.firstName || '');
  const lastName = cleanLine(input.lastName || '');
  const fullName = cleanLine(`${firstName} ${lastName}` || input.full_name || input.name || '');
  const email = cleanLine(input.email || '');
  const phone = cleanLine(input.phone || input.mobile || '');
  const preferredDate = cleanLine(input.preferredDate || '');
  const message = String(input.message || '').trim();
  const formType = cleanLine(input.type || 'BOOK_SITE_VISIT').toUpperCase();

  if (fullName.length < 2) {
    return res.status(422).json({ success: false, status: 'error', message: 'Please enter your full name.' });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(422).json({ success: false, status: 'error', message: 'Please enter a valid email address.' });
  }
  if (!/^[0-9+\-\s()]{7,20}$/.test(phone)) {
    return res.status(422).json({ success: false, status: 'error', message: 'Please enter a valid phone number.' });
  }
  if (preferredDate) {
    const todayIst = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
    const [y, m, d] = todayIst.split('-').map(Number);
    const maxObj = new Date(Date.UTC(y + 4, m - 1, d));
    if (maxObj.getUTCMonth() !== m - 1) maxObj.setUTCDate(0);
    const maxIst = maxObj.toISOString().slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(preferredDate) || preferredDate < todayIst || preferredDate > maxIst) {
      return res.status(422).json({
        success: false,
        status: 'error',
        message: `Please select a valid 4-digit year date between ${todayIst} and ${maxIst}.`,
      });
    }
  }

  const host = process.env.SMTP_HOST || 'karthikeya.net';
  const port = Number(process.env.SMTP_PORT || 465);
  const user = process.env.SMTP_USER || 'sales@karthikeya.net';
  const pass = process.env.SMTP_PASS || '=pVH%l1wk&Yh~;]+';
  const fromEmail = process.env.SMTP_FROM || user;
  const fromName = process.env.SMTP_FROM_NAME || 'Sri Karthikeya Developers';
  const toEmail = process.env.SMTP_TO || user;

  if (!pass) {
    return res.status(500).json({
      success: false,
      status: 'error',
      message: 'SMTP_PASS is not configured in Vercel Environment Variables yet.',
    });
  }

  const typeLabel =
    formType === 'CONTACT_US'
      ? 'Contact Us Enquiry'
      : formType === 'BROCHER_REQUEST'
      ? 'Brochure Download Request'
      : 'Site Visit Booking';

  const submittedAt = new Date().toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    dateStyle: 'medium',
    timeStyle: 'short',
  }) + ' IST';

  const companyName = 'Sri Karthikeya Developers';
  const companyPhone = '+91 952 645 6789 / +91 863 777 4777';

  const rows = [
    ['Request Type', typeLabel],
    ['Full Name', fullName],
    ['Email Address (Reply-To)', email],
    ['Phone Number', phone],
    ['Preferred Visit Date', preferredDate || 'Not specified'],
    ['Message', message || '—'],
    ['Submitted At', submittedAt],
  ];

  const htmlRows = rows
    .map(
      ([label, val]) =>
        `<tr>
          <td style="padding:12px 16px;border-bottom:1px solid #e5e0d8;font-weight:700;color:#1a1a1a;width:36%;background:#faf9f6;">${esc(label)}</td>
          <td style="padding:12px 16px;border-bottom:1px solid #e5e0d8;color:#2b2b2b;">${esc(val).replace(/\n/g, '<br>')}</td>
        </tr>`
    )
    .join('');

  const adminHtml = `<!DOCTYPE html><html><head><meta charset="UTF-8"></head>
<body style="margin:0;padding:24px;background:#faf9f6;font-family:Arial,sans-serif;">
  <div style="max-width:640px;margin:0 auto;background:#ffffff;border:1px solid #e5e0d8;border-top:5px solid #800a0f;">
    <div style="padding:24px 28px;background:#800a0f;color:#ffffff;">
      <div style="font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#f3e4b8;font-weight:700;margin-bottom:6px;">${companyName} &bull; Lead Notification</div>
      <h2 style="margin:0;font-size:20px;color:#ffffff;">New ${esc(typeLabel)} — ${companyName}</h2>
      <p style="margin:6px 0 0;font-size:13px;color:#f8e9e9;">Hit <strong>Reply</strong> to respond directly to <strong>${esc(fullName)}</strong> (${esc(email)}).</p>
    </div>
    <div style="padding:24px 28px;">
      <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;font-size:14px;border:1px solid #e5e0d8;">
        ${htmlRows}
      </table>
    </div>
  </div>
</body></html>`;

  const mapsUrl =
    'https://www.google.com/maps/search/?api=1&query=Karthikeya+Rock+Palms+Sy.No+347%2FP+Dundigal+Gandimaisamma+Mandal+Telangana+501401';
  const greetingName = firstName || fullName;
  const clientSubject =
    formType === 'CONTACT_US'
      ? `Enquiry Received — ${companyName}`
      : formType === 'BROCHER_REQUEST'
      ? `Rock Palms Brochure — ${companyName}`
      : `Booking Confirmed — ${companyName}`;
  const clientLeadLine =
    formType === 'CONTACT_US'
      ? 'We received your message. Our team will get back to you shortly.'
      : formType === 'BROCHER_REQUEST'
      ? 'We received your brochure request for Rock Palms Abound Serenity. Our team will reach out shortly.'
      : 'Your site visit request for Rock Palms Abound Serenity is confirmed. Our team will reach out shortly.';

  const clientHtml = `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"></head>
<body style="margin:0;padding:28px 16px;background-color:#FAF9F6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1A1A1A;-webkit-font-smoothing:antialiased;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:540px;margin:0 auto;background-color:#FFFFFF;border:1px solid #EAE5DC;border-radius:16px;overflow:hidden;">
    <tr>
      <td style="height:4px;background-color:#800a0f;font-size:0;line-height:0;">&nbsp;</td>
    </tr>
    <tr>
      <td style="padding:32px 32px 24px;">
        <p style="margin:0 0 10px;font-size:11px;font-weight:700;letter-spacing:1.6px;text-transform:uppercase;color:#800a0f;">${companyName} &middot; We Build Your Dreams</p>
        <h1 style="margin:0 0 12px;font-size:26px;font-weight:700;line-height:1.2;color:#1A1A1A;letter-spacing:-0.3px;">Thank you, ${esc(greetingName)}.</h1>
        <p style="margin:0;font-size:15px;line-height:1.6;color:#5C5C5C;">${esc(clientLeadLine)}</p>
      </td>
    </tr>
    <tr>
      <td style="padding:0 32px 24px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#FAF9F6;border:1px solid #ECE7DF;border-radius:12px;border-collapse:separate;">
          <tr>
            <td style="padding:14px 18px;font-size:12px;font-weight:600;text-transform:uppercase;letter-spacing:0.7px;color:#7A746B;border-bottom:1px solid #ECE7DF;width:38%;">Request</td>
            <td style="padding:14px 18px;font-size:14px;font-weight:600;color:#1A1A1A;border-bottom:1px solid #ECE7DF;text-align:right;">${esc(typeLabel)}</td>
          </tr>
          <tr>
            <td style="padding:14px 18px;font-size:12px;font-weight:600;text-transform:uppercase;letter-spacing:0.7px;color:#7A746B;${preferredDate ? 'border-bottom:1px solid #ECE7DF;' : ''}">Phone</td>
            <td style="padding:14px 18px;font-size:14px;font-weight:600;color:#1A1A1A;${preferredDate ? 'border-bottom:1px solid #ECE7DF;' : ''}text-align:right;">${esc(phone)}</td>
          </tr>
          ${
            preferredDate
              ? `<tr>
            <td style="padding:14px 18px;font-size:12px;font-weight:600;text-transform:uppercase;letter-spacing:0.7px;color:#7A746B;">Preferred Date</td>
            <td style="padding:14px 18px;font-size:14px;font-weight:600;color:#1A1A1A;text-align:right;">${esc(preferredDate)}</td>
          </tr>`
              : ''
          }
        </table>
      </td>
    </tr>
    <tr>
      <td style="padding:0 32px 28px;">
        <table role="presentation" cellpadding="0" cellspacing="0">
          <tr>
            <td style="padding-right:10px;">
              <a href="tel:+919526456789" style="display:inline-block;padding:11px 20px;background-color:#800a0f;color:#FFFFFF;text-decoration:none;font-size:13px;font-weight:600;border-radius:999px;">Call +91 952 645 6789</a>
            </td>
            <td>
              <a href="${mapsUrl}" style="display:inline-block;padding:10px 18px;background-color:#FFFFFF;color:#1A1A1A;text-decoration:none;font-size:13px;font-weight:600;border:1px solid #D8D2C8;border-radius:999px;">Get Directions</a>
            </td>
          </tr>
        </table>
      </td>
    </tr>
    <tr>
      <td style="padding:18px 32px 24px;border-top:1px solid #ECE7DF;background-color:#FCFBF9;">
        <p style="margin:0 0 4px;font-size:12px;line-height:1.55;color:#6E6A63;"><strong style="color:#2B2B2B;">Dundigal Site &amp; Sales Office:</strong> Sy.No 347/P, Dundigal, Gandimaisamma Mandal, Telangana 501401</p>
        <p style="margin:0;font-size:12px;line-height:1.55;color:#6E6A63;">
          <a href="tel:+919526456789" style="color:#800a0f;text-decoration:none;font-weight:600;">+91 952 645 6789</a> &middot;
          <a href="tel:+918637774777" style="color:#800a0f;text-decoration:none;font-weight:600;">+91 863 777 4777</a> &middot;
          <a href="mailto:sales@karthikeya.net" style="color:#800a0f;text-decoration:none;">sales@karthikeya.net</a>
        </p>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const trySend = async (mailArgs) => {
    try {
      return await sendSmtpMail({ host, port, user, pass, fromEmail, fromName, ...mailArgs });
    } catch (err) {
      const altPort = port === 465 ? 587 : 465;
      return await sendSmtpMail({ host, port: altPort, user, pass, fromEmail, fromName, ...mailArgs });
    }
  };

  try {
    await trySend({
      toEmail,
      replyTo: `${fullName} <${email}>`,
      subject: `New ${typeLabel} — ${fullName} | ${companyName}`,
      htmlBody: adminHtml,
    });

    try {
      await trySend({
        toEmail: email,
        replyTo: `${fromName} <${toEmail}>`,
        subject: clientSubject,
        htmlBody: clientHtml,
      });
    } catch (clientErr) {
      console.error('Visitor auto-reply error:', clientErr.message);
    }

    return res.status(200).json({
      success: true,
      status: 'success',
      message:
        'Thank you! We have received your details and sent a confirmation to your email. Our team will get in touch with you as soon as possible.',
    });
  } catch (err) {
    console.error('SKD Vercel Mailer error:', err.message);
    return res.status(500).json({
      success: false,
      status: 'error',
      message: `Unable to send right now (${err.message}). Please call us at ${companyPhone}.`,
    });
  }
};
