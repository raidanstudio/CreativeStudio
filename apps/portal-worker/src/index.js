const HTML = "<!doctype html>\n<html lang=\"ar\" dir=\"rtl\">\n<head>\n<meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">\n<meta name=\"theme-color\" content=\"#0b1020\">\n<title>CreativeStudio — Raidan Studio</title>\n<style>\n:root{color-scheme:dark;--bg:#0b1020;--panel:#121b2d;--panel2:#17243a;--line:#263650;--text:#eef3fb;--muted:#9aabc2;--blue:#83b7ff;--green:#60d6a4;--amber:#f2c879;--red:#ff8d8d;--radius:16px}\n*{box-sizing:border-box}body{margin:0;background:radial-gradient(circle at 85% 0,#1b2d4c 0,transparent 30%),var(--bg);color:var(--text);font:14px/1.65 system-ui,-apple-system,\"Segoe UI\",sans-serif}\nbutton,input,select,textarea{font:inherit}button{cursor:pointer;border:1px solid var(--line);border-radius:10px;padding:9px 13px;background:#1b2b45;color:var(--text)}button:hover{border-color:var(--blue)}button.primary{background:#24528b;border-color:#376eac}button.ghost{background:transparent}button.danger{color:var(--red)}button:disabled{opacity:.45;cursor:not-allowed}\n.app{min-height:100vh;display:grid;grid-template-columns:250px minmax(0,1fr)}aside{border-left:1px solid var(--line);background:#0d1525;padding:22px 15px;display:flex;flex-direction:column;gap:20px;position:sticky;top:0;height:100vh}\n.brand{padding:5px 10px 16px;border-bottom:1px solid var(--line)}.brand strong{font-size:20px;display:block}.brand small{color:var(--muted);letter-spacing:.12em;font-size:10px}\n.nav{display:grid;gap:5px}.nav button{text-align:right;background:transparent;border-color:transparent;color:var(--muted);display:flex;align-items:center;gap:10px}.nav button.active,.nav button:hover{background:#192941;color:var(--text);border-color:#2c4363}.nav .ico{width:22px;text-align:center;color:var(--blue)}\n.aside-bottom{margin-top:auto;border-top:1px solid var(--line);padding:14px 10px;color:var(--muted);font-size:12px}\nmain{min-width:0;padding:28px clamp(16px,3vw,42px) 60px;max-width:1600px;width:100%;margin:0 auto}\n.topbar{display:flex;justify-content:space-between;align-items:center;gap:14px;margin-bottom:24px}.topbar h1{font-size:25px;margin:0}.topbar p{margin:4px 0 0;color:var(--muted)}.userbox{display:flex;align-items:center;gap:10px;color:var(--muted);font-size:12px}.userdot{width:9px;height:9px;border-radius:50%;background:var(--green);display:inline-block}\nh2{font-size:17px;margin:0 0 14px}h3{font-size:15px;margin:0 0 10px}.muted{color:var(--muted)}.small{font-size:12px}.grid{display:grid;gap:14px}.stats{grid-template-columns:repeat(5,minmax(0,1fr));margin-bottom:22px}.stat,.panel,.card{background:linear-gradient(155deg,#16243a,#111a2b);border:1px solid var(--line);border-radius:var(--radius);padding:17px}.stat span{color:var(--muted);font-size:12px}.stat strong{display:block;font-size:27px;margin-top:4px;font-variant-numeric:tabular-nums}.layout2{grid-template-columns:minmax(0,1.3fr) minmax(280px,.7fr)}.list{display:grid;gap:9px}.item{padding:12px;border:1px solid var(--line);border-radius:12px;background:#101a2b;display:flex;justify-content:space-between;align-items:center;gap:12px}.item strong{display:block}.item small{color:var(--muted)}\n.badge{display:inline-flex;align-items:center;border:1px solid var(--line);border-radius:999px;padding:2px 9px;font-size:11px;color:var(--muted);white-space:nowrap}.badge.ok{color:var(--green);border-color:#2b6853}.badge.warn{color:var(--amber);border-color:#735d35}.badge.bad{color:var(--red);border-color:#713e4a}.badge.blue{color:var(--blue);border-color:#365d88}\n.tabs{display:flex;flex-wrap:wrap;gap:7px;margin-bottom:18px}.tabs button{padding:7px 11px;font-size:12px}.tabs button.active{background:#23466e;border-color:#3e6e9f}\n.tablewrap{overflow:auto;border:1px solid var(--line);border-radius:12px}table{width:100%;border-collapse:collapse;min-width:650px}th,td{text-align:right;padding:11px 12px;border-bottom:1px solid var(--line);vertical-align:middle}th{font-size:11px;color:var(--muted);font-weight:600;background:#10192a}tr:last-child td{border-bottom:0}tr[data-id]{cursor:pointer}tr[data-id]:hover td{background:#17263b}\nform{display:grid;gap:10px}label{display:grid;gap:5px;color:var(--muted);font-size:12px}input,select,textarea{width:100%;background:#0c1524;border:1px solid var(--line);border-radius:9px;padding:9px 10px;color:var(--text);outline:none}input:focus,select:focus,textarea:focus{border-color:var(--blue)}textarea{min-height:75px;resize:vertical}.formgrid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.formactions{display:flex;gap:8px;align-items:center;flex-wrap:wrap}\n.empty{padding:28px;text-align:center;color:var(--muted);border:1px dashed var(--line);border-radius:12px}.notice{padding:11px 14px;border-radius:10px;background:#182942;border:1px solid #2b4a70;color:#c9d9ed;margin-bottom:14px}.alert{padding:11px 14px;border-radius:10px;margin-bottom:14px;background:#321d27;border:1px solid #75404b;color:#ffd1d1}.alert.success{background:#142c25;border-color:#28654e;color:#b8f1d7}\n.episode-head{display:flex;justify-content:space-between;gap:14px;align-items:flex-start;margin-bottom:16px}.gate{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin:12px 0}.gate div{padding:9px;border:1px solid var(--line);border-radius:10px;font-size:12px}.gate .passed{border-color:#2b6853;color:var(--green)}.gate .waiting{color:var(--amber)}\n.cards3{grid-template-columns:repeat(3,minmax(0,1fr))}.card p{color:var(--muted);margin:7px 0}.toolbar{display:flex;justify-content:space-between;gap:10px;align-items:center;margin-bottom:14px;flex-wrap:wrap}.inline{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.inline select{width:auto;min-width:120px}.right{margin-right:auto}\n@media(max-width:1100px){.stats{grid-template-columns:repeat(3,minmax(0,1fr))}.layout2{grid-template-columns:1fr}}\n@media(max-width:760px){.app{grid-template-columns:1fr}aside{position:relative;height:auto;padding:12px;border-left:0;border-bottom:1px solid var(--line)}.brand{padding:3px 8px 10px}.nav{display:flex;overflow:auto}.nav button{white-space:nowrap}.aside-bottom{display:none}main{padding:18px 13px 40px}.stats{grid-template-columns:repeat(2,minmax(0,1fr))}.cards3{grid-template-columns:1fr}.topbar{align-items:flex-start}.userbox{display:none}.formgrid{grid-template-columns:1fr}.gate{grid-template-columns:1fr}.episode-head{display:block}}\n</style>\n</head>\n<body>\n<div class=\"app\">\n<aside>\n <div class=\"brand\"><strong>Raidan Studio</strong><small>CREATIVE PRODUCTION CONTROL</small></div>\n <nav class=\"nav\" id=\"nav\">\n  <button data-tab=\"overview\" class=\"active\"><span class=\"ico\">◫</span>نظرة عامة</button>\n  <button data-tab=\"series\"><span class=\"ico\">▤</span>المشاريع والسلاسل</button>\n  <button data-tab=\"episodes\"><span class=\"ico\">▣</span>الحلقات والمشاهد</button>\n  <button data-tab=\"characters\"><span class=\"ico\">♙</span>الشخصيات</button>\n  <button data-tab=\"locations\"><span class=\"ico\">⌖</span>المواقع</button>\n  <button data-tab=\"shots\"><span class=\"ico\">◉</span>اللقطات</button>\n  <button data-tab=\"assets\"><span class=\"ico\">▧</span>الأصول والملفات</button>\n  <button data-tab=\"tasks\"><span class=\"ico\">☷</span>المهام والأولويات</button>\n  <button data-tab=\"agents\"><span class=\"ico\">⌘</span>الوكلاء</button>\n  <button data-tab=\"devices\"><span class=\"ico\">⌁</span>الأجهزة المحلية</button>\n  <button data-tab=\"activity\"><span class=\"ico\">◷</span>سجل النشاط</button>\n </nav>\n <div class=\"aside-bottom\">مساحة خاصة · صلاحيات Cloudflare Access<br>سياسة التشغيل: Free-only · Manual execution</div>\n</aside>\n<main>\n <header class=\"topbar\">\n  <div><h1 id=\"pageTitle\">نظرة عامة</h1><p id=\"pageSub\">مركز إدارة الإنتاج الإبداعي — البيانات الحية من قاعدة الاستوديو</p></div>\n  <div class=\"userbox\"><span class=\"userdot\"></span><span id=\"userEmail\">جارٍ التحقق…</span><button id=\"refresh\" class=\"ghost\">تحديث</button></div>\n </header>\n <div id=\"message\"></div>\n <section id=\"content\"><div class=\"empty\">جارٍ تحميل بيانات الاستوديو…</div></section>\n</main>\n</div>\n<script>\n(function(){\n\"use strict\";\nvar $=function(s){return document.querySelector(s)};\nvar state={tab:\"overview\",me:null,dashboard:null,series:[],episodes:[],characters:[],locations:[],shots:[],assets:[],tasks:[],agents:[],nodes:[],activity:[],selectedEpisode:null,detail:null};\nvar titles={overview:\"نظرة عامة\",series:\"المشاريع والسلاسل\",episodes:\"الحلقات والمشاهد\",characters:\"الشخصيات\",locations:\"المواقع\",shots:\"اللقطات\",assets:\"الأصول والملفات\",tasks:\"المهام والأولويات\",agents:\"الوكلاء\",devices:\"الأجهزة المحلية\",activity:\"سجل النشاط\"};\nvar labels={active:\"نشط\",development:\"تطوير\",on_hold:\"متوقف مؤقتاً\",completed:\"مكتمل\",archived:\"مؤرشف\",draft:\"مسودة\",review:\"مراجعة\",approved:\"معتمد\",locked:\"مقفل\",blocked:\"محظور\",planning:\"تخطيط\",in_production:\"قيد الإنتاج\",delivered:\"تم التسليم\",reference_gathering:\"جمع المراجع\",designing:\"تصميم\",not_started:\"لم يبدأ\",backlog:\"قائمة الانتظار\",ready:\"جاهز\",in_progress:\"قيد التنفيذ\",done:\"منجز\",cancelled:\"ملغي\",urgent:\"عاجل\",high:\"مرتفع\",normal:\"عادي\",low:\"منخفض\",planned:\"مخطط\",configured:\"مهيأ\",enabled:\"مفعل\",disabled:\"معطل\",online:\"متصل\",offline:\"غير متصل\"};\nfunction esc(v){return String(v==null?\"\":v).replace(/[&<>\"']/g,function(c){return {\"&\":\"&amp;\",\"<\":\"&lt;\",\">\":\"&gt;\",\"\\\"\":\"&quot;\",\"'\":\"&#39;\"}[c]})}\nfunction badge(v){var c=[\"approved\",\"active\",\"done\",\"online\",\"enabled\",\"completed\"].indexOf(v)>=0?\"ok\":([\"blocked\",\"urgent\",\"offline\",\"disabled\",\"cancelled\"].indexOf(v)>=0?\"bad\":([\"review\",\"planning\",\"backlog\",\"reference_gathering\",\"planned\"].indexOf(v)>=0?\"warn\":\"blue\"));return '<span class=\"badge '+c+'\">'+esc(labels[v]||v||\"—\")+'</span>'}\nfunction fmtDate(v){if(!v)return \"—\";try{return new Intl.DateTimeFormat(\"ar\",{dateStyle:\"medium\"}).format(new Date(v))}catch(_){return v}}\nfunction fmtSize(n){if(!n)return \"—\";var u=[\"B\",\"KB\",\"MB\",\"GB\"],i=0;while(n>=1024&&i<3){n/=1024;i++}return n.toFixed(i?1:0)+\" \"+u[i]}\nasync function api(path,opts){opts=opts||{};opts.headers=opts.headers||{};if(opts.body&&!(opts.body instanceof FormData))opts.headers[\"Content-Type\"]=\"application/json\";var r=await fetch(path,opts);var d;try{d=await r.json()}catch(_){d={message:\"استجابة غير صالحة من الخادم\"}}if(!r.ok)throw new Error(d.message||d.error||(\"HTTP \"+r.status));return d}\nfunction msg(text,ok){$(\"#message\").innerHTML=text?'<div class=\"alert '+(ok?\"success\":\"\")+'\">'+esc(text)+'</div>':\"\"}\nasync function loadBase(){try{var vals=await Promise.all([api(\"/api/me\"),api(\"/api/dashboard\"),api(\"/api/series\"),api(\"/api/episodes\")]);state.me=vals[0].user;state.dashboard=vals[1];state.series=vals[2]||[];state.episodes=vals[3]||[];$(\"#userEmail\").textContent=state.me.email||\"مستخدم موثق\";render()}catch(e){$(\"#content\").innerHTML='<div class=\"alert\">'+esc(e.message)+'</div>';msg(\"تعذر تحميل بيانات المنصة. تحقق من جلسة Cloudflare Access ثم أعد المحاولة.\")}}\nasync function loadTab(){try{if(state.tab===\"characters\")state.characters=await api(\"/api/characters\");if(state.tab===\"locations\")state.locations=await api(\"/api/locations\");if(state.tab===\"shots\")state.shots=await api(\"/api/shots\");if(state.tab===\"assets\")state.assets=await api(\"/api/assets\");if(state.tab===\"tasks\")state.tasks=await api(\"/api/tasks\");if(state.tab===\"agents\")state.agents=await api(\"/api/agents\");if(state.tab===\"devices\")state.nodes=await api(\"/api/nodes\");if(state.tab===\"activity\")state.activity=await api(\"/api/activity\");render()}catch(e){msg(e.message)}}\nfunction setTab(t){state.tab=t;state.selectedEpisode=null;state.detail=null;$(\"#pageTitle\").textContent=titles[t]||\"CreativeStudio\";$(\"#pageSub\").textContent=\"بيانات تشغيلية مباشرة · لا يتم تشغيل الإنتاج تلقائياً\";Array.prototype.forEach.call($(\"#nav\").querySelectorAll(\"button\"),function(b){b.classList.toggle(\"active\",b.dataset.tab===t)});render();loadTab()}\nfunction empty(t){return '<div class=\"empty\">'+esc(t)+'</div>'}\nfunction stat(name,value){return '<div class=\"stat\"><span>'+esc(name)+'</span><strong>'+esc(value==null?0:value)+'</strong></div>'}\nfunction renderOverview(){var d=state.dashboard||{},c=d.counts||{};var series=(d.series||[]).map(function(s){return '<div class=\"item\"><div><strong>'+esc(s.title)+'</strong><small>'+esc(s.logline||\"\")+'</small></div><div class=\"inline\">'+badge(s.status)+'<span class=\"small muted\">'+s.episodes_count+' حلقة</span></div></div>'}).join(\"\");var eps=state.episodes.map(function(e){return '<div class=\"item\"><div><strong>'+esc(e.title)+' — '+esc(e.id)+'</strong><small>النص: '+esc(labels[e.script_status]||e.script_status)+' · '+(e.scene_count||0)+' مشاهد · '+(e.shot_count||0)+' لقطة</small></div><div>'+badge(e.production_status)+'</div></div>'}).join(\"\");$(\"#content\").innerHTML='<div class=\"grid stats\">'+stat(\"السلاسل\",c.series)+stat(\"الحلقات\",c.episodes)+stat(\"الشخصيات\",c.characters)+stat(\"المواقع\",c.locations)+stat(\"اللقطات\",c.shots)+stat(\"الأصول\",c.assets)+stat(\"المهام المفتوحة\",c.open_tasks)+stat(\"الوكلاء المفعلون\",c.enabled_agents)+stat(\"الأجهزة المتصلة\",c.online_nodes)+stat(\"حلقات الإنتاج المقفلة\",c.blocked_episodes)+'</div><div class=\"grid layout2\"><div class=\"panel\"><h2>المشاريع الحالية</h2><div class=\"list\">'+(series||empty(\"لا توجد سلاسل مسجلة\"))+'</div></div><div class=\"panel\"><h2>حالة الحلقات</h2><div class=\"list\">'+(eps||empty(\"لا توجد حلقات\"))+'</div></div></div><div class=\"notice\" style=\"margin-top:14px\">بوابة الإنتاج مفعّلة: لا يمكن بدء الإنتاج قبل اعتماد النص والـ Visual Bible والـ Storyboard. تشغيل الإنتاج يظل يدوياً.</div>'}\nfunction renderSeries(){var rows=state.series.map(function(s){return '<div class=\"card\"><div class=\"toolbar\"><h3>'+esc(s.title)+'</h3>'+badge(s.status)+'</div><p>'+esc(s.logline||\"لا يوجد وصف\")+'</p><div class=\"inline small muted\"><span>'+s.episodes_count+' حلقات</span><span>'+s.characters_count+' شخصيات</span><span>'+s.locations_count+' مواقع</span><span>'+s.assets_count+' أصول</span></div></div>'}).join(\"\");$(\"#content\").innerHTML='<div class=\"grid cards3\">'+(rows||empty(\"لا توجد مشاريع مسجلة\"))+'</div>'}\nfunction renderEpisodes(){if(state.detail){renderEpisodeDetail();return}var rows=state.episodes.map(function(e){return '<tr data-id=\"'+esc(e.id)+'\"><td><strong>'+esc(e.episode_number)+'. '+esc(e.title)+'</strong><div class=\"small muted\">'+esc(e.id)+'</div></td><td>'+badge(e.script_status)+'</td><td>'+badge(e.production_status)+'</td><td>'+esc(e.scene_count||0)+'</td><td>'+esc(e.shot_count||0)+'</td><td><button data-action=\"open-episode\" data-id=\"'+esc(e.id)+'\">التفاصيل</button></td></tr>'}).join(\"\");$(\"#content\").innerHTML='<div class=\"panel\"><div class=\"toolbar\"><h2>الحلقات</h2><span class=\"muted small\">'+state.episodes.length+' حلقة</span></div>'+(rows?'<div class=\"tablewrap\"><table><thead><tr><th>الحلقة</th><th>النص</th><th>الإنتاج</th><th>المشاهد</th><th>اللقطات</th><th></th></tr></thead><tbody>'+rows+'</tbody></table></div>':empty(\"لا توجد حلقات\"))+'</div>'}\nfunction renderEpisodeDetail(){var e=state.detail;if(!e){$(\"#content\").innerHTML=empty(\"جارٍ تحميل الحلقة\");return}var g=e.gate||{};var scenes=(e.scenes||[]).map(function(s){return '<div class=\"item\"><div><strong>'+esc(s.scene_code)+' — '+esc(s.heading)+'</strong><small>'+esc(s.location_name||\"موقع غير محدد\")+' · '+esc(s.time_of_day||\"\")+' · '+esc(s.shots_count||0)+' لقطات</small></div>'+badge(s.status)+'</div>'}).join(\"\");var docs=(e.documents||[]).map(function(d){return '<div class=\"item\"><div><strong>'+esc(d.source_filename||d.document_type)+'</strong><small>'+esc(d.document_type)+' · v'+d.version+' · '+fmtDate(d.created_at)+'</small></div>'+badge(d.status)+'</div>'}).join(\"\");var approvals=(e.approvals||[]).map(function(a){return '<div class=\"item\"><div><strong>'+esc(a.stage)+' — '+esc(a.reviewer)+'</strong><small>'+esc(a.notes||\"\")+'</small></div>'+badge(a.decision)+'</div>'}).join(\"\");$(\"#content\").innerHTML='<div class=\"episode-head\"><div><button class=\"ghost\" data-action=\"back-episodes\">← رجوع للحلقات</button><h2 style=\"margin-top:12px\">'+esc(e.title)+'</h2><p class=\"muted\">'+esc(e.id)+' · '+esc(e.target_resolution)+' · '+esc(e.target_fps)+' FPS</p></div><div>'+badge(e.production_status)+'</div></div><div class=\"panel\"><h2>بوابة الاعتماد</h2><div class=\"gate\"><div class=\"'+(g.writing_approved?\"passed\":\"waiting\")+'\">1. اعتماد النص: '+(g.writing_approved?\"مكتمل\":\"بانتظار الاعتماد\")+'</div><div class=\"'+(g.visual_bible_approved?\"passed\":\"waiting\")+'\">2. Visual Bible: '+(g.visual_bible_approved?\"معتمد\":\"بانتظار الاعتماد\")+'</div><div class=\"'+(g.storyboard_approved?\"passed\":\"waiting\")+'\">3. Storyboard: '+(g.storyboard_approved?\"معتمد\":\"بانتظار الاعتماد\")+'</div></div><div class=\"formactions\"><button data-action=\"approve-stage\" data-stage=\"writing\" data-episode=\"'+esc(e.id)+'\">اعتماد النص</button><button data-action=\"approve-stage\" data-stage=\"visual_bible\" data-episode=\"'+esc(e.id)+'\">اعتماد Visual Bible</button><button data-action=\"approve-stage\" data-stage=\"storyboard\" data-episode=\"'+esc(e.id)+'\">اعتماد Storyboard</button><button class=\"primary\" data-action=\"start-production\" data-episode=\"'+esc(e.id)+'\" '+(g.production_allowed?\"\":\"disabled\")+'>بدء الإنتاج يدوياً</button></div></div><div class=\"grid layout2\" style=\"margin-top:14px\"><div class=\"panel\"><h2>المشاهد</h2><div class=\"list\">'+(scenes||empty(\"لا توجد مشاهد\"))+'</div></div><div class=\"panel\"><h2>المستندات</h2><div class=\"list\">'+(docs||empty(\"لا توجد مستندات مرتبطة\"))+'</div></div></div><div class=\"panel\" style=\"margin-top:14px\"><h2>سجل الاعتمادات</h2><div class=\"list\">'+(approvals||empty(\"لم تسجل اعتمادات بعد\"))+'</div></div><div class=\"notice\" style=\"margin-top:14px\">'+esc(e.notes||\"لا توجد ملاحظات\")+'</div>'}\nfunction renderCharacters(){var rows=state.characters.map(function(c){return '<div class=\"card\"><div class=\"toolbar\"><h3>'+esc(c.display_name)+'</h3>'+badge(c.design_status)+'</div><p>'+esc(c.role||\"\")+'</p><div class=\"small muted\">Rig: '+esc(labels[c.rig_status]||c.rig_status)+'</div><div class=\"formactions\" style=\"margin-top:10px\"><select data-field=\"design_status\" data-character=\"'+esc(c.id)+'\"><option value=\"reference_gathering\">جمع المراجع</option><option value=\"designing\">تصميم</option><option value=\"review\">مراجعة</option><option value=\"approved\">معتمد</option></select><button data-action=\"save-character\" data-id=\"'+esc(c.id)+'\">حفظ الحالة</button></div></div>'}).join(\"\");$(\"#content\").innerHTML='<div class=\"grid cards3\">'+(rows||empty(\"لا توجد شخصيات\"))+'</div>'}\nfunction renderLocations(){var rows=state.locations.map(function(l){return '<div class=\"card\"><div class=\"toolbar\"><h3>'+esc(l.name)+'</h3>'+badge(l.design_status)+'</div><p>'+esc(l.description||\"\")+'</p><div class=\"small muted\">'+esc(l.era||\"\")+'</div><div class=\"formactions\" style=\"margin-top:10px\"><select data-field=\"design_status\" data-location=\"'+esc(l.id)+'\"><option value=\"reference_gathering\">جمع المراجع</option><option value=\"designing\">تصميم</option><option value=\"review\">مراجعة</option><option value=\"approved\">معتمد</option></select><button data-action=\"save-location\" data-id=\"'+esc(l.id)+'\">حفظ الحالة</button></div></div>'}).join(\"\");$(\"#content\").innerHTML='<div class=\"grid cards3\">'+(rows||empty(\"لا توجد مواقع\"))+'</div>'}\nfunction renderShots(){var rows=state.shots.map(function(s){return '<tr><td>'+esc(s.shot_code)+'</td><td>'+esc(s.scene_code)+'</td><td>'+esc(s.framing||\"—\")+'</td><td>'+esc(s.camera_movement||\"—\")+'</td><td>'+badge(s.status)+'</td><td>'+badge(s.approval_state)+'</td></tr>'}).join(\"\");$(\"#content\").innerHTML='<div class=\"panel\"><div class=\"toolbar\"><h2>اللقطات</h2><span class=\"muted small\">'+state.shots.length+' لقطة</span></div>'+(rows?'<div class=\"tablewrap\"><table><thead><tr><th>رمز اللقطة</th><th>المشهد</th><th>الكادر</th><th>حركة الكاميرا</th><th>الحالة</th><th>الاعتماد</th></tr></thead><tbody>'+rows+'</tbody></table></div>':empty(\"لا توجد لقطات\"))+'</div>'}\nfunction renderAssets(){var rows=state.assets.map(function(a){return '<div class=\"item\"><div><strong>'+esc(a.name)+'</strong><small>'+esc(a.asset_type)+' · '+fmtSize(Number(a.size_bytes))+' · '+fmtDate(a.created_at)+'</small></div><div class=\"inline\">'+badge(a.status)+(a.r2_key?'<a href=\"/api/assets/'+encodeURIComponent(a.id)+'/file\" target=\"_blank\"><button>تنزيل</button></a>':\"\")+'</div></div>'}).join(\"\");var opts=state.series.map(function(s){return '<option value=\"'+esc(s.id)+'\">'+esc(s.title)+'</option>'}).join(\"\");$(\"#content\").innerHTML='<div class=\"grid layout2\"><div class=\"panel\"><h2>رفع أصل إلى R2</h2><form id=\"uploadForm\"><label>السلسلة<select name=\"series_id\" required>'+opts+'</select></label><div class=\"formgrid\"><label>نوع الأصل<select name=\"asset_type\"><option value=\"reference\">مرجع</option><option value=\"character\">شخصية</option><option value=\"location\">موقع</option><option value=\"document\">مستند</option><option value=\"image\">صورة</option><option value=\"audio\">صوت</option><option value=\"video\">فيديو</option><option value=\"other\">أخرى</option></select></label><label>الوصف<input name=\"description\" placeholder=\"وصف مختصر (اختياري)\"></label></div><label>الملف<input name=\"file\" type=\"file\" required></label><div class=\"small muted\">الحد الحالي للرفع من المتصفح: 25 MB لكل ملف. الملفات الكبيرة ستدخل في مسار المزامنة المحلي المرحلي.</div><button class=\"primary\" type=\"submit\">رفع إلى التخزين الخاص</button></form></div><div class=\"panel\"><h2>مكتبة الأصول</h2><div class=\"list\">'+(rows||empty(\"لا توجد أصول مسجلة\"))+'</div></div></div>'}\nfunction renderTasks(){var opts=state.series.map(function(s){return '<option value=\"'+esc(s.id)+'\">'+esc(s.title)+'</option>'}).join(\"\");var episodes=state.episodes.map(function(e){return '<option value=\"'+esc(e.id)+'\">'+esc(e.title)+'</option>'}).join(\"\");var rows=state.tasks.map(function(t){return '<div class=\"item\"><div><strong>'+esc(t.title)+'</strong><small>'+esc(t.episode_title||t.phase)+' · '+esc(t.assigned_agent_name||\"غير مسند\")+'</small></div><div class=\"inline\">'+badge(t.priority)+'<select data-task-status=\"'+esc(t.id)+'\"><option value=\"backlog\">قائمة الانتظار</option><option value=\"ready\">جاهز</option><option value=\"in_progress\">قيد التنفيذ</option><option value=\"blocked\">محظور</option><option value=\"review\">مراجعة</option><option value=\"done\">منجز</option><option value=\"cancelled\">ملغي</option></select><button data-action=\"save-task\" data-id=\"'+esc(t.id)+'\">حفظ</button></div></div>'}).join(\"\");$(\"#content\").innerHTML='<div class=\"grid layout2\"><div class=\"panel\"><h2>إنشاء مهمة</h2><form id=\"taskForm\"><label>المشروع / السلسلة<select name=\"series_id\" required>'+opts+'</select></label><label>الحلقة (اختياري)<select name=\"episode_id\"><option value=\"\">بدون حلقة</option>'+episodes+'</select></label><label>عنوان المهمة<input name=\"title\" required maxlength=\"180\"></label><label>التفاصيل<textarea name=\"description\"></textarea></label><div class=\"formgrid\"><label>المرحلة<select name=\"phase\"><option value=\"writing\">الكتابة</option><option value=\"visual_development\">التطوير البصري</option><option value=\"production\">الإنتاج</option><option value=\"review\">المراجعة</option><option value=\"final\">النهائي</option><option value=\"operations\">تشغيل المنصة</option></select></label><label>الأولوية<select name=\"priority\"><option value=\"normal\">عادي</option><option value=\"low\">منخفض</option><option value=\"high\">مرتفع</option><option value=\"urgent\">عاجل</option></select></label></div><button class=\"primary\" type=\"submit\">إضافة المهمة</button></form></div><div class=\"panel\"><h2>قائمة المهام</h2><div class=\"list\">'+(rows||empty(\"لا توجد مهام بعد\"))+'</div></div></div>'}\nfunction renderAgents(){var rows=state.agents.map(function(a){return '<div class=\"item\"><div><strong>'+esc(a.name)+'</strong><small>'+esc(a.role)+' · '+esc(a.provider||\"مزود غير محدد\")+' / '+esc(a.model||\"موديل غير محدد\")+' · '+esc(a.runtime)+'</small></div>'+badge(a.status)+'</div>'}).join(\"\");$(\"#content\").innerHTML='<div class=\"grid layout2\"><div class=\"panel\"><h2>تسجيل وكيل</h2><form id=\"agentForm\"><label>اسم الوكيل<input name=\"name\" required></label><label>الدور<input name=\"role\" required placeholder=\"مثال: مراجعة النصوص\"></label><div class=\"formgrid\"><label>المزود<input name=\"provider\" placeholder=\"مثال: OpenAI\"></label><label>الموديل<input name=\"model\" placeholder=\"اسم الموديل\"></label></div><div class=\"formgrid\"><label>بيئة التشغيل<select name=\"runtime\"><option value=\"cloud\">سحابي</option><option value=\"local\">محلي</option><option value=\"hybrid\">هجين</option></select></label><label>مرجع السر (اسم فقط)<input name=\"auth_ref\" placeholder=\"مثال: OPENAI_API_KEY\"></label></div><label>أنواع المهام مفصولة بفواصل<input name=\"task_types\" placeholder=\"writing, review, storyboard\"></label><div class=\"small muted\">يسجل الوكيل بحالة «مخطط». لا يتم تفعيله أو استدعاء API مدفوع قبل ضبط الاعتماديات وحصة مجانية متكررة.</div><button class=\"primary\" type=\"submit\">إضافة الوكيل</button></form></div><div class=\"panel\"><h2>سجل الوكلاء</h2><div class=\"list\">'+(rows||empty(\"لم يتم تسجيل وكلاء بعد\"))+'</div></div></div>'}\nfunction renderDevices(){var rows=state.nodes.map(function(n){return '<div class=\"item\"><div><strong>'+esc(n.display_name)+'</strong><small>'+esc(n.id)+' · آخر اتصال: '+fmtDate(n.last_seen_at)+'</small></div>'+badge(n.status)+'</div>'}).join(\"\");$(\"#content\").innerHTML='<div class=\"panel\"><div class=\"toolbar\"><h2>الأجهزة والوكلاء المحليون</h2><span class=\"muted small\">'+state.nodes.length+' جهاز مسجل</span></div><div class=\"notice\">قناة المزامنة المحلية تعتمد اتصالات HTTPS صادرة من الجهاز. تسجيل الأجهزة وتنفيذ أوامرها يحتاج اعتماد الجهاز وموافقة منفصلة؛ لا يوجد منفذ وارد مفتوح.</div><div class=\"list\">'+(rows||empty(\"لا توجد أجهزة محلية مسجلة حتى الآن\"))+'</div></div>'}\nfunction renderActivity(){var rows=state.activity.map(function(a){return '<div class=\"item\"><div><strong>'+esc(a.action)+'</strong><small>'+esc(a.entity_type||\"\")+' '+esc(a.entity_id||\"\")+' · '+esc(a.actor||\"\")+'</small></div><span class=\"small muted\">'+fmtDate(a.created_at)+'</span></div>'}).join(\"\");$(\"#content\").innerHTML='<div class=\"panel\"><h2>آخر العمليات</h2><div class=\"list\">'+(rows||empty(\"لا يوجد نشاط مسجل\"))+'</div></div>'}\nfunction render(){if(!state.dashboard&&state.tab===\"overview\")return;var fn={overview:renderOverview,series:renderSeries,episodes:renderEpisodes,characters:renderCharacters,locations:renderLocations,shots:renderShots,assets:renderAssets,tasks:renderTasks,agents:renderAgents,devices:renderDevices,activity:renderActivity};(fn[state.tab]||renderOverview)()}\nasync function openEpisode(id){try{state.selectedEpisode=id;state.detail=await api(\"/api/episodes/\"+encodeURIComponent(id));state.tab=\"episodes\";render()}catch(e){msg(e.message)}}\n$(\"#nav\").addEventListener(\"click\",function(ev){var b=ev.target.closest(\"button[data-tab]\");if(b)setTab(b.dataset.tab)});\n$(\"#refresh\").addEventListener(\"click\",function(){loadBase();loadTab()});\n$(\"#content\").addEventListener(\"click\",async function(ev){var b=ev.target.closest(\"[data-action]\");if(!b)return;var a=b.dataset.action,id=b.dataset.id,episode=b.dataset.episode;try{\n if(a===\"open-episode\")await openEpisode(id);\n if(a===\"back-episodes\"){state.detail=null;renderEpisodes()}\n if(a===\"approve-stage\"){var stage=b.dataset.stage;await api(\"/api/approvals\",{method:\"POST\",body:JSON.stringify({episode_id:episode,entity_type:\"episode\",entity_id:episode,stage:stage,decision:\"approved\",notes:\"اعتماد من لوحة CreativeStudio\"})});msg(\"تم تسجيل الاعتماد: \"+stage,true);await openEpisode(episode);await loadBase()}\n if(a===\"start-production\"){await api(\"/api/episodes/\"+encodeURIComponent(episode),{method:\"PATCH\",body:JSON.stringify({production_status:\"in_production\"})});msg(\"تم نقل الحلقة إلى الإنتاج بعد اجتياز بوابة الاعتماد.\",true);await openEpisode(episode);await loadBase()}\n if(a===\"save-task\"){var sel=document.querySelector('[data-task-status=\"'+id+'\"]');await api(\"/api/tasks/\"+encodeURIComponent(id),{method:\"PATCH\",body:JSON.stringify({status:sel.value})});msg(\"تم تحديث المهمة.\",true);state.tasks=await api(\"/api/tasks\");renderTasks()}\n if(a===\"save-character\"){var el=document.querySelector('[data-character=\"'+id+'\"]');await api(\"/api/characters/\"+encodeURIComponent(id),{method:\"PATCH\",body:JSON.stringify({design_status:el.value})});msg(\"تم تحديث حالة الشخصية.\",true);state.characters=await api(\"/api/characters\");renderCharacters()}\n if(a===\"save-location\"){var el2=document.querySelector('[data-location=\"'+id+'\"]');await api(\"/api/locations/\"+encodeURIComponent(id),{method:\"PATCH\",body:JSON.stringify({design_status:el2.value})});msg(\"تم تحديث حالة الموقع.\",true);state.locations=await api(\"/api/locations\");renderLocations()}\n }catch(e){msg(e.message)}});\n$(\"#content\").addEventListener(\"submit\",async function(ev){var f=ev.target;if(!f.matches(\"form\"))return;ev.preventDefault();try{\n if(f.id===\"taskForm\"){var d=Object.fromEntries(new FormData(f).entries());if(!d.episode_id)delete d.episode_id;await api(\"/api/tasks\",{method:\"POST\",body:JSON.stringify(d)});msg(\"تم إنشاء المهمة.\",true);f.reset();state.tasks=await api(\"/api/tasks\");renderTasks();await loadBase()}\n if(f.id===\"agentForm\"){var a=Object.fromEntries(new FormData(f).entries());a.task_types=(a.task_types||\"\").split(\",\").map(function(x){return x.trim()}).filter(Boolean);delete a.auth_ref;if(f.elements.auth_ref.value.trim())a.auth_ref=f.elements.auth_ref.value.trim();await api(\"/api/agents\",{method:\"POST\",body:JSON.stringify(a)});msg(\"تم تسجيل الوكيل بحالة مخطط. لم يتم تفعيله.\",true);f.reset();state.agents=await api(\"/api/agents\");renderAgents()}\n if(f.id===\"uploadForm\"){var data=new FormData(f);var file=data.get(\"file\");if(!file||!file.size)throw new Error(\"اختر ملفاً صالحاً.\");if(file.size>25*1024*1024)throw new Error(\"الملف يتجاوز 25 MB؛ استخدم مسار المزامنة المحلي للملفات الكبيرة.\");var r=await fetch(\"/api/assets/upload\",{method:\"POST\",body:data});var out=await r.json();if(!r.ok)throw new Error(out.message||out.error||\"فشل الرفع\");msg(\"تم رفع الملف إلى R2 وتسجيل بياناته.\",true);f.reset();state.assets=await api(\"/api/assets\");renderAssets()}\n }catch(e){msg(e.message)}});\nloadBase();\n})();\n</script>\n</body></html>";

const SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "X-Frame-Options": "DENY",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  "Content-Security-Policy": "default-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  "Cache-Control": "private, no-store"
};

function json(data, status) {
  return new Response(JSON.stringify(data), {
    status: status || 200,
    headers: { "Content-Type": "application/json; charset=utf-8", ...SECURITY_HEADERS }
  });
}

export function sanitizeFilename(value) {
  const name = String(value || "file").normalize("NFKC").split(/[\\/]/).pop();
  const safe = name.replace(/[^\p{L}\p{N}._ -]/gu, "").replace(/\s+/g, "-").replace(/-+/g, "-").slice(0, 120);
  return safe || "file";
}

export function apiActionFor(method, pathname, searchParams) {
  const parts = pathname.split("/").filter(Boolean);
  if (pathname === "/api/dashboard" && method === "GET") return { action: "dashboard", payload: {} };
  if (pathname === "/api/series" && method === "GET") return { action: "series", payload: {} };
  if (pathname === "/api/episodes" && method === "GET") return { action: "episodes", payload: { series_id: searchParams.get("series_id") || undefined } };
  if (parts[1] === "episodes" && parts.length === 3 && method === "GET") return { action: "episode_detail", payload: { id: decodeURIComponent(parts[2]) } };
  if (parts[1] === "episodes" && parts.length === 3 && method === "PATCH") return { action: "update_episode", payload: { id: decodeURIComponent(parts[2]) } };
  if (pathname === "/api/characters" && method === "GET") return { action: "characters", payload: {} };
  if (parts[1] === "characters" && parts.length === 3 && method === "PATCH") return { action: "update_character", payload: { id: decodeURIComponent(parts[2]) } };
  if (pathname === "/api/locations" && method === "GET") return { action: "locations", payload: {} };
  if (parts[1] === "locations" && parts.length === 3 && method === "PATCH") return { action: "update_location", payload: { id: decodeURIComponent(parts[2]) } };
  if (pathname === "/api/shots" && method === "GET") return { action: "shots", payload: {} };
  if (parts[1] === "scenes" && parts.length === 3 && method === "PATCH") return { action: "update_scene", payload: { id: decodeURIComponent(parts[2]) } };
  if (parts[1] === "shots" && parts.length === 3 && method === "PATCH") return { action: "update_shot", payload: { id: decodeURIComponent(parts[2]) } };
  if (pathname === "/api/assets" && method === "GET") return { action: "assets", payload: {} };
  if (pathname === "/api/tasks" && method === "GET") return { action: "tasks", payload: {} };
  if (pathname === "/api/tasks" && method === "POST") return { action: "create_task", payload: {} };
  if (parts[1] === "tasks" && parts.length === 3 && method === "PATCH") return { action: "update_task", payload: { id: decodeURIComponent(parts[2]) } };
  if (pathname === "/api/agents" && method === "GET") return { action: "agents", payload: {} };
  if (pathname === "/api/agents" && method === "POST") return { action: "create_agent", payload: {} };
  if (parts[1] === "agents" && parts.length === 3 && method === "PATCH") return { action: "update_agent", payload: { id: decodeURIComponent(parts[2]) } };
  if (pathname === "/api/nodes" && method === "GET") return { action: "nodes", payload: {} };
  if (pathname === "/api/pending-commands" && method === "GET") return { action: "pending_commands", payload: {} };
  if (pathname === "/api/jobs" && method === "GET") return { action: "jobs", payload: {} };
  if (pathname === "/api/approvals" && method === "GET") return { action: "approvals", payload: { episode_id: searchParams.get("episode_id") || undefined } };
  if (pathname === "/api/approvals" && method === "POST") return { action: "create_approval", payload: {} };
  if (pathname === "/api/activity" && method === "GET") return { action: "activity", payload: {} };
  if (pathname === "/healthz" || pathname === "/api/healthz") return { action: "health", payload: {} };
  return null;
}

