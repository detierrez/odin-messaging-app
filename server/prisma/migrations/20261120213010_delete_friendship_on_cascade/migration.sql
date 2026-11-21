-- DropForeignKey
ALTER TABLE "Friendship" DROP CONSTRAINT "Friendship_friendAId_fkey";

-- DropForeignKey
ALTER TABLE "Friendship" DROP CONSTRAINT "Friendship_friendBId_fkey";

-- AddForeignKey
ALTER TABLE "Friendship" ADD CONSTRAINT "Friendship_friendAId_fkey" FOREIGN KEY ("friendAId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Friendship" ADD CONSTRAINT "Friendship_friendBId_fkey" FOREIGN KEY ("friendBId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
