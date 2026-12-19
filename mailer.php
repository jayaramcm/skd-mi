<?php
/**
 * mailer.php
 * Handles Sri Karthikeya Developers form submissions (Book Site Visit,
 * Brochure Download, Contact Us): validates incoming POST data, sends the
 * lead details to the SKD team with Reply-To set to the visitor's email,
 * and sends an automatic thank-you confirmation email back to the visitor.
 */

declare(strict_types=1);

ini_set('display_errors', '0');
error_reporting(E_ALL);

header('Content-Type: application/json; charset=utf-8');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Accept');

if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') {
    http_response_code(200);
    exit;
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    http_response_code(405);
    echo json_encode(['success' => false, 'status' => 'error', 'message' => 'Invalid request method.']);
    exit;
}

// ===========================================================
// PHPMailer
// ===========================================================
if (file_exists(__DIR__ . '/vendor/autoload.php')) {
    require __DIR__ . '/vendor/autoload.php';
} else {
    require __DIR__ . '/PHPMailer/src/Exception.php';
    require __DIR__ . '/PHPMailer/src/PHPMailer.php';
    require __DIR__ . '/PHPMailer/src/SMTP.php';
}

use PHPMailer\PHPMailer\PHPMailer;
use PHPMailer\PHPMailer\Exception;

// ===========================================================
// CONFIG — Sri Karthikeya Developers SMTP & Recipient Configuration
// ===========================================================
$SMTP_HOST       = getenv('SMTP_HOST') ?: 'karthikeya.net';
$SMTP_PORT       = (int)(getenv('SMTP_PORT') ?: 465);
$SMTP_SECURE     = $SMTP_PORT === 587 ? PHPMailer::ENCRYPTION_STARTTLS : PHPMailer::ENCRYPTION_SMTPS;
$SMTP_USERNAME   = getenv('SMTP_USER') ?: 'sales@karthikeya.net';
$SMTP_PASSWORD   = getenv('SMTP_PASS') ?: '=pVH%l1wk&Yh~;]+';

$FROM_EMAIL      = getenv('SMTP_FROM') ?: 'sales@karthikeya.net';
$FROM_NAME       = 'Sri Karthikeya Developers';

$TO_EMAIL        = getenv('SMTP_TO') ?: 'sales@karthikeya.net';
$TO_NAME         = 'Sri Karthikeya Developers Team';

$COMPANY_NAME    = 'Sri Karthikeya Developers';
$COMPANY_TAGLINE = 'We Build Your Dreams';
$COMPANY_PHONE   = '+91 952 645 6789 / +91 863 777 4777';

// ===========================================================
// 1) COLLECT + SANITIZE INPUT (Supports FormData & JSON)
// ===========================================================
$input = $_POST;
if (empty($input)) {
    $rawBody = file_get_contents('php://input');
    if (!empty($rawBody)) {
        $decoded = json_decode($rawBody, true);
        if (is_array($decoded)) {
            $input = $decoded;
        }
    }
}

function clean(string $value): string {
    return htmlspecialchars(strip_tags(trim($value)), ENT_QUOTES, 'UTF-8');
}

$firstName     = clean((string)($input['firstName'] ?? ''));
$lastName      = clean((string)($input['lastName'] ?? ''));
$fullName      = trim($firstName . ' ' . $lastName);
if ($fullName === '') {
    $fullName = clean((string)($input['full_name'] ?? $input['name'] ?? ''));
}
$emailRaw      = trim((string)($input['email'] ?? ''));
$phone         = clean((string)($input['phone'] ?? $input['mobile'] ?? ''));
$preferredDate = clean((string)($input['preferredDate'] ?? ''));
$message       = clean((string)($input['message'] ?? ''));
$formType      = strtoupper(clean((string)($input['type'] ?? 'BOOK_SITE_VISIT')));
$honeypot      = trim((string)($input['website'] ?? ''));

// ===========================================================
// 2) VALIDATE
// ===========================================================
$errors = [];

