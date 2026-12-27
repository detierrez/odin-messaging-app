import { merge } from "@utils";
import { useTabs } from "@hooks";
import { SlidingTabs, Surface } from "@components/common";
import InboxMenu from "./inbox/InboxMenu";
import AddGroup from "./groups/AddGroup";
import RequestsMenu from "./requests/RequestsMenu";
import ProfileView from "./profile/ProfileView";
import ProfileControls from "./profile/ProfileControls";
import s from "./Aside.module.css";

export default function Aside({ className }) {
  const [tab, selectTab] = useTabs("inbox");

  return (
    <Surface className={merge(className, s.aside)}>
      <SlidingTabs tab={tab}>
        <ProfileView tab="profile" onCloseClick={selectTab("inbox")} />
        <InboxMenu
          tab="inbox"
          onAddFriendClick={selectTab("requests")}
          onAddGroupClick={selectTab("addGroup")}
        />
        <RequestsMenu
          tab="requests"
          onGoBackClick={selectTab("inbox")}
        />
        <AddGroup
          tab="addGroup"
          onCancelClick={selectTab("inbox")}
          onGroupCreate={selectTab("inbox")}
        />
      </SlidingTabs>
      <ProfileControls onProfileClick={selectTab("profile")} />
    </Surface>
  );
}
