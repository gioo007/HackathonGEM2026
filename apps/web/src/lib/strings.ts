// Centralized English-only strings (Section 2: all user-facing copy lives here)

export const STRINGS = {
  appName: 'Your GEM, Your Way',
  museumName: 'Grand Egyptian Museum',
  tagline: 'A journey of discovery, not shortest-path navigation.',

  common: {
    continue: 'Continue',
    skip: 'Skip',
    back: 'Back',
    close: 'Close',
    save: 'Save',
    done: 'Done',
    retry: 'Try again',
    loading: 'Loading',
    offlineStrip: 'Offline — showing your last route and points.',
    errorTitle: 'Could not reach the museum service',
    errorAction: 'Use saved route',
    notNow: 'Not now',
    mapView: 'Map',
    listView: 'List',
    pts: 'pts',
    points: 'points',
  },

  landing: {
    eyebrow: 'Grand Egyptian Museum · Giza',
    headline: 'Your GEM, your way.',
    subhead:
      'A scenic route shaped around your time, curiosity, and pace—from the entrance atrium to the quiet alcoves.',
    primaryCta: 'Plan your journey in advance',
    secondaryCta: "What's on today",
    tertiaryCta: 'Plan your arrival',
    quickStartCta: 'Plan my visit',
    startAtDoorCta: 'Back to home',
    exploreGalleries: 'Browse galleries & floorplan',
    siteMapLink: 'Gates & street approach',
    view3dLink: 'Preview in 360°',
    ticketBadgePrefix: 'Ticket entry',
  },

  arrival: {
    title: 'How are you arriving?',
    subtitle: 'Choose your transport for the closest gate, drop-off lane, and walking time.',
    openMaps: 'Open gate in Google Maps',
    siteMapCta: 'View gates on street map',
    modes: {
      taxi: 'Taxi',
      uber: 'Uber / Ride-hail',
      car: 'Private car',
      bus: 'School or tour bus',
      metro: 'Metro & shuttle',
    },
  },

  onboarding: {
    themeTitle: 'Pick your look',
    themeHint: 'You can change this later.',
    engagementTitle: 'How much should the app talk to you?',
    engagementHint: 'Points are always saved quietly underneath.',
    startTitle: 'Your route is ready',
    startDefaultsSummary:
      '2 hours, starting at the entrance, following the museum highlights along a scenic path.',
    startPrimaryCta: 'Start my visit',
    startHookLine: 'Finish your profile any time for 10,000 points.',
  },

  route: {
    title: 'Your scenic route',
    startCta: 'Start my visit',
    mapCta: 'See it on the map',
    changeCta: 'Change something',
    detailTitle: 'Stops in order',
    whyTitle: 'How we built this',
    swapLabel: 'Swap this',
    skipLabel: 'Skip',
    // Permitted label: only rendered when a real verified feed is active, never for mock curves
    liveCrowd: 'Measured crowd feed',
    estimatedCrowd: 'Estimated from typical days',
    simulatedCrowd: 'Simulated for this demo',
    unavailableCrowd: 'Crowd data offline',
  },

  visit: {
    questsTab: 'Quests',
    mapTab: 'Map',
    adjustRouteLabel: 'Adjust my route',
    scanLabel: 'Scan',
    profileLabel: 'Profile',
    rewardsLabel: 'Rewards',
    helpDock: {
      toilets: 'Toilets',
      rest: 'Seating',
      help: 'Clinic',
      exits: 'Exits',
      sheetTitle: 'Facilities & safety nearby',
    },
    checkIn: {
      scanPrimary: 'Scan artifact QR',
      gpsSecondary: 'Check in with location',
      manualToggle: 'Enter 4-digit code',
      manualPlaceholder: 'e.g. 1001',
      manualSubmit: 'Confirm check-in',
      checkedIn: 'Checked in',
    },
    ask: {
      title: 'Adjust my route',
      subtitle: 'We match your words to a rule and show you the change.',
      placeholder: 'e.g. I am 40 minutes behind...',
      submit: 'Update my route',
      chips: [
        "I'm 40 minutes behind",
        'I have 30 minutes left',
        "I'm tired",
        'The kids are done',
      ],
    },
    scanner: {
      title: 'Scan artifact code',
      subtitle: 'Point your camera at the plaque QR code beside the artifact.',
      fallbackTitle: 'Camera unavailable or dark hall?',
      fallbackAction: 'Enter the 4-digit code',
      torchOn: 'Turn off light',
      torchOff: 'Turn on light',
    },
  },

  offerCard: {
    headline: '+10,000 points to finish your profile',
    reason: 'Better interests, a better route.',
    primaryCta: 'Finish my profile',
    dismissCta: 'Not now',
    rows: [
      { id: 'interests', label: 'Interests & time available', points: 4000 },
      { id: 'you', label: 'You & your needs', points: 3000 },
      { id: 'pharaoh-quiz', label: 'Pharaoh quiz', points: 1500 },
      { id: 'avatar', label: 'Museum avatar', points: 1500 },
    ],
  },

  profile: {
    sheetTitle: 'Your visit profile',
    checklistTitle: 'Finish your profile for 10,000 points',
    interestsTitle: 'What draws you in?',
    interestsSubtitle: 'Pick topics and how long you have. Your route adapts right away.',
    youTitle: 'About you & comfort needs',
    youSubtitle: 'Optional details so we keep steps, seating, and sound comfortable.',
    quizTitle: 'Which pharaoh are you?',
    quizSubtitle: 'Three quick illustrated choices. Saved for your GEM Wrapped.',
    avatarTitle: 'Your museum emblem',
    avatarSubtitle: 'Choose a headdress, palette, and companion piece.',
    settingsTitle: 'Look, pace & accessibility',
  },

  rewards: {
    title: 'Points & museum offers',
    subtitle: 'Show any voucher code or QR at museum restaurants and the souvenir shop.',
    ledgerTitle: 'Recent points',
    vouchersTitle: 'Your vouchers',
    claimCta: 'Unlock voucher',
    redeemedLabel: 'Ready at till',
  },

  wrapped: {
    title: 'GEM Wrapped',
    tapHint: 'Tap to continue',
    feedbackCta: 'Leave 15-second feedback (+300 pts)',
    shareCta: 'Save summary card',
    feedbackTitle: 'How was your visit?',
    feedbackSubtitle: 'Three quick taps earn 300 points toward your souvenir voucher.',
    feedbackSubmit: 'Submit & claim 300 points',
  },
} as const;
