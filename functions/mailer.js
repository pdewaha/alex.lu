import nodemailer from 'nodemailer';

const BREVO_HOST = 'smtp-relay.brevo.com';
const BREVO_PORT = 587;
const BREVO_USER = String(process.env.BREVO_SMTP_USER || '').trim();
const IS_DEV_PROJECT = (process.env.GCLOUD_PROJECT || 'alex-lu-dev') === 'alex-lu-dev';
const FROM_HEADER = IS_DEV_PROJECT
  ? '"alex.lu (Dev)" <contact@alex.lu>'
  : '"alex.lu" <contact@alex.lu>';

function createTransporter(smtpKey) {
  const pass = String(smtpKey || '').trim();
  if (!BREVO_USER) {
    throw new Error('BREVO_SMTP_USER env var is not configured.');
  }
  if (!pass) {
    throw new Error('BREVO_SMTP_KEY secret is not configured.');
  }
  return nodemailer.createTransport({
    host: BREVO_HOST,
    port: BREVO_PORT,
    secure: false, // STARTTLS on 587
    auth: {
      user: BREVO_USER,
      pass
    }
  });
}

function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderEmailShell({ preheader, eyebrow, title, bodyHtml, ctaLabel, ctaUrl, footerNote, unsubscribeUrl = '', unsubscribeLabel = '' }) {
  return `<!doctype html>
<html lang="lb">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${escapeHtml(title)}</title>
</head>
<body style="margin:0;padding:0;background:#f5f3ee;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#111114;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(preheader || title)}</div>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f5f3ee;padding:28px 14px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:540px;background:#ffffff;border:1px solid #e4e1d8;border-top:3px solid #e01e24;border-radius:10px;overflow:hidden;">
          <tr>
            <td style="background:#111114;padding:18px 24px;border-bottom:2px solid #e01e24;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                <tr>
                  <td style="font-size:22px;font-weight:800;letter-spacing:-0.03em;color:#ffffff;">
                    alex<span style="color:#e01e24;">.lu</span>
                  </td>
                  <td align="right" style="font-family:monospace;font-size:10px;letter-spacing:0.08em;text-transform:uppercase;color:#a1a1aa;">
                    Luxembourg's online community
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:26px 24px 20px;">
              <div style="font-family:monospace;font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#e01e24;margin-bottom:8px;">
                ${escapeHtml(eyebrow)}
              </div>
              <h1 style="margin:0 0 14px;font-size:22px;line-height:1.2;letter-spacing:-0.02em;color:#111114;">
                ${escapeHtml(title)}
              </h1>
              <div style="font-size:14.5px;line-height:1.6;color:#3f3f46;">
                ${bodyHtml}
              </div>
              ${
                ctaUrl
                  ? `<div style="margin:24px 0 18px;">
                      <a href="${escapeHtml(ctaUrl)}" style="display:inline-block;background:#e01e24;color:#ffffff;text-decoration:none;font-weight:700;font-size:14.5px;padding:12px 22px;border-radius:8px;">
                        ${escapeHtml(ctaLabel)}
                      </a>
                    </div>
                    <div style="font-size:11.5px;line-height:1.5;color:#71717a;word-break:break-all;">
                      <a href="${escapeHtml(ctaUrl)}" style="color:#52525b;">${escapeHtml(ctaUrl)}</a>
                    </div>`
                  : ''
              }
            </td>
          </tr>
          <tr>
            <td style="padding:14px 24px 18px;background:#faf8f4;border-top:1px solid #ece9e0;font-size:11.5px;line-height:1.5;color:#71717a;">
              ${escapeHtml(footerNote)}<br/>
              ${
                unsubscribeUrl
                  ? `<a href="${escapeHtml(unsubscribeUrl)}" style="color:#52525b;text-decoration:underline;">${escapeHtml(unsubscribeLabel || 'Unsubscribe')}</a> · `
                  : ''
              }<span style="font-family:monospace;font-size:10px;color:#a1a1aa;">www.alex.lu · EST 2000 · Nostalgi puer</span>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

const MAGIC_COPY = {
  lu: {
    subject: 'Däin Login-Code fir alex.lu',
    subjectWithCode: '{{code}} — Däin Login-Code fir alex.lu',
    eyebrow: 'Login Code & Magic Link · alex.lu',
    title: 'Op alex.lu aloggen',
    otpIntro: 'Gëff dëse 6-stellegen Code direkt an der <strong>alex.lu</strong> App an (10 Minutten gülteg):',
    body: 'Oder klick op de Knäppchen hei ënnen fir dech direkt am Browser anzeloggen:',
    cta: 'Elo op alex.lu aloggen →',
    footer: 'Wann s du dëse Login net ugefrot hues, kanns du dës Email einfach ignoréieren.'
  },
  fr: {
    subject: 'Ton code de connexion pour alex.lu',
    subjectWithCode: '{{code}} — Ton code de connexion alex.lu',
    eyebrow: 'Code & Lien magique · alex.lu',
    title: 'Se connecter sur alex.lu',
    otpIntro: 'Entre ce code à 6 chiffres directement dans l’app <strong>alex.lu</strong> (valable 10 minutes) :',
    body: 'Ou clique sur le bouton ci-dessous pour te connecter directement dans le navigateur :',
    cta: 'Se connecter sur alex.lu →',
    footer: 'Si tu n’es pas à l’origine de cette demande, tu peux simplement ignorer cet e-mail.'
  },
  de: {
    subject: 'Dein Login-Code für alex.lu',
    subjectWithCode: '{{code}} — Dein Login-Code für alex.lu',
    eyebrow: 'Login-Code & Magic Link · alex.lu',
    title: 'Bei alex.lu einloggen',
    otpIntro: 'Gib diesen 6-stelligen Code direkt in der <strong>alex.lu</strong> App ein (10 Minuten gültig):',
    body: 'Oder klicke auf den Button unten, um dich direkt im Browser einzuloggen:',
    cta: 'Jetzt bei alex.lu einloggen →',
    footer: 'Falls du diesen Login nicht angefordert hast, kannst du diese E-Mail einfach ignorieren.'
  },
  en: {
    subject: 'Your sign-in code for alex.lu',
    subjectWithCode: '{{code}} — Your alex.lu sign-in code',
    eyebrow: 'Sign-in Code & Magic Link · alex.lu',
    title: 'Sign in to alex.lu',
    otpIntro: 'Enter this 6-digit verification code directly in the <strong>alex.lu</strong> app (valid for 10 minutes):',
    body: 'Or click the button below to sign in instantly in your browser:',
    cta: 'Sign in to alex.lu →',
    footer: 'If you did not request this sign-in, you can safely ignore this email.'
  }
};

export async function sendMagicLinkBrevoEmail({ to, signInLink, otpCode = '', lang = 'lu', smtpKey }) {
  const c = MAGIC_COPY[lang] || MAGIC_COPY.lu;
  const cleanCode = String(otpCode || '').replace(/\D/g, '').slice(0, 6);
  const formattedCode = cleanCode.length === 6 ? `${cleanCode.slice(0, 3)} ${cleanCode.slice(3)}` : cleanCode;
  const subject = cleanCode ? c.subjectWithCode.replaceAll('{{code}}', cleanCode) : c.subject;

  const otpBlock = cleanCode
    ? `<p style="margin:0 0 12px;">${c.otpIntro}</p>
       <div style="margin:0 0 20px;padding:16px 20px;background:#111114;border:1px solid #27272a;border-left:4px solid #e01e24;border-radius:10px;text-align:center;">
         <div style="font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;font-size:32px;font-weight:800;letter-spacing:0.22em;color:#ffffff;line-height:1.1;">
           ${escapeHtml(formattedCode)}
         </div>
       </div>
       <p style="margin:0;">${c.body}</p>`
    : `<p style="margin:0;">${c.body}</p>`;

  const html = renderEmailShell({
    preheader: cleanCode ? `${cleanCode} — ${c.title}` : c.subject,
    eyebrow: c.eyebrow,
    title: c.title,
    bodyHtml: otpBlock,
    ctaLabel: c.cta,
    ctaUrl: signInLink,
    footerNote: c.footer
  });
  const text = cleanCode
    ? `${c.title}\n\nCode: ${cleanCode} (10 min)\n\n${signInLink}\n\n${c.footer}\nwww.alex.lu — Luxembourg's online community`
    : `${c.title}\n\n${signInLink}\n\n${c.footer}\nwww.alex.lu — Luxembourg's online community`;

  const transporter = createTransporter(smtpKey);
  await transporter.sendMail({
    from: FROM_HEADER,
    to,
    subject,
    text,
    html
  });
}

