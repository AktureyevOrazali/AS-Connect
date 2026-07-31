const fs = require('fs');
const path = require('path');

const variants = {
  blue: {
    primary: '#00afca',
    primaryDark: '#0095ad',
    soft: '#e6f9fc',
    logoFrom: '#00afca',
    logoTo: '#0095ad',
    accent: '#fec600',
    bodyGradient: 'linear-gradient(135deg,#e0f7fa 0%,#b2ebf2 50%,#80deea 100%)',
    loginGradient: 'linear-gradient(135deg,#e0f7fa 0%,#b2ebf2 100%)',
    sidebarGradient: 'linear-gradient(180deg,rgba(15,23,42,.92),rgba(17,24,39,.92))',
    cardGlass: 'rgba(255,255,255,.72)',
    topbarGlass: 'rgba(255,255,255,.78)',
    modalGlass: 'rgba(255,255,255,.84)',
    themeColor: '#00afca'
  },
  sunset: {
    primary: '#f97316',
    primaryDark: '#ea580c',
    soft: '#fff7ed',
    logoFrom: '#f97316',
    logoTo: '#ec4899',
    accent: '#fde047',
    bodyGradient: 'linear-gradient(135deg,#fff1f2 0%,#ffedd5 50%,#fef3c7 100%)',
    loginGradient: 'linear-gradient(135deg,#fff1f2 0%,#ffedd5 100%)',
    sidebarGradient: 'linear-gradient(180deg,rgba(76,29,29,.92),rgba(60,20,20,.92))',
    cardGlass: 'rgba(255,255,255,.72)',
    topbarGlass: 'rgba(255,255,255,.78)',
    modalGlass: 'rgba(255,255,255,.84)',
    themeColor: '#f97316'
  },
  emerald: {
    primary: '#10b981',
    primaryDark: '#059669',
    soft: '#ecfdf5',
    logoFrom: '#10b981',
    logoTo: '#0d9488',
    accent: '#a7f3d0',
    bodyGradient: 'linear-gradient(135deg,#ecfdf5 0%,#d1fae5 50%,#a7f3d0 100%)',
    loginGradient: 'linear-gradient(135deg,#ecfdf5 0%,#d1fae5 100%)',
    sidebarGradient: 'linear-gradient(180deg,rgba(6,78,59,.92),rgba(5,46,32,.92))',
    cardGlass: 'rgba(255,255,255,.72)',
    topbarGlass: 'rgba(255,255,255,.78)',
    modalGlass: 'rgba(255,255,255,.84)',
    themeColor: '#10b981'
  },
  midnight: {
    primary: '#6366f1',
    primaryDark: '#4f46e5',
    soft: '#eef2ff',
    logoFrom: '#6366f1',
    logoTo: '#a855f7',
    accent: '#c4b5fd',
    bodyGradient: 'linear-gradient(135deg,#1e1b4b 0%,#312e81 50%,#4c1d95 100%)',
    loginGradient: 'linear-gradient(135deg,#1e1b4b 0%,#312e81 100%)',
    sidebarGradient: 'linear-gradient(180deg,rgba(15,23,42,.95),rgba(2,6,23,.95))',
    cardGlass: 'rgba(30,27,75,.72)',
    topbarGlass: 'rgba(30,27,75,.82)',
    modalGlass: 'rgba(30,27,75,.88)',
    themeColor: '#6366f1'
  },
  terra: {
    primary: '#c2410c',
    primaryDark: '#9a3412',
    soft: '#fff7ed',
    logoFrom: '#c2410c',
    logoTo: '#b45309',
    accent: '#fdba74',
    bodyGradient: 'linear-gradient(135deg,#fff7ed 0%,#ffedd5 50%,#fed7aa 100%)',
    loginGradient: 'linear-gradient(135deg,#fff7ed 0%,#ffedd5 100%)',
    sidebarGradient: 'linear-gradient(180deg,rgba(67,20,7,.92),rgba(52,15,6,.92))',
    cardGlass: 'rgba(255,255,255,.72)',
    topbarGlass: 'rgba(255,255,255,.78)',
    modalGlass: 'rgba(255,255,255,.84)',
    themeColor: '#c2410c'
  }
};

function patchFile(file, replacers) {
  let content = fs.readFileSync(file, 'utf8');
  for (const [search, replace] of replacers) {
    content = content.split(search).join(replace);
  }
  fs.writeFileSync(file, content, 'utf8');
}

