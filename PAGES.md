# Static Pages release checklist

The prepared URL is **https://aimodelstart.github.io/gguf-inspector/**. The release copy has one matching self-canonical, an explicit index/follow directive, and a sitemap listing that URL only. The URL is a deployment target, not a claim that the page is already hosted or indexed.

If publishing a site-only folder, keep `index.html`, `inspector.js`, `samples.js`, `browser.js`, `robots.txt`, and `sitemap.xml`. If publishing from the repository root, the source, license, CLI, docs and tiny synthetic fixtures can remain in place. No package installation or pretrained model files are required.

1. Verify the configured HTTPS URL and project directory. Test the exact public page, not just a build preview.
2. As a signed-out visitor, run the example, select synthetic files, and check that the article link opens. Inspect the page and runtime requests to confirm that the scripts are loaded from the project host and that file selection sends nothing.
3. Check the live canonical, robots meta tag, and response headers. A directive at the origin's `/robots.txt` governs crawlers; the project-level `/gguf-inspector/robots.txt` is not authoritative on the shared Pages origin. Do not change origin-wide settings for a project site.
4. Verify that the sitemap XML is served, resolves to the final HTTPS canonical and lists only this tool. Sitemap availability and index eligibility are not proof of search indexing.
