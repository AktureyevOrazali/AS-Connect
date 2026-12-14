CREATE TABLE "CommunityBirthdayAnnouncement" (
    "day" TEXT NOT NULL,
    "personId" TEXT NOT NULL,
    CONSTRAINT "CommunityBirthdayAnnouncement_pkey" PRIMARY KEY ("personId", "day"),
    CONSTRAINT "CommunityBirthdayAnnouncement_personId_fkey"
      FOREIGN KEY ("personId") REFERENCES "Person"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