if ($honeypot !== '') {
    http_response_code(200);
    echo json_encode(['success' => true, 'status' => 'success', 'message' => 'Thank you!']);
    exit;
}

if ($fullName === '' || mb_strlen($fullName) < 2) {
    $errors['name'] = 'Please enter your full name.';
}

if ($phone === '' || !preg_match('/^[0-9+\-\s()]{7,20}$/', $phone)) {
    $errors['phone'] = 'Please enter a valid phone number.';
}

if ($emailRaw === '' || !filter_var($emailRaw, FILTER_VALIDATE_EMAIL)) {
    $errors['email'] = 'Please enter a valid email address so we can respond to you.';
    $email = '';
} else {
    $email = clean($emailRaw);
}

if ($preferredDate !== '') {
    date_default_timezone_set('Asia/Kolkata');
    $todayIst = date('Y-m-d');
    $maxIst = date('Y-m-d', strtotime('+4 years'));
    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $preferredDate) || $preferredDate < $todayIst || $preferredDate > $maxIst) {
        $errors['preferredDate'] = "Please choose a valid 4-digit year date between {$todayIst} and {$maxIst}.";
    }
}

if (!empty($errors)) {
    http_response_code(422);
    echo json_encode([
        'success' => false,
        'status'  => 'error',
        'message' => reset($errors),
        'errors'  => $errors,
    ]);
    exit;
}

$typeLabel = 'Site Visit Booking';
if ($formType === 'CONTACT_US') {
    $typeLabel = 'Contact Us Enquiry';
} elseif ($formType === 'BROCHER_REQUEST') {
    $typeLabel = 'Brochure Download Request';
}

$SUBJECT_PREFIX = "New {$typeLabel} — {$COMPANY_NAME}";

// ===========================================================
// 3) BUILD EMAIL BODY (Team Notification + Visitor Auto-Reply)
// ===========================================================
date_default_timezone_set('Asia/Kolkata');
$submittedAt = date('d M Y, h:i A') . ' IST';

$rows = [
    'Request Type'             => $typeLabel,
    'Full Name'                => $fullName,
    'Email Address (Reply-To)' => $email,
    'Phone Number'             => $phone,
    'Preferred Visit Date'     => $preferredDate !== '' ? $preferredDate : 'Not specified',
    'Message'                  => $message !== '' ? $message : '—',
    'Submitted At'             => $submittedAt,
];

$htmlRows  = '';
$plainBody = $SUBJECT_PREFIX . "\n====================================\n\n";

foreach ($rows as $label => $value) {
    $safeVal   = $value !== '' ? $value : '—';
    $htmlRows .= "<tr>
        <td style='padding:12px 16px;border-bottom:1px solid #e5e0d8;font-weight:700;color:#1a1a1a;width:36%;background:#faf9f6;'>{$label}</td>
        <td style='padding:12px 16px;border-bottom:1px solid #e5e0d8;color:#2b2b2b;'>" . nl2br($safeVal) . "</td>
    </tr>";
    $plainBody .= "{$label}: {$safeVal}\n";
}

