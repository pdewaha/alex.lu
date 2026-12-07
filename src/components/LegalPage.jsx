import React from 'react';
import { ArrowLeft, Shield, AlertTriangle, Camera, Lock, Mail, Scale } from 'lucide-react';
import { useI18n, LanguageSwitcher } from '../i18n.jsx';
import { AlexLogo } from './AlexLogo.jsx';

const LEGAL_COPY = {
  lu: {
    date: 'Stand: November 2026',
    title: 'Benotzungsbedéngungen, Disclaimer & Dateschutz (GDPR)',
    leadIntro: 'Dëse Projet gouf vun den originelle Grënner vun alex.lu an zap.lu — Patric de Waha an Alex Scheeck — erëm zum Liewen erwächt.',
    leadRest: 'Et handelt sech ëm e privat, onofhängegt an net-kommerziellt Nostalgie- a Community-Experiment fir d’Lëtzebuerger Sozialliewen. Mat der Umellung oder Notzung vun alex.lu akzeptéiers du all Konditiounen an Haftungsausschlëss hei ënnen.',
    s1Title: '1. Privat Experiment · Keen SLA · Notzung op eegene Risiko',
    s1: [
      ['Net-kommerziell Privatinitiativ:', 'Dës Plattform ass e privat Hobby- an Experimentalprojet. Si ass keng kommerziell Entreprise a kee garantéierte Service.'],
      ['„As-Is“ & „As-Available“ — Keng Garantien:', 'Am maximalen gesetzlech erlaabten Ëmfang zu Lëtzebuerg an an der EU gëtt de Site ouni iergendeng Garantie (Disponibilitéit, Richtegkeet, Sécherheet oder Kontinuitéit) zur Verfügung gestallt.'],
      ['Keen SLA, kee Backup:', 'Et gëtt kee Service Level Agreement (SLA) a keng Flicht fir Support, Backup oder Weiderféierung. De Site oder eenzel Funktiounen kënnen zu all Moment ouni Ukënnegung geännert, zréckgesat oder ofgeschalt ginn.']
    ],
    s2Title: '2. Haftungsausschluss & Fräistellung (Indemnification)',
    s2: [
      ['Maximalen Haftungsausschluss:', 'Am maximalen gesetzlech erlaabte Kader iwwerhuelen de Patric de Waha, den Alex Scheeck an all fräiwëlleg Mataarbechter keng Haftung fir direkt oder indirekt Schied, Dateverloscht oder Streidereien tëscht Benotzer. Well de Service gratis a privat ass, ass all Haftung op 0 € limitéiert (ausser wéinst gesetzlech net ausschleissbare Flichten).'],
      ['Passiven techneschen Host (EU Safe Harbor):', 'Fir all eropgeluede Fotoen, Kommentaren, Profiler, Shoutbox-Bäiträg an AMS-Norichten handele mir reng als passiven techneschen Host ouni virausgehend Kontrollflicht.'],
      ['Fräistellung duerch de Benotzer:', 'Du stells d’Bedreiwer vollstänneg fräi vun all Uspréch vun Drëtten (Bildrechter / droit à l’image, Urheberrecht, Verleumdung oder Strofen), déi duerch deng eropgelueden Inhalter entstinn.']
    ],
    s3Title: '3. Benotzungsregelen & Drëtt-Ubidder Events',
    s3: [
      ['Mindestalter (18+):', 'Du muss op d’mannst 18 Joer al sinn fir dech anzeschreiwen, en Account unzeleeën oder Fotoen eropzelueden.'],
      ['Verantwortung fir Inhalter:', 'Du bass eleng verantwortlech fir all Fotoen an Texter déi s du eroplueds, an du garantéiers datt s du d’Rechter dofir hues.'],
      ['Verbueden Inhalter:', 'Illegal Inhalter, Belästegung, Haassried, net-konsensuell Biller, Spam oder Scraping sinn strikt verbueden a féieren zu direkter Läschung oder Spär.'],
      ['Agenda & Venues:', 'Event-Daten a Flyer ginn automatesch aus ëffentleche Quellen gesammelt — keng Garantie op Richtegkeet oder Entrée; check ëmmer direkt beim Veranstalter.']
    ],
    s4Title: '4. Bildrechter (Droit à l’image) & Direkt Läschung',
    s4: [
      ['Automateschen EXIF/GPS-Strip:', 'All eropgeluede Fotoen a Profilbiller ginn am Browser nei kodéiert fir EXIF- an GPS-Koordinaten ze läschen.'],
      ['1-Klick „Eraushuelen“:', 'Op all Foto gëtt et e Knäppchen „Eraushuelen“ fir se direkt ze verstoppen. Och Net-Memberen kënnen zu all Moment per Email d’Läschung ufroen.']
    ],
    s5Title: '5. Dateschutz (GDPR) & Automatesch Account-Läschung',
    s5: [
      ['Gespeichert Donnéeën:', 'Waardelëscht: Email, Virbereedungs-Profil (Numm, Geschlecht, Alter, Single, optional Foto), Zoustëmmung an Invitatiounscode (privat gespäichert). Member-Account: Email (fir Magic Link Login, privat), ëffentlech Profilfelder, Fotoen, Kommentaren, AMS an Online-Status.'],
      ['EU-Hosting & Cookieless Analytics (Umami):', 'All Donnéeën ginn op Google Firebase (EU: europe-west1, Belsch) gehost. Fir anonym Statistiken (Säitenopriff & Waardelëscht-Umellungen) benotze mir Umami Cloud (umami.is) — ouni Cookies, ouni Tracking iwwer aner Siten an ouni perséinlech Daten (Art. 6(1)(f) GDPR). Keng Werbe-Tracker, kee Verkaf vun Donnéeën.'],
      ['Automatesch Account-Läschung:', 'Jiddwer Member kann säi kompletten Account an all seng Donnéeën zu all Moment mat engem Klick ënner Astellungen → Account permanent läschen ouni manuell Ufro läschen.'],
      ['Deng GDPR-Rechter:', 'Du hues d’Recht op Auskonft, Berichteigung, Läschung a Widderruff, souwéi d’Recht op Plainte bei der CNPD (cnpd.public.lu).']
    ],
    s6Title: '6. Kontakt, Salvatoresch Klausel & Geriichtsstand',
    s6Contact: 'Fir GDPR-Ufroen, Copyright oder Foto-Läschungen:',
    s6Law: 'Et gëllt eleng Lëtzebuerger Recht; elengege Geriichtsstand ass Lëtzebuerg-Stad. Sollt eng Klausel ongülteg sinn, bleiwen all aner Klauselen voll a Kraaft.',
    backFull: 'Zréck op alex.lu'
  },

  fr: {
    date: 'Mise à jour : novembre 2026',
    title: 'Conditions d’utilisation, Disclaimer & Confidentialité (RGPD)',
    leadIntro: 'Ce projet a été relancé par les créateurs originaux d’alex.lu et de zap.lu — Patric de Waha et Alex Scheeck.',
    leadRest: 'Il s’agit d’une initiative privée, indépendante et non commerciale, menée à titre expérimental et nostalgique autour de la vie sociale au Luxembourg. En rejoignant la liste d’attente ou en utilisant alex.lu, vous acceptez l’ensemble des conditions et clauses ci-dessous.',
    s1Title: '1. Expérience privée · Sans SLA · Utilisation à vos risques',
    s1: [
      ['Initiative privée non commerciale :', 'Cette plateforme est un projet expérimental privé et bénévole. Il ne s’agit ni d’une entreprise commerciale ni d’un service garanti.'],
      ['« En l’état » et sans garantie :', 'Dans toute la mesure permise par le droit luxembourgeois et européen, le site est fourni strictement « tel quel » et « selon disponibilité », sans aucune garantie de disponibilité, d’exactitude, de sécurité ou de pérennité.'],
      ['Aucun SLA ni sauvegarde garantie :', 'Aucun Service Level Agreement (SLA) n’est offert. Le site, ses fonctionnalités ou les comptes peuvent être modifiés, réinitialisés ou fermés à tout moment sans préavis ni indemnité.']
    ],
    s2Title: '2. Limitation de responsabilité & Indemnisation',
    s2: [
      ['Exclusion maximale de responsabilité :', 'Dans les limites maximales autorisées par la loi luxembourgeoise et européenne, Patric de Waha, Alex Scheeck et tout contributeur bénévole déclinent toute responsabilité pour tout dommage direct, indirect, perte de données ou litige entre utilisateurs. Le service étant gratuit et privé, la responsabilité totale est plafonnée à 0 €.'],
      ['Hébergeur technique passif (EU Safe Harbor) :', 'Pour tous les contenus publiés par les utilisateurs (photos, commentaires, profils, shoutbox, AMS), les opérateurs agissent uniquement comme hébergeur technique passif sans obligation générale de surveillance préalable.'],
      ['Indemnisation par l’utilisateur :', 'Vous vous engagez à garantir et indemniser les opérateurs contre toute réclamation de tiers (droit à l’image, droits d’auteur, diffamation ou amende) liée aux contenus que vous publiez.']
    ],
    s3Title: '3. Règles d’utilisation & Événements tiers',
    s3: [
      ['Âge minimum (18+) :', 'Vous devez avoir au moins 18 ans pour vous inscrire, créer un compte ou publier des photos.'],
      ['Responsabilité des contenus :', 'Vous êtes seul responsable des photos et textes publiés et garantissez disposer de tous les droits nécessaires.'],
      ['Contenus interdits :', 'Contenus illégaux, harcèlement, discours haineux, images intimes non consenties, spam ou scraping sont strictement interdits et entraînent une suppression immédiate.'],
      ['Agenda & lieux :', 'Les événements et flyers sont agrégés automatiquement à titre informatif uniquement ; vérifiez toujours directement auprès de l’organisateur.']
    ],
    s4Title: '4. Droit à l’image & Retrait immédiat',
    s4: [
      ['Suppression automatique EXIF/GPS :', 'Toutes les photos et avatars sont ré-encodés côté navigateur avant envoi afin de supprimer les métadonnées EXIF et coordonnées GPS.'],
      ['Retrait en 1 clic (« Retirer ») :', 'Chaque photo dispose d’un bouton de retrait immédiat. Toute personne (même non-membre) peut également demander une suppression définitive par e-mail.']
    ],
    s5Title: '5. Confidentialité (RGPD) & Suppression automatique du compte',
    s5: [
      ['Données traitées :', 'Liste d’attente : e-mail, profil préparatoire (nom, genre, âge, statut célibataire, photo optionnelle), horodatage d’acceptation et code de parrainage (stockage privé). Compte membre : e-mail (connexion par lien magique, privé), profil public, photos, commentaires, AMS et présence en ligne.'],
      ['Hébergement UE & Analytics sans cookies (Umami) :', 'Les données sont hébergées sur Google Firebase (UE : europe-west1, Belgique). Pour les statistiques agrégées (pages vues et inscriptions), nous utilisons Umami Cloud (umami.is), une solution respectueuse de la vie privée sans cookies ni suivi inter-sites (art. 6(1)(f) RGPD). Aucun traceur publicitaire, aucune revente de données.'],
      ['Suppression automatique du compte :', 'Chaque membre peut supprimer définitivement son compte et toutes ses données en un clic dans Paramètres → Supprimer définitivement le compte, sans intervention manuelle.'],
      ['Vos droits RGPD :', 'Vous disposez des droits d’accès, de rectification, d’effacement et de retrait du consentement, ainsi que du droit d’introduire une réclamation auprès de la CNPD (cnpd.public.lu).']
    ],
    s6Title: '6. Contact, Divisibilité & Droit applicable',
    s6Contact: 'Pour toute demande RGPD, droit d’auteur ou retrait de photo :',
    s6Law: 'Si une clause s’avérait invalide, les autres restent pleinement applicables. Ces conditions sont régies exclusivement par le droit luxembourgeois (tribunaux de Luxembourg-Ville).',
    backFull: 'Retour sur alex.lu'
  },

  de: {
    date: 'Stand: November 2026',
    title: 'Nutzungsbedingungen, Disclaimer & Datenschutz (DSGVO)',
    leadIntro: 'Dieses Projekt wurde von den ursprünglichen Gründern von alex.lu und zap.lu — Patric de Waha und Alex Scheeck — wiederbelebt.',
    leadRest: 'Es handelt sich um ein privates, unabhängiges und nicht-kommerzielles Nostalgie- und Community-Experiment für das Luxemburger Sozialleben. Mit der Eintragung auf der Warteliste oder der Nutzung von alex.lu akzeptierst du alle folgenden Bedingungen und Haftungsausschlüsse.',
    s1Title: '1. Privates Experiment · Kein SLA · Nutzung auf eigenes Risiko',
    s1: [
      ['Private Hobby-Initiative:', 'Diese Plattform wird privat und unentgeltlich als Experiment betrieben. Sie ist kein kommerzieller Dienst und kein garantiertes Angebot.'],
      ['„As-Is“ & „As-Available“ — Keine Gewährleistung:', 'Soweit nach Luxemburger und EU-Recht maximal zulässig, wird die Website ohne jede Garantie hinsichtlich Verfügbarkeit, Richtigkeit, Sicherheit oder Fortbestand bereitgestellt.'],
      ['Kein SLA, keine Datensicherung:', 'Es besteht kein Service Level Agreement (SLA) und kein Anspruch auf Support, Backups oder Weiterbetrieb. Inhalte, Funktionen oder Accounts können jederzeit ohne Vorankündigung geändert, zurückgesetzt oder beendet werden.']
    ],
    s2Title: '2. Haftungsausschluss & Freistellung (Indemnification)',
    s2: [
      ['Maximaler Haftungsausschluss:', 'Im gesetzlich maximal zulässigen Rahmen schließen Patric de Waha, Alex Scheeck und freiwillige Helfer jede Haftung für direkte oder indirekte Schäden, Datenverlust oder Streitigkeiten zwischen Nutzern aus. Da der Dienst kostenlos und privat ist, ist die Gesamthaftung auf 0 € begrenzt (ausgenommen gesetzlich zwingende Haftung).'],
      ['Passiver technischer Host (EU Safe Harbor):', 'Für nutzergenerierte Inhalte (Fotos, Kommentare, Profile, Shoutbox, AMS) agieren die Betreiber ausschließlich als passiver technischer Host ohne allgemeine Vorabprüfungspflicht.'],
      ['Freistellung durch den Nutzer:', 'Du verpflichtest dich, die Betreiber von sämtlichen Ansprüchen Dritter (Recht am eigenen Bild, Urheberrecht, Rufschädigung oder Bußgelder) freizustellen, die aus deinen hochgeladenen Inhalten entstehen.']
    ],
    s3Title: '3. Nutzungsregeln & Drittanbieter-Events',
    s3: [
      ['Mindestalter (18+):', 'Du musst mindestens 18 Jahre alt sein, um dich anzumelden, ein Konto zu erstellen oder Inhalte hochzuladen.'],
      ['Verantwortung für Inhalte:', 'Du bist allein verantwortlich für alle hochgeladenen Fotos und Texte und sicherst zu, über die nötigen Rechte zu verfügen.'],
      ['Verbotene Inhalte:', 'Illegale Inhalte, Belästigung, Hassrede, nicht einvernehmliche intime Bilder, Spam oder Scraping sind streng verboten und führen zur sofortigen Löschung oder Sperrung.'],
      ['Agenda & Locations:', 'Eventdaten und Flyer stammen automatisch aus öffentlichen Quellen ohne Gewähr — prüfe Details immer direkt beim Veranstalter.']
    ],
    s4Title: '4. Recht am eigenen Bild & Sofortige Entfernung',
    s4: [
      ['Automatisches EXIF/GPS-Stripping:', 'Alle hochgeladenen Fotos und Profilbilder werden vor dem Upload im Browser neu kodiert, sodass EXIF- und GPS-Daten automatisch entfernt werden.'],
      ['1-Klick-Entfernung („Entfernen“):', 'Jedes Foto bietet einen direkten Entfernen-Button für Mitglieder. Auch Nicht-Mitglieder können jederzeit per E-Mail die sofortige Löschung verlangen.']
    ],
    s5Title: '5. Datenschutz (DSGVO) & Automatische Kontolöschung',
    s5: [
      ['Verarbeitete Daten:', 'Warteliste: E-Mail, vorbereitete Profildaten (Name, Geschlecht, Alter, Single-Status, optionales Bild), Zustimmung und Empfehlungscode (privat gespeichert). Mitgliedskonto: E-Mail (Magic-Link-Login, privat), öffentliche Profilfelder, Fotos, Kommentare, AMS und Online-Status.'],
      ['EU-Hosting & Cookiefreie Analyse (Umami):', 'Alle Daten liegen auf Google Firebase (EU-Region: europe-west1, Belgien). Für anonyme Nutzungsstatistiken (Seitenaufrufe & Wartelisten-Anmeldungen) nutzen wir Umami Cloud (umami.is) — komplett ohne Cookies, ohne Cross-Site-Tracking und ohne personenbezogene Profile (Art. 6 Abs. 1 lit. f DSGVO). Keine Werbe-Tracker, kein Datenverkauf.'],
      ['Selbstständige Kontolöschung:', 'Angemeldete Nutzer können ihr gesamtes Konto samt allen Daten jederzeit mit einem Klick unter Einstellungen → Account dauerhaft löschen vollständig automatisch löschen.'],
      ['Deine DSGVO-Rechte:', 'Du hast das Recht auf Auskunft, Berichtigung, Löschung und Widerruf sowie ein Beschwerderecht bei der Luxemburger Datenschutzbehörde CNPD (cnpd.public.lu).']
    ],
    s6Title: '6. Kontakt, Salvatorische Klausel & Gerichtsstand',
    s6Contact: 'Für DSGVO-Anfragen, Urheberrecht oder Foto-Entfernungen:',
    s6Law: 'Sollte eine Bestimmung unwirksam sein, bleiben die übrigen unberührt. Es gilt ausschließlich Luxemburger Recht; ausschließlicher Gerichtsstand ist Luxemburg-Stadt.',
    backFull: 'Zurück zu alex.lu'
  },

  en: {
    date: 'Updated: November 2026',
    title: 'Terms of Use, Disclaimer & Privacy (GDPR)',
    leadIntro: 'This project has been revived by the original creators of alex.lu and zap.lu — Patric de Waha and Alex Scheeck.',
    leadRest: 'It is operated strictly as an independent, private, non-commercial nostalgia & community experiment for Luxembourg’s social life. By joining the waiting list, accessing, or using alex.lu, you expressly agree to all terms, disclaimers, and waivers below.',
    s1Title: '1. Private Experiment · No SLA · Use Strictly at Your Own Risk',
    s1: [
      ['Non-Commercial Hobby Initiative:', 'This platform is a private, unpaid, experimental initiative. It is not a commercial service, company, media publisher, or guaranteed utility.'],
      ['“As-Is” & “As-Available” — Zero Warranties:', 'To the maximum extent permitted by applicable Luxembourg and EU law, the platform is provided strictly “as is” and “as available”, without warranties of any kind (uptime, availability, accuracy, security, or non-infringement).'],
      ['No SLA, No Support, No Backup Guarantee:', 'There is no Service Level Agreement (SLA) and no obligation of support, backups, or continued operation. The operators may modify, wipe, reset, suspend, or permanently discontinue the experiment at any time without notice or liability.']
    ],
    s2Title: '2. Limitation of Liability, Waiver & Indemnification',
    s2: [
      ['Maximum Liability Waiver:', 'To the fullest extent permitted by Luxembourg and EU law (excluding only liability that cannot legally be excluded), Patric de Waha, Alex Scheeck, and any voluntary contributors disclaim all liability for direct, indirect, incidental, reputational, or consequential damages or data loss. As a free private experiment, aggregate liability is capped at €0.'],
      ['Passive Technical Host (EU Safe Harbor):', 'For all user-uploaded photos, comments, profiles, shoutbox posts, guestbooks, and AMS messages, the operators act solely as a passive technical hosting provider with no general duty to pre-monitor submissions.'],
      ['Full User Indemnification:', 'You agree to defend, indemnify, and hold harmless the operators from any third-party claims, image-rights (droit à l’image) disputes, copyright claims, defamation claims, legal fees, or fines arising from content you upload or transmit.']
    ],
    s3Title: '3. Terms of Use, User Content & Third-Party Events',
    s3: [
      ['Age Requirement (18+):', 'You must be at least 18 years old to join the waiting list, register an account, or upload content.'],
      ['Your Responsibility & License:', 'You remain solely responsible for content you submit and grant a revocable, royalty-free license to host and display it solely to operate this experiment. You warrant you hold all necessary rights for uploaded photos.'],
      ['Prohibited Conduct:', 'Illegal material, non-consensual or intimate imagery, harassment, hate speech, impersonation, spam, or scraping are strictly prohibited and result in immediate removal or termination.'],
      ['External Agenda & Venues:', 'Event listings and flyers are aggregated automatically from public sources for convenience only — always verify directly with the venue or organizer.']
    ],
    s4Title: '4. Image Rights (Droit à l’image) & Instant Takedown',
    s4: [
      ['Automatic EXIF/GPS Stripping:', 'All uploaded event photos and profile pictures are re-encoded client-side before upload to strip EXIF camera metadata and GPS coordinates.'],
      ['1-Click Takedown (“Remove”):', 'Every photo includes a direct Remove button for signed-in members. Non-members may also request permanent removal anytime via email.']
    ],
    s5Title: '5. Privacy Notice (GDPR) & Automated Self-Service Deletion',
    s5: [
      ['Data Processed:', 'Waiting List: email, pre-registration profile fields (name, gender, age, single status, optional avatar), consent timestamp, and referral code (stored privately). Member Accounts: email (passwordless Magic Link auth, private), public profile fields, photos, comments, AMS, and live presence.'],
      ['EU Hosting & Cookieless Analytics (Umami):', 'Data is hosted on Google Firebase (EU region: europe-west1, Belgium). For basic aggregate analytics (page views and anonymous events like waitlist signups & shares), we use Umami Cloud (umami.is), a privacy-focused, cookieless tool that collects no personal data and sets no tracking cookies (Art. 6(1)(f) GDPR). Zero ad trackers, never sold.'],
      ['Instant Automated Account Deletion:', 'Signed-in members can permanently delete their entire account and associated data at any time in one click under Settings → Permanently Delete Account — no manual request required.'],
      ['GDPR Rights:', 'You retain your rights of access, rectification, erasure, portability, withdrawal of consent, and the right to lodge a complaint with Luxembourg’s CNPD (cnpd.public.lu).']
    ],
    s6Title: '6. Contact, Severability & Governing Law',
    s6Contact: 'For GDPR inquiries, copyright notices, or non-member photo takedowns:',
    s6Law: 'If any provision is found unenforceable under mandatory law, remaining provisions remain in full force. Governed exclusively by the laws of the Grand Duchy of Luxembourg (exclusive jurisdiction: courts of Luxembourg City).',
    backFull: 'Back to alex.lu'
  }
};

