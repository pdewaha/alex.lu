/**
 * Official Firebase Admin Seeder for alex-lu-dev
 *
 * Seeds Firestore (users, usernames, locations, events, pictures, agenda,
 * friendships, guestbook, props, counters/global) and RTDB (shoutbox).
 *
 * Usage:
 *   1. Download a Service Account key from Firebase Console -> Project Settings -> Service Accounts
 *   2. Run:
 *      $env:GOOGLE_APPLICATION_CREDENTIALS="path\to\alex-lu-dev-service-account.json"
 *      node scripts/seed-firebase.mjs
 */
import { initializeApp, applicationDefault } from 'firebase-admin/app';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import { getDatabase } from 'firebase-admin/database';

initializeApp({
  credential: applicationDefault(),
  projectId: 'alex-lu-dev',
  databaseURL: 'https://alex-lu-dev-default-rtdb.europe-west1.firebasedatabase.app'
});

const db = getFirestore();
const rtdb = getDatabase();

function dayKey(offsetDays = 0) {
  return new Date(Date.now() + offsetDays * 86_400_000).toISOString().slice(0, 10);
}
function tsOffset(offsetDays = 0, hour = 22) {
  const d = new Date(Date.now() + offsetDays * 86_400_000);
  d.setHours(hour, 0, 0, 0);
  return Timestamp.fromDate(d);
}

