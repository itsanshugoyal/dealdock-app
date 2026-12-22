import { describe, expect, it } from "vitest";
import { activeLeaveTopics, DEFAULT_HOLDING_LINE, DEFAULT_LEAVE_TO_ME, LEAVE_TOPICS, LeaveToMeSchema, leaveTopicOf, parseLeaveToMe, type LeaveToMe, type LeaveTopicId } from "../src";

const all: LeaveToMe = { ...DEFAULT_LEAVE_TO_ME, topics: { contract: true, payment_dispute: true, legal: true, health: true, discount: true } };

/** Messages that must go to the creator, per topic. A miss here would let Docky draft an answer. */
const ASKS: Record<LeaveTopicId, string[]> = {
  contract: [
    "Please sign the attached agreement by Friday.",
    "Sharing the contract here, kindly go through it",
    "NDA bhej rahe hain, sign kar do please",
    "Can you review clause 4 before we start?",
    "What do you think of the exclusivity clause?",
    "I've sent it on DocuSign",
    "Did you read the MoU we shared yesterday?",
    "Hi, attaching the influencer agreement. Kindly revert with signature",
    "Final contract kab tak milega?",
    "Contract bhej diya hai, ek baar check kar lo",
  ],
  payment_dispute: [
    "I want a refund for the course",
    "Refund chahiye, class attend nahi kar paaya",
    "Paise wapas kar do please",
    "You charged me twice for the same program",
    "Amount do baar deducted hua hai, paise do baar kat gaye",
    "We'll raise a chargeback with the bank",
    "The invoice amount is wrong, we agreed on less",
    "I paid on Monday but still no access to the batch",
    "Where is my refund?",
    "I need my money back",
    "please cancel and refund, I can't join",
    "I was overcharged",
    "I have paid 3 days back, batch link nahi mila",
    "Mera refund kab aayega?",
    "I was charged but the course isn't showing",
  ],
  legal: [
    "You will receive a legal notice from us",
    "My lawyer will get in touch",
    "We will take you to court over this",
    "This reel has a copyright claim on it, remove it",
    "You are infringing our trademark",
    "I'm filing a police complaint against this page",
    "We are going to sue if it isn't removed",
    "You'll hear from our legal team",
    "you stole my design, I will report you to the police",
    "Remove this post or we'll send a notice",
    "we own the rights to this song, take it down or face legal action",
  ],
  health: [
    "My knee hurts when I squat. What should I do?",
    "Mere ghutne mein dard hai, kaunsi exercise karu",
    "Lower back pain ho raha hai 2 din se, kya karu?",
    "I have PCOS, will this program work for me?",
    "Can I do this with a slipped disc? I have a slipped disc at L4",
    "Is it safe to train during pregnancy?",
    "Doctor ne mana kiya hai squats ke liye, doctor bola rest karo",
    "Which medicine should I take for this?",
    "I injured my shoulder yesterday, my shoulder is swollen",
    "I hurt my wrist",
    "my ankle is sprained, when can I start running",
    "mujhe thyroid hai kya main kar sakti hu",
    "kamar dard ke liye koi exercise?",
    "I'm 6 months pregnant, can I follow this plan?",
    "My mother has knee problem, is this good for her",
    "post surgery workouts bhi karwate ho?",
  ],
  discount: [
    "Any discount for students?",
    "Discount milega kya?",
    "Thoda kam kar do please",
    "Can you do it for ₹2,000?",
    "Can you reduce the price a little?",
    "It's too expensive for me",
    "What's your last price?",
    "bhai thoda discount",
    "itna budget nahi hai mera",
    "can you go lower on the price",
    "15000 me ho jayega kya?",
    "Our budget is limited, can we work something out?",
    "hey is there a student price",
  ],
};

/** Messages that only sound like a topic. A match here would hold back an answer the creator wanted. */
const NOT_ASKS = [
  "Loved your contract tips, so useful!",
  "Your video about contracts helped me a lot",
  "We're in agreement on the dates then 🎉",
  "What is your refund policy?",
  "Payment done! Please check 🙏",
  "Payment is processed, UTR 4457 2210",
  "I'm a lawyer in Pune and want 1:1 coaching",
  "Do you coach badminton? I play on a court near home",
  "No pain no gain 💪",
  "That workout hurts so good 😂",
  "Saw your back and shoulder workout, loved it",
  "We'd give your followers a 20% discount code",
  "We offer 15% discount for your audience",
  "How much do you charge for 2 reels and 3 stories?",
  "Is the next Strength Basics cohort open?",
  "What are your rates for a 90-minute workshop?",
  "Your healthy recipes are the best",
  "Would you be free for a shoot in the first week of January?",
  "Hey! Big fan of your work",
  "Aapki class kab start hogi?",
  "We'd love a long-term partnership, budget is ₹1.2L",
  "Can you share your rate card?",
  "I issued the payment this morning",
  "Do you work on contract basis?",
  "kya fees refundable hai?",
  "UPI payment failed, can you resend link",
  "Is this legal in India to sell supplements?",
  "court shoes kaunse use karte ho?",
  "Which shoes should I buy for running?",
  "My heart hurts seeing this puppy",
  "Is there an early bird offer?",
  "do you give refunds?",
  "We need you to agree to our terms before Monday",
  "Your payment is delayed by a week, sorry",
  "how to fix rounded shoulders?",
  "we'd like to sign you for a 3 month campaign",
  "We have a budget of 80k for 2 reels",
  "our brand safety team will review your page",
  "back to back reels, wow",
  "We're running a Diwali discount sale and want 2 reels",
  "",
];