const WAITLIST_COPY = {
  lu: {
    subject: 'Du bass op der alex.lu Waardelëscht (#{{pos}})',
    eyebrow: 'Waardelëscht · Plaz #{{pos}}',
    title: 'Wëllkomm zréck, {{name}}!',
    titleAnon: 'Du bass op der Lëscht! (#{{pos}})',
    body: 'Merci fir deng Umellung! Du bass op der <strong>alex.lu</strong> Waardelëscht op <strong>Plaz #{{pos}}</strong> ageschriwwen. Mir mellen eis soubal d’Dieren opginn.<br/><br/>Deel däi perséinleche Link fir Frënn mat op d’Lëscht ze bréngen:',
    claimTitle: 'Sécher dir däi Profil (15 Sek.)',
    claimBody: 'Reservéier däin Numm virum Launch, sief um Dag 1 direkt bei Singles dobäi & setz däi Ball op de Live-Screen.',
    claimCta: 'Mäi Profil elo sécheren →',
    cta: 'Op alex.lu kucken →',
    footer: 'Revived by Patric de Waha & Alex Scheeck · Privat Experiment ouni SLA.'
  },
  fr: {
    subject: 'Tu es sur la liste d’attente alex.lu (#{{pos}})',
    eyebrow: 'Liste d’attente · Place #{{pos}}',
    title: 'Bienvenue {{name}} !',
    titleAnon: 'Tu es sur la liste ! (#{{pos}})',
    body: 'Merci pour ton inscription ! Tu es inscrit(e) sur la liste d’attente <strong>alex.lu</strong> à la <strong>place #{{pos}}</strong>. On te prévient dès l’ouverture.<br/><br/>Partage ton lien personnel pour inviter tes amis :',
    claimTitle: 'Réserve ton profil (15 sec)',
    claimBody: 'Bloque ton pseudo avant le lancement, accède aux Singles dès le jour 1 & fais apparaître ta bulle sur l’écran live.',
    claimCta: 'Réserver mon profil →',
    cta: 'Voir alex.lu →',
    footer: 'Relancé par Patric de Waha & Alex Scheeck · Expérience privée sans SLA.'
  },
  de: {
    subject: 'Du stehst auf der alex.lu Warteliste (#{{pos}})',
    eyebrow: 'Warteliste · Platz #{{pos}}',
    title: 'Willkommen zurück, {{name}}!',
    titleAnon: 'Du stehst auf der Liste! (#{{pos}})',
    body: 'Danke für deine Anmeldung! Du stehst auf der <strong>alex.lu</strong> Warteliste auf <strong>Platz #{{pos}}</strong>. Wir melden uns, sobald es losgeht.<br/><br/>Teile deinen persönlichen Link, um Freunde einzuladen:',
    claimTitle: 'Sichere dir dein Profil (15 Sek.)',
    claimBody: 'Reserviere deinen Namen vor dem Start, starte ab Tag 1 bei Singles & bring deine Kugel live auf den Screen.',
    claimCta: 'Profil jetzt sichern →',
    cta: 'Zu alex.lu →',
    footer: 'Wiederbelebt von Patric de Waha & Alex Scheeck · Privates Experiment ohne SLA.'
  },
  en: {
    subject: 'You’re on the alex.lu waiting list (#{{pos}})',
    eyebrow: 'Waiting List · Spot #{{pos}}',
    title: 'Welcome back, {{name}}!',
    titleAnon: 'You’re on the list! (#{{pos}})',
    body: 'Thanks for joining! You’re reserved on the <strong>alex.lu</strong> waiting list at <strong>spot #{{pos}}</strong>. We’ll email you as soon as early access opens.<br/><br/>Share your personal link to invite friends:',
    claimTitle: 'Claim your profile (15 sec)',
    claimBody: 'Reserve your name before launch, join Day-1 Singles matching & drop your avatar onto the live screen.',
    claimCta: 'Claim my profile →',
    cta: 'Visit alex.lu →',
    footer: 'Revived by Patric de Waha & Alex Scheeck · Private experiment without SLA.'
  }
};

