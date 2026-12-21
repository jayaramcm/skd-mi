# Sri Karthikeya Developers (SKD)

Official website for **Sri Karthikeya Developers** and flagship luxury villa community **Rock Palms Abound Serenity** (Dundigal, Hyderabad).

## Project Structure

- **Pages (Root)**: `index.html`, `about.html`, `ongoing-projects.html`, `completed-projects.html`, `blogs.html`, `contact-us.html`, `privacy-policy.html`, `terms-and-conditions.html`, `admin.html`
- **`assets/css/`**: `styles.css`, `admin.css`
- **`assets/js/`**: `app.js`, `admin.js`
- **`assets/images/`**, **`assets/icons/`**, **`assets/brochure/`**: Site photography, SVG icons, and Rock Palms brochure PDF
- **`api/`**: `mailer.js` (Vercel serverless SMTP form mailer)
- **`PHPMailer/`** & **`mailer.php`**: PHP SMTP mailer for cPanel / PHP hosting
- **`cms_api.php`** & **`data/`**: Blog CMS API and JSON data store
- **`scripts/`**: `server.js` and `cms_generator.js` (local development server: `node scripts/server.js`)
