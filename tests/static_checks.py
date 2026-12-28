#!/usr/bin/env python3
"""
UniSkilled — static checks for the website (no browser or network needed).

Run from the repo root:   python3 tests/static_checks.py
Exit code 0 = all checks passed. Requires Node.js (for JavaScript syntax checks).

What it checks
  1. Every inline <script> and every .js file is valid JavaScript (syntax).
  2. No broken links to local pages/assets (href/src and location redirects).
  3. No page loads fonts from Google (GDPR) and every page uses the self-hosted fonts.
  4. Every font file referenced by fonts/fonts.css exists.
  5. No secrets are committed (Stripe/Resend/webhook keys, Supabase service-role key).
  6. Payment page: card is the default and PayPal is hidden unless the server enables it.
  7. Tutor dashboard: PayPal payout picker is switched off.
  8. Legal page: Stripe is listed as a processor; Google Fonts is not.
  9. A custom 404 page exists and resolves assets from the site root.
"""
import base64, glob, json, os, re, subprocess, sys, tempfile

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
os.chdir(ROOT)
failures, passes = [], []


def check(name, ok, detail=''):
    (passes if ok else failures).append(name if ok else f'{name} — {detail}')


def read(path):
    with open(path, encoding='utf-8', errors='replace') as fh:
        return fh.read()


PAGES = sorted(glob.glob('*.html'))
SITE_FILES = set(os.listdir('.'))

# 1. JavaScript syntax ---------------------------------------------------------------------------
js_errors = []
with tempfile.TemporaryDirectory() as tmp:
    targets = []
    for page in PAGES:
        src = read(page)
        for i, m in enumerate(re.finditer(r'<script(?![^>]*\bsrc=)([^>]*)>(.*?)</script>', src, re.S | re.I)):
            attrs, code = m.group(1), m.group(2)
            if 'application/ld+json' in attrs or not code.strip():
                continue
            if 'importmap' in attrs:
                try:
                    json.loads(code)
                except ValueError as ex:
                    js_errors.append(f'{page} importmap: {ex}')
                continue
            ext = '.mjs' if 'module' in attrs else '.js'
            p = os.path.join(tmp, f'{page}.{i}{ext}')
            with open(p, 'w', encoding='utf-8') as fh:
                fh.write(code)
            targets.append((f'{page} <script #{i}>', p))
    targets += [(f, f) for f in sorted(glob.glob('*.js'))]
    for label, path in targets:
        r = subprocess.run(['node', '--check', path], capture_output=True, text=True)
        if r.returncode != 0:
            js_errors.append(f'{label}: {r.stderr.strip().splitlines()[-1] if r.stderr.strip() else "syntax error"}')
check(f'JavaScript syntax ({len(targets)} scripts)', not js_errors, '; '.join(js_errors[:5]))

# 2. Broken local links --------------------------------------------------------------------------
broken = {}
for f in PAGES + sorted(glob.glob('*.js')):
    s = read(f)
    for m in re.finditer(r'''(?:href|src)\s*=\s*["']([^"'#?$`{}]+\.(?:html|js|css|png|jpg|jpeg|webp|ico|svg|woff2))''', s):
        u = m.group(1)
        if u.startswith(('http', '//', 'data:', 'mailto:')):
            continue
        if not os.path.exists(u.lstrip('/')):
            broken.setdefault(u, set()).add(f)
    for m in re.finditer(r'''location(?:\.href)?\s*=\s*['"]([a-z0-9_-]+\.html)''', s):
        if m.group(1) not in SITE_FILES:
            broken.setdefault(m.group(1), set()).add(f)
# Short page addresses (href="about" = about.html, as GitHub Pages serves them; 16 Dec 2026)
for f in PAGES:
    for m in re.finditer(r'''\bhref=["']([a-z0-9_-]+)(?:[?#][^"']*)?["']''', read(f)):
        u = m.group(1)
        if not os.path.exists(u + '.html') and not os.path.isdir(u):
            broken.setdefault(u, set()).add(f)
check('No broken local links', not broken, '; '.join(f'{k} <- {sorted(v)}' for k, v in list(broken.items())[:5]))

