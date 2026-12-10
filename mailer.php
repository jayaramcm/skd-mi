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
$SMTP_HOST       = getenv('SMTP_HOST') ?: 'smtp.gmail.com'; // Switch to 'smtpout.secureserver.net' when using sales@karthikeya.net
$SMTP_PORT       = (int)(getenv('SMTP_PORT') ?: 465);
$SMTP_SECURE     = $SMTP_PORT === 587 ? PHPMailer::ENCRYPTION_STARTTLS : PHPMailer::ENCRYPTION_SMTPS;
$SMTP_USERNAME   = getenv('SMTP_USER') ?: 'jayaramcm.envizon@gmail.com';
$SMTP_PASSWORD   = getenv('SMTP_PASS') ?: 'YOUR_SMTP_APP_PASSWORD'; // Set on server only — never commit real passwords

$FROM_EMAIL      = getenv('SMTP_FROM') ?: 'jayaramcm.envizon@gmail.com';
$FROM_NAME       = 'Sri Karthikeya Developers';

$TO_EMAIL        = getenv('SMTP_TO') ?: 'jayaramcm.envizon@gmail.com';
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

$clientSubject = "Thank You — We Received Your Request | {$COMPANY_NAME}";
$clientHtmlBody = "<!DOCTYPE html>
<html>
<head><meta charset='UTF-8'></head>
<body style='margin:0;padding:24px;background:#faf9f6;font-family:Arial,sans-serif;'>
  <div style='max-width:620px;margin:0 auto;background:#ffffff;border:1px solid #e5e0d8;border-top:5px solid #c7a856;'>
    <div style='padding:24px 28px;background:#800a0f;color:#ffffff;'>
      <div style='font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#f3e4b8;font-weight:700;margin-bottom:6px;'>{$COMPANY_NAME}</div>
      <h2 style='margin:0;font-size:20px;color:#ffffff;'>Thank You for Contacting {$COMPANY_NAME}</h2>
      <p style='margin:6px 0 0;font-size:13px;color:#f8e9e9;'>{$COMPANY_TAGLINE}</p>
    </div>
    <div style='padding:24px 28px;color:#2b2b2b;font-size:14px;line-height:1.65;'>
      <p>Dear <strong>{$fullName}</strong>,</p>
      <p>Thank you for reaching out to <strong>{$COMPANY_NAME}</strong>. We have received your details and our team will get in touch with you as soon as possible.</p>
      <div style='background:#faf9f6;border-left:4px solid #800a0f;padding:14px 18px;margin:18px 0;'>
        <div><strong>Request Type:</strong> {$typeLabel}</div>
        <div><strong>Contact Phone:</strong> {$phone}</div>
        <div><strong>Email:</strong> {$email}</div>"
        . ($preferredDate !== '' ? "<div><strong>Preferred Visit Date:</strong> {$preferredDate}</div>" : '')
        . "
      </div>
      <p>For immediate assistance, reach us directly at <strong>{$COMPANY_PHONE}</strong> or reply to this email.</p>
      <p style='font-size:13px;color:#5c5c5c;'><strong>Dundigal Site &amp; Sales Office:</strong> Sy.No 347/P, Dundigal, Gandimaisamma Mandal, Telangana 501401<br><strong>Corporate Office:</strong> Ground Floor, Narendra Complex, Praneeth Antilia Road, Bachupally, Hyderabad &ndash; 500090</p>
      <p style='margin-top:20px;margin-bottom:0;'>Warm regards,<br><strong>{$COMPANY_NAME} Team</strong><br><a href='mailto:sales@karthikeya.net' style='color:#800a0f;'>sales@karthikeya.net</a></p>
    </div>
  </div>
</body>
</html>";

$clientPlainBody = "Dear {$fullName},\n\nThank you for reaching out to {$COMPANY_NAME} ({$COMPANY_TAGLINE}).\nWe have received your details and our team will get in touch with you as soon as possible.\n\nRequest Type: {$typeLabel}\nPhone: {$phone}\n"
    . ($preferredDate !== '' ? "Preferred Visit Date: {$preferredDate}\n" : '')
    . "\nFor immediate assistance:\nPhone: {$COMPANY_PHONE}\nEmail: sales@karthikeya.net\n\nWarm regards,\n{$COMPANY_NAME} Team\n";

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