async function edgeCall(env, token, action, payload) {
  const response = await fetch(env.SUPABASE_FUNCTION_URL, {
    method: "POST",
    headers: {
      "apikey": env.SUPABASE_PUBLISHABLE_KEY,
      "Content-Type": "application/json",
      "x-cf-access-jwt": token
    },
    body: JSON.stringify({ action: action, payload: payload || {} })
  });
  const text = await response.text();
  let data;
  try { data = text ? JSON.parse(text) : null; } catch { data = { message: text.slice(0, 400) }; }
  return { response, data };
}

async function requireAccess(request, env) {
  const token = request.headers.get("Cf-Access-Jwt-Assertion");
  if (!token) return { error: json({ error: "unauthorized", message: "سجّل الدخول عبر Cloudflare Access." }, 401) };
  const checked = await edgeCall(env, token, "auth_check", {});
  if (!checked.response.ok || !checked.data || checked.data.authenticated !== true) {
    return { error: json({ error: "unauthorized", message: "جلسة الدخول غير صالحة أو انتهت." }, 401) };
  }
  return { token: token, user: checked.data.user };
}

async function handleApi(request, env, url, auth) {
  if (url.pathname === "/api/me" && request.method === "GET") return json({ user: auth.user });
  if (url.pathname === "/api/assets/upload" && request.method === "POST") {
    if (!env.ASSETS) return json({ error: "storage_not_configured" }, 503);
    const form = await request.formData();
    const file = form.get("file");
    const seriesId = String(form.get("series_id") || "");
    if (!(file instanceof File) || !file.size || !seriesId) return json({ error: "invalid_upload", message: "اختر ملفاً وسلسلة صالحة." }, 400);
    if (file.size > 25 * 1024 * 1024) return json({ error: "file_too_large", message: "الحد الحالي 25 MB للرفع المباشر." }, 413);
    const assetId = "ASSET-" + crypto.randomUUID();
    const filename = sanitizeFilename(file.name);
    const key = seriesId + "/assets/" + assetId + "/" + filename;
    const bytes = await file.arrayBuffer();
    const digest = await crypto.subtle.digest("SHA-256", bytes);
    const sha256 = Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
    await env.ASSETS.put(key, bytes, {
      httpMetadata: { contentType: file.type || "application/octet-stream" },
      customMetadata: { assetId: assetId, seriesId: seriesId, originalName: file.name }
    });
    const saved = await edgeCall(env, auth.token, "create_asset", {
      id: assetId,
      series_id: seriesId,
      asset_type: String(form.get("asset_type") || "other"),
      name: file.name,
      description: String(form.get("description") || ""),
      source_type: "provided",
      r2_key: key,
      mime_type: file.type || "application/octet-stream",
      size_bytes: file.size,
      sha256: sha256,
      status: "reference"
    });
    if (!saved.response.ok) {
      await env.ASSETS.delete(key);
      return json({ error: "asset_metadata_failed", message: saved.data.message || "تعذر تسجيل بيانات الملف." }, saved.response.status);
    }
    return json(saved.data, 201);
  }

  const downloadMatch = url.pathname.match(/^\/api\/assets\/([^/]+)\/file$/);
  if (downloadMatch && request.method === "GET") {
    if (!env.ASSETS) return json({ error: "storage_not_configured" }, 503);
    const asset = await edgeCall(env, auth.token, "get_asset", { id: decodeURIComponent(downloadMatch[1]) });
    if (!asset.response.ok || !asset.data || !asset.data.r2_key) return json({ error: "asset_not_found" }, 404);
    const object = await env.ASSETS.get(asset.data.r2_key);
    if (!object) return json({ error: "object_not_found" }, 404);
    const filename = sanitizeFilename(asset.data.name || "download");
    const headers = new Headers(SECURITY_HEADERS);
    headers.set("Content-Type", asset.data.mime_type || "application/octet-stream");
    headers.set("Content-Length", String(object.size));
    headers.set("Content-Disposition", "attachment; filename*=UTF-8''" + encodeURIComponent(filename));
    return new Response(object.body, { headers: headers });
  }

  const route = apiActionFor(request.method, url.pathname, url.searchParams);
  if (!route) return json({ error: "not_found" }, 404);
  let payload = route.payload || {};
  if (request.method === "POST" || request.method === "PATCH") {
    let body = {};
    try { body = await request.json(); } catch { return json({ error: "invalid_json" }, 400); }
    payload = { ...payload, ...body };
  }
  const result = await edgeCall(env, auth.token, route.action, payload);
  return json(result.data, result.response.status);
}

