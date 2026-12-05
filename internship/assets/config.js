/*
 * CodeBuzz Internship — front-end configuration
 * ------------------------------------------------
 * apiBase: the public URL of the Cloud Run API (no trailing slash).
 *
 * When the page is opened from localhost, it talks to the API running
 * locally on port 8080 so you can test without deploying.
 */
(function () {
  var isLocal = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  window.CB_INTERNSHIP = {
    apiBase: isLocal ? 'http://localhost:8080' : 'https://cb-internship-api-xms23mbk5a-ul.a.run.app',
    internshipDays: 14,          // 2 weeks, start and end dates included
    // Scheduled batch start dates: a new 2-week batch every Monday, 16 Nov 2026 → 11 Jan 2027.
    // Keep in sync with internship/index.html and INTERNSHIP_BATCHES in the API's deploy.ps1
    batches: ['2026-11-16', '2026-11-23', '2026-11-30', '2026-12-07', '2026-12-14',
              '2026-12-21', '2026-12-28', '2027-01-04', '2027-01-11'],
    // Batches closed early (full) even though they haven't started yet: shown as "closed" on the
    // landing page and in the registration form. Started batches close automatically.
    closedBatches: ['2026-12-07'],
    // Registration for a batch closes this many days before it starts (1 = the day before), to send emails and prepare
    closeDaysBefore: 1,
    feeInr: 2000,                // fallbacks only: the live prices come from the API (/pricing)
    hardcopyFeeInr: 150,         // optional printed certificate, courier included
    referralRewardInr: 100,      // cashback per referred student who pays (keep in sync with the API)
    paymentsEnabled: true,       // false = Pay button disabled with a "payment window will be enabled soon" note (set true when Razorpay is ready)
    // Certificate template (assets/certificate.js). Students download it once an admin enables it.
    certificate: {
      program: 'CodeBuzz AI Internship Program',
      description: 'A two-week virtual internship with structured technical learning and the successful completion of a hands-on project.',
      keyAreas: ['Programming Fundamentals', 'System Design', 'AI Fundamentals', 'Hands-on Project'],   // the "Key Areas Covered" bar
      signatoryName: '',                             // no person's name on the certificate: it is issued by CodeBuzz.ai
      signatoryTitle: 'CodeBuzz.ai',                 // printed bottom-left under "Issued by"
      signatureImage: '',                            // optional: path to a transparent PNG of the signature, e.g. 'assets/signature.png'
      verifyUrl: 'codebuzz.ai/internship/verify'     // printed in small type on every certificate
    }
  };
})();
