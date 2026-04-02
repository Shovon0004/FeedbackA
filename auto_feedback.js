#!/usr/bin/env node

require("dotenv").config();
const { chromium } = require("playwright");
const readline = require("readline");

const BASE = "https://adamasknowledgecity.ac.in";
const DELAY = 500; // ms between submissions

// Helper to ask user for input
function askQuestion(query, isPassword = false) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });

    // Mute output for password typing
    if (isPassword) {
      rl.stdoutMuted = true;
      rl._writeToOutput = function (stringToWrite) {
        if (rl.stdoutMuted && stringToWrite !== "\r\n" && stringToWrite !== "\n") {
          rl.output.write("*");
        } else {
          rl.output.write(stringToWrite);
        }
      };
    }

    rl.question(query, (answer) => {
      rl.close();
      if (isPassword) console.log(); // Print newline after password
      resolve(answer);
    });
  });
}

(async () => {
  console.log("🎓 Adamas Academic Feedback Auto-Submitter");
  console.log("==========================================");
  
  // Prefer command-line arguments, then .env/environment variables
  let regNo = process.argv[2] || process.env.REGISTRATION_NO;
  let password = process.argv[3] || process.env.PASSWORD;

  if (regNo && password) {
    if (process.argv[2]) {
        console.log("✅ Credentials loaded from command-line arguments.");
    } else {
        console.log("✅ Credentials loaded securely from environment variables / .env");
    }
  } else {
    // If not provided, prompt the user! This makes the tool very student-friendly.
    if (!regNo) regNo = await askQuestion("Enter your Registration No: ");
    if (!password) password = await askQuestion("Enter your Password: ", true);
  }
  console.log("==========================================\n");

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  const page = await context.newPage();

  // ── Step 1: Go to dashboard ──
  console.log("🔗 Navigating to dashboard...");
  await page.goto(BASE + "/student/dashboard", { waitUntil: "networkidle" });

  // Check if we're on login page
  const url = page.url();
  if (url.includes("login") || url.includes("Login")) {
    console.log("🔐 Login required. Automatically logging in...");
    await page.fill('input[name="registration_no"]', regNo);
    await page.fill('input[name="password"]', password);
    await page.click('button[name="login"], input[name="login"], #login_btn');
    
    // Wait for dashboard to load after login
    await page.waitForURL("**/dashboard**", { timeout: 120000 });
    console.log("✅ Login successful!");
  }

  await page.waitForTimeout(2000);
  console.log("📊 On dashboard. Discovering pending feedback...");

  // ── Step 2: Discover all pending feedback items ──
  // Click each subject card to open modals and extract giveFeedback() calls
  const allFeedbackItems = await page.evaluate(async () => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const allItems = [];
    const regex =
      /giveFeedback\(\s*'?(\d+)'?\s*,\s*'?(\d+)'?\s*,\s*'([^']*)'\s*,\s*'([^']*)'\s*,\s*'?(\d+)'?\s*,\s*'([^']*)'/g;

    // First check current page HTML
    let m;
    const pageHTML = document.documentElement.outerHTML;
    while ((m = regex.exec(pageHTML)) !== null) {
      allItems.push({
        attendanceHeaderId: m[1],
        periodId: m[2],
        subjectName: m[3],
        attendDate: m[4],
        subjectId: m[5],
        subjectCode: m[6],
      });
    }

    if (allItems.length > 0) return allItems;

    // If none found, click each subject progress element to open modals
    const clickTargets = document.querySelectorAll("[onclick]");
    for (const el of clickTargets) {
      const oc = el.getAttribute("onclick");
      if (!oc || (!oc.includes("subject") && !oc.includes("Subject") && !oc.includes("feedback") && !oc.includes("Feedback") && !oc.includes("Modal")))
        continue;

      try {
        el.click();
        await sleep(1000);

        // Extract from any visible modal
        const modals = document.querySelectorAll(".modal");
        for (const modal of modals) {
          const mHtml = modal.innerHTML;
          const r2 = new RegExp(regex.source, "g");
          while ((m = r2.exec(mHtml)) !== null) {
            allItems.push({
              attendanceHeaderId: m[1],
              periodId: m[2],
              subjectName: m[3],
              attendDate: m[4],
              subjectId: m[5],
              subjectCode: m[6],
            });
          }
        }

        // Close modal
        const closeBtn = document.querySelector(
          '.modal .close, [data-dismiss="modal"], .btn-close'
        );
        if (closeBtn) closeBtn.click();
        await sleep(400);
      } catch (e) {
        // ignore
      }
    }

    // Deduplicate
    const seen = new Set();
    return allItems.filter((item) => {
      const key = item.attendanceHeaderId + "-" + item.attendDate;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  });

  const studentDetailsId = await page.evaluate(() => {
    try {
      if (typeof giveFeedback === 'function') {
        const m = giveFeedback.toString().match(/studentDetailsId\s*=\s*(\d+)/);
        if (m) return m[1];
      }
    } catch(e) {}
    return '9946'; // fallback
  });

  console.log(`\n📋 Found ${allFeedbackItems.length} pending feedback items.`);
  console.log(`👤 Assigned studentDetailsId: ${studentDetailsId}\n`);

  if (allFeedbackItems.length === 0) {
    console.log("✅ No pending feedback found! Everything may already be submitted.");
    await browser.close();
    return;
  }

  // ── Step 3: Submit each feedback ──
  let success = 0;
  let fail = 0;

  for (let i = 0; i < allFeedbackItems.length; i++) {
    const item = allFeedbackItems[i];
    const label = `(${i + 1}/${allFeedbackItems.length}) ${item.subjectName} — ${item.attendDate}`;

    try {
      // Navigate to the feedback form
      const feedbackUrl =
        `${BASE}/student/academicfeedback/give-feedback/4/${studentDetailsId}` +
        `?attendDate=${item.attendDate}` +
        `&subjectId=${item.subjectId}` +
        `&subjectCode=${item.subjectCode}` +
        `&subjectName=${encodeURIComponent(item.subjectName)}` +
        `&periodId=${item.periodId}` +
        `&attendanceHeaderId=${item.attendanceHeaderId}`;

      await page.goto(feedbackUrl, { waitUntil: "domcontentloaded", timeout: 15000 });

      // Check if form exists
      const formExists = await page.$("form");
      if (!formExists) {
        console.log(`  ⚠️  SKIP ${label} — no form found`);
        fail++;
        continue;
      }

      // Fill the form with best responses
      await page.evaluate(() => {
        // Select "Yes" for all radio buttons (class conducted, study materials)
        const yesRadios = document.querySelectorAll('input[type="radio"][id^="yes"]');
        yesRadios.forEach((r) => {
          r.checked = true;
          r.dispatchEvent(new Event("change", { bubbles: true }));
        });

        // Set all sliders/range inputs to max (5)
        const sliders = document.querySelectorAll('input[type="range"], .slider');
        sliders.forEach((s) => {
          if (s.tagName === "INPUT") {
            s.value = s.max || "5";
            s.dispatchEvent(new Event("input", { bubbles: true }));
            s.dispatchEvent(new Event("change", { bubbles: true }));
          }
        });

        // Ensure hidden feed_val inputs get the right values
        // The form uses feed_val[0][0]='y', [0][1]='5', [0][2]='5', [0][3]='5', [0][4]='y'
        const feedInputs = document.querySelectorAll('input[name^="feed_val"]');
        feedInputs.forEach((input) => {
          const match = input.name.match(/feed_val\[(\d+)\]\[(\d+)\]/);
          if (match) {
            const idx = parseInt(match[2]);
            if (idx === 0 || idx === 4) {
              input.value = "y";
            } else {
              input.value = "5";
            }
          }
        });
      });

      // Submit the form
      const { submitted, alreadySubmitted } = await page.evaluate(() => {
        const already = document.querySelector('.feedback-already-given');
        if (already) {
            return { submitted: true, alreadySubmitted: true };
        }
        const form = document.querySelector('form');
        if (form) {
          form.submit();
          return { submitted: true, alreadySubmitted: false };
        }
        return { submitted: false };
      });

      if (!submitted) {
        throw new Error("Could not find form to submit");
      }
      
      if (alreadySubmitted) {
        console.log(`  ⏩  ${label} — Already submitted`);
        success++;
        await page.waitForTimeout(DELAY);
        continue;
      }
      
      // Wait for navigation after submission
      await page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 15000 }).catch(() => {});
      
      // Additional short wait to let backend process
      await page.waitForTimeout(1000);

      success++;
      console.log(`  ✅ ${label}`);
    } catch (err) {
      fail++;
      console.log(`  ❌ ${label} — ${err.message}`);
    }

    // Small delay to avoid overwhelming the server
    await page.waitForTimeout(DELAY);
  }

  // ── Summary ──
  console.log("\n" + "═".repeat(50));
  console.log(`🏁 DONE!  ✅ ${success} submitted  |  ❌ ${fail} failed  |  Total: ${allFeedbackItems.length}`);
  console.log("═".repeat(50));

  // Go back to dashboard to show results
  await page.goto(BASE + "/student/dashboard", { waitUntil: "networkidle" });
  console.log("\n🔄 Dashboard refreshed. Check the browser window for updated progress.");

  // Keep browser open for 10 seconds so user can see
  await page.waitForTimeout(10000);
  await browser.close();
})();