function mcpTools() {
  return [
    { name: "studio.dashboard", description: "Return live CreativeStudio counts and series.", inputSchema: { type: "object", properties: {} } },
    { name: "studio.list_series", description: "List production series.", inputSchema: { type: "object", properties: {} } },
    { name: "studio.list_episodes", description: "List episodes, optionally filtered by series_id.", inputSchema: { type: "object", properties: { series_id: { type: "string" } } } },
    { name: "studio.get_episode", description: "Read an episode with scenes, documents, approvals and production gate.", inputSchema: { type: "object", required: ["id"], properties: { id: { type: "string" } } } },
    { name: "studio.list_characters", description: "List character records.", inputSchema: { type: "object", properties: { series_id: { type: "string" } } } },
    { name: "studio.list_assets", description: "List asset metadata stored in the studio database.", inputSchema: { type: "object", properties: { series_id: { type: "string" } } } },
    { name: "studio.list_tasks", description: "List manual production tasks.", inputSchema: { type: "object", properties: { series_id: { type: "string" }, episode_id: { type: "string" } } } },
    { name: "studio.create_task", description: "Create a task. Does not run an agent or production job.", inputSchema: { type: "object", required: ["series_id", "title"], properties: { series_id: { type: "string" }, episode_id: { type: "string" }, title: { type: "string" }, description: { type: "string" }, phase: { type: "string" }, priority: { type: "string" } } } },
    { name: "studio.approve_stage", description: "Record a human approval for writing, visual_bible or storyboard.", inputSchema: { type: "object", required: ["episode_id", "stage"], properties: { episode_id: { type: "string" }, stage: { type: "string", enum: ["writing", "visual_bible", "storyboard"] }, notes: { type: "string" } } } },
    { name: "studio.list_local_nodes", description: "List registered local workstations and agents.", inputSchema: { type: "object", properties: {} } }
  ];
}