export async function sendWaitlistWelcomeEmail({
  to,
  displayName,
  position,
  refCode,
  claimToken = '',
  profileCompleted = true,
  origin = 'https://alex.lu',
  lang = 'lu',
  smtpKey
}) {
  const c = WAITLIST_COPY[lang] || WAITLIST_COPY.lu;
  const cleanName = String(displayName || '').trim();
  const safeName = escapeHtml(cleanName || 'Friend');
  const posStr = String(position || 1);
  const baseOrigin = origin.replace(/\/+$/, '');
  const referralUrl = `${baseOrigin}/?ref=${encodeURIComponent(refCode || '')}`;
  const claimUrl = claimToken ? `${baseOrigin}/?claim=${encodeURIComponent(claimToken)}` : referralUrl;
  const showClaimNudge = !profileCompleted && Boolean(claimToken);

  const subject = c.subject.replaceAll('{{pos}}', posStr);
  const eyebrow = c.eyebrow.replaceAll('{{pos}}', posStr);
  const title = cleanName
    ? c.title.replaceAll('{{name}}', cleanName).replaceAll('{{pos}}', posStr)
    : c.titleAnon.replaceAll('{{pos}}', posStr);

  const claimBlockHtml = showClaimNudge
    ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:0 0 18px;background:#fef2f2;border:1.5px solid #fecaca;border-radius:10px;">
        <tr>
          <td style="padding:14px 16px;vertical-align:middle;">
            <div style="font-size:13.5px;font-weight:800;color:#b91c1c;margin:0 0 4px;">${escapeHtml(c.claimTitle)}</div>
            <div style="font-size:13px;line-height:1.45;color:#27272a;margin:0;">${escapeHtml(c.claimBody)}</div>
          </td>
          <td align="right" style="padding:14px 16px 14px 6px;vertical-align:middle;white-space:nowrap;">
            <a href="${escapeHtml(claimUrl)}" style="display:inline-block;background:#e01e24;color:#ffffff;text-decoration:none;font-weight:700;font-size:13.5px;padding:11px 16px;border-radius:8px;white-space:nowrap;">
              ${escapeHtml(c.claimCta)}
            </a>
          </td>
        </tr>
      </table>`
    : '';

  const bodyHtml = `${claimBlockHtml}
    <p style="margin:0 0 12px;">${c.body.replaceAll('{{pos}}', posStr).replaceAll('{{name}}', safeName)}</p>
    <div style="padding:10px 12px;background:#f5f3ee;border:1px solid #e4e1d8;border-radius:7px;font-family:monospace;font-size:12.5px;color:#111114;word-break:break-all;">
      <a href="${escapeHtml(referralUrl)}" style="color:#111114;text-decoration:none;">${escapeHtml(referralUrl)}</a>
    </div>`;

  const html = renderEmailShell({
    preheader: subject,
    eyebrow,
    title,
    bodyHtml,
    ctaLabel: showClaimNudge ? '' : c.cta,
    ctaUrl: showClaimNudge ? '' : referralUrl,
    footerNote: c.footer
  });
  const text = showClaimNudge
    ? `${title}\n\n${c.claimTitle}: ${c.claimBody}\n${claimUrl}\n\n#${posStr} — ${referralUrl}\n\n${c.footer}`
    : `${title}\n\n#${posStr} — ${referralUrl}\n\n${c.footer}`;

  const transporter = createTransporter(smtpKey);
  await transporter.sendMail({
    from: FROM_HEADER,
    to,
    subject,
    text,
    html
  });
}