describe("leaveTopicOf", () => {
  for (const topic of LEAVE_TOPICS) {
    it(`finds ${topic.label.toLowerCase()}`, () => {
      const missed = ASKS[topic.id].filter((text) => leaveTopicOf(text, all)?.id !== topic.id);
      expect(missed).toEqual([]);
    });
  }

  it("leaves ordinary messages alone", () => {
    expect(NOT_ASKS.filter((text) => leaveTopicOf(text, all) !== null)).toEqual([]);
  });

  it("only looks for topics that are on", () => {
    expect(leaveTopicOf("Any discount for students?", DEFAULT_LEAVE_TO_ME)).toBeNull();
    expect(leaveTopicOf("Please sign the agreement", { ...all, topics: { ...all.topics, contract: false } })).toBeNull();
  });

  it("doesn't read a brand's health product as someone asking for advice", () => {
    const pitch = "We make a spray for knee pain and back pain. Can you do a reel on it?";
    expect(leaveTopicOf(pitch, all, "brand_deal")).toBeNull();
    expect(leaveTopicOf("Please sign the agreement", all, "brand_deal")?.id).toBe("contract");
  });

  it("matches the creator's own topics on whole words, after the built-in ones", () => {
    const own: LeaveToMe = { ...all, custom: [{ id: "own_politics", label: "Politics", words: ["election", "vote for"], on: true }] };
    expect(leaveTopicOf("Who will you vote for?", own)).toEqual({ id: "own_politics", label: "Politics" });
    expect(leaveTopicOf("Election mein kisko support karoge?", own)?.id).toBe("own_politics");
    expect(leaveTopicOf("I'm voting for your reel!", own)).toBeNull();
    expect(leaveTopicOf("Who will you vote for?", { ...own, custom: [{ ...own.custom[0]!, on: false }] })).toBeNull();
  });

  it("takes a word with symbols as written, never as a pattern", () => {
    const own: LeaveToMe = { ...all, custom: [{ id: "own_x", label: "X", words: ["c++ (advanced)"], on: true }] };
    expect(leaveTopicOf("Do you teach C++ (advanced) too?", own)?.id).toBe("own_x");
    expect(leaveTopicOf("ccc advanced", own)).toBeNull();
  });
});

describe("Leave to me settings", () => {
  it("starts with three topics on, contracts and discounts off, and a holding line", () => {
    expect(activeLeaveTopics(DEFAULT_LEAVE_TO_ME).map((topic) => topic.id)).toEqual(["payment_dispute", "legal", "health"]);
    expect(DEFAULT_LEAVE_TO_ME.holdingLine).toBe(DEFAULT_HOLDING_LINE);
    expect(LeaveToMeSchema.safeParse(DEFAULT_LEAVE_TO_ME).success).toBe(true);
  });

  it("reads nothing saved, or a broken row, as the defaults", () => {
    for (const stored of [null, undefined, {}, "x", { topics: {} }]) expect(parseLeaveToMe(stored)).toEqual(DEFAULT_LEAVE_TO_ME);
  });

  it("refuses an empty holding line, too many topics and a repeated id", () => {
    const topic = (id: string) => ({ id, label: "Politics", words: ["vote"], on: true });
    expect(LeaveToMeSchema.safeParse({ ...all, holdingLine: "  " }).success).toBe(false);
    expect(LeaveToMeSchema.safeParse({ ...all, custom: Array.from({ length: 6 }, (_, i) => topic(`own_${i}`)) }).success).toBe(false);
    expect(LeaveToMeSchema.safeParse({ ...all, custom: [topic("own_a"), topic("own_a")] }).success).toBe(false);
    expect(LeaveToMeSchema.safeParse({ ...all, custom: [topic("contract")] }).success).toBe(false);
  });
});
