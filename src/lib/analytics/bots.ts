/*
 * Crawlers, link previewers and uptime checkers run the page's JavaScript too.
 * Shared by the browser (so a robot never makes the request, which keeps it off
 * the Vercel allowance) and by /api/track (for anything that posts directly).
 */
export const BOT_UA =
  /bot|crawl|spider|slurp|headless|lighthouse|pagespeed|gtmetrix|pingdom|uptime|facebookexternalhit|curl|wget|python|axios|node-fetch|undici|go-http|java\/|httpclient|okhttp|semrush|ahrefs|mj12|dataforseo|petal|bytespider|googleother|google-inspectiontool|mediapartners|adsbot/i;
