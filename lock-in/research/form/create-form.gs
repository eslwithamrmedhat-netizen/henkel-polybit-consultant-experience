/**
 * LOCK IN — UAE training & social survey.
 *
 * Builds the whole Google Form (with branching for athletes / coaches / beginners)
 * and a linked Google Sheet that collects every response.
 *
 * How to run (2 minutes, free, no coding):
 *   1. Go to https://script.google.com → New project.
 *   2. Delete the sample code, paste this whole file, click Save.
 *   3. Choose the function `createLockInSurvey` in the toolbar and click Run.
 *   4. Allow the permissions Google asks for (it needs to create a Form and a Sheet in YOUR Drive).
 *   5. Open "Execution log": it prints the share link, the edit link and the responses sheet.
 * Running it again creates a fresh copy; it never edits or deletes an earlier one.
 */
function createLockInSurvey() {
  var form = FormApp.create('LOCK IN — Training & Community in the UAE');
  form
    .setDescription(
      'A 6-minute survey (mostly taps) for people who train (or want to) anywhere in the UAE, and for coaches.\n\n' +
        "We're building something to help people stay consistent and meet others who train. " +
        'Your answers decide what gets built.\n\n' +
        'Anonymous unless you choose to leave a contact at the end. Answers are used only for this research, ' +
        'are never sold, and can be deleted on request.'
    )
    .setCollectEmail(false)
    .setLimitOneResponsePerUser(false)
    .setAllowResponseEdits(false)
    .setProgressBar(true)
    .setShowLinkToRespondAgain(false)
    .setConfirmationMessage(
      "Thank you! That's genuinely useful. If you left a contact and said yes to a test session, we'll message you with dates. " +
        'Know someone who trains (or wants to)? Send them this form.'
    );

  // ---------- Page 1: consent + about you ----------
  form
    .addCheckboxItem()
    .setTitle('Consent')
    .setHelpText('Required to continue.')
    .setChoiceValues(['I agree my answers can be used anonymously for this research'])
    .setRequired(true);

  var role = form.addMultipleChoiceItem().setTitle('Which best describes you?').setRequired(true);

  form
    .addListItem()
    .setTitle('Which emirate do you live in?')
    .setChoiceValues(['Dubai', 'Abu Dhabi', 'Sharjah', 'Ajman', 'Ras Al Khaimah', 'Fujairah', 'Umm Al Quwain', 'Outside the UAE'])
    .setRequired(true);
  form.addTextItem().setTitle('Which area / neighbourhood?').setHelpText('e.g. Marina, JLT, Al Reem, Khalifa City, Al Nahda');
  form
    .addMultipleChoiceItem()
    .setTitle('Age')
    .setChoiceValues(['Under 18', '18–24', '25–29', '30–34', '35–39', '40–49', '50+'])
    .setRequired(true);
  form.addMultipleChoiceItem().setTitle('Gender').setChoiceValues(['Male', 'Female', 'Prefer not to say']).setRequired(true);
  form
    .addMultipleChoiceItem()
    .setTitle('How long have you lived in the UAE?')
    .setChoiceValues(['Less than 1 year', '1–3 years', '3–5 years', '5–10 years', '10+ years', 'Born / raised here'])
    .setRequired(true);
  form
    .addMultipleChoiceItem()
    .setTitle('Who do you live with?')
    .setChoiceValues(['Alone', 'Partner / spouse', 'Family', 'Flatmates', 'Prefer not to say']);
  form
    .addMultipleChoiceItem()
    .setTitle('Typical work week')
    .setChoiceValues(['Under 40 hours', '40–50 hours', '50–60 hours', '60+ hours', 'Student', 'Not working right now']);

  // ---------- Section: your training ----------
  var pTrain = form.addPageBreakItem().setTitle('Your training').setHelpText('If you are not training right now, answer for what you used to do or want to do.');
  form
    .addCheckboxItem()
    .setTitle('What do you train? (tick all)')
    .setChoiceValues([
      'Gym / weights',
      'Running',
      'Hybrid / HYROX / functional',
      'CrossFit',
      'Combat sports (Muay Thai, boxing, kickboxing, BJJ, MMA)',
      'Padel / tennis / racket sports',
      'Football / team sports',
      'Cycling',
      'Swimming',
      'Yoga / pilates',
      'Classes (spin, HIIT, boot camp)',
      'Not training right now',
    ])
    .showOtherOption(true)
    .setRequired(true);
  form
    .addMultipleChoiceItem()
    .setTitle('How many days a week do you train right now?')
    .setChoiceValues(['0', '1–2', '3–4', '5–6', '7+'])
    .setRequired(true);
  form
    .addCheckboxItem()
    .setTitle('Where do you train? (tick all)')
    .setChoiceValues(['Big-box gym', 'Boutique studio / box', 'Building / compound gym', 'Home', 'Outdoors (beach, parks, tracks)', 'Club or academy', 'Hotel / access membership (e.g. Privilee)'])
    .showOtherOption(true);
  form
    .addScaleItem()
    .setTitle('How do you usually train?')
    .setBounds(1, 5)
    .setLabels('Always alone', 'Always with others')
    .setRequired(true);
  form
    .addMultipleChoiceItem()
    .setTitle('Which do you prefer?')
    .setChoiceValues(['Training alone', 'With 1 partner', 'Small group (3–6)', 'Big group / class', 'Depends on the day']);
  form
    .addMultipleChoiceItem()
    .setTitle('Do you follow a structured plan?')
    .setChoiceValues(['Yes, from a coach', 'Yes, from an app', 'Yes, my own plan', 'No, I wing it', 'Not training right now']);

  // ---------- Section: staying consistent ----------
  form.addPageBreakItem().setTitle('Staying consistent');
  form
    .addMultipleChoiceItem()
    .setTitle('In the last 3 months, did you stop or fall off your routine for a week or more?')
    .setChoiceValues(['Yes, more than once', 'Yes, once', 'No', "I didn't have a routine"])
    .setRequired(true);
  form
    .addParagraphTextItem()
    .setTitle('Last time you fell off, what happened?')
    .setHelpText('A sentence or two is perfect. This is the most useful question in the survey.');
  form
    .addCheckboxItem()
    .setTitle('What usually knocks you off? (tick all)')
    .setChoiceValues(['Work hours / stress', 'Travel', 'Summer heat', 'Ramadan / schedule changes', 'Injury or feeling run down', 'Boredom', 'No one to train with', 'No clear plan', 'Cost', 'Motivation dips', 'Social life / late nights'])
    .showOtherOption(true);
  form
    .addCheckboxItem()
    .setTitle('What actually keeps you going? (tick all)')
    .setChoiceValues(['A coach', 'A training partner / friends', 'A class or group at a set time', 'A goal or event (race, fight, HYROX)', 'Tracking progress / data', 'Paying for it', 'Reminders', 'Nothing has worked yet'])
    .showOtherOption(true);

  // ---------- Section: meeting people ----------
  form.addPageBreakItem().setTitle('Meeting people').setHelpText('Honest answers help most. All optional questions can be skipped.');
  form
    .addMultipleChoiceItem()
    .setTitle('How many people do you train with regularly?')
    .setChoiceValues(['0', '1–2', '3–5', '6+'])
    .setRequired(true);
  form
    .addMultipleChoiceItem()
    .setTitle('When did you last make a new friend through sport or training here?')
    .setChoiceValues(['In the last month', 'In the last 6 months', 'Over 6 months ago', 'Never in the UAE']);
  form.addParagraphTextItem().setTitle('How did that happen? (optional)');
  form
    .addMultipleChoiceItem()
    .setTitle('Have you wanted to train with someone but had no one to ask?')
    .setChoiceValues(['Often', 'Sometimes', 'Rarely', 'Never']);
  form
    .addCheckboxItem()
    .setTitle('Last time you looked for a partner, team or event, where did you look? (tick all)')
    .setChoiceValues(['Instagram', 'WhatsApp groups', 'Friends / colleagues', 'At the gym or club', 'An app (Playtomic, Meetup, Bumble BFF, Strava…)', 'Run club', "Haven't looked"])
    .showOtherOption(true);
  form
    .addCheckboxItem()
    .setTitle('Who would you like to meet through training? (tick all)')
    .setChoiceValues(['Training partners at my level', 'A regular crew', 'Friends to hang out with after training', 'People for games and events (padel, football, runs, fights)', 'Professional networking', 'Dating', 'Not looking to meet people']);
  form
    .addMultipleChoiceItem()
    .setTitle('How would you prefer to meet new people?')
    .setChoiceValues(['1-on-1', 'Small group (3–6)', 'Bigger events', 'No preference', "I'd rather not"]);
  form
    .addCheckboxItem()
    .setTitle('What stops you from training with people you don’t know yet? (tick all)')
    .setChoiceValues(['Safety', 'Different level', 'Awkwardness', 'Schedule', "Don't know where to find them", 'Prefer training alone', 'Nothing stops me']);
  form
    .addCheckboxItem()
    .setTitle('What would make you comfortable meeting someone new from an app? (tick all)')
    .setChoiceValues(['Verified profile', 'Meeting in a group first', 'Public venue or gym', 'Same-gender option', 'A coach present', 'Reviews / a "shows up" record', "Nothing, I wouldn't"]);
  form
    .addMultipleChoiceItem()
    .setTitle('After a good session, would you rather…')
    .setChoiceValues(['Stay for coffee / food', 'Sometimes stay', 'Just train and leave']);
  form
    .addScaleItem()
    .setTitle('How often do you feel lonely or isolated living here? (optional)')
    .setBounds(0, 5)
    .setLabels('Never', 'Almost always');

  // ---------- Section: apps, wearables & spend ----------
  form.addPageBreakItem().setTitle('Apps, wearables & spend');
  form
    .addCheckboxItem()
    .setTitle('Which do you use for training or health? (tick all)')
    .setChoiceValues(['WHOOP', 'Apple Watch / Apple Health', 'Garmin', 'Oura', 'Fitbit / Google', 'Strava', 'Playtomic', 'Privilee', 'ClassPass', 'MyFitnessPal / calorie app', 'A coach’s app', 'None'])
    .showOtherOption(true);
  form
    .addMultipleChoiceItem()
    .setTitle('Roughly how much do you spend on fitness per month? (gym, classes, coach, memberships, apps)')
    .setChoiceValues(['Nothing', 'Under AED 200', 'AED 200–500', 'AED 500–1,000', 'AED 1,000–2,000', 'AED 2,000+'])
    .setRequired(true);
  form
    .addGridItem()
    .setTitle('How useful would these be for you?')
    .setRows([
      'A daily plan that adjusts to my sleep / recovery',
      'Check-ins that keep me accountable',
      'Matching with training partners at my level nearby',
      'Small coach-led group sessions with new people',
      'Events and competitions near me',
      'One app that connects my watch, bookings and memberships',
      'An AI coach I can message any time',
    ])
    .setColumns(['Not useful', 'Nice to have', 'Must have']);
  form
    .addMultipleChoiceItem()
    .setTitle('For the things you marked "Must have", what would you pay per month?')
    .setChoiceValues(['Only if free', 'Under AED 20', 'AED 20–50', 'AED 50–100', 'AED 100+'])
    .setRequired(true);
  form
    .addMultipleChoiceItem()
    .setTitle('Would you pay for a small coach-led session (6–10 people) that includes meeting new people?')
    .setChoiceValues(['Yes, up to AED 50', 'Yes, AED 50–100', 'Yes, AED 100+', 'Only if free', 'Not interested']);

  // ---------- Section: stay in the loop (everyone ends here) ----------
  var pFinal = form.addPageBreakItem().setTitle('Last bit').setHelpText('Optional, but this is how you get invited to the first sessions.');
  form
    .addMultipleChoiceItem()
    .setTitle('Would you join a free test session in your emirate in the next few weeks?')
    .setChoiceValues(['Yes', 'Maybe', 'No'])
    .setRequired(true);
  form
    .addCheckboxItem()
    .setTitle('Which kind? (tick all)')
    .setChoiceValues(['Hybrid / functional workout', 'Run + coffee', 'Combat sports class', 'Padel social', 'Football game', 'Strength session', 'Women-only session', 'Beginner-friendly session'])
    .showOtherOption(true);
  form
    .addCheckboxItem()
    .setTitle('Best times (tick all)')
    .setChoiceValues(['Weekday early morning', 'Weekday evening', 'Weekday late night', 'Weekend morning', 'Weekend evening']);
  form.addTextItem().setTitle('WhatsApp number or Instagram handle (optional)').setHelpText('Only used to invite you to test sessions. Never shared.');
  form.addParagraphTextItem().setTitle('Anything else you wish existed for training or meeting people here?');

  // ---------- Section: coaches (branch) ----------
  var pCoach = form.addPageBreakItem().setTitle('For coaches & trainers');
  form
    .addCheckboxItem()
    .setTitle('What do you coach? (tick all)')
    .setChoiceValues(['Strength / PT', 'Hybrid / HYROX', 'CrossFit', 'Running', 'Combat sports', 'Padel / racket', 'Football', 'Yoga / pilates', 'Nutrition'])
    .showOtherOption(true)
    .setRequired(true);
  form
    .addMultipleChoiceItem()
    .setTitle('How many active clients do you have?')
    .setChoiceValues(['0–5', '6–15', '16–30', '31–60', '60+'])
    .setRequired(true);
  form.addMultipleChoiceItem().setTitle('How do you coach?').setChoiceValues(['In person', 'Online', 'Both']);
  form
    .addCheckboxItem()
    .setTitle('How do you deliver programmes today? (tick all)')
    .setChoiceValues(['PDF / spreadsheet', 'WhatsApp', 'Coaching app (Trainerize, TrueCoach, Everfit…)', 'In session only'])
    .showOtherOption(true);
  form
    .addCheckboxItem()
    .setTitle('Your biggest problems with clients (tick all)')
    .setChoiceValues(['No-shows / cancellations', "They don't follow the programme between sessions", 'Finding new clients', 'Keeping clients long-term', 'Admin and payments', 'Tracking their progress'])
    .showOtherOption(true);
  form
    .addCheckboxItem()
    .setTitle('How do you find new clients today? (tick all)')
    .setChoiceValues(['Instagram / TikTok', 'Word of mouth', 'Gym floor', 'Platforms / marketplaces', 'Corporate deals'])
    .showOtherOption(true);
  form
    .addMultipleChoiceItem()
    .setTitle('Would you run small group sessions that mix new people at similar levels, with the app filling the spots?')
    .setChoiceValues(['Yes', 'Maybe', 'No']);
  form
    .addMultipleChoiceItem()
    .setTitle('Would you host a test session for this project?')
    .setChoiceValues(['Yes', 'Maybe', 'No']);
  var coachNext = form
    .addMultipleChoiceItem()
    .setTitle('Do you also train for yourself and want to answer the athlete questions (about 3 more minutes)?')
    .setRequired(true);
  coachNext.setChoices([coachNext.createChoice('Yes, continue', pTrain), coachNext.createChoice('No, take me to the end', pFinal)]);

  // ---------- Branching ----------
  role.setChoices([
    role.createChoice('I train regularly', pTrain),
    role.createChoice("I train sometimes / I'm getting back into it", pTrain),
    role.createChoice("I don't train but want to start", pTrain),
    role.createChoice('I coach / train others', pCoach),
    role.createChoice('Both: I coach and I train', pCoach),
  ]);
  // Everyone who reaches the coach section by scrolling past "Last bit" should submit instead.
  pCoach.setGoToPage(FormApp.PageNavigationType.SUBMIT);

  // Newer Google Forms keep API-made forms unpublished until you publish them.
  try {
    if (form.setPublished) form.setPublished(true);
  } catch (e) {}
  form.setAcceptingResponses(true);

  // ---------- Responses sheet ----------
  var sheet = SpreadsheetApp.create('LOCK IN survey — responses');
  form.setDestination(FormApp.DestinationType.SPREADSHEET, sheet.getId());

  var url = form.getPublishedUrl();
  var shortUrl = url;
  try {
    shortUrl = form.shortenFormUrl(url);
  } catch (e) {}
  Logger.log('SHARE THIS LINK:   ' + shortUrl);
  Logger.log('Edit the form:     ' + form.getEditUrl());
  Logger.log('Responses (Sheet): ' + sheet.getUrl());
}