# 3. Fonts are self-hosted -----------------------------------------------------------------------
google = [p for p in PAGES + glob.glob('*.js') + glob.glob('*.css') if re.search(r'fonts\.(googleapis|gstatic)\.com', read(p))]
check('No Google Fonts requests (GDPR)', not google, ', '.join(google))
# (The password-reset *email* template is pasted into Supabase and rendered by mail apps, not the
#  website, so it relies on font fallbacks and is excluded.)
uses_fonts = [p for p in PAGES if p != 'reset-password-email-template.html' and re.search(r"font-family\s*:\s*['\"]?(Manrope|Lora|Playfair|Plus Jakarta|Fraunces)", read(p))]
missing_local = [p for p in uses_fonts if 'fonts/fonts.css' not in read(p)]
check('Pages using brand fonts load fonts/fonts.css', not missing_local, ', '.join(missing_local))

# 4. Font files exist ----------------------------------------------------------------------------
css = read('fonts/fonts.css') if os.path.exists('fonts/fonts.css') else ''
font_urls = re.findall(r'url\(([^)]+\.woff2)\)', css)
missing_fonts = [u for u in font_urls if not os.path.exists(os.path.join('fonts', u))]
check(f'Font files referenced by fonts.css exist ({len(font_urls)})', bool(font_urls) and not missing_fonts, ', '.join(missing_fonts) or 'fonts.css missing/empty')
for fam in ['Manrope', 'Lora', 'Playfair Display', 'Plus Jakarta Sans', 'Fraunces']:
    check(f"fonts.css defines '{fam}'", f"font-family: '{fam}'" in css, 'missing')

# 5. No committed secrets ------------------------------------------------------------------------
secret_re = re.compile(r'sk_(live|test)_[A-Za-z0-9]{10,}|rk_(live|test)_[A-Za-z0-9]{10,}|whsec_[A-Za-z0-9]{10,}|re_[A-Za-z0-9]{8,}_[A-Za-z0-9]{10,}|AKIA[0-9A-Z]{16}')
jwt_re = re.compile(r'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9\.([A-Za-z0-9_-]+)\.')
leaks = []
for dirpath, dirs, files in os.walk('.'):
    dirs[:] = [d for d in dirs if d not in ('.git', 'node_modules', 'fonts')]
    for fn in files:
        if not fn.endswith(('.html', '.js', '.ts', '.json', '.md', '.sql', '.toml', '.css', '.py', '.txt')):
            continue
        p = os.path.join(dirpath, fn)
        s = read(p)
        if secret_re.search(s):
            leaks.append(f'{p}: API key pattern')
        for m in jwt_re.finditer(s):
            payload = m.group(1) + '=' * (-len(m.group(1)) % 4)
            try:
                role = json.loads(base64.urlsafe_b64decode(payload)).get('role')
            except Exception:
                role = None
            if role and role != 'anon':
                leaks.append(f'{p}: Supabase key with role "{role}"')
check('No secrets committed (only the public anon key is allowed)', not leaks, '; '.join(leaks))

# 6. Payment page --------------------------------------------------------------------------------
cp = read('complete-payment.html')
check('Payment page: method toggle hidden by default', re.search(r'id="methodToggle" hidden>', cp) is not None and '[hidden]{display:none!important}' in cp, 'toggle visible by default')
check('Payment page: PayPal container hidden by default', re.search(r'id="paypal-button-container" hidden>', cp) is not None and '[hidden]{display:none!important}' in cp, 'PayPal visible by default')
check('Payment page: card container visible by default', re.search(r'<div id="cardPayContainer">', cp) is not None, 'card hidden by default')
check('Payment page: asks the server before offering PayPal', 'paypalCheckoutOffered()' in cp and 'checkout_enabled === true' in cp, 'no server check')
check('Payment page: confirmation polls the server (never trusts the redirect)', "params.get('stripe_success') === '1'" in cp and 'pollForCardConfirmation' in cp, 'missing')
check('Payment page: discount preview capped at the platform fee', 'PREVIEW_FEE_RATE' in cp and 'maxPreview' in cp, 'uncapped preview')