$htmlBody = "<!DOCTYPE html>
<html>
<head><meta charset='UTF-8'></head>
<body style='margin:0;padding:24px;background:#faf9f6;font-family:Arial,sans-serif;'>
  <div style='max-width:640px;margin:0 auto;background:#ffffff;border:1px solid #e5e0d8;border-top:5px solid #800a0f;'>
    <div style='padding:24px 28px;background:#800a0f;color:#ffffff;'>
      <div style='font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#f3e4b8;font-weight:700;margin-bottom:6px;'>{$COMPANY_NAME} &bull; Lead Notification</div>
      <h2 style='margin:0;font-size:20px;color:#ffffff;'>{$SUBJECT_PREFIX}</h2>
      <p style='margin:6px 0 0;font-size:13px;color:#f8e9e9;'>Hit <strong>Reply</strong> in your email client to respond directly to <strong>{$fullName}</strong> ({$email}).</p>
    </div>
    <div style='padding:24px 28px;'>
      <table width='100%' cellpadding='0' cellspacing='0' style='border-collapse:collapse;font-size:14px;border:1px solid #e5e0d8;'>
        {$htmlRows}
      </table>
      <div style='margin-top:22px;text-align:center;'>
        <a href='mailto:{$email}?subject=" . rawurlencode("Re: Your {$typeLabel} with {$COMPANY_NAME}") . "' style='display:inline-block;padding:12px 24px;background:#800a0f;color:#ffffff;text-decoration:none;font-weight:700;font-size:14px;margin-right:10px;border-radius:999px;'>Reply to {$fullName}</a>
        <a href='tel:" . preg_replace('/[^0-9+]/', '', $phone) . "' style='display:inline-block;padding:12px 24px;background:#c7a856;color:#1a1a1a;text-decoration:none;font-weight:700;font-size:14px;border-radius:999px;'>Call {$phone}</a>
      </div>
    </div>
  </div>
</body>
</html>";

$mapsUrl      = 'https://www.google.com/maps/search/?api=1&query=Karthikeya+Rock+Palms+Sy.No+347%2FP+Dundigal+Gandimaisamma+Mandal+Telangana+501401';
$greetingName = $firstName !== '' ? $firstName : $fullName;
$clientSubject = $formType === 'CONTACT_US'
    ? "Enquiry Received — {$COMPANY_NAME}"
    : ($formType === 'BROCHER_REQUEST'
        ? "Rock Palms Brochure — {$COMPANY_NAME}"
        : "Booking Confirmed — {$COMPANY_NAME}");
$clientLeadLine = $formType === 'CONTACT_US'
    ? 'We received your message. Our team will get back to you shortly.'
    : ($formType === 'BROCHER_REQUEST'
        ? "We received your brochure request for Rock Palms Abound Serenity. Our team will reach out shortly."
        : 'Your site visit request for Rock Palms Abound Serenity is confirmed. Our team will reach out shortly.');

$dateBorderStyle = $preferredDate !== '' ? 'border-bottom:1px solid #ECE7DF;' : '';
$clientDateRow = $preferredDate !== ''
    ? "<tr>
            <td style='padding:14px 18px;font-size:12px;font-weight:600;text-transform:uppercase;letter-spacing:0.7px;color:#7A746B;'>Preferred Date</td>
            <td style='padding:14px 18px;font-size:14px;font-weight:600;color:#1A1A1A;text-align:right;'>{$preferredDate}</td>
          </tr>"
    : '';