async function handleMcp(request, env, auth) {
  let rpc;
  try { rpc = await request.json(); } catch { return json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, 400); }
  const id = rpc.id === undefined ? null : rpc.id;
  if (rpc.method === "notifications/initialized") return new Response(null, { status: 202 });
  if (rpc.method === "initialize") {
    return json({ jsonrpc: "2.0", id: id, result: { protocolVersion: "2025-03-26", capabilities: { tools: {} }, serverInfo: { name: "raidanstudio-creativestudio", version: "0.1.0" } } });
  }
  if (rpc.method === "ping") return json({ jsonrpc: "2.0", id: id, result: {} });
  if (rpc.method === "tools/list") return json({ jsonrpc: "2.0", id: id, result: { tools: mcpTools() } });
  if (rpc.method === "tools/call") {
    const params = rpc.params || {};
    const args = params.arguments || {};
    const map = {
      "studio.dashboard": ["dashboard", {}],
      "studio.list_series": ["series", {}],
      "studio.list_episodes": ["episodes", args],
      "studio.get_episode": ["episode_detail", args],
      "studio.list_characters": ["characters", args],
      "studio.list_assets": ["assets", args],
      "studio.list_tasks": ["tasks", args],
      "studio.create_task": ["create_task", args],
      "studio.list_local_nodes": ["nodes", {}]
    };
    if (params.name === "studio.approve_stage") {
      map[params.name] = ["create_approval", { episode_id: args.episode_id, entity_type: "episode", entity_id: args.episode_id, stage: args.stage, decision: "approved", notes: args.notes || "Approved through MCP" }];
    }
    const target = map[params.name];
    if (!target) return json({ jsonrpc: "2.0", id: id, error: { code: -32602, message: "Unknown tool: " + String(params.name) } }, 400);
    const result = await edgeCall(env, auth.token, target[0], target[1]);
    if (!result.response.ok) return json({ jsonrpc: "2.0", id: id, result: { isError: true, content: [{ type: "text", text: JSON.stringify(result.data) }] } });
    return json({ jsonrpc: "2.0", id: id, result: { isError: false, structuredContent: result.data, content: [{ type: "text", text: JSON.stringify(result.data) }] } });
  }
  return json({ jsonrpc: "2.0", id: id, error: { code: -32601, message: "Method not found" } }, 404);
}

