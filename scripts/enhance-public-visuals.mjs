import fs from "node:fs";
import path from "node:path";

const root = path.resolve("dist/public");
const homepage = path.join(root, "public-site", "index.html");
if (!fs.existsSync(homepage)) throw new Error("Prerendered public homepage is missing");

const css = `
/* Dallyletter public visual system */
:root{--dl-navy:#0f2a5a;--dl-gold:#9a7020;--dl-ink:#17243a;--dl-muted:#61708a;--dl-line:#e1e8f2;--dl-surface:#fff}
.hero{position:relative;overflow:hidden;background:radial-gradient(ellipse at 82% 22%,rgba(154,112,32,.24),transparent 34%),linear-gradient(130deg,#091a38 0%,#0f2a5a 52%,#1b477f 100%);padding:clamp(3.8rem,7vw,6.4rem) 1.25rem}
.hero:after{content:"";position:absolute;inset:0;pointer-events:none;opacity:.14;background-image:linear-gradient(rgba(255,255,255,.18) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.18) 1px,transparent 1px);background-size:44px 44px;mask-image:linear-gradient(90deg,transparent,black)}
.hero .wrap{position:relative;z-index:1;max-width:1160px;display:grid;grid-template-columns:minmax(0,1.05fr) minmax(340px,.95fr);gap:3rem;align-items:center}
.hero-copy{max-width:650px}.hero h1{font-size:clamp(2.55rem,5vw,4.8rem);letter-spacing:-.045em}.hero p{font-size:1.12rem;line-height:1.8;color:#e3ebf8}.eyebrow{display:inline-flex;align-items:center;gap:.55rem;border:1px solid rgba(230,198,108,.4);background:rgba(230,198,108,.09);border-radius:999px;padding:.45rem .8rem;letter-spacing:.1em}
.hero-art{position:relative;min-width:0}.hero-art:before{content:"";position:absolute;inset:8% 5%;background:rgba(70,112,174,.28);filter:blur(44px);border-radius:50%}
.dl-browser{position:relative;background:#f7f9fd;border:1px solid rgba(255,255,255,.6);border-radius:20px;padding:12px;box-shadow:0 30px 80px rgba(0,0,0,.34);transform:perspective(1000px) rotateY(-5deg) rotateX(2deg)}
.dl-browser-bar{height:30px;display:flex;align-items:center;gap:6px;padding:0 7px;color:#73819a;font-size:.68rem}.dl-dot{width:7px;height:7px;border-radius:50%;background:#d5dce8}.dl-address{margin-left:10px;background:#e9eef6;border-radius:6px;padding:4px 12px;flex:1;text-align:center}
.dl-screen{display:grid;grid-template-columns:104px 1fr;min-height:280px;background:#fff;border:1px solid #e4eaf3;border-radius:12px;overflow:hidden;color:#192b49}
.dl-side{background:#0f2a5a;padding:15px 10px;color:#fff}.dl-brand-mini{font-size:.62rem;font-weight:800;letter-spacing:.06em;margin-bottom:24px}.dl-side-line{height:7px;border-radius:8px;background:rgba(255,255,255,.2);margin:13px 0}.dl-side-line.active{background:#c69a35;width:78%}
.dl-main{padding:18px 16px}.dl-greeting{font-size:.62rem;color:#77859a}.dl-main h3{font-size:1rem;margin:3px 0 12px;color:#172b4d}.dl-stats{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}.dl-stat{border:1px solid #e7ecf4;border-radius:9px;padding:10px 8px}.dl-stat b{display:block;font-size:1rem;color:#0f2a5a}.dl-stat span{font-size:.57rem;color:#71809a}.dl-panel{margin-top:10px;border:1px solid #e7ecf4;border-radius:9px;padding:10px}.dl-panel-head{display:flex;justify-content:space-between;font-size:.65rem;font-weight:700;margin-bottom:10px}.dl-course{display:flex;align-items:center;gap:8px;margin:9px 0}.dl-course-icon{width:28px;height:28px;border-radius:8px;background:#edf2fa;display:grid;place-items:center;color:#0f2a5a;font-weight:800;font-size:.68rem}.dl-course-copy{flex:1}.dl-course-copy b{display:block;font-size:.62rem}.dl-course-copy small{font-size:.54rem;color:#77859a}.dl-progress{height:5px;background:#edf0f5;border-radius:8px;overflow:hidden;margin-top:4px}.dl-progress i{display:block;height:100%;background:#9a7020;border-radius:8px}
.dl-preview-note{color:#d8e3f4;font-size:.68rem;text-align:center;margin:.8rem 0 0;letter-spacing:.02em}
.dl-actions .btn{box-shadow:0 8px 22px rgba(0,0,0,.15);padding:.9rem 1.3rem}.dl-actions .btn.secondary{background:rgba(255,255,255,.08)}
.dl-proof{background:#fff;border-bottom:1px solid var(--dl-line)}.dl-proof-inner{max-width:1160px;margin:auto;padding:1.1rem 1.25rem;display:flex;justify-content:space-between;gap:1rem;flex-wrap:wrap}.dl-proof-item{display:flex;align-items:center;gap:.55rem;color:#40516c;font-size:.82rem;font-weight:650}.dl-proof-item b{color:#0f2a5a}
.dl-section{max-width:1160px;margin:0 auto;padding:4rem 1.25rem}.dl-section-head{max-width:720px;margin:0 auto 2rem;text-align:center}.dl-kicker{color:#9a7020;text-transform:uppercase;letter-spacing:.14em;font-size:.72rem;font-weight:800}.dl-section h2{color:#0f2a5a;font-size:clamp(1.8rem,3vw,2.7rem);line-height:1.15;letter-spacing:-.03em;margin:.45rem 0}.dl-section-head p{color:#63718a}
.dl-feature-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:1rem}.dl-feature{background:#fff;border:1px solid var(--dl-line);border-radius:17px;padding:1.35rem;box-shadow:0 10px 30px rgba(19,42,79,.045)}.dl-feature-icon{width:46px;height:46px;border-radius:13px;background:#edf2fa;color:#0f2a5a;display:grid;place-items:center;margin-bottom:1rem}.dl-feature h3{color:#142b50;font-size:1.04rem;margin:.2rem 0}.dl-feature p{color:#63718a;font-size:.9rem;margin:0}
.dl-role-section{background:#edf2f8;border-top:1px solid #e0e7f0;border-bottom:1px solid #e0e7f0}.dl-role-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:1rem}.dl-role{background:white;border:1px solid #dfe7f1;border-radius:16px;padding:1.2rem;min-width:0}.dl-role-top{display:flex;justify-content:space-between;align-items:center;gap:.5rem}.dl-role h3{margin:0;color:#102b55;font-size:1.05rem}.dl-role-tag{font-size:.62rem;font-weight:800;text-transform:uppercase;letter-spacing:.07em;color:#9a7020;background:#fbf4d9;padding:.35rem .5rem;border-radius:999px}.dl-role-screen{margin:1rem 0;background:#f6f8fc;border:1px solid #e5ebf3;border-radius:10px;padding:12px;min-height:130px}.dl-role-row{display:flex;gap:7px;align-items:center;margin:8px 0}.dl-role-block{height:9px;border-radius:5px;background:#dce4ef;flex:1}.dl-role-block.gold{background:#d6b64f;max-width:32%}.dl-role-bars{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin:12px 0}.dl-role-bars i{height:36px;background:linear-gradient(180deg,#d9e3f1,#eff3f8);border-radius:6px}.dl-role p{font-size:.83rem;color:#63718a;margin:.5rem 0 0}
.dl-disclaimer{text-align:center;color:#6c7890;font-size:.72rem;margin:1.25rem auto 0;max-width:760px}
.dl-cta{max-width:1160px;margin:0 auto;padding:0 1.25rem 4rem}.dl-cta-card{border-radius:20px;padding:2.4rem;background:linear-gradient(120deg,#0b2044,#173e78);color:white;display:flex;align-items:center;justify-content:space-between;gap:2rem}.dl-cta-card h2{font-size:clamp(1.6rem,3vw,2.4rem);line-height:1.2;margin:0 0 .5rem}.dl-cta-card p{color:#dbe5f5;margin:0}
@media(max-width:850px){.hero .wrap{grid-template-columns:1fr;gap:2rem}.hero-copy{max-width:760px}.hero-art{max-width:620px;width:100%;margin:auto}.dl-feature-grid,.dl-role-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.dl-role:last-child{grid-column:1/-1}}
@media(max-width:560px){.hero{padding:3.2rem 1rem}.hero .wrap{grid-template-columns:minmax(0,1fr)}.hero h1{font-size:2.5rem}.dl-screen{grid-template-columns:74px 1fr;min-height:235px}.dl-side{padding:12px 8px}.dl-main{padding:12px 9px}.dl-stats{gap:5px}.dl-stat{padding:7px 5px}.dl-stat b{font-size:.85rem}.dl-feature-grid,.dl-role-grid{grid-template-columns:1fr}.dl-role:last-child{grid-column:auto}.dl-section{padding:3rem 1rem}.dl-cta-card{padding:1.6rem;display:block}.dl-cta-card .btn{margin-top:1.2rem}.dl-proof-inner{justify-content:flex-start}.dl-browser{transform:none}}
@media(prefers-reduced-motion:reduce){.dl-browser{transform:none}}

/* Premium navy-and-metallic-gold refinement: unified signature foil palette */
:root{--dl-navy:#0f2a5a;--dl-gold:#9a7020;--dl-gold-light:#e6c66c;--dl-ink:#17243a;--dl-muted:#61708a;--dl-line:#dce5f1}
html{scroll-padding-top:88px}
.top{position:sticky;top:0;z-index:60;background:rgba(7,20,43,.96);backdrop-filter:blur(18px);border-bottom:1px solid rgba(230,198,108,.22);box-shadow:0 10px 32px rgba(3,13,31,.16)}
.nav{position:relative;max-width:1240px;min-height:78px;padding:.8rem clamp(1rem,3vw,2rem)}
.brand{display:inline-flex;align-items:center;gap:.2rem;letter-spacing:.045em;font-size:.9rem}
.brand img{filter:drop-shadow(0 4px 12px rgba(230,198,108,.2));transition:transform .3s}
.brand:hover img{transform:rotate(-7deg) scale(1.05)}
.navlinks{align-items:center;gap:clamp(.65rem,1.6vw,1.35rem)}
.navlinks a{font-weight:600;transition:color .2s,background .2s}
.navlinks a:hover,.navlinks a:focus-visible{color:#e6c66c}
.hero{position:relative;background:radial-gradient(ellipse at 76% 18%,rgba(154,112,32,.28),transparent 32%),radial-gradient(ellipse at 8% 92%,rgba(76,139,208,.2),transparent 36%),linear-gradient(132deg,#07172f 0%,#0f2a5a 53%,#173e78 100%);padding:clamp(4rem,7vw,7rem) clamp(1rem,3vw,2rem)}
.hero:before{content:"";position:absolute;inset:0;pointer-events:none;background:linear-gradient(115deg,transparent 20%,rgba(255,255,255,.035) 50%,transparent 78%)}
.hero h1{max-width:760px;text-wrap:balance;text-shadow:0 10px 36px rgba(0,0,0,.22)}
.hero-copy>p{max-width:650px}
.eyebrow{color:#e6c66c;border-color:rgba(230,198,108,.5);box-shadow:0 8px 28px rgba(0,0,0,.12)}
.hero .btn{background:linear-gradient(135deg,#e6c66c,#9a7020);color:#101f3a;border:1px solid rgba(248,232,173,.65);box-shadow:0 10px 28px rgba(154,112,32,.25);transition:transform .22s,box-shadow .22s,filter .22s}
.hero .btn:hover,.dl-cta .btn:hover{transform:translateY(-2px);filter:brightness(1.06);box-shadow:0 16px 34px rgba(154,112,32,.34)}
.hero .btn.secondary{background:rgba(255,255,255,.075);border:1px solid rgba(255,255,255,.36);color:#fff;box-shadow:none}
.dl-browser{border:1px solid rgba(230,198,108,.48);box-shadow:0 36px 90px rgba(0,0,0,.4),0 0 0 8px rgba(255,255,255,.035);background:linear-gradient(145deg,#fff,#e9eef7)}
.dl-browser-bar{height:36px}.dl-screen{box-shadow:inset 0 1px rgba(255,255,255,.8)}
.dl-side{background:linear-gradient(180deg,#0b2044,#0f2a5a 70%,#173e78)}
.dl-course-icon{background:linear-gradient(145deg,#f8e8ad,#e6c66c);color:#0f2a5a}
.dl-progress i{background:linear-gradient(90deg,#9a7020,#e6c66c)}
.dl-proof{background:linear-gradient(180deg,#fff,#f8faff)}
.dl-proof-inner{max-width:1240px;padding:1.25rem clamp(1rem,3vw,2rem)}
.dl-proof-item{padding:.45rem .65rem;border:1px solid #e8edf5;border-radius:999px;background:#fff;box-shadow:0 5px 18px rgba(15,42,90,.045)}
.dl-proof-item b{color:#0f2a5a}
.dl-section{max-width:1240px;padding:clamp(3.5rem,6vw,5.2rem) clamp(1rem,3vw,2rem)}
.dl-section h2{color:#0f2a5a;text-wrap:balance}.dl-kicker{color:#9a7020}
.dl-feature{position:relative;overflow:hidden;background:linear-gradient(155deg,#fff 0%,#fbfcff 100%);border:1px solid #e1e8f2;border-radius:20px;padding:1.5rem;box-shadow:0 12px 34px rgba(15,42,90,.065);transition:transform .28s,border-color .28s,box-shadow .28s}
.dl-feature:before{content:"";position:absolute;left:0;top:0;bottom:0;width:3px;background:linear-gradient(180deg,#9a7020,#e6c66c);opacity:.72}
.dl-feature:hover{border-color:rgba(154,112,32,.55);box-shadow:0 22px 48px rgba(15,42,90,.13);transform:translateY(-6px)}
.dl-feature-icon{background:linear-gradient(145deg,#f8e8ad,#eaf0fa);border:1px solid rgba(154,112,32,.16);box-shadow:inset 0 1px rgba(255,255,255,.9),0 7px 16px rgba(15,42,90,.07)}
.dl-feature h3{color:#0f2a5a}
.dl-role-section{background:radial-gradient(ellipse at 50% 0%,rgba(154,112,32,.08),transparent 55%),linear-gradient(180deg,#f0f4fa,#e8eef7);border-color:#dce5f1}
.dl-role{position:relative;overflow:hidden;border-radius:20px;box-shadow:0 12px 32px rgba(15,42,90,.07);transition:transform .28s,border-color .28s,box-shadow .28s}
.dl-role:hover{border-color:rgba(154,112,32,.58);box-shadow:0 22px 48px rgba(15,42,90,.14);transform:translateY(-6px)}
.dl-role-screen{position:relative;overflow:hidden;background:linear-gradient(145deg,#f9fbff,#edf2f9);border-color:#dfe7f2}
.dl-role-tag{color:#674713;background:linear-gradient(135deg,#f8e8ad,#e6c66c);border:1px solid rgba(154,112,32,.18)}
.dl-role a{display:inline-flex;margin-top:1rem;color:#0f2a5a;font-weight:750;text-decoration:none}
.dl-role a:hover{color:#9a7020;text-decoration:underline;text-underline-offset:4px}
.dl-cta{max-width:1240px;padding:0 clamp(1rem,3vw,2rem) 4.5rem}
.dl-cta-card{position:relative;overflow:hidden;border:1px solid rgba(230,198,108,.36);background:radial-gradient(ellipse at 90% 0%,rgba(154,112,32,.28),transparent 38%),linear-gradient(125deg,#07172f,#0f2a5a 62%,#1c477e);box-shadow:0 24px 60px rgba(7,23,47,.2)}
.dl-cta-card:after{content:"";position:absolute;right:-80px;bottom:-160px;width:340px;height:340px;border:1px solid rgba(230,198,108,.2);border-radius:50%;box-shadow:0 0 0 26px rgba(230,198,108,.035),0 0 0 52px rgba(230,198,108,.025);pointer-events:none}
.dl-cta-card h2{color:#fff}.dl-cta-card .btn{position:relative;z-index:1;white-space:nowrap;background:linear-gradient(135deg,#e6c66c,#9a7020);color:#101f3a}
.dl-menu-toggle{display:none;align-items:center;gap:.6rem;border:1px solid rgba(230,198,108,.4);border-radius:12px;padding:.65rem .85rem;background:rgba(255,255,255,.07);color:#fff;font:inherit;font-size:.85rem;font-weight:700;cursor:pointer}
.dl-menu-bars,.dl-menu-bars:before,.dl-menu-bars:after{display:block;width:17px;height:2px;background:#e6c66c;border-radius:4px;transition:transform .2s}
.dl-menu-bars{position:relative}.dl-menu-bars:before,.dl-menu-bars:after{content:"";position:absolute;left:0}
.dl-menu-bars:before{top:-5px}.dl-menu-bars:after{top:5px}
.dl-menu-toggle[aria-expanded="true"] .dl-menu-bars{background:transparent}
.dl-menu-toggle[aria-expanded="true"] .dl-menu-bars:before{top:0;transform:rotate(45deg)}
.dl-menu-toggle[aria-expanded="true"] .dl-menu-bars:after{top:0;transform:rotate(-45deg)}
@media(max-width:760px){
 .nav{min-height:70px;flex-wrap:nowrap}.dl-menu-toggle{display:inline-flex;flex-shrink:0}
 .navlinks{display:none;position:absolute;left:1rem;right:1rem;top:calc(100% + 8px);z-index:70;flex-direction:column;align-items:stretch;gap:.2rem;padding:.65rem;border:1px solid rgba(230,198,108,.25);border-radius:16px;background:rgba(7,20,43,.985);box-shadow:0 20px 45px rgba(0,0,0,.3)}
 .navlinks.is-open{display:flex}.navlinks a{padding:.8rem .9rem;border-radius:10px}
 .navlinks a:hover,.navlinks a:focus-visible{background:rgba(230,198,108,.1)}
 .dl-proof-inner{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}
 .dl-proof-item{justify-content:flex-start;flex-wrap:wrap;border-radius:14px}
}
@media(max-width:560px){
 .hero{padding:3.4rem 1rem}.hero h1{font-size:clamp(2.25rem,10vw,3rem);line-height:1.08}.hero p{font-size:1rem}
 .dl-proof-inner{grid-template-columns:1fr 1fr;gap:.55rem;padding:1rem}.dl-proof-item{font-size:.72rem;padding:.55rem}
 .dl-feature,.dl-role{border-radius:17px}.dl-cta-card{padding:1.5rem}.dl-cta-card .btn{display:inline-block;white-space:normal}
}
@media(prefers-reduced-motion:reduce){
 html{scroll-behavior:auto}
 .brand img,.hero .btn,.dl-feature,.dl-role,.dl-feature-icon,.dl-browser{transition:none!important;animation:none!important;transform:none!important}
}

/* Screenshot-aligned phone + laptop composition and gold closing band */
.hero-art{padding:12px 12px 26px 44px}
.dl-browser{width:100%;margin-left:0}
.dl-phone{position:absolute;z-index:3;left:0;bottom:32px;width:158px;padding:8px;border:2px solid #8794a8;border-radius:27px;background:linear-gradient(145deg,#17243a,#050b16);box-shadow:0 22px 48px rgba(0,0,0,.48),inset 0 0 0 1px rgba(255,255,255,.18);transform:rotate(-5deg)}
.dl-phone-notch{height:10px;width:48px;border-radius:0 0 9px 9px;background:#050b16;margin:-1px auto 7px}
.dl-phone-screen{border-radius:17px;overflow:hidden;background:linear-gradient(180deg,#102d5d,#07172f);padding:12px 8px 14px;color:#fff;min-height:248px}
.dl-phone-brand{font-size:.57rem;font-weight:900;letter-spacing:.06em;color:#e6c66c;margin-bottom:12px}
.dl-phone-welcome{font-size:.67rem;font-weight:800;margin-bottom:9px}
.dl-phone-item{display:flex;align-items:center;gap:6px;padding:7px 5px;margin:5px 0;border:1px solid rgba(255,255,255,.1);border-radius:8px;background:rgba(255,255,255,.055);font-size:.56rem}
.dl-phone-item i{width:18px;height:18px;display:grid;place-items:center;border-radius:5px;background:rgba(230,198,108,.14);color:#e6c66c;font-style:normal;font-weight:900}
.dl-region-seal{position:absolute;z-index:4;right:-2px;top:-13px;width:112px;height:112px;display:grid;align-content:center;justify-items:center;text-align:center;border:3px double #674713;border-radius:50%;background:radial-gradient(circle at 35% 25%,#f8e8ad,#c69a35 68%,#9a7020);color:#18243a;box-shadow:0 10px 24px rgba(0,0,0,.22);font-size:.57rem;font-weight:900;line-height:1.35;letter-spacing:.035em}
.dl-region-seal strong{display:block;font-size:.72rem;line-height:1.2}
.dl-preview-note{margin-left:42px}
.dl-founder-credit{margin:7px 0 0 42px;text-align:center;color:#e6c66c;font-size:.7rem;font-weight:750;letter-spacing:.03em}
.dl-cta-card{background:linear-gradient(110deg,#c69a35 0%,#c69a35 55%,#9a7020 100%);border:1px solid #e6c66c;color:#101f3a;box-shadow:0 24px 60px rgba(7,23,47,.18)}
.dl-cta-card h2{color:#101f3a}
.dl-cta-card p{color:#263a5d}
.dl-cta-card .btn{background:#0f2a5a;color:#fff;border:1px solid rgba(255,255,255,.2);box-shadow:0 8px 22px rgba(15,42,90,.22)}
.dl-cta-card:after{border-color:rgba(15,42,90,.16);box-shadow:0 0 0 26px rgba(15,42,90,.035),0 0 0 52px rgba(15,42,90,.025)}
@keyframes dl-float{0%,100%{transform:translateY(0) rotate(-5deg)}50%{transform:translateY(-7px) rotate(-5deg)}}
@keyframes dl-rise{from{opacity:0;transform:translateY(16px)}to{opacity:1;transform:translateY(0)}}
.dl-phone{animation:dl-float 5s ease-in-out infinite}
.hero-copy{animation:dl-rise .65s ease-out both}
.hero-art{animation:dl-rise .8s .08s ease-out both}
.dl-feature{animation:dl-rise .65s ease-out both}
.dl-feature:nth-child(2){animation-delay:.06s}.dl-feature:nth-child(3){animation-delay:.12s}.dl-feature:nth-child(4){animation-delay:.18s}.dl-feature:nth-child(5){animation-delay:.24s}.dl-feature:nth-child(6){animation-delay:.3s}
@media(max-width:560px){
 .hero-art{padding:8px 0 24px 18px}
 .dl-phone{width:112px;left:-3px;bottom:29px;padding:5px;border-radius:21px}
 .dl-phone-notch{height:7px;width:36px;margin-bottom:5px}
 .dl-phone-screen{min-height:190px;padding:9px 6px 10px;border-radius:14px}
 .dl-phone-brand{font-size:.43rem;margin-bottom:8px}.dl-phone-welcome{font-size:.5rem;margin-bottom:6px}
 .dl-phone-item{font-size:.43rem;padding:5px 3px;gap:4px;margin:4px 0}
 .dl-phone-item i{width:14px;height:14px;font-size:.45rem}
 .dl-region-seal{width:78px;height:78px;right:-3px;top:-8px;font-size:.4rem;border-width:2px}
 .dl-region-seal strong{font-size:.5rem}.dl-preview-note,.dl-founder-credit{margin-left:15px}
}
@media(prefers-reduced-motion:reduce){.dl-phone,.hero-copy,.hero-art,.dl-feature{animation:none!important}}


/* Site-wide premium treatment for every generated public information page */
.hero .wrap{display:block;max-width:980px}
.hero .wrap:has(.hero-art){display:grid;grid-template-columns:minmax(0,1.05fr) minmax(340px,.95fr);gap:3rem;align-items:center;max-width:1240px}
.hero:not(:has(.hero-art)){min-height:clamp(300px,38vw,440px);display:flex;align-items:center;background:radial-gradient(ellipse at 88% 12%,rgba(154,112,32,.3),transparent 32%),radial-gradient(ellipse at 10% 100%,rgba(73,130,198,.2),transparent 38%),linear-gradient(130deg,#07172f,#0f2a5a 58%,#1b477f)}
.hero:not(:has(.hero-art)) .wrap{width:100%}
.hero:not(:has(.hero-art)) h1{max-width:900px}
.hero:not(:has(.hero-art)) .eyebrow{display:inline-flex;padding:.55rem .9rem;border:1px solid rgba(230,198,108,.42);border-radius:999px;background:rgba(230,198,108,.1)}
.content{max-width:1240px;padding:0 clamp(1rem,3vw,2rem);margin:clamp(2rem,4vw,3.5rem) auto}
.content section{position:relative;overflow:hidden;margin:1.1rem 0;padding:clamp(1.35rem,3vw,2rem);border:1px solid #dce5f1;border-radius:20px;background:radial-gradient(ellipse at 100% 0%,rgba(154,112,32,.075),transparent 36%),linear-gradient(145deg,#fff,#f9fbff);box-shadow:0 12px 34px rgba(15,42,90,.065);transition:transform .28s,border-color .28s,box-shadow .28s;animation:dl-rise .65s ease-out both}
.content section:before{content:"";position:absolute;inset:0 auto 0 0;width:4px;background:linear-gradient(180deg,#9a7020,#e6c66c)}
.content section:hover{transform:translateY(-4px);border-color:rgba(154,112,32,.48);box-shadow:0 20px 46px rgba(15,42,90,.12)}
.content section h2{margin:0 0 .65rem;color:#0f2a5a;font-size:clamp(1.15rem,2.1vw,1.5rem);letter-spacing:-.02em}
.content section p{max-width:100ch;color:#4e5e78;line-height:1.8}
.content section:nth-of-type(2){animation-delay:.05s}.content section:nth-of-type(3){animation-delay:.1s}.content section:nth-of-type(4){animation-delay:.15s}
.more{position:relative;overflow:hidden;margin:2.2rem 0;padding:clamp(1.4rem,3vw,2.2rem);border:1px solid rgba(230,198,108,.28);border-radius:22px;background:radial-gradient(ellipse at 90% 0%,rgba(154,112,32,.22),transparent 38%),linear-gradient(130deg,#07172f,#0f2a5a 68%,#173e78);box-shadow:0 22px 52px rgba(7,23,47,.18)}
.more h2{color:#fff;font-size:clamp(1.45rem,2.5vw,2rem);margin:0 0 1.1rem}
.links{gap:.75rem}
.links a{display:inline-flex;align-items:center;min-height:44px;padding:.7rem 1rem;border:1px solid rgba(154,112,32,.24);border-radius:13px;background:linear-gradient(145deg,#fff,#f7f9fd);color:#0f2a5a;font-weight:750;box-shadow:0 6px 18px rgba(0,0,0,.1);transition:transform .2s,border-color .2s,box-shadow .2s,background .2s}
.links a:hover,.links a:focus-visible{transform:translateY(-3px);border-color:#e6c66c;background:linear-gradient(135deg,#f8e8ad,#fff);box-shadow:0 12px 24px rgba(0,0,0,.17);outline:none}
.more .links a{border-color:rgba(230,198,108,.36);background:rgba(255,255,255,.09);color:#fff;box-shadow:none}
.more .links a:hover,.more .links a:focus-visible{background:linear-gradient(135deg,#e6c66c,#9a7020);color:#101f3a}
.btn{min-height:46px;padding:.82rem 1.25rem;border:1px solid rgba(248,232,173,.62);border-radius:12px;background:linear-gradient(135deg,#e6c66c,#9a7020);color:#101f3a;font-weight:800;box-shadow:0 10px 25px rgba(154,112,32,.2);transition:transform .2s,box-shadow .2s,filter .2s}
.btn:hover,.btn:focus-visible{transform:translateY(-3px);filter:brightness(1.05);box-shadow:0 16px 32px rgba(154,112,32,.3);outline:2px solid rgba(230,198,108,.42);outline-offset:3px}
.btn.secondary{background:rgba(255,255,255,.075);border:1px solid rgba(255,255,255,.42);color:#fff;box-shadow:none}
.btn.secondary:hover,.btn.secondary:focus-visible{background:rgba(255,255,255,.16);border-color:#e6c66c}
.navlinks a{padding:.55rem .7rem;border:1px solid transparent;border-radius:10px;transition:color .2s,background .2s,border-color .2s}
.navlinks a:hover,.navlinks a:focus-visible{background:rgba(230,198,108,.1);border-color:rgba(230,198,108,.22);color:#e6c66c;outline:none}
.footer{position:relative;overflow:hidden;border-top:1px solid rgba(230,198,108,.28);background:radial-gradient(ellipse at 85% 0%,rgba(154,112,32,.18),transparent 38%),linear-gradient(120deg,#06152d,#0f2a5a);padding:2.5rem clamp(1rem,3vw,2rem)}
.footer .wrap{max-width:1240px}
.footer strong{color:#e6c66c;letter-spacing:.04em}
.footer a{color:#e6c66c;text-decoration-thickness:1px;text-underline-offset:4px}
:where(a,button):focus-visible{outline:2px solid #c69a35;outline-offset:3px}
@media(max-width:850px){.hero .wrap:has(.hero-art){grid-template-columns:1fr;gap:2rem}.hero:not(:has(.hero-art)){min-height:0}}
@media(max-width:760px){.navlinks{gap:.35rem}.navlinks a{width:100%}.content{margin:1.5rem auto}.more{border-radius:17px}}
@media(max-width:560px){.hero:not(:has(.hero-art)){padding:3.4rem 1rem}.content section{padding:1.15rem;border-radius:16px}.links a{width:100%;justify-content:center}.actions .btn{flex:1 1 145px;text-align:center}}
@media(prefers-reduced-motion:reduce){.content section,.links a,.btn,.navlinks a{animation:none!important;transition:none!important;transform:none!important;scroll-behavior:auto!important}}


/* Final cinematic contrast pass: bring every content section into the navy/metallic-gold visual language */
.content{position:relative}
.content section{isolation:isolate;background:radial-gradient(ellipse at 100% 0%,rgba(154,112,32,.16),transparent 42%),linear-gradient(145deg,#102d5d 0%,#0b2044 62%,#07172f 100%);border:1px solid rgba(230,198,108,.22);box-shadow:0 18px 46px rgba(4,15,34,.18),inset 0 1px rgba(255,255,255,.055);color:#f5f7fc}
.content section:after{content:"";position:absolute;z-index:-1;inset:0;background:linear-gradient(112deg,transparent 18%,rgba(255,255,255,.045) 48%,transparent 76%);transform:translateX(-100%);transition:transform .8s ease}
.content section:hover:after{transform:translateX(100%)}
.content section:before{width:4px;background:linear-gradient(180deg,#f8e8ad,#9a7020,#e6c66c);box-shadow:0 0 18px rgba(230,198,108,.35)}
.content section h2{color:#e6c66c;text-shadow:0 4px 22px rgba(154,112,32,.18)}
.content section p,.content section li{color:#dbe5f5}
.content section a{color:#e6c66c;text-underline-offset:4px}
.content section a:hover{color:#fff1b4}
.more{border-color:rgba(230,198,108,.42);box-shadow:0 24px 62px rgba(4,15,34,.3),inset 0 1px rgba(255,255,255,.07)}
.more h2{color:#e6c66c;text-shadow:0 5px 26px rgba(154,112,32,.22)}
.dl-proof{background:linear-gradient(180deg,#081a37,#0f2a5a);border-color:rgba(230,198,108,.18)}
.dl-proof-item{background:linear-gradient(145deg,rgba(255,255,255,.1),rgba(255,255,255,.045));border-color:rgba(230,198,108,.25);color:#e5edf9;box-shadow:inset 0 1px rgba(255,255,255,.06),0 8px 24px rgba(0,0,0,.14)}
.dl-proof-item b{color:#e6c66c}
.dl-section-head p{color:#65748e}
.dl-feature{background:radial-gradient(ellipse at 100% 0%,rgba(154,112,32,.13),transparent 45%),linear-gradient(145deg,#102d5d,#091c3a);border-color:rgba(230,198,108,.22);box-shadow:0 18px 42px rgba(4,15,34,.17),inset 0 1px rgba(255,255,255,.055);color:#fff}
.dl-feature:before{width:4px;opacity:1;box-shadow:0 0 18px rgba(230,198,108,.3)}
.dl-feature h3{color:#e6c66c}
.dl-feature p{color:#d6e1f1}
.dl-feature-icon{background:linear-gradient(145deg,#e6c66c,#9a7020);color:#10264c;border:1px solid rgba(248,232,173,.65);box-shadow:0 8px 24px rgba(154,112,32,.18)}
.dl-role-section{background:radial-gradient(ellipse at 50% 0%,rgba(154,112,32,.12),transparent 52%),linear-gradient(180deg,#091b39,#0f2a5a);border-color:rgba(230,198,108,.2)}
.dl-role{background:linear-gradient(145deg,#102d5d,#081a36);border-color:rgba(230,198,108,.24);box-shadow:0 18px 42px rgba(0,0,0,.2),inset 0 1px rgba(255,255,255,.055);color:#fff}
.dl-role h3{color:#e6c66c}
.dl-role p{color:#d6e1f1}
.dl-role-screen{background:linear-gradient(145deg,#f8faff,#dfe7f2);border-color:rgba(230,198,108,.38)}
.dl-role a{color:#e6c66c}
.dl-role a:hover{color:#fff1b4}
.dl-role-tag{background:linear-gradient(135deg,#e6c66c,#9a7020);border-color:rgba(248,232,173,.55);color:#14284a}
.dl-disclaimer{color:#bdcbe0}
.dl-cta-card{box-shadow:0 26px 70px rgba(4,15,34,.28),0 0 0 1px rgba(255,255,255,.12)}
.btn,.links a{position:relative;overflow:hidden}
.btn:after,.links a:after{content:"";position:absolute;inset:0;background:linear-gradient(110deg,transparent 20%,rgba(255,255,255,.28) 48%,transparent 72%);transform:translateX(-130%);transition:transform .55s ease;pointer-events:none}
.btn:hover:after,.links a:hover:after{transform:translateX(130%)}
.btn:active,.links a:active{transform:translateY(0) scale(.985)}
@keyframes dl-public-gold-foil{0%,55%{background-position:120% 50%}100%{background-position:-120% 50%}}\n@keyframes dl-public-gold-glint{0%,100%{filter:drop-shadow(0 0 0 rgba(198,154,53,0))}50%{filter:drop-shadow(0 0 9px rgba(198,154,53,.34))}}\n.hero .btn:not(.secondary),.btn:not(.secondary),.dl-cta-card .btn,.dl-audience-card a,.dl-regional-card a,.dl-pathway-card a,.dl-founder-panel a{background-image:linear-gradient(112deg,#f8e8ad 0%,#e6c66c 18%,#c69a35 42%,#9a7020 58%,#e6c66c 78%,#f8e8ad 100%);background-size:240% 100%;animation:dl-public-gold-foil 7s ease-in-out infinite;box-shadow:0 10px 28px rgba(103,71,19,.22),inset 0 1px rgba(255,255,255,.55)}\n.dl-region-seal{background:radial-gradient(circle at 30% 22%,#fff0bd 0%,#e6c66c 28%,#c69a35 58%,#9a7020 82%,#674713 100%);border-color:#674713;color:#101f3a;box-shadow:0 12px 30px rgba(0,0,0,.25),0 0 24px rgba(198,154,53,.24),inset 0 2px 5px rgba(255,255,255,.45)}\n.dl-role-block.gold{background:linear-gradient(100deg,#674713,#9a7020 24%,#e6c66c 50%,#c69a35 76%,#674713);background-size:220% 100%;animation:dl-public-gold-foil 8s ease-in-out infinite}\n@media(prefers-reduced-motion:reduce){.hero .btn:not(.secondary),.btn:not(.secondary),.dl-cta-card .btn,.dl-audience-card a,.dl-regional-card a,.dl-pathway-card a,.dl-founder-panel a,.dl-role-block.gold{animation:none;background-position:50% 50%}}\n@media(max-width:760px){.content section{margin:.85rem 0}.dl-proof{background:#0b2044}}
@media(prefers-reduced-motion:reduce){.content section:after,.btn:after,.links a:after{display:none}.content section:hover{transform:none}}


/* Explicit regional, learner-pathway and end-to-end learning sections */
.dl-audience-grid,.dl-regional-grid,.dl-pathway-grid,.dl-process-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:1rem}
.dl-regional-grid{grid-template-columns:repeat(4,minmax(0,1fr))}
.dl-audience-card,.dl-regional-card,.dl-pathway-card,.dl-process-step{min-width:0;position:relative;overflow:hidden;padding:1.45rem;border:1px solid rgba(230,198,108,.24);border-radius:19px;background:radial-gradient(ellipse at 100% 0%,rgba(154,112,32,.15),transparent 48%),linear-gradient(145deg,#102d5d,#091c3a);color:#edf3fc;box-shadow:0 16px 38px rgba(4,15,34,.16);transition:transform .24s,border-color .24s,box-shadow .24s}
.dl-audience-card:hover,.dl-regional-card:hover,.dl-pathway-card:hover,.dl-process-step:hover{transform:translateY(-4px);border-color:rgba(230,198,108,.65);box-shadow:0 22px 44px rgba(4,15,34,.22)}
.dl-audience-card h3,.dl-regional-card h3,.dl-pathway-card h3{margin:.2rem 0 .55rem;color:#e6c66c;font-size:1.08rem;line-height:1.3}
.dl-audience-card p,.dl-regional-card p,.dl-pathway-card p,.dl-process-step p{color:#dbe5f5;font-size:.9rem;line-height:1.7}
.dl-audience-card a,.dl-regional-card a,.dl-pathway-card a{display:inline-flex;align-items:center;justify-content:center;min-height:44px;margin-top:.65rem;padding:.68rem .95rem;border:1px solid rgba(230,198,108,.38);border-radius:11px;background:linear-gradient(135deg,#e6c66c,#9a7020);color:#101f3a;font-size:.86rem;font-weight:850;text-decoration:none}
.dl-audience-card a:hover,.dl-regional-card a:hover,.dl-pathway-card a:hover{filter:brightness(1.08);transform:translateY(-1px)}
.dl-regional-card .dl-region-label{display:inline-flex;margin-bottom:.8rem;padding:.3rem .6rem;border:1px solid rgba(230,198,108,.35);border-radius:999px;color:#e6c66c;font-size:.68rem;font-weight:850;letter-spacing:.09em;text-transform:uppercase}
.dl-process-grid{grid-template-columns:repeat(5,minmax(0,1fr))}
.dl-process-step{padding:1.15rem}
.dl-process-step b{display:grid;place-items:center;width:34px;height:34px;margin-bottom:.8rem;border-radius:10px;background:linear-gradient(135deg,#e6c66c,#9a7020);color:#101f3a}
.dl-process-step h3{margin:0;color:#e6c66c;font-size:.94rem}
.dl-founder-panel{display:flex;align-items:center;justify-content:space-between;gap:1.5rem;padding:clamp(1.5rem,4vw,2.5rem);border:1px solid rgba(230,198,108,.38);border-radius:22px;background:radial-gradient(ellipse at 90% 0%,rgba(154,112,32,.2),transparent 40%),linear-gradient(125deg,#07172f,#0f2a5a 68%,#173e78);color:#fff;box-shadow:0 22px 55px rgba(7,23,47,.2)}
.dl-founder-panel h2{margin:0 0 .55rem;color:#e6c66c}
.dl-founder-panel p{max-width:70ch;color:#dbe5f5}
.dl-founder-panel a{display:inline-flex;align-items:center;justify-content:center;min-height:46px;flex-shrink:0;padding:.8rem 1.1rem;border-radius:11px;background:linear-gradient(135deg,#e6c66c,#9a7020);color:#101f3a;font-weight:850;text-decoration:none}
@media(max-width:900px){.dl-process-grid{grid-template-columns:repeat(3,minmax(0,1fr))}}
@media(max-width:700px){.dl-audience-grid,.dl-regional-grid,.dl-pathway-grid{grid-template-columns:1fr 1fr}.dl-process-grid{grid-template-columns:1fr 1fr}.dl-founder-panel{align-items:flex-start;flex-direction:column}}
@media(max-width:480px){.dl-audience-grid,.dl-regional-grid,.dl-pathway-grid,.dl-process-grid{grid-template-columns:1fr}.dl-audience-card,.dl-regional-card,.dl-pathway-card{padding:1.2rem}.dl-process-step{padding:1rem}}
@media(prefers-reduced-motion:reduce){.dl-audience-card,.dl-regional-card,.dl-pathway-card,.dl-process-step,.dl-founder-panel a{transition:none!important;transform:none!important}}


@media(max-width:560px){
 .hero .actions{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.6rem}
 .hero .actions .btn{min-width:0;white-space:nowrap;padding:.8rem .55rem;font-size:.86rem;text-align:center}
 .hero .actions .btn:last-child{grid-column:1/-1}
}


/* 2076 visual polish: tighter desktop navigation and a more composed first fold */
@media(min-width:761px){
 .nav{display:flex;flex-direction:row;align-items:center;justify-content:space-between;gap:1rem;flex-wrap:nowrap}
 .brand{flex:0 0 auto;white-space:nowrap}
 .navlinks{display:flex;flex:0 1 auto;flex-wrap:nowrap;align-items:center;justify-content:flex-end;gap:clamp(.45rem,1vw,.9rem);margin-left:auto;white-space:nowrap}
 .navlinks a{font-size:clamp(.76rem,.92vw,.9rem)}
}
@media(min-width:761px) and (max-width:1080px){
 .nav{padding-inline:1rem;gap:.7rem}
 .brand{font-size:.78rem}
 .brand img{width:34px;height:34px}
 .navlinks{gap:.42rem}
 .navlinks a{font-size:.72rem}
}
.hero{padding-block:clamp(3.2rem,5.2vw,5.4rem)}
.hero .wrap{gap:clamp(1.6rem,3vw,2.8rem)}
.hero h1{font-size:clamp(2.45rem,4.55vw,4.35rem);line-height:1.045;max-width:690px}
.hero-copy>p{max-width:620px}
.hero-art{align-self:center}
.dl-region-seal{filter:drop-shadow(0 12px 18px rgba(0,0,0,.18))}
.dl-feature,.dl-role,.dl-audience-card,.dl-regional-card,.dl-pathway-card{will-change:transform}
@media(max-width:760px){
 .hero{padding-block:3rem}
 .hero h1{font-size:clamp(2.35rem,9vw,3.1rem);line-height:1.08}
 .hero-art{padding-left:30px;padding-right:4px}
 .dl-phone{width:132px;bottom:28px}
 .dl-phone-screen{min-height:220px;padding:10px 7px}
 .dl-region-seal{width:88px;height:88px;font-size:.48rem;right:-4px}
 .dl-region-seal strong{font-size:.61rem}
}
@media(prefers-reduced-motion:reduce){
 .dl-feature,.dl-role,.dl-audience-card,.dl-regional-card,.dl-pathway-card{will-change:auto}
}

/* High-contrast copy on the light section surfaces */
.dl-section-head p{color:#334155}

/* True metallic gold: polished bullion, reflective foil and deep gold shadows */
:root{
 --dl-gold:#d4af37;
 --dl-gold-light:#f7df78;
 --dl-gold-rich:#a87919;
 --dl-gold-deep:#76520d;
 --dl-gold-foil:#fff4bd;
}
.hero .btn,.dl-cta-card .btn{
 background:linear-gradient(112deg,#8f650b 0%,#d4af37 17%,#fff2a6 31%,#e5bd3e 43%,#a87919 57%,#f8df78 73%,#b8860b 88%,#fff0a0 100%);
 background-size:220% 100%;
 color:#101f3a;
 border:1px solid rgba(255,244,189,.9);
 box-shadow:inset 0 1px 0 rgba(255,255,255,.8),inset 0 -2px 3px rgba(92,57,0,.32),0 9px 28px rgba(184,134,11,.34);
 animation:dl-real-gold-sweep 7s ease-in-out infinite;
}
.hero .btn:hover,.dl-cta-card .btn:hover{
 filter:brightness(1.1) saturate(1.12);
 box-shadow:inset 0 1px 0 rgba(255,255,255,.9),0 0 0 1px rgba(255,242,166,.55),0 14px 38px rgba(212,175,55,.48);
}
.eyebrow,.dl-kicker,.dl-role-tag,.dl-phone-brand,.dl-founder-credit{
 color:#b8860b;
}
/* Keep small gold section labels readable on pale surfaces. */
.dl-section-head .dl-kicker{color:#805900}
.hero .eyebrow,.hero .dl-founder-credit,.hero .eyebrow *{color:#ffe58a}
.dl-progress i,.dl-role-block.gold,.dl-side-line.active{
 background:linear-gradient(90deg,#8f650b 0%,#d4af37 28%,#fff0a0 48%,#b8860b 70%,#f7df78 100%);
}
.dl-course-icon,.dl-feature-icon,.dl-role-tag{
 background:linear-gradient(135deg,#fff4bd 0%,#f1d36b 24%,#c99b25 52%,#f8e58d 76%,#a87919 100%);
 border:1px solid rgba(168,121,25,.5);
 color:#4d3508;
 box-shadow:inset 0 1px 2px rgba(255,255,255,.85),inset 0 -2px 4px rgba(92,57,0,.2),0 5px 16px rgba(168,121,25,.18);
}
.dl-feature:before,.dl-role-tag{
 background-image:linear-gradient(180deg,#fff2a6 0%,#d4af37 26%,#8f650b 52%,#f7df78 76%,#a87919 100%);
}
.dl-region-seal{
 background:radial-gradient(circle at 30% 20%,#fff8d5 0%,#f7df78 18%,#d4af37 42%,#a87919 72%,#76520d 100%);
 border-color:#8f650b;
 color:#382704;
 box-shadow:inset 0 2px 5px rgba(255,255,255,.75),inset 0 -5px 9px rgba(65,42,0,.35),0 12px 28px rgba(0,0,0,.28);
}
.dl-cta-card{
 background:linear-gradient(115deg,#76520d 0%,#b8860b 18%,#e2bd45 35%,#fff0a0 48%,#c99b25 61%,#8f650b 82%,#d4af37 100%);
 border-color:#fff0a0;
}
.dl-cta-card h2,.dl-cta-card p{color:#17243a}
@keyframes dl-real-gold-sweep{
 0%,100%{background-position:0% 50%;filter:saturate(1)}
 50%{background-position:100% 50%;filter:saturate(1.16)}
}
@media(prefers-reduced-motion:reduce){
 .hero .btn,.dl-cta-card .btn{animation:none!important;background-position:50% 50%}
}


/* Signature knowledge constellation and cinematic, accessible motion */
.dl-hero-orbit{position:absolute;z-index:2;right:-10px;top:-26px;width:190px;height:190px;pointer-events:none;opacity:.92}
.dl-hero-orbit:before,.dl-hero-orbit:after{content:"";position:absolute;inset:12%;border:1px solid rgba(248,223,120,.62);border-radius:50%;box-shadow:0 0 22px rgba(212,175,55,.18),inset 0 0 22px rgba(212,175,55,.08)}
.dl-hero-orbit:after{inset:0;border-color:rgba(255,244,189,.32);transform:rotateX(68deg) rotate(-24deg)}
.dl-hero-orbit-core{position:absolute;inset:38%;border-radius:50%;background:radial-gradient(circle at 32% 25%,#fff9d8 0,#f7df78 17%,#d4af37 43%,#8f650b 78%,#4e3608 100%);box-shadow:0 0 24px rgba(247,223,120,.65),0 0 68px rgba(212,175,55,.28)}
.dl-hero-orbit-node{position:absolute;width:9px;height:9px;border:1px solid #fff4bd;border-radius:50%;background:#d4af37;box-shadow:0 0 14px #f7df78}
.dl-hero-orbit-node:nth-of-type(1){left:11%;top:45%}.dl-hero-orbit-node:nth-of-type(2){right:13%;top:22%}.dl-hero-orbit-node:nth-of-type(3){right:19%;bottom:13%}
.dl-hero-orbit-ring{position:absolute;inset:20% 4%;border:1px solid rgba(247,223,120,.38);border-radius:50%;transform:rotate(42deg)}
.dl-constellation-section{position:relative;overflow:hidden;max-width:none;background:radial-gradient(ellipse at 50% 48%,rgba(35,75,132,.52),transparent 47%),linear-gradient(145deg,#07172f,#0c2450 55%,#081a36);color:#fff;padding:clamp(4rem,7vw,6rem) clamp(1rem,3vw,2rem)}
.dl-constellation-inner{max-width:1240px;margin:auto}
.dl-constellation-section .dl-section-head h2{color:#fff}
.dl-constellation-section .dl-section-head p{color:#d1dced}
.dl-constellation-section .dl-kicker{color:#f0d77e}
.dl-constellation-layout{display:grid;grid-template-columns:minmax(280px,.9fr) minmax(0,1.1fr);align-items:center;gap:clamp(2rem,5vw,4rem)}
.dl-constellation-visual{position:relative;min-height:390px;display:grid;place-items:center;isolation:isolate}
.dl-constellation-visual:before{content:"";position:absolute;width:min(74%,330px);aspect-ratio:1;border-radius:50%;background:radial-gradient(circle,rgba(212,175,55,.15),rgba(212,175,55,.035) 48%,transparent 72%);filter:blur(12px)}
.dl-constellation-ring{position:absolute;width:min(76%,340px);aspect-ratio:1;border:1px solid rgba(247,223,120,.38);border-radius:50%;box-shadow:0 0 30px rgba(212,175,55,.08),inset 0 0 30px rgba(212,175,55,.05)}
.dl-constellation-ring.ring-two{width:min(96%,420px);transform:rotateX(66deg) rotate(-18deg);border-color:rgba(247,223,120,.28)}
.dl-constellation-ring.ring-three{width:min(68%,290px);transform:rotateY(65deg) rotate(34deg);border-color:rgba(255,244,189,.26)}
.dl-constellation-core{position:relative;z-index:2;width:142px;aspect-ratio:1;border-radius:50%;display:grid;place-content:center;text-align:center;padding:1rem;color:#14213a;font-size:.76rem;font-weight:900;letter-spacing:.07em;background:radial-gradient(circle at 30% 22%,#fff9dc 0,#f7df78 18%,#d4af37 48%,#a87919 76%,#5c4009 100%);border:2px solid rgba(255,244,189,.88);box-shadow:0 0 28px rgba(247,223,120,.55),0 0 90px rgba(212,175,55,.2),inset 0 3px 8px rgba(255,255,255,.68),inset 0 -8px 14px rgba(72,47,4,.35)}
.dl-constellation-core span{display:block;font-size:.55rem;letter-spacing:.16em;margin-top:.3rem}
.dl-constellation-point{position:absolute;z-index:3;display:grid;place-items:center;width:66px;height:66px;border-radius:19px;border:1px solid rgba(247,223,120,.58);background:linear-gradient(145deg,rgba(255,255,255,.16),rgba(255,255,255,.055));box-shadow:0 12px 30px rgba(0,0,0,.22),inset 0 1px rgba(255,255,255,.22);color:#f7df78;font-size:1.25rem;backdrop-filter:blur(12px);animation:dl-node-float 6s ease-in-out infinite}
.dl-constellation-point.point-lessons{top:4%;left:calc(50% - 33px)}
.dl-constellation-point.point-teachers{right:4%;top:34%;animation-delay:-1.2s}
.dl-constellation-point.point-learners{right:18%;bottom:4%;animation-delay:-2.4s}
.dl-constellation-point.point-feedback{left:18%;bottom:4%;animation-delay:-3.6s}
.dl-constellation-point.point-community{left:4%;top:34%;animation-delay:-4.8s}
.dl-constellation-point small{position:absolute;top:calc(100% + 6px);white-space:nowrap;font-size:.57rem;color:#e6edf8;letter-spacing:.02em;font-weight:700}
.dl-constellation-links{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.85rem}
.dl-constellation-link{position:relative;display:block;min-height:116px;padding:1.15rem;border:1px solid rgba(230,198,108,.22);border-radius:17px;background:linear-gradient(145deg,rgba(255,255,255,.105),rgba(255,255,255,.035));color:#fff;text-decoration:none;box-shadow:0 12px 32px rgba(0,0,0,.12);transition:transform .25s,border-color .25s,background .25s}
.dl-constellation-link:hover,.dl-constellation-link:focus-visible{transform:translateY(-4px);border-color:rgba(247,223,120,.72);background:linear-gradient(145deg,rgba(212,175,55,.2),rgba(255,255,255,.055));outline:none}
.dl-constellation-link b{display:block;color:#f7df78;font-size:.95rem;margin-bottom:.35rem}
.dl-constellation-link span{display:block;color:#d1dced;font-size:.79rem;line-height:1.6}
.dl-constellation-link:after{content:"↗";position:absolute;right:1rem;top:1rem;color:#f7df78}
.dl-motion-ready .dl-reveal{opacity:0;transform:translateY(20px);transition:opacity .65s ease,transform .65s cubic-bezier(.2,.7,.2,1)}
.dl-motion-ready .dl-reveal.is-visible{opacity:1;transform:translateY(0)}
@keyframes dl-node-float{0%,100%{translate:0 0}50%{translate:0 -8px}}
@keyframes dl-constellation-glow{0%,100%{filter:drop-shadow(0 0 8px rgba(212,175,55,.12))}50%{filter:drop-shadow(0 0 18px rgba(247,223,120,.34))}}
.dl-constellation-core{animation:dl-constellation-glow 5s ease-in-out infinite}
@media(max-width:820px){.dl-constellation-layout{grid-template-columns:1fr}.dl-constellation-visual{min-height:360px}.dl-constellation-links{max-width:760px;margin:auto}}
@media(max-width:560px){.dl-hero-orbit{width:116px;height:116px;right:-8px;top:-12px}.hero-art{overflow:visible}.dl-constellation-visual{min-height:300px}.dl-constellation-core{width:112px;font-size:.65rem}.dl-constellation-point{width:54px;height:54px;border-radius:15px}.dl-constellation-point small{font-size:.5rem}.dl-constellation-links{grid-template-columns:1fr}.dl-constellation-link{min-height:0;padding:1rem}}
@media(prefers-reduced-motion:reduce){.dl-hero-orbit,.dl-constellation-point,.dl-constellation-core{animation:none!important}.dl-motion-ready .dl-reveal{opacity:1!important;transform:none!important;transition:none!important}}

/* Metallic silver secondary finish + visual storytelling for existing cards */
:root{--dl-silver:#c8d0d8;--dl-silver-hi:#f7fafc;--dl-silver-mid:#aeb8c3;--dl-silver-deep:#66727f;--dl-silver-shadow:#3d4854}
.dl-hero-orbit-ring,.dl-constellation-ring{border-color:rgba(218,227,236,.48);box-shadow:0 0 24px rgba(205,216,228,.12),inset 0 0 20px rgba(205,216,228,.08)}
.dl-constellation-point{border-color:rgba(218,227,236,.66);background:linear-gradient(145deg,rgba(247,250,252,.22),rgba(102,114,127,.12));box-shadow:0 12px 30px rgba(0,0,0,.24),inset 0 1px rgba(255,255,255,.48)}
.dl-constellation-point:before{content:"";position:absolute;inset:5px;border:1px solid rgba(247,250,252,.22);border-radius:13px;pointer-events:none}
.dl-constellation-core{border-color:rgba(247,250,252,.9);box-shadow:0 0 28px rgba(247,250,252,.2),0 0 90px rgba(205,216,228,.12),inset 0 3px 8px rgba(255,255,255,.72),inset 0 -8px 14px rgba(45,55,66,.32)}
.dl-constellation-section{background:radial-gradient(ellipse at 50% 48%,rgba(174,184,195,.16),transparent 48%),linear-gradient(145deg,#07172f,#0c2450 55%,#081a36)}
.dl-constellation-link{border-color:rgba(205,216,228,.28)}
.dl-constellation-link:hover,.dl-constellation-link:focus-visible{border-color:rgba(247,250,252,.82);background:linear-gradient(145deg,rgba(205,216,228,.17),rgba(255,255,255,.055))}
.dl-constellation-link:after{color:var(--dl-silver-hi)}
.dl-constellation-link b{color:#f0d78a}
.dl-constellation-link span{color:#d8e1eb}
.dl-feature,.dl-audience-card,.dl-regional-card,.dl-pathway-card,.dl-process-step,.dl-constellation-link{position:relative;overflow:hidden}
.dl-feature{padding-top:1.15rem}
.dl-card-visual{position:relative;isolation:isolate;display:grid;place-items:center;min-height:148px;margin:0 0 1.05rem;border:1px solid rgba(157,171,188,.32);border-radius:15px;overflow:hidden;background:radial-gradient(ellipse at 50% 45%,rgba(247,250,252,.98),rgba(226,233,241,.86) 52%,rgba(202,212,224,.72));box-shadow:inset 0 1px rgba(255,255,255,.94),inset 0 -16px 28px rgba(74,88,104,.08),0 8px 20px rgba(15,42,90,.07)}
.dl-card-visual:before{content:"";position:absolute;inset:0;background:linear-gradient(115deg,transparent 22%,rgba(255,255,255,.72) 46%,transparent 64%);opacity:.58;pointer-events:none}
.dl-card-visual:after{content:"";position:absolute;width:72%;height:1px;bottom:22px;background:linear-gradient(90deg,transparent,rgba(102,114,127,.38),transparent);box-shadow:0 5px 18px rgba(61,72,84,.12)}
.dl-card-visual span{position:absolute;display:block}
.dl-art-orbit{width:94px;height:94px;border:1px solid rgba(102,114,127,.38);border-radius:50%;transform:rotateX(62deg) rotate(-25deg);box-shadow:0 0 0 12px rgba(174,184,195,.08),0 0 0 24px rgba(174,184,195,.05)}
.dl-art-object{z-index:2;width:62px;height:76px;border:1px solid #8793a0;border-radius:9px;background:linear-gradient(145deg,#fff 0%,#dfe5eb 48%,#aeb8c3 100%);box-shadow:0 12px 20px rgba(45,55,66,.2),inset 0 1px rgba(255,255,255,.98),inset -5px -5px 12px rgba(61,72,84,.12)}
.dl-art-object:before,.dl-art-object:after{content:"";position:absolute;display:block}
.dl-art-object:before{left:11px;right:11px;top:19px;height:3px;border-radius:4px;background:linear-gradient(90deg,#a87919,#f0d78a)}
.dl-art-object:after{left:11px;right:17px;top:30px;height:18px;border-top:1px solid #9ba7b4;border-bottom:1px solid #c3ccd5;box-shadow:0 7px 0 -0.2px #aeb8c3}
.dl-art-node{z-index:3;width:12px;height:12px;border:1px solid #fff;border-radius:50%;background:radial-gradient(circle at 30% 25%,#fff,#d9e0e7 40%,#7e8a97 100%);box-shadow:0 3px 8px rgba(45,55,66,.25)}
.dl-art-node.node-a{transform:translate(-57px,-27px)}.dl-art-node.node-b{transform:translate(58px,18px)}.dl-art-node.node-c{transform:translate(0,53px)}
.dl-art-book .dl-art-object{width:84px;height:65px;border-radius:7px 12px 12px 7px;transform:perspective(300px) rotateY(-12deg)}
.dl-art-book .dl-art-object:after{top:0;left:41px;right:auto;width:1px;height:100%;background:#9ca8b5;box-shadow:4px 0 0 rgba(255,255,255,.7)}
.dl-art-pencil .dl-art-object{width:16px;height:92px;border-radius:8px 8px 4px 4px;transform:rotate(38deg);background:linear-gradient(90deg,#697582,#f7fafc 35%,#aeb8c3 70%,#596573)}
.dl-art-pencil .dl-art-object:before{left:2px;right:2px;top:0;height:12px;border-radius:8px 8px 2px 2px;background:linear-gradient(90deg,#a87919,#f0d78a)}
.dl-art-pencil .dl-art-object:after{left:4px;right:4px;top:87px;height:0;border-left:4px solid transparent;border-right:4px solid transparent;border-top:9px solid #56616d}
.dl-art-feedback .dl-art-object{width:76px;height:76px;border-radius:50%;background:radial-gradient(circle at 30% 25%,#fff,#dfe5eb 42%,#aeb8c3 78%,#66727f);border:2px solid #f7fafc}
.dl-art-feedback .dl-art-object:before{left:21px;top:33px;width:17px;height:9px;border-left:4px solid #a87919;border-bottom:4px solid #a87919;transform:rotate(-45deg);background:none}
.dl-art-feedback .dl-art-object:after{display:none}
.dl-art-community .dl-art-object{width:25px;height:25px;border-radius:50%;transform:translate(-35px,-5px);box-shadow:0 0 0 12px rgba(174,184,195,.22),54px 0 0 -1px #aeb8c3,54px 0 0 11px rgba(174,184,195,.2),27px 38px 0 -1px #8793a0,27px 38px 0 11px rgba(174,184,195,.18)}
.dl-art-community .dl-art-object:before{left:20px;top:39px;width:60px;height:1px;background:#8793a0;transform:rotate(34deg)}
.dl-art-community .dl-art-object:after{left:20px;top:5px;width:60px;height:1px;background:#8793a0;transform:rotate(-8deg)}
.dl-art-record .dl-art-object{width:68px;height:82px;border-left:5px solid #8793a0}
.dl-art-record .dl-art-object:after{top:16px;height:42px;border-top:1px solid #8793a0;border-bottom:1px solid #8793a0;box-shadow:0 14px 0 -0.2px #aeb8c3}
.dl-art-progress .dl-art-object{width:94px;height:62px;border:0;border-bottom:2px solid #8793a0;border-radius:0;background:linear-gradient(0deg,rgba(174,184,195,.22),transparent)}
.dl-art-progress .dl-art-object:before{left:5px;top:20px;width:82px;height:35px;border-left:3px solid #a87919;border-top:3px solid #a87919;transform:skewY(-18deg);background:none}
.dl-art-progress .dl-art-object:after{left:76px;top:13px;width:9px;height:9px;border-radius:50%;background:#f0d78a;box-shadow:0 0 0 5px rgba(168,121,25,.16)}
.dl-art-learners .dl-art-object,.dl-art-educators .dl-art-object,.dl-art-schools .dl-art-object{width:78px;height:68px;border-radius:14px}
.dl-art-learners .dl-art-object:after{left:16px;top:12px;width:44px;height:36px;border:1px solid #8793a0;border-radius:5px;background:linear-gradient(180deg,#fff 0 20%,transparent 20% 100%);box-shadow:0 7px 0 -5px #a87919,0 14px 0 -5px #aeb8c3}
.dl-art-educators .dl-art-object{transform:rotate(-8deg);background:linear-gradient(145deg,#fff,#cbd4de)}
.dl-art-educators .dl-art-object:after{left:19px;top:15px;width:38px;height:30px;border:2px solid #8793a0;border-radius:50% 50% 8px 8px;background:linear-gradient(180deg,#f0d78a 0 30%,#aeb8c3 31%)}
.dl-art-schools .dl-art-object{width:84px;height:66px;border-radius:8px;background:linear-gradient(145deg,#fff,#b6c0cb)}
.dl-art-schools .dl-art-object:before{left:24px;top:-12px;width:34px;height:20px;border:1px solid #8793a0;background:linear-gradient(135deg,#f7fafc,#aeb8c3);clip-path:polygon(50% 0,100% 100%,0 100%)}
.dl-art-schools .dl-art-object:after{left:12px;top:20px;width:10px;height:18px;background:#a87919;box-shadow:22px 0 #8793a0,44px 0 #8793a0}
.dl-art-region-zim .dl-art-object,.dl-art-region-sa .dl-art-object,.dl-art-region-africa .dl-art-object,.dl-art-region-global .dl-art-object{width:86px;height:86px;border-radius:50%;background:radial-gradient(circle at 28% 22%,#fff 0,#e5ebf1 24%,#aeb8c3 65%,#66727f 100%);box-shadow:inset -12px -8px 20px rgba(45,55,66,.28),0 12px 20px rgba(45,55,66,.2)}
.dl-art-region-zim .dl-art-object:before,.dl-art-region-sa .dl-art-object:before,.dl-art-region-africa .dl-art-object:before,.dl-art-region-global .dl-art-object:before{left:18px;top:18px;width:48px;height:48px;border:1px solid rgba(61,72,84,.55);border-radius:50%;background:linear-gradient(90deg,transparent 46%,rgba(61,72,84,.45) 48%,transparent 51%),linear-gradient(0deg,transparent 46%,rgba(61,72,84,.4) 48%,transparent 51%);box-shadow:inset 9px 0 0 -8px #66727f,inset -9px 0 0 -8px #66727f}
.dl-art-region-zim .dl-art-object:after,.dl-art-region-sa .dl-art-object:after,.dl-art-region-africa .dl-art-object:after,.dl-art-region-global .dl-art-object:after{left:35px;top:30px;width:19px;height:24px;border-radius:60% 35% 55% 30%;background:linear-gradient(135deg,#d4af37,#8f650b);transform:rotate(24deg)}
.dl-art-region-sa .dl-art-object:after{transform:rotate(72deg) scale(.72);left:29px;top:33px}
.dl-art-region-africa .dl-art-object:after{transform:rotate(18deg) scale(1.25);left:34px;top:27px}
.dl-art-region-global .dl-art-object:after{left:25px;top:24px;width:36px;height:36px;border:1px solid #a87919;border-radius:50%;background:transparent;transform:none}
.dl-art-primary .dl-art-object,.dl-art-secondary .dl-art-object,.dl-art-syllabus .dl-art-object{width:78px;height:68px;border-radius:10px}
.dl-art-primary .dl-art-object:after{left:19px;top:12px;width:30px;height:30px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#fff,#d4af37);box-shadow:20px 18px 0 -8px #8793a0}
.dl-art-secondary .dl-art-object:after{left:14px;top:16px;width:38px;height:34px;border:2px solid #8793a0;border-radius:4px;background:linear-gradient(90deg,transparent 48%,#a87919 49% 52%,transparent 53%),linear-gradient(0deg,transparent 48%,#aeb8c3 49% 52%,transparent 53%)}
.dl-art-syllabus .dl-art-object:after{left:14px;top:12px;width:38px;height:42px;border-left:2px solid #a87919;border-top:2px solid #aeb8c3;box-shadow:8px 8px 0 -5px #8793a0,16px 16px 0 -5px #aeb8c3}
.dl-art-step .dl-art-object{width:52px;height:52px;border-radius:50%;background:radial-gradient(circle at 30% 25%,#fff,#dfe5eb 42%,#8793a0 100%)}
.dl-art-step .dl-art-object:before{left:16px;top:25px;width:19px;height:10px;border-left:3px solid #a87919;border-bottom:3px solid #a87919;transform:rotate(-45deg);background:none}
.dl-art-step .dl-art-object:after{display:none}
.dl-audience-card .dl-card-visual,.dl-regional-card .dl-card-visual,.dl-pathway-card .dl-card-visual{min-height:164px}
.dl-process-step .dl-card-visual{min-height:112px;margin-bottom:.8rem}
.dl-constellation-link .dl-card-visual{min-height:94px;margin:-.2rem 0 .8rem;background:linear-gradient(145deg,rgba(247,250,252,.14),rgba(174,184,195,.07));border-color:rgba(205,216,228,.22);box-shadow:inset 0 1px rgba(255,255,255,.16)}
.dl-constellation-link .dl-art-object{transform:scale(.76)}
.dl-feature h3,.dl-audience-card h3,.dl-regional-card h3,.dl-pathway-card h3,.dl-process-step h3{position:relative;z-index:1}
.dl-feature p,.dl-audience-card p,.dl-regional-card p,.dl-pathway-card p,.dl-process-step p{position:relative;z-index:1}
.dl-role-screen{background:linear-gradient(145deg,#f7fafc,#dfe5eb);border-color:#aeb8c3;box-shadow:inset 0 1px rgba(255,255,255,.96),inset 0 -12px 24px rgba(61,72,84,.09)}
.dl-role-screen:before{content:"";display:block;position:absolute;right:12px;top:12px;width:42px;height:42px;border-radius:50%;background:radial-gradient(circle at 30% 25%,#fff,#dfe5eb 40%,#8793a0);box-shadow:0 0 0 7px rgba(174,184,195,.16),0 0 0 14px rgba(174,184,195,.1)}
.dl-role-bars i{background:linear-gradient(180deg,#f7fafc,#aeb8c3);border:1px solid rgba(102,114,127,.18);box-shadow:inset 0 1px rgba(255,255,255,.8)}
.dl-role-block.gold{background:linear-gradient(90deg,#9a7020,#f0d78a)}
.dl-card-visual,.dl-card-visual *{pointer-events:none}
@media(max-width:560px){.dl-card-visual{min-height:126px}.dl-audience-card .dl-card-visual,.dl-regional-card .dl-card-visual,.dl-pathway-card .dl-card-visual{min-height:138px}}
/* Polished chrome finish, explanatory micro-diagrams and tighter vertical rhythm */
.dl-card-visual{min-height:104px!important;padding:0 8px 27px!important;margin-bottom:.65rem!important;background:radial-gradient(ellipse at 25% 5%,#fff,transparent 45%),linear-gradient(110deg,#526a80 0%,#eaf5ff 14%,#fff 27%,#8ba4ba 39%,#fff 51%,#b5cadd 65%,#fff 77%,#526a80 90%,#eaf5ff 100%)!important;border:1px solid rgba(255,255,255,.98)!important;box-shadow:inset 0 2px 3px #fff,inset 0 -4px 9px rgba(35,57,79,.28),0 7px 15px rgba(15,42,90,.12)!important}
.dl-card-visual:before{background:linear-gradient(112deg,transparent 8%,rgba(255,255,255,.98) 24%,transparent 42%,rgba(255,255,255,.82) 62%,transparent 78%)!important;opacity:.95!important}
.dl-art-object{background:linear-gradient(105deg,#536a80,#eaf5ff 14%,#fff 28%,#8da4ba 42%,#fff 55%,#b4c8d9 70%,#fff 83%,#536b82)!important;border:1px solid #fff!important;box-shadow:0 10px 18px rgba(26,48,70,.3),inset 0 2px 3px #fff,inset 0 -4px 8px rgba(36,59,82,.34)!important}
.dl-art-node{background:radial-gradient(circle at 28% 20%,#fff,#eaf7ff 25%,#9bbbd3 58%,#31516e)!important;border-color:#fff!important}
.dl-visual-caption{position:absolute!important;z-index:5;left:6px;right:6px;bottom:5px;display:flex!important;align-items:center;justify-content:center;gap:4px;white-space:nowrap}
.dl-visual-caption b{display:inline-flex!important;position:static!important;padding:4px 6px;border:1px solid rgba(255,255,255,.9);border-radius:99px;background:linear-gradient(#fff,#dcebf7);color:#153451;font-size:clamp(.43rem,.68vw,.6rem);font-weight:850;letter-spacing:.025em;line-height:1.05;box-shadow:0 2px 5px rgba(29,55,79,.15)}
.dl-visual-caption i{position:static!important;color:#274c6b;font-style:normal;font-weight:900;font-size:.7rem}
.dl-art-feedback .dl-art-object:before,.dl-art-step .dl-art-object:before{border-color:#13a477!important}
.dl-art-community .dl-art-object{background:linear-gradient(135deg,#a78bfa,#6546b8)!important;box-shadow:0 0 0 12px rgba(124,91,194,.18),54px 0 0 -1px #21a6b5,54px 0 0 11px rgba(33,166,181,.16),27px 38px 0 -1px #e6b84e,27px 38px 0 11px rgba(230,184,78,.16)!important}
.dl-art-progress .dl-art-object:before{border-color:#0d9b78!important}
.dl-audience-card .dl-card-visual,.dl-regional-card .dl-card-visual,.dl-pathway-card .dl-card-visual{min-height:104px!important}
.dl-process-step .dl-card-visual{min-height:92px!important}
.dl-constellation-link .dl-card-visual{min-height:82px!important;margin-bottom:.45rem!important}
.dl-section{padding-top:clamp(2rem,3vw,2.8rem)!important;padding-bottom:clamp(2rem,3vw,2.8rem)!important}
.dl-section-head{margin-bottom:1rem!important}
.dl-feature-grid,.dl-role-grid,.dl-audience-grid,.dl-regional-grid,.dl-pathway-grid,.dl-process-grid,.dl-constellation-links{gap:.7rem!important}
.dl-feature,.dl-role,.dl-audience-card,.dl-regional-card,.dl-pathway-card,.dl-constellation-link{padding:.9rem!important}
@media(max-width:560px){.dl-section{padding-top:1.7rem!important;padding-bottom:1.7rem!important}.dl-card-visual{min-height:94px!important;padding-bottom:25px!important}.dl-audience-card .dl-card-visual,.dl-regional-card .dl-card-visual,.dl-pathway-card .dl-card-visual{min-height:94px!important}.dl-visual-caption{gap:2px}.dl-visual-caption b{padding:3px 4px;font-size:.4rem;letter-spacing:0}.dl-art-object{transform:scale(.78)!important}.dl-art-book .dl-art-object{transform:perspective(300px) rotateY(-12deg) scale(.78)!important}.dl-art-pencil .dl-art-object{transform:rotate(38deg) scale(.78)!important}.dl-constellation-section{padding-top:2rem!important;padding-bottom:2rem!important}}
@media(prefers-reduced-motion:reduce){.dl-card-visual,.dl-visual-caption{animation:none!important;transition:none!important}}



/* Editorial art direction: remove pale frosted panels; make every illustration tell the card's story. */
.dl-card-visual{
 background-color:#081a35!important;
 background-image:radial-gradient(ellipse at 50% 42%,rgba(35,75,125,.72),transparent 66%),linear-gradient(145deg,#102d59,#07162e)!important;
 border:1px solid rgba(230,198,108,.32)!important;
 box-shadow:inset 0 1px rgba(255,255,255,.08),0 12px 26px rgba(3,12,28,.22)!important;
}
.dl-card-visual:before{background:linear-gradient(112deg,transparent 30%,rgba(230,198,108,.12) 49%,transparent 67%)!important;opacity:.7!important}
.dl-card-visual:after{background:linear-gradient(90deg,transparent,rgba(230,198,108,.48),transparent)!important}
.dl-art-orbit{border-color:rgba(230,198,108,.5)!important;box-shadow:0 0 0 12px rgba(230,198,108,.06),0 0 0 24px rgba(230,198,108,.035)!important}
.dl-art-object{border-color:#f0d78a!important;background:linear-gradient(145deg,#fff0bd 0%,#d5aa43 44%,#674713 100%)!important;box-shadow:0 15px 28px rgba(0,0,0,.38),inset 0 1px rgba(255,255,255,.62)!important}
.dl-art-object:before{background:linear-gradient(90deg,#674713,#fff0bd,#9a7020)!important}
.dl-art-node{border-color:#fff0bd!important;background:radial-gradient(circle at 30% 25%,#fff,#e6c66c 48%,#674713)!important}
.dl-visual-caption{background:rgba(5,17,36,.82)!important;border:1px solid rgba(230,198,108,.34)!important;color:#f8e8ad!important;box-shadow:0 8px 22px rgba(0,0,0,.24)!important}
.dl-visual-caption b{color:#fff0bd!important}
.dl-feature,.dl-role,.dl-audience-card,.dl-regional-card,.dl-pathway-card,.dl-process-step,.dl-constellation-link{background-color:#0a1d3b!important}
.dl-feature h3,.dl-role h3,.dl-audience-card h3,.dl-regional-card h3,.dl-pathway-card h3,.dl-process-step h3{color:#f0d78a!important}
.dl-feature p,.dl-role p,.dl-audience-card p,.dl-regional-card p,.dl-pathway-card p,.dl-process-step p{color:#dbe5f5!important}
.dl-feature-icon{background:linear-gradient(145deg,#f8e8ad,#c69a35)!important;color:#0b2044!important}
.dl-art-region-zim{background-image:linear-gradient(90deg,transparent 0 24%,rgba(255,255,255,.04) 24% 100%),linear-gradient(to bottom,#009739 0 14.28%,#f4c542 14.28% 28.56%,#d9272e 28.56% 42.84%,#101820 42.84% 57.12%,#d9272e 57.12% 71.4%,#f4c542 71.4% 85.68%,#009739 85.68% 100%)!important}
.dl-art-region-zim .dl-art-object{width:82px!important;height:82px!important;border-radius:50%!important;background:radial-gradient(circle,#f8e8ad 0 25%,#c69a35 26% 48%,#674713 49% 53%,transparent 54%)!important;border:2px solid #f8e8ad!important;box-shadow:0 0 0 8px rgba(255,255,255,.1),0 14px 28px rgba(0,0,0,.45)!important}
.dl-art-region-zim .dl-art-object:before{left:24px!important;top:26px!important;width:35px!important;height:24px!important;background:#fff0bd!important;clip-path:polygon(0 46%,20% 28%,40% 38%,56% 0,70% 30%,100% 20%,82% 54%,100% 80%,62% 67%,45% 100%,35% 66%,8% 78%)!important;border:0!important}
.dl-art-region-zim .dl-art-object:after{display:none!important}
.dl-art-region-sa{background-image:linear-gradient(145deg,rgba(0,0,0,.08),rgba(0,0,0,.2)),linear-gradient(to bottom,#de3833 0 33%,#fff 33% 42%,#007a4d 42% 58%,#fff 58% 67%,#002395 67% 100%)!important}
.dl-art-region-sa .dl-art-object{background:linear-gradient(135deg,#007a4d 0 35%,#ffb612 35% 48%,#de3833 48% 63%,#fff 63% 72%,#002395 72%)!important;border:2px solid #fff!important}
.dl-art-region-africa{background:radial-gradient(ellipse at 50% 50%,rgba(198,154,53,.2),transparent 64%),linear-gradient(145deg,#0d2a50,#06152c)!important}
.dl-art-region-africa .dl-art-object{width:90px!important;height:100px!important;border:0!important;border-radius:0!important;clip-path:polygon(35% 0,58% 5%,72% 17%,68% 29%,83% 39%,76% 51%,69% 66%,59% 76%,55% 94%,42% 100%,35% 84%,29% 72%,22% 59%,17% 44%,24% 29%,19% 16%)!important;background:linear-gradient(135deg,#f8e8ad,#c69a35 52%,#674713)!important}
.dl-art-region-africa .dl-art-object:before{left:20px!important;top:20px!important;width:54px!important;height:62px!important;border:1px solid rgba(7,23,47,.7)!important;background:linear-gradient(to bottom,#009739 0 14%,#f4c542 14% 28%,#d9272e 28% 42%,#101820 42% 57%,#d9272e 57% 71%,#f4c542 71% 85%,#009739 85%)!important;clip-path:polygon(35% 0,58% 5%,72% 17%,68% 29%,83% 39%,76% 51%,69% 66%,59% 76%,55% 94%,42% 100%,35% 84%,29% 72%,22% 59%,17% 44%,24% 29%,19% 16%)!important}
.dl-art-region-global{background:radial-gradient(circle at 50% 45%,rgba(56,133,190,.35),transparent 62%),linear-gradient(145deg,#07172f,#102d59)!important}
.dl-art-region-global .dl-art-object{background:radial-gradient(circle at 30% 25%,#dff5ff,#4e9bd1 42%,#17436e 76%)!important;border:2px solid #d8efff!important}
.dl-art-region-global .dl-art-object:before{background:linear-gradient(90deg,transparent 46%,rgba(255,255,255,.75) 48%,transparent 51%),linear-gradient(0deg,transparent 46%,rgba(255,255,255,.65) 48%,transparent 51%)!important}
.dl-art-region-global .dl-art-object:after{display:block!important;left:12px!important;top:20px!important;width:60px!important;height:42px!important;border:1px solid rgba(255,255,255,.7)!important;border-radius:50%!important;background:transparent!important}
.dl-art-learners .dl-art-object:after,.dl-art-educators .dl-art-object:after,.dl-art-schools .dl-art-object:after{border-color:#674713!important}
.dl-art-educators .dl-art-object:after{background:linear-gradient(180deg,#e6c66c 0 30%,#102d59 31%)!important}
.dl-art-schools .dl-art-object:after{background:#102d59!important}
.dl-art-book .dl-art-object:after,.dl-art-record .dl-art-object:after,.dl-art-secondary .dl-art-object:after,.dl-art-syllabus .dl-art-object:after{border-color:#674713!important}
.dl-art-feedback .dl-art-object:before,.dl-art-step .dl-art-object:before{border-color:#0f2a5a!important}
.dl-art-progress .dl-art-object{background:linear-gradient(145deg,#102d59,#06152c)!important;border-bottom-color:#e6c66c!important}
.dl-art-progress .dl-art-object:before{border-color:#e6c66c!important}
.dl-art-community .dl-art-object{background:#e6c66c!important;box-shadow:0 0 0 12px rgba(230,198,108,.18),54px 0 0 -1px #e6c66c,54px 0 0 11px rgba(230,198,108,.15),27px 38px 0 -1px #f8e8ad,27px 38px 0 11px rgba(230,198,108,.12)!important}
.dl-role-screen{background:linear-gradient(145deg,#0b2044,#102d59)!important;border-color:rgba(230,198,108,.24)!important}
.dl-role-block{background:#36577f!important}
.dl-role-block.gold{background:linear-gradient(100deg,#674713,#9a7020 24%,#e6c66c 50%,#c69a35 76%,#674713)!important}
.dl-role-tag{color:#101f3a!important}
@media(max-width:900px){.dl-regional-grid{grid-template-columns:repeat(2,minmax(0,1fr))!important}.dl-process-grid{grid-template-columns:repeat(2,minmax(0,1fr))!important}}
@media(max-width:560px){.dl-card-visual{min-height:132px!important}.dl-audience-card .dl-card-visual,.dl-regional-card .dl-card-visual,.dl-pathway-card .dl-card-visual{min-height:142px!important}.dl-process-grid{grid-template-columns:1fr!important}}


`;

