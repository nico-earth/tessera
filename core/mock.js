// Mock engine: lets the whole app run (and be tested) without an API key.
// It returns hand-written workspaces for the three hero journeys and a board for anything else.

const base = (shape, rest) => ({
  shape,
  clarifyingQuestion: null,
  changeNote: "Created",
  remember: [],
  itinerary: null,
  recipe: null,
  document: null,
  calculator: null,
  decision: null,
  guide: null,
  list: null,
  lesson: null,
  places: null,
  canvas: null,
  board: null,
  ...rest,
});

export const MOCKS = {
  list: (intent = "", source = null) => {
    if (source?.shape === "recipe") {
      const r = source.recipe;
      const f = (r._servingsView || r.servings) / r.servings;
      const aisle = (t) => /egg|milk|cream|butter|yog|cheese/i.test(t) ? "Dairy & eggs" : /pumpkin|apple|lemon|orange|berr|banana|ginger|herb|carrot/i.test(t) ? "Produce" : /flour|sugar|sweet|erythritol|spice|cinnamon|nutmeg|vanilla|salt|oil|nut|almond|oat|baking|syrup|cocoa/i.test(t) ? "Baking & pantry" : "Other";
      const order = ["Produce", "Dairy & eggs", "Baking & pantry", "Other"];
      const groups = {};
      for (const ing of r.ingredients) {
        const sw = ing._swap != null ? ing.swaps[ing._swap] : ing;
        const q = Math.round(sw.qty * f * 10) / 10;
        (groups[aisle(sw.item)] ||= []).push({ id: `i-${ing.id}`, text: sw.item, qty: `${q}${sw.unit ? ` ${sw.unit}` : ""}`, note: "", done: false });
      }
      return base("list", {
        title: `Shopping: ${source.title}`,
        summary: `Everything to buy for ${source.title}, grouped by aisle.`,
        why: "You're heading to the shop, so this is a checklist in aisle order with big tick boxes.",
        changeNote: "Created",
        suggestions: ["Add drinks", "Double everything", "What can I skip?"],
        list: { listType: "shopping", from: source.title, sections: order.filter((k) => groups[k]).map((k, i) => ({ id: `sec${i}`, name: k, items: groups[k] })) },
      });
    }
    const packing = source?.shape === "itinerary" || /pack/i.test(intent);
    return packing
      ? base("list", {
        title: source ? `Packing: ${source.title}` : "Weekend packing list",
        summary: "What to bring, grouped by bag.",
        why: "Packing is ticking things off as they go in the bag, so it's a checklist grouped by bag.",
        suggestions: ["It might rain", "Add things for kids", "Carry-on only"],
        list: { listType: "packing", from: source?.title || "", sections: [
          { id: "b1", name: "Day bag", items: [
            { id: "p1", text: "Phone + charger", qty: "", note: "", done: false },
            { id: "p2", text: "Train tickets", qty: "", note: "On your phone", done: false },
            { id: "p3", text: "Card and a little cash", qty: "", note: "", done: false },
            { id: "p4", text: "Water bottle", qty: "1", note: "", done: false } ] },
          { id: "b2", name: "Wear / carry", items: [
            { id: "p5", text: "Comfortable shoes", qty: "", note: "Cobblestones", done: false },
            { id: "p6", text: "Light rain jacket", qty: "", note: "", done: false },
            { id: "p7", text: "Sunglasses", qty: "", note: "", done: false } ] },
        ] },
      })
      : base("list", {
        title: "Weekly groceries",
        summary: "A basic week of groceries for two, in supermarket order.",
        why: "A shopping list works best in the order you walk the shop.",
        suggestions: ["Make it vegetarian", "Add breakfast things", "Budget version"],
        list: { listType: "shopping", from: "", sections: [
          { id: "g1", name: "Produce", items: [{ id: "a1", text: "Bananas", qty: "6", note: "", done: false }, { id: "a2", text: "Tomatoes", qty: "500 g", note: "", done: false }, { id: "a3", text: "Spinach", qty: "1 bag", note: "", done: false }] },
          { id: "g2", name: "Dairy & eggs", items: [{ id: "a4", text: "Eggs", qty: "12", note: "", done: false }, { id: "a5", text: "Greek yoghurt", qty: "1 kg", note: "", done: false }] },
          { id: "g3", name: "Pantry", items: [{ id: "a6", text: "Pasta", qty: "1 kg", note: "", done: false }, { id: "a7", text: "Chopped tomatoes", qty: "3 tins", note: "", done: false }] },
        ] },
      });
  },

  lesson: () =>
    base("lesson", {
      title: "How the stock market works",
      summary: "A beginner's course in five short lessons, starting with what a share actually is.",
      why: "You want to learn, so it's a short course taught one idea at a time, with quick checks so it sticks.",
      suggestions: ["Use a real example", "Go slower", "Quiz me"],
      remember: ["Beginner at investing"],
      lesson: {
        topic: "The stock market", level: "beginner",
        course: [
          { id: "l1", title: "What a share is", goal: "Owning a slice of a company", done: false },
          { id: "l2", title: "Why prices move", goal: "Supply, demand and expectations", done: false },
          { id: "l3", title: "Indexes and funds", goal: "Buying a whole basket at once", done: false },
          { id: "l4", title: "Risk and time", goal: "Why diversification and patience matter", done: false },
          { id: "l5", title: "Getting started", goal: "Accounts, fees and a first plan", done: false },
        ],
        current: "l1",
        cards: [
          { id: "c1", kind: "explain", title: "A share is a slice", body: "A company can be split into millions of equal slices called shares. Buy one and you own a tiny part of the business: a part of its profits and a (tiny) vote.", choices: [], answer: null, why: "" },
          { id: "c2", kind: "example", title: "A bakery with 100 slices", body: "Imagine a bakery split into 100 shares. You buy 5. If the bakery makes €10,000 profit and pays it all out, you get 5%: €500. If someone offers to buy the whole bakery for more, your slices are worth more too.", choices: [], answer: null, why: "" },
          { id: "c3", kind: "quiz", title: "Quick check", body: "You own 5 of the bakery's 100 shares. What do you own?", choices: ["5% of the bakery", "5 loaves a day", "A loan to the bakery"], answer: 0, why: "Shares are ownership: 5 out of 100 is 5% of the business. A loan would be a bond, not a share." },
          { id: "c4", kind: "explain", title: "The market is just a meeting place", body: "A stock market (like Euronext or the NYSE) is where people who want to sell shares meet people who want to buy them. The price is simply the last price a buyer and a seller agreed on.", choices: [], answer: null, why: "" },
          { id: "c5", kind: "quiz", title: "Quick check", body: "Who sets a share's price on the market?", choices: ["The company, once a year", "Buyers and sellers agreeing on trades", "The government"], answer: 1, why: "Every trade is a buyer and a seller agreeing; the latest agreed price is what you see on screen." },
          { id: "c6", kind: "recap", title: "Recap", body: "A share is a slice of a company. Owning shares means owning part of its future profits. The stock market is where slices change hands, and the price is whatever buyers and sellers agree on.", choices: [], answer: null, why: "" },
        ],
        flashcards: [
          { id: "f1", front: "Share (stock)", back: "A small slice of ownership in a company", known: false },
          { id: "f2", front: "Dividend", back: "Part of the profit a company pays out to shareholders", known: false },
          { id: "f3", front: "Stock exchange", back: "The marketplace where shares are bought and sold", known: false },
          { id: "f4", front: "Share price", back: "The latest price a buyer and seller agreed on", known: false },
        ],
      },
    }),

  places: () =>
    base("places", {
      title: "Brunch near you",
      summary: "Brunch and breakfast spots around you, open now, nearest first.",
      why: "You're looking for real places nearby, so I search live map data around you rather than guessing names.",
      clarifyingQuestion: null,
      suggestions: ["Only with outdoor seating", "Good for kids", "Walking distance only"],
      places: {
        query: "brunch spots",
        near: { label: "Brussels centre", lat: 50.8467, lng: 4.3525 },
        useMyLocation: true,
        radiusM: 1500,
        osm: [{ key: "amenity", value: "cafe" }, { key: "cuisine", value: "breakfast" }, { key: "cuisine", value: "brunch" }],
        filters: [
          { id: "f1", label: "Outdoor seating", key: "outdoor_seating", value: "yes", on: false },
          { id: "f2", label: "Wheelchair access", key: "wheelchair", value: "yes", on: false },
          { id: "f3", label: "Vegan options", key: "diet:vegan", value: "yes", on: false },
        ],
        openNow: true,
        picks: [
          { id: "k1", name: "Le Pain Quotidien (Sablon)", why: "The original, with a big shared table and good tartines.", lat: 50.8406, lng: 4.3555 },
          { id: "k2", name: "Café Capitale", why: "Specialty coffee near Saint-Géry.", lat: 50.8481, lng: 4.3471 },
        ],
        tips: ["Weekend brunch fills up by 11:00; book or go early."],
      },
    }),

  calculator: (intent = "") => /split|share|group|friends/i.test(intent)
    ? base("calculator", {
      title: "Holiday cost split",
      summary: "What each person owes for the shared holiday, with the driver's fuel counted fairly.",
      why: "This is arithmetic on your numbers, so I set it up as a calculator: change any amount and the shares update instantly.",
      suggestions: ["Add a cleaning fee", "Kids pay half", "Split by nights stayed"],
      calculator: {
        inputs: [
          { id: "rent", label: "Holiday house", value: 1680, unit: "€", min: 0, max: 5000, step: 10, hint: "" },
          { id: "food", label: "Groceries", value: 420, unit: "€", min: 0, max: 2000, step: 10, hint: "" },
          { id: "fuel", label: "Fuel and tolls", value: 190, unit: "€", min: 0, max: 1000, step: 5, hint: "" },
          { id: "people", label: "People", value: 6, unit: "", min: 1, max: 20, step: 1, hint: "" },
        ],
        outputs: [
          { id: "total", label: "Total cost", formula: "rent + food + fuel", unit: "€", decimals: 0, primary: false, explain: "Everything added together." },
          { id: "each", label: "Each person pays", formula: "total / people", unit: "€", decimals: 2, primary: true, explain: "The total divided equally between everyone." },
          { id: "rent_each", label: "Rent share", formula: "rent / people", unit: "€", decimals: 2, primary: false, explain: "Each person's part of the house." },
          { id: "food_each", label: "Food share", formula: "food / people", unit: "€", decimals: 2, primary: false, explain: "Each person's part of the groceries." },
          { id: "fuel_each", label: "Fuel share", formula: "fuel / people", unit: "€", decimals: 2, primary: false, explain: "Each person's part of the driving costs." },
        ],
        breakdown: ["rent_each", "food_each", "fuel_each"],
        notes: ["Everyone pays the same share.", "Amounts are what was actually spent, including deposits."],
      },
    })
    : base("calculator", {
      title: "Can I afford this home?",
      summary: "Monthly repayments, total interest and how much of your income it takes, for a €350,000 home.",
      why: "Affordability is a calculation on your numbers, so I built a calculator: slide the price, deposit or rate and everything recalculates exactly.",
      clarifyingQuestion: "What's your household's monthly take-home pay? I assumed €5,200.",
      suggestions: ["Compare 20 vs 25 years", "Add property tax", "What if rates rise 1%?"],
      remember: ["Looking to buy a home"],
      calculator: {
        inputs: [
          { id: "price", label: "Home price", value: 350000, unit: "€", min: 100000, max: 1000000, step: 5000, hint: "" },
          { id: "deposit_pct", label: "Deposit", value: 20, unit: "%", min: 0, max: 50, step: 1, hint: "Most banks want 10-20%" },
          { id: "rate", label: "Interest rate", value: 3.4, unit: "%", min: 0.5, max: 8, step: 0.1, hint: "Fixed, per year" },
          { id: "years", label: "Term", value: 25, unit: "years", min: 5, max: 35, step: 1, hint: "" },
          { id: "income", label: "Monthly take-home pay", value: 5200, unit: "€", min: 1000, max: 20000, step: 100, hint: "Household, after tax" },
        ],
        outputs: [
          { id: "deposit", label: "Deposit", formula: "price * deposit_pct / 100", unit: "€", decimals: 0, primary: false, explain: "The part you pay up front." },
          { id: "loan", label: "Loan amount", formula: "price - deposit", unit: "€", decimals: 0, primary: false, explain: "What you borrow from the bank." },
          { id: "monthly", label: "Monthly repayment", formula: "pmt(rate / 100 / 12, years * 12, loan)", unit: "€", decimals: 0, primary: true, explain: "A standard repayment mortgage: the same amount every month until it's paid off." },
          { id: "share", label: "Share of your income", formula: "monthly / income * 100", unit: "%", decimals: 0, primary: true, explain: "Under about 33% is usually considered comfortable." },
          { id: "interest", label: "Total interest", formula: "monthly * years * 12 - loan", unit: "€", decimals: 0, primary: false, explain: "What the loan costs you on top of the amount borrowed." },
        ],
        breakdown: ["loan", "interest"],
        notes: ["Excludes notary fees, registration tax and insurance.", "The rate is fixed for the whole term."],
      },
    }),

  decision: () =>
    base("decision", {
      title: "Which laptop to buy",
      summary: "Three laptops under €1,500, ranked by what matters to you for study and travel.",
      why: "You're choosing between a few concrete options, so I laid them out as a decision matrix: change how much each thing matters and the ranking updates.",
      suggestions: ["Add a cheaper option", "Battery matters most", "Explain the scores"],
      decision: {
        question: "Which laptop should I buy for study and travel?",
        options: [
          { id: "air", name: "MacBook Air 13\"", note: "€1,299 · 1.24 kg" },
          { id: "zen", name: "ASUS Zenbook 14 OLED", note: "€1,049 · 1.2 kg" },
          { id: "xps", name: "Dell XPS 13", note: "€1,399 · 1.19 kg" },
        ],
        criteria: [
          { id: "battery", name: "Battery life", weight: 8, mustHave: true, scores: [{ optionId: "air", score: 9, note: "Easily a full day" }, { optionId: "zen", score: 7, note: "Most of a day" }, { optionId: "xps", score: 6, note: "Needs a top-up" }] },
          { id: "price", name: "Price", weight: 6, mustHave: false, scores: [{ optionId: "air", score: 6, note: "" }, { optionId: "zen", score: 9, note: "Cheapest here" }, { optionId: "xps", score: 5, note: "" }] },
          { id: "weight", name: "Lightness", weight: 7, mustHave: false, scores: [{ optionId: "air", score: 8, note: "" }, { optionId: "zen", score: 8, note: "" }, { optionId: "xps", score: 9, note: "Lightest" }] },
          { id: "screen", name: "Screen", weight: 5, mustHave: false, scores: [{ optionId: "air", score: 7, note: "" }, { optionId: "zen", score: 9, note: "OLED" }, { optionId: "xps", score: 8, note: "" }] },
          { id: "ports", name: "Ports", weight: 3, mustHave: false, scores: [{ optionId: "air", score: 4, note: "2× USB-C" }, { optionId: "zen", score: 8, note: "USB-A + HDMI" }, { optionId: "xps", score: 3, note: "Dongles needed" }] },
        ],
        verdict: "With battery and lightness weighted highest, the Zenbook edges ahead on value; pick the Air if you want the longest battery and don't mind the price.",
      },
    }),

  guide: (intent = "") => /stretch|workout|exercise|routine|yoga|breath/i.test(intent)
    ? base("guide", {
      title: "10-minute desk stretch",
      summary: "A gentle timed routine for neck, shoulders and back after hours at a desk.",
      why: "A routine is something you follow along with, so it runs one step at a time with a timer and voice cues.",
      suggestions: ["Make it 5 minutes", "Add a lower-back stretch", "Gentler version"],
      guide: {
        mode: "routine",
        intro: "Stand up or sit tall. Move slowly and never stretch into pain.",
        safety: ["Stop if anything hurts or tingles."],
        steps: [
          { id: "r1", kind: "do", title: "Shoulder rolls", detail: "Roll both shoulders backwards in big slow circles.", seconds: 45, next: null, yes: null, no: null, outcome: "none" },
          { id: "r2", kind: "do", title: "Neck tilt, left", detail: "Ear towards your left shoulder. Let the arm hang heavy.", seconds: 40, next: null, yes: null, no: null, outcome: "none" },
          { id: "r3", kind: "do", title: "Neck tilt, right", detail: "Same on the other side.", seconds: 40, next: null, yes: null, no: null, outcome: "none" },
          { id: "r4", kind: "do", title: "Chest opener", detail: "Hands clasped behind you, lift them gently and open the chest.", seconds: 45, next: null, yes: null, no: null, outcome: "none" },
          { id: "r5", kind: "do", title: "Seated twist", detail: "Turn your upper body to the right, hand on the chair back. Breathe.", seconds: 40, next: null, yes: null, no: null, outcome: "none" },
          { id: "r6", kind: "do", title: "Seated twist, other side", detail: "Turn to the left.", seconds: 40, next: null, yes: null, no: null, outcome: "none" },
          { id: "r7", kind: "do", title: "Forward fold", detail: "Feet apart, fold forward from the hips, head heavy.", seconds: 60, next: null, yes: null, no: null, outcome: "none" },
          { id: "r8", kind: "end", title: "Done", detail: "Roll up slowly. Drink some water.", seconds: null, next: null, yes: null, no: null, outcome: "solved" },
        ],
      },
    })
    : base("guide", {
      title: "Fix slow or dropping Wi-Fi",
      summary: "A step-by-step check that finds the most common causes, quickest fixes first.",
      why: "Troubleshooting works best one question at a time, so this guide branches on what you see instead of listing everything.",
      suggestions: ["It's only one device", "I can't find the router", "Explain the router lights"],
      guide: {
        mode: "troubleshoot",
        intro: "We'll start with the quick fixes. Each step takes under two minutes.",
        safety: [],
        steps: [
          { id: "w1", kind: "check", title: "Is it every device?", detail: "Try a website on another phone or laptop on the same Wi-Fi.", seconds: null, next: null, yes: "w2", no: "w6", outcome: "none" },
          { id: "w2", kind: "do", title: "Restart the router", detail: "Unplug the router (and modem, if separate) for 30 seconds, then plug back in. Wait until the lights settle.", seconds: 120, next: "w3", yes: null, no: null, outcome: "none" },
          { id: "w3", kind: "check", title: "Is it working now?", detail: "Load a couple of websites or a video.", seconds: null, next: null, yes: "w9", no: "w4", outcome: "none" },
          { id: "w4", kind: "check", title: "Is the internet light red or off?", detail: "Look for a globe, @ or 'Internet' light on the router.", seconds: null, next: null, yes: "w10", no: "w5", outcome: "none" },
          { id: "w5", kind: "do", title: "Move closer and change channel", detail: "Put the router up high and in the open, away from the microwave. In the router app, switch to the 5 GHz network if you see two.", seconds: null, next: "w3b", yes: null, no: null, outcome: "none" },
          { id: "w3b", kind: "check", title: "Better now?", detail: "", seconds: null, next: null, yes: "w9", no: "w10", outcome: "none" },
          { id: "w6", kind: "do", title: "Forget and rejoin the network", detail: "On the slow device: Wi-Fi settings, tap the network, Forget, then connect again with the password.", seconds: null, next: "w7", yes: null, no: null, outcome: "none" },
          { id: "w7", kind: "check", title: "Working now?", detail: "", seconds: null, next: null, yes: "w9", no: "w8", outcome: "none" },
          { id: "w8", kind: "do", title: "Update and restart the device", detail: "Install any system updates, then restart it.", seconds: null, next: "w7b", yes: null, no: null, outcome: "none" },
          { id: "w7b", kind: "check", title: "Working now?", detail: "", seconds: null, next: null, yes: "w9", no: "w10", outcome: "none" },
          { id: "w9", kind: "end", title: "Fixed", detail: "Nice. If it comes back, restarting the router weekly often helps.", seconds: null, next: null, yes: null, no: null, outcome: "solved" },
          { id: "w10", kind: "end", title: "Call your provider", detail: "It's likely an outage or a line fault. Tell them you've already restarted the router and checked several devices.", seconds: null, next: null, yes: null, no: null, outcome: "escalate" },
        ],
      },
    }),

  itinerary: () =>
    base("itinerary", {
      title: "Bruges in a day",
      summary: "A relaxed, walkable day in Bruges by train from Brussels, with canals, chocolate and a brewery.",
      why: "A day trip is about places and time, so I laid it out as a timeline with a map. I assumed you're starting from Brussels by train.",
      clarifyingQuestion: "Where are you starting from? I assumed Brussels.",
      suggestions: ["Make it rain-proof", "Add a canal boat", "Cheaper lunch", "Start later"],
      itinerary: {
        area: "Bruges, Belgium",
        date: "Saturday",
        transportMode: "walk",
        stops: [
          { id: "s1", start: "09:30", durationMin: 15, name: "Bruges station", kind: "transport", description: "Arrive from Brussels (about 1 hour). Grab a city map at the info desk.", address: "Stationsplein, 8000 Brugge", lat: 51.1972, lng: 3.2176, cost: "€16 return", bookingNeeded: false },
          { id: "s2", start: "10:00", durationMin: 45, name: "Minnewater & Begijnhof", kind: "nature", description: "The 'Lake of Love' and the quiet whitewashed béguinage. Best before the crowds.", address: "Begijnhof 24, 8000 Brugge", lat: 51.2013, lng: 3.2226, cost: "Free", bookingNeeded: false },
          { id: "s3", start: "11:00", durationMin: 60, name: "De Halve Maan brewery tour", kind: "activity", description: "Family brewery since 1856, with a rooftop view and a beer pipeline under the city.", address: "Walplein 26, 8000 Brugge", lat: 51.2029, lng: 3.2245, cost: "€16 pp", bookingNeeded: true },
          { id: "s4", start: "12:15", durationMin: 60, name: "Lunch at Markt", kind: "food", description: "Flemish stew or waffles on the main square, with the Belfry as backdrop.", address: "Markt, 8000 Brugge", lat: 51.2089, lng: 3.2242, cost: "€20 pp", bookingNeeded: false },
          { id: "s5", start: "13:30", durationMin: 45, name: "Belfry climb", kind: "sight", description: "366 steps to the best view over the rooftops. Timed entry at busy times.", address: "Markt 7, 8000 Brugge", lat: 51.2085, lng: 3.2248, cost: "€15 pp", bookingNeeded: true },
          { id: "s6", start: "14:30", durationMin: 30, name: "Rozenhoedkaai", kind: "sight", description: "The postcard canal corner. Canal boats leave from just around here.", address: "Rozenhoedkaai, 8000 Brugge", lat: 51.2073, lng: 3.2268, cost: "Free", bookingNeeded: false },
          { id: "s7", start: "15:15", durationMin: 75, name: "Groeningemuseum", kind: "sight", description: "Flemish Primitives: van Eyck, Memling, Bosch. Compact and worth it.", address: "Dijver 12, 8000 Brugge", lat: 51.2056, lng: 3.2271, cost: "€15 pp", bookingNeeded: false },
          { id: "s8", start: "16:45", durationMin: 30, name: "Chocolate stop", kind: "coffee", description: "Hot chocolate and pralines to take home.", address: "Katelijnestraat, 8000 Brugge", lat: 51.2035, lng: 3.2257, cost: "€10", bookingNeeded: false },
          { id: "s9", start: "17:30", durationMin: 15, name: "Train back", kind: "transport", description: "Trains to Brussels run about every 30 minutes.", address: "Stationsplein, 8000 Brugge", lat: 51.1972, lng: 3.2176, cost: "Included", bookingNeeded: false },
        ],
        packing: ["Comfortable shoes (cobblestones)", "Light rain jacket", "Card and a little cash"],
        budgetNote: "About €95 per person including train, tours and food.",
      },
    }),

  recipe: () =>
    base("recipe", {
      title: "Low-sugar spiced pumpkin pie",
      summary: "A holiday pumpkin pie with an almond crust and a fraction of the usual sugar.",
      why: "You're cooking, so I gave you a recipe card you can rescale, with sugar swaps front and centre. I aimed for under 8 g of sugar per slice.",
      suggestions: ["Make it dairy-free", "Halve the recipe", "Add a topping", "Make it ahead"],
      remember: ["Follows a low-sugar diet"],
      recipe: {
        servings: 8,
        prepMin: 25,
        cookMin: 55,
        diet: "Low sugar",
        sugarPerServingG: 6.5,
        sugarComparison: "vs about 25 g in a classic slice",
        ingredients: [
          { id: "i1", group: "Crust", qty: 180, unit: "g", item: "almond flour", note: "", swaps: [{ item: "oat flour", qty: 160, unit: "g", note: "Nut-free, slightly more carbs", sugarDeltaG: 1 }] },
          { id: "i2", group: "Crust", qty: 60, unit: "g", item: "cold butter, cubed", note: "", swaps: [{ item: "coconut oil, chilled", qty: 55, unit: "g", note: "Dairy-free", sugarDeltaG: 0 }] },
          { id: "i3", group: "Crust", qty: 1, unit: "", item: "egg white", note: "", swaps: [] },
          { id: "i4", group: "Filling", qty: 425, unit: "g", item: "pumpkin purée (unsweetened)", note: "Not pie filling, which is pre-sweetened", swaps: [{ item: "roasted butternut squash purée", qty: 425, unit: "g", note: "Silkier, a little sweeter", sugarDeltaG: 6 }] },
          { id: "i5", group: "Filling", qty: 3, unit: "", item: "eggs", note: "", swaps: [] },
          { id: "i6", group: "Filling", qty: 240, unit: "ml", item: "whole milk", note: "", swaps: [{ item: "full-fat coconut milk", qty: 240, unit: "ml", note: "Dairy-free and richer", sugarDeltaG: -8 }] },
          { id: "i7", group: "Filling", qty: 60, unit: "g", item: "allulose", note: "Browns like sugar, near-zero impact", swaps: [{ item: "maple syrup", qty: 60, unit: "ml", note: "Natural but adds sugar", sugarDeltaG: 48 }, { item: "erythritol-monk fruit blend", qty: 50, unit: "g", note: "Zero sugar, slight cooling taste", sugarDeltaG: 0 }] },
          { id: "i8", group: "Filling", qty: 2, unit: "tsp", item: "pumpkin spice", note: "Or cinnamon, ginger, nutmeg, clove", swaps: [] },
          { id: "i9", group: "Filling", qty: 1, unit: "tsp", item: "vanilla extract", note: "", swaps: [] },
          { id: "i10", group: "Filling", qty: 0.25, unit: "tsp", item: "salt", note: "", swaps: [] },
        ],
        steps: [
          { id: "p1", text: "Heat the oven to 180°C (350°F). Rub the butter into the almond flour, then mix in the egg white to form a dough.", timerMin: null },
          { id: "p2", text: "Press the dough into a 23 cm pie dish and chill while you make the filling.", timerMin: 15 },
          { id: "p3", text: "Blind-bake the crust until just golden at the edges.", timerMin: 10 },
          { id: "p4", text: "Whisk pumpkin, eggs, milk, allulose, spices, vanilla and salt until smooth.", timerMin: null },
          { id: "p5", text: "Pour into the warm crust and bake until the centre has a slight wobble.", timerMin: 45 },
          { id: "p6", text: "Cool completely, then chill before slicing so it sets cleanly.", timerMin: 120 },
        ],
        nutrition: [
          { label: "Calories", value: "~230 kcal" },
          { label: "Sugar", value: "~6.5 g" },
          { label: "Protein", value: "~8 g" },
          { label: "Net carbs", value: "~9 g" },
        ],
        makeAhead: "Bake up to 2 days ahead and keep covered in the fridge. It tastes better on day two.",
        tips: ["Allulose browns faster: tent with foil after 30 minutes.", "Serve with unsweetened whipped cream and a pinch of cinnamon."],
      },
    }),

  document: () =>
    base("document", {
      title: "Northwind retail sales proposal",
      summary: "A 7-part sales presentation pitching Northwind's inventory platform to a regional retail chain.",
      why: "You're writing something to present, so I built a document where every section doubles as a slide with speaker notes. I assumed a B2B software pitch to a retail chain.",
      clarifyingQuestion: "What product are you selling and to whom? I assumed an inventory platform for a retail chain.",
      suggestions: ["Add pricing options", "Make it more concise", "Add a case study", "Show as slides"],
      document: {
        docType: "proposal",
        audience: "Operations and finance leads at a 40-store regional retailer",
        goal: "Win a 90-day paid pilot in 5 stores",
        sections: [
          { id: "d1", heading: "Fewer empty shelves, less cash on them", body: "A proposal for Harbor & Main from Northwind.", bullets: [], speakerNotes: "Thank them for the time. One-line promise: we help you stock what sells and stop paying for what doesn't.", slideLayout: "title" },
          { id: "d2", heading: "What we heard", body: "In our discovery calls your team described three recurring pains.", bullets: ["Stockouts on top sellers every weekend", "Excess seasonal stock marked down 40%", "Store managers re-keying orders in spreadsheets"], speakerNotes: "Use their words. Pause and ask if anything is missing.", slideLayout: "bullets" },
          { id: "d3", heading: "$1.2M a year is tied up in the wrong stock", body: "Based on the sample data you shared, about 11% of inventory value sits in slow movers while top sellers run out.", bullets: [], speakerNotes: "Let the number land. Explain how we got it in one sentence.", slideLayout: "big-number" },
          { id: "d4", heading: "How Northwind works", body: "Northwind forecasts demand per store and per SKU, then suggests orders your managers approve in one tap.", bullets: ["Connects to your POS in a day", "Forecasts refresh every night", "Managers approve, never re-key"], speakerNotes: "Demo the one-tap approval on a phone if there's time.", slideLayout: "two-column" },
          { id: "d5", heading: "Proof from a similar retailer", body: "\"We cut weekend stockouts by a third in the first quarter.\" Ops Director, a 60-store home goods chain", bullets: [], speakerNotes: "Offer an intro call with that customer.", slideLayout: "quote" },
          { id: "d6", heading: "The pilot", body: "A low-risk way to see it on your own numbers.", bullets: ["5 stores, 90 days", "Success = 20% fewer stockouts, 10% less excess", "Fixed fee of $18k, credited if you roll out"], speakerNotes: "Anchor on the success criteria, not the price.", slideLayout: "bullets" },
          { id: "d7", heading: "Next steps", body: "", bullets: ["Pick the 5 pilot stores this week", "Data connection by the 15th", "Kick-off on site"], speakerNotes: "Ask for the decision-maker and a date before leaving the room.", slideLayout: "bullets" },
        ],
        callToAction: "Agree the 5 pilot stores and a kick-off date.",
      },
    }),

  canvas: (intent) => {
    const t = intent.toLowerCase();
    const blk = (id, kind, title, data, width = "full") => ({ id, kind, title, width, data });
    if (/laptop|compare|vs\b|versus|which/.test(t)) return base("canvas", {
      title: "Laptops compared",
      summary: "Three popular laptops side by side, with a pick for everyday use.",
      why: "Comparing options is easiest as a table with a clear recommendation, plus price at a glance. I assumed everyday use: browsing, office work, video calls.",
      clarifyingQuestion: "What will you mostly use it for? I assumed everyday tasks.",
      suggestions: ["Add a budget option", "Focus on battery life", "Show as cards"],
      canvas: { blocks: [
        blk("b1", "text", "", { body: "For everyday use, the Aero 14 is the best balance: long battery, light, and the cheapest of the three. Pick the Pro 16 only if you edit video." }),
        blk("b2", "table", "Side by side", { columns: ["", "Aero 14", "Pro 16", "Flex 13"], rows: [["Price", "€899", "€1,999", "€1,149"], ["Weight", "1.2 kg", "2.1 kg", "1.3 kg"], ["Battery", "15 h", "12 h", "10 h"], ["Screen", "14\" OLED", "16\" mini-LED", "13\" touch"], ["Best for", "Everyday", "Creative work", "Tablet mode"]], highlightRow: null }),
        blk("b3", "chart", "Price", { chartType: "bar", unit: "€", points: [{ label: "Aero 14", value: 899 }, { label: "Flex 13", value: 1149 }, { label: "Pro 16", value: 1999 }] }, "half"),
        blk("b4", "chart", "Battery life", { chartType: "bar", unit: "h", points: [{ label: "Aero 14", value: 15 }, { label: "Pro 16", value: 12 }, { label: "Flex 13", value: 10 }] }, "half"),
        blk("b5", "controls", "What matters to you", { controls: [
          { id: "c1", label: "Budget", control: "slider", min: 500, max: 2500, step: 50, unit: "€", options: [], value: 1200 },
          { id: "c2", label: "Need a touchscreen", control: "toggle", min: null, max: null, step: null, unit: "", options: [], value: false },
          { id: "c3", label: "Main use", control: "choice", min: null, max: null, step: null, unit: "", options: ["Everyday", "Gaming", "Creative work", "Travel"], value: "Everyday" },
        ] }),
      ] },
    });
    if (/gym|workout|exercise|training|week/.test(t)) return base("canvas", {
      title: "Your gym week",
      summary: "A 4-day beginner strength plan that fits around work.",
      why: "A weekly plan is a schedule, so you get a timeline by day, a checklist to tick off, and the knobs that change the plan.",
      suggestions: ["Make it 3 days", "Add cardio", "Home workouts only"],
      canvas: { blocks: [
        blk("b1", "tiles", "", { tiles: [{ label: "Sessions", value: "4", note: "per week" }, { label: "Time", value: "45 min", note: "each" }, { label: "Rest days", value: "3", note: "" }] }),
        blk("b2", "timeline", "This week", { entries: [
          { id: "t1", when: "Mon", title: "Upper body", detail: "Bench press, rows, shoulder press, 3×10" },
          { id: "t2", when: "Tue", title: "Lower body", detail: "Squats, Romanian deadlifts, lunges, 3×10" },
          { id: "t3", when: "Thu", title: "Upper body", detail: "Pull-downs, incline press, curls, 3×12" },
          { id: "t4", when: "Sat", title: "Lower body + core", detail: "Leg press, hip thrusts, planks" },
        ] }),
        blk("b3", "checklist", "Before you start", { items: [{ id: "k1", text: "Warm up 5-10 min every session", done: false }, { id: "k2", text: "Log weights in your phone notes", done: false }, { id: "k3", text: "Add a little weight when 3×10 feels easy", done: false }] }),
        blk("b4", "controls", "Adjust", { controls: [
          { id: "c1", label: "Days per week", control: "slider", min: 2, max: 6, step: 1, unit: "days", options: [], value: 4 },
          { id: "c2", label: "Goal", control: "choice", min: null, max: null, step: null, unit: "", options: ["Strength", "Fat loss", "General fitness"], value: "Strength" },
        ] }),
      ] },
    });
    if (/budget|money|spend|saving|expense/.test(t)) return base("canvas", {
      title: "Monthly budget",
      summary: "A simple 50/30/20 budget for a €3,000 take-home income.",
      why: "Budgets are about numbers and proportions, so you get headline tiles, a breakdown chart, an editable table and the income as a slider.",
      clarifyingQuestion: "What's your monthly take-home pay? I assumed €3,000.",
      suggestions: ["Add a holiday fund", "Cut spending by 10%", "Show yearly totals"],
      canvas: { blocks: [
        blk("b1", "tiles", "", { tiles: [{ label: "Income", value: "€3,000", note: "after tax" }, { label: "Savings", value: "€600", note: "20%" }, { label: "Left to spend", value: "€900", note: "wants" }] }),
        blk("b2", "chart", "Where it goes", { chartType: "donut", unit: "€", points: [{ label: "Housing", value: 1050 }, { label: "Food", value: 450 }, { label: "Transport", value: 200 }, { label: "Wants", value: 700 }, { label: "Savings", value: 600 }] }, "half"),
        blk("b3", "table", "Breakdown", { columns: ["Category", "Monthly", "Share"], rows: [["Housing", "€1,050", "35%"], ["Food", "€450", "15%"], ["Transport", "€200", "7%"], ["Wants", "€700", "23%"], ["Savings", "€600", "20%"]], highlightRow: 4 }, "half"),
        blk("b4", "chart", "Savings over a year", { chartType: "line", unit: "€", points: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"].map((m, i) => ({ label: m, value: 600 * (i + 1) })) }),
        blk("b5", "controls", "Your numbers", { controls: [
          { id: "c1", label: "Take-home pay", control: "slider", min: 1000, max: 8000, step: 100, unit: "€", options: [], value: 3000 },
          { id: "c2", label: "Savings rate", control: "slider", min: 0, max: 50, step: 5, unit: "%", options: [], value: 20 },
        ] }),
      ] },
    });
    return base("canvas", {
      title: "Quick take",
      summary: `A few angles on: ${intent.slice(0, 80)}`,
      why: "This looked like a question, so you get a direct answer first. (Demo mode: add an API key for real answers.)",
      suggestions: ["Go deeper", "Compare options", "Make a checklist"],
      canvas: { blocks: [
        blk("b1", "text", "Answer", { body: "Demo mode is on, so this is a placeholder. Set ANTHROPIC_API_KEY to get a real answer composed from blocks." }),
        blk("b2", "cards", "Try these", { cards: [
          { id: "c1", title: "Compare laptops", body: "Compare three laptops for everyday use", tag: "Table" },
          { id: "c2", title: "Gym week", body: "Plan my gym week", tag: "Schedule" },
          { id: "c3", title: "Budget", body: "Make me a monthly budget", tag: "Numbers" },
        ] }),
      ] },
    });
  },

  board: (intent) =>
    base("board", {
      title: "Quick take",
      summary: `A few angles on: ${intent.slice(0, 80)}`,
      why: "This looked like a question rather than a plan, recipe or document, so you get a direct answer with supporting cards. (Mock mode: add an API key for real answers.)",
      suggestions: ["Turn this into a plan", "Go deeper", "Compare options"],
      board: {
        answer: "Mock mode is on, so this is a placeholder answer. Set ANTHROPIC_API_KEY to get a real one.",
        cards: [
          { id: "c1", title: "What you asked", body: intent, tag: "Intent", emphasis: "highlight" },
          { id: "c2", title: "Try a hero journey", body: "Plan a day trip, find a low-sugar holiday dessert, or write a sales proposal.", tag: "Tip", emphasis: "normal" },
        ],
      },
    }),
};

export function classify(intent) {
  const t = intent.toLowerCase();
  // Decision first: choice questions often mention a trip, a meal or a budget ("which laptop for travel").
  if (/(which .* (buy|choose|pick)|should i (buy|choose|pick|get)|\bvs\b|versus|compare|choose between|decide)/.test(t)) return "decision";
  if (/(trip|itinerar|visit|day out|tour|weekend|travel|explore)/.test(t)) return "itinerary";
  if (/(recipe|dessert|bake|cook|cake|pie|cookie|sugar|dinner|meal)/.test(t)) return "recipe";
  if (/(proposal|presentation|deck|slides|pitch|write|document|letter|report)/.test(t)) return "document";
  if (/(shopping list|grocer|packing list|to-?do list|checklist for)/.test(t)) return "list";
  if (/(teach me|learn|lesson|course|quiz me|how does .* work|how do .* work|explain how|understand)/.test(t)) return "lesson";
  if (/(near me|nearby|around here|close to me|where can i (find|get|eat)|find a (good )?(cafe|café|restaurant|bar|park|pharmacy|playground|bakery|brunch))/.test(t)) return "places";
  if (/(afford|mortgage|loan|how much|calculat|split|budget|savings?|interest|convert)/.test(t)) return "calculator";
  if (/(fix|not working|broken|troubleshoot|won't|doesn't work|set up|setup|install|stretch|workout|exercise|routine|yoga|breath)/.test(t)) return "guide";
  return "canvas";
}

export async function mockPropose({ intent, memory = [] }) {
  await new Promise((r) => setTimeout(r, 500));
  const ws = MOCKS[classify(intent)](intent);
  const d = ws[ws.shape];
  const outline = ws.shape === "itinerary" ? d.stops.map((x) => ({ id: x.id, label: `${x.start} ${x.name}`, detail: x.description.split(".")[0] }))
    : ws.shape === "recipe" ? [{ id: "o1", label: "Ingredients", detail: `${d.ingredients.length} items, with sugar swaps` }, { id: "o2", label: "Method", detail: `${d.steps.length} steps with timers` }, { id: "o3", label: "Nutrition", detail: "per serving" }]
    : ws.shape === "document" ? d.sections.map((x) => ({ id: x.id, label: x.heading, detail: x.slideLayout }))
    : ws.shape === "calculator" ? [...d.inputs.map((x) => ({ id: x.id, label: `Input: ${x.label}`, detail: `${x.value} ${x.unit}`.trim() })), ...d.outputs.map((x) => ({ id: x.id, label: `Result: ${x.label}`, detail: x.explain }))]
    : ws.shape === "decision" ? [{ id: "opts", label: "Options", detail: d.options.map((o) => o.name).join(", ") }, ...d.criteria.map((c) => ({ id: c.id, label: `Criterion: ${c.name}`, detail: `weight ${c.weight}/10${c.mustHave ? ", must-have" : ""}` }))]
    : ws.shape === "list" ? d.sections.map((x) => ({ id: x.id, label: x.name, detail: `${x.items.length} items` }))
    : ws.shape === "lesson" ? d.course.map((x) => ({ id: x.id, label: x.title, detail: x.goal }))
    : ws.shape === "places" ? [{ id: "q", label: `Search: ${d.query}`, detail: d.osm.map((t) => `${t.key}=${t.value}`).join(", ") }, { id: "a", label: `Area: ${d.useMyLocation ? "near you" : d.near.label}`, detail: `within ${d.radiusM} m` }, ...d.filters.map((f) => ({ id: f.id, label: `Filter: ${f.label}`, detail: "" }))]
    : ws.shape === "guide" ? d.steps.slice(0, 8).map((x) => ({ id: x.id, label: x.title, detail: x.kind === "check" ? "yes/no question" : x.seconds ? `${x.seconds}s` : "" }))
    : d.blocks.map((b) => ({ id: b.id, label: `${b.kind[0].toUpperCase()}${b.kind.slice(1)}${b.title ? `: ${b.title}` : ""}`, detail: "" }));
  return { shape: ws.shape, title: ws.title, why: ws.why, outline, assumptions: [ws.clarifyingQuestion?.replace(/^.*\?\s*/, "") || "Sensible defaults for everyday use", ...(memory.length ? [`Using your memory: ${memory.slice(0, 2).join(", ")}`] : [])], question: null };
}

export async function mockShape({ intent, workspace, plan, source }, emit) {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  emit({ type: "progress", phase: "thinking" });
  await sleep(400);
  let ws;
  if (workspace) {
    ws = structuredClone(workspace);
    const m = intent.match(/show (?:this |it )?as (?:an? )?(\w+)/i);
    const target = m && { itinerary: "itinerary", timeline: "itinerary", recipe: "recipe", canvas: "canvas", board: "canvas", cards: "canvas", document: "document", doc: "document", calculator: "calculator", decision: "decision", guide: "guide", list: "list", lesson: "lesson", places: "places" }[m[1].toLowerCase()];
    if (target && target !== ws.shape) {
      ws = { ...(MOCKS[target] || MOCKS.canvas)(intent), title: workspace.title, changeNote: `(Mock) Converted to ${target}.` };
    } else {
      ws.changeNote = `(Mock) I would apply: "${intent}". Add an API key for real refinements.`;
    }
  } else {
    ws = source ? MOCKS.list(intent, source) : MOCKS[plan?.shape && MOCKS[plan.shape] ? plan.shape : classify(intent)](intent);
    if (plan?.title) ws.title = plan.title;
  }
  emit({ type: "progress", chars: 10, shape: ws.shape, title: ws.title });
  await sleep(500);
  ws._meta = { model: "mock" };
  return ws;
}