function agentCard() {
  return {
    name: "CreativeStudio Coordinator",
    description: "Private production coordination agent for Raidan Studio. Reads series, episodes, scenes, assets and tasks; creates manual tasks and records human approvals. It does not trigger paid generation or production automatically.",
    url: "https://a2a.raidanstudio.com/a2a",
    version: "0.1.0",
    protocolVersion: "1.0",
    capabilities: { streaming: false, pushNotifications: false, stateTransitionHistory: true },
    defaultInputModes: ["text"],
    defaultOutputModes: ["text", "application/json"],
    skills: [
      { id: "production-context", name: "Production context", description: "Retrieve live series and episode context, including production gates.", tags: ["series", "episodes", "continuity"] },
      { id: "task-intake", name: "Manual task intake", description: "Create a human-reviewed task in a series when series_id is supplied.", tags: ["tasks", "planning"] }
    ]
  };
}

async function handleA2A(request, env, auth) {
  let rpc;
  try { rpc = await request.json(); } catch { return json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, 400); }
  const id = rpc.id === undefined ? null : rpc.id;
  const params = rpc.params || {};
  if (rpc.method === "tasks/get") {
    const result = await edgeCall(env, auth.token, "tasks", { series_id: params.series_id, episode_id: params.episode_id });
    const task = Array.isArray(result.data) ? result.data.find((x) => x.id === params.id) : null;
    return json({ jsonrpc: "2.0", id: id, result: task || null });
  }
  if (rpc.method === "message/send") {
    const message = params.message || {};
    const parts = Array.isArray(message.parts) ? message.parts : [];
    const text = parts.filter((p) => p && p.kind === "text" && typeof p.text === "string").map((p) => p.text).join("\n").trim();
    const metadata = params.metadata || message.metadata || {};
    if (!text) return json({ jsonrpc: "2.0", id: id, error: { code: -32602, message: "A text message is required." } }, 400);
    if (!metadata.series_id) {
      return json({ jsonrpc: "2.0", id: id, result: { status: "input-required", message: "Provide metadata.series_id to route this request to a production series." } });
    }
    const created = await edgeCall(env, auth.token, "create_task", {
      series_id: metadata.series_id,
      episode_id: metadata.episode_id || null,
      title: text.slice(0, 160),
      description: text,
      phase: metadata.phase || "operations",
      priority: metadata.priority || "normal",
      status: "backlog"
    });
    if (!created.response.ok) return json({ jsonrpc: "2.0", id: id, error: { code: -32000, message: created.data.message || "Task creation failed." } }, 400);
    return json({ jsonrpc: "2.0", id: id, result: { status: "completed", task: created.data, message: "Created a manual task. No agent or production job was started." } });
  }
  return json({ jsonrpc: "2.0", id: id, error: { code: -32601, message: "Method not found" } }, 404);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const host = url.hostname.toLowerCase();

    if (host === "a2a.raidanstudio.com" && url.pathname === "/.well-known/agent.json" && request.method === "GET") {
      const auth = await requireAccess(request, env);
      if (auth.error) return auth.error;
      return json(agentCard());
    }

    const auth = await requireAccess(request, env);
    if (auth.error) return auth.error;

    if (host === "portal.raidanstudio.com") {
      if (request.method === "GET" && (url.pathname === "/" || url.pathname === "/index.html")) {
        return new Response(HTML, { headers: { "Content-Type": "text/html; charset=utf-8", ...SECURITY_HEADERS } });
      }
      if (url.pathname.startsWith("/api/") || url.pathname === "/healthz") return handleApi(request, env, url, auth);
      return new Response("Not Found", { status: 404, headers: SECURITY_HEADERS });
    }

    if (host === "api.raidanstudio.com") {
      if (request.method === "GET" && url.pathname === "/") return json({ service: "CreativeStudio API", status: "ok", health: "/healthz" });
      if (url.pathname.startsWith("/api/") || url.pathname === "/healthz") return handleApi(request, env, url, auth);
      return json({ error: "not_found" }, 404);
    }

    if (host === "mcp.raidanstudio.com") {
      if (request.method === "POST" && url.pathname === "/mcp") return handleMcp(request, env, auth);
      if (request.method === "GET" && url.pathname === "/") return json({ service: "CreativeStudio MCP", endpoint: "https://mcp.raidanstudio.com/mcp", protocol: "MCP Streamable HTTP (stateless)" });
      return json({ error: "not_found" }, 404);
    }

    if (host === "a2a.raidanstudio.com") {
      if (request.method === "POST" && url.pathname === "/a2a") return handleA2A(request, env, auth);
      if (request.method === "GET" && url.pathname === "/") return json({ service: "CreativeStudio A2A", agentCard: "/.well-known/agent.json", endpoint: "/a2a" });
      return json({ error: "not_found" }, 404);
    }

    return new Response("Not Found", { status: 404, headers: SECURITY_HEADERS });
  }
};

export { agentCard };