const interactionCss = `/* Signature Dallyletter card motion: bold focus, tactile zoom, never fullscreen */\n.dl-interactive-card{position:relative;z-index:1;cursor:zoom-in;touch-action:manipulation;transform:translate3d(0,0,0) scale(var(--dl-depth-scale,1));transform-origin:center center;transition:transform .48s cubic-bezier(.16,1,.3,1),box-shadow .42s ease,filter .42s ease,outline-color .25s ease;will-change:transform}\n.dl-interactive-card.dl-scroll-focus{z-index:18;transform:translate3d(0,-9px,0) scale(1.12);outline:2px solid rgba(212,175,55,.9);outline-offset:5px;box-shadow:0 28px 58px rgba(7,24,52,.34),0 0 0 2px rgba(255,239,166,.68),0 0 42px rgba(212,175,55,.34);animation:dl-card-focus-glow 1.9s ease-in-out infinite}\n.dl-interactive-card.dl-zoomed{z-index:60!important;cursor:zoom-out;transform:translate3d(0,-12px,0) scale(1.24)!important;outline:3px solid rgba(255,239,166,.98);outline-offset:6px;box-shadow:0 38px 92px rgba(5,20,45,.48),0 0 0 3px rgba(218,181,91,.92),0 0 58px rgba(212,175,55,.48)!important;filter:saturate(1.14);animation:dl-card-zoom-arrive .46s cubic-bezier(.16,1,.3,1) both}\n.dl-interactive-card.dl-zoomed .dl-card-visual{filter:brightness(1.1) saturate(1.14)}\n.dl-interactive-card:focus-visible{outline:3px solid #d8b65f;outline-offset:6px}\n.dl-constellation-link-action{position:relative;z-index:2;display:block;color:inherit;text-decoration:none;padding-right:1.1rem}\n.dl-constellation-link-action:focus-visible{outline:2px solid #f0d78a;outline-offset:4px;border-radius:6px}\n@keyframes dl-card-zoom-arrive{0%{transform:translate3d(0,0,0) scale(1)}65%{transform:translate3d(0,-15px,0) scale(1.28)}100%{transform:translate3d(0,-12px,0) scale(1.24)}}\n@keyframes dl-card-focus-glow{0%,100%{box-shadow:0 22px 48px rgba(7,24,52,.28),0 0 0 1px rgba(255,239,166,.52),0 0 22px rgba(212,175,55,.2)}50%{box-shadow:0 30px 64px rgba(7,24,52,.38),0 0 0 3px rgba(255,239,166,.82),0 0 48px rgba(212,175,55,.46)}}\n@media(max-width:560px){.dl-interactive-card.dl-scroll-focus{transform:translate3d(0,-6px,0) scale(1.1)}.dl-interactive-card.dl-zoomed{transform:translate3d(0,-8px,0) scale(1.18)!important;animation:dl-card-zoom-arrive-mobile .46s cubic-bezier(.16,1,.3,1) both}}\n@keyframes dl-card-zoom-arrive-mobile{0%{transform:translate3d(0,0,0) scale(1)}65%{transform:translate3d(0,-10px,0) scale(1.21)}100%{transform:translate3d(0,-8px,0) scale(1.18)}}\n@media(prefers-reduced-motion:reduce){.dl-interactive-card{transition:none!important;will-change:auto;animation:none!important}.dl-interactive-card.dl-scroll-focus,.dl-interactive-card.dl-zoomed{transform:none!important;animation:none!important}}\n/* Focus cards are promoted above the page, not trapped by neighbouring cards. */\n.dl-interactive-card{position:relative;isolation:isolate;overflow:visible!important;z-index:2;backface-visibility:hidden}\n.dl-interactive-card.dl-scroll-focus,.dl-interactive-card.dl-zoomed{z-index:9999!important;filter:drop-shadow(0 28px 38px rgba(8,25,48,.32));}\n.dl-section:has(.dl-interactive-card.dl-scroll-focus),.dl-section:has(.dl-interactive-card.dl-zoomed),.dl-role-section:has(.dl-interactive-card.dl-scroll-focus),.dl-role-section:has(.dl-interactive-card.dl-zoomed),.dl-constellation-section:has(.dl-interactive-card.dl-scroll-focus),.dl-constellation-section:has(.dl-interactive-card.dl-zoomed){position:relative;z-index:80;overflow:visible}\n.dl-interactive-card.dl-scroll-focus .dl-feature-icon,.dl-interactive-card.dl-zoomed .dl-feature-icon{width:62px;height:62px;margin-bottom:1.1rem;border-radius:17px;font-size:1.35rem;box-shadow:0 12px 28px rgba(35,70,94,.2),inset 0 1px rgba(255,255,255,.95);filter:contrast(1.16) saturate(1.18)}\n.dl-interactive-card.dl-scroll-focus .dl-card-visual,.dl-interactive-card.dl-zoomed .dl-card-visual{min-height:180px;margin-bottom:1.25rem;border-color:rgba(72,160,177,.72);box-shadow:0 14px 34px rgba(12,51,72,.18),inset 0 1px rgba(255,255,255,.96)}\n.dl-interactive-card.dl-scroll-focus .dl-art-object,.dl-interactive-card.dl-zoomed .dl-art-object{transform:scale(1.16);filter:contrast(1.22) brightness(1.04);box-shadow:0 18px 28px rgba(24,48,65,.3),inset 0 1px rgba(255,255,255,.98)}\n.dl-interactive-card.dl-scroll-focus .dl-visual-caption,.dl-interactive-card.dl-zoomed .dl-visual-caption{gap:.55rem;padding:.55rem .75rem;font-size:.66rem;letter-spacing:.045em;flex-wrap:wrap;justify-content:center}\n.dl-interactive-card.dl-scroll-focus h3,.dl-interactive-card.dl-zoomed h3{font-size:clamp(1.12rem,2vw,1.32rem);line-height:1.22;letter-spacing:-.015em}\n.dl-interactive-card.dl-scroll-focus p,.dl-interactive-card.dl-zoomed p,.dl-interactive-card.dl-scroll-focus span,.dl-interactive-card.dl-zoomed span{font-size:1rem;line-height:1.65}\n.dl-feature,.dl-role,.dl-audience-card,.dl-regional-card,.dl-pathway-card,.dl-process-step,.dl-constellation-link{background-image:linear-gradient(145deg,rgba(250,254,255,.91),rgba(229,242,246,.88)),url(\"https://images.unsplash.com/photo-1516321318423-f06f85e504b3?auto=format&fit=crop&w=1200&q=78\");background-size:cover;background-position:center}\n.dl-role{background-image:linear-gradient(145deg,rgba(249,253,255,.92),rgba(224,239,245,.9)),url(\"https://images.unsplash.com/photo-1509062522246-3755977927d7?auto=format&fit=crop&w=1200&q=78\")}\n.dl-audience-card{background-image:linear-gradient(145deg,rgba(247,252,255,.9),rgba(223,241,244,.86)),url(\"https://images.unsplash.com/photo-1529390079861-591de354faf5?auto=format&fit=crop&w=1200&q=78\")}\n.dl-regional-card{background-image:linear-gradient(145deg,rgba(248,251,255,.9),rgba(231,236,250,.86)),url(\"https://images.unsplash.com/photo-1470252649378-9c29740c9fa8?auto=format&fit=crop&w=1200&q=78\")}\n.dl-pathway-card{background-image:linear-gradient(145deg,rgba(250,253,255,.91),rgba(226,240,246,.87)),url(\"https://images.unsplash.com/photo-1503676260728-1c00da094a0b?auto=format&fit=crop&w=1200&q=78\")}\n.dl-process-step{background-image:linear-gradient(145deg,rgba(250,253,255,.92),rgba(229,242,247,.88)),url(\"https://images.unsplash.com/photo-1509062522246-3755977927d7?auto=format&fit=crop&w=1200&q=78\")}\n.dl-constellation-link{background-image:linear-gradient(145deg,rgba(15,39,67,.72),rgba(17,62,82,.68)),url(\"https://images.unsplash.com/photo-1516321318423-f06f85e504b3?auto=format&fit=crop&w=1000&q=76\");background-size:cover;background-position:center;color:#fff}\n.dl-constellation-visual{background-image:radial-gradient(circle at 50% 48%,rgba(20,194,190,.2),rgba(12,36,65,.2) 55%,transparent 75%),url(\"https://images.unsplash.com/photo-1451187580459-43490279c0fa?auto=format&fit=crop&w=1200&q=80\");background-size:cover;background-position:center;border-radius:30px;filter:saturate(.9)}\n.dl-constellation-visual:after{content:\"\";position:absolute;inset:0;border-radius:30px;background:linear-gradient(145deg,rgba(8,31,56,.34),rgba(12,76,91,.2));z-index:-1;pointer-events:none}\n.dl-constellation-core{box-shadow:0 0 30px rgba(30,220,206,.38),0 0 90px rgba(44,157,191,.22),inset 0 3px 8px rgba(255,255,255,.68),inset 0 -8px 14px rgba(72,47,4,.35)}\n.dl-constellation-point{border-color:rgba(119,231,222,.68);background:linear-gradient(145deg,rgba(225,252,255,.23),rgba(35,110,132,.22));color:#c6fff5}\n.dl-interactive-card.dl-scroll-focus .dl-art-orbit,.dl-interactive-card.dl-zoomed .dl-art-orbit{width:120px;height:120px;border-color:rgba(22,135,160,.56);box-shadow:0 0 0 16px rgba(38,169,177,.11),0 0 0 32px rgba(57,147,183,.07)}\n@media(max-width:760px){.dl-interactive-card.dl-scroll-focus,.dl-interactive-card.dl-zoomed{margin-block:1.25rem}.dl-interactive-card.dl-scroll-focus .dl-card-visual,.dl-interactive-card.dl-zoomed .dl-card-visual{min-height:158px}.dl-interactive-card.dl-scroll-focus .dl-feature-icon,.dl-interactive-card.dl-zoomed .dl-feature-icon{width:56px;height:56px}}\n@media(prefers-reduced-motion:reduce){.dl-interactive-card.dl-scroll-focus,.dl-interactive-card.dl-zoomed{filter:none!important}.dl-interactive-card.dl-scroll-focus .dl-feature-icon,.dl-interactive-card.dl-zoomed .dl-feature-icon{width:46px;height:46px}}\n\n/* Glass-photo surfaces replace flat white blocks; keep text readable while letting the image breathe. */\n.dl-feature,.dl-role,.dl-audience-card,.dl-regional-card,.dl-pathway-card,.dl-process-step{background-image:linear-gradient(145deg,rgba(238,248,251,.56),rgba(211,232,239,.43)),url(\"https://images.unsplash.com/photo-1516321318423-f06f85e504b3?auto=format&fit=crop&w=1400&q=82\");background-size:cover;background-position:center;background-blend-mode:normal;backdrop-filter:blur(18px) saturate(145%);-webkit-backdrop-filter:blur(18px) saturate(145%);border:1px solid rgba(255,255,255,.58);box-shadow:0 18px 42px rgba(11,39,64,.13),inset 0 1px rgba(255,255,255,.72)}\n.dl-role{background-image:linear-gradient(145deg,rgba(239,249,251,.55),rgba(202,226,235,.4)),url(\"https://images.unsplash.com/photo-1509062522246-3755977927d7?auto=format&fit=crop&w=1400&q=82\")}\n.dl-audience-card{background-image:linear-gradient(145deg,rgba(237,248,250,.53),rgba(198,226,230,.4)),url(\"https://images.unsplash.com/photo-1529390079861-591de354faf5?auto=format&fit=crop&w=1400&q=82\")}\n.dl-regional-card{background-image:linear-gradient(145deg,rgba(239,245,252,.54),rgba(205,218,238,.4)),url(\"https://images.unsplash.com/photo-1470252649378-9c29740c9fa8?auto=format&fit=crop&w=1400&q=82\")}\n.dl-pathway-card{background-image:linear-gradient(145deg,rgba(238,248,251,.55),rgba(203,225,234,.4)),url(\"https://images.unsplash.com/photo-1503676260728-1c00da094a0b?auto=format&fit=crop&w=1400&q=82\")}\n.dl-process-step{background-image:linear-gradient(145deg,rgba(238,248,251,.55),rgba(211,232,239,.4)),url(\"https://images.unsplash.com/photo-1509062522246-3755977927d7?auto=format&fit=crop&w=1400&q=82\")}\n.dl-constellation-link{background-image:linear-gradient(145deg,rgba(8,28,49,.48),rgba(10,58,74,.42)),url(\"https://images.unsplash.com/photo-1516321318423-f06f85e504b3?auto=format&fit=crop&w=1200&q=82\");backdrop-filter:blur(16px) saturate(140%);-webkit-backdrop-filter:blur(16px) saturate(140%);border:1px solid rgba(185,232,238,.38)}\n.dl-founder-panel,.dl-proof,.dl-constellation-note,.dl-note-card{background:linear-gradient(140deg,rgba(235,247,250,.5),rgba(202,225,232,.34)),url(\"https://images.unsplash.com/photo-1516321318423-f06f85e504b3?auto=format&fit=crop&w=1400&q=80\") center/cover;border:1px solid rgba(255,255,255,.52);backdrop-filter:blur(18px) saturate(145%);-webkit-backdrop-filter:blur(18px) saturate(145%)}\n.dl-interactive-card{transition:transform .48s cubic-bezier(.16,1,.3,1),box-shadow .42s ease,filter .42s ease,opacity .42s ease;transform:translate3d(0,0,0) scale(var(--dl-depth-scale,1));opacity:var(--dl-depth-opacity,1)}\n.dl-interactive-card.dl-scroll-focus{z-index:9999!important;transform:translate3d(0,-7px,0) scale(var(--dl-depth-scale,1.14));box-shadow:0 30px 66px rgba(7,24,52,.34),0 0 0 2px rgba(255,239,166,.82),0 0 42px rgba(212,175,55,.3)}\n.dl-interactive-card.dl-zoomed{transform:translate3d(0,-12px,0) scale(1.24)!important;opacity:1!important}\n@media(max-width:560px){.dl-interactive-card.dl-zoomed{transform:translate3d(0,-8px,0) scale(1.18)!important}}\n\n/* DALLYLETTER FUTURE DECK — compact streaming rails, clean metallic surfaces */\n.dl-feature,.dl-role,.dl-audience-card,.dl-regional-card,.dl-pathway-card,.dl-process-step,.dl-constellation-link{background-color:#091a35!important;background-image:linear-gradient(145deg,rgba(17,43,82,.97),rgba(5,17,36,.99))!important;background-blend-mode:normal!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important;border:1px solid rgba(198,154,53,.34)!important;box-shadow:0 14px 32px rgba(0,0,0,.24),inset 0 1px rgba(255,255,255,.07)!important}\n.dl-feature:before{opacity:.9!important;background:linear-gradient(180deg,#f2d78a,#9a7020)!important}\n.dl-feature h3,.dl-role h3,.dl-audience-card h3,.dl-regional-card h3,.dl-pathway-card h3,.dl-process-step h3{color:#f3e3b1!important;text-shadow:0 1px 14px rgba(230,198,108,.12)}\n.dl-feature p,.dl-role p,.dl-audience-card p,.dl-regional-card p,.dl-pathway-card p,.dl-process-step p,.dl-constellation-link span{color:#d7e1f0!important}\n.dl-card-visual,.dl-role-screen{background-color:#07172f!important;background-image:radial-gradient(ellipse at 50% 35%,rgba(49,88,139,.48),transparent 68%),linear-gradient(145deg,#102b52,#06142a)!important;border:1px solid rgba(230,198,108,.3)!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important}\n.dl-visual-caption{background:rgba(4,14,30,.92)!important;border-color:rgba(230,198,108,.5)!important;color:#f7e8bc!important}\n.dl-role-tag,.dl-feature-icon{border:1px solid rgba(230,198,108,.45)!important}\n.dl-constellation-link{color:#f5f7fb!important}\n.dl-constellation-link-action{color:#f2d78a!important}\n@media(min-width:761px){.dl-feature-grid,.dl-audience-grid,.dl-regional-grid,.dl-pathway-grid{grid-template-columns:repeat(4,minmax(0,1fr))!important}.dl-process-grid{grid-template-columns:repeat(5,minmax(0,1fr))!important}}\n@media(max-width:760px){\n .dl-feature-grid,.dl-role-grid,.dl-audience-grid,.dl-regional-grid,.dl-pathway-grid,.dl-process-grid,.dl-constellation-links{display:flex!important;flex-flow:row nowrap!important;align-items:stretch!important;gap:.72rem!important;overflow-x:auto!important;overflow-y:visible!important;padding:.9rem .45rem 1.25rem!important;margin-inline:-.35rem!important;scroll-snap-type:x mandatory;scroll-padding-inline:.7rem;overscroll-behavior-inline:contain;-webkit-overflow-scrolling:touch;scrollbar-width:none}\n .dl-feature-grid::-webkit-scrollbar,.dl-role-grid::-webkit-scrollbar,.dl-audience-grid::-webkit-scrollbar,.dl-regional-grid::-webkit-scrollbar,.dl-pathway-grid::-webkit-scrollbar,.dl-process-grid::-webkit-scrollbar,.dl-constellation-links::-webkit-scrollbar{display:none}\n .dl-feature-grid>.dl-feature,.dl-role-grid>.dl-role,.dl-audience-grid>.dl-audience-card,.dl-regional-grid>.dl-regional-card,.dl-pathway-grid>.dl-pathway-card,.dl-process-grid>.dl-process-step,.dl-constellation-links>.dl-constellation-link{flex:0 0 min(46vw,218px)!important;width:min(46vw,218px)!important;min-width:0!important;max-width:218px!important;min-height:100%!important;scroll-snap-align:center;scroll-snap-stop:normal;padding:.78rem!important;border-radius:16px!important}\n .dl-card-visual{min-height:96px!important;margin-bottom:.72rem!important;padding-bottom:23px!important}\n .dl-audience-card .dl-card-visual,.dl-regional-card .dl-card-visual,.dl-pathway-card .dl-card-visual{min-height:96px!important}\n .dl-process-step .dl-card-visual{min-height:82px!important}\n .dl-feature h3,.dl-role h3,.dl-audience-card h3,.dl-regional-card h3,.dl-pathway-card h3,.dl-process-step h3{font-size:.91rem!important;line-height:1.22!important}\n .dl-feature p,.dl-role p,.dl-audience-card p,.dl-regional-card p,.dl-pathway-card p,.dl-process-step p{font-size:.73rem!important;line-height:1.45!important;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3;overflow:hidden}\n .dl-visual-caption{gap:3px!important}.dl-visual-caption b{font-size:.39rem!important;padding:3px 4px!important}\n .dl-interactive-card.dl-scroll-focus{outline-offset:3px!important}\n .dl-section-head{padding-inline:.25rem}\n}\n@media(max-width:380px){.dl-feature-grid>.dl-feature,.dl-role-grid>.dl-role,.dl-audience-grid>.dl-audience-card,.dl-regional-grid>.dl-regional-card,.dl-pathway-grid>.dl-pathway-card,.dl-process-grid>.dl-process-step,.dl-constellation-links>.dl-constellation-link{flex-basis:48vw!important;width:48vw!important;padding:.68rem!important}}\n@media(prefers-reduced-motion:reduce){.dl-feature,.dl-role,.dl-audience-card,.dl-regional-card,.dl-pathway-card,.dl-process-step,.dl-constellation-link{transition:none!important;animation:none!important}}\n
/* FUTURE DECK 2.0 — precision metallic detailing and cinematic depth */
.dl-card-visual{background-image:radial-gradient(ellipse at 50% 42%,rgba(34,68,112,.72),rgba(7,23,47,.98) 72%),linear-gradient(145deg,#142f55,#061329)!important;border-color:rgba(230,198,108,.42)!important;box-shadow:inset 0 1px rgba(255,255,255,.08),inset 0 -18px 32px rgba(0,0,0,.22),0 10px 24px rgba(0,0,0,.2)!important}
.dl-card-visual:before{background:repeating-linear-gradient(135deg,transparent 0 13px,rgba(231,203,132,.045) 13px 14px),linear-gradient(125deg,transparent 28%,rgba(240,215,151,.12) 48%,transparent 66%)!important;opacity:1!important}
.dl-card-visual:after{background:linear-gradient(90deg,transparent,rgba(230,198,108,.72),transparent)!important;box-shadow:0 0 18px rgba(212,175,55,.24)!important}
.dl-art-orbit{width:104px!important;height:104px!important;border:1px solid rgba(239,211,137,.58)!important;border-radius:24%!important;transform:rotate(45deg) rotateX(62deg)!important;box-shadow:0 0 0 10px rgba(212,175,55,.055),0 0 0 22px rgba(174,184,195,.045),0 0 26px rgba(212,175,55,.12)!important}
.dl-art-object{border-color:#c5a45b!important;background:linear-gradient(135deg,#fff5d6 0%,#d9c18b 17%,#8c9bab 38%,#e4eaf0 55%,#65778d 78%,#f2d98f 100%)!important;box-shadow:0 14px 30px rgba(0,0,0,.42),inset 0 1px rgba(255,255,255,.92),inset -5px -5px 14px rgba(8,20,39,.3)!important}
.dl-art-node{border-color:#f7e7b6!important;background:radial-gradient(circle at 30% 25%,#fff9e8,#e6c36e 42%,#8b641e 100%)!important;box-shadow:0 0 12px rgba(230,198,108,.34),0 4px 10px rgba(0,0,0,.38)!important}
.dl-visual-caption{box-shadow:0 4px 16px rgba(0,0,0,.28),inset 0 1px rgba(255,255,255,.08)!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important}
.dl-feature,.dl-role,.dl-audience-card,.dl-regional-card,.dl-pathway-card,.dl-process-step,.dl-constellation-link{border-color:rgba(211,174,84,.4)!important;box-shadow:0 16px 36px rgba(0,0,0,.3),inset 0 1px rgba(255,255,255,.075)!important;transition:border-color .28s ease,box-shadow .35s ease,filter .35s ease!important}
.dl-feature:hover,.dl-role:hover,.dl-audience-card:hover,.dl-regional-card:hover,.dl-pathway-card:hover,.dl-process-step:hover,.dl-constellation-link:hover{border-color:rgba(247,220,151,.86)!important;box-shadow:0 22px 48px rgba(0,0,0,.38),0 0 24px rgba(212,175,55,.12),inset 0 1px rgba(255,255,255,.12)!important;filter:brightness(1.08)}
.dl-interactive-card.dl-scroll-focus{box-shadow:0 30px 68px rgba(0,0,0,.46),0 0 0 1px rgba(255,231,166,.9),0 0 36px rgba(212,175,55,.3)!important}
.dl-interactive-card.dl-zoomed{box-shadow:0 36px 84px rgba(0,0,0,.55),0 0 0 2px rgba(255,231,166,.98),0 0 52px rgba(212,175,55,.38)!important;filter:brightness(1.12) saturate(1.08)}
.dl-feature:focus-visible,.dl-role:focus-visible,.dl-audience-card:focus-visible,.dl-regional-card:focus-visible,.dl-pathway-card:focus-visible,.dl-process-step:focus-visible,.dl-constellation-link:focus-visible{outline:2px solid #f2d78a!important;outline-offset:4px!important}
@media(max-width:760px){.dl-card-visual:before{background:repeating-linear-gradient(135deg,transparent 0 11px,rgba(231,203,132,.05) 11px 12px)!important}.dl-art-orbit{width:78px!important;height:78px!important}.dl-interactive-card.dl-scroll-focus{box-shadow:0 20px 42px rgba(0,0,0,.42),0 0 0 1px rgba(255,231,166,.9),0 0 28px rgba(212,175,55,.28)!important}}


/* CINEMATIC HERO — precision dark chrome frame, no frosted-white haze */
.hero-art:before{inset:4% 2%;background:radial-gradient(ellipse,rgba(212,175,55,.2),rgba(39,83,139,.18) 38%,transparent 72%)!important;filter:none!important;opacity:.9}
.dl-browser{background:linear-gradient(145deg,#10294b,#061329)!important;border:1px solid rgba(231,203,132,.55)!important;box-shadow:0 34px 84px rgba(0,0,0,.48),0 0 34px rgba(212,175,55,.12),inset 0 1px rgba(255,255,255,.12)!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important}
.dl-browser-bar{color:#e9d69e!important}
.dl-dot{background:linear-gradient(145deg,#f7e5ad,#9a7020)!important;box-shadow:0 0 8px rgba(212,175,55,.2)}
.dl-dot:nth-child(2){background:linear-gradient(145deg,#f5f7fb,#8c9aaa)!important}.dl-dot:nth-child(3){background:linear-gradient(145deg,#c7d5e7,#526b89)!important}
.dl-address{background:rgba(255,255,255,.07)!important;border:1px solid rgba(231,203,132,.2)!important;color:#dce6f5!important}
.dl-screen{border-color:rgba(231,203,132,.32)!important;box-shadow:0 10px 30px rgba(0,0,0,.22)!important}
.dl-preview-note{color:#e9d69e!important;letter-spacing:.08em!important;text-transform:uppercase}
@media(max-width:760px){.hero-art:before{filter:none!important}.dl-browser{padding:8px!important;border-radius:15px!important;transform:none!important}.dl-browser-bar{height:24px!important}.dl-screen{grid-template-columns:76px minmax(0,1fr)!important;min-height:220px!important}.dl-side{padding:12px 8px!important}.dl-main{padding:12px 10px!important}.dl-stats{gap:5px!important}.dl-stat{padding:7px 5px!important}.dl-panel{padding:8px!important}}

@media(prefers-reduced-motion:reduce){.dl-interactive-card{transition:none!important;opacity:1!important;transform:none!important}}`;


