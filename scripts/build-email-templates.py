"""Builds the two sign-in emails (supabase/templates) from one design. Run: python3 scripts/build-email-templates.py
The language follows the page the code was asked for on: Arabic pages send people back to auth-callback.html?lang=ar."""
import pathlib
OUT = pathlib.Path(__file__).parent.parent / 'supabase/templates'
IF_AR = '{{ if eq .RedirectTo "https://uniskilled.com/auth-callback.html?lang=ar" }}'
F = {'en': "Manrope,'Helvetica Neue',Helvetica,Arial,sans-serif", 'ar': "'Segoe UI',Tahoma,'Geeza Pro',Arial,sans-serif"}

def mail(lang, title, line, button, note, pre):
    d, s, f = ('rtl', 'right', F['ar']) if lang == 'ar' else ('ltr', 'left', F['en'])
    return f'''<div lang="{lang}" dir="{d}" style="margin:0;padding:0;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">{pre}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" style="padding:20px 0;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:520px;background-color:#ffffff;border-radius:20px;overflow:hidden;">
<tr><td style="background-color:#0f2460;border-radius:20px 20px 0 0;"><img src="https://uniskilled.com/email-campus.jpg" alt="UniSkilled" width="520" style="display:block;width:100%;height:auto;border:0;border-radius:20px 20px 0 0;color:#ffffff;font:800 24px {f.replace("'", '')};"></td></tr>
<tr><td align="{s}" style="padding:34px 32px 36px;font-family:{f};color:#0f2460;">
<h1 style="margin:0;font-size:27px;line-height:1.25;font-weight:800;color:#0f2460;">{title}</h1>
<p dir="ltr" style="margin:18px 0 16px;text-align:{s};font-size:52px;line-height:1.1;font-weight:800;letter-spacing:6px;color:#0f2460;">{{{{ .Token }}}}</p>
<p style="margin:0 0 26px;font-size:17px;line-height:1.55;color:#33415f;">{line}</p>
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" style="background-color:#1457d6;border-radius:12px;"><a href="{{{{ .ConfirmationURL }}}}" style="display:inline-block;padding:15px 26px;font-family:{f};font-size:16px;font-weight:700;color:#ffffff;text-decoration:none;">{button}</a></td></tr></table>
<p style="margin:26px 0 0;font-size:14px;line-height:1.55;color:#55617c;">{note}</p>
</td></tr></table>
<p style="margin:16px 0 0;font-family:{f};font-size:13px;line-height:1.5;color:#6b7690;">UNISKILLED LTD, 65 London Wall, London EC2M 5TU</p>
</td></tr></table></div>'''

def write(name, subj, en, ar):
    (OUT / f'{name}.html').write_text(IF_AR + mail('ar', *ar) + '{{ else }}' + mail('en', *en) + '{{ end }}', encoding='utf8')
    (OUT / f'{name}.subject.txt').write_text(f'{IF_AR}{subj[1]}{{{{ else }}}}{subj[0]}{{{{ end }}}}', encoding='utf8')

write('magic-link', ('{{ .Token }} is your UniSkilled sign-in code', '{{ .Token }} هو رمز تسجيل الدخول إلى UniSkilled'),
      ('Your sign-in code', 'Enter it on the page you left open. It works for 1 hour.', 'Sign in on this device', "Didn't ask for this? You can ignore this email. Nobody can sign in without it.", 'Enter it on the page you left open.'),
      ('رمز تسجيل الدخول', 'أدخله في الصفحة التي تركتها مفتوحة. الرمز صالح لمدة ساعة واحدة.', 'تسجيل الدخول على هذا الجهاز', 'لم تطلب هذا الرمز؟ يمكنك تجاهل هذه الرسالة. لا يستطيع أحد تسجيل الدخول من دونها.', 'أدخله في الصفحة التي تركتها مفتوحة.'))
write('confirm-signup', ('{{ .Token }} is your UniSkilled code', '{{ .Token }} هو رمزك في UniSkilled'),
      ('Welcome. Here is your code', 'Enter it on the page you left open. It works for 1 hour.', 'Continue on this device', "Didn't sign up? You can ignore this email and no account will be activated.", 'Enter it on the page you left open.'),
      ('مرحبًا بك، إليك رمزك', 'أدخله في الصفحة التي تركتها مفتوحة. الرمز صالح لمدة ساعة واحدة.', 'المتابعة على هذا الجهاز', 'لم تسجّل في UniSkilled؟ يمكنك تجاهل هذه الرسالة ولن يُفعَّل أي حساب.', 'أدخله في الصفحة التي تركتها مفتوحة.'))
