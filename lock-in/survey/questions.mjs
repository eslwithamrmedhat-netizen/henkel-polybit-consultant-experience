// "How the UAE moves": the survey. Two forms, one per audience, one screen per card.
// build.mjs renders every field into static HTML so Netlify Forms can read it.
//
// Card: { kicker?, nameKicker?, questions: [q] }
//   kicker      small line above the question ("Scenario time.")
//   nameKicker  same, but uses the person's first name ({name}); hidden if they skipped it
//   A card with one radio/scale question moves on by itself once answered.
// Question types: radio, check (`other` adds a text box, `max` caps how many can be ticked), text, scale.
// `local: true` fields are never submitted (no name attribute).
// Where people live: the `country` card sets a region (uae, gulf, egypt, europe, other) and a currency.
//   only / not   'uae' or a space-separated list of regions: show the question only there / everywhere else
//   titleBy      { 'europe other': 'other wording' }: a different title in those regions
//   money        price options shown in the local currency (AED, SAR, EGP, EUR, USD); `pre` options come first.
//                Values are submitted as shown in English with the currency ("Up to 100 EGP"), next to `country`.
// `needIf: [id, value]` makes a field required only when question `id` has that answer.
// Wording rules: describe situations, never a product. Sport means any sport or activity.

const EMIRATES = ['Dubai', 'Abu Dhabi', 'Sharjah', 'Ajman', 'Ras Al Khaimah', 'Fujairah', 'Umm Al Quwain'];
export const ACTIVITIES = [
  'Gym / weights', 'Running', 'Walking', 'Padel', 'Tennis / squash', 'Badminton', 'Football', 'Cricket', 'Basketball', 'Volleyball',
  'Cycling', 'Swimming', 'Yoga / Pilates', 'Martial arts / boxing', 'CrossFit / HYROX', 'Climbing', 'Hiking', 'Dance',
  'Watersports', 'Group classes',
];
export const COUNTRIES = ['UAE', 'Saudi Arabia', 'Egypt', 'Another Gulf country', 'Europe', 'Somewhere else'];
const COUNTRY = { nameKicker: 'Nice to meet you, {name}.', questions: [{ id: 'country', type: 'radio', required: true, title: 'Where do you live?', options: COUNTRIES }] };
const NOT_UAE = 'gulf egypt europe other';
const NAME = {
  id: 'nickname', type: 'text', local: true, title: 'First, what should we call you?',
  help: 'Only shown on your screen. Not saved.', placeholder: 'First name or nickname', autocomplete: 'given-name',
};