$clientHtmlBody = "<!DOCTYPE html>
<html lang='en'>
<head><meta charset='UTF-8'><meta name='viewport' content='width=device-width,initial-scale=1.0'></head>
<body style='margin:0;padding:28px 16px;background-color:#FAF9F6;font-family:-apple-system,BlinkMacSystemFont,\"Segoe UI\",Roboto,Helvetica,Arial,sans-serif;color:#1A1A1A;-webkit-font-smoothing:antialiased;'>
  <table role='presentation' width='100%' cellpadding='0' cellspacing='0' style='max-width:540px;margin:0 auto;background-color:#FFFFFF;border:1px solid #EAE5DC;border-radius:16px;overflow:hidden;'>
    <tr>
      <td style='height:4px;background-color:#800a0f;font-size:0;line-height:0;'>&nbsp;</td>
    </tr>
    <tr>
      <td style='padding:32px 32px 24px;'>
        <p style='margin:0 0 10px;font-size:11px;font-weight:700;letter-spacing:1.6px;text-transform:uppercase;color:#800a0f;'>{$COMPANY_NAME} &middot; {$COMPANY_TAGLINE}</p>
        <h1 style='margin:0 0 12px;font-size:26px;font-weight:700;line-height:1.2;color:#1A1A1A;letter-spacing:-0.3px;'>Thank you, {$greetingName}.</h1>
        <p style='margin:0;font-size:15px;line-height:1.6;color:#5C5C5C;'>{$clientLeadLine}</p>
      </td>
    </tr>
    <tr>
      <td style='padding:0 32px 24px;'>
        <table role='presentation' width='100%' cellpadding='0' cellspacing='0' style='background-color:#FAF9F6;border:1px solid #ECE7DF;border-radius:12px;border-collapse:separate;'>
          <tr>
            <td style='padding:14px 18px;font-size:12px;font-weight:600;text-transform:uppercase;letter-spacing:0.7px;color:#7A746B;border-bottom:1px solid #ECE7DF;width:38%;'>Request</td>
            <td style='padding:14px 18px;font-size:14px;font-weight:600;color:#1A1A1A;border-bottom:1px solid #ECE7DF;text-align:right;'>{$typeLabel}</td>
          </tr>
          <tr>
            <td style='padding:14px 18px;font-size:12px;font-weight:600;text-transform:uppercase;letter-spacing:0.7px;color:#7A746B;{$dateBorderStyle}'>Phone</td>
            <td style='padding:14px 18px;font-size:14px;font-weight:600;color:#1A1A1A;{$dateBorderStyle}text-align:right;'>{$phone}</td>
          </tr>
          {$clientDateRow}
        </table>
      </td>
    </tr>
    <tr>
      <td style='padding:0 32px 28px;'>
        <table role='presentation' cellpadding='0' cellspacing='0'>
          <tr>
            <td style='padding-right:10px;'>
              <a href='tel:+919526456789' style='display:inline-block;padding:11px 20px;background-color:#800a0f;color:#FFFFFF;text-decoration:none;font-size:13px;font-weight:600;border-radius:999px;'>Call +91 952 645 6789</a>
            </td>
            <td>
              <a href='{$mapsUrl}' style='display:inline-block;padding:10px 18px;background-color:#FFFFFF;color:#1A1A1A;text-decoration:none;font-size:13px;font-weight:600;border:1px solid #D8D2C8;border-radius:999px;'>Get Directions</a>
            </td>
          </tr>
        </table>
      </td>
    </tr>
    <tr>
      <td style='padding:18px 32px 24px;border-top:1px solid #ECE7DF;background-color:#FCFBF9;'>
        <p style='margin:0 0 4px;font-size:12px;line-height:1.55;color:#6E6A63;'><strong style='color:#2B2B2B;'>Dundigal Site &amp; Sales Office:</strong> Sy.No 347/P, Dundigal, Gandimaisamma Mandal, Telangana 501401</p>
        <p style='margin:0;font-size:12px;line-height:1.55;color:#6E6A63;'>
          <a href='tel:+919526456789' style='color:#800a0f;text-decoration:none;font-weight:600;'>+91 952 645 6789</a> &middot;
          <a href='tel:+918637774777' style='color:#800a0f;text-decoration:none;font-weight:600;'>+91 863 777 4777</a> &middot;
          <a href='mailto:sales@karthikeya.net' style='color:#800a0f;text-decoration:none;'>sales@karthikeya.net</a>
        </p>
      </td>
    </tr>
  </table>
</body>
</html>";

$clientPlainBody = "Thank you, {$greetingName}.\n\n{$clientLeadLine}\n\nRequest: {$typeLabel}\nPhone: {$phone}\n"
    . ($preferredDate !== '' ? "Preferred Date: {$preferredDate}\n" : '')
    . "\nCall: {$COMPANY_PHONE}\nEmail: sales@karthikeya.net\nDundigal Site & Sales Office: Sy.No 347/P, Dundigal, Gandimaisamma Mandal, Telangana 501401\n";