const WHITELIST_INVITE_COPY = {
  lu: {
    subject: 'Du bass dobäi! Wëllkomm op alex.lu 🎉',
    eyebrow: 'VIP Early Access · alex.lu',
    title: 'Wëllkomm op alex.lu, {{name}}!',
    titleAnon: 'Wëllkomm op alex.lu!',
    body: 'Däin Zougang vun der Waardelëscht gouf fräigeschalt! Klick einfach op de Knäppchen hei ënnen — du gëss direkt ageloggt an deng Profil-Donnéeë si scho prett:',
    note: 'Dëse perséinlechen Direct-Link ass 14 Deeg gülteg. Du kanns dech duerno och zu all Moment mat denger Email-Adress iwwer „Member Login“ aloggen.',
    cta: 'Direkt op alex.lu aloggen →',
    footer: 'Revived by Patric de Waha & Alex Scheeck · Privat Experiment ouni SLA.'
  },
  fr: {
    subject: 'Tu es invité(e) ! Bienvenue sur alex.lu 🎉',
    eyebrow: 'Accès anticipé VIP · alex.lu',
    title: 'Bienvenue sur alex.lu, {{name}} !',
    titleAnon: 'Bienvenue sur alex.lu !',
    body: 'Ton accès depuis la liste d’attente est maintenant activé ! Clique sur le bouton ci-dessous pour te connecter directement en un clic :',
    note: 'Ce lien personnel de connexion directe est valable 14 jours. Tu pourras ensuite te reconnecter à tout moment avec ton adresse e-mail via « Connexion Membre ».',
    cta: 'Entrer sur alex.lu maintenant →',
    footer: 'Relancé par Patric de Waha & Alex Scheeck · Expérience privée sans SLA.'
  },
  de: {
    subject: 'Du bist dabei! Willkommen auf alex.lu 🎉',
    eyebrow: 'VIP Early Access · alex.lu',
    title: 'Willkommen auf alex.lu, {{name}}!',
    titleAnon: 'Willkommen auf alex.lu!',
    body: 'Dein Zugang von der Warteliste wurde freigeschaltet! Klicke einfach auf den Button unten — du wirst sofort eingeloggt und kannst direkt loslegen:',
    note: 'Dieser persönliche Direkt-Login-Link ist 14 Tage gültig. Danach kannst du dich jederzeit mit deiner E-Mail-Adresse über „Mitglieder-Login“ anmelden.',
    cta: 'Direkt auf alex.lu einloggen →',
    footer: 'Wiederbelebt von Patric de Waha & Alex Scheeck · Privates Experiment ohne SLA.'
  },
  en: {
    subject: 'You’re in! Welcome to alex.lu 🎉',
    eyebrow: 'VIP Early Access · alex.lu',
    title: 'Welcome to alex.lu, {{name}}!',
    titleAnon: 'Welcome to alex.lu!',
    body: 'Your spot from the waiting list has just been unlocked! Tap the button below to sign in automatically and explore alex.lu right away:',
    note: 'This personal direct sign-in link stays valid for 14 days. You can also sign in anytime later with your email via Member Login.',
    cta: 'Enter alex.lu now →',
    footer: 'Revived by Patric de Waha & Alex Scheeck · Private experiment without SLA.'
  }
};