# 7. Tutor dashboard -----------------------------------------------------------------------------
td = read('tutor-dashboard.html')
check('Tutor dashboard: PayPal payout picker switched off', 'const PAYPAL_PAYOUTS_ENABLED = false;' in td, 'switch missing or on')

# 7b. Refunds and group checkout (audit 2026-10-24) -------------------------------------------------
# A refund must claim the payment atomically (only while it is still 'paid'), otherwise a double click
# refunds twice and returns the student's used credit twice.
refund_claim = re.compile(r"update\(\{ status: 'refund_processing' \}\)\s*\.eq\('id', payment\.id\)\.eq\('status', 'paid'\)\.select\('id'\)")
for fn in ('cancel-session', 'resolve-dispute'):
    src = read(f'supabase/functions/{fn}/index.ts')
    check(f'{fn}: refund claims the payment atomically', refund_claim.search(src) is not None
          and "update({ status: 'refund_processing' }).eq('id', payment.id);" not in src, 'non-atomic refund claim')
csc = read('supabase/functions/create-stripe-checkout/index.ts')
check('Card checkout refuses cancelled or started group sessions', "group_sessions?.status !== 'open'" in csc, 'missing group status check')

# 8. Legal page ----------------------------------------------------------------------------------
lg = re.sub(r'<[^>]+>', ' ', read('legal.html'))
check('Legal: Stripe listed as a processor', 'Stripe Payments Europe' in lg, 'missing')
check('Legal: Google Fonts no longer listed', 'Google Fonts' not in lg, 'still listed')
check('Legal: payments not described as PayPal checkout', 'through PayPal or' not in lg and '(PayPal or' not in lg, 'PayPal checkout wording remains')

# 9. 404 page ------------------------------------------------------------------------------------
nf = read('404.html') if os.path.exists('404.html') else ''
# Paths must work at any depth: either absolute (/fonts/...) or relative under <base href="/">.
# The page must also load self-hosted fonts, never Google Fonts.
nf_base_root = re.search(r'<base\s+href="/"\s*/?>', nf) is not None
nf_fonts_ok = 'href="/fonts/fonts.css"' in nf or (nf_base_root and 'href="fonts/fonts.css"' in nf)
nf_rel = re.findall(r'(?:href|src)="(?!/|https?:|mailto:|#|\./)([^"]+)"', nf)
check('404 page exists and resolves assets from the site root',
      bool(nf) and nf_fonts_ok and 'fonts.googleapis' not in nf and (nf_base_root or not nf_rel),
      'missing, Google Fonts, or relative paths without <base href="/">')

# 10. One shared database config, self-hosted library ------------------------------------------
# The database address and public key live only in supabase-config.js; pages must load it before
# their first use, and must use the self-hosted supabase-js (a blocked or down CDN broke every page).
order_bad, cdn_pages, pasted = [], [], []
for path in sorted(glob.glob('*.html')):
    s = read(path)
    if 'cdn.jsdelivr.net/npm/@supabase' in s:
        cdn_pages.append(path)
    if re.search(r"eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9\.", s):
        pasted.append(path)
    use = s.find('USK_CONFIG')
    inc = s.find('<script src="supabase-config.js"></script>')
    if use != -1 and (inc == -1 or inc > use):
        order_bad.append(path)
for vendored in re.findall(r'src="(vendor/supabase-js/[\d.]+/supabase\.js)"', ''.join(read(p) for p in glob.glob('*.html'))):
    if not os.path.exists(vendored):
        order_bad.append(f'{vendored} missing')
check('Pages use the self-hosted supabase-js, not a CDN', not cdn_pages, ', '.join(cdn_pages))
check('Database key appears only in supabase-config.js', not pasted, ', '.join(pasted))
check('supabase-config.js loads before it is used', not order_bad, ', '.join(order_bad))

