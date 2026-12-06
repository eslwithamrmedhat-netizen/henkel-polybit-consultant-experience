// LOCK IN — UAE survey. Two forms, one per audience. build.mjs renders them as static
// pages so Netlify Forms can read every field. Types: radio, check (`other` adds a text box),
// text, textarea, scale, grid. Keep the wording plain: it should read like a person asking.

const EMIRATES = ['Dubai', 'Abu Dhabi', 'Sharjah', 'Ajman', 'Ras Al Khaimah', 'Fujairah', 'Umm Al Quwain'];

export const FORMS = {
  workout: {
    name: 'workout',
    title: 'For people who work out',
    steps: [
      {
        title: 'About you',
        questions: [
          { id: 'level', type: 'radio', required: true, title: 'Where are you at right now?', options: ['I train most weeks', "I train on and off / getting back into it", "I don't train yet but want to start"] },
          { id: 'emirate', type: 'radio', required: true, title: 'Emirate', options: EMIRATES, compact: true },
          { id: 'area', type: 'text', title: 'Area', placeholder: 'Marina, JLT, Al Reem, Al Nahda…' },
          { id: 'age', type: 'radio', required: true, title: 'Age', options: ['Under 18', '18–24', '25–29', '30–34', '35–39', '40–49', '50+'], compact: true },
          { id: 'gender', type: 'radio', required: true, title: 'Gender', options: ['Male', 'Female', 'Prefer not to say'], compact: true },
          { id: 'years_uae', type: 'radio', required: true, title: 'How long have you lived in the UAE?', options: ['Under a year', '1–3 years', '3–5 years', '5–10 years', '10+ years', 'Grew up here'], compact: true },
          { id: 'live_with', type: 'radio', title: 'Who do you live with?', options: ['Alone', 'Partner', 'Family', 'Flatmates', 'Rather not say'], compact: true },
          { id: 'work_hours', type: 'radio', title: 'Your work week', options: ['Under 40 hrs', '40–50 hrs', '50–60 hrs', '60+ hrs', 'Student', 'Not working'], compact: true },
        ],
      },
      {
        title: 'How you train',
        note: "If you're not training right now, answer for what you'd like to do.",
        questions: [
          { id: 'train', type: 'check', required: true, other: true, title: 'What do you do?', options: ['Gym', 'Running', 'HYROX / hybrid', 'CrossFit', 'Muay Thai / boxing / kickboxing', 'BJJ / MMA', 'Padel / tennis', 'Football', 'Cycling', 'Swimming', 'Yoga / pilates', 'Classes (spin, HIIT)'], compact: true },
          { id: 'days', type: 'radio', required: true, title: 'Days a week right now', options: ['0', '1–2', '3–4', '5–6', '7'], compact: true },
          { id: 'where', type: 'check', other: true, title: 'Where?', options: ['Big gym chain', 'Small studio / box', 'Building gym', 'Home', 'Outdoors', 'Club or academy', 'Privilee / hotel gym'], compact: true },
          { id: 'alone_scale', type: 'scale', required: true, title: 'Do you usually train alone or with people?', min: 1, max: 5, labels: ['Alone', 'With people'] },
          { id: 'prefer', type: 'radio', title: 'What do you prefer?', options: ['Alone', 'With one partner', 'Small group', 'Big class', 'Depends'], compact: true },
          { id: 'plan', type: 'radio', title: 'Do you follow a plan?', options: ['Yes, from a coach', 'Yes, from an app', 'My own', 'No, I wing it'], compact: true },
        ],
      },
      {
        title: 'Falling off',
        questions: [
          { id: 'fell_off', type: 'radio', required: true, title: 'In the last 3 months, did you stop training for a week or more?', options: ['Yes, more than once', 'Yes, once', 'No', "I didn't have a routine"] },
          { id: 'fell_off_story', type: 'textarea', title: 'What happened the last time?', help: 'One or two lines is plenty.' },
          { id: 'knocks_off', type: 'check', other: true, title: 'What usually gets in the way?', options: ['Work', 'Travel', 'Summer heat', 'Ramadan', 'Injury / feeling run down', 'Boredom', 'No one to train with', 'No plan', 'Money', 'Just not feeling it', 'Late nights'], compact: true },
          { id: 'keeps_going', type: 'check', other: true, title: "And what's actually worked to keep you going?", options: ['A coach', 'A training partner', 'A class at a set time', 'A race or fight to train for', 'Tracking progress', 'Having paid for it', 'Reminders', 'Nothing yet'], compact: true },
        ],
      },
      {
        title: 'Training with people',
        questions: [
          { id: 'circle', type: 'radio', required: true, title: 'How many people do you train with regularly?', options: ['None', '1–2', '3–5', '6+'], compact: true },
          { id: 'last_friend', type: 'radio', title: 'When did you last make a new friend through sport here?', options: ['This month', 'In the last 6 months', 'Longer ago', 'Not yet in the UAE'] },
          { id: 'wanted_partner', type: 'radio', title: "Ever wanted to train with someone but had no one to ask?", options: ['Often', 'Sometimes', 'Rarely', 'Never'], compact: true },
          { id: 'look_where', type: 'check', other: true, title: 'Last time you looked for people or a team, where did you look?', options: ['Instagram', 'WhatsApp groups', 'Friends / work', 'At the gym', 'An app', 'Run club', "Haven't looked"], compact: true },
          { id: 'want_to_meet', type: 'check', title: 'Who would you want to meet through training?', options: ['Partners at my level', 'A regular crew', 'Friends to hang out with after', 'People for games and events', 'Work contacts', 'Someone to date', "I'm not looking"] },
          { id: 'meet_format', type: 'radio', title: 'Best way to meet new people?', options: ['One on one', 'Small group', 'Bigger events', 'Rather not'], compact: true },
          { id: 'barriers', type: 'check', title: "What stops you training with people you don't know?", options: ['Safety', 'Different level', 'Awkward', 'Schedules', "Don't know where to find them", 'I like training alone', 'Nothing'], compact: true },
          { id: 'comfort', type: 'check', title: 'What would make training with someone new feel OK?', options: ['Knowing a bit about them first', 'Meeting in a group first', 'At a gym or public place', 'Same gender', 'A coach there', 'Knowing they show up'], compact: true },
          { id: 'after_session', type: 'radio', title: 'After a good session, would you stay for coffee?', options: ['Yes', 'Sometimes', 'No, train and go'], compact: true },
          { id: 'lonely_scale', type: 'scale', title: 'How often do you feel lonely living here?', help: 'Skip if you want.', min: 0, max: 5, labels: ['Never', 'All the time'] },
        ],
      },
      {
        title: 'Apps and money',
        questions: [
          { id: 'apps_used', type: 'check', other: true, title: 'What do you use?', options: ['WHOOP', 'Apple Watch', 'Garmin', 'Oura', 'Fitbit', 'Strava', 'Playtomic', 'Privilee', 'ClassPass', 'Calorie app', "Coach's app", 'Nothing'], compact: true },
          { id: 'spend', type: 'radio', required: true, title: 'What do you spend on fitness a month, roughly?', help: 'Gym, classes, coach, apps, all of it.', options: ['Nothing', 'Under 200 AED', '200–500', '500–1,000', '1,000–2,000', '2,000+'], compact: true },
          {
            id: 'useful',
            type: 'grid',
            title: 'How much would these help you stay on track?',
            columns: ['Not really', 'A bit', 'A lot'],
            rows: [
              ['plan', 'A plan that adjusts to how you slept and recovered'],
              ['accountability', 'Someone checking in on you'],
              ['matching', 'People at your level to train with nearby'],
              ['groups', 'Small coached groups with new people'],
              ['events', 'Events and competitions near you'],
              ['hub', 'Your watch, bookings and memberships in one place'],
              ['ai', 'Getting answers to training questions any time'],
            ],
          },
          { id: 'pay_month', type: 'radio', required: true, title: 'For the ones that would help a lot, what would you pay a month?', options: ['Only if free', 'Under 20 AED', '20–50', '50–100', '100+'], compact: true },
          { id: 'pay_session', type: 'radio', title: 'Would you pay for a small coached session (6–10 people) with people you don\u2019t know yet?', options: ['Up to 50 AED', '50–100 AED', '100+ AED', 'Only if free', 'Not for me'], compact: true },
        ],
      },
      {
        title: 'Last thing',
        questions: [
          { id: 'test_session', type: 'radio', required: true, title: 'Would you join a free community training session in your emirate?', options: ['Yes', 'Maybe', 'No'], compact: true },
          { id: 'session_kind', type: 'check', other: true, title: 'What kind?', options: ['Hybrid workout', 'Run + coffee', 'Fight class', 'Padel', 'Football', 'Strength', 'Women only', 'Beginner friendly'], compact: true },
          { id: 'times', type: 'check', title: 'When works?', options: ['Weekday early', 'Weekday evening', 'Weekday late', 'Weekend morning', 'Weekend evening'], compact: true },
          { id: 'contact', type: 'text', title: 'WhatsApp or Instagram, if you want an invite', help: 'Only used to send you dates. Never shared.', placeholder: '+971… or @', autocomplete: 'off' },
          { id: 'wish', type: 'textarea', title: 'Anything you wish existed for training or meeting people here?' },
        ],
      },
    ],
  },

  coach: {
    name: 'coach',
    title: 'For coaches',
    steps: [
      {
        title: 'About you',
        questions: [
          { id: 'c_what', type: 'check', required: true, other: true, title: 'What do you coach?', options: ['PT / strength', 'HYROX / hybrid', 'CrossFit', 'Running', 'Muay Thai / boxing / kickboxing', 'BJJ / MMA', 'Padel / tennis', 'Football', 'Yoga / pilates', 'Nutrition'], compact: true },
          { id: 'c_years', type: 'radio', required: true, title: 'How long have you been coaching?', options: ['Under a year', '1–3 years', '3–5 years', '5–10 years', '10+ years'], compact: true },
          { id: 'emirate', type: 'radio', required: true, title: 'Emirate', options: EMIRATES, compact: true },
          { id: 'area', type: 'text', title: 'Where do you mostly coach?', placeholder: 'Gym, area or online' },
          { id: 'c_setup', type: 'radio', required: true, title: 'How do you work?', options: ['Independent', 'Employed by a gym', 'Own a gym / studio', 'Mix'], compact: true },
          { id: 'gender', type: 'radio', title: 'Gender', options: ['Male', 'Female', 'Prefer not to say'], compact: true },
        ],
      },
      {
        title: 'Your clients',
        questions: [
          { id: 'c_clients', type: 'radio', required: true, title: 'Active clients right now', options: ['0–5', '6–15', '16–30', '31–60', '60+'], compact: true },
          { id: 'c_mode', type: 'radio', title: 'In person or online?', options: ['In person', 'Online', 'Both'], compact: true },
          { id: 'c_deliver', type: 'check', other: true, title: 'How do clients get their programme?', options: ['PDF / spreadsheet', 'WhatsApp', 'A coaching app', 'Only in sessions'], compact: true },
          { id: 'c_problems', type: 'check', other: true, title: 'What are the hardest parts?', options: ['No-shows and cancellations', "They don't train between sessions", 'Finding new clients', 'Keeping clients', 'Admin and payments', 'Tracking progress'] },
          { id: 'c_problem_story', type: 'textarea', title: 'Tell me about the last client you lost. What happened?', help: 'Really helpful if you have a minute.' },
          { id: 'c_find', type: 'check', other: true, title: 'Where do new clients come from?', options: ['Instagram / TikTok', 'Word of mouth', 'Gym floor', 'Apps / platforms', 'Companies'], compact: true },
        ],
      },
      {
        title: 'Money',
        questions: [
          { id: 'c_price_1on1', type: 'radio', title: 'What do you charge for a 1:1 session?', options: ['Under 150 AED', '150–250', '250–350', '350–500', '500+'], compact: true },
          { id: 'c_price_group', type: 'radio', title: 'And per person for a group session?', options: ["I don't do groups", 'Under 50 AED', '50–100', '100–150', '150+'], compact: true },
          { id: 'c_tools_spend', type: 'radio', title: 'What do you pay for coaching software a month?', options: ['Nothing', 'Under 100 AED', '100–300', '300+'], compact: true },
          { id: 'c_fee', type: 'radio', title: 'If someone filled your group sessions with new clients, how would you prefer to pay for it?', options: ['A cut of each booking', 'A monthly fee', "I wouldn't pay for that"], compact: true },
        ],
      },
      {
        title: 'Last thing',
        questions: [
          { id: 'c_mix', type: 'radio', required: true, title: 'Would you run small sessions for people who don\u2019t know each other yet, at a similar level?', options: ['Yes', 'Maybe', 'No'], compact: true },
          { id: 'c_host', type: 'radio', required: true, title: 'Would you coach a free community session?', options: ['Yes', 'Maybe', 'No'], compact: true },
          { id: 'contact', type: 'text', title: 'Name and WhatsApp or Instagram', help: 'Only used to get in touch about a session.', placeholder: 'Name, +971… or @', autocomplete: 'off' },
          { id: 'wish', type: 'textarea', title: 'Anything else worth knowing?' },
        ],
      },
    ],
  },
};
