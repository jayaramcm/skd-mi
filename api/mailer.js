/**
 * Vercel Serverless Mailer Endpoint (/api/mailer)
 * Zero-dependency Node.js SMTP mailer mirroring mailer.php so forms work on Vercel
 * as well as on cPanel/PHP hosting (via mailer.php + PHPMailer).
 *
 * Configure in Vercel Project Settings -> Environment Variables:
 *   SMTP_HOST = smtp.gmail.com (or smtpout.secureserver.net for sales@karthikeya.net)
 *   SMTP_PORT = 465
 *   SMTP_USER = jayaramcm.envizon@gmail.com
 *   SMTP_PASS = <16-char Google App Password or GoDaddy email password>
 *   SMTP_TO   = jayaramcm.envizon@gmail.com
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

  const host = process.env.SMTP_HOST || 'smtp.gmail.com';
  const port = Number(process.env.SMTP_PORT || 465);
  const user = process.env.SMTP_USER || 'jayaramcm.envizon@gmail.com';
  const pass = process.env.SMTP_PASS || 'ohanieqdxipufwuz';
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

  const clientHtml = `<!DOCTYPE html><html><head><meta charset="UTF-8"></head>
<body style="margin:0;padding:24px;background:#faf9f6;font-family:Arial,sans-serif;">
  <div style="max-width:620px;margin:0 auto;background:#ffffff;border:1px solid #e5e0d8;border-top:5px solid #c7a856;">
    <div style="padding:24px 28px;background:#800a0f;color:#ffffff;">
      <div style="font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#f3e4b8;font-weight:700;margin-bottom:6px;">${companyName}</div>
      <h2 style="margin:0;font-size:20px;color:#ffffff;">Thank You for Contacting ${companyName}</h2>
      <p style="margin:6px 0 0;font-size:13px;color:#f8e9e9;">We Build Your Dreams</p>
    </div>
    <div style="padding:24px 28px;color:#2b2b2b;font-size:14px;line-height:1.65;">
      <p>Dear <strong>${esc(fullName)}</strong>,</p>
      <p>Thank you for reaching out to <strong>${companyName}</strong>. We have received your details and our team will get in touch with you as soon as possible.</p>
      <div style="background:#faf9f6;border-left:4px solid #800a0f;padding:14px 18px;margin:18px 0;">
        <div><strong>Request Type:</strong> ${esc(typeLabel)}</div>
        <div><strong>Contact Phone:</strong> ${esc(phone)}</div>
        <div><strong>Email:</strong> ${esc(email)}</div>
        ${preferredDate ? `<div><strong>Preferred Visit Date:</strong> ${esc(preferredDate)}</div>` : ''}
      </div>
      <p>For immediate assistance, reach us at <strong>${companyPhone}</strong> or reply to this email.</p>
      <p style="font-size:13px;color:#5c5c5c;"><strong>Dundigal Site &amp; Sales Office:</strong> Sy.No 347/P, Dundigal, Gandimaisamma Mandal, Telangana 501401<br><strong>Corporate Office:</strong> Ground Floor, Narendra Complex, Praneeth Antilia Road, Bachupally, Hyderabad &ndash; 500090</p>
      <p style="margin-top:20px;margin-bottom:0;">Warm regards,<br><strong>${companyName} Team</strong><br><a href="mailto:sales@karthikeya.net" style="color:#800a0f;">sales@karthikeya.net</a></p>
    </div>
  </div>
</body></html>`;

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
        subject: `Thank You — We Received Your Request | ${companyName}`,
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
