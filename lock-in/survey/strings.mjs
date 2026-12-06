// Text around the questions. Translations for every English string (here and in questions.mjs)
// live in i18n/<lang>.json, keyed by the exact English text. {name} is the person's first name.
export const LANGS = [
  ['en', 'English'],
  ['ar', 'العربية'],
  ['ur', 'اردو'],
  ['hi', 'हिन्दी'],
  ['ru', 'Русский'],
  ['fr', 'Français'],
  ['es', 'Español'],
];
export const RTL = ['ar', 'ur'];

export const UI = {
  title: 'How the UAE moves',
  intro: 'A 3-minute survey on sport, routine and the people we play with.',
  intro2: 'Every sport counts: padel, cricket, football, running, the gym, a walk by the beach.',
  teaser: 'Quick taps, a few scenarios, and your sport type at the end.',
  yourType: 'Your type',
  workout: 'I play or train',
  workoutSub: 'Any sport or activity, or you want to start. About 3 min.',
  coach: 'I coach',
  coachSub: 'Any sport, PT, classes or teams. About 2 min.',
  fine: 'Anonymous unless you leave a contact. Answers are only used for this research and deleted on request.',
  titleWorkout: 'Players and athletes',
  titleCoach: 'Coaches',
  optional: 'optional',
  required: 'Pick one to keep going',
  next: 'Next',
  skip: 'Skip',
  finish: 'Finish',
  back: 'Back',
  sending: 'Sending…',
  retry: 'Try again',
  fail: "That didn't send. Check your connection and try again.",
  other: 'Other',
  otherPh: 'Tell us…',
  doneThanks: 'Thank you, {name}.',
  doneLine: 'Your answers help more than you think.',
  shareAsk: 'Know someone who’d be up for this?',
  copyLink: 'Copy link',
  copied: 'Link copied',
  igCopied: 'Link copied. Paste it in your story or a DM.',
  shareText: 'What’s your sport type? A 3-minute survey on how the UAE moves.',
  thanksText: 'Your answers help more than you think.',
  home: 'Back to start',
  thanks: 'Thank you.',
};

// End-of-survey "type" cards. build.mjs picks one from the answers (see pickType there).
export const TYPES = {
  machine: ['The Machine', '34°C at 6am and you still show up. That’s rare. Keep it.'],
  comeback: ['The Comeback', 'Every streak starts with one day. Yours is closer than you think.'],
  wolf: ['The Lone Wolf', 'You don’t need a crowd to show up. Imagine what you’d do with one.'],
  captain: ['The Crew Captain', 'People train harder when you’re around. That’s a gift.'],
  explorer: ['The Explorer', 'Always up for something new. The whole country is your court.'],
  allrounder: ['The All-Rounder', 'A bit of everything and a lot of heart. That’s how great runs start.'],
  builder: ['The Community Builder', 'Strangers walk in, a team walks out. That’s your gift.'],
  engine: ['The Engine', 'A full roster for a reason. People come back to you.'],
  rising: ['The Rising Coach', 'Every big name started with a handful of clients. Keep going.'],
};
