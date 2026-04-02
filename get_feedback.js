const { chromium } = require("playwright");
(async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto("https://adamasknowledgecity.ac.in/student/dashboard");
  if (page.url().includes("login") || page.url().includes("Login")) {
    await page.fill('input[name="registration_no"]', "AU/2023/0009191");
    await page.fill('input[name="password"]', "#313704#Sh");
    const loc = page.locator('button[name="login"], input[name="login"], #login_btn');
    await loc.first().click();
    await page.waitForURL("**/dashboard**");
  }

  // Intercept giving feedback
  await page.route("**/giveFeedback*", async route => {
      console.log('Intercepted:', route.request().url());
      const postData = route.request().postData();
      console.log('PostData:', postData);
      route.continue();
  });
  
  await page.evaluate(async () => {
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const clickTargets = document.querySelectorAll("[onclick]");
    for (const el of clickTargets) {
      if (el.getAttribute("onclick").includes("Subject") || el.getAttribute("onclick").includes("subject")) {
        el.click();
        await sleep(1500);
        break;
      }
    }
  });

  const feedbackUrls = await page.evaluate(() => {
    const elements = document.querySelectorAll('[onclick*="giveFeedback"]');
    return Array.from(elements).map(e => e.outerHTML);
  });
  console.log(feedbackUrls.slice(0, 2).join("\n"));
  
  await page.evaluate(() => {
      const elements = document.querySelectorAll('[onclick*="giveFeedback"]');
      if (elements.length) elements[0].click();
  });
  
  await page.waitForTimeout(3000);
  console.log("URL is now:", page.url());
  const body = await page.content();
  console.log("Body length:", body.length);
  const forms = await page.evaluate(() => Array.from(document.querySelectorAll("form")).map(f => f.action || f.id || f.className));
  console.log("Forms:", forms);
  await browser.close();
})();
