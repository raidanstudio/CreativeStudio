const REPO_URL = "https://github.com/raidanstudio/CreativeStudio";
const securityHeaders = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "X-Frame-Options": "DENY",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; img-src 'self' data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  "Cache-Control": "private, no-store"
};
const html = `<!doctype html>
<html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Raidan Studio — مركز الروابط</title>
<style>
:root{color-scheme:dark;--bg:#0b1020;--panel:#131b2d;--line:#27344b;--text:#e9eef8;--muted:#aab7ca;--accent:#83b7ff;--ok:#65d6a0;--wait:#f1c879}
*{box-sizing:border-box}body{margin:0;background:radial-gradient(circle at 85% 0,#182849 0,transparent 38%),var(--bg);color:var(--text);font:16px/1.65 system-ui,-apple-system,"Segoe UI",sans-serif}
main{max-width:1100px;margin:0 auto;padding:42px 22px 70px}header{margin-bottom:30px}h1{font-size:clamp(28px,5vw,42px);margin:0 0 8px}h2{font-size:20px;margin:32px 0 14px}.sub{color:var(--muted);max-width:760px}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(235px,1fr));gap:14px}.card{display:block;text-decoration:none;color:inherit;background:linear-gradient(160deg,#17233a,#111a2b);border:1px solid var(--line);border-radius:14px;padding:17px;min-height:120px;transition:border-color .15s,transform .15s}.card:hover{border-color:var(--accent);transform:translateY(-2px)}.card strong{display:block;font-size:17px;margin-bottom:4px}.card small{display:block;color:var(--muted)}.url{direction:ltr;text-align:left;overflow-wrap:anywhere;color:var(--accent);font-size:12px;margin-top:10px}
.status{display:inline-block;font-size:11px;border:1px solid currentColor;border-radius:20px;padding:1px 8px;margin-top:9px}.live{color:var(--ok)}.planned{color:var(--wait)}.note{margin-top:28px;padding:14px 17px;border:1px solid var(--line);border-radius:12px;color:var(--muted);background:#10192a}footer{margin-top:36px;color:#7f8da4;font-size:12px}
</style></head><body><main>
<header><h1>Raidan Studio</h1><div class="sub">مركز موحد للوصول إلى خدمات الاستوديو، أدوات الإدارة، قواعد المعرفة، ومصادر الإنتاج. لا تُعرض هنا أي مفاتيح أو بيانات اعتماد.</div></header>
<h2>المواقع والملفات</h2><section class="grid">
<a class="card" href="https://raidanstudio.com"><strong>الموقع الرئيسي</strong><small>التعريف بالشركة والخدمات</small><div class="url">raidanstudio.com</div><span class="status live">نشط</span></a>
<a class="card" href="https://assets.raidanstudio.com"><strong>مكتبة الأصول العامة</strong><small>ملفات الإنتاج المعتمدة للنشر</small><div class="url">assets.raidanstudio.com</div><span class="status live">R2</span></a>
<a class="card" href="https://production.raidanstudio.com"><strong>Production Assets</strong><small>نطاق R2 الحالي للأصول العامة</small><div class="url">production.raidanstudio.com</div><span class="status live">نشط</span></a>
<a class="card" href="${REPO_URL}"><strong>CreativeStudio — GitHub</strong><small>تعليمات Codex، المعمارية، وخطة التنفيذ (مستودع خاص)</small><div class="url">github.com/raidanstudio/CreativeStudio</div><span class="status live">خاص</span></a>
<a class="card" href="https://linear.app"><strong>Linear</strong><small>خارطة الطريق والمهام والاعتماديات</small><div class="url">linear.app</div><span class="status live">Workspace</span></a>
<a class="card" href="https://www.notion.so"><strong>Notion</strong><small>المعرفة التشغيلية، أدلة الوكلاء، والإجراءات</small><div class="url">notion.so</div><span class="status live">Workspace</span></a>
</section>
<h2>البنية السحابية والبيانات</h2><section class="grid">
<a class="card" href="https://dash.cloudflare.com"><strong>Cloudflare</strong><small>DNS، Access، Workers، R2</small><div class="url">dash.cloudflare.com</div></a>
<a class="card" href="https://vercel.com/dashboard"><strong>Vercel</strong><small>Sandboxes وDrives والتكاملات</small><div class="url">vercel.com/dashboard</div></a>
<a class="card" href="https://supabase.com/dashboard"><strong>Supabase</strong><small>PostgreSQL وAuth والبيانات التشغيلية</small><div class="url">supabase.com/dashboard</div></a>
<a class="card" href="https://cloud.zilliz.com"><strong>Zilliz Cloud</strong><small>البحث الدلالي وقاعدة المتجهات</small><div class="url">cloud.zilliz.com</div></a>
<a class="card" href="https://console.neo4j.io"><strong>Neo4j Aura</strong><small>العلاقات والذاكرة البيانية</small><div class="url">console.neo4j.io</div></a>
<a class="card" href="https://railway.app"><strong>Railway</strong><small>الخدمات الخلفية والحاويات</small><div class="url">railway.app</div></a>
</section>
<h2>النطاقات المخططة</h2><section class="grid">
<div class="card"><strong>Control Center</strong><small>لوحة الإدارة الخاصة</small><div class="url">studio.raidanstudio.com</div><span class="status planned">بانتظار النشر</span></div>
<div class="card"><strong>API Gateway</strong><small>واجهات المنصة وبوابة النماذج</small><div class="url">api.raidanstudio.com</div><span class="status planned">بانتظار الخدمة</span></div>
<div class="card"><strong>Agent Runtime</strong><small>تشغيل الوكلاء وتنسيقهم</small><div class="url">agent.raidanstudio.com</div><span class="status planned">بانتظار الخدمة</span></div>
<div class="card"><strong>MCP Gateway</strong><small>بوابة الأدوات والموصلات</small><div class="url">mcp.raidanstudio.com</div><span class="status planned">بانتظار الخدمة</span></div>
<div class="card"><strong>A2A Gateway</strong><small>اتصال الوكلاء ببعضهم</small><div class="url">a2a.raidanstudio.com</div><span class="status planned">بانتظار الخدمة</span></div>
<div class="card"><strong>Router</strong><small>اسم توافق سابق؛ لن يُفعّل قبل حسم بوابة النماذج</small><div class="url">router.raidanstudio.com</div><span class="status planned">غير مفعّل</span></div>
</section>
<div class="note">هذا الدليل محمي عبر Cloudflare Access. حالة «بانتظار النشر» تعني أن اسم النطاق جزء من التصميم فقط، ولا توجد خدمة إنتاجية خلفه حتى الآن. لا تعتمد على أي عنوان غير معلن كنشط.</div>
<footer>Raidan Studio · Private service directory · 2026</footer></main></body></html>`;
export default {
  async fetch(request) {
    const url = new URL(request.url);
    const host = url.hostname.toLowerCase();
    if (request.method !== "GET" && request.method !== "HEAD") return new Response("Method Not Allowed",{status:405,headers:{...securityHeaders,"Allow":"GET, HEAD","Content-Type":"text/plain; charset=utf-8"}});
    if (host === "docs.raidanstudio.com") return Response.redirect(REPO_URL,302);
    if (host !== "links.raidanstudio.com") return new Response("Not Found",{status:404,headers:{...securityHeaders,"Content-Type":"text/plain; charset=utf-8"}});
    if (url.pathname === "/healthz") return new Response(JSON.stringify({status:"ok",service:"links-directory"}),{headers:{...securityHeaders,"Content-Type":"application/json; charset=utf-8"}});
    return new Response(request.method === "HEAD" ? null : html,{headers:{...securityHeaders,"Content-Type":"text/html; charset=utf-8"}});
  }
};
