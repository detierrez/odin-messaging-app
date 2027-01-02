const path = require("node:path");
require("dotenv").config({
  path: path.resolve(__dirname, "../.env"),
  quiet: true,
});
const bcrypt = require("bcryptjs");
const prisma = require("./prisma");
const { toSorted } = require("./utils");

const DEFAULT_PASSWORD = process.env.SEED_PASSWORD || "password123";

function withTimestamps(messages) {
  const start = Date.now() - messages.length * 1000;
  return messages.map((message, index) => ({
    ...message,
    sentAt: new Date(start + index * 1000),
  }));
}

async function seed() {
  await prisma.session.deleteMany();
  await prisma.message.deleteMany();
  await prisma.chat.deleteMany();
  await prisma.membership.deleteMany();
  await prisma.group.deleteMany();
  await prisma.friendship.deleteMany();
  await prisma.request.deleteMany();
  await prisma.password.deleteMany();
  await prisma.user.deleteMany();

  const users = Array.from({ length: 99 }, (_, index) => {
    const id = index + 1;
    return {
      id,
      username: `u${String(id).padStart(2, "0")}`,
      alias: `User ${String(id).padStart(2, "0")}`,
    };
  });

  const hash = await bcrypt.hash(DEFAULT_PASSWORD, 12);

  await prisma.user.createMany({ data: users });
  await prisma.password.createMany({
    data: users.map(({ id }) => ({ userId: id, hash })),
  });
  await prisma.$executeRaw`SELECT setval(pg_get_serial_sequence('"User"', 'id'), (SELECT COALESCE(MAX(id), 1) FROM "User"))`;

  const activeU01FriendIds = Array.from({ length: 15 }, (_, i) => i + 2); // u02..u16
  const exU01FriendIds = Array.from({ length: 5 }, (_, i) => i + 17); // u17..u21

  const friendships = [
    ...activeU01FriendIds.map((userBId) => ({ userAId: 1, userBId })),
    ...exU01FriendIds.map((userBId) => ({
      userAId: 1,
      userBId,
      ended: true,
    })),
    { userAId: 2, userBId: 3 },
    { userAId: 3, userBId: 4 },
    { userAId: 3, userBId: 5 },
  ];

  const messagesByChat = {
    "1-2": [
      { userId: 1, content: "Hi" },
      { userId: 2, content: "Hello there!" },
      { userId: 1, content: "Hey" },
      { userId: 2, content: "What's up?" },
      { userId: 1, content: "Not much, just chilling." },
      { userId: 2, content: "Cool." },
    ],
    "1-3": [{ userId: 1, content: "I love you bro..." }],
    "3-4": [
      { userId: 3, content: "We happy?" },
      { userId: 4, content: "Yeah, we happy." },
      {
        userId: 3,
        content:
          "Do you know what they call a Quarter Pounder with Cheese in Paris?",
      },
      {
        userId: 4,
        content: "They don't call it a Quarter Pounder with Cheese?",
      },
      {
        userId: 3,
        content:
          "No man, they got the metric system. They wouldn't know what a Quarter Pounder is.",
      },
      { userId: 4, content: "Then what do they call it?" },
      { userId: 3, content: "They call it a Royale with Cheese." },
      {
        userId: 4,
        content: "A Royale with cheese. What do they call a Big Mac?",
      },
      {
        userId: 3,
        content: "Well, a Big Mac's a Big Mac, but they call it le Big-Mac.",
      },
      {
        userId: 4,
        content: "Le Big-Mac. Haha. What do they call a Whopper?",
      },
      {
        userId: 3,
        content: "I dunno, I didn't go into Burger King.",
      },
      { userId: 4, content: "Vincent Vega, our man in Amsterdam!" },
      {
        userId: 3,
        content: "Jules Winnfield, our man in Inglewood.",
      },
    ],
    "3-5": [
      { userId: 5, content: "I want that trophy." },
      { userId: 3, content: "You'll get it." },
      {
        userId: 5,
        content:
          "Don't you just love it when you come back from the bathroom and find your food waiting for you?",
      },
      { userId: 3, content: "We're lucky we got anything at all." },
      {
        userId: 5,
        content: "I'm going to go to the bathroom and powder my nose.",
      },
      { userId: 5, content: "I want that dance." },
      { userId: 3, content: "I don't think so." },
    ],
  };

  for (const { userAId, userBId, ended } of friendships) {
    const key = `${userAId}-${userBId}`;
    const chatMessages = messagesByChat[key] || [];
    const [friendAId, friendBId] = toSorted([userAId, userBId]);

    const messages = withTimestamps([
      {
        type: "OPEN",
        userId: userAId,
        metadata: { targetUserId: userBId, isOldestMessage: true },
      },
      ...chatMessages,
      ...(ended
        ? [
            {
              type: "CLOSE",
              userId: userAId,
              metadata: { targetUserId: userBId },
            },
          ]
        : []),
    ]);

    await prisma.friendship.create({
      data: {
        friendAId,
        friendBId,
        ...(ended ? { endedAt: messages[messages.length - 1].sentAt } : {}),
        chat: {
          create: {
            messages: {
              create: messages,
            },
          },
        },
      },
    });
  }

  await prisma.request.createMany({
    data: [
      { senderId: 22, receiverId: 1 },
      { senderId: 23, receiverId: 1 },
      { senderId: 24, receiverId: 1 },
      { senderId: 25, receiverId: 1 },
      { senderId: 1, receiverId: 26 },
      { senderId: 1, receiverId: 27 },
      { senderId: 1, receiverId: 28 },
      { senderId: 3, receiverId: 6 },
      { senderId: 6, receiverId: 5 },
    ],
  });

  const groupMessages = [
    { userId: 1, content: "Did you guys see the new trailer?" },
    { userId: 1, content: "It looks absolutely insane." },
    { userId: 1, content: "I've watched it like five times already." },
    { userId: 1, content: "The cinematography is top notch." },
    {
      userId: 1,
      content: "We should definitely go see it on opening night.",
    },
    { userId: 3, content: "I'm down for that!" },
    { userId: 3, content: "The soundtrack also sounds promising." },
    { userId: 3, content: "I heard they filmed it in Iceland." },
    { userId: 3, content: "The lead actor is one of my favorites." },
    {
      userId: 3,
      content: "Let's book the tickets as soon as they're out.",
    },
    { userId: 5, content: "Count me in too." },
    { userId: 5, content: "I'll bring the popcorn." },
    { userId: 5, content: "Is it a sequel or a standalone movie?" },
    { userId: 5, content: "Either way, the hype is real." },
    { userId: 5, content: "Can't wait for next month." },
    { userId: 1, content: "We should set up a group chat reminder." },
    { userId: 3, content: "I can organize the tickets." },
    { userId: 1, content: "Let me know when the pre-sale starts." },
    { userId: 5, content: "I hope they do a midnight showing." },
    { userId: 3, content: "A midnight showing would be epic." },
    { userId: 1, content: "Do you think there will be merch?" },
    { userId: 5, content: "If there is, I'm buying the poster." },
    {
      userId: 3,
      content: "I love the soundtrack even without seeing the movie.",
    },
    {
      userId: 1,
      content: "The visual effects in the trailer were insane.",
    },
    { userId: 5, content: "I wonder if the director will do a Q&A." },
    { userId: 3, content: "That would be awesome. I would go for sure." },
    { userId: 1, content: "Maybe we can grab dinner before the show." },
    { userId: 5, content: "Yes, let's do tacos. Or burgers." },
    { userId: 3, content: "Tacos sound perfect. I know a great place." },
    { userId: 1, content: "I'll check the schedule and send it here." },
    { userId: 5, content: "Thanks! Can't wait to see it with you guys." },
    {
      userId: 1,
      content: "I'll create a calendar invite for the group.",
    },
    {
      userId: 3,
      content: "Don't forget to include the restaurant address.",
    },
    {
      userId: 5,
      content: "I'm already getting hungry thinking about those tacos.",
    },
    {
      userId: 1,
      content: "Should we invite anyone else from the office?",
    },
    {
      userId: 3,
      content: "Maybe just keep it to our small group for now.",
    },
    {
      userId: 5,
      content: "Agreed, easier to coordinate seating that way.",
    },
    { userId: 1, content: "True, IMAX theaters fill up so fast." },
    { userId: 3, content: "I'll try to get the center row seats." },
    { userId: 5, content: "You're the MVP if you manage that." },
    { userId: 1, content: "Has anyone read the book it's based on?" },
    { userId: 3, content: "I didn't even know there was a book!" },
    { userId: 5, content: "I read it last summer, the ending is wild." },
    { userId: 1, content: "No spoilers please! I want to be surprised." },
    { userId: 5, content: "My lips are sealed. 🤐" },
    {
      userId: 3,
      content: "I'm going to avoid all reviews until we see it.",
    },
    { userId: 1, content: "That's the best way to experience it." },
    {
      userId: 5,
      content: "I'm going to re-watch the director's previous film tonight.",
    },
    { userId: 3, content: "The one about the time travelers?" },
    { userId: 5, content: "Yeah, that one is a masterpiece." },
    {
      userId: 1,
      content: "Okay, I'm officially hyped. See you guys then!",
    },
  ];

  const groups = [
    // 5 groups where u01 is member
    {
      name: "Memes",
      ownerId: 3,
      memberships: [{ userId: 1 }, { userId: 3, role: "ADMIN" }, { userId: 5 }],
      messages: groupMessages,
    },
    {
      name: "Gaming",
      ownerId: 2,
      memberships: [
        { userId: 1 },
        { userId: 2, role: "ADMIN" },
        { userId: 4 },
        { userId: 6 },
      ],
      messages: [
        { userId: 2, content: "Anyone up for a match tonight?" },
        { userId: 1, content: "Count me in around 9." },
      ],
    },
    {
      name: "Music",
      ownerId: 4,
      memberships: [
        { userId: 1 },
        { userId: 4, role: "ADMIN" },
        { userId: 7 },
        { userId: 8 },
      ],
      messages: [
        { userId: 4, content: "Drop your favorite album this year." },
        { userId: 1, content: "Still spinning last month's release." },
      ],
    },
    {
      name: "Movies",
      ownerId: 5,
      memberships: [
        { userId: 1 },
        { userId: 5, role: "ADMIN" },
        { userId: 9 },
        { userId: 10 },
      ],
      messages: [
        { userId: 5, content: "Movie night this Friday?" },
        { userId: 1, content: "Sounds good!" },
      ],
    },
    {
      name: "Books",
      ownerId: 6,
      memberships: [
        { userId: 1 },
        { userId: 6, role: "ADMIN" },
        { userId: 11 },
        { userId: 12 },
      ],
      messages: [
        { userId: 6, content: "Finished chapter 5 yet?" },
        { userId: 1, content: "Almost there, no spoilers." },
      ],
    },
    // 2 groups where u01 is admin
    {
      name: "Study Group",
      ownerId: 1,
      memberships: [
        { userId: 1, role: "ADMIN" },
        { userId: 2 },
        { userId: 3 },
        { userId: 13 },
      ],
      messages: [
        { userId: 1, content: "Welcome to the study group!" },
        { userId: 2, content: "Ready for the exam prep." },
      ],
    },
    {
      name: "Weekend Plans",
      ownerId: 1,
      memberships: [
        { userId: 1, role: "ADMIN" },
        { userId: 4 },
        { userId: 5 },
        { userId: 14 },
      ],
      messages: [
        { userId: 1, content: "Hiking Saturday morning?" },
        { userId: 4, content: "I'm down if the weather holds." },
      ],
    },
    // 2 groups where u01 is exmember
    {
      name: "Old Project",
      ownerId: 2,
      memberships: [
        { userId: 1, exMember: true },
        { userId: 2, role: "ADMIN" },
        { userId: 15 },
      ],
      messages: [
        { userId: 2, content: "Thanks for the help on the launch." },
        { userId: 1, content: "Happy to help, see you around!" },
      ],
    },
    {
      name: "Former Team",
      ownerId: 3,
      memberships: [
        { userId: 1, exMember: true },
        { userId: 3, role: "ADMIN" },
        { userId: 16 },
      ],
      messages: [
        { userId: 3, content: "Best of luck with the new role!" },
        { userId: 1, content: "Thanks everyone!" },
      ],
    },
  ];

  for (const { name, avatarUrl, ownerId, memberships, messages } of groups) {
    const u01Exited = memberships.some((m) => m.userId === 1 && m.exMember);
    const chatMessages = withTimestamps([
      {
        type: "OPEN",
        userId: ownerId,
        metadata: { isOldestMessage: true },
      },
      ...messages,
      ...(u01Exited ? [{ type: "LEAVE", userId: 1 }] : []),
    ]);
    const leaveSentAt = u01Exited
      ? chatMessages[chatMessages.length - 1].sentAt
      : null;

    await prisma.group.create({
      data: {
        name,
        avatarUrl,
        memberships: {
          create: memberships.map(({ userId, role, exMember }) => ({
            userId,
            ...(role ? { role } : {}),
            ...(exMember ? { endedAt: leaveSentAt } : {}),
          })),
        },
        chat: {
          create: {
            messages: {
              create: chatMessages,
            },
          },
        },
      },
    });
  }
}

if (require.main === module) {
  seed()
    .catch((error) => {
      console.error(error);
      process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
}

module.exports = { seed, DEFAULT_PASSWORD };
