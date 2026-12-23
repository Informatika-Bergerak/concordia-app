import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Avatar } from "@/components/ui/avatar";
import { toChatMessage, toCommentItem, toConversationSummary, toListingDetail } from "@/modules/marketplace/mappers";

describe("Avatar photo synchronization", () => {
  it("renders user photo when src is provided and falls back to initials when empty", () => {
    const withPhoto = renderToStaticMarkup(
      createElement(Avatar, { name: "Andi Pratama", src: "https://res.cloudinary.com/demo/avatar.jpg", size: 42 }),
    );
    expect(withPhoto).toContain("<img");
    expect(withPhoto).toContain("https://res.cloudinary.com/demo/avatar.jpg");
    expect(withPhoto).not.toContain("AP");

    const withoutPhoto = renderToStaticMarkup(
      createElement(Avatar, { name: "Andi Pratama", src: null, size: 42 }),
    );
    expect(withoutPhoto).not.toContain("<img");
    expect(withoutPhoto).toContain("AP");

    const blankPhoto = renderToStaticMarkup(
      createElement(Avatar, { name: "Andi Pratama", src: "   ", size: 42 }),
    );
    expect(blankPhoto).not.toContain("<img");
    expect(blankPhoto).toContain("AP");
  });

  it("passes photo props to Avatar across shell, forum, and marketplace UI surfaces", () => {
    const targets = [
      { file: "src/components/menu/menu-content.tsx", expectedSrc: "src={user.fotoProfil}" },
      { file: "src/components/mobile/top-bar.tsx", expectedSrc: "src={userPhoto}" },
      { file: "src/components/mobile/right-sidebar.tsx", expectedSrc: "src={person.fotoProfil}" },
      { file: "src/components/mobile/chat-dock.tsx", expectedSrc: "src={activeThread.partner.fotoProfil}" },
      { file: "src/components/mobile/chat-dock.tsx", expectedSrc: "src={person.fotoProfil}" },
      { file: "src/components/forum/post-card.tsx", expectedSrc: "src={post.authorPhoto}" },
      { file: "src/components/forum/forum-post-detail.tsx", expectedSrc: "src={post.authorPhoto}" },
      { file: "src/components/forum/post-comments.tsx", expectedSrc: "src={comment.authorPhoto}" },
      { file: "src/components/forum/post-comments.tsx", expectedSrc: "src={candidate.photo}" },
      { file: "src/components/marketplace/listing-detail.tsx", expectedSrc: "src={listing.seller.photo}" },
      { file: "src/components/marketplace/conversation-view.tsx", expectedSrc: "src={conversation.partnerPhoto}" },
      { file: "src/components/marketplace/conversation-view.tsx", expectedSrc: "src={message.senderPhoto}" },
      { file: "src/components/marketplace/seller-listing-view.tsx", expectedSrc: "src={comment.authorPhoto}" },
      { file: "src/components/marketplace/seller-listing-view.tsx", expectedSrc: "src={conversation.partnerPhoto}" },
    ];

    for (const { file, expectedSrc } of targets) {
      const source = readFileSync(resolve(process.cwd(), file), "utf8");
      expect(source).toContain(expectedSrc);
    }
  });

  it("propagates fotoProfil in marketplace mappers when available", () => {
    const photo = "https://res.cloudinary.com/demo/user.jpg";
    const listing = toListingDetail({
      id: 1,
      slug: "buku-1",
      title: "Buku Algoritma",
      description: "Bagus",
      price: 50000n,
      category: "BOOKS",
      condition: "USED",
      availability: "AVAILABLE",
      location: "Kampus",
      allowCod: true,
      allowShipping: false,
      isActive: true,
      createdAt: new Date("2026-11-10T08:00:00.000Z"),
      seller: { name: "Sari", jurusan: "IF", fotoProfil: photo },
      photos: [],
    });
    expect(listing.seller.photo).toBe(photo);

    const comment = toCommentItem(
      {
        id: 2,
        text: "Masih ada?",
        createdAt: new Date("2026-11-10T09:00:00.000Z"),
        authorId: 10,
        author: { name: "Budi", nickname: null, fotoProfil: photo },
        replies: [],
      },
      99,
      1,
    );
    expect(comment.authorPhoto).toBe(photo);

    const msg = toChatMessage(
      {
        id: 3,
        senderId: 10,
        sender: { name: "Budi", nickname: null, fotoProfil: photo },
        kind: "TEXT",
        isSystem: false,
        text: "Halo",
        offerAmount: null,
        createdAt: new Date("2026-11-10T09:05:00.000Z"),
      },
      99,
    );
    expect(msg.senderPhoto).toBe(photo);

    const conv = toConversationSummary(
      {
        id: 4,
        buyerId: 10,
        lastMessageAt: new Date("2026-11-10T09:05:00.000Z"),
        buyerUnread: 0,
        sellerUnread: 1,
        sellerArchivedAt: null,
        buyer: { name: "Budi", nickname: null, fotoProfil: photo },
        listing: {
          slug: "buku-1",
          title: "Buku Algoritma",
          price: 50000n,
          availability: "AVAILABLE",
          sellerId: 1,
          seller: { name: "Sari", nickname: null, fotoProfil: null },
          photos: [],
        },
        messages: [],
      },
      1,
    );
    expect(conv.partnerPhoto).toBe(photo);
  });
});
