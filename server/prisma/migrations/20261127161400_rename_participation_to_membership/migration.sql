-- AlterTable
ALTER TABLE "Participation" RENAME TO "Membership";

-- RenameConstraint
ALTER TABLE "Membership" RENAME CONSTRAINT "Participation_pkey" TO "Membership_pkey";

-- RenameConstraint
ALTER TABLE "Membership" RENAME CONSTRAINT "Participation_userId_fkey" TO "Membership_userId_fkey";

-- RenameConstraint
ALTER TABLE "Membership" RENAME CONSTRAINT "Participation_groupId_fkey" TO "Membership_groupId_fkey";