// ===========================================================
// 4) SEND EMAIL VIA PHPMailer / SMTP (Port 465 SSL + 587 TLS Fallback)
// ===========================================================
function configureMailer(string $host, string $user, string $pass, int $port, string $secure): PHPMailer {
    $m = new PHPMailer(true);
    $m->isSMTP();
    $m->Host       = $host;
    $m->SMTPAuth   = true;
    $m->Username   = $user;
    $m->Password   = $pass;
    $m->SMTPSecure = $secure;
    $m->Port       = $port;
    $m->CharSet    = 'UTF-8';
    $m->Timeout    = 20;
    $m->SMTPOptions = [
        'ssl' => [
            'verify_peer'       => false,
            'verify_peer_name'  => false,
            'allow_self_signed' => true,
        ],
    ];
    return $m;
}

try {
    try {
        $mail = configureMailer($SMTP_HOST, $SMTP_USERNAME, $SMTP_PASSWORD, 465, PHPMailer::ENCRYPTION_SMTPS);
        $mail->setFrom($FROM_EMAIL, $FROM_NAME);
        $mail->addAddress($TO_EMAIL, $TO_NAME);
        $mail->addReplyTo($emailRaw, $fullName);
        $mail->isHTML(true);
        $mail->Subject = "{$SUBJECT_PREFIX} — {$fullName}";
        $mail->Body    = $htmlBody;
        $mail->AltBody = $plainBody;
        $mail->send();
    } catch (Exception $sslEx) {
        $mail = configureMailer($SMTP_HOST, $SMTP_USERNAME, $SMTP_PASSWORD, 587, PHPMailer::ENCRYPTION_STARTTLS);
        $mail->setFrom($FROM_EMAIL, $FROM_NAME);
        $mail->addAddress($TO_EMAIL, $TO_NAME);
        $mail->addReplyTo($emailRaw, $fullName);
        $mail->isHTML(true);
        $mail->Subject = "{$SUBJECT_PREFIX} — {$fullName}";
        $mail->Body    = $htmlBody;
        $mail->AltBody = $plainBody;
        $mail->send();
    }

    // Send automatic thank-you confirmation email to the visitor's email ID
    try {
        try {
            $clientMail = configureMailer($SMTP_HOST, $SMTP_USERNAME, $SMTP_PASSWORD, 465, PHPMailer::ENCRYPTION_SMTPS);
            $clientMail->setFrom($FROM_EMAIL, $FROM_NAME);
            $clientMail->addAddress($emailRaw, $fullName);
            $clientMail->addReplyTo($TO_EMAIL, $TO_NAME);
            $clientMail->isHTML(true);
            $clientMail->Subject = $clientSubject;
            $clientMail->Body    = $clientHtmlBody;
            $clientMail->AltBody = $clientPlainBody;
            $clientMail->send();
        } catch (Exception $clientSslEx) {
            $clientMail = configureMailer($SMTP_HOST, $SMTP_USERNAME, $SMTP_PASSWORD, 587, PHPMailer::ENCRYPTION_STARTTLS);
            $clientMail->setFrom($FROM_EMAIL, $FROM_NAME);
            $clientMail->addAddress($emailRaw, $fullName);
            $clientMail->addReplyTo($TO_EMAIL, $TO_NAME);
            $clientMail->isHTML(true);
            $clientMail->Subject = $clientSubject;
            $clientMail->Body    = $clientHtmlBody;
            $clientMail->AltBody = $clientPlainBody;
            $clientMail->send();
        }
    } catch (Exception $clientEx) {
        error_log('Visitor confirmation email error: ' . $clientEx->getMessage());
    }

    echo json_encode([
        'success' => true,
        'status'  => 'success',
        'message' => 'Thank you! We have received your details and sent a confirmation to your email. Our team will get in touch with you as soon as possible.',
    ]);
} catch (Exception $e) {
    http_response_code(500);
    echo json_encode([
        'success' => false,
        'status'  => 'error',
        'message' => 'Sorry, something went wrong while sending your enquiry. Please call us at ' . $COMPANY_PHONE . ' or email sales@karthikeya.net.',
        'debug'   => isset($mail) ? $mail->ErrorInfo : $e->getMessage(),
    ]);
}
