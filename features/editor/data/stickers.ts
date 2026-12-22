export const stickerCategories = [
  {
    id: "hearts",
    label: "Hearts",
    stickers: [
      { id: "heart-red", label: "Red heart", emoji: "❤️" },
      { id: "heart-sparkle", label: "Sparkling heart", emoji: "💖" },
      { id: "heart-yellow", label: "Yellow heart", emoji: "💛" },
    ],
  },
  {
    id: "celebration",
    label: "Celebration",
    stickers: [
      { id: "flower", label: "Flower", emoji: "🌷" },
      { id: "sparkles", label: "Sparkles", emoji: "✨" },
      { id: "gift", label: "Gift", emoji: "🎁" },
    ],
  },
  {
    id: "playful",
    label: "Playful",
    stickers: [
      { id: "smile", label: "Smiling face", emoji: "😊" },
      { id: "star", label: "Star", emoji: "⭐" },
      { id: "teddy", label: "Teddy bear", emoji: "🧸" },
    ],
  },
] as const;

export type StickerCatalogItem = (typeof stickerCategories)[number]["stickers"][number];