const futureDeckCss = `

/* FUTURE DECK SEMANTIC RAILS 3.0 */
.dl-feature,.dl-role,.dl-audience-card,.dl-regional-card,.dl-pathway-card,.dl-process-step,.dl-constellation-link{background-image:none!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important;background:linear-gradient(145deg,rgba(13,31,60,.97),rgba(8,22,45,.985))!important;border:1px solid rgba(206,170,78,.32)!important;color:#eef4ff!important;box-shadow:0 16px 36px rgba(4,15,34,.18),inset 0 1px rgba(255,255,255,.07)!important}
.dl-feature h3,.dl-audience-card h3,.dl-regional-card h3,.dl-pathway-card h3,.dl-process-step h3,.dl-role h3{color:#fff!important}
.dl-feature p,.dl-audience-card p,.dl-regional-card p,.dl-pathway-card p,.dl-process-step p,.dl-role p{color:#c5d2e5!important}
.dl-card-visual{min-height:clamp(154px,24vh,196px)!important;margin:0 0 1rem!important;padding:0 10px 30px!important;border:1px solid rgba(224,190,105,.34)!important;border-radius:14px!important;overflow:hidden!important;background-color:#0a1b35!important;background-image:linear-gradient(rgba(101,165,204,.075) 1px,transparent 1px),linear-gradient(90deg,rgba(101,165,204,.075) 1px,transparent 1px),radial-gradient(ellipse at 50% 45%,rgba(36,105,151,.42),transparent 65%),linear-gradient(135deg,#102d50,#07172d 70%)!important;background-size:24px 24px,24px 24px,auto,auto!important;box-shadow:inset 0 1px rgba(255,255,255,.12),inset 0 -28px 44px rgba(0,0,0,.22),0 8px 20px rgba(0,0,0,.16)!important}
.dl-card-visual:before{background:linear-gradient(115deg,transparent 18%,rgba(108,207,235,.12) 43%,transparent 62%)!important;opacity:1!important}
.dl-card-visual:after{width:74%!important;bottom:23px!important;background:linear-gradient(90deg,transparent,rgba(222,184,89,.8),transparent)!important;box-shadow:0 0 14px rgba(222,184,89,.28)!important}
.dl-art-orbit{width:116px!important;height:116px!important;border-color:rgba(105,211,235,.62)!important;box-shadow:0 0 0 13px rgba(44,158,194,.09),0 0 0 27px rgba(44,158,194,.055),0 0 28px rgba(62,190,221,.16)!important;animation:dl-art-orbit-turn 22s linear infinite}
.dl-art-object{background:linear-gradient(145deg,#f9e7ad 0%,#c99b3f 22%,#fff0bd 43%,#8b6323 68%,#f3d98e 100%)!important;border:1px solid rgba(255,245,204,.95)!important;box-shadow:0 12px 26px rgba(0,0,0,.42),inset 0 1px rgba(255,255,255,.95),inset 0 -5px 12px rgba(77,47,8,.32)!important}
.dl-art-object:before{background:linear-gradient(90deg,#6de3ef,#fff0bd,#6de3ef)!important;box-shadow:0 0 10px rgba(92,216,238,.48)}
.dl-art-object:after{border-color:rgba(17,48,76,.6)!important}

.dl-art-book{background-image:linear-gradient(90deg,rgba(55,174,211,.1) 1px,transparent 1px),linear-gradient(rgba(55,174,211,.1) 1px,transparent 1px),radial-gradient(ellipse at 48% 42%,rgba(57,186,220,.45),transparent 56%),linear-gradient(135deg,#123d61,#07182e 76%)!important;background-size:22px 22px,22px 22px,auto,auto!important}
.dl-art-pencil{background-image:repeating-linear-gradient(135deg,rgba(223,181,93,.1) 0 2px,transparent 2px 16px),radial-gradient(ellipse at 55% 45%,rgba(207,153,61,.35),transparent 60%),linear-gradient(135deg,#49371d,#111f35 75%)!important}
.dl-art-feedback{background-image:radial-gradient(circle at 50% 50%,rgba(67,213,210,.34),transparent 22%),radial-gradient(circle at 50% 50%,transparent 0 35%,rgba(67,213,210,.19) 36% 37%,transparent 38% 52%,rgba(67,213,210,.12) 53% 54%,transparent 55%),linear-gradient(135deg,#0a3d50,#081b32 78%)!important}
.dl-art-community{background-image:radial-gradient(circle at 28% 38%,rgba(118,109,220,.35),transparent 28%),radial-gradient(circle at 72% 62%,rgba(65,202,218,.26),transparent 32%),linear-gradient(rgba(130,150,230,.1) 1px,transparent 1px),linear-gradient(90deg,rgba(130,150,230,.1) 1px,transparent 1px),linear-gradient(135deg,#1d2853,#09182e)!important;background-size:auto,auto,24px 24px,24px 24px,auto!important}
.dl-art-record{background-image:repeating-linear-gradient(0deg,rgba(225,190,105,.12) 0 1px,transparent 1px 18px),radial-gradient(ellipse at 50% 45%,rgba(48,146,183,.3),transparent 60%),linear-gradient(135deg,#183b55,#09172b)!important}
.dl-art-progress{background-image:linear-gradient(150deg,transparent 45%,rgba(82,219,223,.22) 46% 47%,transparent 48%),linear-gradient(30deg,transparent 52%,rgba(224,186,95,.2) 53% 54%,transparent 55%),radial-gradient(ellipse at 50% 70%,rgba(53,178,202,.25),transparent 58%),linear-gradient(135deg,#0d3652,#08172d)!important}
.dl-art-learners{background-image:radial-gradient(circle at 50% 45%,rgba(63,184,220,.36),transparent 40%),linear-gradient(90deg,rgba(101,195,224,.1) 1px,transparent 1px),linear-gradient(rgba(101,195,224,.1) 1px,transparent 1px),linear-gradient(135deg,#123b5c,#08172d)!important;background-size:auto,24px 24px,24px 24px,auto!important}
.dl-art-educators{background-image:radial-gradient(circle at 52% 42%,rgba(219,177,87,.35),transparent 38%),repeating-linear-gradient(135deg,rgba(219,177,87,.09) 0 1px,transparent 1px 18px),linear-gradient(135deg,#473719,#0b1d35)!important}
.dl-art-schools{background-image:linear-gradient(90deg,rgba(75,190,212,.12) 1px,transparent 1px),linear-gradient(rgba(75,190,212,.12) 1px,transparent 1px),radial-gradient(ellipse at 50% 40%,rgba(68,170,197,.3),transparent 58%),linear-gradient(135deg,#123c52,#09182c)!important;background-size:20px 20px,20px 20px,auto,auto!important}
.dl-art-region-zim{background-image:radial-gradient(circle at 50% 50%,rgba(209,55,65,.2),transparent 35%),radial-gradient(circle at 50% 50%,rgba(228,188,98,.18),transparent 60%),linear-gradient(135deg,#4a1f32,#0c1d34)!important}
.dl-art-region-sa{background-image:radial-gradient(circle at 50% 50%,rgba(65,188,126,.2),transparent 38%),radial-gradient(circle at 50% 50%,rgba(232,185,79,.16),transparent 62%),linear-gradient(135deg,#153d3c,#0a1b31)!important}
.dl-art-region-africa{background-image:radial-gradient(circle at 50% 50%,rgba(227,174,76,.25),transparent 38%),linear-gradient(45deg,rgba(75,193,204,.1) 25%,transparent 25% 50%,rgba(75,193,204,.1) 50% 75%,transparent 75%),linear-gradient(135deg,#4a351c,#0b1b31)!important;background-size:auto,32px 32px,auto!important}
.dl-art-region-global{background-image:radial-gradient(circle at 50% 50%,rgba(73,171,220,.28),transparent 44%),repeating-radial-gradient(circle at 50% 50%,transparent 0 24px,rgba(91,193,225,.13) 25px 26px),linear-gradient(135deg,#153c5d,#08172e)!important}
.dl-art-primary{background-image:radial-gradient(circle at 50% 48%,rgba(236,194,102,.3),transparent 38%),linear-gradient(135deg,#45391e,#0b1b32)!important}
.dl-art-secondary{background-image:linear-gradient(90deg,rgba(72,188,217,.13) 1px,transparent 1px),linear-gradient(rgba(72,188,217,.13) 1px,transparent 1px),radial-gradient(ellipse at 50% 48%,rgba(62,157,203,.25),transparent 55%),linear-gradient(135deg,#123b5b,#08172d)!important;background-size:20px 20px,20px 20px,auto,auto!important}
.dl-art-syllabus{background-image:repeating-linear-gradient(0deg,rgba(221,182,91,.12) 0 1px,transparent 1px 16px),radial-gradient(ellipse at 50% 42%,rgba(63,177,202,.22),transparent 55%),linear-gradient(135deg,#243858,#0a1b32)!important}
.dl-art-step{background-image:radial-gradient(circle at 50% 50%,rgba(81,206,215,.28),transparent 26%),radial-gradient(circle at 50% 50%,transparent 0 38%,rgba(225,188,99,.22) 39% 40%,transparent 41% 60%),linear-gradient(135deg,#103c53,#08172d)!important}

.dl-art-node{background:radial-gradient(circle at 28% 22%,#fff,#6de3ef 42%,#16759d 100%)!important;border:1px solid #d9fbff!important;box-shadow:0 0 13px rgba(85,215,240,.78)!important}
.dl-art-book .dl-art-object{background:linear-gradient(90deg,#0d3153 0 48%,#d6ad58 49% 51%,#174b70 52% 100%)!important}
.dl-art-book .dl-art-object:after{background:repeating-linear-gradient(180deg,rgba(255,245,208,.9) 0 2px,transparent 2px 8px)!important}
.dl-art-pencil .dl-art-object{background:linear-gradient(90deg,#8a6020,#f8e5a6 38%,#b88632 70%,#553a16)!important}
.dl-art-feedback .dl-art-object{background:radial-gradient(circle at 32% 25%,#e9ffff,#53cbd9 35%,#0e5977 76%)!important}
.dl-art-feedback .dl-art-object:before{border-color:#f6e3a3!important}
.dl-art-community .dl-art-object{background:radial-gradient(circle at 35% 25%,#fff,#68d9eb 38%,#176589 80%)!important;box-shadow:0 0 0 12px rgba(68,201,224,.18),54px 0 0 -1px #caa04b,54px 0 0 11px rgba(202,160,75,.16),27px 38px 0 -1px #56c9db,27px 38px 0 11px rgba(86,201,219,.15)!important}
.dl-art-record .dl-art-object{background:linear-gradient(145deg,#173b5e,#0b203c)!important;border-color:#d9b764!important}
.dl-art-progress .dl-art-object{background:linear-gradient(0deg,rgba(66,194,218,.22),transparent)!important;border-bottom-color:#6ed9e9!important}
.dl-art-progress .dl-art-object:before{border-color:#e4bd63!important}
.dl-art-region-zim .dl-art-object:after,.dl-art-region-sa .dl-art-object:after,.dl-art-region-africa .dl-art-object:after{background:linear-gradient(135deg,#e4bd63,#53d3e5)!important}
.dl-art-region-global .dl-art-object:after{border-color:#6ed9e9!important}
.dl-visual-caption{left:9px!important;right:9px!important;bottom:7px!important;gap:4px!important;white-space:normal!important;justify-content:center!important}
.dl-visual-caption b{max-width:100%;padding:5px 9px!important;border:1px solid rgba(220,188,111,.55)!important;border-radius:999px!important;background:rgba(7,24,46,.84)!important;color:#f8e8bd!important;font-size:clamp(.58rem,1vw,.7rem)!important;letter-spacing:.04em!important;line-height:1.2!important;box-shadow:0 3px 12px rgba(0,0,0,.22)!important;text-align:center}
.dl-feature-icon{position:relative!important;isolation:isolate;background:linear-gradient(145deg,#183d62,#0a203b)!important;color:#f2d48a!important;border:1px solid rgba(223,184,91,.48);box-shadow:0 0 0 1px rgba(83,203,226,.12),0 7px 18px rgba(0,0,0,.22)!important;animation:dl-icon-converse 2.8s ease-in-out infinite}
.dl-feature-icon:after{content:"";position:absolute;inset:-5px;border:1px solid rgba(92,211,232,.52);border-radius:16px;opacity:0;animation:dl-icon-voice 2.8s ease-out infinite;pointer-events:none}
.dl-feature:nth-child(2n) .dl-feature-icon{animation-delay:.35s}.dl-feature:nth-child(3n) .dl-feature-icon{animation-delay:.7s}
.dl-feature:nth-child(2n) .dl-feature-icon:after{animation-delay:.35s}.dl-feature:nth-child(3n) .dl-feature-icon:after{animation-delay:.7s}
.dl-role-screen{background:linear-gradient(145deg,#0c2747,#07182d)!important;border:1px solid rgba(91,195,222,.36)!important;box-shadow:inset 0 0 24px rgba(40,143,179,.12)!important}
.dl-role-screen:before{background:radial-gradient(circle at 30% 25%,#fff,#6dd9e8 40%,#1c6689)!important;box-shadow:0 0 0 7px rgba(76,198,222,.12),0 0 20px rgba(76,198,222,.22)!important}
.dl-role-bars i{background:linear-gradient(180deg,#4fc4d8,#153d61)!important;border:1px solid rgba(132,226,238,.28)!important}
.dl-role-block{background:linear-gradient(90deg,#1b4567,#377d9a)!important}
.dl-role-block.gold{background:linear-gradient(90deg,#9b702b,#f0d58a)!important}
.dl-visual-caption.dl-visual-title{display:flex!important;max-width:calc(100% - 18px);font-size:clamp(.72rem,1.1vw,.86rem)!important;font-weight:850!important;letter-spacing:.015em!important;line-height:1.18!important;color:#fff0bd!important;text-shadow:0 2px 9px rgba(0,0,0,.72);text-align:center!important}.dl-card-visual{min-height:clamp(190px,38vh,300px)!important}.dl-focus-rail>.dl-interactive-card .dl-card-visual{min-height:clamp(190px,38vh,300px)!important}.dl-focus-rail{display:flex!important;align-items:stretch;gap:16px!important;overflow-x:auto!important;overflow-y:visible!important;overscroll-behavior-x:contain;scroll-snap-type:x mandatory;scroll-padding-inline:calc((100% - min(84vw,370px))/2);padding:18px max(18px,calc((100% - min(84vw,370px))/2)) 28px!important;margin-inline:-1.25rem!important;scrollbar-width:thin;scrollbar-color:rgba(195,157,73,.65) rgba(10,31,54,.08);-webkit-overflow-scrolling:touch}
.dl-focus-rail>.dl-interactive-card{flex:0 0 clamp(290px,31vw,370px)!important;width:clamp(290px,31vw,370px)!important;min-width:0!important;min-height:430px;scroll-snap-align:center;scroll-snap-stop:always;transform:translate3d(0,0,0) scale(var(--dl-depth-scale,1))!important;transition:transform .38s cubic-bezier(.2,.75,.25,1),box-shadow .3s,border-color .3s!important;transform-origin:center center}
.dl-focus-rail>.dl-interactive-card.dl-scroll-focus{transform:translate3d(0,-5px,0) scale(1.025)!important;border-color:rgba(240,207,123,.82)!important;box-shadow:0 22px 52px rgba(2,13,29,.36),0 0 0 1px rgba(228,190,99,.42),0 0 26px rgba(75,192,218,.13)!important}
.dl-focus-rail>.dl-interactive-card.dl-zoomed{transform:translate3d(0,-7px,0) scale(1.035)!important}
.dl-focus-rail>.dl-interactive-card .dl-card-visual{min-height:clamp(154px,24vh,196px)!important}
.dl-focus-rail:focus-within{scroll-behavior:smooth}
.dl-focus-rail::-webkit-scrollbar{height:6px}.dl-focus-rail::-webkit-scrollbar-track{background:rgba(10,31,54,.08);border-radius:9px}.dl-focus-rail::-webkit-scrollbar-thumb{background:linear-gradient(90deg,#876021,#e2c273);border-radius:9px}
.dl-interactive-card.dl-scroll-focus .dl-card-visual{border-color:rgba(235,199,111,.75)!important;box-shadow:inset 0 1px rgba(255,255,255,.15),0 0 22px rgba(67,188,213,.16)!important}
.dl-interactive-card.dl-zoomed{outline:2px solid rgba(228,190,99,.85)!important;outline-offset:3px}
.dl-interactive-card:focus-visible{outline:3px solid #e6c675!important;outline-offset:5px}
.dl-constellation-link{min-width:0}
@keyframes dl-art-orbit-turn{to{transform:rotateX(62deg) rotate(335deg)}}
@keyframes dl-icon-converse{0%,100%{transform:translateY(0) rotate(0) scale(1)}18%{transform:translateY(-2px) rotate(-5deg) scale(1.04)}36%{transform:translateY(0) rotate(4deg) scale(1.08)}54%{transform:translateY(-1px) rotate(-2deg) scale(1.03)}}
@keyframes dl-icon-voice{0%{transform:scale(.82);opacity:0}22%{opacity:.65}78%{transform:scale(1.3);opacity:0}100%{transform:scale(1.3);opacity:0}}
@media(max-width:760px){.dl-focus-rail{gap:12px!important;padding:14px max(14px,8vw) 24px!important;scroll-padding-inline:8vw}.dl-focus-rail>.dl-interactive-card{flex-basis:84vw!important;width:84vw!important;min-height:410px}.dl-focus-rail>.dl-interactive-card .dl-card-visual{min-height:clamp(175px,36vh,270px)!important}.dl-focus-rail>.dl-interactive-card.dl-scroll-focus{transform:translate3d(0,-3px,0) scale(1.015)!important}}
@media(min-width:761px){.dl-focus-rail{padding-inline:calc((100% - min(31vw,370px))/2)!important;scroll-padding-inline:calc((100% - min(31vw,370px))/2)}}
@media(prefers-reduced-motion:reduce){.dl-art-orbit,.dl-feature-icon,.dl-feature-icon:after{animation:none!important}.dl-focus-rail{scroll-behavior:auto!important}.dl-focus-rail>.dl-interactive-card{transition:none!important;transform:none!important}}

`;