export const FORMS = {
  workout: {
    name: 'workout',
    cards: [
      { questions: [NAME] },
      COUNTRY,
      { questions: [{ id: 'activities', type: 'check', required: true, other: true, compact: true, title: 'What do you play or do?', help: 'Pick everything, even if it’s been a while.', options: [...ACTIVITIES, 'Nothing yet'] }] },
      { questions: [{ id: 'status', type: 'radio', required: true, title: 'Which sounds most like you lately?', options: ['Consistent, most weeks', 'On and off', 'I stopped and want to get back', 'Haven’t started yet, but I want to'] }] },
      { questions: [{ id: 'days', type: 'radio', required: true, compact: true, title: 'On a normal week, how many days are you active?', options: ['0', '1–2', '3–4', '5+'] }] },
      { kicker: 'Scenario time.', questions: [{ id: 'sc_heat', type: 'radio', required: true, title: 'It’s 6am in August, already 34°C. Your plan says go. What actually happens?', titleBy: { europe: 'It’s 6am in January, dark and 2°C. Your plan says go. What actually happens?', other: 'It’s 6am and the weather is awful. Your plan says go. What actually happens?' }, options: ['I go anyway', 'I switch to something indoors', 'I push it to the evening', 'Honestly? I skip it'] }] },
      { kicker: 'No judgement.', questions: [{ id: 'fell_off', type: 'radio', required: true, title: 'In the last 3 months, did you stop for a week or more?', options: ['No', 'Once', 'More than once'] }] },
      { questions: [{ id: 'knocks', type: 'check', compact: true, title: 'What usually knocks you off track?', help: 'Pick any.', options: ['Work', 'Travel', 'The heat', 'Injury', 'Motivation dips', 'No one to go with', 'Cost', 'Family time', 'Nothing really'] }] },
      { questions: [{ id: 'circle', type: 'radio', required: true, compact: true, title: 'How many people do you play or train with regularly?', options: ['None', '1–2', '3–5', '6+'] }] },
      { questions: [{ id: 'no_one', type: 'radio', required: true, compact: true, title: 'Ever wanted to go, but had no one to go with?', options: ['Often', 'Sometimes', 'Rarely', 'Never'] }] },
      { kicker: 'Halfway. Scenario time.', questions: [{ id: 'sc_cancel', type: 'radio', required: true, title: 'You planned to train with a friend. They cancel an hour before. You…', options: ['Go alone anyway', 'Find someone else to go with', 'Push it to another day', 'Skip it'] }] },
      { nameKicker: '{name}, be honest.', questions: [{ id: 'keeps_going', type: 'radio', required: true, title: 'What keeps you going the most?', options: ['Seeing progress', 'A goal or an event', 'The people around me', 'A coach who pushes me', 'How it makes me feel'] }] },
      { questions: [{ id: 'spend', type: 'radio', required: true, compact: true, title: 'Roughly what do you spend on sport a month?', help: 'Memberships, classes, courts, kit. All of it.', money: { pre: ['Nothing'], AED: [['under', 200], ['range', 200, 500], ['range', 500, 1000], ['plus', 1000]], SAR: [['under', 200], ['range', 200, 500], ['range', 500, 1000], ['plus', 1000]], EGP: [['under', 1000], ['range', 1000, 2500], ['range', 2500, 5000], ['plus', 5000]], EUR: [['under', 30], ['range', 30, 80], ['range', 80, 150], ['plus', 150]], USD: [['under', 30], ['range', 30, 80], ['range', 80, 150], ['plus', 150]] } }] },
      { kicker: 'One more scenario.', questions: [{ id: 'sc_ai', type: 'radio', required: true, title: 'Imagine a coach in your pocket. It plans your week around your job, the heat and your sport, and checks in when you slip. You’d…', titleBy: { 'europe other': 'Imagine a coach in your pocket. It plans your week around your job, the weather and your sport, and checks in when you slip. You’d…' }, options: ['Use it every day', 'Try it for a few weeks', 'Only if it’s free', 'Not for me'] }] },
      { questions: [{ id: 'ai_wants', type: 'check', required: true, max: 2, title: 'What would you want it to handle most?', help: 'Pick up to 2.', options: ['A plan that fits my week', 'Staying consistent', 'Food and recovery', 'Tracking my progress', 'Finding people to train with', 'Finding coaches and classes'] }] },
      { questions: [{ id: 'ai_price', type: 'radio', required: true, compact: true, title: 'What’s a fair monthly price for that?', money: { pre: ['Only if it’s free'], AED: [['upto', 25], ['range', 25, 50], ['range', 50, 100], ['plus', 100]], SAR: [['upto', 25], ['range', 25, 50], ['range', 50, 100], ['plus', 100]], EGP: [['upto', 100], ['range', 100, 250], ['range', 250, 500], ['plus', 500]], EUR: [['upto', 5], ['range', 5, 10], ['range', 10, 20], ['plus', 20]], USD: [['upto', 5], ['range', 5, 10], ['range', 10, 20], ['plus', 20]] } }] },
      { questions: [{ id: 'tools', type: 'check', compact: true, title: 'Anything you already use?', help: 'Pick any.', options: ['Apple Watch', 'Garmin', 'WHOOP', 'Fitbit', 'Strava', 'Playtomic', 'ClassPass', 'Privilee', 'A fitness app', 'None of these'] }] },
      {
        kicker: 'Almost there. Quick taps.',
        questions: [
          { id: 'emirate', type: 'radio', required: true, compact: true, only: 'uae', title: 'Emirate', options: EMIRATES },
          { id: 'city', type: 'text', not: 'uae', title: 'Which city?', placeholder: 'City', autocomplete: 'address-level2' },
          { id: 'age', type: 'radio', required: true, compact: true, title: 'Age', options: ['Under 18', '18–24', '25–34', '35–44', '45+'] },
          { id: 'gender', type: 'radio', required: true, compact: true, title: 'Gender', options: ['Male', 'Female', 'Rather not say'] },
          { id: 'years_uae', type: 'radio', required: true, compact: true, only: 'uae', title: 'Years in the UAE', options: ['Under 1', '1–3', '3–10', '10+', 'Grew up here'] },
        ],
      },
      {
        kicker: 'Last one.',
        questions: [
          { id: 'session', type: 'radio', required: true, compact: true, title: 'If there was a free community session in your emirate, would you come?', titleBy: { [NOT_UAE]: 'If there was a free community session in your city, would you come?' }, options: ['Yes', 'Maybe', 'No'] },
          { id: 'waitlist', type: 'radio', required: true, compact: true, title: 'Want in early?', help: 'Something new for people who move in the UAE is on its way. Invites go out in small batches.', options: ['Yes, add me to the waitlist', 'Not now'] },
          { id: 'contact', type: 'text', needIf: ['waitlist', 'Yes, add me to the waitlist'], title: 'Your WhatsApp or Instagram', help: 'Only used for invites and session dates. Never shared.', placeholder: '+971… or @handle', autocomplete: 'tel' },
        ],
      },
    ],
  },
  coach: {
    name: 'coach',
    cards: [
      { questions: [NAME] },
      COUNTRY,
      { questions: [{ id: 'c_sport', type: 'check', required: true, other: true, compact: true, title: 'What do you coach?', options: ACTIVITIES }] },
      { questions: [{ id: 'c_years', type: 'radio', required: true, compact: true, title: 'How long have you been coaching?', options: ['Under 1 year', '1–3 years', '3–5 years', '5+ years'] }] },
      { questions: [{ id: 'c_clients', type: 'radio', required: true, compact: true, title: 'How many active clients right now?', options: ['0–5', '6–15', '16–30', '30+'] }] },
      { questions: [{ id: 'c_source', type: 'check', required: true, compact: true, title: 'Where do new clients come from?', options: ['Instagram', 'Word of mouth', 'Gym or club', 'Apps', 'Events', 'WhatsApp groups'] }] },
      { kicker: 'Scenario time.', questions: [{ id: 'c_sc_drop', type: 'radio', required: true, title: 'A new client stops after 3 sessions. Most likely reason?', options: ['Busy or travelling', 'Price', 'Lost motivation between sessions', 'Didn’t click with the group', 'They never really started'] }] },
      { questions: [{ id: 'c_price', type: 'radio', required: true, compact: true, title: 'Your price for a 1-to-1 session?', money: { pre: [], AED: [['under', 150], ['range', 150, 250], ['range', 250, 350], ['plus', 350]], SAR: [['under', 150], ['range', 150, 250], ['range', 250, 350], ['plus', 350]], EGP: [['under', 500], ['range', 500, 1000], ['range', 1000, 2000], ['plus', 2000]], EUR: [['under', 40], ['range', 40, 70], ['range', 70, 100], ['plus', 100]], USD: [['under', 40], ['range', 40, 70], ['range', 70, 100], ['plus', 100]] } }] },
      { questions: [{ id: 'c_growth', type: 'radio', required: true, title: 'What would help your coaching most right now?', options: ['More clients', 'Fewer cancellations', 'Better spaces or courts', 'Less admin', 'More visibility'] }] },
      {
        kicker: 'Almost there. Quick taps.',
        questions: [
          { id: 'c_emirate', type: 'radio', required: true, compact: true, only: 'uae', title: 'Emirate', options: EMIRATES },
          { id: 'c_city', type: 'text', not: 'uae', title: 'Which city?', placeholder: 'City', autocomplete: 'address-level2' },
          { id: 'c_setup', type: 'radio', required: true, compact: true, title: 'How do you work?', options: ['Independent', 'At a gym or club', 'Both'] },
        ],
      },
      {
        kicker: 'Last one.',
        questions: [
          { id: 'c_host', type: 'radio', required: true, compact: true, title: 'Would you coach a free community session?', options: ['Yes', 'Maybe', 'No'] },
          { id: 'c_waitlist', type: 'radio', required: true, compact: true, title: 'Want in early?', help: 'Something new for people who move in the UAE is on its way. Invites go out in small batches.', options: ['Yes, add me to the waitlist', 'Not now'] },
          { id: 'c_contact', type: 'text', needIf: ['c_waitlist', 'Yes, add me to the waitlist'], title: 'Name and WhatsApp or Instagram', help: 'Only used for invites and session dates. Never shared.', placeholder: 'Name, +971… or @handle' },
        ],
      },
    ],
  },
};