function appendGlassCss(file, v, variant) {
  const isDark = variant === 'midnight';
  const textColor = isDark ? '#f8fafc' : 'var(--text)';
  const mutedColor = isDark ? '#cbd5e1' : 'var(--muted)';
  const lineColor = isDark ? 'rgba(255,255,255,.12)' : 'var(--line)';

  const extra = `
/* ===== Glassmorphism overrides — ${variant} ===== */
html,body{background:${v.bodyGradient};background-attachment:fixed;color:${textColor}}
.login-screen{background:${v.loginGradient};background-attachment:fixed}
.login-card{background:${v.cardGlass};backdrop-filter:blur(24px) saturate(160%);-webkit-backdrop-filter:blur(24px) saturate(160%);border:1px solid rgba(255,255,255,.35);box-shadow:0 25px 80px rgba(0,0,0,.18);border-top:4px solid ${v.primary}}
.login-info{background:transparent;color:${textColor}}
.login-info h1,.login-info p,.login-form h2,.login-form>p{color:${textColor}}
.login-form{background:transparent}
.logo-kz{background:linear-gradient(135deg,${v.logoFrom},${v.logoTo});box-shadow:0 14px 40px ${v.logoFrom}40}
.logo-kz i{background:${v.accent}}
.benefit i{background:${v.accent};color:#1f2937}
.form-field input,.form-group input,.form-group select,.form-group textarea,.toolbar input,.toolbar select{background:rgba(255,255,255,.55);border-color:${lineColor};color:${textColor}}
.form-field input:focus,.form-group input:focus,.form-group select:focus,.form-group textarea:focus,.toolbar input:focus,.toolbar select:focus{border-color:${v.primary};box-shadow:0 0 0 3px ${v.primary}33}
.user-select-box,.demo-box{background:rgba(255,255,255,.45);border-color:${lineColor}}
.demo-user{background:rgba(255,255,255,.5)}

.sidebar{background:${v.sidebarGradient};backdrop-filter:blur(18px);-webkit-backdrop-filter:blur(18px);border-right:1px solid rgba(255,255,255,.08)}
.topbar{background:${v.topbarGlass};backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);border-bottom:1px solid ${lineColor}}
.card,.module-card,.service-main-card,.branch-card,.report-card,.role-card{background:${v.cardGlass};backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);border:1px solid ${lineColor};box-shadow:0 8px 32px rgba(0,0,0,.08)}
.table-wrap{background:${v.cardGlass};backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px)}
th{background:rgba(255,255,255,.25)}
tr:hover td{background:rgba(255,255,255,.35)}
.modal-content{background:${v.modalGlass};backdrop-filter:blur(24px);-webkit-backdrop-filter:blur(24px);border:1px solid rgba(255,255,255,.3);box-shadow:0 30px 90px rgba(0,0,0,.25)}
.modal-backdrop{background:rgba(15,23,42,.45);backdrop-filter:blur(3px)}

.page-head h2,.page-head p,.card-head h3,.stat-label,.module-card p,.stat-value{color:${textColor}}
.stat-icon{background:${v.soft};color:${v.primary}}
.module-icon{background:${v.soft};color:${v.primary}}
.tab.active{background:${v.soft};border-color:${v.primary};color:${v.primary}}
.timeline-dot{background:${v.primary};box-shadow:0 0 0 4px ${v.soft}}
.progress span{background:${v.primary}}
.bar{background:${v.soft}}
.bar:hover{background:${v.primary}66}

.qp-stage{background:rgba(255,255,255,.45);border-color:${lineColor}}
.qp-direction-item{background:rgba(255,255,255,.5);border-color:${lineColor}}
.qp-direction-item:hover,.qp-direction-item.active{background:${v.soft};border-color:${v.primary}}
.qp-direction-rank{background:${v.soft};color:${v.primary}}
.qp-diploma-card{background:rgba(255,255,255,.55);border-color:${lineColor}}
.qp-stage-row{background:rgba(255,255,255,.45);border-color:${lineColor}}

@media(max-width:760px){
  .card,.module-card,.service-main-card,.branch-card,.report-card,.role-card{background:${v.cardGlass}}
}
`;
  fs.appendFileSync(file, extra, 'utf8');
}