const futureDeckScript = `<script id="dl-semantic-focus-rail-script">(()=>{const selector=".dl-feature,.dl-role,.dl-constellation-link,.dl-process-step,.dl-audience-card,.dl-regional-card,.dl-pathway-card";const cards=[...document.querySelectorAll(selector)];if(!cards.length)return;const interactive="a,button,input,select,textarea,summary,[contenteditable=true]";const reduce=window.matchMedia("(prefers-reduced-motion: reduce)").matches;const rails=[...new Set(cards.map(card=>card.parentElement))];rails.forEach((rail,index)=>{rail.classList.add("dl-focus-rail");rail.setAttribute("aria-label","Explore learning features horizontally");rail.setAttribute("data-focus-rail",String(index+1))});let queued=false;let active=null;const setExpanded=(card,expanded)=>{card.classList.toggle("dl-zoomed",expanded);card.setAttribute("aria-expanded",String(expanded))};const update=()=>{queued=false;const cx=innerWidth/2,cy=innerHeight/2;let best=null,bestScore=Infinity;for(const card of cards){const r=card.getBoundingClientRect();if(r.bottom<0||r.top>innerHeight||r.right<0||r.left>innerWidth)continue;const dx=(r.left+r.right)/2-cx,dy=(r.top+r.bottom)/2-cy;const score=Math.abs(dx)+Math.abs(dy)*.42;if(score<bestScore){best=card;bestScore=score}}active=best;cards.forEach(card=>{const focused=card===best;card.classList.toggle("dl-scroll-focus",focused&&!card.classList.contains("dl-zoomed"));card.style.setProperty("--dl-depth-scale",focused?"1.025":"1");card.style.opacity="1";card.style.filter=focused?"saturate(1.04)":"none";const title=card.querySelector("h3")?.textContent?.trim();const visual=card.querySelector(".dl-card-visual");const caption=visual?.querySelector(".dl-visual-caption");if(title&&caption&&caption.textContent!==title){caption.textContent=title;caption.classList.add("dl-visual-title");visual.setAttribute("data-visual-title",title)}})};const schedule=()=>{if(queued)return;queued=true;requestAnimationFrame(update)};cards.forEach(card=>{card.addEventListener("click",event=>{if(event.target.closest(interactive))return;event.stopImmediatePropagation();const expand=!card.classList.contains("dl-zoomed");cards.forEach(other=>setExpanded(other,other===card&&expand));schedule()},true);card.addEventListener("keydown",event=>{if(event.key!=="ArrowRight"&&event.key!=="ArrowLeft")return;const siblings=[...card.parentElement.querySelectorAll(":scope > .dl-interactive-card")];const index=siblings.indexOf(card);const next=siblings[index+(event.key==="ArrowRight"?1:-1)];if(next){event.preventDefault();next.focus({preventScroll:true});next.scrollIntoView({behavior:reduce?"auto":"smooth",block:"nearest",inline:"center"})}});card.classList.add("dl-interactive-card");const visual=card.querySelector(".dl-card-visual");const title=card.querySelector("h3")?.textContent?.trim();const caption=visual?.querySelector(".dl-visual-caption");if(title&&caption){caption.textContent=title;caption.classList.add("dl-visual-title");visual.setAttribute("data-visual-title",title)}});window.addEventListener("scroll",schedule,{passive:true});window.addEventListener("resize",schedule,{passive:true});rails.forEach(rail=>rail.addEventListener("scroll",schedule,{passive:true}));document.addEventListener("keydown",event=>{if(event.key==="Escape"){cards.forEach(card=>setExpanded(card,false));schedule()}});if("IntersectionObserver"in window){const observer=new IntersectionObserver(schedule,{threshold:[0,.2,.45,.7,1]});cards.forEach(card=>observer.observe(card))}schedule()})();</script>`;