async function seed() {
  console.log('Seeding alex-lu-dev Firestore + RTDB...');
  const now = Timestamp.now();

  const users = [
    {
      uid: 'seed_patric', username: 'patric', displayName: 'Patric', gender: 'm', age: 25,
      homeTown: 'Stadt', profession: 'Webentwickler & Grënner',
      bio: 'Grënner vun alex.lu (2000). Back to the roots: Nuetsliewen, Partyfotoen, Singles an de Live Forum.',
      avatarUrl: '/assets/avatars/avatar-1.jpg', isSingle: false,
      partnerPref: { gender: '-', ageRange: '', intention: '', looklike: '' },
      views3d: 66, views7d: 169, views14d: 201, viewsTotal: 2480, propsCount: 142,
      goingEventIds: ['ag_melusina'], goingThisWeekend: true,
      nextEvent: { id: 'ag_melusina', title: 'Back to 2000: Alex.lu Reunion', where: 'Melusina, Clausen', dateKey: dayKey(2) }
    },
    {
      uid: 'seed_charel', username: 'charel_dj', displayName: 'Charel', gender: 'm', age: 23,
      homeTown: 'Esch', profession: 'Resident DJ & Student',
      bio: 'Electro, House an Drum&Bass zu Lëtzebuerg. All Freiden an der Stad oder zu Esch um Pult.',
      avatarUrl: '/assets/avatars/avatar-3.jpg', isSingle: true,
      partnerPref: { gender: 'f', ageRange: '19-26', intention: 'Flirt & Erausgoen', looklike: 'Soll gär danzen, Humor hun an keng Angscht virun lauter Musik bis 05:00 moies.' },
      views3d: 65, views7d: 116, views14d: 136, viewsTotal: 1520, propsCount: 89,
      goingEventIds: ['ag_melusina', 'ag_kufa'], goingThisWeekend: true,
      nextEvent: { id: 'ag_melusina', title: 'Back to 2000: Alex.lu Reunion', where: 'Melusina, Clausen', dateKey: dayKey(2) }
    },
    {
      uid: 'seed_lynn', username: 'lynn_lu', displayName: 'Lynn', gender: 'f', age: 21,
      homeTown: 'Belair', profession: 'Kommunikatioun Uni.lu',
      bio: 'Gär mat menge Frenn an de Rives de Clausen, am Atelier an all Sonnden op der Sich no de beschten Fotoen ;)',
      avatarUrl: '/assets/avatars/avatar-2.jpg', isSingle: true,
      partnerPref: { gender: 'm', ageRange: '21-28', intention: 'Nei Leit kennen leieren', looklike: 'Sympathesch, spontan an gär op Concerten am Atelier.' },
      views3d: 109, views7d: 206, views14d: 238, viewsTotal: 3190, propsCount: 164,
      goingEventIds: ['ag_melusina', 'ag_atelier'], goingThisWeekend: true,
      nextEvent: { id: 'ag_melusina', title: 'Back to 2000: Alex.lu Reunion', where: 'Melusina, Clausen', dateKey: dayKey(2) }
    },
    {
      uid: 'seed_pit', username: 'pit_lu', displayName: 'Pit', gender: 'm', age: 24,
      homeTown: 'Iechternach', profession: 'Fotografie & Musik',
      bio: 'Emmer mat der Kamera oder dem Handy ënnerwee. Lued är Fotoen direkt an den Event-Album erop!',
      avatarUrl: '/assets/avatars/avatar-5.jpg', isSingle: false,
      partnerPref: { gender: '-', ageRange: '', intention: '', looklike: '' },
      views3d: 41, views7d: 114, views14d: 136, viewsTotal: 1890, propsCount: 118,
      goingEventIds: ['ag_kufa'], goingThisWeekend: true,
      nextEvent: { id: 'ag_kufa', title: 'Minett Electro Clash', where: 'Kulturfabrik, Esch', dateKey: dayKey(3) }
    },
    {
      uid: 'seed_sarah', username: 'sarah_m', displayName: 'Sarah', gender: 'f', age: 20,
      homeTown: 'Reimech', profession: 'Architektur Studentin',
      bio: 'Cocktail-Fan, Reimech am Summer, Clausen am Wanter. Schreiwt mir an d\'Guestbook!',
      avatarUrl: '/assets/avatars/avatar-4.jpg', isSingle: true,
      partnerPref: { gender: 'm', ageRange: '20-26', intention: 'Bezeihung / Flirt', looklike: 'Eierlech, lëschteg an gär ënnerwee.' },
      views3d: 90, views7d: 150, views14d: 167, viewsTotal: 2105, propsCount: 97,
      goingEventIds: ['ag_melusina', 'ag_atelier'], goingThisWeekend: true,
      nextEvent: { id: 'ag_melusina', title: 'Back to 2000: Alex.lu Reunion', where: 'Melusina, Clausen', dateKey: dayKey(2) }
    },
    {
      uid: 'seed_claire', username: 'claire_x', displayName: 'Claire', gender: 'f', age: 22,
      homeTown: 'Diddeleng', profession: 'Grafikdesign',
      bio: 'Indie, Electro, Kufa Esch an alles wat bis moies fréi dauert. Gesinn eis um Dancefloor!',
      avatarUrl: '/assets/avatars/avatar-6.jpg', isSingle: true,
      partnerPref: { gender: 'm', ageRange: '21-29', intention: 'Erausgoen & Méi', looklike: 'Kreativ, coolen Museksgeschmaach an entspaant.' },
      views3d: 77, views7d: 148, views14d: 190, viewsTotal: 2640, propsCount: 131,
      goingEventIds: ['ag_kufa', 'ag_atelier'], goingThisWeekend: true,
      nextEvent: { id: 'ag_kufa', title: 'Minett Electro Clash', where: 'Kulturfabrik, Esch', dateKey: dayKey(3) }
    }
  ];

  for (const u of users) {
    await db.collection('users').doc(u.uid).set({
      ...u,
      usernameLower: u.username.toLowerCase(),
      lastSeenAt: now,
      createdAt: now
    });
    await db.collection('usernames').doc(u.username.toLowerCase()).set({ uid: u.uid, createdAt: now });
  }

  const locations = [
    { id: 'loc_melusina', categoryId: 1, name: 'Melusina', address: '145 Rue de la Tour Jacob, Clausen' },
    { id: 'loc_atelier', categoryId: 1, name: 'Den Atelier', address: '54 Rue de Hollerich, Stadt' },
    { id: 'loc_clausen', categoryId: 2, name: 'Rives de Clausen', address: 'Clausen, Lëtzebuerg' },
    { id: 'loc_kufa', categoryId: 1, name: 'Kulturfabrik (Kufa)', address: '116 Rue de Luxembourg, Esch-Uelzecht' },
    { id: 'loc_iechternach', categoryId: 3, name: 'Hierscht / Summer Bal', address: 'Iechternach' },
    { id: 'loc_stausei', categoryId: 4, name: 'Stausei Open Air', address: 'Lultzhausen, Stausei' },
    { id: 'loc_rockhal', categoryId: 1, name: 'Rockhal', address: '5 Avenue du Rock\'n\'Roll, Esch-Belval' }
  ];
  for (const l of locations) {
    await db.collection('locations').doc(l.id).set({ ...l, nameLower: l.name.toLowerCase() });
  }

  const events = [
    { id: 'ev_melusina', locationId: 'loc_melusina', locationName: 'Melusina', categoryId: 1, name: 'Electro Fever', title: 'Electro Fever @ Melusina', offset: -5, thumbUrl: '/assets/events/club-melusina.jpg', pictureCount: 3, contributors: [{ uid: 'seed_pit', username: 'pit_lu', avatarUrl: '/assets/avatars/avatar-5.jpg' }, { uid: 'seed_lynn', username: 'lynn_lu', avatarUrl: '/assets/avatars/avatar-2.jpg' }] },
    { id: 'ev_atelier', locationId: 'loc_atelier', locationName: 'Den Atelier', categoryId: 1, name: '2000s Indie & Rock', title: '2000s Indie & Electro Night @ Den Atelier', offset: -6, thumbUrl: '/assets/events/atelier-live.jpg', pictureCount: 2, contributors: [{ uid: 'seed_lynn', username: 'lynn_lu', avatarUrl: '/assets/avatars/avatar-2.jpg' }] },
    { id: 'ev_clausen', locationId: 'loc_clausen', locationName: 'Rives de Clausen', categoryId: 2, name: 'Friday Afterwork', title: 'Friday Night Shots @ Rives de Clausen', offset: -11, thumbUrl: '/assets/events/pub-clausen.jpg', pictureCount: 1, contributors: [{ uid: 'seed_charel', username: 'charel_dj', avatarUrl: '/assets/avatars/avatar-3.jpg' }] },
    { id: 'ev_kufa', locationId: 'loc_kufa', locationName: 'Kulturfabrik (Kufa)', categoryId: 1, name: 'Minett Bass Night', title: 'Drum & Bass Underground @ Kufa Esch', offset: -12, thumbUrl: '/assets/events/kufa-esch.jpg', pictureCount: 1, contributors: [{ uid: 'seed_claire', username: 'claire_x', avatarUrl: '/assets/avatars/avatar-6.jpg' }] },
    { id: 'ev_bal', locationId: 'loc_iechternach', locationName: 'Hierscht / Summer Bal', categoryId: 3, name: 'Hierscht Bal', title: 'Grousse Hierscht Bal zu Iechternach', offset: -18, thumbUrl: '/assets/events/summer-bal.jpg', pictureCount: 1, contributors: [{ uid: 'seed_pit', username: 'pit_lu', avatarUrl: '/assets/avatars/avatar-5.jpg' }] },
    { id: 'ev_stausei', locationId: 'loc_stausei', locationName: 'Stausei Open Air', categoryId: 4, name: 'Lakefront Sunset', title: 'Stausei Sunset Sessions Open Air', offset: -25, thumbUrl: '/assets/events/mosel-openair.jpg', pictureCount: 1, contributors: [{ uid: 'seed_charel', username: 'charel_dj', avatarUrl: '/assets/avatars/avatar-3.jpg' }] }
  ];
  for (const e of events) {
    await db.collection('events').doc(e.id).set({
      name: e.name,
      title: e.title,
      locationId: e.locationId,
      locationName: e.locationName,
      categoryId: e.categoryId,
      eventDate: tsOffset(e.offset),
      dateKey: dayKey(e.offset),
      thumbUrl: e.thumbUrl,
      pictureCount: e.pictureCount,
      contributorCount: e.contributors.length,
      contributors: e.contributors,
      creatorUid: 'seed_patric',
      viewsTotal: 1200,
      sourceUrl: '',
      sourceName: 'alex.lu',
      createdAt: tsOffset(e.offset)
    });
  }

  const pictures = [
    { id: 'pic_1', seq: 1, eventId: 'ev_melusina', eventName: 'Electro Fever', locationName: 'Melusina', categoryId: 1, offset: -5, uploaderUid: 'seed_pit', uploaderName: 'pit_lu', uploaderAvatar: '/assets/avatars/avatar-5.jpg', imgUrl: '/assets/events/club-melusina.jpg', caption: 'Voll Haus am Melusina ëm 02:15! Wat eng Stëmmung!', takenTime: '02:15', views3d: 157, views7d: 227, views14d: 290, viewsTotal: 412, likesTop: 24, likesCool: 9, likesLove: 11, taggedUids: ['seed_lynn', 'seed_charel'], taggedUsers: [{ uid: 'seed_lynn', username: 'lynn_lu', avatarUrl: '/assets/avatars/avatar-2.jpg' }, { uid: 'seed_charel', username: 'charel_dj', avatarUrl: '/assets/avatars/avatar-3.jpg' }] },
    { id: 'pic_2', seq: 2, eventId: 'ev_melusina', eventName: 'Electro Fever', locationName: 'Melusina', categoryId: 1, offset: -5, uploaderUid: 'seed_lynn', uploaderName: 'lynn_lu', uploaderAvatar: '/assets/avatars/avatar-2.jpg', imgUrl: '/assets/events/dj-electro.jpg', caption: 'DJ Charel um Pult mat sengem Vinyl-Set', takenTime: '01:45', views3d: 81, views7d: 120, views14d: 165, viewsTotal: 298, likesTop: 18, likesCool: 8, likesLove: 5, taggedUids: [], taggedUsers: [] },
    { id: 'pic_3', seq: 3, eventId: 'ev_melusina', eventName: 'Electro Fever', locationName: 'Melusina', categoryId: 1, offset: -5, uploaderUid: 'seed_sarah', uploaderName: 'sarah_m', uploaderAvatar: '/assets/avatars/avatar-4.jpg', imgUrl: '/assets/events/vip-lounge.jpg', caption: 'D\'Clausen-Crew am Eck — Prost!', takenTime: '02:40', views3d: 111, views7d: 161, views14d: 210, viewsTotal: 356, likesTop: 21, likesCool: 12, likesLove: 14, taggedUids: ['seed_sarah'], taggedUsers: [{ uid: 'seed_sarah', username: 'sarah_m', avatarUrl: '/assets/avatars/avatar-4.jpg' }] },
    { id: 'pic_4', seq: 4, eventId: 'ev_atelier', eventName: '2000s Indie & Rock', locationName: 'Den Atelier', categoryId: 1, offset: -6, uploaderUid: 'seed_lynn', uploaderName: 'lynn_lu', uploaderAvatar: '/assets/avatars/avatar-2.jpg', imgUrl: '/assets/events/atelier-live.jpg', caption: 'Hänn an d\'Luucht am Atelier — Encore!', takenTime: '00:50', views3d: 136, views7d: 199, views14d: 260, viewsTotal: 389, likesTop: 31, likesCool: 10, likesLove: 9, taggedUids: ['seed_lynn'], taggedUsers: [{ uid: 'seed_lynn', username: 'lynn_lu', avatarUrl: '/assets/avatars/avatar-2.jpg' }] },
    { id: 'pic_5', seq: 5, eventId: 'ev_atelier', eventName: '2000s Indie & Rock', locationName: 'Den Atelier', categoryId: 1, offset: -6, uploaderUid: 'seed_claire', uploaderName: 'claire_x', uploaderAvatar: '/assets/avatars/avatar-6.jpg', imgUrl: '/assets/events/kufa-esch.jpg', caption: 'Moshpit a Laser-Show bei der Zougav', takenTime: '01:20', views3d: 53, views7d: 81, views14d: 130, viewsTotal: 244, likesTop: 14, likesCool: 7, likesLove: 3, taggedUids: [], taggedUsers: [] },
    { id: 'pic_6', seq: 6, eventId: 'ev_clausen', eventName: 'Friday Afterwork', locationName: 'Rives de Clausen', categoryId: 2, offset: -11, uploaderUid: 'seed_charel', uploaderName: 'charel_dj', uploaderAvatar: '/assets/avatars/avatar-3.jpg', imgUrl: '/assets/events/pub-clausen.jpg', caption: 'Éischt Ronn zu Clausen — gutt Laun garantéiert', takenTime: '22:30', views3d: 42, views7d: 96, views14d: 140, viewsTotal: 275, likesTop: 16, likesCool: 6, likesLove: 8, taggedUids: [], taggedUsers: [] },
    { id: 'pic_7', seq: 7, eventId: 'ev_kufa', eventName: 'Minett Bass Night', locationName: 'Kulturfabrik (Kufa)', categoryId: 1, offset: -12, uploaderUid: 'seed_claire', uploaderName: 'claire_x', uploaderAvatar: '/assets/avatars/avatar-6.jpg', imgUrl: '/assets/events/kufa-esch.jpg', caption: 'Bassen déi zidderen an der Kufa zu Esch', takenTime: '01:55', views3d: 72, views7d: 126, views14d: 185, viewsTotal: 330, likesTop: 22, likesCool: 11, likesLove: 4, taggedUids: ['seed_claire'], taggedUsers: [{ uid: 'seed_claire', username: 'claire_x', avatarUrl: '/assets/avatars/avatar-6.jpg' }] },
    { id: 'pic_8', seq: 8, eventId: 'ev_bal', eventName: 'Hierscht Bal', locationName: 'Hierscht / Summer Bal', categoryId: 3, offset: -18, uploaderUid: 'seed_pit', uploaderName: 'pit_lu', uploaderAvatar: '/assets/avatars/avatar-5.jpg', imgUrl: '/assets/events/summer-bal.jpg', caption: 'Traditionelle Bal am Zelt — 1.200 Leit do!', takenTime: '23:45', views3d: 39, views7d: 104, views14d: 170, viewsTotal: 312, likesTop: 19, likesCool: 9, likesLove: 7, taggedUids: [], taggedUsers: [] },
    { id: 'pic_9', seq: 9, eventId: 'ev_stausei', eventName: 'Lakefront Sunset', locationName: 'Stausei Open Air', categoryId: 4, offset: -25, uploaderUid: 'seed_charel', uploaderName: 'charel_dj', uploaderAvatar: '/assets/avatars/avatar-3.jpg', imgUrl: '/assets/events/mosel-openair.jpg', caption: 'Sonnenënnergang um Stausei mat chilligen House Beats', takenTime: '21:15', views3d: 75, views7d: 202, views14d: 315, viewsTotal: 468, likesTop: 34, likesCool: 14, likesLove: 18, taggedUids: [], taggedUsers: [] }
  ];

  for (let i = 0; i < pictures.length; i++) {
    const p = pictures[i];
    await db.collection('pictures').doc(p.id).set({
      seq: p.seq,
      eventId: p.eventId,
      eventName: p.eventName,
      eventDate: tsOffset(p.offset),
      dateKey: dayKey(p.offset),
      locationName: p.locationName,
      categoryId: p.categoryId,
      uploaderUid: p.uploaderUid,
      uploaderName: p.uploaderName,
      uploaderAvatar: p.uploaderAvatar,
      imgUrl: p.imgUrl,
      thumbUrl: p.imgUrl,
      storagePath: `events/${p.eventId}/${p.id}.jpg`,
      caption: p.caption,
      takenTime: p.takenTime,
      hidden: false,
      randomKey: Number(((i + 0.5) / pictures.length).toFixed(4)),
      views3d: p.views3d,
      views7d: p.views7d,
      views14d: p.views14d,
      viewsTotal: p.viewsTotal,
      likesTop: p.likesTop,
      likesCool: p.likesCool,
      likesLove: p.likesLove,
      vibesTotal: p.likesTop + p.likesCool + p.likesLove,
      taggedUids: p.taggedUids,
      taggedUsers: p.taggedUsers,
      createdAt: Timestamp.fromMillis(Date.now() - (pictures.length - i) * 3600_000)
    });
  }

  const agendaItems = [
    {
      id: 'ag_melusina', offset: 2, title: 'Back to 2000: Alex.lu Reunion', where: 'Melusina, Clausen',
      music: 'DJ Charel & Guest', description: 'Déi grouss Nostalgie-Party mat House, Electro an 2000s Hits bis 06:00 moies.',
      flyerUrl: '/assets/events/club-melusina.jpg', linkedEventId: 'ev_melusina', sourceUrl: 'https://melusina.lu', sourceName: 'melusina.lu',
      attendeeCount: 4, singlesCount: 3,
      attendeePreview: [
        { uid: 'seed_lynn', username: 'lynn_lu', isSingle: true },
        { uid: 'seed_sarah', username: 'sarah_m', isSingle: true },
        { uid: 'seed_charel', username: 'charel_dj', isSingle: true },
        { uid: 'seed_patric', username: 'patric', isSingle: false }
      ]
    },
    {
      id: 'ag_kufa', offset: 3, title: 'Minett Electro Clash', where: 'Kulturfabrik, Esch',
      music: 'DJ Claire & Bass Crew', description: 'Industrial Techno, Electro an Drum&Bass an der Kufa zu Esch-Uelzecht.',
      flyerUrl: '/assets/events/kufa-esch.jpg', linkedEventId: 'ev_kufa', sourceUrl: 'https://kulturfabrik.lu', sourceName: 'kulturfabrik.lu',
      attendeeCount: 3, singlesCount: 2,
      attendeePreview: [
        { uid: 'seed_claire', username: 'claire_x', isSingle: true },
        { uid: 'seed_charel', username: 'charel_dj', isSingle: true },
        { uid: 'seed_pit', username: 'pit_lu', isSingle: false }
      ]
    },
    {
      id: 'ag_atelier', offset: 9, title: 'Indie Disco Fever', where: 'Den Atelier, Hollerich',
      music: 'Atelier Residents', description: 'Daft Punk, Franz Ferdinand, Justice, The Strokes — pure 2000s Indie Club Night.',
      flyerUrl: '/assets/events/atelier-live.jpg', linkedEventId: 'ev_atelier', sourceUrl: 'https://atelier.lu', sourceName: 'atelier.lu',
      attendeeCount: 3, singlesCount: 3,
      attendeePreview: [
        { uid: 'seed_lynn', username: 'lynn_lu', isSingle: true },
        { uid: 'seed_sarah', username: 'sarah_m', isSingle: true },
        { uid: 'seed_claire', username: 'claire_x', isSingle: true }
      ]
    },
    {
      id: 'ag_bal', offset: 10, title: 'Niklosbal am Zelt', where: 'Dikkrech Al Seeërei',
      music: 'DJ Pit & Live Band', description: 'De legendäre Niklosbal mat 2 Floors an offener Community-Fotogalerie!',
      flyerUrl: '/assets/events/pub-clausen.jpg', linkedEventId: 'ev_bal', sourceUrl: 'https://echo.lu', sourceName: 'echo.lu',
      attendeeCount: 1, singlesCount: 0,
      attendeePreview: [{ uid: 'seed_pit', username: 'pit_lu', isSingle: false }]
    }
  ];

  for (const ag of agendaItems) {
    await db.collection('agenda').doc(ag.id).set({
      title: ag.title,
      where: ag.where,
      music: ag.music,
      description: ag.description,
      entryPrice: 0,
      startAt: tsOffset(ag.offset, 22),
      dateKey: dayKey(ag.offset),
      flyerUrl: ag.flyerUrl,
      linkedEventId: ag.linkedEventId,
      sourceUrl: ag.sourceUrl,
      sourceName: ag.sourceName,
      attendeeCount: ag.attendeeCount,
      singlesCount: ag.singlesCount,
      attendeePreview: ag.attendeePreview,
      createdAt: now
    });
  }

  await db.collection('counters').doc('global').set({
    pictureSeq: 9,
    totalUsers: users.length,
    totalPictures: pictures.length,
    totalEvents: events.length
  });

  // Seed RTDB Shoutbox (if RTDB is provisioned)
  try {
    await rtdb.ref('shoutbox').set({
      s1: { uid: 'seed_lynn', username: 'lynn_lu', avatarUrl: '/assets/avatars/avatar-2.jpg', age: 21, gender: 'f', isSingle: true, message: 'Moien alleguer! Wien geet de Samschden mat an de Melusina? 🎉', createdAt: Date.now() - 1800_000 },
      s2: { uid: 'seed_charel', username: 'charel_dj', avatarUrl: '/assets/avatars/avatar-3.jpg', age: 23, gender: 'm', isSingle: true, message: 'Ech sinn ab 23:00 um Pult! Kommt fréi laanscht fir de Warm-up Set ;)', createdAt: Date.now() - 1200_000 },
      s3: { uid: 'seed_sarah', username: 'sarah_m', avatarUrl: '/assets/avatars/avatar-4.jpg', age: 20, gender: 'f', isSingle: true, message: 'Checkt d\'Agenda, vill Singles si schon fir de Weekend ugemellt ♥', createdAt: Date.now() - 600_000 }
    });
    console.log('Seeded RTDB shoutbox successfully.');
  } catch (err) {
    console.warn('Skipped RTDB shoutbox seed (provision RTDB in Console first):', err.message);
  }

  console.log('Done! alex-lu-dev is seeded.');
  process.exit(0);
}

seed().catch((err) => {
  console.error(err);
  process.exit(1);
});