for (const [variant, v] of Object.entries(variants)) {
  const dir = path.join(__dirname, `qyzmetflow-glass-${variant}`);
  const cssFile = path.join(dir, 'css', 'style.css');
  const indexFile = path.join(dir, 'index.html');
  const mobileFile = path.join(dir, 'mobile.html');
  const manifestFile = path.join(dir, 'manifest.json');

  // Patch :root
  patchFile(cssFile, [
    ['--primary:#00afca;', `--primary:${v.primary};`],
    ['--primary-dark:#0095ad;', `--primary-dark:${v.primaryDark};`],
    ['--soft:#e6f9fc;', `--soft:${v.soft};`],
  ]);

  // Patch hardcoded primary colors
  patchFile(cssFile, [
    ['background:#00afca;', `background:${v.primary};`],
    ['border-top:4px solid #00afca', `border-top:4px solid ${v.primary}`],
    ['box-shadow:0 10px 30px rgba(0,175,202,.25)', `box-shadow:0 10px 30px ${v.primary}40`],
    ['background:#fec600;', `background:${v.accent};`],
    ['background:#e6f9fc;color:#00afca', `background:${v.soft};color:${v.primary}`],
    ['background:#e6f9fc', `background:${v.soft}`],
    ['color:#00afca', `color:${v.primary}`],
    ['background:#00afca;', `background:${v.primary};`],
    ['box-shadow:0 0 0 4px #e6f9fc', `box-shadow:0 0 0 4px ${v.soft}`],
    ['background:#bfdbfe', `background:${v.soft}`],
    ['border-left:2px solid #bfdbfe', `border-left:2px solid ${v.soft}`],
    ['background:#eff6ff;border-color:#93c5fd', `background:${v.soft};border-color:${v.primary}`],
    ['.brand span{display:block;font-size:12px;color:#00afca', `.brand span{display:block;font-size:12px;color:${v.primary}`],
  ]);

  // Patch login screen hard background
  patchFile(cssFile, [
    ['.login-screen{position:fixed;inset:0;z-index:500;display:grid;place-items:center;padding:24px;background:#f8f6f1}', '.login-screen{position:fixed;inset:0;z-index:500;display:grid;place-items:center;padding:24px;background:' + v.loginGradient + ';background-attachment:fixed}'],
  ]);

  // Patch login-card default
  patchFile(cssFile, [
    ['.login-card{width:min(1000px,100%);display:grid;grid-template-columns:1.1fr .9fr;background:#fff;border-radius:4px;overflow:hidden;box-shadow:var(--shadow-lg);border-top:4px solid #00afca}', '.login-card{width:min(1000px,100%);display:grid;grid-template-columns:1.1fr .9fr;background:' + v.cardGlass + ';border-radius:4px;overflow:hidden;box-shadow:0 25px 80px rgba(0,0,0,.18);border-top:4px solid ' + v.primary + ';backdrop-filter:blur(24px) saturate(160%);-webkit-backdrop-filter:blur(24px) saturate(160%);border:1px solid rgba(255,255,255,.35)}'],
  ]);

  // Patch logo
  patchFile(cssFile, [
    ['.logo-kz{width:180px;height:180px;background:#00afca;border-radius:4px;display:grid;place-items:center;position:relative;margin-bottom:22px;box-shadow:0 10px 30px rgba(0,175,202,.25)}', '.logo-kz{width:180px;height:180px;background:linear-gradient(135deg,' + v.logoFrom + ',' + v.logoTo + ');border-radius:4px;display:grid;place-items:center;position:relative;margin-bottom:22px;box-shadow:0 14px 40px ' + v.logoFrom + '40}'],
  ]);

  // Append glass overrides
  appendGlassCss(cssFile, v, variant);

  // Patch HTML theme-color
  [indexFile, mobileFile].forEach(f => {
    if (fs.existsSync(f)) {
      patchFile(f, [
        ['<meta name="theme-color" content="#00afca">', `<meta name="theme-color" content="${v.themeColor}">`],
      ]);
    }
  });

  // Patch manifest
  if (fs.existsSync(manifestFile)) {
    patchFile(manifestFile, [
      ['"theme_color": "#00afca"', `"theme_color": "${v.themeColor}"`],
      ['"background_color": "#f8f6f1"', '"background_color": "#ffffff"'],
    ]);
  }

  console.log('Patched', variant);
}

console.log('Done');