export function LegalPage({ onBack }) {
  const { lang, t } = useI18n();
  const c = LEGAL_COPY[lang] || LEGAL_COPY.lu;

  return (
    <div className="ax-legal-page">
      <header className="ax-splash-topbar">
        <div className="ax-splash-brand" onClick={onBack} style={{ cursor: 'pointer' }}>
          <AlexLogo showMeta={false} />
        </div>
        <div className="ax-splash-top-actions">
          <LanguageSwitcher compact />
          <button type="button" className="ax-btn ax-btn-outline ax-btn-sm" onClick={onBack}>
            <ArrowLeft size={13} /> {t('common.back')}
          </button>
        </div>
      </header>

      <main className="ax-legal-container">
        <div className="ax-legal-card">
          <div className="ax-splash-meta-row mono" style={{ marginBottom: 10 }}>
            <span className="ax-splash-eyebrow">www.alex.lu · LEGAL, DISCLAIMER &amp; GDPR</span>
            <span style={{ color: 'var(--ink-muted)' }}>{c.date}</span>
          </div>

          <h1 className="ax-legal-title">{c.title}</h1>
          <p className="ax-legal-lead">
            <strong>{c.leadIntro}</strong> {c.leadRest}
          </p>

          <section className="ax-legal-section">
            <h2><AlertTriangle size={16} color="var(--crimson)" /> {c.s1Title}</h2>
            <ul>
              {c.s1.map(([b, txt], i) => (
                <li key={i}><strong>{b}</strong> {txt}</li>
              ))}
            </ul>
          </section>

          <section className="ax-legal-section">
            <h2><Scale size={16} color="var(--ink)" /> {c.s2Title}</h2>
            <ul>
              {c.s2.map(([b, txt], i) => (
                <li key={i}><strong>{b}</strong> {txt}</li>
              ))}
            </ul>
          </section>

          <section className="ax-legal-section">
            <h2><Shield size={16} color="var(--ink)" /> {c.s3Title}</h2>
            <ul>
              {c.s3.map(([b, txt], i) => (
                <li key={i}><strong>{b}</strong> {txt}</li>
              ))}
            </ul>
          </section>

          <section className="ax-legal-section">
            <h2><Camera size={16} color="var(--crimson)" /> {c.s4Title}</h2>
            <ul>
              {c.s4.map(([b, txt], i) => (
                <li key={i}><strong>{b}</strong> {txt}</li>
              ))}
            </ul>
          </section>

          <section className="ax-legal-section">
            <h2><Lock size={16} color="var(--ink)" /> {c.s5Title}</h2>
            <ul>
              {c.s5.map(([b, txt], i) => (
                <li key={i}><strong>{b}</strong> {txt}</li>
              ))}
            </ul>
          </section>

          <section className="ax-legal-section" style={{ borderBottom: 'none', paddingBottom: 0 }}>
            <h2><Mail size={16} color="var(--ink)" /> {c.s6Title}</h2>
            <p style={{ margin: '0 0 8px' }}>
              {c.s6Contact} <a href="mailto:contact@alex.lu">contact@alex.lu</a>
            </p>
            <p style={{ margin: 0, fontSize: 12.5, color: 'var(--ink-muted)' }}>{c.s6Law}</p>
          </section>

          <div style={{ marginTop: 22, paddingTop: 14, borderTop: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <span className="mono" style={{ fontSize: 10.5, color: 'var(--ink-muted)' }}>
              www.alex.lu · Patric de Waha &amp; Alex Scheeck · Luxembourg
            </span>
            <button type="button" className="ax-btn ax-btn-dark ax-btn-sm" onClick={onBack}>
              <ArrowLeft size={13} /> {c.backFull}
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
