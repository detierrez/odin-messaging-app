-- CreateIndex
CREATE INDEX "Friendship_friendBId_idx" ON "Friendship"("friendBId");

-- CreateIndex
CREATE INDEX "Membership_groupId_idx" ON "Membership"("groupId");

-- CreateIndex
CREATE INDEX "Request_receiverId_idx" ON "Request"("receiverId");