const heroVisual = `
<div class="hero-art" aria-hidden="true">
 <div class="dl-browser">
  <div class="dl-browser-bar"><i class="dl-dot"></i><i class="dl-dot"></i><i class="dl-dot"></i><span class="dl-address">workspace.dallyletter</span></div>
  <div class="dl-screen">
   <aside class="dl-side"><div class="dl-brand-mini">DALLYLETTER</div><div class="dl-side-line active"></div><div class="dl-side-line"></div><div class="dl-side-line"></div><div class="dl-side-line"></div><div class="dl-side-line"></div></aside>
   <div class="dl-main"><span class="dl-greeting">YOUR LEARNING SPACE</span><h3>Welcome back, learner</h3>
    <div class="dl-stats"><div class="dl-stat"><b>Lessons</b><span>Study resources</span></div><div class="dl-stat"><b>Practice</b><span>Activities</span></div><div class="dl-stat"><b>Progress</b><span>Learning record</span></div></div>
    <div class="dl-panel"><div class="dl-panel-head"><span>Continue learning</span><span>View all</span></div>
     <div class="dl-course"><span class="dl-course-icon">M</span><div class="dl-course-copy"><b>Mathematics</b><small>Lessons and exercises</small><div class="dl-progress"><i style="width:68%"></i></div></div></div>
     <div class="dl-course"><span class="dl-course-icon">S</span><div class="dl-course-copy"><b>Science</b><small>Study and practice</small><div class="dl-progress"><i style="width:42%"></i></div></div></div>
    </div>
   </div>
  </div>
 </div>

 <div class="dl-phone" aria-label="Illustrative mobile learning app preview">
  <div class="dl-phone-notch"></div><div class="dl-phone-screen">
   <div class="dl-phone-brand">DALLYLETTER<br>ELIDEMS</div><div class="dl-phone-welcome">Welcome back!</div>
   <div class="dl-phone-item"><i>▦</i><span>Dashboard</span></div>
   <div class="dl-phone-item"><i>◇</i><span>My Classes</span></div>
   <div class="dl-phone-item"><i>✎</i><span>Assignments</span></div>
   <div class="dl-phone-item"><i>✓</i><span>Exams & quizzes</span></div>
   <div class="dl-phone-item"><i>✉</i><span>Messages</span></div>
   <div class="dl-phone-item"><i>AI</i><span>AI Tutor</span></div>
  </div>
 </div>
 <div class="dl-region-seal" aria-label="Zimbabwe first, Africa and beyond">BUILT IN<strong>ZIMBABWE</strong>OPEN TO AFRICA<br>& THE WORLD</div>
 <div class="dl-hero-orbit"><span class="dl-hero-orbit-ring"></span><span class="dl-hero-orbit-core"></span><i class="dl-hero-orbit-node"></i><i class="dl-hero-orbit-node"></i><i class="dl-hero-orbit-node"></i></div>
 <p class="dl-preview-note">Illustrative interface concept · not a live account screenshot</p><p class="dl-founder-credit">Created by Elisha Maposa · Zimbabwe first, not Zimbabwe only</p>
</div>`;