# 11. Server functions ---------------------------------------------------------------------------
# Every function folder needs an explicit verify_jwt entry in supabase/config.toml: the Supabase CLI
# defaults to true, which would break webhooks and cron jobs that check their callers themselves.
fn_dirs = sorted(d for d in os.listdir('supabase/functions') if os.path.isfile(os.path.join('supabase/functions', d, 'index.ts')))
cfg = read('supabase/config.toml') if os.path.exists('supabase/config.toml') else ''
no_entry = [d for d in fn_dirs if not re.search(r'^\[functions\.' + re.escape(d) + r'\]\s*\nverify_jwt = (true|false)', cfg, re.M)]
check(f'Every server function has a verify_jwt setting ({len(fn_dirs)})', bool(fn_dirs) and not no_entry, ', '.join(no_entry))
# A function that imports a local helper must ship it (sentry.ts, paypal-gate.ts, ...).
missing_helpers = []
for d in fn_dirs:
    for imp in re.findall(r"from '\./([\w.-]+)'", read(os.path.join('supabase/functions', d, 'index.ts'))):
        if not os.path.exists(os.path.join('supabase/functions', d, imp)):
            missing_helpers.append(f'{d}/{imp}')
check('Server functions ship every local file they import', not missing_helpers, ', '.join(missing_helpers))
# The shared helpers must stay identical in every function that carries a copy.
for helper in ('sentry.ts', 'paypal-gate.ts'):
    copies = {read(p) for p in glob.glob(f'supabase/functions/*/{helper}')}
    check(f'All copies of {helper} are identical', len(copies) <= 1, f'{len(copies)} different versions')

# 12. Website publishing (_config.yml) ----------------------------------------------------------
# GitHub Pages (Jekyll) publishes every repo file unless excluded. Internal files must be excluded,
# and nothing a visitor's browser loads may be excluded (that would break the live site).
import fnmatch
cfg_yml = read('_config.yml') if os.path.exists('_config.yml') else ''
excluded = [m.strip().strip('"\'') for m in re.findall(r'^\s*-\s*(.+)$', cfg_yml, re.M)]
must_hide = ['db/', 'supabase/', 'tests/', 'locales/', '*.md', 'CHANGES.diff']
check('Website: internal files excluded from publishing', all(p in excluded for p in must_hide),
      'missing: ' + ', '.join(p for p in must_hide if p not in excluded))
site_files = [p for p in glob.glob('*.html') + glob.glob('*.js') + glob.glob('*.css') + glob.glob('fonts/*.css')]
refs = set()
for p in site_files:
    for u in re.findall(r'''(?:src|href)\s*=\s*["']([^"'#?]+)|url\(\s*["']?([^"')?#]+)|fetch\(\s*["']([^"'?#]+)''', read(p)):
        u = next(x for x in u if x)
        if re.match(r'^(https?:|//|data:|mailto:|tel:|javascript:)', u) or '${' in u:
            continue
        refs.add(os.path.normpath(os.path.join(os.path.dirname(p), u.lstrip('/'))) if not u.startswith('/') else os.path.normpath(u.lstrip('/')))
def is_excluded(path):
    for pat in excluded:
        if pat.endswith('/') and (path + '/').startswith(pat):
            return True
        if fnmatch.fnmatch(path, pat):
            return True
    return False
hidden_refs = sorted(r for r in refs if is_excluded(r))
check(f'Website: no page loads an excluded file ({len(refs)} references)', not hidden_refs, ', '.join(hidden_refs[:8]))

# Films: H.264 in 8-bit 4:2:0 only. The 4:4:4 profile (244) lags or stays black in Safari, on iPhones and on most graphics chips
bad_films = []
for film in sorted(glob.glob(os.path.join(ROOT, 'media', '**', '*.mp4'), recursive=True)):
    data = open(film, 'rb').read()
    i = data.find(b'avcC')
    if i < 0 or data[i + 5] not in (66, 77, 100):
        bad_films.append(os.path.relpath(film, ROOT))
    elif data.find(b'moov') > data.find(b'mdat'):
        bad_films.append(os.path.relpath(film, ROOT) + ' (cannot start before it is fully downloaded)')
check('Films play on every browser (H.264 4:2:0, ready to stream)', not bad_films, ', '.join(bad_films))

# Report -----------------------------------------------------------------------------------------
for p in passes:
    print(f'PASS  {p}')
for f in failures:
    print(f'FAIL  {f}')
print(f'\n{len(passes)} passed, {len(failures)} failed')
sys.exit(1 if failures else 0)