export async function sendWhitelistInviteEmail({
  to,
  displayName = '',
  inviteUrl,
  lang = 'lu',
  customMessage = '',
  smtpKey
}) {
  const c = WHITELIST_INVITE_COPY[lang] || WHITELIST_INVITE_COPY.lu;
  const cleanName = String(displayName || '').trim();
  const cleanMessage = String(customMessage || '').trim().slice(0, 1200);
  const title = cleanName ? c.title.replaceAll('{{name}}', cleanName) : c.titleAnon;

  const customBlockHtml = cleanMessage
    ? `<div style="margin:14px 0 16px;padding:13px 15px;border-radius:10px;background:#f8fafc;border-left:3px solid #e01e24;color:#18181b;font-size:14px;line-height:1.55;">${escapeHtml(cleanMessage).replace(/\r?\n/g, '<br>')}</div>`
    : '';

  const bodyHtml = `
    <p style="margin:0 0 12px;">${escapeHtml(c.body)}</p>
    ${customBlockHtml}
    <p style="margin:0;font-size:12.5px;line-height:1.5;color:#71717a;">${escapeHtml(c.note)}</p>
  `;

  const html = renderEmailShell({
    preheader: c.subject,
    eyebrow: c.eyebrow,
    title,
    bodyHtml,
    ctaLabel: c.cta,
    ctaUrl: inviteUrl,
    footerNote: c.footer
  });
  const textParts = [title, c.body];
  if (cleanMessage) textParts.push(cleanMessage);
  textParts.push(inviteUrl, c.note, c.footer);
  const text = textParts.join('\n\n');

  const transporter = createTransporter(smtpKey);
  await transporter.sendMail({
    from: FROM_HEADER,
    to,
    subject: c.subject,
    text,
    html
  });
}