const homepageSections = `
<section class="dl-proof" aria-label="Dallyletter platform focus"><div class="dl-proof-inner">
 <div class="dl-proof-item"><b>Zimbabwe first</b><span>Built from local context</span></div>
 <div class="dl-proof-item"><b>South Africa</b><span>Important regional focus</span></div>
 <div class="dl-proof-item"><b>Africa + global</b><span>Open to wider learning communities</span></div>
 <div class="dl-proof-item"><b>Role-based</b><span>Learners · educators · schools</span></div>
</div></section>
<section class="dl-section"><div class="dl-section-head"><span class="dl-kicker">One connected learning journey</span><h2>More than a place to read notes</h2><p>Bring teaching preparation, learner practice and feedback into a continuous learning process.</p></div>
 <div class="dl-feature-grid">
  <article class="dl-feature"><div class="dl-feature-icon" aria-hidden="true">▤</div><h3>Lessons and learning resources</h3><p>Organise educator-provided lessons and materials so learners can study with clearer direction.</p></article>
  <article class="dl-feature"><div class="dl-feature-icon" aria-hidden="true">✎</div><h3>Exercises and assignments</h3><p>Give learners opportunities to practise, demonstrate understanding and submit work.</p></article>
  <article class="dl-feature"><div class="dl-feature-icon" aria-hidden="true">✓</div><h3>Feedback and improvement</h3><p>Connect marking and educator feedback with the next learning step.</p></article>
  <article class="dl-feature"><div class="dl-feature-icon" aria-hidden="true">◷</div><h3>Classes and study groups</h3><p>Support learning communities with class activity and peer collaboration where enabled.</p></article>
  <article class="dl-feature"><div class="dl-feature-icon" aria-hidden="true">▥</div><h3>Attendance and records</h3><p>Help authorised school teams follow participation and maintain learning evidence.</p></article>
  <article class="dl-feature"><div class="dl-feature-icon" aria-hidden="true">◎</div><h3>Progress and achievements</h3><p>Make learner activity and development easier to review over time.</p></article>
 </div>
</section>
<section class="dl-role-section"><div class="dl-section"><div class="dl-section-head"><span class="dl-kicker">A workspace for every role</span><h2>Different people. Connected learning.</h2><p>Role-based workspaces are designed around the tasks each part of a learning community needs to complete.</p></div>
 <div class="dl-role-grid">
  <article class="dl-role"><div class="dl-role-top"><h3>Learner workspace</h3><span class="dl-role-tag">Study</span></div><div class="dl-role-screen" aria-hidden="true"><div class="dl-role-row"><i class="dl-role-block gold"></i><i class="dl-role-block"></i></div><div class="dl-role-bars"><i></i><i></i><i></i><i></i></div><div class="dl-role-row"><i class="dl-role-block"></i></div><div class="dl-role-row"><i class="dl-role-block gold"></i><i class="dl-role-block"></i></div></div><p>Access lessons, practise with exercises, submit assignments and follow learning activity.</p><a href="/student">Open learner workspace →</a></article>
  <article class="dl-role"><div class="dl-role-top"><h3>Teacher workspace</h3><span class="dl-role-tag">Teach</span></div><div class="dl-role-screen" aria-hidden="true"><div class="dl-role-row"><i class="dl-role-block gold"></i><i class="dl-role-block"></i></div><div class="dl-role-bars"><i></i><i></i><i></i><i></i></div><div class="dl-role-row"><i class="dl-role-block"></i><i class="dl-role-block gold"></i></div><div class="dl-role-row"><i class="dl-role-block"></i></div></div><p>Prepare lessons and activities, review learner work and provide feedback.</p><a href="/teacher">Open teacher workspace →</a></article>
  <article class="dl-role"><div class="dl-role-top"><h3>Manager workspace</h3><span class="dl-role-tag">Coordinate</span></div><div class="dl-role-screen" aria-hidden="true"><div class="dl-role-row"><i class="dl-role-block gold"></i><i class="dl-role-block"></i></div><div class="dl-role-bars"><i></i><i></i><i></i><i></i></div><div class="dl-role-row"><i class="dl-role-block"></i></div><div class="dl-role-row"><i class="dl-role-block gold"></i><i class="dl-role-block"></i></div></div><p>Coordinate authorised school workflows, review activity and support reporting.</p><a href="/manager">Open manager workspace →</a></article>
 </div><p class="dl-disclaimer">These are illustrative layout concepts, not screenshots or representations of live account data. Workspace access requires sign-in and depends on verified account roles and permissions.</p>
</div></section>

<section class="dl-section dl-audience-section" aria-labelledby="dl-audience-title">
 <div class="dl-section-head"><span class="dl-kicker">People first · technology second</span><h2 id="dl-audience-title">Learning works better when the whole community connects</h2><p>Purpose-built pathways for learners, educators and schools—connected by one learning journey.</p></div>
 <div class="dl-audience-grid">
  <article class="dl-audience-card"><h3>A more connected learning experience for learners</h3><p>Study lessons, practise with exercises, submit assignments, join supported learning communities and use feedback to improve.</p><a href="/learners/">Explore learner support →</a></article>
  <article class="dl-audience-card"><h3>Tools that support the work of educators</h3><p>Prepare learning materials, organise class activity, create assessments, review learner work and guide the next teaching step.</p><a href="/educators/">Explore educator tools →</a></article>
  <article class="dl-audience-card"><h3>A connected digital environment for schools</h3><p>Bring role-based learning, attendance, school coordination and learning records into a more connected digital environment.</p><a href="/schools/">Explore school solutions →</a></article>
 </div>
</section>
<section class="dl-section dl-regional-section" aria-labelledby="dl-regional-title">
 <div class="dl-section-head"><span class="dl-kicker">Rooted in Africa · open to the world</span><h2 id="dl-regional-title">Built with local learning communities in mind</h2><p>Zimbabwe is the starting point. South Africa is a major regional focus. Other African and global communities are welcome.</p></div>
 <div class="dl-regional-grid">
  <article class="dl-regional-card"><span class="dl-region-label">Starting point</span><h3>Built with Zimbabwean learning communities in mind</h3><p>Build around local learner needs, educator practice and school realities—without assuming every school uses the same resources.</p><a href="/zimbabwe/">Explore Zimbabwe focus →</a></article>
  <article class="dl-regional-card"><span class="dl-region-label">Regional focus</span><h3>Supporting South African learning communities</h3><p>Welcome South African learners, educators and schools. Check specific CAPS subject, grade and resource alignment with your provider.</p><a href="/south-africa/">Explore South Africa →</a></article>
  <article class="dl-regional-card"><span class="dl-region-label">Continental outlook</span><h3>Learning communities across Africa</h3><p>Respect different curricula, examination systems, languages and school calendars across African countries.</p><a href="/africa/">Explore African learning →</a></article>
  <article class="dl-regional-card"><span class="dl-region-label">Beyond borders</span><h3>A global learning community, rooted in Africa</h3><p>Welcome international learners and educators while keeping local syllabus context visible and respected.</p><a href="/global-learning/">Explore global learning →</a></article>
 </div>
</section>
<section class="dl-section dl-pathway-section" aria-labelledby="dl-pathway-title">
 <div class="dl-section-head"><span class="dl-kicker">Curriculum-aware · context-respecting</span><h2 id="dl-pathway-title">Learning support for different stages and syllabuses</h2><p>Useful learning tools should fit the learner's stage and local curriculum—not force every community into one template.</p></div>
 <div class="dl-pathway-grid">
  <article class="dl-pathway-card"><h3>Supporting primary learning</h3><p>Organise age- and stage-appropriate learning activities, practice and educator guidance using resources provided by the learning community.</p><a href="/primary-learning/">Explore primary learning →</a></article>
  <article class="dl-pathway-card"><h3>Supporting secondary learning</h3><p>Support subject study, exercises, assignments and exam preparation with materials matched to the learner's level and syllabus.</p><a href="/secondary-learning/">Explore secondary learning →</a></article>
  <article class="dl-pathway-card"><h3>Syllabus support that respects local context</h3><p>Curriculum coverage depends on each school's or educator's published resources. Confirm country, grade, subject, examination board and syllabus year.</p><a href="/syllabus-support/">Explore syllabus support →</a></article>
 </div>
</section>
<section class="dl-section dl-process-section" aria-labelledby="dl-process-title">
 <div class="dl-section-head"><span class="dl-kicker">A continuous learning cycle</span><h2 id="dl-process-title">How Dallyletter works</h2><p>Learning becomes more useful when preparation, practice, evidence and feedback connect.</p></div>
 <div class="dl-process-grid">
  <article class="dl-process-step"><b>01</b><h3>Educators prepare</h3><p>Organise lessons, resources and activities.</p></article>
  <article class="dl-process-step"><b>02</b><h3>Learners study</h3><p>Access materials and practise actively.</p></article>
  <article class="dl-process-step"><b>03</b><h3>Understanding is checked</h3><p>Use exercises, polls and assignments.</p></article>
  <article class="dl-process-step"><b>04</b><h3>Feedback guides improvement</h3><p>Review work and identify next steps.</p></article>
  <article class="dl-process-step"><b>05</b><h3>The next lesson adapts</h3><p>Use learning evidence to guide teaching.</p></article>
 </div>
</section>
<section class="dl-section" aria-label="Creator and product story">
 <div class="dl-founder-panel"><div><span class="dl-kicker">Independent creator · African technology</span><h2>About Dallyletter Elidems</h2><p>Created by Elisha Maposa, Dallyletter Elidems is being built as a Zimbabwe-first education technology platform for learners, educators and schools across Africa and beyond.</p></div><a href="/about/">Discover the story →</a></div>
</section>

<section class="dl-cta"><div class="dl-cta-card"><div><h2>Make learning easier to organise and continue.</h2><p>Explore Dallyletter Elidems or create an account to get started.</p></div><a class="btn" href="/register">Create your account →</a></div></section>
<section class="dl-constellation-section" aria-labelledby="dl-constellation-title">
 <div class="dl-constellation-inner">
  <div class="dl-section-head"><span class="dl-kicker">One ecosystem · connected by learning</span><h2 id="dl-constellation-title">A constellation of learning, working together</h2><p>Explore how the people and tools in Dallyletter connect—from the first lesson to measurable learner progress.</p></div>
  <div class="dl-constellation-layout">
   <div class="dl-constellation-visual" aria-label="Decorative network connecting lessons, teachers, learners, feedback and community">
    <span class="dl-constellation-ring"></span><span class="dl-constellation-ring ring-two"></span><span class="dl-constellation-ring ring-three"></span>
    <div class="dl-constellation-core">DALLYLETTER<span>ELIDEMS</span></div>
    <div class="dl-constellation-point point-lessons" aria-hidden="true">▤<small>Lessons</small></div>
    <div class="dl-constellation-point point-teachers" aria-hidden="true">✦<small>Teachers</small></div>
    <div class="dl-constellation-point point-learners" aria-hidden="true">◇<small>Learners</small></div>
    <div class="dl-constellation-point point-feedback" aria-hidden="true">✓<small>Feedback</small></div>
    <div class="dl-constellation-point point-community" aria-hidden="true">◎<small>Community</small></div>
   </div>
   <div class="dl-constellation-links">
    <article class="dl-constellation-link"><a class="dl-constellation-link-action" href="/teacher/"><b>Teaching workspace</b></a><span>Prepare lessons, activities and assessments; review work and guide improvement.</span></article>
    <article class="dl-constellation-link"><a class="dl-constellation-link-action" href="/student/"><b>Learner workspace</b></a><span>Study resources, practise, submit work and follow learning activity.</span></article>
    <article class="dl-constellation-link"><a class="dl-constellation-link-action" href="/educators/"><b>Educator tools</b></a><span>Explore the tools designed to support everyday teaching workflows.</span></article>
    <article class="dl-constellation-link"><a class="dl-constellation-link-action" href="/schools/"><b>School community</b></a><span>Discover role-based coordination, attendance and learning records.</span></article>
   </div>
  </div>
 </div>
</section>

`;

