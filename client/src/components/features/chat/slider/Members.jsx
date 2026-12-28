import { plus } from "@lib/icons";
import { DEFAULT_USER_AVATAR } from "@lib/images";
import { merge } from "@utils";
import {
  useCurrentProfile,
  useOwnId,
  useRemoveMember,
  useUpdateMember,
  useUser,
} from "@hooks";
import { Dropdown, IconButton, Loading } from "@components/common";
import s from "./Members.module.css";

export default function Members({ className, onMoreClick, ...props }) {
  const { profile: { memberships, isAdmin } = {} } = useCurrentProfile();

  if (!memberships) return null;

  const sortedMemberships = memberships.toSorted((pA, pB) =>
    pA.role === pB.role ? 0 : pA.role === "ADMIN" ? -1 : 1,
  );

  return (
    <div className={merge(className, s.members)} {...{ ...props }}>
      <div className={s.heading}>
        <p className={s.title}>Members · {sortedMemberships.length}</p>
        {isAdmin && (
          <IconButton
            variant="cancelPadding"
            className={s.addMembers}
            src={plus}
            alt="Add members"
            title="Add members"
            onClick={onMoreClick}
          />
        )}
      </div>
      <div className={s.list}>
        {sortedMemberships.map(({ userId, role }) => (
          <Member userId={userId} role={role} key={userId} />
        ))}
      </div>
    </div>
  );
}

function Member({ userId, role }) {
  const ownId = useOwnId();
  const { profile: { id: groupId, isAdmin } = {} } = useCurrentProfile();
  const { user, isLoading } = useUser(userId, { waitAvatar: true });
  const updateMemberMutation = useUpdateMember();
  const removeMemberMutation = useRemoveMember();

  const isMemberAdmin = role === "ADMIN";
  const roleAction = isMemberAdmin ? "Demote to member" : "Promote to admin";
  const nextRole = isMemberAdmin ? "MEMBER" : "ADMIN";

  return isLoading ? (
    <div className={s.membership}>
      <Loading className={s.avatar} />
      <div className={s.verticalWrapper}>
        <Loading className={s.skeletonUsername} />
      </div>
    </div>
  ) : (
    <div className={s.membership}>
      <img
        className={s.avatar}
        src={user.avatarUrl || DEFAULT_USER_AVATAR}
        alt=""
        onError={(e) => {
          e.currentTarget.src = DEFAULT_USER_AVATAR;
        }}
      />
      <div className={s.verticalWrapper}>
        <div className={s.username}>
          {user.name}
          {userId === ownId && <span className={s.youTag}> (you)</span>}
        </div>
        {isMemberAdmin && <span className={s.roleBadge}>Admin</span>}
      </div>
      {isAdmin && userId !== ownId && (
        <Dropdown className={s.options}>
          <button onClick={handleUpdate}>{roleAction}</button>
          <button onClick={handleRemove}>Remove from group</button>
        </Dropdown>
      )}
    </div>
  );

  function handleUpdate() {
    updateMemberMutation.mutate({ groupId, memberId: userId, role: nextRole });
  }

  function handleRemove() {
    removeMemberMutation.mutate({ groupId, memberId: userId });
  }
}