const AMS_DIGEST_COPY = {
  lu: {
    eyebrow: 'Alex Messaging System · AMS',
    and: 'an',
    more: '+{{n}} aner',
    subjOne: 'Nei AMS Noricht vun {{senders}} op alex.lu',
    subjMany: '{{count}} nei AMS Norichten vun {{senders}} op alex.lu',
    titleOne: 'Du hues eng nei Noricht op alex.lu',
    titleMany: 'Du hues {{count}} nei Norichten op alex.lu',
    greeting: 'Moien {{name}},',
    greetingAnon: 'Moien,',
    introOne: 'Wärend s du offline waars, huet dir een eng nei privat Noricht geschéckt:',
    introMany: 'Wärend s du offline waars, hues du nei privat Norichten an denger AMS Inbox kritt:',
    msgOne: '1 nei Noricht',
    msgMany: '{{n}} nei Norichten',
    cta: 'AMS Inbox opmaachen →',
    footer: 'Dës Erënnerung gëtt nëmmen eemol fir nei ongelieste Norichte geschéckt, wann s du net online bass.',
    unsubscribe: 'AMS E-Mail Erënnerungen ofmellen'
  },
  fr: {
    eyebrow: 'Alex Messaging System · AMS',
    and: 'et',
    more: '+{{n}} autres',
    subjOne: 'Nouveau message AMS de {{senders}} sur alex.lu',
    subjMany: '{{count}} nouveaux messages AMS de {{senders}} sur alex.lu',
    titleOne: 'Tu as un nouveau message sur alex.lu',
    titleMany: 'Tu as {{count}} nouveaux messages sur alex.lu',
    greeting: 'Salut {{name}},',
    greetingAnon: 'Salut,',
    introOne: 'Pendant ton absence, tu as reçu un nouveau message privé :',
    introMany: 'Pendant ton absence, tu as reçu de nouveaux messages privés dans ta boîte AMS :',
    msgOne: '1 nouveau message',
    msgMany: '{{n}} nouveaux messages',
    cta: 'Ouvrir ma boîte AMS →',
    footer: 'Ce rappel est envoyé une seule fois pour les nouveaux messages non lus lorsque tu es hors ligne.',
    unsubscribe: 'Se désabonner des rappels AMS par e-mail'
  },
  de: {
    eyebrow: 'Alex Messaging System · AMS',
    and: 'und',
    more: '+{{n}} weitere',
    subjOne: 'Neue AMS Nachricht von {{senders}} auf alex.lu',
    subjMany: '{{count}} neue AMS Nachrichten von {{senders}} auf alex.lu',
    titleOne: 'Du hast eine neue Nachricht auf alex.lu',
    titleMany: 'Du hast {{count}} neue Nachrichten auf alex.lu',
    greeting: 'Hallo {{name}},',
    greetingAnon: 'Hallo,',
    introOne: 'Während du offline warst, hast du eine neue private Nachricht erhalten:',
    introMany: 'Während du offline warst, hast du neue private Nachrichten in deinem AMS Postfach erhalten:',
    msgOne: '1 neue Nachricht',
    msgMany: '{{n}} neue Nachrichten',
    cta: 'AMS Postfach öffnen →',
    footer: 'Diese Erinnerung wird nur einmalig für neue ungelesene Nachrichten gesendet, wenn du offline bist.',
    unsubscribe: 'AMS E-Mail-Erinnerungen abbestellen'
  },
  en: {
    eyebrow: 'Alex Messaging System · AMS',
    and: 'and',
    more: '+{{n}} more',
    subjOne: 'New AMS message from {{senders}} on alex.lu',
    subjMany: '{{count}} new AMS messages from {{senders}} on alex.lu',
    titleOne: 'You have a new message on alex.lu',
    titleMany: 'You have {{count}} new messages on alex.lu',
    greeting: 'Hi {{name}},',
    greetingAnon: 'Hi,',
    introOne: 'While you were away, someone sent you a private message:',
    introMany: 'While you were away, you received new private messages in your AMS inbox:',
    msgOne: '1 unread message',
    msgMany: '{{n}} unread messages',
    cta: 'Open AMS Inbox →',
    footer: 'This summary reminder is sent only once for new unread messages while you are offline.',
    unsubscribe: 'Unsubscribe from AMS email reminders'
  }
};