const visualCardVariants = {
 "dl-feature": ["book","pencil","feedback","community","record","progress"],
 "dl-audience-card": ["learners","educators","schools"],
 "dl-regional-card": ["region-zim","region-sa","region-africa","region-global"],
 "dl-pathway-card": ["primary","secondary","syllabus"],
 "dl-process-step": ["step","book","pencil","feedback","progress"],
 "dl-constellation-link": ["educators","learners","community","record"]
};
const visualStories = {
 book:["LESSON","RESOURCE","STUDY"], pencil:["PRACTISE","ANSWER","SUBMIT"],
 feedback:["MARK","FEEDBACK","IMPROVE"], community:["CLASS","GROUP","DISCUSS"],
 record:["ATTENDANCE","EVIDENCE","RECORD"], progress:["ACTIVITY","PROGRESS","ACHIEVE"],
 learners:["STUDY","PRACTISE","SUBMIT"], educators:["PREPARE","ASSESS","GUIDE"],
 schools:["COORDINATE","MONITOR","REPORT"], "region-zim":["ZIMBABWE","LOCAL NEEDS","START HERE"],
 "region-sa":["SOUTH AFRICA","CAPS CONTEXT","REGIONAL"], "region-africa":["AFRICA","MANY CURRICULA","CONNECTED"],
 "region-global":["GLOBAL","LOCAL CONTEXT","OPEN ACCESS"], primary:["PRIMARY","FOUNDATIONS","GUIDED PRACTICE"],
 secondary:["SECONDARY","SUBJECT STUDY","EXAM PRACTICE"], syllabus:["COUNTRY","GRADE + SUBJECT","SYLLABUS YEAR"],
 step:["TEACHER PREPARES","LEARNER STUDIES","EVIDENCE FOLLOWS"]
};
let visualizedHomepageSections = homepageSections;
for (const [cardClass, variants] of Object.entries(visualCardVariants)) {
 let cardIndex = 0;
 const tag = "article";
 const matcher = new RegExp("(<" + tag + ' class="' + cardClass + '")', "g");
 visualizedHomepageSections = visualizedHomepageSections.replace(matcher, (opening) => {
  const variant = variants[cardIndex % variants.length];
  cardIndex += 1;
  const labels = (visualStories[variant] || ["LEARN","PRACTISE","IMPROVE"]).map(label => "<b>" + label + "</b>").join('<i aria-hidden="true">›</i>');
  return opening + '><div class="dl-card-visual dl-art-' + variant + '" aria-hidden="true"><span class="dl-art-orbit"></span><span class="dl-art-object"></span><span class="dl-art-node node-a"></span><span class="dl-art-node node-b"></span><span class="dl-art-node node-c"></span><div class="dl-visual-caption">' + labels + '</div></div';
 });
 if (cardIndex !== variants.length) throw new Error("Expected " + variants.length + " existing " + cardClass + " cards, found " + cardIndex + "; refusing to add visuals to an unexpected card set.");
}