function formatSenderList(names, andWord, moreTemplate) {
  const clean = names.filter(Boolean);
  if (clean.length === 0) return 'alex.lu';
  if (clean.length === 1) return clean[0];
  if (clean.length === 2) return `${clean[0]} ${andWord} ${clean[1]}`;
  if (clean.length === 3) return `${clean[0]}, ${clean[1]} ${andWord} ${clean[2]}`;
  const rest = clean.length - 3;
  return `${clean[0]}, ${clean[1]}, ${clean[2]} (${moreTemplate.replaceAll('{{n}}', String(rest))})`;
}

export async function sendAmsUnreadDigestEmail({
  to,
  recipientName = '',
  senders = [], // [{ name, count }]
  totalUnread = 1,
  inboxUrl,
  unsubscribeUrl = '',
  lang = 'lu',
  smtpKey
}) {
  const c = AMS_DIGEST_COPY[lang] || AMS_DIGEST_COPY.lu;
  const count = Math.max(1, Number(totalUnread || 1));
  const senderSummary = formatSenderList(
    senders.map((s) => s.name),
    c.and,
    c.more
  );
  const subject = (count === 1 ? c.subjOne : c.subjMany)
    .replaceAll('{{count}}', String(count))
    .replaceAll('{{senders}}', senderSummary);
  const title = (count === 1 ? c.titleOne : c.titleMany).replaceAll('{{count}}', String(count));
  const cleanRecipient = String(recipientName || '').trim();
  const greeting = cleanRecipient ? c.greeting.replaceAll('{{name}}', cleanRecipient) : c.greetingAnon;
  const intro = count === 1 ? c.introOne : c.introMany;

  const rowsHtml = senders
    .map((s) => {
      const n = Math.max(1, Number(s.count || 1));
      const countLabel = n === 1 ? c.msgOne : c.msgMany.replaceAll('{{n}}', String(n));
      return `<tr>
        <td style="padding:10px 14px;border-bottom:1px solid #ece9e0;font-weight:700;font-size:14.5px;color:#111114;">
          ${escapeHtml(s.name)}
        </td>
        <td align="right" style="padding:10px 14px;border-bottom:1px solid #ece9e0;font-family:monospace;font-size:12px;font-weight:700;color:#e01e24;white-space:nowrap;">
          ${escapeHtml(countLabel)}
        </td>
      </tr>`;
    })
    .join('');

  const bodyHtml = `
    <p style="margin:0 0 10px;">${escapeHtml(greeting)}</p>
    <p style="margin:0 0 16px;">${escapeHtml(intro)}</p>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:0 0 16px;background:#faf8f4;border:1px solid #e4e1d8;border-left:3px solid #e01e24;border-radius:8px;overflow:hidden;">
      ${rowsHtml}
    </table>
  `;

  const html = renderEmailShell({
    preheader: subject,
    eyebrow: c.eyebrow,
    title,
    bodyHtml,
    ctaLabel: c.cta,
    ctaUrl: inboxUrl,
    footerNote: c.footer,
    unsubscribeUrl,
    unsubscribeLabel: c.unsubscribe
  });

  const textLines = [
    greeting,
    '',
    intro,
    '',
    ...senders.map((s) => {
      const n = Math.max(1, Number(s.count || 1));
      const countLabel = n === 1 ? c.msgOne : c.msgMany.replaceAll('{{n}}', String(n));
      return `- ${s.name}: ${countLabel}`;
    }),
    '',
    `${c.cta} ${inboxUrl}`,
    '',
    c.footer
  ];
  if (unsubscribeUrl) {
    textLines.push(`${c.unsubscribe}: ${unsubscribeUrl}`);
  }

  const mailOptions = {
    from: FROM_HEADER,
    to,
    subject,
    text: textLines.join('\n'),
    html
  };
  if (unsubscribeUrl) {
    mailOptions.headers = {
      'List-Unsubscribe': `<${unsubscribeUrl}>`,
      'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click'
    };
  }

  const transporter = createTransporter(smtpKey);
  await transporter.sendMail(mailOptions);
}