const sharedNavigationCss = `
/* Dallyletter public visual system */
html{scroll-padding-top:88px}
.top{position:sticky;top:0;z-index:60;background:rgba(7,20,43,.96);backdrop-filter:blur(18px);border-bottom:1px solid rgba(230,198,108,.22);box-shadow:0 10px 32px rgba(3,13,31,.16)}
.nav{position:relative;max-width:1240px;min-height:78px;padding:.8rem clamp(1rem,3vw,2rem)}
.brand{display:inline-flex;align-items:center;gap:.2rem;letter-spacing:.045em;font-size:.9rem}
.brand img{filter:drop-shadow(0 4px 12px rgba(230,198,108,.2));transition:transform .3s}
.brand:hover img{transform:rotate(-7deg) scale(1.05)}
.navlinks{align-items:center;gap:clamp(.65rem,1.6vw,1.35rem)}
.navlinks a{font-weight:600;transition:color .2s,background .2s}
.navlinks a:hover,.navlinks a:focus-visible{color:#e6c66c}
.dl-menu-toggle{display:none;align-items:center;gap:.6rem;border:1px solid rgba(230,198,108,.4);border-radius:12px;padding:.65rem .85rem;background:rgba(255,255,255,.07);color:#fff;font:inherit;font-size:.85rem;font-weight:700;cursor:pointer}
.dl-menu-bars,.dl-menu-bars:before,.dl-menu-bars:after{display:block;width:17px;height:2px;background:#e6c66c;border-radius:4px;transition:transform .2s}
.dl-menu-bars{position:relative}.dl-menu-bars:before,.dl-menu-bars:after{content:"";position:absolute;left:0}
.dl-menu-bars:before{top:-5px}.dl-menu-bars:after{top:5px}
.dl-menu-toggle[aria-expanded="true"] .dl-menu-bars{background:transparent}
.dl-menu-toggle[aria-expanded="true"] .dl-menu-bars:before{top:0;transform:rotate(45deg)}
.dl-menu-toggle[aria-expanded="true"] .dl-menu-bars:after{top:0;transform:rotate(-45deg)}
@media(max-width:760px){
 .nav{min-height:70px;flex-wrap:nowrap}.dl-menu-toggle{display:inline-flex;flex-shrink:0}
 .navlinks{display:none;position:absolute;left:1rem;right:1rem;top:calc(100% + 8px);z-index:70;flex-direction:column;align-items:stretch;gap:.2rem;padding:.65rem;border:1px solid rgba(230,198,108,.25);border-radius:16px;background:rgba(7,20,43,.985);box-shadow:0 20px 45px rgba(0,0,0,.3)}
 .navlinks.is-open{display:flex}.navlinks a{padding:.8rem .9rem;border-radius:10px}
 .navlinks a:hover,.navlinks a:focus-visible{background:rgba(230,198,108,.1)}
}
@media(prefers-reduced-motion:reduce){.brand img{transition:none!important}}
`;

const htmlFiles = [];
function walk(dir) {
 for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
  const full = path.join(dir, entry.name);
  if (entry.isDirectory()) walk(full);
  else if (entry.isFile() && entry.name.endsWith(".html") && !full.endsWith(path.join("public", "404.html"))) htmlFiles.push(full);
 }
}
walk(root);
for (const file of htmlFiles) {
 let html = fs.readFileSync(file, "utf8");
 if (html.includes('<div class="navlinks">') && !html.includes('class="dl-menu-toggle"')) {
  html = html.replace('<div class="navlinks">', '<button class="dl-menu-toggle" type="button" aria-expanded="false" aria-controls="dl-navlinks"><span class="dl-menu-bars" aria-hidden="true"></span><span>Menu</span></button><div class="navlinks" id="dl-navlinks">');
  html = html.replace("</body>", '<script id="dl-mobile-nav-script">(()=>{const button=document.querySelector(".dl-menu-toggle");const menu=document.getElementById("dl-navlinks");if(!button||!menu)return;const close=()=>{button.setAttribute("aria-expanded","false");menu.classList.remove("is-open")};button.addEventListener("click",()=>{const open=button.getAttribute("aria-expanded")!=="true";button.setAttribute("aria-expanded",String(open));menu.classList.toggle("is-open",open)});menu.querySelectorAll("a").forEach(link=>link.addEventListener("click",close));document.addEventListener("keydown",event=>{if(event.key==="Escape")close()});window.addEventListener("resize",()=>{if(window.innerWidth>760)close()})})();</script></body>');
 }
 const pageEnhancementCss = file === homepage ? css + interactionCss + futureDeckCss : sharedNavigationCss;\n if (!html.includes("Dallyletter public visual system")) html = html.replace("</style>", pageEnhancementCss + "</style>");
 if (file === homepage && !html.includes('class="dl-role-section"')) {
  const heroEndMarker = '</div></div></div><div class="content">';
  if (!html.includes('<div class="wrap"><div class="eyebrow">') || !html.includes('<div class="actions">') || !html.includes(heroEndMarker)) {
   throw new Error("Homepage hero structure changed; refusing to silently skip section injection");
  }
  html = html.replace('<div class="wrap"><div class="eyebrow">', '<div class="wrap"><div class="hero-copy"><div class="eyebrow">');
  html = html.replace('<div class="actions">', '<div class="actions dl-actions">');
  html = html.replace(heroEndMarker, '</div></div>' + heroVisual + '</div></div>' + visualizedHomepageSections + '<div class="content">');
  html = html.replace("</body>", '<script id="dl-motion-script">(()=>{const reduce=window.matchMedia&&window.matchMedia("(prefers-reduced-motion: reduce)").matches;if(reduce||!("IntersectionObserver" in window))return;document.documentElement.classList.add("dl-motion-ready");const targets=document.querySelectorAll(".dl-feature,.dl-role,.dl-constellation-link,.dl-process-step,.dl-audience-card,.dl-regional-card,.dl-pathway-card");targets.forEach(el=>el.classList.add("dl-reveal"));const observer=new IntersectionObserver(entries=>{entries.forEach(entry=>{if(entry.isIntersecting){entry.target.classList.add("is-visible");observer.unobserve(entry.target)}})},{threshold:.12,rootMargin:"0px 0px -36px 0px"});targets.forEach(el=>observer.observe(el))})();</script><script id="dl-card-focus-script">(()=>{const selector=".dl-feature,.dl-role,.dl-constellation-link,.dl-process-step,.dl-audience-card,.dl-regional-card,.dl-pathway-card";const cards=[...document.querySelectorAll(selector)];if(!cards.length)return;const interactive="a,button,input,select,textarea,summary,[contenteditable=true]";let queued=false,lastScrollY=window.scrollY;const setExpanded=(card,value)=>{card.classList.toggle("dl-zoomed",value);card.setAttribute("aria-expanded",String(value));card.setAttribute("aria-label",(card.querySelector("h3")?.textContent||"Learning card")+(value?", expanded":", collapsed"))};const updateFocus=()=>{const midX=window.innerWidth*.5,midY=window.innerHeight*.5;let best=null,bestDistance=Infinity;const zoomed=cards.find(card=>card.classList.contains("dl-zoomed"));const diagonal=Math.max(1,Math.hypot(midX,midY));if(zoomed){best=zoomed}else{for(const card of cards){const rect=card.getBoundingClientRect();if(rect.bottom<=0||rect.top>=window.innerHeight||rect.right<=0||rect.left>=window.innerWidth)continue;const dx=(rect.left+rect.right)*.5-midX,dy=(rect.top+rect.bottom)*.5-midY,distance=Math.hypot(dx,dy);if(distance<bestDistance){best=card;bestDistance=distance}}}cards.forEach(card=>{const rect=card.getBoundingClientRect();const dx=(rect.left+rect.right)*.5-midX,dy=(rect.top+rect.bottom)*.5-midY,distance=Math.hypot(dx,dy);const focused=card===best;const depth=focused?1.12:Math.max(.12,.46-Math.min(.30,(distance/diagonal)*.30));card.style.setProperty("--dl-depth-scale",depth.toFixed(3));card.style.setProperty("--dl-depth-opacity",focused?"1":Math.max(.35,.82-(distance/diagonal)*.42).toFixed(3));card.style.opacity=focused?"1":Math.max(.35,.82-(distance/diagonal)*.42).toFixed(3);card.classList.toggle("dl-scroll-focus",focused&&!card.classList.contains("dl-zoomed"))})};const schedule=()=>{if(queued)return;queued=true;requestAnimationFrame(()=>{queued=false;updateFocus()})};cards.forEach(card=>{card.classList.add("dl-interactive-card");card.tabIndex=0;card.setAttribute("role","group");card.setAttribute("aria-expanded","false");card.addEventListener("click",event=>{if(event.target.closest(interactive))return;const expand=!card.classList.contains("dl-zoomed");cards.forEach(other=>setExpanded(other,other===card&&expand));schedule()});card.addEventListener("keydown",event=>{if(event.target!==card)return;if(event.key==="Enter"||event.key===" "){event.preventDefault();card.click()}})});window.addEventListener("scroll",()=>{const moved=Math.abs(window.scrollY-lastScrollY)>0;lastScrollY=window.scrollY;if(moved){cards.forEach(card=>{if(card.classList.contains("dl-zoomed"))setExpanded(card,false)})}schedule()},{passive:true});window.addEventListener("resize",schedule,{passive:true});document.addEventListener("keydown",event=>{if(event.key==="Escape"){cards.forEach(card=>setExpanded(card,false));schedule()}});if("IntersectionObserver"in window){const observer=new IntersectionObserver(schedule,{threshold:[0,.15,.35,.6,.85,1]});cards.forEach(card=>observer.observe(card))}updateFocus()})();</script>'+futureDeckScript+'</body>');
 }
 fs.writeFileSync(file, html, "utf8");
}
const homepageHtml = fs.readFileSync(homepage, "utf8");
for (const requiredMarkup of ['class="hero-art"', 'class="dl-proof"', 'class="dl-feature-grid"', 'class="dl-role-section"', 'class="dl-section dl-audience-section"', 'class="dl-section dl-regional-section"', 'class="dl-section dl-pathway-section"', 'class="dl-section dl-process-section"', 'class="dl-constellation-section"', 'class="dl-founder-panel"']) {
 if (!homepageHtml.includes(requiredMarkup)) throw new Error("Homepage section markup was not injected: " + requiredMarkup);
}
for (const required of ["#0f2a5a", "#9a7020", "dl-menu-toggle", "dl-mobile-nav-script", "dl-role-section", "dl-feature-grid", "dl-constellation-section", "dl-motion-script", "Elisha Maposa"]) {
 if (!homepageHtml.includes(required)) throw new Error("Premium landing-page requirement missing: " + required);
}
if (!homepageHtml.includes('aria-controls="dl-navlinks"') || !homepageHtml.includes("prefers-reduced-motion")) throw new Error("Accessible navigation or reduced-motion support is missing");
if (!homepageHtml.includes("dl-card-focus-script") || !homepageHtml.includes("dl-scroll-focus") || !homepageHtml.includes("dl-zoomed") || !homepageHtml.includes("dl-constellation-link-action")) throw new Error("Accessible card focus/zoom interaction is missing");
console.log("Enhanced " + htmlFiles.length + " prerendered public pages with responsive visual styling and homepage product previews.");
